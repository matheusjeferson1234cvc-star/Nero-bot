'use strict';
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process');
const root=path.resolve(__dirname,'..');
const files=['index.js','src/bot.js','src/music.js','src/channel-lock.js','src/meeting-v2.js','src/metas.js','src/core.js','src/store.js','src/ui.js','src/server-branding.js','src/recruitment-v2.js','src/registration.js','package.json','discloud.config','assets/central-de-ponto.gif','assets/animados/org-registro.gif'];
for(const name of files){const p=path.join(root,name);if(!fs.existsSync(p))throw Error(`Falta arquivo ${name}`);if(name.endsWith('.js'))cp.execFileSync(process.execPath,['--check',p]);}
const gif=fs.readFileSync(path.join(root,'assets/central-de-ponto.gif'));if(!['GIF89a','GIF87a'].includes(gif.toString('ascii',0,6)))throw Error('Banner animado inválido.');
const registrationGif=fs.readFileSync(path.join(root,'assets/animados/org-registro.gif'));if(!['GIF89a','GIF87a'].includes(registrationGif.toString('ascii',0,6)))throw Error('Banner do registro inválido.');
const pkg=require(path.join(root,'package.json'));if(!pkg.dependencies?.['discord.js']||pkg.main!=='index.js')throw Error('Dependências / main inválidos.');
const code=fs.readFileSync(path.join(root,'src/bot.js'),'utf8');
for(const btn of ['bp:toggle','bp:pause','bp:team','bp:mine','bp:config']){
 const ui=fs.readFileSync(path.join(root,'src/ui.js'),'utf8');if(!ui.includes(btn))throw Error('Botão ausente: '+btn);
}
if(!code.includes('GatewayIntentBits.GuildMembers'))throw Error('Falta intent para seleção filtrada por cargo.');
if(!code.includes('handleDM'))throw Error('Convites por DM ausentes.');
if(!code.includes('music.install(client)')||!code.includes('music.handle(i,client)'))throw Error('Nero Music não foi conectado ao runtime.');
const music=fs.readFileSync(path.join(root,'src/music.js'),'utf8');
for(const name of ['play','pause','resume','skip','stop','queue','nowplaying','volume','shuffle','loop'])if(!music.includes("setName('"+name+"')"))throw Error('Comando de música ausente: /'+name);
if(!music.includes('LAVALINK_HOST')||!music.includes('LAVALINK_PASSWORD'))throw Error('Configuração Lavalink ausente.');
if(!music.includes('handleMessage')||!music.includes("/^!play")||!fs.readFileSync(path.join(root,'src/bot.js'),'utf8').includes('music.handleMessage(m,client)'))throw Error('Comando por prefixo !play não foi conectado ao runtime.');
if(!music.includes("nero_music:queue")||!music.includes('setRepeatMode')||!music.includes('stopPlaying'))throw Error('Controles do painel de música incompletos.');
const cfg=fs.readFileSync(path.join(root,'discloud.config'),'utf8');if(!cfg.includes('MAIN=index.js')||!cfg.includes('VERSION='))throw Error('Discloud config incompleto.');
const recruitment=fs.readFileSync(path.join(root,'src/recruitment-v2.js'),'utf8');
if(!recruitment.includes("setName('painelrecrutamento')")||!recruitment.includes('QUESTIONS = [')||!recruitment.includes('async function onMessage'))throw Error('Módulo de recrutamento incompleto.');
for(const feature of ['ContainerBuilder','SectionBuilder','ThumbnailBuilder','TextDisplayBuilder','SeparatorBuilder','ActionRowBuilder','IsComponentsV2','candidateModal','setFileUploadComponent(imageUpload)', 'welcomePrompt(app)','start:','questionPrompt(app, 0)','applyConfiguredRoles','rolesRetry:',"getUploadedFiles('rpImage'", 'recruit:pick:category','recruit:pick:reports','recruit:pick:announcements','recruit:pick:approved','recruit:pick:remove','recruit:pick:recruiter','imageToggle','MAX_QUESTIONS = 30','function updateView','recruit:qselect:','qeditSubmit:','qremove:','qup:','qdown:','bannerSubmit','bannerDefault','refreshPublicPanel','i.isFromMessage?.()','questionDeadline','hasUnresolvedApplication','candidateLocks','reportChannelId','announcementChannelId','approvedRoleIds','removeRoleIds','recruiterRoleId','requireImage','Cetus','Central de Recrutamento'])if(!recruitment.includes(feature))throw Error('Recurso de recrutamento ausente: '+feature);
if(!recruitment.includes("setRequired(s.requireImage)")||!recruitment.includes("getUploadedFiles('rpImage', s.requireImage)"))throw Error('Upload de imagem no formulário de recrutamento ausente.');
const registrationAudit=fs.readFileSync(path.join(root,'src/registration.js'),'utf8');
for(const feature of ["function settingsPanel","function tagModal","new D.FileUploadBuilder()","getUploadedFiles('evidence',true)","function saveHistory","function nicknameFor","Seu registro foi analisado e aprovado","assets','animados','org-registro.gif","siteSync?.pushGuildSettings(g)"])if(!registrationAudit.includes(feature))throw Error('Recurso do registro ausente: '+feature);
if(registrationAudit.includes('awaitMessages({filter:m=>m.author.id===i.user.id'))throw Error('A foto do registro deve ser anexada no próprio formulário, sem etapa extra por DM.');

