'use strict';
const D=require('discord.js'),store=require('./store'),L=require('./official-status-logic');
const {statusEmoji}=require('./official-status-emoji');
const F=D.MessageFlags,P=D.PermissionFlagsBits;
const mentions={parse:[],users:[],roles:[],repliedUser:false};
const txt=s=>new D.TextDisplayBuilder().setContent(s);
const line=()=>new D.SeparatorBuilder().setDivider(true).setSpacing(D.SeparatorSpacingSize.Small);
const labels={online:'🟢 Online',offline:'🔴 Indisponível',unknown:'⚪ Não verificado'};
const states={
 online:{color:0x22c55e,title:'🟢 Sistema ONLINE',description:'Todos os serviços verificados estão operacionais.'},
 degraded:{color:0xeab308,title:'🟡 Instabilidade',description:'Um ou mais serviços apresentam indisponibilidade.'},
 unknown:{color:0xeab308,title:'🟡 Disponibilidade parcial',description:'O Nero está conectado, mas nem todos os serviços puderam ser verificados.'},
 offline:{color:0xef4444,title:'🔴 Sistema OFFLINE',description:'A conexão do Nero com o Discord está indisponível.'},
 maintenance:{color:0x3b82f6,title:'🔵 Em manutenção',description:'A administração ativou o aviso de manutenção.'}
};
const interval=60000,locks=new Set();
function config(g){return store.get(g.id).officialStatus??={maintenance:false,channelId:null,messageId:null};}
function validUrl(value){
 try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password?u:null;}catch{return null;}
}
async function inspectWeb(){
 const siteUrl=validUrl(process.env.CENTRAL_API_URL);
 if(!siteUrl)return {site:'unknown',database:'unknown'};
 const base=siteUrl.origin+siteUrl.pathname.replace(/\/$/,'');
 let site='unknown',database='unknown';
 try{
  const response=await fetch(base,{method:'GET',redirect:'follow',signal:AbortSignal.timeout(5000)});
  site=response.ok?'online':response.status>=500?'offline':'unknown';
  await response.body?.cancel().catch(()=>{});
 }catch{site='offline';}
 try{
  const response=await fetch(base+'/api/health',{headers:{Accept:'application/json'},signal:AbortSignal.timeout(5000)});
  if(response.headers.get('content-type')?.includes('application/json')){
   const data=await response.json();
   database=L.dbStatus(data);
  }else await response.body?.cancel().catch(()=>{});
 }catch{/* Falha do health não prova que o banco caiu. */}
 return {site,database};
}
async function snapshot(client){
 const discord=client.isReady()?'online':'offline';
 const ping=client.ws.ping;
 const web=await inspectWeb();
 return {...web,discord,ping:Number.isFinite(ping)&&ping>=0?Math.round(ping):null,servers:client.guilds.cache.size,checkedAt:Date.now()};
}
function render(data,maintenance=false,{siteUrl=null,supportUrl=null,avatar=null,animatedEmoji=null}={}){
 const mode=L.state({...data,maintenance}),s=states[mode];
 const c=new D.ContainerBuilder().setAccentColor(s.color);
 const heading=txt('## 🐦‍⬛ NERO BOT OFICIAL\nAcompanhe a disponibilidade dos serviços do Nero.');
 if(avatar)c.addSectionComponents(new D.SectionBuilder().addTextDisplayComponents(heading).setThumbnailAccessory(new D.ThumbnailBuilder().setURL(avatar)));
 else c.addTextDisplayComponents(heading);
 c.addSeparatorComponents(line()).addTextDisplayComponents(txt('## '+(animatedEmoji?s.title.replace(/^\S+/,animatedEmoji):s.title)+'\n'+s.description));
 c.addSeparatorComponents(line()).addTextDisplayComponents(txt('### 📡 INFORMAÇÕES DO SERVIÇO\n**Discord:** '+labels[data.discord]+'\n**Site oficial:** '+labels[data.site]+'\n**Banco de dados:** '+labels[data.database]+'\n**Latência do Discord:** '+(data.ping===null?'Não disponível':data.ping+' ms')+'\n**Servidores atendidos:** '+data.servers+'\n**Verificação:** a cada 60 segundos'));
 const stamp=Math.floor(data.checkedAt/1000);
 c.addSeparatorComponents(line()).addTextDisplayComponents(txt('**Última verificação:** <t:'+stamp+':F> • <t:'+stamp+':R>\n-# Se a última verificação estiver atrasada, o estado exibido pode não refletir a disponibilidade atual.'));
 const buttons=[];
 for(const [url,label,emoji] of [[siteUrl,'Site oficial','🌐'],[supportUrl,'Suporte','💬']]){
  if(validUrl(url))buttons.push(new D.ButtonBuilder().setStyle(D.ButtonStyle.Link).setURL(url).setLabel(label).setEmoji(emoji));
 }
 if(buttons.length)c.addActionRowComponents(new D.ActionRowBuilder().addComponents(...buttons));
 c.addSeparatorComponents(line()).addTextDisplayComponents(txt('-# NERO BOT • Monitoramento automático\n-# Desenvolvido por Cetus'));
 return {components:[c],flags:F.IsComponentsV2,allowedMentions:mentions};
}
async function fetchChannel(g,id){
 const ch=await g.channels.fetch(id,{force:true});
 if(!ch||ch.guildId!==g.id||ch.type!==D.ChannelType.GuildText||!ch.send)throw Error('Selecione um canal de texto do servidor oficial.');
 const perms=ch.permissionsFor(g.members.me);
 if(!perms?.has(P.ViewChannel)||!perms.has(P.SendMessages)||!perms.has(P.ReadMessageHistory))throw Error('O Nero precisa visualizar, enviar e ler o histórico no canal.');
 return ch;
}
function assertOfficial(g){if(!L.official(g?.id))throw Error('Sistema exclusivo do servidor oficial.');}
async function refresh(g,{channelId=null,create=false}={}){
 assertOfficial(g);
 if(locks.has(g.id))throw Error('O painel já está sendo atualizado. Tente novamente.');
 locks.add(g.id);
 try{
  const cfg=config(g);
  const id=channelId||cfg.channelId;
  if(!id)return false;
  // Evita deixar um painel antigo ativo em outro canal.
  if(cfg.channelId&&cfg.channelId!==id)throw Error('O painel já está configurado em outro canal. Use o canal original.');
  const ch=await fetchChannel(g,id);
  const data=await snapshot(g.client);
  const animatedEmoji=await statusEmoji(g,L.state({...data,maintenance:cfg.maintenance}));
  const payload=render(data,cfg.maintenance,{animatedEmoji,siteUrl:process.env.CENTRAL_API_URL,supportUrl:process.env.NERO_SUPPORT_URL,avatar:g.client.user.displayAvatarURL({size:128})});
  let old=null;
  if(cfg.messageId){
   try{old=await ch.messages.fetch({message:cfg.messageId,force:true});}
   catch(e){if(Number(e.code)!==10008)throw e;}
  }
  if(old){
   if(old.author?.id!==g.client.user.id)throw Error('O painel registrado pertence a outro autor.');
   await old.edit(payload);
  }else{
   if(!create)return false;
   const posted=await ch.send(payload);
   cfg.channelId=ch.id;cfg.messageId=posted.id;store.save();
  }
  return true;
 }finally{locks.delete(g.id);}
}
async function handle(i){
 if(!i.isChatInputCommand()||!L.names.includes(i.commandName))return false;
 if(!L.official(i.guildId)||!i.memberPermissions?.has(P.Administrator)){
  await i.reply({content:'Comando exclusivo dos administradores do servidor oficial do Nero.',flags:F.Ephemeral});return true;
 }
 await i.deferReply({flags:F.Ephemeral});
 try{
  const g=i.guild,cfg=config(g);
  if(i.commandName==='painelstatus'){
   const channel=i.options.getChannel('canal')||i.channel;
   await refresh(g,{channelId:channel?.id,create:true});
   await i.editReply('✅ Painel de status oficial publicado ou atualizado. A mesma mensagem será atualizada a cada 60 segundos.');
  }else{
   const requested=i.options.getString('estado',true);
   if(!['on','off'].includes(requested))throw Error('Estado inválido.');
   cfg.maintenance=requested==='on';store.save();
   let updated=false;
   if(cfg.channelId){try{updated=await refresh(g);}catch{/* Estado persistido; próximo ciclo tenta atualizar. */}}
   await i.editReply((cfg.maintenance?'🔵 Manutenção ativada.':'🟢 Aviso de manutenção desativado.')+(updated?' Painel atualizado.':' Estado salvo. Publique ou confira o painel oficial.'));
  }
 }catch(e){await i.editReply('⚠️ '+e.message);}
 return true;
}
function install(client){
 const tick=async()=>{
  const id=String(process.env.NERO_OFFICIAL_GUILD_ID||'').trim();
  if(!L.official(id))return;
  const g=client.guilds.cache.get(id);
  if(!g||locks.has(g.id)||!config(g).channelId)return;
  try{await refresh(g);}catch(e){console.warn('[Nero Status] '+e.message);}
 };
 client.once(D.Events.ClientReady,()=>{tick().catch(console.warn);});
 const timer=setInterval(()=>tick().catch(console.warn),interval);timer.unref?.();
}
module.exports={handle,install,render};
