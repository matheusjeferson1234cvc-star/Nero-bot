'use strict';
const guard=require('./resource-guard');
const {SlashCommandBuilder,PermissionFlagsBits,MessageFlags}=require('discord.js');
const store=require('./store');
const data=require('./boletins-data');
const ui=require('./boletins-ui');
const command=new SlashCommandBuilder().setName('painelboletim').setDescription('Publicar a Central de Boletins RP').setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild);
const commands=[command],drafts=new Map();
const key=i=>i.guildId+':'+i.user.id;
const safe=v=>String(v||'—').replaceAll('@','@​').slice(0,1400);
const money=v=>'R$ '+Number(v||0).toLocaleString('pt-BR');
function config(g){g.boletins??={};const s=g.boletins;if(!s.prisonChannelId&&s.outputChannelId)s.prisonChannelId=s.outputChannelId;s.prisonChannelId??=null;s.vehicleChannelId??=null;s.prisonRoleId??=null;s.vehicleRoleId??=null;s.bannerUrl??=null;s.records=Array.isArray(s.records)?s.records:[];s.nextPrison=Number.isInteger(s.nextPrison)&&s.nextPrison>0?s.nextPrison:1;s.nextVehicle=Number.isInteger(s.nextVehicle)&&s.nextVehicle>0?s.nextVehicle:1;return s;}
function admin(i){return Boolean(i.memberPermissions?.has(PermissionFlagsBits.ManageGuild));}
async function allowed(i,type){if(admin(i))return true;const s=config(store.get(i.guildId)),role=type==='BP'?s.prisonRoleId:s.vehicleRoleId;if(!role)return !(type==='BP'?s.prisonRoleIdDeleted:s.vehicleRoleIdDeleted);const m=await i.guild.members.fetch(i.user.id);return m.roles.cache.has(role);}
async function reply(i,payload){const flags=(payload.flags||0)|MessageFlags.Ephemeral;if(i.deferred)return i.editReply({...payload,flags});if(i.replied)return i.followUp({...payload,flags});return i.reply({...payload,flags});}
function draft(i){const d=drafts.get(key(i));if(!d)return null;if(Date.now()-d.createdAt>15*60_000){drafts.delete(key(i));return null;}return d;}
function saveDraft(i,d){d.createdAt=Date.now();drafts.set(key(i),d);return d;}
function imagesFrom(i){const files=i.fields.getUploadedFiles('evidence');return files?[...files.values()].map(file=>({url:file.url,name:file.name||'Evidência'})):[];}
function selectedMembers(i,field='officers'){const users=i.fields.getSelectedUsers(field);return users?.size?[...users.values()].map(user=>'<@'+user.id+'>').join(', '):'Não informado';}
function quantitiesFrom(items){const out={};for(const part of String(items||'').split(/[;,\n]/)){const m=part.match(/(?:art\.?\s*)?(04|28)\s*[:=x]\s*(\d+)/i);if(m)out[m[1]]=Math.max(0,Number(m[2]));}return out;}
function calcText(r){return r.articles.map(a=>'• **Art. '+a.id+' — '+a.name+'** · '+Math.min(Number(a.normal)||0,Number(a.reduced??a.normal)||0)+' min').join('\n')+'\n\n**Pena final:** '+r.minutes+' minutos\n**Multa:** '+money(r.fine)+'\n**Fiança:** '+money(r.bail);}
function boletimRequirements(s,type){return [guard.channel(type==='BP'?s.prisonChannelId:s.vehicleChannelId,'Canal de publicação',{permissions:['ViewChannel','SendMessages','AttachFiles']}),...((type==='BP'?s.prisonRoleIdDeleted&&!s.prisonRoleId:s.vehicleRoleIdDeleted&&!s.vehicleRoleId)?[guard.role(null,'Cargo autorizado excluído')]:[])];}
async function publish(i,type,title,body,images){const s=config(store.get(i.guildId));if(await guard.warn(i,'Boletins',boletimRequirements(s,type)))return;const channelId=type==='BP'?s.prisonChannelId:s.vehicleChannelId;if(!channelId)return i.update(ui.output('⚠️ CONFIGURAÇÃO PENDENTE','O canal deste tipo ainda não foi configurado. Peça a um administrador para abrir a engrenagem ⚙️ no painel.'));let ch;try{ch=await i.guild.channels.fetch(channelId);}catch{}if(!ch?.isTextBased()||!ch.send)return i.update(ui.output('⚠️ CANAL INDISPONÍVEL','O canal configurado não está acessível. Revise as configurações do painel.'));await i.deferUpdate();const protocol=(type==='BP'?'BP-':'AV-')+String(type==='BP'?s.nextPrison++:s.nextVehicle++).padStart(6,'0');const createdAt=Date.now(),actorId=i.user.id;const full='**Protocolo:** '+protocol+'\n**Data:** '+new Date(createdAt).toLocaleString('pt-BR')+'\n**Responsável pelo registro:** <@'+actorId+'>\n\n'+body;await ch.send(ui.output(title,full,images));s.records.push({protocol,type:type==='BP'?'Boletim de prisão':'Apreensão de veículo',actorId,createdAt,channelId:ch.id,summary:String(body).replace(/\*\*/g,'').slice(0,300),images});if(s.records.length>200)s.records=s.records.slice(-200);store.save();drafts.delete(key(i));return i.editReply(ui.output('✅ PUBLICAÇÃO CONCLUÍDA','O registro **'+protocol+'** foi publicado com sucesso em <#'+ch.id+'>.\n\nEsta janela foi finalizada e não há mais nenhuma etapa pendente.'));}
async function refreshPanel(guild){
 const g=store.get(guild.id),s=config(g),ref=s.panel;if(!ref?.channelId)return false;
 const channel=await guild.channels.fetch(ref.channelId);if(!channel?.isTextBased()||!channel.send)throw Error('Canal do painel de Boletins indisponível');
 let message=ref.messageId?await channel.messages.fetch(ref.messageId).catch(e=>{if(guard.missing('message',e))return null;throw e;}):null;
 const payload={...ui.panel(s.bannerUrl),attachments:[]};
 if(message?.author.id===guild.client.user.id)await message.edit(payload);
 else{message=await channel.send(payload);ref.messageId=message.id;store.save();}
 return true;
}
async function handle(i){
 if(i.isChatInputCommand()&&i.commandName==='painelboletim'){if(!admin(i))return reply(i,{content:'Somente administradores podem publicar o painel.'});const g=store.get(i.guildId);config(g);if(!i.channel?.send)return reply(i,{content:'Não foi possível publicar neste canal.'});const msg=await i.channel.send(ui.panel(g.boletins.bannerUrl));g.boletins.panel={channelId:i.channel.id,messageId:msg.id};store.save();return reply(i,{content:'✅ Central de Boletins publicada. Configure canais e cargos pela engrenagem ⚙️.'});}
 if(!i.customId?.startsWith('bl:'))return false;
 const parts=i.customId.split(':'),action=parts[1],arg=parts[2],page=Number(parts[3]||0),s=config(store.get(i.guildId));
 if(i.isButton()){
  if(action==='home')return reply(i,ui.panel(s.bannerUrl));
  if(action==='prison'){if(await guard.warn(i,'Boletins',boletimRequirements(config(store.get(i.guildId)),'BP')))return true;if(!(await allowed(i,'BP')))return reply(i,{content:'Você não possui o cargo autorizado para preencher boletins de prisão.'});saveDraft(i,{type:'BP',selected:[],articleCategory:'pessoa'});return i.showModal(ui.identityModal());}
  if(action==='vehicle'){if(await guard.warn(i,'Boletins',boletimRequirements(config(store.get(i.guildId)),'AV')))return true;if(!(await allowed(i,'AV')))return reply(i,{content:'Você não possui o cargo autorizado para registrar apreensões de veículos.'});saveDraft(i,{type:'AV',stage:'first'});return i.showModal(ui.vehicleFirstModal());}
  if(action==='vehiclecontinue'){const d=draft(i);if(!d||d.type!=='AV'||!d.vehicle)return reply(i,{content:'Formulário expirado. Comece novamente pelo painel.'});return i.showModal(ui.vehicleSecondModal());}
    if(action==='details'){const d=draft(i);if(!d||d.type!=='BP'||!d.selected.length)return reply(i,{content:'Selecione ao menos um artigo antes de continuar.'});return i.showModal(ui.prisonDetailsModal());}
  if(action==='editarticles'){const d=draft(i);if(!d||d.type!=='BP')return reply(i,{content:'Formulário expirado. Comece novamente pelo painel.'});return i.update(ui.articleForm(d));}
  if(action==='editdetails'){const d=draft(i);if(!d)return reply(i,{content:'Formulário expirado. Comece novamente pelo painel.'});return i.showModal(d.type==='BP'?ui.prisonDetailsModal():ui.vehicleSecondModal());}
  if(action==='confirm'){const d=draft(i);if(!d)return reply(i,{content:'Formulário expirado. Comece novamente.'});if(!(await allowed(i,d.type)))return reply(i,{content:'Você não possui mais o cargo autorizado para este formulário.'});if(d.type==='BP'){const x=data.calculate(d.selected,'reduced',d.quantities||{});const body='## 👤 PESSOA PRESA\n**Nome RP:** '+safe(d.person)+'\n**ID do personagem:** '+safe(d.personId)+'\n\n---\n## 👮 POLICIAIS ENVOLVIDOS\n'+safe(d.officers)+'\n\n---\n## 📍 DADOS DA OCORRÊNCIA\n**Local:** '+safe(d.location)+'\n**Data e horário:** '+safe(d.occurredAt)+'\n\n---\n## 📚 ARTIGOS E PENALIDADES\n'+calcText(x)+'\n\n---\n## 📦 MATERIAIS APREENDIDOS\n'+safe(d.items||'Nenhum item informado')+'\n\n---\n## 📝 RELATO DA OCORRÊNCIA\n'+safe(d.description)+'\n\n---\n## 📸 EVIDÊNCIAS\n'+(d.images||[]).length+' imagem(ns) anexada(s).';return publish(i,'BP','📄 BOLETIM DE PRISÃO',body,d.images||[]);}const v=d.vehicle;const body='## 👤 PROPRIETÁRIO DO VEÍCULO\n**Nome RP:** '+safe(v.owner)+'\n**ID do personagem:** '+safe(v.ownerId)+'\n\n---\n## 🚘 IDENTIFICAÇÃO DO VEÍCULO\n**Modelo:** '+safe(v.model)+'\n**Placa:** '+safe(v.plate)+'\n**Cor:** '+safe(v.color)+'\n\n---\n## 👮 AGENTES ENVOLVIDOS\n'+safe(d.officers)+'\n\n---\n## 📍 DADOS DA APREENSÃO\n**Local:** '+safe(d.location)+'\n**Motivo:** '+safe(d.reason)+'\n\n---\n## 📝 RELATO E OBSERVAÇÕES\n'+safe(d.notes)+'\n\n---\n## 📸 EVIDÊNCIAS\n'+(d.images||[]).length+' imagem(ns) anexada(s).';return publish(i,'AV','🚘 BOLETIM DE APREENSÃO DE VEÍCULO',body,d.images||[]);}
  if(action==='cancel'){drafts.delete(key(i));return i.update(ui.output('❌ FORMULÁRIO CANCELADO','Nenhum boletim foi publicado.'));}
  if(action==='banner'){if(!admin(i))return reply(i,{content:'Somente administradores podem alterar o banner.'});return i.showModal(ui.bannerModal());}
  if(action==='config'){if(!admin(i))return reply(i,{content:'Somente administradores podem configurar.'});return reply(i,ui.config(s));}
    if(action==='history'){if(!admin(i))return reply(i,{content:'Somente administradores podem consultar o histórico.'});return reply(i,ui.history(s.records));}
 }
 if(i.isAnySelectMenu()){
  if(action==='category'){const d=draft(i);if(!d||d.type!=='BP')return reply(i,{content:'Formulário expirado. Comece novamente.'});d.articleCategory=i.values[0];return i.update(ui.articleForm(d));}
  if(action==='articles'){const d=draft(i);if(!d||d.type!=='BP')return reply(i,{content:'Formulário expirado. Comece novamente.'});const current=data.ARTICLES.filter(a=>arg==='traffic'?a.form==='traffic':a.category===arg&&a.form!=='traffic').map(a=>a.id);d.selected=d.selected.filter(id=>!current.includes(id));d.selected=[...new Set([...d.selected,...i.values])];return i.update(ui.articleForm(d));}
  if(action==='channel'){if(!admin(i))return reply(i,{content:'Somente administradores podem configurar.'});if(arg==='vehicle')s.vehicleChannelId=i.values[0];else s.prisonChannelId=i.values[0];store.save();return i.update(ui.config(s));}
  if(action==='role'){if(!admin(i))return reply(i,{content:'Somente administradores podem configurar.'});if(arg==='vehicle'){s.vehicleRoleId=i.values[0];delete s.vehicleRoleIdDeleted;}else{s.prisonRoleId=i.values[0];delete s.prisonRoleIdDeleted;}store.save();return i.update(ui.config(s));}
 }
 if(i.isModalSubmit()){
  if(action==='banner-submit'){
   if(!admin(i))return reply(i,{content:'Somente administradores podem alterar o banner.'});
   const attachment=i.fields.getUploadedFiles('bannerFile')?.first();
   const reset=i.fields.getTextInputValue('reset').trim().toLowerCase();
   if(!attachment&&reset!=='padrao')return reply(i,{content:'Anexe um GIF ou digite PADRAO para restaurar o banner original.'});
   if(attachment&&(attachment.size>6*1024*1024||(attachment.contentType&&!attachment.contentType.toLowerCase().startsWith('image/'))))return reply(i,{content:'Anexe uma imagem válida de até 6 MB.'});
   s.bannerUrl=attachment?attachment.url:null;store.save();
   try{await refreshPanel(i.guild);}catch(error){console.error('[Boletins] Falha ao atualizar painel visual:',error.message);return reply(i,{content:'✅ Banner salvo. Não consegui atualizar a mensagem publicada; confira as permissões do bot.'});}
   return reply(i,{content:'✅ Banner da Central de Boletins atualizado.'});
  }

  if(action==='identity'){const d=draft(i);if(!d||d.type!=='BP')return reply(i,{content:'Formulário expirado. Comece novamente.'});d.person=i.fields.getTextInputValue('person');d.personId=i.fields.getTextInputValue('personId');d.location=i.fields.getTextInputValue('location');d.occurredAt=i.fields.getTextInputValue('occurredAt');d.officers=selectedMembers(i);return reply(i,ui.articleForm(d));}
  if(action==='prisondetails'){const d=draft(i);if(!d||d.type!=='BP'||!d.selected.length)return reply(i,{content:'Formulário expirado. Comece novamente.'});d.description=i.fields.getTextInputValue('description');d.items=i.fields.getTextInputValue('items');d.quantities=quantitiesFrom(d.items);d.images=imagesFrom(i);return i.update(ui.review('BP',d));}
  if(action==='vehiclefirst'){const d=draft(i);if(!d||d.type!=='AV')return reply(i,{content:'Formulário expirado. Comece novamente.'});d.vehicle={owner:i.fields.getTextInputValue('owner'),ownerId:i.fields.getTextInputValue('ownerId'),model:i.fields.getTextInputValue('model'),plate:i.fields.getTextInputValue('plate'),color:i.fields.getTextInputValue('color')};d.stage='second';return reply(i,ui.vehicleContinue());}
  if(action==='vehiclesecond'){const d=draft(i);if(!d||d.type!=='AV')return reply(i,{content:'Formulário expirado. Comece novamente.'});d.officers=selectedMembers(i);d.reason=i.fields.getTextInputValue('reason');d.location=i.fields.getTextInputValue('location');d.notes=i.fields.getTextInputValue('notes');d.images=imagesFrom(i);return reply(i,ui.review('AV',d));}
  
 }
 return false;
}
module.exports={command,commands,handle,refreshPanel};
