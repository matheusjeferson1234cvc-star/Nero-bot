'use strict';
const D=require('discord.js'),store=require('./store'),sharp=require('sharp'),{randomUUID}=require('node:crypto');
const fs=require('node:fs'),path=require('node:path');
const P=D.PermissionFlagsBits,B=D.ButtonStyle,E=D.MessageFlags.Ephemeral,V=D.MessageFlags.IsComponentsV2;
const commands=['painelcompeticao','ranking'].map((name,i)=>new D.SlashCommandBuilder().setName(name).setDescription(i?'Publicar a classificação da competição neste canal':'Gerenciar competições do servidor').setDefaultMemberPermissions(P.Administrator));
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
function sorted(c){return Object.entries(c.points||{}).filter(([,v])=>v>0).map(([id,points])=>({id,points})).sort((a,b)=>b.points-a.points||((a.id.length-b.id.length)||a.id.localeCompare(b.id)));}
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
 labelField('Imagem do anúncio',{type:D.ComponentType.FileUpload,custom_id:'image',min_values:0,max_values:1,required:false},'Envie JPG, PNG ou WebP. Vazio mantém a imagem atual.'),
 labelField('Imagem dos vencedores',{type:D.ComponentType.FileUpload,custom_id:'winner',min_values:0,max_values:1,required:false},'Opcional. Vazio mantém a imagem atual.'),
 textField('prizes','Prêmios (1º, 2º, 3º; uma linha cada)',600,c.prizes||'',true,true),
 textField('remove','Remover imagem (inicial, final, ambas)',12,'',true)
 ]};}
