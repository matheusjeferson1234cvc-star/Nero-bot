'use strict';
const MESSAGE_CONTENT_FLAGS=(1n<<18n)|(1n<<19n);
function hasMessageContent(app){try{return (BigInt(app?.flags_new??app?.flags??0)&MESSAGE_CONTENT_FLAGS)!==0n;}catch{return false;}}
async function detectMessageContent(token,fetcher=fetch){try{const res=await fetcher('https://discord.com/api/v10/applications/@me',{headers:{Authorization:'Bot '+token},signal:AbortSignal.timeout(8000)});if(!res.ok)return {enabled:false,reason:'http-'+res.status};const app=await res.json();return {enabled:hasMessageContent(app),reason:hasMessageContent(app)?'authorized':'not-authorized'};}catch{return {enabled:false,reason:'unavailable'};}}
module.exports={hasMessageContent,detectMessageContent};
