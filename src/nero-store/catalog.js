'use strict';
const {ChannelType:T}=require('discord.js');
const small=s=>s.normalize('NFD').toLowerCase().replace(/[a-z]/g,c=>'ᴀʙᴄᴅᴇꜰɢʜɪᴊᴋʟᴍɴᴏᴘǫʀsᴛᴜᴠᴡxʏᴢ'[c.charCodeAt()-97]);
const palette='ED4245 C0392B E67E22 F1C40F D4AC0D B7950B 9B59B6 8E44AD 5865F2 3498DB 1ABC9C 2ECC71 95A5A6'.split(' ');
const ranks={
 pm:'Coronel|Tenente-Coronel|Major|Capitão|1º Tenente|2º Tenente|Subtenente|1º Sargento|2º Sargento|3º Sargento|Cabo|Soldado|Aluno Soldado',
 pc:'Delegado|Subdelegado|Coordenador|Coordenador Auxiliar|1º Investigador|2º Investigador|1º Escrivão|2º Escrivão|3º Escrivão|Perito|Agente',
 bope:'Comandante|Subcomandante|Major|Capitão|1º Tenente|2º Tenente|Subtenente|1º Sargento|2º Sargento|3º Sargento|Cabo|Soldado|Recruta',
 prf:'Diretor-Geral|Diretor Adjunto|Superintendente|Coordenador|Inspetor|Policial Rodoviário|Aluno PRF',
 hospital:'Diretor Geral|Vice-Diretor|Coordenador|Médico|Enfermeiro|Paramédico|Socorrista|Estagiário',
 'fac-coop':'Dono|Gerente',familia:'Dono|Subdono|Gerente',comunidade:'Dono|Administrador'
};
const rankColors={pc:'ED4245 C0392B E67E22 F1C40F 9B59B6 8E44AD 5865F2 3498DB 2980B9 1ABC9C 2ECC71',prf:'ED4245 C0392B E67E22 F1C40F 9B59B6 3498DB 2ECC71',hospital:'ED4245 E67E22 F1C40F 9B59B6 5865F2 3498DB 1ABC9C 2ECC71'};
const shifts={manha:'Manhã',tarde:'Tarde',noite:'Noite',madrugada:'Madrugada'};
const names={'fac-coop':'💎 FAC / COOP',familia:'👑 Família RP',pm:'🚔 Polícia Militar',pc:'🔎 Polícia Civil',bope:'💀 BOPE',prf:'🚨 PRF',hospital:'🏥 Hospital RP',comunidade:'🌐 Comunidade'};
const fixed={Veterano:'1ABC9C',Membro:'2ECC71',Novato:'95A5A6',Visitante:'7F8C8D',Booster:'EB459E',Aliado:'3498DB',Música:'1ABC9C','Advertência I':'F1C40F','Advertência II':'E67E22','Advertência III':'ED4245',Moderador:'9B59B6'};
function model(key){
 const fac=key==='fac-coop',family=key==='familia',community=key==='comunidade',medical=key==='hospital';
 const duty=!fac&&!family&&!community,police=duty&&!medical,goals=fac||family,selection=fac||duty;
 const top=ranks[key].split('|'),leaders=top.slice(0,family?3:2),roles=[...top],colors=rankColors[key]?.split(' ')||(duty?[...palette]:['ED4245','E67E22','F1C40F'].slice(0,top.length));
 function group(title,list,color='5865F2'){
  roles.push('§'+title);colors.push('424552');
  for(const role of list){roles.push(role);colors.push(fixed[role]||color);}
 }
 if(duty)group('Departamentos',[medical?'Diretoria':'Alto Comando',medical?'Comissão de Ética':'Corregedoria','Instrutor'],'F1C40F');
 if(community){
  group('Equipe',['Moderador','Resp. Atendimento','Auxiliar']);colors[colors.length-1]='3498DB';
  group('Comunidade',['Membro','Booster','Música']);
 }else{
  const subjects=family?['Registro','Metas']:['Recrutamento','Registro',...(fac?['Metas','Produção']:[]),'Atendimento'];
  group('Responsáveis',[...subjects,...(duty?['Academia']:[])].map(s=>'Resp. '+s),'9B59B6');
  group('Auxiliares',subjects.map(s=>'Aux. '+s),'3498DB');
 }
 if(goals)group(family?'Família':'Membros',['Veterano','Membro','Novato',...(family?['Aliado','Visitante','Booster']:[])]);
 if(duty){
  group('Supervisores',Object.values(shifts).map(s=>'Sup. '+s),'E67E22');
  group('Turnos',[...Object.values(shifts),'Em Serviço']);
 }
 if(!family)group('Disciplinar',['Advertência I','Advertência II','Advertência III']);
 if(selection){
  group('Acesso',[...(duty?['Efetivo']:[]),'Equipe de Recrutamento','Aguardando Registro','Aguardando Entrevista','Visitante']);
  group('Extras',['Booster','Música','Aliado','Bots']);
 }
 const groups=[];
 function add(id,label,access,list){
  const [icon,...title]=label.split(' ');
  const channels=list.map(([glyph,slug,alias,acl,mode])=>({
   id:alias||slug,name:glyph+'・'+small(slug),access:acl||access,
   type:mode==='voice'?T.GuildVoice:T.GuildText,readOnly:!mode
  }));
  groups.push({id,name:icon+' 『'+small(title.join(' '))+'』',access,channels});
 }
 const voice=(slug,acl,icon='🔊',alias)=>[icon,slug,alias,acl,'voice'];
 const chat=(slug,alias,acl,icon='💬')=>[icon,slug,alias,acl,'chat'];
 add('reception','🚪 Portaria','public',[['📥','entrada','bem-vindo'],['📤','saída'],['🔗','convites'],['🚀','boosts']]);
 if(duty)add('info','📚 Informações','public',[['📜','regras-rp'],['📚',medical?'manual-médico':'manual-de-conduta'],['📻','código-q'],...(medical?[['📋','protocolos-rp']]:[['🔢','código-numérico'],['🔤','alfabeto-fonético'],['⚖️',key==='prf'?'código-de-trânsito':'código-penal']]),['🎖️','hierarquia','patentes']]);
 if(selection)add('selection','📋 Recrutamento','public',[['📢','avisos','aviso-rec'],['📝','formulário','recrutamento'],['✅','aprovados'],chat('bate-papo-rec'),voice('aguardando','waiting','⌛','espera'),...[1,2,3].slice(0,key==='prf'?2:3).map(i=>voice('entrevista-0'+i,'interview','🎙️',i===1?'entrevista':'entrevista'+i))]);
 const registration=['🪪','registro','registro',family?'public':'registration'];
 const important=fac?[['📢','avisos'],['📜','regras-da-org'],['📅','ausências','justificativas'],['📻','rádio'],['👕','uniforme'],['⚠️','advertências'],['⬆️','promoções'],['⬇️','rebaixamentos']]:
 family?[['📢','avisos'],['📜','regras'],['👕','uniforme'],registration]:
 community?[['📜','regras'],['📢','avisos'],['🎉','eventos']]:
 [['📢','comunicados','avisos'],['👕',medical?'uniformes':'fardamento'],['🚑',medical?'ambulâncias':'viaturas'],...(!medical?[['📜','normas-internas']]:[]),['📅','justificações','justificativas']];
 add('important',community?'📌 Informações':'📌 Importante',community?'public':'members',important);
 if(goals)add('goals',fac?'🎯 Obrigatório':'🎯 Metas','members',[['📊','metas-gerais'],['📈','resultados-diários'],['📦','entrega-de-metas','metas'],...(fac?[registration]:[])]);
 if(duty)add('service',medical?'🏥 Serviço médico':key==='prf'?'🚨 Serviço rodoviário':'🚨 Serviço policial','members',[registration,['🕒','bate-ponto'],['📅',medical?'plantões-ativos':'turnos-ativos','turnos'],...(medical?[['🩺','painel-prontuário','prontuario'],['📑','relatórios-médicos','relatorios']]:[['📋','painel-boletim','boletins'],['🚓','boletins-de-prisão','prisao'],['🚗','apreensões-veiculares','veiculos']])]);
 const rooms=community?['geral-01','geral-02','games']:medical?['resgate-01','resgate-02','plantão']:police?['patrulha-01','patrulha-02','operação']:fac?['call-fac-01','call-fac-02']:['call-01','call-02'];
 add('members',community?'🌐 Comunidade':medical?'🚑 Hospital':police?'🚔 Corporação':fac?'👥 Facção':'👥 Família','members',[chat(fac?'bate-papo-da-fac':police?'bate-papo-da-corp':'bate-papo','chat'),chat(goals?'prints':'mídias',null,null,'📸'),...(goals?[chat('clips',null,null,'🎬')]:community?['memes','sugestões','comandos'].map(x=>chat(x)):[]),...rooms.map(x=>voice(x,null,'📡'))]);
 if(duty)add('academy',medical?'🎓 Capacitação':'🎓 Academia','members',[['📢','avisos-de-cursos'],['📚','materiais'],['🎓','provas','academia'],voice('sala-de-instrução')]);
 if(selection)add('voice','📅 Reuniões','members',[['📆','agendamento','reuniões'],voice('reunião-geral',null,'👥'),voice('reunião-superior','superior','👑')]);
 if(duty)add('ethics',medical?'⚖️ Comissão de Ética':'⚖️ Corregedoria','ethics',[chat(medical?'chat-ética':'chat-corregedoria'),...(!medical?[['📁','gestão-do-efetivo']]:[]),['📑','processos-internos'],['⚠️','advertências']]);
 add('music',medical?'🎵 Descanso':police?'🎵 À paisana':'🎵 Músicas','members',[chat('pedir-música','música',null,'🎶'),voice(fac?'ouvindo-música¹':'ouvindo-música',null,'🎧'),...(fac?[voice('ouvindo-música²',null,'🎧')]:[])]);
 if(!family){
  add('support','🎫 Atendimento','public',[['🎟️','abrir-atendimento','atendimento']]);
  add('tickets','🎫 Tickets','support',[]);
 }
 add('staff',medical?'👑 Diretoria':police?'🎖️ Alto comando':community?'🛡️ Staff':'👑 Liderança',community?'staff':'leaders',[
  chat(medical?'chat-diretoria':police?'chat-alto-comando':community?'chat-staff':fac?'bate-papo-liderança':'chat-liderança','gestão'),
  community?['⚠️','advertências']:['📊','painel-hierarquia','hierarquia'],
  ...(fac?[['💰','financeiro']]:duty?[['📁','gestão-geral']]:[]),voice(duty?'gabinete':community?'call-staff':'call-liderança',null,'👑')]);
 if(fac)add('production','🏭 Produção','members',[chat('produção',null,null,'📦'),['📍','local-de-farm'],voice('call-produção',null,'🏭')]);
 if(duty)add('exams','🔐 Execução de provas','academy',[['✅','resultados-aprovados'],['❌','resultados-reprovados']]);
 const logs=[...(selection?['recrutamento']:[]),...(!community?['registro']:[]),...(goals?['metas']:[]),...(duty?['manhã','tarde','noite','madrugada',medical?'prontuário':'boletim','presença','provas']:[]),...(selection?['justificações','reunião']:[]),...(!community&&!family?['hierarquia']:[]),...(!family?['atendimento']:[]),'gerais'];
 add('audit','📁 Logs','leaders',logs.map(x=>['📁','logs-'+x,x==='gerais'?'log-geral':'log-'+x,'log:'+x]));
 const extra=[...(goals?['metas']:[]),...(duty?['bate-ponto','provas']:[]),...(police?['boletins']:[]),...(medical?['prontuário RP']:[]),...(fac?['produção']:[]),...(community?['eventos','sugestões']:[])];
 const systems=['Boas-vindas','Saída','Convites','Boosts','Música','Notificações','Logs',...(!community?['Registro','Hierarquia']:[]),...(!family?['Atendimento','Tickets','Advertências']:[]),...(selection?['Recrutamento','Reuniões','Justificações']:[]),...extra.filter(x=>!['produção','eventos','sugestões'].includes(x))];
 return {key,label:names[key].split(' ').slice(1).join(' '),emoji:names[key].split(' ')[0],extra,groups,roles,colors,leaders,systems,duty,selection,police,medical,community,family,ranks:goals?[...top,'Veterano','Membro','Novato']:community?['Membro']:top};
}
const templates=Object.freeze(Object.fromEntries(Object.keys(names).map(k=>[k,model(k)])));
function layout(key){if(!Object.hasOwn(templates,key))throw Error('Modelo inexistente.');return templates[key].groups;}
function roleName(label,index,key){
 if(label.startsWith('§'))return '━━━━ 『'+small(label.slice(1))+'』 ━━━━';
 const icons=key==='pc'?['👑','⚜️','🎖️','🏅','🔎','🔍','📑','📋','📝','🔬','🛡️']:['👑','💎','🎖️','🏅'];
 const icon={Veterano:'🏆',Membro:'👤',Novato:'🌱',Visitante:'🚪',Booster:'🚀',Música:'🎧',Aliado:'🤝',Bots:'🤖',Efetivo:'🛡️',Instrutor:'🎓',Corregedoria:'⚖️','Alto Comando':'🎖️','Equipe de Recrutamento':'📋','Aguardando Registro':'🪪','Aguardando Entrevista':'⌛','Em Serviço':'🟢',Manhã:'🌅',Tarde:'☀️',Noite:'🌙',Madrugada:'🌌',Moderador:'🛡️'};
 return (icon[label]||icons[index]||(/^Advertência/.test(label)?'⚠️':/^Resp/.test(label)?'📋':/^Aux/.test(label)?'🔹':/^Sup/.test(label)?'🛡️':'🔰'))+'・'+small(label);
}
module.exports={templates,layout,roleName,small,shifts};
