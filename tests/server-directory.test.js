'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
process.env.DATA_DIR=fs.mkdtempSync(require('node:path').join(require('node:os').tmpdir(),'nero-dir-'));
process.on('exit',()=>fs.rmSync(process.env.DATA_DIR,{recursive:true,force:true}));
const id=process.env.NERO_OFFICIAL_GUILD_ID='123456789012345678';
const owner='223456789012345678';
delete process.env.BOT_OWNER_DISCORD_ID;
delete process.env.NERO_SUPPORT_URL;
const dir=require('../src/server-directory'),store=require('../src/store');
const guild={id,name:'Nero',available:true,channels:{cache:new Map([['ok',{}]])}};
test('contagens agregadas e canais ausentes, sem dados pessoais',()=>{
 const now=Date.now();
 dir.count(id,'Música',now-169*3600000);dir.count(id,'Metas',now);
 const d={...store.peek(id),registration:{panel:{channelId:'ok'},settings:{enabled:false},records:[{submittedAt:now,whatsapp:'privado'}]},cards:[{startedAt:now-9*86400000}],recruitmentV2:{panel:{channelId:'missing'}}};
 const s=dir.summarize(guild,d,now);
 assert.equal(s.warning,true);
 const line=s.lines.join(' ');
 assert.match(line,/Metas \*\*1/);assert.match(line,/Fechado · Registro/);assert.doesNotMatch(line,/privado|Música|Ponto/);
});
let nextChannel=0;
function setup(){
 const messages=new Map();
 const rules=new Map([[id,{id,deny:new Set([1024n]),allow:new Set()}]]);
 const channel={guild:{roles:{everyone:{}},members:{cache:new Map()}},permissionsFor:()=>new Set([1024n]),id:'channel'+(++nextChannel),guildId:id,type:0,permissionOverwrites:{cache:rules},
  async send(body){const key='msg'+messages.size;messages.set(key,body);return {id:key}},
  messages:{async edit(key,body){assert.ok(messages.has(key));messages.set(key,body)}}};
 const cache=new Map(Array.from({length:27},(_,k)=>[String(k),{...guild,id:String(k),name:'Servidor '+k,iconURL:()=> 'https://cdn.discordapp.com/icon.png',vanityURLCode:'link'+k,client:{fetchInvite:async()=>({guild:{id:String(k)}})}}]));
 const i={channel,channelId:channel.id,guildId:id,guild:{channels:{fetch:async()=>channel}},user:{id:owner},
  client:{user:{id:'bot'},application:{owner:{id:owner}},guilds:{cache}},
  isChatInputCommand:()=>true,commandName:'servidores',isButton:()=>false,
  async deferReply(b){assert.equal(b.flags,64)},async reply(b){this.response=b},async editReply(b){this.response=b}};
 return {messages,rules,i,cache};
}
test('bloqueia outro servidor, outro usuário, canal público e cargo adicional',async()=>{
 for(const mode of ['guild','owner','public','role']){
  const {i,rules,messages}=setup();
  if(mode==='guild')i.guildId=owner;
  if(mode==='owner')i.user.id=id;
  if(mode==='public')rules.clear();
  if(mode==='role')rules.set('staff',{id:'staff',allow:new Set([1024n])});
  await dir.handle(i);
  assert.ok(i.response);
  assert.equal(messages.size,0);
 }
});
test('lista integral V2 de 27 servidores, sem paginação nem duplicação',async()=>{
 const {i,messages,cache}=setup();
 await dir.handle(i);
 assert.equal(messages.size,7);
 const count=c=>1+(c.components||[]).reduce((n,x)=>n+count(x),0)+(c.accessory?1:0);
 const links=[];
 for(const b of messages.values()){
  assert.equal(b.flags,32768);
  assert.ok(count(b)-1<=40);
  for(const c of b.components.slice(1))links.push(c.components.at(-1).components[0].url);
 }
 assert.equal(new Set(links).size,27);
 assert.ok(links.includes('https://discord.gg/link26'));
 cache.get('0').name='Novo nome';
 await dir.handle(i);
 assert.equal(messages.size,7);
 assert.match(JSON.stringify([...messages.values()]),/Novo nome/);
});
test('convite público do widget e ausência de convite',async()=>{
 const g={...guild,client:{fetchInvite:async()=>({guild:{id}})},fetchWidget:async()=>({instantInvite:'https://discord.gg/Nero'})};
 assert.equal(await dir.publicLink(g),'https://discord.gg/Nero');
 g.fetchWidget=async()=>{throw Error('indisponível')};
 assert.equal(await dir.publicLink(g),null);
 const b=dir.render([g],new Map())[0];
 assert.equal(b.components[1].components.at(-1).components[0].custom_id,'nerolink:'+id);
 assert.ok(!JSON.stringify(b).includes('discord.com/channels/'));
});
function withRoles(){
 const ctx=setup();
 const {i,rules}=ctx;
 rules.set('cargo',{id:'cargo',allow:new Set([1024n])});
 const members=i.channel.guild.members.cache;
 for(const member of [owner,'bot','admin','outro']){
  members.set(member,{id:member,permissions:new Set(member==='admin'?[8n]:[])});
 }
 i.channel.guild.memberCount=members.size;
 i.channel.permissionsFor=m=>new Set(m.id==='outro'?[]:[1024n]);
 return ctx;
}
test('aceita cargo privado, exceção individual e administrador, ignorando canal antigo',async()=>{
 const {i,messages}=withRoles();
 const fresh=i.channel;
 i.guild.channels.fetch=async()=>fresh;
 i.channel={type:0,guildId:id};
 await dir.handle(i);
 assert.equal(messages.size,7);
});
test('identifica acesso efetivo extra sem publicar',async()=>{
 const {i,messages}=withRoles();
 i.channel.permissionsFor=()=>new Set([1024n]);
 await dir.handle(i);
 assert.match(i.response.content,/<@outro>/);
 assert.equal(messages.size,0);
});
test('completa o cache de membros antes de autorizar',async()=>{
 const {i,messages}=withRoles();
 const guild=i.channel.guild;
 const member=guild.members.cache.get('outro');
 guild.members.cache.delete('outro');
 i.guild.members={fetch:async()=>guild.members.cache.set('outro',member)};
 await dir.handle(i);
 assert.equal(messages.size,7);
});
test('revalida acesso se a permissão mudar durante a consulta',async()=>{
 const {i,messages}=withRoles();
 let calls=0;
 i.guild.channels.fetch=async()=>{
  if(++calls===2)i.channel.permissionsFor=()=>new Set([1024n]);
  return i.channel;
 };
 await dir.handle(i);
 assert.equal(messages.size,0);
 assert.match(i.response.content,/outro/);
});
test('rejeita convites pausados, gastos, vencidos ou de outro servidor',async()=>{
 const g={...guild,vanityURLCode:'teste',client:{}};
 for(const info of [{guild:{id:owner}},{guild,expiresTimestamp:1},{guild,maxUses:1,uses:1}]){
  g.client.fetchInvite=async()=>info;
  assert.equal(await dir.publicLink(g),null);
 }
 g.client.fetchInvite=async()=>({guild});
 g.features=['INVITES_DISABLED'];
 assert.equal(await dir.publicLink(g),null);
});
test('cadastro de suporte restrito ao administrador local, com validação e remoção',async()=>{
 const {i}=setup();
 const g=i.guild={...guild,client:{fetchInvite:async()=>({guild})}};
 i.commandName='convite-suporte';
 i.options={getSubcommand:()=> 'cadastrar',getString:()=> 'discord.gg/autorizado?ref=teste'};
 await dir.handle(i);
 assert.equal(await dir.publicLink(g),null);
 i.memberPermissions=new Set([8n]);
 i.options.getString=()=> 'https://discord.gg.exemplo.com/teste';
 await dir.handle(i);
 assert.equal(await dir.publicLink(g),null);
 i.options.getString=()=> 'discord.gg/autorizado?ref=teste';
 await dir.handle(i);
 assert.equal(await dir.publicLink(g),'https://discord.gg/autorizado');
 i.options.getSubcommand=()=> 'remover';
 await dir.handle(i);
 assert.equal(await dir.publicLink(g),null);
});
test('botão verifica o link atual em privado somente para o proprietário',async()=>{
 const {i}=setup();
 i.isChatInputCommand=()=>false;i.isButton=()=>true;i.customId='nerolink:17';
 i.user.id=id;
 await dir.handle(i);
 assert.doesNotMatch(JSON.stringify(i.response),/discord.gg/);
 i.user.id=owner;
 await dir.handle(i);
 assert.match(i.response,/discord.gg\/link17/);
});
test('automação local exige autorização, reutiliza, renova e revoga convites de suporte',async()=>{
 const {i}=setup();
 let sent=0,deleted=0,used=false;
 const ch={id:'entrada',guildId:id,type:0,permissionsFor:()=>({has:()=>true}),async createInvite(opts){
  assert.equal(opts.maxAge,3600);
  assert.equal(opts.maxUses,1);
  assert.equal(opts.unique,true);
  used=false;
  return {channelId:this.id,guild:{id},url:'https://discord.gg/suporte'+(++sent)};
 }};
 const g=i.guild={...guild,members:{me:{}},channels:{fetch:async()=>ch},
  invites:{delete:async()=>{deleted++}},
  client:{fetchInvite:async()=>{if(used)throw Object.assign(Error(),{code:10006});return {guild:{id}};}}};
 i.commandName='convite-suporte';
 i.options={getSubcommand:()=> 'automatico',getChannel:()=>ch};
 await dir.handle(i);
 assert.equal(await dir.publicLink(g),null);
 i.memberPermissions=new Set([8n]);
 await dir.handle(i);
 assert.equal(sent,0);
 const pair=await Promise.all([dir.publicLink(g),dir.publicLink(g)]);
 assert.equal(pair[0],pair[1]);
 assert.equal(await dir.publicLink(g),'https://discord.gg/suporte1');
 used=true;
 g.features=['INVITES_DISABLED'];
 assert.equal(await dir.publicLink(g),null);
 g.features=[];
 assert.equal(await dir.publicLink(g),'https://discord.gg/suporte2');
 i.options.getSubcommand=()=> 'remover';
 await dir.handle(i);
 assert.equal(deleted,1);
 assert.equal(await dir.publicLink(g),null);
 assert.equal(sent,2);
});
