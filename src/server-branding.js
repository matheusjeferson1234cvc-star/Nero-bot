'use strict';

const {
  EmbedBuilder,
  ContainerBuilder,
  MessageFlags,
  MediaGalleryBuilder,
  MediaGalleryItemBuilder
} = require('discord.js');

const wrappedChannels = new WeakSet();
const wrappedMessageManagers = new WeakSet();
const wrappedMessages = new WeakSet();

function serverIcon(guild) {
  if (!guild || typeof guild.iconURL !== 'function') return null;
  try {
    return guild.iconURL({ extension: 'png', size: 256 }) || null;
  } catch {
    return null;
  }
}

function isEphemeral(payload) {
  const raw = payload?.flags;
  const flags = Number(raw?.bitfield ?? raw ?? 0);
  return Boolean(flags & MessageFlags.Ephemeral);
}

/**
 * Applies the current Discord server icon to public bot messages.
 * No branding is persisted: guild metadata is always read live from Discord.
 */
function decoratePayload(payload, guild) {
  if (typeof payload === 'string') payload = { content: payload };
  if (!payload || typeof payload !== 'object' || !guild) return payload;
  const icon = serverIcon(guild);
  if (!icon || isEphemeral(payload)) return payload;

  const next = { ...payload };

  if (Array.isArray(next.embeds) && next.embeds.length) {
    next.embeds = next.embeds.map(embed => {
      const source = embed && typeof embed.toJSON === 'function' ? embed.toJSON() : embed;
      const branded = new EmbedBuilder(source || {});
      if (!source?.thumbnail) branded.setThumbnail(icon);
      else if (!source?.author) branded.setAuthor({
        name: String(guild.name || 'Servidor Discord').slice(0, 256), iconURL: icon
      });
      else if (!source?.footer) branded.setFooter({
        text: String(guild.name || 'Servidor Discord').slice(0, 2048), iconURL: icon
      });
      else branded.setFooter({
        text: `${String(source.footer.text || '').slice(0, 1800)} · ${String(guild.name || 'Servidor Discord').slice(0, 200)}`,
        iconURL: icon
      });
      return branded;
    });
  }

  if ((!Array.isArray(next.embeds) || !next.embeds.length) &&
      (!Array.isArray(next.components) || !next.components.some(component =>
        component && typeof component.addMediaGalleryComponents === 'function')) &&
      typeof next.content === 'string' && next.content.trim()) {
    next.embeds = [new EmbedBuilder().setAuthor({
      name: String(guild.name || 'Servidor Discord').slice(0, 256),
      iconURL: icon
    })];
  }

  // Components V2 panels are built as ContainerBuilder instances. Add the
  // server icon to the container without replacing its existing content,
  // buttons, galleries, or module-specific banner.
  if (Array.isArray(next.components)) {
    const index = next.components.findIndex(component =>
      component && typeof component.addMediaGalleryComponents === 'function' &&
      typeof component.toJSON === 'function'
    );
    if (index >= 0) {
      const rawContainer = next.components[index].toJSON();
      if ((rawContainer.components || []).length < 10) {
        const container = new ContainerBuilder(rawContainer);
        const gallery = new MediaGalleryBuilder().addItems(
          new MediaGalleryItemBuilder()
            .setURL(icon)
            .setDescription(`Ícone do servidor ${String(guild.name || 'Discord').slice(0, 80)}`)
        );
        container.addMediaGalleryComponents(gallery);
        next.components = [...next.components];
        next.components[index] = container;
      }
    }
  }

  return next;
}

function wrapMessage(message, guild) {
  if (!message || typeof message.edit !== 'function' || wrappedMessages.has(message)) return message;
  const originalEdit = message.edit.bind(message);
  message.edit = async payload => wrapMessage(
    await originalEdit(decoratePayload(payload, guild)), guild
  );
  wrappedMessages.add(message);
  return message;
}

function wrapChannel(channel, guild) {
  if (!channel) return channel;
  if (typeof channel.send === 'function' && !wrappedChannels.has(channel)) {
    const originalSend = channel.send.bind(channel);
    channel.send = async payload => wrapMessage(
      await originalSend(decoratePayload(payload, guild)), guild
    );
    wrappedChannels.add(channel);
  }

  const manager = channel.messages;
  if (manager && typeof manager.fetch === 'function' && !wrappedMessageManagers.has(manager)) {
    const originalFetch = manager.fetch.bind(manager);
    manager.fetch = async (...args) => {
      const result = await originalFetch(...args);
      if (result && typeof result.values === 'function' && !result.edit) {
        for (const message of result.values()) wrapMessage(message, guild);
      } else {
        wrapMessage(result, guild);
      }
      return result;
    };
    wrappedMessageManagers.add(manager);
  }
  return channel;
}

function installGuildBranding(guild) {
  if (!guild) return;
  for (const channel of guild.channels?.cache?.values?.() || []) wrapChannel(channel, guild);

  // Cover channels fetched by modules after startup, including log and panel channels.
  const manager = guild.channels;
  if (manager && typeof manager.fetch === 'function' && !manager.__neroBrandingFetch) {
    const originalFetch = manager.fetch.bind(manager);
    manager.fetch = async (...args) => {
      const result = await originalFetch(...args);
      if (result && typeof result.values === 'function' && !result.send) {
        for (const channel of result.values()) wrapChannel(channel, guild);
      } else {
        wrapChannel(result, guild);
      }
      return result;
    };
    Object.defineProperty(manager, '__neroBrandingFetch', { value: true, configurable: false });
  }
}

function installClientBranding(client) {
  const manager = client?.channels;
  if (!manager || typeof manager.fetch !== 'function' || manager.__neroBrandingFetch) return;
  const originalFetch = manager.fetch.bind(manager);
  manager.fetch = async (...args) => {
    const channel = await originalFetch(...args);
    if (channel?.guild) wrapChannel(channel, channel.guild);
    return channel;
  };
  Object.defineProperty(manager, '__neroBrandingFetch', { value: true, configurable: false });
}

function installInteractionBranding(interaction) {
  const guild = interaction?.guild;
  if (!guild) return;
  installGuildBranding(guild);

  for (const method of ['reply', 'followUp', 'editReply', 'update']) {
    if (typeof interaction[method] !== 'function') continue;
    const original = interaction[method].bind(interaction);
    interaction[method] = payload => {
      const privateMessage = Boolean(interaction.ephemeral) ||
        Boolean(interaction.message?.flags?.has?.(MessageFlags.Ephemeral));
      return original(privateMessage ? payload : decoratePayload(payload, guild));
    };
  }
}

module.exports = {
  serverIcon,
  decoratePayload,
  wrapChannel,
  installGuildBranding,
  installClientBranding,
  installInteractionBranding
};
