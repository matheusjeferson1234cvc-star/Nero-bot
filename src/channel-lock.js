'use strict';
const { PermissionFlagsBits } = require('discord.js');

const LOCKED_PERMISSIONS = Object.freeze([
  'SendMessages',
  'SendMessagesInThreads',
  'CreatePublicThreads',
  'CreatePrivateThreads',
  'SendPolls',
  'SendVoiceMessages',
  'AddReactions',
  'UseApplicationCommands',
  'UseExternalApps'
]);

function snapshot(channel) {
  return [...channel.permissionOverwrites.cache.values()].map(overwrite => ({
    id: overwrite.id,
    type: overwrite.type,
    allow: overwrite.allow.bitfield.toString(),
    deny: overwrite.deny.bitfield.toString()
  }));
}

function isPrivilegedOverwrite(guild, overwrite) {
  if (overwrite.type !== 0) return false;
  const role = guild.roles.cache.get(overwrite.id);
  return Boolean(role?.permissions.has(PermissionFlagsBits.Administrator));
}

async function affectedChannels(guild, target) {
  if (target.isThread?.()) throw new Error('Selecione o canal principal da conversa; tópicos são bloqueados junto com ele.');
  if (target.type !== 4) {
    if (!target.isTextBased?.()) throw new Error('Escolha um canal de texto, fórum ou uma categoria.');
    return [target];
  }
  const all = await guild.channels.fetch();
  const children = [...all.values()].filter(channel =>
    channel && channel.parentId === target.id && channel.isTextBased?.()
  );
  return [target, ...children];
}

async function restoreChannel(channel, overwrites, reason) {
  await channel.permissionOverwrites.set(overwrites, reason);
}

async function lock(guild, target, guildData, actorId, checkAccess = () => {}) {
  guildData.channelLocks ??= {};
  if (guildData.channelLocks[target.id]) {
    throw new Error('Este canal ou categoria já está bloqueado. Use /unlock para liberar.');
  }

  const channels = await affectedChannels(guild, target);
  for (const channel of channels) checkAccess(channel);
  const saved = channels.map(channel => ({
    id: channel.id,
    overwrites: snapshot(channel)
  }));
  const record = {
    channelId: target.id,
    channelName: target.name,
    actorId,
    createdAt: Date.now(),
    channels: saved
  };
  guildData.channelLocks[target.id] = record;

  const changed = [];
  try {
    for (const channel of channels) {
      // Inclui o canal antes da primeira alteração para cobrir falhas no meio da sequência.
      changed.push(channel);
      const existing = [...channel.permissionOverwrites.cache.values()];
      await channel.permissionOverwrites.edit(guild.roles.everyone.id,
        Object.fromEntries(LOCKED_PERMISSIONS.map(permission => [permission, false])),
        { reason: 'Bloqueio de escrita solicitado por ' + actorId });
      for (const overwrite of existing) {
        if (overwrite.id === guild.roles.everyone.id || isPrivilegedOverwrite(guild, overwrite)) continue;
        await channel.permissionOverwrites.edit(overwrite.id,
          Object.fromEntries(LOCKED_PERMISSIONS.map(permission => [permission, false])),
          { reason: 'Bloqueio de escrita solicitado por ' + actorId });
      }
      for (const role of guild.roles.cache.values()) {
        if (role.id === guild.roles.everyone.id || role.managed || role.permissions.has(PermissionFlagsBits.Administrator)) continue;
        if (!role.permissions.has(PermissionFlagsBits.ManageMessages)) continue;
        await channel.permissionOverwrites.edit(role.id,
          Object.fromEntries(LOCKED_PERMISSIONS.map(permission => [permission, true])),
          { reason: 'Preservar equipe autorizada durante o bloqueio' });
      }
    }
    return { channels: channels.length, category: target.type === 4 };
  } catch (error) {
    const rollbackErrors = [];
    for (const channel of changed.reverse()) {
      const original = saved.find(item => item.id === channel.id);
      if (!original) continue;
      try {
        await restoreChannel(channel, original.overwrites, 'Reversão de bloqueio incompleto');
      } catch (rollbackError) {
        rollbackErrors.push({ channelId: channel.id, message: rollbackError.message });
      }
    }
    if (!rollbackErrors.length) {
      delete guildData.channelLocks[target.id];
      throw error;
    }

    // Mantém o snapshot para que /unlock possa concluir a recuperação depois.
    error.recoveryRequired = true;
    error.message = `O bloqueio falhou e não foi possível reverter todos os canais. O estado original foi mantido para recuperação: ${rollbackErrors.map(item => item.channelId).join(', ')}. Use /unlock novamente após corrigir as permissões do bot. Erro original: ${error.message}`;
    error.rollbackErrors = rollbackErrors;
    throw error;
  }
}

async function unlock(guild, target, guildData, checkAccess = () => {}) {
  guildData.channelLocks ??= {};
  const record = guildData.channelLocks[target.id];
  if (!record) {
    throw Object.assign(new Error('Não encontrei um bloqueio salvo para este canal ou categoria. Confira onde usou /lock.'), {
      code: 'NERO_NO_SAVED_LOCK'
    });
  }

  const restored = [];
  const deleted = [];
  const failures = [];
  for (const item of record.channels) {
    let channel;
    try {
      channel = await guild.channels.fetch(item.id);
    } catch (error) {
      // Canal realmente apagado não precisa mais de restauração; falta de acesso deve continuar pendente.
      if (Number(error.code) === 10003) {
        deleted.push(item.id);
        continue;
      }
      failures.push({ channelId: item.id, message: error.message });
      continue;
    }
    if (!channel) {
      failures.push({ channelId: item.id, message: 'Canal não encontrado ou inacessível.' });
      continue;
    }
    try {
      checkAccess(channel);
      await restoreChannel(channel, item.overwrites, 'Restauração do bloqueio salvo');
      restored.push(item.id);
    } catch (error) {
      failures.push({ channelId: item.id, message: error.message });
    }
  }

  const completed = new Set([...restored, ...deleted]);
  record.channels = record.channels.filter(item => !completed.has(item.id));
  if (record.channels.length) {
    const details = failures.map(item => item.channelId).join(', ');
    const error = new Error(`Restauração parcial: ${restored.length} canal(is) restaurado(s), mas ainda faltam ${record.channels.length}. Corrija o acesso do bot e execute /unlock novamente. Canais pendentes: ${details || record.channels.map(item => item.id).join(', ')}.`);
    error.recoveryRequired = true;
    throw error;
  }

  delete guildData.channelLocks[target.id];
  return { channels: restored.length, category: target.type === 4 };
}

module.exports = { lock, unlock, LOCKED_PERMISSIONS, affectedChannels };
