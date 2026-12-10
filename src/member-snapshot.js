'use strict';
// Compartilha uma única consulta completa de membros entre módulos.
// Evita várias solicitações Gateway opcode 8 simultâneas para o mesmo servidor.
const snapshots=new Map();
const pending=new Map();
const DEFAULT_TTL=10*60*1000;
async function fetchMembers(guild,ttl=DEFAULT_TTL){
 const id=guild.id,now=Date.now(),cached=snapshots.get(id);
 if(cached&&now-cached.at<ttl)return cached.members;
 if(pending.has(id))return pending.get(id);
 const request=(async()=>{
  const members=await guild.members.fetch();
  snapshots.set(id,{members,at:Date.now()});
  return members;
 })();
 pending.set(id,request);
 try{return await request;}
 finally{if(pending.get(id)===request)pending.delete(id);}
}
function invalidate(guildId){snapshots.delete(String(guildId));}
module.exports={fetchMembers,invalidate};
