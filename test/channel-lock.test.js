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
 const category={id:'cat',name:'Categoria',type:4};
 const child=mockChannel('child',0,'cat');
 const guild={id:'g',roles:{everyone:{id:'everyone'},cache:new Map()},channels:{fetch:async()=>new Map([['cat',category],['child',child]]),cache:new Map([['cat',category],['child',child]])}};
 const data={channelLocks:{}};
 const result=await lock(guild,category,data,'actor');
 assert.equal(result.category,true);
 assert.equal(result.channels,2);
 assert.deepEqual(data.channelLocks.cat.channels.map(x=>x.id),['cat','child']);
});
