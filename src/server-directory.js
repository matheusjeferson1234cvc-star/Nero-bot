'use strict';
const {official}=require('./official-status-logic');
const store=require('./store');
const panels=new Map();
const hour=3600000;
const pageSize=3;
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
function card(g,now,url=invite(g)){
 const name=(g.name||'').replace(/[\x00-\x1f@<>*_~`|[\]\\#]/g,' ').trim()||g.id;
 const title='### '+name+'\n-# '+g.id+'  •  '+(g.memberCount??'—')+' membros';
 if(!g.available)return {type:17,accent_color:0xe5ab40,components:[text(title+'\nServidor indisponível')]};
 const {lines,warning}=summarize(g,store.peek(g.id)||{},now);

 const header=text(title);
 const icon=g.iconURL?.({size:128});
 const components=[icon?{type:9,components:[header],accessory:{type:11,media:{url:icon}}}:header,
  text(lines.join('\n')),url?{type:1,components:[{type:2,style:5,label:'Entrar no servidor',url}]}:text('-# Sem convite público cadastrado')];
 return {type:17,accent_color:warning?0xe5ab40:0x5965ed,components};
}
function render(guilds,page,now=Date.now()){
 const last=Math.max(0,Math.ceil(guilds.length/pageSize)-1);
 page=Math.min(page,last);
 const button=(label,n,disabled=false)=>({type:2,style:2,label,custom_id:'nerolist:'+n+':'+label,disabled});
 return {flags:v2,allowedMentions:{parse:[]},components:[
  text('## NERO · '+guilds.length+' servidores\n-# Últimos 7 dias • Registros disponíveis e contagens desde a atualização • '+(page+1)+'/'+(last+1)),
  ...guilds.slice(page*pageSize,(page+1)*pageSize).map(g=>card(g,now)),
  {type:1,components:[button('Anterior',Math.max(0,page-1),!page),button('Atualizar',page),button('Próxima',page+1,page===last)]}
 ]};
}
async function handle(i){
 const slash=i.isChatInputCommand()&&i.commandName==='servidores';
 const match=i.isButton()&&/^nerolist:(\d{1,8}):(Anterior|Atualizar|Próxima)$/.exec(i.customId);
 if(!slash&&!match)return false;
 const deny=async()=>{await i.reply(privateReply('Consulta exclusiva do proprietário do NERO.'));return true;};
 if(!official(i.guildId))return deny();
 if(await ownerId(i.client.application)!==i.user.id)return deny();
 const guilds=[...i.client.guilds.cache.values()].sort((a,b)=>(a.name||'').localeCompare(b.name||'','pt-BR')||a.id.localeCompare(b.id));
 let page=slash?0:Number(match[1]);
 const query=slash&&i.options.getString('buscar')?.trim().toLowerCase();
 if(query){
  const index=guilds.findIndex(g=>g.id===query||(g.name||'').toLowerCase().includes(query));
  if(index<0){await i.reply(privateReply('Nenhum servidor encontrado.'));return true;}
  page=Math.floor(index/pageSize);
 }
 const body=render(guilds,page);
 if(slash)await i.reply({...body,flags:v2|ephemeral});
 else await i.update(body);
 return true;
}
async function ownerId(app){
 const configured=String(process.env.BOT_OWNER_DISCORD_ID||'').trim();
 if(configured)return /^\d{17,20}$/.test(configured)?configured:null;
 const account=app.owner||(await app.fetch().catch(()=>null))?.owner;
 const id=account?.ownerId||account?.id;
 return /^\d{17,20}$/.test(id||'')?id:null;
}

// Envio único para o proprietário, sem publicar nos canais dos servidores.
async function sendExample(client){
 const id=String(process.env.NERO_OFFICIAL_GUILD_ID||'').trim();
 if(!official(id))return false;
 const guild=client.guilds.cache.get(id);
 if(!guild?.available||store.peek(id)?.directoryExampleV1)return false;
 const owner=await ownerId(client.application);
 if(!owner)return false;
 const member=await guild.members.fetch(owner);
 if(member.id!==owner||member.user.bot)return false;
 let link=invite(guild);
 if(!link){
  const support=await client.fetchInvite('SWTnKfXJ8R').catch(()=>null);
  if(support?.guild?.id===id)link='https://discord.gg/SWTnKfXJ8R';
 }
 const now=Date.now();
 const message=await member.send({
  flags:v2,allowedMentions:{parse:[]},nonce:'nero-dir-'+owner.slice(-16),enforceNonce:true,
  components:[
   text('## NERO • '+client.guilds.cache.size+' servidores conectados\n-# Servidor oficial • Uso registrado nos últimos 7 dias'),
   card(guild,now,link),
   text('Use **/servidores** no servidor oficial para consultar a lista completa.\n-# Dados disponíveis em <t:'+Math.floor(now/1000)+':f> • Metas e Música contam a partir da atualização.')
  ]
 });
 store.get(id).directoryExampleV1=message.id;
 store.save();
 return true;
}
module.exports={sendExample,handle,render,observe,count,summarize,invite};
