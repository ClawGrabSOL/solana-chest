# Solana Chest 🗝️

Crack open the chest for free SOL on Solana mainnet.

- **0.001 SOL** per crack
- **10 min** cooldown per wallet + IP
- Captcha-gated
- Refill the chest at `3gqPgKMapxsh85ssnhfdcYEZHwhbtaeGoiE8V5KjeWfS`

## Deploy (Vercel)

1. Import this repo in Vercel
2. Set env vars:
   - `FAUCET_PRIVATE_KEY` — base58 secret key of the chest wallet (export from Phantom)
   - `SOLANA_RPC` *(optional)* — your RPC URL (Helius / QuickNode etc.) for reliability
3. Deploy. Done.

## Local

```bash
npm install
vercel dev
```

## Stack

- Static HTML / vanilla JS frontend
- `/api/claim` Vercel serverless function
- `@solana/web3.js` for the transfer
