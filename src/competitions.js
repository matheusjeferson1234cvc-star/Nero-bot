'use strict';
const D=require('discord.js'),store=require('./store'),sharp=require('sharp'),{randomUUID}=require('node:crypto');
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
function sorted(c){return Object.entries(c.points||{}).filter(([,v])=>Number.isSafeInteger(v)&&v>=0).map(([id,points])=>({id,points})).sort((a,b)=>b.points-a.points||((a.id.length-b.id.length)||a.id.localeCompare(b.id)));}
const roleMentions=ids=>(ids||[]).map(id=>'<@&'+id+'>').join(' • ');
function eligibleRoles(c,m){return (c.participantRoleIds||[]).filter(id=>m.roles.cache.has(id));}
async function validateRoles(g,ids){const unique=[...new Set(ids)];if(!unique.length||unique.length>25||unique.includes(g.id)||unique.some(id=>!/^\d{17,20}$/.test(id)))throw Error('Selecione de 1 a 25 cargos válidos, sem @everyone.');const roles=await g.roles.fetch();if(unique.some(id=>!roles.has(id)))throw Error('Um dos cargos não existe neste servidor.');return unique;}
async function seedParticipants(g,c){c.participantRoleIds=await validateRoles(g,c.participantRoleIds||[]);const members=await g.members.fetch();const points={},participantRoles={};for(const m of members.values()){if(m.user.bot)continue;const ids=eligibleRoles(c,m);if(ids.length){points[m.id]=0;participantRoles[m.id]=ids;}}c.points=points;c.participantRoles=participantRoles;}
function deadline(days,hhmm,now=Date.now()){
 if(!Number.isInteger(days)||days<1||days>365||!/^([01]\d|2[0-3]):[0-5]\d$/.test(hhmm))throw Error('Use 1 a 365 dias e horário HH:MM.');
 const local=new Date(now-10800000),[h,m]=hhmm.split(':').map(Number);
 const end=Date.UTC(local.getUTCFullYear(),local.getUTCMonth(),local.getUTCDate()+days-1,h+3,m);
 if(end<=now)throw Error('O encerramento precisa estar no futuro.');return end;
}
function url(v){if(!v)return null;const u=new URL(v);if(u.protocol!=='https:'||u.username||u.password)throw Error('Informe um link HTTPS válido.');return u.href;}
function modal(id,title,fields){const m=new D.ModalBuilder().setCustomId('nc:'+id).setTitle(title);
 for(const [key,label,max,initial='',optional=false,paragraph=false] of fields){const t=new D.TextInputBuilder().setCustomId(key).setLabel(label).setMaxLength(max).setRequired(!optional).setStyle(paragraph?D.TextInputStyle.Paragraph:D.TextInputStyle.Short);if(initial)t.setValue(String(initial));m.addComponents(row(t));}return m;}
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
 if(s.settings.banner)media(c,s.settings.banner);
 else try{const data=await banner(g);files.push(new D.AttachmentBuilder(data,{name:'nero-competicoes.png'}));media(c,'attachment://nero-competicoes.png');}catch(e){console.warn('[Nero banner]',e.message);}
 intro(c,g,'🏆 CENTRAL DE COMPETIÇÕES',a&&a.status==='active'?'**Competição:** '+safe(a.name)+'\n**Encerramento:** '+time(a.endAt)+'\n**Participantes:** '+sorted(a).length+' • **Pontuados:** '+sorted(a).filter(x=>x.points>0).length:'Nenhuma competição em andamento.');
 c.addSeparatorComponents(sep()).addActionRowComponents(row(b('create','Criar competição','🏆',B.Success).setDisabled(Boolean(a&&['active','draft'].includes(a.status))),b('points','Adicionar pontos','🎯',B.Primary).setDisabled(!(a&&a.status==='active'))));
 c.addSeparatorComponents(sep()).addActionRowComponents(row(b('cancel:'+(a?.id||'none'),'Cancelar competição','✖️',B.Danger).setDisabled(!(a&&a.status==='active')),b('settings','Configurações','⚙️')));
 if(a?.status==='draft')c.addActionRowComponents(row(b('draft','Continuar rascunho','📝',B.Primary)));
 return payload(c,true,files);
}
function announcement(g,c,preview=false){
 const o=box();intro(o,g,'🏆 '+safe(c.name),safe(c.description));
 o.addSeparatorComponents(sep()).addTextDisplayComponents(td('### 📋 O que será avaliado\n'+safe(c.criteria)))
 .addSeparatorComponents(sep()).addTextDisplayComponents(td('### 📅 Período\n**Duração:** '+c.days+' dias (datas de calendário)\n**Encerramento:** '+time(c.endAt)+'\n**Participação:** sem inscrição.\n**Cargos:** '+(roleMentions(c.participantRoleIds)||'Não definidos')+'\n-# Empates têm a mesma posição no ranking; premiações usam o menor ID como desempate.'));
 o.addSeparatorComponents(sep()).addTextDisplayComponents(td('### 🎁 Premiação\n'+(c.prizes?safe(c.prizes):'A definir')));
 media(o,c.image);o.addTextDisplayComponents(td('-# Nero Bot • Sistema de Competições'));
 if(preview){const roles=new D.RoleSelectMenuBuilder().setCustomId('nc:participants:'+c.id).setPlaceholder('Selecionar cargos participantes').setMinValues(1).setMaxValues(25);if(c.participantRoleIds?.length)roles.setDefaultRoles(...c.participantRoleIds);o.addActionRowComponents(row(roles));o.addActionRowComponents(row(b('images:'+c.id,'Etapa 2: cargos e prêmios','📝'),b('publish:'+c.id,'Publicar competição','✅',B.Success).setDisabled(!c.participantRoleIds?.length),b('discard:'+c.id,'Descartar','🗑️',B.Danger)));}
 return payload(o,preview);
}
function ranking(g,c,page=0,privatePanel=false){
 const all=sorted(c),pages=Math.max(1,Math.ceil(all.length/15));page=Math.max(0,Math.min(pages-1,page));const o=box();
 if(g.bannerURL())media(o,g.bannerURL({extension:'png',size:1024}));
 intro(o,g,'🏆 RANKING • '+safe(c.name),'**Situação:** '+(c.status==='closed'?'Encerrada':'Em andamento')+'\n**Participantes:** '+all.length+'\n**Pontos distribuídos:** '+all.reduce((n,x)=>n+x.points,0)+'\n**Cargos:** '+(roleMentions(c.participantRoleIds)||'Não definidos (competição anterior)')+'\n**Encerramento:** '+time(c.endAt));
 o.addSeparatorComponents(sep()).addTextDisplayComponents(td(all.slice(page*15,page*15+15).map(x=>{const n=all.findIndex(y=>y.points===x.points),ids=c.participantRoles?.[x.id]||[];return (x.points>0&&['🥇','🥈','🥉'][n]||(n+1)+'º')+' <@'+x.id+'> — **'+x.points+' pts**'+(ids.length?' • '+roleMentions(ids.slice(0,3))+(ids.length>3?' +'+(ids.length-3):''):'');}).join('\n')||'Nenhum participante elegível.'));
 if(pages>1)o.addActionRowComponents(row(b('page:'+c.id+':'+Math.max(0,page-1),'Anterior','⬅️').setDisabled(page===0),b('page:'+c.id+':'+Math.min(pages-1,page+1),'Próxima','➡️').setDisabled(page===pages-1)));
 o.addTextDisplayComponents(td('-# Nero Bot • Página '+(page+1)+'/'+pages+' • Atualização automática'));
 return payload(o,privatePanel);
}
function winners(g,c){
 const o=box();intro(o,g,'🏆 RESULTADO OFICIAL','**'+safe(c.name)+'**\nCompetição encerrada. Parabéns aos integrantes!');
 const places=sorted(c).filter(x=>x.points>0).slice(0,3),prizes=(c.prizes||'').split('\n');
 for(const [n,x] of places.entries())o.addSeparatorComponents(sep()).addTextDisplayComponents(td(['🥇 **Campeão**','🥈 **Vice-campeão**','🥉 **Terceiro colocado**'][n]+'\n<@'+x.id+'> — **'+x.points+' pts**'+(prizes[n]?'\n🎁 '+safe(prizes[n]):'')));
 if(!places.length)o.addTextDisplayComponents(td('Nenhum integrante pontuado.'));
 o.addSeparatorComponents(sep()).addTextDisplayComponents(td('👥 Integrantes pontuados: '+sorted(c).filter(x=>x.points>0).length+'\n📅 Duração: '+c.days+' dias\n🔒 Classificação final\n-# Em empate: menor ID do Discord (critério técnico provisório).'));
 media(o,c.winnerImage);return payload(o);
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
 const o=box();intro(o,g,'🎯 DISTRIBUIÇÃO DE PONTOS','**Competição:** '+safe(c.name)+'\n**Selecionados:** '+q.ids.length+'\n'+q.ids.slice(0,10).map(x=>'<@'+x+'>').join(' ') +(q.ids.length>10?' e outros.':''));
 o.addSeparatorComponents(sep()).addActionRowComponents(row(new D.UserSelectMenuBuilder().setCustomId('nc:members:'+q.key).setPlaceholder('Adicionar até 25 integrantes por seleção').setMinValues(1).setMaxValues(25)));
 o.addActionRowComponents(row(b('amount:'+q.key,'Definir pontos','🎯',B.Primary).setDisabled(!q.ids.length),b('clear:'+q.key,'Limpar seleção','🗑️'),b('home','Voltar','↩️')));return payload(o,true);
}
async function show(i,p){if(i.deferred){const {flags,...rest}=p;return i.editReply({...rest,flags:V,attachments:[]});}if(i.isMessageComponent()&&i.message.flags.has(E)){const {flags,...rest}=p;return i.update({...rest,flags:V,attachments:[]});}return i.reply(p);}
async function ch(g,id){const c=id&&await g.channels.fetch(id).catch(()=>null);if(!c||c.guildId!==g.id||c.type!==D.ChannelType.GuildText)throw Error('Canal de texto não configurado ou inacessível.');return c;}
async function refresh(g,c){if(!c.rankMessage)return;try{const channel=await ch(g,c.rankChannel),m=await channel.messages.fetch(c.rankMessage);if(m.author.id===g.client.user.id)await m.edit(ranking(g,c));}catch(e){console.warn('[Nero ranking]',e.message);}}
async function deleteCancelledRank(g,c){if(!c.rankMessage)return;try{const channel=await g.channels.fetch(c.rankChannel);if(!channel){c.rankMessage=null;c.rankChannel=null;store.save();return;}if(channel.guildId!==g.id||channel.type!==D.ChannelType.GuildText)throw Error('Canal de ranking inválido.');const m=await channel.messages.fetch(c.rankMessage);if(m.author.id!==g.client.user.id)throw Error('Mensagem do ranking não pertence ao bot.');await m.delete();}catch(e){if(Number(e.code)!==10008&&Number(e.code)!==10003)throw e;}c.rankMessage=null;c.rankChannel=null;store.save();}
async function log(g,s,c,r){
 if(s.settings.logs)try{const channel=await ch(g,s.settings.logs);if(channel.permissionsFor(g.roles.everyone)?.has(P.ViewChannel))throw Error('O canal de registros deixou de ser privado.');const o=box();intro(o,g,'📋 REGISTRO DE PONTUAÇÃO','**Competição:** '+safe(c.name)+'\n**Responsável:** <@'+r.actor+'>\n**Valor por pessoa:** '+r.delta+' pts\n**Motivo:** '+safe(r.reason)+'\n**Integrantes:** '+r.ids.length+'\n**Registro:** '+r.id);
 const list=r.ids.map(id=>'<@'+id+'>').join(' ');o.addTextDisplayComponents(td(list.length>3000?r.ids.slice(0,80).map(id=>'<@'+id+'>').join(' ')+'\n-# Lista completa no arquivo anexo.':list));
 const files=list.length>3000?[new D.AttachmentBuilder(Buffer.from(r.ids.map(id=>id+','+r.delta).join('\n')),{name:'registros-'+r.id+'.csv'})]:[];
 await channel.send(payload(o,false,files));}catch(e){console.warn('[Nero logs]',e.message);}
 if(s.settings.dm!==false)for(const id of r.ids){try{const u=await g.client.users.fetch(id),o=box();intro(o,g,'🎯 PONTUAÇÃO ATUALIZADA','**Competição:** '+safe(c.name)+'\n**Alteração:** '+(r.delta>0?'+':'')+r.delta+' pts\n**Motivo:** '+safe(r.reason)+'\n**Total após o registro:** '+r.totals[id]+' pts\n**Responsável:** <@'+r.actor+'>');await u.send(payload(o));}catch(e){console.warn('[Nero PV]',e.message);}}
}
async function sweep(g,s){
 if(locks.has(g.id))return;locks.add(g.id);try{
 for(const event of Object.values(s.events))if(event.status==='cancelled'&&event.rankMessage)try{await deleteCancelledRank(g,event);}catch(e){console.warn('[Nero cancelar ranking]',e.message);}const c=current(s);if(!c)return;const now=Date.now();
 if(c.status==='active'&&now>=c.endAt){c.status='closed';c.closedAt=now;store.save();await refresh(g,c);}
 if(c.status==='closed'&&!c.winnerMessage){const channel=await ch(g,s.settings.winners||s.settings.announce);const old=(await channel.messages.fetch({limit:50})).find(m=>m.author.id===g.client.user.id&&m.components.some(x=>JSON.stringify(x.toJSON()).includes('Resultado '+c.id)));if(old)c.winnerMessage=old.id;else{const p=winners(g,c);p.components[0].addTextDisplayComponents(td('-# Resultado '+c.id));c.winnerMessage=(await channel.send(p)).id;}store.save();}
 if(c.status==='active'&&!c.warned&&s.settings.warn!==false&&c.endAt-now<=86400000){const o=box();intro(o,g,'⏳ ENCERRAMENTO PRÓXIMO','**'+safe(c.name)+'** termina '+time(c.endAt)+'.');await (await ch(g,s.settings.announce)).send(payload(o));c.warned=true;store.save();}
 }finally{locks.delete(g.id);}
}
function session(i,key){const q=sessions.get(i.guildId+':'+i.user.id);if(!q||q.key!==key||q.expires<Date.now())throw Error('Seleção expirada. Abra novamente Adicionar pontos.');return q;}
async function handle(i){
 const slash=i.isChatInputCommand()&&['painelcompeticao','ranking'].includes(i.commandName),custom=i.customId||'';if(!slash&&!custom.startsWith('nc:'))return false;
 try{const s=state(i.guildId),g=i.guild,[,act,a,z]=custom.split(':');let c=current(s);
 if(act==='page'){const event=s.events[a];if(!event||!['active','closed'].includes(event.status)||event.rankMessage!==i.message.id||locks.has(g.id))throw Error('Ranking indisponível ou em atualização.');locks.add(g.id);try{await i.update(ranking(g,event,Number(z)||0));return true;}finally{locks.delete(g.id);}}
 if(!allowed(i,s))throw Error('Você não tem permissão para administrar competições.');
 if(slash&&i.commandName==='ranking'){needAdmin(i);c=active(s);await i.deferReply({flags:E});if(locks.has(g.id))throw Error('Operação em andamento, tente novamente.');locks.add(g.id);try{c=active(s);if(c.rankMessage){try{const channel=await g.channels.fetch(c.rankChannel);if(!channel)throw Object.assign(Error('Canal excluído.'),{code:10003});if(channel.guildId!==g.id||channel.type!==D.ChannelType.GuildText)throw Error('Canal de ranking inválido.');const m=await channel.messages.fetch(c.rankMessage);if(m.author.id!==i.client.user.id)throw Error('Ranking não pertence ao bot.');await m.edit(ranking(g,c));await i.editReply('Ranking atualizado: '+m.url);return true;}catch(e){if(Number(e.code)!==10008&&Number(e.code)!==10003)throw e;}}
 const msg=await (await ch(g,i.channelId)).send(ranking(g,c));c.rankMessage=msg.id;c.rankChannel=i.channelId;store.save();await i.editReply('Ranking publicado e vinculado a este canal.');return true;}finally{locks.delete(g.id);}}
 if(slash||act==='home'){if(i.isMessageComponent()&&i.message.flags.has(E))await i.deferUpdate();else await i.deferReply({flags:E});await show(i,await panel(g,s));return true;}
 if(act==='points'){c=active(s);const q={key:randomUUID().slice(0,12),competitionId:c.id,ids:[],expires:Date.now()+900000};sessions.set(g.id+':'+i.user.id,q);await show(i,pointPanel(g,c,q));return true;}
 if(['members','clear','amount','savepoints'].includes(act)){
 const q=session(i,a);c=active(s);if(q.competitionId!==c.id)throw Error('A competição mudou.');
 if(act==='members'){await i.deferUpdate();if(c.participantRoleIds?.length){for(const id of i.values){const m=await g.members.fetch(id).catch(()=>null);if(!m||m.user.bot||!eligibleRoles(c,m).length)throw Error('Selecione somente membros dos cargos participantes.');}}if(active(s).id!==q.competitionId)throw Error('Competição mudou.');q.ids=[...new Set([...q.ids,...i.values])];await show(i,pointPanel(g,c,q));return true;}
 if(act==='clear'){q.ids=[];await show(i,pointPanel(g,c,q));return true;}
 if(act==='amount'){if(!q.ids.length)throw Error('Selecione integrantes.');return await i.showModal(modal('savepoints:'+q.key,'Aplicar pontos',[['delta','Pontos por pessoa (use - para corrigir)',8],['reason','Motivo da aplicação',400,'',false,true]])),true;}
 if(locks.has(g.id))throw Error('Outra operação está em andamento.');locks.add(g.id);try{
 await i.deferReply({flags:E});const raw=field(i,'delta'),delta=Number(raw),reason=field(i,'reason');if(!/^-?\d+$/.test(raw)||!Number.isSafeInteger(delta)||delta===0||Math.abs(delta)>1000000||!reason)throw Error('Informe uma quantidade inteira válida e um motivo.');
 const members=[],rolesById={};for(const id of q.ids){const m=await g.members.fetch(id).catch(()=>null);if(!m||m.user.bot)throw Error('Um dos integrantes selecionados não é um membro humano válido. Limpe a seleção e tente novamente.');if(c.participantRoleIds?.length){const ids=eligibleRoles(c,m);if(!ids.length)throw Error('Um integrante não possui cargo participante.');rolesById[id]=ids;}members.push(id);}
 c=active(s);if(c.id!==q.competitionId||!allowed(i,s))throw Error('Competição ou permissão alterada.');if(members.some(id=>(c.points[id]||0)+delta<0||!Number.isSafeInteger((c.points[id]||0)+delta)))throw Error('A correção produziria uma pontuação inválida.');
 const totals={};c.participantRoles??={};for(const id of members){if(rolesById[id])c.participantRoles[id]=rolesById[id];c.points[id]=(c.points[id]||0)+delta;totals[id]=c.points[id];}
 const r={id:randomUUID().slice(0,12),ids:members,delta,reason,actor:i.user.id,at:Date.now(),totals};c.records.push(r);store.save();sessions.delete(g.id+':'+i.user.id);await refresh(g,c);await i.editReply('✅ Pontuação registrada para '+members.length+' integrantes. Registro '+r.id+'.');void log(g,s,c,r).catch(e=>console.warn('[Nero notificações]',e.message));return true;
 }finally{locks.delete(g.id);}}
 needAdmin(i);
 if(act==='cancel'){c=active(s);if(c.id!==a)throw Error('Competição mudou.');const o=box();intro(o,g,'🚫 CANCELAR COMPETIÇÃO','**'+safe(c.name)+'**\nTodas as pontuações serão zeradas e o ranking será excluído. Nenhuma premiação será distribuída. Esta ação não pode ser desfeita.');o.addActionRowComponents(row(b('confirmcancel:'+c.id,'Confirmar cancelamento','✖️',B.Danger),b('home','Voltar','↩️')));await show(i,payload(o,true));return true;}
 if(act==='confirmcancel'){c=active(s);if(c.id!==a||locks.has(g.id))throw Error('Competição mudou ou operação em andamento.');locks.add(g.id);try{await i.deferUpdate();c.status='cancelled';c.cancelledAt=Date.now();c.cancelledBy=i.user.id;c.points={};c.participantRoles={};c.records=[];s.activeId=null;for(const [key,q] of sessions)if(key.startsWith(g.id+':')&&q.competitionId===c.id)sessions.delete(key);store.save();let pending=false;try{await deleteCancelledRank(g,c);}catch(e){pending=true;console.warn('[Nero cancelar ranking]',e.message);}if(c.announcementMessage)try{const m=await (await ch(g,c.announcementChannel)).messages.fetch(c.announcementMessage);const o=box();intro(o,g,'🚫 COMPETIÇÃO CANCELADA','**'+safe(c.name)+'**\nPontuações zeradas. Nenhuma premiação será distribuída.');await m.edit(payload(o));}catch(e){console.warn('[Nero cancelar anúncio]',e.message);}const o=box();intro(o,g,'🚫 COMPETIÇÃO CANCELADA',pending?'Pontuações zeradas. A exclusão do ranking será tentada novamente automaticamente.':'Pontuações zeradas e ranking removido.');o.addActionRowComponents(row(b('home','Voltar','↩️')));await show(i,payload(o,true));return true;}finally{locks.delete(g.id);}}
 if(act==='participants'){if(c?.status!=='draft'||c.id!==a||locks.has(g.id))throw Error('Rascunho indisponível.');await i.deferUpdate();const ids=await validateRoles(g,i.values);if(c!==current(s)||c.status!=='draft'||locks.has(g.id))throw Error('Rascunho mudou.');c.participantRoleIds=ids;store.save();await show(i,announcement(g,c,true));return true;}
 if(act==='settings'){await show(i,settings(g,s));return true;}
 if(act==='channel'){if(!['announce','logs','winners'].includes(a))throw Error('Configuração inválida.');const v=i.values[0];if(v){const channel=await ch(g,v);if(a==='logs'&&channel.permissionsFor(g.roles.everyone)?.has(P.ViewChannel))throw Error('Escolha um canal privado de registros.');}s.settings[a]=v||null;store.save();await show(i,settings(g,s));return true;}
 if(act==='roles'){if(i.values.includes(g.id))throw Error('Não utilize @everyone.');s.settings.roleIds=i.values;store.save();await show(i,settings(g,s));return true;}
 if(act==='toggle'){if(!['dm','warn'].includes(a))throw Error('Opção inválida.');s.settings[a]=s.settings[a]===false;store.save();await show(i,settings(g,s));return true;}
 if(act==='banner'){await i.showModal(modal('savebanner','Banner da central',[['url','Link HTTPS (vazio = automático)',500,s.settings.banner||'',true]]));return true;}
 if(act==='savebanner'){s.settings.banner=url(field(i,'url'));store.save();await show(i,settings(g,s));return true;}
 if(act==='history'){const o=box();intro(o,g,'📋 REGISTROS',c?.records?.slice(-12).reverse().map(r=>time(r.at)+' • <@'+r.actor+'> • '+r.delta+' pts × '+r.ids.length+' • '+safe(r.reason).slice(0,80)).join('\n')||'Sem registros.');o.addActionRowComponents(row(b('settings','Voltar','↩️')));await show(i,payload(o,true));return true;}
 if(act==='create'||act==='edit'){if(act==='create'&&c&&(['active','draft'].includes(c.status)||c.status==='closed'&&!c.winnerMessage))throw Error('Já existe competição, rascunho ou resultado final pendente.');if(act==='edit'&&(!c||!['active','draft'].includes(c.status)))throw Error('Nenhuma competição editável.');
 const edit=act==='edit'?c:null;await i.showModal(modal('save:'+act+':'+(edit?.id||'new'),'Dados da competição',[['name','Nome',100,edit?.name],['description','Descrição',900,edit?.description,false,true],['criteria','Critérios avaliados',900,edit?.criteria,false,true],['days','Duração em dias (1 a 365)',3,edit?.days],['hour','Horário final de Brasília HH:MM',5,edit?.hour||'20:00']]));return true;}
 if(act==='save'){if(locks.has(g.id))throw Error('Operação em andamento.');const name=field(i,'name'),description=field(i,'description'),criteria=field(i,'criteria'),days=Number(field(i,'days')),hour=field(i,'hour');if(!name||!description||!criteria)throw Error('Preencha nome, descrição e critérios.');
 if(a==='create'){if(c&&(['active','draft'].includes(c.status)||c.status==='closed'&&!c.winnerMessage))throw Error('Já existe competição, rascunho ou resultado final pendente.');const now=Date.now();c={id:randomUUID().slice(0,12),status:'draft',createdAt:now,days,hour,name,description,criteria,endAt:deadline(days,hour,now),participantRoleIds:[],participantRoles:{},points:{},records:[]};s.events[c.id]=c;s.activeId=c.id;}else{if(a!=='edit'||c?.id!==z||!['active','draft'].includes(c.status)||c.status==='active'&&Date.now()>=c.endAt)throw Error('Competição não editável.');Object.assign(c,{name,description,criteria,days,hour,endAt:deadline(days,hour,c.startedAt||Date.now())});}
 store.save();if(c.status==='active'){await i.deferReply({flags:E});await refresh(g,c);if(c.announcementMessage)try{const m=await (await ch(g,c.announcementChannel)).messages.fetch(c.announcementMessage);await m.edit(announcement(g,c));}catch(e){console.warn('[Nero anúncio]',e.message);}await show(i,settings(g,s));}else await show(i,announcement(g,c,true));return true;}
 if(act==='draft'){if(c?.status!=='draft')throw Error('Rascunho indisponível.');await show(i,announcement(g,c,true));return true;}
 if(act==='images'){if(!c||a&&c.id!==a||!['active','draft'].includes(c.status)||c.status==='active'&&Date.now()>=c.endAt)throw Error('Competição indisponível.');const fields=[['image','Link HTTPS da imagem inicial',500,c.image||'',true],['winner','Link HTTPS da imagem final',500,c.winnerImage||'',true],['prizes','Prêmios 1º, 2º e 3º (uma linha cada)',600,c.prizes||'',true,true]];if(c.status==='draft')fields.unshift(['participantIds','IDs dos cargos (separados por espaço)',600,(c.participantRoleIds||[]).join(' '),true,true]);await i.showModal(modal('saveimages:'+c.id,c.status==='draft'?'Etapa 2: cargos e prêmios':'Imagens e premiações',fields));return true;}
 if(act==='saveimages'){if(!c||c.id!==a||!['active','draft'].includes(c.status)||c.status==='active'&&Date.now()>=c.endAt||locks.has(g.id))throw Error('Competição indisponível.');const changes={image:url(field(i,'image')),winnerImage:url(field(i,'winner')),prizes:field(i,'prizes')};if(c.status==='draft'){const raw=field(i,'participantIds');if(raw){await i.deferReply({flags:E});changes.participantRoleIds=await validateRoles(g,raw.split(/[\s,;]+/).filter(Boolean));if(c!==current(s)||c.status!=='draft'||locks.has(g.id))throw Error('Rascunho mudou.');}}Object.assign(c,changes);store.save();if(c.status==='active'){await i.deferReply({flags:E});try{const m=await (await ch(g,c.announcementChannel)).messages.fetch(c.announcementMessage);await m.edit(announcement(g,c));}catch(e){console.warn('[Nero anúncio]',e.message);}await show(i,settings(g,s));}else await show(i,announcement(g,c,true));return true;}
 if(act==='discard'){if(locks.has(g.id)||c?.status!=='draft'||c.id!==a)throw Error('Rascunho indisponível.');delete s.events[c.id];s.activeId=null;store.save();await i.deferReply({flags:E});await show(i,await panel(g,s));return true;}
 if(act==='publish'){if(c?.status!=='draft'||c.id!==a||locks.has(g.id))throw Error('Rascunho indisponível.');locks.add(g.id);try{await i.deferReply({flags:E});const dest=await ch(g,s.settings.announce);await ch(g,s.settings.winners||s.settings.announce);await seedParticipants(g,c);const start=Date.now();c.endAt=deadline(c.days,c.hour,start);c.startedAt=start;const msg=await dest.send(announcement(g,c));let rank;try{rank=await dest.send(ranking(g,c));}catch(e){await msg.delete().catch(err=>console.warn('[Nero rollback anúncio]',err.message));throw e;}c.announcementMessage=msg.id;c.announcementChannel=dest.id;c.rankMessage=rank.id;c.rankChannel=dest.id;c.status='active';store.save();await show(i,await panel(g,s));return true;}finally{locks.delete(g.id);}}
 throw Error('Ação indisponível.');
 }catch(e){console.warn('[Nero competições]',e.message);try{if(i.deferred&&!i.replied){if(i.isMessageComponent()&&i.message.flags.has(E))await i.followUp({content:'⚠️ '+e.message,flags:E});else await i.editReply({content:'⚠️ '+e.message});}else if(i.replied)await i.followUp({content:'⚠️ '+e.message,flags:E});else await i.reply({content:'⚠️ '+e.message,flags:E});}catch{}return true;}
}
function install(client){let running=false;const tick=async()=>{if(running)return;running=true;try{for(const g of client.guilds.cache.values())try{await sweep(g,state(g.id));}catch(e){console.warn('[Nero competições manutenção]',e.message);}for(const [key,q] of sessions)if(q.expires<Date.now())sessions.delete(key);}finally{running=false;}};client.once(D.Events.ClientReady,tick);setInterval(tick,15000).unref?.();}
module.exports={commands,handle,install,sorted,deadline,ranking,announcement,winners,settings,pointPanel,seedParticipants,eligibleRoles,deleteCancelledRank};
