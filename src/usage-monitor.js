'use strict';
const store = require('./store');
const {official} = require('./official-status-logic');
const {privateChannel, invite} = require('./server-directory');
const mentions = {parse: []};
const text = content => ({type:10, content});
const row = (...components) => ({type:1, components});
const systems = new Map(Object.entries({
  'nero-reg':'Registro', recruit:'Recrutamento', metas:'Metas', n41:'Atendimento',
  bp:'Bate-ponto', just:'Justificativas', nero_music:'Música', bl:'Boletim',
  nh:'Hierarquia', hw:'Advertências', wel:'Boas-vindas', ga:'Auditoria',
  nx:'Provas', nc:'Competições', m42:'Reuniões', cfg:'Configurações'
}));
const actions = new Map(Object.entries({
  submit:'Enviar', approve:'Aprovar', reject:'Reprovar', open:'Abrir', close:'Fechar',
  claim:'Assumir', start:'Iniciar', stop:'Parar', pause:'Pausar', resume:'Continuar',
  skip:'Pular', queue:'Ver fila', settings:'Configurar', save:'Salvar'
}));

function destination(client, id, channelId) {
  const guild = client.guilds.cache.get(id);
  const ch = guild?.channels.cache.get(channelId);
  if (!ch || !guild.members.me || !ch.permissionsFor(guild.members.me)?.has([1024n,2048n])) return;
  if (privateChannel(ch,id,guild.ownerId,client.user.id)) return ch;
}

async function panel(i, errors) {
  const data = store.get(i.guildId);
  let cfg = data.usageMonitor || {};
  if (i.customId) {
    const select = i.customId === 'usage:channel' && i.isChannelSelectMenu();
    const pause = i.customId === 'usage:pause' && i.isButton();
    const resume = i.customId === 'usage:resume' && i.isButton();
    const channelId = select ? i.values[0] : cfg.channelId;
    if ((!select && !pause && !resume) || (!pause && !destination(i.client,i.guildId,channelId))) {
      return i.reply({flags:64, content:'Escolha um canal de texto privado para administradores. Negue Ver canal para @everyone e permita ao NERO ver e enviar mensagens.'});
    }
    const old = data.usageMonitor;
    cfg = data.usageMonitor = {channelId, enabled:!pause};
    try { store.save(); } catch (err) { data.usageMonitor = old; throw err; }
  }
  const valid = cfg.channelId && destination(i.client,i.guildId,cfg.channelId);
  const state = !cfg.enabled ? '⏸️ Pausado' : valid ? '🟢 Ativo' : '⚠️ Canal indisponível';
  const target = cfg.channelId ? ' · <#'+cfg.channelId+'>' : '';
  const bug = errors.enabled && errors.channelId ? '<#'+errors.channelId+'>' : 'sem canal ativo';
  const body = {allowedMentions:mentions, components:[{type:17,accent_color:0x6379ff,components:[
    text('## 📡 NERO • Monitoramento\n'+state+target+'\nSelecione um canal privado para ativar os envios de todos os servidores. Cada registro mostra o servidor e a ação solicitada.'),
    row({type:8,custom_id:'usage:channel',channel_types:[0],placeholder:'Escolher canal e ativar'}),
    row({type:2,style:cfg.enabled?2:3,custom_id:cfg.enabled?'usage:pause':'usage:resume',
      label:cfg.enabled?'Pausar envios':'Retomar envios',disabled:!cfg.channelId}),
    text('-# 🐞 Alertas de erro • '+bug+' · /configurarmonitoramento')
  ]}]};
  return i.customId ? i.update(body) : i.reply({...body,flags:32768|64});
}

// Somente rótulos conhecidos. Nunca enviar argumentos, respostas ou IDs internos.
function describe(event, message) {
  if (message) return /^!play(?:\s|$)/i.test(event.content || '') ? 'Música • !play' : null;
  if (event.isChatInputCommand()) return event.commandName === 'monitoramento' ? null : '/'+event.commandName;
  if (!event.isMessageComponent?.() && !event.isModalSubmit?.()) return null;
  const [prefix, action] = (event.customId || '').split(':');
  if (prefix === 'usage') return null;
  const type = event.isModalSubmit() ? 'Formulário enviado' : event.isButton() ? 'Botão' : 'Menu';
  return [systems.get(prefix) || 'NERO',type,actions.get(action)].filter(Boolean).join(' • ');
}

async function record(client,event,message) {
  const id = process.env.NERO_OFFICIAL_GUILD_ID?.trim();
  if (!official(id) || !event.guild || (event.author || event.user)?.bot || event.webhookId) return;
  const cfg = store.peek(id)?.usageMonitor;
  if (!cfg?.enabled) return;
  const label = describe(event,message);
  if (!label) return;
  const ch = destination(client,id,cfg.channelId);
  if (!ch) return;
  const g = event.guild;
  const name = g.name.replace(/[\r\n`*_~<>@|\[\]\\]/g,' ');
  const items = [text('### 📡 '+name+'\n**'+label+'**\n-# Servidor '+g.id+' • <t:'+Math.floor(event.createdTimestamp/1000)+':T>')];
  const links = [];
  const url = invite(g);
  if (url) links.push({type:2,style:5,label:'Entrar no servidor',url});
  if (event.channelId) links.push({type:2,style:5,label:'Abrir canal',url:'https://discord.com/channels/'+g.id+'/'+event.channelId});
  if (links.length) items.push(row(...links));
  await ch.send({flags:32768,allowedMentions:mentions,components:[{type:17,accent_color:0x36c9a1,components:items}]});
}

function install(client) {
  for (const kind of ['interactionCreate','messageCreate']) {
    client.on(kind,event => record(client,event,kind==='messageCreate')
      .catch(err => console.warn('[NERO] Falha no envio de atividade',err.code || err.name)));
  }
}
module.exports = {install,panel};
