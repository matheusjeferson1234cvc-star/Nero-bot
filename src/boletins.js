'use strict';
const {SlashCommandBuilder,PermissionFlagsBits,MessageFlags,ButtonStyle}=require('discord.js');
const store=require('./store');
const data=require('./boletins-data');
const ui=require('./boletins-ui');
const command=new SlashCommandBuilder().setName('painelboletim').setDescription('Publicar o painel de boletins RP').setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild);
const drafts=new Map();
const key=i=>i.guildId+':'+i.user.id;
const safe=v=>String(v||'—').replaceAll('@','@\u200b').slice(0,1400);
const money=v=>'R$ '+Number(v||0).toLocaleString('pt-BR');
function config(g){g.boletins??={outputChannelId:null,maxMinutes:120};g.boletins.maxMinutes=Number.isInteger(g.boletins.maxMinutes)&&g.boletins.maxMinutes>0?g.boletins.maxMinutes:120;return g.boletins;}
function admin(i){return Boolean(i.memberPermissions?.has(PermissionFlagsBits.ManageGuild));}
async function ephemeral(i,payload){const flags=(payload.flags||0)|MessageFlags.Ephemeral;if(i.deferred)return i.editReply({...payload,flags});if(i.replied)return i.followUp({...payload,flags});return i.reply({...payload,flags});}
async function publish(i){if(!admin(i))return ephemeral(i,{content:'Somente administradores podem publicar o painel.'});const g=store.get(i.guildId),s=config(g);const channel=i.channel;if(!channel?.send)return ephemeral(i,{content:'Não foi possível publicar neste canal.'});const msg=await channel.send(ui.panel());g.boletins.panel={channelId:channel.id,messageId:msg.id};store.save();return ephemeral(i,{content:'✅ Painel de boletins publicado neste canal. Configure o canal de saída pela engrenagem ⚙️.'});}
function draft(i){let d=drafts.get(key(i));if(!d){d={selected:[],mode:'normal',createdAt:Date.now()};drafts.set(key(i),d);}if(Date.now()-d.createdAt>15*60*1000){drafts.delete(key(i));return null;}return d;}
function calcBody(result,mode,quantities){const rows=result.articles.map(a=>'• **Art. '+a.id+' — '+a.name+'** · '+(a[mode]||a.normal)+' min');const notes=[];if(result.capApplied)notes.push('⚠️ O total bruto de '+result.rawMinutes+' min ultrapassou o limite configurado; aplicado o teto de '+result.minutes+' min.');if(result.articles.some(a=>a.review))notes.push('⚠️ Art. 04: o valor reduzido informado (32 min) supera o normal (20 min). Confira a regra RP antes de concluir.');if(quantities)notes.push('**Quantidades informadas:** '+safe(quantities));return rows.join('\n')+'\n\n**Tempo calculado:** '+result.minutes+' min\n**Multa:** '+money(result.fine)+'\n**Fiança:** '+money(result.bail)+(notes.length?'\n\n'+notes.join('\n'):'');}
async function sendRecord(i,title,body){const g=store.get(i.guildId),s=config(g);if(!s.outputChannelId)return ephemeral(i,{content:'⚠️ O canal de publicação ainda não foi configurado. Use a engrenagem ⚙️ do painel.'});const ch=await i.guild.channels.fetch(s.outputChannelId);if(!ch?.isTextBased()||!ch.send)return ephemeral(i,{content:'O canal configurado não está acessível. Revise as configurações.'});await ch.send(ui.output(title,body));drafts.delete(key(i));return ephemeral(i,{content:'✅ Boletim publicado em <#'+ch.id+'>.'});}
async function handle(i){
 if(i.isChatInputCommand()&&i.commandName==='painelboletim'){await publish(i);return true;}
 if(!i.customId?.startsWith('bl:'))return false;
 const [prefix,action,arg]=i.customId.split(':');if(prefix!=='bl')return false;
 const g=store.get(i.guildId),s=config(g);
 if(i.isButton()){
  if(action==='home')return ephemeral(i,ui.v2('📋 CENTRAL DE BOLETINS','Use o comando `/painelboletim` para publicar o painel.'));
  if(action==='prison'){drafts.set(key(i),{selected:[],mode:'normal',createdAt:Date.now()});return ephemeral(i,ui.categories());}
  if(action==='vehicle')return i.showModal(ui.vehicleModal());
  if(action==='more')return ephemeral(i,ui.categories());
  if(action==='continue'){const d=draft(i);if(!d||!d.selected.length)return ephemeral(i,{content:'Selecione ao menos um artigo primeiro.'});return ephemeral(i,ui.mode());}
  if(action==='details'){const d=draft(i);if(!d||!d.selected.length)return ephemeral(i,{content:'Sua seleção expirou. Comece novamente pelo painel.'});return i.showModal(ui.prisonModal());}
  if(action==='config'){if(!admin(i))return ephemeral(i,{content:'Somente administradores podem configurar.'});return ephemeral(i,ui.config(s));}
  if(action==='setchannel')return ephemeral(i,ui.channelPicker());
  if(action==='setcap'){if(!admin(i))return ephemeral(i,{content:'Somente administradores podem configurar.'});return i.showModal(ui.capModal(s.maxMinutes));}
 }
 if(i.isAnySelectMenu()){
  if(action==='category')return ephemeral(i,ui.articles(i.values[0]));
  if(action==='articles'){
   const d=draft(i);if(!d)return ephemeral(i,{content:'Seleção expirada. Reabra o boletim.'});d.selected=[...new Set([...d.selected,...i.values])];return ephemeral(i,ui.v2('✅ ARTIGOS SELECIONADOS',d.selected.map(id=>'• Art. '+id+' — '+(data.ARTICLES.find(a=>a.id===id)?.name||'')).join('\n'),[ui.row(new (require('discord.js').ButtonBuilder)().setCustomId('bl:more').setLabel('Adicionar outra categoria').setStyle(ButtonStyle.Secondary),new (require('discord.js').ButtonBuilder)().setCustomId('bl:continue').setLabel('Continuar').setStyle(ButtonStyle.Success))]));
  }
  if(action==='mode'){const d=draft(i);if(!d)return ephemeral(i,{content:'Seleção expirada.'});d.mode=i.values[0];return ephemeral(i,ui.v2('⚖️ MODALIDADE DEFINIDA','Modalidade: **'+({normal:'Normal',reduced:'Reduzida',increased:'Aumentada'}[d.mode])+'**.',[ui.row(new (require('discord.js').ButtonBuilder)().setCustomId('bl:details').setLabel('Preencher boletim').setStyle(ButtonStyle.Success))]));}
  if(action==='channel'){if(!admin(i))return ephemeral(i,{content:'Somente administradores podem configurar.'});s.outputChannelId=i.values[0];store.save();return ephemeral(i,ui.config(s));}
 }
 if(i.isModalSubmit()){
  if(action==='capmodal'){if(!admin(i))return ephemeral(i,{content:'Somente administradores podem configurar.'});const n=Number(i.fields.getTextInputValue('minutes'));if(!Number.isInteger(n)||n<1||n>1000)return ephemeral(i,{content:'Informe um limite inteiro entre 1 e 1000 minutos.'});s.maxMinutes=n;store.save();return ephemeral(i,ui.config(s));}
  if(action==='prisonmodal'){
   const d=draft(i);if(!d||!d.selected.length)return ephemeral(i,{content:'Sua seleção expirou. Inicie novamente pelo painel.'});const q=i.fields.getTextInputValue('items').trim();const quantities={};for(const part of q.split(/[;,]/)){const m=part.match(/(?:art\.?\s*)?(04|28)\s*[:=]\s*(\d+)/i);if(m)quantities[m[1]]=Number(m[2]);}
   const result=data.calculate(d.selected,d.mode,quantities,s.maxMinutes);const body='**Personagem:** '+safe(i.fields.getTextInputValue('person'))+'\n**Agentes:** '+safe(i.fields.getTextInputValue('officers'))+'\n**Descrição:** '+safe(i.fields.getTextInputValue('description'))+'\n**Itens/quantidades (RP):** '+safe(q)+'\n**Observações:** '+safe(i.fields.getTextInputValue('notes'))+'\n\n**Enquadramentos e cálculo**\n'+calcBody(result,d.mode,q);return sendRecord(i,'📄 BOLETIM DE PRISÃO',body);
  }
  if(action==='vehiclemodal'){const body='**Proprietário:** '+safe(i.fields.getTextInputValue('owner'))+'\n**Veículo:** '+safe(i.fields.getTextInputValue('vehicle'))+'\n**Agentes:** '+safe(i.fields.getTextInputValue('officers'))+'\n**Motivo/descrição:** '+safe(i.fields.getTextInputValue('reason'))+'\n**Observações:** '+safe(i.fields.getTextInputValue('notes'));return sendRecord(i,'🚘 APREENSÃO DE VEÍCULO',body);}
 }
 return false;
}
module.exports={command,commands:[command],handle};
