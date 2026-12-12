'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {
  EmbedBuilder, ContainerBuilder, TextDisplayBuilder, MessageFlags
} = require('discord.js');
const branding = require('../src/server-branding');

const icon = 'https://cdn.discordapp.com/icons/123456789012345678/example.png';
const guild = {
  id: '123456789012345678',
  name: 'Servidor Itália',
  iconURL: options => {
    assert.deepEqual(options, { extension: 'png', size: 256 });
    return icon;
  },
  channels: { cache: new Map() }
};

test('embeds públicos recebem o ícone do servidor atual como thumbnail', () => {
  const original = { embeds: [new EmbedBuilder().setTitle('Aviso')] };
  const result = branding.decoratePayload(original, guild);
  assert.notEqual(result, original);
  assert.equal(result.embeds[0].toJSON().thumbnail.url, icon);
  assert.equal(original.embeds[0].toJSON().thumbnail, undefined);
});

test('painéis Components V2 recebem a foto do servidor sem perder conteúdo', () => {
  const container = new ContainerBuilder().addTextDisplayComponents(
    new TextDisplayBuilder().setContent('Painel original')
  );
  const result = branding.decoratePayload({ components: [container], flags: MessageFlags.IsComponentsV2 }, guild);
  const json = result.components[0].toJSON();
  const serialized = JSON.stringify(json);
  assert.match(serialized, /Painel original/);
  assert.ok(serialized.includes(icon));
});

test('respostas efêmeras não recebem a identidade visual pública', () => {
  const payload = { content: 'Configuração privada', flags: MessageFlags.Ephemeral };
  assert.equal(branding.decoratePayload(payload, guild), payload);
});

test('servidor sem ícone mantém a mensagem original sem erro', () => {
  const payload = { embeds: [new EmbedBuilder().setTitle('Aviso')] };
  assert.equal(branding.decoratePayload(payload, { name: 'Sem foto', iconURL: () => null }), payload);
});

test('canal do servidor aplica a identidade automaticamente em envios públicos', async () => {
  let sent;
  const channel = { send: async payload => { sent = payload; return 'ok'; } };
  branding.wrapChannel(channel, guild);
  await channel.send({ embeds: [new EmbedBuilder().setTitle('Registro')] });
  assert.equal(sent.embeds[0].toJSON().thumbnail.url, icon);
});

test('servidores diferentes recebem ícones diferentes sem compartilhar a identidade', () => {
  const first = branding.decoratePayload(
    { embeds: [new EmbedBuilder().setTitle('Aviso')] },
    guild
  );
  const secondIcon = 'https://cdn.discordapp.com/icons/987654321098765432/other.png';
  const second = branding.decoratePayload(
    { embeds: [new EmbedBuilder().setTitle('Aviso')] },
    { id: '987654321098765432', name: 'Servidor Japão', iconURL: () => secondIcon }
  );
  assert.equal(first.embeds[0].toJSON().thumbnail.url, icon);
  assert.equal(second.embeds[0].toJSON().thumbnail.url, secondIcon);
});

test('mensagens públicas de texto preservam o conteúdo e mostram a identidade do servidor', () => {
  const result = branding.decoratePayload({ content: 'Aviso importante' }, guild);
  assert.equal(result.content, 'Aviso importante');
  assert.equal(result.embeds[0].toJSON().author.icon_url, icon);
  assert.equal(result.embeds[0].toJSON().author.name, 'Servidor Itália');
});

test('preserva a miniatura original do módulo e acrescenta a identidade do servidor', () => {
  const originalThumbnail = 'https://cdn.example.com/report.png';
  const result = branding.decoratePayload({
    embeds: [new EmbedBuilder().setTitle('Relatório').setThumbnail(originalThumbnail)]
  }, guild);
  const embed = result.embeds[0].toJSON();
  assert.equal(embed.thumbnail.url, originalThumbnail);
  assert.equal(embed.author.icon_url, icon);
});

test('mensagens editadas depois continuam usando o ícone do servidor correto', async () => {
  let edited;
  const message = {
    edit: async payload => { edited = payload; return message; }
  };
  const channel = { send: async () => message };
  branding.wrapChannel(channel, guild);
  const sent = await channel.send({ content: 'Aviso inicial' });
  await sent.edit({ content: 'Aviso atualizado' });
  assert.equal(edited.content, 'Aviso atualizado');
  assert.equal(edited.embeds[0].toJSON().author.icon_url, icon);
});

test('mensagens enviadas como texto simples também recebem a identidade do servidor', () => {
  const result = branding.decoratePayload('Mensagem simples', guild);
  assert.equal(result.content, 'Mensagem simples');
  assert.equal(result.embeds[0].toJSON().author.icon_url, icon);
});
