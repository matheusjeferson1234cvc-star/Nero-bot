'use strict';
const D=require('discord.js');
const T=D.ChannelType,P=D.PermissionFlagsBits;
const {templates,layout,roleName,shifts}=require('./catalog');
const channelNames=key=>layout(key).flatMap(g=>g.channels.map(c=>c.name));
function missing(guild,key){
 const me=guild.members.me,def=templates[key];
 const list={ManageChannels:'Gerenciar canais',ManageRoles:'Gerenciar cargos',ManageGuild:'Gerenciar servidor',ViewAuditLog:'Ver registro de auditoria',ViewChannel:'Ver canais',SendMessages:'Enviar mensagens',EmbedLinks:'Inserir links',AttachFiles:'Anexar arquivos',ReadMessageHistory:'Ler histórico',Connect:'Conectar',Speak:'Falar',ManageMessages:'Gerenciar mensagens',UseExternalEmojis:'Usar emojis externos'};
 if(!def?.community)list.ManageNicknames='Gerenciar apelidos';
 if(def?.selection||!def)list.MoveMembers='Mover membros';
 const errors=Object.keys(list).filter(k=>!me?.permissions.has(P[k])).map(k=>list[k]);
 const intents=guild.client?.options?.intents;
 if(intents)for(const name of ['Guilds','GuildMembers','GuildInvites','GuildVoiceStates','GuildMessages','GuildModeration','MessageContent'])if(!intents.has(D.GatewayIntentBits[name]))errors.push('Intent '+name);
 return errors;
}
function capacity(guild,key,roles,channels){
 const result=[],defs=layout(key),count=defs.length+channelNames(key).length;
 if(channels.size+count>500)result.push('Faltam '+(channels.size+count-500)+' vagas de canais. Libere espaço sem remover recursos protegidos.');
 if(roles.size+templates[key].roles.length>250)result.push('Faltam '+(roles.size+templates[key].roles.length-250)+' vagas de cargos.');
 if(guild.members.me?.roles?.highest?.position===0)result.push('Posicione o cargo do NERO acima de @everyone.');
 if(roles.get(guild.id)?.permissions?.has(P.Administrator))result.push('@everyone possui Administrador.');
 return result;
}
const read=[P.ViewChannel,P.ReadMessageHistory,P.UseApplicationCommands];
const write=[...read,P.SendMessages,P.AttachFiles,P.Connect,P.Speak];
const blocked=[P.SendMessages,P.AttachFiles,P.CreatePublicThreads,P.CreatePrivateThreads,P.SendMessagesInThreads,P.SendPolls,P.AddReactions];
function authorized(def,name,access){
 if(def.leaders.includes(name))return true;
 if(name.startsWith('§'))return false;
 const team=subject=>['Resp. '+subject,'Aux. '+subject].includes(name);
 const recruiter=team('Recrutamento')||name==='Equipe de Recrutamento';
 const support=team('Atendimento')||(def.community&&['Moderador','Auxiliar'].includes(name));
 if(access.startsWith('log:')){
  const log=access.slice(4);
  if(log==='recrutamento')return recruiter;
  if(log==='atendimento')return support;
  if(log==='registro')return team('Registro');
  if(log==='metas')return team('Metas');
  if(log==='provas')return team('Academia')||name==='Instrutor';
  return Object.values(shifts).some(t=>log===t.toLowerCase()&&name==='Sup. '+t);
 }
 switch(access){
  case 'members':return def.ranks.includes(name)||name==='Efetivo'||(def.community&&support);
  case 'registration':return team('Registro')||name==='Aguardando Registro';
  case 'recruitment':return recruiter;
  case 'support':return support;
  case 'staff':return name==='Moderador';
  case 'ethics':return name==='Corregedoria'||name==='Comissão de Ética';
  case 'academy':return team('Academia')||name==='Instrutor';
  case 'superior':return def.key==='pc'?['Coordenador','Coordenador Auxiliar'].includes(name):def.duty&&['Alto Comando','Diretoria',def.ranks[2]].includes(name);
  case 'leaders':return def.duty&&def.key!=='pc'&&['Alto Comando','Diretoria'].includes(name);
  default:return false;
 }
}
function overwrites(guild,def,roles,access,readOnly=false){
 const me=guild.members.me;
 const voice=['waiting','interview'].includes(access);
 const rules=[{id:guild.id,type:D.OverwriteType.Role,...(voice?{allow:access==='interview'?[P.ViewChannel]:[],deny:[P.Connect,P.SendMessages,...(access==='waiting'?[P.ViewChannel]:[])]}:access==='public'?{allow:readOnly?read:write,deny:readOnly?blocked:[]}:{deny:[P.ViewChannel]})}];
 roles.forEach((r,i)=>{
  const name=def.roles[i];
  if(voice){
   const move=authorized(def,name,'recruitment');
   if(move||(access==='waiting'&&name==='Aguardando Entrevista'))rules.push({id:r.id,type:D.OverwriteType.Role,allow:[P.ViewChannel,P.Connect,P.Speak,...(move?[P.MoveMembers]:[])]});
  }else if(access!=='public'&&authorized(def,name,access)){
   rules.push({id:r.id,type:D.OverwriteType.Role,allow:readOnly?read:write,deny:readOnly?blocked:[]});
  }
 });
 rules.push({id:me.id,type:D.OverwriteType.Member,allow:[...write,P.ManageRoles,P.ManageChannels,P.EmbedLinks,P.ManageMessages,P.MoveMembers,P.AddReactions].filter(p=>me.permissions.has(p))});
 return rules;
}
async function conflicts(guild,key){
 const existing=await guild.channels.fetch();
 return layout(key).filter(cat=>existing.some(c=>c?.type===T.GuildCategory&&c.name===cat.name));
}
async function install(guild,key,{reason='Nero Store: instalação de teste confirmada',reform=false,options={},onStep=async()=>{}}={}){
 const def=templates[key];if(!Object.hasOwn(templates,key))throw Error('Modelo inexistente.');
 const unavailable=missing(guild,key);if(unavailable.length)throw Error('Permissões ausentes: '+unavailable.join(', '));
 const existingRoles=await guild.roles.fetch();
 if(existingRoles.get(guild.id)?.permissions?.has?.(P.Administrator))throw Error('O cargo @everyone possui Administrador; remova essa permissão para proteger os canais privados.');
 const issues=capacity(guild,key,existingRoles,await guild.channels.fetch());
 if(issues.length)throw Error(issues.join(' '));
 if(!reform){
  if((await conflicts(guild,key)).length)throw Error('Já existe uma estrutura com categorias deste modelo. Se quiser substituir, use Reformular servidor; nenhuma duplicata foi criada.');
 }
 const freshRoles=[],freshChannels=[],byChannel={},byCategory={};
 // Cargos novos são criados no fim da hierarquia pelo Discord. Não reaproveitar
 // cargos de terceiros, nem movimentar cargos existentes, nem atribuir Administrator.
 try{
  for(const [index,label] of def.roles.entries()){
   const role=await guild.roles.create({name:roleName(label,index,key),permissions:[],color:parseInt(def.colors[index],16),hoist:def.leaders.includes(label),reason});
   freshRoles.push(role);
  }
  const inventory=()=>({roleIds:freshRoles.map(r=>r.id),channelIds:freshChannels.map(c=>c.id)});
  await onStep('roles',inventory());
  if(freshRoles.some(r=>r.editable===false))throw Error('Um cargo novo está acima da hierarquia do NERO.');
  for(const cat of layout(key)){
   const category=await guild.channels.create({name:cat.name,type:T.GuildCategory,permissionOverwrites:overwrites(guild,def,freshRoles,cat.access),reason});
   freshChannels.push(category);byCategory[cat.id]=category.id;
   for(const ch of cat.channels){
    const channel=await guild.channels.create({name:ch.name,type:ch.type,parent:category.id,permissionOverwrites:overwrites(guild,def,freshRoles,ch.access||cat.access,ch.readOnly===true),reason});
    freshChannels.push(channel);byChannel[ch.id]=channel.id;
   }
   await onStep(cat.id,inventory());
  }
 }catch(e){
  // Nenhum canal/cargo velho é alterado durante a construção; relatar o que existe.
  // Não apagar automaticamente objetos novos: poderiam ter recebido mensagens.
  e.installPartial={roles:freshRoles.length,channels:freshChannels.length,roleIds:freshRoles.map(r=>r.id),channelIds:freshChannels.map(c=>c.id),reportChannelId:byChannel['log-geral']||null};throw e;
 }
 return {roles:freshRoles.length,channels:freshChannels.length,roleIds:freshRoles.map(r=>r.id),channelIds:freshChannels.map(c=>c.id),byChannel,byCategory,reportChannelId:byChannel['log-geral']};
}
module.exports={capacity,authorized,conflicts,templates,missing,install,channelNames,layout,roleName,overwrites};
