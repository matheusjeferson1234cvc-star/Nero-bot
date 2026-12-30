'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {lock,unlock}=require('../src/channel-lock');

function mockChannel(id,type=0,parentId=null){
 const calls=[];
 const everyone={id:'everyone',type:0,allow:{bitfield:0n},deny:{bitfield:0n}};
 const cache=new Map([[everyone.id,everyone]]);
 return {
  id,name:id,type,parentId,calls,
  isTextBased:()=>true,
  permissionOverwrites:{
   cache,
   edit:async(id,permissions)=>{calls.push({kind:'edit',id,permissions});},
   set:async(overwrites)=>{calls.push({kind:'set',overwrites});}
  }
 };
}
test('lock grava permissões anteriores e bloqueia escrita, threads e publicações',async()=>{
 const channel=mockChannel('text');
 const guild={id:'g',roles:{everyone:{id:'everyone'},cache:new Map()},channels:{fetch:async()=>new Map([['text',channel]]),cache:new Map([['text',channel]])}};
 const data={channelLocks:{}};
 const result=await lock(guild,channel,data,'actor');
 assert.equal(result.channels,1);
 assert.ok(data.channelLocks.text);
 const everyoneEdit=channel.calls.find(c=>c.kind==='edit'&&c.id==='everyone');
 assert.equal(everyoneEdit.permissions.SendMessages,false);
 assert.equal(everyoneEdit.permissions.SendMessagesInThreads,false);
 assert.equal(everyoneEdit.permissions.CreatePublicThreads,false);
 assert.equal(everyoneEdit.permissions.CreatePrivateThreads,false);
 assert.equal(everyoneEdit.permissions.AddReactions,false);
 assert.equal(everyoneEdit.permissions.UseApplicationCommands,false);
 assert.equal(everyoneEdit.permissions.UseExternalApps,false);
 assert.equal(everyoneEdit.permissions.SendVoiceMessages,false);
});
test('unlock restaura os overwrites salvos e remove o estado do bloqueio',async()=>{
 const channel=mockChannel('text');
 const guild={id:'g',roles:{everyone:{id:'everyone'},cache:new Map()},channels:{fetch:async id=>id==='text'?channel:null,cache:new Map([['text',channel]])}};
 const data={channelLocks:{text:{channelId:'text',channels:[{id:'text',overwrites:[{id:'everyone',type:0,allow:'0',deny:'0'}]}]}}};
 const result=await unlock(guild,channel,data);
 assert.equal(result.channels,1);
 assert.equal(channel.calls[0].kind,'set');
 assert.deepEqual(channel.calls[0].overwrites,[{id:'everyone',type:0,allow:'0',deny:'0'}]);
 assert.equal(data.channelLocks.text,undefined);
});
test('lock em categoria inclui os canais de texto filhos',async()=>{
 const category=mockChannel('cat',4);
 const child=mockChannel('child',0,'cat');
 const guild={id:'g',roles:{everyone:{id:'everyone'},cache:new Map()},channels:{fetch:async()=>new Map([['cat',category],['child',child]]),cache:new Map([['cat',category],['child',child]])}};
 const data={channelLocks:{}};
 const result=await lock(guild,category,data,'actor');
 assert.equal(result.category,true);
 assert.equal(result.channels,2);
 assert.deepEqual(data.channelLocks.cat.channels.map(x=>x.id),['cat','child']);
});

test('lock mantém snapshot quando não consegue reverter todas as alterações',async()=>{
 const channel=mockChannel('text');
 let edits=0,failRollback=true;
 channel.permissionOverwrites.edit=async(id,permissions)=>{edits++;if(edits===1)throw new Error('falha ao aplicar overwrite');};
 channel.permissionOverwrites.set=async(overwrites)=>{channel.calls.push({kind:'set',overwrites});if(failRollback)throw new Error('falha ao reverter');};
 const guild={id:'g',roles:{everyone:{id:'everyone'},cache:new Map()},channels:{fetch:async id=>id==='text'?channel:null,cache:new Map([['text',channel]])}};
 const data={channelLocks:{}};
 await assert.rejects(lock(guild,channel,data,'actor'),error=>error.recoveryRequired===true);
 assert.ok(data.channelLocks.text);
 failRollback=false;
 const result=await unlock(guild,channel,data);
 assert.equal(result.channels,1);
 assert.equal(data.channelLocks.text,undefined);
});

test('unlock parcial conserva somente canais que ainda precisam de restauração',async()=>{
 const first=mockChannel('first'),second=mockChannel('second');
 let failFirst=true;
 first.permissionOverwrites.set=async(overwrites)=>{first.calls.push({kind:'set',overwrites});if(failFirst)throw new Error('sem permissão temporária');};
 second.permissionOverwrites.set=async(overwrites)=>{second.calls.push({kind:'set',overwrites});};
 const guild={id:'g',roles:{everyone:{id:'everyone'},cache:new Map()},channels:{fetch:async id=>id==='first'?first:second,cache:new Map([['first',first],['second',second]])}};
 const data={channelLocks:{cat:{channelId:'cat',channels:[
  {id:'first',overwrites:[{id:'everyone',type:0,allow:'0',deny:'0'}]},
  {id:'second',overwrites:[{id:'everyone',type:0,allow:'0',deny:'0'}]}
 ]}}};
 await assert.rejects(unlock(guild,{id:'cat',type:4},data),/Restauração parcial/);
 assert.deepEqual(data.channelLocks.cat.channels.map(item=>item.id),['first']);
 failFirst=false;
 const result=await unlock(guild,{id:'cat',type:4},data);
 assert.equal(result.channels,1);
 assert.equal(data.channelLocks.cat,undefined);
});
test('categoria com canal sem permissão não sofre mudanças',async()=>{
 const parent=mockChannel('parent',4),child=mockChannel('child',0,'parent');
 const guild={channels:{fetch:async()=>new Map([['child',child]])}};
 const data={};
 await assert.rejects(lock(guild,parent,data,'actor',ch=>{
  if(ch===child)throw Error('Sem permissão');
 }),/Sem permissão/);
 assert.deepEqual(parent.calls,[]);
 assert.deepEqual(data.channelLocks,{});
});
