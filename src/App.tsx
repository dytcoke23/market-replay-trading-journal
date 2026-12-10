import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import type { IChartApi } from 'lightweight-charts'
import { Activity, ArrowDownRight, ArrowRight, ArrowUpRight, BookOpen, Camera, ChartNoAxesCombined, ChevronDown, Database, HardDrive, Pause, Play, Plus, SkipForward, Upload } from 'lucide-react'
import { ReplayChart } from './Chart'
import { DatasetDialog, Dialog, TradeDialog } from './Dialogs'
import { Journal, TradeTable } from './JournalView'
import { downloadFile } from './csv'
import { emptyFilters, pnl, price, utcTime } from './journal'
import { activeReplay, advanceReplay, parseBackup, queueOrder, replaceSession, speeds, startReplay, type Speed, type State } from './model'
import { load, save } from './store'

type View = 'replay' | 'journal' | 'review'
const navigation = [
  { id: 'replay', label: 'Replay', icon: Activity },
  { id: 'journal', label: 'Journal', icon: BookOpen },
  { id: 'review', label: 'Review', icon: ChartNoAxesCombined },
] as const

export function App() {
  const [workspace, setWorkspace] = useState<Awaited<ReturnType<typeof load>> | null>(null)
  const record = useRef(workspace)
  const saving = useRef(false)
  const [busy, setBusy] = useState(false)
  const [view, setView] = useState<View>('replay')
  const [playing, setPlaying] = useState(false)
  const [dialog, setDialog] = useState<'datasets' | 'backup' | null>(null)
  const [editId, setEditId] = useState<string | null>(null)
  const [restore, setRestore] = useState<State | null>(null)
  const [restoreReading, setRestoreReading] = useState(false)
  const [backupError, setBackupError] = useState('')
  const [filters, setFilters] = useState(emptyFilters)
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null)
  const chart = useRef<IChartApi | null>(null)

  useEffect(() => {
    let active = true
    load().then(next => {
      if (active) {
        record.current = next
        setWorkspace(next)
      }
    }).catch(() => {
      if (active) setMessage({ text: 'This browser could not open journal storage. Enable site storage and reload.', error: true })
    })
    return () => { active = false }
  }, [])

  const commit = useCallback(async (update: (state: State) => State) => {
    const current = record.current
    if (!current || saving.current) return false
    saving.current = true
    setBusy(true)
    setMessage(null)
    try {
      const next = { revision: current.revision + 1, state: update(current.state) }
      if (next.state !== current.state) {
        await save(next)
        record.current = next
        setWorkspace(next)
      }
      return true
    } catch (error) {
      setPlaying(false)
      setMessage({ error: true, text: error instanceof Error ? error.message : 'Could not save this change. Check available browser storage.' })
      return false
    } finally {
      saving.current = false
      setBusy(false)
    }
  }, [])

  const state = workspace?.state
  const replay = state && activeReplay(state)
  const ended = Boolean(replay && replay.session.cursor === replay.dataset.candles.length - 1)
  const speed = replay?.session.speed ?? 1
  const step = useCallback(() => commit(current => advanceReplay(current, () => crypto.randomUUID())), [commit])

  useEffect(() => {
    if (!playing || ended) return
    const timer = window.setInterval(() => { void step() }, 1000 / speed)
    return () => window.clearInterval(timer)
  }, [playing, ended, speed, step])

  useEffect(() => {
    if (view !== 'replay' || dialog || editId || ended || !state) return
    const keyboard = (event: KeyboardEvent) => {
      const target = event.target
      if (event.repeat || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey ||
        (target instanceof HTMLElement && target.closest('button,input,select,textarea,a,[contenteditable]'))) return
      if (event.code === 'Space') {
        event.preventDefault()
        setPlaying(value => !value)
      } else if (event.key === 'ArrowRight') {
        event.preventDefault()
        setPlaying(false)
        void step()
      }
    }
    window.addEventListener('keydown', keyboard)
    return () => window.removeEventListener('keydown', keyboard)
  }, [dialog, editId, ended, state, step, view])

  function navigate(next: View) {
    setPlaying(false)
    setView(next)
  }

  function openDialog(next: 'datasets' | 'backup') {
    setPlaying(false)
    setMessage(null)
    setBackupError('')
    setRestore(null)
    setDialog(next)
  }

  function openTrade(id: string) {
    setPlaying(false)
    setMessage(null)
    setEditId(id)
  }

  const selected = state?.trades.find(t => t.id === editId)
  const selectedSession = state?.sessions.find(s => s.id === selected?.sessionId)
  const selectedDataset = state?.datasets.find(d => d.id === selectedSession?.datasetId)

  return <div className="app">
    <a className="skip-link" href="#main">Skip to workspace</a>
    <aside className="sidebar">
      <div className="brand"><div className="brand-icon"><Activity size={24} strokeWidth={2} /></div><div><strong>Market Replay</strong><span>Trading Journal</span></div></div>
      <nav aria-label="Workspace">
        {navigation.map(({ id, label, icon: Icon }) => <button key={id} aria-current={view === id ? 'page' : undefined} onClick={() => navigate(id)}><Icon size={19} /><span>{label}</span></button>)}
      </nav>
      <button className="storage-link" onClick={() => openDialog('backup')} disabled={!state || busy}><HardDrive size={18} /><span>Backup & restore</span></button>
      <div className="local-status"><span /> Saved in this browser</div>
    </aside>
    <main id="main" className="main">
      <header className="page-header">
        <div><h1>{view === 'replay' ? 'Market replay' : view === 'journal' ? 'Trading journal' : 'Performance review'}</h1>
          <p>{view === 'replay' ? 'Practice with historical candles and simulated orders.' : view === 'journal' ? 'Review your closed trades, notes, and chart snapshots.' : 'Study the results of your simulated trades.'}</p></div>
        {view === 'replay' && <button className="button primary" onClick={() => openDialog('datasets')} disabled={!state || busy}><Plus size={18} /> New replay</button>}
      </header>
      {message && !dialog && !editId && <div className={`notice ${message.error ? 'form-error' : ''}`} role={message.error ? 'alert' : 'status'}>{message.text}</div>}
      {!state && !message && <div className="notice" role="status">Opening workspace…</div>}
      {state && replay && view === 'replay' && <ReplayWorkspace
        key={replay.session.id} state={state} replay={replay} apiRef={chart} ended={ended} playing={playing && !ended} busy={busy}
        commit={commit} setPlaying={setPlaying} step={step} pickDataset={() => openDialog('datasets')} openTrade={openTrade}
        openJournal={() => navigate('journal')} announce={text => setMessage({ text, error: false })}
      />}
      {state && view !== 'replay' && <Journal state={state} view={view} filters={filters} setFilters={setFilters} select={openTrade} />}
    </main>
    {dialog === 'datasets' && state && <DatasetDialog state={state} errorMessage={message?.error ? message.text : ''} close={() => setDialog(null)}
      create={async (dataset, start) => {
        const ok = await commit(current => startReplay(current, dataset, start, crypto.randomUUID()))
        if (ok) navigate('replay')
        return ok
      }}
      resume={async id => {
        const ok = await commit(current => ({ ...current, activeSessionId: id }))
        if (ok) navigate('replay')
        return ok
      }} />}
    {dialog === 'backup' && state && <Dialog title="Backup & restore" close={() => setDialog(null)}>
      <div className="dialog-body form-stack">
        <p className="dialog-intro">Download a copy of your datasets, replay sessions, and journal entries, including chart snapshots.</p>
        <button className="button secondary" onClick={() => downloadFile('market-replay-backup.json', JSON.stringify(state), 'application/json')}><Database size={16} /> Download JSON backup</button>
        <label>Restore a JSON backup<input type="file" accept=".json,application/json" disabled={restoreReading || busy} onChange={async e => {
          const file = e.target.files?.[0]
          setRestore(null)
          setBackupError('')
          if (!file) return
          setRestoreReading(true)
          try { setRestore(parseBackup(await file.text())) } catch (error) {
            setBackupError(error instanceof Error ? error.message : 'Could not read this backup.')
          } finally { setRestoreReading(false) }
        }} /></label>
        {restoreReading && <p role="status">Validating backup…</p>}
        {restore && <p className="field-help">{restore.sessions.length} replay sessions and {restore.trades.length} closed trades. Restoring will replace the workspace currently saved in this browser.</p>}
        {backupError && <p className="form-error" role="alert">{backupError}</p>}
        {message?.error && <p className="form-error" role="alert">{message.text}</p>}
        <button className="button primary" disabled={!restore || busy || restoreReading} onClick={async () => {
          if (restore && await commit(() => restore)) {
            setDialog(null)
            setFilters(emptyFilters)
            navigate('replay')
            setMessage({ text: 'Workspace restored.', error: false })
          }
        }}><Upload size={16} /> Replace workspace</button>
      </div>
    </Dialog>}
    {selected && selectedDataset && <TradeDialog trade={selected} symbol={selectedDataset.symbol} errorMessage={message?.error ? message.text : ''} close={() => setEditId(null)}
      save={(notes, tags) => commit(current => ({
        ...current, trades: current.trades.map(trade => trade.id === selected.id ? { ...trade, notes, tags } : trade),
      }))} />}
  </div>
}

