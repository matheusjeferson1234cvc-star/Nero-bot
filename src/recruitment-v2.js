'use strict';
const panelGif=require('./panel-gif');
const {sendDM}=require('./private-message');
const dmCards=require('./panel-cards');
const ready=require('./ready');

const D = require('discord.js');
const store = require('./store');
const guard = require('./resource-guard');
const siteSync = require('./site-sync');
const path = require('node:path');

const P = D.PermissionFlagsBits;
const B = D.ButtonStyle;
const V2 = D.MessageFlags.IsComponentsV2;
const EPHEMERAL = D.MessageFlags.Ephemeral;
const MAX_QUESTIONS = 30;
const MAX_IMAGE_SIZE = 8 * 1024 * 1024;

const QUESTIONS = [
  'Explique a diferença entre IC e OOC e dê um exemplo de cada.',
  'O que caracteriza RDM?',
  'O que caracteriza VDM?',
  'Explique metagaming e como evitá-lo.',
  'O que é powergaming?',
  'O que significa valorizar a própria vida (Fear RP)?',
  'O que é amor à vida no RP?',
  'O que é combat logging?',
  'O que é dark RP e quais limites devem ser respeitados?',
  'O que é revenge kill (RK)?',
  'O que caracteriza fail RP?',
  'O que é anti-RP?',
  'Como deve ocorrer uma abordagem com contexto de RP?',
  'Como agir diante de uma interação que parece violar as regras?',
  'Por que separar conflitos OOC das situações IC?',
  'O que é safe zone?',
  'Como usar corretamente /me e /do?',
  'Por que manter coerência com a história do personagem?',
  'Como proceder ao perceber que cometeu uma infração?',
  'Por que conhecer as regras é essencial para um RP justo?'
];

const timers = new Map();
const candidateLocks = new Set();

function state(guildId) {
  const root = store.get(guildId);
  if (!root.recruitmentV2) {
    root.recruitmentV2 = {
      open: true,
      categoryId: null,
      reportChannelId: null,
      announcementChannelId: null,
      approvedRoleIds: [],
      removeRoleIds: [],
      recruiterRoleId: null,
      requireImage: true,
      questions: QUESTIONS.slice(),
      panel: null,
      applications: {}
    };
    store.save();
  }
  const s = root.recruitmentV2;
  if (typeof s.open !== 'boolean') s.open = true;
  s.categoryId = s.categoryId || null;
  s.reportChannelId = s.reportChannelId || s.logChannelId || null;
  s.announcementChannelId = s.announcementChannelId || null;
  s.approvedRoleIds = Array.isArray(s.approvedRoleIds) ? s.approvedRoleIds : [];
  s.removeRoleIds = Array.isArray(s.removeRoleIds) ? s.removeRoleIds : [];
  s.recruiterRoleId = s.recruiterRoleId || (Array.isArray(s.reviewRoles) ? s.reviewRoles[0] : null) || null;
  s.requireImage = Boolean(s.requireImage);
  s.bannerUrl = typeof s.bannerUrl === 'string' && /^https:\/\//i.test(s.bannerUrl) && s.bannerUrl.length <= 500 ? s.bannerUrl : null;
  s.questions = Array.isArray(s.questions) ? s.questions.filter(q => typeof q === 'string' && q.trim().length >= 5).slice(0, MAX_QUESTIONS) : QUESTIONS.slice();
  s.applications = s.applications && typeof s.applications === 'object' ? s.applications : {};
  return s;
}

function saveSettings(s, guildId, client) {
  s.updatedAt = new Date().toISOString();
  store.save();
  siteSync.requestRecruitmentUpdate(client, guildId);
  refreshPublicPanel(client, guildId, s).catch(error => console.warn('[Recrutamento] Configuração salva; atualização do painel pendente:', error.message));
}

async function refreshPublicPanel(client, guildId, s) {
  if (!s.panel?.channelId || !s.panel?.messageId) return false;
  const guild = client.guilds.cache.get(guildId);
  if (!guild) return false;
  const channelId=s.panel.channelId,messageId=s.panel.messageId;
  const channel = await guild.channels.fetch(channelId).catch(e => {guard.clearOnError(guild,'channel',channelId,e);return null;});
  if (!channel?.isTextBased()) return false;
  const message = await channel.messages.fetch(messageId).catch(e => {guard.clearOnError(guild,'message',messageId,e,channelId);return null;});
  if (!message || message.author?.id !== client.user.id) return false;
  await message.edit({ ...publicPanel(s, guild), attachments: [] });
  return true;
}

const validId = value => /^\d{15,25}$/.test(String(value || ''));
const safe = value => String(value ?? '').replace(/@/g, '@​').replace(/[<>]/g, '').slice(0, 1800);
const mentionRole = id => id ? '<@&' + id + '>' : 'Não definido';
const mentionChannel = id => id ? '<#' + id + '>' : 'Não definido';
const row = (...components) => new D.ActionRowBuilder().addComponents(...components);
const text = content => new D.TextDisplayBuilder().setContent(content);
const separator = () => new D.SeparatorBuilder().setDivider(true).setSpacing(D.SeparatorSpacingSize.Small);
const button = (id, label, style = B.Secondary, disabled = false) =>
  new D.ButtonBuilder().setCustomId('recruit:' + id).setLabel(label).setStyle(style).setDisabled(disabled);

function container(title, body, accent = 0x3978c7, rows = []) {
  const c = new D.ContainerBuilder().setAccentColor(accent);
  c.addTextDisplayComponents(text('## ' + title));
  c.addSeparatorComponents(separator());
  c.addTextDisplayComponents(text(body));
  for (const r of rows) c.addActionRowComponents(r);
  return { components: [c], flags: V2 | EPHEMERAL, allowedMentions: { parse: [] } };
}


function updateView(i, payload) {
  const { flags, ...rest } = payload;
  return i.update({ ...rest, flags: V2 });
}

function publicPanel(s, guild) {
  const c = new D.ContainerBuilder().setAccentColor(0xc83b46);

  const bannerItem = new D.MediaGalleryItemBuilder().setDescription('Banner RECRUTAMENTO');
  if (s.bannerUrl) bannerItem.setURL(s.bannerUrl);
  else bannerItem.setURL('attachment://org-recrutamento-banner.gif');
  c.addMediaGalleryComponents(new D.MediaGalleryBuilder().addItems(bannerItem));
  const serverIcon = guild.iconURL({ extension: 'png', size: 256 });
  const icon = serverIcon || 'https://cdn.discordapp.com/embed/avatars/0.png';
  const section = new D.SectionBuilder()
    .addTextDisplayComponents(
      text('# 📋 | Central de Recrutamento'),
      text('**' + safe(guild.name) + '**\nBem-vindo ao **Sistema Oficial de Recrutamento**.\nSe deseja ingressar na organização, clique abaixo para iniciar sua inscrição.\n⏰ Você terá 1 minuto para responder cada pergunta.')
    )
    .setThumbnailAccessory(new D.ThumbnailBuilder().setURL(icon).setDescription(serverIcon ? 'Ícone do servidor' : 'Nero Bot'));
  c.addSectionComponents(section);
  c.addSeparatorComponents(separator());
  c.addActionRowComponents(row(
    button('apply', '📝 Iniciar inscrição', B.Success),
    button('settings', '⚙️')
  ));
  c.addSeparatorComponents(separator());
  c.addTextDisplayComponents(text('-# 🤖 Organizações • Roleplay | Desenvolvido por Cetus'));
  const payload = { components: [c], flags: V2, allowedMentions: { parse: [] } };
  if (!s.bannerUrl) payload.files = [panelGif('recrutamento','org-recrutamento-banner.gif')];
  return payload;
}

