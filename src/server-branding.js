'use strict';

const { Routes } = require('discord.js');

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

/**
 * Sets the bot's guild-specific profile avatar to this server's icon.
 * It changes only the bot member profile in this guild, never messages,
 * embeds, panels, banners, or the bot's global account avatar.
 */
async function syncGuildAvatar(client, guild) {
  if (!client?.rest || !guild?.id) return { changed: false, reason: 'missing-client-or-guild' };

  const me = guild.members?.me || await guild.members?.fetchMe?.();
  if (!me) throw new Error(`Não foi possível localizar o Nero no servidor ${guild.id}.`);

  const icon = serverIcon(guild);
  if (!icon) {
    if (!me.avatar) return { changed: false, reason: 'server-has-no-icon' };
    await client.rest.patch(Routes.guildMember(guild.id, '@me'), { body: { avatar: null } });
    console.log(`[Avatar por servidor] Avatar personalizado removido em ${guild.name || guild.id} (servidor sem ícone).`);
    return { changed: true, cleared: true };
  }

  // Avoid needlessly re-uploading an unchanged avatar on every restart.
  if (me.avatar && typeof me.avatarURL === 'function') {
    const currentAvatar = me.avatarURL({ extension: 'png', size: 256, forceStatic: true });
    if (currentAvatar) {
      try {
        const [currentResponse, nextResponse] = await Promise.all([fetch(currentAvatar), fetch(icon)]);
        if (currentResponse.ok && nextResponse.ok) {
          const [currentBytes, nextBytes] = await Promise.all([
            currentResponse.arrayBuffer(), nextResponse.arrayBuffer()
          ]);
          if (Buffer.from(currentBytes).equals(Buffer.from(nextBytes))) {
            return { changed: false, reason: 'already-current' };
          }
        }
      } catch (error) {
        console.warn(`[Avatar por servidor] Não foi possível comparar imagens em ${guild.id}: ${error.message}`);
      }
    }
  }

  const avatar = await imageData(icon);
  await client.rest.patch(Routes.guildMember(guild.id, '@me'), { body: { avatar } });
  console.log(`[Avatar por servidor] Perfil do Nero atualizado em ${guild.name || guild.id}.`);
  return { changed: true };
}

module.exports = { serverIcon, imageData, syncGuildAvatar };
