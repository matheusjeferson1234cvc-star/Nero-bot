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
function interaction(extra={}){
 return {guildId:id,user:{id:owner},client:{application:{owner:{id:owner}},guilds:{cache:new Map([[id,guild]])}},
 isChatInputCommand:()=>true,commandName:'servidores',isButton:()=>false,options:{getString:()=>null},
 reply(b){this.body=b},...extra};
}
test('somente dono no servidor oficial, inclusive nos botões',async()=>{
 for(const extra of [{guildId:owner},{user:{id:id}},{isChatInputCommand:()=>false,isButton:()=>true,customId:'nerolist:0:Atualizar',user:{id}}]){
  const i=interaction(extra);await dir.handle(i);assert.equal(i.body.flags,64);assert.ok(!i.body.components);
 }
 const i=interaction();await dir.handle(i);assert.equal(i.body.flags,32832);
 process.env.BOT_OWNER_DISCORD_ID=id;
 const other=interaction();await dir.handle(other);assert.equal(other.body.flags,64);
 delete process.env.BOT_OWNER_DISCORD_ID;
});
test('paginação e convites sem criação de links',()=>{
 const gs=Array.from({length:7},(_,k)=>({...guild,id:String(k)}));
 assert.equal(dir.render(gs,0).components.length,5);
 assert.equal(dir.render(gs,9).components.length,3);
 assert.equal(dir.invite(guild),undefined);
 assert.equal(dir.invite({...guild,vanityURLCode:'nero'}),'https://discord.gg/nero');
});
test('contagens agregadas e canais ausentes, sem dados pessoais',()=>{
 const now=Date.now();
 dir.count(id,'Música',now-169*3600000);dir.count(id,'Metas',now);
 const d={...store.peek(id),registration:{panel:{channelId:'ok'},settings:{enabled:false},records:[{submittedAt:now,whatsapp:'privado'}]},cards:[{startedAt:now-9*86400000}],recruitmentV2:{panel:{channelId:'missing'}}};
 const s=dir.summarize(guild,d,now);
 assert.equal(s.warning,true);
 const line=s.lines.join(' ');
 assert.match(line,/Metas \*\*1/);assert.match(line,/Fechado · Registro/);assert.doesNotMatch(line,/privado|Música|Ponto/);
});
test('exemplo real só no PV do proprietário, sem repetir nem marcar falha como envio',async()=>{
 const client=interaction().client;
 const g={...guild,memberCount:57,members:{fetch:async()=>{throw Error('sem acesso')}}};
 client.guilds.cache.set(id,g);
 client.fetchInvite=async()=>({guild:{id}});
 await assert.rejects(dir.sendExample(client));
 const deliveries=[];
 g.members.fetch=async recipient=>({id:recipient,user:{bot:false},send:async payload=>{
  assert.equal(recipient,owner);
  deliveries.push(payload);
  return {id:'sent'};
 }});
 assert.equal(await dir.sendExample(client),true);
 assert.equal(await dir.sendExample(client),false);
 assert.equal(deliveries.length,1);
 assert.equal(deliveries[0].flags,32768);
 assert.match(JSON.stringify(deliveries),/57 membros/);
 assert.match(JSON.stringify(deliveries),/SWTnKfXJ8R/);
});
