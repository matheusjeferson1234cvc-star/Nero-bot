'use strict';
const D=require('discord.js'),crypto=require('node:crypto'),fs=require('node:fs/promises'),path=require('node:path');
const {install,missing,capacity}=require('./templates');
const T=D.ChannelType,P=D.PermissionFlagsBits;
const TTL=10*60*1000,intents=new Map();
function ownerOnly(guild,userId){
 if(!guild||guild.ownerId!==userId)throw Error('A reformulação completa exige o dono real deste servidor. Administradores comuns só podem instalar sem apagar.');
}
function countAvailable(guild,key){const m=missing(guild,key);if(m.length)throw Error('Faltam permissões do Nero: '+m.join(', ')+'.');}
function asArray(collection){return [...collection.values()].filter(Boolean);}
function roleRecord(r){return {id:r.id,name:r.name,position:r.position,permissions:String(r.permissions?.bitfield??0),managed:!!r.managed,color:r.color??0,hoist:!!r.hoist,mentionable:!!r.mentionable};}
function channelRecord(c){return {id:c.id,name:c.name,type:c.type,parentId:c.parentId||null,position:c.position??null,topic:c.topic??null,nsfw:!!c.nsfw,rateLimitPerUser:c.rateLimitPerUser??null,overwrites:asArray(c.permissionOverwrites?.cache||new Map()).map(p=>({id:p.id,type:p.type,allow:String(p.allow?.bitfield??0),deny:String(p.deny?.bitfield??0)})).sort((a,b)=>a.id.localeCompare(b.id))};}
const sorted=a=>a.slice().sort((x,y)=>x.id.localeCompare(y.id));
function roleReason(guild,r){
 if(r.id===guild.id)return '@everyone';
 if(r.members?.some?.(m=>m.user?.bot))return 'Cargo usado por um bot';
 if(r.managed)return 'Integração/bot gerenciado pelo Discord';
 if(guild.members.me?.roles?.cache?.has(r.id))return 'Cargo utilizado pelo Nero';
 if(r.editable!==true)return 'Cargo igual/acima da hierarquia do Nero ou não editável';
 return null;
}
function specialChannels(guild){return new Map([
 [guild.rulesChannelId,'Regras da comunidade'],[guild.publicUpdatesChannelId,'Atualizações da comunidade'],[guild.safetyAlertsChannelId,'Alertas de segurança'],[guild.systemChannelId,'Canal do sistema'],[guild.afkChannelId,'Canal AFK']
 ].filter(([id])=>id));}
