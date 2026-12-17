import FinishLayer from '../components/FinishLayer'
import { useEffect, useMemo, useRef, useState, type TouchEvent } from 'react'
import { GROUPS, categoriesIn, categoryOf, itemGroup, type Group, type Product } from '../types'
import { lifeStatus } from '../dates'
import { Bomb } from '../components/Bomb'
import { colorSortKey } from '../color'
import PaletteGrid from '../components/PaletteGrid'
import { isMulti } from '../layout'
import DetailSheet, { formatPrice, Heart } from '../components/DetailSheet'
import Sheet from '../components/Sheet'
import { go } from '../App'

type Sort = 'hue' | 'new' | 'brand' | 'use'
/** home filter: everything, only hearted, or only the 踩雷 ones */
type Filter = 'all' | 'fav' | 'bomb'
type View = 'cards' | 'list'

const words = (s?: string | null) => (s ?? '').toLowerCase().split(/[^a-z0-9\u00c0-\u024f\u4e00-\u9fff#]+/).filter(Boolean)

/**
 * Search: every word you type must be the start of a word in the brand, product, shade or pan names
 * ("mac" finds MAC but not Chanel bought at Macy's; "ruby w" finds Ruby Woo). Brand also matches as a
 * whole phrase ("makeup by" → Makeup by Mario).
 */
function matches(p: Product, query: string) {
  const fields = [p.brand, p.name, p.shadeName, ...p.swatches.map(s => s.label)]
  const all = fields.flatMap(words)
  if ((p.brand ?? '').toLowerCase().startsWith(query)) return true
  return words(query).every(q => all.some(w => w.startsWith(q)))
}

const store = {
  get(k: string) { try { return localStorage.getItem(k) } catch { return null } },
  set(k: string, v: string) { try { localStorage.setItem(k, v) } catch { /* ignore */ } },
}

export default function ListPage({ items: allItems, error, category, group: groupParam, openItem, onChanged }: {
  items: Product[] | null
  error: string | null
  category?: string
  /** makeup or skincare (from ?g=); otherwise the category's group, or the one used last */
  group?: Group
  /** item to show right away (e.g. coming from a "you already have this" prompt) */
  openItem?: string
  onChanged: () => Promise<void>
}) {
  // Makeup or Skincare: each has its own categories, sort and view (remembered on this device)
  // an item opened by link (?open=) brings its own half along
  const opening = openItem ? allItems?.find(p => p.id === openItem) : undefined
  const group: Group = category && category !== 'all' ? itemGroup({ category })
    : groupParam ?? (opening ? itemGroup(opening) : store.get('group') === 'skincare' ? 'skincare' : 'makeup')
  useEffect(() => store.set('group', group), [group])
  const skin = group === 'skincare'
  const cats = categoriesIn(group)
  const items = useMemo(() => allItems?.filter(p => itemGroup(p) === group) ?? null, [allItems, group])

  /** only hearted / only 踩雷 items (in whichever category is selected); remembered on this device */
  const [filter, setFilter] = useState<Filter>(() => {
    const f = store.get('filter')
    return f === 'fav' || f === 'bomb' ? f : store.get('favOnly') === '1' ? 'fav' : 'all'
  })
  const toggleFilter = (f: Filter) => setFilter(cur => { const next = cur === f ? 'all' : f; store.set('filter', next); return next })
  const favOnly = filter === 'fav'
  const passes = (p: Product) => filter === 'all' || (filter === 'fav' ? !!p.favorite : !!p.bomb)

  // chip counts follow the filter
  const counts = useMemo(() => {
    const m: Record<string, number> = {}
    for (const p of items ?? []) if (passes(p)) m[p.category] = (m[p.category] ?? 0) + 1
    return m
  }, [items, filter]) // eslint-disable-line react-hooks/exhaustive-deps

  const cat = category ?? 'all'
  const total = items?.length ?? 0
  const allCount = (items ?? []).filter(passes).length
  const [q, setQ] = useState('')
  const sortKey = skin ? 'sort-skincare' : 'sort'
  const readSort = (): Sort => {
    const s = store.get(sortKey) as Sort | null
    return skin ? (s === 'new' || s === 'brand' ? s : 'use') : s === 'new' || s === 'brand' ? s : 'hue'
  }
  const [sort, setSortState] = useState<Sort>(readSort)
  const setSort = (s: Sort) => { setSortState(s); store.set(sortKey, s) }
  const viewKey = skin ? 'view-skincare' : 'view'
  const readView = (): View => { const v = store.get(viewKey); return v === 'list' || v === 'cards' ? v : 'list' }
  const [view, setView] = useState<View>(readView)
  const changeView = (v: View) => { setView(v); store.set(viewKey, v) }
  // switching between makeup and skincare: that half's own sort and view
  useEffect(() => { setSortState(readSort()); setView(readView()) }, [group]) // eslint-disable-line react-hooks/exhaustive-deps
  const [openId, setOpenId] = useState<string | null>(openItem ?? null)
  useEffect(() => { if (openItem) setOpenId(openItem) }, [openItem])
  const [adding, setAdding] = useState(false)

  const visible = useMemo(() => {
    const kw = q.trim().toLowerCase()
    let list = (items ?? []).filter(p => (cat === 'all' || p.category === cat) && passes(p))
    if (kw) list = list.filter(p => matches(p, kw))
    const sorted = [...list]
    // skincare: what needs using first (expired, then running out soonest), unopened and used-up last
    if (sort === 'use') sorted.sort((a, b) => lifeStatus(a).order - lifeStatus(b).order || a.brand.localeCompare(b.brand))
    if (sort === 'hue') sorted.sort((a, b) => (a.noColor ? 1 : 0) - (b.noColor ? 1 : 0) || colorSortKey(a.swatches.map(s => s.hex)) - colorSortKey(b.swatches.map(s => s.hex)))
    if (sort === 'brand') sorted.sort((a, b) => a.brand.localeCompare(b.brand) || (a.shadeName ?? '').localeCompare(b.shadeName ?? ''))
    // 'new': the backend already returns newest first
    return sorted
  }, [items, cat, q, sort, filter]) // eslint-disable-line react-hooks/exhaustive-deps

  // searching: how many matches are in the other half (makeup ↔ skincare)
  const other: Group = skin ? 'makeup' : 'skincare'
  const otherMatches = useMemo(() => {
    const kw = q.trim().toLowerCase()
    return kw ? (allItems ?? []).filter(p => itemGroup(p) === other && matches(p, kw)).length : 0
  }, [allItems, q, other])
  const switchGroup = (g: Group) => go(`/?g=${g}`)

  const open = allItems?.find(p => p.id === openId)
  // position in the list as shown (current category, search and sort), for swiping between items
  const openIndex = open ? visible.findIndex(p => p.id === open.id) : -1
  // fetch the photos of the items on either side now, so swiping to them doesn't wait for the picture
  useEffect(() => {
    if (openIndex < 0) return
    for (const p of [visible[openIndex - 1], visible[openIndex + 1]])
      if (p?.imagePath && !p.noColor) new Image().src = p.imagePath
  }, [openIndex, visible])

  // Swipe left/right on the list to go to the next/previous category (same order as the chips)
  const swipeStart = useRef<{ x: number; y: number; t: number } | null>(null)
  const [slide, setSlide] = useState<'from-right' | 'from-left' | null>(null)
  const onTouchStart = (e: TouchEvent) => {
    const t = e.touches[0]
    const target = e.target as Element
    // not with two fingers, not from the screen edges (Safari's back/forward swipe), not on the chip row
    // (it scrolls sideways itself), form fields, or an open sheet
    if (e.touches.length !== 1 || t.clientX < 24 || t.clientX > window.innerWidth - 24
      || target.closest('.chips, .sheet, .scrim, input, select, textarea')) { swipeStart.current = null; return }
    swipeStart.current = { x: t.clientX, y: t.clientY, t: Date.now() }
  }
  const onTouchEnd = (e: TouchEvent) => {
    const s = swipeStart.current
    swipeStart.current = null
    if (!s || open || adding) return
    const t = e.changedTouches[0]
    const dx = t.clientX - s.x, dy = t.clientY - s.y
    // a quick, clearly sideways swipe; anything else is scrolling
    if (Date.now() - s.t > 600 || Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.5) return
    const order = ['all', ...cats.map(c => c.key)]
    const i = Math.max(0, order.indexOf(cat))
    const next = order[i + (dx < 0 ? 1 : -1)]
    if (!next) return
    setSlide(dx < 0 ? 'from-right' : 'from-left')
    // replace, not push: swiping through categories shouldn't fill the back history
    location.replace('#' + (next === 'all' ? `/?g=${group}` : `/?c=${next}`))
  }

  // the masthead numbers: makeup shows its biggest categories and top brand; skincare what needs attention
  const stats = useMemo(() => {
    const list = items ?? []
    const brandCount = new Map<string, number>()
    for (const p of list) if (p.brand) brandCount.set(p.brand, (brandCount.get(p.brand) ?? 0) + 1)
    const cells: { value: string | number; label: string; tone?: string }[] = []
    if (skin) {
      const st = list.map(p => lifeStatus(p))
      cells.push({ value: st.filter(x => x.level === 'past').length, label: 'Expired', tone: 'past' })
      cells.push({ value: st.filter(x => x.level === 'soon').length, label: 'Use soon', tone: 'soon' })
      cells.push({ value: list.reduce((n, p) => n + Math.max(0, (p.quantity ?? 1) - 1), 0), label: 'Backups' })
      cells.push({ value: list.filter(p => p.openedOn && p.quantity !== 0).length, label: 'Open' })
    } else {
      const top = cats.map(c => ({ c, n: list.filter(p => p.category === c.key).length })).filter(x => x.n > 0)
        .sort((a, b) => b.n - a.n).slice(0, 3)
      for (const t of top) cells.push({ value: t.n, label: t.c.label })
      const best = [...brandCount].sort((a, b) => b[1] - a[1])[0]
      if (best) cells.push({ value: best[0], label: `Top · ${best[1]}` })
    }
    return { brands: brandCount.size, cells }
  }, [items, skin]) // eslint-disable-line react-hooks/exhaustive-deps

  // keep the selected chip in view when the category changes (by swipe or tap).
  // Scroll only the chip row: scrollIntoView would also scroll the page itself (sideways and up/down).
  useEffect(() => {
    const row = document.querySelector<HTMLElement>('.chips')
    const chip = row?.querySelector<HTMLElement>('.chip.on')
    if (!row || !chip) return
    row.scrollTo({ left: chip.offsetLeft - row.offsetLeft - (row.clientWidth - chip.offsetWidth) / 2, behavior: 'smooth' })
  }, [cat, group])

  return (
    <div className="app" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
      {/* masthead: scrolls away; the tabs, chips and search below stay pinned */}
      <div className="masthead">
        <div className="mh-eyebrow">The collection</div>
        <h1 className="mh-title">Vanity</h1>
        <div className="mh-sub">{total} {total === 1 ? 'item' : 'items'} · {stats.brands} {stats.brands === 1 ? 'brand' : 'brands'}</div>
        <div className="mh-rule" aria-hidden="true"><span>✦</span></div>
        {stats.cells.length > 0 && (
          <div className="mh-stats">
            {stats.cells.map(c => (
              <div key={c.label} className={'mh-stat' + (c.tone ? ' ' + c.tone : '')}>
                <div className="v">{c.value}</div><div className="l">{c.label}</div>
              </div>
            ))}
          </div>
        )}
      </div>
      <header className="top">
        <div className="group-tabs" role="tablist" aria-label="Makeup or skincare">
          {GROUPS.map(g => (
            <button key={g.key} type="button" role="tab" aria-selected={g.key === group} className={g.key === group ? 'on' : ''}
              onClick={() => g.key !== group && switchGroup(g.key)}>{g.label}</button>
          ))}
        </div>
        <nav className="chips">
          <button className={'chip' + (cat === 'all' ? ' on' : '')} onClick={() => go(`/?g=${group}`)}>
            All{allCount ? <span className="n">{allCount}</span> : null}
          </button>
          {cats.map(c => (
            <button key={c.key} className={'chip' + (c.key === cat ? ' on' : '')} onClick={() => go(`/?c=${c.key}`)}>
              {c.label}{counts[c.key] ? <span className="n">{counts[c.key]}</span> : null}
            </button>
          ))}
        </nav>
        <div className="tools">
          <input className="search" placeholder={skin ? 'Search skincare' : 'Search brand, name, shade'} value={q} onChange={e => setQ(e.target.value)} type="search" />
          <button type="button" className={'fav-filter' + (favOnly ? ' on' : '')} onClick={() => toggleFilter('fav')}
            aria-pressed={favOnly} aria-label="Only items with a heart" title="Only items with a heart">
            <Heart filled={favOnly} size={18} />
          </button>
          <button type="button" className={'fav-filter bomb' + (filter === 'bomb' ? ' on' : '')} onClick={() => toggleFilter('bomb')}
            aria-pressed={filter === 'bomb'} aria-label="Only items that weren't for me" title="Only 踩雷 items (not for me)">
            <Bomb size={18} />
          </button>
          <select className="select" value={sort} onChange={e => setSort(e.target.value as Sort)}>
            {skin ? <option value="use">Use-by</option> : <option value="hue">By color</option>}
            <option value="new">Newest</option>
            <option value="brand">By brand</option>
          </select>
          <div className="view-toggle" role="group" aria-label="View">
            <button type="button" className={view === 'cards' ? 'on' : ''} aria-label="View as cards" aria-pressed={view === 'cards'}
              onClick={() => changeView('cards')}>
              <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor">
                <rect x="3" y="3" width="8" height="8" rx="2" /><rect x="13" y="3" width="8" height="8" rx="2" />
                <rect x="3" y="13" width="8" height="8" rx="2" /><rect x="13" y="13" width="8" height="8" rx="2" />
              </svg>
            </button>
            <button type="button" className={view === 'list' ? 'on' : ''} aria-label="View as list" aria-pressed={view === 'list'}
              onClick={() => changeView('list')}>
              <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor">
                <rect x="3" y="4" width="5" height="5" rx="1.5" /><rect x="10" y="5.5" width="11" height="2" rx="1" />
                <rect x="3" y="15" width="5" height="5" rx="1.5" /><rect x="10" y="16.5" width="11" height="2" rx="1" />
              </svg>
            </button>
          </div>
        </div>
      </header>

      <div key={group + cat} className={'swipe-pane' + (slide ? ' ' + slide : '')} onAnimationEnd={() => setSlide(null)}>
      {error && <div className="empty">Can't reach the server: {error}</div>}
      {!error && items === null && <div className="empty">Loading…</div>}
      {!error && items && cats.length === 0 && (
        <div className="empty">
          <div className="big">🧴</div>
          No {group} categories yet.
          <div style={{ marginTop: 14 }}><button className="btn primary" onClick={() => go('/settings')}>Set up {group} categories</button></div>
        </div>
      )}
      {!error && items && cats.length > 0 && visible.length === 0 && (
        <div className="empty">
          <div className="big">{filter === 'fav' && !q ? '♡' : filter === 'bomb' && !q ? '💣' : '🫙'}</div>
          {q ? 'No matches'
            : filter === 'fav' ? <>No hearts here yet. Open an item and tap ♡ to mark it as a favorite.</>
            : filter === 'bomb' ? <>Nothing marked as 踩雷 here. Open an item and tap the bomb when something wasn't for you.</>
            : 'Nothing here yet. Tap + to add one.'}
        </div>
      )}
      {otherMatches > 0 && (
        <button className="other-hint" onClick={() => switchGroup(other)}>
          {otherMatches} {otherMatches === 1 ? 'match' : 'matches'} in {other === 'skincare' ? 'Skincare' : 'Makeup'} ›
        </button>
      )}

      {visible.length > 0 && skin && view === 'list' && (
        <div className="skin-rows">
          {visible.map(p => <SkinRow key={p.id} p={p} onOpen={() => setOpenId(p.id)} />)}
        </div>
      )}

      {visible.length > 0 && !skin && view === 'list' && (
        <div className="list-rows">
          {visible.map(p => {
            const price = formatPrice(p.paidPrice ?? p.originalPrice, p.currency)
            return (
              <button key={p.id} className={'list-row' + (p.bomb ? ' is-bomb' : '')} onClick={() => setOpenId(p.id)}>
                <RowSwatch p={p} />
                <span className="lr-text">
                  <span className="lr-brand">{p.brand}</span>
                  <span className="lr-shade">{p.favorite && <span className="fav-mark"><Heart filled size={13} /></span>}{p.bomb && <span className="bomb-mark"><Bomb size={13} /></span>}{p.shadeName || p.name}<Qty p={p} /></span>
                  {p.shadeName && p.name && <span className="lr-name">{p.name}</span>}
                </span>
                {(price || cat === 'all') && (
                  <span className="lr-meta">
                    {price && <span className="lr-price">{price}</span>}
                    {cat === 'all' && <span className="lr-cat">{categoryOf(p.category).label}</span>}
                  </span>
                )}
              </button>
            )
          })}
        </div>
      )}

      {visible.length > 0 && view === 'cards' && (
        <div className="cards">
          {visible.map(p => {
            // no color card (clear products): show the product photo instead
            const multi = !p.noColor && isMulti(p)
            const hex = p.noColor ? null : p.swatches[0]?.hex
            return (
              <button key={p.id} className={'item-card' + (p.bomb ? ' is-bomb' : '')} onClick={() => setOpenId(p.id)}
                title={[p.brand, p.name, p.shadeName].filter(Boolean).join(' · ')}>
                {/* Home shows the color card: one block of color, or the palette in its real layout */}
                <div className={'ic-img' + (multi ? ' pal' : '')}
                  style={!multi && hex ? { background: hex } : undefined}>
                  {!multi && hex && <FinishLayer finish={p.swatches[0]?.finish} />}
                  {multi
                    ? <div className="ic-pal"><PaletteGrid p={p} /></div>
                    : !hex && (p.imagePath
                      ? <img src={p.imagePath} alt="" loading="lazy" />
                      : <span className="ic-empty">{p.noColor ? 'No picture yet' : 'No color yet'}</span>)}
                  {p.imagePath && (multi || hex) && <img className="ic-thumb" src={p.imagePath} alt="" loading="lazy" />}
                  {p.favorite && <span className="ic-fav" aria-label="Favorite"><Heart filled size={15} /></span>}
                  {p.bomb && <span className="ic-fav ic-bomb" aria-label="Not for me"><Bomb size={15} /></span>}
                </div>
                <div className="ic-text">
                  <div className="ic-brand">{p.brand}</div>
                  <div className="ic-shade">{p.shadeName || p.name}<Qty p={p} /></div>
                  {p.shadeName && p.name && <div className="ic-name">{p.name}</div>}
                </div>
              </button>
            )
          })}
        </div>
      )}

      </div>

      <nav className="tabbar" aria-label="Main">
        <button type="button" className="on" aria-current="page" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}>
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="3" /><path d="M4 10h16M4 15h16" /></svg>
          <span>Collection</span>
        </button>
        <button type="button" onClick={() => go('/match')}>
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M14.5 4.5l5 5" /><path d="M16.8 2.2a2.1 2.1 0 013 3l-2.3 2.3-3-3z" /><path d="M14.5 6.5L5 16v3h3l9.5-9.5" /></svg>
          <span>Match</span>
        </button>
        <button type="button" className="tb-add" aria-label="Add" onClick={() => setAdding(true)}>
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
        </button>
        <button type="button" onClick={() => go(skin ? '/chart?c=all' : `/chart?c=${cat}${favOnly ? '&fav=1' : ''}`)}>
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="3" /><path d="M3 10h18M9 10v10M15 10v10" /></svg>
          <span>Charts</span>
        </button>
        <button type="button" onClick={() => go(skin ? '/settings?g=skincare' : '/settings')}>
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="3" /><path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M5.6 18.4l1.8-1.8M16.6 7.4l1.8-1.8" /></svg>
          <span>Settings</span>
        </button>
      </nav>

      {open && (
        <DetailSheet p={open} onClose={() => setOpenId(null)}
          onDeleted={async () => { setOpenId(null); await onChanged() }} onChanged={onChanged}
          others={allItems} onPick={setOpenId}
          nav={openIndex < 0 ? undefined : {
            index: openIndex,
            total: visible.length,
            onPrev: openIndex > 0 ? () => setOpenId(visible[openIndex - 1].id) : undefined,
            onNext: openIndex < visible.length - 1 ? () => setOpenId(visible[openIndex + 1].id) : undefined,
          }} />
      )}

      {adding && (
        <Sheet onClose={() => setAdding(false)}>
          <div className="choice">
            <button className="btn" onClick={() => go('/import')}>
              <span className="ic">🧾</span>
              <span>Import from screenshots<div className="sub">Order or cart screenshots. Brand, product, shade and prices are filled in for you to check.</div></span>
            </button>
            <button className="btn" onClick={() => go(cat !== 'all' ? `/new?c=${cat}` : cats[0] ? `/new?c=${cats[0].key}` : '/new')}>
              <span className="ic">✏️</span>
              <span>Add one item<div className="sub">Type in the details yourself</div></span>
            </button>
          </div>
        </Sheet>
      )}
    </div>
  )
}

/** Small color thumbnail for list rows: the color, the palette/split in its layout, or the photo */
function RowSwatch({ p }: { p: Product }) {
  const multi = !p.noColor && isMulti(p)
  const hex = p.noColor ? null : p.swatches[0]?.hex
  const photo = !multi && !hex && p.imagePath
  return (
    <span className={'lr-sw' + (multi ? ' pal' : '') + (photo ? ' photo' : '')} style={!multi && hex ? { background: hex } : undefined}>
      {multi ? <PaletteGrid p={p} /> : photo ? <img src={p.imagePath!} alt="" loading="lazy" /> : hex ? <FinishLayer finish={p.swatches[0]?.finish} /> : null}
    </span>
  )
}

/** "×3" next to the name when you have more than one */
function Qty({ p }: { p: Product }) {
  return p.quantity != null && p.quantity > 1 ? <span className="qty">×{p.quantity}</span> : null
}

/** Skincare row: picture, brand, name, how much of its life after opening is used, and a short status */
function SkinRow({ p, onOpen }: { p: Product; onOpen: () => void }) {
  const s = lifeStatus(p)
  return (
    <button className={'skin-row' + (p.bomb ? ' is-bomb' : '') + (p.quantity === 0 ? ' used-up' : '')} onClick={onOpen}
      title={[p.brand, p.name, p.shadeName].filter(Boolean).join(' · ')}>
      <span className="sr-pic">
        <SquareRing used={s.used} level={s.level} />
        <span className="sr-photo">{p.imagePath ? <img src={p.imagePath} alt="" loading="lazy" /> : <span className="sr-nopic">🧴</span>}</span>
        {p.favorite && <span className="sr-mark fav"><Heart filled size={12} /></span>}
        {p.bomb && <span className="sr-mark"><Bomb size={13} /></span>}
      </span>
      <span className="sr-info">
        <span className="lr-brand">{p.brand || categoryOf(p.category).label}</span>
        <span className="sr-name">{[p.name, p.shadeName].filter(Boolean).join(' · ') || p.brand}<Qty p={p} /></span>
        <span className="sr-sub">{s.sub}</span>
      </span>
      <span className={'sr-status ' + s.level}>{s.short}</span>
    </button>
  )
}

/**
 * Rounded-square progress ring around a skincare picture: fills clockwise from the top middle as the time
 * after opening runs out. Full red once expired; just the pale track when unopened.
 */
const RING_PATH = 'M28 2.5H44a9.5 9.5 0 0 1 9.5 9.5V44a9.5 9.5 0 0 1-9.5 9.5H12A9.5 9.5 0 0 1 2.5 44V12A9.5 9.5 0 0 1 12 2.5Z'
function SquareRing({ used, level }: { used: number | null; level: string }) {
  const pct = level === 'past' ? 100 : used == null ? 0 : Math.max(3, used * 100)
  return (
    <svg className="sr-ring" viewBox="0 0 56 56" aria-hidden="true">
      <path d={RING_PATH} className="track" />
      {pct > 0 && <path d={RING_PATH} className={'fill ' + level} pathLength={100} strokeDasharray={`${pct} 100`} />}
    </svg>
  )
}
