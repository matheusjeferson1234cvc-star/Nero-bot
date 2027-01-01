'use strict';
const fs=require('node:fs');
const path=require('node:path');
const boot=require('node:crypto').randomUUID();
function ledger(root=process.env.DATA_DIR||path.resolve(__dirname,'../../data'),instance=boot){
 const dir=path.join(root,'nero-store-pending');
 const file=id=>{
  if(!/^[0-9a-f-]{36}$/i.test(id))throw Error('Operação inválida.');
  return path.join(dir,id+'.json');
 };
 function save(id,owner,action){
  const name=file(id);
  fs.mkdirSync(dir,{recursive:true,mode:0o700});
  fs.writeFileSync(name+'.tmp',JSON.stringify({instance,owner,action}),{mode:0o600});
  fs.renameSync(name+'.tmp',name);
 }
 async function settle(api,i,action,id){
  try{save(id,i.user.id,action);}catch{console.warn('[NERO] Falha de persistência',id);}
  let result;
  try{result=await api(i,action,{id});}
  catch(e){
   if(fs.existsSync(file(id))){
    const record={instance,owner:i.user.id,action,retryAfter:Date.now()+60000};
    fs.writeFileSync(file(id)+'.tmp',JSON.stringify(record),{mode:0o600});
    fs.renameSync(file(id)+'.tmp',file(id));
   }
   throw e;
  }
  if(result.status!==(action==='install_complete'?'completed':'failed'))throw Error('Situação divergente na carteira.');
  if(fs.existsSync(file(id)))fs.unlinkSync(file(id));
  return result;
 }
 async function recover(api,owner){
  if(!owner||!fs.existsSync(dir))return;
  for(const name of fs.readdirSync(dir).filter(n=>n.endsWith('.json'))){
   const id=name.slice(0,-5);
   try{
    const record=JSON.parse(fs.readFileSync(file(id),'utf8'));
    if((record.instance===instance&&!(record.retryAfter<=Date.now()))||record.owner!==owner||!['install_fail','install_complete'].includes(record.action))continue;
    const response=await api({user:{id:owner}},record.action,{id});
    if(['completed','failed'].includes(response.status))fs.unlinkSync(file(id));
   }catch{console.warn('[Nero Store] Reconciliação pendente',id);}
  }
 }
 return {save,settle,recover};
}
module.exports={ledger};