const imageDir=()=>path.join(path.dirname(store.paths.file),'competition-images');
const imageLimit=8*1024*1024;
async function receiveImage(i,key){
 const a=i.fields.getUploadedFiles(key,false)?.first();if(!a)return null;
 if(!Number.isInteger(a.size)||a.size<1||a.size>imageLimit)throw Error('Envie uma imagem de até 8 MB.');
 const u=new URL(a.url);if(u.protocol!=='https:'||!['cdn.discordapp.com','media.discordapp.net'].includes(u.hostname)||!u.pathname.startsWith('/attachments/'))throw Error('Anexo inválido.');
 const res=await fetch(u,{signal:AbortSignal.timeout(15000),redirect:'error'});if(!res.ok||!res.body)throw Error('Não foi possível receber a imagem.');
 let size=0;const chunks=[];for await(const chunk of res.body){size+=chunk.length;if(size>imageLimit)throw Error('Imagem acima de 8 MB.');chunks.push(Buffer.from(chunk));}
 const input=Buffer.concat(chunks),im=sharp(input,{limitInputPixels:20000000});const meta=await im.metadata();
 if(!['jpeg','png','webp'].includes(meta.format))throw Error('Use JPG, PNG ou WebP.');
 const bytes=await im.rotate().resize({width:1600,height:1600,fit:'inside',withoutEnlargement:true}).webp({quality:88}).toBuffer();
 const name=randomUUID()+'.webp';await fs.promises.mkdir(imageDir(),{recursive:true});await fs.promises.writeFile(path.join(imageDir(),name),bytes,{mode:0o600,flag:'wx'});return {file:name};
}
function eventMedia(o,value,files){
 if(typeof value==='string'){media(o,value);return;}
 if(!value?.file||!(/^[0-9a-f-]{36}\.webp$/i.test(value.file)))return;
 const p=path.join(imageDir(),value.file);if(!fs.existsSync(p))return;
 files.push(new D.AttachmentBuilder(p,{name:value.file}));media(o,'attachment://'+value.file);
}
const fmt=n=>Number(n).toLocaleString('pt-BR');
const field=(i,k)=>i.fields.getTextInputValue(k).trim();
function media(c,u){if(u)c.addMediaGalleryComponents(new D.MediaGalleryBuilder().addItems(new D.MediaGalleryItemBuilder().setURL(u)));}
function intro(c,g,title,body){const t=td('## '+title+'\n-# '+safe(g.name)+'\n'+body),icon=g.iconURL({extension:'png',size:128});if(icon)c.addSectionComponents(new D.SectionBuilder().addTextDisplayComponents(t).setThumbnailAccessory(new D.ThumbnailBuilder().setURL(icon)));else c.addTextDisplayComponents(t);}
const xml=x=>String(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
async function banner(g){
 const icon=g.iconURL({extension:'png',size:256}),key=g.id+':'+g.icon+':'+g.name;
 if(bannerCache.has(key))return bannerCache.get(key);
 let rgb=[126,82,202],avatar=null;
 if(icon)try{const res=await fetch(icon,{signal:AbortSignal.timeout(4000)});if(res.ok){const bytes=Buffer.from(await res.arrayBuffer());const stats=await sharp(bytes).stats();rgb=[stats.dominant.r,stats.dominant.g,stats.dominant.b];const circle=Buffer.from('<svg width="156" height="156"><circle cx="78" cy="78" r="78" fill="white"/></svg>');avatar=await sharp(bytes).resize(156,156,{fit:'cover'}).ensureAlpha().composite([{input:circle,blend:'dest-in'}]).png().toBuffer();}}catch(e){console.warn('[Nero banner]',e.message);}
 const hex='#'+rgb.map(v=>Math.round(v).toString(16).padStart(2,'0')).join('');
 const svg=Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="1000" height="300"><defs><linearGradient id="g"><stop stop-color="#10101b"/><stop offset="1" stop-color="'+hex+'"/></linearGradient></defs><rect width="1000" height="300" rx="24" fill="url(#g)"/><rect x="0" width="1000" height="300" rx="24" fill="#000" opacity=".28"/><circle cx="125" cy="150" r="84" fill="#171725" stroke="#eac26d" stroke-width="3"/><path d="M854 73h64v45c0 38-64 38-64 0z M854 85h-22v18c0 22 22 25 22 25 M918 85h22v18c0 22-22 25-22 25 M886 146v36m-26 12h52" fill="none" stroke="#eac26d" stroke-width="8" stroke-linecap="round"/><g fill="white" font-family="sans-serif"><text x="234" y="81" font-size="23" fill="#eac26d" font-weight="bold">NERO BOT</text><text x="234" y="143" font-size="42" font-weight="bold">CENTRAL DE</text><text x="234" y="190" font-size="42" font-weight="bold">COMPETIÇÕES</text><text x="234" y="239" font-size="23">'+xml([...g.name].slice(0,40).join(''))+'</text></g></svg>');
 const out=await sharp(svg).composite(avatar?[{input:avatar,top:72,left:47}]:[]).png().toBuffer();
 if(bannerCache.size>=40)bannerCache.delete(bannerCache.keys().next().value);bannerCache.set(key,out);return out;
}
async function panel(g,s){
 const c=box(),files=[],a=current(s);
 if(s.settings.banner)eventMedia(c,s.settings.banner,files);
 else try{const data=await banner(g);files.push(new D.AttachmentBuilder(data,{name:'nero-competicoes.png'}));media(c,'attachment://nero-competicoes.png');}catch(e){console.warn('[Nero banner]',e.message);}
 intro(c,g,'🏆 CENTRAL DE COMPETIÇÕES',a&&a.status==='active'?'**Competição:** '+safe(a.name)+'\n**Encerramento:** '+time(a.endAt)+'\n**Integrantes pontuados:** '+sorted(a).length:'Nenhuma competição em andamento.');
 c.addSeparatorComponents(sep()).addActionRowComponents(row(b('create','Criar competição','🏆',B.Success).setDisabled(Boolean(a&&['active','draft'].includes(a.status))),b('points','Adicionar pontos','🎯',B.Primary).setDisabled(!(a&&a.status==='active'))));
 c.addSeparatorComponents(sep()).addActionRowComponents(row(b('settings','Configurações','⚙️'),b('history','Registros','📋')));
 if(a?.status==='draft')c.addActionRowComponents(row(b('draft','Continuar rascunho','📝',B.Primary)));
 return payload(c,true,files);
}
function announcement(g,c,preview=false){
 const o=box(),files=[];intro(o,g,'🏆 '+safe(c.name),safe(c.description));
 o.addSeparatorComponents(sep()).addTextDisplayComponents(td('### 📋 O que será avaliado\n'+safe(c.criteria)))
 .addSeparatorComponents(sep()).addTextDisplayComponents(td('### 📅 Período\n**Duração:** '+c.days+' dias (datas de calendário)\n**Encerramento:** '+time(c.endAt)+'\n**Participação:** todos os integrantes, sem inscrição.\n-# Em caso de empate, menor ID do Discord (critério provisório).'));
 o.addSeparatorComponents(sep()).addTextDisplayComponents(td('### 🎁 Premiação\n'+(c.prizes?safe(c.prizes):'A definir')));
 o.addTextDisplayComponents(td('-# Nero Bot • Sistema de Competições'));eventMedia(o,c.image,files);
 if(preview)o.addActionRowComponents(row(b('edit','Editar dados','✏️'),b('images','Imagens e prêmios','🖼️'),b('publish','Publicar competição','✅',B.Success),b('discard','Descartar','🗑️',B.Danger),b('home','Voltar','↩️')));
 return payload(o,preview,files);
}
function ranking(g,c,page=0,privatePanel=false){
 const all=sorted(c),pages=Math.max(1,Math.ceil(Math.max(0,all.length-3)/17));page=Math.max(0,Math.min(pages-1,page));const o=box();
 if(g.bannerURL())media(o,g.bannerURL({extension:'png',size:1024}));
 intro(o,g,'🏆 CLASSIFICAÇÃO GERAL','**'+safe(c.name)+'**\n'+(c.status==='closed'?'🔒 Competição encerrada':'🟢 Competição em andamento')+'\n**👥 Integrantes pontuados:** '+all.length+'\n**📅 Encerramento:** '+time(c.endAt));
 o.addSeparatorComponents(sep()).addTextDisplayComponents(td('### 🏅 PÓDIO'));
 if(!all.length)o.addTextDisplayComponents(td('Nenhum ponto registrado.'));
 for(const [n,x] of all.slice(0,3).entries())o.addTextDisplayComponents(td(['🥇 **1º lugar**','🥈 **2º lugar**','🥉 **3º lugar**'][n]+' — <@'+x.id+'>\n-# Pontuação: '+fmt(x.points)+' pts'));
 const rest=all.slice(3+page*17,3+(page+1)*17);
 if(rest.length)o.addSeparatorComponents(sep()).addTextDisplayComponents(td('### 📊 DEMAIS COLOCADOS\n'+rest.map((x,i)=>(4+page*17+i)+'º • <@'+x.id+'> — **'+fmt(x.points)+' pts**').join('\n')));
 if(pages>1)o.addActionRowComponents(row(b('page:'+c.id+':'+Math.max(0,page-1),'Anterior','⬅️').setDisabled(page===0),b('page:'+c.id+':'+Math.min(pages-1,page+1),'Próxima','➡️').setDisabled(page===pages-1)));
 o.addSeparatorComponents(sep()).addTextDisplayComponents(td('-# 🔄 Atualizado automaticamente • Página '+(page+1)+'/'+pages+'\n-# Nero Bot • Central de Competições'));
 return payload(o,privatePanel);
}
function winners(g,c){
 const o=box(),files=[];intro(o,g,'🏆 RESULTADO OFICIAL','**'+safe(c.name)+'**\nCompetição encerrada. Parabéns aos integrantes!');
 const places=sorted(c).slice(0,3),prizes=(c.prizes||'').split('\n');
 for(const [n,x] of places.entries())o.addSeparatorComponents(sep()).addTextDisplayComponents(td(['🥇 **Campeão**','🥈 **Vice-campeão**','🥉 **Terceiro colocado**'][n]+'\n<@'+x.id+'> — **'+x.points+' pts**'+(prizes[n]?'\n🎁 '+safe(prizes[n]):'')));
 if(!places.length)o.addTextDisplayComponents(td('Nenhum integrante pontuado.'));
 o.addSeparatorComponents(sep()).addTextDisplayComponents(td('👥 Integrantes pontuados: '+sorted(c).length+'\n📅 Duração: '+c.days+' dias\n🔒 Classificação final\n-# Em empate: menor ID do Discord (critério técnico provisório).'));
 eventMedia(o,c.winnerImage,files);return payload(o,false,files);
}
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
function pointPanel(g,c,q){
 const o=box();intro(o,g,'🎯 DISTRIBUIÇÃO DE PONTOS','**Competição:** '+safe(c.name)+'\n**👥 Selecionados:** '+q.ids.length+'\n-# Cada integrante receberá o valor integral informado.');
 o.addSeparatorComponents(sep()).addTextDisplayComponents(td('### 👥 Integrantes selecionados\n'+(q.ids.slice(0,20).map((id,n)=>(n+1)+'. <@'+id+'>').join('\n')||'Nenhum integrante selecionado.')+(q.ids.length>20?'\n-# E mais '+(q.ids.length-20)+' integrantes.':'')));
 o.addSeparatorComponents(sep()).addActionRowComponents(row(new D.UserSelectMenuBuilder().setCustomId('nc:members:'+q.key).setPlaceholder('Buscar por nome e adicionar até 25 membros').setMinValues(1).setMaxValues(25)));
 if(q.ids.length)o.addActionRowComponents(row(new D.UserSelectMenuBuilder().setCustomId('nc:unselect:'+q.key).setPlaceholder('Buscar integrantes para retirar da seleção').setMinValues(1).setMaxValues(25)));
 o.addSeparatorComponents(sep()).addActionRowComponents(row(b('amount:'+q.key,'Definir pontos','🎯',B.Primary).setDisabled(!q.ids.length),b('clear:'+q.key,'Limpar','🗑️').setDisabled(!q.ids.length)));
 o.addActionRowComponents(row(b('abortpoints:'+q.key,'Cancelar','❌',B.Danger),b('home','Voltar','↩️')));return payload(o,true);
}
function pointConfirm(g,c,q){const o=box();intro(o,g,'📋 CONFIRMAR PONTUAÇÃO','**'+safe(c.name)+'**\n**Integrantes:** '+q.ids.length+'\n**Por integrante:** '+(q.delta>0?'+':'')+fmt(q.delta)+' pts\n**Motivo:** '+safe(q.reason));
 o.addSeparatorComponents(sep()).addTextDisplayComponents(td(q.ids.slice(0,20).map(id=>'<@'+id+'>').join(' ') +(q.ids.length>20?' e mais '+(q.ids.length-20):'')));
 o.addActionRowComponents(row(b('commitpoints:'+q.key,'Confirmar registro','✅',B.Success),b('reselect:'+q.key,'Voltar','↩️'),b('abortpoints:'+q.key,'Cancelar','❌',B.Danger)));return payload(o,true);}
function privateOrigin(i){return Boolean((i.isMessageComponent()||i.isModalSubmit()&&i.isFromMessage?.())&&i.message?.flags?.has(E));}
async function deferPanel(i){if(privateOrigin(i))return i.deferUpdate();return i.deferReply({flags:E});}
async function show(i,p){const {flags,...rest}=p;if(i.deferred)return i.editReply({...rest,flags:V,attachments:[]});if(privateOrigin(i))return i.update({...rest,flags:V,attachments:[]});return i.reply(p);}
function recordPanel(g,c,page=0){
 const records=[...(c?.records||[])].reverse(),pages=Math.max(1,Math.ceil(records.length/8));page=Math.max(0,Math.min(pages-1,page));const list=records.slice(page*8,page*8+8),o=box();
 intro(o,g,'📋 REGISTROS DE PONTUAÇÃO','**Competição:** '+safe(c?.name||'Nenhuma')+'\n**Registros:** '+records.length);
 o.addSeparatorComponents(sep()).addTextDisplayComponents(td(list.map(r=>'**'+(r.cancelledAt?'🔴 Cancelado':r.reverses?'↩️ Estorno':'🟢 Registrado')+' • '+(r.delta>0?'+':'')+fmt(r.delta)+' pts × '+r.ids.length+'**\n'+time(r.at)+' • <@'+r.actor+'>\n'+safe(r.reason).slice(0,95)+'\n-# ID: '+r.id).join('\n\n')||'Nenhum registro.'));
 const available=list.filter(r=>!r.cancelledAt&&!r.reverses&&c.status==='active'&&Date.now()<c.endAt);
 if(available.length)o.addActionRowComponents(row(new D.StringSelectMenuBuilder().setCustomId('nc:cancelpick:'+c.id).setPlaceholder('Selecione o registro que deseja cancelar').addOptions(available.map(r=>({label:(r.delta>0?'+':'')+r.delta+' pts × '+r.ids.length+' • '+r.id,value:r.id,description:String(r.reason||'Registro de pontos').slice(0,100)})))));
 if(pages>1)o.addActionRowComponents(row(b('history:'+Math.max(0,page-1),'Anterior','⬅️').setDisabled(page===0),b('history:'+Math.min(pages-1,page+1),'Próxima','➡️').setDisabled(page===pages-1)));
 o.addActionRowComponents(row(b('home','Voltar','↩️')));return payload(o,true);
}
function reverseRecord(c,r,actor,reason,now=Date.now()){
 if(!r||r.cancelledAt||r.reverses||c.status!=='active'||now>=c.endAt)throw Error('Registro indisponível para cancelamento.');
 const delta=-r.delta,totals={};if(!reason)throw Error('Informe o motivo do cancelamento.');
 for(const id of r.ids){const n=(c.points[id]||0)+delta;if(n<0||!Number.isSafeInteger(n))throw Error('Cancelamento produziria saldo inválido. Revise as correções posteriores.');totals[id]=n;}
 for(const id of r.ids)c.points[id]=totals[id];const rev={id:randomUUID().slice(0,12),ids:[...r.ids],delta,reason,actor,at:now,totals,reverses:r.id};r.cancelledAt=now;r.cancelledBy=actor;r.cancelReason=reason;c.records.push(rev);return rev;
}
async function ch(g,id){const c=id&&await g.channels.fetch(id).catch(()=>null);if(!c||c.guildId!==g.id||c.type!==D.ChannelType.GuildText)throw Error('Canal de texto não configurado ou inacessível.');return c;}
async function refresh(g,c){if(!c.rankMessage)return;try{const channel=await ch(g,c.rankChannel),m=await channel.messages.fetch(c.rankMessage);if(m.author.id===g.client.user.id)await m.edit(ranking(g,c));}catch(e){console.warn('[Nero ranking]',e.message);}}
async function log(g,s,c,r){
 if(s.settings.logs)try{const channel=await ch(g,s.settings.logs);if(channel.permissionsFor(g.roles.everyone)?.has(P.ViewChannel))throw Error('O canal de registros deixou de ser privado.');const o=box();intro(o,g,r.reverses?'↩️ CANCELAMENTO DE PONTUAÇÃO':'📋 REGISTRO DE PONTUAÇÃO','**Competição:** '+safe(c.name)+'\n**Responsável:** <@'+r.actor+'>\n**Valor por pessoa:** '+r.delta+' pts\n**Motivo:** '+safe(r.reason)+'\n**Integrantes:** '+r.ids.length+'\n**Registro:** '+r.id+(r.reverses?'\n**Registro cancelado:** '+r.reverses:''));
 const list=r.ids.map(id=>'<@'+id+'>').join(' ');o.addTextDisplayComponents(td(list.length>3000?r.ids.slice(0,80).map(id=>'<@'+id+'>').join(' ')+'\n-# Lista completa no arquivo anexo.':list));
 const files=list.length>3000?[new D.AttachmentBuilder(Buffer.from(r.ids.map(id=>id+','+r.delta).join('\n')),{name:'registros-'+r.id+'.csv'})]:[];
 await channel.send(payload(o,false,files));}catch(e){console.warn('[Nero logs]',e.message);}
 if(s.settings.dm!==false)for(const id of r.ids){try{const u=await g.client.users.fetch(id);await u.send(pointsReceipt(g,c,r,id));}catch(e){console.warn('[Nero PV]',e.message);}}
}
function pointsReceipt(g,c,r,id){
 const total=r.totals[id],o=new D.ContainerBuilder().setAccentColor(r.delta>0?0x22c55e:0xf59e0b);
 intro(o,g,'🎯 COMPROVANTE DE PONTUAÇÃO','**'+safe(c.name)+'**\n'+(r.reverses?'↩️ Registro cancelado':r.delta>0?'✅ Pontos recebidos':'📝 Correção registrada'));
 o.addSeparatorComponents(sep()).addTextDisplayComponents(td('### 📈 SEUS PONTOS\n**Anterior:** '+fmt(total-r.delta)+' pts\n**Alteração:** '+(r.delta>0?'+':'')+fmt(r.delta)+' pts\n**Total acumulado:** '+fmt(total)+' pts'));
 o.addSeparatorComponents(sep()).addTextDisplayComponents(td('### 📋 DETALHES DO REGISTRO\n**Motivo:** '+safe(r.reason)+'\n**Responsável:** <@'+r.actor+'>\n**Data:** '+time(r.at)+'\n**Registro:** '+r.id));
 o.addSeparatorComponents(sep()).addTextDisplayComponents(td('-# Confira a classificação no servidor. Nero Bot • Central de Competições'));
 return payload(o);
}
async function sweep(g,s){
 if(locks.has(g.id))return;locks.add(g.id);try{
 const c=current(s);if(!c)return;const now=Date.now();
 if(c.status==='active'&&now>=c.endAt){c.status='closed';c.closedAt=now;store.save();await refresh(g,c);}
 if(c.status==='closed'&&!c.winnerMessage){const channel=await ch(g,s.settings.winners||s.settings.announce);const old=(await channel.messages.fetch({limit:50})).find(m=>m.author.id===g.client.user.id&&m.components.some(x=>JSON.stringify(x.toJSON()).includes('Resultado '+c.id)));if(old)c.winnerMessage=old.id;else{const p=winners(g,c);p.components[0].addTextDisplayComponents(td('-# Resultado '+c.id));c.winnerMessage=(await channel.send(p)).id;}store.save();}
 if(c.status==='active'&&!c.warned&&s.settings.warn!==false&&c.endAt-now<=86400000){const o=box();intro(o,g,'⏳ ENCERRAMENTO PRÓXIMO','**'+safe(c.name)+'** termina '+time(c.endAt)+'.');await (await ch(g,s.settings.announce)).send(payload(o));c.warned=true;store.save();}
 }finally{locks.delete(g.id);}
}
function session(i,key){const q=sessions.get(i.guildId+':'+i.user.id);if(!q||q.key!==key||q.expires<Date.now())throw Error('Seleção expirada. Abra novamente Adicionar pontos.');return q;}
async function handle(i){
 const slash=i.isChatInputCommand()&&['painelcompeticao','ranking'].includes(i.commandName),custom=i.customId||'';if(!slash&&!custom.startsWith('nc:'))return false;
 try{const s=state(i.guildId),g=i.guild,[,act,a,z]=custom.split(':');let c=current(s);
 if(act==='page'){const event=s.events[a];if(!event||!['active','closed'].includes(event.status))throw Error('Ranking indisponível.');await show(i,ranking(g,event,Number(z)||0,true));return true;}
 if(!allowed(i,s))throw Error('Você não tem permissão para administrar competições.');
 if(slash&&i.commandName==='ranking'){needAdmin(i);if(!c||!['active','closed'].includes(c.status))throw Error('Crie e publique uma competição primeiro.');await i.deferReply({flags:E});if(locks.has(g.id))throw Error('Operação em andamento, tente novamente.');locks.add(g.id);try{if(c.rankChannel===i.channelId&&c.rankMessage){const m=await i.channel.messages.fetch(c.rankMessage).catch(()=>null);if(m?.author.id===i.client.user.id){await m.edit(ranking(g,c));await i.editReply('Ranking atualizado.');return true;}}
 const msg=await (await ch(g,i.channelId)).send(ranking(g,c));c.rankMessage=msg.id;c.rankChannel=i.channelId;store.save();await i.editReply('Ranking publicado e vinculado a este canal.');return true;}finally{locks.delete(g.id);}}
 if(slash||act==='home'){await deferPanel(i);await show(i,await panel(g,s));return true;}
 if(act==='points'){c=active(s);const q={key:randomUUID().slice(0,12),competitionId:c.id,ids:[],expires:Date.now()+900000};sessions.set(g.id+':'+i.user.id,q);await show(i,pointPanel(g,c,q));return true;}
 if(['members','unselect','clear','amount','savepoints','commitpoints','abortpoints','reselect'].includes(act)){
 const q=session(i,a);c=active(s);if(q.competitionId!==c.id)throw Error('A competição mudou.');
 if(act==='abortpoints'){sessions.delete(g.id+':'+i.user.id);await deferPanel(i);await show(i,await panel(g,s));return true;}
 if(act==='members'){const valid=i.values.filter(id=>!i.users?.get(id)?.bot);q.ids=[...new Set([...q.ids,...valid])];delete q.delta;await show(i,pointPanel(g,c,q));return true;}
 if(act==='unselect'){q.ids=q.ids.filter(id=>!i.values.includes(id));delete q.delta;await show(i,pointPanel(g,c,q));return true;}
 if(act==='clear'||act==='reselect'){if(act==='clear')q.ids=[];delete q.delta;await show(i,pointPanel(g,c,q));return true;}
 if(act==='amount'){if(!q.ids.length)throw Error('Selecione integrantes.');await i.showModal(modal('savepoints:'+q.key,'Registrar pontos',[['delta','Pontos por pessoa (negativo para correção)',8],['reason','Motivo do registro',400,'',false,true]]));return true;}
 if(act==='savepoints'){const raw=field(i,'delta'),delta=Number(raw),reason=field(i,'reason');if(!/^-?\d+$/.test(raw)||!Number.isSafeInteger(delta)||!delta||Math.abs(delta)>1000000||!reason)throw Error('Informe uma quantidade inteira válida e um motivo.');q.delta=delta;q.reason=reason;await show(i,pointConfirm(g,c,q));return true;}
 if(!q.delta||!q.reason||!q.ids.length)throw Error('Confirmação expirada.');
 if(locks.has(g.id))throw Error('Outra operação está em andamento.');locks.add(g.id);try{
 await deferPanel(i);const {delta,reason}=q, members=[];
 for(const id of [...q.ids]){const m=await g.members.fetch(id).catch(()=>null);if(!m||m.user.bot)throw Error('Um integrante selecionado não é válido. Retire-o da seleção e tente novamente.');members.push(id);}
 c=active(s);if(c.id!==q.competitionId||!allowed(i,s))throw Error('Competição ou permissão alterada.');if(members.some(id=>(c.points[id]||0)+delta<0||!Number.isSafeInteger((c.points[id]||0)+delta)))throw Error('A correção produziria saldo inválido.');
 const totals={};for(const id of members){c.points[id]=(c.points[id]||0)+delta;totals[id]=c.points[id];}
 const r={id:randomUUID().slice(0,12),ids:members,delta,reason,actor:i.user.id,at:Date.now(),totals};c.records.push(r);store.save();sessions.delete(g.id+':'+i.user.id);await refresh(g,c);
 const o=box();intro(o,g,'✅ PONTUAÇÃO REGISTRADA','**Integrantes:** '+members.length+'\n**Pontos por pessoa:** '+fmt(delta)+'\n**Registro:** '+r.id);o.addActionRowComponents(row(b('points','Novo registro','🎯',B.Primary),b('home','Voltar','↩️')));await show(i,payload(o,true));void log(g,s,c,r).catch(console.warn);return true;
 }finally{locks.delete(g.id);}}
 if(act==='history'){await show(i,recordPanel(g,c,Number(a)||0));return true;}
 if(act==='cancelpick'){needAdmin(i);c=active(s);if(c.id!==a)throw Error('Competição alterada.');const r=c.records.find(r=>r.id===i.values[0]&&!r.cancelledAt&&!r.reverses);if(!r)throw Error('Registro indisponível.');
 const o=box();intro(o,g,'⚠️ CANCELAR REGISTRO','**Registro:** '+r.id+'\n**Pontos por pessoa:** '+r.delta+'\n**Integrantes:** '+r.ids.length+'\nO valor será estornado; o histórico original permanecerá.');o.addActionRowComponents(row(b('cancelrecord:'+c.id+':'+r.id,'Cancelar registro','🗑️',B.Danger),b('history','Voltar','↩️')));await show(i,payload(o,true));return true;}
 if(act==='cancelrecord'){needAdmin(i);await i.showModal(modal('cancelcommit:'+a+':'+z,'Cancelar registro de pontos',[['reason','Motivo do cancelamento',400,'',false,true]]));return true;}
 if(act==='cancelcommit'){needAdmin(i);if(locks.has(g.id))throw Error('Operação em andamento.');locks.add(g.id);try{await deferPanel(i);c=active(s);if(c.id!==a)throw Error('Competição alterada.');const rev=reverseRecord(c,c.records.find(r=>r.id===z),i.user.id,field(i,'reason'));store.save();await refresh(g,c);await show(i,recordPanel(g,c));void log(g,s,c,rev).catch(console.warn);return true;}finally{locks.delete(g.id);}}
 needAdmin(i);
 if(act==='settings'){await show(i,settings(g,s));return true;}
 if(act==='channel'){if(!['announce','logs','winners'].includes(a))throw Error('Configuração inválida.');const v=i.values[0];if(v){const channel=await ch(g,v);if(a==='logs'&&channel.permissionsFor(g.roles.everyone)?.has(P.ViewChannel))throw Error('Escolha um canal privado de registros.');}s.settings[a]=v||null;store.save();await show(i,settings(g,s));return true;}
 if(act==='roles'){if(i.values.includes(g.id))throw Error('Não utilize @everyone.');s.settings.roleIds=i.values;store.save();await show(i,settings(g,s));return true;}
 if(act==='toggle'){if(!['dm','warn'].includes(a))throw Error('Opção inválida.');s.settings[a]=s.settings[a]===false;store.save();await show(i,settings(g,s));return true;}
 if(act==='banner'){await i.showModal({custom_id:'nc:savebanner',title:'Banner da central',components:[labelField('Enviar banner personalizado',{type:D.ComponentType.FileUpload,custom_id:'banner',min_values:0,max_values:1,required:false},'JPG, PNG ou WebP, até 8 MB. Vazio usa o banner automático.')]});return true;}
 if(act==='savebanner'){if(locks.has(g.id))throw Error('Operação em andamento.');locks.add(g.id);try{await deferPanel(i);s.settings.banner=await receiveImage(i,'banner');store.save();await show(i,await panel(g,s));return true;}finally{locks.delete(g.id);}}
 if(act==='create'||act==='edit'){if(act==='create'&&c&&(['active','draft'].includes(c.status)||c.status==='closed'&&!c.winnerMessage))throw Error('Já existe competição, rascunho ou resultado final pendente.');if(act==='edit'&&(!c||!['active','draft'].includes(c.status)))throw Error('Nenhuma competição editável.');
 const edit=act==='edit'?c:null;await i.showModal(modal('save:'+act+':'+(edit?.id||'new'),'Dados da competição',[['name','Nome',100,edit?.name],['description','Descrição',900,edit?.description,false,true],['criteria','Critérios avaliados',900,edit?.criteria,false,true],['days','Duração em dias (1 a 365)',3,edit?.days],['hour','Horário final de Brasília HH:MM',5,edit?.hour||'20:00']]));return true;}
 if(act==='save'){if(locks.has(g.id))throw Error('Operação em andamento.');const name=field(i,'name'),description=field(i,'description'),criteria=field(i,'criteria'),days=Number(field(i,'days')),hour=field(i,'hour');if(!name||!description||!criteria)throw Error('Preencha nome, descrição e critérios.');
 if(a==='create'){if(c&&(['active','draft'].includes(c.status)||c.status==='closed'&&!c.winnerMessage))throw Error('Já existe competição, rascunho ou resultado final pendente.');const now=Date.now();c={id:randomUUID().slice(0,12),status:'draft',createdAt:now,days,hour,name,description,criteria,endAt:deadline(days,hour,now),points:{},records:[]};s.events[c.id]=c;s.activeId=c.id;}else{if(a!=='edit'||c?.id!==z||!['active','draft'].includes(c.status)||c.status==='active'&&Date.now()>=c.endAt)throw Error('Competição não editável.');Object.assign(c,{name,description,criteria,days,hour,endAt:deadline(days,hour,c.startedAt||Date.now())});}
 store.save();if(c.status==='active'){await deferPanel(i);await refresh(g,c);if(c.announcementMessage)try{const m=await (await ch(g,c.announcementChannel)).messages.fetch(c.announcementMessage);await m.edit({...announcement(g,c),attachments:[]});}catch(e){console.warn('[Nero anúncio]',e.message);}await show(i,settings(g,s));}else await show(i,announcement(g,c,true));return true;}
 if(act==='draft'){if(c?.status!=='draft')throw Error('Rascunho indisponível.');await show(i,announcement(g,c,true));return true;}
 if(act==='images'){if(!c||!['active','draft'].includes(c.status)||c.status==='active'&&Date.now()>=c.endAt)throw Error('Competição indisponível.');await i.showModal(imagesModal(c));return true;}
 if(act==='saveimages'){
  if(!c||c.id!==a||!['active','draft'].includes(c.status)||c.status==='active'&&Date.now()>=c.endAt||locks.has(g.id))throw Error('Competição indisponível.');
  locks.add(g.id);try{
   await deferPanel(i);const remove=field(i,'remove').toLowerCase(),prizes=field(i,'prizes');
   if(remove&&!['inicial','final','ambas'].includes(remove))throw Error('Para remover, digite inicial, final ou ambas.');
   const image=await receiveImage(i,'image'),winner=await receiveImage(i,'winner');
   if(current(s)!==c||c.status==='active'&&Date.now()>=c.endAt||!admin(i))throw Error('Competição ou permissão alterada.');
   if(image)c.image=image;else if(['inicial','ambas'].includes(remove))c.image=null;
   if(winner)c.winnerImage=winner;else if(['final','ambas'].includes(remove))c.winnerImage=null;
   c.prizes=prizes;store.save();
   if(c.status==='active'){try{const m=await (await ch(g,c.announcementChannel)).messages.fetch(c.announcementMessage);await m.edit({...announcement(g,c),attachments:[]});}catch(e){console.warn('[Nero anúncio]',e.message);await i.followUp({content:'Dados salvos, mas não foi possível atualizar a publicação original.',flags:E});}await show(i,settings(g,s));}
   else await show(i,announcement(g,c,true));return true;
  }finally{locks.delete(g.id);}
 }
 if(act==='discard'){if(locks.has(g.id)||c?.status!=='draft')throw Error('Rascunho indisponível.');delete s.events[c.id];s.activeId=null;store.save();await deferPanel(i);await show(i,await panel(g,s));return true;}
 if(act==='publish'){if(c?.status!=='draft'||locks.has(g.id))throw Error('Rascunho indisponível.');locks.add(g.id);try{await deferPanel(i);const dest=await ch(g,s.settings.announce);await ch(g,s.settings.winners||s.settings.announce);const start=Date.now();c.endAt=deadline(c.days,c.hour,start);c.startedAt=start;const msg=await dest.send(announcement(g,c));c.announcementMessage=msg.id;c.announcementChannel=dest.id;c.status='active';store.save();await show(i,await panel(g,s));return true;}finally{locks.delete(g.id);}}
 throw Error('Ação indisponível.');
 }catch(e){console.warn('[Nero competições]',e.message);try{if(i.deferred&&!i.replied){if(privateOrigin(i))await i.followUp({content:'⚠️ '+e.message,flags:E});else await i.editReply({content:'⚠️ '+e.message});}else if(i.replied)await i.followUp({content:'⚠️ '+e.message,flags:E});else await i.reply({content:'⚠️ '+e.message,flags:E});}catch{}return true;}
}
function install(client){let running=false;const tick=async()=>{if(running)return;running=true;try{for(const g of client.guilds.cache.values())try{await sweep(g,state(g.id));}catch(e){console.warn('[Nero competições manutenção]',e.message);}for(const [key,q] of sessions)if(q.expires<Date.now())sessions.delete(key);}finally{running=false;}};client.once(D.Events.ClientReady,tick);setInterval(tick,15000).unref?.();}
module.exports={commands,handle,install,sorted,deadline,ranking,announcement,winners,settings,pointPanel,modal,imagesModal,pointsReceipt,recordPanel,reverseRecord,pointConfirm,privateOrigin};
