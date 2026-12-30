'use strict';

const core=require('./core');
const ui=require('./ui');
const {recordedTimes}=require('./receipt-time');

function dateTime(at,timezone='America/Sao_Paulo'){
 if(!Number.isFinite(at))return 'Não informado';
 const options={dateStyle:'short',timeStyle:'short',timeZone:timezone};
 try{return new Date(at).toLocaleString('pt-BR',options);}
 catch{return new Date(at).toLocaleString('pt-BR',{...options,timeZone:'America/Sao_Paulo'});}
}

function shiftName(shift){
 return core.SHIFTS[shift]?.split(' ').slice(1).join(' ')||'Geral';
}

function receiptModel(card,member,timezone){
 const {start,end}=recordedTimes(card,member);
 const pauses=(card.history||[]).filter(h=>h.event==='paused').length;
 return {title:'Comprovante de ponto',status:'Encerrado',tone:'green',fields:[
  ['Cartão',card.id],['Equipe',card.name],['Turno',shiftName(card.shift)],
  ['Entrada',dateTime(start,timezone)],['Saída',dateTime(end,timezone)],
  ['Pausas da equipe',String(pauses)],['Horas válidas',core.format(core.durationFor(member,end))]
 ]};
}

function inviteModel(card,guild,join=false){
 const leader=guild.members?.cache?.get(card.leaderId);
 return {title:join?'Entrar na equipe':'Novo ponto em equipe',status:'Convite pendente',tone:'amber',fields:[
  ['Equipe',card.name],['Turno',shiftName(card.shift)],['Cartão',card.id],
  ['Responsável',leader?.displayName||card.leaderId],['Modalidade','Horas do turno'],
  ['Início da contagem',join?'Após seu aceite':'Quando todos aceitarem']
 ]};
}

function outcomeModel(cardId,content){
 const waiting=content.startsWith('✅ Aceito.');
 const ok=content.startsWith('✅');
 const rejected=content.startsWith('❌');
 const status=waiting?'Aguardando equipe':ok?'Confirmado':rejected?'Recusado':'Indisponível';
 const tone=waiting?'amber':ok?'green':rejected?'red':'amber';
 return {title:'Convite de equipe',status,tone,fields:[
  ['Cartão',cardId],['Situação',content.replace(/^(✅|❌|⌛|⚠️) /u,'').replaceAll('**','')]
 ]};
}

function justificationModel(j,guild,timezone){
 const {start,end,count}=ui.justificationPeriod(j);
 const pending=j.status==='pending',approved=j.status==='approved';
 const fields=[
  ['Protocolo',j.id],['Turno',shiftName(j.shift)],['Período',start===end?start:start+' a '+end],
  ['Dias de serviço',String(count)],['Motivo informado',j.reason],['Enviada em',dateTime(j.at,timezone)]
 ];
 if(!pending){
  const reviewer=guild.members?.cache?.get(j.reviewerId);
  fields.push(['Analisada por',reviewer?.displayName||j.reviewerId||'Administração'],
   ['Analisada em',dateTime(j.decidedAt,timezone)],
   ['Resultado',approved?'Falta abonada nos dias de serviço aprovados.':'Falta não abonada. Ela será considerada na avaliação de presença.']);
 }
 return {title:'Justificativa de ausência',status:pending?'Em análise':approved?'Aprovada':'Recusada',
  tone:pending?'amber':approved?'green':'red',fields};
}

module.exports={receiptModel,inviteModel,outcomeModel,justificationModel};
