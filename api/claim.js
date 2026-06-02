// Free Stock Faucet - claim endpoint
// Env vars (set in Vercel):
//   FAUCET_PRIVATE_KEY  base58-encoded Solana secret key of the faucet wallet (Phantom: Export Private Key)
//   SOLANA_RPC          (optional) Solana RPC URL; defaults to public mainnet
//   ETH_PRIVATE_KEY     (optional) 0x-prefixed hex private key for the Ethereum faucet wallet
//   ETH_RPC             (optional) Ethereum RPC URL (Alchemy / Infura recommended)
//
//   AAPL_MINT_SOL / NVDA_MINT_SOL / MSFT_MINT_SOL   (optional) SPL mint addresses
//   AAPL_TOKEN_ETH / NVDA_TOKEN_ETH / MSFT_TOKEN_ETH (optional) ERC-20 contract addresses
//
// In demo mode (no private keys set), the endpoint returns a mock signature so the
// UI flow can be tested end-to-end without on-chain settlement.

const {
  Connection, Keypair, PublicKey, SystemProgram, Transaction,
  sendAndConfirmTransaction, LAMPORTS_PER_SOL
} = require('@solana/web3.js');
const bs58 = require('bs58');

// In-memory rate limit (per warm lambda)
const claims = {};
const COOLDOWN_MS = 10 * 60 * 1000;
const SUPPORTED = ['AAPL', 'NVDA', 'MSFT'];

// Demo dispense amount per claim (fractional share). Adjust per-ticker as you like.
const DISPENSE = { AAPL: 0.001, NVDA: 0.001, MSFT: 0.001 };

function loadSolanaKeypair() {
  const key = process.env.FAUCET_PRIVATE_KEY;
  if (!key) return null;
  if (key.trim().startsWith('[')) {
    return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(key)));
  }
  return Keypair.fromSecretKey(bs58.decode(key.trim()));
}

function isValidSol(v) {
  return typeof v === 'string' && v.length >= 32 && v.length <= 44 && /^[1-9A-HJ-NP-Za-km-z]+$/.test(v);
}
function isValidEth(v) {
  return typeof v === 'string' && /^0x[a-fA-F0-9]{40}$/.test(v);
}

function mockSig(prefix) {
  const chars = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
  let s = '';
  const len = prefix === 'eth' ? 64 : 88;
  for (let i = 0; i < len; i++) s += chars[Math.floor(Math.random() * chars.length)];
  return prefix === 'eth' ? '0x' + s.slice(0, 64) : s;
}

module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const { stock, walletSol, walletEth, captcha, captchaAnswer } = req.body || {};

  if (!stock || !SUPPORTED.includes(stock)) {
    return res.status(400).json({ error: 'Invalid stock - pick AAPL, NVDA, or MSFT' });
  }
  if (!walletSol && !walletEth) {
    return res.status(400).json({ error: 'Provide a Solana or Ethereum wallet address' });
  }
  if (walletSol && !isValidSol(walletSol)) {
    return res.status(400).json({ error: 'Invalid Solana address' });
  }
  if (walletEth && !isValidEth(walletEth)) {
    return res.status(400).json({ error: 'Invalid Ethereum address' });
  }
  if (typeof captcha !== 'number' || captcha !== captchaAnswer) {
    return res.status(400).json({ error: 'Wrong captcha answer' });
  }

  // Rate limit by chosen wallet + IP
  const now = Date.now();
  const ip = (req.headers['x-forwarded-for'] || '').toString().split(',')[0].trim() || 'unknown';
  const targetWallet = walletSol || walletEth;
  const walletKey = 'w:' + targetWallet;
  const ipKey = 'i:' + ip;

  if (claims[walletKey] && now - claims[walletKey] < COOLDOWN_MS) {
    const m = Math.ceil((COOLDOWN_MS - (now - claims[walletKey])) / 60000);
    return res.status(429).json({ error: 'Wallet on cooldown - ' + m + ' min remaining' });
  }
  if (claims[ipKey] && now - claims[ipKey] < COOLDOWN_MS) {
    const m = Math.ceil((COOLDOWN_MS - (now - claims[ipKey])) / 60000);
    return res.status(429).json({ error: 'Too many claims - ' + m + ' min remaining' });
  }

  // Choose chain: prefer Solana when both addresses provided.
  const chain = walletSol ? 'solana' : 'ethereum';
  const amount = DISPENSE[stock];

  try {
    let signature = null;
    let explorerUrl = null;

    if (chain === 'solana') {
      const payer = loadSolanaKeypair();
      const mintAddr = process.env[stock + '_MINT_SOL'];

      if (!payer || !mintAddr) {
        // DEMO MODE: faucet not fully wired - return mock signature so the UI works.
        signature = mockSig('sol');
        explorerUrl = 'https://solscan.io/tx/' + signature;
      } else {
        // TODO: real SPL token transfer of `mintAddr` to `walletSol`.
        // Left as a stub so the deploy doesn't break before tokens are configured.
        // See @solana/spl-token: getOrCreateAssociatedTokenAccount + transfer.
        return res.status(503).json({
          error: 'Solana ' + stock + ' transfer not configured yet. Set ' + stock + '_MINT_SOL and wire spl-token transfer in api/claim.js.'
        });
      }
    } else {
      const ethKey = process.env.ETH_PRIVATE_KEY;
      const tokenAddr = process.env[stock + '_TOKEN_ETH'];

      if (!ethKey || !tokenAddr) {
        signature = mockSig('eth');
        explorerUrl = 'https://etherscan.io/tx/' + signature;
      } else {
        return res.status(503).json({
          error: 'Ethereum ' + stock + ' transfer not configured yet. Set ' + stock + '_TOKEN_ETH and wire ERC-20 transfer in api/claim.js.'
        });
      }
    }

    claims[walletKey] = now;
    claims[ipKey] = now;

    return res.status(200).json({
      success: true,
      stock,
      amount,
      chain,
      wallet: targetWallet,
      signature,
      txHash: signature,
      explorerUrl
    });
  } catch (e) {
    console.error('Faucet error:', e);
    return res.status(500).json({ error: 'Faucet jammed: ' + (e.message || 'unknown error') });
  }
};
