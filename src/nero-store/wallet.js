'use strict';
const { readStoreConfig } = require('./config');
function createWalletService(supabase, config = readStoreConfig()) {
  async function getBalance(discordId) {
    if (!config.enabled) throw new Error('Store disabled');
    if (config.testMode && discordId !== config.ownerId) throw new Error('Test store restricted');
    const {data,error} = await supabase.from('nero_store_wallets').select('balance_cents').eq('discord_id',discordId).eq('test_mode',config.testMode).maybeSingle();
    if(error) throw error;
    return data ? Number(data.balance_cents) : 0;
  }
  return {getBalance};
}
module.exports = {createWalletService};
