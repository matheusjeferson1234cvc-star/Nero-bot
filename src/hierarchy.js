'use strict';
const guard=require('./resource-guard');
const panelGif=require('./panel-gif');
const ready=require('./ready');
const D=require('discord.js'),store=require('./store'),{buildRoster,pages,directionAllowed,v2Pages}=require('./hierarchy-logic');
const discipline=require('./hierarchy-warnings');
const P=D.PermissionFlagsBits,E=D.MessageFlags.Ephemeral,V=D.MessageFlags.IsComponentsV2,B=D.ButtonStyle;
const mentions={parse:[],users:[],roles:[],repliedUser:false};
const commands=['painelhierarquia','efetivos'].map(n=>new D.SlashCommandBuilder().setName(n).setDescription(n==='efetivos'?'Publicar a estrutura hierárquica atualizada':'Publicar a central de gestão de cargos').setDefaultMemberPermissions(P.Administrator));
const row=(...items)=>new D.ActionRowBuilder().addComponents(...items);
const text=s=>new D.TextDisplayBuilder().setContent(s);
const buttonIcons={promote:'⬆️',demote:'⬇️',inspect:'🔎',preview:'👥',roles:'🎖️',appearance:'🎨',permissions:'🛡️',channels:'📢',diagnose:'🔧',menu:'↩️',settings:'⚙️',title:'🔤',banner:'🖼️',empty:'📋',count:'🔢',order:'🔀',up:'⬆️',down:'⬇️',remove:'🗑️',clearManagers:'🔒',moveback:'↩️',rankback:'↩️',openreason:'📝'};
const btn=(id,label,style=B.Secondary,disabled=false)=>{
 const b=new D.ButtonBuilder().setCustomId('nh:'+id).setLabel(label).setStyle(style).setDisabled(disabled);
 const emoji=label==='Voltar'?'↩️':buttonIcons[id.split(':')[0]];
 if(emoji)b.setEmoji(emoji);return b;
};
const gear=()=>new D.ButtonBuilder().setCustomId('nh:settings').setEmoji('⚙️').setStyle(B.Secondary);
const sep=()=>new D.SeparatorBuilder().setDivider(true).setSpacing(D.SeparatorSpacingSize.Small);
const roleMenu=(id,placeholder,max=1)=>new D.RoleSelectMenuBuilder().setCustomId('nh:'+id).setPlaceholder(placeholder).setMinValues(1).setMaxValues(max);
const userMenu=(id,placeholder)=>new D.UserSelectMenuBuilder().setCustomId('nh:'+id).setPlaceholder(placeholder).setMinValues(1).setMaxValues(1);
const channelMenu=id=>new D.ChannelSelectMenuBuilder().setCustomId('nh:'+id).setPlaceholder('Selecionar canal de publicação').addChannelTypes(D.ChannelType.GuildText).setMinValues(1).setMaxValues(1);
const state=g=>{const root=store.get(g.id);const s=root.hierarchy??={roles:[],managerRoles:[],showEmpty:false,count:true,titleStyle:'upper',publication:null,history:[],banner:true};s.model='v2';return s;};
const safe=s=>String(s??'').replace(/@/g,'@\u200b').slice(0,500);
const container=title=>new D.ContainerBuilder().setAccentColor(0x8954DC).addTextDisplayComponents(text('## '+title));
const payload=(c,priv=false,files=[])=>({flags:V|(priv?E:0),components:[c],files,allowedMentions:mentions});
const admin=i=>i.memberPermissions?.has(P.Administrator);
const permitted=(i,s)=>admin(i)||s.managerRoles?.some(id=>i.member?.roles?.cache?.has(id));
const ensure=(v,msg)=>{if(!v)throw Error(msg);};
const reply=(i,msg)=>i.deferred?i.editReply({content:msg,allowedMentions:mentions}):i.reply({content:msg,flags:E,allowedMentions:mentions});
const privateMessage=i=>Boolean(i.message?.flags?.has(E));
const privateV2=i=>privateMessage(i)&&i.message.flags.has(V);
async function show(i,c){
 const p={components:[c],allowedMentions:mentions};
 if(i.deferred||i.replied)return i.editReply({...p,flags:V});
 if(privateV2(i))return i.update(p);
 return i.reply(payload(c,true));
}
async function waitView(i){
 if(privateV2(i))return i.deferUpdate();
 return i.deferReply({flags:E});
}
// Apenas telas internas têm retorno. Resultados e telas iniciais são terminais.
const back=id=>row(btn(id,'Voltar'));
function notice(i,title,body,backId=null){
 const c=container(title);c.addTextDisplayComponents(text(body));
 if(backId)c.addActionRowComponents(back(backId));
 return show(i,c);
}
async function interactionError(i,e){
 const msg='⚠️ '+safe(e.message||'Erro inesperado.');
 if(privateV2(i)||i.deferred){
  const action=(i.customId||'').slice(3);
  const settingsActions=['roles','add','rankselect','appearance','title','banner','empty','count','order','permissions','managers','clearManagers','channels','diagnose'];
  const returnToSettings=admin(i)&&(settingsActions.includes(action)||/^(up|down|remove|channel):/.test(action));
  return notice(i,'Não foi possível concluir',msg,returnToSettings?'settings':null);
 }
 return reply(i,msg);
}
// O banner de efetivo não depende de fontes instaladas na hospedagem.
// Converte os caracteres da fonte distribuída com o Nero em contornos SVG.
let rosterFonts;
function hierarchyBannerSvg(spec){
 if(!rosterFonts){
  const fs=require('node:fs'),path=require('node:path'),opentype=require('opentype.js');
  const root=path.dirname(require.resolve('@fontsource/noto-sans/400.css'));
  const load=weight=>{const b=fs.readFileSync(path.join(root,'files','noto-sans-latin-'+weight+'-normal.woff'));return opentype.parse(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength));};
  rosterFonts={400:load(400),700:load(700)};
 }
 const line=(value,x,y,size,weight,fill,maxWidth)=>{
  const font=rosterFonts[weight],chars=value.normalize('NFC');
  const width=font.getAdvanceWidth(chars,size);
  if(width>maxWidth)size=Math.floor(size*maxWidth/width);
  const d=font.getPath(chars,x,y,size).toPathData(2);
  return '<path fill="'+fill+'" d="'+d+'"/>';
 };
 return ('<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="420" viewBox="0 0 1200 420"><defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#0b0911"/><stop offset="1" stop-color="#35205e"/></linearGradient><linearGradient id="t" x2="0" y2="1"><stop stop-color="#e6c9ff"/><stop offset="1" stop-color="#9452e8"/></linearGradient></defs><rect width="1200" height="420" rx="24" fill="url(#bg)"/><path d="M840 0H1200V420H580Z" fill="#7839c7" opacity=".13"/><path d="M1010 30L1140 85V208Q1125 300 1010 362Q895 300 880 208V85Z" fill="#1c122d" stroke="#a66cf6" stroke-width="6"/><g fill="url(#t)"><path d="M940 135L1010 85L1080 135V170L1010 120L940 170Z"/><path d="M940 205L1010 155L1080 205V240L1010 190L940 240Z"/><path d="M940 275L1010 225L1080 275V310L1010 260L940 310Z"/></g>'+
 line('NERO BOT V4',65,75,34,700,'#c6a5ff',750)+
 line(spec.line1,65,175,72,700,'#ffffff',750)+
 line(spec.line2,60,275,94,700,spec.light,750)+
 '<rect x="65" y="305" width="650" height="5" rx="2" fill="'+spec.light+'"/>'+
 line(spec.sub,65,365,34,400,'#ded5ed',750)+'</svg>').replaceAll('#35205e',spec.dark).replaceAll('#a66cf6',spec.light).replaceAll('#9452e8',spec.light).replaceAll('#e6c9ff',spec.bright).replaceAll('#7839c7',spec.light);
}
const bannerCache=new Map();
async function banner(kind='hierarchy'){
 if(kind==='hierarchy')return panelGif('hierarquia');
 if(kind==='roster')return panelGif('efetivo');
 const spec=kind==='promote'?{name:'nero-promocao.png',line1:'MOVIMENTAÇÃO',line2:'PROMOÇÃO',sub:'Reconhecimento e evolução na organização',dark:'#133c2b',light:'#64dfab',bright:'#c3f8db'}:kind==='demote'?{name:'nero-rebaixamento.png',line1:'MOVIMENTAÇÃO',line2:'REBAIXAMENTO',sub:'Registro de alteração hierárquica',dark:'#481c29',light:'#f07684',bright:'#ffd1d5'}:kind==='roster'?{name:'nero-efetivo.gif',line1:'ESTRUTURA',line2:'EFETIVO GERAL',sub:'Relação de integrantes por cargo',dark:'#35205e',light:'#a66cf6',bright:'#e6c9ff'}:{name:'nero-hierarquia.gif',line1:'CENTRAL DE',line2:'HIERARQUIA',sub:'Gestão de cargos e integrantes',dark:'#35205e',light:'#a66cf6',bright:'#e6c9ff'};
 if(!bannerCache.has(kind)){
 const svg=hierarchyBannerSvg(spec);
 bannerCache.set(kind,await require('sharp')(Buffer.from(svg)).png().toBuffer());
 }
 return new D.AttachmentBuilder(bannerCache.get(kind),{name:spec.name});
}
function gallery(c,name='nero-hierarquia.gif',description='Central de Hierarquia Nero'){return c.addMediaGalleryComponents(new D.MediaGalleryBuilder().addItems(new D.MediaGalleryItemBuilder().setURL('attachment://'+name).setDescription(description)));}
async function panel(s){
 const c=new D.ContainerBuilder().setAccentColor(0x8954DC);if(s.bannerUrl)c.addMediaGalleryComponents(new D.MediaGalleryBuilder().addItems(new D.MediaGalleryItemBuilder().setURL(s.bannerUrl).setDescription('Nero Bot • Central de Hierarquia')));else gallery(c);
 c.addTextDisplayComponents(text('## 🏅 Central de Hierarquia\nGerencie as movimentações e consulte o efetivo da organização.')).addSeparatorComponents(sep());
 c.addTextDisplayComponents(text('**Movimentações de cargos**'));
 c.addActionRowComponents(row(btn('promote','Promover',B.Success),btn('demote','Rebaixar',B.Danger)));
 c.addSeparatorComponents(sep()).addTextDisplayComponents(text('**Consultas e configurações**'));
 c.addActionRowComponents(row(btn('inspect','Consultar',B.Primary),btn('preview','Efetivo',B.Primary),gear()));
 c.addActionRowComponents(row(new D.ButtonBuilder().setCustomId('hw:apply').setLabel('Aplicar advertência').setEmoji('⚠️').setStyle(B.Secondary)));
 c.addTextDisplayComponents(text('-# Nero Bot • Gestão de cargos'));
 return payload(c,false,s.bannerUrl?[]:[await banner()]);
}
function settings(s,g){
 const c=container('⚙️ Configurações de hierarquia');
 c.addTextDisplayComponents(text('**Cargos cadastrados:** '+s.roles.length+'\n**Publicação do efetivo:** Components V2\n**Ordem:** '+(s.order==='discord'?'Discord':'Personalizada')));
 c.addSeparatorComponents(sep()).addTextDisplayComponents(text('**🎖️ Estrutura e aparência**\n-# Cadastre patentes, organize a ordem e personalize o efetivo.'));
 c.addActionRowComponents(row(btn('roles','Cargos',B.Primary),btn('appearance','Visual',B.Primary)));
 c.addSeparatorComponents(sep()).addTextDisplayComponents(text('**🛡️ Administração**\n-# Controle o acesso, os canais e verifique as permissões do bot.'));
 c.addActionRowComponents(row(btn('permissions','Permissões'),btn('channels','Canais')));
 c.addActionRowComponents(row(btn('diagnose','Diagnóstico',B.Secondary),new D.ButtonBuilder().setCustomId('hw:settings').setLabel('Configurar advertências').setEmoji('⚙️').setStyle(B.Secondary)));
 return c;
}
function roleSettings(s,g){
 const c=container('🎖️ Cargos hierárquicos');
 c.addTextDisplayComponents(text(s.roles.map((id,i)=>(i+1)+'. <@&'+id+'>').join('\n').slice(0,3500)||'Nenhum cargo cadastrado.'));
 c.addSeparatorComponents(sep()).addTextDisplayComponents(text('**➕ Adicionar patentes**\n-# Escolha os cargos existentes no Discord.'));
 c.addActionRowComponents(row(roleMenu('add','Selecionar cargos para adicionar',25)));
 if(s.roles.length){c.addTextDisplayComponents(text('**🔀 Organizar ou remover**'));c.addActionRowComponents(row(new D.StringSelectMenuBuilder().setCustomId('nh:rankselect').setPlaceholder('Selecionar cargo cadastrado').addOptions(s.roles.slice(0,25).map((id,index)=>({label:g.roles.cache.get(id)?.name?.slice(0,100)||'Cargo removido',value:id,description:'Posição '+(index+1)+' na hierarquia'})))));}
 c.addActionRowComponents(row(btn('settings','Voltar')));
 return c;
}
function appearance(s){
 const c=container('🎨 Visual do efetivo');
 c.addTextDisplayComponents(text('**Modelo:** Components V2\n-# As mudanças são salvas automaticamente.'));
 c.addSeparatorComponents(sep()).addTextDisplayComponents(text('**🖼️ Exibição**'));
 c.addActionRowComponents(row(btn('banner','Banner: '+(s.banner?'ON':'OFF'),s.banner?B.Success:B.Secondary),btn('empty','Vazios: '+(s.showEmpty?'ON':'OFF'),s.showEmpty?B.Success:B.Secondary)));
 c.addActionRowComponents(row(btn('count','Contagem: '+(s.count?'ON':'OFF'),s.count?B.Success:B.Secondary),btn('title',s.titleStyle==='normal'?'Título: normal':'Título: MAIÚSCULAS',B.Primary)));
 c.addSeparatorComponents(sep()).addTextDisplayComponents(text('**🔀 Ordem dos cargos**'));
 c.addActionRowComponents(row(btn('order',s.order==='discord'?'Ordem: Discord':'Ordem: manual',B.Primary)));
 c.addActionRowComponents(back('settings'));return c;
}
function rankIds(g,s){const ids=s.roles.filter(id=>g.roles.cache.has(id));return s.order==='discord'?ids.sort((a,b)=>g.roles.cache.get(b).comparePositionTo(g.roles.cache.get(a))):ids;}
function diagnostics(g,s){
 const me=g.members.me;const bad=s.roles.map(id=>g.roles.cache.get(id)).filter(r=>!r||r.managed||!r.editable);
 return '**Gerenciar cargos:** '+(me?.permissions.has(P.ManageRoles)?'✅':'❌')+'\n**Cargos indisponíveis ao bot:** '+(bad.map(r=>r?'<@&'+r.id+'>':'Cargo excluído').join(', ')||'Nenhum')+'\nO cargo do bot deve ficar acima das patentes gerenciadas. O dono do servidor e membros acima do bot não podem ser modificados.';
}
const memberSnapshot=require('./member-snapshot');
const running=new Map(),timers=new Map();
async function roster(g,s){const members=await memberSnapshot.fetchMembers(g);return buildRoster(rankIds(g,s),g.roles.cache,members,s.showEmpty);}
function rosterContainer(s,sections,total,index,pageCount,withBanner=false,updatedAt=null){
 const c=new D.ContainerBuilder().setAccentColor(0x8954DC);
 if(withBanner){if(s.bannerUrl)c.addMediaGalleryComponents(new D.MediaGalleryBuilder().addItems(new D.MediaGalleryItemBuilder().setURL(s.bannerUrl).setDescription('Estrutura hierárquica — Efetivo Geral')));else gallery(c,'nero-efetivo.gif','Estrutura hierárquica — Efetivo Geral');}
 const title=s.titleStyle==='normal'?'Estrutura hierárquica':'ESTRUTURA HIERÁRQUICA';
 c.addTextDisplayComponents(text('## 🏅 '+title+'\n👥 **Efetivo geral: '+total+' '+(total===1?'membro':'membros')+'**'));
 for(const block of sections)c.addSeparatorComponents(sep()).addTextDisplayComponents(text(block));
 c.addSeparatorComponents(sep()).addTextDisplayComponents(text('🟢 **Atualização automática**'+(updatedAt?' • <t:'+Math.floor(updatedAt/1000)+':R>':'')+'\n-# Nero Bot • '+(index+1)+'/'+pageCount));
 return c;
}
async function publicationPayload(s,sections,index,total,data,updatedAt){
 const files=index===0&&s.banner&&!s.bannerUrl?[await banner('roster')]:[];
 return payload(rosterContainer(s,sections,data.total,index,total,Boolean(index===0&&s.banner&&(s.bannerUrl||files.length>0)),updatedAt),false,files);
}
async function refresh(g,force=false,newChannel=null){
 if(running.has(g.id)){await running.get(g.id);if(!force)return;}
 const work=(async()=>{
 const s=state(g),old=s.publication;if(!old&&!newChannel)return;
 const ch=newChannel||await g.channels.fetch(old.channelId).catch(error=>{if(guard.missing('channel',error)){guard.clearOnError(g,'channel',old.channelId,error);return null;}throw error;});if(!ch&&!newChannel&&!s.publication)return;ensure(ch?.send,'Canal do efetivo inacessível.');
 const data=await roster(g,s),parts=v2Pages(data,s),updatedAt=Date.now();
 const hash=JSON.stringify(['roster-v2.4',data.total,parts,s.titleStyle,s.banner,s.bannerUrl||null]);
 if(!force&&old?.hash===hash)return;
 const same=old?.channelId===ch.id&&old.model==='v2'&&old.banner===s.banner&&old.bannerUrl===(s.bannerUrl||null);
 const ids=[];
 for(let n=0;n<parts.length;n++){
  const p=await publicationPayload(s,parts[n],n,parts.length,data,updatedAt);
  let msg=same&&old.ids[n]?await ch.messages.fetch(old.ids[n]).catch(error=>{if(guard.missing('message',error))return null;throw error;}):null;
  if(msg){
   const edit={...p};delete edit.flags;
   if(n===0&&s.banner){
    const hasBanner=msg.attachments?.some(a=>a.name==='nero-efetivo.gif');
    if(old.layout==='roster-v2.4'&&hasBanner)delete edit.files;
    else edit.attachments=[];
   }else{delete edit.files;}
   await msg.edit(edit);
  }else msg=await ch.send(p);
  ids.push(msg.id);
 }
 s.publication={channelId:ch.id,ids,model:'v2',banner:s.banner,bannerUrl:s.bannerUrl||null,hash,layout:'roster-v2.4'};store.save();
 if(old){const oldCh=old.channelId===ch.id?ch:await g.channels.fetch(old.channelId).catch(()=>null);
 for(const id of old.ids.filter(id=>id&&!ids.includes(id)))if(oldCh)await oldCh.messages.delete(id).catch(()=>{});}
 })();
 running.set(g.id,work);try{await work;}finally{if(running.get(g.id)===work)running.delete(g.id);}
}
function schedule(g){if(!state(g).publication)return;clearTimeout(timers.get(g.id));const t=setTimeout(()=>{timers.delete(g.id);refresh(g).catch(e=>console.warn('Efetivo:',e.message));},1500);t.unref?.();timers.set(g.id,t);}
const sessions=new Map(),key=i=>i.guildId+':'+i.user.id;
const session=i=>{const s=sessions.get(key(i));ensure(s&&Date.now()-s.time<600000,'Seleção expirada. Comece novamente.');ensure(!s.messageId||s.messageId===i.message?.id,'Esta janela não é a seleção ativa.');return s;};
function setSession(i,s){sessions.set(key(i),{...s,time:Date.now(),messageId:privateV2(i)?i.message.id:null});}
function memberView(f){
 const c=container(f.action==='inspect'?'🔎 Consultar membro':f.action==='promote'?'⬆️ Promover membro':'⬇️ Rebaixar membro');
 c.addTextDisplayComponents(text('**Etapa 1 — Integrante**\nSelecione o membro para consultar os cargos disponíveis.')).addActionRowComponents(row(userMenu('pickuser','Selecionar integrante')));
 return c;
}
function destinationView(g,s,f,i){
 const options=rankIds(g,s).filter(id=>directionAllowed(rankIds(g,s),f.old,id,f.action)).map(id=>g.roles.cache.get(id)).filter(r=>r?.editable&&!r.managed&&!r.permissions.has(P.Administrator)&&!r.permissions.has(P.ManageGuild)&&!r.permissions.has(P.ManageRoles)).map(r=>({label:r.name.slice(0,100),value:r.id}));
 const c=container(f.action==='promote'?'⬆️ Promover membro':'⬇️ Rebaixar membro');
 c.addTextDisplayComponents(text('**Etapa 2 — Nova patente**\n**Membro:** <@'+f.target+'>\n**Patente atual:** <@&'+f.old+'>')).addSeparatorComponents(sep());
 if(options.length)c.addActionRowComponents(row(new D.StringSelectMenuBuilder().setCustomId('nh:pickrank').setPlaceholder('Selecionar nova patente').addOptions(options)));
 else c.addTextDisplayComponents(text('⚠️ Nenhuma patente disponível nessa direção ou dentro das permissões do bot.'));
 c.addActionRowComponents(back('moveback'));return c;
}
function confirmView(f){
 const c=container(f.action==='promote'?'⬆️ Confirmar promoção':'⬇️ Confirmar rebaixamento');
 c.addTextDisplayComponents(text('**Etapa 3 — Conferência**\n**Membro:** <@'+f.target+'>\n**Patente anterior:** <@&'+f.old+'>\n**Nova patente:** <@&'+f.next+'>')).addSeparatorComponents(sep());
 c.addTextDisplayComponents(text('Informe o motivo no formulário para confirmar a movimentação.')).addActionRowComponents(row(btn('openreason','Informar motivo',f.action==='promote'?B.Success:B.Danger),btn('rankback','Voltar')));
 return c;
}
function permsView(s){
 const c=container('🛡️ Permissões');
 c.addTextDisplayComponents(text((s.managerRoles||[]).map(id=>'<@&'+id+'>').join(', ')||'Somente administradores.')).addActionRowComponents(row(roleMenu('managers','Selecionar cargos autorizados',25))).addActionRowComponents(row(btn('clearManagers','Somente administradores'),btn('settings','Voltar')));
 return c;
}
function channelsView(s){
 const c=container('📢 Canais de publicação');
 for(const a of ['promote','demote'])c.addTextDisplayComponents(text((a==='promote'?'**Promoções:** ':'**Rebaixamentos:** ')+(s[a+'Channel']?'<#'+s[a+'Channel']+'>':'Não configurado'))).addActionRowComponents(row(channelMenu('channel:'+a)));
 c.addActionRowComponents(back('settings'));return c;
}
// Modal nativo: três campos, sem mensagens intermediárias. A direção é
// validada contra a patente atual no envio, pois o membro é escolhido no modal.
function movementModal(g,s,action){
 const options=rankIds(g,s).map(id=>g.roles.cache.get(id)).filter(r=>r?.editable&&!r.managed&&!r.permissions.has(P.Administrator)&&!r.permissions.has(P.ManageGuild)&&!r.permissions.has(P.ManageRoles)).map(r=>({label:r.name.slice(0,100),value:r.id}));
 ensure(options.length,'Cadastre patentes que o bot possa gerenciar nas configurações.');
 return {custom_id:'nh:movement:'+action,title:action==='promote'?'⬆️ Promover membro':'⬇️ Rebaixar membro',components:[
  {type:18,label:'Membro',description:'Selecione o integrante da organização.',component:{type:5,custom_id:'target',placeholder:'Selecionar integrante',min_values:1,max_values:1,required:true}},
  {type:18,label:'Nova patente',description:'Selecione o cargo de destino cadastrado.',component:{type:3,custom_id:'next',placeholder:'Selecionar patente',min_values:1,max_values:1,required:true,options}},
  {type:18,label:'Motivo da movimentação',component:{type:4,custom_id:'reason',style:2,required:true,min_length:1,max_length:400,placeholder:'Informe o motivo da alteração.'}}
 ]};
}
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
 const channelId=s[flow.action+'Channel'];if(channelId){try{
  const ch=await g.channels.fetch(channelId),promotion=flow.action==='promote',kind=promotion?'promote':'demote';
  ensure(ch?.send,'Canal de publicação indisponível.');
  const c=new D.ContainerBuilder().setAccentColor(promotion?0x37B881:0xE06474);
  gallery(c,promotion?'nero-promocao.png':'nero-rebaixamento.png',promotion?'Promoção Nero':'Rebaixamento Nero');
  c.addTextDisplayComponents(text('## '+(promotion?'⬆️ Promoção hierárquica':'⬇️ Rebaixamento hierárquico')+'\n**Integrante:** <@'+target.id+'>')).addSeparatorComponents(sep());
  c.addTextDisplayComponents(text('### 🎖️ Alteração de patente\n**Anterior:** <@&'+old+'>\n**Nova:** <@&'+next.id+'>')).addSeparatorComponents(sep());
  c.addTextDisplayComponents(text('### 📝 Motivo\n'+safe(reason))).addSeparatorComponents(sep());
  c.addTextDisplayComponents(text('**Responsável:** <@'+actor.id+'>\n**Data:** <t:'+Math.floor(Date.now()/1000)+':f>\n-# Nero Bot • Registro de hierarquia'));
  await ch.send(payload(c,false,[await banner(kind)]));
 }catch(e){return 'Cargo alterado. Não foi possível publicar no canal: '+e.message;}}
 return '✅ Cargo atualizado.';
}
// Impede duas movimentações simultâneas do mesmo integrante.
const movementLocks=new Set(),panelLocks=new Set();
async function changeOnce(i,s,flow,reason){
 const k=i.guildId+':'+flow.target;
 ensure(!movementLocks.has(k),'Já existe uma movimentação em andamento para este membro.');
 movementLocks.add(k);
 try{return await change(i,s,flow,reason);}finally{movementLocks.delete(k);}
}
function isHierarchyPanel(message,botId){
 if(message.author?.id!==botId)return false;
 const ids=[];
 function walk(c){if(c.customId)ids.push(c.customId);for(const child of c.components||[])walk(child);}
 for(const c of message.components||[])walk(c);
 return ['nh:promote','nh:demote','nh:inspect','nh:settings'].every(id=>ids.includes(id));
}
async function publishHierarchy(i,s){
 const ch=i.channel,k=i.guildId+':'+ch.id;
 ensure(!panelLocks.has(k),'O painel já está sendo atualizado.');
 panelLocks.add(k);
 try{
  s.adminPanels??={};
  let msg=s.adminPanels[ch.id]?await ch.messages.fetch(s.adminPanels[ch.id]).catch(()=>null):null;
  if(!msg){
   const recent=await ch.messages.fetch({limit:50}).catch(()=>null);
   msg=recent?.find(m=>isHierarchyPanel(m,i.client.user.id))||null;
  }
  const p=await panel(s);
  if(msg){const edit={...p,attachments:[]};delete edit.flags;await msg.edit(edit);}
  else msg=await ch.send(p);
  s.adminPanels[ch.id]=msg.id;store.save();
  return '✅ Painel publicado ou atualizado.';
 }finally{panelLocks.delete(k);}
}
// Reaplica a imagem individual sem recriar mensagens de outros servidores.
async function refreshAdminPanels(g){const s=state(g);for(const [channelId,messageId] of Object.entries(s.adminPanels||{})){const ch=await g.channels.fetch(channelId).catch(e=>{guard.clearOnError(g,'channel',channelId,e);return null;});if(!ch?.isTextBased())continue;const msg=await ch.messages.fetch(messageId).catch(e=>{guard.clearOnError(g,'message',messageId,e,channelId);return null;});if(!msg||msg.author?.id!==g.client.user.id)continue;const p=await panel(s),edit={...p,attachments:[]};delete edit.flags;await msg.edit(edit);}return true;}
async function handle(i){
 if(await discipline.handle(i))return true;
 const command=i.isChatInputCommand()&&commands.some(c=>c.name===i.commandName);
 const comp=typeof i.customId==='string'&&i.customId.startsWith('nh:');
 if(!command&&!comp)return false;
 const g=i.guild,s=state(g);
 try{
 if(command){ensure(admin(i),'Somente administradores.');await i.deferReply({flags:E});if(i.commandName==='painelhierarquia'){await reply(i,await publishHierarchy(i,s));}else{ensure(s.roles.length,'Cadastre os cargos em /painelhierarquia.');await refresh(g,true,i.channel);await reply(i,'✅ Efetivo publicado e sincronizado.');}return true;}
 const action=i.customId.slice(3);
 const publicActions=['menu','promote','demote','inspect','preview','pickuser','pickrank','reason','moveback','rankback','openreason','movement:promote','movement:demote'];
 ensure(admin(i)||(publicActions.includes(action)&&permitted(i,s)),'Somente administradores ou responsáveis autorizados.');
 if(action==='menu'){sessions.delete(key(i));await notice(i,'Sessão encerrada','Use o painel original para iniciar outra ação.');}
 else if(action==='settings')await show(i,settings(s,g));
 else if(action==='roles')await show(i,roleSettings(s,g));
 else if(action==='add'){
  const ids=i.values.filter(id=>id!==g.id&&g.roles.cache.has(id)&&!g.roles.cache.get(id).managed);
  ensure(new Set([...s.roles,...ids]).size<=25,'Limite de 25 cargos cadastrados.');
  s.roles=[...new Set([...s.roles,...ids])];store.save();schedule(g);await show(i,roleSettings(s,g));
 }else if(action==='rankselect'){
  const id=i.values[0],n=s.roles.indexOf(id),c=container('🎖️ Organizar cargo');ensure(n>=0,'Cargo não cadastrado.');c.addTextDisplayComponents(text('**Cargo:** <@&'+id+'>\n**Posição:** '+(n+1)+' de '+s.roles.length+'\n-# Subir e descer alteram a ordem personalizada.')).addSeparatorComponents(sep()).addActionRowComponents(row(btn('up:'+id,'Subir',B.Primary,n===0),btn('down:'+id,'Descer',B.Primary,n===s.roles.length-1))).addActionRowComponents(row(btn('remove:'+id,'Remover',B.Danger),btn('roles','Voltar')));await show(i,c);
 }else if(/^(up|down|remove):/.test(action)){
  const [a,id]=action.split(':'),n=s.roles.indexOf(id);ensure(n>=0,'Cargo não cadastrado.');
  if(a==='remove')s.roles.splice(n,1);else{const j=n+(a==='up'?-1:1);if(j>=0&&j<s.roles.length)[s.roles[n],s.roles[j]]=[s.roles[j],s.roles[n]];s.order='manual';}
  store.save();schedule(g);await show(i,roleSettings(s,g));
 }else if(action==='appearance')await show(i,appearance(s));
 else if(['title','banner','empty','count','order'].includes(action)){
  if(action==='title')s.titleStyle=s.titleStyle==='normal'?'upper':'normal';if(action==='banner')s.banner=!s.banner;if(action==='empty')s.showEmpty=!s.showEmpty;if(action==='count')s.count=!s.count;if(action==='order')s.order=s.order==='discord'?'manual':'discord';store.save();schedule(g);await show(i,appearance(s));
 }else if(action==='permissions')await show(i,permsView(s));
 else if(action==='managers'||action==='clearManagers'){s.managerRoles=action==='managers'?i.values.filter(id=>id!==g.id):[];store.save();await show(i,permsView(s));}
 else if(action==='channels')await show(i,channelsView(s));
 else if(action.startsWith('channel:')){const type=action.split(':')[1];ensure(['promote','demote'].includes(type),'Canal inválido.');s[type+'Channel']=i.values[0];store.save();await show(i,channelsView(s));}
 else if(action==='diagnose'){const c=container('Diagnóstico');c.addTextDisplayComponents(text(diagnostics(g,s))).addActionRowComponents(back('settings'));await show(i,c);}
 else if(action==='preview'){await waitView(i);const data=await roster(g,s),parts=v2Pages(data,s),c=rosterContainer(s,parts[0],data.total,0,parts.length);await show(i,c);}
 else if(action==='promote'||action==='demote'){if(await guard.warn(i,'Hierarquia',[guard.guildPerms('ManageRoles'),...(s.roles.length<2?[guard.role(null,'Ao menos dois cargos hierárquicos')]:[])]))return true;await i.showModal(movementModal(g,s,action));}
 else if(action==='movement:promote'||action==='movement:demote'){
  ensure(i.isModalSubmit(),'Interação inválida.');if(await guard.warn(i,'Hierarquia',[guard.guildPerms('ManageRoles')]))return true;const kind=action.split(':')[1];
  const target=i.fields.getSelectedUsers('target',true).first()?.id,next=i.fields.getStringSelectValues('next')[0],reason=i.fields.getTextInputValue('reason').trim();
  ensure(target&&next&&reason,'Preencha todos os campos.');
  await waitView(i);const member=await g.members.fetch(target),old=rankIds(g,s).find(id=>member.roles.cache.has(id));
  ensure(old,'O integrante não possui patente cadastrada.');
  ensure(directionAllowed(rankIds(g,s),old,next,kind),kind==='promote'?'Selecione uma patente superior à atual.':'Selecione uma patente inferior à atual.');
  const result=await changeOnce(i,s,{action:kind,target,old,next},reason);sessions.delete(key(i));await notice(i,'Movimentação concluída',result);
 }else if(action==='inspect'){
  setSession(i,{action});await show(i,memberView(session(i)));
  if(!privateV2(i)){const msg=await i.fetchReply();const f=sessions.get(key(i));if(f&&!f.messageId)f.messageId=msg.id;}
 }else if(action==='moveback'){const f=session(i);delete f.target;delete f.old;delete f.next;await show(i,memberView(f));}
 else if(action==='pickuser'){
  const f=session(i);await waitView(i);f.target=i.values[0];delete f.next;
  const m=await g.members.fetch(f.target);const ids=rankIds(g,s);f.old=ids.find(id=>m.roles.cache.has(id));
  if(f.action==='inspect'){const hist=(s.history||[]).filter(h=>h.target===m.id).slice(-5).reverse().map(h=>'<@&'+h.from+'> → <@&'+h.to+'> • <t:'+Math.floor(h.at/1000)+':d>').join('\n');await notice(i,'Ficha funcional','**Membro:** <@'+m.id+'>\n**Cargo:** '+(f.old?'<@&'+f.old+'>':'Não cadastrado')+'\n**Histórico:**\n'+(hist||'Sem movimentações.'),'moveback');}
  else{ensure(f.old,'O membro não possui patente cadastrada.');await show(i,destinationView(g,s,f,i));}
 }else if(action==='rankback'){const f=session(i);ensure(f.old,'Selecione o membro novamente.');delete f.next;await show(i,destinationView(g,s,f,i));}
 else if(action==='pickrank'){const f=session(i);const next=i.values[0];ensure(directionAllowed(rankIds(g,s),f.old,next,f.action),'Patente inválida.');f.next=next;await show(i,confirmView(f));}
 else if(action==='openreason'){
  const f=session(i);ensure(f.next,'Selecione a patente primeiro.');
  const input=new D.TextInputBuilder().setCustomId('reason').setLabel('Motivo da alteração').setStyle(D.TextInputStyle.Paragraph).setRequired(true).setMaxLength(400);
  await i.showModal(new D.ModalBuilder().setCustomId('nh:reason').setTitle(f.action==='promote'?'Confirmar promoção':'Confirmar rebaixamento').addComponents(row(input)));
 }else if(action==='reason'){
  const f=session(i);const reason=i.fields.getTextInputValue('reason').trim();ensure(reason,'Informe o motivo.');
  await waitView(i);const result=await changeOnce(i,s,f,reason);sessions.delete(key(i));await notice(i,'Movimentação concluída',result);
 }
 else throw Error('Opção indisponível.');
 }catch(e){guard.observeError(g,e);console.warn('Hierarquia:',e.message);try{await interactionError(i,e);}catch(err){console.warn('Resposta de hierarquia:',err.message);}}
 return true;
}
function install(client){
 discipline.install(client);
 client.on(D.Events.GuildMemberAdd,m=>schedule(m.guild));client.on(D.Events.GuildMemberRemove,m=>schedule(m.guild));
 client.on(D.Events.GuildMemberUpdate,(a,b)=>{if(a.roles.cache.size!==b.roles.cache.size||a.roles.cache.some(r=>!b.roles.cache.has(r.id))||a.displayName!==b.displayName)schedule(b.guild);});
 for(const event of [D.Events.GuildRoleUpdate,D.Events.GuildRoleDelete])client.on(event,(a,b)=>schedule((b||a).guild));
 ready.register(client,()=>{for(const g of require('./panel-rollout').orderedGuilds(client))schedule(g);});
 const timer=setInterval(()=>{for(const g of client.guilds.cache.values())if(state(g).publication)schedule(g);for(const [k,v] of sessions)if(Date.now()-v.time>600000)sessions.delete(k);},300000);timer.unref?.();
}
module.exports={panel,commands,handle,refreshAdminPanels,install,refresh};
