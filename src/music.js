'use strict';
const {SlashCommandBuilder,EmbedBuilder,ActionRowBuilder,ButtonBuilder,ButtonStyle,MessageFlags}=require('discord.js');
const {LavalinkManager}=require('lavalink-client');
const ready=require('./ready');
const panelGif=require('./panel-gif');

const commands=[
 new SlashCommandBuilder().setName('play').setDescription('Tocar música ou adicionar à fila').addStringOption(o=>o.setName('musica').setDescription('Nome, link ou URL Spotify').setRequired(true)),
 new SlashCommandBuilder().setName('pause').setDescription('Pausar a música'),
 new SlashCommandBuilder().setName('resume').setDescription('Continuar a música'),
 new SlashCommandBuilder().setName('skip').setDescription('Pular a música atual'),
 new SlashCommandBuilder().setName('stop').setDescription('Parar e limpar a fila'),
 new SlashCommandBuilder().setName('queue').setDescription('Ver a fila de músicas'),
 new SlashCommandBuilder().setName('nowplaying').setDescription('Ver a música atual'),
 new SlashCommandBuilder().setName('volume').setDescription('Ajustar o volume').addIntegerOption(o=>o.setName('valor').setDescription('Volume de 1 a 100').setMinValue(1).setMaxValue(100).setRequired(true)),
 new SlashCommandBuilder().setName('shuffle').setDescription('Embaralhar a fila'),
 new SlashCommandBuilder().setName('loop').setDescription('Alternar repetição').addStringOption(o=>o.setName('modo').setDescription('Modo de repetição').setRequired(true).addChoices({name:'Desativado',value:'off'},{name:'Música atual',value:'track'},{name:'Fila',value:'queue'}))
].map(x=>x.setDMPermission(false));
const eph=MessageFlags.Ephemeral;
const configured=()=>Boolean(process.env.LAVALINK_HOST&&process.env.LAVALINK_PASSWORD);
function install(client){
 if(!configured()){console.warn('[Nero Music] Configure LAVALINK_HOST e LAVALINK_PASSWORD para ativar a reprodução.');return;}
 ready.register(client,async()=>{
  const port=Number(process.env.LAVALINK_PORT||2333);
  client.lavalink=new LavalinkManager({
   nodes:[{id:'nero-main',host:process.env.LAVALINK_HOST,port,authorization:process.env.LAVALINK_PASSWORD,secure:String(process.env.LAVALINK_SECURE||'false').toLowerCase()==='true'}],
   sendToShard:(guildId,payload)=>client.guilds.cache.get(guildId)?.shard?.send(payload),
   client:{id:client.user.id,username:client.user.username},
   autoSkip:true,playerOptions:{defaultSearchPlatform:'scsearch',volume:80,clientBasedPositionUpdateInterval:1000}
  });
  client.on('raw',d=>client.lavalink.sendRawData(d));
  client.lavalink.on('trackError',(player,track,payload)=>console.error('[Nero Music] Erro na faixa:',payload?.exception?.message||payload?.error||'desconhecido'));
  client.lavalink.on('queueEnd',player=>{
   const ch=client.channels.cache.get(player.textChannelId);
   ch?.send('🎵 A fila terminou.').catch(()=>{});
   player.destroy().catch(()=>{});
  });
  client.lavalink.nodeManager.on('connect',node=>console.log('[Nero Music] Lavalink conectado:',node.id));
  client.lavalink.nodeManager.on('error',(node,error)=>console.error('[Nero Music] Lavalink:',error.message));
  await client.lavalink.init({id:client.user.id,username:client.user.username});
 });
}
function controls(){return [
 new ActionRowBuilder().addComponents(
  new ButtonBuilder().setCustomId('nero_music:pause').setEmoji('⏸️').setStyle(ButtonStyle.Secondary),
  new ButtonBuilder().setCustomId('nero_music:resume').setEmoji('▶️').setStyle(ButtonStyle.Success),
  new ButtonBuilder().setCustomId('nero_music:skip').setEmoji('⏭️').setStyle(ButtonStyle.Secondary),
  new ButtonBuilder().setCustomId('nero_music:stop').setEmoji('⏹️').setStyle(ButtonStyle.Danger)
 ),
 new ActionRowBuilder().addComponents(
  new ButtonBuilder().setCustomId('nero_music:queue').setLabel('Ver fila').setEmoji('📜').setStyle(ButtonStyle.Primary),
  new ButtonBuilder().setCustomId('nero_music:shuffle').setLabel('Embaralhar').setEmoji('🔀').setStyle(ButtonStyle.Secondary)
 )
];}
function playerFor(guildId,client){return client.lavalink?.getPlayer(guildId)||null;}
function duration(ms){if(!Number.isFinite(ms)||ms<=0)return 'Ao vivo';const s=Math.floor(ms/1000);return Math.floor(s/60)+':'+String(s%60).padStart(2,'0');}
function nowPlayingEmbed(track,requester){
 const info=track?.info||{};
 const embed=new EmbedBuilder().setColor(0x5865f2).setTitle('🎶 NERO MUSIC').setDescription('**'+(info.title||'Música desconhecida')+'**\n'+(info.author||'Artista desconhecido')+'\nSolicitado por '+(requester||'um membro')).addFields({name:'Duração',value:info.isStream?'Ao vivo':duration(info.duration),inline:true},{name:'Status',value:'Tocando agora',inline:true});
 if(info.artworkUrl)embed.setThumbnail(info.artworkUrl);
 if(info.uri)embed.setURL(info.uri);
 return embed;
}
function queueText(player){
 const upcoming=player.queue.tracks.slice(0,10);
 const current=player.queue.current;
 const lines=[];
 if(current)lines.push('**Tocando:** '+current.info.title);
 if(upcoming.length)lines.push('', '**Próximas:**',...upcoming.map((t,n)=>(n+1)+'. '+t.info.title));
 return lines.join('\n')||'A fila está vazia.';
}
async function playRequest({guild,member,channel,user,query,respond}){
 if(!configured()||!guild.client.lavalink)return respond('🎵 O sistema de música ainda não está conectado. Configure o servidor Lavalink na hospedagem do Nero.');
 const voice=member?.voice?.channel;
 if(!voice)return respond('Entre em um canal de voz primeiro.');
 if(!query?.trim())return respond('Use **!play nome da música ou link**.');
 let player=playerFor(guild.id,guild.client);
 if(player?.voiceChannelId&&player.voiceChannelId!==voice.id)return respond('O Nero já está tocando em outro canal de voz neste servidor.');
 player=player||await guild.client.lavalink.createPlayer({guildId:guild.id,voiceChannelId:voice.id,textChannelId:channel.id,selfDeaf:true});
 await player.connect();
  const spotifyUrl=/open\.spotify\.com\/(track|album|playlist|artist)(?:\/|$)/i.test(query);
 // Links Spotify são resolvidos pelo LavaSrc; buscas por nome usam spsearch.
 const sources=spotifyUrl?[null]:['spsearch','scsearch','bcsearch','ytsearch'];
 let result=null;
 let lastSearchError=null;
 for(const source of sources){
  try{
   const found=await player.search(source?{query,source}:{query},user);
   if(found?.tracks?.length){result=found;console.log('[Nero Music] Faixa encontrada pela fonte:',source||'Spotify URL');break;}
  }catch(error){
   lastSearchError=error;
   console.warn('[Nero Music] Fonte indisponível ('+(source||'Spotify URL')+'):',error.message);
  }
 }
 if(!result?.tracks?.length){
  console.warn('[Nero Music] Nenhuma fonte encontrou a faixa.',lastSearchError?.message||'');
  return respond(spotifyUrl
   ?'Não consegui ler esse link do Spotify. Confira se o link é público ou tente enviar o nome da música.'
   :'Não encontrei essa música no Spotify, YouTube, SoundCloud ou Bandcamp. Tente outro nome ou envie um link direto.');
 }
 const tracks=result.loadType==='playlist'?result.tracks:[result.tracks[0]];
 player.queue.add(tracks);
 require('./server-directory').count(guild.id,'Música');
 if(!player.playing)await player.play();
 const first=tracks[0];
 const embed=nowPlayingEmbed(first,user);
 const payload={embeds:[embed],components:controls()};
 if(channel.permissionsFor?.(guild.members.me)?.has('AttachFiles')){
  embed.setImage('attachment://nero-musica.gif');
  payload.files=[panelGif('musica')];
 }
 return respond(payload);
}
async function handleMessage(message,client){
 if(!message.guild||message.author.bot||!/^!play(?:\s|$)/i.test(message.content||''))return false;
 const query=message.content.replace(/^!play\s*/i,'').trim();
 try{
  await playRequest({guild:message.guild,member:message.member,channel:message.channel,user:message.author,query,respond:payload=>message.reply(typeof payload==='string'?payload:payload)});
 }catch(error){console.error('[Nero Music] !play:',error);await message.reply('Não consegui iniciar a música. Verifique a conexão de áudio e tente novamente.').catch(()=>{});}
 return true;
}
const pendingControls=new WeakSet();
async function handle(i,client){
 const button=i.isButton()&&i.customId.startsWith('nero_music:');
 const command=i.isChatInputCommand()&&commands.some(c=>c.name===i.commandName);
 if(!button&&!command)return false;
 const reply=content=>i.reply({content,flags:eph});
 if(!i.guild)return reply('Use os comandos de música dentro de um servidor.');
 if(!client.lavalink)return reply('🎵 O sistema de música ainda não está conectado. Configure o servidor Lavalink na hospedagem do Nero.');
 const action=button?i.customId.split(':')[1]:i.commandName;
 const voice=i.member?.voice?.channel;
 if(action==='play'){
  await i.deferReply();
  return playRequest({guild:i.guild,member:i.member,channel:i.channel,user:i.user,query:i.options.getString('musica',true),respond:payload=>i.editReply(payload)});
 }
 if(!voice)return reply('Entre em um canal de voz para controlar a música.');
 const player=playerFor(i.guildId,client);
 if(!player)return reply('Não existe reprodução ativa neste servidor.');
 if(player.voiceChannelId&&voice.id!==player.voiceChannelId)return reply('Entre no mesmo canal de voz do Nero para usar os controles.');
 if(action==='pause'||action==='resume'||action==='skip'){
  if(pendingControls.has(player))return reply('⏳ Aguarde o controle anterior terminar.');
  if(!player.queue.current)return reply('🎵 Não há música em reprodução.');
  if(action==='pause'&&player.paused)return reply('⏸️ A música já está pausada.');
  if(action==='resume'&&!player.paused)return reply('▶️ A música já está tocando.');
  if(action==='skip'&&!player.queue.tracks.length)return reply('⏭️ Não há outra música na fila. Use !play para adicionar uma.');
  pendingControls.add(player);
  try{
   await player[action]();
  }finally{
   pendingControls.delete(player);
  }
  const messages={pause:'⏸️ Música pausada.',resume:'▶️ Música retomada.',skip:'⏭️ Música pulada.'};
  return button?i.update({components:controls()}):reply(messages[action]);
 }
 if(action==='stop'){await player.stopPlaying(true,false);await player.destroy();return button?i.update({content:'⏹️ Reprodução encerrada.',embeds:[],attachments:[],components:[]}):reply('⏹️ Reprodução encerrada e fila limpa.');}
 if(action==='queue'){const text=queueText(player);return button?i.reply({content:text,flags:eph}):reply(text);}
 if(action==='nowplaying'){const track=player.queue.current;if(!track)return reply('Nada está tocando agora.');return i.reply({embeds:[nowPlayingEmbed(track,'')],flags:eph});}
 if(action==='volume'){const value=i.options.getInteger('valor',true);await player.setVolume(value);return reply('🔊 Volume ajustado para '+value+'%.');}
 if(action==='shuffle'){await player.queue.shuffle();return button?i.reply({content:'🔀 Fila embaralhada.',flags:eph}):reply('🔀 Fila embaralhada.');}
 if(action==='loop'){const mode=i.options.getString('modo',true);await player.setRepeatMode(mode);return reply('🔁 Repetição: '+mode+'.');}
 return false;
}
module.exports={commands,install,handle,handleMessage};
