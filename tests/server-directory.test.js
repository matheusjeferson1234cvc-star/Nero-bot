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
function setup(){
 const messages=new Map();
 const rules=new Map([[id,{id,deny:new Set([1024n]),allow:new Set()}]]);
 const channel={id:'channel',guildId:id,type:0,permissionOverwrites:{cache:rules},
  async send(body){const key='msg'+messages.size;messages.set(key,body);return {id:key}},
  messages:{async edit(key,body){assert.ok(messages.has(key));messages.set(key,body)}}};
 const cache=new Map(Array.from({length:27},(_,k)=>[String(k),{...guild,id:String(k),name:'Servidor '+k,iconURL:()=> 'https://cdn.discordapp.com/icon.png',vanityURLCode:'link'+k}]));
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
 assert.equal(messages.size,6);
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
 assert.equal(messages.size,6);
 assert.match(JSON.stringify([...messages.values()]),/Novo nome/);
});
test('convite público do widget e fallback de membro',async()=>{
 const g={...guild,fetchWidget:async()=>({instantInvite:'https://discord.gg/Nero'})};
 assert.equal(await dir.publicLink(g),'https://discord.gg/Nero');
 g.fetchWidget=async()=>{throw Error('indisponível')};
 assert.equal(await dir.publicLink(g),null);
 const b=dir.render([g],new Map())[0];
 assert.equal(b.components[1].components.at(-1).components[0].url,'https://discord.com/channels/'+id);
});
