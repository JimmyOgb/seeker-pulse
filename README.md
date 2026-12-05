# SeekerPulse

**Native Solana Mobile companion for live portfolio tracking, push alerts with 1-tap Jupiter swaps, and instant QR token security X-Ray.**

- **Hackathon Track:** Long Tail: Seeker Mobile Apps with Coingecko Data
- **Live Vercel API Proxy:** https://seeker-pulse-api-proxy.vercel.app
- **Android APK Releases:** https://github.com/JimmyOgb/seeker-pulse/releases
- **Attribution:** Data by Coingecko API

---

## The Problem & Why Native Mobile

Solana traders on mobile jump between fragmented portfolio trackers, browser DEXs, and Telegram bots just to check PnL, react to price/liquidity drops, or verify a token mint before buying.

**SeekerPulse** unifies three daily phone-native workflows into a single native Android app scaffolded with `npx solana-mobile@latest create` (`expo-kit-wallet`):
1. **Home-Screen Portfolio Widget (`Pulse` Tab + Native Android Widget):** Live portfolio valuation, 24h movers, realized/unrealized PnL, 24h OHLCV sparklines, and a native `react-native-android-widget` pinned to the Android home screen.
2. **Price & Liquidity Push Alerts (`Alerts` Tab):** Threshold alerts on price, liquidity depth, or top-10 holder concentration (`expo-notifications`), opening a pre-filled **1-Tap Jupiter Swap** signed via Mobile Wallet Adapter (MWA).
3. **Scan Before You Buy (`Scan` Tab):** Camera QR token X-Ray (`expo-camera` + `expo-haptics`) returning liquidity depth, pool age, mint/freeze authority status, top-10 concentration, buy/sell pressure, a plain-language `SAFE` / `CAUTION` / `HIGH_RISK` verdict, and 1-tap MWA buy.

---

## Architecture & Zero-Key Security Model

```text
+-----------------------------------+       HTTPS        +--------------------------------------+
|  Native Android APK (mobile/)     | -----------------> |  Vercel Edge Proxy (api-proxy/)      |
|  - Expo SDK 58 + React Native     |                    |  - Next.js App Router                |
|  - @wallet-ui/react-native-kit    | <----------------- |  - Server-side COINGECKO_API_KEY     |
|  - @solana/kit + MWA              |   Edge Cached      |  - Server-side JUPITER_API_KEY       |
|  - react-native-android-widget    |   JSON Responses   |  - Pubkey validation (400 / 404)     |
+-----------------------------------+                    +--------------------------------------+
                                                              |              |             |
                                                              v              v             v
                                                        CoinGecko Pro   Jupiter Swap   Solana RPC
                                                        & Onchain API     V1/Swap     (SGT & Mint)
```

- **Zero API keys ship in the Android APK.** `mobile/` only knows `EXPO_PUBLIC_API_BASE_URL` (`https://seeker-pulse-api-proxy.vercel.app`).
- All `COINGECKO_API_KEY` and `JUPITER_API_KEY` credentials live strictly in server-side Vercel environment variables (`process.env.*`).
- Zero mocked prices or fake PnL: all market, holder, pool, trade, and swap quote data comes live from CoinGecko Pro/Onchain API, Jupiter Swap API, and Solana RPC.

---

## CoinGecko API Integration

| Proxy Route | CoinGecko Endpoints Used | Mobile Feature Powered |
|---|---|---|
| `GET /api/health` | Service health + attribution | Connectivity & attribution check |
| `GET /api/wallet/[address]` | `/onchain/wallets/{address}/balances`<br>`/onchain/wallets/{address}/pnl`<br>`/onchain/networks/solana/wallets/{address}/trades`<br>`/onchain/simple/networks/solana/token_price/{addresses}`<br>`/onchain/networks/solana/tokens/{mint}/ohlcv/hour` | **Pulse Tab & Android Widget:** Total valuation, 24h change, realized/unrealized PnL, top mover, 24h sparklines, and live `SOL` / `SKR` / `JUP` / `BONK` watchlist |
| `GET /api/token/[mint]` | `/onchain/networks/solana/tokens/{mint}`<br>`/onchain/networks/solana/tokens/{mint}/info`<br>`/onchain/networks/solana/tokens/{mint}/top_holders`<br>`/onchain/networks/solana/tokens/{mint}/pools`<br>`/onchain/networks/solana/tokens/{mint}/trades` | **Scan Tab (Token X-Ray):** Price, liquidity depth, pool age, top-10 concentration, buy/sell pressure, and `SAFE` / `CAUTION` / `HIGH_RISK` verdict |
| `POST /api/alerts/check` | `/onchain/networks/solana/tokens/multi/{mints}`<br>`/onchain/networks/solana/tokens/{mint}/top_holders` | **Alerts Tab:** Live threshold evaluation for `price_usd`, `liquidity_usd`, and `top10_holder_pct` |
| `POST /api/swap/order` | *(Jupiter Swap API)* `/swap/v1/quote` + `/swap/v1/swap` | **1-Tap Swap Modal:** Unsigned base64 transaction for MWA `signAndSendTransaction` |

