'use strict';
const crypto = require('node:crypto');
const D = require('discord.js');
const store = require('./store');
const L = require('./official-status-logic');
const MAX_PER_MINUTE = 8, DEDUPE_MS = 300000;
const recent = new Map();
let clientRef = null, minuteWindow = { start: 0, count: 0 };
const mentions = { parse: [], users: [], roles: [], repliedUser: false };
const fence = String.fromCharCode(96).repeat(3);

function config(guildId) {
  const guild = store.get(guildId);
  guild.errorMonitor ??= { enabled: true, channelId: null };
  guild.errorMonitor.enabled ??= true;
  guild.errorMonitor.channelId ??= null;
  return guild.errorMonitor;
}
function sanitize(value, limit = 3500) {
  let s = String(value ?? 'Erro sem detalhes');
  s = s.replace(/(Bot\s+)[A-Za-z0-9._-]{20,}/gi, '$1[REDACTED]')
    .replace(/(token|password|secret|service_role|apikey|api_key)(\s*[:=]\s*)[^\s,;]+/gi, '$1$2[REDACTED]')
    .replace(/([?&](?:token|key|secret|password)=)[^&\s]+/gi, '$1[REDACTED]');
  return s.length > limit ? s.slice(0, limit - 20) + '\n… [cortado]' : s;
}
function details(error) {
  if (error instanceof Error) return { message: sanitize(error.message, 1000), stack: sanitize(error.stack || error.message, 3500) };
  let raw; try { raw = typeof error === 'string' ? error : JSON.stringify(error); } catch { raw = String(error); }
  return { message: sanitize(raw, 1000), stack: sanitize(raw, 3500) };
}
function embedFor({ system = 'NERO BOT', source, error, guildId, guildName, event, forwardedBy = 'Nero Bot • Monitoramento automático' }) {
  const d = details(error), safe = s => s.replaceAll(fence, "'''");
  const normalizedSystem = String(system).toUpperCase() === 'NERO SITE' ? 'NERO SITE' : 'NERO BOT';
  const id = String(guildId || '');
  let origin = 'Sem servidor identificado';
  if (/^\d{17,20}$/.test(id)) {
    const name = guildName || clientRef?.guilds?.cache?.get(id)?.name;
    const label = name ? sanitize(name, 120).replace(/[\r\n`]/g, ' ').trim() : '';
    origin = (label ? '`' + label + '`' : 'Nome indisponível') + '\nID: `' + id + '`';
  }
  const embed = new D.EmbedBuilder().setColor(0xef4444)
    .setTitle('🚨 ALERTA DE ERRO • ' + normalizedSystem)
    .setDescription('Falha detectada e encaminhada automaticamente pelo monitoramento do Nero.')
    .addFields(
      { name: 'Servidor de origem', value: origin, inline: false },
      { name: 'Sistema afetado', value: normalizedSystem, inline: true },
      { name: 'Origem técnica', value: sanitize(source || 'Processo principal', 200), inline: true },
      { name: 'Evento', value: sanitize(event || 'Erro capturado', 200), inline: true },
      { name: 'Encaminhado por', value: sanitize(forwardedBy, 200), inline: true },
      { name: 'Horário', value: '<t:' + Math.floor(Date.now() / 1000) + ':F>', inline: false },
      { name: 'Mensagem', value: fence + '\n' + safe(d.message).slice(0, 1000) + '\n' + fence, inline: false },
      { name: 'Detalhes técnicos', value: fence + '\n' + safe(d.stack).slice(0, 950) + '\n' + fence, inline: false }
    ).setFooter({ text: 'NERO • Central de monitoramento' });
  return embed;
}
async function send(client, payload) {
  const guildId = String(process.env.NERO_OFFICIAL_GUILD_ID || '').trim();
  if (!L.official(guildId) || !client) return false;
  const cfg = config(guildId);
  if (!cfg.enabled || !cfg.channelId) return false;
  const guild = client.guilds.cache.get(guildId);
  if (!guild) return false;
  const channel = await guild.channels.fetch(cfg.channelId).catch(() => null);
  if (!channel || channel.guildId !== guildId || !channel.isTextBased() || !channel.send) return false;
  await channel.send({ embeds: [payload], allowedMentions: mentions });
  return true;
}
async function report(error, options = {}) {
  if (!clientRef) return false;
  const d = details(error), source = options.source || 'Processo principal';
  const system = String(options.system || 'NERO BOT').toUpperCase() === 'NERO SITE' ? 'NERO SITE' : 'NERO BOT';
  const key = crypto.createHash('sha256').update(system + '|' + (options.guildId || '') + '|' + source + '|' + d.message + '|' + d.stack).digest('hex');
  const now = Date.now();
  for (const [id, at] of recent) if (now - at > DEDUPE_MS) recent.delete(id);
  if (recent.has(key)) return false;
  if (now - minuteWindow.start >= 60000) minuteWindow = { start: now, count: 0 };
  if (minuteWindow.count >= MAX_PER_MINUTE) return false;
  minuteWindow.count++; recent.set(key, now);
  try { return await send(clientRef, embedFor({ ...options, system, source, error })); }
  catch (sendError) { console.error('[Nero Error Monitor] Falha ao publicar alerta:', sanitize(sendError.message, 300)); return false; }
}
async function handle(i) {
  if (!i?.isChatInputCommand?.()) return false;
  const name = i.commandName;
  if (!['configurarmonitoramento', 'monitoramento', 'testemonitoramento'].includes(name)) return false;
  const officialId = String(process.env.NERO_OFFICIAL_GUILD_ID || '').trim();
  if (!L.official(i.guildId, officialId)) {
    await i.reply({ content: 'Este sistema funciona exclusivamente no servidor oficial do Nero.', flags: D.MessageFlags.Ephemeral }); return true;
  }
  if (!i.memberPermissions?.has(D.PermissionFlagsBits.Administrator)) {
    await i.reply({ content: 'Somente administradores podem gerenciar o monitoramento.', flags: D.MessageFlags.Ephemeral }); return true;
  }
  const cfg = config(officialId);
  if (name === 'configurarmonitoramento') {
    const ch = i.options.getChannel('canal');
    if (!ch || ch.guildId !== officialId || ch.type !== D.ChannelType.GuildText || !ch.send) {
      await i.reply({ content: 'Selecione um canal de texto deste servidor.', flags: D.MessageFlags.Ephemeral }); return true;
    }
    const perms = ch.permissionsFor(i.guild.members.me);
    if (!perms?.has(D.PermissionFlagsBits.ViewChannel) || !perms.has(D.PermissionFlagsBits.SendMessages) || !perms.has(D.PermissionFlagsBits.EmbedLinks)) {
      await i.reply({ content: 'O Nero precisa de Ver canal, Enviar mensagens e Incorporar links nesse canal.', flags: D.MessageFlags.Ephemeral }); return true;
    }
    cfg.channelId = ch.id; cfg.enabled = true; store.save();
    await i.reply({ content: '✅ Monitoramento configurado. Os erros capturados do bot principal serão enviados automaticamente para ' + ch.toString() + '.', flags: D.MessageFlags.Ephemeral }); return true;
  }
  if (name === 'testemonitoramento') {
    await i.deferReply({ flags: D.MessageFlags.Ephemeral });
    // Erro sintético e controlado: é capturado e reportado sem derrubar o processo.
    const simulatedError = new Error('[TESTE CONTROLADO] Falha simulada para validar os logs do Nero.');
    const ok = await report(simulatedError, { source: 'Teste controlado', event: 'simulatedError', guildId: i.guildId, guildName: i.guild?.name });
    await i.editReply(ok
      ? '✅ Erro de teste gerado e enviado ao canal de logs. O bot continua funcionando normalmente.'
      : '⚠️ O erro foi gerado, mas não foi possível publicar o alerta. Confira /monitoramento e /configurarmonitoramento.');
    return true;
  }
  await i.reply({ content: '**Monitoramento do bot principal**\nEstado: ' + (cfg.enabled && cfg.channelId ? '🟢 ativo' : '🟡 aguardando configuração') +
    '\nCanal: ' + (cfg.channelId ? '<#' + cfg.channelId + '>' : 'não configurado') +
    '\nAlertas: erros não tratados, falhas do Discord/Gateway e falhas capturadas nas interações.', flags: D.MessageFlags.Ephemeral });
  return true;
}
function install(client) {
  clientRef = client;
  client.on('error', e => report(e, { source: 'Discord.js', event: 'clientError' }));
  client.on('shardError', e => report(e, { source: 'Gateway Discord', event: 'shardError' }));
  // Uma tentativa de reconexão é um estado transitório normal do Gateway, não uma falha crítica.
  // Mantemos o registro no log do processo e aguardamos shardReady/shardResume.
  client.on('shardReconnecting', id => console.warn('[Nero Gateway] Shard ' + id + ' tentando reconectar; aguardando recuperação.'));
  client.on('shardReady', id => console.info('[Nero Gateway] Shard ' + id + ' pronto.'));
  client.on('shardResume', (id, replayedEvents) => console.info('[Nero Gateway] Shard ' + id + ' recuperado; eventos reproduzidos: ' + replayedEvents + '.'));
  // shardDisconnect indica que o socket encerrou sem reconexão automática; manter alerta para investigação.
  client.on('shardDisconnect', (e, id) => report(new Error('Shard ' + id + ' desconectado (código ' + (e?.code ?? 'desconhecido') + ').'), { source: 'Gateway Discord', event: 'shardDisconnect' }));
  process.on('unhandledRejection', e => report(e, { source: 'Node.js', event: 'unhandledRejection' }));
  process.on('uncaughtException', e => report(e, { source: 'Node.js', event: 'uncaughtException' }));
}
module.exports = { config, sanitize, embedFor, report, handle, install };
