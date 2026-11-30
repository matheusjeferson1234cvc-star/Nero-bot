'use strict';
const {performance}=require('node:perf_hooks');
const validPing=n=>typeof n==='number'&&Number.isFinite(n)&&n>=0;
async function measureDiscordLatency(client,{request=globalThis.fetch,now=()=>performance.now()}={}){
 // Probe público, sem token: mede uma nova ida e volta HTTP a cada atualização.
 try{
  const start=now();
  const response=await request('https://discord.com/api/v10/gateway',{method:'GET',cache:'no-store',signal:AbortSignal.timeout(4500)});
  const elapsed=now()-start;
  if(response.ok&&validPing(elapsed)){
   await response.body?.cancel().catch(()=>{});
   return {ping:Math.round(elapsed),pingSource:'API'};
  }
  await response.body?.cancel().catch(()=>{});
 }catch{/* Se a API falhar, usar a última medição válida do Gateway. */}
 if(client.isReady()){
  const gateway=client.ws?.ping;
  if(validPing(gateway))return {ping:Math.round(gateway),pingSource:'Gateway'};
 }
 return {ping:null,pingSource:null};
}
module.exports={measureDiscordLatency};
