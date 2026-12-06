'use strict';
const {SlashCommandBuilder,PermissionFlagsBits,MessageFlags,ButtonStyle}=require('discord.js');
const store=require('./store');
const data=require('./boletins-data');
const ui=require('./boletins-ui');
const command=new SlashCommandBuilder().setName('painelboletim').setDescription('Publicar a Central de Boletins RP').setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild);
const drafts=new Map();
const key=i=>i.guildId+':'+i.user.id;
const safe=v=>String(v||'—').replaceAll('@','@​').slice(0,1400);
const money=v=>'R$ '+Number(v||0).toLocaleString('pt-BR');
function config(g){g.boletins??={};const s=g.boletins;if(!s.prisonChannelId&&s.outputChannelId)s.prisonChannelId=s.outputChannelId;if(!s.vehicleChannelId&&s.outputChannelId)s.vehicleChannelId=s.outputChannelId;s.prisonChannelId??=null;s.vehicleChannelId??=null;s.maxMinutes=Number.isInteger(s.maxMinutes)&&s.maxMinutes>0?s.maxMinutes:120;s.records=Array.isArray(s.records)?s.records:[];s.nextPrison=Number.isInteger(s.nextPrison)&&s.nextPrison>0?s.nextPrison:1;s.nextVehicle=Number.isInteger(s.nextVehicle)&&s.nextVehicle>0?s.nextVehicle:1;return s;}
function admin(i){return Boolean(i.memberPermissions?.has(PermissionFlagsBits.ManageGuild));}
async function ephemeral(i,payload){const flags=(payload.flags||0)|MessageFlags.Ephemeral;if(i.deferred)return i.editReply({...payload,flags});if(i.replied)return i.followUp({...payload,flags});return i.reply({...payload,flags});}
async function publish(i){if(!admin(i))return ephemeral(i,{content:'Somente administradores podem publicar o painel.'});const g=store.get(i.guildId);config(g);if(!i.channel?.send)return ephemeral(i,{content:'Não foi possível publicar neste canal.'});const msg=await i.channel.send(ui.panel());g.boletins.panel={channelId:i.channel.id,messageId:msg.id};store.save();return ephemeral(i,{content:'✅ Painel publicado neste canal. Configure os dois canais de destino pela engrenagem ⚙️.'});}
function getDraft(i){const d=drafts.get(key(i));if(!d)return null;if(Date.now()-d.createdAt>15*60*1000){drafts.delete(key(i));return null;}return d;}
function setDraft(i,d){d.createdAt=Date.now();drafts.set(key(i),d);return d;}
function parseImages(value){const urls=String(value||'').split(/[\s,;]+/).filter(Boolean);if(urls.length>2)throw Error('Informe no máximo duas imagens.');for(const raw of urls){let u;try{u=new URL(raw);}catch{throw Error('Um dos links de imagem é inválido.');}if(u.protocol!=='https:')throw Error('Os links das imagens precisam usar HTTPS.');}return urls;}
function calcBody(result,quantities){const rows=result.articles.map(a=>'• **Art. '+a.id+' — '+a.name+'** · '+a.normal+' min');return rows.join('\n')+'\n\n**Tempo calculado automaticamente:** '+result.minutes+' min\n**Multa:** '+money(result.fine)+'\n**Fiança:** '+money(result.bail)+(result.capApplied?'\n⚠️ Limite configurado aplicado: '+result.minutes+' min (total bruto '+result.rawMinutes+' min).':'')+(quantities?'\n**Itens e quantidades:** '+safe(quantities):'');}
async function sendRecord(i,type,title,body,images){const g=store.get(i.guildId),s=config(g),channelId=type==='BP'?s.prisonChannelId:s.vehicleChannelId;if(!channelId)return ephemeral(i,{content:'⚠️ O canal de publicação deste tipo ainda não foi configurado. Peça a um administrador para abrir ⚙️ no painel.'});await i.deferReply({flags:MessageFlags.Ephemeral});let ch;try{ch=await i.guild.channels.fetch(channelId);}catch{}if(!ch?.isTextBased()||!ch.send)return i.editReply({content:'O canal configurado não está acessível. Revise as configurações do painel.'});const protocol=(type==='BP'?'BP-':'AV-')+String(type==='BP'?s.nextPrison++:s.nextVehicle++).padStart(6,'0');const createdAt=Date.now();const actorId=i.user.id;const full='**Protocolo:** '+protocol+'\n**Data:** '+new Date(createdAt).toLocaleString('pt-BR')+'\n**Responsável pelo registro:** <@'+actorId+'>\n\n'+body;await ch.send(ui.output(title,full,images));s.records.push({protocol,type:type==='BP'?'Prisão':'Apreensão de veículo',actorId,createdAt,channelId:ch.id,summary:String(body).replace(/\\*\\*/g,'').slice(0,420),images});if(s.records.length>100)s.records=s.records.slice(-100);store.save();drafts.delete(key(i));return i.editReply({content:'✅ Boletim **'+protocol+'** publicado em <#'+ch.id+'>.'});}
async function handle(i){
 if(i.isChatInputCommand()&&i.commandName==='painelboletim'){await publish(i);return true;}
 if(!i.customId?.startsWith('bl:'))return false;
 const parts=i.customId.split(':'),action=parts[1],arg=parts[2];const g=store.get(i.guildId),s=config(g);
 if(i.isButton()){
  if(action==='home')return ephemeral(i,ui.v2('📋 CENTRAL DE BOLETINS','Use os dois botões do painel para iniciar um registro.'));
  if(action==='prison'){setDraft(i,{type:'BP',selected:[]});return ephemeral(i,ui.categories());}
  if(action==='vehicle'){setDraft(i,{type:'AV',stage:'first'});return i.showModal(ui.vehicleFirstModal());}
  if(action==='more'){const d=getDraft(i);if(!d||d.type!=='BP')return ephemeral(i,{content:'Sua seleção expirou. Comece novamente pelo painel.'});return ephemeral(i,ui.categories());}
  if(action==='details'){const d=getDraft(i);if(!d||d.type!=='BP'||!d.selected.length)return ephemeral(i,{content:'Selecione ao menos um artigo e tente novamente.'});return i.showModal(ui.prisonModal());}
  if(action==='config'){if(!admin(i))return ephemeral(i,{content:'Somente administradores podem configurar.'});return ephemeral(i,ui.config(s));}
  if(action==='setchannel'){if(!admin(i))return ephemeral(i,{content:'Somente administradores podem configurar.'});return ephemeral(i,ui.channelPicker(arg==='vehicle'?'vehicle':'prison'));}
  if(action==='setcap'){if(!admin(i))return ephemeral(i,{content:'Somente administradores podem configurar.'});return i.showModal(ui.capModal(s.maxMinutes));}
  if(action==='history'){if(!admin(i))return ephemeral(i,{content:'Somente administradores podem consultar o histórico.'});return ephemeral(i,ui.history(s.records));}
 }
 if(i.isAnySelectMenu()){
  if(action==='category')return ephemeral(i,ui.articles(i.values[0]));
  if(action==='articles'){const d=getDraft(i);if(!d||d.type!=='BP')return ephemeral(i,{content:'Seleção expirada. Reabra o boletim.'});d.selected=[...new Set([...d.selected,...i.values])];return ephemeral(i,ui.selected(d.selected));}
  if(action==='channel'){if(!admin(i))return ephemeral(i,{content:'Somente administradores podem configurar.'});if(arg==='vehicle')s.vehicleChannelId=i.values[0];else s.prisonChannelId=i.values[0];store.save();return ephemeral(i,ui.config(s));}
 }
 if(i.isModalSubmit()){
  if(action==='capmodal'){if(!admin(i))return ephemeral(i,{content:'Somente administradores podem configurar.'});const n=Number(i.fields.getTextInputValue('minutes'));if(!Number.isInteger(n)||n<1||n>1000)return ephemeral(i,{content:'Informe um limite inteiro entre 1 e 1000 minutos.'});s.maxMinutes=n;store.save();return ephemeral(i,ui.config(s));}
  if(action==='prisonmodal'){const d=getDraft(i);if(!d||d.type!=='BP'||!d.selected.length)return ephemeral(i,{content:'Sua seleção expirou. Inicie novamente.'});const images=parseImages(i.fields.getTextInputValue('evidence'));const q=i.fields.getTextInputValue('items').trim(),quantities={};for(const part of q.split(/[;,\n]/)){const m=part.match(/(?:art\.?\s*)?(04|28)\s*[:=]\s*(\d+)/i);if(m)quantities[m[1]]=Number(m[2]);}const result=data.calculate(d.selected,'normal',quantities,s.maxMinutes);const body='**Personagem:** '+safe(i.fields.getTextInputValue('person'))+'\n**Agentes envolvidos:** '+safe(i.fields.getTextInputValue('officers'))+'\n**Descrição da ocorrência:** '+safe(i.fields.getTextInputValue('description'))+'\n\n**Artigos e cálculo**\n'+calcBody(result,q);return sendRecord(i,'BP','📄 BOLETIM DE PRISÃO',body,images);}
  if(action==='vehiclefirst'){const d=getDraft(i);if(!d||d.type!=='AV')return ephemeral(i,{content:'Formulário expirado. Recomece pelo painel.'});d.vehicle={owner:i.fields.getTextInputValue('owner'),ownerId:i.fields.getTextInputValue('ownerId'),model:i.fields.getTextInputValue('model'),plate:i.fields.getTextInputValue('plate'),color:i.fields.getTextInputValue('color')};d.stage='second';return i.showModal(ui.vehicleSecondModal());}
  if(action==='vehiclesecond'){const d=getDraft(i);if(!d||d.type!=='AV'||d.stage!=='second')return ephemeral(i,{content:'Formulário expirado. Recomece pelo painel.'});const images=parseImages(i.fields.getTextInputValue('evidence'));const v=d.vehicle;const body='**Proprietário:** '+safe(v.owner)+'\n**ID do personagem:** '+safe(v.ownerId)+'\n**Modelo:** '+safe(v.model)+'\n**Placa:** '+safe(v.plate)+'\n**Cor:** '+safe(v.color)+'\n**Agentes envolvidos:** '+safe(i.fields.getTextInputValue('officers'))+'\n**Motivo da apreensão:** '+safe(i.fields.getTextInputValue('reason'))+'\n**Observações:** '+safe(i.fields.getTextInputValue('notes'));return sendRecord(i,'AV','🚘 BOLETIM DE APREENSÃO DE VEÍCULO',body,images);}
 }
 return false;
}
module.exports={command,commands:[command],handle};
