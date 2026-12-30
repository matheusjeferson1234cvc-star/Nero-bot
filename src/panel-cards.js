'use strict';

// Only include fields intended for the recipient. Never spread the internal record.
const date = ms => new Date(ms).toLocaleString('pt-BR',{
  timeZone:'America/Sao_Paulo',dateStyle:'short',timeStyle:'short'
});
function evaluation(a) {
  const recruitment = !a.exam;
  const fields = recruitment
    ? [['Nome RP',a.name],['ID RP',a.rpId]]
    : [['Prova',a.exam.name]];
  fields.push(['Perguntas respondidas',a.answers.length+' de '+(a.exam || a).questions.length]);
  if(a.submittedAt) fields.push(['Entrega',date(a.submittedAt)]);
  const title = recruitment ? 'Ficha de recrutamento' : 'Avaliação';
  if(a.status==='cancelled'){
    fields.push(['Motivo','Cinco minutos de inatividade. Aguarde uma nova abertura.']);
    return {title,status:'Cancelada',tone:'red',fields};
  }
  if(a.status==='approved'||a.status==='rejected'){
    fields.push(['Nota',a.grade+'/10'],['Avaliador',a.reviewerId || a.reviewer],['Observações',a.observation || 'Sem observações']);
    if(a.roleResult?.summary) fields.push(['Cargos',a.roleResult.summary]);
    if(a.timedOut) fields.push(['Prazo','Tempo limite atingido']);
    const approved=a.status==='approved';
    return {title,status:approved?'Aprovado':'Reprovado',tone:approved?'green':'red',fields};
  }
  fields.push(['Próxima etapa','Ticket encerrado. Aguarde o resultado da equipe.']);
  return {title,status:a.timedOut?'Tempo encerrado':'Em análise',tone:'amber',fields};
}

function meeting(x,j) {
  const pending=j.status==='pending', approved=j.status==='approved';
  const fields=[['Reunião',x.title],['Horário',date(x.when)],['Protocolo',j.id],
    ['Motivo informado',j.reason],['Enviada em',date(j.at)]];
  if(!pending) fields.push(['Analisada por',j.reviewer],['Decisão',date(j.decidedAt)]);
  fields.push(['Alcance','Este pedido se aplica apenas à reunião e não altera faltas do turno.']);
  return {title:'Justificativa de reunião',status:pending?'Em análise':approved?'Aprovada':'Recusada',
    tone:pending?'amber':approved?'green':'red',fields};
}

function registration(record) {
  const approved=record.status==='approved';
  const fields=[['Nome na cidade',record.cityName],['ID do jogador',record.playerId],['Protocolo',record.code||record.id]];
  if(approved) fields.push(['Apelido',record.nicknameAfter],['Tag',record.appliedTag||'Não configurada']);
  else fields.push(['Motivo',record.rejectionReason],['Próxima etapa','Corrija os dados e procure a administração para enviar um novo registro.']);
  return {title:'Registro oficial',status:approved?'Aprovado':'Recusado',tone:approved?'green':'red',fields};
}

function disciplinary(guild,c,status) {
  const rank=guild.roles?.cache?.get(c.rankId)?.name || c.rankId || 'Não cadastrada';
  return {title:'Notificação disciplinar',status,tone:'red',fields:[
    ['Patente',rank],['Motivo',c.reason],['Aplicação',date(c.createdAt)],
    ['Vencimento',c.expiresAt?date(c.expiresAt):'Indeterminado'],
    ['Responsável',c.actorId],['Protocolo','ADV-'+c.id]
  ]};
}
module.exports={date,evaluation,meeting,registration,disciplinary};
