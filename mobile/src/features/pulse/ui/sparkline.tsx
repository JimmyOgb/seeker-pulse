import React from 'react'
import { View } from 'react-native'
import Svg, { Polyline } from 'react-native-svg'

interface SparklineProps {
  data: number[]
  width?: number
  height?: number
  positive?: boolean
}

export function Sparkline({ data, width = 76, height = 28, positive = true }: SparklineProps) {
  if (!data || data.length < 2) {
    return <View style={{ width, height }} />
  }

  const min = Math.min(...data)
  const max = Math.max(...data)
  const range = max - min || 1

  const points = data
    .map((val, idx) => {
      const x = (idx / (data.length - 1)) * width
      const y = height - ((val - min) / range) * (height - 4) - 2
      return `${x.toFixed(1)},${y.toFixed(1)}`
    })
    .join(' ')

  return (
    <Svg width={width} height={height}>
      <Polyline
        fill="none"
        stroke={positive ? '#00E599' : '#FF4D6A'}
        strokeWidth={2}
        points={points}
      />
    </Svg>
  )
}
