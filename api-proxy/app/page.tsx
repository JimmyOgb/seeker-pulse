export default function HomePage() {
  return (
    <main style={{ fontFamily: 'system-ui, sans-serif', padding: 32 }}>
      <h1>SeekerPulse API Proxy</h1>
      <p>Status: Online. Endpoints: /api/health, /api/wallet/[address], /api/token/[mint], /api/alerts/check, /api/swap/order</p>
      <p style={{ opacity: 0.7 }}>Data by Coingecko API</p>
    </main>
  );
}