function settingsMenu(s) {
  const c = new D.ContainerBuilder().setAccentColor(0x7b61b8);
  c.addTextDisplayComponents(text('## ⚙️ Configuração do Recrutamento'));
  c.addSeparatorComponents(separator());
  c.addTextDisplayComponents(text(
    'Gerencie o sistema de recrutamento através das opções abaixo.\n\n' +
    '**Status atual:** ' + (s.open ? '🟢 Formulário aberto' : '🔴 Formulário fechado') + '\n' +
    '**Perguntas:** ' + s.questions.length + '/' + MAX_QUESTIONS
  ));
  c.addActionRowComponents(row(button('status', '⚙️ Configuração', B.Secondary)));
  c.addActionRowComponents(row(button('define', '🛠️ Definir configurações', B.Primary)));
  c.addActionRowComponents(row(button('questions', '❓ Gerenciar perguntas', B.Secondary)));
  c.addActionRowComponents(row(button('banner', '🖼️ Banner do painel', B.Secondary)));
  c.addActionRowComponents(row(button('toggle', s.open ? 'Fechar recrutamento' : 'Reabrir recrutamento', s.open ? B.Danger : B.Success)));
  c.addSeparatorComponents(separator());
  c.addTextDisplayComponents(text(
    '⚙️ Configuração — visualize o status atual.\n' +
    '❓ Perguntas — gerencie as perguntas.\n' +
    '🛠️ Definir configurações — altere os canais e cargos do sistema.'
  ));
  return { components: [c], flags: V2 | EPHEMERAL, allowedMentions: { parse: [] } };
}

function defineSettings(s, page = 'channels') {
  // O Discord permite no máximo cinco Action Rows por mensagem.
  // Os seis seletores nativos ficam em duas telas da mesma mensagem efêmera:
  // canais (3 seletores) e cargos (3 seletores + botões na segunda tela).
  if (page === 'roles') {
    const roles = new D.ContainerBuilder().setAccentColor(0x7161b5);
    roles.addTextDisplayComponents(text('## 🎖️ Cargos e opções'));
    roles.addSeparatorComponents(separator());
    roles.addTextDisplayComponents(text(
      '**🎖️ Cargo de aprovado**\n' +
      (s.approvedRoleIds.length ? s.approvedRoleIds.map(mentionRole).join(', ') : 'Não definido') + '\n\n' +
      '**🕸️ Cargos removidos ao aprovar**\n' +
      (s.removeRoleIds.length ? s.removeRoleIds.map(mentionRole).join(', ') : 'Nenhum cargo configurado') + '\n\n' +
      '**🛡️ Equipe de Recrutamento**\n' + mentionRole(s.recruiterRoleId) + '\n\n' +
      '**🖼️ Exigência de imagem no formulário**\n' +
      (s.requireImage ? '🟢 Ativada' : '🔴 Desativada') + '\n' +
      'Quando ativa, o candidato precisa enviar uma imagem pelo campo FileUpload do modal de inscrição.'
    ));

    const approvedPicker = new D.RoleSelectMenuBuilder()
      .setCustomId('recruit:pick:approved')
      .setPlaceholder('🎖️ Selecione os cargos de aprovado')
      .setMinValues(0)
      .setMaxValues(20);
    const removePicker = new D.RoleSelectMenuBuilder()
      .setCustomId('recruit:pick:remove')
      .setPlaceholder('🗑️ Selecione os cargos a remover')
      .setMinValues(0)
      .setMaxValues(20);
    const recruiterPicker = new D.RoleSelectMenuBuilder()
      .setCustomId('recruit:pick:recruiter')
      .setPlaceholder('🛡️ Selecione o cargo de recrutador')
      .setMinValues(0)
      .setMaxValues(1);

    roles.addActionRowComponents(row(approvedPicker));
    roles.addActionRowComponents(row(removePicker));
    roles.addActionRowComponents(row(recruiterPicker));
    roles.addSeparatorComponents(separator());
    roles.addActionRowComponents(row(
      button('imageToggle', s.requireImage ? '🖼️ Desativar exigência' : '🖼️ Ativar exigência', s.requireImage ? B.Danger : B.Success),
      button('define:channels', '📁 Canais', B.Secondary),
      button('settings', '↩️ Voltar', B.Secondary)
    ));

    return {
      components: [roles],
      flags: V2 | EPHEMERAL,
      allowedMentions: { parse: [] }
    };
  }

  const channels = new D.ContainerBuilder().setAccentColor(0x3978c7);
  channels.addTextDisplayComponents(text('## 🛠️ Definir Configurações'));
  channels.addSeparatorComponents(separator());
  channels.addTextDisplayComponents(text(
    'Configure os canais utilizados pelo sistema de recrutamento.\n\n' +
    '**📁 Categoria dos recrutamentos**\n' + mentionChannel(s.categoryId) + '\n\n' +
    '**📄 Canal de relatórios**\n' + mentionChannel(s.reportChannelId) + '\n\n' +
    '**📢 Canal de anúncios**\n' + mentionChannel(s.announcementChannelId)
  ));

  const categoryPicker = new D.ChannelSelectMenuBuilder()
    .setCustomId('recruit:pick:category')
    .setPlaceholder('📁 Selecione a categoria')
    .setMinValues(0)
    .setMaxValues(1)
    .setChannelTypes(D.ChannelType.GuildCategory);
  const reportPicker = new D.ChannelSelectMenuBuilder()
    .setCustomId('recruit:pick:reports')
    .setPlaceholder('📄 Selecione o canal de relatórios')
    .setMinValues(0)
    .setMaxValues(1)
    .setChannelTypes(D.ChannelType.GuildText, D.ChannelType.GuildAnnouncement);
  const announcementPicker = new D.ChannelSelectMenuBuilder()
    .setCustomId('recruit:pick:announcements')
    .setPlaceholder('📢 Selecione o canal de anúncios')
    .setMinValues(0)
    .setMaxValues(1)
    .setChannelTypes(D.ChannelType.GuildText, D.ChannelType.GuildAnnouncement);

  channels.addActionRowComponents(row(categoryPicker));
  channels.addActionRowComponents(row(reportPicker));
  channels.addActionRowComponents(row(announcementPicker));
  channels.addSeparatorComponents(separator());
  channels.addActionRowComponents(row(
    button('settings', '↩️ Voltar', B.Secondary),
    button('define:roles', '🎖️ Cargos e opções', B.Primary)
  ));

  return {
    components: [channels],
    flags: V2 | EPHEMERAL,
    allowedMentions: { parse: [] }
  };
}

function statusView(s) {
  return container('⚙️ Configuração do Recrutamento',
    'Confira abaixo o estado atual do sistema.\n\n' +
    '**📁 Categoria**\n' + mentionChannel(s.categoryId) + '\n\n' +
    '**📡 Canal de relatórios**\n' + mentionChannel(s.reportChannelId) + '\n\n' +
    '**📢 Canal de anúncios**\n' + mentionChannel(s.announcementChannelId) + '\n\n' +
    '**👮 Cargo recrutador**\n' + mentionRole(s.recruiterRoleId) + '\n\n' +
    '**✅ Cargos adicionar ao aprovar**\n' + (s.approvedRoleIds.length ? s.approvedRoleIds.map(mentionRole).join(', ') : 'Não definido') + '\n\n' +
    '**🕸️ Cargos removidos ao aprovar**\n' + (s.removeRoleIds.length ? s.removeRoleIds.map(mentionRole).join(', ') : 'Nenhum cargo configurado') + '\n\n' +
    '**❓ Perguntas**\n' + s.questions.length + '/' + MAX_QUESTIONS,
    0x7161b5,
    [row(button('settings', '↩️ Voltar', B.Secondary))]
  );
}

function questionsView(s, page = 0, notice = '') {
  const pageSize = 25;
  const pages = Math.max(1, Math.ceil(s.questions.length / pageSize));
  const current = Math.max(0, Math.min(pages - 1, Number(page) || 0));
  const start = current * pageSize;
  const c = new D.ContainerBuilder().setAccentColor(0x555b66);
  c.addTextDisplayComponents(text('## ❓ Gerenciar Perguntas'));
  c.addTextDisplayComponents(text(
    'Edite, reorganize ou remova qualquer pergunta. As alterações são salvas no banco do servidor e sincronizadas com o site.\\n\\n' +
    '📋 **Perguntas: ' + s.questions.length + '/' + MAX_QUESTIONS + '** · Página ' + (current + 1) + '/' + pages +
    (notice ? '\\n\\n' + notice : '')
  ));
  if (s.questions.length) {
    const picker = new D.StringSelectMenuBuilder()
      .setCustomId('recruit:qselect:' + current)
      .setPlaceholder('Selecione uma pergunta para editar')
      .setMinValues(1)
      .setMaxValues(1);
    s.questions.slice(start, start + pageSize).forEach((question, offset) => {
      const index = start + offset;
      picker.addOptions({ label: (index + 1) + '. ' + String(question).slice(0, 92), value: String(index), description: 'Abrir opções desta pergunta' });
    });
    c.addActionRowComponents(row(picker));
  }
  c.addSeparatorComponents(separator());
  const controls = [button('qadd', '➕ Adicionar', B.Success)];
  if (s.questions.length) controls.push(button('qremoveLast', '➖ Remover última', B.Danger));
  if (pages > 1) {
    controls.push(button('qpage:' + Math.max(0, current - 1), '◀ Anterior', B.Secondary, current === 0));
    controls.push(button('qpage:' + Math.min(pages - 1, current + 1), 'Próxima ▶', B.Secondary, current === pages - 1));
  }
  controls.push(button('settings', '↩️ Voltar', B.Secondary));
  c.addActionRowComponents(row(...controls.slice(0, 5)));
  return { components: [c], flags: V2 | EPHEMERAL, allowedMentions: { parse: [] } };
}

