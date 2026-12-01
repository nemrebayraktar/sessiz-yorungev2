import { chromium } from 'playwright'

// v38: geliştirici modu (yalnız ?gelistirici ile): DEV düğmesi, panel, sınırsız kaynak, ışınlanma, asker basma,
// ırk ilişkileri, seni savaşa çağırma, senden asker isteme, ırklar arası ödünç; normal oyunda görünmez.
// Diplomasi: haraç sonucunun gerekçesi ve şansı günlükte ve düğmede yazar.
const errors = []
const browser = await chromium.launch({
  headless: true,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--disable-background-timer-throttling'],
})
const page = await browser.newPage({ viewport: { width: 1100, height: 720 } })
page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`))
const S = (fn, arg) => page.evaluate(fn, arg)
const start = async (url) => {
  await page.goto(url, { waitUntil: 'networkidle' })
  await page.waitForFunction(() => window.__sessiz)
  await S(() => {
    window.__sessiz.skipIntro()
    window.__sessiz.pick('kepler452')
    window.__sessiz.confirm()
  })
  await page.waitForFunction(() => window.__sessiz.mode === 'map' && !window.__sessiz.snap().fading, null, { timeout: 60000 })
  await S(() => window.__sessiz.tutorial(false, false))
  await S(() => window.__sessiz.questGo('free'))
}

// Normal oyun: geliştirici düğmesi yok.
await start('http://127.0.0.1:4317/')
await page.waitForTimeout(800)
if (await S(() => Boolean(document.querySelector('.dev-toggle')))) errors.push('dev button visible in normal play')

// Haraç: sonuç ve gerekçe.
await S(() => window.__sessiz.devRevealAll())
await S(() => window.__sessiz.devOpenDiplo())
const haracBtn = await S(() => [...document.querySelectorAll('#diplo-list button')].find((b) => b.textContent.startsWith('Haraç iste'))?.textContent ?? null)
console.log('tribute button', haracBtn)
if (!/şans %\d+/.test(haracBtn ?? '')) errors.push('tribute button should show the chance')
await S(() => [...document.querySelectorAll('#diplo-list button')].find((b) => b.textContent.startsWith('Haraç iste'))?.click())
const j0 = await S(() => window.__sessiz.devJournal())
console.log('journal', j0.slice(-1))
if (!j0.some((x) => /Haraç/.test(x) && /(ÖDEDİ|REDDETTİ)/.test(x))) errors.push('tribute outcome not explained in the journal')
const html = await S(() => document.getElementById('diplo-list').textContent)
if (!/Son kararlar/.test(html) || !/Nasıl çalışır/.test(html)) errors.push('diplomacy screen lacks the decision log / help')
await S(() => document.getElementById('diplo').classList.add('hidden'))

// Geliştirici modu.
await start('http://127.0.0.1:4317/?gelistirici')
await page.waitForTimeout(900)
if (!(await S(() => Boolean(document.querySelector('.dev-toggle'))))) errors.push('dev button missing with ?gelistirici')
await S(() => document.querySelector('.dev-toggle').click())
await page.waitForTimeout(300)
const panelText = await S(() => document.querySelector('.dev-panel')?.textContent ?? '')
for (const w of ['Sınırsız kaynak', 'Işınlan', 'Irklar ve sen', 'Irklar arası', 'Diplomasi günlüğü']) if (!panelText.includes(w)) errors.push(`dev panel lacks ${w}`)
const clickDev = (label) => S((l) => [...document.querySelectorAll('.dev-panel button')].find((b) => b.textContent === l)?.click(), label)
await clickDev('Sınırsız kaynak')
await page.waitForTimeout(700)
const res = await S(() => window.__sessiz.partsInfo())
console.log('resources', res.energy, res.ore, res.crystal)
if (!(res.energy > 100000)) errors.push('infinite resources not applied')
await clickDev('Herkesi tanı')
const races = await S(() => window.__sessiz.devRaces())
if (races.some((r) => !r.known)) errors.push('reveal all did not work')
// Işınlan: Güneş Sistemi, Ay'a in.
await S(() => {
  const p = document.querySelector('.dev-panel')
  const sels = [...p.querySelectorAll('section')].find((s) => s.querySelector('select option[value="gunes"]')).querySelectorAll('select')
  sels[0].value = 'gunes'
  sels[0].dispatchEvent(new Event('change'))
})
await page.waitForTimeout(300)
await S(() => {
  const p = document.querySelector('.dev-panel')
  const sels = [...p.querySelectorAll('section')].find((s) => s.querySelector('select option[value="gunes"]')).querySelectorAll('select')
  sels[1].value = 'ay'
})
await clickDev('İn')
await page.waitForFunction(() => window.__sessiz.snap().universe === 'gunes' && window.__sessiz.snap().layer === 'foot', null, { timeout: 60000 }).catch(() => {})
const sn = await S(() => window.__sessiz.snap())
console.log('teleport', sn.universe, sn.layer)
if (sn.universe !== 'gunes' || sn.layer !== 'foot') errors.push('teleport/land failed')
const sq0 = await S(() => window.__sessiz.devMe())
await clickDev('Ekip +10')
const sq1 = await S(() => window.__sessiz.devMe())
console.log('squad', sq0.squad, '->', sq1.squad)
if (!(sq1.squad >= sq0.squad + 10)) errors.push('squad spawn failed')
// Irk: müttefik yap, seni savaşa çağırsın, senden asker istesin.
const f = races.find((r) => r.id !== 'tombis' && !r.extinct).id
await S((id) => window.__sessiz.devAlly(id), f)
const n = await S((id) => window.__sessiz.devCallMe(id), f)
const al = await S(() => window.__sessiz.ally())
console.log('call me', n, al.calls.filter((c) => c.to === 'kepler452').length)
if (!al.calls.some((c) => c.to === 'kepler452' && c.from === f)) errors.push('dev: race did not call you')
await S((id) => window.__sessiz.devRacePop(id, 30), f)
const ask = await S((id) => window.__sessiz.devAskMe(id), f)
if (!ask) errors.push('dev: race did not ask you for troops')
// Irklar arası ödünç.
const others = races.filter((r) => r.id !== f && !r.extinct).map((r) => r.id)
await S((id) => window.__sessiz.devRacePop(id, 30), others[1])
await S(([a, b]) => window.__sessiz.devBotWar(a, b), [others[0], others[2] ?? others[3]])
const bl = await S(([a, b]) => window.__sessiz.devBotLoan(a, b), [others[0], others[1]])
await S(() => window.__sessiz.worldAdvance(60))
const k = (await S(() => window.__sessiz.ally())).contracts.find((c) => c.id === bl)
console.log('bot loan', bl, k?.state, k?.note ?? '')
if (!k || k.state === 'ask') errors.push('dev bot loan not decided after a minute')
// Konsol hileleri.
const h = await S(() => typeof window.hile?.kaynak === 'function' && typeof window.hile?.git === 'function')
if (!h) errors.push('console cheats missing')

console.log(errors.length ? errors.join('\n') : 'v38 ok')
await browser.close()
process.exit(errors.length ? 1 : 0)
