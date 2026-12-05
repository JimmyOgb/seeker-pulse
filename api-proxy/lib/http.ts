import { NextResponse } from 'next/server';

export const ATTRIBUTION = 'Data by Coingecko API';

export const EDGE_CACHE_HEADERS: Record<string, string> = {
  'Cache-Control': 'public, s-maxage=30, stale-while-revalidate=60',
};

export function jsonOk<T>(data: T, cache = true): NextResponse {
  return NextResponse.json(data, {
    status: 200,
    headers: cache ? EDGE_CACHE_HEADERS : { 'Cache-Control': 'no-store' },
  });
}

export function jsonError(status: number, error: string, details?: unknown): NextResponse {
  return NextResponse.json(
    {
      error,
      ...(details !== undefined ? { details } : {}),
      attribution: ATTRIBUTION,
    },
    {
      status,
      headers: { 'Cache-Control': 'no-store' },
    },
  );
}
