'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
process.env.DATA_DIR=fs.mkdtempSync(require('node:path').join(require('node:os').tmpdir(),'store-test-'));
const D=require('discord.js'),P=D.PermissionFlagsBits;
const {templates,layout,install}=require('../src/nero-store/templates');
const {configure}=require('../src/nero-store/modules');
const {snapshot}=require('../src/site-module-config');
let seq=100000000000000001n;
const id=()=>String(seq++);
function fixture(){
 const channels=new D.Collection(),roles=new D.Collection(),messages=new Map();
 const create=map=>async data=>{
  const item={...data,id:id(),send:async payload=>{
   assert.equal(payload.flags,D.MessageFlags.IsComponentsV2);
   for(const comp of payload.components)JSON.stringify(comp);
   messages.set(item.id,payload);return {id:id()};
  }};
  map.set(item.id,item);return item;
 };
 const guild={id:id(),name:'Nero',iconURL:()=>null,members:{me:{id:id(),permissions:new D.PermissionsBitField(P.Administrator)}},
  roles:{fetch:async()=>roles,create:create(roles)},channels:{fetch:async k=>k?channels.get(k):channels,create:create(channels)}};
 return {guild,channels,roles,messages};
}
for(const [key,def] of Object.entries(templates)){
 const create=async()=>{const x=fixture();return {...x,result:await install(x.guild,key)};};
 test(key+' • categorias e vínculos de texto e voz',async()=>{
  const {channels,result}=await create();
  for(const group of layout(key))for(const ch of group.channels){
   const item=channels.get(result.byChannel[ch.id]);
   assert.equal(item.parent,result.byCategory[group.id]);assert.equal(item.type,ch.type);
  }
  assert.equal(new Set(result.channelIds).size,result.channels);
 });
 test(key+' • cargos sem privilégios globais',async()=>{
  const {roles}=await create();assert.equal(roles.size,def.roles.length);
  for(const r of roles.values()){assert.deepEqual(r.permissions,[]);assert.ok(r.color);}
  assert.equal(roles.filter(r=>r.hoist).size,key==='familia'?3:2);
 });
 test(key+' • auditoria privada e somente leitura',async()=>{
  const {guild,channels,result:r}=await create();
  for(const [name,c] of Object.entries(r.byChannel))if(name.startsWith('log-')){
   const list=channels.get(c).permissionOverwrites;
   assert.ok(list.find(o=>o.id===guild.id).deny.includes(P.ViewChannel));
   const allowed=list.filter(o=>o.id!==guild.members.me.id&&o.allow?.includes(P.ViewChannel)).map(o=>def.roles[r.roleIds.indexOf(o.id)]);
   for(const leader of def.leaders)assert.ok(allowed.includes(leader));
   if(name==='log-geral')assert.deepEqual(allowed,def.leaders);
   for(const label of allowed)assert.ok(def.leaders.includes(label)||/^(Resp|Aux|Equipe|Instrutor|Sup|Moderador)/.test(label),label);
   assert.ok(list[1].deny.includes(P.SendMessages));
  }
 });
 test(key+' • painéis públicos permitem interação e bloqueiam tópicos',async()=>{
  const {channels,result}=await create();
  for(const name of ['bem-vindo','saída','boosts','convites']){
   const all=channels.get(result.byChannel[name]).permissionOverwrites[0];
   assert.ok(all.allow.includes(P.UseApplicationCommands));assert.ok(all.deny.includes(P.CreatePublicThreads));
  }
 });
 test(key+' • seleção e isolamento dos candidatos',async()=>{
  const {channels,result:r}=await create();
  if(['comunidade','familia'].includes(key)){assert.ok(!r.byChannel.entrevista&&!r.byChannel.recrutamento);return;}
  const rules=k=>channels.get(r.byChannel[k]).permissionOverwrites;
  assert.ok(rules('entrevista')[0].allow.includes(P.ViewChannel));
  assert.ok(rules('entrevista')[0].deny.includes(P.Connect));
  assert.ok(rules('espera').find(o=>o.id===r.roleIds[def.roles.indexOf('Aguardando Entrevista')]).allow.includes(P.Connect));
  assert.ok(!rules('chat').some(o=>o.id===r.roleIds[def.roles.indexOf('Aguardando Entrevista')]));
  assert.ok(rules('entrevista').find(o=>o.id===r.roleIds[def.roles.indexOf('Equipe de Recrutamento')]).allow.includes(P.MoveMembers));
 });
 test(key+' • publicação, permissões de revisão e contrato do site',async()=>{
  const {guild,result:r,messages}=await create();
  let goals=false;
  const g=await configure(guild,key,r,id(),{notify:g=>g,publishGoals:async()=>{goals=true;}});
  const cfg=snapshot(g);require('../src/bot-config-schema').normalize(g.settings);
  if(def.family)assert.equal(cfg.support,undefined);
  else assert.equal(cfg.support.categoryId,r.byCategory.tickets);
  if(def.community)assert.equal(cfg.registration,undefined);else
  assert.ok(!cfg.registration.reviewerRoleIds.includes(cfg.registration.approvedRoleIds[0]));
  assert.equal(goals,['familia','fac-coop'].includes(key));
  assert.equal(g.settings.auditChannelId,r.byChannel['log-geral']);
  assert.equal(g.settings.welcome.join.channelId,r.byChannel['bem-vindo']);
  if(def.extra.includes('bate-ponto'))assert.equal(g.settings.panel.published.channelId,r.byChannel['bate-ponto']);
  for(const name of ['atendimento','registro','recrutamento','academia','reuniões','hierarquia','justificativas','metas','boletins','bate-ponto']){
   if(name==='academia')assert.ok(!messages.has(r.byChannel[name]));
   else if(r.byChannel[name])assert.ok(messages.has(r.byChannel[name]),name);
  }
 });
 test(key+' • interrupção preserva inventário parcial',async()=>{
  const {guild,channels}=fixture(),original=guild.channels.create;
  guild.channels.create=data=>{if(channels.size===3)throw Error('429');return original(data);};
  await assert.rejects(install(guild,key),e=>e.installPartial.channels===3&&e.installPartial.roles===def.roles.length);
 });
 test(key+' • bloqueia reinstalação sem duplicar cargos',async()=>{
  const {guild,roles}=await create();
  await assert.rejects(install(guild,key),/duplicata/);assert.equal(roles.size,def.roles.length);
 });
}
const {ledger}=require('../src/nero-store/recovery');
for(const action of ['install_complete','install_fail'])test('reinício reconcilia uma única vez '+action,async()=>{
 const owner=id(),operation=require('node:crypto').randomUUID(),queue=ledger(process.env.DATA_DIR,'before');
 await assert.rejects(queue.settle(async()=>{throw Error('offline');},{user:{id:owner}},action,operation));
 const restarted=ledger(process.env.DATA_DIR,'after'),calls=[];
 const api=async(i,a,d)=>{calls.push([i.user.id,a,d.id]);return {status:a==='install_complete'?'completed':'failed'};};
 await queue.recover(api,owner);await restarted.recover(api,id());assert.equal(calls.length,0);
 await restarted.recover(api,owner);await restarted.recover(api,owner);
 assert.deepEqual(calls,[[owner,action,operation]]);
});
