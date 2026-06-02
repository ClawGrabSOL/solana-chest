// Returns the chest wallet's current SOL balance.
const { Connection, PublicKey, LAMPORTS_PER_SOL } = require('@solana/web3.js');

const CHEST_ADDRESS = '3gqPgKMapxsh85ssnhfdcYEZHwhbtaeGoiE8V5KjeWfS';

// Tiny in-memory cache so we don't hammer the RPC on every page load.
let cache = { ts: 0, balance: null };
const CACHE_MS = 30 * 1000;

module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');

  const now = Date.now();
  if (cache.balance !== null && now - cache.ts < CACHE_MS) {
    return res.status(200).json({ balance: cache.balance, cached: true });
  }

  try {
    const rpcUrl = process.env.SOLANA_RPC || 'https://api.mainnet-beta.solana.com';
    const connection = new Connection(rpcUrl, 'confirmed');
    const lamports = await connection.getBalance(new PublicKey(CHEST_ADDRESS));
    const balance = lamports / LAMPORTS_PER_SOL;
    cache = { ts: now, balance };
    return res.status(200).json({ balance });
  } catch (e) {
    return res.status(500).json({ error: 'Failed to fetch balance' });
  }
};
