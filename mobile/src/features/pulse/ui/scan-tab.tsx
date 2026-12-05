import React, { useState } from 'react'
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native'
import Ionicons from '@expo/vector-icons/Ionicons'
import { useQuery } from '@tanstack/react-query'
import { CameraView, useCameraPermissions } from 'expo-camera'
import * as Clipboard from 'expo-clipboard'
import * as Haptics from 'expo-haptics'
import {
  fetchTokenXray,
  JUP_MINT,
  sanitizeSolanaError,
} from '../data-access/api-client'
import { SwapOrderModal } from './swap-order-modal'

const TABULAR = { fontVariant: ['tabular-nums'] as ('tabular-nums')[] }

function extractSolanaMintFromQr(raw: string): string {
  const trimmed = raw.trim()
  const match = trimmed.match(/([1-9A-HJ-NP-Za-km-z]{32,44})/)
  return match ? match[1] : trimmed
}

export function ScanTab() {
  const [permission, requestPermission] = useCameraPermissions()
  const [scannerOpen, setScannerOpen] = useState(false)
  const [mintInput, setMintInput] = useState('')
  const [activeMint, setActiveMint] = useState<string | null>(null)
  const [swapOpen, setSwapOpen] = useState(false)

  const xrayQuery = useQuery({
    queryKey: ['token-xray', activeMint],
    queryFn: () => fetchTokenXray(activeMint!),
    enabled: Boolean(activeMint),
    staleTime: 30_000,
  })

  async function triggerScan(rawValue: string) {
    const mint = extractSolanaMintFromQr(rawValue)
    setScannerOpen(false)
    setMintInput(mint)
    setActiveMint(mint)
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)
  }

  async function handlePasteMint() {
    const text = await Clipboard.getStringAsync()
    if (text && text.trim().length > 0) {
      await triggerScan(text)
    }
  }

  async function handleLoadSampleQr() {
    await triggerScan(`solana:${JUP_MINT}`)
  }

  async function handleOpenCamera() {
    if (!permission?.granted) {
      const res = await requestPermission()
      if (!res.granted) return
    }
    setScannerOpen(true)
  }

  const data = xrayQuery.data
  const verdictMeta =
    data?.verdict === 'SAFE'
      ? { color: '#00E599', bg: 'bg-[#00E599]/15', border: 'border-[#00E599]/40', label: 'SAFE' }
      : data?.verdict === 'CAUTION'
        ? {
            color: '#FFB020',
            bg: 'bg-[#FFB020]/15',
            border: 'border-[#FFB020]/40',
            label: 'CAUTION',
          }
        : {
            color: '#FF4D6A',
            bg: 'bg-[#FF4D6A]/15',
            border: 'border-[#FF4D6A]/40',
            label: 'HIGH RISK',
          }

  return (
    <View className="flex-1 bg-[#090C12]">
      <ScrollView
        className="flex-1 px-4 pt-12"
        contentContainerStyle={{ paddingBottom: 32 }}
      >
        <Text className="text-2xl font-bold text-[#F8FAFC]">Contract Security X-Ray</Text>
        <Text className="text-xs text-[#8A96AD] mb-4">
          Scan any Solana token QR or paste a mint before you swap
        </Text>

        {/* Sleek Dark Scanner Card with Cyan Corner Brackets */}
        <View className="bg-[#121722] border border-[#1E2638] rounded-3xl overflow-hidden mb-4">
          {scannerOpen ? (
            <View className="h-64 relative">
              <CameraView
                style={{ flex: 1 }}
                barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
                onBarcodeScanned={({ data: qrData }) => {
                  if (qrData) {
                    void triggerScan(qrData)
                  }
                }}
              />
              {/* Cyan Corner Brackets */}
              <View className="absolute inset-8 pointer-events-none">
                <View className="absolute top-0 left-0 w-7 h-7 border-t-4 border-l-4 border-[#00F0FF] rounded-tl-xl" />
                <View className="absolute top-0 right-0 w-7 h-7 border-t-4 border-r-4 border-[#00F0FF] rounded-tr-xl" />
                <View className="absolute bottom-0 left-0 w-7 h-7 border-b-4 border-l-4 border-[#00F0FF] rounded-bl-xl" />
                <View className="absolute bottom-0 right-0 w-7 h-7 border-b-4 border-r-4 border-[#00F0FF] rounded-br-xl" />
              </View>
            </View>
          ) : (
            <Pressable
              onPress={() => void handleOpenCamera()}
              className="h-44 items-center justify-center relative px-6"
            >
              <View className="w-24 h-24 items-center justify-center relative mb-2">
                <View className="absolute top-0 left-0 w-5 h-5 border-t-2 border-l-2 border-[#00F0FF] rounded-tl-lg" />
                <View className="absolute top-0 right-0 w-5 h-5 border-t-2 border-r-2 border-[#00F0FF] rounded-tr-lg" />
                <View className="absolute bottom-0 left-0 w-5 h-5 border-b-2 border-l-2 border-[#00F0FF] rounded-bl-lg" />
                <View className="absolute bottom-0 right-0 w-5 h-5 border-b-2 border-r-2 border-[#00F0FF] rounded-br-lg" />
                <Ionicons name="qr-code-outline" size={40} color="#00F0FF" />
              </View>
              <Text className="text-[#F8FAFC] font-bold text-sm">Tap to Open QR Camera</Text>
              <Text className="text-[#8A96AD] text-xs mt-0.5">
                Instant haptic token intelligence
              </Text>
            </Pressable>
          )}

          {/* Bottom Action Bar inside Scanner Card */}
          <View className="flex-row gap-2 p-3 border-t border-[#1E2638] bg-[#0C1018]">
            <Pressable
              onPress={() => void handlePasteMint()}
              className="flex-1 bg-[#121722] border border-[#1E2638] rounded-full py-2.5 items-center flex-row justify-center gap-1.5"
            >
              <Ionicons name="clipboard-outline" size={14} color="#F8FAFC" />
              <Text className="text-[#F8FAFC] font-semibold text-xs">Paste Mint</Text>
            </Pressable>

            <Pressable
              onPress={() => void handleLoadSampleQr()}
              className="flex-1 bg-[#00F0FF]/15 border border-[#00F0FF]/40 rounded-full py-2.5 items-center flex-row justify-center gap-1.5"
            >
              <Ionicons name="sparkles-outline" size={14} color="#00F0FF" />
              <Text className="text-[#00F0FF] font-bold text-xs">Load Sample Token (JUP)</Text>
            </Pressable>
          </View>
        </View>

        {/* Manual Mint Input */}
        <View className="flex-row gap-2 mb-5">
          <TextInput
            value={mintInput}
            onChangeText={setMintInput}
            placeholder="Or enter Solana token mint..."
            placeholderTextColor="#64748B"
            className="flex-1 bg-[#121722] border border-[#1E2638] text-[#F8FAFC] rounded-full px-4 py-2.5 text-xs"
            autoCapitalize="none"
            autoCorrect={false}
          />
          <Pressable
            onPress={() => {
              if (mintInput.trim()) void triggerScan(mintInput)
            }}
            className="bg-[#1E2638] px-5 rounded-full justify-center"
          >
            <Text className="text-[#F8FAFC] font-bold text-xs">Inspect</Text>
          </Pressable>
        </View>

        {xrayQuery.isLoading ? (
          <View className="py-10 items-center">
            <ActivityIndicator color="#00F0FF" size="large" />
            <Text className="text-[#8A96AD] text-xs mt-3">
              Running on-chain &amp; CoinGecko security scan...
            </Text>
          </View>
        ) : xrayQuery.error ? (
          <View className="bg-[#121722] border border-[#FF4D6A]/40 rounded-2xl p-4">
            <Text className="text-[#FF4D6A] font-semibold text-xs">
              {sanitizeSolanaError(xrayQuery.error)}
            </Text>
          </View>
        ) : data ? (
          <>
            {/* Bitget Security Score Result Sheet */}
            <View className="bg-[#121722] border border-[#1E2638] rounded-3xl p-5 mb-4">
              <View className="flex-row items-center justify-between mb-3">
                <View className="flex-1 pr-3">
                  <Text className="text-[#F8FAFC] font-bold text-xl">
                    {data.symbol} <Text className="text-[#8A96AD] text-sm font-normal">({data.name})</Text>
                  </Text>
                  <Text className="text-[#8A96AD] text-xs mt-0.5" style={TABULAR}>
                    ${data.priceUsd.toFixed(data.priceUsd < 0.01 ? 6 : 4)} •{' '}
                    <Text
                      style={{
                        color: data.priceChange24hPct >= 0 ? '#00E599' : '#FF4D6A',
                      }}
                    >
                      {data.priceChange24hPct >= 0 ? '+' : ''}
                      {data.priceChange24hPct.toFixed(2)}% (24h)
                    </Text>
                  </Text>
                </View>

                <View className={`${verdictMeta.bg} ${verdictMeta.border} border px-3.5 py-1.5 rounded-full`}>
                  <Text className="font-bold text-xs" style={{ color: verdictMeta.color }}>
                    {verdictMeta.label}
                  </Text>
                </View>
              </View>

              {/* 2x2 Metric Grid */}
              <View className="flex-row gap-2.5 mb-2.5">
                <View className="flex-1 bg-[#090C12] border border-[#1E2638] rounded-2xl p-3">
                  <Text className="text-[#8A96AD] text-[11px]">Liquidity</Text>
                  <Text className="text-[#F8FAFC] font-bold text-sm mt-1" style={TABULAR}>
                    ${Math.round(data.totalLiquidityUsd).toLocaleString('en-US')}
                  </Text>
                </View>
                <View className="flex-1 bg-[#090C12] border border-[#1E2638] rounded-2xl p-3">
                  <Text className="text-[#8A96AD] text-[11px]">Pool Age</Text>
                  <Text className="text-[#F8FAFC] font-bold text-sm mt-1" style={TABULAR}>
                    {data.poolAgeDays !== null ? `${Math.floor(data.poolAgeDays)} days` : 'N/A'}
                  </Text>
                </View>
              </View>

              <View className="flex-row gap-2.5 mb-4">
                <View className="flex-1 bg-[#090C12] border border-[#1E2638] rounded-2xl p-3">
                  <Text className="text-[#8A96AD] text-[11px]">Top-10 Holders</Text>
                  <Text className="text-[#F8FAFC] font-bold text-sm mt-1" style={TABULAR}>
                    {data.top10ConcentrationPct.toFixed(1)}%
                  </Text>
                </View>
                <View className="flex-1 bg-[#090C12] border border-[#1E2638] rounded-2xl p-3">
                  <Text className="text-[#8A96AD] text-[11px]">Buy / Sell Pressure</Text>
                  <Text className="text-[#F8FAFC] font-bold text-sm mt-1" style={TABULAR}>
                    {data.tradePressure.buys}B / {data.tradePressure.sells}S
                  </Text>
                </View>
              </View>

              {/* Mint / Freeze Authority Checkmarks */}
              <View className="bg-[#090C12] border border-[#1E2638] rounded-2xl p-3.5 mb-4 gap-2">
                <View className="flex-row items-center justify-between">
                  <Text className="text-[#8A96AD] text-xs">Mint Authority</Text>
                  <View className="flex-row items-center gap-1">
                    <Ionicons
                      name={data.authorities.mintAuthority ? 'alert-circle' : 'checkmark-circle'}
                      size={14}
                      color={data.authorities.mintAuthority ? '#FF4D6A' : '#00E599'}
                    />
                    <Text
                      className="text-xs font-semibold"
                      style={{
                        color: data.authorities.mintAuthority ? '#FF4D6A' : '#00E599',
                      }}
                    >
                      {data.authorities.mintAuthority ? 'Active (Risk)' : 'Revoked'}
                    </Text>
                  </View>
                </View>

                <View className="flex-row items-center justify-between">
                  <Text className="text-[#8A96AD] text-xs">Freeze Authority</Text>
                  <View className="flex-row items-center gap-1">
                    <Ionicons
                      name={data.authorities.freezeAuthority ? 'alert-circle' : 'checkmark-circle'}
                      size={14}
                      color={data.authorities.freezeAuthority ? '#FF4D6A' : '#00E599'}
                    />
                    <Text
                      className="text-xs font-semibold"
                      style={{
                        color: data.authorities.freezeAuthority ? '#FF4D6A' : '#00E599',
                      }}
                    >
                      {data.authorities.freezeAuthority ? 'Active (Risk)' : 'Revoked'}
                    </Text>
                  </View>
                </View>
              </View>

              {data.reasons.map((reason, idx) => (
                <Text key={idx} className="text-[#8A96AD] text-xs mb-1">
                  • {reason}
                </Text>
              ))}

              <Pressable
                onPress={() => setSwapOpen(true)}
                className="bg-[#00F0FF] rounded-full py-3.5 items-center mt-4"
              >
                <Text className="text-[#090C12] font-bold text-sm">
                  1-Tap Buy via MWA
                </Text>
              </Pressable>
            </View>

            <Text className="text-center text-[#8A96AD] text-[11px]">
              Market &amp; onchain data powered by CoinGecko
            </Text>
          </>
        ) : null}
      </ScrollView>

      {data ? (
        <SwapOrderModal
          visible={swapOpen}
          onClose={() => setSwapOpen(false)}
          outputMint={data.mint}
          outputSymbol={data.symbol}
        />
      ) : null}
    </View>
  )
}
