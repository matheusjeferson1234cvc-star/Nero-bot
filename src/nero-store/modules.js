'use strict';
const {templates}=require('./templates');
const store=require('../store');
const sync=require('../site-sync');
const recruitment=require('../recruitment-v2');
const support=require('../nero-modules');
const ui=require('../ui');

async function configure(guild,key,resources,actor,{publishGoals,notify}={}){
 const {byChannel:c,byCategory:cat,roleIds:ids}=resources;
 const labels=templates[key].roles;
 const role=name=>ids[labels.indexOf(name)];
 const leaders=ids.slice(0,2);
 const ranks=ids.filter((_,i)=>!/^Responsável|Recrutador|Candidato|Em serviço/.test(labels[i]));
 const entry=ranks.at(-1);
 const g=store.get(guild.id);let s=g.settings;
 const post=async(name,payload)=>{
  const channel=await guild.channels.fetch(c[name]);
  const data=await payload;
  const message=await channel.send({...data,flags:require('discord.js').MessageFlags.IsComponentsV2});
  return {channelId:channel.id,messageId:message.id};
 };
 const reg=g.registration??={settings:{},records:{},nextId:1,panel:null,history:[]};
 const settings={...reg.settings,enabled:true,logChannelId:c['análise-registro'],approvedRoleIds:[entry],
  reviewerRoleIds:[role('Responsável Registro'),...leaders],removeRoleIds:role('Candidato aprovado')?[role('Candidato aprovado')]:[]};
 const registrationPanel=await post('registro',require('../registration').publicPanel(guild,settings,guild.client));
 const modules=g.neroModules??={panels:{},meetings:{},tickets:{},courses:{},audit:[]};
 modules.panels??={};
 const ticket=support.config({...modules.panels.support,categoryId:cat.staff,logChannelId:c['log-atendimento'],
  roleIds:[role('Responsável Atendimento'),...leaders],responsibleRoleIds:[role('Responsável Atendimento')]});
 const ticketPanel=await post('atendimento',support.supportPanel(guild,ticket));
 const hierarchy=g.hierarchy??={history:[],adminPanels:{},banner:true,count:true,showEmpty:false,titleStyle:'upper'};
 const management=await post('hierarquia',require('../hierarchy').panel(hierarchy));
 const patches=[];
 if(c.recrutamento){
  const r=recruitment.state(guild.id);
  const panel=await post('recrutamento',recruitment.publicPanel(r,guild));
  const meetings=g.meetingsV2??={items:{},logs:{}};
  const meetingPanel=await post('reuniões',require('../meeting-v2').main(meetings));
  const just=await post('justificativas',ui.justificationPanel(false,s.justifications.panelVisual));
  const exams=g.examsV1??={settings:{},exams:{},attempts:{},jobs:{}};
  await post('academia',require('../exams').listPanel(exams));
  patches.push(()=>{
   Object.assign(r,{panel,categoryId:cat.selection,reportChannelId:c['análise-recrutamento'],announcementChannelId:c.avisos,
    recruiterRoleId:role('Recrutador'),approvedRoleIds:[role('Candidato aprovado')]});
   Object.assign(meetings,{panel:meetingPanel,categoryId:cat.voice,logs:{...meetings.logs,report:c['log-geral']}});
   Object.assign(s.justifications,{panel:just,reviewChannelId:c.gestão,logChannelId:c['log-geral']});
   Object.assign(exams.settings,{category:cat.selection,logs:c['log-geral'],reviewRoles:[role('Recrutador'),...leaders]});
  });
 }
 if(c['bate-ponto']){
  const ref=await post('bate-ponto',ui.panel(s.panel,s.pointMode));
  patches.push(()=>{
   s.serviceRoleId=role('Em serviço');s.panel.published=ref;s.pointEventsChannelId=c['log-ponto'];s.presenceLogChannelId=c['log-ponto'];
   for(const shift of Object.values(s.shifts))Object.assign(shift,{roleIds:ranks.slice(-5),supervisorRoles:leaders,logChannelId:c['log-ponto']});
  });
 }
 if(c.boletins){
  const b=g.boletins??={records:[],nextPrison:1,nextVehicle:1};
  const panel=await post('boletins',require('../boletins-ui').panel(b.bannerUrl));
  patches.push(()=>Object.assign(b,{panel,prisonChannelId:c['log-geral'],vehicleChannelId:c['log-geral'],prisonRoleId:entry,vehicleRoleId:entry}));
 }
 if(c.metas){
  const goals=require('../metas');
  const ref=await post('metas',goals.panel({},guild));
  await (publishGoals||goals.bindStore)(guild.id,actor,ref,{participantRoles:ranks,reviewerRoles:[role('Responsável Metas'),...leaders],
   reviewChannelId:c.gestão,autoLogChannelId:c['log-metas'],resultChannelId:c['log-metas']});
 }
 s=g.settings;
 for(const apply of patches)apply();
 Object.assign(reg,{settings,panel:registrationPanel});
 modules.panels.support={...ticket,...ticketPanel};
 Object.assign(hierarchy,{roles:ranks,managerRoles:leaders,adminPanels:{...hierarchy.adminPanels,[management.channelId]:management.messageId}});
 s.guildAudit={...s.guildAudit,channelId:c['log-geral']};s.auditChannelId=c['log-geral'];s.logCategoryId=cat.audit;
 for(const [event,name] of Object.entries({join:'bem-vindo',leave:'saída',boost:'bem-vindo',invites:'log-geral'})){
  s.welcome[event]={...s.welcome[event],enabled:true,channelId:c[name],logChannelId:c['log-geral']};
 }
 store.save();
 if(notify)return notify(g);
 sync.requestUpdate(guild.client);
 if(c.recrutamento)sync.requestRecruitmentUpdate(guild.client,guild.id);
 try{await sync.pushGuildSettings(guild);}catch{console.warn('[Nero Store] Sincronização pendente',guild.id);}
}
module.exports={configure};
