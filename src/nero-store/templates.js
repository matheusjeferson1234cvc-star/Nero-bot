'use strict';
const D=require('discord.js');
const templates=Object.freeze({
 'fac-coop':{label:'Facção / Cooperação',roles:['Liderança','Gerência','Recrutador','Membro','Novato'],extra:['metas','produção','operações']},
 familia:{label:'Família',roles:['Líder','Vice-líder','Responsável','Membro','Novato'],extra:['metas','produção','hierarquia']},
 pm:{label:'Polícia Militar',roles:['Comando','Oficial','Sargento','Soldado','Recruta'],extra:['bate-ponto','boletins','patrulhamento']},
 pc:{label:'Polícia Civil',roles:['Delegado','Inspetor','Investigador','Escrivão','Cadete'],extra:['bate-ponto','boletins','investigações']},
 bope:{label:'BOPE',roles:['Comando','Coordenação','Operacional','Recruta'],extra:['bate-ponto','boletins','operações']},
 prf:{label:'PRF',roles:['Comando','Inspetor','Agente','Recruta'],extra:['bate-ponto','boletins','patrulhamento']},
 hospital:{label:'Hospital',roles:['Direção','Médico','Enfermeiro','Socorrista','Estagiário'],extra:['bate-ponto','plantões','relatórios']},
 comunidade:{label:'Comunidade',roles:['Coordenação','Moderação','Apoiador','Membro'],extra:['eventos','sugestões','mídia']}
});
const common=['regras','avisos','registro','recrutamento','atendimento','chat'];
const glyphs=['📜','📢','📝','📋','🎫','💬','📊','📌','📁'];
const small=s=>s.replace(/[a-z]/g,c=>'ᴀʙᴄᴅᴇꜰɢʜɪᴊᴋʟᴍɴᴏᴘǫʀꜱᴛᴜᴠᴡxʏᴢ'[c.charCodeAt(0)-97]||c);
const channelNames=key=>[...common,...templates[key].extra].map((s,i)=>glyphs[i]+'・'+small(s));
function missing(guild){
 const me=guild.members.me;const permissions=me?.permissions;
 return [['Gerenciar canais',D.PermissionFlagsBits.ManageChannels],['Gerenciar cargos',D.PermissionFlagsBits.ManageRoles],['Ver canais',D.PermissionFlagsBits.ViewChannel],['Enviar mensagens',D.PermissionFlagsBits.SendMessages]].filter(([,p])=>!permissions?.has(p)).map(([name])=>name);
}
async function install(guild,key){
 if(!templates[key])throw Error('Modelo inexistente.');
 const unavailable=missing(guild);if(unavailable.length)throw Error('Permissões ausentes: '+unavailable.join(', '));
 const [roles,channels]=await Promise.all([guild.roles.fetch(),guild.channels.fetch()]);
 const def=templates[key],prefix='NERO · '+key.toUpperCase()+' · ',name='NERO・'+def.label;
 const created={roles:0,channels:0},selected=[];
 for(const [index,label] of def.roles.entries()){
  const roleName=prefix+label;
  let role=roles.find(r=>r.name===roleName&&r.permissions.bitfield===0n&&!r.managed&&r.position<guild.members.me.roles.highest.position);
  if(!role){role=await guild.roles.create({name:roleName,permissions:[],color:[0xb91c1c,0x2563eb,0x059669,0x64748b,0x94a3b8][index%5],reason:'Nero Store: instalação de teste confirmada'});created.roles++;}
  selected.push(role.id);
 }
 // Nunca altera uma categoria existente. Uma categoria sem bloqueio explícito não é reutilizada.
 let category=channels.find(c=>c?.type===D.ChannelType.GuildCategory&&c.name===name&&c.permissionOverwrites.cache.get(guild.id)?.deny.has(D.PermissionFlagsBits.ViewChannel)&&c.permissionOverwrites.cache.get(guild.members.me.id)?.allow.has(D.PermissionFlagsBits.ViewChannel)&&selected.every(id=>c.permissionOverwrites.cache.get(id)?.allow.has(D.PermissionFlagsBits.ViewChannel)));
 if(!category){
  category=await guild.channels.create({name,type:D.ChannelType.GuildCategory,permissionOverwrites:[{id:guild.id,deny:[D.PermissionFlagsBits.ViewChannel]},{id:guild.members.me.id,allow:[D.PermissionFlagsBits.ViewChannel,D.PermissionFlagsBits.SendMessages,D.PermissionFlagsBits.ManageChannels]},...selected.map(id=>({id,allow:[D.PermissionFlagsBits.ViewChannel]}))],reason:'Nero Store: instalação de teste confirmada'});
  created.channels++;
 }
 for(const n of channelNames(key)){
  if(channels.some(c=>c?.parentId===category.id&&c.name===n&&c.type===D.ChannelType.GuildText))continue;
  await guild.channels.create({name:n,type:D.ChannelType.GuildText,parent:category.id,reason:'Nero Store: instalação de teste confirmada'});
  created.channels++;
 }
 if(!channels.some(c=>c?.parentId===category.id&&c.name==='🔊・ʀᴇᴜɴɪãᴏ'&&c.type===D.ChannelType.GuildVoice)){
  await guild.channels.create({name:'🔊・ʀᴇᴜɴɪãᴏ',type:D.ChannelType.GuildVoice,parent:category.id,reason:'Nero Store: instalação de teste confirmada'});created.channels++;
 }
 return created;
}
module.exports={templates,missing,install,channelNames};
