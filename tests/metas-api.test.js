'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {apiBase}=require('../src/metas');

test('Metas usa raiz da API sem duplicar o prefixo /api',()=>{
 assert.equal(apiBase('https://nero.example'),'https://nero.example');
 assert.equal(apiBase('https://nero.example/'),'https://nero.example');
 assert.equal(apiBase('https://nero.example/api'),'https://nero.example');
 assert.equal(apiBase(' https://nero.example/api/ '),'https://nero.example');
});
