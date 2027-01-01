'use strict';
const D=require('discord.js');
const store=require('../store');
const fields=['Personagem fictício','ID do personagem','Motivo fictício no RP','Procedimento no RP','Observações do RP'];
function form(id,title,labels){
 const modal=new D.ModalBuilder().setTitle(title).setCustomId('nstore:'+id);
 labels.forEach((label,n)=>modal.addLabelComponents(new D.LabelBuilder().setLabel(label).setTextInputComponent(
  new D.TextInputBuilder().setCustomId('item'+n).setStyle(D.TextInputStyle.Short).setMaxLength(160).setRequired(n!==4))));
 return modal;
}
async function handle(i){
 const state=store.get(i.guild.id),data=state.neroInstallation;
 const answer=content=>i.reply({content,flags:D.MessageFlags.Ephemeral,allowedMentions:{parse:[]}});
 if(!data)return answer('Painel indisponível.');
 const {roles:r,channels:c}=data;
 const has=(...names)=>names.some(n=>r[n]&&i.member.roles.cache.has(r[n]));
 if(i.customId==='nstore:active'&&c.turnos===i.channelId){
  const active=Object.values(state.cards).filter(x=>x.status==='active');
  return answer('**Pontos ativos**  '+active.length+'\n'+active.slice(0,20).map(x=>x.shift+' • <@'+x.leaderId+'>').join('\n'));
 }
 if(i.customId.startsWith('nstore:record')&&data.key==='hospital'&&i.channelId===c.prontuario&&has('Efetivo')){
  if(i.isButton())return i.showModal(form('record-save','Somente RP • Não use dados reais',fields));
  await i.deferReply({flags:D.MessageFlags.Ephemeral});
  const values=fields.map((_,n)=>D.escapeMarkdown(i.fields.getTextInputValue('item'+n).trim()).replace(/@/g,'＠'));
  const output=await i.guild.channels.fetch(c.relatorios);
  const log=await i.guild.channels.fetch(c['log-prontuário']);
  if(!output||!log||[output,log].some(ch=>ch.permissionsFor(i.guild.roles.everyone).has(D.PermissionFlagsBits.ViewChannel)))throw Error('Verifique a privacidade dos canais de RP.');
  const report=await output.send({content:'### Atendimento fictício • RP\n'+fields.map((key,n)=>'**'+key+'**  '+(values[n]||'—')).join('\n'),allowedMentions:{parse:[]}});
  await log.send({content:'Relatório RP '+report.id+' • Autor '+i.user.id,allowedMentions:{parse:[]}});
  return i.editReply('Registro fictício publicado.');
 }
 if(i.customId.startsWith('nstore:interview')&&i.channelId===c['log-recrutamento']&&(i.user.id===i.guild.ownerId||has('Equipe de Recrutamento','Resp. Recrutamento','Aux. Recrutamento'))){
  if(i.isButton())return i.showModal(form('interview-pass','Aprovar entrevista',['ID Discord do candidato aprovado']));
  const id=i.fields.getTextInputValue('item0').trim();
  if(!/^\d{17,20}$/.test(id)||id===i.user.id)return answer('Informe o ID de outro membro.');
  await i.deferReply({flags:D.MessageFlags.Ephemeral});
  const member=await i.guild.members.fetch(id),waiting=r['Aguardando Entrevista'],next=r['Aguardando Registro'];
  const role=await i.guild.roles.fetch(next);
  if(member.user.bot||!member.roles.cache.has(waiting)||!role?.editable||role.permissions.bitfield!==0n)return i.editReply('Candidato ou cargo inválido.');
  await member.roles.add(next,'Entrevista aprovada por '+i.user.id);
  await member.roles.remove(waiting,'Entrevista concluída');
  return i.editReply('Registro liberado.');
 }
 return answer('Ação indisponível para seu cargo ou canal.');
}
module.exports={handle};
