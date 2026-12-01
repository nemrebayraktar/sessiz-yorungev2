/* Geliştirici portalı (geçici test ortamı): normal oyunu değiştirmez; yalnız adres çubuğunda `?gelistirici` varsa
   açılır (konsolda `hile.ac()` o adrese geçer). Kendi kayıt anahtarlarını kullanır: gerçek oyunun kaydına dokunmaz.
   Açılınca: sınırsız kaynak, bedava ve her yerde gemi geliştirme, bütün silahlar, bütün ırklar tanınmış. Sınırsız kaynak, ölümsüzlük, ışınlanma, asker basma, dünyayı ileri
   sarma ve diplomasinin her durumunu tek tuşla kurma. Panel: ekranın sol altındaki DEV düğmesi ya da ` tuşu. */

type Api = Record<string, (...a: never[]) => unknown>
type Race = { id: string; name: string; rel: number; stance: string; ally: boolean; trade: boolean; known: boolean; extinct: boolean; bases: number; power: number; free: number; kind: string }
type Uni = { id: string; name: string; planets: { id: string; name: string; owner: string | null }[] }

const api = () => (window as unknown as { __sessiz?: Api }).__sessiz
const call = <T = unknown>(name: string, ...args: unknown[]): T | undefined => {
  const f = api()?.[name] as ((...a: unknown[]) => T) | undefined
  return f ? f(...args) : undefined
}

import { DEV_MODE } from './devflag'

let on = false
let infinite = true
let autoFor = ''
let god = false
let panel: HTMLElement | null = null
let tick = 0

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = '') {
  const e = document.createElement(tag)
  if (cls) e.className = cls
  if (text) e.textContent = text
  return e
}
function btn(row: HTMLElement, label: string, fn: () => void, title = '') {
  const b = el('button', '', label)
  b.type = 'button'
  if (title) b.title = title
  b.addEventListener('click', (ev) => {
    ev.stopPropagation()
    fn()
    render()
  })
  row.append(b)
  return b
}
function select(opts: { v: string; t: string }[], value = '') {
  const s = el('select')
  for (const o of opts) {
    const op = el('option', '', o.t)
    op.value = o.v
    if (o.v === value) op.selected = true
    s.append(op)
  }
  return s
}
function note(msg: string) {
  const n = panel?.querySelector('.dev-note')
  if (n) n.textContent = msg
}

/** Işınlan: başka sistemdeyse önce sistem geçişi, sonra gezegene uç ya da in. */
function goTo(uid: string, pid: string, land: boolean) {
  call('devResume')
  const snap = call<{ universe: string; fading: boolean }>('snap')
  const finish = () => {
    if (land) call('landOnId', pid)
    else call('flyTo', pid, 120)
    note(`${land ? 'İndin' : 'Yanına uçtun'}: ${pid}`)
  }
  if (snap && snap.universe === uid) return finish()
  // Yayayken sistem geçişi olmaz: önce gemiye bin.
  const jumpNow = () => {
    call('jump', uid)
    note('Sistem geçişi…')
    waitArriveFor(uid, finish)
  }
  if ((snap as { layer?: string } | undefined)?.layer === 'foot') {
    call('board')
    note('Gemiye biniliyor…')
    let k = 0
    const b = window.setInterval(() => {
      const s = call<{ layer: string; fading: boolean }>('snap')
      if ((s && s.layer === 'ship' && !s.fading) || ++k > 60) {
        window.clearInterval(b)
        window.setTimeout(jumpNow, 200)
      }
    }, 250)
    return
  }
  jumpNow()
}

function waitArriveFor(uid: string, finish: () => void) {
  let n = 0
  const t = window.setInterval(() => {
    const s = call<{ universe: string; fading: boolean }>('snap')
    if ((s && s.universe === uid && !s.fading) || ++n > 120) {
      window.clearInterval(t)
      window.setTimeout(finish, 300)
    }
  }, 250)
}

