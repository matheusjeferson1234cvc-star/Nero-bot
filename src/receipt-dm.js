'use strict';
const {sendDM}=require('./private-message');
const {receiptModel}=require('./point-dms');
// Nunca interfere no encerramento do ponto caso o PV esteja fechado.
async function sendReceiptDM({guild,user,card,member,timezone,notifications={},logger=console},deps={}) {
 const ui=deps.ui||require('./ui');
 if(notifications.pointDm===false)return {sent:false,mode:'disabled'};
 try {
  const payload={embeds:[ui.pointReceipt(card,member)],allowedMentions:ui.mentions};
  if(typeof ui.receiptActions==='function')payload.components=ui.receiptActions();
  const result=await sendDM(user,guild,payload,receiptModel(card,member,timezone));
  return {sent:true,mode:result?.attachments?.size?'image':'text'};
 }catch(err){
  const blocked=Number(err?.code)===50007;
  logger.warn(`[Comprovante] ${blocked?'PV bloqueado':'Erro ao enviar mensagem'} para ${user?.id||'usuário'}: ${err?.message||err}`);
  return {sent:false,mode:blocked?'dm-blocked':'failed',error:err?.message||String(err)};
 }
}
module.exports={sendReceiptDM};
