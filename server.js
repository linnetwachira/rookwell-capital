'use strict';
require('dotenv').config();
const express = require('express');
const session = require('express-session');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const crypto = require('node:crypto');
const path = require('node:path');

const app = express();
const PORT = process.env.PORT || 3000;
const CLIENT_ID = process.env.DERIV_CLIENT_ID;
const BASE_URL = process.env.APP_BASE_URL;
const SESSION_SECRET = process.env.SESSION_SECRET;

// Allow the first Render deployment before the Deriv app ID and final URL are known.
// OAuth start remains disabled until both values are configured.
if (!SESSION_SECRET) {
  console.error('Missing required environment variable: SESSION_SECRET');
  process.exit(1);
}
if (BASE_URL && !BASE_URL.startsWith('https://')) {
  console.error('APP_BASE_URL must be the exact public HTTPS origin, e.g. https://rookwell-auth.onrender.com');
  process.exit(1);
}

app.set('trust proxy', 1);
app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json({ limit: '20kb' }));
const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: 'draft-7', legacyHeaders: false });
const apiLimiter = rateLimit({ windowMs: 60 * 1000, limit: 60, standardHeaders: 'draft-7', legacyHeaders: false });
app.use('/auth/deriv', authLimiter);
app.use('/api/', apiLimiter);
app.use(session({
  name: 'rookwell.sid',
  secret: SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: { httpOnly: true, secure: true, sameSite: 'lax', maxAge: 8 * 60 * 60 * 1000 }
}));
app.use(express.static(path.join(__dirname, 'public'), { index: 'index.html' }));

const getRedirectUri = () => `${String(process.env.APP_BASE_URL || '').replace(/\/$/, '')}/auth/deriv/callback`;
const b64url = (buf) => buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
const random = (n = 32) => b64url(crypto.randomBytes(n));

app.get('/health', (_req, res) => res.json({ ok: true, service: 'rookwell-capital' }));

app.get('/auth/deriv/start', (req, res) => {
  if (!process.env.DERIV_CLIENT_ID || !process.env.APP_BASE_URL) {
    return res.status(503).send('Deriv login is not configured yet. Add DERIV_CLIENT_ID and APP_BASE_URL in the hosting settings, then redeploy.');
  }
  const redirectUri = getRedirectUri();
  const state = random(32);
  const verifier = random(48);
  const challenge = b64url(crypto.createHash('sha256').update(verifier).digest());
  req.session.oauth = { state, verifier, createdAt: Date.now() };
  const params = new URLSearchParams({
    response_type: 'code', client_id: CLIENT_ID, redirect_uri: redirectUri,
    scope: 'trade', state, code_challenge: challenge, code_challenge_method: 'S256'
  });
  res.redirect(`https://auth.deriv.com/oauth2/auth?${params.toString()}`);
});

app.get('/auth/deriv/callback', async (req, res) => {
  try {
    if (!process.env.DERIV_CLIENT_ID || !process.env.APP_BASE_URL) return res.status(503).send('Deriv login is not configured yet.');
    const redirectUri = getRedirectUri();
    const pending = req.session.oauth;
    const { code, state, error } = req.query;
    if (error) return res.status(400).send('Deriv authorization was cancelled or denied. Return to ROOKWELL and try again.');
    if (!pending || !code || !state || state !== pending.state || Date.now() - pending.createdAt > 10 * 60 * 1000) {
      return res.status(400).send('OAuth state validation failed or the login expired. Please restart Connect to Deriv.');
    }
    delete req.session.oauth;
    const body = new URLSearchParams({
      grant_type: 'authorization_code', client_id: CLIENT_ID,
      code: String(code), code_verifier: pending.verifier, redirect_uri: redirectUri
    });
    const tokenResponse = await fetch('https://auth.deriv.com/oauth2/token', {
      method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body
    });
    const tokenData = await tokenResponse.json();
    if (!tokenResponse.ok || !tokenData.access_token) {
      console.error('Deriv token exchange failed:', tokenData.error || tokenResponse.status);
      return res.status(502).send('Deriv could not complete authorization. Please return to ROOKWELL and try again.');
    }
    req.session.deriv = {
      accessToken: tokenData.access_token,
      expiresAt: Date.now() + Number(tokenData.expires_in || 0) * 1000,
      connectedAt: Date.now()
    };
    req.session.save(err => {
      if (err) return res.status(500).send('Could not create your secure ROOKWELL session. Please try again.');
      res.redirect('/?deriv=connected');
    });
  } catch (err) {
    console.error('OAuth callback error:', err.message);
    res.status(500).send('Authentication could not be completed. Please try again.');
  }
});

app.get('/api/session', async (req, res) => {
  const auth = req.session.deriv;
  if (!auth || auth.expiresAt <= Date.now()) {
    delete req.session.deriv;
    return res.json({ connected: false });
  }
  try {
    const r = await fetch('https://api.derivws.com/trading/v1/options/accounts', {
      headers: { Authorization: `Bearer ${auth.accessToken}` }
    });
    const data = await r.json();
    if (r.status === 401) {
      delete req.session.deriv;
      return res.json({ connected: false, expired: true });
    }
    if (!r.ok) return res.status(502).json({ error: 'Could not retrieve Deriv accounts.' });
    const raw = data.data?.accounts || data.accounts || data.data || [];
    const accounts = Array.isArray(raw) ? raw.map(a => ({
      account_id: a.account_id || a.id,
      account_type: a.account_type || a.type,
      currency: a.currency,
      status: a.status
    })).filter(a => a.account_id) : [];
    req.session.deriv.accountIds = accounts.map(a => String(a.account_id));
    res.json({ connected: true, expiresAt: auth.expiresAt, accounts });
  } catch (err) {
    console.error('Account lookup error:', err.message);
    res.status(502).json({ error: 'Deriv account lookup failed.' });
  }
});

app.post('/api/deriv/otp', async (req, res) => {
  const auth = req.session.deriv;
  if (!auth || auth.expiresAt <= Date.now()) {
    delete req.session.deriv;
    return res.status(401).json({ error: 'Deriv session expired. Connect again.' });
  }
  const accountId = String(req.body?.account_id || '');
  if (!accountId || accountId.length > 64) return res.status(400).json({ error: 'A valid account_id is required.' });
  if (!Array.isArray(auth.accountIds) || !auth.accountIds.includes(accountId)) return res.status(403).json({ error: 'That account is not linked to this ROOKWELL session. Refresh your Deriv account list.' });
  try {
    const r = await fetch(`https://api.derivws.com/trading/v1/options/accounts/${encodeURIComponent(accountId)}/otp`, {
      method: 'POST', headers: { Authorization: `Bearer ${auth.accessToken}` }
    });
    const data = await r.json();
    if (!r.ok || !data.data?.url) return res.status(r.status || 502).json({ error: 'Could not create an authenticated Deriv connection.' });
    res.json({ url: data.data.url });
  } catch (err) {
    console.error('OTP request error:', err.message);
    res.status(502).json({ error: 'Deriv connection setup failed.' });
  }
});

app.post('/auth/logout', (req, res) => {
  req.session.destroy(() => {
    res.clearCookie('rookwell.sid', { httpOnly: true, secure: true, sameSite: 'lax' });
    res.json({ ok: true });
  });
});

app.get('/callback', (_req, res) => res.redirect('/auth/deriv/callback'));
app.listen(PORT, () => console.log(`ROOKWELL CAPITAL listening on ${PORT}; Deriv OAuth configured: ${Boolean(process.env.DERIV_CLIENT_ID && process.env.APP_BASE_URL)}`));