function render() {
  if (!panel) return
  const body = panel.querySelector('.dev-body') as HTMLElement
  const keep = body.scrollTop
  body.innerHTML = ''
  const me = call<{ id: string; power: number; free: number; uni: string; layer: string; squad: number }>('devMe')
  const races = (call<Race[]>('devRaces') ?? []).filter((r) => !r.extinct || true)
  const unis = call<Uni[]>('devUniverses') ?? []

  // Genel
  const g = el('section')
  g.append(el('h4', '', 'Genel'))
  const r1 = el('div', 'dev-row')
  btn(r1, infinite ? '✓ Sınırsız kaynak' : 'Sınırsız kaynak', () => (infinite = !infinite))
  btn(r1, god ? '✓ Ölümsüz' : 'Ölümsüz', () => {
    god = !god
    call('god', god)
  })
  btn(r1, 'Herkesi tanı', () => call('devRevealAll'), 'Bütün ırklar diplomasi ekranında görünsün')
  btn(r1, 'Diplomasi ekranı', () => call('devOpenDiplo'))
  g.append(r1)
  const r2 = el('div', 'dev-row')
  btn(r2, 'Dünya +1 dk', () => call('worldAdvance', 60), 'Irkların saatleri, seferler, çağrılar, anlaşmalar ilerler')
  btn(r2, '+5 dk', () => call('worldAdvance', 300))
  btn(r2, 'Ekip +10', () => note(`Ekip: ${call('devSquad', 10)}`), 'Yerdeysen yanında belirir; gemideysen gemiye biner')
  btn(r2, 'Ekip +50', () => note(`Ekip: ${call('devSquad', 50)}`))
  btn(r2, 'Üssüne +20 asker', () => note(`Üs nüfusu: ${Math.round(call<number>('devMyPop', 20) ?? 0)}`))
  g.append(r2)
  if (me) g.append(el('p', 'fine', `Sen: ${me.id} · güç ${me.power} · verebileceğin asker ${me.free} · ekip ${me.squad} · ${me.uni} (${me.layer === 'foot' ? 'yaya' : 'gemi'})`))
  body.append(g)

  // Gemi
  const sh = el('section')
  sh.append(el('h4', '', 'Gemi (bedava, her yerde)'))
  const sr = el('div', 'dev-row')
  btn(sr, 'Geliştirme ekranı', () => {
    panel?.classList.add('hidden')
    note(call('devOpenUpgrade') ? 'Geliştirme ekranı açık' : 'Önce oyunu başlat')
  }, 'Gemiye yürümen gerekmez; parçalar bedava')
  btn(sr, 'Hepsi en üst (1. seçenekler)', () => note(`Yuvalar: ${JSON.stringify(call('devMaxShip', 0))}`))
  btn(sr, 'Hepsi en üst (2. seçenekler)', () => note(`Yuvalar: ${JSON.stringify(call('devMaxShip', 1))}`))
  btn(sr, 'Geliştirmeleri sıfırla', () => note(`Yuvalar: ${JSON.stringify(call('devResetShip'))}`))
  btn(sr, 'Bütün silahlar', () => note(`Silah: ${call('devAllWeapons')}`))
  sh.append(sr)
  body.append(sh)

  // Herkesle
  const all = el('section')
  all.append(el('h4', '', 'Herkesle'))
  const ar = el('div', 'dev-row')
  btn(ar, 'Herkesle barış', () => call('devAllStance', 'barış'))
  btn(ar, 'Herkesle ticaret', () => call('devAllStance', 'ticaret'))
  btn(ar, 'Herkesle müttefik', () => call('devAllStance', 'müttefik'))
  btn(ar, 'Herkesle savaş', () => call('devAllStance', 'savaş'))
  all.append(ar)
  body.append(all)

  // Işınlan
  const t = el('section')
  t.append(el('h4', '', 'Işınlan'))
  const tr = el('div', 'dev-row')
  const sU = select(unis.map((u) => ({ v: u.id, t: u.name })), (panel.dataset.uni as string) || me?.uni || '')
  const cur = unis.find((u) => u.id === sU.value) ?? unis[0]
  const sP = select((cur?.planets ?? []).map((p) => ({ v: p.id, t: `${p.name}${p.owner ? ` · ${p.owner}` : ''}` })))
  sU.addEventListener('change', () => {
    panel!.dataset.uni = sU.value
    render()
  })
  tr.append(sU, sP)
  btn(tr, 'Uç', () => goTo(sU.value, sP.value, false))
  btn(tr, 'İn', () => goTo(sU.value, sP.value, true))
  t.append(tr)
  body.append(t)

  // Irklar ve sen
  const rs = el('section')
  rs.append(el('h4', '', 'Irklar ve sen'))
  for (const r of races) {
    const box = el('div', 'dev-race')
    box.append(el('p', 'dev-race-head', `${r.name} · ${r.extinct ? '☠ yok oldu' : `${r.stance} · ilişki ${r.rel}${r.ally ? ' · müttefik' : ''}${r.trade ? ' · ticaret' : ''}`} · ${r.kind} · üs ${r.bases} · güç ${r.power} · boş asker ${r.free}`))
    const row = el('div', 'dev-row')
    btn(row, '−20', () => call('devRel', r.id, r.rel - 20))
    btn(row, '+20', () => call('devRel', r.id, r.rel + 20))
    btn(row, 'Barış', () => call('devRel', r.id, 15))
    btn(row, 'Ticaret', () => call('devTrade', r.id))
    btn(row, 'Müttefik', () => call('devAlly', r.id))
    btn(row, 'Savaş', () => call('devWar', r.id), 'Savaş ilanı (müttefiklerini çağırırlar)')
    btn(row, 'Seni savaşa çağırsın', () => note(`Çağrı: ${call('devCallMe', r.id) ? 'geldi (Diplomasi ekranında yanıtla)' : 'çağıracak düşman yok'}`))
    btn(row, 'Senden asker istesin', () => note(`İstek: ${call('devAskMe', r.id) ? 'geldi (Diplomasi ekranında yanıtla)' : 'olmadı'}`))
    btn(row, 'Askerleri +20', () => call('devRacePop', r.id, 20))
    btn(row, 'Askerleri −20', () => call('devRacePop', r.id, -20))
    box.append(row)
    rs.append(box)
  }
  body.append(rs)

  // Irklar arası
  const bb = el('section')
  bb.append(el('h4', '', 'Irklar arası'))
  const opts = races.filter((r) => !r.extinct).map((r) => ({ v: r.id, t: r.name }))
  const sa = select(opts, panel.dataset.a || opts[0]?.v)
  const sb = select(opts, panel.dataset.b || opts[1]?.v)
  sa.addEventListener('change', () => (panel!.dataset.a = sa.value))
  sb.addEventListener('change', () => (panel!.dataset.b = sb.value))
  const br = el('div', 'dev-row')
  br.append(sa, el('span', '', ' ↔ '), sb)
  bb.append(br)
  const br2 = el('div', 'dev-row')
  btn(br2, 'İttifak kur', () => call('devBotPact', sa.value, sb.value, true))
  btn(br2, 'İttifakı boz', () => call('devBotPact', sa.value, sb.value, false))
  btn(br2, 'A, B\'ye savaş açsın', () => call('devBotWar', sa.value, sb.value), 'B müttefiklerini çağırır')
  btn(br2, 'A, B\'den asker istesin', () => note(`Ödünç isteği: ${call('devBotLoan', sa.value, sb.value) ? 'yapıldı (Dünya +1 dk ile kararı gör)' : 'olmadı'}`))
  bb.append(br2)
  body.append(bb)

  // Günlük
  const j = el('section')
  j.append(el('h4', '', 'Diplomasi günlüğü (son kararlar)'))
  for (const line of (call<string[]>('devJournal') ?? []).slice(-14).reverse()) j.append(el('p', 'fine', line))
  body.append(j)
  body.scrollTop = keep
}

