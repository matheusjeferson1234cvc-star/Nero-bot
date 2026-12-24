'use strict';
const {SlashCommandBuilder,PermissionFlagsBits,EmbedBuilder,ActionRowBuilder,ButtonBuilder,ButtonStyle,MessageFlags}=require('discord.js');
const {LavalinkManager}=require('lavalink-client');

const commands=[
 new SlashCommandBuilder().setName('play').setDescription('Tocar música ou adicionar à fila').addStringOption(o=>o.setName('musica').setDescription('Nome, link ou URL de uma faixa/playlist Spotify').setRequired(true)),
 new SlashCommandBuilder().setName('pause').setDescription('Pausar a música'),
 new SlashCommandBuilder().setName('resume').setDescription('Continuar a música'),
 new SlashCommandBuilder().setName('skip').setDescription('Pular a música atual'),
 new SlashCommandBuilder().setName('stop').setDescription('Parar e limpar a fila'),
 new SlashCommandBuilder().setName('queue').setDescription('Ver a fila de músicas'),
 new SlashCommandBuilder().setName('nowplaying').setDescription('Ver a música atual'),
 new SlashCommandBuilder().setName('volume').setDescription('Ajustar o volume').addIntegerOption(o=>o.setName('valor').setDescription('Volume de 1 a 100').setMinValue(1).setMaxValue(100).setRequired(true)),
 new SlashCommandBuilder().setName('shuffle').setDescription('Embaralhar a fila'),
 new SlashCommandBuilder().setName('loop').setDescription('Alternar repetição').addStringOption(o=>o.setName('modo').setDescription('Modo de repetição').setRequired(true).addChoices({name:'Desativado',value:'off'},{name:'Música atual',value:'track'},{name:'Fila',value:'queue'}))
].map(x=>x.setDMPermission(false).toJSON());

