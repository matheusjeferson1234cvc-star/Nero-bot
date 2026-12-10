'use strict';

// Faz no máximo uma busca completa por servidor durante a vida do processo.
// O cache do discord.js continua sendo atualizado pelos eventos do Gateway.
const loaded = new WeakSet();
const pending = new WeakMap();
const failedAt = new WeakMap();
const RETRY_AFTER_MS = 30000;

async function all(guild) {
  if (!guild?.members) throw new TypeError('Servidor inválido para carregar membros.');
  if (loaded.has(guild)) return guild.members.cache;

  const cached = guild.members.cache;
  if (Number.isSafeInteger(guild.memberCount) && cached.size >= guild.memberCount) {
    loaded.add(guild);
    return cached;
  }

  const current = pending.get(guild);
  if (current) return current;

  const lastFailure = failedAt.get(guild) || 0;
  if (Date.now() - lastFailure < RETRY_AFTER_MS) {
    throw new Error('A lista de membros falhou recentemente; aguarde antes de tentar novamente.');
  }

  const request = guild.members.fetch()
    .then(() => {
      loaded.add(guild);
      failedAt.delete(guild);
      return guild.members.cache;
    })
    .catch(error => {
      failedAt.set(guild, Date.now());
      throw error;
    })
    .finally(() => pending.delete(guild));

  pending.set(guild, request);
  return request;
}

async function one(guild, userId) {
  return guild.members.cache.get(String(userId)) || guild.members.fetch(String(userId));
}

module.exports = { all, one };
