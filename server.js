'use strict';
require('dotenv').config();
const express = require('express');
const session = require('express-session');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const crypto = require('node:crypto');
const path = require('node:path');
const { backtest } = require('./lib/engine');

const app = express();
const PORT = process.env.PORT || 3000;
const CLIENT_ID = process.env.DERIV_CLIENT_ID;
const BASE_URL = process.env.APP_BASE_URL;
const SESSION_SECRET = process.env.SESSION_SECRET;
if (!SESSION_SECRET) { console.error('Missing SESSION_SECRET'); process.exit(1); }
if (BASE_URL && !BASE_URL.startsWith('https://')) { console.error('APP_BASE_URL must use HTTPS.'); process.exit(1); }
app.set('trust proxy', 1);
app.use(helmet({
  contentSecurityPolicy: { directives: {
    defaultSrc: ["'self'"], scriptSrc: ["'self'"],
    styleSrc: ["'self'", 'https://fonts.googleapis.com'],
    fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
    imgSrc: ["'self'", 'data:'],
    connectSrc: ["'self'", 'https://auth.deriv.com', 'https://api.derivws.com', 'wss://api.derivws.com'],
    objectSrc: ["'none'"], baseUri: ["'self'"], frameAncestors: ["'none'"],
    formAction: ["'self'", 'https://auth.deriv.com']
  } }, crossOriginEmbedderPolicy: false
}));
app.use(express.json({ limit: '2mb' }));
const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: 'draft-7', legacyHeaders: false });
const apiLimiter = rateLimit({ windowMs: 60 * 1000, limit: 90, standardHeaders: 'draft-7', legacyHeaders: false });
app.use('/auth/deriv', authLimiter); app.use('/api/', apiLimiter);
app.use(session({ name: 'rookwell.sid', secret: SESSION_SECRET, resave: false, saveUninitialized: false,
  cookie: { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', maxAge: 8 * 60 * 60 * 1000 } }));
app.use(express.static(path.join(__dirname, 'public'), { index: 'index.html', maxAge: process.env.NODE_ENV === 'production' ? '1h' : 0 }));
const redirectUri = () => `${String(BASE_URL || '').replace(/\/$/, '')}/auth/deriv/callback`;
const b64url = b => b.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
const random = n => b64url(crypto.randomBytes(n));
app.get('/health', (_req, res) => res.json({ ok: true, service: 'rookwell-capital', version: '1.0.0', timestamp: new Date().toISOString() }));
app.get('/api/status', (req, res) => res.json({ app: 'ROOKWELL CAPITAL', version: '1.0.0', mode: 'paper-and-research', liveExecution: false, derivOAuthConfigured: Boolean(CLIENT_ID && BASE_URL), connected: Boolean(req.session.deriv && req.session.deriv.expiresAt > Date.now()) }));
app.post('/api/backtest', (req, res) => {
  try {
    const rows = req.body?.candles;
    if (!Array.isArray(rows) || rows.length > 200000) return res.status(400).json({ error: 'Provide 80 to 200,000 OHLC candles.' });
    const candles = rows.map((r, i) => ({ time: r.time ?? i, open: Number(r.open), high: Number(r.high), low: Number(r.low), close: Number(r.close), volume: Number(r.volume || 0) }));
    if (candles.some(c => ![c.open,c.high,c.low,c.close].every(Number.isFinite) || c.open <= 0 || c.high <= 0 || c.low <= 0 || c.close <= 0 || c.high < Math.max(c.open,c.close,c.low) || c.low > Math.min(c.open,c.close,c.high))) return res.status(400).json({ error: 'Invalid OHLC rows. Check that high is the maximum and low is the minimum.' });
    res.json(backtest(candles, req.body.options || {}));
  } catch (e) { res.status(400).json({ error: e.message || 'Backtest failed.' }); }
});
app.get('/auth/deriv/start', (req, res) => {
  if (!CLIENT_ID || !BASE_URL) return res.status(503).send('Deriv OAuth is not configured. Add DERIV_CLIENT_ID and APP_BASE_URL in Render.');
  const state = random(32), verifier = random(48), challenge = b64url(crypto.createHash('sha256').update(verifier).digest());
  req.session.oauth = { state, verifier, createdAt: Date.now() };
  const p = new URLSearchParams({ response_type:'code', client_id:CLIENT_ID, redirect_uri:redirectUri(), scope:'trade', state, code_challenge:challenge, code_challenge_method:'S256' });
  res.redirect(`https://auth.deriv.com/oauth2/auth?${p}`);
});
app.get('/auth/deriv/callback', async (req, res) => {
  try {
    if (!CLIENT_ID || !BASE_URL) return res.status(503).send('Deriv OAuth is not configured.');
    const pending = req.session.oauth, { code, state, error } = req.query;
    if (error) return res.status(400).send('Deriv authorization was cancelled.');
    if (!pending || !code || !state || state !== pending.state || Date.now() - pending.createdAt > 600000) return res.status(400).send('OAuth state validation failed or login expired. Restart Deriv connection.');
    delete req.session.oauth;
    const body = new URLSearchParams({ grant_type:'authorization_code', client_id:CLIENT_ID, code:String(code), code_verifier:pending.verifier, redirect_uri:redirectUri() });
    const tokenResponse = await fetch('https://auth.deriv.com/oauth2/token', { method:'POST', headers:{'content-type':'application/x-www-form-urlencoded'}, body });
    const tokenData = await tokenResponse.json();
    if (!tokenResponse.ok || !tokenData.access_token) { console.error('Deriv token exchange failed:', tokenData.error || tokenResponse.status); return res.status(502).send('Deriv could not complete authorization. Return to ROOKWELL and retry.'); }
    req.session.deriv = { accessToken:tokenData.access_token, expiresAt:Date.now() + Number(tokenData.expires_in || 0)*1000, connectedAt:Date.now() };
    req.session.save(err => err ? res.status(500).send('Could not create secure ROOKWELL session.') : res.redirect('/?deriv=connected'));
  } catch (e) { console.error('OAuth callback error:', e.message); res.status(500).send('Authentication could not be completed.'); }
});
app.get('/api/session', async (req, res) => {
  const auth = req.session.deriv;
  if (!auth || auth.expiresAt <= Date.now()) { delete req.session.deriv; return res.json({ connected:false }); }
  try {
    const r = await fetch('https://api.derivws.com/trading/v1/options/accounts', { headers:{ Authorization:`Bearer ${auth.accessToken}` } });
    const data = await r.json();
    if (r.status === 401) { delete req.session.deriv; return res.json({ connected:false, expired:true }); }
    if (!r.ok) return res.status(502).json({ error:'Could not retrieve Deriv accounts.' });
    const raw = data.data?.accounts || data.accounts || data.data || [];
    const accounts = Array.isArray(raw) ? raw.map(a => ({ account_id:a.account_id || a.id, account_type:a.account_type || a.type, currency:a.currency, status:a.status })).filter(a => a.account_id) : [];
    req.session.deriv.accountIds = accounts.map(a => String(a.account_id));
    res.json({ connected:true, expiresAt:auth.expiresAt, accounts });
  } catch (e) { console.error('Deriv account lookup:', e.message); res.status(502).json({ error:'Deriv account lookup failed.' }); }
});
app.post('/api/deriv/otp', async (req, res) => {
  const auth = req.session.deriv;
  if (!auth || auth.expiresAt <= Date.now()) { delete req.session.deriv; return res.status(401).json({ error:'Deriv session expired. Connect again.' }); }
  const id = String(req.body?.account_id || '');
  if (!id || id.length > 64) return res.status(400).json({ error:'A valid account_id is required.' });
  if (!Array.isArray(auth.accountIds) || !auth.accountIds.includes(id)) return res.status(403).json({ error:'That account is not linked to this ROOKWELL session.' });
  try {
    const r = await fetch(`https://api.derivws.com/trading/v1/options/accounts/${encodeURIComponent(id)}/otp`, { method:'POST', headers:{ Authorization:`Bearer ${auth.accessToken}` } });
    const data = await r.json();
    if (!r.ok || !data.data?.url) return res.status(r.status || 502).json({ error:'Could not create authenticated Deriv connection.' });
    res.json({ url:data.data.url });
  } catch (e) { console.error('OTP request:', e.message); res.status(502).json({ error:'Deriv connection setup failed.' }); }
});
app.post('/auth/logout', (req, res) => req.session.destroy(() => { res.clearCookie('rookwell.sid', { httpOnly:true, secure:process.env.NODE_ENV === 'production', sameSite:'lax' }); res.json({ ok:true }); }));
app.get('/callback', (_req,res) => res.redirect('/auth/deriv/callback'));
app.use((err, _req, res, _next) => { console.error('Unhandled request error:', err.message); res.status(500).json({ error:'Unexpected server error.' }); });
app.listen(PORT, () => console.log(`ROOKWELL CAPITAL v1.0.0 listening on ${PORT}; Deriv OAuth configured: ${Boolean(CLIENT_ID && BASE_URL)}`));
