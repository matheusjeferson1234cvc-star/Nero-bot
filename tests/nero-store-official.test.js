'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const D=require('discord.js'),P=D.PermissionFlagsBits,T=D.ChannelType;
const {templates,layout,overwrites,capacity,missing,roleName}=require('../src/nero-store/templates');
const {modal,recharge,receipt,amount,configuration,home,preview}=require('../src/nero-store');
const {shifts}=require('../src/nero-store/catalog');
const guild={id:'123456789012345678',name:'NERO',ownerId:'owner',members:{me:{id:'bot',roles:{highest:{position:2}},permissions:new D.PermissionsBitField(P.Administrator)}}};
const expected={'fac-coop':[12,12],familia:[7,4],pm:[15,12],pc:[15,12],bope:[15,12],prf:[15,11],hospital:[15,12],comunidade:[8,5]};
for(const [key,d] of Object.entries(templates)){
 const groups=layout(key),channels=groups.flatMap(g=>g.channels);
 const roles=d.roles.map(id=>({id}));
 const acl=(access,readOnly=true)=>overwrites(guild,d,roles,access,readOnly);
 test(key+' • quantidades oficiais e nomes de voz',()=>{
  assert.deepEqual([groups.length,channels.filter(c=>c.type===T.GuildVoice).length],expected[key]);
  assert.ok(channels.every(c=>c.name.length<=100&&c.name.includes('・')));
  assert.equal(new Set(d.roles).size,d.roles.length);
  assert.equal(d.colors.length,d.roles.length);
  assert.ok(d.roles.every((r,index)=>roleName(r,index,key).length<=100));
 });
 test(key+' • visitante e advertências não liberam áreas internas',()=>{
  const ids=acl('members').map(o=>o.id);
  for(const denied of ['Visitante','Aguardando Registro','Aguardando Entrevista','Advertência I','Booster','Bots'])assert.ok(!ids.includes(denied));
  assert.ok(ids.includes(d.ranks.at(-1)));
 });
 test(key+' • canais importantes bloqueiam reações, arquivos, enquetes e threads',()=>{
  const list=acl('public');
  for(const perm of [P.SendMessages,P.AttachFiles,P.AddReactions,P.SendPolls,P.CreatePrivateThreads,P.CreatePublicThreads,P.SendMessagesInThreads])assert.ok(list[0].deny.includes(perm));
  const bot=list.find(o=>o.id==='bot');
  assert.ok(bot.allow.includes(P.SendMessages));assert.ok(!bot.allow.includes(P.Administrator));
 });
 test(key+' • limite combinado antes da reforma',()=>{
  const count=groups.length+channels.length,roles={size:250-d.roles.length,get:()=>undefined};
  assert.deepEqual(capacity(guild,key,roles,{size:500-count}),[]);
  assert.equal(capacity(guild,key,{...roles,size:roles.size+1},{size:501-count}).length,2);
 });
 test(key+' • limite de componentes e textos do Discord',()=>{
  for(const v of [configuration({guild,user:{id:'owner'}},key),preview(key,guild,'owner')]){
   const blocks=v.components[0].toJSON().components;
   assert.ok(blocks.length<40);assert.ok(blocks.reduce((n,b)=>n+(b.content?.length||0),0)<4000);
   for(const b of blocks)for(const item of b.components||[])assert.ok(item.custom_id.length<=100);
  }
 });
 if(d.duty){
  test(key+' • supervisores isolados nos quatro turnos',()=>{
   for(const shift of Object.values(shifts)){
    const viewers=acl('log:'+shift.toLowerCase()).map(o=>o.id).filter(n=>n.startsWith('Sup.'));
    assert.deepEqual(viewers,['Sup. '+shift]);
   }
  });
  test(key+' • patentes e departamentos sem metas',()=>{
   assert.ok(!d.roles.some(r=>/meta|dono|gerente/i.test(r)));
   assert.ok(!channels.some(c=>/metas/.test(c.id)));
   assert.ok(d.roles.includes('Efetivo'));
   assert.equal(d.ranks.at(-1),({pm:'Aluno Soldado',pc:'Agente',prf:'Aluno PRF',bope:'Recruta',hospital:'Estagiário'})[key]);
   assert.equal(groups.find(g=>g.id==='tickets').channels.length,0);
   assert.equal(groups.find(g=>g.id==='exams').access,'academy');
  });
 }
}
test('PC • coordenação na reunião superior sem acesso ao alto comando',()=>{
 const d=templates.pc;
 for(const id of ['Coordenador','Coordenador Auxiliar']){
  const roles=d.roles.map(id=>({id}));
  assert.ok(overwrites(guild,d,roles,'superior').some(o=>o.id===id));
  assert.ok(!overwrites(guild,d,roles,'leaders').some(o=>o.id===id));
 }
 assert.ok(!d.roles.includes('Cadete'));
});
test('comunidade dispensa apelidos e movimentação de candidatos',()=>{
 const g={members:{me:{permissions:{has:p=>![P.ManageNicknames,P.MoveMembers].includes(p)}}}};
 assert.deepEqual(missing(g,'comunidade'),[]);
 assert.equal(missing(g,'pm').length,2);
});
test('recarga • presets em centavos e valor livre',()=>{
 const menu=recharge().components[0].toJSON().components.find(b=>b.components?.[0].options).components[0];
 assert.deepEqual(menu.options.map(o=>o.value),['250','500','1000','2000','5000','custom']);
 assert.equal(modal().toJSON().components.length,1);
 assert.equal(modal().toJSON().components[0].component.custom_id,'amount');
 assert.equal(amount('2,5'),250);assert.equal(amount('2.499'),null);
});
test('carteira e recibo sempre privados',()=>{
 for(const v of [home(250,250),receipt({status:'approved',balanceCents:250,amountCents:250,id:'order'})]){
  assert.ok(v.flags&D.MessageFlags.Ephemeral);
  assert.match(JSON.stringify(v.components),/2,50/);
 }
});
