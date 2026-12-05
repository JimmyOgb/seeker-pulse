import React from 'react'
import { FlexWidget, TextWidget } from 'react-native-android-widget'
import type { WidgetSnapshot } from '../data-access/alert-store'

interface PulseWidgetProps {
  snapshot: WidgetSnapshot | null
}

export function PulseWidget({ snapshot }: PulseWidgetProps) {
  const totalUsd = snapshot
    ? `$${snapshot.totalValueUsd.toLocaleString('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })}`
    : 'Connect Wallet'

  const change24h = snapshot?.portfolioChange24hPct ?? 0
  const changeSign = change24h >= 0 ? '+' : ''
  const changeColor = change24h >= 0 ? '#14F195' : '#F87171'

  const topMoverText = snapshot?.topMoverSymbol
    ? `Top Mover: ${snapshot.topMoverSymbol} (${(snapshot.topMoverChangePct ?? 0) >= 0 ? '+' : ''}${(snapshot.topMoverChangePct ?? 0).toFixed(2)}%)`
    : 'Tap to open SeekerPulse'

  return (
    <FlexWidget
      clickAction="OPEN_APP"
      style={{
        height: 'match_parent',
        width: 'match_parent',
        justifyContent: 'space-between',
        backgroundColor: '#0B0F17',
        borderRadius: 16,
        padding: 14,
      }}
    >
      <FlexWidget
        style={{
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
          width: 'match_parent',
        }}
      >
        <TextWidget
          text="SeekerPulse"
          style={{
            fontSize: 13,
            fontWeight: '700',
            color: '#94A3B8',
          }}
        />
        <TextWidget
          text={snapshot?.sgtVerified ? 'Verified Seeker' : 'Solana'}
          style={{
            fontSize: 11,
            fontWeight: '700',
            color: snapshot?.sgtVerified ? '#14F195' : '#64748B',
          }}
        />
      </FlexWidget>

      <FlexWidget
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          width: 'match_parent',
        }}
      >
        <TextWidget
          text={totalUsd}
          style={{
            fontSize: 24,
            fontWeight: '700',
            color: '#F8FAFC',
          }}
        />
        {snapshot ? (
          <TextWidget
            text={`${changeSign}${change24h.toFixed(2)}% (24h)`}
            style={{
              fontSize: 13,
              fontWeight: '600',
              color: changeColor,
            }}
          />
        ) : null}
      </FlexWidget>

      <FlexWidget
        style={{
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
          width: 'match_parent',
        }}
      >
        <TextWidget
          text={topMoverText}
          style={{
            fontSize: 12,
            color: '#CBD5E1',
          }}
        />
        <TextWidget
          text="Data by Coingecko API"
          style={{
            fontSize: 10,
            color: '#64748B',
          }}
        />
      </FlexWidget>
    </FlexWidget>
  )
}
