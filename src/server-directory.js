'use strict';
const {official}=require('./official-status-logic');
const store=require('./store');
const panels=new Map();
const hour=3600000;
const publishing=new Set();
const text=content=>({type:10,content});
const ephemeral=64, v2=32768;
const privateReply=content=>({content,flags:ephemeral,allowedMentions:{parse:[]}});

function observe(id,panel){
 panels.set(id,panel?.channelId||null);
}

// Apenas contagens por hora, sem usuários, mensagens ou músicas.
function count(id,name,now=Date.now()){
 if(!official(process.env.NERO_OFFICIAL_GUILD_ID))return;
 try{
  const stats=store.get(id).directoryUsage??={};
  const key=Math.floor(now/hour);
  for(const h in stats)if(+h<=key-168)delete stats[h];
  const bucket=stats[key]??={};
  bucket[name]=(bucket[name]||0)+1;
  store.save();
 }catch{console.warn('[NERO] Falha ao salvar contagens de uso.');}
}

function summarize(g,d,now){
 const rows=[],missing=[],closed=[];
 const key=Math.floor(now/hour);
 function add(name,channel,records,field='createdAt',enabled=true){
  let n=0;
  for(const r of Object.values(records||{})){
   const t=Number(r?.[field]);
   if(t>=(key-167)*hour && t<=now)n++;
  }
  for(const [h,b] of Object.entries(d.directoryUsage||{})){
   if(+h>key-168 && +h<=key)n+=Number(b?.[name])||0;
  }
  if(channel && !g.channels.cache.has(channel))missing.push(name);
  if(channel && !enabled)closed.push(name);
  if(channel||n)rows.push({name,n});
 }
 const s=d.settings||{};
 add('Metas',panels.get(g.id));
 add('Registro',d.registration?.panel?.channelId,d.registration?.records,'submittedAt',d.registration?.settings?.enabled!==false);
 add('Recrutamento',d.recruitmentV2?.panel?.channelId,d.recruitmentV2?.applications,'createdAt',d.recruitmentV2?.open!==false);
 add('Atendimento',d.neroModules?.panels?.support?.channelId,d.neroModules?.tickets);
 add('Ponto',s.panel?.published?.channelId,d.cards,'startedAt');
 add('Justificativas',s.justifications?.panel?.channelId,d.justifications,'at');
 add('Música');
 const active=rows.filter(r=>r.n).sort((a,b)=>b.n-a.n);
 const idle=rows.filter(r=>!r.n&&!closed.includes(r.name)&&!missing.includes(r.name));
 const lines=[active.length?active.map(r=>r.name+' **'+r.n+'**').join(' · '):'Sem uso registrado'];
 if(idle.length)lines.push('Sem uso registrado · '+idle.map(r=>r.name).join(', '));
 if(closed.length)lines.push('Fechado · '+closed.join(', '));
 if(missing.length)lines.push('⚠ Canal ausente no cache · '+missing.join(', '));
 return {lines,warning:missing.length>0};
}

function invite(g){
 const code=g.vanityURLCode;
 if(typeof code==='string' && /^[\w-]{1,100}$/.test(code))return 'https://discord.gg/'+code;
 const url=String(process.env.NERO_SUPPORT_URL||'').trim();
 if(official(g.id)&&/^https:\/\/(discord\.gg\/|discord\.com\/invite\/)[\w-]+$/.test(url))return url;
}
async function ownerId(app){
 const configured=String(process.env.BOT_OWNER_DISCORD_ID||'').trim();
 if(configured)return /^\d{17,20}$/.test(configured)?configured:null;
 const account=app.owner||(await app.fetch().catch(()=>null))?.owner;
 const id=account?.ownerId||account?.id;
 return /^\d{17,20}$/.test(id||'')?id:null;
}

async function publicLink(g){
 const direct=invite(g);
 if(direct)return direct;
 if(!g.available||!g.fetchWidget)return null;
 try{
  const url=(await g.fetchWidget()).instantInvite;
  if(/^https:\/\/(discord\.gg\/|discord\.com\/invite\/)[\w-]+$/.test(url))return url;
 }catch{/* Widget público desligado ou indisponível. */}
 return null;
}

