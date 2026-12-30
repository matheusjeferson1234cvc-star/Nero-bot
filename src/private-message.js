'use strict';
const image = require('./dm-image');
const options = {extension:'png',size:256,forceStatic:true};
const noMentions = {parse:[]};
const fileName = 'nero-comprovante.png';

async function prepare(user,guild,original,model) {
 const member = guild?.members?.cache?.get(user.id) || user;
 const name = member.displayName || user.globalName || user.username || user.id;
 const details = {
  name, guild:guild?.name,
  avatar:member.displayAvatarURL?.(options) || user.displayAvatarURL?.(options),
  icon:guild?.iconURL?.(options), ...model
 };
 const png = await image.render(details);
 const description = [name,guild?.name,model.title,model.status,
  ...model.fields.filter(([,v])=>v!=null && v!=='').map(([k,v])=>k+' — '+v)].join('\n');
 // Manter as linhas de botões comuns. Containers V2 são o formato alternativo.
 const components = (original.components || []).filter(row=>(row.data?.type ?? row.type)===1);
 const payload = {allowedMentions:noMentions, components,
  files:[{attachment:png,name:fileName,description:Array.from(description).slice(0,1000).join('')}]};
 const evidence = original.embeds?.[0]?.data?.image?.url || original.embeds?.[0]?.image?.url;
 if (evidence && /^https:\/\/[^\s<>]+$/.test(evidence) && evidence.length<1950) {
  payload.content='[Ver comprovante enviado](<'+evidence+'>)';
 }
 return payload;
}

async function deliver(user,guild,original,model,send,editing=false) {
 const fallback = {...original,allowedMentions:noMentions};
 if (editing) fallback.attachments=[];
 let payload;
 try { payload=await prepare(user,guild,original,model); }
 catch (error) {
  console.warn('[Nero PV] Usando mensagem original:',error.code || error.name);
  return send(fallback);
 }
 if (editing) Object.assign(payload,{attachments:[],embeds:[],content:payload.content || ''});
 try { return await send(payload); }
 catch (error) {
  // Apenas rejeições definitivas do anexo. Nunca duplicar uma entrega incerta.
  if (![40005,50035,50045].includes(Number(error.code)) && error.status!==413) throw error;
  return send(fallback);
 }
}

function sendDM(recipient,guild,original,model) {
 return deliver(recipient,guild,original,model,payload=>recipient.send(payload));
}
function editDM(i,guild,original,model) {
 if (i.inGuild?.() || i.guildId) throw Error('Esta atualização exige uma conversa privada.');
 return deliver(i.user,guild,original,model,payload=>i.editReply(payload),true);
}
module.exports={sendDM,editDM};
