import { NextRequest } from 'next/server';
import { cgFetch, CoinGeckoHttpError } from '@/lib/coingecko';
import { ATTRIBUTION, jsonError, jsonOk } from '@/lib/http';
import { checkSgtOwnership, isValidSolanaPubkey, SOL_NATIVE_MINT } from '@/lib/solana';

interface CgBalanceItem {
  network: string;
  address: string;
  token_type: string;
  name: string;
  symbol: string;
  decimals: number;
  coingecko_coin_id?: string | null;
  image_url?: string | null;
  balance?: string | null;
  balance_raw?: string | null;
  price_usd?: string | null;
  value_usd?: string | null;
}

interface CgBalancesResponse {
  data?: {
    attributes?: {
      wallet_address?: string;
      total_value_usd?: string | number | null;
      total_holdings?: number;
      balances?: CgBalanceItem[];
    };
  };
}

interface CgPnlResponse {
  data?: {
    attributes?: {
      total_realized_pnl_usd?: number;
      total_unrealized_pnl_usd?: number;
      total_tokens?: number;
      token_stats?: unknown[];
    };
  };
}

interface CgTradesResponse {
  data?: Array<{
    id: string;
    attributes?: Record<string, unknown>;
  }>;
}

interface CgSimplePriceResponse {
  data?: {
    attributes?: {
      token_prices?: Record<string, string | null>;
      h24_price_change_percentage?: Record<string, string | null>;
    };
  };
}

interface CgOhlcvResponse {
  data?: {
    attributes?: {
      ohlcv_list?: Array<[number, number, number, number, number, number]>;
    };
  };
}

const POPULAR_WATCHLIST = [
  {
    mint: SOL_NATIVE_MINT,
    symbol: 'SOL',
    name: 'Solana',
  },
  {
    mint: 'SKRbvo6Gf7GondiT3BbTfuRDPqLWei4j2Qy2NPGZhW3',
    symbol: 'SKR',
    name: 'Seeker',
  },
  {
    mint: 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN',
    symbol: 'JUP',
    name: 'Jupiter',
  },
  {
    mint: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263',
    symbol: 'BONK',
    name: 'Bonk',
  },
] as const

function normalizeMintForPrice(mint: string): string {
  return mint === '11111111111111111111111111111111' ? SOL_NATIVE_MINT : mint;
}

