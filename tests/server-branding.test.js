'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const branding = require('../src/server-branding');
const { PermissionFlagsBits } = require('discord.js');

const icon = 'https://cdn.discordapp.com/icons/123456789012345678/example.png';

function makeGuild({ avatar = null, iconUrl = icon, nickname = null, name = 'Servidor Japão' } = {}) {
  return {
    id: '123456789012345678',
    name,
    iconURL: () => iconUrl,
    members: {
      me: {
        avatar,
        nickname,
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

test('o Nero aplica ícone e nome como perfil específico daquele servidor', async () => {
  const guild = makeGuild();
  const calls = [];
  const client = { rest: { patch: async (...args) => calls.push(args) } };
  const originalFetch = global.fetch;
  global.fetch = async () => new Response(Buffer.from('imagem-do-servidor'), {
    status: 200,
    headers: { 'content-type': 'image/png' }
  });
  try {
    const result = await branding.syncGuildProfile(client, guild);
    assert.deepEqual(result, { changed: true, fields: ['nick', 'avatar'] });
    assert.equal(calls.length, 1);
    assert.equal(calls[0][0], '/guilds/123456789012345678/members/%40me');
    assert.equal(calls[0][1].body.nick, 'Servidor Japão');
    assert.match(calls[0][1].body.avatar, /^data:image\/png;base64,/);
    assert.equal(Buffer.from(calls[0][1].body.avatar.split(',')[1], 'base64').toString(), 'imagem-do-servidor');
  } finally {
    global.fetch = originalFetch;
  }
});

test('não envia atualização quando nome e avatar já correspondem ao servidor', async () => {
  const guild = makeGuild({ avatar: 'already-set', nickname: 'Servidor Japão' });
  const client = { rest: { patch: async () => assert.fail('Não deveria atualizar um perfil igual') } };
  const originalFetch = global.fetch;
  global.fetch = async () => new Response(Buffer.from('mesma-imagem'), { status: 200 });
  try {
    const result = await branding.syncGuildProfile(client, guild);
    assert.deepEqual(result, { changed: false, reason: 'already-current' });
  } finally {
    global.fetch = originalFetch;
  }
});

test('atualiza o nome e remove o avatar personalizado quando o servidor fica sem ícone', async () => {
  const guild = makeGuild({ avatar: 'custom-avatar', iconUrl: null });
  const calls = [];
  const client = { rest: { patch: async (...args) => calls.push(args) } };
  const result = await branding.syncGuildProfile(client, guild);
  assert.deepEqual(result, { changed: true, fields: ['nick', 'avatar'] });
  assert.deepEqual(calls, [[
    '/guilds/123456789012345678/members/%40me',
    { body: { nick: 'Servidor Japão', avatar: null } }
  ]]);
});

test('limita o apelido ao máximo de 32 caracteres do Discord', async () => {
  const guild = makeGuild({ iconUrl: null, name: 'Nome de servidor muito comprido para o Discord' });
  const calls = [];
  const client = { rest: { patch: async (...args) => calls.push(args) } };
  await branding.syncGuildProfile(client, guild);
  assert.equal(calls[0][1].body.nick.length, 32);
});

test('sem Alterar apelido, atualiza apenas o avatar e explica a permissão do servidor', async t => {
  const guild = makeGuild({ avatar: 'antigo', iconUrl: null });
  const calls = [];
  const client = { rest: { patch: async (_route, { body }) => calls.push(body) } };
  const warn = t.mock.method(console, 'warn', () => {});
  guild.members.me.permissions = { has: flag => { assert.equal(flag, PermissionFlagsBits.ChangeNickname); return false; } };
  assert.deepEqual(await branding.syncGuildProfile(client, guild), {
    changed: true, fields: ['avatar'], reason: 'partial-permissions'
  });
  guild.members.me.avatar = null;
  assert.deepEqual(await branding.syncGuildProfile(client, guild), { changed: false, reason: 'missing-permissions' });
  assert.match(warn.mock.calls[0].arguments[0], /Servidor Japão.*123456789012345678.*Alterar apelido/);
  assert.deepEqual(calls, [{ avatar: null }]);
  guild.members.me.permissions.has = () => true;
  await branding.syncGuildProfile(client, guild);
  assert.deepEqual(calls[1], { nick: 'Servidor Japão' });
});

test('permissão negada no apelido não impede a atualização independente do avatar', async()=>{
 const guild=makeGuild();const calls=[];
 const client={rest:{patch:async(_route,{body})=>{calls.push(body);if(Object.keys(body).length>1||Object.hasOwn(body,'nick')){const error=new Error('Missing Permissions');error.code=50013;throw error;}}}};
 const originalFetch=global.fetch;
 global.fetch=async()=>new Response(Buffer.from('imagem-do-servidor'),{status:200,headers:{'content-type':'image/png'}});
 try{
  const result=await branding.syncGuildProfile(client,guild);
  assert.deepEqual(result,{changed:true,fields:['avatar'],reason:'partial-permissions'});
  assert.equal(calls.length,3);
 }finally{global.fetch=originalFetch;}
});
