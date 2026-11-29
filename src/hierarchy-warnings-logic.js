'use strict';
const TYPES={verbal:'Verbal',escrita:'Escrita',grave:'Grave'};
const LIMIT=3;
function active(card,now=Date.now()){return !card.revokedAt&&(card.expiresAt===null||card.expiresAt>now);}
function level(cards,userId,now=Date.now()){return cards.filter(c=>c.userId===userId&&c.type!=='verbal'&&active(c,now)).length;}
function createCard(cards,{id,userId,actorId,type,reason,days,rankId=null},now=Date.now()){
 if(!Object.hasOwn(TYPES,type))throw Error('Tipo inválido.');
 reason=String(reason||'').trim();
 if(!reason||reason.length>400)throw Error('Informe um motivo de até 400 caracteres.');
 if(![0,7,15,30,60,90].includes(days))throw Error('Validade inválida.');
 if(cards.some(c=>c.id===id))throw Error('Este formulário já foi registrado.');
 if(type!=='verbal'&&level(cards,userId,now)>=LIMIT)throw Error('O membro já possui três advertências escritas/graves ativas.');
 return {id,userId,actorId,type,reason,rankId,createdAt:now,expiresAt:days===0?null:now+days*86400000,revokedAt:null};
}
function desiredRole(cards,roles,userId,now=Date.now()){const n=level(cards,userId,now);return n?roles[Math.min(n,LIMIT)-1]||null:null;}
module.exports={TYPES,LIMIT,active,level,createCard,desiredRole};
