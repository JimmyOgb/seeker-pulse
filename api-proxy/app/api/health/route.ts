import { ATTRIBUTION, jsonOk } from '@/lib/http';

export async function GET() {
  return jsonOk({
    status: 'ok',
    service: 'seeker-pulse-api-proxy',
    attribution: ATTRIBUTION,
    timestamp: new Date().toISOString(),
  });
}
