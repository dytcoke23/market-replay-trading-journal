import { useLayoutEffect, useRef } from 'react'
import {
  CandlestickSeries, ColorType, HistogramSeries, LineSeries, createChart, createSeriesMarkers,
  type CandlestickData, type HistogramData, type IChartApi, type SeriesMarker, type UTCTimestamp,
} from 'lightweight-charts'
import type { Dataset, Session, Trade } from './model'

const up = '#197950'
const down = '#c44e3d'
const chartOptions = {
  autoSize: true,
  layout: { background: { type: ColorType.Solid, color: '#fffefa' }, textColor: '#68726d', fontFamily: 'system-ui, sans-serif', attributionLogo: false },
  grid: { vertLines: { color: '#f0f0ea' }, horzLines: { color: '#eeeee8' } },
  rightPriceScale: { borderColor: '#e7e8df' },
  timeScale: { borderColor: '#e7e8df', timeVisible: true, secondsVisible: false, rightOffset: 5 },
} as const

type ChartHandles = ReturnType<typeof mountChart>

function mountChart(element: HTMLElement) {
  const chart = createChart(element, chartOptions)
  chart.priceScale('right').applyOptions({ scaleMargins: { top: 0.12, bottom: 0.26 } })
  const price = chart.addSeries(CandlestickSeries, {
    upColor: up, downColor: down, wickUpColor: up, wickDownColor: down, borderVisible: false,
  })
  const volume = chart.addSeries(HistogramSeries, {
    priceScaleId: '', priceFormat: { type: 'volume' }, lastValueVisible: false, priceLineVisible: false,
  })
  volume.priceScale().applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } })
  return { chart, price, volume, markers: createSeriesMarkers(price), sessionId: '', cursor: -1, precision: 2 }
}

export function ReplayChart({ dataset, session, trades, apiRef }: {
  dataset: Dataset; session: Session; trades: Trade[]; apiRef: { current: IChartApi | null }
}) {
  const container = useRef<HTMLDivElement>(null)
  const handles = useRef<ChartHandles | null>(null)

  useLayoutEffect(() => {
    const instance = mountChart(container.current!)
    handles.current = instance
    apiRef.current = instance.chart
    return () => {
      apiRef.current = null
      handles.current = null
      instance.chart.remove()
    }
  }, [apiRef])

  useLayoutEffect(() => {
    const instance = handles.current!
    const reset = instance.sessionId !== session.id || session.cursor < instance.cursor || instance.cursor === -1
    const first = reset ? 0 : instance.cursor + 1
    const price: CandlestickData<UTCTimestamp>[] = []
    const volume: HistogramData<UTCTimestamp>[] = []
    let smallest = Infinity
    for (let index = first; index <= session.cursor; index++) {
      const candle = dataset.candles[index]
      const time = candle.time as UTCTimestamp
      smallest = Math.min(smallest, candle.low)
      price.push({ time, open: candle.open, high: candle.high, low: candle.low, close: candle.close })
      volume.push({ time, value: candle.volume, color: candle.close >= candle.open ? '#a7cdb8' : '#e1ada0' })
    }
    if (price.length) {
      const precision = Math.min(16, Math.max(2, 2 - Math.floor(Math.log10(smallest))))
      const digits = Math.max(reset ? 2 : instance.precision, precision)
      if (digits !== instance.precision) {
        instance.price.applyOptions({ priceFormat: { type: 'price', precision: digits, minMove: 10 ** -digits } })
        instance.precision = digits
      }
    }
    if (reset) {
      instance.price.setData(price)
      instance.volume.setData(volume)
      instance.chart.timeScale().setVisibleLogicalRange({ from: Math.max(-1, session.cursor - 46), to: Math.max(14, session.cursor + 5) })
    } else {
      price.forEach(c => instance.price.update(c))
      volume.forEach(c => instance.volume.update(c))
    }
    instance.sessionId = session.id
    instance.cursor = session.cursor
    const marks: SeriesMarker<UTCTimestamp>[] = []
    for (const trade of trades) {
      if (trade.sessionId !== session.id) continue
      marks.push({ time: trade.entryTime as UTCTimestamp, position: trade.side === 'long' ? 'belowBar' : 'aboveBar', shape: trade.side === 'long' ? 'arrowUp' : 'arrowDown', color: trade.side === 'long' ? up : down })
      marks.push({ time: trade.exitTime as UTCTimestamp, position: 'aboveBar', shape: 'circle', color: '#5f6862' })
    }
    if (session.position) {
      const { entryTime, side } = session.position
      marks.push({ time: entryTime as UTCTimestamp, position: side === 'long' ? 'belowBar' : 'aboveBar', shape: side === 'long' ? 'arrowUp' : 'arrowDown', color: side === 'long' ? up : down })
    }
    instance.markers.setMarkers(marks.sort((a, b) => a.time - b.time))
  }, [dataset, session, trades])

  return <div ref={container} className="price-chart" role="img" aria-label="Revealed candlesticks and volume in UTC" />
}

export function EquityChart({ points }: { points: { time: UTCTimestamp; value: number }[] }) {
  const container = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const chart = createChart(container.current!, chartOptions)
    const line = chart.addSeries(LineSeries, { color: up, lineWidth: 2, priceLineVisible: false })
    line.setData(points)
    chart.timeScale().fitContent()
    return () => chart.remove()
  }, [points])
  return <div ref={container} className="equity-chart" role="img" aria-label="Cumulative net realized profit and loss" />
}