function open() {
  if (!panel) {
    panel = el('div', 'dev-panel')
    const head = el('div', 'dev-head')
    head.append(el('strong', '', 'Geliştirici modu'))
    const x = el('button', 'xbtn', '✕')
    x.type = 'button'
    x.addEventListener('click', () => panel?.classList.add('hidden'))
    head.append(x)
    panel.append(head, el('p', 'dev-note fine', 'Geliştirici portalı · ayrı kayıt, gerçek oyunu etkilemez.'), el('div', 'dev-body'))
    panel.addEventListener('keydown', (e) => e.stopPropagation())
    document.body.append(panel)
  }
  panel.classList.remove('hidden')
  call('devUnlock')
  render()
}

function enable() {
  if (on) return
  on = true
  document.body.classList.add('dev-on')
  const b = el('button', 'dev-toggle', 'DEV')
  b.type = 'button'
  b.addEventListener('click', (e) => {
    e.stopPropagation()
    if (panel && !panel.classList.contains('hidden')) panel.classList.add('hidden')
    else open()
  })
  document.body.append(b)
  window.addEventListener('keydown', (e) => {
    if (e.code === 'Backquote') {
      if (panel && !panel.classList.contains('hidden')) panel.classList.add('hidden')
      else open()
    }
  })
  call('devFreeShop', true)
  const tag = el('div', 'dev-tag', 'GELİŞTİRİCİ PORTALI · ayrı kayıt')
  document.body.append(tag)
  window.setInterval(() => {
    call('devFreeShop', true)
    // Oyun başlayınca (her yeni ırk seçiminde) bir kez: bütün ırklar tanınır, bütün silahlar açılır.
    const g = api() as unknown as { mode?: string; snap?: () => { origin?: string } } | undefined
    const me = call<{ id: string }>('devMe')
    if (g?.mode === 'map' && me && autoFor !== me.id) {
      autoFor = me.id
      call('devRevealAll')
      call('devAllWeapons')
    }
    if (infinite) call('setRes', 999999, 99999, 99999)
    if (god) call('god', true)
    if (panel && !panel.classList.contains('hidden') && ++tick % 4 === 0) render()
  }, 500)
}

