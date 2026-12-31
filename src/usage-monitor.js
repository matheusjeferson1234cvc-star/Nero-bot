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

const kinds = {slash:'Comandos /',music:'!play',button:'Botões',menu:'Menus',modal:'Formulários'};
const defaults = Object.keys(kinds);
const button = (key,label,style=2,disabled=false)=>({type:2,style,custom_id:'usage:'+key,label,disabled});
const divider = {type:14,spacing:1,divider:true};
const privateNote = content=>({flags:64,content,allowedMentions:mentions});
const outcomes = new WeakMap();
function confirmed(i, label) { outcomes.set(i,label); }

async function panel(i, errors) {
  const data = store.get(i.guildId);
  let cfg = data.usageMonitor || {};
  const key = i.customId?.split(':')[1];
  const target = channelId => destination(i.client,i.guildId,channelId);
  if (key) {
    const next = {...cfg};
    if (key==='channel' && i.isChannelSelectMenu() || key==='resume' && i.isButton()) {
      if(key==='channel') next.channelId=i.values[0];
      if(!target(next.channelId)) return i.reply(privateNote('Escolha um canal privado para administradores. Negue Ver canal para @everyone e permita ao NERO ver e enviar mensagens.'));
      next.enabled=true;
    } else if(key==='pause' && i.isButton()) next.enabled=false;
    else if(key==='types' && i.isStringSelectMenu() && i.values.length && i.values.every(v=>defaults.includes(v))) next.types=[...i.values];
    else if(key==='user' && i.isButton()) next.hideUser=!cfg.hideUser;
    else if(key==='links' && i.isButton()) next.hideLinks=!cfg.hideLinks;
    else if((key==='preview'||key==='test') && i.isButton()) {
      const example=card(i,cfg,{system:'Registro',action:'Enviou o formulário de registro para análise.',success:true},true);
      if(key==='preview') return i.reply({...example,flags:32832});
      const ch=target(cfg.channelId);
      if(!ch) return i.reply(privateNote('Escolha um canal privado disponível para o teste.'));
      await i.deferReply({flags:64});
      if(target(cfg.channelId)!==ch || data.usageMonitor!==cfg) return i.editReply('O destino mudou. Confira a configuração.');
      const ok=await ch.send(example).then(()=>true,()=>false);
      return i.editReply(ok?'Teste enviado para <#'+ch.id+'>.':'Falha no envio. Confira as permissões do NERO.');
    } else return i.reply(privateNote('Abra /monitoramento novamente.'));
    const old=data.usageMonitor;
    cfg=data.usageMonitor=next;
    try {store.save();} catch(err) {data.usageMonitor=old;throw err;}
  }
  const state=!cfg.enabled?'⏸️ Pausado':target(cfg.channelId)?'🟢 Ativo':'⚠️ Canal indisponível';
  const selected=cfg.types || defaults;
  const channel=cfg.channelId?'<#'+cfg.channelId+'>':'Nenhum canal selecionado';
  const bug=errors.enabled && errors.channelId?'<#'+errors.channelId+'>':'sem canal ativo';
  const body={allowedMentions:mentions,components:[{type:17,accent_color:0x6379ff,components:[
    text('## 📡 NERO • Monitoramento\n'+state+'  ·  '+channel+'\nEscolha um canal privado para ativar o envio de atividades de todos os servidores.'),
    row({type:8,custom_id:'usage:channel',channel_types:[0],placeholder:'Escolher canal e ativar'}),
    divider,
    text('### Atividades recebidas\n'+selected.map(v=>kinds[v]).join('  ·  ')+'\n-# Para receber os envios de registro sem os cliques de abertura, desmarque Botões.'),
    row({type:3,custom_id:'usage:types',min_values:1,max_values:defaults.length,placeholder:'Filtrar atividades',
      options:defaults.map(value=>({value,label:kinds[value],default:selected.includes(value)}))}),
    text('### Detalhes do cartão\nUsuário '+(cfg.hideUser?'oculto':'visível')+'  ·  Links '+(cfg.hideLinks?'ocultos':'visíveis')+'\n-# As alterações são salvas automaticamente.'),
    row(button('user',cfg.hideUser?'Mostrar usuário':'Ocultar usuário'),button('links',cfg.hideLinks?'Mostrar links':'Ocultar links')),
    divider,
    row(button('preview','Prévia',1),button('test','Enviar teste',2,!cfg.channelId),
      button(cfg.enabled?'pause':'resume',cfg.enabled?'Pausar':'Retomar',cfg.enabled?2:3,!cfg.channelId)),
    text('-# 🐞 Erros • '+bug+' · /configurarmonitoramento')
  ]}]};
  return i.customId?i.update(body):i.reply({...body,flags:32832});
}

