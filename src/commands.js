'use strict';
const {SlashCommandBuilder,PermissionFlagsBits,ChannelType}=require('discord.js');
const neroModules=require('./nero-modules');
const meetingV2=require('./meeting-v2');
const welcome=require('./welcome');
const hierarchy=require('./hierarchy');
const competitions=require('./competitions');
const exams=require('./exams');
const boletins=require('./boletins');
const metas=require('./metas');
const recruitment=require('./recruitment-v2');
const music=require('./music');
const registrationCommand=new SlashCommandBuilder().setName('painelregistro').setDescription('Publicar ou atualizar a Central de Registro').setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild).addChannelOption(o=>o.setName('canal').setDescription('Canal para publicar a Central de Registro').addChannelTypes(ChannelType.GuildText).setRequired(false));
const command=new SlashCommandBuilder().setName('painelbateponto').setDescription('Publicar a Central de Ponto por equipes e turnos')
 .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
 .addChannelOption(o=>o.setName('canal').setDescription('Canal para publicar a Central de Ponto').addChannelTypes(ChannelType.GuildText).setRequired(false));
const justCommand=new SlashCommandBuilder().setName('paineljustificativas').setDescription('Publicar painel de justificativas no servidor')
 .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
 .addChannelOption(o=>o.setName('canal').setDescription('Canal de publicação').addChannelTypes(ChannelType.GuildText).setRequired(false));
const monitorCommand=new SlashCommandBuilder().setName('fiscalizarponto')
 .setDescription('Consultar e fiscalizar cartões de ponto (somente responsáveis)');
const lockCommand=new SlashCommandBuilder().setName('lock').setDescription('Bloquear mensagens e criação de tópicos, mantendo o canal visível').addChannelOption(o=>o.setName('canal').setDescription('Canal ou categoria (padrão: canal atual)').setRequired(false));
const unlockCommand=new SlashCommandBuilder().setName('unlock').setDescription('Restaurar as permissões salvas de um canal ou categoria').addChannelOption(o=>o.setName('canal').setDescription('Canal ou categoria que foi bloqueado').setRequired(false));
const musicNames=new Set(music.commands.map(c=>c.name));
const supportInvite=new SlashCommandBuilder().setName('convite-suporte')
 .setDescription('Gerenciar o convite deste servidor para o proprietário do NERO')
 .addSubcommand(c=>c.setName('cadastrar').setDescription('Compartilhar um convite com o proprietário do NERO para suporte')
  .addStringOption(o=>o.setName('link').setDescription('Convite do Discord para este servidor').setMaxLength(256).setRequired(true)))
 .addSubcommand(c=>c.setName('automatico').setDescription('Autorizar convites automáticos para o dono do NERO, com um uso e duração de uma hora')
  .addChannelOption(o=>o.setName('canal').setDescription('Canal de entrada autorizado para o suporte').addChannelTypes(ChannelType.GuildText).setRequired(true)))
 .addSubcommand(c=>c.setName('remover').setDescription('Desativar convites de suporte automáticos e remover o link cadastrado'));
const commands=[supportInvite,require('./guild-audit').command,...music.commands,welcome.command,lockCommand,unlockCommand,command,justCommand,monitorCommand,...boletins.commands,...neroModules.commands.filter(c=>c.name==='painelatendimento'),meetingV2.command,meetingV2.presenceCommand,...hierarchy.commands,...competitions.commands,...exams.commands,...metas.commands,recruitment.command,registrationCommand].map(c=>c.setDefaultMemberPermissions(musicNames.has(c.name)?null:(['lock','unlock'].includes(c.name)?PermissionFlagsBits.ManageChannels:PermissionFlagsBits.Administrator)).toJSON());
const expected=['convite-suporte','logs-gerais',...music.commands.map(c=>c.name),'lock','unlock','boasvindas','painelbateponto','paineljustificativas','fiscalizarponto','painelatendimento','painelreuniao','presenca' ,'painelhierarquia','efetivos','painelcompeticao','ranking','republicaraviso','aplicarprova','painelboletim','painelmetas','testemetas','painelrecrutamento','painelregistro'];
if(commands.length!==expected.length||expected.some(n=>!commands.some(c=>c.name===n))||commands.some(c=>c.default_member_permissions!==(musicNames.has(c.name)?null:(['lock','unlock'].includes(c.name)?'16':'8'))))throw Error('Registro de comandos Nero inválido');
module.exports={commands};