/** Konsol hileleri: hile.ac(), hile.kaynak(), hile.olumsuz(), hile.ekip(n), hile.dunya(dk), hile.git(sistem, gezegen) … */
const hile = {
  ac: () => {
    // Gerçek oyunun kaydı bozulmasın: portal kendi adresinde (ayrı kayıtla) açılır.
    if (!DEV_MODE) {
      location.search = '?gelistirici'
      return 'Geliştirici portalına geçiliyor…'
    }
    enable()
    open()
    return 'Geliştirici portalı açık: sol alttaki DEV düğmesi ya da ` tuşu.'
  },
  kaynak: () => {
    if (!DEV_MODE) return hile.ac()
    enable()
    infinite = true
    return 'Sınırsız kaynak açık'
  },
  olumsuz: () => {
    if (!DEV_MODE) return hile.ac()
    enable()
    god = true
    call('god', true)
    return 'Ölümsüz'
  },
  ekip: (n = 10) => call('devSquad', n),
  us: (n = 20) => call('devMyPop', n),
  dunya: (dk = 1) => call('worldAdvance', dk * 60),
  git: (sistem: string, gezegen: string, in_ = true) => goTo(sistem, gezegen, in_),
  tani: () => call('devRevealAll'),
  iliski: (irk: string, v: number) => call('devRel', irk, v),
  muttefik: (irk: string) => call('devAlly', irk),
  savas: (irk: string) => call('devWar', irk),
  cagir: (irk: string) => call('devCallMe', irk),
  askerIstesin: (irk: string, n = 10, sart = 3) => call('devAskMe', irk, n, sart),
  irklar: () => console.table(call('devRaces')),
  gunluk: () => (call<string[]>('devJournal') ?? []).join('\n'),
}

export function initDevMode() {
  ;(window as unknown as { hile: typeof hile }).hile = hile
  if (DEV_MODE) window.setTimeout(() => enable(), 500)
}
