'use strict';
const D=require('discord.js'),store=require('./store'),{buildRoster,pages,directionAllowed}=require('./hierarchy-logic');
const P=D.PermissionFlagsBits,E=D.MessageFlags.Ephemeral,V=D.MessageFlags.IsComponentsV2,B=D.ButtonStyle;
const mentions={parse:[],users:[],roles:[],repliedUser:false};
const commands=['painelhierarquia','efetivos'].map(n=>new D.SlashCommandBuilder().setName(n).setDescription(n==='efetivos'?'Publicar a estrutura hierárquica atualizada':'Publicar a central de gestão de cargos').setDefaultMemberPermissions(P.Administrator));
const row=(...items)=>new D.ActionRowBuilder().addComponents(...items);
const text=s=>new D.TextDisplayBuilder().setContent(s);
const btn=(id,label,style=B.Secondary)=>new D.ButtonBuilder().setCustomId('nh:'+id).setLabel(label).setStyle(style);
const gear=()=>new D.ButtonBuilder().setCustomId('nh:settings').setEmoji('⚙️').setStyle(B.Secondary);
const sep=()=>new D.SeparatorBuilder().setDivider(true).setSpacing(D.SeparatorSpacingSize.Small);
const roleMenu=(id,placeholder,max=1)=>new D.RoleSelectMenuBuilder().setCustomId('nh:'+id).setPlaceholder(placeholder).setMinValues(1).setMaxValues(max);
const userMenu=(id,placeholder)=>new D.UserSelectMenuBuilder().setCustomId('nh:'+id).setPlaceholder(placeholder).setMinValues(1).setMaxValues(1);
const channelMenu=id=>new D.ChannelSelectMenuBuilder().setCustomId('nh:'+id).setPlaceholder('Selecionar canal de publicação').addChannelTypes(D.ChannelType.GuildText).setMinValues(1).setMaxValues(1);
const state=g=>{const root=store.get(g.id);return root.hierarchy??={roles:[],managerRoles:[],showEmpty:false,count:true,model:'normal',titleStyle:'upper',publication:null,history:[],banner:true};};
const safe=s=>String(s??'').replace(/@/g,'@\u200b').slice(0,500);
const container=title=>new D.ContainerBuilder().setAccentColor(0x8954DC).addTextDisplayComponents(text('## '+title));
const payload=(c,priv=false,files=[])=>({flags:V|(priv?E:0),components:[c],files,allowedMentions:mentions});
const admin=i=>i.memberPermissions?.has(P.Administrator);
const permitted=(i,s)=>admin(i)||s.managerRoles?.some(id=>i.member?.roles?.cache?.has(id));
const ensure=(v,msg)=>{if(!v)throw Error(msg);};
const reply=(i,msg)=>i.deferred?i.editReply({content:msg,allowedMentions:mentions}):i.reply({content:msg,flags:E,allowedMentions:mentions});
const show=(i,c)=>i.reply(payload(c,true));
let bannerCache;
async function banner(){
 if(!bannerCache){
 const svg='<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="420" viewBox="0 0 1200 420"><defs><linearGradient id="bg"><stop stop-color="#0b0911"/><stop offset="1" stop-color="#35205e"/></linearGradient><linearGradient id="t" x2="0" y2="1"><stop stop-color="#e6c9ff"/><stop offset="1" stop-color="#9452e8"/></linearGradient></defs><rect width="1200" height="420" rx="24" fill="url(#bg)"/><path d="M840 0H1200V420H580Z" fill="#7839c7" opacity=".13"/><path d="M1010 30L1140 85V208Q1125 300 1010 362Q895 300 880 208V85Z" fill="#1c122d" stroke="#a66cf6" stroke-width="6"/><g fill="url(#t)"><path d="M940 135L1010 85L1080 135V170L1010 120L940 170Z"/><path d="M940 205L1010 155L1080 205V240L1010 190L940 240Z"/><path d="M940 275L1010 225L1080 275V310L1010 260L940 310Z"/></g><g font-family="sans-serif" font-weight="bold"><text x="65" y="75" font-size="32" fill="#c6a5ff" letter-spacing="6">NERO BOT V4</text><text x="65" y="180" font-size="70" fill="#fff">CENTRAL DE</text><text x="60" y="276" font-size="100" fill="url(#t)">HIERARQUIA</text></g><rect x="65" y="304" width="650" height="5" rx="2" fill="#a66cf6"/><text x="65" y="365" font-family="sans-serif" font-size="31" fill="#ded5ed">Gestão de cargos e integrantes</text></svg>';
 bannerCache=await require('sharp')(Buffer.from(svg)).png().toBuffer();
 }
 return new D.AttachmentBuilder(bannerCache,{name:'nero-hierarquia.png'});
}
function gallery(c){return c.addMediaGalleryComponents(new D.MediaGalleryBuilder().addItems(new D.MediaGalleryItemBuilder().setURL('attachment://nero-hierarquia.png').setDescription('Central de Hierarquia Nero')));}
async function panel(){
 const c=new D.ContainerBuilder().setAccentColor(0x8954DC);gallery(c);
 c.addTextDisplayComponents(text('## 🏅 Central de Hierarquia\nGerencie os cargos e consulte a estrutura da organização.')).addSeparatorComponents(sep());
 c.addActionRowComponents(row(btn('promote','Promover',B.Success),btn('demote','Rebaixar',B.Danger),gear()));
 c.addActionRowComponents(row(btn('inspect','Consultar',B.Primary),btn('preview','Estrutura',B.Secondary)));
 c.addTextDisplayComponents(text('-# Nero Bot • Gestão de cargos'));
 return payload(c,false,[await banner()]);
}
function settings(s,g){
 const c=container('⚙️ Configurações de hierarquia');
 c.addTextDisplayComponents(text('**Cargos:** '+s.roles.length+'\n**Modelo do efetivo:** '+(s.model==='normal'?'Normal':'Components V2')+'\n**Ordem:** '+(s.order==='discord'?'Discord':'Personalizada')));
 c.addActionRowComponents(row(btn('roles','Cargos'),btn('appearance','Visual'),btn('permissions','Permissões')));
 c.addActionRowComponents(row(btn('channels','Canais'),btn('diagnose','Diagnóstico')));
 return c;
}
function roleSettings(s,g){
 const c=container('🎖️ Cargos hierárquicos');
 c.addTextDisplayComponents(text(s.roles.map((id,i)=>(i+1)+'. <@&'+id+'>').join('\n').slice(0,3500)||'Nenhum cargo cadastrado.'));
 c.addActionRowComponents(row(roleMenu('add','Adicionar cargos',25)));
 if(s.roles.length)c.addActionRowComponents(row(new D.StringSelectMenuBuilder().setCustomId('nh:rankselect').setPlaceholder('Escolher cargo para organizar').addOptions(s.roles.slice(0,25).map(id=>({label:g.roles.cache.get(id)?.name?.slice(0,100)||'Cargo removido',value:id})))));
 c.addActionRowComponents(row(btn('settings','Voltar')));
 return c;
}
function appearance(s){
 const c=container('🎨 Visual do efetivo');
 c.addTextDisplayComponents(text('**Modelo:** '+s.model+'\n**Títulos:** '+s.titleStyle+'\n**Banner:** '+(s.banner?'Sim':'Não')+'\n**Cargos vazios:** '+(s.showEmpty?'Sim':'Não')+'\n**Contagem:** '+(s.count?'Sim':'Não')));
 c.addActionRowComponents(row(btn('model','Alternar normal / V2'),btn('title','Estilo de título')));
 c.addActionRowComponents(row(btn('banner','Banner'),btn('empty','Cargos vazios'),btn('count','Contagem')));
 c.addActionRowComponents(row(btn('order','Ordem Discord / manual'),btn('settings','Voltar')));
 return c;
}
function rankIds(g,s){const ids=s.roles.filter(id=>g.roles.cache.has(id));return s.order==='discord'?ids.sort((a,b)=>g.roles.cache.get(b).comparePositionTo(g.roles.cache.get(a))):ids;}
function diagnostics(g,s){
 const me=g.members.me;const bad=s.roles.map(id=>g.roles.cache.get(id)).filter(r=>!r||r.managed||!r.editable);
 return '**Gerenciar cargos:** '+(me?.permissions.has(P.ManageRoles)?'✅':'❌')+'\n**Cargos indisponíveis ao bot:** '+(bad.map(r=>r?'<@&'+r.id+'>':'Cargo excluído').join(', ')||'Nenhum')+'\nO cargo do bot deve ficar acima das patentes gerenciadas. O dono do servidor e membros acima do bot não podem ser modificados.';
}
const running=new Map(),timers=new Map();
async function roster(g,s){const members=await g.members.fetch();return buildRoster(rankIds(g,s),g.roles.cache,members,s.showEmpty);}
async function publicationPayload(s,body,index,total){
 const footer='-# Nero Bot • Atualização automática • '+(index+1)+'/'+total;
 const files=index===0&&s.banner?[await banner()]:[];
 if(s.model==='normal')return {content:body+'\n\n'+footer,files,allowedMentions:mentions};
 const c=new D.ContainerBuilder().setAccentColor(0x8954DC);
 if(files.length)gallery(c);
 c.addTextDisplayComponents(text(body)).addSeparatorComponents(sep()).addTextDisplayComponents(text(footer));
 return payload(c,false,files);
}
async function refresh(g,force=false,newChannel=null){
 if(running.has(g.id)){await running.get(g.id);if(!force)return;}
 const work=(async()=>{
 const s=state(g),old=s.publication;if(!old&&!newChannel)return;
 const ch=newChannel||await g.channels.fetch(old.channelId);ensure(ch?.send,'Canal do efetivo inacessível.');
 const data=await roster(g,s),parts=pages(data,s);
 const hash=JSON.stringify([parts,s.model,s.banner]);
 if(!force&&old?.hash===hash)return;
 const same=old?.channelId===ch.id&&old.model===s.model&&old.banner===s.banner;
 const ids=[];
 for(let n=0;n<parts.length;n++){
  const p=await publicationPayload(s,parts[n],n,parts.length);
  let msg=same&&old.ids[n]?await ch.messages.fetch(old.ids[n]).catch(()=>null):null;
  if(msg){
   const edit={...p};delete edit.files;delete edit.flags;
   await msg.edit(edit);
  }else msg=await ch.send(p);
  ids.push(msg.id);
 }
 s.publication={channelId:ch.id,ids,model:s.model,banner:s.banner,hash};store.save();
 if(old){const oldCh=old.channelId===ch.id?ch:await g.channels.fetch(old.channelId).catch(()=>null);
 for(const id of old.ids.filter(id=>!ids.includes(id)))if(oldCh)await oldCh.messages.delete(id).catch(()=>{});}
 })();
 running.set(g.id,work);try{await work;}finally{if(running.get(g.id)===work)running.delete(g.id);}
}
function schedule(g){if(!state(g).publication)return;clearTimeout(timers.get(g.id));const t=setTimeout(()=>{timers.delete(g.id);refresh(g).catch(e=>console.warn('Efetivo:',e.message));},1500);t.unref?.();timers.set(g.id,t);}
const sessions=new Map(),key=i=>i.guildId+':'+i.user.id;
const session=i=>{const s=sessions.get(key(i));ensure(s&&Date.now()-s.time<600000,'Seleção expirada. Comece novamente.');return s;};
function setSession(i,s){sessions.set(key(i),{...s,time:Date.now()});}
async function change(i,s,flow,reason){
 const g=i.guild,actor=await g.members.fetch(i.user.id),target=await g.members.fetch(flow.target),me=g.members.me;
 ensure(permitted(i,s),'Sem permissão para movimentar cargos.');
 ensure(me?.permissions.has(P.ManageRoles),'O bot precisa da permissão Gerenciar Cargos.');
 ensure(target.id!==actor.id,'Não é permitido alterar sua própria patente.');
 ensure(!target.user.bot&&target.id!==g.ownerId&&target.manageable,'O Discord protege este membro pela posição hierárquica.');
 ensure(actor.id===g.ownerId||actor.roles.highest.comparePositionTo(target.roles.highest)>0,'Seu cargo deve estar acima do membro.');
 const ids=rankIds(g,s),old=ids.find(id=>target.roles.cache.has(id)),next=g.roles.cache.get(flow.next);
 ensure(old&&old===flow.old&&next&&directionAllowed(ids,old,next.id,flow.action),'A patente mudou ou o destino não é válido.');
 const before=g.roles.cache.get(old);
 ensure(before?.editable&&next.editable&&!next.managed,'O cargo do bot está abaixo da patente atual ou de destino.');
 ensure(!next.permissions.has(P.Administrator)&&!next.permissions.has(P.ManageGuild)&&!next.permissions.has(P.ManageRoles),'Cargos administrativos não podem ser concedidos por este sistema.');
 ensure(actor.id===g.ownerId||actor.roles.highest.comparePositionTo(next)>0,'A patente de destino deve estar abaixo do seu cargo.');
 const added=!target.roles.cache.has(next.id);
 if(added)await target.roles.add(next,reason);
 try{await target.roles.remove(before,reason);}catch(e){if(added)await target.roles.remove(next,'Reversão de falha').catch(()=>{});throw e;}
 (s.history??=[]).push({target:target.id,actor:actor.id,from:old,to:next.id,action:flow.action,reason,at:Date.now()});s.history=s.history.slice(-1000);store.save();schedule(g);
 const channelId=s[flow.action+'Channel'];if(channelId){try{const ch=await g.channels.fetch(channelId);const c=container(flow.action==='promote'?'🏅 Promoção':'Movimentação de cargo');c.addTextDisplayComponents(text('**Membro:** <@'+target.id+'>\n**Anterior:** <@&'+old+'>\n**Novo cargo:** <@&'+next.id+'>\n**Responsável:** <@'+actor.id+'>\n**Motivo:** '+safe(reason)));await ch.send(payload(c));}catch(e){return 'Cargo alterado. Não foi possível publicar no canal: '+e.message;}}
 return '✅ Cargo atualizado.';
}
async function handle(i){
 const command=i.isChatInputCommand()&&commands.some(c=>c.name===i.commandName);
 const comp=typeof i.customId==='string'&&i.customId.startsWith('nh:');
 if(!command&&!comp)return false;
 const g=i.guild,s=state(g);
 try{
 if(command){ensure(admin(i),'Somente administradores.');await i.deferReply({flags:E});if(i.commandName==='painelhierarquia'){await i.channel.send(await panel());await reply(i,'✅ Painel publicado.');}else{ensure(s.roles.length,'Cadastre os cargos em /painelhierarquia.');await refresh(g,true,i.channel);await reply(i,'✅ Efetivo publicado e sincronizado.');}return true;}
 const action=i.customId.slice(3);
 const publicActions=['promote','demote','inspect','preview','pickuser','pickrank','reason'];
 ensure(admin(i)||(publicActions.includes(action)&&permitted(i,s)),'Somente administradores ou responsáveis autorizados.');
 if(action==='settings')await show(i,settings(s,g));
 else if(action==='roles')await show(i,roleSettings(s,g));
 else if(action==='add'){
  const ids=i.values.filter(id=>id!==g.id&&g.roles.cache.has(id)&&!g.roles.cache.get(id).managed);
  ensure(new Set([...s.roles,...ids]).size<=25,'Limite de 25 cargos cadastrados.');
  s.roles=[...new Set([...s.roles,...ids])];store.save();schedule(g);await show(i,roleSettings(s,g));
 }else if(action==='rankselect'){
  const id=i.values[0],c=container('Organizar cargo');c.addTextDisplayComponents(text('<@&'+id+'>')).addActionRowComponents(row(btn('up:'+id,'Subir'),btn('down:'+id,'Descer'),btn('remove:'+id,'Remover',B.Danger)));await show(i,c);
 }else if(/^(up|down|remove):/.test(action)){
  const [a,id]=action.split(':'),n=s.roles.indexOf(id);ensure(n>=0,'Cargo não cadastrado.');
  if(a==='remove')s.roles.splice(n,1);else{const j=n+(a==='up'?-1:1);if(j>=0&&j<s.roles.length)[s.roles[n],s.roles[j]]=[s.roles[j],s.roles[n]];s.order='manual';}
  store.save();schedule(g);await show(i,roleSettings(s,g));
 }else if(action==='appearance')await show(i,appearance(s));
 else if(['model','title','banner','empty','count','order'].includes(action)){
  if(action==='model')s.model=s.model==='normal'?'v2':'normal';if(action==='title')s.titleStyle=s.titleStyle==='normal'?'upper':'normal';if(action==='banner')s.banner=!s.banner;if(action==='empty')s.showEmpty=!s.showEmpty;if(action==='count')s.count=!s.count;if(action==='order')s.order=s.order==='discord'?'manual':'discord';store.save();schedule(g);await show(i,appearance(s));
 }else if(action==='permissions'){const c=container('Permissões');c.addTextDisplayComponents(text((s.managerRoles||[]).map(id=>'<@&'+id+'>').join(', ')||'Somente administradores.')).addActionRowComponents(row(roleMenu('managers','Selecionar cargos autorizados',25))).addActionRowComponents(row(btn('clearManagers','Restaurar somente administradores')));await show(i,c);
 }else if(action==='managers'||action==='clearManagers'){s.managerRoles=action==='managers'?i.values.filter(id=>id!==g.id):[];store.save();await reply(i,'✅ Permissões salvas.');
 }else if(action==='channels'){const c=container('Canais de publicação');for(const a of ['promote','demote'])c.addTextDisplayComponents(text((a==='promote'?'Promoções: ':'Rebaixamentos: ')+(s[a+'Channel']?'<#'+s[a+'Channel']+'>':'Não configurado'))).addActionRowComponents(row(channelMenu('channel:'+a)));await show(i,c);
 }else if(action.startsWith('channel:')){s[action.split(':')[1]+'Channel']=i.values[0];store.save();await reply(i,'✅ Canal salvo.');
 }else if(action==='diagnose'){const c=container('Diagnóstico');c.addTextDisplayComponents(text(diagnostics(g,s)));await show(i,c);
 }else if(action==='preview'){await i.deferReply({flags:E});const data=await roster(g,s);await reply(i,pages(data,s)[0]+'\n-# Prévia (primeira página).');
 }else if(['promote','demote','inspect'].includes(action)){setSession(i,{action});const c=container(action==='inspect'?'Consultar membro':'Selecionar membro');c.addActionRowComponents(row(userMenu('pickuser','Selecionar integrante')));await show(i,c);
 }else if(action==='pickuser'){
  await i.deferReply({flags:E});const f=session(i);f.target=i.values[0];const m=await g.members.fetch(f.target);const ids=rankIds(g,s);f.old=ids.find(id=>m.roles.cache.has(id));
  if(f.action==='inspect'){const hist=(s.history||[]).filter(h=>h.target===m.id).slice(-5).reverse().map(h=>'<@&'+h.from+'> → <@&'+h.to+'> • <t:'+Math.floor(h.at/1000)+':d>').join('\n');await reply(i,'**Membro:** <@'+m.id+'>\n**Cargo:** '+(f.old?'<@&'+f.old+'>':'Não cadastrado')+'\n**Histórico:**\n'+(hist||'Sem movimentações.'));}
  else{ensure(f.old,'O membro não possui patente cadastrada.');const options=ids.filter(id=>directionAllowed(ids,f.old,id,f.action)).map(id=>({label:g.roles.cache.get(id).name.slice(0,100),value:id}));ensure(options.length,'Não há patente disponível nessa direção.');const c=container('Escolher nova patente');c.addTextDisplayComponents(text('**Atual:** <@&'+f.old+'>')).addActionRowComponents(row(new D.StringSelectMenuBuilder().setCustomId('nh:pickrank').setPlaceholder('Selecionar patente').addOptions(options)));await i.editReply({flags:V,components:[c],allowedMentions:mentions});}
 }else if(action==='pickrank'){const f=session(i);f.next=i.values[0];const input=new D.TextInputBuilder().setCustomId('reason').setLabel('Motivo da alteração').setStyle(D.TextInputStyle.Paragraph).setRequired(true).setMaxLength(400);await i.showModal(new D.ModalBuilder().setCustomId('nh:reason').setTitle('Confirmar movimentação').addComponents(row(input)));
 }else if(action==='reason'){await i.deferReply({flags:E});const f=session(i);sessions.delete(key(i));await reply(i,await change(i,s,f,i.fields.getTextInputValue('reason').trim()));}
 else throw Error('Opção indisponível.');
 }catch(e){console.warn('Hierarquia:',e.message);try{await reply(i,'⚠️ '+safe(e.message));}catch{}}
 return true;
}
function install(client){
 client.on(D.Events.GuildMemberAdd,m=>schedule(m.guild));client.on(D.Events.GuildMemberRemove,m=>schedule(m.guild));
 client.on(D.Events.GuildMemberUpdate,(a,b)=>{if(a.roles.cache.size!==b.roles.cache.size||a.roles.cache.some(r=>!b.roles.cache.has(r.id))||a.displayName!==b.displayName)schedule(b.guild);});
 for(const event of [D.Events.GuildRoleUpdate,D.Events.GuildRoleDelete])client.on(event,(a,b)=>schedule((b||a).guild));
 client.once(D.Events.ClientReady,()=>{for(const g of client.guilds.cache.values())schedule(g);});
 const timer=setInterval(()=>{for(const g of client.guilds.cache.values())if(state(g).publication)schedule(g);for(const [k,v] of sessions)if(Date.now()-v.time>600000)sessions.delete(k);},300000);timer.unref?.();
}
module.exports={commands,handle,install};
