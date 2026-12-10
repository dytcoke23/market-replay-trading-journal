import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Download, Upload, X } from 'lucide-react'
import { importDataset } from './csv'
import { type Dataset, type State, type Trade } from './model'
import { pnl, price, utcTime } from './journal'

export function Dialog({ title, children, close }: { title: string; children: ReactNode; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => { if (dialog.open) dialog.close() }
  }, [])

  return <dialog ref={ref} aria-label={title} onCancel={event => { event.preventDefault(); close() }}>
    <div className="dialog-head"><h2>{title}</h2><button className="icon-button" aria-label="Close dialog" onClick={close}><X size={19} /></button></div>
    {children}
  </dialog>
}

const defaultStart = (d: Dataset) => Math.min(39, d.candles.length - 2)

export function DatasetDialog({ state, errorMessage, close, create, resume }: {
  state: State; errorMessage: string; close: () => void; create: (d: Dataset, start: number) => Promise<boolean>; resume: (id: string) => Promise<boolean>
}) {
  const active = state.sessions.find(s => s.id === state.activeSessionId)!
  const initial = state.datasets.find(d => d.id === active.datasetId)!
  const [dataset, setDataset] = useState(initial)
  const [start, setStart] = useState(defaultStart(initial))
  const [mode, setMode] = useState<'library' | 'import'>('library')
  const [source, setSource] = useState<File | null>(null)
  const [symbol, setSymbol] = useState('')
  const [timeframe, setTimeframe] = useState('')
  const [parsed, setParsed] = useState(false)
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting) return
    setSubmitting(true)
    setError('')
    try {
      if (mode === 'import' && !parsed) {
        if (!source || !symbol.trim() || !timeframe.trim()) throw new Error('Choose a CSV and enter its symbol and timeframe.')
        const next = importDataset(await source.text(), { id: crypto.randomUUID(), symbol: symbol.trim(), timeframe: timeframe.trim() })
        setDataset(next)
        setStart(defaultStart(next))
        setParsed(true)
      } else if (await create(dataset, start)) close()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load this dataset.')
    } finally {
      setSubmitting(false)
    }
  }

  return <Dialog title="Set up a replay" close={close}>
    <div className="dialog-body">
      <div className="segmented"><button aria-pressed={mode === 'library'} onClick={() => { setMode('library'); setDataset(initial); setStart(defaultStart(initial)); setError('') }}>Dataset library</button><button aria-pressed={mode === 'import'} onClick={() => { setMode('import'); setParsed(false); setError('') }}><Upload size={15} /> Import CSV</button></div>
      <form className="form-stack" onSubmit={e => void submit(e)}>
        {mode === 'library' && <label>Dataset<select value={dataset.id} onChange={event => {
          const next = state.datasets.find(d => d.id === event.target.value)!
          setDataset(next)
          setStart(defaultStart(next))
        }}>{state.datasets.map(d => <option key={d.id} value={d.id}>{d.symbol} · {d.timeframe}{d.synthetic ? ' (synthetic)' : ''}</option>)}</select></label>}
        {mode === 'import' && !parsed && <>
          <div className="form-pair"><label>Symbol<input required maxLength={24} value={symbol} onChange={e => setSymbol(e.target.value)} placeholder="e.g. ACME" /></label><label>Timeframe<input required maxLength={24} value={timeframe} onChange={e => setTimeframe(e.target.value)} placeholder="e.g. 15 min" /></label></div>
          <label>OHLCV CSV<input required type="file" accept=".csv,text/csv" onChange={e => setSource(e.target.files?.[0] ?? null)} /></label>
          <a className="text-link" href={import.meta.env.BASE_URL + 'sample-ohlcv.csv'} download><Download size={15} /> Download sample CSV</a>
        </>}
        {(mode === 'library' || parsed) && <>
          {parsed && mode === 'import' && <p className="import-result">{dataset.candles.length.toLocaleString()} candles ready for {dataset.symbol}.</p>}
          <label>Starting candle<input required type="number" min="1" max={dataset.candles.length - 1} value={Number.isNaN(start) ? '' : start + 1} onChange={e => setStart(e.target.valueAsNumber - 1)} /></label>
          {dataset.candles[start] && <p className="field-help">{utcTime(dataset.candles[start].time)} UTC · {dataset.candles.length.toLocaleString()} candles available</p>}
        </>}
        {error && <p className="form-error" role="alert">{error}</p>}
        {errorMessage && <p className="form-error" role="alert">{errorMessage}</p>}
        <button className="button primary" disabled={submitting}>{mode === 'import' && !parsed ? 'Validate CSV' : 'Start replay'}</button>
      </form>
      {mode === 'library' && state.sessions.length > 1 && <div className="session-picker"><h3>Saved sessions</h3>{[...state.sessions].reverse().map(s => {
        const d = state.datasets.find(item => item.id === s.datasetId)!
        return <button key={s.id} className="saved-session" disabled={s.id === state.activeSessionId || submitting} onClick={async () => {
          setSubmitting(true)
          try { if (await resume(s.id)) close() } finally { setSubmitting(false) }
        }}><span><strong>{d.symbol}</strong><small>{utcTime(d.candles[s.start].time)} UTC</small></span><span>{s.id === state.activeSessionId ? 'Active' : 'Resume'}</span></button>
      })}</div>}
    </div>
  </Dialog>
}

export function TradeDialog({ trade, symbol, errorMessage, close, save }: {
  trade: Trade; symbol: string; errorMessage: string; close: () => void; save: (notes: string, tags: string[]) => Promise<boolean>
}) {
  const [notes, setNotes] = useState(trade.notes)
  const [tags, setTags] = useState(trade.tags.join(', '))
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  return <Dialog title={`${symbol} trade`} close={close}>
    <form className="dialog-body form-stack" onSubmit={async e => {
      e.preventDefault()
      if (submitting) return
      const list = [...new Set(tags.split(',').map(tag => tag.trim()).filter(Boolean))]
      if (list.length > 20 || list.some(tag => tag.length > 40)) {
        setError('Use up to 20 tags with 40 characters per tag.')
        return
      }
      setError('')
      setSubmitting(true)
      try { if (await save(notes, list)) close() } finally { setSubmitting(false) }
    }}>
      <dl className="trade-summary">
        <div><dt>Side / quantity</dt><dd className="capitalize">{trade.side} · {trade.quantity}</dd></div>
        <div><dt>Net P&L</dt><dd className={trade.net < 0 ? 'loss' : 'gain'}>{pnl(trade.net)}</dd></div>
        <div><dt>Entry / exit</dt><dd>{price(trade.entryPrice)} / {price(trade.exitPrice)}</dd></div>
        <div><dt>Entry / exit fee</dt><dd>{price(trade.entryFee)} / {price(trade.exitFee)}</dd></div>
      </dl>
      <label>Notes<textarea rows={4} maxLength={10000} value={notes} onChange={e => setNotes(e.target.value)} placeholder="What was your setup? What would you do differently?" /></label>
      <label>Tags<input value={tags} onChange={e => setTags(e.target.value)} placeholder="Separate tags with commas" maxLength={840} /></label>
      {trade.snapshot && <figure className="snapshot"><img src={trade.snapshot} alt="Chart attached to this trade" /><figcaption><a className="text-link" href={trade.snapshot} download={`trade-${trade.id}.png`}><Download size={15} /> Download chart</a></figcaption></figure>}
      {error && <p className="form-error" role="alert">{error}</p>}
      {errorMessage && <p className="form-error" role="alert">{errorMessage}</p>}
      <button className="button primary" disabled={submitting}>Save journal entry</button>
    </form>
  </Dialog>
}
