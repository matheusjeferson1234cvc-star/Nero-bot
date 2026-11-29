'use strict';
// Advertências disciplinares independentes do sistema de faltas.
const D=require('discord.js'),store=require('./store'),L=require('./hierarchy-warnings-logic');
const P=D.PermissionFlagsBits,F=D.MessageFlags,B=D.ButtonStyle;
const mentions={parse:[],users:[],roles:[],repliedUser:false};
const txt=s=>new D.TextDisplayBuilder().setContent(s);
const box=(title,color=0x8954DC)=>new D.ContainerBuilder().setAccentColor(color).addTextDisplayComponents(txt('## '+title));
const row=(...items)=>new D.ActionRowBuilder().addComponents(...items);
const btn=(id,label,style=B.Secondary)=>new D.ButtonBuilder().setCustomId('hw:'+id).setLabel(label).setStyle(style);
const roles=(id,label,max=1)=>new D.RoleSelectMenuBuilder().setCustomId('hw:'+id).setPlaceholder(label).setMinValues(1).setMaxValues(max);
const safe=s=>String(s||'').replace(/[@*_\x60~|<>#\\]/g,'').slice(0,400);
const assert=(v,m)=>{if(!v)throw Error(m);};
const ts=n=>'<t:'+Math.floor(n/1000)+':d>';
function data(g){
 const root=store.get(g.id);
 root.hierarchy??={roles:[],managerRoles:[],showEmpty:false,count:true,titleStyle:'upper',history:[],banner:true};
 return root.hierarchy.discipline??={enabled:false,managerRoles:[],roleIds:[null,null,null],cards:[],pending:{}};
}
function admin(i){return i.memberPermissions?.has(P.Administrator);}
async function actor(i,s){
 const m=await i.guild.members.fetch(i.user.id);
 assert(m.permissions.has(P.Administrator)||s.managerRoles.some(id=>m.roles.cache.has(id)),'Sem autorização para gerenciar advertências.');
 return m;
}
async function target(i,m,id){
 const t=await i.guild.members.fetch(id);
 assert(!t.user.bot&&t.id!==m.id&&t.id!==i.guild.ownerId,'Membro inválido.');
 assert(m.id===i.guild.ownerId||m.roles.highest.comparePositionTo(t.roles.highest)>0,'Seu cargo deve estar acima do integrante.');
 return t;
}
function validRole(g,id){
 const r=g.roles.cache.get(id),root=store.get(g.id);
 const other=root.settings?.justifications?.warningRoles||[];
 const hierarchy=root.hierarchy||{};
 return r&&id!==g.id&&!r.managed&&r.editable&&r.permissions.bitfield===0n&&
 !other.includes(id)&&!hierarchy.roles?.includes(id)&&!hierarchy.managerRoles?.includes(id)&&!data(g).managerRoles.includes(id);
}
function ready(g,s){return s.roleIds.every(id=>validRole(g,id))&&new Set(s.roleIds).size===3;}
function privateV2(i){return i.isMessageComponent()&&i.message?.flags?.has(F.Ephemeral)&&i.message.flags.has(F.IsComponentsV2);}
async function show(i,c){
 const p={components:[c],allowedMentions:mentions};
 if(i.deferred||i.replied)return i.editReply({...p,flags:F.IsComponentsV2});
 if(privateV2(i))return i.update(p);
 return i.reply({...p,flags:F.Ephemeral|F.IsComponentsV2});
}
function notice(i,title,message){return show(i,box(title).addTextDisplayComponents(txt(message)));}
function home(s,i){
 const c=box('⚠️ Advertências');
 c.addTextDisplayComponents(txt('**Limite:** 3 advertências escritas/graves ativas.\nVerbal: cartão sem cargo. Escrita e grave: cartão com progressão de cargo.'));
 if(s.enabled)c.addActionRowComponents(row(btn('apply','Aplicar advertência',B.Primary),btn('lookup','Consultar cartões')));
 if(admin(i))c.addActionRowComponents(row(btn('settings','Configurações')));
 if(!s.enabled)c.addTextDisplayComponents(txt('Sistema desativado.'));
 return c;
}
function settings(g,s){
 const c=box('⚙️ Configurações de advertências');
 c.addTextDisplayComponents(txt('**Sistema:** '+(s.enabled?'Ativo':'Desativado')+'\n**Limite fixo:** 3 cartões escritos/graves ativos.'))
 .addActionRowComponents(row(btn('toggle',s.enabled?'Desativar':'Ativar',s.enabled?B.Danger:B.Success)));
 c.addTextDisplayComponents(txt('**Quem pode aplicar:** '+(s.managerRoles.map(id=>'<@&'+id+'>').join(', ')||'Somente administradores')))
 .addActionRowComponents(row(roles('managers','Selecionar cargos autorizados',25)))
 .addActionRowComponents(row(btn('clear','Somente administradores')));
 for(let n=0;n<3;n++)c.addTextDisplayComponents(txt('**'+(n+1)+'ª advertência:** '+(s.roleIds[n]?'<@&'+s.roleIds[n]+'>':'Não configurada')))
 .addActionRowComponents(row(roles('role:'+n,'Selecionar cargo da '+(n+1)+'ª advertência')));
 c.addTextDisplayComponents(txt('-# Use três cargos exclusivos, sem permissões de servidor, abaixo do cargo do Nero. A validade é definida no formulário.'))
 .addActionRowComponents(row(btn('home','Voltar')));
 return c;
}
function modal(lookup=false){
 const user={type:18,label:'Pesquisar membro',component:{type:5,custom_id:'target',placeholder:'Pesquisar pelo nome ou ID',min_values:1,max_values:1,required:true}};
 if(lookup)return {custom_id:'hw:find',title:'Consultar advertências',components:[user]};
 return {custom_id:'hw:submit',title:'Aplicar advertência',components:[user,
 {type:18,label:'Tipo de advertência',component:{type:3,custom_id:'type',placeholder:'Selecionar tipo',min_values:1,max_values:1,required:true,options:Object.entries(L.TYPES).map(([value,label])=>({value,label}))}},
 {type:18,label:'Motivo',component:{type:4,custom_id:'reason',style:2,required:true,min_length:1,max_length:400}},
 {type:18,label:'Validade',component:{type:3,custom_id:'days',placeholder:'Selecionar validade',min_values:1,max_values:1,required:true,options:[7,15,30,60,90,0].map(n=>({value:String(n),label:n?n+' dias':'Indeterminada'}))}}
 ]};
}
function cardSummary(c){
 return '**Protocolo:** ADV-'+c.id+'\n**Membro:** <@'+c.userId+'>\n**Patente:** '+(c.rankId?'<@&'+c.rankId+'>':'Não cadastrada')+
 '\n**Tipo:** '+L.TYPES[c.type]+'\n**Motivo:** '+safe(c.reason)+'\n**Aplicação:** '+ts(c.createdAt)+'\n**Validade:** '+(c.expiresAt?ts(c.expiresAt):'Indeterminada')+'\n**Responsável:** <@'+c.actorId+'>';
}
async function sendSummary(t,c){
 const message=box('⚠️ Advertência disciplinar',c.type==='grave'?0xe06474:0xf0b64d)
 .addTextDisplayComponents(txt(cardSummary(c))).addTextDisplayComponents(txt('-# Nero Bot • Sistema de Hierarquia'));
 await t.send({components:[message],flags:F.IsComponentsV2,allowedMentions:mentions});
}
const locks=new Set();
async function locked(g,fn){
 assert(!locks.has(g.id),'Já existe uma alteração em andamento. Tente novamente.');
 locks.add(g.id);try{return await fn();}finally{locks.delete(g.id);}
}
async function reconcile(g,s,id){
 const desired=L.desiredRole(s.cards,s.roleIds,id);
 const t=await g.members.fetch(id).catch(e=>{if(e.code===10007)return null;throw e;});
 if(!t){delete s.pending[id];store.save();return;}
 const tracked=s.pending[id]||[];
 const remove=[...new Set([...tracked,...s.roleIds.filter(Boolean)])].filter(r=>r!==desired&&t.roles.cache.has(r));
 // Never remove a role that now belongs to another module or has elevated permissions.
 for(const r of remove)assert(validRole(g,r),'Cargo disciplinar não está mais disponível; corrija a configuração.');
 if(desired)assert(validRole(g,desired)&&t.manageable,'Cargo ou membro indisponível para o Nero.');
 s.pending[id]=[...new Set([...tracked,...(desired?[desired]:[]),...remove])];store.save();
 if(desired&&!t.roles.cache.has(desired))await t.roles.add(desired,'Nero: advertência disciplinar');
 for(const r of remove)await t.roles.remove(r,'Nero: atualização disciplinar');
 if(desired)s.pending[id]=[desired];else delete s.pending[id];
 store.save();
}
async function resultRole(g,s,id){
 try{await reconcile(g,s,id);return 'Cargo sincronizado.';}
 catch(e){return 'Cartão registrado; cargo pendente de sincronização. '+safe(e.message);}
}
async function handle(i){
 if(typeof i.customId!=='string'||!i.customId.startsWith('hw:'))return false;
 if(!i.guild){await i.reply({content:'Use o painel no servidor.',flags:F.Ephemeral});return true;}
 const g=i.guild,s=data(g),a=i.customId.slice(3);
 try{
 const m=await actor(i,s);
 if(a==='home')await show(i,home(s,i));
 else if(a==='settings'){assert(admin(i),'Somente administradores.');await show(i,settings(g,s));}
 else if(a==='toggle'||a==='clear'||a==='managers'||a.startsWith('role:')){
  assert(admin(i),'Somente administradores.');
  await locked(g,async()=>{
   if(a==='toggle'){if(!s.enabled)assert(ready(g,s),'Configure três cargos exclusivos antes de ativar.');s.enabled=!s.enabled;}
   else if(a==='clear')s.managerRoles=[];
   else if(a==='managers'){const ids=[...new Set(i.values)];assert(ids.every(id=>id!==g.id&&g.roles.cache.has(id)&&!s.roleIds.includes(id)),'Escolha cargos válidos, diferentes dos disciplinares.');s.managerRoles=ids;}
   else{
    assert(!Object.keys(s.pending).length&&!s.cards.some(c=>c.type!=='verbal'&&L.active(c)),'Não altere os cargos enquanto houver cartões escritos/graves ativos ou sincronização pendente.');
    const n=Number(a.split(':')[1]),id=i.values[0];
    assert([0,1,2].includes(n)&&validRole(g,id)&&!s.roleIds.some((r,j)=>r===id&&j!==n),'Cargo inválido, repetido ou usado por outro sistema.');
    s.roleIds[n]=id;
   }
   store.save();
  });await show(i,settings(g,s));
 }else if(a==='apply'||a==='lookup'){assert(s.enabled||a==='lookup','Sistema desativado.');await i.showModal(modal(a==='lookup'));}
 else if(a==='submit'){
  assert(i.isModalSubmit()&&s.enabled,'Sistema desativado.');
  const id=i.fields.getSelectedUsers('target',true).first()?.id;
  const type=i.fields.getStringSelectValues('type')[0],days=Number(i.fields.getStringSelectValues('days')[0]),reason=i.fields.getTextInputValue('reason');
  await i.deferReply({flags:F.Ephemeral});
  const message=await locked(g,async()=>{
   assert(s.enabled,'Sistema desativado.');
   const current=await actor(i,s),t=await target(i,current,id);
   if(type!=='verbal')assert(ready(g,s)&&t.manageable,'Configure os cargos e confira a hierarquia do bot.');
   const rankId=store.get(g.id).hierarchy.roles.find(r=>t.roles.cache.has(r))||null;
   const c=L.createCard(s.cards,{id:i.id,userId:t.id,actorId:current.id,type,days,reason,rankId});
   s.cards.push(c);if(type!=='verbal')s.pending[t.id]??=[];store.save();
   const roleResult=type==='verbal'?'Cartão verbal sem cargo.':await resultRole(g,s,t.id);
   let dm='Resumo enviado no privado.';try{await sendSummary(t,c);}catch{dm='Não foi possível enviar o resumo no privado.';}
   return roleResult+'\n'+dm;
  });
  await notice(i,'✅ Advertência registrada',message);
 }else if(a==='find'){
  assert(i.isModalSubmit(),'Formulário inválido.');
  await i.deferReply({flags:F.Ephemeral});
  const t=await target(i,m,i.fields.getSelectedUsers('target',true).first()?.id);
  const cards=s.cards.filter(c=>c.userId===t.id).slice().reverse(),active=cards.filter(c=>L.active(c)).slice(0,25);
  const c=box('📋 Cartões disciplinares');
  c.addTextDisplayComponents(txt('**Membro:** <@'+t.id+'>\n**Escritas/graves ativas:** '+L.level(cards,t.id)+'/3\n**Total registrado:** '+cards.length));
  for(const item of cards.slice(0,5))c.addTextDisplayComponents(txt('**'+L.TYPES[item.type]+' • '+ts(item.createdAt)+' • '+(item.revokedAt?'Revogada':L.active(item)?'Ativa':'Expirada')+'**\n'+safe(item.reason)));
  if(active.length)c.addActionRowComponents(row(new D.StringSelectMenuBuilder().setCustomId('hw:chooseRevoke').setPlaceholder('Selecionar cartão para revogar').addOptions(active.map(x=>({label:(L.TYPES[x.type]+' • ADV-'+x.id).slice(0,100),value:x.id})))));
  await show(i,c);
 }else if(a==='chooseRevoke'){
  const c=s.cards.find(x=>x.id===i.values[0]);assert(c&&L.active(c),'Cartão indisponível.');await target(i,m,c.userId);
  await show(i,box('Confirmar revogação').addTextDisplayComponents(txt(cardSummary(c))).addActionRowComponents(row(btn('revoke:'+c.id,'Confirmar revogação',B.Danger),btn('home','Cancelar'))));
 }else if(a.startsWith('revoke:')){
  await i.deferUpdate();
  const msg=await locked(g,async()=>{const c=s.cards.find(x=>x.id===a.slice(7));assert(c&&L.active(c),'Cartão indisponível.');
   const current=await actor(i,s);await target(i,current,c.userId);c.revokedAt=Date.now();c.revokedBy=current.id;store.save();
   return c.type==='verbal'?'Cartão verbal revogado.':await resultRole(g,s,c.userId);
  });await notice(i,'✅ Revogação registrada',msg);
 }else throw Error('Opção indisponível.');
 }catch(e){try{await notice(i,'Não foi possível concluir','⚠️ '+safe(e.message));}catch{}}
 return true;
}
function install(client){
 const tick=async()=>{
  for(const g of client.guilds.cache.values()){
   const s=data(g);if(locks.has(g.id))continue;
   const ids=Object.keys(s.pending);
   for(const id of ids){try{await locked(g,()=>reconcile(g,s,id));}catch{/* Retry on next cycle. */}}
  }
 };
 client.once(D.Events.ClientReady,()=>{tick().catch(()=>{});});
 const timer=setInterval(()=>tick().catch(()=>{}),60000);timer.unref?.();
}
module.exports={handle,install};
