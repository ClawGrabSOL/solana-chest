# Free Stock Faucet

Claim free fractional shares of **AAPL**, **NVDA**, or **MSFT** to your Solana or Ethereum wallet.

- Retro BTC-faucet style UI
- Captcha-gated, **10 min** cooldown per wallet + IP
- Pick ticker, drop Solana **or** ETH address
- Refill the faucet at `3gqPgKMapxsh85ssnhfdcYEZHwhbtaeGoiE8V5KjeWfS`

## Configuration

Set these in Vercel for live on-chain settlement. With none set, the faucet runs in demo mode (mock signatures) so the UI works end-to-end.

### Solana

- `FAUCET_PRIVATE_KEY` — base58 secret key of the faucet wallet
- `SOLANA_RPC` — (optional) Helius/QuickNode URL
- `AAPL_MINT_SOL`, `NVDA_MINT_SOL`, `MSFT_MINT_SOL` — SPL mint addresses

### Ethereum

- `ETH_PRIVATE_KEY` — 0x-prefixed hex private key of the faucet wallet
- `ETH_RPC` — Alchemy/Infura RPC URL
- `AAPL_TOKEN_ETH`, `NVDA_TOKEN_ETH`, `MSFT_TOKEN_ETH` — ERC-20 contract addresses

When mints/contracts are configured the API returns a `503` until the SPL/ERC-20 transfer code is wired (stubs documented in `api/claim.js`).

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
