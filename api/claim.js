// Solana Chest — claim endpoint
// Requires env vars on Vercel:
//   FAUCET_PRIVATE_KEY  base58-encoded secret key of the chest wallet (e.g. from Phantom export)
//   SOLANA_RPC          (optional) RPC url, defaults to public mainnet

const {
  Connection, Keypair, PublicKey, SystemProgram, Transaction, sendAndConfirmTransaction, LAMPORTS_PER_SOL
} = require('@solana/web3.js');
const bs58 = require('bs58');

// In-memory rate limit (per warm lambda)
const claims = {};
const COOLDOWN_MS = 10 * 60 * 1000;

function loadKeypair() {
  const key = process.env.FAUCET_PRIVATE_KEY;
  if (!key) throw new Error('FAUCET_PRIVATE_KEY not set');
  // Accept base58 or JSON array
  if (key.trim().startsWith('[')) {
    return Keypair.fromSecretKey(Uint8Array.from(JSON.parse(key)));
  }
  return Keypair.fromSecretKey(bs58.decode(key.trim()));
}

module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  const { wallet, amount, captcha, captchaAnswer } = req.body || {};

  if (!wallet || typeof wallet !== 'string' || wallet.length < 32 || wallet.length > 44) {
    return res.status(400).json({ error: 'Invalid wallet address' });
  }
  if (!/^[1-9A-HJ-NP-Za-km-z]+$/.test(wallet)) {
    return res.status(400).json({ error: 'Invalid wallet format' });
  }
  if (amount !== 0.001) {
    return res.status(400).json({ error: 'Invalid amount' });
  }
  if (typeof captcha !== 'number' || captcha !== captchaAnswer) {
    return res.status(400).json({ error: 'Wrong captcha answer' });
  }

  // Rate limit by wallet + IP
  const now = Date.now();
  const ip = (req.headers['x-forwarded-for'] || '').toString().split(',')[0].trim() || 'unknown';
  const walletKey = `w:${wallet}`;
  const ipKey = `i:${ip}`;

  if (claims[walletKey] && now - claims[walletKey] < COOLDOWN_MS) {
    const m = Math.ceil((COOLDOWN_MS - (now - claims[walletKey])) / 60000);
    return res.status(429).json({ error: `Wallet on cooldown — ${m} min remaining` });
  }
  if (claims[ipKey] && now - claims[ipKey] < COOLDOWN_MS) {
    const m = Math.ceil((COOLDOWN_MS - (now - claims[ipKey])) / 60000);
    return res.status(429).json({ error: `Too many claims — ${m} min remaining` });
  }

  try {
    const rpcUrl = process.env.SOLANA_RPC || 'https://api.mainnet-beta.solana.com';
    const connection = new Connection(rpcUrl, 'confirmed');
    const payer = loadKeypair();
    const toPubkey = new PublicKey(wallet);

    const tx = new Transaction().add(
      SystemProgram.transfer({
        fromPubkey: payer.publicKey,
        toPubkey,
        lamports: Math.round(amount * LAMPORTS_PER_SOL),
      })
    );

    const signature = await sendAndConfirmTransaction(connection, tx, [payer], {
      commitment: 'confirmed',
      maxRetries: 3,
    });

    claims[walletKey] = now;
    claims[ipKey] = now;

    return res.status(200).json({ success: true, amount, wallet, signature });
  } catch (e) {
    console.error('Chest error:', e);
    return res.status(500).json({ error: 'Chest jammed: ' + (e.message || 'unknown error') });
  }
};
