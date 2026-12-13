'use strict';
const {Events,SlashCommandBuilder,PermissionFlagsBits,MessageFlags,EmbedBuilder,AttachmentBuilder}=require('discord.js');
const store=require('./store'),{normalizeWelcome}=require('./bot-config-schema');
const D=require('discord.js');
const command=new SlashCommandBuilder().setName('boasvindas').setDescription('Abrir configuração de entrada e saída V2').setDefaultMemberPermissions(PermissionFlagsBits.Administrator);
function render(template,member,kind){
 const clean=x=>String(x??'').replaceAll('@','@\u200b');
 const values={membro:'<@'+member.id+'>',nome:clean(member.user.username),servidor:clean(member.guild.name),total:String(member.guild.memberCount)};
 return template.replace(/\{(membro|nome|servidor|total)\}/g,(_,k)=>values[k]);
}
async function messagePayload(member,kind,cfg,test=false){
 const mention='<@'+member.id+'>',message=render(cfg.message,member,kind),join=kind==='join';
 const name=D.escapeMarkdown(String(member.user.globalName||member.user.username)).replaceAll('@','@\u200b');
 const total=Number.isSafeInteger(member.guild.memberCount)?String(member.guild.memberCount):'Indisponível';
 const title=D.escapeMarkdown(String(cfg.title|| (join?'Bem-vindo(a)!':'Até logo!')).replaceAll('@','@\u200b'));
 const c=new D.ContainerBuilder().setAccentColor(parseInt(cfg.color.slice(1),16)),files=[];
 const body=(test?'**👁️ PRÉVIA • TESTE**\n':'')+'## '+(join?'👋 ':'🚪 ')+title+'\n'+(message.includes(mention)?message:mention+' • '+message)+'\n\n**👤 Membro:** '+name+'\n**👥 Total de membros:** '+total;
 c.addTextDisplayComponents(new D.TextDisplayBuilder().setContent(body));
 let image;
 if(cfg.banner){try{const card=await require('./welcome-card').welcomeCard(member,kind,cfg);files.push(new AttachmentBuilder(card,{name:'nero-member.png'}));image='attachment://nero-member.png';}catch(e){console.warn('[Nero cartão]',e.message);}}
 if(!image&&cfg.avatar)image=member.user.displayAvatarURL({extension:'png',size:256});
 if(image||cfg.gif&&cfg.banner){c.addSeparatorComponents(new D.SeparatorBuilder().setDivider(true).setSpacing(D.SeparatorSpacingSize.Small));const items=[];if(image)items.push(new D.MediaGalleryItemBuilder().setURL(image).setDescription(join?'Cartão de boas-vindas':'Cartão de saída'));if(cfg.gif&&cfg.banner)items.push(new D.MediaGalleryItemBuilder().setURL(cfg.gif).setDescription('Banner personalizado'));c.addMediaGalleryComponents(new D.MediaGalleryBuilder().addItems(...items));}
 return {components:[c],files,flags:MessageFlags.IsComponentsV2,allowedMentions:{parse:[],users:!test?[member.id]:[]}};
}
async function send(member,kind,test=false){
 const cfg=normalizeWelcome(store.get(member.guild.id).settings.welcome)[kind];
 if(!cfg.enabled||!cfg.channelId){if(test)throw Error('Ative e configure o canal no Discord.');return;}
 const channel=await member.guild.channels.fetch(cfg.channelId);
 if(!channel?.isTextBased()||channel.guildId!==member.guild.id||!channel.send)throw Error('Canal inválido.');
 await channel.send(await messagePayload(member,kind,cfg,test));
}
async function grantJoinRole(member){
 const cfg=normalizeWelcome(store.get(member.guild.id).settings.welcome).join;
 if(!cfg.enabled||!cfg.roleId)return;
 const role=await member.guild.roles.fetch(cfg.roleId);
 if(!role||role.id===member.guild.id||role.managed||!role.editable||role.permissions.has(PermissionFlagsBits.Administrator))throw Error('Cargo de entrada indisponível ou não atribuível.');
 await member.roles.add(role,'Nero: cargo automático de entrada');
}
function install(client){
 client.on(Events.GuildMemberAdd,async member=>{if(member.user?.bot)return;try{await grantJoinRole(member);}catch(e){console.warn('[Nero cargo de entrada]',e.message);}try{await send(member,'join');}catch(e){console.warn('[Nero entrada]',e.message);}});
 client.on(Events.GuildMemberRemove,member=>{if(member.user?.bot)return;send(member,'leave').catch(e=>console.warn('[Nero saída]',e.message));});
}
const row=(...components)=>new D.ActionRowBuilder().addComponents(...components);
const button=(key,label,emoji,style=D.ButtonStyle.Secondary)=>new D.ButtonBuilder().setCustomId('wel:'+key).setLabel(label).setEmoji(emoji).setStyle(style);
const text=s=>new D.TextDisplayBuilder().setContent(s);
function panel(g,kind){
 const cfg=normalizeWelcome(g.settings.welcome),c=new D.ContainerBuilder().setAccentColor(0xdc2626);
 c.addTextDisplayComponents(text('## 👋 NERO | BOAS-VINDAS E SAÍDA V2'));
 if(!kind){c.addTextDisplayComponents(text('Escolha o sistema para configurar.\n👋 Entrada: '+(cfg.join.enabled?'Ativa':'Desativada')+'\n🚪 Saída: '+(cfg.leave.enabled?'Ativa':'Desativada')));c.addActionRowComponents(row(button('open:join','Boas-vindas','👋'),button('open:leave','Saída','🚪')));}
 else{const v=cfg[kind];c.addTextDisplayComponents(text('### '+(kind==='join'?'👋 Boas-vindas':'🚪 Saída')+'\n**Status:** '+(v.enabled?'Ativo':'Desativado')+'\n**Canal:** '+(v.channelId?'<#'+v.channelId+'>':'Não configurado')+'\n**Variáveis:** {membro}, {nome}, {servidor}, {total}\n**Título:** '+v.title+'\n**Cor:** '+v.color+' • Avatar: '+(v.avatar?'Sim':'Não')+' • Banner: '+(v.banner?'Sim':'Não')));
 c.addActionRowComponents(row(new D.ChannelSelectMenuBuilder().setCustomId('wel:channel:'+kind).setPlaceholder('📢 Selecionar canal').addChannelTypes(D.ChannelType.GuildText)));
 if(kind==='join'){c.addTextDisplayComponents(text('**Cargo automático:** '+(v.roleId?'<@&'+v.roleId+'>':'Não configurado')));c.addActionRowComponents(row(new D.RoleSelectMenuBuilder().setCustomId('wel:role:join').setPlaceholder('Selecionar cargo de entrada').setMinValues(0).setMaxValues(1)));}
 c.addActionRowComponents(row(button('toggle:'+kind,v.enabled?'Desativar':'Ativar','🔌'),button('message:'+kind,'Editar mensagem','✏️'),button('visual:'+kind,'Visual e GIF','🎨')));
 c.addActionRowComponents(row(button('avatar:'+kind,'Avatar','👤'),button('banner:'+kind,'Banner','🖼️'),button('preview:'+kind,'Prévia','👁️'),button('test:'+kind,'Enviar teste','📨')));
 c.addActionRowComponents(row(button('back','Voltar','↩️')));}
 return {components:[c],flags:MessageFlags.IsComponentsV2|MessageFlags.Ephemeral,allowedMentions:{parse:[]}};
}
function modal(kind,action,v){
 const m=new D.ModalBuilder().setCustomId('wel:save'+action+':'+kind).setTitle(action==='message'?'Editar mensagem':'Configurar visual');
 const field=(id,label,value,max,required=true,paragraph=false)=>{const t=new D.TextInputBuilder().setCustomId(id).setLabel(label).setStyle(paragraph?D.TextInputStyle.Paragraph:D.TextInputStyle.Short).setMaxLength(max).setRequired(required);if(value)t.setValue(value);return row(t);};
 if(action==='message')m.addComponents(field('title','Título',v.title,100),field('message','Mensagem (variáveis no painel)',v.message,1000,true,true));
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
 if(!['join','leave'].includes(kind))throw Error('Sistema inválido.');
 const v=normalizeWelcome(g.settings.welcome)[kind];
 if(action==='open'){await i.update({...panel(g,kind),flags:MessageFlags.IsComponentsV2});return true;}
 if(action==='message'||action==='visual'){await i.showModal(modal(kind,action,v));return true;}
 if(action==='preview'){await i.deferReply({flags:MessageFlags.Ephemeral});const m=await i.guild.members.fetch(i.user.id);await i.editReply(await messagePayload(m,kind,v,true));return true;}
 if(action==='test'){await i.deferReply({flags:MessageFlags.Ephemeral});await send(await i.guild.members.fetch(i.user.id),kind,true);await i.editReply('Mensagem de teste enviada ao canal.');return true;}
 let patch;
 if(action==='channel'){const c=await i.guild.channels.fetch(i.values[0]);if(!c||c.guildId!==i.guildId||c.type!==D.ChannelType.GuildText)throw Error('Canal inválido.');patch={channelId:c.id};}
 else if(action==='role'&&kind==='join'){const id=i.values[0];if(id){const role=await i.guild.roles.fetch(id);if(!role||role.id===i.guildId||role.managed||!role.editable||role.permissions.has(PermissionFlagsBits.Administrator))throw Error('Escolha um cargo atribuível abaixo do Nero e sem permissão de administrador.');}patch={roleId:id||null};}
 else if(action==='toggle')patch={enabled:!v.enabled};
 else if(action==='avatar'||action==='banner')patch={[action]:!v[action]};
 else if(action==='savemessage')patch={title:i.fields.getTextInputValue('title'),message:i.fields.getTextInputValue('message')};
 else if(action==='savevisual'){const attachment=i.fields.getUploadedFiles('gif_file')?.first();let gif=v.gif||null;if(attachment){await i.deferReply({flags:MessageFlags.Ephemeral});if(attachment.size>6*1024*1024)throw Error('O GIF deve ter no máximo 6 MB.');if(attachment.contentType&&attachment.contentType.toLowerCase()!=='image/gif')throw Error('Anexe um arquivo GIF válido.');const downloaded=await fetch(attachment.url,{signal:AbortSignal.timeout(20000)});if(!downloaded.ok)throw Error('Falha ao baixar GIF do Discord (HTTP '+downloaded.status+').');const bytes=Buffer.from(await downloaded.arrayBuffer());if(!['GIF87a','GIF89a'].includes(bytes.subarray(0,6).toString()))throw Error('O arquivo não é um GIF válido.');const base=String(process.env.NERO_BOT_API||process.env.CENTRAL_API_URL||'').trim().replace(/\\/+$/,'').replace(/\\/api$/i,'');const secret=String(process.env.BOT_SYNC_SECRET||'').trim();if(!base||!secret)throw Error('Integração NERO SITE não configurada na Discloud.');const response=await fetch(base+'/api/image-upload?guildId='+encodeURIComponent(i.guildId),{method:'POST',headers:{'Content-Type':'application/json','X-Bot-Secret':secret},body:JSON.stringify({fileName:attachment.name||'banner.gif',mimeType:'image/gif',data:bytes.toString('base64'),purpose:'boas-vindas-'+kind}),signal:AbortSignal.timeout(35000)});const result=await response.json().catch(()=>({}));if(!response.ok||!result.url)throw Error(result.error||'Falha ao salvar GIF (HTTP '+response.status+').');gif=result.url;}patch={color:i.fields.getTextInputValue('color'),gif};}
 else throw Error('Ação inválida.');
 save(g,kind,patch,i.client);
 if(i.deferred)await i.editReply(panel(g,kind));else if(i.isModalSubmit())await i.reply(panel(g,kind));else await i.update({...panel(g,kind),flags:MessageFlags.IsComponentsV2});
 }catch(e){if(i.deferred)await i.editReply('⚠️ '+e.message);else if(!i.replied)await i.reply({content:'⚠️ '+e.message,flags:MessageFlags.Ephemeral});}
 return true;
}
module.exports={command,install,handle,render,messagePayload,grantJoinRole};
