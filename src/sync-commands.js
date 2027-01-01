'use strict';
const { commands } = require('./commands');
const {forGuild}=require('./official-status-logic');

const CRITICAL_COMMANDS = new Set(['lock', 'unlock', 'nero-store']);

// Substitui os slash commands do aplicativo em cada servidor.
// Se algum comando antigo/inválido impedir a sincronização em lote, registra
// /lock, /unlock e /nero-store individualmente para evitar indisponibilidade.
async function ensureCriticalCommands(guild, definitions, logger = console) {
  const critical = definitions.filter(command => CRITICAL_COMMANDS.has(command.name));
  if (!critical.length) return false;

  const existing = await guild.commands.fetch();
  for (const definition of critical) {
    const current = existing.find(command => command.name === definition.name && command.type === (definition.type ?? 1));
    if (current) {
      await guild.commands.edit(current.id, definition);
      logger.log(`✅ [${guild.name} / ${guild.id}] /${definition.name} atualizado individualmente.`);
    } else {
      await guild.commands.create(definition);
      logger.log(`✅ [${guild.name} / ${guild.id}] /${definition.name} registrado individualmente.`);
    }
  }
  return true;
}

async function syncGuildCommands(guild, definitions = commands, logger = console) {
  definitions=forGuild(guild.id,definitions);
  try {
    const registered = await guild.commands.set(definitions);
    logger.log(`✅ [${guild.name} / ${guild.id}] ${registered.size ?? registered.length ?? definitions.length} comandos sincronizados.`);
    return true;
  } catch (error) {
    logger.error(`❌ [${guild.name} / ${guild.id}] Não consegui registrar slash commands em lote: ${error.message}`);
    try {
      const recovered = await ensureCriticalCommands(guild, definitions, logger);
      if (recovered) {
        logger.warn(`⚠️ [${guild.name} / ${guild.id}] Comandos críticos foram garantidos apesar da falha na sincronização geral.`);
        return false;
      }
    } catch (fallbackError) {
      logger.error(`❌ [${guild.name} / ${guild.id}] Também falhou o registro individual dos comandos críticos: ${fallbackError.message}`);
    }
    return false;
  }
}

// Nero registra comandos por servidor; elimina versões globais antigas deste aplicativo.
async function clearLegacyGlobalCommands(client,logger=console){
  try {
    const existing=await client.application.commands.fetch();
    if(existing.size){await client.application.commands.set([]);logger.log('Comandos globais antigos removidos.');}
    return true;
  }catch(error){logger.error('Falha ao limpar comandos globais: '+error.message);return false;}
}
module.exports = { syncGuildCommands,clearLegacyGlobalCommands,ensureCriticalCommands };
