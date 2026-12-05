import { NextRequest } from 'next/server';
import { cgFetch, CoinGeckoHttpError } from '@/lib/coingecko';
import { ATTRIBUTION, jsonError, jsonOk } from '@/lib/http';
import { getMintAuthorities, isValidSolanaPubkey } from '@/lib/solana';

type Verdict = 'SAFE' | 'CAUTION' | 'HIGH_RISK';

function toNum(v: unknown): number {
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
  if (typeof v === 'string') {
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
  }
  return 0;
}

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ mint: string }> },
) {
  const { mint } = await context.params;

  if (!isValidSolanaPubkey(mint)) {
    return jsonError(400, 'Invalid Solana token mint address');
  }

  try {
    const [tokenRes, infoRes, holdersRes, poolsRes, tradesRes, authRes] =
      await Promise.allSettled([
        cgFetch<{ data?: { attributes?: Record<string, unknown> } }>(
          `/onchain/networks/solana/tokens/${mint}`,
        ),
        cgFetch<{ data?: { attributes?: Record<string, unknown> } }>(
          `/onchain/networks/solana/tokens/${mint}/info`,
        ),
        cgFetch<{
          data?: {
            attributes?: {
              last_updated_at?: string;
              holders?: Array<{
                rank: number;
                address: string;
                label: string | null;
                amount: string;
                percentage: string;
                value: string;
              }>;
            };
          };
        }>(`/onchain/networks/solana/tokens/${mint}/top_holders?holders=10`),
        cgFetch<{
          data?: Array<{
            id: string;
            attributes?: Record<string, unknown>;
            relationships?: { dex?: { data?: { id?: string } } };
          }>;
        }>(`/onchain/networks/solana/tokens/${mint}/pools?page=1`),
        cgFetch<{
          data?: Array<{
            id: string;
            attributes?: Record<string, unknown>;
          }>;
        }>(`/onchain/networks/solana/tokens/${mint}/trades`),
        getMintAuthorities(mint),
      ]);

    if (tokenRes.status === 'rejected') {
      if (
        tokenRes.reason instanceof CoinGeckoHttpError &&
        tokenRes.reason.status === 404
      ) {
        return jsonError(404, 'Token not found on Solana');
      }
      throw tokenRes.reason;
    }

    const tokenAttr = tokenRes.value.data?.attributes ?? {};
    const infoAttr =
      infoRes.status === 'fulfilled' ? (infoRes.value.data?.attributes ?? {}) : {};
    const holdersList =
      holdersRes.status === 'fulfilled'
        ? (holdersRes.value.data?.attributes?.holders ?? [])
        : [];
    const poolsList = poolsRes.status === 'fulfilled' ? (poolsRes.value.data ?? []) : [];
    const tradesList =
      tradesRes.status === 'fulfilled' ? (tradesRes.value.data ?? []) : [];
    const authorities =
      authRes.status === 'fulfilled'
        ? authRes.value
        : {
            mintAuthority: null,
            freezeAuthority: null,
            decimals: null,
            supply: null,
            rpcChecked: false,
          };

    const priceUsd = toNum(tokenAttr.price_usd);
    const fdvUsd = toNum(tokenAttr.fdv_usd);
    const marketCapUsd = toNum(tokenAttr.market_cap_usd);
    const totalReserveUsd = toNum(tokenAttr.total_reserve_in_usd);
    const volume24hUsd = toNum(
      (tokenAttr.volume_usd as Record<string, unknown> | undefined)?.h24,
    );

    const topPools = poolsList.slice(0, 5).map((p) => {
      const attr = p.attributes ?? {};
      return {
        address: String(attr.address ?? ''),
        name: String(attr.name ?? ''),
        dex: p.relationships?.dex?.data?.id ?? 'unknown',
        reserveUsd: toNum(attr.reserve_in_usd),
        volume24hUsd: toNum(
          (attr.volume_usd as Record<string, unknown> | undefined)?.h24,
        ),
        priceChange24hPct: toNum(
          (attr.price_change_percentage as Record<string, unknown> | undefined)?.h24,
        ),
        poolCreatedAt: typeof attr.pool_created_at === 'string' ? attr.pool_created_at : null,
      };
    });

    const primaryPool = topPools[0] ?? null;
    const poolAgeDays = primaryPool?.poolCreatedAt
      ? Math.max(
          0,
          (Date.now() - Date.parse(primaryPool.poolCreatedAt)) / (1000 * 60 * 60 * 24),
        )
      : null;

    // Top-10 holder concentration
    const infoHoldersDist = (
      infoAttr.holders as { distribution_percentage?: Record<string, number | string> } | undefined
    )?.distribution_percentage;
    const top10FromList = holdersList
      .slice(0, 10)
      .reduce((sum, h) => sum + toNum(h.percentage), 0);
    const top10ConcentrationPct =
      top10FromList > 0
        ? top10FromList
        : toNum(infoHoldersDist?.top_10);

    // Recent buy/sell pressure
    let buys = 0;
    let sells = 0;
    let buyVolumeUsd = 0;
    let sellVolumeUsd = 0;
    const recentTrades = tradesList.slice(0, 15).map((t) => {
      const attr = t.attributes ?? {};
      const kind = String(attr.kind ?? 'unknown');
      const vol = toNum(attr.volume_in_usd);
      if (kind === 'buy') {
        buys += 1;
        buyVolumeUsd += vol;
      } else if (kind === 'sell') {
        sells += 1;
        sellVolumeUsd += vol;
      }
      return {
        id: t.id,
        kind,
        volumeUsd: vol,
        priceFromInUsd: toNum(attr.price_from_in_usd),
        priceToInUsd: toNum(attr.price_to_in_usd),
        blockTimestamp: attr.block_timestamp ?? null,
        txHash: attr.tx_hash ?? null,
        poolDex: attr.pool_dex ?? null,
      };
    });

    // Compute plain-language safety verdict
    let riskPoints = 0;
    const reasons: string[] = [];

    if (authorities.rpcChecked) {
      if (authorities.mintAuthority) {
        riskPoints += 3;
        reasons.push('Mint authority is active — creator can mint additional supply.');
      }
      if (authorities.freezeAuthority) {
        riskPoints += 3;
        reasons.push('Freeze authority is active — token accounts can be frozen.');
      }
      if (!authorities.mintAuthority && !authorities.freezeAuthority) {
        reasons.push('Mint and freeze authorities are revoked.');
      }
    } else {
      reasons.push('Solana RPC authority check unavailable; verify on-chain.');
    }

    const effectiveLiquidityUsd = totalReserveUsd || primaryPool?.reserveUsd || 0;
    if (effectiveLiquidityUsd < 10_000) {
      riskPoints += 3;
      reasons.push('Very low DEX liquidity (< $10,000) — high slippage risk.');
    } else if (effectiveLiquidityUsd < 100_000) {
      riskPoints += 1;
      reasons.push('Moderate DEX liquidity (< $100,000).');
    } else {
      reasons.push(
        `Healthy DEX liquidity ($${Math.round(effectiveLiquidityUsd).toLocaleString('en-US')}).`,
      );
    }

    if (poolAgeDays !== null) {
      if (poolAgeDays < 3) {
        riskPoints += 2;
        reasons.push(`Primary pool is very new (${poolAgeDays.toFixed(1)} days old).`);
      } else if (poolAgeDays < 14) {
        riskPoints += 1;
        reasons.push(`Primary pool is ${Math.floor(poolAgeDays)} days old.`);
      } else {
        reasons.push(`Established primary pool (${Math.floor(poolAgeDays)} days old).`);
      }
    }

    if (top10ConcentrationPct > 80) {
      riskPoints += 2;
      reasons.push(
        `High top-10 holder concentration (${top10ConcentrationPct.toFixed(1)}%).`,
      );
    } else if (top10ConcentrationPct > 55) {
      riskPoints += 1;
      reasons.push(
        `Top-10 holders control ${top10ConcentrationPct.toFixed(1)}% of supply (may include LP/treasury vaults).`,
      );
    } else if (top10ConcentrationPct > 0) {
      reasons.push(
        `Distributed top-10 holder concentration (${top10ConcentrationPct.toFixed(1)}%).`,
      );
    }

    const verdict: Verdict =
      riskPoints >= 4 ? 'HIGH_RISK' : riskPoints >= 2 ? 'CAUTION' : 'SAFE';

    return jsonOk({
      mint,
      name: String(infoAttr.name ?? tokenAttr.name ?? 'Unknown Token'),
      symbol: String(infoAttr.symbol ?? tokenAttr.symbol ?? '???'),
      decimals: authorities.decimals ?? toNum(tokenAttr.decimals),
      imageUrl: (infoAttr.image_url ?? tokenAttr.image_url ?? null) as string | null,
      coingeckoCoinId: (infoAttr.coingecko_coin_id ??
        tokenAttr.coingecko_coin_id ??
        null) as string | null,
      gtScore: infoAttr.gt_score ?? null,
      isHoneypot: (infoAttr.is_honeypot as boolean | undefined) ?? null,
      priceUsd,
      priceChange24hPct: primaryPool?.priceChange24hPct ?? 0,
      fdvUsd,
      marketCapUsd,
      totalLiquidityUsd: effectiveLiquidityUsd,
      volume24hUsd,
      poolAgeDays,
      top10ConcentrationPct,
      authorities,
      verdict,
      riskPoints,
      reasons,
      topHolders: holdersList.slice(0, 10).map((h) => ({
        rank: h.rank,
        address: h.address,
        label: h.label,
        percentage: toNum(h.percentage),
        valueUsd: toNum(h.value),
      })),
      topPools,
      tradePressure: {
        buys,
        sells,
        buyVolumeUsd,
        sellVolumeUsd,
      },
      recentTrades,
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