if(recruitment.includes('Selecione um campo acima para habilitar este seletor')||recruitment.includes('recruit:channelTarget')||recruitment.includes('recruit:roleTarget'))throw Error('Seletores antigos em duas etapas ainda estão ativos.');
if(recruitment.includes('Desenvolvido por Álvaro')||recruitment.includes("arenaName:'Cetus'"))throw Error('Crédito ou nome padrão incorreto no recrutamento.');
const registration=fs.readFileSync(path.join(root,'src/registration.js'),'utf8');
if(!registration.includes("const suffix=id?' '+id:''")||!registration.includes('if(!target.manageable)')||!registration.includes('P.ManageNicknames'))throw Error('Aplicação segura de apelido por TAG, nome e ID ausente.');
if(registration.includes("[{tag}] {name} | {id}")||registration.includes("' | '+record.playerId")||!registration.includes("const suffix=id?' '+id:''"))throw Error('Formato de apelido TAG, nome e ID sem separador está incorreto.');
if(!registration.includes("setName('painelregistro')")&&!fs.readFileSync(path.join(root,'src/commands.js'),'utf8').includes("setName('painelregistro')"))throw Error('Comando /painelregistro não registrado.');
for(const feature of ['nero-reg:apply','nero-reg:submit','nero-reg:approve','nero-reg:reject','pushRegistrationRecord','nicknameTemplate','Central de Registro'])if(!registration.includes(feature))throw Error('Recurso de registro ausente: '+feature);
const commands=fs.readFileSync(path.join(root,'src/commands.js'),'utf8');
if(!commands.includes("setName('lock')")||!commands.includes("setName('unlock')")||!code.includes('handleChannelLock')||!code.includes("['lock','unlock'].includes(i.commandName)"))throw Error('Comandos /lock e /unlock não foram integrados ao runtime.');if(!commands.includes('recruitment.command')||!commands.includes("'painelrecrutamento'"))throw Error('Comando /painelrecrutamento não registrado.');
if(recruitment.includes('## 📋 FORMULÁRIO RECEBIDO'))throw Error('Painel extra de formulário ainda aparece no ticket.');
for(const feature of ['function reviewPage(app,page=0)','function completionPanel(app)','async function submissionNotice(guild,app)','async function dispatchResult(guild,s,app)','async function finishApplication(guild,s,app)','recruitment.install(client)']){const source=feature==='recruitment.install(client)'?fs.readFileSync(path.join(root,'src/bot.js'),'utf8'):recruitment;if(!source.includes(feature))throw Error('Fluxo de recrutamento ausente: '+feature);}
if(recruitment.includes('await ticket.send({ files:'))throw Error('A imagem do candidato não deve ser enviada no ticket das perguntas.');
if(recruitment.includes('buildApplicationReview(app)'))throw Error('Modelo antigo de ficha paginada ainda está ativo.');
if(!recruitment.includes('PARABÉNS PELA APROVAÇÃO!')||!recruitment.includes('users:[app.userId]'))throw Error('Banner ou marcação pública de aprovação ausente.');
if(!recruitment.includes('Só poderá abrir outra depois que a equipe registrar sua aprovação ou reprovação.'))throw Error('Regra de inscrição única pendente ausente.');
if(recruitment.includes('limite de 20 perguntas'))throw Error('Limite antigo de perguntas ainda está ativo.');
console.log('✅ Verificação estática: sintaxe, estrutura, GIF, botões, intents, comandos e recrutamento V2 com 30 perguntas.');
