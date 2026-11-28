import { chromium } from 'playwright'

// v22: "Şimdi:" rehber satırı, düşman gezegenine inişte karşılama ekibi ve çekirdek nöbetçileri, alçaktan tarama,
// savaştaki ırkla konuşmasız çatışma, ekibin emir disiplini (Bekle'de üsse saldırmaz), takip hızı, yetenek afişi.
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
await S(() => {
  window.__sessiz.pick('kepler186')
  window.__sessiz.confirm()
})
await page.waitForFunction(() => window.__sessiz.mode === 'map' && !window.__sessiz.snap().fading)
await S(() => window.__sessiz.tutorial(true, false))

// 1) Rehber "Şimdi:" satırı yere göre değişir.
await S(() => window.__sessiz.stepWorld(10))
const now1 = await S(() => window.__sessiz.questNowText())
console.log('now walk:', now1)
if (!now1.startsWith('Şimdi:')) errors.push(`no "Şimdi" line (${now1})`)
await S(() => window.__sessiz.questGo('wave'))
await S(() => window.__sessiz.toShip())
await S(() => window.__sessiz.board())
await S(() => window.__sessiz.stepWorld(10))
const now2 = await S(() => window.__sessiz.questNowText())
console.log('now wave (ship):', now2)
if (!/dön|in/.test(now2)) errors.push(`wave step did not tell to go back home (${now2})`)

// 2) Savaştaki ırkın filosu: konuşma açılmaz, doğrudan çatışma.
await S(() => window.__sessiz.questGo('free'))
await S(() => window.__sessiz.skipRender(true))
await S(() => window.__sessiz.warWith('gliese'))
await S(() => window.__sessiz.fleetMeet('gliese'))
for (let i = 0; i < 20 && !(await S(() => window.__sessiz.snap().alive > 0)) && !(await S(() => window.__sessiz.encounterOpen())); i++) await S(() => window.__sessiz.stepWorld(20))
const enc = await S(() => window.__sessiz.encounterOpen())
const alive = await S(() => window.__sessiz.snap().alive)
console.log('war fleet: encounter', enc, 'alive', alive)
if (enc) errors.push('peace dialog opened with a race we are at war with')
if (!(alive > 0)) errors.push('war fleet did not attack')
await S(() => window.__sessiz.wipe())
await S(() => window.__sessiz.stepWorld(60))

// 3) Düşman gezegenine iniş: karşılama ekibi + çekirdek nöbetçileri; sessizsen fark etmezler.
await S(() => window.__sessiz.jump('proxima'))
await page.waitForFunction(() => window.__sessiz.snap().universe === 'proxima' && !window.__sessiz.snap().fading, null, { timeout: 90000 })
await S(() => window.gc?.())
await S(() => window.__sessiz.warWith('proxima'))
const target = await S(() => window.__sessiz.worldColonies().find((c) => c.owner === 'proxima' && c.universe === 'proxima'))
console.log('target colony', target?.id)
if (!target) errors.push('no proxima colony to land on')
else {
  await S((id) => window.__sessiz.landOnId(id), target.id)
  await S(() => window.__sessiz.stepGround(2))
  const g = await S(() => window.__sessiz.groundInfo())
  console.log('landing', JSON.stringify({ hunters: g.hunters, guards: g.guards }))
  if (!(g.hunters >= 2)) errors.push(`no welcome party on landing (${g.hunters})`)
  if (!(g.guards >= 2)) errors.push(`no core guards (${g.guards})`)
  // Alçaktan tarama gemisi.
  await S(() => window.__sessiz.strafeNow())
  await S(() => window.__sessiz.stepGround(3))
  const st = await S(() => window.__sessiz.groundInfo())
  if (!st.strafe) errors.push('no strafing run over a hostile base')
  await S(() => window.__sessiz.board())
}

// 4) Ekip disiplini ve hız: kendi gezegeninde ekip topla, koş; seninle gelsinler. Bekle: yerinde kalsınlar.
await S(() => window.__sessiz.jump('kepler186'))
await page.waitForFunction(() => window.__sessiz.snap().universe === 'kepler186' && !window.__sessiz.snap().fading, null, { timeout: 90000 })
await S(() => window.gc?.())
await S(() => window.__sessiz.landOnId(window.__sessiz.homeId()))
await S(() => window.__sessiz.setLevel(3))
await S(() => window.__sessiz.stepGround(60))
await S(() => window.__sessiz.toCore())
await S(() => window.__sessiz.squadAction())
await S(() => window.__sessiz.stepGround(10))
const sq0 = (await S(() => window.__sessiz.groundInfo())).squad
console.log('squad', sq0.length)
if (sq0.length) {
  await S(() => window.__sessiz.squadOrder('takip'))
  await page.keyboard.down('KeyW')
  await S(() => window.__sessiz.stepGround(60 * 4))
  await page.keyboard.up('KeyW')
  const sq1 = (await S(() => window.__sessiz.groundInfo())).squad
  const far = Math.max(...sq1.map((u) => u.d))
  console.log('after running 4 s, farthest squad member', far.toFixed(1))
  if (far > 22) errors.push(`squad fell behind (${far.toFixed(1)} m)`)
  await S(() => window.__sessiz.squadOrder('bekle'))
  await page.keyboard.down('KeyW')
  await S(() => window.__sessiz.stepGround(60 * 3))
  await page.keyboard.up('KeyW')
  const sq2 = (await S(() => window.__sessiz.groundInfo())).squad
  const near = Math.min(...sq2.map((u) => u.d))
  console.log('hold: nearest squad member after walking away', near.toFixed(1))
  if (near < 8) errors.push(`squad did not hold position (${near.toFixed(1)})`)
} else errors.push('no squad formed')

// 5) Yetenek afişi.
await S(() => window.__sessiz.skipRender(false))
await S(() => window.__sessiz.useSkill())
await page.waitForTimeout(300)
const banner = await S(() => window.__sessiz.skillBannerText())
console.log('skill banner:', banner.slice(0, 120))
if (!banner) errors.push('no skill banner on G')

// 6) Harita (M): yayayken gezegen sekmesiyle açılır; 2 sistem, 3 galaksi; M kapatır; Shift+M sesi kapatır.
await page.keyboard.press('KeyM')
await page.waitForTimeout(400)
const tabOn = () => S(() => ({ open: !document.getElementById('starmap').classList.contains('hidden'), tab: document.querySelector('#map-tabs button.on')?.dataset.tab ?? '' }))
const m1 = await tabOn()
console.log('map', m1)
if (!m1.open || m1.tab !== 'planet') errors.push(`M on foot did not open the planet map ${JSON.stringify(m1)}`)
const painted = await S(() => {
  const cv = document.getElementById('planet-map')
  const d = cv.getContext('2d').getImageData(cv.width / 2 - 40, cv.height / 2 - 40, 80, 80).data
  let lit = 0
  for (let i = 3; i < d.length; i += 4) if (d[i] > 0) lit++
  return lit
})
if (!(painted > 100)) errors.push('planet map is empty')
await page.keyboard.press('Digit2')
await page.waitForTimeout(200)
if ((await tabOn()).tab !== 'sys') errors.push('key 2 did not switch to the system map')
await page.keyboard.press('Digit3')
await page.waitForTimeout(200)
if ((await tabOn()).tab !== 'net') errors.push('key 3 did not switch to the galaxy map')
await page.keyboard.press('KeyM')
await page.waitForTimeout(200)
if ((await tabOn()).open) errors.push('M did not close the map')

await browser.close()
if (errors.length) {
  console.error(errors.join('\n'))
  process.exit(1)
}
console.log('v22 ok')