const details = new Map(Object.entries({
  'nero-reg:apply':'Clicou em “Registre-se” para abrir o formulário.',
  'nero-reg:submit':'Enviou o formulário de registro.',
  'nero-reg:approve':'Solicitou a aprovação de um registro.',
  'nero-reg:reject':'Solicitou a reprovação de um registro.',
  'nero-reg:config-log':'Selecionou o canal de análise.',
  'nero-reg:config-role':'Selecionou os cargos de aprovação.',
  'nero-reg:config-remove':'Selecionou os cargos a remover.',
  'nero-reg:config-reviewers':'Selecionou os responsáveis pela análise.',
  'nero-reg:tag':'Abriu a edição de TAG.', 'nero-reg:tagmodal':'Enviou uma alteração de TAG.',
  'nero-reg:banner':'Solicitou a edição do banner.', 'nero-reg:banner-submit':'Enviou um novo banner.',
  'metas:register':'Iniciou o envio de uma meta.', 'metas:submit':'Enviou o formulário de metas.',
  'metas:delivery-types':'Selecionou o tipo de entrega.',
  'recruit:apply':'Clicou em “Iniciar inscrição”.','recruit:candidateForm':'Enviou a inscrição no recrutamento.',
  'recruit:start':'Solicitou o início da prova.', 'n41:category':'Escolheu uma categoria de atendimento.',
  'n41:new':'Solicitou um novo atendimento.', 'n41:create':'Enviou um pedido de atendimento.',
  'n41:claim':'Solicitou assumir o ticket.', 'n41:release':'Solicitou liberar o ticket.',
  'n41:confirmClose':'Confirmou o fechamento do ticket.', 'n41:transferTo':'Solicitou transferir o ticket.',
  'bp:toggle':'Solicitou a mudança de estado do ponto.', 'bp:mine':'Consultou o próprio ponto.',
  'bp:ranking':'Solicitou o ranking de horas.', 'm42:apply':'Solicitou participação na reunião.'
}));
const slashSystems = new Map(Object.entries({
  registro:'Registro',bateponto:'Bate-ponto',fiscalizarponto:'Bate-ponto',justificativas:'Justificativas',
  atendimento:'Atendimento',reuniao:'Reuniões',presenca:'Reuniões',hierarquia:'Hierarquia',efetivos:'Hierarquia',
  competicao:'Competições',ranking:'Competições',aplicarprova:'Provas',boletim:'Boletim',metas:'Metas',
  recrutamento:'Recrutamento',boasvindas:'Boas-vindas',lock:'Moderação',unlock:'Moderação','logs-gerais':'Auditoria'
}));
function describe(event,message) {
  if(message) return /^!play(?:\s|$)/i.test(event.content||'')?{kind:'music',system:'Nero Music',action:'Utilizou o comando `!play`.'}:null;
  if(event.isChatInputCommand()){
    const name=event.commandName;
    if(name==='monitoramento')return null;
    const system=slashSystems.get(name.replace(/^painel/,'')) || (require('./music').commands.some(c=>c.name===name)?'Nero Music':'NERO');
    return {kind:'slash',system,action:'Utilizou o comando `/'+name+'`.'};
  }
  if(!event.isMessageComponent?.()&&!event.isModalSubmit?.())return null;
  const [prefix,key]=(event.customId||'').split(':');
  if(prefix==='usage'||prefix==='nerolink')return null;
  const kind=event.isModalSubmit()?'modal':event.isButton()?'button':'menu';
  const generic={button:'Acionou um botão do painel.',menu:'Selecionou uma opção do painel.',modal:'Enviou um formulário.'};
  const action=details.get(prefix+':'+key) || (actions.has(key)?'Selecionou “'+actions.get(key)+'”.':generic[kind]);
  return {kind,system:systems.get(prefix)||'NERO',action};
}

