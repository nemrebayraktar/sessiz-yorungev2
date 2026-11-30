import { chromium } from 'playwright'

// v31: görev sırası (önce kendi sistemindeki rakip karakolu, sonra solucan deliği, sonra rakibin sınır karakolu),
// yerliler gemiyi kovalarken inersen kampa dönmez, biniş: kalabalıkta düğme görünür ve üs tavanını aşan kimse silinmez,
// eşlik gemileri vurduğun üsse dalar.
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
await S(() => {
  window.__sessiz.skipIntro()
  window.__sessiz.pick('earth')
  window.__sessiz.confirm()
})
await page.waitForFunction(() => window.__sessiz.mode === 'map' && !window.__sessiz.snap().fading, null, { timeout: 60000 })
await S(() => window.__sessiz.tutorial(false, false))
await S(() => window.__sessiz.questGo('free'))
await S(() => window.__sessiz.god(true))

// 1) Görev sırası ve hedefler.
const order = await S(() => window.__sessiz.questIds?.() ?? null)
console.log('quests', order)
if (order) {
  const at = (id) => order.indexOf(id)
  if (!(at('aa') < at('capture') && at('capture') < at('gate') && at('gate') < at('border'))) errors.push(`quest order wrong ${order}`)
}
const rv = await S(() => window.__sessiz.rivalInfo())
console.log('rival posts', JSON.stringify(rv.post))
const homePost = rv.post.find((p) => p.uni === 'gunes')
const border = rv.post.find((p) => p.uni !== 'gunes')
if (!border) errors.push('no rival border post in its home system')
await S(() => window.__sessiz.questGo('capture'))
const t1 = await S(() => window.__sessiz.questTargetId())
await S(() => window.__sessiz.questGo('border'))
const t2 = await S(() => window.__sessiz.questTargetId())
console.log('targets capture/border', t1, t2)
if (t1 !== homePost?.id) errors.push(`capture should target the home-system post (${t1})`)
if (t2 !== border?.id) errors.push(`border quest should target the rival border post (${t2})`)
if (border && !(border.pop <= 5 && border.turrets.length <= 2)) errors.push(`border post should be small ${JSON.stringify(border)}`)
await S(() => window.__sessiz.questGo('free'))

// 2) Yerliler: gemiyi kovalarken uzağa inersen kampa dönmezler, sana gelirler.
await S(() => window.__sessiz.flyOverCamp('ay', 60))
await page.waitForTimeout(1500)
await S(() => window.__sessiz.flyOverCamp('ay', 20, 110))
await S(() => window.__sessiz.landHere())
const d0 = await S(() => window.__sessiz.localsNear())
let dMin = Math.min(...(d0?.d ?? [999]))
for (let i = 0; i < 10; i++) {
  await S(() => window.__sessiz.stepGround(60))
  const n = await S(() => window.__sessiz.localsNear())
  dMin = Math.min(dMin, ...(n?.d ?? [999]))
}
console.log('natives after landing away', JSON.stringify(d0), '-> closest', dMin)
if (!(dMin < Math.min(...d0.d) - 15)) errors.push(`natives went back instead of coming (${Math.min(...d0.d)} -> ${dMin})`)
await S(() => window.__sessiz.board())

