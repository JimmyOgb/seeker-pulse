import React, { useEffect, useState } from 'react'
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native'
import Ionicons from '@expo/vector-icons/Ionicons'
import { useMobileWallet } from '@wallet-ui/react-native-kit'
import * as Haptics from 'expo-haptics'
import * as Notifications from 'expo-notifications'
import { useHasSeekerGenesisToken } from '@/features/wallet/data-access/use-has-seeker-genesis-token'
import {
  type AlertDirection,
  type AlertEvaluationResult,
  type AlertMetric,
  type AlertRule,
  checkAlertRules,
  JUP_MINT,
  sanitizeSolanaError,
} from '../data-access/api-client'
import { loadAlertRules, saveAlertRules } from '../data-access/alert-store'
import { SwapOrderModal } from './swap-order-modal'

const TABULAR = { fontVariant: ['tabular-nums'] as ('tabular-nums')[] }

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
})

export function AlertsTab() {
  const { account } = useMobileWallet()
  const sgtQuery = useHasSeekerGenesisToken(
    account?.address ?? ('11111111111111111111111111111111' as never),
  )
  const isSgtVerified = account ? Boolean(sgtQuery.data) : false
  const maxSlots = isSgtVerified ? 10 : 3

  const [rules, setRules] = useState<AlertRule[]>(() => loadAlertRules())
  const [disabledIds, setDisabledIds] = useState<Record<string, boolean>>({})
  const [results, setResults] = useState<AlertEvaluationResult[]>([])
  const [checking, setChecking] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [statusBanner, setStatusBanner] = useState<string | null>(null)

  // New rule form
  const [mintInput, setMintInput] = useState(JUP_MINT)
  const [symbolInput, setSymbolInput] = useState('JUP')
  const [metric, setMetric] = useState<AlertMetric>('price_usd')
  const [direction, setDirection] = useState<AlertDirection>('above')
  const [thresholdInput, setThresholdInput] = useState('0.10')

  const [swapTarget, setSwapTarget] = useState<{ mint: string; symbol: string } | null>(null)

  useEffect(() => {
    async function setupNotifications() {
      if (Platform.OS === 'android') {
        await Notifications.setNotificationChannelAsync('seeker-pulse-alerts', {
          name: 'SeekerPulse Alerts',
          importance: Notifications.AndroidImportance.HIGH,
        })
      }
      await Notifications.requestPermissionsAsync()
    }
    void setupNotifications()

    const sub = Notifications.addNotificationResponseReceivedListener((response) => {
      const data = response.notification.request.content.data as {
        mint?: string
        symbol?: string
      }
      if (data?.mint) {
        setSwapTarget({
          mint: data.mint,
          symbol: data.symbol || 'TOKEN',
        })
      }
    })
    return () => sub.remove()
  }, [])

  async function evaluateAll(fireNotificationOnTrigger = false) {
    const activeRules = rules.filter((r) => !disabledIds[r.id])
    if (activeRules.length === 0) return
    setChecking(true)
    setError(null)
    try {
      const res = await checkAlertRules(activeRules)
      setResults(res.results)
      if (fireNotificationOnTrigger && res.triggered.length > 0) {
        const first = res.triggered[0]
        await Notifications.scheduleNotificationAsync({
          content: {
            title: `SeekerPulse Alert: ${first.symbol}`,
            body: `${first.metric} is ${first.currentValue.toFixed(4)} (${first.direction} ${first.threshold}). Tap for 1-Tap Jupiter Swap!`,
            data: { mint: first.mint, symbol: first.symbol },
          },
          trigger: null,
        })
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)
        setStatusBanner(
          `Alert triggered for ${first.symbol}. Tap the notification or use 1-Tap Swap below.`,
        )
      }
    } catch (e) {
      setError(sanitizeSolanaError(e))
    } finally {
      setChecking(false)
    }
  }

  async function handleTestAlertNow() {
    setError(null)
    setStatusBanner(null)
    setChecking(true)
    try {
      const targetRule = rules[0] ?? {
        id: 'test-jup',
        mint: JUP_MINT,
        symbol: 'JUP',
        metric: 'price_usd' as const,
        direction: 'above' as const,
        threshold: 0,
        createdAt: new Date().toISOString(),
      }
      const res = await checkAlertRules([targetRule])
      const evaluated = res.results[0]
      if (evaluated) {
        setResults((prev) => {
          const rest = prev.filter((r) => r.id !== evaluated.id)
          return [evaluated, ...rest]
        })
      }
      const symbol = evaluated?.symbol || targetRule.symbol
      const liveVal = evaluated?.currentValue ?? 0
      await Notifications.scheduleNotificationAsync({
        content: {
          title: `SeekerPulse Live Alert: ${symbol}`,
          body: `Live ${targetRule.metric}: $${liveVal.toFixed(4)}. Tap to open 1-Tap Jupiter Swap!`,
          data: { mint: targetRule.mint, symbol },
        },
        trigger: null,
      })
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
      setStatusBanner(
        `Notification dispatched for ${symbol} (live: ${liveVal.toFixed(4)}).`,
      )
      setSwapTarget({ mint: targetRule.mint, symbol })
    } catch (e) {
      setError(sanitizeSolanaError(e))
    } finally {
      setChecking(false)
    }
  }

  function handleAddRule() {
    if (rules.length >= maxSlots) {
      setError(
        `Alert slot limit (${maxSlots}) reached.${isSgtVerified ? '' : ' Verify Seeker SGT to unlock 10 slots.'}`,
      )
      return
    }
    const threshold = Number(thresholdInput)
    if (!Number.isFinite(threshold) || threshold < 0) {
      setError('Enter a valid non-negative threshold')
      return
    }
    const newRule: AlertRule = {
      id: `rule-${Date.now()}`,
      mint: mintInput.trim(),
      symbol: symbolInput.trim().toUpperCase() || 'TOKEN',
      metric,
      direction,
      threshold,
      createdAt: new Date().toISOString(),
    }
    const updated = [newRule, ...rules]
    setRules(updated)
    saveAlertRules(updated)
    setError(null)
  }

  function handleDeleteRule(id: string) {
    const updated = rules.filter((r) => r.id !== id)
    setRules(updated)
    saveAlertRules(updated)
  }

  function toggleRule(id: string) {
    setDisabledIds((prev) => ({ ...prev, [id]: !prev[id] }))
  }

  const activeCount = rules.filter((r) => !disabledIds[r.id]).length

  return (
    <View className="flex-1 bg-[#090C12]">
      <ScrollView
        className="flex-1 px-4 pt-12"
        contentContainerStyle={{ paddingBottom: 32 }}
      >
        {/* Segmented Header */}
        <View className="flex-row items-center justify-between mb-4">
          <View>
            <Text className="text-2xl font-bold text-[#F8FAFC]">Price &amp; Risk Alerts</Text>
            <View className="flex-row items-center gap-2 mt-1">
              <View className="bg-[#121722] border border-[#1E2638] px-2.5 py-0.5 rounded-full">
                <Text className="text-[#00F0FF] text-[11px] font-bold" style={TABULAR}>
                  {activeCount} / {maxSlots} {isSgtVerified ? 'Verified Seeker' : 'Slots'}
                </Text>
              </View>
            </View>
          </View>

          <Pressable
            onPress={() => void evaluateAll(true)}
            disabled={checking}
            className="bg-[#121722] border border-[#1E2638] px-3.5 py-2 rounded-full"
          >
            <Text className="text-[#00F0FF] font-bold text-xs">
              {checking ? 'Checking...' : 'Check Live'}
            </Text>
          </Pressable>
        </View>

        {/* Prominent Cyan Test Alert Pill CTA */}
        <Pressable
          onPress={() => void handleTestAlertNow()}
          disabled={checking}
          className="bg-[#00F0FF] rounded-full py-3.5 px-5 mb-4 flex-row items-center justify-center gap-2"
        >
          <Ionicons name="flash" size={16} color="#090C12" />
          <Text className="text-[#090C12] font-bold text-sm">
            Test Alert Now (Notification → 1-Tap Swap)
          </Text>
        </Pressable>

        {statusBanner ? (
          <View className="bg-[#121722] border border-[#00E599]/40 rounded-2xl p-3.5 mb-4">
            <Text className="text-[#00E599] text-xs font-medium">{statusBanner}</Text>
          </View>
        ) : null}

        {error ? (
          <View className="bg-[#121722] border border-[#FF4D6A]/40 rounded-2xl p-3.5 mb-4">
            <Text className="text-[#FF4D6A] text-xs font-medium">{error}</Text>
          </View>
        ) : null}

        {/* Create Rule Card */}
        <View className="bg-[#121722] border border-[#1E2638] rounded-2xl p-4 mb-5">
          <Text className="text-[#F8FAFC] font-bold text-sm mb-3">New Alert Rule</Text>

          <View className="flex-row gap-2 mb-2.5">
            <TextInput
              value={symbolInput}
              onChangeText={setSymbolInput}
              placeholder="Symbol"
              placeholderTextColor="#64748B"
              className="w-24 bg-[#090C12] border border-[#1E2638] text-[#F8FAFC] rounded-xl px-3 py-2 text-xs font-bold"
              autoCapitalize="characters"
            />
            <TextInput
              value={mintInput}
              onChangeText={setMintInput}
              placeholder="Token Mint Address"
              placeholderTextColor="#64748B"
              className="flex-1 bg-[#090C12] border border-[#1E2638] text-[#F8FAFC] rounded-xl px-3 py-2 text-xs"
              autoCapitalize="none"
              autoCorrect={false}
            />
          </View>

          <View className="flex-row gap-2 mb-2.5">
            {(['price_usd', 'liquidity_usd', 'top10_holder_pct'] as AlertMetric[]).map((m) => (
              <Pressable
                key={m}
                onPress={() => setMetric(m)}
                className={`flex-1 py-2 rounded-xl items-center border ${
                  metric === m
                    ? 'bg-[#00F0FF]/15 border-[#00F0FF]'
                    : 'bg-[#090C12] border-[#1E2638]'
                }`}
              >
                <Text
                  className={`text-[11px] font-bold ${
                    metric === m ? 'text-[#00F0FF]' : 'text-[#8A96AD]'
                  }`}
                >
                  {m === 'price_usd' ? 'Price $' : m === 'liquidity_usd' ? 'Liquidity $' : 'Top10 %'}
                </Text>
              </Pressable>
            ))}
          </View>

          <View className="flex-row gap-2 mb-3">
            {(['above', 'below'] as AlertDirection[]).map((d) => (
              <Pressable
                key={d}
                onPress={() => setDirection(d)}
                className={`px-4 py-2 rounded-xl border ${
                  direction === d
                    ? 'bg-[#00F0FF]/15 border-[#00F0FF]'
                    : 'bg-[#090C12] border-[#1E2638]'
                }`}
              >
                <Text
                  className={`text-xs font-bold ${
                    direction === d ? 'text-[#00F0FF]' : 'text-[#8A96AD]'
                  }`}
                >
                  {d.toUpperCase()}
                </Text>
              </Pressable>
            ))}
            <TextInput
              value={thresholdInput}
              onChangeText={setThresholdInput}
              keyboardType="decimal-pad"
              placeholder="Threshold"
              placeholderTextColor="#64748B"
              className="flex-1 bg-[#090C12] border border-[#1E2638] text-[#F8FAFC] rounded-xl px-3 py-2 text-xs font-bold"
              style={TABULAR}
            />
          </View>

          <Pressable
            onPress={handleAddRule}
            className="bg-[#1E2638] rounded-full py-2.5 items-center"
          >
            <Text className="text-[#00F0FF] font-bold text-xs">+ Add Alert Rule</Text>
          </Pressable>
        </View>

        {/* Alert Cards */}
        <Text className="text-[#F8FAFC] font-bold text-sm mb-2.5">Configured Alerts</Text>
        {checking && results.length === 0 ? (
          <ActivityIndicator color="#00F0FF" className="my-4" />
        ) : null}

        {rules.map((rule) => {
          const evalResult = results.find((r) => r.id === rule.id)
          const enabled = !disabledIds[rule.id]
          return (
            <View
              key={rule.id}
              className={`rounded-2xl p-4 mb-3 border ${
                evalResult?.triggered
                  ? 'bg-[#121722] border-[#00E599]'
                  : 'bg-[#121722] border-[#1E2638]'
              }`}
            >
              <View className="flex-row items-center justify-between">
                <View className="flex-row items-center gap-2.5 flex-1 pr-2">
                  <View className="bg-[#00F0FF]/15 border border-[#00F0FF]/30 px-2.5 py-1 rounded-full">
                    <Text className="text-[#00F0FF] font-bold text-xs">{rule.symbol}</Text>
                  </View>
                  <View className="bg-[#090C12] border border-[#1E2638] px-2.5 py-1 rounded-full">
                    <Text className="text-[#8A96AD] text-[11px] font-semibold" style={TABULAR}>
                      {rule.metric} {rule.direction} {rule.threshold}
                    </Text>
                  </View>
                </View>

                <Switch
                  value={enabled}
                  onValueChange={() => toggleRule(rule.id)}
                  trackColor={{ false: '#1E2638', true: '#00F0FF' }}
                  thumbColor="#F8FAFC"
                />
              </View>

              <View className="flex-row items-center justify-between mt-3 pt-2.5 border-t border-[#1E2638]">
                <Text className="text-[#8A96AD] text-xs" style={TABULAR}>
                  {evalResult
                    ? `Live: ${evalResult.currentValue.toFixed(4)} • ${
                        evalResult.triggered ? 'TRIGGERED' : 'Watching'
                      }`
                    : 'Tap Check Live to evaluate'}
                </Text>

                <View className="flex-row items-center gap-3">
                  <Pressable onPress={() => handleDeleteRule(rule.id)}>
                    <Text className="text-[#8A96AD] text-xs">Remove</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => setSwapTarget({ mint: rule.mint, symbol: rule.symbol })}
                    className="bg-[#00F0FF] px-3 py-1.5 rounded-full"
                  >
                    <Text className="text-[#090C12] font-bold text-xs">1-Tap Swap</Text>
                  </Pressable>
                </View>
              </View>
            </View>
          )
        })}

        <Text className="text-center text-[#8A96AD] text-[11px] mt-3">
          Market &amp; onchain data powered by CoinGecko
        </Text>
      </ScrollView>

      <SwapOrderModal
        visible={!!swapTarget}
        onClose={() => setSwapTarget(null)}
        outputMint={swapTarget?.mint ?? JUP_MINT}
        outputSymbol={swapTarget?.symbol ?? 'JUP'}
      />
    </View>
  )
}
