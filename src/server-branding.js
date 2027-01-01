'use strict';

const { PermissionFlagsBits, Routes } = require('discord.js');

function warnPermission(guild, field) {
  const action = field === 'nick'
    ? 'Confira a permissão Alterar apelido do cargo do Nero.'
    : 'Confira as permissões e os recursos do servidor.';
  console.warn(`[Perfil por servidor] Sem permissão para atualizar ${field} em ${guild.name} (${guild.id}). ${action}`);
}

function serverIcon(guild) {
  if (!guild || typeof guild.iconURL !== 'function') return null;
  try {
    return guild.iconURL({ extension: 'png', size: 256 }) || null;
  } catch {
    return null;
  }
}

async function imageData(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Não foi possível baixar a imagem do servidor (HTTP ${response.status}).`);
  const contentType = response.headers.get('content-type') || 'image/png';
  const buffer = Buffer.from(await response.arrayBuffer());
  if (!buffer.length) throw new Error('A imagem do servidor está vazia.');
  return `data:${contentType};base64,${buffer.toString('base64')}`;
}

async function avatarMatches(member, icon) {
  if (!member?.avatar || !icon || typeof member.avatarURL !== 'function') return false;
  const currentAvatar = member.avatarURL({ extension: 'png', size: 256, forceStatic: true });
  if (!currentAvatar) return false;
  try {
    const [currentResponse, nextResponse] = await Promise.all([fetch(currentAvatar), fetch(icon)]);
    if (!currentResponse.ok || !nextResponse.ok) return false;
    const [currentBytes, nextBytes] = await Promise.all([
      currentResponse.arrayBuffer(), nextResponse.arrayBuffer()
    ]);
    return Buffer.from(currentBytes).equals(Buffer.from(nextBytes));
  } catch (error) {
    console.warn(`[Perfil por servidor] Não foi possível comparar imagens em ${member.guild?.id || 'servidor'}: ${error.message}`);
    return false;
  }
}

/**
 * Synchronizes only the bot's guild-specific member profile:
 * - avatar = server icon
 * - nickname = server name (up to Discord's 32-character limit)
 * It never edits messages, embeds, panels, banners, or the global bot profile.
 */
async function syncGuildProfile(client, guild) {
  if (!client?.rest || !guild?.id) return { changed: false, reason: 'missing-client-or-guild' };

  const me = guild.members?.me || await guild.members?.fetchMe?.();
  if (!me) throw new Error(`Não foi possível localizar o Nero no servidor ${guild.id}.`);

  const body = {};
  const desiredNickname = String(guild.name || '').trim().slice(0, 32);
  const currentNickname = me.nickname || null;
  const needsNickname = Boolean(desiredNickname && currentNickname !== desiredNickname);
  const nickDenied = needsNickname && me.permissions?.has(PermissionFlagsBits.ChangeNickname) === false;
  if (nickDenied) warnPermission(guild, 'nick');
  else if (needsNickname) body.nick = desiredNickname;

  const icon = serverIcon(guild);
  if (!icon) {
    if (me.avatar) body.avatar = null;
  } else if (!await avatarMatches(me, icon)) {
    body.avatar = await imageData(icon);
  }

  if (!Object.keys(body).length) return { changed: false, reason: nickDenied ? 'missing-permissions' : 'already-current' };

  const route = Routes.guildMember(guild.id, '@me');
  try {
    await client.rest.patch(route, { body });
    if (nickDenied) return { changed: true, fields: Object.keys(body), reason: 'partial-permissions' };
    console.log(`[Perfil por servidor] Avatar/nome do Nero sincronizado em ${guild.name || guild.id}.`);
    return { changed: true, fields: Object.keys(body) };
  } catch (error) {
    const code = Number(error?.code ?? error?.rawError?.code);
    if (code !== 50013 && code !== 50001) throw error;
    const fields = Object.keys(body);
    if (fields.length === 1) {
      warnPermission(guild, fields[0]);
      return { changed: false, fields: [], reason: 'missing-permissions' };
    }
    // Um campo sem permissão não deve impedir a atualização do outro.
    const changed = [];
    for (const [field, value] of Object.entries(body)) {
      try {
        await client.rest.patch(route, { body: { [field]: value } });
        changed.push(field);
      } catch (fieldError) {
        const fieldCode = Number(fieldError?.code ?? fieldError?.rawError?.code);
        if (fieldCode !== 50013 && fieldCode !== 50001) throw fieldError;
        warnPermission(guild, field);
      }
    }
    return { changed: changed.length > 0, fields: changed, reason: changed.length ? 'partial-permissions' : 'missing-permissions' };
  }
}

// Kept as an alias for existing callers and integrations.
const syncGuildAvatar = syncGuildProfile;

module.exports = { serverIcon, imageData, avatarMatches, syncGuildProfile, syncGuildAvatar };
