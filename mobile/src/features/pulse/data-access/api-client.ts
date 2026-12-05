export const API_BASE_URL = (
  process.env.EXPO_PUBLIC_API_BASE_URL || 'https://seeker-pulse-api-proxy.vercel.app'
).replace(/\/+$/, '')

export const SOL_MINT = 'So11111111111111111111111111111111111111112'
export const SKR_MINT = 'SKRbvo6Gf7GondiT3BbTfuRDPqLWei4j2Qy2NPGZhW3'
export const USDC_MINT = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'
export const JUP_MINT = 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN'
export const BONK_MINT = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263'

export function sanitizeSolanaError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err ?? 'Unknown error')
  if (
    raw.includes('429') ||
    raw.toLowerCase().includes('rate') ||
    raw.toLowerCase().includes('too many requests') ||
    raw.toLowerCase().includes('faucet') ||
    raw.includes('SolanaError') ||
    raw.includes('@solana/errors')
  ) {
    return 'Devnet faucet rate-limited on this IP.'
  }
  const clean = raw.replace(/https?:\/\/\S+/g, '').replace(/npx\s+@solana\/errors[^\n]*/gi, '').trim()
  return clean.slice(0, 140) || 'Action could not be completed. Please try again.'
}

export interface WalletHolding {
  mint: string
  lookupMint: string
  tokenType: string
  name: string
  symbol: string
  decimals: number
  imageUrl: string | null
  coingeckoCoinId: string | null
  balance: number
  priceUsd: number
  valueUsd: number
  change24hPct: number
  sparkline24h: number[]
}

export interface WatchlistToken {
  mint: string
  symbol: string
  name: string
  priceUsd: number
  change24hPct: number
  sparkline24h: number[]
}

export interface WalletPulseResponse {
  address: string
  totalValueUsd: number
  totalHoldings: number
  portfolioChange24hPct: number
  topMover: {
    symbol: string
    name: string
    mint: string
    priceUsd: number
    change24hPct: number
  } | null
  pnl: {
    realizedUsd: number
    unrealizedUsd: number
    totalTokens: number
    tokenStats: unknown[]
  }
  holdings: WalletHolding[]
  popularWatchlist?: WatchlistToken[]
  recentTrades: Array<Record<string, unknown>>
  sgt: {
    verified: boolean
    status: 'verified' | 'unverified' | 'rpc_error'
    groupMint: string
    mints: string[]
  }
  attribution: string
  fetchedAt: string
}

export interface TokenXrayResponse {
  mint: string
  name: string
  symbol: string
  decimals: number
  imageUrl: string | null
  coingeckoCoinId: string | null
  gtScore: number | null
  isHoneypot: boolean | string | null
  priceUsd: number
  priceChange24hPct: number
  fdvUsd: number
  marketCapUsd: number
  totalLiquidityUsd: number
  volume24hUsd: number
  poolAgeDays: number | null
  top10ConcentrationPct: number
  authorities: {
    mintAuthority: string | null
    freezeAuthority: string | null
    decimals: number | null
    supply: string | null
    rpcChecked: boolean
  }
  verdict: 'SAFE' | 'CAUTION' | 'HIGH_RISK'
  riskPoints: number
  reasons: string[]
  topHolders: Array<{
    rank: number
    address: string
    label: string | null
    percentage: number
    valueUsd: number
  }>
  topPools: Array<{
    address: string
    name: string
    dex: string
    reserveUsd: number
    volume24hUsd: number
    priceChange24hPct: number
    poolCreatedAt: string | null
  }>
  tradePressure: {
    buys: number
    sells: number
    buyVolumeUsd: number
    sellVolumeUsd: number
  }
  recentTrades: Array<{
    id: string
    kind: string
    volumeUsd: number
    priceFromInUsd: number
    priceToInUsd: number
    blockTimestamp: string | null
    txHash: string | null
    poolDex: string | null
  }>
  attribution: string
  fetchedAt: string
}

export type AlertMetric = 'price_usd' | 'liquidity_usd' | 'top10_holder_pct'
export type AlertDirection = 'above' | 'below'

export interface AlertRule {
  id: string
  mint: string
  symbol: string
  metric: AlertMetric
  direction: AlertDirection
  threshold: number
  createdAt: string
}

export interface AlertEvaluationResult {
  id: string | null
  mint: string
  symbol: string
  name: string
  metric: AlertMetric
  direction: AlertDirection
  threshold: number
  currentValue: number
  triggered: boolean
}

export interface AlertCheckResponse {
  evaluatedAt: string
  triggeredCount: number
  triggered: AlertEvaluationResult[]
  results: AlertEvaluationResult[]
  attribution: string
}

export interface SwapOrderResponse {
  inputMint: string
  outputMint: string
  inAmount: string
  outAmount: string
  priceImpactPct: string
  slippageBps: number
  swapTransaction: string
  lastValidBlockHeight: number
  prioritizationFeeLamports: number | null
  fetchedAt: string
}

async function parseJsonOrThrow<T>(res: Response): Promise<T> {
  const data = (await res.json().catch(() => ({}))) as { error?: string } & T
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`)
  }
  return data
}

export async function fetchWalletPulse(address: string): Promise<WalletPulseResponse> {
  const res = await fetch(`${API_BASE_URL}/api/wallet/${encodeURIComponent(address)}`)
  return parseJsonOrThrow<WalletPulseResponse>(res)
}

export async function fetchTokenXray(mint: string): Promise<TokenXrayResponse> {
  const res = await fetch(`${API_BASE_URL}/api/token/${encodeURIComponent(mint)}`)
  return parseJsonOrThrow<TokenXrayResponse>(res)
}

export async function checkAlertRules(rules: AlertRule[]): Promise<AlertCheckResponse> {
  const res = await fetch(`${API_BASE_URL}/api/alerts/check`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      rules: rules.map((r) => ({
        id: r.id,
        mint: r.mint,
        metric: r.metric,
        direction: r.direction,
        threshold: r.threshold,
      })),
    }),
  })
  return parseJsonOrThrow<AlertCheckResponse>(res)
}

export async function buildJupiterSwapOrder(params: {
  inputMint: string
  outputMint: string
  amount: string
  userPublicKey: string
  slippageBps?: number
}): Promise<SwapOrderResponse> {
  const res = await fetch(`${API_BASE_URL}/api/swap/order`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  })
  return parseJsonOrThrow<SwapOrderResponse>(res)
}