function toNum(v: string | number | null | undefined): number {
  if (v === null || v === undefined) return 0;
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : 0;
}

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ address: string }> },
) {
  const { address: walletAddress } = await context.params;

  if (!isValidSolanaPubkey(walletAddress)) {
    return jsonError(400, 'Invalid Solana wallet address');
  }

  try {
    const [balancesRes, pnlRes, tradesRes, sgtRes] = await Promise.allSettled([
      cgFetch<CgBalancesResponse>(
        `/onchain/wallets/${walletAddress}/balances?networks=solana`,
      ),
      cgFetch<CgPnlResponse>(`/onchain/wallets/${walletAddress}/pnl?networks=solana`),
      cgFetch<CgTradesResponse>(
        `/onchain/networks/solana/wallets/${walletAddress}/trades`,
      ),
      checkSgtOwnership(walletAddress),
    ]);

    if (
      balancesRes.status === 'rejected' &&
      balancesRes.reason instanceof CoinGeckoHttpError &&
      balancesRes.reason.status === 404
    ) {
      return jsonError(404, 'Wallet not found on Solana');
    }

    const balancesAttr =
      balancesRes.status === 'fulfilled' ? balancesRes.value.data?.attributes : undefined;
    const rawBalances = balancesAttr?.balances ?? [];

    // Top 15 holdings by USD value
    const sortedBalances = [...rawBalances]
      .sort((a, b) => toNum(b.value_usd) - toNum(a.value_usd))
      .slice(0, 15);

    const priceMints = Array.from(
      new Set([
        ...sortedBalances.slice(0, 10).map((b) => normalizeMintForPrice(b.address)),
        ...POPULAR_WATCHLIST.map((w) => w.mint),
      ]),
    );

    let priceChanges: Record<string, string | null> = {};
    let livePrices: Record<string, string | null> = {};

    if (priceMints.length > 0) {
      try {
        const priceRes = await cgFetch<CgSimplePriceResponse>(
          `/onchain/simple/networks/solana/token_price/${priceMints.join(',')}?include_24hr_price_change=true`,
        );
        livePrices = priceRes.data?.attributes?.token_prices ?? {};
        priceChanges = priceRes.data?.attributes?.h24_price_change_percentage ?? {};
      } catch {
        // Non-fatal: keep balance-level prices if simple price fails
      }
    }

    // Fetch 24h OHLCV sparklines for top 5 holdings + popular watchlist
    const sparklineTargets = Array.from(
      new Set([
        ...sortedBalances.slice(0, 5).map((b) => normalizeMintForPrice(b.address)),
        ...POPULAR_WATCHLIST.map((w) => w.mint),
      ]),
    );
    const sparklineResults = await Promise.allSettled(
      sparklineTargets.map((mint) =>
        cgFetch<CgOhlcvResponse>(
          `/onchain/networks/solana/tokens/${mint}/ohlcv/hour?limit=24`,
        ),
      ),
    );

    const sparklinesByMint = new Map<string, number[]>();
    sparklineTargets.forEach((mint, idx) => {
      const res = sparklineResults[idx];
      if (res?.status === 'fulfilled') {
        const list = res.value.data?.attributes?.ohlcv_list ?? [];
        // CoinGecko returns newest-first; reverse to chronological close prices
        const closes = [...list].reverse().map((candle) => candle[4]);
        sparklinesByMint.set(mint, closes);
      }
    });

    const holdings = sortedBalances.map((b) => {
      const lookupMint = normalizeMintForPrice(b.address);
      const priceUsd = toNum(livePrices[lookupMint] ?? b.price_usd);
      const balance =
        b.balance !== null && b.balance !== undefined
          ? toNum(b.balance)
          : toNum(b.balance_raw) / 10 ** (b.decimals || 0);
      const valueUsd = toNum(b.value_usd) || balance * priceUsd;
      const change24hPct = toNum(priceChanges[lookupMint]);

      return {
        mint: b.address,
        lookupMint,
        tokenType: b.token_type,
        name: b.name,
        symbol: b.symbol,
        decimals: b.decimals,
        imageUrl: b.image_url ?? null,
        coingeckoCoinId: b.coingecko_coin_id ?? null,
        balance,
        priceUsd,
        valueUsd,
        change24hPct,
        sparkline24h: sparklinesByMint.get(lookupMint) ?? [],
      };
    });

    const popularWatchlist = POPULAR_WATCHLIST.map((item) => ({
      mint: item.mint,
      symbol: item.symbol,
      name: item.name,
      priceUsd: toNum(livePrices[item.mint]),
      change24hPct: toNum(priceChanges[item.mint]),
      sparkline24h: sparklinesByMint.get(item.mint) ?? [],
    }));

    const totalValueUsd =
      toNum(balancesAttr?.total_value_usd) ||
      holdings.reduce((acc, h) => acc + h.valueUsd, 0);

    // Weighted 24h portfolio change % across priced holdings
    let weightedChangeNumerator = 0;
    let weightedChangeDenominator = 0;
    for (const h of holdings) {
      if (h.valueUsd > 0 && Number.isFinite(h.change24hPct)) {
        weightedChangeNumerator += h.valueUsd * h.change24hPct;
        weightedChangeDenominator += h.valueUsd;
      }
    }
    const portfolioChange24hPct =
      weightedChangeDenominator > 0
        ? weightedChangeNumerator / weightedChangeDenominator
        : 0;

    const topMover =
      holdings.length > 0
        ? [...holdings].sort(
            (a, b) => Math.abs(b.change24hPct) - Math.abs(a.change24hPct),
          )[0]
        : null;

    const pnlAttr = pnlRes.status === 'fulfilled' ? pnlRes.value.data?.attributes : undefined;
    const recentTrades =
      tradesRes.status === 'fulfilled'
        ? (tradesRes.value.data ?? []).slice(0, 10).map((t) => ({
            id: t.id,
            ...t.attributes,
          }))
        : [];

    const sgt =
      sgtRes.status === 'fulfilled'
        ? sgtRes.value
        : {
            verified: false,
            status: 'rpc_error' as const,
            groupMint: 'GT22s89nU4iWFkNXj1Bw6uYhJJWDRPpShHt4Bk8f99Te',
            mints: [],
          };

    return jsonOk({
      address: walletAddress,
      totalValueUsd,
      totalHoldings: balancesAttr?.total_holdings ?? holdings.length,
      portfolioChange24hPct,
      topMover: topMover
        ? {
            symbol: topMover.symbol,
            name: topMover.name,
            mint: topMover.lookupMint,
            priceUsd: topMover.priceUsd,
            change24hPct: topMover.change24hPct,
          }
        : null,
      pnl: {
        realizedUsd: pnlAttr?.total_realized_pnl_usd ?? 0,
        unrealizedUsd: pnlAttr?.total_unrealized_pnl_usd ?? 0,
        totalTokens: pnlAttr?.total_tokens ?? 0,
        tokenStats: (pnlAttr?.token_stats ?? []).slice(0, 10),
      },
      holdings,
      popularWatchlist,
      recentTrades,
      sgt,
      attribution: ATTRIBUTION,
      fetchedAt: new Date().toISOString(),
    });
  } catch (err) {
    if (err instanceof CoinGeckoHttpError) {
      return jsonError(err.status === 404 ? 404 : 502, err.message);
    }
    return jsonError(500, err instanceof Error ? err.message : 'Internal server error');
  }
}
