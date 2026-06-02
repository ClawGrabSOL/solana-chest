// Free Stock Faucet - available balances per ticker.
// If on-chain mint env vars are set, queries the faucet wallet's SPL token
// balance for each ticker. Otherwise returns demo numbers so the sidebar
// renders something sensible.

const { Connection, PublicKey } = require('@solana/web3.js');

const FAUCET_ADDRESS = '3gqPgKMapxsh85ssnhfdcYEZHwhbtaeGoiE8V5KjeWfS';

let cache = { ts: 0, data: null };
const CACHE_MS = 30 * 1000;

async function readTokenBalance(connection, ownerPubkey, mintPubkey) {
  try {
    const accounts = await connection.getParsedTokenAccountsByOwner(ownerPubkey, { mint: mintPubkey });
    let total = 0;
    for (const a of accounts.value) {
      const ui = a.account.data?.parsed?.info?.tokenAmount?.uiAmount;
      if (typeof ui === 'number') total += ui;
    }
    return total;
  } catch {
    return null;
  }
}

module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');

  const now = Date.now();
  if (cache.data && now - cache.ts < CACHE_MS) {
    return res.status(200).json(cache.data);
  }

  // Demo defaults (used until SPL mints are configured).
  const demo = { aapl: '12.40', nvda: '8.75', msft: '15.20' };

  const aaplMint = process.env.AAPL_MINT_SOL;
  const nvdaMint = process.env.NVDA_MINT_SOL;
  const msftMint = process.env.MSFT_MINT_SOL;

  if (!aaplMint && !nvdaMint && !msftMint) {
    cache = { ts: now, data: demo };
    return res.status(200).json(demo);
  }

  try {
    const rpcUrl = process.env.SOLANA_RPC || 'https://api.mainnet-beta.solana.com';
    const connection = new Connection(rpcUrl, 'confirmed');
    const owner = new PublicKey(FAUCET_ADDRESS);

    const [aapl, nvda, msft] = await Promise.all([
      aaplMint ? readTokenBalance(connection, owner, new PublicKey(aaplMint)) : null,
      nvdaMint ? readTokenBalance(connection, owner, new PublicKey(nvdaMint)) : null,
      msftMint ? readTokenBalance(connection, owner, new PublicKey(msftMint)) : null,
    ]);

    const data = {
      aapl: aapl != null ? aapl.toFixed(2) : demo.aapl,
      nvda: nvda != null ? nvda.toFixed(2) : demo.nvda,
      msft: msft != null ? msft.toFixed(2) : demo.msft,
    };
    cache = { ts: now, data };
    return res.status(200).json(data);
  } catch (e) {
    return res.status(200).json(demo);
  }
};
