'use strict';
const ready=require('./ready');
const D=require('discord.js'),store=require('./store'),L=require('./official-status-logic');
const {statusEmoji,brandEmoji}=require('./official-status-emoji');
const {measureDiscordLatency}=require('./official-status-latency');
const F=D.MessageFlags,P=D.PermissionFlagsBits;
const mentions={parse:[],users:[],roles:[],repliedUser:false};
const txt=s=>new D.TextDisplayBuilder().setContent(s);
const line=()=>new D.SeparatorBuilder().setDivider(true).setSpacing(D.SeparatorSpacingSize.Large);
const labels={online:'ONLINE',offline:'OFFLINE',unknown:'NÃO VERIFICADO'};
const stateLabels={online:'ONLINE',offline:'OFFLINE',degraded:'INSTABILIDADE',unknown:'NÃO VERIFICADO',maintenance:'MANUTENÇÃO'};
const states={
 online:{color:0x22c55e,title:'🟢 Sistema ONLINE',description:'O Nero Bot oficial está conectado ao Discord e pronto para atender seu servidor.'},
 degraded:{color:0xeab308,title:'🟡 Instabilidade',description:'O Discord ou o site oficial apresenta indisponibilidade.'},
 unknown:{color:0xeab308,title:'🟡 Disponibilidade parcial',description:'Não foi possível confirmar a disponibilidade de todos os serviços exibidos.'},
 offline:{color:0xef4444,title:'🔴 Sistema OFFLINE',description:'A conexão do Nero com o Discord está indisponível.'},
 maintenance:{color:0x3b82f6,title:'🔵 Em manutenção',description:'A administração ativou o aviso de manutenção.'}
};
const interval=60000,locks=new Set();
function config(g){return store.get(g.id).officialStatus??={maintenance:false,channelId:null,messageId:null};}
function validUrl(value){
 try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password?u:null;}catch{return null;}
}
function siteAddress(){
 // Prioriza o endereço público atual do Nero Site na Discloud.
 // Não consulta mais o domínio antigo da Vercel como fallback silencioso.
 const configured=validUrl(process.env.CENTRAL_API_URL)||validUrl(process.env.NERO_STATUS_SITE_URL)||validUrl(process.env.NERO_BOT_API);
 return configured ? configured.origin : null;
}
async function inspectWeb(){
 const base=siteAddress();
 let site='unknown',database='unknown';
 if(!base)return {site,database};
 try{
  // Health é uma rota explícita da Vercel e verifica a API sem depender do HTML da página.
  const response=await fetch(base+'/api/health?check=database',{headers:{Accept:'application/json'},cache:'no-store',redirect:'follow',signal:AbortSignal.timeout(7000)});
  if(response.headers.get('content-type')?.includes('application/json')){
   const data=await response.json();
   site=response.ok&&data?.ok===true?'online':response.status>=500?'offline':'unknown';
   database=L.dbStatus(data);
  }else{
   await response.body?.cancel().catch(()=>{});
   site=response.status>=500?'offline':'unknown';
  }
 }catch{site='offline';}
 return {site,database};
}
async function snapshot(client){
 const [web,latency]=await Promise.all([inspectWeb(),measureDiscordLatency(client)]);
 const discord=client.isReady()?'online':'offline';
 return {...web,...latency,discord,servers:client.guilds.cache.size,checkedAt:Date.now()};
}
function render(data,maintenance=false,{siteUrl=null,animatedEmoji=null,logoEmoji='🐦‍⬛'}={}){
 const mode=L.state({maintenance,discord:data.discord,site:data.site}),s=states[mode];
 const c=new D.ContainerBuilder().setAccentColor(s.color);
 c.addTextDisplayComponents(txt('## '+logoEmoji+' | Nero Bot OFICIAL\n> Acompanhe em tempo real a disponibilidade do Nero.'));
 c.addSeparatorComponents(line()).addTextDisplayComponents(txt('## '+(animatedEmoji?s.title.replace(/^\S+/,animatedEmoji):s.title)+'\n> '+s.description));
 c.addSeparatorComponents(line()).addTextDisplayComponents(txt('### 📡 INFORMAÇÕES DO SERVIÇO\n**Estado:** `'+stateLabels[mode]+'`\n**Latência do Discord:** `'+(typeof data.ping==='number'&&Number.isFinite(data.ping)&&data.ping>=0?data.ping+' ms':'Não disponível')+'`'+(data.pingSource?' ('+data.pingSource+')':'')+'\n**Site oficial:** `'+labels[data.site]+'`\n**Verificação:** automática a cada 60 segundos'));
 if(validUrl(siteUrl))c.addActionRowComponents(new D.ActionRowBuilder().addComponents(new D.ButtonBuilder().setStyle(D.ButtonStyle.Link).setURL(siteUrl).setLabel('Site oficial').setEmoji('🌐')));
 const stamp=Math.floor(data.checkedAt/1000);
 c.addSeparatorComponents(line()).addTextDisplayComponents(txt('-# NERO BOT • Monitoramento automático\n-# Última verificação: <t:'+stamp+':R>\n-# Se o status não atualizar, consulte a equipe de suporte.'));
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
  const animatedEmoji=await statusEmoji(g,L.state({discord:data.discord,site:data.site,maintenance:cfg.maintenance}));
  const logoEmoji=await brandEmoji(g);
  const payload=render(data,cfg.maintenance,{animatedEmoji,logoEmoji,siteUrl:siteAddress()});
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
 if(!i.isChatInputCommand()||!L.handledNames.includes(i.commandName))return false;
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
 ready.register(client,()=>{tick().catch(console.warn);});
 const timer=setInterval(()=>tick().catch(console.warn),interval);timer.unref?.();
}
module.exports={handle,install,render,siteAddress};
