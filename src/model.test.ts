import { describe, expect, it } from 'vitest'
import { activeReplay, advanceReplay, initialState, parseBackup, queueOrder, replaceSession, startReplay, type Dataset, type State } from './model'
import { emptyFilters, journalRows, performance } from './journal'

const dataset: Dataset = {
  id: 'test', symbol: 'ACME', timeframe: '1 min', synthetic: true,
  candles: [90, 100, 110, 115].map((open, index) => ({
    time: 1720000000 + index * 60, open, high: open + 5, low: open - 1, close: open + 3, volume: 10,
  })),
}

function workspace(): State {
  return startReplay(initialState, dataset, 0, 'test-session')
}

function completed(side: 'long' | 'short', feeRate = 0.1) {
  const id = () => side
  const fresh = workspace()
  const ready = replaceSession(fresh, { ...activeReplay(fresh).session, feeRate })
  const entered = advanceReplay(queueOrder(ready, { kind: 'entry', side, quantity: 2 }), id)
  return advanceReplay(queueOrder(entered, { kind: 'exit' }), id)
}

describe('replay', () => {
  it('uses the next opening price and charges fees on both long fills', () => {
    const state = completed('long')
    expect(state.trades[0]).toMatchObject({ entryPrice: 100, exitPrice: 110, entryFee: 0.2, exitFee: 0.22, net: 19.58 })
    expect(activeReplay(state).session).toMatchObject({ cursor: 2, pending: null, position: null })
  })

  it('inverts P&L for a short and applies both fees', () => {
    expect(completed('short').trades[0].net).toBe(-20.42)
  })

  it('keeps a queued entry in a backup without filling it early', () => {
    const state = queueOrder(workspace(), { kind: 'entry', side: 'long', quantity: 3 })
    const restored = parseBackup(JSON.stringify(state))
    expect(activeReplay(restored).session).toMatchObject({ cursor: 0, position: null, pending: { kind: 'entry', quantity: 3 } })
    expect(activeReplay(advanceReplay(restored, () => 'unused')).session.position?.entryPrice).toBe(100)
  })

  it('keeps an unclosed position at the end and rejects orders without a next candle', () => {
    const queued = queueOrder(startReplay(initialState, dataset, 2, 'last'), { kind: 'entry', side: 'short', quantity: 1 })
    const finished = advanceReplay(queued, () => 'unused')
    expect(activeReplay(finished).session.position?.entryPrice).toBe(115)
    expect(finished.trades).toHaveLength(0)
    expect(advanceReplay(finished, () => 'unused')).toBe(finished)
    expect(() => queueOrder(finished, { kind: 'exit' })).toThrow('no next candle')
  })

  it('rejects overlapping orders, invalid quantities, and a missing open position', () => {
    const ready = workspace()
    const queued = queueOrder(ready, { kind: 'entry', side: 'short', quantity: 1 })
    expect(() => queueOrder(ready, { kind: 'entry', side: 'short', quantity: 0 })).toThrow('positive')
    expect(() => queueOrder(ready, { kind: 'exit' })).toThrow('Open a position')
    expect(() => queueOrder(queued, { kind: 'exit' })).toThrow('already queued')
  })
})

describe('workspace backups', () => {
  it('round trips a complete workspace', () => {
    const state = completed('short')
    state.trades[0].notes = 'Check the entry'
    state.trades[0].tags = ['practice']
    state.trades[0].snapshot = 'data:image/png;base64,aGVsbG8='
    expect(parseBackup(JSON.stringify(state))).toEqual(state)
  })

  it('rejects unsupported versions, missing sessions, and invalid pending exits', () => {
    const state = workspace()
    expect(() => parseBackup(JSON.stringify({ ...state, version: 2 }))).toThrow('unsupported')
    expect(() => parseBackup(JSON.stringify({ ...state, activeSessionId: 'missing' }))).toThrow('active replay session')
    expect(() => parseBackup(JSON.stringify(replaceSession(state, { ...activeReplay(state).session, pending: { kind: 'exit' } })))).toThrow('invalid order')
  })
})

describe('journal review', () => {
  it('filters by symbol, UTC exit date, side, and tag', () => {
    const state = completed('long')
    state.trades[0].tags = ['setup']
    expect(journalRows(state, { symbol: 'ACME', from: '2024-07-03', to: '2024-07-03', side: 'long', tag: 'setup' })).toHaveLength(1)
    expect(journalRows(state, { ...emptyFilters, side: 'short' })).toHaveLength(0)
  })

  it('uses all trades for win rate and aggregates repeated exit timestamps', () => {
    const long = completed('long').trades[0]
    const short = completed('short').trades[0]
    const flat = { ...long, id: 'flat', net: 0 }
    const result = performance([long, short, flat].map(trade => ({ trade, symbol: 'ACME' })))
    expect(result.net).toBe(-0.84)
    expect(result.winRate).toBeCloseTo(100 / 3)
    expect(result.avgWin).toBe(19.58)
    expect(result.avgLoss).toBe(-20.42)
    expect(result.points).toHaveLength(2)
  })
})