function questionActionsView(s, index, notice = '') {
  const question = s.questions[index];
  if (typeof question !== 'string') throw new Error('Pergunta não encontrada.');
  const c = new D.ContainerBuilder().setAccentColor(0x7161b5);
  c.addTextDisplayComponents(text('## ✏️ Editar pergunta ' + (index + 1) + '/' + s.questions.length));
  c.addSeparatorComponents(separator());
  c.addTextDisplayComponents(text('**Pergunta atual:**\\n' + safe(question) + (notice ? '\\n\\n' + notice : '')));
  c.addActionRowComponents(row(
    button('qedit:' + index, '✏️ Editar texto', B.Primary),
    button('qremove:' + index, '🗑️ Remover', B.Danger),
    button('qup:' + index, '⬆️ Subir', B.Secondary, index === 0),
    button('qdown:' + index, '⬇️ Descer', B.Secondary, index === s.questions.length - 1),
    button('qpage:' + Math.floor(index / 25), '↩️ Voltar', B.Secondary)
  ));
  return { components: [c], flags: V2 | EPHEMERAL, allowedMentions: { parse: [] } };
}

function modalText(id, label, required, maxLength, paragraph = false, value = null) {
  const input = new D.TextInputBuilder()
    .setCustomId(id)
    .setRequired(required)
    .setMaxLength(maxLength)
    .setStyle(paragraph ? D.TextInputStyle.Paragraph : D.TextInputStyle.Short);
  if (value !== null && value !== undefined && String(value).length) input.setValue(String(value).slice(0, maxLength));
  return new D.LabelBuilder().setLabel(label).setTextInputComponent(input);
}

function candidateModal(s) {
  // O modal usa Labels, formato atual do Discord para combinar campos de texto e upload.
  const m = new D.ModalBuilder()
    .setCustomId('recruit:candidateForm')
    .setTitle('Identificação do candidato');
  const imageUpload = new D.FileUploadBuilder()
    .setCustomId('rpImage')
    .setMinValues(s.requireImage ? 1 : 0)
    .setMaxValues(1)
    .setRequired(s.requireImage);
  m.addLabelComponents(
    modalText('rpName', 'Nome do personagem RP', true, 70),
    modalText('rpId', 'ID do personagem RP', true, 30),
    new D.LabelBuilder()
      .setLabel(s.requireImage ? 'Imagem do personagem RP (obrigatória)' : 'Imagem do personagem RP (opcional)')
      .setDescription('Anexe uma imagem fictícia do personagem. Não envie documentos ou dados pessoais reais.')
      .setFileUploadComponent(imageUpload)
  );
  return m;
}

function questionModal() {
  const m = new D.ModalBuilder().setCustomId('recruit:qaddSubmit').setTitle('Adicionar pergunta');
  m.addLabelComponents(modalText('question', 'Texto da pergunta', true, 900, true));
  return m;
}

function questionEditModal(index, value) {
  const m = new D.ModalBuilder().setCustomId('recruit:qeditSubmit:' + index).setTitle('Editar pergunta ' + (index + 1));
  m.addLabelComponents(modalText('question', 'Texto da pergunta', true, 900, true, value));
  return m;
}

function bannerModal() {
  const upload = new D.FileUploadBuilder().setCustomId('bannerFile').setMinValues(1).setMaxValues(1).setRequired(true);
  const m = new D.ModalBuilder().setCustomId('recruit:bannerSubmit').setTitle('Anexar banner do recrutamento');
  m.addLabelComponents(new D.LabelBuilder().setLabel('Imagem do banner').setDescription('PNG, JPG, WEBP ou GIF · até 8 MB').setFileUploadComponent(upload));
  return m;
}

function bannerView(s, notice = '') {
  const c = new D.ContainerBuilder().setAccentColor(0xc83b46);
  c.addTextDisplayComponents(text('## 🖼️ Banner do recrutamento'));
  c.addSeparatorComponents(separator());
  c.addTextDisplayComponents(text((s.bannerUrl ? '🟢 Banner personalizado ativo.' : '⚪ Banner padrão do Nero ativo.') + (notice ? '\\n\\n' + notice : '') + '\\n\\nAnexe uma imagem para atualizar o painel público. O bot editará a mensagem publicada, sem criar outra.'));
  c.addActionRowComponents(row(button('banner', '📎 Anexar nova imagem', B.Primary), button('bannerDefault', 'Restaurar padrão', B.Danger, !s.bannerUrl), button('settings', '↩️ Voltar', B.Secondary)));
  return { components: [c], flags: V2 | EPHEMERAL, allowedMentions: { parse: [] } };
}

function resultModal(action, applicationId) {
  const m = new D.ModalBuilder().setCustomId('recruit:result:' + action + ':' + applicationId)
    .setTitle(action === 'approve' ? 'Aprovar candidato' : 'Reprovar candidato');
  m.addLabelComponents(
    modalText('grade', 'Nota de 0 a 10', true, 5),
    modalText('observation', 'Observação', true, 500, true)
  );
  return m;
}

function isAdmin(i) {
  return Boolean(i.memberPermissions?.has(P.Administrator));
}
function storeReviewers(guildId,s){
 const data=store.peek(guildId)?.neroInstallation;
 if(!data||!s.recruiterRoleId||data.roles['Equipe de Recrutamento']!==s.recruiterRoleId)return [];
 return ['Resp. Recrutamento','Aux. Recrutamento'].map(n=>data.roles[n]).filter(Boolean);
}
function isReviewer(i, s) {
  return isAdmin(i) || storeReviewers(i.guildId,s).some(id=>i.member?.roles?.cache?.has(id)) || Boolean(s.recruiterRoleId && i.member?.roles?.cache?.has(s.recruiterRoleId));
}
function selectionKey(i) {
  return i.guildId + ':' + i.user.id;
}
function hasUnresolvedApplication(s, userId) {
  return Object.values(s.applications).some(app =>
    app.userId === userId && ['image', 'ready', 'answers', 'pending'].includes(app.status)
  );
}
function startQuestionTimer(guildId, app, channel) {
  clearTimer(app.id);
  const deadline = app.questionDeadline = Date.now() + 60000;
  store.save();
  const timer = setTimeout(async () => {
    const s = state(guildId);
    const live = s.applications[app.id];
    if (!live || live.status !== 'answers' || live.questionDeadline !== deadline) return;
    live.status = 'expired';
    live.expiredAt = Date.now();
    store.save();
    await channel.send('⌛ O tempo de 1 minuto para responder à pergunta terminou. Sua inscrição foi encerrada.').catch(() => {});
    timers.delete(app.id);
  }, 60000);
  timers.set(app.id, timer);
}
function clearTimer(id) {
  const timer = timers.get(id);
  if (timer) clearTimeout(timer);
  timers.delete(id);
}