function channelReasons(guild,channels){
 const available=new Map(channels.map(c=>[c.id,c])),reasons=specialChannels(guild);
 const saved=require('../store').peek(guild.id);
 for(const id of [...Object.values(saved?.neroAdmin||{}),saved?.errorMonitor?.channelId,saved?.storePublication?.channelId]){
  if(id&&available.has(id))reasons.set(id,'Canal administrativo do NERO');
 }
 for(const c of channels){
  if(c.permissionOverwrites?.cache?.some?.(o=>o.id!==guild.members.me?.id&&(
   guild.members.cache?.get(o.id)?.user?.bot||guild.roles.cache?.get(o.id)?.tags?.botId&&guild.roles.cache.get(o.id).tags.botId!==guild.members.me?.id
  )))reasons.set(c.id,'Integração externa');
 }
 for(const c of channels)if(c.deletable!==true&&!reasons.has(c.id))reasons.set(c.id,'Canal protegido ou sem permissão de exclusão');
 // Não orfanar um canal protegido ao apagar sua categoria.
 for(const id of [...reasons.keys()]){
  const parent=available.get(id)?.parentId;if(parent&&!reasons.has(parent))reasons.set(parent,'Categoria de canal preservado');
 }
 return reasons;
}
async function refresh(guild,userId,key){
 if(typeof guild.fetch==='function')await guild.fetch();
 ownerOnly(guild,userId);
 if(typeof guild.members.fetchMe==='function')await guild.members.fetchMe({force:true});
 countAvailable(guild,key);
 const [roles,channels]=await Promise.all([guild.roles.fetch(),guild.channels.fetch()]);
 return {roles:asArray(roles),channels:asArray(channels)};
}
function buildPlan(guild,inventory){
 const reasons=channelReasons(guild,inventory.channels),protectedRoles=[],protectedChannels=[],roles=[],channels=[];
 for(const r of inventory.roles){const record=roleRecord(r),why=roleReason(guild,r);if(why)protectedRoles.push({...record,reason:why});else roles.push(record);}
 for(const c of inventory.channels){const record=channelRecord(c),why=reasons.get(c.id);if(why)protectedChannels.push({...record,reason:why});else channels.push(record);}
 const structure={guildId:guild.id,guildName:guild.name,ownerId:guild.ownerId,roles:sorted(roles),channels:sorted(channels),protectedRoles:sorted(protectedRoles),protectedChannels:sorted(protectedChannels)};
 const digest=crypto.createHash('sha256').update(JSON.stringify(structure)).digest('hex');
 return {...structure,digest};
}
async function preview(guild,userId,key){
 const inventory=await refresh(guild,userId,key);
 if(inventory.roles.find(r=>r.id===guild.id)?.permissions?.has?.(P.Administrator))throw Error('O cargo @everyone possui Administrador. Remova essa permissão antes de reformular canais privados.');
 return buildPlan(guild,inventory);
}
function makeIntent(plan,userId,key,now=Date.now()){
 for(const [id,p] of intents)if(p.expiresAt<=now)intents.delete(id);
 // Um único plano pendente por dono e servidor; um novo preview invalida o anterior.
 for(const [id,p] of intents)if(p.userId===userId&&p.guildId===plan.guildId)intents.delete(id);
 const id=crypto.randomUUID();
 const item={id,userId,guildId:plan.guildId,key,digest:plan.digest,expiresAt:now+TTL,plan};
 intents.set(id,item);return item;
}
function getIntent(id,guild,userId,now=Date.now()){
 ownerOnly(guild,userId);const item=intents.get(id);
 if(!item||item.expiresAt<=now||item.guildId!==guild.id||item.userId!==userId){if(item?.expiresAt<=now)intents.delete(id);throw Error('Confirmação expirada ou inválida. Abra a loja e gere uma nova prévia.');}
 return item;
}
// A autorização de uso único é vinculada à prévia exibida ao dono.
function prepareIntent(id,guild,userId,now=Date.now()){
 const item=getIntent(id,guild,userId,now);
 item.approval=crypto.randomUUID();
 return item;
}
function consumeIntent(id,guild,userId,approval,now=Date.now()){
 const item=getIntent(id,guild,userId,now);
 if(!item.approval||approval!==item.approval)throw Error('Confirmação inválida. Revise a reformulação novamente.');
 intents.delete(id);return item;
}
function cancelIntent(id,guild,userId){getIntent(id,guild,userId);intents.delete(id);}
function backup(plan){
 return {notice:'Inventário estrutural anterior à reforma. Não contém mensagens, anexos, membros/cargos atribuídos ou recuperação automática de objetos excluídos.',createdAt:new Date().toISOString(),guildId:plan.guildId,guildName:plan.guildName,roles:[...plan.roles,...plan.protectedRoles],channels:[...plan.channels,...plan.protectedChannels]};
}
function equalRecord(a,b){return JSON.stringify(a)===JSON.stringify(b);}
function touchedError(message,result,original){const e=new Error(message,{cause:original});e.reformResult=result;return e;}
function journalFor(operationId,guild,key,plan){
 if(!operationId)return async()=>{};
 if(!/^[0-9a-f-]{36}$/i.test(operationId))throw Error('Identificador de reforma inválido.');
 const dir=path.resolve(process.env.DATA_DIR||path.join(__dirname,'..','..','data'),'nero-store-reforms');
 const file=path.join(dir,operationId+'.json');
 return async(stage,details={})=>{
  await fs.mkdir(dir,{recursive:true,mode:0o700});
  const data={operationId,guildId:guild.id,ownerId:plan.ownerId,template:key,stage,updatedAt:new Date().toISOString(),oldChannels:plan.channels.map(x=>x.id),oldRoles:plan.roles.map(x=>x.id),...details};
  const tmp=file+'.tmp';await fs.writeFile(tmp,JSON.stringify(data,null,2),{mode:0o600});await fs.rename(tmp,file);
 };
}
async function execute(guild,key,expected,userId,{installFn=install,rolesFirst=false,sourceChannelId=null,operationId=null,journal=journalFor(operationId,guild,key,expected)}={}){
 // Todas as operações destrutivas são limitadas ao plano confirmado, nunca a
 // um filtro aberto da coleção atual. Mudanças antes do início invalidam a prévia.
 const current=await preview(guild,userId,key);
 if(current.digest!==expected.digest)throw Error('O servidor mudou desde a prévia. Abra uma nova confirmação. Nenhum item antigo foi apagado.');
 await journal('building');
 const reason='Nero Store: reformulação confirmada pelo proprietário';
 const deletedRoleIds=[];
 if(rolesFirst){
  const issues=capacity(guild,key,await guild.roles.fetch(),await guild.channels.fetch());
  if(issues.length)throw Error(issues.join(' '));
  try{
   await journal('deleting-roles',{deletedRoleIds});
   for(const old of expected.roles){
    ownerOnly(guild,userId);
    const r=guild.roles.cache.get(old.id);
    if(!r||roleReason(guild,r)||!equalRecord({...roleRecord(r),position:null},{...old,position:null}))throw Error('Cargo alterado ou protegido.');
    await r.delete(reason);
    deletedRoleIds.push(old.id);
    await journal('deleting-roles',{deletedRoleIds});
   }
  }catch(e){
   throw touchedError('Remoção de cargos interrompida. Nenhum canal foi apagado.',{created:{roles:0,channels:0},deletedChannels:0,deletedRoles:deletedRoleIds.length},e);
  }
 }
 let created;
 try{created=await installFn(guild,key,{reason,reform:true});}
 catch(e){await journal('build-failed',{deletedRoleIds,created:e.installPartial||null}).catch(()=>{});throw touchedError('A nova estrutura não pôde ser concluída. Nenhum canal antigo foi apagado.',{created:e.installPartial||{roles:0,channels:0},deletedChannels:0,deletedRoles:deletedRoleIds.length},e);}
 const results={created,deletedChannels:0,deletedRoles:deletedRoleIds.length,protectedChannels:expected.protectedChannels.length,protectedRoles:expected.protectedRoles.length};
 const deletedChannelIds=[];
 const checkpoint=(stage)=>journal(stage,{created,deletedChannelIds,deletedRoleIds});
 try{
  const inventory=await refresh(guild,userId,key),roleMap=new Map(inventory.roles.map(r=>[r.id,r])),channelMap=new Map(inventory.channels.map(c=>[c.id,c])),reasons=channelReasons(guild,inventory.channels);
  // Não iniciar exclusão sem todos os novos objetos, incluindo um canal de relatório.
  if(!created.reportChannelId||!created.channelIds.every(id=>channelMap.has(id))||!created.roleIds.every(id=>roleMap.has(id))||!channelMap.has(created.reportChannelId))throw Error('A nova estrutura não está íntegra.');
  for(const old of expected.channels){
   const c=channelMap.get(old.id);
   // A posição pode mudar devido à criação de novos canais, mas permissões,
   // nome, pai e tipo não podem ser alterados após a confirmação.
   const overwrites=old.overwrites.filter(o=>!deletedRoleIds.includes(o.id));
   if(!c||reasons.has(c.id)||!equalRecord({...channelRecord(c),position:null},{...old,overwrites,position:null}))throw Error('Um canal antigo mudou durante a construção. A exclusão foi cancelada.');
  }
  if(!rolesFirst)for(const old of expected.roles){
   const r=roleMap.get(old.id);
   if(!r||roleReason(guild,r)||!equalRecord({...roleRecord(r),position:null},{...old,position:null}))throw Error('Um cargo antigo mudou durante a construção. A exclusão foi cancelada.');
  }
  // O canal de origem é o último canal de texto a ser removido, permitindo
  // acompanhar o início. Categorias sempre vêm depois dos respectivos filhos.
  await checkpoint('deleting');
  const channelOrder=expected.channels.slice().sort((a,b)=>Number(a.type===T.GuildCategory)-Number(b.type===T.GuildCategory)||Number(a.id===sourceChannelId)-Number(b.id===sourceChannelId));
  for(const old of channelOrder){
   ownerOnly(guild,userId);
   const c=channelMap.get(old.id);
   if(!c||c.deletable!==true||channelReasons(guild,[...channelMap.values()]).has(c.id))throw Error('Canal protegido durante a reforma: '+old.name);
   if(c.type===T.GuildCategory){
    const actual=asArray(await guild.channels.fetch());
    if(actual.some(child=>child.parentId===c.id))throw Error('A categoria '+old.name+' ainda possui canais. Os itens restantes foram preservados.');
   }
   await c.delete(reason);
   results.deletedChannels++;deletedChannelIds.push(c.id);await checkpoint('deleting');
  }
  // A última verificação impede apagar um cargo que passou a ser usado pelo
  // Nero durante a criação dos canais ou foi movido acima de sua hierarquia.
  if(typeof guild.members.fetchMe==='function')await guild.members.fetchMe({force:true});
  if(!rolesFirst)for(const old of expected.roles){
   ownerOnly(guild,userId);
   const r=guild.roles.cache?.get(old.id)||roleMap.get(old.id);
   if(!r||roleReason(guild,r))throw Error('Cargo protegido durante a reforma: '+old.name);
   await r.delete(reason);
   results.deletedRoles++;deletedRoleIds.push(r.id);await checkpoint('deleting');
  }
  await checkpoint('completed');return results;
 }catch(e){await checkpoint('interrupted').catch(()=>{});throw touchedError('A reformulação foi interrompida. Os itens restantes foram preservados. '+String(e.message||'').slice(0,180),results,e);}
}
module.exports={preview,buildPlan,roleReason,channelReasons,makeIntent,getIntent,prepareIntent,consumeIntent,cancelIntent,backup,execute,ownerOnly,TTL};