// 3) Biniş: kendi kolonin (küçük tavan) + kalabalık ekip.
const free = await S(() => window.__sessiz.freePlanet())
await S((id) => window.__sessiz.landOnId(id), free)
await page.waitForTimeout(300)
await S(() => window.__sessiz.giveEnergy(3000))
await S(() => window.__sessiz.killLocals())
await S(() => window.__sessiz.foundBase())
const caps = await S(() => window.__sessiz.capOf())
const cap = caps.find((c) => c && c.id === free)?.cap ?? 0
await S(([id, p]) => window.__sessiz.setColony(id, { pop: p }), [free, cap])
await S(() => window.__sessiz.toShip())
await S(() => window.__sessiz.makeSquad(26))
await page.waitForTimeout(300)
const sq0 = (await S(() => window.__sessiz.squadInfo())).ground
const before = sq0 + cap
await S(() => window.__sessiz.boardingOpen())
await page.waitForTimeout(400)
const vis = await S(() => {
  const b = document.getElementById('board-go').getBoundingClientRect()
  const a = document.getElementById('board-all').getBoundingClientRect()
  return { go: b.bottom <= innerHeight + 1 && b.height > 0, all: a.bottom <= innerHeight + 1 && a.height > 0, warn: document.getElementById('board-left').textContent }
})
console.log('boarding layout', JSON.stringify(vis))
if (!vis.go || !vis.all) errors.push('boarding buttons off screen with a big crew')
if (!/fazla/.test(vis.warn)) errors.push('no overflow warning when the base is full')
await page.click('#board-all')
await page.waitForTimeout(800)
const sAfter = await S(() => window.__sessiz.squadInfo())
const cAfter = (await S((id) => window.__sessiz.colonyOf(id), free)) ?? { pop: 0 }
if (!(await S((id) => window.__sessiz.colonyOf(id), free))) errors.push('own colony missing for the boarding test')
const strand = await S((id) => window.__sessiz.strandedOn(id), free)
const seenGround = (await S(() => window.__sessiz.assaultInfo())).n
const after = sAfter.ship + Math.floor(cAfter.pop) + strand + seenGround
console.log('boarding overflow', { cap, squad: sq0, ship: sAfter.ship, pop: cAfter.pop, strand, before, after })
if (after < before) errors.push(`people vanished when lifting off alone (${before} -> ${after})`)
if (cAfter.pop > cap + 0.01) errors.push(`base over capacity ${cAfter.pop}/${cap}`)
if (!(sAfter.ship > 0)) errors.push('overflow did not board with you')

// 4) Eşlik gemileri vurduğun üsse dalar.
if (homePost) {
  await S((id) => window.__sessiz.flyTo(id, 60), homePost.id)
  await S(() => window.__sessiz.escortOrder('saldir'))
  const sp = await S((id) => window.__sessiz.escortSpotNow(id), homePost.id)
  console.log('escort base spot dist', sp)
  if (sp == null) errors.push('escorts have no base target after you hit the base')
}

// 5) Ekibi yerde bırakıp gemiden destek: ekip savaşmayı sürdürür, kaybolmaz; inince yeniden ekibin olur.
if (homePost) {
  await S((id) => window.__sessiz.landOnId(id), homePost.id)
  await page.waitForTimeout(300)
  await S(() => window.__sessiz.toShip())
  await S(() => window.__sessiz.makeSquad(8))
  await S(() => window.__sessiz.boardingOpen())
  await page.waitForTimeout(300)
  await page.click('#board-all')
  await page.waitForTimeout(500)
  const a0 = await S(() => window.__sessiz.assaultInfo())
  console.log('assault after lift-off', JSON.stringify(a0))
  if (!(a0.n >= 8) || a0.layer !== 'ship') errors.push(`squad left on the ground vanished when you boarded ${JSON.stringify(a0)}`)
  for (let i = 0; i < 4; i++) await S(() => window.__sessiz.stepWorld(600))
  const a1 = await S(() => window.__sessiz.assaultInfo())
  console.log('assault while in ship', JSON.stringify(a1))
  if (!(a1.n > 0)) errors.push('ground squad must stay visible while you are in the ship (also after the base falls)')
  if (a1.n >= a0.n && a1.defs >= a0.defs) errors.push('no ground fight while you were in the ship')
  await S(() => window.__sessiz.landHere())
  await page.waitForTimeout(400)
  const sq = await S(() => window.__sessiz.squadInfo())
  console.log('after landing back', JSON.stringify({ ground: sq.ground, colony: sq.colony }))
  if (a1.n > 0 && !(sq.ground >= 1)) errors.push('ground squad did not rejoin after landing back')
}

console.log(errors.length ? errors.join('\n') : 'v31 ok')
await browser.close()
process.exit(errors.length ? 1 : 0)
