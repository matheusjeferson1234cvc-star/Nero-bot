'use strict';
const D=require('discord.js');
const T=D.ChannelType,P=D.PermissionFlagsBits;
const templates=Object.freeze({
 'fac-coop':{label:'Facção / Cooperação',roles:['Liderança','Sub-liderança','Gerência','Recrutador','Responsável Registro','Responsável Metas','Responsável Atendimento','Membro','Novato'],extra:['metas','produção','operações']},
 familia:{label:'Família RP',roles:['Líder','Vice-líder','Responsável','Recrutador','Responsável Registro','Responsável Metas','Responsável Atendimento','Membro','Novato'],extra:['metas','produção','hierarquia']},
 pm:{label:'Polícia Militar',roles:['Comandante','Subcomandante','Capitão','Tenente','Sargento','Cabo','Soldado','Recruta','Recrutador','Responsável Registro','Responsável Atendimento'],extra:['bate-ponto','boletins','patrulhamento']},
 pc:{label:'Polícia Civil',roles:['Delegado','Delegado Adjunto','Inspetor','Investigador','Escrivão','Cadete','Recrutador','Responsável Registro','Responsável Atendimento'],extra:['bate-ponto','boletins','investigações']},
 bope:{label:'BOPE',roles:['Comando','Subcomando','Coordenação','Operacional','Recruta','Recrutador','Responsável Registro','Responsável Atendimento'],extra:['bate-ponto','boletins','operações']},
 prf:{label:'PRF',roles:['Comando','Subcomando','Inspetor','Agente','Recruta','Recrutador','Responsável Registro','Responsável Atendimento'],extra:['bate-ponto','boletins','patrulhamento']},
 hospital:{label:'Hospital RP',roles:['Direção','Vice-direção','Médico','Enfermeiro','Socorrista','Estagiário','Recrutador','Responsável Registro','Responsável Atendimento'],extra:['bate-ponto','plantões','relatórios']},
 comunidade:{label:'Comunidade',roles:['Coordenação','Vice-coordenação','Moderação','Apoiador','Membro','Recrutador','Responsável Registro','Responsável Atendimento'],extra:['eventos','sugestões','mídia']}
});
const profiles={
 'fac-coop':['Base de operações','rádio-operações','estoque'],
 familia:['Casa da família','resenha','alianças'],
 pm:['Quartel','rádio-patrulha','escala-de-serviço'],
 pc:['Delegacia','sala-de-inquérito','perícias'],
 bope:['Base tática','rádio-tático','briefing'],
 prf:['Posto rodoviário','rádio-rodovia','blitze'],
 hospital:['Centro clínico','central-samu','triagem'],
 comunidade:['Praça','lounge','jogos']
};
for(const [key,t] of Object.entries(templates)){if(t.extra.includes('bate-ponto'))t.roles.push('Em serviço');if(key!=='comunidade')t.roles.push('Candidato aprovado');}
const small=s=>s.toLowerCase().replace(/[a-z]/g,c=>'ᴀʙᴄᴅᴇꜰɢʜɪᴊᴋʟᴍɴᴏᴘǫʀꜱᴛᴜᴠᴡxʏᴢ'[c.charCodeAt(0)-97]||c);
const icon={ 'bem-vindo':'👋','saída':'🚪',regras:'📜',avisos:'📢',registro:'📝',recrutamento:'📋',atendimento:'🎫',chat:'💬',hierarquia:'📊',metas:'🎯',produção:'📈',operações:'📁','bate-ponto':'🕒',boletins:'📑',patrulhamento:'🚓',investigações:'🔎','plantões':'🏥','relatórios':'📊',eventos:'🎉','sugestões':'💡','mídia':'📸','justificativas':'📆','reuniões':'📅','gestão':'📌','análise-registro':'📥','análise-recrutamento':'📥',tickets:'🎫','log-geral':'📂','log-registro':'📝','log-recrutamento':'📋','log-atendimento':'🎫','log-metas':'🎯','log-ponto':'🕒','log-hierarquia':'📊','nero-reforma':'🛠️','voz-geral':'🔊','reunião':'🎙️','voz-gestão':'🔒'};
const name=(key)=> (icon[key]||'📌')+'・'+small(key);
const categoryName=(glyph,label)=>'━━ '+glyph+'・'+small(label)+' ━━';
const text=(id,readOnly=false,access=null)=>({id,name:name(id),type:T.GuildText,readOnly,access});
const voice=id=>({id,name:name(id),type:T.GuildVoice});
function layout(key){
 const def=templates[key];if(!Object.hasOwn(templates,key))throw Error('Modelo inexistente.');
 const [title,radio,topic]=profiles[key],community=key==='comunidade';
 const activities=['chat','música',topic,...(community?[]:['reuniões','justificativas']),...new Set(['hierarquia',...def.extra])];
 const logs=['log-geral','log-registro','log-recrutamento','log-atendimento','log-hierarquia',...(def.extra.includes('metas')?['log-metas']:[]),...(def.extra.includes('bate-ponto')?['log-ponto']:[]),'nero-reforma'];
 return [
  {id:'reception',name:categoryName('📥','Recepção'),access:'public',channels:['bem-vindo','saída','regras','avisos','registro',...(community?[]:['recrutamento']),'atendimento'].map(x=>text(x,true))},
  {id:'members',name:categoryName('👥',title),access:'members',channels:activities.map(x=>text(x,['hierarquia','reuniões','boletins','metas','bate-ponto','justificativas'].includes(x)))},
  {id:'staff',name:categoryName('📋','Gestão'),access:'staff',channels:[text('gestão'),text('análise-registro',false,'registration'),text('análise-recrutamento',false,'recruitment'),text('tickets',false,'support'),voice('voz-gestão')]},
  ...(community?[]:[{id:'selection',name:categoryName('🎓','Seleção e academia'),access:'recruitment',channels:[text('academia',true),{...voice('espera'),access:'waiting'},{...voice('entrevista'),access:'interview'}]}]),
  {id:'audit',name:categoryName('🗂️','Auditoria Nero'),access:'leaders',channels:logs.map(x=>text(x,true))},
  {id:'voice',name:categoryName('🔊','Salas de voz'),access:'members',channels:[voice('voz-geral'),voice(radio),voice('reunião')]}
 ];
}
const channelNames=key=>layout(key).flatMap(cat=>cat.channels.map(c=>c.name));
const colors=[0xdc2626,0xe67e22,0x8e44ad,0x2563eb,0x059669,0x0e7490,0x607d8b,0x94a3b8];
const roleName=(label,index)=>((index===0?'👑':index===1?'💎':/Responsável|Recrutador/.test(label)?'📋':/Novato|Recruta|Cadete|Estagiário/.test(label)?'🔰':'◈')+'・'+small(label));
function missing(guild){
 const permissions=guild.members.me?.permissions;
 return [['Gerenciar canais',P.ManageChannels],['Mover membros',P.MoveMembers],['Gerenciar apelidos',P.ManageNicknames],['Anexar arquivos',P.AttachFiles],['Inserir links',P.EmbedLinks],['Gerenciar cargos',P.ManageRoles],['Ver canais',P.ViewChannel],['Enviar mensagens',P.SendMessages],['Conectar em voz',P.Connect],['Falar em voz',P.Speak],['Ler histórico de mensagens',P.ReadMessageHistory],['Usar comandos de aplicativos',P.UseApplicationCommands],['Criar tópicos públicos',P.CreatePublicThreads],['Criar tópicos privados',P.CreatePrivateThreads],['Enviar mensagens em tópicos',P.SendMessagesInThreads]].filter(([,p])=>!permissions?.has(p)).map(([label])=>label);
}
const read=[P.ViewChannel,P.ReadMessageHistory],write=[...read,P.SendMessages,P.UseApplicationCommands,P.Connect,P.Speak];
const botAllow=[...write,P.ManageChannels,P.ManageRoles,P.EmbedLinks,P.AttachFiles];
const botRequired=botAllow.filter(p=>p!==P.EmbedLinks&&p!==P.AttachFiles);
function groupRoles(def,roles,access){
 if(access==='leaders')return roles.slice(0,2);
 if(access==='registration')return roles.filter((r,index)=>index<2||def.roles[index]==='Responsável Registro');
 if(access==='recruitment')return roles.filter((r,index)=>index<2||def.roles[index]==='Recrutador');
 if(access==='support')return roles.filter((r,index)=>index<2||def.roles[index]==='Responsável Atendimento');
 if(access==='staff')return roles.filter((r,index)=>index<2||/Gerência|Coordenação|Moderação|Responsável|Recrutador/.test(def.roles[index]));
 return roles.filter((r,i)=>!['Candidato aprovado','Em serviço'].includes(def.roles[i]));
}
function overwrites(guild,def,roles,access,readOnly=false){
 const me=guild.members.me;
 // Só são concedidas ao Nero permissões que ele já tem; nunca se concede Administrator.
 const own=botAllow.filter(p=>me.permissions.has(p));
 if(access==='interview'||access==='waiting'){
  const interview=access==='interview';
  const list=[{id:guild.id,type:D.OverwriteType.Role,allow:interview?[P.ViewChannel]:[],deny:interview?[P.Connect,P.SendMessages]:[P.ViewChannel,P.Connect]}];
  for(const r of groupRoles(def,roles,'recruitment'))list.push({id:r.id,type:D.OverwriteType.Role,allow:[P.ViewChannel,P.Connect,P.Speak,...(me.permissions.has(P.MoveMembers)?[P.MoveMembers]:[])]});
  if(!interview)list.push({id:roles[def.roles.indexOf('Candidato aprovado')].id,type:D.OverwriteType.Role,allow:[P.ViewChannel,P.Connect,P.Speak]});
  list.push({id:me.id,type:D.OverwriteType.Member,allow:own});return list;
 }
 const all=access==='public'?[{id:guild.id,type:D.OverwriteType.Role,allow:[...read,P.UseApplicationCommands],deny:[P.SendMessages,P.CreatePublicThreads,P.CreatePrivateThreads,P.SendMessagesInThreads]}]:[{id:guild.id,type:D.OverwriteType.Role,deny:[P.ViewChannel]}];
 if(access!=='public')for(const r of groupRoles(def,roles,access))all.push({id:r.id,type:D.OverwriteType.Role,allow:readOnly?[...read,P.UseApplicationCommands]:write,...(readOnly?{deny:[P.SendMessages,P.CreatePublicThreads,P.CreatePrivateThreads,P.SendMessagesInThreads]}:{})});
 if(access==='public')for(const r of roles.slice(0,2))all.push({id:r.id,type:D.OverwriteType.Role,allow:write});
 all.push({id:me.id,type:D.OverwriteType.Member,allow:own});
 return all;
}
async function conflicts(guild,key){
 const existing=await guild.channels.fetch();
 return layout(key).filter(cat=>existing.some(c=>c?.type===T.GuildCategory&&c.name===cat.name));
}
async function install(guild,key,{reason='Nero Store: instalação de teste confirmada',reform=false}={}){
 const def=templates[key];if(!Object.hasOwn(templates,key))throw Error('Modelo inexistente.');
 const unavailable=missing(guild);if(unavailable.length)throw Error('Permissões ausentes: '+unavailable.join(', '));
 if(!botRequired.every(p=>guild.members.me.permissions.has(p)))throw Error('O Nero não possui todas as permissões necessárias para montar a estrutura.');
 const existingRoles=await guild.roles.fetch();
 if(existingRoles.get(guild.id)?.permissions?.has?.(P.Administrator))throw Error('O cargo @everyone possui Administrador; remova essa permissão para proteger os canais privados.');
 if(!reform){
  if((await conflicts(guild,key)).length)throw Error('Já existe uma estrutura com categorias deste modelo. Se quiser substituir, use Reformular servidor; nenhuma duplicata foi criada.');
 }
 const freshRoles=[],freshChannels=[],byChannel={},byCategory={};
 // Cargos novos são criados no fim da hierarquia pelo Discord. Não reaproveitar
 // cargos de terceiros, nem movimentar cargos existentes, nem atribuir Administrator.
 try{
  for(const [index,label] of def.roles.entries()){
   const role=await guild.roles.create({name:roleName(label,index),permissions:[],color:colors[index%colors.length],hoist:index<2,reason});
   freshRoles.push(role);
  }
  for(const cat of layout(key)){
   const category=await guild.channels.create({name:cat.name,type:T.GuildCategory,permissionOverwrites:overwrites(guild,def,freshRoles,cat.access),reason});
   freshChannels.push(category);byCategory[cat.id]=category.id;
   for(const ch of cat.channels){
    const channel=await guild.channels.create({name:ch.name,type:ch.type,parent:category.id,permissionOverwrites:overwrites(guild,def,freshRoles,ch.access||cat.access,ch.readOnly===true),reason});
    freshChannels.push(channel);byChannel[ch.id]=channel.id;
   }
  }
 }catch(e){
  // Nenhum canal/cargo velho é alterado durante a construção; relatar o que existe.
  // Não apagar automaticamente objetos novos: poderiam ter recebido mensagens.
  e.installPartial={roles:freshRoles.length,channels:freshChannels.length,roleIds:freshRoles.map(r=>r.id),channelIds:freshChannels.map(c=>c.id),reportChannelId:byChannel['nero-reforma']||null};throw e;
 }
 return {roles:freshRoles.length,channels:freshChannels.length,roleIds:freshRoles.map(r=>r.id),channelIds:freshChannels.map(c=>c.id),byChannel,byCategory,reportChannelId:byChannel['nero-reforma']};
}
module.exports={conflicts,templates,missing,install,channelNames,layout,roleName,overwrites};
