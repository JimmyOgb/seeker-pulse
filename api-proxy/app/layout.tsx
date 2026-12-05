import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'SeekerPulse API Proxy',
  description: 'Secure server-side proxy for CoinGecko Pro/Onchain & Jupiter Swap APIs',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
