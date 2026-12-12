'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const branding = require('../src/server-branding');

const icon = 'https://cdn.discordapp.com/icons/123456789012345678/example.png';

function makeGuild({ avatar = null, iconUrl = icon } = {}) {
  return {
    id: '123456789012345678',
    name: 'Servidor Japão',
    iconURL: () => iconUrl,
    members: {
      me: {
        avatar,
        avatarURL: () => avatar ? 'https://cdn.discordapp.com/guilds/123/avatars/current.png' : null
      },
      fetchMe: async () => null
    }
  };
}

test('o ícone do servidor é resolvido sem alterar mensagens ou painéis', () => {
  const guild = makeGuild();
  assert.equal(branding.serverIcon(guild), icon);
  assert.equal(branding.serverIcon({ iconURL: () => null }), null);
});

test('o Nero aplica o ícone do servidor como avatar do próprio membro naquele servidor', async () => {
  const guild = makeGuild();
  const calls = [];
  const client = { rest: { patch: async (...args) => calls.push(args) } };
  const originalFetch = global.fetch;
  global.fetch = async () => new Response(Buffer.from('imagem-do-servidor'), {
    status: 200,
    headers: { 'content-type': 'image/png' }
  });
  try {
    const result = await branding.syncGuildAvatar(client, guild);
    assert.deepEqual(result, { changed: true });
    assert.equal(calls.length, 1);
    assert.equal(calls[0][0], '/guilds/123456789012345678/members/%40me');
    assert.match(calls[0][1].body.avatar, /^data:image\/png;base64,/);
    assert.equal(Buffer.from(calls[0][1].body.avatar.split(',')[1], 'base64').toString(), 'imagem-do-servidor');
  } finally {
    global.fetch = originalFetch;
  }
});

test('não envia atualização quando o avatar do servidor já corresponde ao ícone', async () => {
  const guild = makeGuild({ avatar: 'already-set' });
  const client = { rest: { patch: async () => assert.fail('Não deveria atualizar um avatar igual') } };
  const originalFetch = global.fetch;
  global.fetch = async () => new Response(Buffer.from('mesma-imagem'), { status: 200 });
  try {
    const result = await branding.syncGuildAvatar(client, guild);
    assert.deepEqual(result, { changed: false, reason: 'already-current' });
  } finally {
    global.fetch = originalFetch;
  }
});

test('remove somente o avatar personalizado do Nero quando o servidor fica sem ícone', async () => {
  const guild = makeGuild({ avatar: 'custom-avatar', iconUrl: null });
  const calls = [];
  const client = { rest: { patch: async (...args) => calls.push(args) } };
  const result = await branding.syncGuildAvatar(client, guild);
  assert.deepEqual(result, { changed: true, cleared: true });
  assert.deepEqual(calls, [[
    '/guilds/123456789012345678/members/%40me',
    { body: { avatar: null } }
  ]]);
});
