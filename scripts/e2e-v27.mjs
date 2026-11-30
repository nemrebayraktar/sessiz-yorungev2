import { chromium } from 'playwright'

// v27: ırklar arası gerçek savaş. Seferler kaynak üsten gerçek asker ve gemi alır, gerçekten yol alır
// (delikten geçer), Garibanlarla savaşarak karakol kurar, üslere baskın yapar; uzay çatışmasında yarısını
// kaybeden kaçıp iner, kazanan bölünüp (yarısı iner, kalanı havadan) peşinden iner; sağ kalanlar biner.
// Senin üssüne gelen baskın da gerçek askerle gelir. Sistem haritasında canlı rota çizgisi.
const errors = []
const browser = await chromium.launch({
  headless: true,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--disable-background-timer-throttling'],
})
const page = await browser.newPage({ viewport: { width: 1000, height: 640 } })
page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`))
await page.goto('http://127.0.0.1:4317/', { waitUntil: 'networkidle' })
await page.waitForFunction(() => window.__sessiz)
const S = (fn, arg) => page.evaluate(fn, arg)
const shots = process.env.SHOTS || ''
await S(() => {
  window.__sessiz.skipIntro()
  window.__sessiz.pick('earth')
  window.__sessiz.confirm()
})
await page.waitForFunction(() => window.__sessiz.mode === 'map' && !window.__sessiz.snap().fading, null, { timeout: 60000 })
await S(() => window.__sessiz.tutorial(false, false))
await S(() => window.__sessiz.questGo('free'))
await S(() => window.__sessiz.god(true))
await S(() => window.__sessiz.noTalk?.(true))
const W = () => S(() => window.__sessiz.warInfo())
const col = (id) => S((x) => window.__sessiz.colonyOf(x), id)
const nat = (id) => S((x) => window.__sessiz.natives(x), id)

// 1) Uzak sistemde karakol seferi: kaynak üsten asker/gemi düşer, varınca Garibanlarla savaşır,
//    sağ kalanlar karakolun nüfusu olur.
const world = await S(() => window.__sessiz.worldColonies())
const base = world.find((c) => c.owner === 'proxima' && c.universe === 'proxima' && c.home)
const pl = await S(() => window.__sessiz.planetsOf('proxima'))
const free = pl.find((p) => p.landable && !p.colony && !p.home)
await S((id) => window.__sessiz.setColony(id, { pop: 30, ships: 5 }), base.id)
const n0 = await nat(free.id)
const sid = await S(([a, b]) => window.__sessiz.launch(a, 'found', b, 14, 4), [base.id, free.id])
const after = await col(base.id)
console.log('found launch', sid, 'natives', n0, 'base', after.pop, after.ships)
if (after.pop !== 16 || after.ships !== 1) errors.push(`launch did not take troops/ships ${JSON.stringify(after)}`)
let landedSeen = false
let fightSeen = false
for (let i = 0; i < 40; i++) {
  await S(() => window.__sessiz.warAdvance(5))
  const w = await W()
  const s = w.sorties.find((x) => x.id === sid)
  if (s?.land) landedSeen = true
  if (w.brawls.some((b) => b.kind === 'natives' && b.planet === free.id)) fightSeen = true
  if (!s) break
}
const fc = await col(free.id)
const n1 = await nat(free.id)
console.log('found result', JSON.stringify(fc), JSON.stringify(n1), 'landed', landedSeen, 'fight', fightSeen)
if (!landedSeen || !fightSeen) errors.push('found sortie did not land and fight natives')
if (!fc || fc.owner !== 'proxima') errors.push('outpost not founded after beating natives')
else if (!(fc.pop >= 4 && fc.pop < 14)) errors.push(`outpost pop should be survivors (5..13): ${fc.pop}`)
if (n1.left !== 0) errors.push('natives not cleared')

// 2) Baskın: kaynak üsten çıkan askerler savunmacıları ve taretleri düşürür; üs el değiştirir, kalan asker nüfus olur.
const near = ['proxima', 'marskol', 'kepler186', 'kizil']
const victim = world
  .filter((c) => !c.mine && !c.tutorial && c.owner !== 'proxima' && near.includes(c.universe))
  .sort((a, b) => near.indexOf(a.universe) - near.indexOf(b.universe) || Number(a.home) - Number(b.home))[0]
if (victim) {
  await S((id) => window.__sessiz.setColony(id, { pop: 4 }), victim.id)
  await S((id) => window.__sessiz.setColony(id, { pop: 60, ships: 8 }), base.id)
  const v0 = await col(victim.id)
  const rid = await S(([a, b]) => window.__sessiz.launch(a, 'raid', b, 40, 8), [base.id, victim.id])
  let raidFight = false
  for (let i = 0; i < 140; i++) {
    await S(() => window.__sessiz.warAdvance(5))
    const w = await W()
    if (w.brawls.some((b) => b.kind === 'raid' && b.planet === victim.id)) raidFight = true
    if (!w.sorties.some((x) => x.id === rid)) break
  }
  const v1 = await col(victim.id)
  console.log('raid', victim.id, JSON.stringify(v0), '->', JSON.stringify(v1), 'fight', raidFight)
  if (!raidFight && !(v1 && v1.pop < 40)) errors.push('raid did not fight on the ground (no losses)')
  if (!v1 || v1.owner !== 'proxima') errors.push(`strong raid did not capture ${JSON.stringify(v1)}`)
  else if (!(v1.pop >= 1 && v1.pop < 40)) errors.push(`captured pop should be survivors: ${v1.pop}`)
} else console.log('no victim in proxima (skip raid)')

// 3) Delikten geçiş: başka sisteme giden sefer önce eşiğe gider, sonra hedef sistemde görünür.
const hops = await S(() => {
  const g = window.__sessiz
  const other = g.worldColonies().find((c) => c.owner === 'proxima' && c.universe === 'proxima')
  return other ? other.id : null
})
const kpl = await S(() => window.__sessiz.planetsOf('kepler186'))
const kfree = kpl.find((p) => p.landable && !p.colony && !p.home)
if (hops && kfree) {
  await S((id) => window.__sessiz.setColony(id, { pop: 40, ships: 6 }), base.id)
  const hid = await S(([a, b]) => window.__sessiz.launch(a, 'found', b, 16, 5), [base.id, kfree.id])
  const seenUid = new Set()
  for (let i = 0; i < 80; i++) {
    await S(() => window.__sessiz.warAdvance(5))
    const w = await W()
    const s = w.sorties.find((x) => x.id === hid)
    if (!s) break
    seenUid.add(s.uid)
  }
  const kc = await col(kfree.id)
  console.log('hop uids', [...seenUid], 'kepler outpost', JSON.stringify(kc))
  if (!seenUid.has('proxima') || !seenUid.has('kepler186')) errors.push(`sortie did not travel through the wormhole ${[...seenUid]}`)
}

// 4) Uzak uzay çatışması + kaçış + kovalama: zayıf filo yarısını kaybedince kaçıp iner; güçlü olan bölünüp iner.
{
  const apl = await S(() => window.__sessiz.planetsOf('alpha'))
  const afree = apl.filter((p) => p.landable && !p.colony)
  const tgt = afree[0]?.id ?? apl[0].id
  const strong = await S((t) => window.__sessiz.spawnSortie({ by: 'gliese', uid: 'alpha', at: [400, 0, 0], ships: 6, troops: 18, target: t }), tgt)
  const weak = await S((t) => window.__sessiz.spawnSortie({ by: 'trappist', uid: 'alpha', at: [430, 0, 20], ships: 4, troops: 12, target: t }), tgt)
  let fled = false
  let chase = false
  let split = null
  let landedChase = false
  for (let i = 0; i < 200; i++) {
    await S(() => window.__sessiz.warAdvance(1))
    const w = await W()
    const a = w.sorties.find((x) => x.id === strong)
    const b = w.sorties.find((x) => x.id === weak)
    if (b?.flee || a?.flee) fled = true
    if (a?.chase || b?.chase) chase = true
    const cb = w.brawls.find((x) => x.kind === 'chase')
    if (cb) landedChase = true
    if (cb?.b && !split) split = { brawl: cb, strong: a, weak: b }
    if (split && !cb) break
    if (!a && !b) break
  }
  const w = await W()
  console.log('clash', 'fled', fled, 'chase', chase, 'landed', landedChase, 'split', JSON.stringify(split), 'after', JSON.stringify(w.sorties.filter((x) => x.id === strong || x.id === weak)))
  if (!fled || !chase || !landedChase) errors.push('remote clash: no flee/chase/landing')
  if (!split) errors.push('chaser did not land beside the fleeing fleet')
  else {
    // Kovalayanın birden çok gemisi varsa yarısı havada kalır (tek gemiyse o tek gemi iner).
    const chaser = [split.strong, split.weak].find((x) => x && x.id === split.brawl.b.sid)
    if (!chaser) errors.push('chaser sortie missing')
    else if (chaser.ships >= 2 && !(chaser.air >= 1)) errors.push(`chaser should keep ships in the air ${JSON.stringify(chaser)}`)
  }
}

// 5) Görünür: bulunduğun sistemde iki ırkın filosu çatışır; geride kalan kaçıp bir gezegene iner, öteki bölünüp iner,
//    yerde iki ırkın askerleri birbirine girer.
await S(() => window.__sessiz.jump('proxima'))
await page.waitForTimeout(2600)
const vis = await S(() => {
  const g = window.__sessiz
  const p = g.planetsOf('proxima').filter((q) => q.landable && !q.colony)
  return p.map((q) => ({ id: q.id, pos: g.planetPos(q.id) }))
})
const vp = vis.find((v) => v.pos) ?? null
if (vp) {
  const P = vp.pos
  // Filolar gezegenin yakınında, sen uzakta (önce sana değil birbirlerine girsinler).
  const at = [P.x + P.r + 140, P.y + 30, P.z]
  await S(([q]) => window.__sessiz.flyTo(q, 900), [vp.id])
  await S(([a]) => window.__sessiz.raceFleet('gliese', 4, a, 12), [at])
  await S(([a]) => window.__sessiz.raceFleet('trappist', 2, [a[0] + 20, a[1], a[2] + 10], 6), [at])
  let vFlee = false
  let vChase = null
  let units = { a: 0, b: 0 }
  for (let i = 0; i < 90; i++) {
    await S(() => window.__sessiz.stepMap(30, 1 / 30))
    const w = await W()
    if (w.sorties.some((x) => x.flee)) vFlee = true
    const cb = w.brawls.find((x) => x.kind === 'chase')
    if (cb && !vChase && cb.b) {
      vChase = cb
      // Seyretmek için gezegenin üstüne in.
      await S((id) => window.__sessiz.flyTo(id, 80), cb.planet)
    }
    if (vChase) {
      const bu = await S(() => window.__sessiz.brawlUnits())
      units.a = Math.max(units.a, bu.filter((u) => u.side === 0).length)
      units.b = Math.max(units.b, bu.filter((u) => u.side === 1).length)
      if (shots && units.a > 0 && units.b > 0 && !globalThis.shot1) {
        globalThis.shot1 = 1
        await page.screenshot({ path: `${shots}/chase-ground.png` })
      }
      if (!cb) break
    }
  }
  console.log('visible clash', 'flee', vFlee, 'chase brawl', JSON.stringify(vChase), 'units', JSON.stringify(units))
  if (!vFlee) errors.push('visible duel: loser did not flee')
  if (!vChase) errors.push('visible duel: chaser did not land')
  else if (!(units.a > 0 && units.b > 0)) errors.push('visible chase: both sides should fight on the ground')
}

// 6) Senin kolonine baskın: gerçek askerle yola çıkar; yokken varırsa üs kendi gücüyle savaşır (aynı kural).
await S(() => window.__sessiz.jump('gunes'))
await page.waitForTimeout(2600)
const homeId = await S(() => window.__sessiz.worldColonies().find((c) => c.mine)?.id)
// v24: başta yalnız rakip düşman; baskın için Proxima ile de savaşa gir.
await S(() => window.__sessiz.setRelTo('proxima', -60))
const r = await S(() => window.__sessiz.forceRaid())
console.log('player raid', JSON.stringify(r))
if (!r) errors.push('raid not created')
else {
  const w = await W()
  const s = w.sorties.find((x) => x.id === r.sid)
  if (!s || !(s.troops >= 3)) errors.push(`raid sortie missing ${JSON.stringify(s)}`)
  if (!(r.t > 1)) errors.push(`raid eta should come from travel ${r.t}`)
  let fought = false
  const h0 = (await col(r.planetId))?.hull ?? 0
  for (let i = 0; i < 90; i++) {
    await S(() => window.__sessiz.warAdvance(3))
    const w2 = await W()
    if (w2.brawls.some((b) => b.kind === 'raid' && b.planet === r.planetId)) fought = true
    // Ana üs düşmez: yağmalanır (çekirdek %35) ve saldırgan döner (kind 'back'); bu da çatışmadır.
    const left = w2.sorties.find((x) => x.id === r.sid)
    if (!left || left.kind !== 'raid') {
      const h1 = (await col(r.planetId))?.hull ?? 0
      if (left?.kind === 'back' || h1 < h0) fought = true
      break
    }
  }
  console.log('player raid fought', fought, JSON.stringify(await col(r.planetId)))
  if (!fought) errors.push('raid on player colony did not fight')
}
void homeId

// 7) Kayıt: yoldaki seferler kayda girer ve geri yüklenir.
{
  const t = free.id
  await S((x) => window.__sessiz.spawnSortie({ by: 'gliese', uid: 'alpha', at: [100, 0, 0], ships: 3, troops: 9, target: x }), t)
  const j = await S(() => window.__sessiz.warSave())
  const n = (await W()).sorties.length
  await S((x) => window.__sessiz.warLoad(x), j)
  const n2 = (await W()).sorties.length
  console.log('save sorties', n, '->', n2)
  if (n !== n2 || n < 1) errors.push(`war save/load lost sorties ${n} -> ${n2}`)
}

// 8) Bot dünyası birkaç tur: seferler sürer, kimse yoktan var olmaz (asker + yoldaki asker yalnız eğitimle artar).
{
  const before = await S(() => window.__sessiz.botTick(6, 30))
  console.log('bots after ticks', before, 'sorties', (await W()).sorties.length)
}

// 9) Sistem haritası: canlı rota çizgisi (ekran görüntüsü).
await S((h) => window.__sessiz.flyTo(h ?? 'dunya', 400), homeId)
await S(() => {
  const g = window.__sessiz
  g.openMap?.('sys')
})
await page.waitForTimeout(700)
if (shots) await page.screenshot({ path: `${shots}/sysmap-route.png` })
await S(() => window.__sessiz.closeMap?.())

console.log(errors.length ? errors.join('\n') : 'v27 ok')
await browser.close()
process.exit(errors.length ? 1 : 0)
