import { NextRequest } from 'next/server';
import { cgFetch, CoinGeckoHttpError } from '@/lib/coingecko';
import { ATTRIBUTION, jsonError, jsonOk } from '@/lib/http';
import { isValidSolanaPubkey } from '@/lib/solana';

type AlertMetric = 'price_usd' | 'liquidity_usd' | 'top10_holder_pct';
type AlertDirection = 'above' | 'below';

interface AlertRuleInput {
  id?: string;
  mint: string;
  metric: AlertMetric;
  threshold: number;
  direction: AlertDirection;
}

const VALID_METRICS = new Set<AlertMetric>([
  'price_usd',
  'liquidity_usd',
  'top10_holder_pct',
]);
const VALID_DIRECTIONS = new Set<AlertDirection>(['above', 'below']);

function toNum(v: unknown): number {
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : 0;
}

export async function POST(req: NextRequest) {
  let body: { rules?: AlertRuleInput[] };
  try {
    body = (await req.json()) as { rules?: AlertRuleInput[] };
  } catch {
    return jsonError(400, 'Invalid JSON body');
  }

  const rules = body?.rules;
  if (!Array.isArray(rules) || rules.length === 0) {
    return jsonError(400, 'Body must include a non-empty "rules" array');
  }

  if (rules.length > 25) {
    return jsonError(400, 'Maximum 25 alert rules per request');
  }

  for (const rule of rules) {
    if (!rule || !isValidSolanaPubkey(rule.mint)) {
      return jsonError(400, `Invalid Solana mint in rule: ${rule?.mint ?? 'missing'}`);
    }
    if (!VALID_METRICS.has(rule.metric)) {
      return jsonError(400, `Invalid metric: ${String(rule.metric)}`);
    }
    if (!VALID_DIRECTIONS.has(rule.direction)) {
      return jsonError(400, `Invalid direction: ${String(rule.direction)}`);
    }
    if (typeof rule.threshold !== 'number' || !Number.isFinite(rule.threshold)) {
      return jsonError(400, `Invalid numeric threshold for mint ${rule.mint}`);
    }
  }

  try {
    const uniqueMints = Array.from(new Set(rules.map((r) => r.mint)));
    const needsHolders = rules.some((r) => r.metric === 'top10_holder_pct');

    // Fetch multi-token onchain data (price + total_reserve_in_usd) in 1 call
    const tokensRes = await cgFetch<{
      data?: Array<{
        attributes?: {
          address?: string;
          symbol?: string;
          name?: string;
          price_usd?: string | null;
          total_reserve_in_usd?: string | null;
        };
      }>;
    }>(`/onchain/networks/solana/tokens/multi/${uniqueMints.join(',')}`);

    const tokenMap = new Map<
      string,
      { symbol: string; name: string; priceUsd: number; liquidityUsd: number }
    >();
    for (const item of tokensRes.data ?? []) {
      const attr = item.attributes;
      if (attr?.address) {
        tokenMap.set(attr.address, {
          symbol: attr.symbol ?? '???',
          name: attr.name ?? 'Unknown',
          priceUsd: toNum(attr.price_usd),
          liquidityUsd: toNum(attr.total_reserve_in_usd),
        });
      }
    }

    const holderPctMap = new Map<string, number>();
    if (needsHolders) {
      const holderMints = Array.from(
        new Set(rules.filter((r) => r.metric === 'top10_holder_pct').map((r) => r.mint)),
      );
      const holderResults = await Promise.allSettled(
        holderMints.map((mint) =>
          cgFetch<{
            data?: { attributes?: { holders?: Array<{ percentage: string }> } };
          }>(`/onchain/networks/solana/tokens/${mint}/top_holders?holders=10`),
        ),
      );
      holderMints.forEach((mint, idx) => {
        const res = holderResults[idx];
        if (res?.status === 'fulfilled') {
          const sum = (res.value.data?.attributes?.holders ?? [])
            .slice(0, 10)
            .reduce((acc, h) => acc + toNum(h.percentage), 0);
          holderPctMap.set(mint, sum);
        }
      });
    }

    const results = rules.map((rule) => {
      const token = tokenMap.get(rule.mint);
      let currentValue = 0;
      if (rule.metric === 'price_usd') {
        currentValue = token?.priceUsd ?? 0;
      } else if (rule.metric === 'liquidity_usd') {
        currentValue = token?.liquidityUsd ?? 0;
      } else {
        currentValue = holderPctMap.get(rule.mint) ?? 0;
      }

      const triggered =
        rule.direction === 'above'
          ? currentValue >= rule.threshold
          : currentValue <= rule.threshold;

      return {
        id: rule.id ?? null,
        mint: rule.mint,
        symbol: token?.symbol ?? '???',
        name: token?.name ?? 'Unknown',
        metric: rule.metric,
        direction: rule.direction,
        threshold: rule.threshold,
        currentValue,
        triggered,
      };
    });

    return jsonOk(
      {
        evaluatedAt: new Date().toISOString(),
        triggeredCount: results.filter((r) => r.triggered).length,
        triggered: results.filter((r) => r.triggered),
        results,
        attribution: ATTRIBUTION,
      },
      false,
    );
  } catch (err) {
    if (err instanceof CoinGeckoHttpError) {
      return jsonError(err.status === 404 ? 404 : 502, err.message);
    }
    return jsonError(500, err instanceof Error ? err.message : 'Internal server error');
  }
}
