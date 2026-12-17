import { UNOPENED_SHELF_MONTHS, agoText, formatDate, todayIso, tooOldUnopened, useBy } from '../dates'
import { Bomb } from './Bomb'
import { useEffect, useMemo, useRef, useState, type TouchEvent } from 'react'
import { api } from '../api'
import { renderProductCard } from '../cards'
import { itemGroup, type Product } from '../types'
import { matchColor, matchPalette } from '../match'
import { isMulti } from '../layout'
import FinishLayer from './FinishLayer'
import PaletteGrid from './PaletteGrid'
import Sheet from './Sheet'
import SwatchCard from './SwatchCard'
import SaveImageOverlay from './SaveImageOverlay'
import { go } from '../App'

export function formatPrice(price?: number | null, currency?: string | null) {
  if (price == null) return null
  const sym = !currency || currency === 'USD' || currency === 'CAD' ? '$' : currency === 'CNY' || currency === 'JPY' ? '¥'
    : currency === 'EUR' ? '€' : currency === 'GBP' ? '£' : currency === 'KRW' ? '₩' : currency + ' '
  return sym + (Number.isInteger(price) ? price : price.toFixed(2))
}

/** Where this item sits in the list it was opened from, for swiping to the previous/next one */
export interface DetailNav {
  index: number
  total: number
  onPrev?: () => void
  onNext?: () => void
}