function card(g,now,url){
 const name=(g.name||'').replace(/[\x00-\x1f@<>*_~`|[\]\\#]/g,' ').trim()||g.id;
 const title='### '+name+'\n-# '+(g.memberCount??'—')+' membros  •  '+g.id;
 const {lines,warning}=g.available?summarize(g,store.peek(g.id)||{},now):{lines:['Servidor indisponível'],warning:true};
 const header=text(title);
 const icon=g.iconURL?.({size:128});
 const target=url||'https://discord.com/channels/'+g.id;
 const status=url?'[Convite direto]('+url+')':'-# Sem convite público • Acesso para membros';
 return {type:17,accent_color:warning?0xe5ab40:0x5965ed,components:[
  icon?{type:9,components:[header],accessory:{type:11,media:{url:icon}}}:header,
  text(lines.join('\n')+'\n'+status),
  {type:1,components:[{type:2,style:5,label:url?'Entrar no servidor':'Abrir servidor',url:target}]}
 ]};
}

function render(guilds,links,now=Date.now()){
 const batches=[];
 for(let start=0;start<guilds.length;start+=5){
  const group=guilds.slice(start,start+5);
  const title=start?'### NERO • Continuação':'## NERO • '+guilds.length+' servidores';
  batches.push({flags:v2,allowedMentions:{parse:[]},components:[
   text(title+'\n-# '+(start+1)+'–'+(start+group.length)+' de '+guilds.length+'  •  Uso registrado nos últimos 7 dias  •  <t:'+Math.floor(now/1000)+':R>'),
   ...group.map(g=>card(g,now,links.get(g.id)))
  ]});
 }
 return batches;
}

const view=1024n;
const admin=8n;
const incomplete='Não consegui confirmar quem pode ver este canal. Tente /servidores novamente em instantes.';
function checkChannel(ch,guildId,owner,bot){
 if(ch?.guildId!==guildId||ch.type!==0)return 'Use /servidores em um canal de texto do servidor oficial.';
 const rules=ch.permissionOverwrites.cache;
 const everyone=rules.get(guildId);
 if(everyone?.allow.has(view,false)||(!everyone?.deny.has(view,false)&&ch.permissionsFor(ch.guild.roles.everyone)?.has(view)!==false)){
  return 'O cargo @everyone pode ver o canal. Negue Ver canal para @everyone antes de publicar.';
 }
 // Sem outra permissão explícita, a negação de @everyone já cobre os cargos comuns.
 const extra=[...rules.values()].some(r=>r.id!==owner&&r.id!==bot&&r.allow.has(view,false));
 if(!extra&&everyone?.deny.has(view,false))return null;
 const guild=ch.guild;
 const members=guild?.members?.cache;
 if(!members||!guild.memberCount||members.size!==guild.memberCount)return incomplete;
 for(const m of members.values()){
  if(m.id===owner||m.id===bot||m.id===guild.ownerId||m.permissions.has(admin))continue;
  const effective=ch.permissionsFor(m);
  if(!effective)return incomplete;
  if(effective.has(view)){
   return 'Canal privado, mas <@'+m.id+'> também pode ver a lista. Confira Ver canal nos cargos e nas permissões individuais dessa conta.';
  }
 }
 return null;
}
function privateChannel(ch,guildId,owner,bot){
 return !checkChannel(ch,guildId,owner,bot);
}

async function publish(i,owner){
 const fresh=()=>i.guild.channels.fetch(i.channelId,{force:true});
 let ch=await fresh();
 const check=()=>checkChannel(ch,i.guildId,owner,i.client.user.id);
 if(check()===incomplete){
  try{await i.guild.members.fetch({time:30000});}catch{return incomplete;}
 }
 const problem=check();
 if(problem)return problem;
 const guilds=[...i.client.guilds.cache.values()].sort((a,b)=>(a.name||'').localeCompare(b.name||'','pt-BR')||a.id.localeCompare(b.id));
 if(!guilds.length)return 'Nenhum servidor disponível.';
 const links=new Map();
 for(let k=0;k<guilds.length;k+=4){
  await Promise.all(guilds.slice(k,k+4).map(async g=>links.set(g.id,await publicLink(g))));
 }
 const batches=render(guilds,links);
 ch=await fresh();
 const root=store.get(i.guildId);
 const saved=root.directoryPosts??={};
 const ids=saved[ch.id]??=[];
 for(const [index,body] of batches.entries()){
  const reason=check();
  if(reason)return reason;
  if(ids[index]){
   try{await ch.messages.edit(ids[index],body);continue;}
   catch(err){if(err.code!==10008)throw err;}
  }
  const sent=await ch.send(body);
  ids[index]=sent.id;
  store.save();
 }
 while(ids.length>batches.length){
  const reason=check();
  if(reason)return reason;
  try{await ch.messages.edit(ids.at(-1),{flags:v2,components:[text('-# Fim da lista • Bloco anterior desatualizado.')]});}
  catch(err){if(err.code!==10008)throw err;}
  ids.pop();
  store.save();
 }
 const count=[...links.values()].filter(Boolean).length;
 return 'Lista publicada • '+guilds.length+' servidores • '+count+' convites públicos. [Abrir lista](https://discord.com/channels/'+i.guildId+'/'+ch.id+'/'+ids[0]+')';
}

async function handle(i){
 const slash=i.isChatInputCommand()&&i.commandName==='servidores';
 const legacy=i.isButton()&&i.customId.startsWith('nerolist:');
 if(!slash&&!legacy)return false;
 const deny=async content=>{await i.reply(privateReply(content));return true;};
 if(!official(i.guildId))return deny('Disponível apenas no servidor oficial.');
 if(legacy)return deny('Use /servidores para publicar a lista atualizada.');
 await i.deferReply({flags:ephemeral});
 const owner=await ownerId(i.client.application);
 if(!owner||i.user.id!==owner){
  await i.editReply('Consulta exclusiva do proprietário do NERO.');return true;
 }
 if(publishing.has(i.guildId)){await i.editReply('A lista já está sendo atualizada.');return true;}
 publishing.add(i.guildId);
 let result;
 try{result=await publish(i,owner);}
 catch(err){
  console.warn('[NERO] Publicação interrompida:',err.code||err.name);
  result='Não consegui concluir a publicação. Confira se o NERO pode ver o canal e enviar mensagens, depois tente /servidores novamente.';
 }finally{publishing.delete(i.guildId);}
 await i.editReply({content:result,allowedMentions:{parse:[]}});
 return true;
}
module.exports={handle,render,observe,count,summarize,invite,publicLink,privateChannel};
