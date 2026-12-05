import { NextRequest } from 'next/server';
import { jsonError, jsonOk } from '@/lib/http';
import { isValidSolanaPubkey } from '@/lib/solana';

const JUPITER_BASE_URL = 'https://api.jup.ag/swap/v1';

interface SwapOrderRequest {
  inputMint: string;
  outputMint: string;
  amount: string | number;
  userPublicKey: string;
  slippageBps?: number;
}

export async function POST(req: NextRequest) {
  const jupKey = process.env.JUPITER_API_KEY;
  if (!jupKey) {
    return jsonError(500, 'JUPITER_API_KEY is not configured on the server');
  }

  let body: SwapOrderRequest;
  try {
    body = (await req.json()) as SwapOrderRequest;
  } catch {
    return jsonError(400, 'Invalid JSON body');
  }

  const { inputMint, outputMint, amount, userPublicKey, slippageBps = 50 } = body ?? {};

  if (!isValidSolanaPubkey(inputMint)) {
    return jsonError(400, 'Invalid inputMint Solana pubkey');
  }
  if (!isValidSolanaPubkey(outputMint)) {
    return jsonError(400, 'Invalid outputMint Solana pubkey');
  }
  if (!isValidSolanaPubkey(userPublicKey)) {
    return jsonError(400, 'Invalid userPublicKey Solana pubkey');
  }

  const amountStr = String(amount ?? '').trim();
  if (!/^\d+$/.test(amountStr) || BigInt(amountStr) <= 0n) {
    return jsonError(400, 'amount must be a positive integer in base units');
  }

  const safeSlippage = Math.min(Math.max(Number(slippageBps) || 50, 1), 2500);

  try {
    const quoteUrl = `${JUPITER_BASE_URL}/quote?inputMint=${inputMint}&outputMint=${outputMint}&amount=${amountStr}&slippageBps=${safeSlippage}`;
    const quoteRes = await fetch(quoteUrl, {
      headers: { 'x-api-key': jupKey },
      cache: 'no-store',
    });

    if (!quoteRes.ok) {
      const errText = await quoteRes.text().catch(() => '');
      return jsonError(quoteRes.status === 400 ? 400 : 502, 'Jupiter quote failed', errText);
    }

    const quoteResponse = (await quoteRes.json()) as Record<string, unknown>;

    const swapRes = await fetch(`${JUPITER_BASE_URL}/swap`, {
      method: 'POST',
      headers: {
        'x-api-key': jupKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        quoteResponse,
        userPublicKey,
        wrapAndUnwrapSol: true,
        dynamicComputeUnitLimit: true,
        prioritizationFeeLamports: 'auto',
      }),
      cache: 'no-store',
    });

    if (!swapRes.ok) {
      const errText = await swapRes.text().catch(() => '');
      return jsonError(swapRes.status === 400 ? 400 : 502, 'Jupiter swap build failed', errText);
    }

    const swapData = (await swapRes.json()) as {
      swapTransaction: string;
      lastValidBlockHeight: number;
      prioritizationFeeLamports?: number;
    };

    return jsonOk(
      {
        inputMint,
        outputMint,
        inAmount: quoteResponse.inAmount,
        outAmount: quoteResponse.outAmount,
        priceImpactPct: quoteResponse.priceImpactPct,
        slippageBps: safeSlippage,
        swapTransaction: swapData.swapTransaction,
        lastValidBlockHeight: swapData.lastValidBlockHeight,
        prioritizationFeeLamports: swapData.prioritizationFeeLamports ?? null,
        fetchedAt: new Date().toISOString(),
      },
      false,
    );
  } catch (err) {
    return jsonError(
      502,
      err instanceof Error ? err.message : 'Failed to build Jupiter swap order',
    );
  }
}
