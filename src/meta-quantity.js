'use strict';
const formatter=new Intl.NumberFormat('pt-BR');
const limit='999.999.999.999';

function parseQuantity(input){
 const raw=String(input??'').trim();
 if(!/^(?:\d{1,12}|\d{1,3}(?:\.\d{3}){1,3})$/.test(raw))return null;
 return Number(raw.replaceAll('.',''))||null;
}

function formatQuantity(value){
 return value==null?'—':formatter.format(value);
}

function totalQuantity(entries){
 // O total diário pode ultrapassar o limite de inteiros exatos de Number.
 return entries.reduce((total,entry)=>total+BigInt(entry.quantity??0),0n);
}

module.exports={limit,parseQuantity,formatQuantity,totalQuantity};
