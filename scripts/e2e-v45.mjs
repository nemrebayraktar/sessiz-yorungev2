import { chromium } from 'playwright'

// v45: görev kartı × ile küçülür ve tıklayınca açılır (kayıtta kalır); başta kısa eğitim kartı bir kez çıkar;
// harita açıkken V fareyi açar/gizler (sessiz süzülmeyi tetiklemez), pencere yokken V yine sessiz süzülmedir;
// galaksi rotası eşit kapı sayısında sana en yakın kapıyı seçer; rotada olmayan kapıya kazara girilmez.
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

// 1) Kısa eğitim kartı başta görünür, Anladım ile kapanır ve bir daha çıkmaz.
const tut = await S(() => !document.getElementById('mini-tut').classList.contains('hidden'))
const tutText = await S(() => document.getElementById('mini-tut').textContent)
console.log('mini tutorial', tut, /V/.test(tutText))
if (!tut) errors.push('short tutorial card did not appear at the start')
if (!/fare/.test(tutText) || !/V/.test(tutText)) errors.push('tutorial does not explain the V cursor toggle')
await S(() => document.getElementById('mini-tut-ok').click())
const tutGone = await S(() => document.getElementById('mini-tut').classList.contains('hidden'))
const tutSaved = await S(() => JSON.parse(localStorage.getItem('sessiz-yorunge-v1')).settings.miniTut)
if (!tutGone || !tutSaved) errors.push('tutorial card did not close/save')

// 2) Görev kartı: × küçültür, karta tıklamak açar; durum kayıtta.
await S(() => window.__sessiz.tutorial(false, false))
await S(() => window.__sessiz.questGo('free'))
await S(() => window.__sessiz.stepWorld(2))
const qVis = await S(() => !document.getElementById('quest').classList.contains('hidden'))
await S(() => document.getElementById('quest-x').click())
await S(() => window.__sessiz.stepWorld(2))
const mini = await S(() => window.__sessiz.questMini())
const journalOpened = await S(() => !document.getElementById('journal').classList.contains('hidden'))
const w = await S(() => document.getElementById('quest').getBoundingClientRect().width)
console.log('quest visible', qVis, 'mini', mini, 'width', Math.round(w), 'journal', journalOpened)
if (!qVis) errors.push('quest card not visible after the tutorial')
if (!mini || w > 80) errors.push('× did not shrink the quest card')
if (journalOpened) errors.push('× also opened the journal')
const savedMini = await S(() => JSON.parse(localStorage.getItem('sessiz-yorunge-v1')).settings.questMini)
if (!savedMini) errors.push('shrunk quest card not saved')
await S(() => document.getElementById('quest').click())
await S(() => window.__sessiz.stepWorld(2))
if (await S(() => window.__sessiz.questMini())) errors.push('clicking the small card did not reopen it')
await S(() => document.getElementById('journal').classList.add('hidden'))

// 3) Harita açıkken V: sessiz süzülme değil, fare. Pencere yokken V: sessiz süzülme.
await S(() => window.__sessiz.board?.())
await S(() => window.__sessiz.stepWorld(30))
const silent0 = await S(() => window.__sessiz.snap().silent)
await page.keyboard.press('KeyM')
await page.waitForTimeout(300)
const mapOpen = await S(() => window.__sessiz.cursorPanel())
await page.keyboard.press('KeyV')
await page.waitForTimeout(300)
const silent1 = await S(() => window.__sessiz.snap().silent)
const hint = await S(() => document.getElementById('map-vhint')?.textContent ?? '')
console.log('map open', mapOpen, 'silent before/after V on map', silent0, silent1, 'hint', hint)
if (!mapOpen) errors.push('map did not open with M')
if (silent1 !== silent0) errors.push('V on the map toggled silent glide instead of the cursor')
if (!/V/.test(hint)) errors.push('map has no V hint')
await page.keyboard.press('KeyM')
await page.waitForTimeout(300)
await S(() => { window.__sessiz.cursorFreeReset?.() })
await page.keyboard.press('KeyV')
await page.waitForTimeout(400)
const silent2 = await S(() => window.__sessiz.snap().silent)
console.log('V with no window → silent', silent2)

// 4) Galaksi rotası: Kızıl Kuşak → Kepler-186 (Proxima ya da Soluk üzerinden, ikisi de 2 kapı): yakın kapı seçilir.
await S(() => window.__sessiz.jump('kizil'))
await page.waitForFunction(() => window.__sessiz.snap().universe === 'kizil' && !window.__sessiz.snap().fading, null, { timeout: 30000 })
await S(() => window.__sessiz.nearGate('soluk', 40))
const viaSoluk = await S(() => window.__sessiz.routeSystem('kepler186'))
await S(() => window.__sessiz.nearGate('proxima', 40))
const viaProx = await S(() => window.__sessiz.routeSystem('kepler186'))
const hops = await S(() => window.__sessiz.hops('kepler186'))
console.log('route kizil→kepler186 near soluk:', viaSoluk, 'near proxima:', viaProx, 'hops', hops)
if (viaSoluk !== 'soluk' || viaProx !== 'proxima') errors.push(`route does not use the nearest equal gate (${viaSoluk}, ${viaProx})`)
if (hops !== 2) errors.push(`hop count wrong (${hops})`)

// 5) Rotada olmayan kapıya kazara girilmez; bilerek ikinci girişte geçilir.
const t1 = await S(() => window.__sessiz.enterGateTo('alpha'))
const u1 = await S(() => window.__sessiz.snap().universe)
console.log('off-route gate first touch', t1, u1)
if (u1 !== 'kizil' || t1) errors.push('flew into an off-route gate by accident')
const t2 = await S(() => window.__sessiz.enterGateTo('alpha'))
await page.waitForFunction(() => window.__sessiz.snap().universe === 'alpha' && !window.__sessiz.snap().fading, null, { timeout: 30000 }).catch(() => {})
const u2 = await S(() => window.__sessiz.snap().universe)
console.log('off-route gate second touch', t2, u2)
if (u2 !== 'alpha') errors.push('could not pass an off-route gate on purpose')
// Rota kapısı tek girişte geçer.
await S(() => window.__sessiz.routeSystem('kizil'))
const t3 = await S(() => window.__sessiz.enterGateTo('kizil'))
await page.waitForFunction(() => window.__sessiz.snap().universe === 'kizil' && !window.__sessiz.snap().fading, null, { timeout: 30000 }).catch(() => {})
const u3 = await S(() => window.__sessiz.snap().universe)
console.log('route gate', t3, u3)
if (u3 !== 'kizil') errors.push('route gate did not pass on first entry')

console.log(errors.length ? errors.join('\n') : 'v45 ok')
await browser.close()
