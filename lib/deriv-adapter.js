
'use strict';

const WebSocket = require('ws');

let nextRequestId = 1;

function createSession(url, timeoutMs = 15000) {
  return new Promise((resolve, reject) => {
    if (!url) {
      reject(new Error('A Deriv trading session URL is required.'));
      return;
    }

    const ws = new WebSocket(url);
    const pending = new Map();
    let closed = false;

    const connectTimer = setTimeout(() => {
      if (ws.readyState !== WebSocket.OPEN) {
        ws.terminate();
        reject(new Error('Deriv WebSocket connection timed out.'));
      }
    }, timeoutMs);

    function failAll(error) {
      if (closed) return;
      closed = true;
      clearTimeout(connectTimer);

      for (const item of pending.values()) {
        clearTimeout(item.timer);
        item.reject(error);
      }
      pending.clear();
    }

    ws.on('open', () => {
      clearTimeout(connectTimer);

      resolve({
        request(payload) {
          if (closed || ws.readyState !== WebSocket.OPEN) {
            return Promise.reject(
              new Error('Deriv trading session is not open.')
            );
          }

          const reqId = nextRequestId++;

          return new Promise((res, rej) => {
            const timer = setTimeout(() => {
              pending.delete(reqId);
              rej(new Error('Deriv WebSocket request timed out.'));
            }, timeoutMs);

            pending.set(reqId, {
              resolve: res,
              reject: rej,
              timer
            });

            try {
              ws.send(JSON.stringify({
                ...payload,
                req_id: reqId
              }));
            } catch (error) {
              clearTimeout(timer);
              pending.delete(reqId);
              rej(error);
            }
          });
        },

        close() {
          if (closed) return;
          failAll(new Error('Deriv trading session closed.'));
          try {
            ws.close();
          } catch {}
        }
      });
    });

    ws.on('message', raw => {
      let msg;

      try {
        msg = JSON.parse(raw.toString());
      } catch {
        return;
      }

      const reqId = Number(msg.req_id);
      const item = pending.get(reqId);

      if (!item) return;

      clearTimeout(item.timer);
      pending.delete(reqId);

      if (msg.error) {
        item.reject(
          new Error(msg.error.message || 'Deriv API error.')
        );
      } else {
        item.resolve(msg);
      }
    });

    ws.on('error', error => {
      failAll(error);
      if (ws.readyState !== WebSocket.OPEN) reject(error);
    });

    ws.on('close', () => {
      failAll(
        new Error('Deriv connection closed before the request completed.')
      );
    });
  });
}

async function request(url, payload, timeoutMs = 15000) {
  const session = await createSession(url, timeoutMs);

  try {
    return await session.request(payload);
  } finally {
    session.close();
  }
}

async function getProposal(session, contract) {
  return session.request({
    proposal: 1,
    ...contract
  });
}

async function buy(session, proposalId, price) {
  if (
    !proposalId ||
    !Number.isFinite(Number(price)) ||
    Number(price) <= 0
  ) {
    throw new Error(
      'A valid proposal ID and positive maximum price are required.'
    );
  }

  return session.request({
    buy: String(proposalId),
    price: Number(price)
  });
}

async function sell(session, contractId, price = 0) {
  if (
    !contractId ||
    !Number.isFinite(Number(price)) ||
    Number(price) < 0
  ) {
    throw new Error(
      'A valid contract ID and non-negative sell price are required.'
    );
  }

  return session.request({
    sell: String(contractId),
    price: Number(price)
  });
}

async function portfolio(session) {
  return session.request({
    portfolio: 1
  });
}

async function openContract(session, contractId) {
  if (!contractId) {
    throw new Error('A contract ID is required.');
  }

  return session.request({
    proposal_open_contract: 1,
    contract_id: String(contractId)
  });
}

module.exports = {
  createSession,
  request,
  getProposal,
  buy,
  sell,
  portfolio,
  openContract
};
 
