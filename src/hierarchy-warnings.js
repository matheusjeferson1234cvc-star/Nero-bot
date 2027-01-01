'use strict';
const {sendDM}=require('./private-message');
const dmCards=require('./panel-cards');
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
 const legacy=root.settings?.justifications||{};
 const s=root.hierarchy.discipline??={enabled:false,managerRoles:[],roleIds:[null,null,null],cards:[],pending:{},publicationChannelId:null};
 s.roleIds=Array.isArray(s.roleIds)?s.roleIds:[null,null,null];
 while(s.roleIds.length<3)s.roleIds.push(null);
 if(!s.legacyJustificationsMigrated){
  // Migra os cargos e o canal antigos para a hierarquia antes de a API limpar os campos legados.
  for(let n=0;n<3;n++)if(!s.roleIds[n]&&legacy.warningRoles?.[n])s.roleIds[n]=legacy.warningRoles[n];
  if(!s.publicationChannelId&&legacy.warningChannelId)s.publicationChannelId=legacy.warningChannelId;
  s.legacyJustificationsMigrated=true;
  store.save();
 }
 return s;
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
function roleProblem(g,id,slot=-1){
 const r=g.roles.cache.get(id),root=store.get(g.id),hierarchy=root.hierarchy||{},s=data(g);
 if(!r)return 'O cargo selecionado não foi encontrado. Atualize a lista de cargos e tente novamente.';
 if(id===g.id)return 'O cargo @everyone não pode ser usado como advertência.';
 if(r.managed)return 'Esse cargo é gerenciado por uma integração do Discord e não pode ser usado.';
 if(!r.editable)return 'O cargo está acima do cargo mais alto do Nero. Mova o cargo do Nero para cima na hierarquia do servidor.';
 if(r.permissions.bitfield!==0n)return 'Esse cargo possui permissões próprias. Para advertências, use um cargo sem permissões.';
 if(hierarchy.roles?.includes(id))return 'Esse cargo já está cadastrado como patente na Hierarquia. Escolha um cargo diferente para advertência.';
 if(hierarchy.managerRoles?.includes(id))return 'Esse cargo já está cadastrado como cargo de autorização da Hierarquia. Escolha outro cargo.';
 if(s.managerRoles?.includes(id))return 'Esse cargo já está cadastrado como autorizador das advertências. Escolha outro cargo.';
 const duplicate=s.roleIds.findIndex((role,index)=>role===id&&index!==slot);
 if(duplicate!==-1)return 'Esse cargo já está selecionado na '+(duplicate+1)+'ª advertência. Cada nível precisa de um cargo diferente.';
 return null;
}
function validRole(g,id,slot=-1){return !roleProblem(g,id,slot);}
function ready(g,s){return s.roleIds.every((id,index)=>validRole(g,id,index))&&new Set(s.roleIds).size===3;}
function privateV2(i){return i.isMessageComponent()&&i.message?.flags?.has(F.Ephemeral)&&i.message.flags.has(F.IsComponentsV2);}
async function show(i,c){
 const p={components:[c],allowedMentions:mentions};
 if(i.deferred||i.replied)return i.editReply({...p,flags:F.IsComponentsV2});
 if(privateV2(i))return i.update(p);
 return i.reply({...p,flags:F.Ephemeral|F.IsComponentsV2});
}
function notice(i,title,message){return show(i,box(title).addTextDisplayComponents(txt(message)));}
function settings(g,s){
 const c=box('⚙️ Configurações de advertências');
 c.addTextDisplayComponents(txt('**Sistema:** '+(s.enabled?'Ativo':'Desativado')+'\n**Limite fixo:** 3 cartões escritos/graves ativos.'))
 .addActionRowComponents(row(btn('toggle',s.enabled?'Desativar':'Ativar',s.enabled?B.Danger:B.Success)));
 c.addTextDisplayComponents(txt('**Quem pode aplicar:** '+(s.managerRoles.map(id=>'<@&'+id+'>').join(', ')||'Somente administradores')))
 .addActionRowComponents(row(roles('managers','Selecionar cargos autorizados',25)))
 .addActionRowComponents(row(btn('clear','Somente administradores')));
 for(let n=0;n<3;n++)c.addTextDisplayComponents(txt('**'+(n+1)+'ª advertência:** '+(s.roleIds[n]?'<@&'+s.roleIds[n]+'>':'Não configurada')))
 .addActionRowComponents(row(roles('role:'+n,'Selecionar cargo da '+(n+1)+'ª advertência')));
 c.addTextDisplayComponents(txt('**📢 Canal de publicação:** '+(s.publicationChannelId?'<#'+s.publicationChannelId+'>':'Não configurado')+'\n-# O cartão será publicado no canal escolhido e enviado no privado. Prefira um canal restrito à administração.'))
 .addActionRowComponents(row(new D.ChannelSelectMenuBuilder().setCustomId('hw:publicationChannel').setPlaceholder('Selecionar canal de publicação').addChannelTypes(D.ChannelType.GuildText).setMinValues(1).setMaxValues(1)))
 .addActionRowComponents(row(btn('clearPublicationChannel','Remover canal')));
 c.addTextDisplayComponents(txt('-# Use três cargos exclusivos, sem permissões de servidor, abaixo do cargo do Nero. A validade é definida no formulário.'))
 .addActionRowComponents(row(new D.ButtonBuilder().setCustomId('nh:settings').setLabel('Voltar').setEmoji('↩️').setStyle(B.Secondary)));
 return c;
}
function modal(){
 const user={type:18,label:'👤 Pesquisar membro',component:{type:5,custom_id:'target',placeholder:'Pesquisar pelo nome ou ID',min_values:1,max_values:1,required:true}};
 return {custom_id:'hw:submit',title:'⚠️ Aplicar advertência',components:[user,
 {type:18,label:'⚠️ Tipo de advertência',component:{type:3,custom_id:'type',placeholder:'Selecionar tipo',min_values:1,max_values:1,required:true,options:Object.entries(L.TYPES).map(([value,label])=>({value,label:({verbal:'🟡',escrita:'🟠',grave:'🔴'})[value]+' Advertência '+label.toLowerCase()}))}},
 {type:18,label:'📝 Motivo',component:{type:4,custom_id:'reason',style:2,required:true,min_length:1,max_length:400}},
 {type:18,label:'📅 Validade',component:{type:3,custom_id:'days',placeholder:'Selecionar validade',min_values:1,max_values:1,required:true,options:[7,15,30,60,90,0].map(n=>({value:String(n),label:n?n+' dias':'Indeterminada'}))}}
 ]};
}
const warningStyles={
 verbal:{color:0xeab308,icon:'🟡',title:'ADVERTÊNCIA VERBAL'},
 escrita:{color:0xf97316,icon:'🟠',title:'ADVERTÊNCIA ESCRITA'},
 grave:{color:0xe5484d,icon:'🔴',title:'ADVERTÊNCIA GRAVE'}
};
const divider=()=>new D.SeparatorBuilder().setDivider(true).setSpacing(D.SeparatorSpacingSize.Small);
function warningCard(c,{privateMessage=false,guild=null,avatar=null}={}){
 const style=warningStyles[c.type]||warningStyles.verbal;
 const message=box(privateMessage?'📩 Notificação disciplinar':style.icon+' '+style.title,style.color);
 const heading=privateMessage?'**'+style.icon+' '+style.title+'**\nVocê recebeu uma advertência da administração da organização.':'-# CENTRAL DE HIERARQUIA • Registro disciplinar';
 message.addTextDisplayComponents(txt(heading)).addSeparatorComponents(divider());
 const identity='### 👤 Identificação\n**Membro:** <@'+c.userId+'>\n**Patente:** '+(c.rankId?'<@&'+c.rankId+'>':'Não cadastrada')+(guild?'\n**Organização:** '+safe(guild.name):'');
 if(avatar){
  message.addSectionComponents(new D.SectionBuilder().addTextDisplayComponents(txt(identity)).setThumbnailAccessory(new D.ThumbnailBuilder().setURL(avatar)));
 }else message.addTextDisplayComponents(txt(identity));
 message.addSeparatorComponents(divider()).addTextDisplayComponents(txt('### 📝 Motivo da advertência\n'+safe(c.reason)));
 message.addSeparatorComponents(divider()).addTextDisplayComponents(txt('### 📅 Período de validade\n**Aplicação:** '+ts(c.createdAt)+'\n**Vencimento:** '+(c.expiresAt?ts(c.expiresAt):'Indeterminado')));
 message.addSeparatorComponents(divider()).addTextDisplayComponents(txt('### 🛡️ Registro administrativo\n**Responsável:** <@'+c.actorId+'>\n**Protocolo:** ADV-'+c.id));
 if(privateMessage)message.addTextDisplayComponents(txt('-# Este comunicado é automático e informativo. Guarde o protocolo para consultar a administração.'));
 message.addSeparatorComponents(divider()).addTextDisplayComponents(txt('-# NERO BOT • Sistema de Hierarquia'));
 return {components:[message],flags:F.IsComponentsV2,allowedMentions:mentions};
}
async function sendSummary(t,c,options){
 const payload=warningCard(c,options);
 if(options.privateMessage){
  const style=warningStyles[c.type]||warningStyles.verbal;
  return sendDM(t,options.guild,payload,dmCards.disciplinary(options.guild,c,style.title));
 }
 await t.send(payload);
}
async function publicationChannel(g,id){
 const ch=await g.channels.fetch(id,{force:true});
 assert(ch&&ch.guildId===g.id&&ch.type===D.ChannelType.GuildText&&typeof ch.send==='function','Selecione um canal de texto deste servidor.');
 const perms=ch.permissionsFor(g.members.me);
 assert(perms?.has(P.ViewChannel)&&perms.has(P.SendMessages),'O Nero precisa visualizar e enviar mensagens no canal.');
 return ch;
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
 if(a==='apply'||a==='home'){assert(i.isButton()&&s.enabled,'Sistema desativado. Configure pela engrenagem da hierarquia.');await i.showModal(modal());}
 else if(a==='settings'){assert(admin(i),'Somente administradores.');await show(i,settings(g,s));}
 else if(a==='toggle'||a==='clear'||a==='managers'||a==='publicationChannel'||a==='clearPublicationChannel'||a.startsWith('role:')){
  assert(admin(i),'Somente administradores.');
  await locked(g,async()=>{
   if(a==='toggle'){if(!s.enabled)assert(ready(g,s),'Configure três cargos exclusivos antes de ativar.');s.enabled=!s.enabled;}
   else if(a==='clear')s.managerRoles=[];
   else if(a==='publicationChannel'){assert(i.isChannelSelectMenu()&&i.values.length===1,'Selecione um canal.');const ch=await publicationChannel(g,i.values[0]);s.publicationChannelId=ch.id;}
   else if(a==='clearPublicationChannel')s.publicationChannelId=null;
   else if(a==='managers'){const ids=[...new Set(i.values)];assert(ids.every(id=>id!==g.id&&g.roles.cache.has(id)&&!s.roleIds.includes(id)),'Escolha cargos válidos, diferentes dos disciplinares.');s.managerRoles=ids;}
   else{
    assert(!Object.keys(s.pending).length&&!s.cards.some(c=>c.type!=='verbal'&&L.active(c)),'Não altere os cargos enquanto houver cartões escritos/graves ativos ou sincronização pendente.');
    const n=Number(a.split(':')[1]),id=i.values[0];
    assert([0,1,2].includes(n),'Posição de advertência inválida.');
    const problem=roleProblem(g,id,n);
    assert(!problem,problem||'Não foi possível validar o cargo.');
    s.roleIds[n]=id;
   }
   store.save();
  });await show(i,settings(g,s));
 }else if(a==='submit'){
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
   let dm='Resumo enviado no privado.';try{await sendSummary(t,c,{privateMessage:true,guild:g,avatar:t.displayAvatarURL({size:128})});}catch{dm='Não foi possível enviar o resumo no privado.';}
   let published='Canal de publicação não configurado.';
   if(s.publicationChannelId){try{const ch=await publicationChannel(g,s.publicationChannelId);await sendSummary(ch,c,{guild:g,avatar:t.displayAvatarURL({size:128})});published='Cartão publicado em <#'+ch.id+'>.';}catch{published='Cartão salvo, mas não foi possível publicar no canal configurado. Confira as permissões do Nero.';}}
   return roleResult+'\n'+dm+'\n'+published;
  });
  await notice(i,'✅ Advertência registrada',message);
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
module.exports={handle,install,warningCard};
