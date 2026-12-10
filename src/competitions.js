'use strict';
const memberCache=require('./member-cache');
const ready=require('./ready');
const D=require('discord.js'),store=require('./store'),sharp=require('sharp'),{randomUUID}=require('node:crypto');
const fs=require('node:fs'),path=require('node:path');
const P=D.PermissionFlagsBits,B=D.ButtonStyle,E=D.MessageFlags.Ephemeral,V=D.MessageFlags.IsComponentsV2;
const commands=[['painelcompeticao','Gerenciar competições do servidor'],['ranking','Publicar a classificação da competição neste canal'],['republicaraviso','Verificar ou recuperar o aviso oficial da competição ativa']].map(([name,description])=>new D.SlashCommandBuilder().setName(name).setDescription(description).setDefaultMemberPermissions(P.Administrator));
const safe=v=>String(v??'').replaceAll('@','@\u200b').replace(/[\\*_~|#]/g,'\\$&');
const td=s=>new D.TextDisplayBuilder().setContent(s);
const sep=()=>new D.SeparatorBuilder().setDivider(true).setSpacing(D.SeparatorSpacingSize.Small);
const row=(...c)=>new D.ActionRowBuilder().addComponents(...c);
const b=(key,label,emoji,style=B.Secondary)=>new D.ButtonBuilder().setCustomId('nc:'+key).setLabel(label).setEmoji(emoji).setStyle(style);
const box=()=>new D.ContainerBuilder().setAccentColor(0x8b5cf6);
const payload=(c,privatePanel=false,files=[])=>({components:[c],flags:V|(privatePanel?E:0),files,allowedMentions:{parse:[]}});
const time=t=>'<t:'+Math.floor(t/1000)+':f>';
const state=guildId=>{const g=store.get(guildId);g.competitions??={settings:{},events:{},activeId:null};return g.competitions;};
const current=s=>s.events[s.activeId]||null;
const locks=new Set(),sessions=new Map(),bannerCache=new Map();
const admin=i=>Boolean(i.memberPermissions?.has(P.Administrator));
const allowed=(i,s)=>admin(i)||(s.settings.roleIds||[]).some(id=>i.member?.roles?.cache?.has(id)||Array.isArray(i.member?.roles)&&i.member.roles.includes(id));
const needAdmin=i=>{if(!admin(i))throw Error('Somente administradores podem alterar esta configuração.');};
function active(s){const c=current(s);if(!c||c.status!=='active'||Date.now()>=c.endAt)throw Error('Não há competição ativa dentro do prazo.');return c;}
function sorted(c){return Object.entries(c.points||{}).filter(([,v])=>Number.isSafeInteger(v)&&v>=0).map(([id,points])=>({id,points})).sort((a,b)=>b.points-a.points||((a.id.length-b.id.length)||a.id.localeCompare(b.id)));}
const roleMentions=ids=>(ids||[]).map(id=>'<@&'+id+'>').join(' • ');
function eligibleRoles(c,m){return (c.participantRoleIds||[]).filter(id=>m.roles.cache.has(id));}
async function validateRoles(g,ids){const unique=[...new Set(ids)];if(!unique.length||unique.length>25||unique.includes(g.id)||unique.some(id=>!/^\d{17,20}$/.test(id)))throw Error('Selecione de 1 a 25 cargos válidos, sem @everyone.');const roles=await g.roles.fetch();if(unique.some(id=>!roles.has(id)))throw Error('Um dos cargos não existe neste servidor.');return unique;}
function memberName(m){return String(m?.displayName||m?.user?.globalName||m?.user?.username||'').replace(/\s+/g,' ').trim().slice(0,64);}
function rankingName(g,c,id){return memberName(g.members?.cache?.get(id))||c.participantNames?.[id]||'Participante · '+id.slice(-8);}
function rankingRoles(g,ids){return (ids||[]).slice(0,3).map(id=>{const name=g.roles?.cache?.get(id)?.name;return name?safe(name.replace(/\s+/g,' ').slice(0,45)):'<@&'+id+'>';}).join(' • ')+((ids||[]).length>3?' +'+(ids.length-3):'');}
async function seedParticipants(g,c){c.participantRoleIds=await validateRoles(g,c.participantRoleIds||[]);const cache=g.members.cache;const members=Number.isSafeInteger(g.memberCount)&&cache?.size===g.memberCount?cache:await memberCache.all(g).catch(e=>{console.warn('[Nero participantes]',e.message);throw Error('Não foi possível carregar os membros do servidor. Confira a intent Server Members no Discord e tente novamente em instantes.');});const points={},participantRoles={},participantNames={};for(const m of members.values()){if(m.user.bot)continue;const ids=eligibleRoles(c,m);if(ids.length){points[m.id]=0;participantRoles[m.id]=ids;const name=memberName(m);if(name)participantNames[m.id]=name;}}c.points=points;c.participantRoles=participantRoles;c.participantNames=participantNames;}
async function hydrateRankingNames(g,c){c.participantNames??={};const missing=[];let changed=false;for(const id of Object.keys(c.points||{})){const name=memberName(g.members?.cache?.get(id));if(name&&c.participantNames[id]!==name){c.participantNames[id]=name;changed=true;}else if(!name&&!c.participantNames[id])missing.push(id);}
 for(let n=0;n<Math.min(missing.length,60);n+=5)await Promise.all(missing.slice(n,Math.min(n+5,60)).map(async id=>{try{const m=await g.members.fetch({user:id,cache:true}),name=memberName(m);if(name){c.participantNames[id]=name;changed=true;}}catch(e){console.warn('[Nero ranking nome]',e.message);}}));if(changed)store.save();
}
function deadline(days,hhmm,now=Date.now()){
 if(!Number.isInteger(days)||days<1||days>365||!/^([01]\d|2[0-3]):[0-5]\d$/.test(hhmm))throw Error('Use 1 a 365 dias e horário HH:MM.');
 const local=new Date(now-10800000),[h,m]=hhmm.split(':').map(Number);
 const end=Date.UTC(local.getUTCFullYear(),local.getUTCMonth(),local.getUTCDate()+days-1,h+3,m);
 if(end<=now)throw Error('O encerramento precisa estar no futuro.');return end;
}
function url(v){if(!v)return null;const u=new URL(v);if(u.protocol!=='https:'||u.username||u.password)throw Error('Informe um link HTTPS válido.');return u.href;}
function labelField(label,component,description){return {type:D.ComponentType.Label,label,component,...(description?{description}:{})};}
function textField(key,label,max,initial='',optional=false,paragraph=false){return labelField(label,{type:D.ComponentType.TextInput,custom_id:key,style:paragraph?D.TextInputStyle.Paragraph:D.TextInputStyle.Short,max_length:max,required:!optional,...(initial?{value:String(initial)}:{})});}
function modal(id,title,fields){return {custom_id:'nc:'+id,title,components:fields.map(f=>textField(...f))};}
function imagesModal(c){return {custom_id:'nc:saveimages:'+c.id,title:'Imagens e premiações',components:[
 labelField('Imagem da competição',{type:D.ComponentType.FileUpload,custom_id:'image',min_values:0,max_values:1,required:false},'Opcional. Aparece no final do anúncio. JPG, PNG ou WebP, até 8 MB.'),
 textField('prizes','Prêmios (1º, 2º, 3º; uma linha cada)',600,c.prizes||'',true,true),
 ...(c.image?[textField('remove','Remover imagem atual? Digite SIM',3,'',true)]:[])
 ]};}
const imageDir=()=>path.join(path.dirname(store.paths.file),'competition-images');
const imageLimit=8*1024*1024;
async function receiveImage(i,key){
 const uploaded=i.fields.getUploadedFiles(key,false);if(!uploaded?.size)return null;
 if(uploaded.size!==1)throw Error('Selecione apenas uma imagem.');const a=uploaded.first();if(!a)throw Error('Anexo não recebido. Selecione a imagem novamente.');
 if(!Number.isInteger(a.size)||a.size<1||a.size>imageLimit)throw Error('Envie uma imagem de até 8 MB.');
 const u=new URL(a.url);if(u.protocol!=='https:'||!['cdn.discordapp.com','media.discordapp.net'].includes(u.hostname)||!/^\/(?:ephemeral-)?attachments\//.test(u.pathname))throw Error('Anexo inválido.');
 let res;try{res=await fetch(u,{signal:AbortSignal.timeout(15000),redirect:'error'});}catch(e){console.warn('[Nero download imagem]',e.message);throw Error('Não foi possível baixar o anexo do Discord. Selecione a imagem novamente.');}if(!res.ok||!res.body)throw Error('Não foi possível receber a imagem. Selecione o arquivo novamente.');
 let size=0;const chunks=[];for await(const chunk of res.body){size+=chunk.length;if(size>imageLimit)throw Error('Imagem acima de 8 MB.');chunks.push(Buffer.from(chunk));}
 const input=Buffer.concat(chunks),im=sharp(input,{limitInputPixels:20000000});const meta=await im.metadata();
 if(!['jpeg','png','webp'].includes(meta.format))throw Error('Use JPG, PNG ou WebP.');
 const bytes=await im.rotate().resize({width:1600,height:1600,fit:'inside',withoutEnlargement:true}).webp({quality:88}).toBuffer();
 const name=randomUUID()+'.webp';await fs.promises.mkdir(imageDir(),{recursive:true});await fs.promises.writeFile(path.join(imageDir(),name),bytes,{mode:0o600,flag:'wx'});return {file:name};
}
function eventMedia(o,value,files){
 if(typeof value==='string'){media(o,value);return;}
 if(!value?.file||!(/^[0-9a-f-]{36}\.webp$/i.test(value.file)))return;
 const p=path.join(imageDir(),value.file);if(!fs.existsSync(p))throw Error('A imagem salva não está disponível. Envie o arquivo novamente antes de publicar.');
 const bytes=fs.readFileSync(p);if(!bytes.length)throw Error('A imagem está vazia. Envie novamente.');files.push(new D.AttachmentBuilder(bytes,{name:value.file}));media(o,'attachment://'+value.file);
}
const fmt=n=>Number(n).toLocaleString('pt-BR');
const field=(i,k)=>i.fields.getTextInputValue(k).trim();
function media(c,u){if(u)c.addMediaGalleryComponents(new D.MediaGalleryBuilder().addItems(new D.MediaGalleryItemBuilder().setURL(u)));}
function intro(c,g,title,body){const t=td('## '+title+'\n-# '+safe(g.name)+'\n'+body),icon=g.iconURL({extension:'png',size:128});if(icon)c.addSectionComponents(new D.SectionBuilder().addTextDisplayComponents(t).setThumbnailAccessory(new D.ThumbnailBuilder().setURL(icon)));else c.addTextDisplayComponents(t);}
let bannerFonts;
function loadBannerFonts(){
 if(bannerFonts)return bannerFonts;
 const opentype=require('opentype.js'),root=path.dirname(require.resolve('@fontsource/noto-sans/400.css'));
 const read=(weight,subset)=>{const buf=fs.readFileSync(path.join(root,'files','noto-sans-'+subset+'-'+weight+'-normal.woff'));return opentype.parse(buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.byteLength));};
 bannerFonts={400:['latin','latin-ext','cyrillic','greek'].map(s=>read(400,s)),700:['latin','latin-ext','cyrillic','greek'].map(s=>read(700,s))};return bannerFonts;
}
function bannerOutline(value,x,y,size,weight,fill,maxWidth){
 const fonts=loadBannerFonts()[weight],chars=Array.from(String(value??'').normalize('NFC').replace(/[\u0000-\u001f\u007f\p{Extended_Pictographic}\uFE0F\u200D]/gu,'').replace(/\s+/g,' ').trim());
 const glyphs=chars.map(ch=>{const font=fonts.find(f=>f.charToGlyphIndex(ch)!==0);return font?{font,g:font.charToGlyph(ch)}:null;}).filter(Boolean);
 const advance=(v,s)=>v.g.advanceWidth/v.font.unitsPerEm*s,width=s=>glyphs.reduce((sum,v)=>sum+advance(v,s),0);
 if(width(size)>maxWidth)size=Math.floor(size*maxWidth/width(size));
 const paths=[];for(const v of glyphs){const d=v.g.getPath(x,y,size).toPathData(2);if(d)paths.push('<path fill="'+fill+'" d="'+d+'"/>');x+=advance(v,size);}return paths.join('');
}
function competitionBannerSvg(name,rgb=[126,82,202]){
 const hex='#'+rgb.map(v=>Math.max(0,Math.min(255,Math.round(v))).toString(16).padStart(2,'0')).join('');
 const label=Array.from(String(name||'Servidor')).slice(0,55).join('');
 const lettering=bannerOutline('NERO BOT  /  SISTEMA DE EVENTOS',244,72,23,700,'#eac26d',555)+bannerOutline('CENTRAL DE',240,137,48,700,'#ffffff',555)+bannerOutline('COMPETIÇÕES',240,196,48,700,'#ffffff',555)+bannerOutline(label,244,252,25,400,'#e5e7eb',555);
 return '<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="300" viewBox="0 0 1000 300"><defs><linearGradient id="g"><stop stop-color="#14121f"/><stop offset="1" stop-color="'+hex+'"/></linearGradient><radialGradient id="glow"><stop stop-color="'+hex+'" stop-opacity=".8"/><stop offset="1" stop-color="'+hex+'" stop-opacity="0"/></radialGradient></defs><rect width="1000" height="300" rx="24" fill="#11101a"/><rect width="1000" height="300" rx="24" fill="url(#g)" opacity=".7"/><ellipse cx="140" cy="140" rx="240" ry="145" fill="url(#glow)"/><rect x="12" y="12" width="976" height="276" rx="19" fill="none" stroke="#eac26d" stroke-opacity=".35" stroke-width="2"/><path d="M26 35H210 M26 265H210 M816 35H974 M816 265H974" stroke="#eac26d" stroke-width="3" opacity=".55"/><circle cx="125" cy="150" r="91" fill="#15121e" stroke="#eac26d" stroke-width="3"/><path d="M853 87h64v44c0 38-64 38-64 0z M853 99h-22v18c0 22 22 25 22 25 M917 99h22v18c0 22-22 25-22 25 M885 159v35m-26 12h52" fill="none" stroke="#eac26d" stroke-width="8" stroke-linecap="round"/><path d="M244 213H789" stroke="#eac26d" stroke-width="2" opacity=".55"/>'+lettering+'</svg>';
}
async function banner(g){
 const icon=g.iconURL({extension:'png',size:256}),key='outline-v2:'+g.id+':'+g.icon+':'+g.name;
 if(bannerCache.has(key))return bannerCache.get(key);
 let rgb=[126,82,202],avatar=null;
 if(icon)try{
  const res=await fetch(icon,{signal:AbortSignal.timeout(4000)});if(res.ok){
   const bytes=Buffer.from(await res.arrayBuffer());if(bytes.length>2_000_000)throw Error('Avatar muito grande.');
   const stats=await sharp(bytes).stats(),dominant=stats.dominant;
   rgb=[dominant.r,dominant.g,dominant.b];
   // Evita que avatares predominantemente pretos deixem a arte toda escura.
   const {data,info}=await sharp(bytes).resize(32,32,{fit:'cover'}).removeAlpha().raw().toBuffer({resolveWithObject:true});
   let colors=[0,0,0],weight=0;
   for(let i=0;i<data.length;i+=info.channels){const p=[data[i],data[i+1],data[i+2]],hi=Math.max(...p),lo=Math.min(...p),w=hi-lo;if(hi>65&&w>35){for(let k=0;k<3;k++)colors[k]+=p[k]*w;weight+=w;}}
   if(weight)rgb=colors.map(n=>Math.round(n/weight));else if(Math.max(...rgb)<75)rgb=[90,77,130];
   const circle=Buffer.from('<svg width="166" height="166"><circle cx="83" cy="83" r="83" fill="white"/></svg>');
   avatar=await sharp(bytes).resize(166,166,{fit:'cover'}).ensureAlpha().composite([{input:circle,blend:'dest-in'}]).png().toBuffer();
  }
 }catch(e){console.warn('[Nero banner]',e.message);}
 const svg=Buffer.from(competitionBannerSvg(g.name,rgb));
 const out=await sharp(svg).composite(avatar?[{input:avatar,top:67,left:42}]:[]).png().toBuffer();
 if(bannerCache.size>=40)bannerCache.delete(bannerCache.keys().next().value);bannerCache.set(key,out);return out;
}
async function panel(g,s){
 const c=box(),files=[],a=current(s);
 if(s.settings.banner)eventMedia(c,s.settings.banner,files);
 else try{const data=await banner(g);files.push(new D.AttachmentBuilder(data,{name:'nero-competicoes.png'}));media(c,'attachment://nero-competicoes.png');}catch(e){console.warn('[Nero banner]',e.message);}
 intro(c,g,'🏆 CENTRAL DE COMPETIÇÕES',a&&a.status==='active'?'**Competição:** '+safe(a.name)+'\n**Encerramento:** '+time(a.endAt)+'\n**Participantes:** '+sorted(a).length+' • **Pontuados:** '+sorted(a).filter(x=>x.points>0).length:'Nenhuma competição em andamento.');
 c.addSeparatorComponents(sep()).addActionRowComponents(row(b('create','Criar competição','🏆',B.Success).setDisabled(Boolean(a&&['active','draft'].includes(a.status))),b('points','Adicionar pontos','🎯',B.Primary).setDisabled(!(a&&a.status==='active'))));
 c.addSeparatorComponents(sep()).addActionRowComponents(row(b('cancel:'+(a?.id||'none'),'Cancelar competição','✖️',B.Danger).setDisabled(!(a&&a.status==='active')),b('settings','Configurações','⚙️')));
 if(a?.status==='active'){
  c.addSeparatorComponents(sep()).addTextDisplayComponents(td('📢 **Canal de publicação:** '+(a.announcementChannel?'<#'+a.announcementChannel+'>':'Não registrado')+'\n**Anúncio:** '+(a.announcementMessage?'Registrado no banco (verifique abaixo)':'Não registrado')+'\n**Ranking:** '+(a.rankMessage?'Publicado em <#'+a.rankChannel+'>':'Aguardando /ranking')));
  const actions=[b('repairpost:'+a.id,'Verificar / republicar aviso','📢',B.Primary)];
  if(a.announcementChannel&&a.announcementMessage)actions.push(new D.ButtonBuilder().setStyle(B.Link).setLabel('Abrir aviso').setURL('https://discord.com/channels/'+g.id+'/'+a.announcementChannel+'/'+a.announcementMessage));
  c.addActionRowComponents(row(...actions));
 }
 if(a?.status==='draft')c.addActionRowComponents(row(b('draft','Continuar rascunho','📝',B.Primary)));
 return payload(c,true,files);
}
const styledTitle=value=>Array.from(String(value??'').normalize('NFC').toLocaleUpperCase('pt-BR')).map(ch=>ch>='A'&&ch<='Z'?String.fromCodePoint(0x1d400+ch.charCodeAt(0)-65):ch>='0'&&ch<='9'?String.fromCodePoint(0x1d7ce+ch.charCodeAt(0)-48):ch).join('');
const header=(emoji,name)=>emoji+'・'+safe(styledTitle(name));
const eventName=c=>String(c.name||'Competição').replace(/^(?:🏆\s*)+/u,'');
const rule='━━━━━━━━━━━━━━━━━━';
function publicText(g,c){
 return ['@everyone',header('🏆',eventName(c)),'-# 📢 COMUNICADO OFICIAL • '+safe(g.name),rule,
 header('📢','Sobre o evento'),safe(c.description),
 header('📋','Critérios'),safe(c.criteria),
 header('👥','Participantes'),'**Cargos elegíveis:** '+(roleMentions(c.participantRoleIds)||'Não definidos')+'\nParticipação sem inscrição.',
 header('🎁','Premiações'),safe(c.prizes||'A definir'),
 header('📅','Período'),'**Duração:** '+c.days+(c.days===1?' dia':' dias')+'\n**Encerramento:** '+time(c.endAt),
 '-# Empates têm a mesma posição; nas premiações, menor ID do Discord como desempate.',rule,'🏆 **Boa sorte a todos!**\n-# Nero Bot • Sistema de Competições',...(typeof c.image==='string'?[c.image]:[])].join('\n\n');
}
function normalPayload(content,files=[]){if(content.length>2000)throw Error('O anúncio ultrapassa o limite de 2.000 caracteres do Discord. Reduza a descrição, os critérios ou os prêmios.');return {content,files,allowedMentions:{parse:[]}};}
function publicAnnouncement(g,c){
 const files=[];if(c.image&&typeof c.image!=='string')eventMedia(box(),c.image,files);
 return normalPayload(publicText(g,c),files);
}
function announcementEdit(g,c,m){return {...(m.flags?.has(V)?announcement(g,c,false,true):publicAnnouncement(g,c)),attachments:[]};}
function resultText(g,c){
 const places=sorted(c).filter(x=>x.points>0).slice(0,3),prizes=(c.prizes||'').split('\n');
 const results=places.map((x,n)=>['🥇 **1º lugar — Campeão**','🥈 **2º lugar — Vice-campeão**','🥉 **3º lugar — Terceiro colocado**'][n]+'\n<@'+x.id+'> — **'+fmt(x.points)+' pts**'+(prizes[n]?'\n🎁 '+safe(prizes[n]):''));
 return ['@everyone',header('🏆','Resultado oficial'),'-# '+safe(g.name),'**'+safe(eventName(c))+'**\nA competição foi encerrada. Parabéns a todos os participantes!',rule,header('🏅','Classificação final'),...(results.length?results:['Nenhum integrante pontuado.']),rule,'👥 **Integrantes pontuados:** '+sorted(c).filter(x=>x.points>0).length+'\n📅 **Duração:** '+c.days+(c.days===1?' dia':' dias'),'-# Empate nas premiações: menor ID do Discord.\n-# Nero Bot • Resultado '+c.id].join('\n\n');
}
function announcement(g,c,preview=false,legacy=false){
 if(!preview&&!legacy)return publicAnnouncement(g,c);
 const o=box(),files=[],name=eventName(c);
 if(preview){o.addTextDisplayComponents(td('### 📢 PRÉVIA DA PUBLICAÇÃO\n'+publicText(g,c).replace(/\n\nhttps:\/\/[^\n]+$/,'')));}else{
 intro(o,g,'🏆 '+safe(name),'📢 Competição oficial');
 o.addSeparatorComponents(sep()).addTextDisplayComponents(td('### 📝 Sobre a competição\n'+safe(c.description)));
 o.addSeparatorComponents(sep()).addTextDisplayComponents(td('### 📋 Critérios de avaliação\n'+safe(c.criteria)));
 o.addSeparatorComponents(sep()).addTextDisplayComponents(td('### 📅 Período\n**Duração:** '+c.days+(c.days===1?' dia':' dias')+'\n**Encerramento:** '+time(c.endAt)+'\n**Participação:** sem inscrição\n**Cargos elegíveis:** '+(roleMentions(c.participantRoleIds)||'Não definidos')+'\n-# Empates têm a mesma posição no ranking; premiações usam o menor ID como desempate.'));
 o.addSeparatorComponents(sep()).addTextDisplayComponents(td('### 🎁 Premiações\n'+(c.prizes?safe(c.prizes):'A definir')));
 }
 if(preview){
  const count=publicText(g,c).length,tooLong=count>2000;
  o.addSeparatorComponents(sep()).addTextDisplayComponents(td((tooLong?'⚠️ O anúncio excede 2.000 caracteres. Reduza os textos antes de publicar.\n':'')+'### ⚙️ Preparar publicação\n**Caracteres:** '+count+'/2000\n**Imagem do anúncio:** '+(c.image?'✅ Configurada':'Não enviada')+'\n-# Selecione os cargos abaixo. As imagens e os prêmios são configurados no formulário.'));
  const roles=new D.RoleSelectMenuBuilder().setCustomId('nc:participants:'+c.id).setPlaceholder('Selecionar cargos participantes').setMinValues(1).setMaxValues(25);if(c.participantRoleIds?.length)roles.setDefaultRoles(...c.participantRoleIds);o.addActionRowComponents(row(roles));
  o.addActionRowComponents(row(b('edit','Editar dados','✏️'),b('images:'+c.id,'Imagens e prêmios','🖼️'),b('roleids:'+c.id,'IDs dos cargos','🔎')));
  o.addActionRowComponents(row(b('publish:'+c.id,'Publicar competição','✅',B.Success).setDisabled(!c.participantRoleIds?.length||tooLong),b('discard:'+c.id,'Descartar','🗑️',B.Danger),b('home','Voltar','↩️')));
 }
 o.addTextDisplayComponents(td('-# Nero Bot • Central de Competições'));
 eventMedia(o,c.image,files);
 return payload(o,preview,files);
}
function ranking(g,c,page=0,privatePanel=false){
 const all=sorted(c),positive=all.filter(x=>x.points>0),zeros=all.filter(x=>x.points===0).sort((a,b)=>rankingName(g,c,a.id).localeCompare(rankingName(g,c,b.id),'pt-BR')||a.id.localeCompare(b.id)),ordered=[...positive,...zeros],size=8,pages=Math.max(1,Math.ceil(ordered.length/size));
 page=Math.max(0,Math.min(pages-1,page));const o=box();
 const title=String(c.name||'Competição').replace(/^(?:🏆\s*)+/u,'');
 if(g.bannerURL())media(o,g.bannerURL({extension:'png',size:1024}));
 intro(o,g,'🏆 CLASSIFICAÇÃO GERAL','');
 o.addTextDisplayComponents(td('**'+safe(title)+'**\n'+(c.status==='closed'?'🔒 Competição encerrada':'🟢 Competição em andamento')));
 o.addSeparatorComponents(sep()).addTextDisplayComponents(td('**👥 Participantes:** '+all.length+' • **Pontuados:** '+positive.length+'\n**🎯 Total de pontos:** '+fmt(all.reduce((n,x)=>n+x.points,0))+'\n**📅 Encerramento:** '+time(c.endAt)));
 if(!positive.length)o.addSeparatorComponents(sep()).addTextDisplayComponents(td('Nenhuma pontuação registrada. O pódio será definido quando os primeiros pontos forem aplicados.'));
 const entries=ordered.slice(page*size,(page+1)*size);let group=null;
 for(const x of entries){
  const next=x.points>0?'classificados':'aguardando';
  if(next!==group){group=next;o.addSeparatorComponents(sep()).addTextDisplayComponents(td(next==='classificados'?'### 🏅 CLASSIFICADOS':'### ⏳ AINDA SEM PONTOS'));}
  const pos=x.points>0?positive.findIndex(y=>y.points===x.points)+1:0;
  const marker=pos?(['🥇','🥈','🥉'][pos-1]||pos+'º'):'•';
  const label=pos&&pos<=3?marker+' '+pos+'º lugar':marker;
  const roles=rankingRoles(g,c.participantRoles?.[x.id]);
  o.addTextDisplayComponents(td('**'+label+' — <@'+x.id+'>**\n**'+fmt(x.points)+' pts**\n-# '+safe(rankingName(g,c,x.id))+(roles?' • '+roles:'')));
 }
 if(!entries.length)o.addTextDisplayComponents(td('Nenhum participante elegível.'));
 if(pages>1)o.addSeparatorComponents(sep()).addActionRowComponents(row(b('page:'+c.id+':'+Math.max(0,page-1),'Anterior','⬅️').setDisabled(page===0),b('page:'+c.id+':'+Math.min(pages-1,page+1),'Próxima','➡️').setDisabled(page===pages-1)));
 o.addTextDisplayComponents(td('-# Nero Bot • Página '+(page+1)+'/'+pages+' • Atualização automática'));
 return payload(o,privatePanel);
}
function winners(g,c,channel){const post=normalPayload(resultText(g,c));if(channel?.permissionsFor(g.members?.me||g.client?.user)?.has(P.MentionEveryone))post.allowedMentions={parse:['everyone']};return post;}
function channelMenu(key,label,val){const m=new D.ChannelSelectMenuBuilder().setCustomId('nc:'+key).setPlaceholder(label).setMinValues(0).setMaxValues(1).addChannelTypes(D.ChannelType.GuildText);if(val)m.setDefaultChannels(val);return m;}
function settings(g,s){
 const x=s.settings,o=box();intro(o,g,'⚙️ CONFIGURAÇÕES','Selecione os canais e cargos autorizados.');
 for(const [k,name,emoji] of [['announce','Anúncio','📢'],['logs','Registros privados','📋'],['winners','Vencedores','🥇']]){
 o.addSeparatorComponents(sep()).addTextDisplayComponents(td(emoji+' **'+name+'**: '+(x[k]?'<#'+x[k]+'>':'Não definido'))).addActionRowComponents(row(channelMenu('channel:'+k,'Selecionar canal',x[k])));}
 const roles=new D.RoleSelectMenuBuilder().setCustomId('nc:roles').setPlaceholder('Cargos que podem aplicar pontos').setMinValues(0).setMaxValues(10);if(x.roleIds?.length)roles.setDefaultRoles(...x.roleIds);
 o.addSeparatorComponents(sep()).addTextDisplayComponents(td('🔐 **Permissões de pontuação**\n'+(x.roleIds?.map(r=>'<@&'+r+'>').join(', ')||'Administradores'))).addActionRowComponents(row(roles));
 o.addSeparatorComponents(sep()).addActionRowComponents(row(b('toggle:dm','PV '+(x.dm===false?'OFF':'ON'),'✉️'),b('toggle:warn','Aviso '+(x.warn===false?'OFF':'ON'),'⏳'),b('banner','Banner','🎨')));
 o.addActionRowComponents(row(b('history','Registros','📋'),b('edit','Editar competição','✏️'),b('images','Imagens e prêmios','🖼️')));o.addActionRowComponents(row(b('home','Voltar','↩️')));return payload(o,true);
}
function newPointSession(g,c,userId){const q={key:randomUUID().slice(0,12),competitionId:c.id,ids:[],expires:Date.now()+900000};sessions.set(g.id+':'+userId,q);return q;}
function pointPanel(g,c,q){
 const o=box();intro(o,g,'🎯 DISTRIBUIÇÃO DE PONTOS','**Competição:** '+safe(eventName(c))+'\n**Selecionados:** '+q.ids.length);
 o.addSeparatorComponents(sep()).addTextDisplayComponents(td('### 👥 Integrantes selecionados\n'+(q.ids.length?q.ids.slice(0,15).map(id=>'• <@'+id+'>').join('\n')+(q.ids.length>15?'\n-# E mais '+(q.ids.length-15)+' integrantes.':''):'Nenhum integrante selecionado.')));
 o.addActionRowComponents(row(new D.UserSelectMenuBuilder().setCustomId('nc:members:'+q.key).setPlaceholder('Pesquisar e selecionar integrantes').setMinValues(1).setMaxValues(25)));
 o.addSeparatorComponents(sep()).addActionRowComponents(row(b('amount:'+q.key,'Definir pontos','🎯',B.Primary).setDisabled(!q.ids.length),b('clear:'+q.key,'Limpar seleção','🗑️').setDisabled(!q.ids.length)));
 o.addActionRowComponents(row(b('home','Voltar','↩️')));return payload(o,true);
}
const signed=n=>(n>0?'+':'')+fmt(n)+' pts';
function pointReceipt(g,c,r){
 const o=box();o.setAccentColor(0x22c55e);intro(o,g,'✅ PONTUAÇÃO REGISTRADA','**Competição:** '+safe(eventName(c)));
 o.addSeparatorComponents(sep()).addTextDisplayComponents(td('**Alteração por integrante:** '+signed(r.delta)+'\n**Integrantes:** '+r.ids.length+'\n**Motivo:** '+safe(r.reason)));
 o.addSeparatorComponents(sep()).addTextDisplayComponents(td('### 👥 Pontuação atual\n'+r.ids.slice(0,10).map(id=>'• <@'+id+'> — **'+fmt(r.totals[id])+' pts**').join('\n')+(r.ids.length>10?'\n-# E mais '+(r.ids.length-10)+' integrantes.':'')));
 o.addTextDisplayComponents(td('-# Registro '+r.id+' • '+time(r.at)));
 o.addSeparatorComponents(sep()).addActionRowComponents(row(b('points','Adicionar mais pontos','🎯',B.Primary),b('home','Voltar','↩️')));
 return payload(o,true);
}
function pointLog(g,c,r){
 const o=box(),files=[];o.setAccentColor(r.delta>0?0x22c55e:0xf59e0b);
 intro(o,g,r.delta>0?'📋 PONTOS ADICIONADOS':'📋 CORREÇÃO DE PONTOS','**Competição:** '+safe(eventName(c)));
 o.addSeparatorComponents(sep()).addTextDisplayComponents(td('### 🎯 Distribuição\n**Por integrante:** '+signed(r.delta)+'\n**Integrantes:** '+r.ids.length+'\n**Total da alteração:** '+signed(r.delta*r.ids.length)));
 const list=r.ids.slice(0,15).map(id=>'• <@'+id+'> — **'+fmt(r.totals[id]-r.delta)+' → '+fmt(r.totals[id])+' pts**').join('\n');
 o.addSeparatorComponents(sep()).addTextDisplayComponents(td('### 👥 Integrantes envolvidos\n'+list+(r.ids.length>15?'\n-# Lista completa no arquivo anexo.':'')));
 if(r.ids.length>15)files.push(new D.AttachmentBuilder(Buffer.from('id,anterior,alteracao,total\n'+r.ids.map(id=>[id,r.totals[id]-r.delta,r.delta,r.totals[id]].join(',')).join('\n')),{name:'registro-'+r.id+'.csv'}));
 o.addSeparatorComponents(sep()).addTextDisplayComponents(td('### 📝 Motivo\n'+safe(r.reason)+'\n\n**Responsável:** <@'+r.actor+'>\n**Data:** '+time(r.at)+'\n-# Registro '+r.id+' • Nero Bot'));
 return payload(o,false,files);
}
function pointDM(g,c,r,id){
 const o=box();o.setAccentColor(r.delta>0?0x22c55e:0xf59e0b);intro(o,g,'🎯 SUA PONTUAÇÃO FOI ATUALIZADA','**Competição:** '+safe(eventName(c)));
 o.addSeparatorComponents(sep()).addTextDisplayComponents(td('**Pontuação anterior:** '+fmt(r.totals[id]-r.delta)+' pts\n**Alteração:** '+signed(r.delta)+'\n**Pontuação atual:** '+fmt(r.totals[id])+' pts'));
 o.addSeparatorComponents(sep()).addTextDisplayComponents(td('**Motivo:** '+safe(r.reason)+'\n**Responsável:** <@'+r.actor+'>\n**Data:** '+time(r.at)+'\n-# Registro '+r.id+' • Nero Bot'));
 return payload(o);
}
function privateOrigin(i){return Boolean((i.isMessageComponent()||i.isModalSubmit()&&i.isFromMessage?.())&&i.message?.flags?.has(E));}
async function deferPanel(i){if(privateOrigin(i))return i.deferUpdate();return i.deferReply({flags:E});}
async function show(i,p){const {flags,...rest}=p;if(i.deferred)return i.editReply({...rest,flags:V,attachments:[]});if(privateOrigin(i))return i.update({...rest,flags:V,attachments:[]});return i.reply(p);}
async function ch(g,id){const c=id&&await g.channels.fetch(id).catch(()=>null);if(!c||c.guildId!==g.id||c.type!==D.ChannelType.GuildText)throw Error('Canal de texto não configurado ou inacessível.');return c;}
function checkPublishPermissions(g,channel,post){
 const perms=channel.permissionsFor(g.members.me||g.client.user);
 if(!perms?.has(P.ViewChannel)||!perms.has(P.SendMessages))throw Error('O Nero não tem permissão para ver ou enviar mensagens no canal de anúncios.');
 if(post.files?.length&&!perms.has(P.AttachFiles))throw Error('O Nero não tem a permissão Anexar arquivos no canal de anúncios.');
}
async function sendOfficialAnnouncement(g,c,dest,{notify=false}={}){
 const post=publicAnnouncement(g,c);checkPublishPermissions(g,dest,post);
 const canMention=Boolean(dest.permissionsFor(g.members.me||g.client.user)?.has(P.MentionEveryone));
 if(notify&&canMention)post.allowedMentions={parse:['everyone']};
 const msg=await dest.send(post).catch(e=>{console.warn('[Nero publicar anúncio]',e.message);throw Error('Discord recusou a publicação do evento: '+String(e.message||e).slice(0,350));});
 if(c.image?.file&&!msg.attachments?.some(a=>a.name===c.image.file)){
  await msg.delete().catch(e=>console.warn('[Nero anexo rollback]',e.message));
  throw Error('O Discord não confirmou o anexo da imagem. Envie novamente.');
 }
 return msg;
}
async function publishEvent(g,s,c,dest,{persist=store.save}={}){
 const msg=await sendOfficialAnnouncement(g,c,dest,{notify:true});
 c.announcementMessage=msg.id;c.announcementChannel=dest.id;c.rankMessage=null;c.rankChannel=null;c.status='active';persist();
 return {msg,notified:Boolean(msg.mentions?.everyone)};
}
async function verifyAnnouncement(g,c,dest,{persist=store.save,lookup=async(g,id)=>{const channel=await g.channels.fetch(id);if(!channel)throw Object.assign(Error('Canal excluído.'),{code:10003});if(channel.guildId!==g.id||channel.type!==D.ChannelType.GuildText)throw Error('Canal de anúncio inválido.');return channel;}}={}){
 let previous=null;
 if(c.announcementMessage&&c.announcementChannel){
  try{
   const source=await lookup(g,c.announcementChannel);
   previous=await source.messages.fetch({message:c.announcementMessage,force:true});
   if(previous.author.id!==g.client.user.id)throw Error('O aviso registrado não pertence ao Nero.');
  }catch(e){if(Number(e.code)!==10008&&Number(e.code)!==10003)throw Error('Não foi possível verificar o aviso anterior: '+e.message);}
 }
 if(previous&&previous.channelId===dest.id&&!previous.flags.has(V)&&(!c.image?.file||previous.attachments?.some(a=>a.name===c.image.file)))return {msg:previous,created:false};
 const msg=await sendOfficialAnnouncement(g,c,dest);
 c.announcementMessage=msg.id;c.announcementChannel=dest.id;persist();
 let cleanupError=null;
 if(previous)try{await previous.delete();}catch(e){cleanupError=e.message;console.warn('[Nero aviso anterior]',e.message);}
 return {msg,created:true,cleanupError};
}
async function refresh(g,c){if(!c.rankMessage)return;try{const channel=await ch(g,c.rankChannel),m=await channel.messages.fetch(c.rankMessage);if(m.author.id===g.client.user.id)await m.edit(ranking(g,c));}catch(e){console.warn('[Nero ranking]',e.message);}}
async function deleteCancelledRank(g,c){if(!c.rankMessage)return;try{const channel=await g.channels.fetch(c.rankChannel);if(!channel){c.rankMessage=null;c.rankChannel=null;store.save();return;}if(channel.guildId!==g.id||channel.type!==D.ChannelType.GuildText)throw Error('Canal de ranking inválido.');const m=await channel.messages.fetch(c.rankMessage);if(m.author.id!==g.client.user.id)throw Error('Mensagem do ranking não pertence ao bot.');await m.delete();}catch(e){if(Number(e.code)!==10008&&Number(e.code)!==10003)throw e;}c.rankMessage=null;c.rankChannel=null;store.save();}
async function log(g,s,c,r){
 if(s.settings.logs)try{const channel=await ch(g,s.settings.logs);if(channel.permissionsFor(g.roles.everyone)?.has(P.ViewChannel))throw Error('O canal de registros deixou de ser privado.');await channel.send(pointLog(g,c,r));}catch(e){console.warn('[Nero logs]',e.message);}
 if(s.settings.dm!==false)for(const id of r.ids){try{const u=await g.client.users.fetch(id);await u.send(pointDM(g,c,r,id));}catch(e){console.warn('[Nero PV]',e.message);}}
}
async function sweep(g,s){
 if(locks.has(g.id))return;locks.add(g.id);try{
 for(const event of Object.values(s.events))if(event.status==='cancelled'&&event.rankMessage)try{await deleteCancelledRank(g,event);}catch(e){console.warn('[Nero cancelar ranking]',e.message);}const c=current(s);if(!c)return;const now=Date.now();
 if(c.status==='active'&&now>=c.endAt){c.status='closed';c.closedAt=now;store.save();await refresh(g,c);}
 if(c.status==='closed'&&!c.winnerMessage){const channel=await ch(g,s.settings.winners||s.settings.announce);const old=(await channel.messages.fetch({limit:50})).find(m=>m.author.id===g.client.user.id&&(m.content?.includes('Nero Bot • Resultado '+c.id)||m.components.some(x=>JSON.stringify(x.toJSON()).includes('Resultado '+c.id))));if(old)c.winnerMessage=old.id;else{c.winnerMessage=(await channel.send(winners(g,c,channel))).id;}store.save();}
 if(c.status==='active'&&!c.warned&&s.settings.warn!==false&&c.endAt-now<=86400000){await (await ch(g,s.settings.announce)).send(normalPayload(header('⏳','Encerramento próximo')+'\n\n**'+safe(eventName(c))+'** termina '+time(c.endAt)+'.\n-# Nero Bot • Sistema de Competições'));c.warned=true;store.save();}
 }finally{locks.delete(g.id);}
}
function session(i,key){const q=sessions.get(i.guildId+':'+i.user.id);if(!q||q.key!==key||q.expires<Date.now())throw Error('Seleção expirada. Abra novamente Adicionar pontos.');return q;}
async function handle(i){
 const slash=i.isChatInputCommand()&&commands.some(cmd=>cmd.name===i.commandName),custom=i.customId||'';if(!slash&&!custom.startsWith('nc:'))return false;
 try{const s=state(i.guildId),g=i.guild,[,act,a,z]=custom.split(':');let c=current(s);
 if(act==='page'){const event=s.events[a];if(!event||!['active','closed'].includes(event.status)||event.rankMessage!==i.message.id||locks.has(g.id))throw Error('Ranking indisponível ou em atualização.');locks.add(g.id);try{await i.update(ranking(g,event,Number(z)||0));return true;}finally{locks.delete(g.id);}}
 if(!allowed(i,s))throw Error('Você não tem permissão para administrar competições.');
 if(slash&&i.commandName==='ranking'){needAdmin(i);c=active(s);await i.deferReply({flags:E});if(locks.has(g.id))throw Error('Operação em andamento, tente novamente.');locks.add(g.id);try{c=active(s);await hydrateRankingNames(g,c);if(c.rankMessage){try{const channel=await g.channels.fetch(c.rankChannel);if(!channel)throw Object.assign(Error('Canal excluído.'),{code:10003});if(channel.guildId!==g.id||channel.type!==D.ChannelType.GuildText)throw Error('Canal de ranking inválido.');const m=await channel.messages.fetch(c.rankMessage);if(m.author.id!==i.client.user.id)throw Error('Ranking não pertence ao bot.');await m.edit(ranking(g,c));await i.editReply('Ranking atualizado: '+m.url);return true;}catch(e){if(Number(e.code)!==10008&&Number(e.code)!==10003)throw e;}}
 const msg=await (await ch(g,i.channelId)).send(ranking(g,c));c.rankMessage=msg.id;c.rankChannel=i.channelId;store.save();await i.editReply('Ranking publicado e vinculado a este canal.');return true;}finally{locks.delete(g.id);}}
 if(act==='repairpost'||slash&&i.commandName==='republicaraviso'){
  needAdmin(i);c=active(s);if((!slash&&c.id!==a)||locks.has(g.id))throw Error('Competição mudou ou operação em andamento.');
  locks.add(g.id);try{
   await deferPanel(i);
   const dest=await ch(g,s.settings.announce||c.announcementChannel).catch(()=>{throw Error('Configure o canal de anúncios em Configurações.');});
   const out=await verifyAnnouncement(g,c,dest);
   const notice={content:(out.created?'✅ Aviso republicado como mensagem normal.':'✅ O aviso já está publicado como mensagem normal.')+'\n'+(out.msg.url||'https://discord.com/channels/'+g.id+'/'+dest.id+'/'+out.msg.id)+(out.cleanupError?'\n⚠️ Não foi possível apagar o aviso anterior.':''),
    allowedMentions:{parse:[]}};
   if(slash)await i.editReply(notice);else{await show(i,await panel(g,s));await i.followUp({...notice,flags:E});}
   return true;
  }finally{locks.delete(g.id);}
 }
 if(slash||act==='home'){await deferPanel(i);await show(i,await panel(g,s));return true;}
 if(act==='points'){c=active(s);const q=newPointSession(g,c,i.user.id);await show(i,pointPanel(g,c,q));return true;}
 if(['members','clear','amount','savepoints'].includes(act)){
 const q=session(i,a);c=active(s);if(q.competitionId!==c.id)throw Error('A competição mudou.');
 if(act==='members'){await i.deferUpdate();if(c.participantRoleIds?.length){for(const id of i.values){const m=await g.members.fetch(id).catch(()=>null);if(!m||m.user.bot||!eligibleRoles(c,m).length)throw Error('Selecione somente membros dos cargos participantes.');}}if(active(s).id!==q.competitionId)throw Error('Competição mudou.');q.ids=[...new Set([...q.ids,...i.values])];await show(i,pointPanel(g,c,q));return true;}
 if(act==='clear'){const clean=newPointSession(g,c,i.user.id);await show(i,pointPanel(g,c,clean));return true;}
 if(act==='amount'){if(!q.ids.length)throw Error('Selecione integrantes.');return await i.showModal(modal('savepoints:'+q.key,'Aplicar pontos',[['delta','Pontos por pessoa (use - para corrigir)',8],['reason','Motivo da aplicação',400,'',false,true]])),true;}
 if(locks.has(g.id))throw Error('Outra operação está em andamento.');locks.add(g.id);try{
 await deferPanel(i);const raw=field(i,'delta'),delta=Number(raw),reason=field(i,'reason');if(!/^-?\d+$/.test(raw)||!Number.isSafeInteger(delta)||delta===0||Math.abs(delta)>1000000||!reason)throw Error('Informe uma quantidade inteira válida e um motivo.');
 const members=[],rolesById={},namesById={};for(const id of q.ids){const m=await g.members.fetch(id).catch(()=>null);if(!m||m.user.bot)throw Error('Um dos integrantes selecionados não é um membro humano válido. Limpe a seleção e tente novamente.');if(c.participantRoleIds?.length){const ids=eligibleRoles(c,m);if(!ids.length)throw Error('Um integrante não possui cargo participante.');rolesById[id]=ids;}namesById[id]=memberName(m);members.push(id);}
 c=active(s);if(c.id!==q.competitionId||!allowed(i,s))throw Error('Competição ou permissão alterada.');if(members.some(id=>(c.points[id]||0)+delta<0||!Number.isSafeInteger((c.points[id]||0)+delta)))throw Error('A correção produziria uma pontuação inválida.');
 const totals={};c.participantRoles??={};c.participantNames??={};for(const id of members){if(namesById[id])c.participantNames[id]=namesById[id];if(rolesById[id])c.participantRoles[id]=rolesById[id];c.points[id]=(c.points[id]||0)+delta;totals[id]=c.points[id];}
 const r={id:randomUUID().slice(0,12),ids:members,delta,reason,actor:i.user.id,at:Date.now(),totals};c.records.push(r);store.save();sessions.delete(g.id+':'+i.user.id);void log(g,s,c,r).catch(e=>console.warn('[Nero notificações]',e.message));await show(i,pointReceipt(g,c,r));await refresh(g,c);return true;
 }finally{locks.delete(g.id);}}
 needAdmin(i);

 if(act==='cancel'){c=active(s);if(c.id!==a)throw Error('Competição mudou.');const o=box();intro(o,g,'🚫 CANCELAR COMPETIÇÃO','**'+safe(c.name)+'**\nTodas as pontuações serão zeradas e o ranking será excluído. Nenhuma premiação será distribuída. Esta ação não pode ser desfeita.');o.addActionRowComponents(row(b('confirmcancel:'+c.id,'Confirmar cancelamento','✖️',B.Danger),b('home','Voltar','↩️')));await show(i,payload(o,true));return true;}
 if(act==='confirmcancel'){c=active(s);if(c.id!==a||locks.has(g.id))throw Error('Competição mudou ou operação em andamento.');locks.add(g.id);try{await i.deferUpdate();c.status='cancelled';c.cancelledAt=Date.now();c.cancelledBy=i.user.id;c.points={};c.participantRoles={};c.participantNames={};c.records=[];s.activeId=null;for(const [key,q] of sessions)if(key.startsWith(g.id+':')&&q.competitionId===c.id)sessions.delete(key);store.save();let pending=false;try{await deleteCancelledRank(g,c);}catch(e){pending=true;console.warn('[Nero cancelar ranking]',e.message);}if(c.announcementMessage)try{const m=await (await ch(g,c.announcementChannel)).messages.fetch(c.announcementMessage);if(m.flags.has(V)){const o=box();intro(o,g,'🚫 COMPETIÇÃO CANCELADA','**'+safe(c.name)+'**\nPontuações zeradas. Nenhuma premiação será distribuída.');await m.edit({...payload(o),attachments:[]});}else await m.edit({...normalPayload(header('🚫','Competição cancelada')+'\n\n**'+safe(eventName(c))+'**\nPontuações zeradas. Nenhuma premiação será distribuída.\n-# Nero Bot • Sistema de Competições'),attachments:[]});}catch(e){console.warn('[Nero cancelar anúncio]',e.message);}const o=box();intro(o,g,'🚫 COMPETIÇÃO CANCELADA',pending?'Pontuações zeradas. A exclusão do ranking será tentada novamente automaticamente.':'Pontuações zeradas e ranking removido.');o.addActionRowComponents(row(b('home','Voltar','↩️')));await show(i,payload(o,true));return true;}finally{locks.delete(g.id);}}
 if(act==='participants'){if(c?.status!=='draft'||c.id!==a||locks.has(g.id))throw Error('Rascunho indisponível.');await i.deferUpdate();const ids=await validateRoles(g,i.values);if(c!==current(s)||c.status!=='draft'||locks.has(g.id))throw Error('Rascunho mudou.');c.participantRoleIds=ids;store.save();await show(i,announcement(g,c,true));return true;}
 if(act==='settings'){await show(i,settings(g,s));return true;}
 if(act==='channel'){if(!['announce','logs','winners'].includes(a))throw Error('Configuração inválida.');const v=i.values[0];if(v){const channel=await ch(g,v);if(a==='logs'&&channel.permissionsFor(g.roles.everyone)?.has(P.ViewChannel))throw Error('Escolha um canal privado de registros.');}s.settings[a]=v||null;store.save();await show(i,settings(g,s));return true;}
 if(act==='roles'){if(i.values.includes(g.id))throw Error('Não utilize @everyone.');s.settings.roleIds=i.values;store.save();await show(i,settings(g,s));return true;}
 if(act==='toggle'){if(!['dm','warn'].includes(a))throw Error('Opção inválida.');s.settings[a]=s.settings[a]===false;store.save();await show(i,settings(g,s));return true;}
 if(act==='banner'){await i.showModal({custom_id:'nc:savebanner',title:'Banner da central',components:[labelField('Enviar banner personalizado',{type:D.ComponentType.FileUpload,custom_id:'banner',min_values:0,max_values:1,required:false},'JPG, PNG ou WebP, até 8 MB. Vazio usa o banner automático.')]});return true;}
 if(act==='savebanner'){if(locks.has(g.id))throw Error('Operação em andamento.');locks.add(g.id);try{await deferPanel(i);s.settings.banner=await receiveImage(i,'banner');store.save();await show(i,await panel(g,s));return true;}finally{locks.delete(g.id);}}
 if(act==='history'){const o=box();intro(o,g,'📋 REGISTROS',c?.records?.slice(-12).reverse().map(r=>time(r.at)+' • <@'+r.actor+'> • '+r.delta+' pts × '+r.ids.length+' • '+safe(r.reason).slice(0,80)).join('\n')||'Sem registros.');o.addActionRowComponents(row(b('settings','Voltar','↩️')));await show(i,payload(o,true));return true;}
 if(act==='create'||act==='edit'){if(act==='create'&&c&&(['active','draft'].includes(c.status)||c.status==='closed'&&!c.winnerMessage))throw Error('Já existe competição, rascunho ou resultado final pendente.');if(act==='edit'&&(!c||!['active','draft'].includes(c.status)))throw Error('Nenhuma competição editável.');
 const edit=act==='edit'?c:null;await i.showModal(modal('save:'+act+':'+(edit?.id||'new'),'Dados da competição',[['name','Nome',100,edit?.name],['description','Descrição',900,edit?.description,false,true],['criteria','Critérios avaliados',900,edit?.criteria,false,true],['days','Duração em dias (1 a 365)',3,edit?.days],['hour','Horário final de Brasília HH:MM',5,edit?.hour||'20:00']]));return true;}
 if(act==='save'){if(locks.has(g.id))throw Error('Operação em andamento.');const name=field(i,'name'),description=field(i,'description'),criteria=field(i,'criteria'),days=Number(field(i,'days')),hour=field(i,'hour');if(!name||!description||!criteria)throw Error('Preencha nome, descrição e critérios.');
 if(a==='create'){if(c&&(['active','draft'].includes(c.status)||c.status==='closed'&&!c.winnerMessage))throw Error('Já existe competição, rascunho ou resultado final pendente.');const now=Date.now();c={id:randomUUID().slice(0,12),status:'draft',createdAt:now,days,hour,name,description,criteria,endAt:deadline(days,hour,now),participantRoleIds:[],participantRoles:{},points:{},records:[]};s.events[c.id]=c;s.activeId=c.id;}else{if(a!=='edit'||c?.id!==z||!['active','draft'].includes(c.status)||c.status==='active'&&Date.now()>=c.endAt)throw Error('Competição não editável.');Object.assign(c,{name,description,criteria,days,hour,endAt:deadline(days,hour,c.startedAt||Date.now())});}
 store.save();if(c.status==='active'){await deferPanel(i);await refresh(g,c);if(c.announcementMessage)try{const m=await (await ch(g,c.announcementChannel)).messages.fetch(c.announcementMessage);await m.edit(announcementEdit(g,c,m));}catch(e){console.warn('[Nero anúncio]',e.message);}await show(i,settings(g,s));}else await show(i,announcement(g,c,true));return true;}
 if(act==='draft'){if(c?.status!=='draft')throw Error('Rascunho indisponível.');await show(i,announcement(g,c,true));return true;}
 if(act==='roleids'){if(c?.status!=='draft'||c.id!==a)throw Error('Rascunho indisponível.');await i.showModal(modal('saveids:'+c.id,'Cargos por ID',[['ids','IDs dos cargos separados por espaço',600,(c.participantRoleIds||[]).join(' '),false,true]]));return true;}
 if(act==='saveids'){if(c?.status!=='draft'||c.id!==a||locks.has(g.id))throw Error('Rascunho indisponível.');locks.add(g.id);try{await deferPanel(i);const ids=await validateRoles(g,field(i,'ids').split(/[\s,;]+/).filter(Boolean));if(current(s)!==c||c.status!=='draft')throw Error('Rascunho mudou.');c.participantRoleIds=ids;store.save();await show(i,announcement(g,c,true));return true;}finally{locks.delete(g.id);}}
 if(act==='images'){if(!c||a&&c.id!==a||!['active','draft'].includes(c.status)||c.status==='active'&&Date.now()>=c.endAt)throw Error('Competição indisponível.');await i.showModal(imagesModal(c));return true;}
 if(act==='saveimages'){
  if(!c||c.id!==a||!['active','draft'].includes(c.status)||c.status==='active'&&Date.now()>=c.endAt||locks.has(g.id))throw Error('Competição indisponível.');
  locks.add(g.id);try{
   await deferPanel(i);const remove=i.fields.fields.has('remove')?field(i,'remove').toLowerCase():'',prizes=field(i,'prizes');
   if(remove&&!['sim','não','nao'].includes(remove))throw Error('Para remover a imagem atual, digite SIM.');
   const image=await receiveImage(i,'image');
   if(current(s)!==c||c.status==='active'&&Date.now()>=c.endAt||!admin(i))throw Error('Competição ou permissão alterada.');
   if(image)c.image=image;else if(remove==='sim')c.image=null;
   c.prizes=prizes;store.save();
   if(c.status==='active'){try{const m=await (await ch(g,c.announcementChannel)).messages.fetch(c.announcementMessage);await m.edit(announcementEdit(g,c,m));}catch(e){console.warn('[Nero anúncio]',e.message);await i.followUp({content:'Dados salvos, mas não foi possível atualizar a publicação original.',flags:E});}await show(i,settings(g,s));}
   else await show(i,announcement(g,c,true));return true;
  }finally{locks.delete(g.id);}
 }
 if(act==='discard'){if(locks.has(g.id)||c?.status!=='draft'||c.id!==a)throw Error('Rascunho indisponível.');delete s.events[c.id];s.activeId=null;store.save();await deferPanel(i);await show(i,await panel(g,s));return true;}
 if(act==='publish'){
  if(c?.status!=='draft'||c.id!==a||locks.has(g.id))throw Error('Rascunho indisponível.');
  locks.add(g.id);try{
   await deferPanel(i);const dest=await ch(g,s.settings.announce).catch(()=>{throw Error('Configure um canal de anúncios válido em Configurações.');});
   const start=Date.now();c.endAt=deadline(c.days,c.hour,start);c.startedAt=start;
   checkPublishPermissions(g,dest,announcement(g,c));
   await seedParticipants(g,c);
   // Somente o anúncio é publicado aqui. O ranking é publicado pelo /ranking.
   const result=await publishEvent(g,s,c,dest);
   await show(i,await panel(g,s));
   await i.followUp({content:'✅ Evento publicado em <#'+dest.id+'>. Use /ranking no canal desejado para publicar a classificação.'+(result.notified?'':'\n⚠️ O Discord não confirmou a menção geral. Confira a permissão Mencionar @everyone.'),flags:E,allowedMentions:{parse:[]}});
   return true;
  }finally{locks.delete(g.id);}
 }
 throw Error('Ação indisponível.');
 }catch(e){console.warn('[Nero competições]',e.message);try{if(i.deferred&&!i.replied){if(privateOrigin(i))await i.followUp({content:'⚠️ '+e.message,flags:E});else await i.editReply({content:'⚠️ '+e.message});}else if(i.replied)await i.followUp({content:'⚠️ '+e.message,flags:E});else await i.reply({content:'⚠️ '+e.message,flags:E});}catch{}return true;}
}
function install(client){let running=false;const tick=async()=>{if(running)return;running=true;try{for(const g of client.guilds.cache.values())try{await sweep(g,state(g.id));}catch(e){console.warn('[Nero competições manutenção]',e.message);}for(const [key,q] of sessions)if(q.expires<Date.now())sessions.delete(key);}finally{running=false;}};ready.register(client,tick);setInterval(tick,15000).unref?.();}
module.exports={commands,handle,install,sorted,deadline,ranking,announcement,winners,settings,pointPanel,seedParticipants,eligibleRoles,deleteCancelledRank,modal,imagesModal,privateOrigin,rankingName,eventMedia,competitionBannerSvg,banner,receiveImage,publicText,announcementEdit,styledTitle,publishEvent,checkPublishPermissions,verifyAnnouncement,sendOfficialAnnouncement,newPointSession,pointReceipt,pointLog,pointDM,session};