function recruitmentRequirements(s){return [guard.category(s.categoryId,'Categoria de recrutamento'),guard.channel(s.reportChannelId,'Canal de relatórios',{private:true}),guard.guildPerms('ManageChannels','ManageRoles'),...(s.approvedRoleIds.length?s.approvedRoleIds.map(id=>guard.role(id,'Cargo de aprovado',{editable:true,safe:true})):[guard.role(null,'Cargo de aprovado')]),...s.removeRoleIds.map(id=>guard.role(id,'Cargo a remover',{editable:true})),guard.role(s.recruiterRoleId,'Cargo de recrutador',{optional:true})];}
async function createCandidateTicket(i, client, s, name, rpId, image) {
  if (!s.categoryId) throw new Error('A administração ainda não configurou a categoria dos recrutamentos.');
  const appId = Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const app = {
    id: appId,
    userId: i.user.id,
    name,
    rpId,
    imageUrl: image?.url || null,
    questions: s.questions.slice(),
    answers: [],
    status: 'ready',
    questionIndex: 0,
    createdAt: Date.now(),
    questionDeadline: null
  };
  const category = await i.guild.channels.fetch(s.categoryId);
  if (!category || category.type !== D.ChannelType.GuildCategory || category.guildId !== i.guild.id) throw new Error('A categoria de recrutamento não é válida.');
  const access = [P.ViewChannel, P.SendMessages, P.ReadMessageHistory, P.AttachFiles];
  const allowedRoles = s.recruiterRoleId ? [s.recruiterRoleId,...storeReviewers(i.guildId,s)] : [];
  const denied = new Set();
  for (const role of i.guild.roles.cache.values()) if (role.id !== i.guild.id && !allowedRoles.includes(role.id) && role.permissions.has(P.ViewChannel)) denied.add(role.id);
  for (const [roleId, overwrite] of category.permissionOverwrites.cache) if (roleId !== i.guild.id && !allowedRoles.includes(roleId) && overwrite.allow.has(P.ViewChannel)) denied.add(roleId);
  if (denied.size + allowedRoles.length + 3 > 100) throw new Error('A categoria de recrutamento possui permissões demais. Use uma categoria privada sem cargos públicos.');
  const overwrites = [
    { id: i.guild.id, deny: [P.ViewChannel] },
    ...Array.from(denied, id => ({ id, deny: [P.ViewChannel] })),
    { id: client.user.id, allow: [...access, P.ManageChannels, P.ManageRoles] },
    { id: i.user.id, allow: access },
    ...allowedRoles.map(id => ({ id, allow: access }))
  ];
  const ticket = await i.guild.channels.create({
    name: 'recrutamento-' + String(rpId).replace(/[^a-z0-9-]/gi, '').slice(0, 35),
    type: D.ChannelType.GuildText,
    parent: s.categoryId,
    permissionOverwrites: overwrites,
    reason: 'Inscrição privada no sistema de recrutamento'
  });
  app.channelId = ticket.id;
  s.applications[appId] = app;
  store.save();
  await ticket.send({ content: '<@' + i.user.id + '>', allowedMentions: { users: [i.user.id] } });
  // A imagem fica vinculada à ficha e só aparece no canal privado de análise.
  if (image) store.save();
  await ticket.send(welcomePrompt(app));
  return ticket;
}

function welcomePrompt(app) {
  const card = new D.ContainerBuilder().setAccentColor(0xc83b46);
  card.addTextDisplayComponents(text('## 👋 Bem-vindo(a) à prova de recrutamento!'));
  card.addSeparatorComponents(separator());
  card.addTextDisplayComponents(text(
    '**' + safe(app.name) + '**, sua inscrição foi iniciada com sucesso.\n\n' +
    '📋 Você responderá **' + app.questions.length + ' perguntas**, uma por vez.\n' +
    '⏱️ Você terá **1 minuto para cada pergunta**.\n' +
    '✍️ Envie sua resposta diretamente neste ticket.\n\n' +
    'Quando estiver pronto(a), clique em **Iniciar prova** para exibir a primeira pergunta.'
  ));
  card.addSeparatorComponents(separator());
  card.addActionRowComponents(row(button('start:' + app.id, '▶️ Iniciar', B.Success)));
  return { components: [card], flags: V2, allowedMentions: { parse: [] } };
}

function questionPrompt(app, index) {
  const card = new D.ContainerBuilder().setAccentColor(0xc83b46);
  card.addTextDisplayComponents(text('## ❓ Questão ' + (index + 1) + '/' + app.questions.length));
  card.addSeparatorComponents(separator());
  card.addTextDisplayComponents(text(safe(app.questions[index]) + '\n\n⏱️ Você tem **1 minuto** para responder.'));
  return { components: [card], flags: V2, allowedMentions: { parse: [] } };
}

async function applyConfiguredRoles(guild, s, app) {
  const failures = [], removed = [], added = [], skipped = [];
  const member = await guild.members.fetch(app.userId).catch(() => null);
  if (!member) failures.push('O candidato não está mais no servidor; não foi possível alterar os cargos.');
  const botMember = guild.members.me || await guild.members.fetchMe().catch(() => null);
  if (!botMember) failures.push('Não consegui identificar o membro do Nero no servidor.');
  if (botMember && !botMember.permissions.has(P.ManageRoles)) failures.push('Falta ao Nero a permissão Gerenciar Cargos (Manage Roles).');
  if (!member || !botMember || !botMember.permissions.has(P.ManageRoles)) {
    return { summary: failures.join('\n'), failures, removed, added, skipped, attemptedAt: Date.now() };
  }
  const highest = botMember.roles.highest?.position ?? -1;
  const applyOne = async (roleId, operation) => {
    const role = guild.roles.cache.get(roleId) || await guild.roles.fetch(roleId).catch(() => null);
    if (!role) { failures.push('Cargo ' + roleId + ': não encontrado.'); return; }
    if (role.id === guild.id || role.managed) { failures.push('Cargo ' + safe(role.name) + ': @everyone ou cargo gerenciado não pode ser alterado pelo bot.'); return; }
    if (role.position >= highest) { failures.push('Cargo ' + safe(role.name) + ': está acima ou no mesmo nível do cargo mais alto do Nero. Mova o cargo do Nero para cima.'); return; }
    if (operation === 'add' && role.permissions.has(P.Administrator)) {
      failures.push('O recrutamento não atribui cargos de administrador.');
      return;
    }
    const hasRole = member.roles.cache.has(roleId);
    if (operation === 'remove') {
      if (!hasRole) { skipped.push('Já não possuía: ' + role.name); return; }
      try { await member.roles.remove(roleId, 'Aprovado no recrutamento'); removed.push(role.name); }
      catch (error) { failures.push('Falha ao remover ' + safe(role.name) + ': ' + (error.message || error)); }
    } else {
      if (hasRole) { skipped.push('Já possuía: ' + role.name); return; }
      try { await member.roles.add(roleId, 'Aprovado no recrutamento'); added.push(role.name); }
      catch (error) { failures.push('Falha ao adicionar ' + safe(role.name) + ': ' + (error.message || error)); }
    }
  };
  for (const roleId of s.removeRoleIds) await applyOne(roleId, 'remove');
  for (const roleId of s.approvedRoleIds) await applyOne(roleId, 'add');
  const summary = [
    added.length ? 'Adicionados: ' + added.join(', ') : '',
    removed.length ? 'Removidos: ' + removed.join(', ') : '',
    skipped.length ? 'Sem alteração: ' + skipped.join(', ') : '',
    failures.length ? 'Falhas: ' + failures.join(' | ') : ''
  ].filter(Boolean).join('\n') || 'Nenhuma alteração de cargo solicitada.';
  return { summary, failures, removed, added, skipped, attemptedAt: Date.now() };
}

