import React, { useEffect, useState } from 'react'
import {
  ActivityIndicator,
  Linking,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native'
import Ionicons from '@expo/vector-icons/Ionicons'
import { lamports } from '@solana/kit'
import { useQuery } from '@tanstack/react-query'
import { useMobileWallet } from '@wallet-ui/react-native-kit'
import * as Clipboard from 'expo-clipboard'
import * as Haptics from 'expo-haptics'
import { useRouter } from 'expo-router'
import { requestWidgetUpdate } from 'react-native-android-widget'
import { useAppCluster } from '@/features/cluster/data-access/cluster-provider'
import {
  fetchWalletPulse,
  JUP_MINT,
  sanitizeSolanaError,
  SOL_MINT,
} from '../data-access/api-client'
import { saveWidgetSnapshot } from '../data-access/alert-store'
import { PulseWidget } from '../widget/PulseWidget'
import { Sparkline } from './sparkline'
import { SwapOrderModal } from './swap-order-modal'

const DEMO_WATCH_WALLET = '7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU'
const TABULAR = { fontVariant: ['tabular-nums'] as ('tabular-nums')[] }

export function PulseTab() {
  const router = useRouter()
  const { account, chain, client, connect, disconnect } = useMobileWallet()
  const { cluster, clusters, setCluster } = useAppCluster()

  const [watchAddress, setWatchAddress] = useState(DEMO_WATCH_WALLET)
  const [hideBalance, setHideBalance] = useState(false)
  const [copiedToast, setCopiedToast] = useState(false)
  const [airdropBanner, setAirdropBanner] = useState<{
    type: 'success' | 'rate_limit' | 'info'
    message: string
  } | null>(null)
  const [airdropping, setAirdropping] = useState(false)
  const [swapTarget, setSwapTarget] = useState<{ mint: string; symbol: string } | null>(null)

  const activeAddress = account?.address?.toString() || watchAddress.trim()
  const isDevnet = cluster.id === 'solana:devnet'

  const pulseQuery = useQuery({
    queryKey: ['wallet-pulse', chain, activeAddress],
    queryFn: () => fetchWalletPulse(activeAddress),
    enabled: activeAddress.length >= 32,
    staleTime: 30_000,
  })

  useEffect(() => {
    const data = pulseQuery.data
    if (!data) return
    const snapshot = {
      address: data.address,
      totalValueUsd: data.totalValueUsd,
      portfolioChange24hPct: data.portfolioChange24hPct,
      topMoverSymbol: data.topMover?.symbol ?? null,
      topMoverChangePct: data.topMover?.change24hPct ?? null,
      sgtVerified: data.sgt.verified,
      updatedAt: data.fetchedAt,
    }
    saveWidgetSnapshot(snapshot)
    if (Platform.OS === 'android') {
      void requestWidgetUpdate({
        widgetName: 'PulseWidget',
        renderWidget: () => <PulseWidget snapshot={snapshot} />,
      }).catch(() => undefined)
    }
  }, [pulseQuery.data])

  function handleToggleNetwork() {
    const targetId = isDevnet ? 'solana:mainnet' : 'solana:devnet'
    const target = clusters.find((c) => c.id === targetId && c.isEnabled)
    if (target) {
      setCluster(target.id)
    }
  }

  async function handleWalletToggle() {
    try {
      if (account) {
        await disconnect()
      } else {
        await connect()
      }
    } catch {
      // User dismissed wallet picker
    }
  }

  async function handleCopyAddress() {
    if (!activeAddress) return
    await Clipboard.setStringAsync(activeAddress)
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
    setCopiedToast(true)
    setTimeout(() => setCopiedToast(false), 1800)
  }

  async function handleDevnetAirdrop() {
    if (!account) {
      setAirdropBanner({
        type: 'info',
        message: 'Connect your MWA wallet first to claim 0.5 Devnet SOL.',
      })
      return
    }
    setAirdropping(true)
    setAirdropBanner(null)
    try {
      // Request 0.5 SOL (500_000_000 lamports) to minimize Devnet faucet rate-limits
      const sig = await client.rpc
        .requestAirdrop(account.address, lamports(500_000_000n))
        .send()
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
      setAirdropBanner({
        type: 'success',
        message: `0.5 SOL airdrop confirmed (${String(sig).slice(0, 10)}...)`,
      })
      void pulseQuery.refetch()
    } catch (e) {
      await Clipboard.setStringAsync(account.address.toString())
      const msg = sanitizeSolanaError(e)
      setAirdropBanner({
        type: 'rate_limit',
        message: msg.toLowerCase().includes('rate')
          ? 'Devnet faucet rate-limited on this IP. Address copied — tap to claim on faucet.solana.com'
          : `${msg} Address copied — tap to claim on faucet.solana.com`,
      })
    } finally {
      setAirdropping(false)
    }
  }

  const data = pulseQuery.data
  const totalUsd = data?.totalValueUsd ?? 0
  const changePct = data?.portfolioChange24hPct ?? 0
  const pnl24hUsd = totalUsd * (changePct / 100)
  const isPositive = changePct >= 0

  return (
    <View className="flex-1 bg-[#090C12]">
      <ScrollView
        className="flex-1 px-4 pt-12"
        contentContainerStyle={{ paddingBottom: 32 }}
        refreshControl={
          <RefreshControl
            refreshing={pulseQuery.isRefetching}
            onRefresh={() => {
              void pulseQuery.refetch()
            }}
            tintColor="#00F0FF"
          />
        }
      >
        {/* Compact Top Bar */}
        <View className="flex-row items-center justify-between mb-6">
          <View className="flex-row items-center gap-2">
            <Pressable
              onPress={handleWalletToggle}
              className="flex-row items-center bg-[#121722] border border-[#1E2638] rounded-full px-3 py-1.5 gap-2"
            >
              <View className="w-2.5 h-2.5 rounded-full bg-[#00F0FF]" />
              <Text className="text-[#F8FAFC] font-semibold text-xs" style={TABULAR}>
                {account
                  ? `${account.address.toString().slice(0, 4)}...${account.address.toString().slice(-4)}`
                  : 'Connect MWA'}
              </Text>
              <Ionicons name="chevron-down" size={12} color="#8A96AD" />
            </Pressable>

            <Pressable
              onPress={handleCopyAddress}
              className="bg-[#121722] border border-[#1E2638] rounded-full p-2"
            >
              <Ionicons
                name={copiedToast ? 'checkmark' : 'copy-outline'}
                size={13}
                color={copiedToast ? '#00E599' : '#8A96AD'}
              />
            </Pressable>

            {data?.sgt.verified ? (
              <View className="flex-row items-center bg-[#00F0FF]/15 border border-[#00F0FF]/40 rounded-full px-2.5 py-1 gap-1">
                <Ionicons name="shield-checkmark" size={12} color="#00F0FF" />
                <Text className="text-[#00F0FF] font-bold text-[10px]">Verified Seeker</Text>
              </View>
            ) : null}
          </View>

          <View className="flex-row items-center gap-2">
            <Pressable
              onPress={handleToggleNetwork}
              className={`px-3 py-1.5 rounded-full border ${
                isDevnet
                  ? 'bg-[#FFB020]/15 border-[#FFB020]/40'
                  : 'bg-[#00E599]/15 border-[#00E599]/40'
              }`}
            >
              <Text
                className={`text-[11px] font-bold ${
                  isDevnet ? 'text-[#FFB020]' : 'text-[#00E599]'
                }`}
              >
                {isDevnet ? 'Devnet' : 'Mainnet'}
              </Text>
            </Pressable>

            <Pressable
              onPress={() => router.push('/scan')}
              className="bg-[#121722] border border-[#1E2638] rounded-full p-2"
            >
              <Ionicons name="qr-code-outline" size={15} color="#F8FAFC" />
            </Pressable>
          </View>
        </View>

        {/* Hero Portfolio Section (Clean, No Heavy Box) */}
        <View className="mb-6">
          <View className="flex-row items-center gap-2 mb-1">
            <Text className="text-[#8A96AD] text-xs font-medium">Total Assets</Text>
            <Pressable onPress={() => setHideBalance((v) => !v)} hitSlop={8}>
              <Ionicons
                name={hideBalance ? 'eye-off-outline' : 'eye-outline'}
                size={15}
                color="#8A96AD"
              />
            </Pressable>
          </View>

          <Text className="text-[#F8FAFC] text-4xl font-bold tracking-tight" style={TABULAR}>
            {hideBalance
              ? '$••••••'
              : `$${totalUsd.toLocaleString('en-US', {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })}`}
          </Text>

          <View className="flex-row items-center gap-2 mt-2">
            <View
              className={`px-2.5 py-1 rounded-full ${
                isPositive ? 'bg-[#00E599]/15' : 'bg-[#FF4D6A]/15'
              }`}
            >
              <Text
                className={`text-xs font-semibold ${
                  isPositive ? 'text-[#00E599]' : 'text-[#FF4D6A]'
                }`}
                style={TABULAR}
              >
                {isPositive ? '+' : '-'}${Math.abs(pnl24hUsd).toFixed(2)} (
                {isPositive ? '+' : ''}
                {changePct.toFixed(2)}%)
              </Text>
            </View>
            <Text className="text-[#8A96AD] text-xs">24h Change</Text>
          </View>

          {/* Compact 2-Column Hairline Stat Strip */}
          <View className="flex-row border-t border-b border-[#1E2638] py-3 mt-4">
            <View className="flex-1 pr-3 border-r border-[#1E2638]">
              <Text className="text-[#8A96AD] text-[11px]">Realized / Unrealized PnL</Text>
              <Text className="text-[#F8FAFC] text-xs font-semibold mt-0.5" style={TABULAR}>
                {data
                  ? `$${data.pnl.realizedUsd.toFixed(2)} / $${data.pnl.unrealizedUsd.toFixed(2)}`
                  : '$0.00 / $0.00'}
              </Text>
            </View>
            <View className="flex-1 pl-3">
              <Text className="text-[#8A96AD] text-[11px]">24h Top Mover</Text>
              <Text className="text-[#00E599] text-xs font-semibold mt-0.5" style={TABULAR}>
                {data?.topMover
                  ? `${data.topMover.symbol} ${data.topMover.change24hPct >= 0 ? '+' : ''}${data.topMover.change24hPct.toFixed(2)}%`
                  : '—'}
              </Text>
            </View>
          </View>
        </View>

        {/* Bitget-Style 4-Button Quick-Action Row */}
        <View className="flex-row justify-between px-2 mb-6">
          <Pressable
            onPress={() => setSwapTarget({ mint: JUP_MINT, symbol: 'JUP' })}
            className="items-center"
          >
            <View className="w-13 h-13 rounded-2xl bg-[#00F0FF] items-center justify-center mb-1.5">
              <Ionicons name="swap-horizontal" size={22} color="#090C12" />
            </View>
            <Text className="text-[#F8FAFC] text-xs font-semibold">Swap</Text>
          </Pressable>

          <Pressable onPress={() => router.push('/scan')} className="items-center">
            <View className="w-13 h-13 rounded-2xl bg-[#121722] border border-[#1E2638] items-center justify-center mb-1.5">
              <Ionicons name="scan-outline" size={22} color="#00F0FF" />
            </View>
            <Text className="text-[#F8FAFC] text-xs font-semibold">Scan</Text>
          </Pressable>

          <Pressable onPress={() => router.push('/alerts')} className="items-center">
            <View className="w-13 h-13 rounded-2xl bg-[#121722] border border-[#1E2638] items-center justify-center mb-1.5">
              <Ionicons name="notifications-outline" size={22} color="#00F0FF" />
            </View>
            <Text className="text-[#F8FAFC] text-xs font-semibold">Alerts</Text>
          </Pressable>

          <Pressable
            onPress={isDevnet ? handleDevnetAirdrop : () => void pulseQuery.refetch()}
            disabled={airdropping}
            className="items-center"
          >
            <View className="w-13 h-13 rounded-2xl bg-[#121722] border border-[#1E2638] items-center justify-center mb-1.5">
              {airdropping ? (
                <ActivityIndicator size="small" color="#00F0FF" />
              ) : (
                <Ionicons
                  name={isDevnet ? 'water-outline' : 'refresh-outline'}
                  size={22}
                  color="#00F0FF"
                />
              )}
            </View>
            <Text className="text-[#F8FAFC] text-xs font-semibold">
              {isDevnet ? 'Faucet' : 'Refresh'}
            </Text>
          </Pressable>
        </View>

        {/* Clean Devnet Airdrop / Rate-Limit Banner + Refresh Balance */}
        {airdropBanner ? (
          <View className="bg-[#121722] border border-[#1E2638] rounded-2xl p-3.5 mb-5">
            <Text
              className={`text-xs font-medium ${
                airdropBanner.type === 'success'
                  ? 'text-[#00E599]'
                  : airdropBanner.type === 'rate_limit'
                    ? 'text-[#FFB020]'
                    : 'text-[#8A96AD]'
              }`}
            >
              {airdropBanner.message}
            </Text>
            <View className="flex-row items-center gap-2 mt-2.5">
              {airdropBanner.type === 'rate_limit' ? (
                <Pressable
                  onPress={() => void Linking.openURL('https://faucet.solana.com')}
                  className="bg-[#00F0FF] px-3 py-1.5 rounded-full"
                >
                  <Text className="text-[#090C12] text-xs font-bold">
                    Open faucet.solana.com
                  </Text>
                </Pressable>
              ) : null}
              <Pressable
                onPress={() => void pulseQuery.refetch()}
                className="bg-[#1E2638] px-3 py-1.5 rounded-full"
              >
                <Text className="text-[#F8FAFC] text-xs font-semibold">Refresh Balance</Text>
              </Pressable>
            </View>
          </View>
        ) : null}

        {/* Watch address bar when disconnected */}
        {!account ? (
          <View className="bg-[#121722] border border-[#1E2638] rounded-2xl p-3 mb-5">
            <Text className="text-[#8A96AD] text-[11px] mb-1.5">
              Previewing live CoinGecko wallet (connect MWA for your wallet):
            </Text>
            <TextInput
              value={watchAddress}
              onChangeText={setWatchAddress}
              placeholder="Paste Solana wallet address"
              placeholderTextColor="#64748B"
              className="text-[#F8FAFC] text-xs bg-[#090C12] border border-[#1E2638] rounded-xl px-3 py-2"
              autoCapitalize="none"
              autoCorrect={false}
            />
          </View>
        ) : null}

        {/* Token Holdings / Live Watchlist */}
        {pulseQuery.isLoading ? (
          <View className="py-10 items-center">
            <ActivityIndicator color="#00F0FF" size="large" />
            <Text className="text-[#8A96AD] text-xs mt-3">
              Loading live CoinGecko portfolio...
            </Text>
          </View>
        ) : pulseQuery.error ? (
          <View className="bg-[#121722] border border-[#FF4D6A]/40 rounded-2xl p-4 mb-4">
            <Text className="text-[#FF4D6A] text-xs font-semibold">
              {sanitizeSolanaError(pulseQuery.error)}
            </Text>
            <Pressable
              onPress={() => void pulseQuery.refetch()}
              className="mt-2 self-start bg-[#1E2638] px-3 py-1.5 rounded-full"
            >
              <Text className="text-[#F8FAFC] text-xs font-semibold">Retry</Text>
            </Pressable>
          </View>
        ) : data ? (
          <>
            {data.holdings.length > 0 ? (
              <>
                <View className="flex-row items-center justify-between mb-2">
                  <Text className="text-[#F8FAFC] font-bold text-sm">Assets</Text>
                  <Text className="text-[#8A96AD] text-xs">{data.totalHoldings} tokens</Text>
                </View>

                <View className="bg-[#121722] border border-[#1E2638] rounded-2xl px-4 mb-5">
                  {data.holdings.map((h, idx) => {
                    const isPos = h.change24hPct >= 0
                    const canSwap = h.lookupMint !== SOL_MINT
                    return (
                      <Pressable
                        key={h.mint}
                        onPress={() =>
                          canSwap
                            ? setSwapTarget({ mint: h.lookupMint, symbol: h.symbol })
                            : undefined
                        }
                        className={`py-3.5 flex-row items-center justify-between ${
                          idx < data.holdings.length - 1 ? 'border-b border-[#1E2638]' : ''
                        }`}
                      >
                        <View className="flex-1 pr-2">
                          <Text className="text-[#F8FAFC] font-bold text-sm">{h.symbol}</Text>
                          <Text className="text-[#8A96AD] text-xs mt-0.5" style={TABULAR}>
                            ${h.priceUsd.toFixed(h.priceUsd < 0.01 ? 6 : 4)}
                          </Text>
                        </View>

                        <Sparkline data={h.sparkline24h} positive={isPos} width={68} height={26} />

                        <View className="items-end ml-3">
                          <Text className="text-[#F8FAFC] font-bold text-sm" style={TABULAR}>
                            {hideBalance ? '••••' : `$${h.valueUsd.toFixed(2)}`}
                          </Text>
                          <View
                            className={`px-2 py-0.5 rounded-full mt-1 ${
                              isPos ? 'bg-[#00E599]/15' : 'bg-[#FF4D6A]/15'
                            }`}
                          >
                            <Text
                              className={`text-[11px] font-semibold ${
                                isPos ? 'text-[#00E599]' : 'text-[#FF4D6A]'
                              }`}
                              style={TABULAR}
                            >
                              {isPos ? '+' : ''}
                              {h.change24hPct.toFixed(2)}%
                            </Text>
                          </View>
                        </View>
                      </Pressable>
                    )
                  })}
                </View>
              </>
            ) : null}

            {/* Popular on Solana Watchlist Fallback (Shown when wallet has 0 tokens) */}
            {data.holdings.length === 0 && (data.popularWatchlist?.length ?? 0) > 0 ? (
              <>
                <View className="flex-row items-center justify-between mb-2">
                  <Text className="text-[#F8FAFC] font-bold text-sm">Popular on Solana</Text>
                  <Text className="text-[#8A96AD] text-xs">Live CoinGecko Prices</Text>
                </View>

                <View className="bg-[#121722] border border-[#1E2638] rounded-2xl px-4 mb-5">
                  {data.popularWatchlist!.map((item, idx) => {
                    const isPos = item.change24hPct >= 0
                    const canSwap = item.mint !== SOL_MINT
                    return (
                      <Pressable
                        key={item.mint}
                        onPress={() =>
                          canSwap ? setSwapTarget({ mint: item.mint, symbol: item.symbol }) : undefined
                        }
                        className={`py-3.5 flex-row items-center justify-between ${
                          idx < data.popularWatchlist!.length - 1 ? 'border-b border-[#1E2638]' : ''
                        }`}
                      >
                        <View className="flex-1 pr-2">
                          <Text className="text-[#F8FAFC] font-bold text-sm">{item.symbol}</Text>
                          <Text className="text-[#8A96AD] text-xs mt-0.5">{item.name}</Text>
                        </View>

                        <Sparkline data={item.sparkline24h} positive={isPos} width={68} height={26} />

                        <View className="items-end ml-3">
                          <Text className="text-[#F8FAFC] font-bold text-sm" style={TABULAR}>
                            ${item.priceUsd.toFixed(item.priceUsd < 0.01 ? 6 : 4)}
                          </Text>
                          <View
                            className={`px-2 py-0.5 rounded-full mt-1 ${
                              isPos ? 'bg-[#00E599]/15' : 'bg-[#FF4D6A]/15'
                            }`}
                          >
                            <Text
                              className={`text-[11px] font-semibold ${
                                isPos ? 'text-[#00E599]' : 'text-[#FF4D6A]'
                              }`}
                              style={TABULAR}
                            >
                              {isPos ? '+' : ''}
                              {item.change24hPct.toFixed(2)}%
                            </Text>
                          </View>
                        </View>
                      </Pressable>
                    )
                  })}
                </View>
              </>
            ) : null}

            {/* Compact Home-Screen Widget Card */}
            <View className="bg-[#121722] border border-[#1E2638] rounded-2xl p-3.5 mb-4 flex-row items-center justify-between">
              <View className="flex-1 pr-3">
                <Text className="text-[#F8FAFC] font-semibold text-xs">
                  Android Home-Screen Widget
                </Text>
                <Text className="text-[#8A96AD] text-[11px] mt-0.5">
                  Pin &ldquo;SeekerPulse Portfolio&rdquo; from your launcher widget picker.
                </Text>
              </View>
              <View className="bg-[#00E599]/15 px-2.5 py-1 rounded-full">
                <Text className="text-[#00E599] text-[10px] font-bold">Synced</Text>
              </View>
            </View>

            <Text className="text-center text-[#8A96AD] text-[11px]">
              Market &amp; onchain data powered by CoinGecko
            </Text>
          </>
        ) : null}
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