const clean = value=>String(value||'').replace(/[\r\n`*_~<>@|\[\]\\]/g,' ').slice(0,100);
function card(event,cfg,info,example=false){
  const g=event.guild, user=event.user||event.author;
  const status=example?'🧪 Exemplo • nenhum registro foi enviado':info.failed?'🔴 Falha na interação':info.success?'🟢 Executado com sucesso':'🔵 Interação recebida';
  const heading=text('## 📡 NERO • '+(example?'Teste de atividade':'Atividade detectada')+'\n'+status);
  const icon=g.iconURL?.({size:128});
  const items=[icon?{type:9,components:[heading],accessory:{type:11,media:{url:icon}}}:heading,divider];
  const lines=['🏠 **Servidor**','**'+clean(g.name)+'**  ·  `'+g.id+'`'];
  if(!cfg.hideUser && user?.username)lines.push('','👤 **Executado por**','@'+clean(user.username)+(event.member?.displayName && event.member.displayName!==user.username?'  ·  '+clean(event.member.displayName):''));
  lines.push('','⚙️ **Sistema**  ·  '+info.system,'📌 **Ação**  ·  '+info.action);
  if(event.channelId)lines.push('','📍 **Canal**  ·  '+(event.channel?.name?'#'+clean(event.channel.name):'`'+event.channelId+'`'));
  const ts=Math.floor((event.createdTimestamp||Date.now())/1000);
  lines.push('🕐 **Data e horário**  ·  <t:'+ts+':d> às <t:'+ts+':T>');
  items.push(text(lines.join('\n')));
  if(!cfg.hideLinks){
    const links=[];
    const url=invite(g);
    if(url && !g.features?.includes('INVITES_DISABLED') && !(new Date(g.incidentsData?.invitesDisabledUntil)>new Date()))
      links.push({type:2,style:5,label:'Entrar no servidor',url});
    else links.push({type:2,style:2,label:'Verificar convite',custom_id:'nerolink:'+g.id});
    if(event.channelId) links.push({type:2,style:5,label:'Acessar canal',url:'https://discord.com/channels/'+g.id+'/'+event.channelId});
    items.push(divider,row(...links));
    if(!links[0].url)items.push(text('-# Convite de suporte • verificação exclusiva do dono do NERO.'));
  }
  items.push(text('-# NERO • Central de Monitoramento'));
  return {flags:32768,allowedMentions:mentions,components:[{type:17,accent_color:example?0x6379ff:info.failed?0xed4245:info.success?0x36c9a1:0x489cf7,components:items}]};
}

async function record(client,event,message,failed=false){
  const id=process.env.NERO_OFFICIAL_GUILD_ID?.trim();
  if(!official(id)||!event.guild||(event.author||event.user)?.bot||event.webhookId)return;
  const cfg=store.peek(id)?.usageMonitor;
  if(!cfg?.enabled)return;
  const info=describe(event,message);
  if(!info||!(cfg.types||defaults).includes(info.kind))return;
  const ch=destination(client,id,cfg.channelId);
  if(!ch)return;
  const outcome=outcomes.get(event);
  if(outcome){info.action=outcome;info.success=true;}
  info.failed=failed;
  await ch.send(card(event,cfg,info));
}
function observe(client,event,message=false,failed=false){
  return record(client,event,message,failed).catch(err=>console.warn('[NERO] Falha no envio de atividade',err.code||err.name));
}
function install(client){
  client.on('messageCreate',event=>observe(client,event,true));
}
module.exports={install,panel,observe,confirmed};
