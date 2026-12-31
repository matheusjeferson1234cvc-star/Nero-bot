'use strict';
function readStoreConfig(env = process.env) {
  const enabled = env.NERO_STORE_ENABLED === 'true';
  const testMode = env.NERO_STORE_TEST_MODE !== 'false';
  const ownerId = env.NERO_STORE_OWNER_ID || '';
  if (enabled && !/^\d{17,20}$/.test(ownerId)) throw new Error('Invalid NERO_STORE_OWNER_ID');
  return Object.freeze({ enabled, testMode, ownerId, priceCents: 250, minDepositCents: 1000, testBalanceCents: 10000000000, templates: Object.freeze(['fac-coop','familia','pm','pc','bope','prf','hospital','comunidade']) });
}
module.exports = { readStoreConfig };