function reportFilename(app) { return 'recrutamento-' + app.id + '.txt'; }
function reportText(app) {
  return ['NERO BOT | RELATÓRIO DE RECRUTAMENTO','Candidato: '+app.name,'ID RP: '+app.rpId,'Discord: '+app.userId,'Inscrição: '+app.id,'Respondidas: '+app.answers.length+'/'+app.questions.length,'',...app.questions.flatMap((q,n)=>['QUESTÃO '+String(n+1).padStart(2,'0'),q,'RESPOSTA: '+(app.answers[n]||'Não respondida'),''])].join('\n');
}
function resultPanel(app, review = false, publicResult = false) {
  const approved=app.status==='approved', rejected=app.status==='rejected';
  const c=new D.ContainerBuilder().setAccentColor(approved?0x23a559:rejected?0xc63e56:0xdaa520);
  c.addTextDisplayComponents(text('## '+(publicResult&&approved?'🏆 | CANDIDATO APROVADO':approved?'✅ CANDIDATO APROVADO':rejected?'❌ CANDIDATO REPROVADO':'📋 AVALIAÇÃO PENDENTE')+'\n-# NERO BOT • CENTRAL DE RECRUTAMENTO'));
  if(publicResult&&approved){
    c.addSeparatorComponents(separator());
    c.addTextDisplayComponents(text('### 🎉 PARABÉNS PELA APROVAÇÃO!\n<@'+app.userId+'> foi aprovado(a) no processo seletivo de recrutamento.\n**Candidato:** '+safe(app.name)+' · **ID RP:** '+safe(app.rpId)+'\n-# Seja bem-vindo(a) à organização!'));
  }
  c.addSeparatorComponents(separator());
  c.addTextDisplayComponents(text('### '+safe(app.name)+'\n👤 **Participante:** <@'+app.userId+'>\n🪪 **ID RP:** '+safe(app.rpId)+'\n📝 **Respondidas:** '+app.answers.length+'/'+app.questions.length+(app.submittedAt?'\n📅 **Entrega:** <t:'+Math.floor(app.submittedAt/1000)+':f>':'')));
  if(review&&app.status==='pending'){
    c.addSeparatorComponents(separator());
    c.addTextDisplayComponents(text('### 📚 Correção\nConsulte as perguntas e respostas antes de registrar a nota.'));
    c.addFileComponents(new D.FileBuilder().setURL('attachment://'+reportFilename(app)));
    c.addActionRowComponents(row(button('review:'+app.id+':0','Ver respostas',B.Primary)));
    c.addActionRowComponents(row(button('grade:approve:'+app.id,'✅ Aprovar',B.Success),button('grade:reject:'+app.id,'❌ Reprovar',B.Danger)));
  }
  if(['approved','rejected'].includes(app.status)){
    c.addSeparatorComponents(separator());
    c.addTextDisplayComponents(text('**Nota:** '+app.grade+'/10\n**Resultado:** '+(approved?'APROVADO':'REPROVADO')+'\n**Avaliador:** <@'+app.reviewerId+'>'+(publicResult?'':'\n**Observações:** '+safe(app.observation||'—'))+(app.roleResult&&!publicResult?'\n**Cargos:** '+safe(app.roleResult.summary||'—'):'')));
  }
  if(app.imageUrl&&review){
    c.addSeparatorComponents(separator());
    c.addTextDisplayComponents(text('### 🖼️ Imagem do personagem RP'));
    c.addMediaGalleryComponents(new D.MediaGalleryBuilder().addItems(new D.MediaGalleryItemBuilder().setURL(app.imageUrl).setDescription('Imagem enviada para análise da equipe')));
  }
  c.addTextDisplayComponents(text('-# Inscrição '+app.id));
  const payload={components:[c],flags:V2,allowedMentions:publicResult&&approved?{parse:[],users:[app.userId]}:{parse:[]}};
  if(review&&app.status==='pending')payload.files=[new D.AttachmentBuilder(Buffer.from(reportText(app),'utf8'),{name:reportFilename(app)})];
  return payload;
}
function reviewPage(app,page=0){
  const total=app.questions.length,index=Math.max(0,Math.min(total-1,Number(page)||0)),c=new D.ContainerBuilder().setAccentColor(0x7b61b8);
  c.addTextDisplayComponents(text('## 📖 QUESTÃO '+String(index+1).padStart(2,'0')+'/'+total+'\n-# NERO BOT • CENTRAL DE RECRUTAMENTO'));
  c.addSeparatorComponents(separator());
  c.addTextDisplayComponents(text('👤 **Candidato:** '+safe(app.name)+'\n🪪 **ID RP:** '+safe(app.rpId)+'\n\n### ❓ Pergunta\n'+safe(app.questions[index])+'\n\n### 💬 Resposta\n'+safe(app.answers[index]||'Não respondida')));
  c.addSeparatorComponents(separator());
  c.addActionRowComponents(row(button('review:'+app.id+':'+Math.max(0,index-1),'Anterior').setDisabled(index===0),button('review:'+app.id+':'+Math.min(total-1,index+1),'Próxima').setDisabled(index===total-1)));
  c.addActionRowComponents(row(button('reviewBack:'+app.id,'↩️ Voltar à ficha',B.Primary)));
  return {components:[c],flags:V2,allowedMentions:{parse:[]}};
}
function completionPanel(app){
  const c=new D.ContainerBuilder().setAccentColor(0x23a559);
  c.addTextDisplayComponents(text('## ✅ INSCRIÇÃO FINALIZADA\n-# NERO BOT • CENTRAL DE RECRUTAMENTO'));
  c.addSeparatorComponents(separator());
  c.addTextDisplayComponents(text('Parabéns! Sua prova de recrutamento foi enviada para correção.'));
  c.addSeparatorComponents(separator());
  c.addTextDisplayComponents(text('**Respostas registradas:** '+app.answers.length+'/'+app.questions.length+'\nAguarde o resultado da equipe de recrutamento.\n🍀 **Boa sorte!**\nEste ticket será fechado automaticamente em instantes.'));
  return {components:[c],flags:V2,allowedMentions:{parse:[]}};
}
async function submissionNotice(guild,app){
  if(!app.ticketClosed||!app.submissionNoticePending)return;
  const c=new D.ContainerBuilder().setAccentColor(0x23a559);
  c.addTextDisplayComponents(text('## ✅ INSCRIÇÃO CONCLUÍDA\n-# NERO BOT • CENTRAL DE RECRUTAMENTO'));
  c.addSeparatorComponents(separator());
  c.addTextDisplayComponents(text('### '+safe(app.name)+'\n🪪 **ID RP:** '+safe(app.rpId)+'\n📝 **Respostas registradas:** '+app.answers.length+'/'+app.questions.length+'\nSua avaliação foi encaminhada para correção e o ticket foi encerrado. Aguarde o resultado. 🍀 **Boa sorte!**'));
  try{await sendDM(await guild.client.users.fetch(app.userId),guild,{components:[c],flags:V2,allowedMentions:{parse:[]}},dmCards.evaluation(app));app.submissionNoticeSent=true;}
  catch(error){app.submissionNoticeError=String(error.code||error.message);console.warn('[Recrutamento PV entrega]',error.code||error.message);}
  finally{app.submissionNoticePending=false;store.save();}
}
async function dispatchResult(guild,s,app){
  if(!['approved','rejected'].includes(app.status))return;
  if(!app.dmTried){
    app.dmTried=true;store.save();
    try{await sendDM(await guild.client.users.fetch(app.userId),guild,resultPanel(app,false,false),dmCards.evaluation(app));app.dmSent=true;store.save();}
    catch(error){app.dmError=String(error.code||error.message);console.warn('[Recrutamento PV resultado]',error.code||error.message);}
  }
  if(app.logMessageId&&!app.logUpdated){
    const channel=s.reportChannelId?await guild.channels.fetch(s.reportChannelId).catch(()=>null):null;
    const message=channel?.isTextBased()?await channel.messages.fetch(app.logMessageId).catch(()=>null):null;
    if(message){await message.edit(resultPanel(app,false,false));app.logUpdated=true;store.save();}
  }
  if(s.announcementChannelId&&!app.announcementSent){
    const channel=await guild.channels.fetch(s.announcementChannelId).catch(()=>null);
    if(channel?.isTextBased()){await channel.send(resultPanel(app,false,true));app.announcementSent=true;store.save();}
  }
}
function scheduleApplicationClose(guild,app){
  const key='close:'+app.id;if(timers.has(key))return;
  const timer=setTimeout(()=>{timers.delete(key);finishApplication(guild,state(guild.id),app).catch(e=>console.warn('[Recrutamento fechamento]',e.message));},Math.max(0,(app.closeAfter||Date.now())-Date.now()));
  timers.set(key,timer);
}
async function closeApplicationTicket(guild,app,reason='Inscrição finalizada') {
  if (app.ticketClosed) return true;
  const ticket = app.channelId ? await guild.channels.fetch(app.channelId).catch(() => null) : null;
  if (ticket?.isTextBased()) await ticket.delete(reason);
  app.ticketClosed = true;
  app.ticketClosedAt = Date.now();
  clearTimer('close:' + app.id);
  store.save();
  return true;
}
async function finishApplication(guild,s,app){
  // O fechamento do ticket é independente do canal de relatórios. Um erro de log
  // nunca pode deixar o canal privado aberto indefinidamente.
  if(!app.ticketClosed){
    const ticket=app.channelId?await guild.channels.fetch(app.channelId).catch(()=>null):null;
    if(ticket?.isTextBased()&&!app.closeAfter){
      await ticket.send(completionPanel(app)).catch(error=>console.warn('[Recrutamento aviso de conclusão]',error.message));
      app.closeAfter=Date.now()+10000;store.save();
    }
    if(ticket?.isTextBased()&&Date.now()<app.closeAfter){scheduleApplicationClose(guild,app);return;}
    await closeApplicationTicket(guild,app,'Inscrição encaminhada para avaliação');
  }
  if(!app.logMessageId){
    const channel=s.reportChannelId?await guild.channels.fetch(s.reportChannelId).catch(()=>null):null;
    if(channel?.isTextBased()){
      try{const log=await channel.send(resultPanel(app,true,false));app.logMessageId=log.id;app.reportPending=false;store.save();}
      catch(error){app.reportPending=true;store.save();console.warn('[Recrutamento relatório pendente]',error.message);}
    }else{app.reportPending=true;store.save();console.warn('[Recrutamento] Configure um canal de relatórios válido para receber as fichas.');}
  }
  await submissionNotice(guild,app);
}
async function handleResult(i, s, action, appId) {
  const app = s.applications[appId];
  if (!app || app.userId === i.user.id || app.status !== 'pending' || !isReviewer(i, s)) {
    await i.reply({ content: 'Ficha indisponível ou você não tem permissão para avaliá-la.', flags: EPHEMERAL });
    return true;
  }
  const grade = Number(i.fields.getTextInputValue('grade').replace(',', '.'));
  const observation = i.fields.getTextInputValue('observation').trim();
  if (!Number.isFinite(grade) || grade < 0 || grade > 10) throw new Error('A nota deve ser um número entre 0 e 10.');
  if (!observation) throw new Error('Informe uma observação para registrar a avaliação.');

  await i.deferReply({ flags: EPHEMERAL });
  if (app.status !== 'pending' || !isReviewer(i, s)) {
    await i.editReply({content:'Ficha indisponível ou já analisada.'});
    return true;
  }
  app.status = action === 'approve' ? 'approved' : 'rejected';
  app.grade = grade;
  app.observation = observation;
  app.reviewerId = i.user.id;
  app.reviewedAt = Date.now();
  store.save();

  if (action === 'approve') {
    const roleResult = await applyConfiguredRoles(i.guild, s, app);
    app.roleResult = roleResult;
    app.roleSyncPending = roleResult.failures.length > 0;
    store.save();
  }

  try {
    await dispatchResult(i.guild, s, app);
  } catch (error) {
    console.warn('[Recrutamento resultado pendente]', error.message);
  }

  const message = app.dmSent
    ? '✅ Resultado registrado e enviado ao candidato.'
    : 'Resultado registrado. Não foi possível confirmar a entrega no privado.';
  if (action === 'approve' && app.roleSyncPending) {
    await i.editReply({
      content: message+' ⚠️ Alguns cargos não foram alterados. Confira as permissões e a hierarquia do Nero.',
      components: [row(button('rolesRetry:' + app.id, '🔄 Tentar cargos novamente', B.Primary))],
      allowedMentions: { parse: [] }
    });
  } else {
    await i.editReply({content:message});
  }
  return true;
}

