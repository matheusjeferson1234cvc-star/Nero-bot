'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const M=require('../monitor/index');
const now=1700000200000,stamp=1700000000;
const q=String.fromCharCode(96);
const make=(time=stamp)=>({channel_id:'channel',author:{id:'bot'},components:[{type:17,accent_color:0x22c55e,components:[{type:10,content:'## 🐦 | Nero Bot OFICIAL\n> Disponibilidade'},{type:10,content:'## 🟢 Sistema ONLINE\n> Conectado'},{type:10,content:'### 📡 INFORMAÇÕES DO SERVIÇO\n**Estado:** '+q+'ONLINE'+q},{type:10,content:'-# NERO BOT • Monitoramento automático\n-# Última verificação: <t:'+time+':R>'}]}]});
test('heartbeat recente não altera; vencido vira offline sem renovar o horário',()=>{
 assert.equal(M.inspect(make(stamp+100),now).stale,false);
 assert.equal(M.inspect(make(),now).stale,true);
 const old=make(),p=M.offlinePayload(old,'ONLINE');
 assert.equal(p.components[0].accent_color,0xef4444);
 const result=M.inspect({...old,...p},now);
 assert.equal(result.offline,true);assert.equal(result.stamp,stamp*1000);
 assert.equal(M.inspect(old,now).offline,false);
});
test('monitor altera somente a mensagem do bot no servidor oficial',async()=>{
 const cfg={guild:'guild',channel:'channel',message:'message'},calls=[];
 const req=async(path,method,body)=>{calls.push({path,method,body});return path==='/channels/channel'?{guild_id:'guild',type:0}:make();};
 assert.equal(await M.check(cfg,req,'bot',()=>now,async()=>'ONLINE'),true);
 assert.equal(calls.filter(x=>x.method==='PATCH').length,1);
 await assert.rejects(M.check({...cfg,guild:'other'},req,'bot',()=>now),/servidor oficial/);
 await assert.rejects(M.check(cfg,req,'other',()=>now),/não pertence/);
});
test('não sobrescreve heartbeat que voltou durante a verificação',async()=>{
 let reads=0,patches=0;
 const req=async(path,method)=>{if(method==='PATCH')patches++;if(path==='/channels/channel')return {guild_id:'guild',type:0};return make(reads++?stamp+190:stamp);};
 assert.equal(await M.check({guild:'guild',channel:'channel',message:'message'},req,'bot',()=>now,async()=>'ONLINE'),false);
 assert.equal(patches,0);
});
