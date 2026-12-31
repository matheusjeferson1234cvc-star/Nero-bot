'use strict';
const store = require('./store');
const guard=require('./resource-guard');

function custom(g) {
  return Boolean(g.settings?.panel?.customGif || g.settings?.justifications?.panelVisual?.customGif ||
    g.registration?.settings?.bannerUrl || g.recruitmentV2?.bannerUrl || g.boletins?.bannerUrl ||
    g.neroModules?.panels?.support?.bannerUrl || g.meetingsV2?.bannerUrl || g.hierarchy?.bannerUrl ||
    g.examsV1?.settings?.bannerUrl || g.competitions?.settings?.bannerUrl || g.competitions?.settings?.banner);
}

function orderedGuilds(client, get=store.get) {
  const first=[], rest=[];
  for(const guild of client.guilds.cache.values()) {
    (custom(get(guild.id)) ? first : rest).push(guild);
  }
  return first.concat(rest);
}

// Só edita a mensagem cadastrada. Um canal configurado não é autorização para criar outra.
async function editExisting(guild, ref, render) {
  const {channelId,messageId}=ref;
  const channel=await guild.channels.fetch(channelId);
  if(channel?.guildId!==guild.id || !channel.isTextBased())return false;
  const msg=await channel.messages.fetch(messageId);
  if(msg?.author?.id!==guild.client.user.id || msg.webhookId ||
     ref.channelId!==channelId || ref.messageId!==messageId)return false;
  const payload=await render();
  await msg.edit({...payload,attachments:[],allowedMentions:{parse:[]}});
  return true;
}

// Os demais painéis públicos já são sincronizados por seus próprios módulos.
async function rollout(guild, g=store.get(guild.id), save=store.save) {
  const support=g.neroModules?.panels?.support;
  const jobs=[
    ['registro',g.registration?.panel,()=>require('./registration').publicPanel(guild,g.registration.settings||{},guild.client)],
    ['atendimento',support,()=>require('./nero-modules').supportPanel(guild,support)],
    ['boletins',g.boletins?.panel,()=>require('./boletins-ui').panel(g.boletins.bannerUrl)],
    ['reunioes',g.meetingsV2?.panel,()=>require('./meeting-v2').main(g.meetingsV2)]
  ];
  for(const [channelId,messageId] of Object.entries(g.hierarchy?.adminPanels||{})){
    jobs.push(['hierarquia',{channelId,messageId},()=>require('./hierarchy').panel(g.hierarchy)]);
  }
  let updated=0,failed=0;
  for(const [kind,ref,render] of jobs){
    if(!ref?.channelId || !ref.messageId)continue;
    const key=kind+':'+ref.channelId;
    if(g.panelGifs20261231?.[key]===ref.messageId)continue;
    const {channelId,messageId}=ref;
    try{
      if(!await editExisting(guild,ref,render))throw Error('Canal ou autor incompatível');
      (g.panelGifs20261231??={})[key]=ref.messageId;
      updated++;
    }catch(e){
      if(guard.clearOnError(guild,'channel',channelId,e)||guard.clearOnError(guild,'message',messageId,e,channelId))continue;
      failed++;
      console.warn('[Nero painéis]',guild.id,kind,messageId,guard.permissionError(e)?'Permissão insuficiente (configuração preservada)':e.code||e.message);
    }
  }
  if(updated)save();
  if(updated||failed)console.log('[Nero painéis]',guild.id,{updated,failed});
  return {updated,failed};
}
module.exports={orderedGuilds,rollout,editExisting};
