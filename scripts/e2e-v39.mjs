import { chromium } from 'playwright'

// v39: diplomasi "neler yapabilirsin" rehberi (kart + katalog), müttefikten kaynak isteme, barış bozulunca alarm,
// yatak bitince işçi devriyesi, kaybeden filonun kaçması, keskin nişan (kolay modda yardım), füze hızı.
const errors = []
const browser = await chromium.launch({
  headless: true,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--disable-background-timer-throttling'],
})
const page = await browser.newPage({ viewport: { width: 1100, height: 720 } })
page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`))
const S = (fn, arg) => page.evaluate(fn, arg)
await page.goto('http://127.0.0.1:4317/', { waitUntil: 'networkidle' })
await page.waitForFunction(() => window.__sessiz)
await S(() => {
  window.__sessiz.skipIntro()
  window.__sessiz.pick('earth')
  window.__sessiz.confirm()
})
await page.waitForFunction(() => window.__sessiz.mode === 'map' && !window.__sessiz.snap().fading, null, { timeout: 60000 })
await S(() => window.__sessiz.tutorial(false, false))
await S(() => window.__sessiz.questGo('free'))
await S(() => window.__sessiz.god(true))
await S(() => window.__sessiz.devRevealAll())

// 1) Rehber: kartta ve katalogda.
await S(() => window.__sessiz.devAlly('mars'))
await S(() => window.__sessiz.devWar('gliese'))
await S(() => window.__sessiz.devOpenDiplo())
const card = await S(() => [...document.querySelectorAll('.can-do')].map((e) => e.textContent))
console.log('can-do lines', card.length, '|', card.find((t) => /Müttefik/.test(t))?.slice(0, 120))
if (!card.some((t) => /Müttefik/.test(t) && /kaynak isteyebilirsin/.test(t))) errors.push('ally card lacks capability guide')
if (!card.some((t) => /Savaş/.test(t) && /konuşmadan saldırır/.test(t))) errors.push('war card lacks capability guide')
const hasResBtn = await S(() => [...document.querySelectorAll('#diplo-list button')].some((b) => b.textContent.startsWith('Kaynak iste')))
if (!hasResBtn) errors.push('ally card lacks Kaynak iste button')
await S(() => document.getElementById('diplo').classList.add('hidden'))
const cat = await S(() => window.__sessiz.stanceGuide('mars', true))
console.log('catalog guide', cat.length, cat.find((x) => x.startsWith('▶'))?.slice(0, 60))
if (!cat.some((x) => x.startsWith('▶ Müttefik'))) errors.push('catalog guide does not mark the current stance')
const peace = await S(() => {
  window.__sessiz.devRel('k218', 20)
  return window.__sessiz.stanceGuide('k218')[0]
})
if (!/onar/.test(peace)) errors.push(`peace guide should mention repair: ${peace}`)

// 2) Kaynak iste.
const e0 = (await S(() => window.__sessiz.partsInfo())).energy
const a1 = await S(() => window.__sessiz.askRes('mars', 0))
const e1 = (await S(() => window.__sessiz.partsInfo())).energy
const a2 = await S(() => window.__sessiz.askRes('mars', 0))
await S(() => window.__sessiz.resCdClear())
const a3 = await S(() => window.__sessiz.askRes('mars', 0.999))
const a4 = await S(() => window.__sessiz.askRes('k218', 0))
console.log('askRes', a1.ok, e0, '->', e1, '| cooldown', a2.ok, a2.why, '| refuse', a3.ok, a3.why, '| non-ally', a4.ok)
if (!a1.ok || !(e1 > e0)) errors.push('ally did not send resources')
if (a2.ok) errors.push('resource request has no cooldown')
if (a3.ok) errors.push('resource request never refused')
if (a4.ok) errors.push('non-ally gave resources')
const jr = await S(() => window.__sessiz.devJournal())
if (!jr.some((x) => /Kaynak iste/.test(x) && /VERDİ/.test(x)) || !jr.some((x) => /Kaynak iste/.test(x) && /REDDETTİ/.test(x))) errors.push('resource request not logged')

// 3) İşçiler: yatak bitince çekirdeğe yığılmaz; ırk üssü savunmaya geçer.
const kc = await S(() => {
  const all = window.__sessiz.worldColonies().filter((c) => c.owner === 'k218')
  return all.find((c) => !c.home) ?? all[0]
})
const k = kc.id
console.log('k218 colony', k, kc.universe)
if ((await S(() => window.__sessiz.snap().universe)) !== kc.universe) {
  await S((u) => window.__sessiz.jump(u), kc.universe)
  await page.waitForFunction((u) => window.__sessiz.snap().universe === u && !window.__sessiz.snap().fading, kc.universe, { timeout: 60000 })
}
await S((id) => window.__sessiz.landOnId(id), k)
await page.waitForFunction(() => !window.__sessiz.snap().fading, null, { timeout: 30000 })
await page.waitForTimeout(400)
await S((id) => window.__sessiz.drainDeposits(id), k)
await S(() => window.__sessiz.stepWorld(900))
const w1 = await S((id) => window.__sessiz.workerSpread(id), k)
await S(() => window.__sessiz.stepWorld(600))
const w2 = await S((id) => window.__sessiz.workerSpread(id), k)
console.log('workers', JSON.stringify(w1), JSON.stringify(w2))
if (w2 && w2.n >= 2) {
  if (w2.posture !== 'savunma') errors.push(`bot base should switch to defence after deposits run out (${w2.posture})`)
  const spread = Math.max(...w2.arcs) - Math.min(...w2.arcs)
  if (w2.arcs.every((a) => a < 6)) errors.push('workers still cluster at the core')
  if (spread < 3 && JSON.stringify(w1.arcs) === JSON.stringify(w2.arcs)) errors.push('workers do not patrol')
}

// 4) Barışı bozunca alarm: savunmacılar avlar, yardım filosu gelir.
const s0 = (await S(() => window.__sessiz.warInfo())).sorties.filter((x) => x.target === k).length
await S(() => window.__sessiz.breakPeaceNow('k218'))
await S(() => window.__sessiz.stepWorld(30))
const hunters = await S(() => window.__sessiz.huntersOf('k218'))
const s1 = (await S(() => window.__sessiz.warInfo())).sorties.filter((x) => x.target === k && x.by === 'k218').length
const st = await S(() => window.__sessiz.devRaces().find((r) => r.id === 'k218').stance)
console.log('break peace: stance', st, 'hunters', hunters, 'relief sorties', s0, '->', s1)
if (st !== 'savaş') errors.push('breaking peace did not start a war')
if (!(hunters > 0)) errors.push('defenders did not hunt after peace was broken')
if (!(s1 > 0)) console.log('  (no other k218 base to send relief; ground hunters cover it)')

// 4b) Gemideyken barışı bozarsan üssün önleyicileri kalkar.
await S(() => window.__sessiz.board())
await page.waitForFunction(() => window.__sessiz.stepWorld(1).layer === 'ship' && !window.__sessiz.snap().fading, null, { timeout: 30000 })
await S(() => window.__sessiz.devRel('k218', 20))
await S((id) => window.__sessiz.flyTo(id, 60), k)
console.log('ship break', JSON.stringify(await S(() => window.__sessiz.breakPeaceNow('k218'))))
const hunt = (await S(() => window.__sessiz.fleetsInfo())).filter((f) => f.fac === 'k218' && f.state === 'hunt')
console.log('interceptors from ship', JSON.stringify(hunt))
const engaged = (await S(() => window.__sessiz.fleeInfo())).alive
console.log('engaged ships', engaged)
if (!hunt.length && !(s1 > 0) && !engaged) errors.push('nobody came after peace was broken from the ship')
await S(() => window.__sessiz.devRel('k218', 20))
await S(() => window.__sessiz.stepWorld(5))
await S(() => {
  const g = window.__sessiz
  for (const f of g.fleetsInfo()) if (f.fac === 'k218') g.killFleet?.(f.id)
})

// 5) Füze hızı ve keskin nişan.
const m0 = await S(() => window.__sessiz.missileProbe(0))
const m1 = await S(() => window.__sessiz.missileProbe(220))
const r0 = await S(() => window.__sessiz.myRocketProbe(0))
const r1 = await S(() => window.__sessiz.myRocketProbe(200))
console.log('enemy missile still', JSON.stringify(m0), 'fast', JSON.stringify(m1), '| my rocket', r0, '->', r1)
if (!m1 || !(m1.sp >= 200 && m1.cap > 220)) errors.push('enemy missiles cannot catch a fast ship')
if (!(r1 >= r0 + 150)) errors.push('own rocket does not inherit ship speed')

// 6) Kaybeden filo kaçar.
await S((id) => window.__sessiz.flyTo(id, 60), k)
const fid = await S(() => window.__sessiz.fleetNearMe('gliese', 4, 20))
console.log('fleets', JSON.stringify((await S(() => window.__sessiz.fleetsInfo())).find((f) => f.id === fid)))
let fi = null
for (let i = 0; i < 20; i++) {
  await S(() => window.__sessiz.stepWorld(30))
  fi = await S(() => window.__sessiz.fleeInfo())
  if (fi.alive > 0) break
}
console.log('fight', fid, JSON.stringify(fi))
if (!fi || !fi.alive) errors.push('no dogfight started')
else {
  const sharp = await S(() => window.__sessiz.aimProbe(6, false))
  const easy = await S(() => window.__sessiz.aimProbe(6, true))
  const tiny = await S(() => window.__sessiz.aimProbe(0.8, false))
  console.log('aim 6° normal', JSON.stringify(sharp), 'easy', JSON.stringify(easy), '0.8° normal', JSON.stringify(tiny))
  if (sharp.assisted) errors.push('normal mode still bends shots 6° toward the target')
  if (!easy.assisted) errors.push('easy mode lost its aim assist')
  if (!tiny.assisted) errors.push('no fine correction when aim is right on target')
  if (tiny.offDeg > 2.6) errors.push(`normal-mode correction too large (${tiny.offDeg}°)`)
  await S((n) => window.__sessiz.killEnemies(n - 1), fi.alive)
  await S(() => window.__sessiz.hurtAllEnemies(0.3))
  await S(() => window.__sessiz.stepWorld(10))
  const f1 = await S(() => window.__sessiz.fleeInfo())
  console.log('after losses', JSON.stringify(f1))
  if (!f1.routed || !(f1.fleeing > 0 || f1.escaped > 0)) errors.push('losing fleet does not flee')
  let f2 = f1
  for (let i = 0; i < 25 && f2.alive > 0; i++) {
    await S(() => window.__sessiz.stepWorld(60))
    f2 = await S(() => window.__sessiz.fleeInfo())
  }
  console.log('end', JSON.stringify(f2))
  if (f2.alive > 0 && f2.near < 200) errors.push('fleeing ship did not get away')
}

console.log(errors.length ? errors.join('\n') : 'v39 ok')
await browser.close()
