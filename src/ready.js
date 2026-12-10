'use strict';

// Centraliza todos os callbacks de inicialização em um único listener clientReady.
const registrations = new WeakMap();

function register(client, callback) {
  if (!client || typeof callback !== 'function') {
    throw new TypeError('register(client, callback) exige um cliente e uma função.');
  }

  if (typeof client.isReady === 'function' && client.isReady()) {
    Promise.resolve().then(callback).catch(error => {
      console.error('[Inicialização]', error);
    });
    return;
  }

  let callbacks = registrations.get(client);
  if (!callbacks) {
    callbacks = [];
    registrations.set(client, callbacks);
    client.once('clientReady', () => {
      const pending = callbacks.splice(0);
      registrations.delete(client);
      for (const task of pending) {
        Promise.resolve().then(task).catch(error => {
          console.error('[Inicialização]', error);
        });
      }
    });
  }
  callbacks.push(callback);
}

module.exports = { register };
