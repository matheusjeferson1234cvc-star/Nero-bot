'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const sharp = require('sharp');
const panelGif = require('../src/panel-gif');

test('os 12 banners do Nero têm o mesmo formato e ritmo de animação',async()=>{
  const keys=['atendimento','boletins','competicoes','efetivo','hierarquia','justificativas',
              'metas','ponto','provas','recrutamento','registro','reunioes'];
  for(const key of keys){
    const file=panelGif(key);
    const meta=await sharp(file.attachment,{animated:true}).metadata();
    assert.deepEqual([meta.format,meta.width,meta.pageHeight,meta.pages,meta.loop],['gif',960,240,32,0],key);
    assert.deepEqual(meta.delay,Array(32).fill(90),key);
  }
});
