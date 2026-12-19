 
'use strict';

const WebSocket = require('ws');

// Authenticated OTP URLs are one-use and short-lived.
// Never persist or expose them.

function request(url, payload, timeoutMs = 15000) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    let settled = false;

    const timer = setTimeout(
      () => finish(new Error('Deriv WebSocket request timed out')),
      timeoutMs
    );

    function finish(err, data) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);

      try {
        ws.close();
      } catch {}

      err ? reject(err) : resolve(data);
    }

    ws.on('open', () => {
      ws.send(JSON.stringify(payload));
    });

    ws.on('message', raw => {
      let msg;

      try {
        msg = JSON.parse(raw.toString());
      } catch {
        return;
      }

      if (msg.error) {
        return finish(
          new Error(msg.error.message || 'Deriv API error')
        );
      }

      if (
        [
          'proposal',
          'buy',
          'sell',
          'portfolio',
          'proposal_open_contract',
          'authorize',
          'balance'
        ].includes(msg.msg_type)
      ) {
        finish(null, msg);
      }
    });

    ws.on('error', e => finish(e));

    ws.on('close', () => {
      if (!settled) {
        finish(
          new Error('Deriv connection closed before response')
        );
      }
    });
  });
}

async function getProposal(otpUrl, contract) {
  return request(otpUrl, {
    proposal: 1,
    ...contract
  });
}

async function buy(otpUrl, proposalId, price) {
  if (
    !proposalId ||
    !Number.isFinite(Number(price)) ||
    Number(price) <= 0
  ) {
    throw new Error(
      'A valid proposal ID and positive maximum price are required.'
    );
  }

  return request(otpUrl, {
    buy: String(proposalId),
    price: Number(price)
  });
}

async function sell(otpUrl, contractId, price = 0) {
  if (
    !contractId ||
    !Number.isFinite(Number(price)) ||
    Number(price) < 0
  ) {
    throw new Error(
      'A valid contract ID and non-negative sell price are required.'
    );
  }

  return request(otpUrl, {
    sell: String(contractId),
    price: Number(price)
  });
}

async function portfolio(otpUrl) {
  return request(otpUrl, {
    portfolio: 1
  });
}

async function openContract(otpUrl, contractId) {
  if (!contractId) {
    throw new Error('A contract ID is required.');
  }

  return request(otpUrl, {
    proposal_open_contract: 1,
    contract_id: String(contractId)
  });
}

module.exports = {
  request,
  getProposal,
  buy,
  sell,
  portfolio,
  openContract
};
