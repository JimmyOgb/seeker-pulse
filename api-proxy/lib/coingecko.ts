const CG_BASE_URL = 'https://pro-api.coingecko.com/api/v3';

export class CoinGeckoHttpError extends Error {
  status: number;
  body: string;

  constructor(status: number, body: string) {
    super(`CoinGecko API error (${status})`);
    this.status = status;
    this.body = body;
  }
}

export async function cgFetch<T = unknown>(path: string): Promise<T> {
  const apiKey = process.env.COINGECKO_API_KEY;
  if (!apiKey) {
    throw new Error('COINGECKO_API_KEY is not configured on the server');
  }

  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const res = await fetch(`${CG_BASE_URL}${normalizedPath}`, {
    headers: {
      'x-cg-pro-api-key': apiKey,
      Accept: 'application/json',
    },
    next: { revalidate: 30 },
  });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new CoinGeckoHttpError(res.status, text);
  }

  return (await res.json()) as T;
}
