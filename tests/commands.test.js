'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const Module=require('node:module');

class Option {
 constructor(){this.data={};}
 setName(x){this.data.name=x;return this;}
 setDescription(x){this.data.description=x;return this;}
 addChannelTypes(...x){this.data.channel_types=x;return this;}
 setRequired(x){this.data.required=x;return this;}
}
class Builder {
 constructor(name){this.data={name};}
 get name(){return this.data.name;}
 setName(x){this.data.name=x;return this;}
 setDescription(x){this.data.description=x;return this;}
 setDefaultMemberPermissions(x){this.data.default_member_permissions=x===null?null:String(x);return this;}
 addChannelOption(cb){const option=new Option();cb(option);(this.data.options??=[]).push(option.data);return this;}
 toJSON(){return this.data;}
}
const cmd=(name,permission='8')=>new Builder(name).setDescription(name).setDefaultMemberPermissions(permission);
const mocks={
 './nero-modules':{commands:[cmd('painelatendimento')]},
 './meeting-v2':{command:cmd('painelreuniao'),presenceCommand:cmd('presenca')},
 './welcome':{command:cmd('boasvindas')},
 './hierarchy':{commands:[cmd('painelhierarquia'),cmd('efetivos')]},
 './competitions':{commands:[cmd('painelcompeticao'),cmd('ranking'),cmd('republicaraviso')]},
 './exams':{commands:[cmd('aplicarprova')]}
};
const original=Module._load;
let commands;
try{
 Module._load=function(request,parent,...args){
  if(request==='discord.js')return {SlashCommandBuilder:Builder,PermissionFlagsBits:{ManageGuild:32,Administrator:8},ChannelType:{GuildText:0}};
  if(Object.hasOwn(mocks,request))return mocks[request];
  return original.call(this,request,parent,...args);
 };
 delete require.cache[require.resolve('../src/commands')];
 commands=require('../src/commands').commands;
}finally{Module._load=original;}

test('todos os comandos esperados são registrados com permissões coerentes',()=>{
 assert.deepEqual(commands.map(c=>c.name),[
  'painelbateponto','paineljustificativas','fiscalizarponto','painelatendimento',
  'painelreuniao','presenca','boasvindas','painelhierarquia','efetivos',
  'painelcompeticao','ranking','republicaraviso','aplicarprova'
 ]);
 const permissions=Object.fromEntries(commands.map(c=>[c.name,c.default_member_permissions]));
 assert.equal(permissions.painelbateponto,'32');
 assert.equal(permissions.paineljustificativas,'32');
 assert.equal(permissions.fiscalizarponto,null);
 for(const name of ['painelatendimento','painelreuniao','presenca','boasvindas','painelhierarquia','efetivos','painelcompeticao','ranking','republicaraviso','aplicarprova']){
  assert.equal(permissions[name],'8',name+' deve continuar restrito a administradores');
 }
});
