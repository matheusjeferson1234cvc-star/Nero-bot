'use strict';

const D = require('discord.js');
const store = require('./store');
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
const selectionTargets = new Map();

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
      requireImage: false,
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
  s.questions = Array.isArray(s.questions) ? s.questions.slice(0, MAX_QUESTIONS) : QUESTIONS.slice();
  s.applications = s.applications && typeof s.applications === 'object' ? s.applications : {};
  return s;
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
  const bannerPath = path.join(__dirname, '..', 'assets', 'banners', 'org-recrutamento.gif');
  c.addMediaGalleryComponents(
    new D.MediaGalleryBuilder().addItems(
      new D.MediaGalleryItemBuilder()
        .setURL('attachment://org-recrutamento-banner.gif')
        .setDescription('Banner RECRUTAMENTO')
    )
  );
  const icon = guild.iconURL({ extension: 'png', size: 256 });
  const section = new D.SectionBuilder()
    .addTextDisplayComponents(
      text('# 📋 | Central de Recrutamento'),
      text('**' + safe(guild.name) + '**\nBem-vindo ao **Sistema Oficial de Recrutamento**.\nSe deseja ingressar na organização, clique no botão abaixo e preencha o formulário.\n⏰ Você terá 1 minuto para responder cada pergunta.')
    );
  if (icon) section.setThumbnailAccessory(new D.ThumbnailBuilder().setURL(icon).setDescription('Ícone do servidor'));
  c.addSectionComponents(section);
  c.addSeparatorComponents(separator());
  c.addActionRowComponents(row(
    button('apply', '📝 Formulário', B.Success),
    button('settings', '⚙️')
  ));
  c.addSeparatorComponents(separator());
  c.addTextDisplayComponents(text('-# 🤖 Organizações • Roleplay | Cetus'));
  return {
    components: [c],
    files: [new D.AttachmentBuilder(bannerPath, { name: 'org-recrutamento-banner.gif' })],
    flags: V2,
    allowedMentions: { parse: [] }
  };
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
  c.addActionRowComponents(row(button('toggle', s.open ? 'Fechar recrutamento' : 'Reabrir recrutamento', s.open ? B.Danger : B.Success)));
  c.addSeparatorComponents(separator());
  c.addTextDisplayComponents(text(
    '⚙️ Configuração — visualize o status atual.\n' +
    '❓ Perguntas — gerencie as perguntas.\n' +
    '🛠️ Definir configurações — altere os canais e cargos do sistema.'
  ));
  return { components: [c], flags: V2 | EPHEMERAL, allowedMentions: { parse: [] } };
}

