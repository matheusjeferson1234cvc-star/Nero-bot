'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const recruitment=require('../src/recruitment-v2');

test('painel real do recrutamento usa Components V2 e botões internos do Discord',()=>{
 const payload=recruitment.publicPanel({open:true},{name:'Servidor de Teste',iconURL:()=>null});
 assert.equal(payload.flags,1<<15);
 assert.equal(payload.components.length,1);
 const container=payload.components[0].toJSON();
 assert.equal(container.type,17);
 const rows=(container.components||[]).filter(x=>x.type===1);
 const buttons=rows.flatMap(x=>x.components||[]);
 assert.deepEqual(buttons.map(x=>x.custom_id),['recruit:apply','recruit:settings']);
 assert.ok(buttons.every(x=>!x.url),'o painel não deve depender de site externo de recrutamento');
 assert.ok(payload.files.length>0,'o banner local deve acompanhar o painel');
});