function ReplayWorkspace({
  state, replay, ended, playing, busy, apiRef, commit, setPlaying, step, pickDataset, openTrade, openJournal, announce,
}: {
  state: State; replay: ReturnType<typeof activeReplay>; ended: boolean; playing: boolean; busy: boolean;
  apiRef: { current: IChartApi | null }; commit: (update: (state: State) => State) => Promise<boolean>;
  setPlaying: (value: boolean) => void; step: () => Promise<boolean>; pickDataset: () => void;
  openTrade: (id: string) => void; openJournal: () => void; announce: (text: string) => void;
}) {
  const { dataset, session } = replay
  const { position, pending } = session
  const candle = dataset.candles[session.cursor]
  const change = candle.close - candle.open
  const [side, setSide] = useState<'long' | 'short'>('long')
  const [quantity, setQuantity] = useState('10')
  const [feePercent, setFeePercent] = useState(String(session.feeRate))
  const [ticketError, setTicketError] = useState('')
  const fills = state.trades.filter(t => t.sessionId === session.id).reverse()
  const mostRecent = fills[0]
  const progress = (session.cursor + 1) / dataset.candles.length
  const orderDisabled = ended || busy || Boolean(pending)

  function placeOrder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const rate = Number(feePercent)
    const qty = Number(quantity)
    if (!position && (!quantity.trim() || !Number.isFinite(qty) || qty <= 0 || !feePercent.trim() || !Number.isFinite(rate) || rate < 0 || rate > 100)) {
      setTicketError('Enter a positive quantity and a fee between 0% and 100%.')
      return
    }
    setTicketError('')
    void commit(current => {
      const active = activeReplay(current).session
      const configured = position ? current : replaceSession(current, { ...active, feeRate: rate })
      return queueOrder(configured, position ? { kind: 'exit' } : { kind: 'entry', side, quantity: qty })
    })
  }

  async function capture() {
    if (!mostRecent || !apiRef.current) return
    setPlaying(false)
    if (await commit(current => {
      const snapshot = apiRef.current?.takeScreenshot(true).toDataURL('image/png')
      if (!snapshot || !snapshot.startsWith('data:image/png;base64,')) throw new Error('Could not capture the current chart.')
      return { ...current, trades: current.trades.map(t => t.id === mostRecent.id ? { ...t, snapshot } : t) }
    })) announce('Chart attached to the latest closed trade.')
  }

  return <>
    <div className="workspace-grid">
      <section className="card chart-card" aria-label="Replay chart">
        <div className="chart-header">
          <div className="instrument"><div className="instrument-icon"><Activity size={21} /></div><div><button className="instrument-select" onClick={pickDataset} disabled={busy}>{dataset.symbol} <ChevronDown size={15} /></button><p>{dataset.synthetic ? 'Synthetic demo' : 'Imported CSV'} <span>·</span> {dataset.timeframe}</p></div></div>
          <div className="chart-quote"><strong>{price(candle.close)}</strong><span className={change >= 0 ? 'gain' : 'loss'}>{pnl(change)}</span></div>
        </div>
        <div className="ohlc"><span title="Open">O <b>{price(candle.open)}</b></span><span title="High">H <b>{price(candle.high)}</b></span><span title="Low">L <b>{price(candle.low)}</b></span><span title="Close">C <b>{price(candle.close)}</b></span><span title="Volume">Vol <b>{candle.volume.toLocaleString('en-US')}</b></span></div>
        <ReplayChart dataset={dataset} session={session} trades={state.trades} apiRef={apiRef} />
        <div className="transport"><div className="transport-controls">
          <button className="icon-button control-play" aria-label={playing ? 'Pause replay' : 'Play replay'} title={playing ? 'Pause (Space)' : 'Play (Space)'} disabled={ended} onClick={() => setPlaying(!playing)}>{playing ? <Pause size={17} fill="currentColor" /> : <Play size={17} fill="currentColor" />}</button>
          <button className="icon-button control-step" aria-label="Next candle" title="Next candle (Right arrow)" disabled={ended || busy} onClick={() => { setPlaying(false); void step() }}><SkipForward size={19} /></button>
          <label className="speed"><span className="sr-only">Playback speed</span><select value={session.speed} disabled={busy} onChange={e => {
            const next = Number(e.target.value) as Speed
            if (speeds.includes(next)) void commit(current => replaceSession(current, { ...activeReplay(current).session, speed: next }))
          }}>{speeds.map(value => <option key={value} value={value}>{value}×</option>)}</select></label>
        </div><div className="replay-progress">
          <div className="progress-label"><strong>{ended ? 'Replay complete' : utcTime(candle.time) + ' UTC'}</strong><span>{session.cursor + 1} / {dataset.candles.length}</span></div>
          <progress aria-label="Candles revealed" value={progress} max={1} />
        </div></div>
      </section>
      <section className="card order-card">
        <div className="section-heading"><h2>Order ticket</h2><span className="simulation">Simulation</span></div>
        <form className="ticket form-stack" onSubmit={placeOrder}>
          {position ? <div className="position"><div><strong>Open position</strong><span className={`side-pill ${position.side}`}>{position.side}</span></div><span>{position.quantity} units at {price(position.entryPrice)}</span></div> :
            <fieldset className="side-field" disabled={orderDisabled}><legend>Side</legend><div className="segmented order-sides"><button type="button" aria-pressed={side === 'long'} onClick={() => setSide('long')}><ArrowUpRight size={17} /> Long</button><button type="button" aria-pressed={side === 'short'} onClick={() => setSide('short')}><ArrowDownRight size={17} /> Short</button></div></fieldset>}
          {!position && <>
            <label>Quantity<input type="number" step="any" inputMode="decimal" required value={quantity} onChange={e => setQuantity(e.target.value)} disabled={orderDisabled} /></label>
            <label>Fee per fill (%)<input type="number" step="any" inputMode="decimal" required min="0" max="100" value={feePercent} onChange={e => setFeePercent(e.target.value)} disabled={orderDisabled} /></label>
          </>}
          <div className="fill-rule"><span>Order type</span><strong>Market</strong></div>
          {pending && <p className="pending" role="status">{pending.kind === 'exit' ? 'Exit' : `${pending.side === 'long' ? 'Long' : 'Short'} entry`} queued for the next candle.</p>}
          {ended && <p className="field-help">{position ? 'This position remained open at the end of the session.' : 'All candles in this replay have been revealed.'}</p>}
          {ticketError && <p className="form-error" role="alert">{ticketError}</p>}
          <button className="button primary place-order" disabled={orderDisabled}>{position ? 'Close position' : 'Queue market order'}</button>
          <p className="field-help ticket-help">Orders fill at the next candle’s open.</p>
        </form>
      </section>
    </div>
    <section className="card session-log">
      <div className="section-heading"><h2>Session trades <span className="count">{fills.length}</span></h2><div className="section-actions">
        {mostRecent && <button className="button secondary compact" disabled={busy} onClick={() => void capture()}><Camera size={16} /> Attach chart to latest trade</button>}
        <button className="text-link" onClick={openJournal}>Open journal <ArrowRight size={16} /></button>
      </div></div>
      <TradeTable rows={fills.map(trade => ({ trade, symbol: dataset.symbol }))} select={openTrade} empty="Closed trades from this replay will appear here." />
    </section>
  </>
}
