'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const D=require('discord.js');
const core=require('../src/core');
const store=require('../src/store');
const {commands}=require('../src/commands');
const {forGuild}=require('../src/official-status-logic');

test('roteamento real sem conexão ao Discord', {timeout:15000},async t=>{
 const guildId='123456789012345678', data=core.defaultGuild();
 const member={roles:{cache:new Map([['night',{}]])},permissions:new D.PermissionsBitField(0n)};
 const guild={id:guildId,name:'Teste',members:{fetch:async()=>member,cache:new Map()},channels:{fetch:async()=>null}};
 const env={...process.env};
 t.after(()=>{process.env=env;});
 process.env={...env,DISCORD_TOKEN:'mock',NERO_OFFICIAL_GUILD_ID:guildId,LAVALINK_HOST:'',CENTRAL_API_URL:'',NERO_BOT_API:'',BOT_SYNC_SECRET:''};
 t.mock.method(store,'get',()=>data);
 t.mock.method(store,'save',()=>{});
 t.mock.method(core,'onShift',()=>true);
 t.mock.method(global,'fetch',async()=>Response.json({flags:1<<18}));
 let ready;
 const login=new Promise(resolve=>{ready=resolve;});
 t.mock.method(D.Client.prototype,'login',async function(){ready(this);});
 require('../src/bot');
 const client=await login;
 t.after(()=>client.destroy());
 client.guilds.cache.set(guildId,guild);
 const [dispatch]=client.listeners(D.Events.InteractionCreate);
 const errors=t.mock.method(require("../src/error-monitor"),"report",async()=>{});
 function interaction(options){
  const responses=[];
  return {client,guild,guildId,user:{id:'member',username:'Ana'},member,memberPermissions:member.permissions,
   inGuild:()=>true,isChatInputCommand:()=>!!options.commandName,isButton:()=>!!options.customId,
   isRoleSelectMenu:()=>false,isStringSelectMenu:()=>false,isChannelSelectMenu:()=>false,isUserSelectMenu:()=>false,
   isAnySelectMenu:()=>false,isModalSubmit:()=>false,isMessageComponent:()=>!!options.customId,
   channel:{permissionsFor:()=>member.permissions},options:{getChannel:()=>null},responses,
   reply:async x=>responses.push(x),editReply:async x=>responses.push(x),
   async deferReply(opts){this.privateReply=opts.ephemeral || (opts.flags & D.MessageFlags.Ephemeral);},
   deferUpdate:async()=>{},...options};
 }
 await t.test('todos os comandos restritos rejeitam membro sem permissões antes de publicar',async()=>{
  for(const command of forGuild(guildId,commands).filter(c=>c.default_member_permissions)){
   const i=interaction({commandName:command.name});
   await dispatch(i);
   assert.equal(i.responses.length,1,command.name);
   assert.ok(i.privateReply || (i.responses[0].flags & D.MessageFlags.Ephemeral),command.name);
   assert.equal(errors.mock.callCount(),0,command.name);
  }
 });
 await t.test('convite em PV exige destinatário, inicia o ponto uma vez e atualiza a imagem',async()=>{
  data.settings.shifts.noite.roleIds=['night'];
  const card=core.createCard(data,{shift:'noite',name:'Orion',leaderId:'leader',invitees:['member']});
  const click=async id=>{
   const i=interaction({guild:null,guildId:null,inGuild:()=>false,user:{id},customId:'dm:yes:'+guildId+':'+card.id});
   await dispatch(i);
   return i.responses[0].files[0].description;
  };
  assert.match(await click('stranger'),/não é para você/);
  assert.equal(card.status,'pending');
  assert.match(await click('member'),/iniciou o serviço/);
  assert.equal(card.status,'active');
  assert.match(await click('member'),/indisponível/);
  assert.equal(card.history.filter(x=>x.event==='started').length,1);
 });
});
