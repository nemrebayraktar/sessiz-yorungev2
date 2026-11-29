import { chromium } from 'playwright'

// v26: peşindeki filo yere kadar izler (bölünür: bir kısmı iner ve mürettebatını indirir, kalanı havadan tarar;
// kalkınca sağ kalanlar gemiye biner, gemi kalkıp peşine düşer), büyük final geçilemez ve yıllar hızlanarak akar,
// final sahnelerinde gerçek üsler; sistem haritası geniş yerleşim.
const errors = []
const browser = await chromium.launch({
  headless: true,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--disable-background-timer-throttling', '--js-flags=--expose-gc'],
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

// 1) Sistem haritası (geniş yerleşim) — görsel denetim için.
if (shots) {
  await S(() => window.__sessiz.openMap?.('sys'))
  await page.waitForTimeout(500)
  await page.screenshot({ path: `${shots}/sysmap.png` })
  await S(() => window.__sessiz.closeMap?.())
}

// 2) Peşindeki filo: 2 gemi → 1 iner 1 havada; 3 gemi → 2 iner 1 havada. İnen gemi mürettebatı kadar asker indirir.
const pid = await S(() => window.__sessiz.freePlanet())
console.log('free planet', pid)
await S((id) => window.__sessiz.landOnId(id), pid)
await page.waitForTimeout(200)
await S(() => window.__sessiz.clearFleetsNow?.())
await S(() => window.__sessiz.pursuit(3, 'mars', 9))
let pi = await S(() => window.__sessiz.partyInfo())
console.log('split 3', JSON.stringify(pi))
if (pi.parties.length !== 2 || pi.air !== 1 || !pi.pursuitAir) errors.push(`3 ships should split 2 land / 1 air (${JSON.stringify(pi)})`)
await S(() => window.__sessiz.stepWorld(240))
pi = await S(() => window.__sessiz.partyInfo())
console.log('landed', JSON.stringify(pi))
if (pi.chasers !== 6) errors.push(`2 landed ships with 3 crew each should unload 6 (${pi.chasers})`)
if (!pi.parties.every((p) => p.phase === 'parked')) errors.push('landed ships are not parked on the ground')
// Askerler sana koşar.
const d0 = await S(() => window.__sessiz.chaserGap())
await S(() => window.__sessiz.stepWorld(180))
const d1 = await S(() => window.__sessiz.chaserGap())
console.log('chaser gap', d0, '->', d1)
if (!(d1 < d0 - 3)) errors.push('landed crew does not run at you')
// 2 asker ölür; kalkınca sağ kalan 4 gemilerine biner ve peşine düşer.
await S(() => window.__sessiz.killChasers(2))
await S(() => window.__sessiz.stepWorld(2))
await S(() => window.__sessiz.board())
await S(() => window.__sessiz.stepWorld(300))
pi = await S(() => window.__sessiz.partyInfo())
console.log('after takeoff', JSON.stringify(pi))
// Kalkan gemilerden yakına gelen hemen saldırmış olabilir (o zaman mürettebatı savaştadır).
const crewSum = pi.crewFleets.filter((f) => f.fac === 'mars').reduce((n, f) => n + f.crew, 0) + (pi.combatCrew ?? 0)
// 4 sağ kalan + havadaki geminin 3 kişisi.
if (crewSum !== 7) errors.push(`crews should re-board and chase (crew in fleets ${crewSum}, want 7)`)
if (!pi.crewFleets.some((f) => f.state === 'hunt') && !pi.combatCrew) errors.push('re-boarded ships do not hunt you')
if (pi.parties.length || pi.lifts) errors.push('landed ships did not take off')

// 3) Gerçek savaştan iniş: 2 gemilik çatışmada inince 1 iner, 1 havada kalır.
await S(() => window.__sessiz.wipe())
await S(() => window.__sessiz.clearFleetsNow?.())
await S(() => window.__sessiz.stepWorld(2))
await S(() => window.__sessiz.fleetMeet('mars'))
for (let i = 0; i < 20 && !(await S(() => window.__sessiz.snap().alive > 0)); i++) await S(() => window.__sessiz.stepWorld(20))
const alive = await S(() => window.__sessiz.snap().alive)
await S((id) => window.__sessiz.landOnId(id), pid)
pi = await S(() => window.__sessiz.partyInfo())
console.log('fight', alive, '-> land', JSON.stringify(pi))
if (alive >= 2) {
  const want = Math.ceil(alive / 2)
  if (pi.parties.length !== want || pi.air !== alive - want) errors.push(`fight of ${alive} should split ${want}/${alive - want} (${JSON.stringify(pi)})`)
} else if (alive === 1 && pi.parties.length !== 1) errors.push('single chasing ship should land after you')
await S(() => window.__sessiz.board())
await S(() => window.__sessiz.clearFleetsNow?.())
await S(() => window.__sessiz.stepWorld(300))

// 4) Büyük final: geçilemez; sahneler kısalır, yıllar hızlanır.
await S(() => window.__sessiz.jump('avlu'))
await page.waitForFunction(() => window.__sessiz.snap().universe === 'avlu' && !window.__sessiz.snap().fading, null, { timeout: 90000 })
for (let i = 0; i < 6; i++) await S(() => window.__sessiz.cineSkip?.())
await S(() => document.getElementById('story')?.classList.add('hidden'))
await S(() => window.__sessiz.fallStart(true))
await S(() => window.__sessiz.finJump(0, 0.05))
await page.waitForTimeout(400)
const fa = await S(() => window.__sessiz.fallInfo())
for (let i = 0; i < 6; i++) {
  await page.keyboard.press('Enter')
  await page.keyboard.press('Space')
  await page.waitForTimeout(60)
}
const fb = await S(() => window.__sessiz.fallInfo())
console.log('finale skip?', fa.vigI, fa.stageT.toFixed(2), '->', fb.vigI, fb.stageT.toFixed(2))
if (fb.vigI !== fa.vigI || fb.stageT - fa.stageT > 2) errors.push('finale montage can still be skipped')
const durs = await S(() => window.__sessiz.finDurs())
console.log('durs', durs.map((d) => d.toFixed(1)).join(' '))
if (!(durs[0] > durs[durs.length - 1])) errors.push('montage scenes do not speed up')
// Sahne içinde yıl: ilk yarıda az, son yarıda çok ilerler (hızlanma).
const ys = []
for (const fr of [0.02, 0.5, 0.98]) {
  await S((x) => window.__sessiz.finJump(1, x), fr)
  await page.waitForTimeout(120)
  ys.push((await S(() => window.__sessiz.fallInfo())).years)
}
console.log('years', ys)
if (!(ys[2] - ys[1] > ys[1] - ys[0])) errors.push(`years do not accelerate within a scene (${ys})`)
if (shots) {
  for (const i of [0, 1, 2, 3]) {
    await S((x) => window.__sessiz.finJump(x, 0.35), i)
    await page.waitForTimeout(900)
    await page.screenshot({ path: `${shots}/vig${i}.png` })
    await S((x) => window.__sessiz.finJump(x, 0.8), i)
    await page.waitForTimeout(900)
    await page.screenshot({ path: `${shots}/vig${i}b.png` })
  }
}

await browser.close()
if (errors.length) {
  console.error(errors.join('\n'))
  process.exit(1)
}
console.log('v26 ok')
