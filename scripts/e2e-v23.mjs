import { chromium } from 'playwright'

// v23: dev kara delik (ufuk ≥ 1.000), Garibanların Ağası, ırkların kendi aralarındaki ittifakları,
// küçük delikte spagettileşme, Avlu'nun dev deliğinde büyük final, tuş düzeni (1/2/3 silah, 4/5/6 ekip/eşlik, 7/8/9/0 üs),
// erkek/kadın astronot seçimi.
const errors = []
const browser = await chromium.launch({
  headless: true,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--disable-background-timer-throttling', '--js-flags=--expose-gc'],
})
const page = await browser.newPage({ viewport: { width: 1100, height: 700 } })
page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`))
await page.goto('http://127.0.0.1:4317/', { waitUntil: 'networkidle' })
await page.waitForFunction(() => window.__sessiz)
const S = (fn, arg) => page.evaluate(fn, arg)
await S(() => window.__sessiz.skipIntro())
await page.waitForTimeout(2500)
await page.keyboard.press('Space')
await page.waitForTimeout(600)

// 1) Astronot cinsiyeti: seçim ekranında Dünya için düğmeler.
await S(() => window.__sessiz.pick('earth'))
await page.waitForTimeout(300)
const gBox = await S(() => !document.getElementById('sel-gender').classList.contains('hidden'))
if (!gBox) errors.push('no gender choice for Earth')
await page.click('#sel-gender button[data-g="f"]')
const gf = await S(() => document.querySelector('#sel-gender button.on')?.dataset.g)
if (gf !== 'f') errors.push('gender toggle did not switch to f')
await page.click('#sel-gender button[data-g="m"]')
await S(() => window.__sessiz.pick('proxima'))
await page.waitForTimeout(200)
if (!(await S(() => document.getElementById('sel-gender').classList.contains('hidden')))) errors.push('gender choice shown for a non-human race')
await S(() => {
  window.__sessiz.pick('earth')
  window.__sessiz.confirm()
})
await page.waitForFunction(() => window.__sessiz.mode === 'map' && !window.__sessiz.snap().fading)
await S(() => window.__sessiz.tutorial(false, false))

// 2) Tuşlar: 1/2/3 silah seçer; şeritte görünür.
await S(() => window.__sessiz.ownWeapons(['laser', 'spread', 'rocket']))
await S(() => window.__sessiz.stepWorld(2))
await page.waitForTimeout(200)
await page.keyboard.press('Digit2')
await page.waitForTimeout(150)
const w2 = await S(() => window.__sessiz.snap().weapon)
await page.keyboard.press('Digit3')
await page.waitForTimeout(150)
const w3 = await S(() => window.__sessiz.snap().weapon)
console.log('weapons', w2, w3)
if (w2 !== 'spread' || w3 !== 'rocket') errors.push(`1/2/3 did not pick weapons (${w2}, ${w3})`)
const strip = await S(() => window.__sessiz.cmdStrip())
console.log('strip', strip.text)
if (!strip.shown || !/Silah/.test(strip.text) || strip.buttons < 3) errors.push(`weapon strip not shown (${JSON.stringify(strip)})`)

// 3) Gariban gezegeninde Ağa var; yenilince kalanlar zayıflar.
await S(() => window.__sessiz.landOnId('ay'))
// İlk Gariban inişinde katalog açılır; okurken dünya bekler: kapat.
await page.waitForTimeout(700)
await S(() => document.getElementById('story-go')?.click())
await S(() => window.__sessiz.stepGround(10))
const loc = await S(() => window.__sessiz.localsDebug())
const boss = loc.filter((l) => l.boss)
console.log('locals', loc.length, 'boss', boss.length, boss[0]?.hull)
if (boss.length < 1 || boss.length > 2) errors.push(`expected one or two Gariban bosses (${boss.length})`)
if (!(boss[0]?.hull >= 40)) errors.push('boss is not tougher')
// Ağa taş atar (2–3 sn'de bir) ve her atışta sesi çalar; Garibanlar vururken domuz gibi homurdanır.
const sfx0 = await S(() => window.__sessiz.sfx())
let stones = 0
for (let i = 0; i < 12; i++) {
  await S(() => window.__sessiz.stepGround(20))
  stones = Math.max(stones, await S(() => window.__sessiz.stonesN()))
}
const sfx1 = await S(() => window.__sessiz.sfx())
console.log('stones', stones, JSON.stringify(sfx0), JSON.stringify(sfx1))
if (!stones) errors.push('Ağa threw no stones')
if (!((sfx1['aga-vurus'] ?? 0) > (sfx0['aga-vurus'] ?? 0))) errors.push('no Ağa throw sound')
// Ağa: en sert yumruk (20) iki vuruşta yıkar; yarı canda çığlık.
const h1 = await S(() => window.__sessiz.hitAga(20))
const sfx2 = await S(() => window.__sessiz.sfx())
const h2 = await S(() => window.__sessiz.hitAga(20))
console.log('aga hits', JSON.stringify(h1), JSON.stringify(h2))
if (!h1?.screamed) errors.push('Ağa did not scream at half health')
if (!((sfx2['aga-olum'] ?? 0) >= 1)) errors.push('no Ağa scream sound')
if (h2?.alive) errors.push('Ağa survived two strongest punches')
// Üssü terk et: herkes gemiye biner, üs kalkar.
await S(() => window.__sessiz.killLocals())
await S(() => window.__sessiz.stepGround(5))
await S(() => window.__sessiz.giveEnergy(500))
const fb = await S(() => window.__sessiz.foundBase())
console.log('found', fb)
await S(() => window.__sessiz.stepGround(30))
await S(() => window.__sessiz.toShip?.())
await S(() => window.__sessiz.stepGround(2))
const before = await S(() => window.__sessiz.worldColonies().filter((c) => c.id === 'ay').length)
const ok = await S(() => window.__sessiz.abandonNow())
await S(() => window.__sessiz.stepWorld(5))
const after = await S(() => ({ cols: window.__sessiz.worldColonies().filter((c) => c.id === 'ay').length, layer: window.__sessiz.snap().layer, squad: window.__sessiz.snap().squad }))
console.log('abandon', before, ok, JSON.stringify(after))
if (before !== 1) errors.push('could not found a base on the Moon for the abandon test')
else {
  if (!ok || after.cols !== 0) errors.push('abandon did not remove the base')
  if (after.layer !== 'ship') errors.push('abandon did not take off')
}
if (await S(() => window.__sessiz.snap().layer) !== 'ship') await S(() => window.__sessiz.board())
const oinks = (await S(() => window.__sessiz.sfx())).oink
console.log('oinks', oinks)
if (!(oinks > 0)) errors.push('Garibans made no pig sounds')

// 4) Irkların ittifakları (karanlık ormandan sonra).
await S(() => window.__sessiz.setDarkForest(true))
await S(() => window.__sessiz.botTick(80))
const log = await S(() => window.__sessiz.diploLog())
console.log('diplomacy', log.slice(-4))
if (!log.length) errors.push('no bot alliances formed or broken')

// 5) Küçük kara delik: spagettileşme, sonra oyun sonu "Ufuk".
await S(() => window.__sessiz.jump('kizil'))
await page.waitForFunction(() => window.__sessiz.snap().universe === 'kizil' && !window.__sessiz.snap().fading, null, { timeout: 90000 })
await S(() => window.gc?.())
await S(() => window.__sessiz.fallStart(false))
await page.waitForTimeout(400)
const f1 = await S(() => window.__sessiz.fallInfo())
if (!f1.on || f1.giant) errors.push('small fall did not start')
let dust = false
for (let i = 0; i < 40; i++) {
  await page.waitForTimeout(250)
  const fi = await S(() => window.__sessiz.fallInfo())
  if (fi.dust) dust = true
  if (!fi.on) break
}
if (!dust) errors.push('no spaghettification dust')
await page.waitForFunction(() => window.__sessiz.mode === 'gameover', null, { timeout: 20000 }).catch(() => errors.push('small fall did not end the run'))
const t1 = await S(() => document.getElementById('go-title')?.textContent)
console.log('small fall end:', t1)
if (t1 !== 'Ufuk') errors.push(`small fall end title ${t1}`)

// 6) Avlu: dev delik ve büyük final.
await S(() => window.__sessiz.startRunNow?.())
await S(() => {
  window.__sessiz.restart?.()
})
await page.waitForTimeout(1500)
const mode = await S(() => window.__sessiz.mode)
console.log('after restart mode', mode)
if (mode !== 'map') {
  await page.keyboard.press('Space')
  await page.waitForTimeout(1500)
}
await page.waitForFunction(() => window.__sessiz.mode === 'map' && !window.__sessiz.snap().fading, null, { timeout: 30000 })
await S(() => window.__sessiz.tutorial(false, false))
await S(() => window.__sessiz.jump('avlu'))
await page.waitForFunction(() => window.__sessiz.snap().universe === 'avlu' && !window.__sessiz.snap().fading, null, { timeout: 90000 })
await S(() => window.gc?.())
const gh = await S(() => window.__sessiz.giantHole())
console.log('giant', JSON.stringify(gh))
if (!gh || gh.rs < 1000) errors.push(`giant hole too small (${gh?.rs})`)
if (gh && Math.min(...gh.worms) < gh.rs * 2.6) errors.push('a wormhole sits too close to the giant horizon')
for (let i = 0; i < 6; i++) await S(() => window.__sessiz.cineSkip?.())
await S(() => document.getElementById('story')?.classList.add('hidden'))
await S(() => window.__sessiz.finSkip(true))
await S(() => window.__sessiz.fallStart(true))
await page.waitForTimeout(300)
const g0 = await S(() => window.__sessiz.fallInfo())
if (!g0.on || !g0.giant) errors.push('finale did not start')
if (!(g0.events >= 5)) errors.push(`finale has too few montage shots (${g0.events})`)
let sawVig = false
let sawEnd = false
for (let i = 0; i < 60; i++) {
  await page.keyboard.press('Enter')
  await page.waitForTimeout(350)
  const fi = await S(() => window.__sessiz.fallInfo())
  if (fi.vig) sawVig = true
  if (fi.stage === 2) sawEnd = true
  if (!fi.on) break
}
if (!sawVig) errors.push('finale montage never showed a battle scene')
if (!sawEnd) errors.push('finale never reached the closing words')
await page.waitForFunction(() => window.__sessiz.mode === 'gameover', null, { timeout: 20000 }).catch(() => errors.push('finale did not end the run'))
const t2 = await S(() => document.getElementById('go-title')?.textContent)
console.log('finale end:', t2)
if (t2 !== 'Sonsuzluk') errors.push(`finale end title ${t2}`)

await browser.close()
if (errors.length) {
  console.error(errors.join('\n'))
  process.exit(1)
}
console.log('v23 ok')
