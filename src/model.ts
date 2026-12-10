import Decimal from 'decimal.js'
import { z } from 'zod'

const positive = z.number().positive()
const candleSchema = z.object({
  time: z.number().int().nonnegative().max(253402300799),
  open: positive, high: positive, low: positive, close: positive,
  volume: z.number().nonnegative(),
}).strict().refine(c => c.low <= Math.min(c.open, c.close) && c.high >= Math.max(c.open, c.close))
const datasetSchema = z.object({
  id: z.string().min(1), symbol: z.string().min(1).max(24), timeframe: z.string().min(1).max(24),
  synthetic: z.boolean(), candles: z.array(candleSchema).min(2),
}).strict().refine(d => d.candles.every((c, i) => i === 0 || c.time > d.candles[i - 1].time))
const sideSchema = z.enum(['long', 'short'])
const positionSchema = z.object({
  side: sideSchema, quantity: positive, entryTime: z.number().int(), entryPrice: positive, entryFee: z.number().nonnegative(),
}).strict()
const pendingSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('entry'), side: sideSchema, quantity: positive }).strict(),
  z.object({ kind: z.literal('exit') }).strict(),
])
const sessionSchema = z.object({
  id: z.string().min(1), datasetId: z.string().min(1),
  start: z.number().int().nonnegative(), cursor: z.number().int().nonnegative(),
  speed: z.union([z.literal(1), z.literal(2), z.literal(5), z.literal(10)]),
  feeRate: z.number().min(0).max(100), position: positionSchema.nullable(), pending: pendingSchema.nullable(),
}).strict()
const tradeSchema = positionSchema.extend({
  id: z.string().min(1), sessionId: z.string().min(1),
  exitTime: z.number().int(), exitPrice: positive, exitFee: z.number().nonnegative(),
  net: z.number(), notes: z.string().max(10000), tags: z.array(z.string().min(1).max(40)).max(20),
  snapshot: z.string().regex(/^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/).nullable(),
})
export const stateSchema = z.object({
  version: z.literal(1), datasets: z.array(datasetSchema).min(1), sessions: z.array(sessionSchema).min(1),
  trades: z.array(tradeSchema), activeSessionId: z.string(),
}).strict().superRefine((state, ctx) => {
  const issue = (message: string) => ctx.addIssue({ code: 'custom', message })
  const datasets = new Map(state.datasets.map(d => [d.id, d]))
  const sessions = new Map(state.sessions.map(s => [s.id, s]))
  if (datasets.size !== state.datasets.length || sessions.size !== state.sessions.length || new Set(state.trades.map(t => t.id)).size !== state.trades.length) issue('Duplicate record IDs.')
  if (!sessions.has(state.activeSessionId)) issue('The active replay session is missing.')
  for (const s of state.sessions) {
    const d = datasets.get(s.datasetId)
    if (!d || s.start > s.cursor || s.cursor >= d.candles.length) {
      issue('A replay session points to missing candles.')
      continue
    }
    if ((s.pending && s.cursor === d.candles.length - 1)
      || (s.pending?.kind === 'entry' && s.position)
      || (s.pending?.kind === 'exit' && !s.position)
      || (s.position && (s.position.entryTime <= d.candles[s.start].time || s.position.entryTime > d.candles[s.cursor].time))) issue('A replay session contains an invalid order or position.')
  }
  for (const t of state.trades) {
    const s = sessions.get(t.sessionId)
    const d = s && datasets.get(s.datasetId)
    if (!s || !d || s.cursor >= d.candles.length || s.start > s.cursor
      || t.entryTime <= d.candles[s.start].time || t.exitTime <= t.entryTime
      || t.exitTime > d.candles[s.cursor].time) issue('A journal entry points to an invalid replay session or time.')
  }
})

export type Candle = z.infer<typeof candleSchema>
export type Dataset = z.infer<typeof datasetSchema>
export type Session = z.infer<typeof sessionSchema>
export type Trade = z.infer<typeof tradeSchema>
export type State = z.infer<typeof stateSchema>
export type PendingOrder = z.infer<typeof pendingSchema>
export type Speed = Session['speed']
export const speeds: Speed[] = [1, 2, 5, 10]

