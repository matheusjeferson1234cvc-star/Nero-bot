'use strict';
// Compartilha uma única consulta completa de membros entre módulos.
// Evita várias solicitações Gateway opcode 8 simultâneas para o mesmo servidor.
const snapshots=new Map();
const pending=new Map();
const DEFAULT_TTL=10*60*1000;
let fetchQueue=Promise.resolve();
let lastGlobalFetchAt=0;
const MIN_GLOBAL_FETCH_INTERVAL=5000;
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function fetchMembers(guild,ttl=DEFAULT_TTL){
 const id=guild.id,now=Date.now(),cached=snapshots.get(id);
 if(cached&&now-cached.at<ttl)return cached.members;
 if(pending.has(id))return pending.get(id);
 const request=fetchQueue.catch(()=>{}).then(async()=>{
  const wait=Math.max(0,MIN_GLOBAL_FETCH_INTERVAL-(Date.now()-lastGlobalFetchAt));
  if(wait)await delay(wait);
  try{
   const members=await guild.members.fetch();
   lastGlobalFetchAt=Date.now();
   snapshots.set(id,{members,at:Date.now()});
   return members;
  }catch(error){
   lastGlobalFetchAt=Date.now();
   if(cached?.members){
    console.warn(`[Membros] Consulta completa limitada no servidor ${id}; usando o snapshot anterior.`,error.message);
    return cached.members;
   }
   if(guild.members?.cache?.size){
    console.warn(`[Membros] Consulta completa indisponível no servidor ${id}; usando membros em cache.`,error.message);
    return guild.members.cache;
   }
   throw error;
  }
 });
 fetchQueue=request;
 pending.set(id,request);
 try{return await request;}
 finally{if(pending.get(id)===request)pending.delete(id);}
}
function invalidate(guildId){snapshots.delete(String(guildId));}
module.exports={fetchMembers,invalidate};
