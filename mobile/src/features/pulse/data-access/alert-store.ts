import { createMMKV } from 'react-native-mmkv'
import { BONK_MINT, JUP_MINT, type AlertRule } from './api-client'

const storage = createMMKV({ id: 'seeker-pulse-alerts' })
const RULES_KEY = 'alert_rules_v1'
const WIDGET_SNAPSHOT_KEY = 'widget_snapshot_v1'

export interface WidgetSnapshot {
  address: string
  totalValueUsd: number
  portfolioChange24hPct: number
  topMoverSymbol: string | null
  topMoverChangePct: number | null
  sgtVerified: boolean
  updatedAt: string
}

const DEFAULT_RULES: AlertRule[] = [
  {
    id: 'default-jup-price',
    mint: JUP_MINT,
    symbol: 'JUP',
    metric: 'price_usd',
    direction: 'above',
    threshold: 0.15,
    createdAt: new Date().toISOString(),
  },
  {
    id: 'default-bonk-liq',
    mint: BONK_MINT,
    symbol: 'BONK',
    metric: 'liquidity_usd',
    direction: 'below',
    threshold: 100000,
    createdAt: new Date().toISOString(),
  },
]

export function loadAlertRules(): AlertRule[] {
  const raw = storage.getString(RULES_KEY)
  if (!raw) {
    storage.set(RULES_KEY, JSON.stringify(DEFAULT_RULES))
    return DEFAULT_RULES
  }
  try {
    const parsed = JSON.parse(raw) as AlertRule[]
    return Array.isArray(parsed) ? parsed : DEFAULT_RULES
  } catch {
    return DEFAULT_RULES
  }
}

export function saveAlertRules(rules: AlertRule[]): void {
  storage.set(RULES_KEY, JSON.stringify(rules))
}

export function saveWidgetSnapshot(snapshot: WidgetSnapshot): void {
  storage.set(WIDGET_SNAPSHOT_KEY, JSON.stringify(snapshot))
}

export function loadWidgetSnapshot(): WidgetSnapshot | null {
  const raw = storage.getString(WIDGET_SNAPSHOT_KEY)
  if (!raw) return null
  try {
    return JSON.parse(raw) as WidgetSnapshot
  } catch {
    return null
  }
}