export default function DetailSheet({ p, onClose, onDeleted, onChanged, nav, others, onPick }: {
  p: Product
  onClose: () => void
  onDeleted: () => void
  /** reload the list after a change made here (the heart) */
  onChanged?: () => Promise<void>
  nav?: DetailNav
  /** the rest of the collection, for "Close in your collection" */
  others?: Product[] | null
  /** open another item (tapping a close match) */
  onPick?: (id: string) => void
}) {
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState(false)
  const [card, setCard] = useState<string | null>(null)
  const [making, setMaking] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // heart / bomb: shown right away; the saved value catches up after the list reloads
  const [mark, setMark] = useState({ favorite: !!p.favorite, bomb: !!p.bomb })
  useEffect(() => setMark({ favorite: !!p.favorite, bomb: !!p.bomb }), [p.id, p.favorite, p.bomb])
  /** save a few fields of this item right from the details */
  const patch = async (changes: Partial<Product>, what: string) => {
    setError(null)
    const { id: _id, createdAt: _c, updatedAt: _u, ...input } = p
    await api.update(p.id, { ...input, ...changes }).catch(e => { throw new Error((e as Error).message || `Couldn't save ${what}`) })
    await onChanged?.()
  }
  // a heart and a bomb don't go together: setting one clears the other
  const toggleMark = async (k: 'favorite' | 'bomb') => {
    const before = mark
    const next = { favorite: false, bomb: false, [k]: !mark[k] }
    setMark(next)
    try { await patch(next, k === 'favorite' ? 'the heart' : 'the mark') }
    catch (e) { setMark(before); setError((e as Error).message) }
  }

  // using it up: one fewer; the next one starts unopened. The last one asks what to do.
  const qty = p.quantity ?? 1
  const [lastOne, setLastOne] = useState(false)
  const [usageBusy, setUsageBusy] = useState(false)
  const usage = async (changes: Partial<Product>) => {
    setUsageBusy(true)
    try { await patch(changes, 'this'); setLastOne(false) }
    catch (e) { setError((e as Error).message) }
    finally { setUsageBusy(false) }
  }
  const usedOne = () => (qty > 1 ? usage({ quantity: qty - 1, openedOn: null }) : setLastOne(true))
  const orig = formatPrice(p.originalPrice, p.currency)
  const paid = formatPrice(p.paidPrice, p.currency)
  const saved = p.originalPrice && p.paidPrice != null && p.paidPrice < p.originalPrice
    ? Math.round((1 - p.paidPrice / p.originalPrice) * 100) : null
  const use = useBy(p.openedOn, p.paoMonths)

  // Swipe left/right to the next/previous item in the list (the sheet itself stays open)
  const paneRef = useRef<HTMLDivElement>(null)
  const swipe = useRef<{ x: number; y: number; t: number } | null>(null)
  const [dir, setDir] = useState<'from-right' | 'from-left' | null>(null)
  const goPrev = () => { if (nav?.onPrev) { setDir('from-left'); nav.onPrev() } }
  const goNext = () => { if (nav?.onNext) { setDir('from-right'); nav.onNext() } }
  const onTouchStart = (e: TouchEvent) => {
    const t = e.touches[0]
    swipe.current = e.touches.length === 1 ? { x: t.clientX, y: t.clientY, t: Date.now() } : null
  }
  const onTouchEnd = (e: TouchEvent) => {
    const s = swipe.current
    swipe.current = null
    if (!s || !nav) return
    const t = e.changedTouches[0]
    const dx = t.clientX - s.x, dy = t.clientY - s.y
    if (Date.now() - s.t > 600 || Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.5) return
    if (dx < 0) goNext(); else goPrev()
  }
  // a different item: start fresh (no half-confirmed delete, old error) and back at the top
  useEffect(() => {
    setConfirm(false); setError(null); setLastOne(false)
    paneRef.current?.closest('.sheet')?.scrollTo({ top: 0 })
  }, [p.id])

  const del = async () => {
    if (!confirm) { setConfirm(true); return }
    setBusy(true); setError(null)
    try {
      await api.remove(p.id)
      onDeleted()
    } catch (e) {
      setError((e as Error).message || "Couldn't delete this item")
      setConfirm(false)
    } finally {
      setBusy(false)
    }
  }

  const makeCard = async () => {
    setMaking(true); setError(null)
    try { setCard(await renderProductCard(p)) }
    catch (e) { setError((e as Error).message || "Couldn't make the card") }
    finally { setMaking(false) }
  }

  if (card)
    return <SaveImageOverlay src={card} fileName={`${[p.brand, p.shadeName || p.name].filter(Boolean).join('-').replace(/\s+/g, '-')}.png`}
      onClose={() => setCard(null)} />

  return (
    <Sheet onClose={onClose}>
      <div ref={paneRef} key={p.id} className={'d-pane' + (dir ? ' ' + dir : '')}
        onAnimationEnd={() => setDir(null)} onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
      <button type="button" className={'d-fav' + (mark.favorite ? ' on' : '')} onClick={() => toggleMark('favorite')}
        aria-pressed={mark.favorite} aria-label={mark.favorite ? 'Remove from favorites' : 'Add to favorites'}>
        <Heart filled={mark.favorite} />
      </button>
      <button type="button" className={'d-fav d-bomb' + (mark.bomb ? ' on' : '')} onClick={() => toggleMark('bomb')}
        aria-pressed={mark.bomb} aria-label={mark.bomb ? 'Unmark 踩雷' : 'Mark as 踩雷 (not for me)'} title="踩雷: not for me">
        <Bomb />
      </button>
      {nav && nav.total > 1 && (
        <div className="d-nav">
          <button type="button" aria-label="Previous item" disabled={!nav.onPrev} onClick={goPrev}>‹</button>
          <span>{nav.index + 1} / {nav.total}</span>
          <button type="button" aria-label="Next item" disabled={!nav.onNext} onClick={goNext}>›</button>
        </div>
      )}
      {/* without a color card the card itself shows the photo, so don't repeat it */}
      {p.imagePath && !p.noColor && <ProductPhoto key={p.imagePath} src={p.imagePath} />}
      <SwatchCard p={p} />

      <CloseMatches p={p} others={others} onPick={onPick} />

      {(p.channel || orig || paid || p.notes || p.openedOn || p.batchCode || p.manufacturedOn || p.paoMonths || qty !== 1) && (
        <dl className="kv">
          {qty !== 1 && <><dt>Have</dt><dd>{qty === 0 ? <span className="sub-val">Used up</span> : <>{qty} <span className="sub-val">· {p.openedOn ? `1 open + ${qty - 1} unopened` : 'all unopened'}</span></>}</dd></>}
          {p.channel && <><dt>Bought at</dt><dd>{p.channel}</dd></>}
          {orig && <><dt>Original</dt><dd>{orig}</dd></>}
          {paid && <><dt>Paid</dt><dd>{paid}{saved ? <span className="saved"> {saved}% off</span> : null}</dd></>}
          {p.openedOn && <><dt>Opened</dt><dd>{formatDate(p.openedOn)} <span className="sub-val">· {agoText(p.openedOn)}</span></dd></>}
          {p.paoMonths && !p.openedOn && <><dt>After opening</dt><dd>Good for {p.paoMonths} months</dd></>}
          {use && <><dt>Use by</dt><dd className={'use-by ' + use.level}>{use.text}</dd></>}
          {p.manufacturedOn && (
            <><dt>Made</dt><dd>{formatDate(p.manufacturedOn)} <span className="sub-val">· {agoText(p.manufacturedOn)}</span>
              {tooOldUnopened(p.manufacturedOn, p.openedOn) && <span className="use-by soon"> · over {UNOPENED_SHELF_MONTHS / 12} years, check it before use</span>}</dd></>
          )}
          {p.batchCode && <><dt>Batch</dt><dd className="mono">{p.batchCode}</dd></>}
          {p.notes && <><dt>Notes</dt><dd className="notes">{p.notes}</dd></>}
        </dl>
      )}

      {/* using it: start the next one, finish one */}
      {qty > 0 && (
        <div className="row usage-actions">
          {!p.openedOn && <button className="btn" disabled={usageBusy} onClick={() => usage({ openedOn: todayIso() })}>Opened today</button>}
          {(p.openedOn || qty > 1) && <button className="btn" disabled={usageBusy} onClick={usedOne}>Used one up</button>}
        </div>
      )}
      {lastOne && (
        <div className="last-one">
          <div>That was the last one. Keep it in your list?</div>
          <div className="row">
            <button className="btn" disabled={usageBusy} onClick={() => usage({ quantity: 0, openedOn: null })}>Keep, mark used up</button>
            <button className="btn danger" disabled={usageBusy} onClick={() => { setLastOne(false); setConfirm(true) }}>Delete it</button>
          </div>
          <button className="link-btn small" onClick={() => setLastOne(false)}>Cancel</button>
        </div>
      )}
      {qty === 0 && (
        <button className="btn" style={{ width: '100%', marginBottom: 10 }} disabled={usageBusy}
          onClick={() => usage({ quantity: 1, openedOn: null })}>Bought it again</button>
      )}

      {!p.imagePath && (
        <button className="btn primary" style={{ width: '100%', marginBottom: 10 }} onClick={() => go(`/image/${p.id}`)}>
          {p.noColor ? 'Find a picture' : <>Find a picture &amp; make the color card</>}
        </button>
      )}
      <button className="btn" style={{ width: '100%', marginBottom: 10 }} onClick={makeCard} disabled={making}>
        {making ? <span className="spinner" /> : p.noColor ? 'Save card as image' : 'Save color card as image'}
      </button>
      {error && <div className="err" style={{ textAlign: 'center', marginBottom: 10 }}>{error}</div>}
      <div className="row">
        <button className={'btn danger' + (confirm ? ' confirm' : '')} onClick={del} disabled={busy}>
          {confirm ? 'Confirm delete' : 'Delete'}
        </button>
        <button className="btn primary" onClick={() => go(`/edit/${p.id}`)}>Edit</button>
      </div>
      </div>
    </Sheet>
  )
}

