'use strict';
const { PermissionFlagsBits } = require('discord.js');

const LOCKED_PERMISSIONS = Object.freeze([
  'SendMessages',
  'SendMessagesInThreads',
  'CreatePublicThreads',
  'CreatePrivateThreads',
  'SendPolls'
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

async function lock(guild, target, guildData, actorId) {
  guildData.channelLocks ??= {};
  const previous = guildData.channelLocks[target.id];
  if (previous) throw new Error('Este canal ou categoria já está bloqueado. Use /unlock para liberar.');

  const channels = await affectedChannels(guild, target);
  const saved = channels.map(channel => ({
    id: channel.id,
    overwrites: snapshot(channel)
  }));
  guildData.channelLocks[target.id] = {
    channelId: target.id,
    channelName: target.name,
    actorId,
    createdAt: Date.now(),
    channels: saved
  };

  const changed = [];
  try {
    for (const channel of channels) {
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
      changed.push(channel);
    }
    return { channels: channels.length, category: target.type === 4 };
  } catch (error) {
    for (const item of saved) {
      const channel = guild.channels.cache.get(item.id);
      if (channel) await channel.permissionOverwrites.set(item.overwrites, 'Reversão de bloqueio incompleto').catch(() => {});
    }
    delete guildData.channelLocks[target.id];
    throw error;
  }
}

async function unlock(guild, target, guildData) {
  guildData.channelLocks ??= {};
  const record = guildData.channelLocks[target.id];
  if (!record) throw new Error('Não encontrei um bloqueio salvo para este canal ou categoria.');

  const restored = [];
  for (const item of record.channels) {
    const channel = await guild.channels.fetch(item.id).catch(() => null);
    if (!channel) continue;
    await channel.permissionOverwrites.set(item.overwrites, 'Restauração do bloqueio salvo');
    restored.push(channel.id);
  }
  if (restored.length !== record.channels.length) {
    record.channels = record.channels.filter(item => !restored.includes(item.id));
    throw new Error('Alguns canais foram restaurados, mas outros não existem ou estão inacessíveis. Execute /unlock novamente para concluir.');
  }
  delete guildData.channelLocks[target.id];
  return { channels: restored.length, category: target.type === 4 };
}

module.exports = { lock, unlock, LOCKED_PERMISSIONS, affectedChannels };
