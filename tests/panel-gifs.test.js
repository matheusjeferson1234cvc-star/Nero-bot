'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const sharp = require('sharp');
const panelGif = require('../src/panel-gif');

test('os 24 banners do Nero têm o mesmo formato e ritmo de animação',async()=>{
  const keys=["registro","recrutamento","atendimento","metas","ponto","turnos","justificativas","fiscalizacao","reunioes","presenca","hierarquia","efetivo","competicoes","ranking","provas","boletins","boas-vindas","saida","convites","boosts","musica","notificacoes","logs-gerais","comprovantes"];
  for(const key of keys){
    const file=panelGif(key);
    const meta=await sharp(file.attachment,{animated:true}).metadata();
    assert.deepEqual([meta.format,meta.width,meta.pageHeight,meta.pages,meta.loop],['gif',720,240,80,0],key);
    assert.deepEqual(meta.delay,Array.from({length:80},(_,i)=>i%4===1?70:60),key);
  }
});
