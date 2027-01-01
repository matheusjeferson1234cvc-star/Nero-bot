'use strict';
const D=require('discord.js'),store=require('../store');
const {small}=require('./catalog');
const P=D.PermissionFlagsBits,T=D.ChannelType;
const categories=[
 ['💰 Financeiro NERO',['📊 painel-financeiro','💳 pagamentos','💸 estornos']],
 ['📦 Instalações NERO',['📊 monitoramento','⏳ fila-de-instalação','✅ instalações-concluídas','❌ instalações-com-falha','🐛 logs-de-erros']]
];
const adminId=()=>String(process.env.NERO_STORE_ADMIN_GUILD_ID||process.env.NERO_OFFICIAL_GUILD_ID||'').trim();
const money=c=>(c/100).toLocaleString('pt-BR',{currency:'BRL',style:'currency'});
const locks=new Set();
function allowed(guild,owner){
 return /^\d{17,20}$/.test(owner)&&guild?.id===adminId()&&guild.id!==owner;
}
function privateChannel(ch,guild,owner){
 return ch.guildId===guild.id&&!ch.permissionsFor(guild.roles.everyone).has(P.ViewChannel)&&
  [...ch.permissionOverwrites.cache.values()].every(o=>!o.allow.has(P.ViewChannel)||[owner,guild.members.me.id].includes(o.id));
}
async function refresh(guild,owner,api,create=false){
 if(!allowed(guild,owner))throw Error('Servidor administrativo não autorizado.');
 if(locks.has(guild.id))return;
 locks.add(guild.id);
 try{
  const g=store.get(guild.id);
  if(!g.neroAdmin&&!create)return;
  const state=g.neroAdmin??={};
  if(create){
   const permissionOverwrites=[{id:guild.id,type:D.OverwriteType.Role,deny:[P.ViewChannel]},
    ...[owner,guild.members.me.id].map(id=>({id,type:D.OverwriteType.Member,allow:[P.ViewChannel,P.SendMessages,P.ReadMessageHistory,P.EmbedLinks,P.AttachFiles]}))];
   const channels=await guild.channels.fetch();
   async function ensure(key,name,type,parent){
    const current=channels.get(state[key]);
    if(current){if(!privateChannel(current,guild,owner))throw Error('Revise a privacidade de '+name);return current;}
    if(channels.some(ch=>ch?.name===name&&ch.parentId===(parent||null)))throw Error('Canal existente sem vínculo • '+name);
    const ch=await guild.channels.create({name,type,parent,permissionOverwrites,reason:'NERO Pay • Administração privada'});
    state[key]=ch.id;store.save();return ch;
   }
   for(const [title,items] of categories){
    const [icon,...label]=title.split(' ');
    const parent=await ensure(title,icon+' 『'+small(label.join(' '))+'』',T.GuildCategory);
    for(const item of items){
     const [glyph,name]=item.split(' ');
     await ensure(name,glyph+'・'+small(name),T.GuildText,parent.id);
    }
   }
  }
  const ch=await guild.channels.fetch(state['painel-financeiro']);
  if(!privateChannel(ch,guild,owner))throw Error('Painel financeiro sem isolamento.');
  const data=await api({user:{id:owner}},'overview');
  const {payments:p,jobs:j}=data;
  const box=new D.ContainerBuilder().setAccentColor(0x9056ff).addTextDisplayComponents(new D.TextDisplayBuilder().setContent(
   '## Central financeira • Teste\n**Recebido**  '+money(p.total)+'\n**Créditos**  '+money(data.balanceCents)+'\n**Estornos**  '+money(data.refundedCents||0)+
   '\nPix • '+p.approved+' aprovados · '+p.pending+' pendentes\nInstalações • '+j.completed+' concluídas · '+j.running+' em andamento · '+j.failed+' falhas'));
  box.addActionRowComponents(new D.ActionRowBuilder().addComponents(['Pagamentos','Instalações','Relatórios','Atualizar'].map((label,n)=>new D.ButtonBuilder().setLabel(label).setCustomId('nstore:admin:'+n).setStyle(D.ButtonStyle.Secondary))));
  const payload={components:[box],flags:D.MessageFlags.IsComponentsV2,allowedMentions:{parse:[]}};
  const banner='nero-pay.gif';
  box.spliceComponents(0,0,new D.MediaGalleryBuilder().addItems(new D.MediaGalleryItemBuilder().setURL('attachment://'+banner)));
  payload.files=[{name:banner,attachment:require('node:path').resolve(__dirname,'../../assets/paineis',banner)}];
  payload.attachments=[];
  const message=state.message?await ch.messages.fetch(state.message).catch(e=>{if(e.code!==10008)throw e;}):null;
  const snapshot=JSON.stringify([p,j,data.refundedCents,data.balanceCents]);
  if(message&&snapshot===state.snapshot)return;
  if(message)await message.edit(payload);
  else{state.message=(await ch.send(payload)).id;}
  state.snapshot=snapshot;store.save();
 }finally{locks.delete(guild.id);}
}
async function log(i,id,key,stage,status,error){
 const guild=i.guild.client?.guilds?.cache?.get(adminId());
 const owner=i.user.id;
 if(!allowed(guild,owner))return;
 const state=store.peek(guild.id)?.neroAdmin;
 if(!state)return;
 const ch=await guild.channels.fetch(state[error?'logs-de-erros':'instalações-concluídas']);
 if(!privateChannel(ch,guild,owner))return;
 await ch.send({content:['**'+D.escapeMarkdown(i.guild.name)+'** • '+i.guild.id,key+' • '+stage+' • '+status,'Pedido '+id+' • <t:'+Math.floor(Date.now()/1000)+':f>',error?'Falha '+String(error.code||error.name).slice(0,40)+' • rastreio '+i.id:''].join('\n'),allowedMentions:{parse:[]}});
}
module.exports={allowed,adminId,refresh,log};
