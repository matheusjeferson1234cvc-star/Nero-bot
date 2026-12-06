'use strict';
const CATEGORIES=[
 {id:'pessoa',name:'Crimes contra a pessoa',emoji:'👤'},
 {id:'armas',name:'Armas e violência',emoji:'🛡️'},
 {id:'patrimonio',name:'Crimes patrimoniais',emoji:'🏦'},
 {id:'organizacao',name:'Organização e facção',emoji:'🚨'},
 {id:'ordem',name:'Outros crimes e ordem pública',emoji:'📋'}
];
const ARTICLES=[
 {id:'01',name:'Homicídio doloso',category:'pessoa',normal:40,reduced:32,increased:52,fine:3500},
 {id:'02',name:'Tentativa de homicídio',category:'pessoa',normal:30,reduced:24,increased:39,fine:1500},
 {id:'03',name:'Homicídio qualificado',category:'pessoa',normal:60,reduced:48,increased:78,fine:7000},
 {id:'12',name:'Sequestro',category:'pessoa',normal:55,reduced:44,increased:72,fine:4000},
 {id:'13',name:'Resistência à prisão',category:'pessoa',normal:15,reduced:12,increased:20,fine:1500},
 {id:'14',name:'Desacato',category:'pessoa',normal:10,reduced:8,increased:13,fine:1500},
 {id:'05',name:'Porte ilegal de arma (RP)',category:'armas',normal:35,reduced:16,increased:46,fine:2800},
 {id:'06',name:'Assalto à mão armada (RP)',category:'armas',normal:50,reduced:40,increased:65,fine:2500},
 {id:'27',name:'Tráfico de armas (RP)',category:'armas',normal:50,reduced:40,increased:65,fine:12000},
 {id:'28',name:'Posse de munição (RP)',category:'armas',normal:10,reduced:8,increased:13,unitFine:20},
 {id:'07',name:'Roubo de veículo',category:'patrimonio',normal:30,reduced:28,increased:39,fine:3000},
 {id:'08',name:'Furto',category:'patrimonio',normal:15,reduced:12,increased:20,fine:1500},
 {id:'17',name:'Estelionato',category:'patrimonio',normal:30,reduced:24,increased:39,fine:2500},
 {id:'18',name:'Contrabando',category:'patrimonio',normal:30,reduced:24,increased:39,fine:3500},
 {id:'20',name:'Roubo a caixinha',category:'patrimonio',normal:25,reduced:20,increased:33,fine:1700},
 {id:'21',name:'Dinheiro sujo',category:'patrimonio',normal:25,reduced:20,increased:33,bail:5000,fine:3000},
 {id:'23',name:'Destruição de patrimônio público',category:'patrimonio',normal:20,reduced:16,increased:26,fine:4500},
 {id:'24',name:'Roubo a loja',category:'patrimonio',normal:30,reduced:24,increased:39,fine:1500},
 {id:'25',name:'Roubo ao banco',category:'patrimonio',normal:60,reduced:48,increased:78,fine:12000},
 {id:'26',name:'Roubo à joalheria',category:'patrimonio',normal:60,reduced:48,increased:78,fine:10000},
 {id:'04',name:'Tráfico de drogas (RP)',category:'organizacao',normal:20,reduced:32,increased:26,unitFine:40,review:true},
 {id:'09',name:'Formação de quadrilha',category:'organizacao',normal:35,reduced:28,increased:46,fine:2500},
 {id:'10',name:'Corrupção ativa',category:'organizacao',normal:30,reduced:24,increased:39,fine:3000},
 {id:'11',name:'Lavagem de dinheiro',category:'organizacao',normal:30,reduced:24,increased:39,fine:3500},
 {id:'15',name:'Direção perigosa',category:'ordem',normal:10,reduced:8,increased:13,fine:2000,form:'traffic'},
 {id:'16',name:'Fuga da polícia',category:'ordem',normal:15,reduced:12,increased:20,fine:3000,form:'traffic'},
 {id:'19',name:'Atrapalhar recrutamento',category:'ordem',normal:60,reduced:48,increased:78,fine:1200},
 {id:'22',name:'Corrida ilegal',category:'ordem',normal:15,reduced:12,increased:20,bail:3000,fine:2000,form:'traffic'},
 {id:'29',name:'Uso indevido de canais públicos',category:'ordem',normal:40,reduced:32,increased:52,fine:2500},
 {id:'30',name:'Posse de ferramentas ilegais (RP)',category:'ordem',normal:15,reduced:12,increased:20,bail:2600,fine:1800},
 {id:'31',name:'Ocultação facial',category:'ordem',normal:25,reduced:20,increased:33,bail:5000,fine:2000}
];
const GENERAL_ARTICLES=ARTICLES.filter(a=>a.form!=='traffic');
const TRAFFIC_ARTICLES=ARTICLES.filter(a=>a.form==='traffic');
function calculate(selected,mode='normal',quantities={},cap=Infinity){
 const articles=[...new Set(selected)].map(id=>ARTICLES.find(a=>a.id===id)).filter(Boolean);
 let minutes=0,fine=0,bail=0;
 for(const a of articles){const configured=Number(a[mode]);const base=Number(a.normal)||0;const penalty=mode==='reduced'?(Number.isFinite(configured)?Math.min(base,configured):base):(Number.isFinite(configured)?configured:base);minutes+=penalty;fine+=a.fine||0;bail+=a.bail||0;if(a.unitFine)fine+=a.unitFine*Math.max(0,Number(quantities[a.id])||0);}
 return {articles,minutes,rawMinutes:minutes,fine,bail,capApplied:false};
}
module.exports={CATEGORIES,ARTICLES,GENERAL_ARTICLES,TRAFFIC_ARTICLES,calculate};
