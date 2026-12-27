'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {approvedRoleIds}=require('../src/registration');

const roleA='123456789012345678';
const roleB='223456789012345678';

test('Registro aceita vários cargos de aprovado e remove duplicados',()=>{
 assert.deepEqual(approvedRoleIds({approvedRoleIds:[roleA,roleB,roleA]}),[roleA,roleB]);
});

test('Registro mantém compatibilidade com a configuração antiga de cargo único',()=>{
 assert.deepEqual(approvedRoleIds({approvedRoleIds:[],approvedRoleId:roleA}),[roleA]);
 assert.deepEqual(approvedRoleIds({approvedRoleId:roleB}),[roleB]);
});

test('Registro não considera IDs inválidos como cargos de aprovado',()=>{
 assert.deepEqual(approvedRoleIds({approvedRoleIds:['invalido',roleA]}),[roleA]);
 assert.deepEqual(approvedRoleIds({approvedRoleIds:['invalido']}),[]);
});

test('Registro retorna lista vazia quando nenhum cargo foi configurado',()=>{
 assert.deepEqual(approvedRoleIds({approvedRoleIds:[]}),[]);
 assert.deepEqual(approvedRoleIds({}),[]);
});