export function Heart({ filled, size = 22 }: { filled: boolean; size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true"
      fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" strokeLinejoin="round">
      <path d="M12 20.5s-7.5-4.6-9.3-9.2C1.4 8 3.4 4.5 7 4.5c2 0 3.6 1.1 5 3 1.4-1.9 3-3 5-3 3.6 0 5.6 3.5 4.3 6.8-1.8 4.6-9.3 9.2-9.3 9.2z" />
    </svg>
  )
}

/**
 * The four items in your own makeup whose color is nearest to this one (one color: nearest pan of anything;
 * a palette: the palettes that look most alike). "See all" opens Find by color with these colors.
 */
function CloseMatches({ p, others, onPick }: { p: Product; others?: Product[] | null; onPick?: (id: string) => void }) {
  const hexes = p.noColor ? [] : p.swatches.map(s => s.hex).filter((h): h is string => !!h)
  const multi = !p.noColor && isMulti(p)
  const close = useMemo(() => {
    if (!others || !hexes.length || itemGroup(p) !== 'makeup') return []
    const pool = others.filter(o => o.id !== p.id && itemGroup(o) === 'makeup' && o.quantity !== 0)
    if (multi) return matchPalette(hexes, pool.filter(o => isMulti(o)), 4).filter(m => m.score > .35).map(m => ({ p: m.p, hex: null as string | null, pan: -1 }))
    return matchColor(hexes[0], pool, 4, 12).map(m => ({ p: m.p, hex: m.hex, pan: m.pan }))
  }, [p, others]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!close.length) return null
  return (
    <section className="close">
      <div className="close-head">
        <span className="cap-label">Close in your collection</span>
        <button type="button" className="cap-link" onClick={() => go(`/match?hex=${hexes.map(h => h.replace('#', '')).join(',')}`)}>See all</button>
      </div>
      <div className="close-row">
        {close.map(m => (
          <button key={m.p.id} type="button" className="close-item" onClick={() => onPick?.(m.p.id)}>
            <span className={'close-sw' + (m.hex ? '' : ' pal')} style={m.hex ? { background: m.hex } : undefined}>
              {m.hex ? <FinishLayer finish={m.p.swatches[m.pan]?.finish} /> : <PaletteGrid p={m.p} />}
            </span>
            <span className="close-name">{m.p.shadeName || m.p.name}</span>
            <span className="close-brand">{m.p.brand}</span>
          </button>
        ))}
      </div>
    </section>
  )
}

/**
 * The product photo above the color card. Its box has a fixed height from the start, so the card below
 * doesn't jump down when a picture that isn't cached yet arrives; the picture fades in instead.
 */
function ProductPhoto({ src }: { src: string }) {
  const [loaded, setLoaded] = useState(false)
  return (
    <div className={'d-photo' + (loaded ? ' loaded' : '')}>
      <img src={src} alt="" decoding="async"
        ref={el => { if (el?.complete && el.naturalWidth && !loaded) setLoaded(true) }}
        onLoad={() => setLoaded(true)} />
    </div>
  )
}