---

## Solana Mobile & Seeker-Native Features

- **Mobile Wallet Adapter / Seeker Connect:** Built on `@wallet-ui/react-native-kit` and `@solana/kit` with a **Devnet / Mainnet** toggle (defaulting to Devnet for easy testing) and a `0.5 SOL` Devnet faucet helper.
- **On-Chain Seeker Genesis Token (SGT) Verification:** Verifies Token-2022 SGT ownership against group mint `GT22s89nU4iWFkNXj1Bw6uYhJJWDRPpShHt4Bk8f99Te` using `@solana-mobile/skr-genesis-token`. Verified Seekers display a **Verified Seeker** badge and unlock **10 alert slots** (vs. 3 standard slots).
- **First-Class `SKR` Tracking:** Live `SKR` (`SKRbvo6Gf7GondiT3BbTfuRDPqLWei4j2Qy2NPGZhW3`) price, 24h change, and 24h OHLCV sparkline in the Pulse watchlist.
- **Native Android Home-Screen Widget:** `PulseWidget` via `react-native-android-widget` synced directly from live CoinGecko portfolio data.
- **Push Notifications & Haptic QR Scanning:** `expo-notifications` local alerts + `expo-camera` QR scanning with `expo-haptics` tactile feedback.

---

## Judge Quick-Test Guide (2-Minute Flow)

1. **Install APK & Wallet:** Download `SeekerPulse-v1.0.0.apk` from [GitHub Releases](https://github.com/JimmyOgb/seeker-pulse/releases) onto a Seeker, Android phone, or Android emulator.
   - **Solana Mobile Mock MWA Wallet (Fake Wallet):** https://github.com/solana-mobile/mock-mwa-wallet (ideal for emulator or Devnet testing without a real wallet; Phantom or Solflare also work on physical Android devices).
2. **Pulse Tab:**
   - Tap **Connect MWA** in the top bar (Devnet is active by default; toggle Devnet/Mainnet anytime).
   - View live CoinGecko portfolio valuation, 24h change, PnL, and the live **Popular on Solana** watchlist (`SOL`, `SKR`, `JUP`, `BONK`) with 24h sparklines.
   - Long-press your Android home screen → **Widgets** → add **SeekerPulse Portfolio**.
3. **Alerts Tab:**
   - Tap **"Test Alert Now (Notification → 1-Tap Swap)"** to evaluate live CoinGecko data, trigger an immediate native Android notification, and open the pre-filled **1-Tap Jupiter Swap** modal.
4. **Scan Tab:**
   - Tap **"Load Sample Token (JUP)"** (or scan any Solana token QR with the camera) to trigger haptic feedback and inspect live CoinGecko liquidity, pool age, top-10 holder concentration, mint/freeze authorities, and the **1-Tap Buy via MWA** button.

---

## Local Development & Deployment

### 1. API Proxy (`api-proxy/`)

```bash
cd seeker-pulse/api-proxy
cp .env.example .env.local
# Add COINGECKO_API_KEY and JUPITER_API_KEY to .env.local
npm install
npm run dev
```

Deploy to Vercel:

```bash
vercel --prod --yes
```

### 2. Mobile App (`mobile/`)

```bash
cd seeker-pulse/mobile
cp .env.example .env
# Set EXPO_PUBLIC_API_BASE_URL=https://seeker-pulse-api-proxy.vercel.app
npm install
npx tsc --noEmit
npx expo-doctor
```

Build signed Android APK via Expo EAS:

```bash
npx eas-cli login
npx eas-cli build --platform android --profile preview
```

---

## Attribution & License

- **Market & Onchain Data:** `Data by Coingecko API` (CoinGecko Pro & Onchain API).
- **License:** MIT
