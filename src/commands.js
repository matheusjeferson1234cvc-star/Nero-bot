'use strict';
const {SlashCommandBuilder,PermissionFlagsBits,ChannelType}=require('discord.js');
const neroModules=require('./nero-modules');
const meetingV2=require('./meeting-v2');
const welcome=require('./welcome');
const hierarchy=require('./hierarchy');
const competitions=require('./competitions');
const exams=require('./exams');
const command=new SlashCommandBuilder().setName('painelbateponto').setDescription('Publicar a Central de Ponto por equipes e turnos')
 .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
 .addChannelOption(o=>o.setName('canal').setDescription('Canal para publicar a Central de Ponto').addChannelTypes(ChannelType.GuildText).setRequired(false));
const justCommand=new SlashCommandBuilder().setName('paineljustificativas').setDescription('Publicar painel de justificativas no servidor')
 .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
 .addChannelOption(o=>o.setName('canal').setDescription('Canal de publicação').addChannelTypes(ChannelType.GuildText).setRequired(false));
const monitorCommand=new SlashCommandBuilder().setName('fiscalizarponto')
 .setDescription('Consultar e fiscalizar cartões de ponto (somente responsáveis)')
 .setDefaultMemberPermissions(null);
const commands=[command,justCommand,monitorCommand,...neroModules.commands.filter(c=>c.name==='painelatendimento'),meetingV2.command,meetingV2.presenceCommand,welcome.command,...hierarchy.commands,...competitions.commands,...exams.commands].map(c=>c.toJSON());
const expected=['painelbateponto','paineljustificativas','fiscalizarponto','painelatendimento','painelreuniao','presenca','boasvindas','painelhierarquia','efetivos','painelcompeticao','ranking','republicaraviso','aplicarprova'];
const expectedPermissions={painelbateponto:'32',paineljustificativas:'32',fiscalizarponto:null,painelatendimento:'8',painelreuniao:'8',presenca:'8',boasvindas:'8',painelhierarquia:'8',efetivos:'8',painelcompeticao:'8',ranking:'8',republicaraviso:'8',aplicarprova:'8'};
if(commands.length!==expected.length||expected.some(n=>!commands.some(c=>c.name===n))||commands.some(c=>c.default_member_permissions!==expectedPermissions[c.name]))throw Error('Registro de comandos Nero inválido');
module.exports={commands};