const demo: Dataset = {
  id: 'demo', symbol: 'MKT-DEMO', timeframe: '15 min', synthetic: true,
  candles: Array.from({ length: 104 }, (_, index) => {
    const level = (i: number) => 418 + i * 0.25 + Math.sin(i * 0.23) * 3.9 + Math.sin(i * 0.92) * 1.1
    const round = (x: number) => Math.round(x * 100) / 100
    const open = round(level(index))
    const close = round(level(index + 1))
    return {
      time: Date.UTC(2025, 5, 12, 9, 30 + index * 15) / 1000,
      open, close, high: round(Math.max(open, close) + 0.22 + (index * 43 % 13) / 15),
      low: round(Math.min(open, close) - 0.17 - (index * 41 % 17) / 18),
      volume: 1700 + (index * 1789 % 4900) + Math.round(Math.abs(close - open) * 1900),
    }
  }),
}

export const initialState: State = {
  version: 1, datasets: [demo], activeSessionId: 'demo-session', trades: [],
  sessions: [{ id: 'demo-session', datasetId: demo.id, start: 39, cursor: 39, speed: 1, feeRate: 0.1, position: null, pending: null }],
}

export function activeReplay(state: State) {
  const session = state.sessions.find(s => s.id === state.activeSessionId)!
  const dataset = state.datasets.find(d => d.id === session.datasetId)!
  return { session, dataset }
}

export function replaceSession(state: State, session: Session): State {
  return { ...state, sessions: state.sessions.map(s => s.id === session.id ? session : s) }
}

export function startReplay(state: State, dataset: Dataset, start: number, id: string): State {
  if (!Number.isInteger(start) || start < 0 || start >= dataset.candles.length - 1) throw new Error('Choose a starting candle before the final candle.')
  const session: Session = { id, datasetId: dataset.id, start, cursor: start, speed: 1, feeRate: 0.1, position: null, pending: null }
  const datasets = state.datasets.some(d => d.id === dataset.id) ? state.datasets : [...state.datasets, dataset]
  return { ...state, datasets, activeSessionId: id, sessions: [...state.sessions, session] }
}

export function queueOrder(state: State, order: PendingOrder): State {
  const { dataset, session } = activeReplay(state)
  if (session.cursor >= dataset.candles.length - 1) throw new Error('There is no next candle for this order.')
  if (session.pending) throw new Error('An order is already queued.')
  if (order.kind === 'entry') {
    if (session.position) throw new Error('Close the open position before placing a new entry.')
    if (!Number.isFinite(order.quantity) || order.quantity <= 0) throw new Error('Quantity must be a positive number.')
    const maxPrice = dataset.candles.reduce((max, candle) => Math.max(max, candle.high), 0)
    if (!Number.isFinite(maxPrice * order.quantity * 4)) throw new Error('Quantity exceeds the supported trade value.')
  } else if (!session.position) {
    throw new Error('Open a position before placing an exit.')
  }
  return replaceSession(state, { ...session, pending: order })
}

function fee(price: number, quantity: number, rate: number) {
  return new Decimal(price).times(quantity).times(rate).div(100).toNumber()
}

export function advanceReplay(state: State, tradeId: () => string): State {
  const { dataset, session } = activeReplay(state)
  if (session.cursor === dataset.candles.length - 1) return state
  const cursor = session.cursor + 1
  const candle = dataset.candles[cursor]
  const next: Session = { ...session, cursor, pending: null }
  const order = session.pending
  if (order?.kind === 'entry') {
    next.position = {
      side: order.side, quantity: order.quantity, entryTime: candle.time, entryPrice: candle.open,
      entryFee: fee(candle.open, order.quantity, session.feeRate),
    }
  }
  if (order?.kind === 'exit' && session.position) {
    const position = session.position
    const exitFee = fee(candle.open, position.quantity, session.feeRate)
    const net = new Decimal(candle.open).minus(position.entryPrice).times(position.quantity)
      .times(position.side === 'long' ? 1 : -1).minus(position.entryFee).minus(exitFee).toNumber()
    const trade: Trade = {
      ...position, id: tradeId(), sessionId: session.id, exitTime: candle.time, exitPrice: candle.open,
      exitFee, net, notes: '', tags: [], snapshot: null,
    }
    next.position = null
    return { ...replaceSession(state, next), trades: [...state.trades, trade] }
  }
  return replaceSession(state, next)
}

export function parseBackup(raw: string): State {
  let input: unknown
  try {
    input = JSON.parse(raw)
  } catch {
    throw new Error('This backup is not valid JSON.')
  }
  const result = stateSchema.safeParse(input)
  if (!result.success) throw new Error('Invalid or unsupported backup. ' + result.error.issues[0].message)
  return result.data
}
