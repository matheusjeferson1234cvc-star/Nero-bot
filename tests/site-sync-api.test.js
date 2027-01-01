'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { post, getSiteSettings } = require('../src/site-sync-api');

const guildId = '100000000000000001';
const snapshot = { retrySnapshot: true };
process.env.NERO_BOT_API = 'https://nero.test/api/';
process.env.BOT_SYNC_SECRET = 'teste-local';

function disconnected() {
  return new TypeError('fetch failed', { cause: Object.assign(new Error('socket closed'), { code: 'ECONNRESET' }) });
}

test('repete somente o lote de pontos após perder a resposta de uma gravação', async t => {
  const card = { cardId: 'a:1', durationMinutes: 35 };
  const rows = new Map();
  const requests = [];
  t.mock.method(global, 'fetch', async (url, options) => {
    assert.equal(url, 'https://nero.test/api/bot-sync');
    assert.equal(options.headers['X-Bot-Secret'], 'teste-local');
    requests.push(options);
    for (const row of JSON.parse(options.body).cards) rows.set(row.cardId, row.durationMinutes);
    if (requests.length === 1) {
      return new Response(new ReadableStream({ start(controller) { controller.error(disconnected()); } }));
    }
    return Response.json({ ok: true });
  });
  assert.deepEqual(await post({ type: 'cards', guildId, cards: [card] }, snapshot), { ok: true });
  assert.equal(requests.length, 2);
  assert.equal(requests[0].body, requests[1].body);
  assert.notEqual(requests[0].signal, requests[1].signal);
  assert.deepEqual([...rows], [['a:1', 35]]);
});

test('leitura de configuração recupera HTTP 503', async t => {
  let attempts = 0;
  const fetch = t.mock.method(global, 'fetch', async url => {
    assert.equal(url, 'https://nero.test/api/bot-config?guildId=' + guildId);
    return ++attempts === 1 ? new Response(null, { status: 503 }) : Response.json({ timeOff: {} });
  });
  assert.deepEqual(await getSiteSettings(guildId), { timeOff: {} });
  assert.equal(fetch.mock.callCount(), 2);
});

test('falha persistente informa servidor, operação, tentativas e causa de rede', async t => {
  const fetch = t.mock.method(global, 'fetch', async () => { throw disconnected(); });
  await assert.rejects(post({ type: 'attendance', guildId, days: [] }, snapshot), error => {
    assert.match(error.message, new RegExp('bot-sync/attendance.*' + guildId + '.*tentativa 3.*ECONNRESET'));
    assert.ok(!error.message.includes(process.env.BOT_SYNC_SECRET));
    return true;
  });
  assert.equal(fetch.mock.callCount(), 3);
});

test('credenciais recusadas, resposta inválida e Retry-After longo não geram reenvios imediatos', async t => {
  const responses = [
    Response.json({ error: 'Não autorizado' }, { status: 401 }),
    new Response('inválido'), Response.json({ ok: false, error: 'Revisão recusada' }),
    new Response(null, { status: 429, headers: { 'Retry-After': '120' } })
  ];
  const fetch = t.mock.method(global, 'fetch', async () => responses.shift());
  for (const message of [/HTTP 401.*Não autorizado/, /Resposta JSON inválida/, /Revisão recusada/, /HTTP 429/]) {
    await assert.rejects(post({ type: 'guild', guildId }, snapshot), message);
  }
  assert.equal(fetch.mock.callCount(), 4);
});

test('atualização de membro durante a espera invalida um lote antigo', async t => {
  let cancelOld;
  const started = new Promise(resolve => { cancelOld = resolve; });
  const events = [];
  t.mock.method(global, 'fetch', async (_url, options) => {
    const data = JSON.parse(options.body);
    events.push(data.type);
    if (data.type === 'members') {
      cancelOld();
      throw disconnected();
    }
    return new Response(null, { status: 204 });
  });
  const oldBatch = assert.rejects(post({ type: 'members', guildId, members: [] }, snapshot), /ECONNRESET/);
  await started;
  await new Promise(resolve => setImmediate(resolve));
  await post({ type: 'member', guildId, userId: '1', displayName: 'Atualizado' });
  await oldBatch;
  assert.deepEqual(events, ['members', 'member']);
});

test('envio individual não repete uma operação fora da rodada de reconciliação', async t => {
  const fetch = t.mock.method(global, 'fetch', async () => { throw disconnected(); });
  await assert.rejects(post({ type: 'registration-records', guildId, records: [] }), /tentativa 1/);
  assert.equal(fetch.mock.callCount(), 1);
});

test('syncAll continua no próximo servidor e recupera o envio de presença na mesma rodada', async t => {
  const core = require('../src/core');
  const store = require('../src/store');
  const { syncAll } = require('../src/site-sync');
  const secondId = '100000000000000002';
  const states = new Map([guildId, secondId].map(id => [id, core.padGuild(core.defaultGuild())]));
  const day = { date: '2027-01-01', userId: secondId, shift: 'manha', status: 'cumpriu', minutes: 60 };
  states.get(secondId).attendance.days.example = day;
  t.mock.method(store, 'get', id => states.get(id));
  t.mock.method(store, 'save', () => {});
  t.mock.method(require('../src/resource-guard'), 'scan', async () => {});
  t.mock.method(require('../src/member-snapshot'), 'fetchMembers', async () => new Map());
  const errors = [];
  t.mock.method(console, 'error', (...parts) => errors.push(parts.join(' ')));
  const sent = [];
  let days = 0;
  t.mock.method(global, 'fetch', async (_url, options) => {
    if (options.method === 'GET') return Response.json({ timeOff: {} });
    const data = JSON.parse(options.body);
    sent.push([data.guildId, data.type]);
    if (data.guildId === guildId) return new Response(null, { status: 401 });
    if (data.type === 'attendance') {
      assert.deepEqual(data.days, [day]);
      if (++days === 1) throw disconnected();
    }
    return Response.json({ ok: true });
  });
  const guilds = new Map([guildId, secondId].map(id => [id, { id, name: 'Guild ' + id, members: { cache: new Map() } }]));
  await syncAll({ guilds: { cache: guilds } });
  assert.equal(errors.length, 1);
  assert.match(errors[0], /Central de Horas.*Guild .*bot-sync\/guild.*HTTP 401/);
  assert.equal(days, 2);
  assert.equal(sent.filter(([id, type]) => id === secondId && type === 'guild').length, 1);
});
