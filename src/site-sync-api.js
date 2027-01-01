'use strict';

const centralApiUrl = () => String(process.env.NERO_BOT_API || process.env.CENTRAL_API_URL || '').trim();
const transientStatus = new Set([408, 429, 502, 503, 504]);
const transientCode = new Set([
  'EAI_AGAIN', 'ECONNRESET', 'ECONNREFUSED', 'EPIPE', 'ETIMEDOUT', 'ENETUNREACH', 'EHOSTUNREACH',
  'UND_ERR_SOCKET', 'UND_ERR_CONNECT_TIMEOUT', 'UND_ERR_HEADERS_TIMEOUT', 'UND_ERR_BODY_TIMEOUT'
]);
const activeWrites = new Map();

function retryAfterMs(value) {
  if (!value) return 0;
  if (/^\d+(\.\d+)?$/.test(value)) return Number(value) * 1000;
  return Math.max(0, (Date.parse(value) || 0) - Date.now());
}

async function requestJson(path, options, label, timeoutMs, canRetry) {
  const base = centralApiUrl().replace(/\/+$/, '').replace(/\/api$/i, '');
  const secret = String(process.env.BOT_SYNC_SECRET || '').trim();
  if (!base || !secret) throw new Error('Sincronização indisponível: configure NERO_BOT_API (ou CENTRAL_API_URL) e BOT_SYNC_SECRET no Nero Bot.');
  const headers = { ...options.headers, 'X-Bot-Secret': secret };
  // Uma conexão lenta não deve segurar a fila de servidores por três timeouts inteiros.
  const deadline = Date.now() + timeoutMs + 3000;
  for (let attempt = 1; ; attempt++) {
    let response;
    try {
      const remaining = Math.max(1, Math.min(timeoutMs, deadline - Date.now()));
      response = await fetch(base + path, { ...options, headers, signal: AbortSignal.timeout(remaining) });
      if (!response.ok) {
        const body = await response.text().catch(() => '');
        let detail;
        try { detail = JSON.parse(body)?.error; } catch { /* Um proxy pode devolver HTML. */ }
        throw new Error('HTTP ' + response.status + (typeof detail === 'string' ? ': ' + detail.slice(0, 180) : ''));
      }
      const body = await response.text();
      if (!body && options.method === 'POST') return {};
      try { return JSON.parse(body); } catch { throw new Error('Resposta JSON inválida.'); }
    } catch (error) {
      const code = error.cause?.code || error.code;
      const network = transientCode.has(code) || error.name === 'TimeoutError' ||
        (error instanceof TypeError && error.message === 'fetch failed' && !code);
      const retryable = response && !response.ok ? transientStatus.has(response.status) : network;
      const delay = Math.max(500 * attempt, retryAfterMs(response?.headers?.get?.('retry-after')));
      const reason = typeof code === 'string' ? error.message + ' (' + code + ')' : error.message;
      const failure = new Error(label + ' · tentativa ' + attempt + ': ' + reason, { cause: error });
      if (attempt >= 3 || !retryable || !canRetry() || Date.now() + delay >= deadline) throw failure;
      await new Promise(resolve => setTimeout(resolve, delay));
      if (!canRetry() || Date.now() >= deadline) throw failure;
    }
  }
}

function getSiteSettings(guildId) {
  return requestJson('/api/bot-config?guildId=' + encodeURIComponent(guildId), { method: 'GET' },
    'bot-config · servidor ' + guildId, 15000, () => true);
}

async function post(data, { retrySnapshot = false } = {}) {
  const group = data.type === 'member' ? 'members' : data.type;
  const key = data.guildId + '/' + group;
  // Uma alteração mais nova (por exemplo, uma justificativa aprovada no Discord)
  // invalida o reenvio do lote antigo, mesmo se a nova requisição já terminou.
  const write = Symbol();
  activeWrites.set(key, write);
  const label = 'bot-sync/' + data.type + ' · servidor ' + data.guildId;
  try {
    const result = await requestJson('/api/bot-sync', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data)
    }, label, 20000, () => retrySnapshot && activeWrites.get(key) === write);
    if (result?.ok === false) throw new Error(label + ': ' + (result.error || 'A API recusou a sincronização.'));
    return result;
  } finally {
    if (activeWrites.get(key) === write) activeWrites.delete(key);
  }
}

module.exports = { centralApiUrl, getSiteSettings, post };