async function handle(i, client) {
  if (!i.inGuild()) return false;
  if (i.isChatInputCommand() && i.commandName === 'painelrecrutamento') {
    if (!isAdmin(i)) {
      await i.reply({ content: 'Somente administradores podem publicar o painel.', flags: EPHEMERAL });
      return true;
    }
    await i.deferReply({ flags: EPHEMERAL });
    const channel = i.options.getChannel('canal') || i.channel;
    if (!channel?.isTextBased()) throw new Error('Selecione um canal de texto válido.');
    const s = state(i.guildId);
    let message = null;
    if (s.panel?.channelId === channel.id && s.panel?.messageId) {
      const previous = await channel.messages.fetch(s.panel.messageId).catch(() => null);
      if (previous?.author?.id === client.user.id) {
        await previous.edit({ ...publicPanel(s, i.guild), attachments: [] });
        message = previous;
      }
    }
    if (!message) message = await channel.send(publicPanel(s, i.guild));
    s.panel = { channelId: channel.id, messageId: message.id };
    store.save();
    await i.editReply(message ? '✅ Painel publicado/atualizado com sucesso.' : '✅ Painel enviado com sucesso.');
    return true;
  }

  if (!i.isButton() && !i.isModalSubmit() && !i.isAnySelectMenu()) return false;
  if (!String(i.customId || '').startsWith('recruit:')) return false;
  const s = state(i.guildId);
  const action = i.customId.slice('recruit:'.length);

  if (action === 'settings') {
    if (!isAdmin(i)) {
      await i.reply({ content: 'Acesso restrito a administradores.', flags: EPHEMERAL });
      return true;
    }
    await i.reply(settingsMenu(s));
    return true;
  }

  if (action === 'status') {
    if (!isAdmin(i)) return i.reply({ content: 'Acesso restrito.', flags: EPHEMERAL }).then(() => true);
    await updateView(i, statusView(s));
    return true;
  }

  if (action === 'define') {
    if (!isAdmin(i)) return i.reply({ content: 'Acesso restrito.', flags: EPHEMERAL }).then(() => true);
    await updateView(i, defineSettings(s));
    return true;
  }

  if (action === 'toggle') {
    if (!isAdmin(i)) return i.reply({ content: 'Acesso restrito.', flags: EPHEMERAL }).then(() => true);
    s.open = !s.open;
    saveSettings(s, i.guildId, client);
    await updateView(i, settingsMenu(s));
    return true;
  }

  if (action === 'imageToggle') {
    if (!isAdmin(i)) return i.reply({ content: 'Acesso restrito.', flags: EPHEMERAL }).then(() => true);
    s.requireImage = !s.requireImage;
    saveSettings(s, i.guildId, client);
    await updateView(i, defineSettings(s, 'roles'));
    return true;
  }

  if (action === 'questions') {
    if (!isAdmin(i)) return i.reply({ content: 'Acesso restrito.', flags: EPHEMERAL }).then(() => true);
    await updateView(i, questionsView(s, 0));
    return true;
  }

  if (action.startsWith('qpage:') && i.isButton()) {
    if (!isAdmin(i)) return i.reply({ content: 'Acesso restrito.', flags: EPHEMERAL }).then(() => true);
    await updateView(i, questionsView(s, Number(action.split(':')[1]) || 0));
    return true;
  }

  if (action.startsWith('qselect:') && i.isStringSelectMenu()) {
    if (!isAdmin(i)) return i.reply({ content: 'Acesso restrito.', flags: EPHEMERAL }).then(() => true);
    const index = Number(i.values[0]);
    if (!Number.isInteger(index) || index < 0 || index >= s.questions.length) throw new Error('Pergunta selecionada inválida.');
    await updateView(i, questionActionsView(s, index));
    return true;
  }

  if (action.startsWith('qedit:') && i.isButton()) {
    if (!isAdmin(i)) return i.reply({ content: 'Acesso restrito.', flags: EPHEMERAL }).then(() => true);
    const index = Number(action.split(':')[1]);
    if (!Number.isInteger(index) || !s.questions[index]) throw new Error('Pergunta não encontrada.');
    await i.showModal(questionEditModal(index, s.questions[index]));
    return true;
  }

  if (action.startsWith('qeditSubmit:') && i.isModalSubmit()) {
    if (!isAdmin(i)) return i.reply({ content: 'Acesso restrito.', flags: EPHEMERAL }).then(() => true);
    const index = Number(action.split(':')[1]);
    const question = i.fields.getTextInputValue('question').trim();
    if (!Number.isInteger(index) || index < 0 || index >= s.questions.length) throw new Error('Pergunta não encontrada.');
    if (question.length < 5) throw new Error('A pergunta precisa ter pelo menos 5 caracteres.');
    s.questions[index] = question;
    saveSettings(s, i.guildId, client);
    await i.reply(questionsView(s, Math.floor(index / 25), '✅ Pergunta editada e salva.'));
    return true;
  }

  if (action.startsWith('qremove:') && i.isButton()) {
    if (!isAdmin(i)) return i.reply({ content: 'Acesso restrito.', flags: EPHEMERAL }).then(() => true);
    const index = Number(action.split(':')[1]);
    if (!Number.isInteger(index) || index < 0 || index >= s.questions.length) throw new Error('Pergunta não encontrada.');
    if (s.questions.length <= 1) throw new Error('É necessário manter pelo menos uma pergunta.');
    const removed = s.questions.splice(index, 1)[0];
    saveSettings(s, i.guildId, client);
    await updateView(i, questionsView(s, Math.floor(Math.min(index, s.questions.length - 1) / 25), '🗑️ Removida: ' + safe(removed)));
    return true;
  }

  if ((action.startsWith('qup:') || action.startsWith('qdown:')) && i.isButton()) {
    if (!isAdmin(i)) return i.reply({ content: 'Acesso restrito.', flags: EPHEMERAL }).then(() => true);
    const index = Number(action.split(':')[1]), delta = action.startsWith('qup:') ? -1 : 1, next = index + delta;
    if (!Number.isInteger(index) || index < 0 || index >= s.questions.length || next < 0 || next >= s.questions.length) throw new Error('Movimento de pergunta inválido.');
    [s.questions[index], s.questions[next]] = [s.questions[next], s.questions[index]];
    saveSettings(s, i.guildId, client);
    await updateView(i, questionActionsView(s, next, '↕️ Ordem atualizada e salva.'));
    return true;
  }

  if (action === 'qadd') {
    if (!isAdmin(i)) return i.reply({ content: 'Acesso restrito.', flags: EPHEMERAL }).then(() => true);
    if (s.questions.length >= MAX_QUESTIONS) {
      await i.reply({ content: 'O limite de 30 perguntas foi atingido.', flags: EPHEMERAL });
      return true;
    }
    await i.showModal(questionModal());
    return true;
  }

  if (action === 'qremoveLast') {
    if (!isAdmin(i)) return i.reply({ content: 'Acesso restrito.', flags: EPHEMERAL }).then(() => true);
    if (s.questions.length <= 1) throw new Error('É necessário manter pelo menos uma pergunta.');
    const removed = s.questions.pop();
    saveSettings(s, i.guildId, client);
    await updateView(i, questionsView(s, Math.floor((s.questions.length - 1) / 25), '➖ Última pergunta removida: ' + safe(removed)));
    return true;
  }

  if (action === 'banner') {
    if (!isAdmin(i)) return i.reply({ content: 'Acesso restrito.', flags: EPHEMERAL }).then(() => true);
    await i.showModal(bannerModal());
    return true;
  }

  if (action === 'bannerSubmit' && i.isModalSubmit()) {
    if (!isAdmin(i)) return i.reply({ content: 'Acesso restrito.', flags: EPHEMERAL }).then(() => true);
    const image = i.fields.getUploadedFiles('bannerFile', true)?.first();
    if (!image) throw new Error('Anexe uma imagem para continuar.');
    if (image.contentType && !image.contentType.startsWith('image/')) throw new Error('O banner precisa ser uma imagem.');
    if (image.size > MAX_IMAGE_SIZE) throw new Error('O banner ultrapassa o limite de 8 MB.');
    if (!/^https:\/\//i.test(String(image.url || '')) || String(image.url).length > 500) throw new Error('O anexo retornou um endereço inválido.');
    s.bannerUrl = image.url;
    saveSettings(s, i.guildId, client);
    await i.reply(bannerView(s, '✅ Banner anexado. O painel público está sendo atualizado.'));
    return true;
  }

  if (action === 'bannerDefault') {
    if (!isAdmin(i)) return i.reply({ content: 'Acesso restrito.', flags: EPHEMERAL }).then(() => true);
    s.bannerUrl = null;
    saveSettings(s, i.guildId, client);
    await updateView(i, bannerView(s, '✅ Banner padrão restaurado.'));
    return true;
  }

  if (action === 'qaddSubmit' && i.isModalSubmit()) {
    if (!isAdmin(i)) return i.reply({ content: 'Acesso restrito.', flags: EPHEMERAL }).then(() => true);
    const question = i.fields.getTextInputValue('question').trim();
    if (question.length < 5) throw new Error('A pergunta precisa ter pelo menos 5 caracteres.');
    if (s.questions.length >= MAX_QUESTIONS) throw new Error('O limite de 30 perguntas foi atingido.');
    s.questions.push(question);
    saveSettings(s, i.guildId, client);
    const updated = questionsView(s, false, '✅ Pergunta adicionada e salva automaticamente.');
    if (i.isFromMessage?.()) await updateView(i, updated);
    else await i.reply(updated);
    return true;
  }

  if (action === 'define:channels' || action === 'define:roles') {
    if (!isAdmin(i)) return i.reply({ content: 'Acesso restrito.', flags: EPHEMERAL }).then(() => true);
    await updateView(i, defineSettings(s, action === 'define:roles' ? 'roles' : 'channels'));
    return true;
  }

  if (action.startsWith('pick:') && (i.isChannelSelectMenu() || i.isRoleSelectMenu())) {
    if (!isAdmin(i)) return i.reply({ content: 'Acesso restrito.', flags: EPHEMERAL }).then(() => true);
    const target = action.slice('pick:'.length);
    const selectedId = i.values[0] || null;

    if (['category', 'reports', 'announcements'].includes(target)) {
      if (!i.isChannelSelectMenu()) {
        await i.reply({ content: 'Seletor de canal inválido.', flags: EPHEMERAL });
        return true;
      }
      if (selectedId) {
        const channel = await i.guild.channels.fetch(selectedId);
        if (!channel) throw new Error('O canal selecionado não foi encontrado.');
        if (target === 'category' && channel.type !== D.ChannelType.GuildCategory) {
          throw new Error('Selecione uma categoria válida.');
        }
        if (target !== 'category' && !channel.isTextBased()) {
          throw new Error('Selecione um canal de texto válido.');
        }
      }
      if (target === 'category') s.categoryId = selectedId;
      if (target === 'reports') s.reportChannelId = selectedId;
      if (target === 'announcements') s.announcementChannelId = selectedId;
      saveSettings(s, i.guildId, client);
      await updateView(i, defineSettings(s, 'channels'));
      return true;
    }

    if (['approved', 'remove', 'recruiter'].includes(target)) {
      if (!i.isRoleSelectMenu()) {
        await i.reply({ content: 'Seletor de cargo inválido.', flags: EPHEMERAL });
        return true;
      }
      const ids = [...i.values];
      if (target === 'approved') s.approvedRoleIds = ids;
      if (target === 'remove') s.removeRoleIds = ids;
      if (target === 'recruiter') s.recruiterRoleId = ids[0] || null;
      if (s.recruiterRoleId) s.removeRoleIds = s.removeRoleIds.filter(id => id !== s.recruiterRoleId);
      s.removeRoleIds = s.removeRoleIds.filter(id => !s.approvedRoleIds.includes(id));
      saveSettings(s, i.guildId, client);
      await updateView(i, defineSettings(s, 'roles'));
      return true;
    }

    await i.reply({ content: 'Campo de configuração inválido.', flags: EPHEMERAL });
    return true;
  }

  if (action.startsWith('start:') && i.isButton()) {
    const appId = action.slice('start:'.length);
    const app = s.applications[appId];
    if (!app || app.status !== 'ready' || app.userId !== i.user.id) {
      await i.reply({ content: 'Esta prova não está disponível para sua conta ou já foi iniciada.', flags: EPHEMERAL });
      return true;
    }
    if(await guard.warn(i,'Recrutamento',[guard.channel(app.channelId,'Canal da prova',{permissions:['ViewChannel','SendMessages','ReadMessageHistory']}),guard.channel(s.reportChannelId,'Canal de relatórios',{private:true})]))return true;
    app.status = 'answers';
    app.questionIndex = 0;
    app.questionDeadline = Date.now() + 60000;
    store.save();
    await updateView(i, questionPrompt(app, 0));
    const channel = await i.guild.channels.fetch(app.channelId).catch(() => null);
    if (channel?.isTextBased()) startQuestionTimer(i.guildId, app, channel);
    return true;
  }

  if (action === 'apply') {
    if (!s.open) {
      await i.reply({ content: '🔴 O formulário de recrutamento está fechado no momento.', flags: EPHEMERAL });
      return true;
    }
    if (!s.questions.length) {
      await i.reply({ content: 'A equipe ainda não cadastrou perguntas para o recrutamento.', flags: EPHEMERAL });
      return true;
    }
    if (hasUnresolvedApplication(s, i.user.id) || candidateLocks.has(selectionKey(i))) {
      await i.reply({ content: 'Você já possui uma inscrição em andamento neste servidor.', flags: EPHEMERAL });
      return true;
    }
    if (await guard.warn(i,'Recrutamento',recruitmentRequirements(s))) return true;
    await i.showModal(candidateModal(s));
    return true;
  }

  if (action === 'candidateForm' && i.isModalSubmit()) {
    if (!s.open) {
      await i.reply({ content: '🔴 O formulário de recrutamento foi fechado.', flags: EPHEMERAL });
      return true;
    }
    const lock = selectionKey(i);
    if (hasUnresolvedApplication(s, i.user.id) || candidateLocks.has(lock)) {
      await i.reply({ content: '⏳ Você já possui uma inscrição em andamento ou aguardando avaliação neste servidor. Só poderá abrir outra depois que a equipe registrar sua aprovação ou reprovação.', flags: EPHEMERAL });
      return true;
    }
    candidateLocks.add(lock);
    try {
      const name = i.fields.getTextInputValue('rpName').trim();
      const rpId = i.fields.getTextInputValue('rpId').trim();
      if (name.length < 2 || rpId.length < 1) throw new Error('Preencha o nome e o ID fictício do personagem RP.');
      const files = i.fields.getUploadedFiles('rpImage', s.requireImage);
      const image = files?.first() || null;
      if (s.requireImage && !image) throw new Error('Anexe a imagem fictícia do personagem RP para continuar.');
      if (image && image.contentType && !image.contentType.startsWith('image/')) {
        throw new Error('O anexo precisa ser uma imagem.');
      }
      if (image && image.size > MAX_IMAGE_SIZE) throw new Error('A imagem ultrapassa o limite de 8 MB.');
      await i.deferReply({ flags: EPHEMERAL });
      if(await guard.warn(i,'Recrutamento',recruitmentRequirements(s)))return true;
      const ticket = await createCandidateTicket(i, client, s, name, rpId, image);
      await i.editReply('✅ Inscrição iniciada. Seu ticket privado foi criado: <#' + ticket.id + '>.');
      return true;
    } finally {
      candidateLocks.delete(lock);
    }
  }

  if (action.startsWith('rolesRetry:') && i.isButton()) {
    if (!isReviewer(i, s)) {
      await i.reply({ content: 'Acesso restrito à equipe de recrutamento.', flags: EPHEMERAL });
      return true;
    }
    const appId = action.slice('rolesRetry:'.length);
    const app = s.applications[appId];
    if (!app || app.status !== 'approved') {
      await i.reply({ content: 'Inscrição aprovada não encontrada para nova tentativa.', flags: EPHEMERAL });
      return true;
    }
    await i.deferReply({ flags: EPHEMERAL });
    const result = await applyConfiguredRoles(i.guild, s, app);
    app.roleResult = result;
    app.roleSyncPending = result.failures.length > 0;
    store.save();
    await i.editReply({
      content: (app.roleSyncPending ? '⚠️ Ainda há cargos pendentes. ' : '✅ Nova tentativa concluída. ') + result.summary,
      components: app.roleSyncPending ? [row(button('rolesRetry:' + app.id, '🔄 Tentar novamente', B.Primary))] : [],
      allowedMentions: { parse: [] }
    });
    return true;
  }

  if (action.startsWith('review:') && i.isButton()) {
    if (!isReviewer(i, s)) { await i.reply({ content: 'Acesso restrito à equipe de recrutamento.', flags: EPHEMERAL }); return true; }
    const parts = action.split(':');
    const app = s.applications[parts[1]];
    if (!app || !['pending','approved','rejected'].includes(app.status)) { await i.reply({ content: 'Ficha de recrutamento não encontrada.', flags: EPHEMERAL }); return true; }
    const page = reviewPage(app, Number(parts[2]));
    if (i.message?.flags?.has(EPHEMERAL)) await updateView(i, page);
    else await i.reply({ ...page, flags: V2 | EPHEMERAL });
    return true;
  }
  if (action.startsWith('reviewBack:') && i.isButton()) {
    if (!isReviewer(i, s)) { await i.reply({ content: 'Acesso restrito à equipe de recrutamento.', flags: EPHEMERAL }); return true; }
    const app = s.applications[action.slice('reviewBack:'.length)];
    if (!app) { await i.reply({ content: 'Ficha de recrutamento não encontrada.', flags: EPHEMERAL }); return true; }
    await updateView(i, resultPanel(app, true, false));
    return true;
  }
  if (action.startsWith('grade:') && i.isButton()) {
    if (!isReviewer(i, s)) {
      await i.reply({ content: 'Acesso restrito à equipe de recrutamento.', flags: EPHEMERAL });
      return true;
    }
    const parts = action.split(':');
    const app = s.applications[parts[2]];
    if (!app || app.userId === i.user.id || app.status !== 'pending') {
      await i.reply({ content: 'Esta ficha já foi avaliada ou não está disponível.', flags: EPHEMERAL });
      return true;
    }
    await i.showModal(resultModal(parts[1], parts[2]));
    return true;
  }

  if (action.startsWith('result:') && i.isModalSubmit()) {
    const parts = action.split(':');
    return handleResult(i, s, parts[1], parts[2]);
  }

  return false;
}

async function onMessage(message) {
  if (!message.guild || message.author.bot) return;
  const s = state(message.guild.id);
  const app = Object.values(s.applications).find(item =>
    item.channelId === message.channel.id &&
    item.userId === message.author.id &&
    item.status === 'answers'
  );
  if (!app) return;
  if (!app.questionDeadline) {
    startQuestionTimer(message.guild.id, app, message.channel);
    await message.reply('⏱️ Seu prazo de 1 minuto para responder a esta pergunta começou agora.');
    return;
  }
  if (Date.now() > app.questionDeadline) {
    clearTimer(app.id);
    app.status = 'expired';
    app.expiredAt = Date.now();
    store.save();
    await message.reply('⌛ O prazo de 1 minuto terminou. Sua inscrição foi encerrada.');
    await closeApplicationTicket(message.guild, app, 'Tempo da pergunta esgotado').catch(error => console.warn('[Recrutamento fechamento por tempo]', error.message));
    return;
  }
  const answer = String(message.content || '').trim();
  if (!answer || answer.length > 1800) {
    await message.reply('Envie uma resposta em texto com até 1.800 caracteres.');
    return;
  }
  clearTimer(app.id);
  app.answers.push(answer);
  app.questionIndex = app.answers.length;
  if (app.answers.length < app.questions.length) {
    app.questionDeadline = Date.now() + 60000;
    store.save();
    await message.channel.send(questionPrompt(app, app.answers.length));
    startQuestionTimer(message.guild.id, app, message.channel);
    return;
  }

  app.status = 'pending';
  app.submittedAt = Date.now();
  app.questionDeadline = null;
  app.submissionNoticePending = true;
  store.save();
  await finishApplication(message.guild, s, app);
}

async function install(client) {
  let running = false;
  const tick = async () => {
    if (running) return;
    running = true;
    try {
      for (const guild of require('./panel-rollout').orderedGuilds(client)) {
        const s = state(guild.id);
        // Toda inicialização do bot também sincroniza o painel público salvo.
        // Assim, novas versões visuais chegam aos servidores sem novo comando.
        try {
          await refreshPublicPanel(client, guild.id, s);
        } catch (error) {
          console.warn('[Recrutamento painel] Atualização automática pendente:', guild.name, error.message);
        }
        for (const app of Object.values(s.applications)) {
          try {
            const timedOut = app.status === "answers" && Date.now() >= (app.questionDeadline || 0);
            const abandoned = ["ready","image"].includes(app.status) && Date.now() >= (app.createdAt || 0) + 86400000;
            if (timedOut || abandoned) {
              clearTimer(app.id);
              app.status = "expired";
              app.expiredAt = Date.now();
              store.save();
            }
            if (app.status === 'pending' && (!app.ticketClosed || !app.logMessageId)) await finishApplication(guild, s, app);
            else if (app.status === 'expired' && !app.ticketClosed) await closeApplicationTicket(guild, app, 'Inscrição expirada');
            else if (app.status === 'pending' && app.submissionNoticePending && app.ticketClosed) await submissionNotice(guild, app);
            else if (['approved', 'rejected'].includes(app.status)) await dispatchResult(guild, s, app);
          } catch (error) {
            console.warn('[Recrutamento manutenção]', error.message);
          }
        }
      }
    } finally {
      running = false;
    }
  };
  ready.register(client, tick);
  setInterval(tick, 30000).unref?.();
}

module.exports = {
  command: new D.SlashCommandBuilder()
    .setName('painelrecrutamento')
    .setDescription('Publicar o painel de recrutamento')
    .addChannelOption(option =>
      option.setName('canal')
        .setDescription('Canal onde o painel será publicado')
        .addChannelTypes(D.ChannelType.GuildText, D.ChannelType.GuildAnnouncement)
        .setRequired(false)
    )
    .setDefaultMemberPermissions(P.Administrator),
  handle,
  state,
  refreshPublicPanel,
  candidateModal,
  questionActionsView,
  questionsView,
  bannerModal,
  publicPanel,
  onMessage,
  install,
  QUESTIONS,
  MAX_QUESTIONS
};
