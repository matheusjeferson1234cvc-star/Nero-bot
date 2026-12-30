'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {orderedGuilds,rollout,editExisting}=require('../src/panel-rollout');
const url='https://example.org/owner.gif';
const ref=messageId=>({channelId:'c',messageId});
function fixture(){
 const edits=[];
 const guild={id:'g',iconURL:()=>null,client:{user:{id:'nero'}},channels:{fetch:async()=>({
  guildId:'g',isTextBased:()=>true,messages:{fetch:async id=>{
   if(id==='gone')throw Object.assign(Error('gone'),{code:10008});
   return {author:{id:id==='other'?'other':'nero'},edit:async payload=>{
    const body=payload.components[0].toJSON();
    edits.push({id,payload,url:body.components[0].items[0].media.url});
   }};
  }}
 })}};
 return {guild,edits};
}
test('servidores personalizados primeiro, mantendo a ordem de cada grupo',()=>{
 const cache=[{id:1},{id:2},{id:3}];
 const result=orderedGuilds({guilds:{cache}},id=>id===2?{registration:{settings:{bannerUrl:url}}}:{});
 assert.deepEqual(result.map(x=>x.id),[2,1,3]);
});
test('atualiza cinco painéis uma vez, mantém mídia personalizada e não menciona membros',async()=>{
 const {guild,edits}=fixture();
 const g={registration:{panel:ref('reg'),settings:{bannerUrl:url}},boletins:{panel:ref('bl')},
  neroModules:{panels:{support:{...ref('sup'),bannerUrl:url}}},meetingsV2:{items:{},panel:ref('meet')},
  hierarchy:{adminPanels:{c:'h'},bannerUrl:url}};
 let saves=0;
 assert.deepEqual(await rollout(guild,g,()=>saves++),{updated:5,failed:0});
 assert.deepEqual(edits.map(e=>e.url),[url,url,'attachment://nero-boletins.gif','attachment://nero-meeting.gif',url]);
 for(const {payload} of edits)assert.deepEqual(payload.allowedMentions.parse,[]);
 assert.deepEqual(await rollout(guild,g,()=>saves++),{updated:0,failed:0});
 assert.equal(saves,1);
});
test('ignora mensagem alheia e não cria cópia em caso de falha',async()=>{
 const {guild,edits}=fixture();
 assert.equal(await editExisting(guild,ref('other'),()=>assert.fail()),false);
 const g={registration:{panel:ref('gone')},boletins:{panel:ref('ok')}};
 assert.deepEqual(await rollout(guild,g,()=>{}),{updated:1,failed:1});
 assert.equal(edits[0].id,'ok');
});
