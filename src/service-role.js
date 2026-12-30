'use strict';
const {PermissionFlagsBits:P}=require('discord.js');

// Conferir também ao atribuir. O cargo pode ter mudado desde a configuração.
async function checkServiceRole(guild,id){
 const role=await guild.roles.fetch(id);
 if(!role||role.id===guild.id||role.managed||!role.editable){
  throw Error('O cargo de serviço deve existir e estar abaixo do cargo do Nero.');
 }
 if([P.Administrator,P.ManageGuild,P.ManageRoles].some(flag=>role.permissions.has(flag))){
  throw Error('Use um cargo de serviço sem Administrador, Gerenciar Servidor ou Gerenciar Cargos.');
 }
}
module.exports={checkServiceRole};
