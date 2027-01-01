'use strict';
const {templates,shifts}=require('./catalog');
const store=require('../store');
const sync=require('../site-sync');
const recruitment=require('../recruitment-v2');
const support=require('../nero-modules');
const ui=require('../ui');
const D=require('discord.js');

async function configure(guild,key,resources,actor,{publishGoals,notify,options={},onStep=async()=>{}}={}){
 const {byChannel:c,byCategory:cat,roleIds:ids}=resources,d=templates[key];
 const role=name=>ids[d.roles.indexOf(name)];
 const roles=names=>names.map(role).filter(Boolean);
 const leaders=roles(d.leaders),ranks=roles(d.ranks),entry=ranks.at(-1);
 const team=name=>roles(['Resp. '+name,'Aux. '+name,...d.leaders]);
 const g=store.get(guild.id),messages={};
 const post=async(name,payload)=>{
  const channel=await guild.channels.fetch(c[name]);
  const data=await payload;
  const message=await channel.send({...data,flags:D.MessageFlags.IsComponentsV2,allowedMentions:{parse:[]}});
  return messages[name]={channelId:channel.id,messageId:message.id};
 };
 const card=(title,body,id,label)=>{
  const box=new D.ContainerBuilder().setAccentColor(options.color||0x8b5cf6).addTextDisplayComponents(new D.TextDisplayBuilder().setContent('## '+title+'\n'+body));
  if(id)box.addActionRowComponents(new D.ActionRowBuilder().addComponents(new D.ButtonBuilder().setCustomId('nstore:'+id).setLabel(label).setStyle(D.ButtonStyle.Primary)));
  return {components:[box]};
 };
 const patches=[];
 if(c.registro){
  const reg=g.registration??={settings:{},records:{},nextId:1,panel:null,history:[]};
  const settings={...reg.settings,enabled:true,logChannelId:c['log-registro'],approvedRoleIds:[entry,...roles(['Efetivo'])],
   reviewerRoleIds:team('Registro'),removeRoleIds:roles(['Aguardando Registro','Aguardando Entrevista','Visitante']),
   nicknameTag:options.tag??reg.settings.nicknameTag??'',nicknameTemplate:reg.settings.nicknameTemplate||'『{tag}』 {name} {id}'};
  if(options.org)settings.panelTitle='Registro • '+options.org;
  const panel=await post('registro',require('../registration').publicPanel(guild,settings,guild.client));
  patches.push(()=>Object.assign(reg,{settings,panel}));
 }
 if(c.atendimento){
  const modules=g.neroModules??={panels:{},meetings:{},tickets:{},courses:{},audit:[]};
  modules.panels??={};
  const agents=roles(['Resp. Atendimento','Aux. Atendimento','Moderador','Auxiliar']);
  const ticket=support.config({...modules.panels.support,...(options.color!==undefined?{color:'#'+options.color.toString(16).padStart(6,'0')}:{}),categoryId:cat.tickets,logChannelId:c['log-atendimento'],roleIds:agents,responsibleRoleIds:agents});
  ticket.options=ticket.options.map(o=>({...o,roleIds:agents,categoryId:cat.tickets}));
  const ref=await post('atendimento',support.supportPanel(guild,ticket));
  patches.push(()=>{modules.panels.support={...ticket,...ref};});
 }
 const hierarchy=g.hierarchy??={history:[],adminPanels:{},banner:true,count:true,showEmpty:false,titleStyle:'upper'};
 if(c.hierarquia){
  const management=await post('hierarquia',require('../hierarchy').panel(hierarchy));
  patches.push(()=>Object.assign(hierarchy,{roles:ranks.filter(id=>!leaders.includes(id)),managerRoles:leaders,siteChannelId:c.patentes||null,adminPanels:{...hierarchy.adminPanels,[management.channelId]:management.messageId}}));
 }
 if(c.advertências){
  const discipline={...hierarchy.discipline,enabled:true,managerRoles:roles([...d.leaders,'Corregedoria','Comissão de Ética','Moderador']),
   roleIds:roles(['Advertência I','Advertência II','Advertência III']),publicationChannelId:c.advertências,cards:hierarchy.discipline?.cards||[],pending:hierarchy.discipline?.pending||{}};
  patches.push(()=>{hierarchy.discipline=discipline;});
 }
 if(d.selection){
  const r=recruitment.state(guild.id);
  const panel=await post('recrutamento',recruitment.publicPanel(r,guild));
  await post('log-recrutamento',card('Entrevistas','Após a entrevista, informe o ID do candidato aprovado.','interview','Liberar registro'));
  const meetings=g.meetingsV2??={items:{},logs:{}};
  const meetingPanel=await post('reuniões',require('../meeting-v2').main(meetings));
  const just=await post('justificativas',ui.justificationPanel(false,g.settings.justifications.panelVisual));
  patches.push(()=>{
   Object.assign(r,{panel,categoryId:cat.selection,reportChannelId:c['log-recrutamento'],announcementChannelId:c.aprovados,
    recruiterRoleId:role('Equipe de Recrutamento'),approvedRoleIds:[role('Aguardando Entrevista')],removeRoleIds:roles(['Visitante'])});
   Object.assign(meetings,{panel:meetingPanel,categoryId:cat.voice,logs:{...meetings.logs,report:c['log-reunião']}});
   Object.assign(g.settings.justifications,{panel:just,reviewChannelId:c['log-justificações'],logChannelId:c['log-justificações']});
  });
 }
 if(d.duty){
  const exams=g.examsV1??={settings:{},exams:{},attempts:{},jobs:{}};
  if(Object.values(exams.exams).some(x=>x.open))await post('academia',require('../exams').listPanel(exams));
  const ref=await post('bate-ponto',ui.panel(g.settings.panel,g.settings.pointMode));
  await post('turnos',card(d.medical?'Plantões':'Turnos',Object.entries(g.settings.shifts).map(([k,v])=>shifts[k]+' • '+v.start+' – '+v.end).join('\n'),'active','Consultar ativos'));
  patches.push(()=>{
   Object.assign(exams.settings,{category:cat.exams,logs:c['log-provas'],approved:c['resultados-aprovados'],rejected:c['resultados-reprovados'],reviewRoles:roles(['Instrutor','Resp. Academia',...d.leaders])});
   const s=g.settings;s.serviceRoleId=role('Em Serviço');s.panel.published=ref;s.pointEventsChannelId=c['log-geral'];s.presenceLogChannelId=c['log-presença'];
   for(const [k,name] of Object.entries(shifts))Object.assign(s.shifts[k],{roleIds:[role(name)],supervisorRoles:[role('Sup. '+name)],logChannelId:c['log-'+name.toLowerCase()]});
  });
 }
 if(d.police){
  const b=g.boletins??={records:[],nextPrison:1,nextVehicle:1};
  const panel=await post('boletins',require('../boletins-ui').panel(b.bannerUrl));
  patches.push(()=>Object.assign(b,{panel,prisonChannelId:c.prisao,vehicleChannelId:c.veiculos,prisonRoleId:role('Efetivo'),vehicleRoleId:role('Efetivo')}));
 }
 if(d.medical)await post('prontuario',card('Prontuário fictício • RP','Use somente personagens. Não informe dados pessoais ou de saúde reais.','record','Registrar atendimento RP'));
 if(c.metas){
  const goals=require('../metas');
  const ref=await post('metas',goals.panel({},guild));
  await (publishGoals||goals.bindStore)(guild.id,actor,ref,{participantRoles:ranks,reviewerRoles:team('Metas'),reviewChannelId:c['log-metas'],autoLogChannelId:c['log-metas'],resultChannelId:c['resultados-diários']});
  await post('metas-gerais',card('Metas gerais','Entregue os comprovantes em <#'+c.metas+'>. Resultados em <#'+c['resultados-diários']+'>.'));
 }
 await onStep('panels',messages);
 for(const apply of patches)apply();
 const s=g.settings;
 s.guildAudit={...s.guildAudit,channelId:c['log-geral']};s.auditChannelId=c['log-geral'];s.logCategoryId=cat.audit;
 for(const [event,name] of Object.entries({join:'bem-vindo',leave:'saída',boost:'boosts',invites:'convites'})){
  s.welcome[event]={...s.welcome[event],enabled:true,channelId:c[name],logChannelId:event==='invites'?c.convites:c['log-geral']};
 }
 s.welcome.join.roleId=role(d.community?'Membro':'Visitante');
 s.notifications.pointDm=true;
 if(options.org)g.settings.welcome.join.message='Bem-vindo(a), {membro}, a '+D.escapeMarkdown(options.org)+'! Somos {total} membros.';
 g.neroInstallation={key,channels:c,categories:cat,roles:Object.fromEntries(d.roles.map((name,i)=>[name,ids[i]])),messages,options,syncPending:true};
 resources.messages=messages;
 store.save();
 if(notify)return notify(g);
 sync.requestUpdate(guild.client);
 if(c.recrutamento)sync.requestRecruitmentUpdate(guild.client,guild.id);
 try{await sync.pushGuildSettings(guild);}
 catch{console.warn('[Nero Store] Sincronização pendente',guild.id);}
 resources.syncPending=g.neroInstallation.syncPending;
}
module.exports={configure};
