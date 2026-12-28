'use strict';
const {Events,SlashCommandBuilder,PermissionFlagsBits,MessageFlags,EmbedBuilder,AttachmentBuilder}=require('discord.js');
const store=require('./store'),{normalizeWelcome}=require('./bot-config-schema');
const D=require('discord.js');
const fs=require('node:fs/promises'),path=require('node:path'),sharp=require('sharp');
const command=new SlashCommandBuilder().setName('boasvindas').setDescription('Abrir configuração de entrada e saída V2').setDefaultMemberPermissions(PermissionFlagsBits.Administrator);
function render(template,member,kind,extra={}){
 const clean=x=>String(x??'').replaceAll('@','@\u200b');
 const values={membro:'<@'+member.id+'>',nome:clean(member.user.username),servidor:clean(member.guild.name),total:String(member.guild.memberCount),convidador:extra.convidador||'Não identificado',codigo:extra.codigo||'desconhecido',usos:String(extra.usos??'—'),boosts:String(extra.boosts??member.guild.premiumSubscriptionCount??0)};
 return template.replace(/\{(membro|nome|servidor|total|convidador|codigo|usos|boosts)\}/g,(_,k)=>values[k]);
}
async function messagePayload(member,kind,cfg,test=false,extra={}){
 const mention='<@'+member.id+'>',message=render(cfg.message,member,kind,extra),join=kind==='join';
 if(cfg.banner){
  const name=D.escapeMarkdown(String(member.user.globalName||member.user.username)).replaceAll('@','@\u200b');
  const total=Number.isSafeInteger(member.guild.memberCount)?String(member.guild.memberCount):'Indisponível';
  const title=D.escapeMarkdown(String(cfg.title||(join?'Bem-vindo(a)!':'Até logo!')).replaceAll('@','@\u200b'));
  const body=(test?'**👁️ PRÉVIA • TESTE**\n':'')+'## '+(join?'👋 ':'🚪 ')+title+'\n'+(message.includes(mention)?message:mention+' • '+message)+'\n\n**👤 Membro:** '+name+'\n**👥 Total de membros:** '+total;
  const box=new D.ContainerBuilder().setAccentColor(join?0x16a34a:0xdc2626);
  box.addTextDisplayComponents(new D.TextDisplayBuilder().setContent(body));
  const card=await require('./welcome-card').welcomeCard(member,kind,{...cfg,avatar:true,color:join?'#16a34a':'#dc2626'});
  const filename=join?'nero-entrada.png':'nero-saida.png';
  const file=new AttachmentBuilder(card,{name:filename});
  const gallery=new D.MediaGalleryBuilder().addItems(new D.MediaGalleryItemBuilder().setURL('attachment://'+filename).setDescription(join?'Banner antigo de entrada Nero':'Banner antigo de saída Nero'));
  return {components:[box,gallery],files:[file],flags:MessageFlags.IsComponentsV2,allowedMentions:{parse:[],users:!test?[member.id]:[]}};
 }
 const name=D.escapeMarkdown(String(member.user.globalName||member.user.username)).replaceAll('@','@\u200b');
 const total=Number.isSafeInteger(member.guild.memberCount)?String(member.guild.memberCount):'Indisponível';
 const title=D.escapeMarkdown(String(cfg.title|| (join?'Bem-vindo(a)!':'Até logo!')).replaceAll('@','@\u200b'));
 const c=new D.ContainerBuilder().setAccentColor(parseInt(cfg.color.slice(1),16)),files=[],components=[];
 const body=(test?'**👁️ PRÉVIA • TESTE**\n':'')+'## '+(join?'👋 ':'🚪 ')+title+'\n'+(message.includes(mention)?message:mention+' • '+message)+'\n\n**👤 Membro:** '+name+'\n**👥 Total de membros:** '+total+(join?'\n**🤝 Convidado por:** '+(extra.convidador||'Não identificado')+'\n**🔗 Código do convite:** '+(extra.codigo||'desconhecido'):'');
 c.addTextDisplayComponents(new D.TextDisplayBuilder().setContent(body));
 components.push(c);
 const galleryItems=[];
 if(cfg.banner&&join){
  try{
   const svg=await fs.readFile(path.join(__dirname,'..','assets','nero-welcome-banner.svg'));
   files.push(new AttachmentBuilder(await sharp(svg).png().toBuffer(),{name:'nero-welcome.png'}));
   galleryItems.push(new D.MediaGalleryItemBuilder().setURL('attachment://nero-welcome.png').setDescription('Banner verde neon de boas-vindas Nero'));
  }catch(e){console.warn('[Nero banner boas-vindas]',e.message);}
 }else if(cfg.banner){
  try{
   const card=await require('./welcome-card').welcomeCard(member,kind,cfg);
   files.push(new AttachmentBuilder(card,{name:'nero-member.png'}));
   galleryItems.push(new D.MediaGalleryItemBuilder().setURL('attachment://nero-member.png').setDescription('Cartão de saída'));
  }catch(e){console.warn('[Nero cartão]',e.message);}
 }
 if(cfg.gif&&cfg.banner)galleryItems.push(new D.MediaGalleryItemBuilder().setURL(cfg.gif).setDescription('Banner personalizado'));
 if(!galleryItems.length&&cfg.avatar)galleryItems.push(new D.MediaGalleryItemBuilder().setURL(member.user.displayAvatarURL({extension:'png',size:256})).setDescription('Avatar do membro'));
 if(galleryItems.length){
  c.addSeparatorComponents(new D.SeparatorBuilder().setDivider(true).setSpacing(D.SeparatorSpacingSize.Small));
  c.addMediaGalleryComponents(new D.MediaGalleryBuilder().addItems(...galleryItems));
 }
 return {components:[c],files,flags:MessageFlags.IsComponentsV2,allowedMentions:{parse:[],users:!test?[member.id]:[]}};
}
async function send(member,kind,test=false,extra={}){
 const cfg=normalizeWelcome(store.get(member.guild.id).settings.welcome)[kind];
 if(!cfg.enabled||!cfg.channelId){if(test)throw Error('Ative e configure o canal no Discord.');return;}
 const channel=await member.guild.channels.fetch(cfg.channelId);
 if(!channel?.isTextBased()||channel.guildId!==member.guild.id||!channel.send)throw Error('Canal inválido.');
 await channel.send(await messagePayload(member,kind,cfg,test,extra));
}
async function grantJoinRole(member){
 const cfg=normalizeWelcome(store.get(member.guild.id).settings.welcome).join;
 if(!cfg.enabled||!cfg.roleId)return;
 const role=await member.guild.roles.fetch(cfg.roleId);
 if(!role||role.id===member.guild.id||role.managed||!role.editable||role.permissions.has(PermissionFlagsBits.Administrator))throw Error('Cargo de entrada indisponível ou não atribuível.');
 await member.roles.add(role,'Nero: cargo automático de entrada');
}
const inviteSnapshots=new Map();
async function refreshInvites(guild){
 try{const invites=await guild.invites.fetch();inviteSnapshots.set(guild.id,new Map(invites.map(invite=>[invite.code,Number(invite.uses||0)])));return invites;}
 catch(error){console.warn('[Nero convites]',guild.name+': '+error.message);return null;}
}
async function detectInvite(guild){
 const previous=inviteSnapshots.get(guild.id)||new Map(),invites=await refreshInvites(guild);
 if(!invites)return null;
 const used=invites.find(invite=>Number(invite.uses||0)>(previous.get(invite.code)||0));
 if(!used)return null;
 return {inviter:used.inviter,code:used.code,uses:Number(used.uses||0)};
}
async function inviteLog(guild,member,details){
 const cfg=normalizeWelcome(store.get(guild.id).settings.welcome).invites;
 if(!cfg.enabled||!cfg.logChannelId)return;
 const channel=await guild.channels.fetch(cfg.logChannelId);
 if(!channel?.isTextBased()||!channel.send)return;
 const displayName=D.escapeMarkdown(String(member.user.globalName||member.user.username)).replaceAll('@','@\\u200b');
 const inviter=details?.inviter;
 const inviterName=inviter?D.escapeMarkdown(String(inviter.username||inviter.globalName||inviter.id)).replaceAll('@','@\\u200b'):'Não identificado';
 const code=details?.code||'Não identificado';
 const uses=Number.isFinite(Number(details?.uses))?String(details.uses):'Não disponível';
 const customMessage=render(cfg.message||'Bem-vindo(a), {membro}! Você chegou pelo convite de {convidador}.',member,'invites',{convidador:inviter?'<@'+inviter.id+'>':'Não identificado',codigo:code,usos:uses});
 const box=new D.ContainerBuilder().setAccentColor(0x16a34a);
 box.addTextDisplayComponents(new D.TextDisplayBuilder().setContent('## 🔎 REGISTRO DE CONVITE\n**Novo membro identificado no servidor.**'));
 box.addSeparatorComponents(new D.SeparatorBuilder().setDivider(true).setSpacing(D.SeparatorSpacingSize.Small));
 box.addTextDisplayComponents(new D.TextDisplayBuilder().setContent('### 👤 DADOS DO MEMBRO\n**Nome:** '+displayName+'\n**Menção:** <@'+member.id+'>\n**ID:** '+member.id));
 box.addSeparatorComponents(new D.SeparatorBuilder().setDivider(true).setSpacing(D.SeparatorSpacingSize.Small));
 box.addTextDisplayComponents(new D.TextDisplayBuilder().setContent('### 🎟️ DADOS DO CONVITE\n**Convidador:** '+(inviter?'<@'+inviter.id+'>':'Não identificado')+'\n**Nome do convidador:** '+inviterName+'\n**Código utilizado:** '+code+'\n**Usos registrados:** '+uses));
 box.addSeparatorComponents(new D.SeparatorBuilder().setDivider(true).setSpacing(D.SeparatorSpacingSize.Small));
 box.addTextDisplayComponents(new D.TextDisplayBuilder().setContent('### 🏠 SERVIDOR\n**Servidor:** '+D.escapeMarkdown(guild.name)+'\n**Membros atuais:** '+String(guild.memberCount??'Não disponível')+'\n\n**Mensagem:** '+customMessage));
 try{
  const svg=await fs.readFile(path.join(__dirname,'..','assets','nero-invite-banner.svg'));
  const file=new AttachmentBuilder(await sharp(svg).png().toBuffer(),{name:'nero-invite-banner.png'});
  const gallery=new D.MediaGalleryBuilder().addItems(new D.MediaGalleryItemBuilder().setURL('attachment://nero-invite-banner.png').setDescription('Banner exclusivo do sistema de convites Nero'));
  await channel.send({components:[box,gallery],files:[file],flags:MessageFlags.IsComponentsV2,allowedMentions:{parse:[]}});
 }catch(e){
  console.warn('[Nero banner convite]',e.message);
  await channel.send({components:[box],flags:MessageFlags.IsComponentsV2,allowedMentions:{parse:[]}});
 }
}
async function boostEvent(member,started){
 const cfg=normalizeWelcome(store.get(member.guild.id).settings.welcome).boost;
 const boosts=Number(member.guild.premiumSubscriptionCount||0);
 const message=render(cfg.message,member,'boost',{boosts});
 if(started&&cfg.enabled&&cfg.channelId){
  const channel=await member.guild.channels.fetch(cfg.channelId);
  if(channel?.isTextBased()&&channel.send){
   const svg=await fs.readFile(path.join(__dirname,'..','assets','nero-boost-banner.svg'));
   const file=new AttachmentBuilder(await sharp(svg).png().toBuffer(),{name:'nero-boost.png'});
   const box=new D.ContainerBuilder().setAccentColor(0xc026d3);
   box.addTextDisplayComponents(new D.TextDisplayBuilder().setContent('## 💎 OBRIGADO PELO BOOST!\n<@'+member.id+'>\n'+message+'\n\n**Impulsionamentos do servidor:** '+boosts));
   box.addSeparatorComponents(new D.SeparatorBuilder().setDivider(true).setSpacing(D.SeparatorSpacingSize.Small));
   box.addMediaGalleryComponents(new D.MediaGalleryBuilder().addItems(new D.MediaGalleryItemBuilder().setURL('attachment://nero-boost.png').setDescription('Obrigado pelo Boost • Nero Bot')));
   await channel.send({components:[box],files:[file],flags:MessageFlags.IsComponentsV2,allowedMentions:{parse:[],users:[member.id]}});
  }
 }
 if(cfg.enabled&&cfg.logChannelId){
  const channel=await member.guild.channels.fetch(cfg.logChannelId);
  if(channel?.isTextBased()&&channel.send)await channel.send({content:(started?'💎 Boost recebido por ':'↘️ Boost removido por ')+'<@'+member.id+'>. Total atual: '+boosts,allowedMentions:{parse:[]}});
 }
}
function install(client){
 client.once(Events.ClientReady,async readyClient=>{for(const guild of readyClient.guilds.cache.values())await refreshInvites(guild);});
 client.on(Events.GuildCreate,guild=>refreshInvites(guild));
 client.on(Events.InviteCreate,invite=>{const cache=inviteSnapshots.get(invite.guild.id)||new Map();cache.set(invite.code,Number(invite.uses||0));inviteSnapshots.set(invite.guild.id,cache);});
 client.on(Events.InviteDelete,invite=>{const cache=inviteSnapshots.get(invite.guild.id);if(cache)cache.delete(invite.code);});
 client.on(Events.GuildMemberAdd,async member=>{if(member.user?.bot)return;let details=null;try{details=await detectInvite(member.guild);}catch(e){console.warn('[Nero rastreamento de convite]',e.message);}try{await grantJoinRole(member);}catch(e){console.warn('[Nero cargo de entrada]',e.message);}try{await send(member,'join',false,{convidador:details?.inviter?.username||'Não identificado',codigo:details?.code||'desconhecido',usos:details?.uses??'—'});}catch(e){console.warn('[Nero entrada]',e.message);}try{await inviteLog(member.guild,member,details);}catch(e){console.warn('[Nero log de convite]',e.message);}});
 client.on(Events.GuildMemberRemove,member=>{if(member.user?.bot)return;send(member,'leave').catch(e=>console.warn('[Nero saída]',e.message));});
 client.on(Events.GuildMemberUpdate,async(before,after)=>{const was=!!before.premiumSinceTimestamp,now=!!after.premiumSinceTimestamp;if(was!==now){try{await boostEvent(after,!was&&now);}catch(e){console.warn('[Nero boost]',e.message);}}});
}
const row=(...components)=>new D.ActionRowBuilder().addComponents(...components);
const button=(key,label,emoji,style=D.ButtonStyle.Secondary)=>new D.ButtonBuilder().setCustomId('wel:'+key).setLabel(label).setEmoji(emoji).setStyle(style);
const text=s=>new D.TextDisplayBuilder().setContent(s);
function panel(g,kind){
 const cfg=normalizeWelcome(g.settings.welcome),c=new D.ContainerBuilder().setAccentColor(0xdc2626);
 c.addTextDisplayComponents(text('## 👋 NERO | BOAS-VINDAS E SAÍDA V2'));
 if(!kind){
  c.addTextDisplayComponents(text('Escolha o sistema para configurar.\n👋 Entrada: '+(cfg.join.enabled?'Ativa':'Desativada')+'\n🚪 Saída: '+(cfg.leave.enabled?'Ativa':'Desativada')+'\n🔎 Convites: '+(cfg.invites.enabled?'Ativos':'Desativados')+'\n💎 Boost: '+(cfg.boost.enabled?'Ativo':'Desativado')));
  c.addActionRowComponents(row(button('open:join','Boas-vindas','👋'),button('open:leave','Saída','🚪')));
  c.addActionRowComponents(row(button('open:invites','Convites','🔎'),button('open:boost','Boosts','💎')));
 }else if(kind==='invites'||kind==='boost'){
  const v=cfg[kind],isBoost=kind==='boost';
  c.addTextDisplayComponents(text((isBoost?'### 💎 CENTRAL DE BOOSTS':'### 🔎 CENTRAL DE CONVITES')+'\n'+(isBoost?'Agradeça automaticamente quem impulsionar o servidor.':'Registre quem convidou cada novo membro e acompanhe o código utilizado.')+'\n\n**Status:** '+(v.enabled?'🟢 Ativo':'⚪ Desativado')+(isBoost?'\n**Canal de agradecimento:** ':'\n**Canal de registro:** ')+(isBoost?(v.channelId?'<#'+v.channelId+'>':'Não configurado'):(v.logChannelId?'<#'+v.logChannelId+'>':'Não configurado'))+(isBoost?'\n**Canal de logs:** '+(v.logChannelId?'<#'+v.logChannelId+'>':'Não configurado'):'')+'\n**Mensagem:** Personalizável\n**Variáveis:** '+(isBoost?'{membro}, {servidor}, {boosts}':'{membro}, {convidador}, {codigo}, {usos}')));
  if(isBoost){
   c.addActionRowComponents(row(new D.ChannelSelectMenuBuilder().setCustomId('wel:channel:boost').setPlaceholder('💎 Canal de agradecimento').addChannelTypes(D.ChannelType.GuildText)));
   c.addActionRowComponents(row(new D.ChannelSelectMenuBuilder().setCustomId('wel:logchannel:boost').setPlaceholder('📋 Canal de logs do Boost').addChannelTypes(D.ChannelType.GuildText)));
  }else{
   c.addActionRowComponents(row(new D.ChannelSelectMenuBuilder().setCustomId('wel:logchannel:invites').setPlaceholder('🔎 Canal onde os convites serão registrados').addChannelTypes(D.ChannelType.GuildText)));
  }
  c.addActionRowComponents(row(button('toggle:'+kind,v.enabled?'Desativar sistema':'Ativar sistema','🔌',v.enabled?D.ButtonStyle.Danger:D.ButtonStyle.Success),button('message:'+kind,'Personalizar mensagem','✏️')));
  c.addActionRowComponents(row(button('back','Voltar ao painel','↩️')));

 }else{
  const v=cfg[kind],join=kind==='join';
  c.addTextDisplayComponents(text('### '+(join?'👋 Boas-vindas':'🚪 Saída')+'\n**Status:** '+(v.enabled?'Ativo':'Desativado')+'\n**Canal:** '+(v.channelId?'<#'+v.channelId+'>':'Não configurado')+'\n**Variáveis:** {membro}, {nome}, {servidor}, {total}\n**Título:** '+v.title+'\n**Cor:** '+v.color+' • Avatar: '+(v.avatar?'Sim':'Não')+' • Banner: '+(v.banner?'Sim':'Não')));
  c.addActionRowComponents(row(new D.ChannelSelectMenuBuilder().setCustomId('wel:channel:'+kind).setPlaceholder('📢 Selecionar canal').addChannelTypes(D.ChannelType.GuildText)));
  if(join){c.addTextDisplayComponents(text('**Cargo automático:** '+(v.roleId?'<@&'+v.roleId+'>':'Não configurado')));c.addActionRowComponents(row(new D.RoleSelectMenuBuilder().setCustomId('wel:role:join').setPlaceholder('Selecionar cargo de entrada').setMinValues(0).setMaxValues(1)));}
  c.addActionRowComponents(row(button('toggle:'+kind,v.enabled?'Desativar':'Ativar','🔌'),button('message:'+kind,'Editar mensagem','✏️'),button('visual:'+kind,'Visual e GIF','🎨')));
  c.addActionRowComponents(row(button('avatar:'+kind,'Avatar','👤'),button('banner:'+kind,'Banner','🖼️'),button('preview:'+kind,'Prévia','👁️'),button('test:'+kind,'Enviar teste','📨')));
  c.addActionRowComponents(row(button('back','Voltar','↩️')));
 }
 return {components:[c],flags:MessageFlags.IsComponentsV2|MessageFlags.Ephemeral,allowedMentions:{parse:[]}};
}
function modal(kind,action,v){
 const m=new D.ModalBuilder().setCustomId('wel:save'+action+':'+kind).setTitle(action==='message'?'Editar mensagem':'Configurar visual');
 const field=(id,label,value,max,required=true,paragraph=false)=>{const t=new D.TextInputBuilder().setCustomId(id).setLabel(label).setStyle(paragraph?D.TextInputStyle.Paragraph:D.TextInputStyle.Short).setMaxLength(max).setRequired(required);if(value)t.setValue(value);return row(t);};
 if(action==='message'&&(kind==='invites'||kind==='boost'))m.addComponents(field('message','Mensagem (variáveis disponíveis)',v.message,1000,true,true));
 else if(action==='message')m.addComponents(field('title','Título',v.title,100),field('message','Mensagem (variáveis no painel)',v.message,1000,true,true));
 else{m.addComponents(field('color','Cor hexadecimal',v.color,7));m.addLabelComponents(new D.LabelBuilder().setLabel('Anexar banner GIF (opcional)').setDescription('Envie o GIF direto pelo Discord. Máximo 6 MB.').setFileUploadComponent(new D.FileUploadBuilder().setCustomId('gif_file').setMinValues(0).setMaxValues(1).setRequired(false)));}
 return m;
}
function save(g,kind,patch,client){const cfg=normalizeWelcome(g.settings.welcome);g.settings.welcome=normalizeWelcome({...cfg,[kind]:{...cfg[kind],...patch}});g.welcomeEditedRevision=g.siteConfigRevision||0;store.save();require('./site-sync').requestUpdate(client);}
async function handle(i){
 const slash=i.isChatInputCommand()&&i.commandName==='boasvindas',custom=i.customId||'';
 if(!slash&&!custom.startsWith('wel:'))return false;
 if(!i.memberPermissions?.has(PermissionFlagsBits.Administrator)){await i.reply({content:'Somente administradores.',flags:MessageFlags.Ephemeral});return true;}
 try{const g=store.get(i.guildId);if(slash){await i.reply(panel(g));return true;}
 const [,action,kind]=custom.split(':');if(action==='back'){await i.update({...panel(g),flags:MessageFlags.IsComponentsV2});return true;}
 if(!['join','leave','invites','boost'].includes(kind))throw Error('Sistema inválido.');
 const v=normalizeWelcome(g.settings.welcome)[kind];
 if(action==='open'){await i.update({...panel(g,kind),flags:MessageFlags.IsComponentsV2});return true;}
 if(action==='message'||action==='visual'){await i.showModal(modal(kind,action,v));return true;}
 if((kind==='invites'||kind==='boost')&&(action==='preview'||action==='test'||action==='visual'||action==='avatar'||action==='banner'||action==='role'))throw Error('Ação não disponível para este recurso.');
 if(action==='preview'){await i.deferReply({flags:MessageFlags.Ephemeral});const m=await i.guild.members.fetch(i.user.id);await i.editReply(await messagePayload(m,kind,v,true));return true;}
 if(action==='test'){await i.deferReply({flags:MessageFlags.Ephemeral});await send(await i.guild.members.fetch(i.user.id),kind,true);await i.editReply('Mensagem de teste enviada ao canal.');return true;}
 let patch;
 if(action==='channel'||action==='logchannel'){const c=await i.guild.channels.fetch(i.values[0]);if(!c||c.guildId!==i.guildId||c.type!==D.ChannelType.GuildText)throw Error('Canal inválido.');patch=action==='logchannel'?{logChannelId:c.id}:{channelId:c.id};}
 else if(action==='role'&&kind==='join'){const id=i.values[0];if(id){const role=await i.guild.roles.fetch(id);if(!role||role.id===i.guildId||role.managed||!role.editable||role.permissions.has(PermissionFlagsBits.Administrator))throw Error('Escolha um cargo atribuível abaixo do Nero e sem permissão de administrador.');}patch={roleId:id||null};}
 else if(action==='toggle')patch={enabled:!v.enabled};
 else if(action==='avatar'||action==='banner')patch={[action]:!v[action]};
 else if(action==='savemessage')patch=(kind==='invites'||kind==='boost')?{message:i.fields.getTextInputValue('message')}:{title:i.fields.getTextInputValue('title'),message:i.fields.getTextInputValue('message')};
 else if(action==='savevisual'){const attachment=i.fields.getUploadedFiles('gif_file')?.first();let gif=v.gif||null;if(attachment){await i.deferReply({flags:MessageFlags.Ephemeral});if(attachment.size>6*1024*1024)throw Error('O GIF deve ter no máximo 6 MB.');if(attachment.contentType&&attachment.contentType.toLowerCase()!=='image/gif')throw Error('Anexe um arquivo GIF válido.');const downloaded=await fetch(attachment.url,{signal:AbortSignal.timeout(20000)});if(!downloaded.ok)throw Error('Falha ao baixar GIF do Discord (HTTP '+downloaded.status+').');const bytes=Buffer.from(await downloaded.arrayBuffer());if(!['GIF87a','GIF89a'].includes(bytes.subarray(0,6).toString()))throw Error('O arquivo não é um GIF válido.');const base=String(process.env.NERO_BOT_API||process.env.CENTRAL_API_URL||'').trim().replace(/\/+$/,'').replace(/\/api$/i,'');const secret=String(process.env.BOT_SYNC_SECRET||'').trim();if(!base||!secret)throw Error('Integração NERO SITE não configurada na Discloud.');const response=await fetch(base+'/api/image-upload?guildId='+encodeURIComponent(i.guildId),{method:'POST',headers:{'Content-Type':'application/json','X-Bot-Secret':secret},body:JSON.stringify({fileName:attachment.name||'banner.gif',mimeType:'image/gif',data:bytes.toString('base64'),purpose:'boas-vindas-'+kind}),signal:AbortSignal.timeout(35000)});const result=await response.json().catch(()=>({}));if(!response.ok||!result.url)throw Error(result.error||'Falha ao salvar GIF (HTTP '+response.status+').');gif=result.url;}patch={color:i.fields.getTextInputValue('color'),gif};}
 else throw Error('Ação inválida.');
 save(g,kind,patch,i.client);
 if(i.deferred)await i.editReply(panel(g,kind));else if(i.isModalSubmit())await i.reply(panel(g,kind));else await i.update({...panel(g,kind),flags:MessageFlags.IsComponentsV2});
 }catch(e){if(i.deferred)await i.editReply('⚠️ '+e.message);else if(!i.replied)await i.reply({content:'⚠️ '+e.message,flags:MessageFlags.Ephemeral});}
 return true;
}
module.exports={command,install,handle,render,messagePayload,grantJoinRole,detectInvite,refreshInvites,boostEvent};
