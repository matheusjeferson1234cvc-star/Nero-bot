'use strict';
const path=require('node:path');
const {ContainerBuilder,TextDisplayBuilder,MediaGalleryBuilder,MediaGalleryItemBuilder,ActionRowBuilder,ButtonBuilder,ButtonStyle,StringSelectMenuBuilder,ChannelSelectMenuBuilder,RoleSelectMenuBuilder,UserSelectMenuBuilder,FileUploadBuilder,LabelBuilder,ChannelType,MessageFlags,AttachmentBuilder,ModalBuilder,TextInputBuilder,TextInputStyle}=require('discord.js');
const data=require('./boletins-data');
const asset='org-central.gif';
const row=(...x)=>new ActionRowBuilder().addComponents(...x);
const btn=(id,label,style=ButtonStyle.Secondary,emoji)=>{const b=new ButtonBuilder().setCustomId(id).setStyle(style);if(label)b.setLabel(label);if(emoji)b.setEmoji(emoji);return b;};
const v2=(title,body,rows=[])=>{const c=new ContainerBuilder().setAccentColor(0xb91c1c);c.addTextDisplayComponents(new TextDisplayBuilder().setContent('## '+title));if(body)c.addTextDisplayComponents(new TextDisplayBuilder().setContent(body));for(const r of rows)c.addActionRowComponents(r);return {components:[c],flags:MessageFlags.IsComponentsV2,allowedMentions:{parse:[]}};};
function panel(){const c=new ContainerBuilder().setAccentColor(0x991b1b);c.addMediaGalleryComponents(new MediaGalleryBuilder().addItems(new MediaGalleryItemBuilder().setURL('attachment://'+asset).setDescription('Nero Bot • Central de boletins')));c.addTextDisplayComponents(new TextDisplayBuilder().setContent('# 📋 CENTRAL DE BOLETINS\nPreencha o formulário correspondente. Cada registro será enviado automaticamente ao canal configurado.'));c.addActionRowComponents(row(btn('bl:prison','Boletim de Prisão',ButtonStyle.Danger,'📄'),btn('bl:vehicle','Apreensão de Veículo',ButtonStyle.Secondary,'🚘')));c.addActionRowComponents(row(btn('bl:config','⚙️',ButtonStyle.Secondary)));c.addTextDisplayComponents(new TextDisplayBuilder().setContent('-# NERO BOT • BOLETINS RP'));return {components:[c],flags:MessageFlags.IsComponentsV2,allowedMentions:{parse:[]},files:[new AttachmentBuilder(path.join(__dirname,'..','assets','animados',asset),{name:asset})]};}
function config(s){const p=new ChannelSelectMenuBuilder().setCustomId('bl:channel:prison').setPlaceholder('Canal do Boletim de Prisão').setChannelTypes(ChannelType.GuildText).setMinValues(1).setMaxValues(1);const v=new ChannelSelectMenuBuilder().setCustomId('bl:channel:vehicle').setPlaceholder('Canal da Apreensão de Veículo').setChannelTypes(ChannelType.GuildText).setMinValues(1).setMaxValues(1);const pr=new RoleSelectMenuBuilder().setCustomId('bl:role:prison').setPlaceholder('Cargo autorizado para boletim de prisão').setMinValues(1).setMaxValues(1);const vr=new RoleSelectMenuBuilder().setCustomId('bl:role:vehicle').setPlaceholder('Cargo autorizado para apreensão veicular').setMinValues(1).setMaxValues(1);const rec=s.records.slice(-3).reverse().map(x=>'• **'+x.protocol+'** — '+x.type+' · '+new Date(x.createdAt).toLocaleString('pt-BR')).join('\n')||'Nenhum registro ainda.';const c=new ContainerBuilder().setAccentColor(0xb91c1c);c.addTextDisplayComponents(new TextDisplayBuilder().setContent('# ⚙️ CONFIGURAÇÕES DOS BOLETINS\n-# NERO BOT • PAINEL ADMINISTRATIVO\nTudo organizado nesta página. Selecione canais e cargos já existentes.'));c.addTextDisplayComponents(new TextDisplayBuilder().setContent('## 📄 BOLETIM DE PRISÃO\n**Canal:** '+(s.prisonChannelId?'<#'+s.prisonChannelId+'>':'Não configurado')+'\n**Cargo:** '+(s.prisonRoleId?'<@&'+s.prisonRoleId+'>':'Todos os membros')+'\n**Limite:** '+s.maxMinutes+' minutos'));c.addActionRowComponents(row(p));c.addActionRowComponents(row(pr));c.addTextDisplayComponents(new TextDisplayBuilder().setContent('## 🚘 APREENSÃO DE VEÍCULO\n**Canal:** '+(s.vehicleChannelId?'<#'+s.vehicleChannelId+'>':'Não configurado')+'\n**Cargo:** '+(s.vehicleRoleId?'<@&'+s.vehicleRoleId+'>':'Todos os membros')));c.addActionRowComponents(row(v));c.addActionRowComponents(row(vr));c.addTextDisplayComponents(new TextDisplayBuilder().setContent('## 🗂️ HISTÓRICO\n**Total:** '+s.records.length+' registros\n'+rec));c.addActionRowComponents(row(btn('bl:setcap','Editar limite',ButtonStyle.Secondary,'⏱️'),btn('bl:history','Histórico completo',ButtonStyle.Secondary,'🗂️'),btn('bl:home','Voltar',ButtonStyle.Secondary,'↩️')));return {components:[c],flags:MessageFlags.IsComponentsV2,allowedMentions:{parse:[]}};}
function opts(list,selected){return list.map(a=>{const category=data.CATEGORIES.find(c=>c.id===a.category);const emoji=a.form==='traffic'?'🚦':(category?.emoji||'📋');return {label:(emoji+' Art. '+a.id+' • '+a.name).slice(0,100),value:a.id,description:(a.normal+' min • Multa R$ '+(a.fine||a.unitFine||0)).slice(0,100),default:selected.includes(a.id)};});}
function articleForm(d){
 const view=d.articleView||'general',isTraffic=view==='traffic';
 const source=isTraffic?data.TRAFFIC_ARTICLES:data.GENERAL_ARTICLES;
 const pages=isTraffic?1:Math.max(1,Math.ceil(source.length/25));
 d.generalPage=Math.max(0,Math.min(d.generalPage||0,pages-1));
 const list=source.slice(d.generalPage*25,(d.generalPage+1)*25);
 const menu=new StringSelectMenuBuilder().setCustomId('bl:articles:'+(isTraffic?'traffic':'general')+':'+d.generalPage).setPlaceholder(isTraffic?'🚦 Infrações de trânsito • selecione':'📋 Crimes gerais • selecione').setMinValues(0).setMaxValues(Math.max(1,list.length)).addOptions(opts(list,d.selected));
 const generalCount=d.selected.filter(id=>data.GENERAL_ARTICLES.some(a=>a.id===id)).length;
 const trafficCount=d.selected.filter(id=>data.TRAFFIC_ARTICLES.some(a=>a.id===id)).length;
 const tabs=[btn('bl:articleview:general','📋 Crimes gerais',isTraffic?ButtonStyle.Secondary:ButtonStyle.Primary),btn('bl:articleview:traffic','🚦 Trânsito',isTraffic?ButtonStyle.Primary:ButtonStyle.Secondary)];
 if(!isTraffic&&pages>1)tabs.push(btn('bl:generalprev','◀',ButtonStyle.Secondary),btn('bl:generalnext','Página '+(d.generalPage+1)+'/'+pages,ButtonStyle.Secondary));
 const bottom=[btn('bl:details','Continuar formulário',ButtonStyle.Success,'➡️'),btn('bl:cancel','Cancelar',ButtonStyle.Danger)];
 return v2(isTraffic?'🚦 INFRAÇÕES DE TRÂNSITO':'📋 CRIMES GERAIS','**Selecione os artigos desta categoria.**\\nOs artigos da outra categoria ficam em uma tela separada.\\n\\n**Selecionados:** 📋 '+generalCount+' crimes gerais · 🚦 '+trafficCount+' infrações de trânsito',[row(...tabs),row(menu),row(...bottom)]);
}
function textLabel(id,label,paragraph,max,required=true,description){
 const input=new TextInputBuilder().setCustomId(id).setStyle(paragraph?TextInputStyle.Paragraph:TextInputStyle.Short).setMaxLength(max).setRequired(required);
 const item=new LabelBuilder().setLabel(label).setTextInputComponent(input);
 if(description)item.setDescription(description);
 return item;
}
function userLabel(id,label,placeholder,max=25){
 const select=new UserSelectMenuBuilder().setCustomId(id).setPlaceholder(placeholder).setMinValues(0).setMaxValues(max).setRequired(false);
 return new LabelBuilder().setLabel(label).setDescription('Selecione os membros do próprio servidor.').setUserSelectMenuComponent(select);
}
function uploadLabel(id='evidence'){
 const upload=new FileUploadBuilder({custom_id:id,min_values:0,max_values:2,required:false,file_types:['image']});
 return new LabelBuilder().setLabel('📎 Anexar evidências (até 2 imagens)').setDescription('Envie as imagens diretamente aqui; não precisa de link.').setFileUploadComponent(upload);
}
function makeModal(id,title,fields){const m=new ModalBuilder().setCustomId(id).setTitle(title);for(const f of fields){if(f.type==='users')m.addLabelComponents(userLabel(f.id,f.label,f.placeholder,f.max||25));else if(f.type==='files')m.addLabelComponents(uploadLabel(f.id));else m.addLabelComponents(textLabel(f.id,f.label,f.paragraph,f.max,f.required,f.description));}return m;}
const identityModal=()=>makeModal('bl:identity','Boletim de Prisão • Identificação',[
 {id:'person',label:'Nome RP do preso',max:100},
 {id:'personId',label:'ID do personagem',max:40},
 {id:'location',label:'📍 Local da ocorrência',max:100},
 {id:'occurredAt',label:'🕒 Data e horário da ocorrência',max:60},
 {type:'users',id:'officers',label:'👮 Companheiros envolvidos',placeholder:'Selecione os policiais envolvidos',max:25}
]);
const prisonDetailsModal=()=>makeModal('bl:prisondetails','Boletim de Prisão • Ocorrência',[
 {id:'description',label:'📝 Descrição detalhada da ocorrência',paragraph:true,max:900},
 {id:'items',label:'📦 Itens apreendidos e quantidades',paragraph:true,max:500},
 {id:'witnesses',label:'👥 Testemunhas (se houver)',max:180,required:false},
 {id:'additional',label:'📋 Observações complementares',paragraph:true,max:500,required:false},
 {type:'files',id:'evidence'}
]);
const vehicleFirstModal=()=>makeModal('bl:vehiclefirst','Apreensão de Veículo • Identificação',[
 {id:'owner',label:'👤 Nome RP do proprietário',max:100},
 {id:'ownerId',label:'🪪 ID do personagem',max:40},
 {id:'model',label:'🚘 Modelo do veículo',max:100},
 {id:'plate',label:'🔢 Placa do veículo',max:20},
 {id:'color',label:'🎨 Cor do veículo',max:40}
]);
const vehicleSecondModal=()=>makeModal('bl:vehiclesecond','Apreensão de Veículo • Ocorrência',[
 {type:'users',id:'officers',label:'👮 Agentes responsáveis',placeholder:'Selecione os agentes envolvidos',max:25},
 {id:'reason',label:'⚠️ Motivo da apreensão',paragraph:true,max:700},
 {id:'location',label:'📍 Local da apreensão',max:100},
 {id:'notes',label:'📝 Descrição e observações',paragraph:true,max:500},
 {type:'files',id:'evidence'}
]);
const capModal=()=>makeModal('bl:capmodal','Limite de prisão',[{id:'minutes',label:'⏱️ Limite máximo em minutos',max:5}]);
function summary(d){const general=d.selected.map(id=>data.GENERAL_ARTICLES.find(a=>a.id===id)).filter(Boolean);const traffic=d.selected.map(id=>data.TRAFFIC_ARTICLES.find(a=>a.id===id)).filter(Boolean);const sections=[];if(general.length)sections.push('📋 **Crimes gerais**\\n'+general.map(a=>'• Art. '+a.id+' — '+a.name+' ('+a.normal+' min)').join('\\n'));if(traffic.length)sections.push('🚦 **Infrações de trânsito**\\n'+traffic.map(a=>'• Art. '+a.id+' — '+a.name+' ('+a.normal+' min)').join('\\n'));return sections.join('\\n\\n')||'Nenhum artigo selecionado';}
function review(type,d){let title,body;if(type==='BP'){title='📄 CONFERÊNCIA • BOLETIM DE PRISÃO';const x=data.calculate(d.selected,'normal',d.quantities||{},d.maxMinutes);body='**Personagem:** '+d.person+' • ID '+d.personId+'\n**Policiais:** '+d.officers+'\n**Local:** '+(d.location||'Não informado')+'\n**Data e horário:** '+(d.occurredAt||'Não informado')+'\n\n**Artigos selecionados:**\n'+(summary(d)||'Nenhum artigo')+'\n\n**Pena:** '+x.minutes+' minutos'+(x.capApplied?' (limite aplicado; total bruto '+x.rawMinutes+' min)':'')+'\n**Multa:** R$ '+x.fine.toLocaleString('pt-BR')+'\n**Fiança:** R$ '+x.bail.toLocaleString('pt-BR')+'\n**Itens/quantidades:** '+(d.items||'Nenhum informado')+'\n**Testemunhas:** '+(d.witnesses||'Não informado')+'\n**Observações:** '+(d.additional||'Nenhuma')+'\n**Ocorrência:** '+d.description+'\n**Imagens anexadas:** '+(d.images||[]).length;}else{title='🚘 CONFERÊNCIA • APREENSÃO DE VEÍCULO';const v=d.vehicle;body='**Proprietário:** '+v.owner+' • ID '+v.ownerId+'\n**Veículo:** '+v.model+'\n**Placa:** '+v.plate+' • **Cor:** '+v.color+'\n**Agentes:** '+d.officers+'\n**Local da apreensão:** '+(d.location||'Não informado')+'\n**Motivo:** '+d.reason+'\n**Descrição/observações:** '+d.notes+'\n**Imagens anexadas:** '+(d.images||[]).length+'\n\nEste formulário não calcula pena, multa ou fiança.';}return v2(title,body,[row(btn('bl:confirm','Confirmar e publicar',ButtonStyle.Success,'✅'),btn('bl:cancel','Cancelar registro',ButtonStyle.Danger,'✖️'))]);}
function output(title,body,images=[]){const c=new ContainerBuilder().setAccentColor(0xb91c1c);c.addTextDisplayComponents(new TextDisplayBuilder().setContent('## '+title));c.addTextDisplayComponents(new TextDisplayBuilder().setContent(body));if(images.length)c.addMediaGalleryComponents(new MediaGalleryBuilder().addItems(images.map(file=>new MediaGalleryItemBuilder().setURL(typeof file==='string'?file:file.url).setDescription((typeof file==='string'?'Evidência':file.name||'Evidência do boletim').slice(0,100)))));c.addTextDisplayComponents(new TextDisplayBuilder().setContent('-# NERO BOT • REGISTRO AUTOMÁTICO'));return {components:[c],flags:MessageFlags.IsComponentsV2,allowedMentions:{parse:[]}};}
function history(records){const lines=records.slice(-25).reverse().map(r=>'**'+r.protocol+'** · '+r.type+' · '+new Date(r.createdAt).toLocaleString('pt-BR')+'\nResponsável: <@'+r.actorId+'>\nCanal: <#'+r.channelId+'>');return v2('🗂️ HISTÓRICO COMPLETO',lines.join('\n\n')||'Nenhum boletim registrado.',[row(btn('bl:config','Voltar às configurações'))]);}
module.exports={asset,row,btn,panel,config,articleForm,identityModal,prisonDetailsModal,vehicleFirstModal,vehicleSecondModal,capModal,review,output,history,makeModal};