function defineSettings(s, pending = null) {
  // A API do Discord limita a quantidade de ActionRows. Por isso, cada bloco
  // usa um seletor de campo e um seletor nativo de canal/cargo, sem exceder
  // cinco ActionRows no total da mensagem.
  const channels = new D.ContainerBuilder().setAccentColor(0x3978c7);
  channels.addTextDisplayComponents(text('## 🛠️ Definir Configurações'));
  channels.addSeparatorComponents(separator());
  channels.addTextDisplayComponents(text(
    'Configure os canais e cargos utilizados pelo sistema de recrutamento.\\n\\n' +
    '**📁 Categoria dos recrutamentos**\\n' + mentionChannel(s.categoryId) + '\\n\\n' +
    '**📄 Canal de relatórios**\\n' + mentionChannel(s.reportChannelId) + '\\n\\n' +
    '**📢 Canal de anúncios**\\n' + mentionChannel(s.announcementChannelId)
  ));

  const channelTarget = new D.StringSelectMenuBuilder()
    .setCustomId('recruit:channelTarget')
    .setPlaceholder('📁 Selecione o campo de canal')
    .setMinValues(1)
    .setMaxValues(1)
    .addOptions(
      { label: '📁 Selecione a categoria', value: 'category', description: 'Definir a categoria dos recrutamentos' },
      { label: '📄 Selecione o canal de relatórios', value: 'reports', description: 'Definir onde as fichas serão enviadas' },
      { label: '📢 Selecione o canal de anúncios', value: 'announcements', description: 'Definir onde os resultados serão anunciados' },
      { label: '🧹 Limpar categoria', value: 'clear:category' },
      { label: '🧹 Limpar canal de relatórios', value: 'clear:reports' },
      { label: '🧹 Limpar canal de anúncios', value: 'clear:announcements' }
    );
  channels.addActionRowComponents(row(channelTarget));

  const channelPicker = new D.ChannelSelectMenuBuilder()
    .setCustomId('recruit:channelPick')
    .setPlaceholder(
      pending?.kind === 'channel' && pending.target === 'category' ? '📁 Selecione a categoria' :
      pending?.kind === 'channel' && pending.target === 'reports' ? '📄 Selecione o canal de relatórios' :
      pending?.kind === 'channel' && pending.target === 'announcements' ? '📢 Selecione o canal de anúncios' :
      'Selecione um campo acima para habilitar este seletor'
    )
    .setMinValues(1)
    .setMaxValues(1)
    .setChannelTypes(
      pending?.kind === 'channel' && pending.target === 'category'
        ? [D.ChannelType.GuildCategory]
        : [D.ChannelType.GuildText, D.ChannelType.GuildAnnouncement]
    )
    .setDisabled(pending?.kind !== 'channel');
  channels.addActionRowComponents(row(channelPicker));

  const roles = new D.ContainerBuilder().setAccentColor(0x7161b5);
  roles.addTextDisplayComponents(text('## 🎖️ Cargos e opções'));
  roles.addSeparatorComponents(separator());
  roles.addTextDisplayComponents(text(
    '**🎖️ Cargo de aprovado**\\n' +
    (s.approvedRoleIds.length ? s.approvedRoleIds.map(mentionRole).join(', ') : 'Não definido') + '\\n\\n' +
    '**🕸️ Cargos removidos ao aprovar**\\n' +
    (s.removeRoleIds.length ? s.removeRoleIds.map(mentionRole).join(', ') : 'Nenhum cargo configurado') + '\\n\\n' +
    '**🛡️ Equipe de Recrutamento**\\n' + mentionRole(s.recruiterRoleId) + '\\n\\n' +
    '**🖼️ Exigência de imagem no formulário**\\n' +
    (s.requireImage ? '🟢 Ativada' : '🔴 Desativada (sem upload no modal)') + '\\n' +
    'Quando ativa, o candidato precisa enviar a imagem pelo FileUpload do modal.'
  ));

  const roleTarget = new D.StringSelectMenuBuilder()
    .setCustomId('recruit:roleTarget')
    .setPlaceholder('🎖️ Selecione o campo de cargo')
    .setMinValues(1)
    .setMaxValues(1)
    .addOptions(
      { label: '🎖️ Selecione os cargos de aprovado', value: 'approved', description: 'Cargos adicionados quando o candidato for aprovado' },
      { label: '🗑️ Selecione os cargos a remover', value: 'remove', description: 'Cargos removidos quando o candidato for aprovado' },
      { label: '🛡️ Selecione o cargo de recrutador', value: 'recruiter', description: 'Cargo autorizado a avaliar inscrições' },
      { label: '🧹 Limpar cargos de aprovado', value: 'clear:approved' },
      { label: '🧹 Limpar cargos a remover', value: 'clear:remove' },
      { label: '🧹 Limpar equipe de recrutamento', value: 'clear:recruiter' }
    );
  roles.addActionRowComponents(row(roleTarget));

  const rolePicker = new D.RoleSelectMenuBuilder()
    .setCustomId('recruit:rolePick')
    .setPlaceholder(
      pending?.kind === 'role' && pending.target === 'approved' ? '🎖️ Selecione os cargos de aprovado' :
      pending?.kind === 'role' && pending.target === 'remove' ? '🗑️ Selecione os cargos a remover' :
      pending?.kind === 'role' && pending.target === 'recruiter' ? '🛡️ Selecione o cargo de recrutador' :
      'Selecione um campo acima para habilitar este seletor'
    )
    .setMinValues(1)
    .setMaxValues(pending?.kind === 'role' && pending.target === 'recruiter' ? 1 : 20)
    .setDisabled(pending?.kind !== 'role');
  roles.addActionRowComponents(row(rolePicker));

  roles.addSeparatorComponents(separator());
  roles.addTextDisplayComponents(text(
    'A exigência de imagem controla o campo FileUpload exibido no modal de inscrição.'
  ));
  roles.addActionRowComponents(row(
    button('imageToggle', s.requireImage ? '🖼️ Desativar exigência' : '🖼️ Ativar exigência', s.requireImage ? B.Danger : B.Success),
    button('settings', '↩️ Voltar', B.Secondary)
  ));

  return {
    components: [channels, roles],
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

function questionsView(s, showList = false, notice = '') {
  const c = new D.ContainerBuilder().setAccentColor(0x555b66);
  c.addTextDisplayComponents(text('## ❓ Gerenciar Perguntas'));
  let summary = 'Controle as perguntas utilizadas no formulário de recrutamento.\n\n' +
    '📋 **Perguntas: ' + s.questions.length + '/' + MAX_QUESTIONS + '**';
  if (!s.questions.length) summary += '\n\n🪫 Nenhuma pergunta cadastrada.';
  if (notice) summary += '\n\n' + notice;
  c.addTextDisplayComponents(text(summary));
  if (showList && s.questions.length) {
    for (let start = 0; start < s.questions.length; start += 4) {
      const group = s.questions.slice(start, start + 4);
      c.addTextDisplayComponents(text(group.map((q, offset) =>
        '**' + (start + offset + 1) + '.** ' + safe(q)
      ).join('\n\n')));
    }
  }
  c.addSeparatorComponents(separator());
  c.addActionRowComponents(row(
    button('qadd', '➕ Adicionar', B.Success),
    button('qremove', '➖ Remover última', B.Danger)
  ));
  c.addActionRowComponents(row(
    button(showList ? 'qview:hide' : 'qview:show', showList ? '📋 Ocultar perguntas' : '📋 Ver perguntas', B.Secondary),
    button('settings', '↩️ Voltar', B.Secondary)
  ));
  return { components: [c], flags: V2 | EPHEMERAL, allowedMentions: { parse: [] } };
}
function modalText(id, label, required, maxLength, paragraph = false, value = null) {
  const input = new D.TextInputBuilder()
    .setCustomId(id)
    .setLabel(label)
    .setRequired(required)
    .setMaxLength(maxLength)
    .setStyle(paragraph ? D.TextInputStyle.Paragraph : D.TextInputStyle.Short);
  if (value !== null && value !== undefined && String(value).length) input.setValue(String(value).slice(0, maxLength));
  return new D.LabelBuilder().setLabel(label).setTextInputComponent(input);
}

function candidateModal(s) {
  const m = new D.ModalBuilder().setCustomId('recruit:candidateForm').setTitle('Formulário de recrutamento');
  m.addLabelComponents(
    modalText('rpName', 'Nome do personagem RP', true, 70),
    modalText('rpId', 'ID do personagem RP', true, 30)
  );
  if (s.requireImage) {
    const upload = new D.FileUploadBuilder()
      .setCustomId('rpImage')
      .setMinValues(1)
      .setMaxValues(1)
      .setRequired(true)
      .setFileTypes('image');
    m.addLabelComponents(
      new D.LabelBuilder()
        .setLabel('🖼️ Imagem fictícia de identificação do personagem')
        .setDescription('Envie somente uma imagem fictícia do personagem RP. Não envie RG, documentos ou dados pessoais reais.')
        .setFileUploadComponent(upload)
    );
  }
  return m;
}

function questionModal() {
  const m = new D.ModalBuilder().setCustomId('recruit:qaddSubmit').setTitle('Adicionar pergunta');
  m.addLabelComponents(modalText('question', 'Texto da pergunta', true, 900, true));
  return m;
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
  return Boolean(i.memberPermissions?.has(P.Administrator) || i.memberPermissions?.has(P.ManageGuild));
}
function isReviewer(i, s) {
  return isAdmin(i) || Boolean(s.recruiterRoleId && i.member?.roles?.cache?.has(s.recruiterRoleId));
}
function selectionKey(i) {
  return i.guildId + ':' + i.user.id;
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

async function createCandidateTicket(i, client, s, name, rpId, image) {
  if (!s.categoryId) throw new Error('A administração ainda não configurou a categoria dos recrutamentos.');
  const appId = Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const app = {
    id: appId,
    userId: i.user.id,
    name,
    rpId,
    imageUrl: null,
    questions: s.questions.slice(),
    answers: [],
    status: 'answers',
    questionIndex: 0,
    createdAt: Date.now(),
    questionDeadline: null
  };
  const overwrites = [
    { id: i.guild.id, deny: [P.ViewChannel] },
    { id: client.user.id, allow: [P.ViewChannel, P.SendMessages, P.ReadMessageHistory, P.ManageChannels, P.AttachFiles] },
    { id: i.user.id, allow: [P.ViewChannel, P.SendMessages, P.ReadMessageHistory, P.AttachFiles] }
  ];
  if (s.recruiterRoleId) overwrites.push({
    id: s.recruiterRoleId,
    allow: [P.ViewChannel, P.SendMessages, P.ReadMessageHistory, P.AttachFiles]
  });
  const ticket = await i.guild.channels.create({
    name: 'recrutamento-' + String(rpId).replace(/[^a-z0-9-]/gi, '').slice(0, 35),
    type: D.ChannelType.GuildText,
    parent: s.categoryId,
    permissionOverwrites: overwrites,
    reason: 'Inscrição no sistema de recrutamento'
  });
  app.channelId = ticket.id;
  s.applications[appId] = app;
  store.save();
  await ticket.send({ content: '<@' + i.user.id + '>', allowedMentions: { users: [i.user.id] } });
  if (image) {
    const response = await fetch(image.url);
    if (!response.ok) throw new Error('Não foi possível receber a imagem enviada no formulário. Tente novamente.');
    const bytes = Buffer.from(await response.arrayBuffer());
    if (bytes.length > MAX_IMAGE_SIZE) throw new Error('A imagem ultrapassa o limite de 8 MB.');
    const fileName = String(image.name || 'identificacao-rp.png').replace(/[^a-z0-9._-]/gi, '_').slice(0, 100);
    const uploaded = await ticket.send({ files: [{ attachment: bytes, name: fileName }] });
    app.imageUrl = uploaded.attachments.first()?.url || null;
    store.save();
  }
  const intro = new D.ContainerBuilder().setAccentColor(0xc83b46);
  intro.addTextDisplayComponents(text('## 📋 FORMULÁRIO RECEBIDO'));
  intro.addSeparatorComponents(separator());
  intro.addTextDisplayComponents(text(
    '**Candidato:** ' + safe(name) + '\n' +
    '**ID RP:** ' + safe(rpId) + '\n\n' +
    (image ? '🖼️ Imagem RP recebida e anexada à ficha.\n\n' : '') +
    'Responda cada pergunta com atenção. Você terá **1 minuto por pergunta**.\n' +
    '**Questão 1/' + app.questions.length + '**\n' + safe(app.questions[0])
  ));
  if (image) {
    intro.addMediaGalleryComponents(new D.MediaGalleryBuilder().addItems(
      new D.MediaGalleryItemBuilder().setURL(app.imageUrl).setDescription('Imagem fictícia do personagem RP')
    ));
  }
  await ticket.send({ components: [intro], flags: V2, allowedMentions: { parse: [] } });
  startQuestionTimer(i.guildId, app, ticket);
  return ticket;
}

function buildApplicationReview(app) {
  const pages = [];
  const pageCount = Math.ceil(app.answers.length / 5);
  for (let start = 0; start < app.answers.length; start += 5) {
    const pageNumber = Math.floor(start / 5) + 1;
    const c = new D.ContainerBuilder().setAccentColor(0xc83b46);
    c.addTextDisplayComponents(text('## 📋 FICHA DE RECRUTAMENTO — ' + pageNumber + '/' + pageCount));
    c.addSeparatorComponents(separator());
    if (start === 0) {
      c.addTextDisplayComponents(text(
        '**Candidato:** ' + safe(app.name) + '\n' +
        '**ID RP:** ' + safe(app.rpId) + '\n' +
        '**Discord:** <@' + app.userId + '>'
      ));
    }
    const end = Math.min(start + 5, app.answers.length);
    for (let index = start; index < end; index++) {
      c.addTextDisplayComponents(text(
        '**' + (index + 1) + '. ' + safe(app.questions[index]) + '**\n' +
        safe(app.answers[index]).slice(0, 3000)
      ));
    }
    c.addSeparatorComponents(separator());
    if (start === 0) {
      c.addActionRowComponents(row(
        button('grade:approve:' + app.id, '✅ Aprovar', B.Success),
        button('grade:reject:' + app.id, '❌ Reprovar', B.Danger)
      ));
    }
    pages.push({ components: [c], flags: V2, allowedMentions: { parse: [] } });
  }
  const imagePage = app.imageUrl ? {
    components: [new D.ContainerBuilder().setAccentColor(0xc83b46)
      .addTextDisplayComponents(text('## 🖼️ IMAGEM DO PERSONAGEM RP'))
      .addMediaGalleryComponents(new D.MediaGalleryBuilder().addItems(
        new D.MediaGalleryItemBuilder().setURL(app.imageUrl).setDescription('Imagem fictícia do personagem RP')
      ))],
    flags: V2,
    allowedMentions: { parse: [] }
  } : null;
  return { pages, imagePage };
}
async function handleResult(i, s, action, appId) {
  const app = s.applications[appId];
  if (!app || app.status !== 'pending' || !isReviewer(i, s)) {
    await i.reply({ content: 'Ficha indisponível ou você não tem permissão para avaliá-la.', flags: EPHEMERAL });
    return true;
  }
  const grade = Number(i.fields.getTextInputValue('grade').replace(',', '.'));
  const observation = i.fields.getTextInputValue('observation').trim();
  if (!Number.isFinite(grade) || grade < 0 || grade > 10) throw new Error('A nota deve ser um número entre 0 e 10.');
  if (!observation) throw new Error('Informe uma observação para registrar a avaliação.');
  app.status = action === 'approve' ? 'approved' : 'rejected';
  app.grade = grade;
  app.observation = observation;
  app.reviewerId = i.user.id;
  app.reviewedAt = Date.now();
  store.save();

  let roleResult = 'Nenhuma alteração de cargo solicitada.';
  if (action === 'approve') {
    const member = await i.guild.members.fetch(app.userId).catch(() => null);
    if (member) {
      const failures = [];
      if (s.removeRoleIds.length) {
        try { await member.roles.remove(s.removeRoleIds, 'Aprovado no recrutamento'); }
        catch (error) { failures.push('Não foi possível remover todos os cargos: ' + error.message); }
      }
      if (s.approvedRoleIds.length) {
        try { await member.roles.add(s.approvedRoleIds, 'Aprovado no recrutamento'); }
        catch (error) { failures.push('Não foi possível adicionar todos os cargos: ' + error.message); }
      }
      roleResult = failures.length ? failures.join('\n') : 'Cargos atualizados conforme a configuração.';
    } else {
      roleResult = 'O candidato não está mais no servidor; os cargos não foram alterados.';
    }
  }

  const report = new D.ContainerBuilder().setAccentColor(action === 'approve' ? 0x2e9d62 : 0xc83b46);
  report.addTextDisplayComponents(text('## ' + (action === 'approve' ? '✅ CANDIDATO APROVADO' : '❌ CANDIDATO REPROVADO')));
  report.addSeparatorComponents(separator());
  report.addTextDisplayComponents(text(
    '**Candidato:** ' + safe(app.name) + '\n' +
    '**ID RP:** ' + safe(app.rpId) + '\n' +
    '**Nota:** ' + grade + '/10\n' +
    '**Avaliador:** <@' + i.user.id + '>\n' +
    '**Observação:** ' + safe(observation) + '\n\n' +
    '**Cargos:** ' + safe(roleResult)
  ));
  const reportChannel = s.reportChannelId ? await i.guild.channels.fetch(s.reportChannelId).catch(() => null) : null;
  const ticket = app.channelId ? await i.guild.channels.fetch(app.channelId).catch(() => null) : null;
  const destinations = new Set([reportChannel?.isTextBased() ? reportChannel.id : null, ticket?.isTextBased() ? ticket.id : null].filter(Boolean));
  for (const id of destinations) {
    const channel = await i.guild.channels.fetch(id).catch(() => null);
    if (channel?.isTextBased()) await channel.send({ components: [report], flags: V2, allowedMentions: { parse: [] } }).catch(() => {});
  }
  if (s.announcementChannelId) {
    const announcement = await i.guild.channels.fetch(s.announcementChannelId).catch(() => null);
    if (announcement?.isTextBased()) {
      await announcement.send({
        content: action === 'approve'
          ? '🎉 Uma inscrição foi aprovada no recrutamento!'
          : '📋 Uma inscrição foi finalizada pela equipe de recrutamento.',
        allowedMentions: { parse: [] }
      }).catch(() => {});
    }
  }
  await i.reply({ content: '✅ Resultado registrado e configurações de cargos processadas.', flags: EPHEMERAL });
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
    const message = await channel.send(publicPanel(state(i.guildId), i.guild));
    const s = state(i.guildId);
    s.panel = { channelId: channel.id, messageId: message.id };
    store.save();
    await i.editReply('✅ Painel enviado com sucesso.');
    return true;
  }

  if (!i.isButton() && !i.isModalSubmit() && !i.isAnySelectMenu()) return false;
  if (!String(i.customId || '').startsWith('recruit:')) return false;
  const s = state(i.guildId);
  const action = i.customId.slice('recruit:'.length);

  if (action === 'settings') {
    if (!isReviewer(i, s)) {
      await i.reply({ content: 'Acesso restrito à equipe de recrutamento.', flags: EPHEMERAL });
      return true;
    }
    await i.reply(settingsMenu(s));
    return true;
  }

  if (action === 'status') {
    if (!isReviewer(i, s)) return i.reply({ content: 'Acesso restrito.', flags: EPHEMERAL }).then(() => true);
    await updateView(i, statusView(s));
    return true;
  }

  if (action === 'define') {
    if (!isReviewer(i, s)) return i.reply({ content: 'Acesso restrito.', flags: EPHEMERAL }).then(() => true);
    await updateView(i, defineSettings(s));
    return true;
  }

  if (action === 'toggle') {
    if (!isReviewer(i, s)) return i.reply({ content: 'Acesso restrito.', flags: EPHEMERAL }).then(() => true);
    s.open = !s.open;
    store.save();
    await updateView(i, settingsMenu(s));
    return true;
  }

  if (action === 'imageToggle') {
    if (!isReviewer(i, s)) return i.reply({ content: 'Acesso restrito.', flags: EPHEMERAL }).then(() => true);
    s.requireImage = !s.requireImage;
    store.save();
    await updateView(i, defineSettings(s));
    return true;
  }

  if (action === 'questions') {
    if (!isReviewer(i, s)) return i.reply({ content: 'Acesso restrito.', flags: EPHEMERAL }).then(() => true);
    await updateView(i, questionsView(s));
    return true;
  }

  if (action === 'qview:show' || action === 'qview:hide') {
    if (!isReviewer(i, s)) return i.reply({ content: 'Acesso restrito.', flags: EPHEMERAL }).then(() => true);
    const show = action === 'qview:show';
    await updateView(i, questionsView(s, show));
    return true;
  }

  if (action === 'qadd') {
    if (!isReviewer(i, s)) return i.reply({ content: 'Acesso restrito.', flags: EPHEMERAL }).then(() => true);
    if (s.questions.length >= MAX_QUESTIONS) {
      await i.reply({ content: 'O limite de 30 perguntas foi atingido.', flags: EPHEMERAL });
      return true;
    }
    await i.showModal(questionModal());
    return true;
  }

  if (action === 'qremove') {
    if (!isReviewer(i, s)) return i.reply({ content: 'Acesso restrito.', flags: EPHEMERAL }).then(() => true);
    if (!s.questions.length) {
      await updateView(i, questionsView(s, false, '🪫 Nenhuma pergunta cadastrada.'));
      return true;
    }
    const removed = s.questions.pop();
    store.save();
    await updateView(i, questionsView(s, false, '➖ Última pergunta removida: ' + safe(removed)));
    return true;
  }

  if (action === 'qaddSubmit' && i.isModalSubmit()) {
    if (!isReviewer(i, s)) return i.reply({ content: 'Acesso restrito.', flags: EPHEMERAL }).then(() => true);
    const question = i.fields.getTextInputValue('question').trim();
    if (question.length < 5) throw new Error('A pergunta precisa ter pelo menos 5 caracteres.');
    if (s.questions.length >= MAX_QUESTIONS) throw new Error('O limite de 30 perguntas foi atingido.');
    s.questions.push(question);
    store.save();
    const updated = questionsView(s, false, '✅ Pergunta adicionada e salva automaticamente.');
    if (i.isFromMessage?.()) await updateView(i, updated);
    else await i.reply(updated);
    return true;
  }

  if (action === 'channelTarget' && i.isStringSelectMenu()) {
    if (!isReviewer(i, s)) return i.reply({ content: 'Acesso restrito.', flags: EPHEMERAL }).then(() => true);
    const target = i.values[0];
    const validTargets = ['category', 'reports', 'announcements', 'clear:category', 'clear:reports', 'clear:announcements'];
    if (!validTargets.includes(target)) {
      await i.reply({ content: 'Campo de configuração inválido.', flags: EPHEMERAL });
      return true;
    }
    if (target.startsWith('clear:')) {
      const field = target.slice(6);
      if (field === 'category') s.categoryId = null;
      if (field === 'reports') s.reportChannelId = null;
      if (field === 'announcements') s.announcementChannelId = null;
      selectionTargets.delete(selectionKey(i));
      store.save();
      await updateView(i, defineSettings(s));
      return true;
    }
    selectionTargets.set(selectionKey(i), { kind: 'channel', target });
    await updateView(i, defineSettings(s, { kind: 'channel', target }));
    return true;
  }

  if (action === 'channelPick' && i.isChannelSelectMenu()) {
    if (!isReviewer(i, s)) return i.reply({ content: 'Acesso restrito.', flags: EPHEMERAL }).then(() => true);
    const pending = selectionTargets.get(selectionKey(i));
    if (!pending || pending.kind !== 'channel') {
      await i.reply({ content: 'Escolha primeiro o campo que deseja configurar.', flags: EPHEMERAL });
      return true;
    }
    const channelId = i.values[0];
    const channel = await i.guild.channels.fetch(channelId);
    if (pending.target === 'category' && channel.type !== D.ChannelType.GuildCategory) throw new Error('Selecione uma categoria.');
    if (pending.target !== 'category' && !channel.isTextBased()) throw new Error('Selecione um canal de texto.');
    if (pending.target === 'category') s.categoryId = channelId;
    if (pending.target === 'reports') s.reportChannelId = channelId;
    if (pending.target === 'announcements') s.announcementChannelId = channelId;
    selectionTargets.delete(selectionKey(i));
    store.save();
    await updateView(i, defineSettings(s));
    return true;
  }

  if (action === 'roleTarget' && i.isStringSelectMenu()) {
    if (!isReviewer(i, s)) return i.reply({ content: 'Acesso restrito.', flags: EPHEMERAL }).then(() => true);
    const target = i.values[0];
    const validTargets = ['approved', 'remove', 'recruiter', 'clear:approved', 'clear:remove', 'clear:recruiter'];
    if (!validTargets.includes(target)) {
      await i.reply({ content: 'Campo de configuração inválido.', flags: EPHEMERAL });
      return true;
    }
    if (target.startsWith('clear:')) {
      const field = target.slice(6);
      if (field === 'approved') s.approvedRoleIds = [];
      if (field === 'remove') s.removeRoleIds = [];
      if (field === 'recruiter') s.recruiterRoleId = null;
      selectionTargets.delete(selectionKey(i));
      store.save();
      await updateView(i, defineSettings(s));
      return true;
    }
    selectionTargets.set(selectionKey(i), { kind: 'role', target });
    await updateView(i, defineSettings(s, { kind: 'role', target }));
    return true;
  }

  if (action === 'rolePick' && i.isRoleSelectMenu()) {
    if (!isReviewer(i, s)) return i.reply({ content: 'Acesso restrito.', flags: EPHEMERAL }).then(() => true);
    const pending = selectionTargets.get(selectionKey(i));
    if (!pending || pending.kind !== 'role') {
      await i.reply({ content: 'Escolha primeiro o campo de cargo que deseja configurar.', flags: EPHEMERAL });
      return true;
    }
    const ids = [...i.values];
    if (pending.target === 'approved') s.approvedRoleIds = ids;
    if (pending.target === 'remove') s.removeRoleIds = ids;
    if (pending.target === 'recruiter') s.recruiterRoleId = ids[0] || null;
    if (s.recruiterRoleId) s.removeRoleIds = s.removeRoleIds.filter(id => id !== s.recruiterRoleId);
    s.removeRoleIds = s.removeRoleIds.filter(id => !s.approvedRoleIds.includes(id));
    selectionTargets.delete(selectionKey(i));
    store.save();
    await updateView(i, defineSettings(s));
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
    const active = Object.values(s.applications).some(app =>
      app.userId === i.user.id && ['image', 'answers', 'pending'].includes(app.status)
    );
    if (active) {
      await i.reply({ content: 'Você já possui uma inscrição em andamento neste servidor.', flags: EPHEMERAL });
      return true;
    }
    if (!s.categoryId) {
      await i.reply({ content: 'O recrutamento ainda não está totalmente configurado. Avise a equipe.', flags: EPHEMERAL });
      return true;
    }
    await i.showModal(candidateModal(s));
    return true;
  }

  if (action === 'candidateForm' && i.isModalSubmit()) {
    if (!s.open) {
      await i.reply({ content: '🔴 O formulário de recrutamento foi fechado.', flags: EPHEMERAL });
      return true;
    }
    const name = i.fields.getTextInputValue('rpName').trim();
    const rpId = i.fields.getTextInputValue('rpId').trim();
    if (name.length < 2 || rpId.length < 1) throw new Error('Preencha o nome e o ID fictício do personagem RP.');
    let image = null;
    if (s.requireImage) {
      const files = i.fields.getUploadedFiles('rpImage', true);
      image = files?.first();
      if (!image || !(image.contentType || '').startsWith('image/') || image.size > MAX_IMAGE_SIZE) {
        throw new Error('Envie uma imagem válida de até 8 MB pelo campo de upload.');
      }
    }
    await i.deferReply({ flags: EPHEMERAL });
    const ticket = await createCandidateTicket(i, client, s, name, rpId, image);
    await i.editReply('✅ Formulário recebido. Seu atendimento privado foi criado: <#' + ticket.id + '>.');
    return true;
  }

  if (action.startsWith('grade:') && i.isButton()) {
    if (!isReviewer(i, s)) {
      await i.reply({ content: 'Acesso restrito à equipe de recrutamento.', flags: EPHEMERAL });
      return true;
    }
    const parts = action.split(':');
    const app = s.applications[parts[2]];
    if (!app || app.status !== 'pending') {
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
    ['image', 'answers'].includes(item.status)
  );
  if (!app) return;
  if (app.status === 'image') {
    const attachment = message.attachments.find(file => (file.contentType || '').startsWith('image/') && file.size <= MAX_IMAGE_SIZE);
    if (!attachment) {
      await message.reply('Envie uma imagem fictícia do personagem RP com até 8 MB. Não envie RG ou documentos reais.');
      return;
    }
    app.imageUrl = attachment.url;
    app.status = 'answers';
    app.questionIndex = 0;
    store.save();
    await message.channel.send('🖼️ Imagem RP recebida.\n\n**Questão 1/' + app.questions.length + '**\n' + safe(app.questions[0]));
    startQuestionTimer(message.guild.id, app, message.channel);
    return;
  }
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
  app.questionDeadline = null;
  store.save();

  if (app.answers.length < app.questions.length) {
    await message.channel.send('**Questão ' + (app.answers.length + 1) + '/' + app.questions.length + '**\n' + safe(app.questions[app.answers.length]));
    startQuestionTimer(message.guild.id, app, message.channel);
    return;
  }

  app.status = 'pending';
  app.submittedAt = Date.now();
  app.questionDeadline = null;
  store.save();
  const review = buildApplicationReview(app);
  const reportChannel = s.reportChannelId ? await message.guild.channels.fetch(s.reportChannelId).catch(() => null) : null;
  const destination = reportChannel?.isTextBased() ? reportChannel : message.channel;
  if (review.imagePage) await destination.send(review.imagePage);
  for (const page of review.pages) await destination.send(page);
  await message.channel.send('✅ Prova concluída e encaminhada para correção manual.');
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
    .setDefaultMemberPermissions(P.ManageGuild),
  handle,
  onMessage,
  QUESTIONS,
  MAX_QUESTIONS
};
