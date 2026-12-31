'use strict';
const {PermissionFlagsBits:P}=require('discord.js');

function invalidRole(message){
 return Object.assign(new Error(message),{code:'NERO_INVALID_SERVICE_ROLE'});
}

// Conferir também ao atribuir. O cargo pode ter mudado desde a configuração.
async function checkServiceRole(guild,id){
 const role=await guild.roles.fetch(id);
 if(!role||role.id===guild.id||role.managed||!role.editable){
  throw invalidRole('Escolha um cargo abaixo do Nero, diferente de @everyone e de cargos de integração. Confira se o Nero tem Gerenciar Cargos.');
 }
 if([P.Administrator,P.ManageGuild,P.ManageRoles].some(flag=>role.permissions.has(flag))){
  throw invalidRole('Use um cargo de serviço sem Administrador, Gerenciar Servidor ou Gerenciar Cargos.');
 }
}
module.exports={checkServiceRole};
