'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {commands}=require('../src/commands');
const {forGuild,names}=require('../src/official-status-logic');
const music=require('../src/music').commands.map(c=>c.name);
const official='123456789012345678';
for (const [type,id] of [['oficial',official],['comum','987654321012345678']]) {
 test('comandos, painéis e permissões no servidor '+type,()=>{
  const registered=forGuild(id,commands,official);
  const keys=new Set(registered.map(c=>c.name));
  assert.equal(keys.size,registered.length);
  for (const name of names) assert.equal(keys.has(name),id===official,name);
  for (const name of ['painelregistro','painelrecrutamento','paineljustificativas','painelbateponto',
   'painelatendimento','painelreuniao','painelhierarquia','painelcompeticao','painelboletim','painelmetas',
   'aplicarprova','boasvindas','fiscalizarponto','presenca','efetivos','ranking','lock','unlock',...music]) assert.ok(keys.has(name),name);
  for(const command of registered){
   const permission=music.includes(command.name)?null:['lock','unlock'].includes(command.name)?'16':'8';
   assert.equal(command.default_member_permissions,permission,command.name);
   assert.ok(command.description.length<=100);
   assert.ok((command.options||[]).length<=25);
   assert.match(command.name,/^[a-z0-9_-]{1,32}$/);
  }
 });
}