const eph=MessageFlags.Ephemeral;
const configured=()=>Boolean(process.env.LAVALINK_HOST&&process.env.LAVALINK_PASSWORD);
function install(client){
 if(!configured()){console.warn('[Nero Music] Configure LAVALINK_HOST, LAVALINK_PASSWORD e opcionalmente LAVALINK_PORT.');return;}
 const port=Number(process.env.LAVALINK_PORT||2333);
 client.lavalink=new LavalinkManager({
  nodes:[{id:'nero-main',host:process.env.LAVALINK_HOST,port,authorization:process.env.LAVALINK_PASSWORD,secure:String(process.env.LAVALINK_SECURE||'false').toLowerCase()==='true'}],
  sendToShard:(guildId,payload)=>client.guilds.cache.get(guildId)?.shard?.send(payload),
  client:{id:client.user?.id||process.env.CLIENT_ID,username:client.user?.username||'Nero'},
  autoSkip:true,playerOptions:{defaultSearchPlatform:'ytsearch',volume:80,clientBasedPositionUpdateInterval:1000}
 });
 client.on('raw',d=>client.lavalink?.sendRawData(d));
 client.once('ready',()=>client.lavalink?.init({id:client.user.id,username:client.user.username}));
 client.lavalink.on('nodeManagerCreate',()=>{});
 client.lavalink.on('trackError',(player,track,payload)=>console.error('[Nero Music] Erro na faixa:',payload?.exception?.message||payload?.error||'desconhecido'));
 client.lavalink.on('queueEnd',player=>{const ch=client.channels.cache.get(player.textChannelId);ch?.send('🎵 A fila terminou.').catch(()=>{});player.destroy().catch(()=>{});});
 client.lavalink.nodeManager.on('connect',node=>console.log('[Nero Music] Lavalink conectado:',node.id));
 client.lavalink.nodeManager.on('error',(node,error)=>console.error('[Nero Music] Lavalink:',error.message));
}
function controls(){return [new ActionRowBuilder().addComponents(
 new ButtonBuilder().setCustomId('nero_music:pause').setEmoji('⏸️').setStyle(ButtonStyle.Secondary),
 new ButtonBuilder().setCustomId('nero_music:resume').setEmoji('▶️').setStyle(ButtonStyle.Success),
 new ButtonBuilder().setCustomId('nero_music:skip').setEmoji('⏭️').setStyle(ButtonStyle.Secondary),
 new ButtonBuilder().setCustomId('nero_music:stop').setEmoji('⏹️').setStyle(ButtonStyle.Danger)
)];}
function playerFor(i,client){return client.lavalink?.getPlayer(i.guildId)||null;}
async function handle(i,client){
 const button=i.isButton()&&i.customId.startsWith('nero_music:');
 const command=i.isChatInputCommand()&&commands.some(c=>c.name===i.commandName);
 if(!button&&!command)return false;
 const reply=(content)=>i.reply({content,flags:eph});
 if(!i.guild)return reply('Use os comandos de música dentro de um servidor.');
 if(!client.lavalink)return reply('🎵 O sistema de música ainda não está conectado. Configure o servidor Lavalink na hospedagem do Nero.');
 const member=i.member;
 const voice=member?.voice?.channel;
 const action=button?i.customId.split(':')[1]:i.commandName;
 if(action==='play'){
  if(!voice)return reply('Entre em um canal de voz primeiro.');
  const query=i.options.getString('musica',true).trim();
  if(!query)return reply('Informe o nome ou link da música.');
  await i.deferReply();
  let player=playerFor(i,client);
  if(player&&player.voiceChannelId&&player.voiceChannelId!==voice.id)return i.editReply('O Nero já está tocando em outro canal de voz neste servidor.');
  player=player||client.lavalink.createPlayer({guildId:i.guildId,voiceChannelId:voice.id,textChannelId:i.channelId,selfDeaf:true});
  await player.connect();
  const spotify=/open\.spotify\.com\/(track|album|playlist)/i.test(query);
  const result=await player.search({query,source:spotify?'spsearch':'ytsearch'},i.user);
  if(!result.tracks?.length)return i.editReply('Não encontrei uma faixa reproduzível. Confira se o plugin/fonte de busca está habilitado no Lavalink.');
  const tracks=result.loadType==='playlist'&&result.tracks.length?result.tracks:[result.tracks[0]];
  player.queue.add(tracks);
  if(!player.playing)await player.play();
  const first=tracks[0];
  const embed=new EmbedBuilder().setColor(0x5865f2).setTitle('🎶 NERO MUSIC').setDescription('**'+first.info.title+'**\nPedido por '+i.user).addFields({name:'Fila',value:String(player.queue.tracks.length),inline:true},{name:'Duração',value:first.info.isStream?'Ao vivo':formatDuration(first.info.duration),inline:true});
  return i.editReply({embeds:[embed],components:controls()});
 }
 if(button&&!voice)return reply('Entre no canal de voz para controlar a reprodução.');
 const player=playerFor(i,client);
 if(!player)return reply('Não existe reprodução ativa neste servidor.');
 if(voice&&player.voiceChannelId&&voice.id!==player.voiceChannelId)return reply('Entre no mesmo canal de voz do Nero para usar os controles.');
 if(action==='pause'){await player.pause();return button?i.update({components:controls()}):reply('⏸️ Música pausada.');}
 if(action==='resume'){await player.resume();return button?i.update({components:controls()}):reply('▶️ Música retomada.');}
 if(action==='skip'){await player.skip();return button?i.update({components:controls()}):reply('⏭️ Música pulada.');}
 if(action==='stop'){player.queue.clear();await player.destroy();return button?i.update({content:'⏹️ Reprodução encerrada.',embeds:[],components:[]}):reply('⏹️ Reprodução encerrada e fila limpa.');}
 if(action==='nowplaying'){const t=player.queue.current;if(!t)return reply('Nada está tocando agora.');return reply('🎶 **'+t.info.title+'** • '+formatDuration(t.info.duration));}
 if(action==='queue'){const list=player.queue.tracks.slice(0,10).map((t,n)=>(n+1)+'. '+t.info.title);return reply('🎵 **Fila do Nero**\n'+(list.join('\n')||'A fila está vazia.')); }
 if(action==='volume'){const value=i.options.getInteger('valor',true);await player.setVolume(value);return reply('🔊 Volume ajustado para '+value+'%.');}
 if(action==='shuffle'){player.queue.shuffle();return reply('🔀 Fila embaralhada.');}
 if(action==='loop'){const mode=i.options.getString('modo',true);player.setLoop(mode==='off'?'none':mode);return reply('🔁 Repetição: '+mode+'.');}
 return false;
}
function formatDuration(ms){if(!Number.isFinite(ms)||ms<=0)return 'Ao vivo';const s=Math.floor(ms/1000);return Math.floor(s/60)+':'+String(s%60).padStart(2,'0');}
module.exports={commands,install,handle};
