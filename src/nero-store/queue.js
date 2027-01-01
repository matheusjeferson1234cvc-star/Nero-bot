'use strict';
const fs=require('node:fs');
const path=require('node:path');
const queues=new Map();
function folder(){return path.resolve(process.env.DATA_DIR||path.join(__dirname,'../../data'),'nero-store-jobs');}
function journal(id,guild,key){
 if(!/^[a-f0-9-]{36}$/i.test(id))throw Error('Pedido inválido.');
 const dir=folder(),file=path.join(dir,id+'.json');
 const data={id,guild:guild.id,name:guild.name,model:key,steps:[],resources:{}};
 fs.mkdirSync(dir,{recursive:true,mode:0o700});
 return (stage,resources={})=>{
  data.steps.push({stage,at:Date.now()});
  Object.assign(data.resources,resources);
  fs.writeFileSync(file+'.tmp',JSON.stringify(data),{mode:0o600});
  fs.renameSync(file+'.tmp',file);
 };
}
async function enqueue(id,guild,key,task){
 const save=journal(id,guild,key);
 save('queued');
 const previous=queues.get(guild.id)||Promise.resolve();
 const work=previous.catch(()=>{}).then(async()=>{
  save('reserved');
  try{const result=await task(save);save('validated');return result;}
  catch(e){save('interrupted',{error:String(e.cause?.code||e.code||e.name),partial:e.installPartial||null});throw e;}
 });
 queues.set(guild.id,work);
 try{return await work;}finally{if(queues.get(guild.id)===work)queues.delete(guild.id);}
}
function report(id,guildId){
 if(!/^[a-f0-9-]{36}$/i.test(id))throw Error('Pedido inválido.');
 const data=JSON.parse(fs.readFileSync(path.join(folder(),id+'.json'),'utf8'));
 if(data.guild!==guildId)throw Error('Pedido de outro servidor.');
 return data;
}
module.exports={enqueue,report};
