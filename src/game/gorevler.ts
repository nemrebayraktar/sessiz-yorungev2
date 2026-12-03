// Karanlık orman, görevler, günlük, filolar (Game sınıfının metotları; game.ts bunları Game.prototype'a ekler).
import { Game } from '../game'
import { BufferAttribute, BufferGeometry, Mesh, MeshBasicMaterial, SphereGeometry, Vector3 } from 'three'
import { ORIGINS, UNIVERSES, type OriginId, type UniId } from '../origins'
import { CORE_RADIUS, PLAYER_RADIUS } from '../colony'
import { CHARACTER, WAR } from '../races'
import { type Deposit } from '../planets'
import { QUESTS, RACE_STORY, PROLOGUE, SYSTEM_LORE, planetLore, type QuestId } from '../story'
import { factionName } from '../species'
import { PERSONA, bump, friendly, stance } from '../diplomacy'
import { writeSave } from '../persist'
import { SCAN_RANGE, BANDS, type Planet, type RouteTarget, factionTo, vA, vD, vQ, vR, vS, vT, vU, qF, COARSE, vJ, vM, clamp, lerp, smoothstep, fmt, shipForward, must } from './shared'
import { gateDistances } from './rota'

export const gorevlerMethods = {
  darkForest(this: Game) {
    if (this.darkForestOn) return
    this.darkForestOn = true
    const worm = this.holes.find((h) => h.kind === 'worm')
    const at = worm ? worm.pos.clone() : this.pos.clone()
    this.audio.warning()
    this.startCine(
      at,
      new Vector3(0, 1, 0),
      [
        'Ormandan bir ses geldi. Yalnız değilsin.',
        'Diğer türler de seninle aynı anda büyüdü: kendi sistemlerini kolonileştirdiler, gemilerini geliştirdiler, asker bastılar.',
        'Bu mor girdaplar eşikler: solucan delikleri. Her biri başka bir sisteme açılır; hepsi galaksinin ortasındaki dev kara deliğe, Sessiz Avlu\'ya bağlanır.',
        'Artık seni duyabilirler. Diplomasi açıldı: tanış, ittifak kur, ticaret yap ya da savaş.',
        'Hazır olduğunda eşikten geç ve başka sistemleri işgal etmeye başla. Harita kimin nereyi aldığını gösterir.',
      ],
      70,
      24,
      4.6,
      'KARANLIK ORMAN BAŞLADI',
    )
    if (this.cine) {
      this.cine.fresh = true
      // Eşiğe yaklaşma, etrafında dönme, uzaklaşıp yükselme (R = 70).
      this.cine.shots = [
        { a0: 0, a1: 0.3, d0: 2.2, d1: 1.2, h0: 0.2, h1: 0.35, f0: 0, f1: 0 },
        { a0: 0.3, a1: 1.3, d0: 1.2, d1: 1, h0: 0.35, h1: 0.1, f0: 0, f1: 0 },
        { a0: 1.3, a1: 1.6, d0: 0.7, d1: 0.45, h0: 0.05, h1: -0.05, f0: 0, f1: 0 },
        { a0: 1.6, a1: 2.4, d0: 1, d1: 1.6, h0: 0.2, h1: 0.8, f0: 0, f1: 0 },
        { a0: 2.4, a1: 2.8, d0: 1.6, d1: 2.6, h0: 0.8, h1: 1.6, f0: 0, f1: 0 },
      ]
    }
  },

  /** Çekirdek turu: üssün kalbini ve başka ırkların çekirdeklerini anlatır (bir kez). */
  coreTour(this: Game) {
    const planet = this.footPlanet
    const c = this.colonyHere(planet)
    if (!planet || !c || !this.mine(c) || this.tourDone) return false
    this.tourDone = true
    const up = this.worldDir(c.dir, planet, new Vector3())
    const at = planet.pos.clone().addScaledVector(up, planet.def.radius)
    this.startCine(at, up, [
      'Bu senin çekirdeğin: üssünün kalbi. Halkın burada doğar, ekibin burada toplanır.',
      'Çekirdeğin yanında: B üssü yükseltir, T kara tareti, Shift+T hava savunma tareti kurar, K ekip toplar.',
      'Çevresindeki evler halkını barındırır. Üs büyüdükçe kışla (asker eğitimi), atölye (ucuz parça) ve gözcü kulesi (taret menzili) açılır.',
      'Halkının bir kısmı işçidir: yataklara yürür, kazar, madeni ve kristali buraya taşır. Askerler onlara eşlik eder.',
      'Diğer ırkların da tıpkı bunun gibi çekirdekleri var. Bir üssü almak için savunmacılarını ve taretlerini düşürürsün; çekirdek düşerse üs düşer.',
      'Y komuta paneli: bütün kolonilerin, işçilerin, askerlerin ve taretlerin. Seyahat ederken de açılır.',
    ], Math.max(18, this.coreReach(c) * 2.2), 9)
    // Birimler çekim yarıçapı (R) cinsinden: açı, uzaklık, yükseklik, bakış yüksekliği; başlangıç → bitiş.
    if (this.cine) {
      this.cine.fresh = true
      this.cine.shots = [
        // 1) Çekirdek: dibinden yukarı bakarak başlar, vinçle yükselip bütününü gösterir.
        { a0: 0.2, a1: 0.5, d0: 0.35, d1: 0.75, h0: 0.04, h1: 0.45, f0: 0.35, f1: 0.12 },
        // 2) Kısayollar: göz hizasında yandan yavaşça yaklaşır.
        { a0: 1.3, a1: 1.15, d0: 0.9, d1: 0.55, h0: 0.14, h1: 0.12, f0: 0.08, f1: 0.08, side: 0.5 },
        // 3) Evler: tepeden aşağı bakan geniş plan, yavaşça alçalır.
        { a0: 2.4, a1: 2.9, d0: 0.25, d1: 0.5, h0: 1.7, h1: 1.05, f0: 0, f1: 0 },
        // 4) İşçiler: yere yakın, yanlamasına kayan takip çekimi.
        { a0: 3.6, a1: 4.4, d0: 1.15, d1: 1.15, h0: 0.08, h1: 0.1, f0: 0.05, f1: 0.05 },
        // 5) Diğer ırklar: geri çekilip yukarı yükselir; üs gezegenin üstünde küçülür.
        { a0: 4.6, a1: 5.0, d0: 0.9, d1: 1.8, h0: 0.5, h1: 2.4, f0: 0.1, f1: 0 },
        // 6) Komuta paneli: yeniden göz hizasına iner, çekirdeğe döner.
        { a0: 5.4, a1: 6.1, d0: 1.0, d1: 0.7, h0: 0.6, h1: 0.2, f0: 0.1, f1: 0.14 },
      ]
    }
    return true
  },

  /** Ekran ortasında kısa kutlama yazısı (görev tamamlandı). */
  celebrate(this: Game, title: string, sub: string) {
    const el = document.getElementById('celebrate')
    if (!el) return
    this.domSet('cel-title', title)
    this.domSet('cel-sub', sub)
    el.classList.remove('on')
    void el.offsetWidth
    el.classList.add('on')
  },

  /** Gemi eğitimde "Gemine bin" adımında ortaya çıkar (rehber kapalıysa hep hazır). */
  shipReady(this: Game) {
    // Brifingsiz test kipinde (eski testler) gemi baştan hazırdır.
    return !this.testBrief || this.tutorialAt('fly')
  },

  applyReveal(this: Game) {
    const key = QUESTS.map((q) => (this.tutorialAt(q.id) ? 1 : 0)).join('')
    if (key === this.revealKey) return
    const fresh = this.revealKey !== ''
    const before = this.revealKey
    this.revealKey = key
    const parts: [string, string][] = [
      ['.clocks .ratio', 'gate'],
      ['#speed', 'fly'],
      ['#dist', 'fly'],
      ['#uni-name', 'fly'],
      ['#home-flag', 'fly'],
      ['#weapon-name', 'fly'],
      ['#res-chip', 'mine'],
      ['#colony-flag', 'outpost'],
      ['#score', 'orbit'],
      ['#best', 'orbit'],
      ['#energy', 'fortify'],
      ['#vis', 'silent'],
      ['.radar-wrap', 'fly'],
      ['#heading', 'fly'],
      ['#horizon', 'fly'],
      ['#route-hint', 'fly'],
      ['#beacons', 'fly'],
      ['#btn-map', 'gate'],
      ['#btn-diplo', 'meet'],
      ['#abilities', 'clear'],
      ['#skill-chip', 'clear'],
      ['#base-hud', 'fortify'],
    ]
    for (const [sel, q] of parts) {
      const el = document.querySelector<HTMLElement>(sel)
      const box = el?.closest<HTMLElement>('.stat') ?? el
      box?.classList.toggle('tut-hide', !this.tutorialAt(q))
    }
    // Gemi ilk kez ortaya çıkınca: ışık ve kısa kutlama.
    const fly = QUESTS.findIndex((q) => q.id === 'fly')
    if (fresh && before[fly] === '0' && key[fly] === '1' && this.layer === 'foot' && this.footPlanet) {
      this.fx.flash(this.parkedShip, 0x9ad8ff, 6, 0.6)
      this.fx.explosion(this.parkedShip, 0x9ad8ff, 1.6, this.parkedShip.clone().sub(this.footPlanet.pos).normalize())
      this.celebrate('Gemin hazır', 'Ekibinle gemine yürü ve L ile bin')
    }
  },

  /** Eğitim kapısı: rehber açıkken bir mekanik, öğretildiği adıma gelmeden açılmaz. */
  tutorialAt(this: Game, id: string) {
    if (!this.save.settings.guide || this.testGates === false) return true
    const at = QUESTS.findIndex((q) => q.id === id)
    return at < 0 || this.questIdx >= at
  },

  /** Görev kartını küçült / aç (× ile). Yeni bir eğitim adımı gelince kart kendiliğinden açılır. */
  setQuestMini(this: Game, on: boolean) {
    this.save.settings.questMini = on
    writeSave(this.save)
    document.getElementById('quest')?.classList.toggle('mini', on)
    if (on) this.toast('Görev kartı küçüldü: yuvarlağa tıklayınca geri açılır (J: görev günlüğü).')
  },

  showMiniTut(this: Game) {
    if (this.save.settings.miniTut) return
    this.miniTutT = 0
    document.getElementById('mini-tut')?.classList.remove('hidden')
  },

  closeMiniTut(this: Game) {
    document.getElementById('mini-tut')?.classList.add('hidden')
    this.save.settings.miniTut = true
    writeSave(this.save)
    if (this.mode === 'map' && !this.touchy() && !this.cursorPanelOpen()) this.input.requestLock()
  },

  paintQuest(this: Game, force: boolean) {
    const el = document.getElementById('quest')
    if (!el) return
    const show = this.save.settings.guide && (this.mode === 'map' || this.mode === 'combat')
    el.classList.toggle('hidden', !show)
    if (this.questMiniIdx !== this.questIdx) {
      // Yeni adım: küçültülmüş kart açılır (serbest oyunda küçük kalır).
      if (this.questMiniIdx >= 0 && this.quest().id !== 'free' && this.save.settings.questMini) this.save.settings.questMini = false
      this.questMiniIdx = this.questIdx
    }
    el.classList.toggle('mini', Boolean(this.save.settings.questMini))
    el.classList.toggle('done', this.questDoneT > 0)
    if (!show && !force) return
    const q = this.quest()
    const t = this.questTarget()
    this.domSet('q-ch', q.id === 'free' ? q.chapter : `${q.chapter} · Adım ${this.questIdx + 1}/${QUESTS.length - 1}`)
    this.domSet('q-title', this.questTitle(q, t.name))
    this.domSet('q-num', q.id === 'free' ? '★' : String(this.questIdx + 1))
    const prog = document.getElementById('q-prog')
    if (prog) prog.style.width = `${Math.round((this.questIdx / Math.max(1, QUESTS.length - 1)) * 100)}%`
    let extra = ''
    if (q.id === 'walk') extra = ` (${Math.min(22, Math.floor(this.questWalk))}/22)`
    if (q.id === 'silent') extra = this.layer === 'ship' ? ` · ${this.silent ? 'süzülüyorsun' : 'V\'ye bas'} ${Math.min(3, this.questSilentT).toFixed(1)}/3 sn` : ' · önce gemine bin'
    if (q.id === 'mine' && this.layer === 'foot' && this.footPlanet) {
      const d = this.nearestDeposit(this.footPlanet, vT)
      if (d) extra = ` · en yakın yatak ${fmt(d.distanceTo(this.pos))} m (◆ işaretini izle)`
    }
    if (q.id === 'clear' && this.layer === 'foot') {
      const wild = this.locals.filter((l) => l.alive && !l.friendly).length
      extra = wild > 0 ? ` · ${wild} Gariban kaldı · ekip ${this.squadSize()}` : ''
    }
    if (q.id === 'orbit') {
      const n = this.fleets.filter((f) => f.gariban).reduce((a, f) => a + f.count, 0)
      if (n) extra = ` · ${n} hurda gemi`
    }
    if (q.id === 'wave') {
      const hc = this.homeColony()
      if (hc && hc.state === 'idle') extra = ` · dalgaya ${Math.max(0, Math.ceil(hc.countdown))} sn`
    }
    if (q.id === 'squad' || q.id === 'capture' || q.id === 'border') extra += ` · ekip ${this.squadSize()}`
    if (q.id === 'outpost' && this.layer === 'foot') {
      const wild = this.locals.filter((l) => l.alive && !l.friendly).length
      if (wild > 0) extra = ` · ${wild} yerli kaldı`
    }
    this.domSet('q-hint', (this.touchy() ? q.touch : q.hint) + extra)
    const now = q.id === 'free' ? '' : this.questNow(q.id, t)
    const el2 = document.getElementById('q-now')
    if (el2 && el2.dataset.v !== now) {
      el2.dataset.v = now
      el2.innerHTML = now ? `Şimdi: ${now}` : ''
    }
  },

  /** Görevin şu anki tek adımı: nerede olduğuna bakar (yanlış gezegen, gemide, yayada) ve tuşu söyler. */
  questNow(this: Game, id: QuestId, t: { route: RouteTarget | null; name: string }): string {
    const k = (key: string, touch: string) => `<b>${this.touchy() ? touch : key}</b>`
    const r = t.route
    const foot = this.layer === 'foot'
    // Önce yer: hedef başka sistemdeyse eşikten geç; başka gezegendeyse gemiye bin ve uç.
    if (r && r.system && r.system !== this.universeId) {
      if (foot) return `gemine yürü ve ${k('L', 'Bin')} ile bin; sonra ◆ işaretindeki eşiğe uç.`
      return `◆ işaretini izle: eşiğe uç ve içine dal (${UNIVERSES[r.system].name}).`
    }
    if (r && r.kind === 'planet') {
      const planet = this.planets.find((p) => p.def.id === r.id)
      const onIt = foot && this.footPlanet?.def.id === r.id
      if (!onIt && planet) {
        if (foot) return `bu gezegen değil. Gemine yürü (⌂ işareti), ${k('L', 'Bin')} ile bin, sonra ${planet.def.name}'e uç.`
        const d = this.pos.distanceTo(planet.pos) - planet.def.radius
        const needsLand = id !== 'orbit' && id !== 'aa'
        if (d < 140 && needsLand) return `${planet.def.name} altında: ${k('L', 'İn')} ile in.`
        if (id === 'orbit' || id === 'aa') return `${planet.def.name} yörüngesine uç (◆ ${fmt(Math.max(0, d))} m), yaklaşınca ${k('F', 'Saldır')} ile çatışmaya gir.`
        return `${planet.def.name}'e uç: ◆ işaretini izle (${k('W', 'ileri')} ileri, ${k('Shift', 'Hız')} hız) · ${fmt(Math.max(0, d))} m.`
      }
    }
    switch (id) {
      case 'walk':
        return `${k('WASD', 'sol çubuk')} ile yürü, fareyle bak.`
      case 'mine':
        return foot ? `⛏ işaretindeki parlayan yatağa yürü, yanında ${k('F', 'Kaz')} ile kaz.` : `bir gezegene in (${k('L', 'İn')}) ve ⛏ yatağı bul.`
      case 'fortify':
        return `çekirdeğin yanında ${k('T', 'Taret')} ile taret kur (ya da çekirdeğe girip ${k('B', 'Geliştir')}).`
      case 'squad':
        return `çekirdeğin yanında ${k('K', 'Ekip')}: askerlerin seni izlemeye başlar.`
      case 'fly':
        return foot ? `gemine yürü (⌂), ${k('L', 'Bin')} ile bin.` : `◆ işaretine uç.`
      case 'land':
        return `gezegenin üstündeyken ${k('L', 'İn')}.`
      case 'clear':
        return `Garibanları bul ve ${k('F', 'Yumruk')} ile vur; ekibin de saldırır (${k('6', 'Saldır')}).`
      case 'outpost':
      case 'outpost2':
        return `yerliler temizse ${k('B', 'Üs kur')} ile karakol kur.`
      case 'silent':
        return foot ? `gemine bin (${k('L', 'Bin')}).` : `${k('V', 'Sessiz')} ile motoru kapat, 3 sn süzül.`
      case 'scan':
        return foot ? `gemine bin (${k('L', 'Bin')}).` : `${k('T', 'Tara')} ile sistemi tara.`
      case 'orbit':
        return `yörüngedeki hurda gemilere yaklaş ve ${k('F', 'Saldır')} ile kapış.`
      case 'order':
        return `${k('Y', 'Emir')} ile komuta panelini aç ve bir duruş/dizilim seç.`
      case 'wave': {
        const hc = this.homeColony()
        if (hc && this.colonyHere() !== hc) return `dalga yalnız sen ev üssündeyken gelir: ev gezegenine dön ve in.`
        return hc && hc.state === 'wave' ? `saldırganları vur (${k('F', 'Yumruk')}, yetenek ${k('G', 'Yetenek')}); taretlerin de ateş ediyor.` : `üssün yanında bekle: dalga ${Math.max(0, Math.ceil(hc?.countdown ?? 0))} sn sonra.`
      }
      case 'airdef': {
        const hc = this.homeColony()
        const hasAA = Boolean(hc?.turrets.some((x) => x.alive && x.kind === 'hava'))
        if (this.airStage === 0) return foot ? `1. aşama: gemine bin (${k('L', 'Bin')}); üssünün üstündeki iki eğitim hedefini vuracaksın.` : `1. aşama: üssünün üstündeki iki eğitim hedefine yaklaş ve vur (sol tık; ${this.droneKills}/2). Ateş etmezler.`
        if (this.airStage === 1) return hc && this.colonyHere() === hc ? `2. aşama: çekirdeğin yanında ${k('Shift+T', 'Taret')} ile hava savunma tareti kur.` : `2. aşama: ev üssüne in (${k('L', 'İn')}); orada hava savunma tareti kuracaksın.`
        if (!hasAA) return hc && this.colonyHere() === hc ? `çekirdeğin yanında ${k('Shift+T', 'Taret')} ile hava savunma tareti kur.` : `ev üssüne dön ve in; orada hava savunma tareti kuracaksın.`
        return this.fleets.some((f) => f.bomber) ? `akıncılar üssünün üstünde: taretin vuruyor; gemine binip ${k('F', 'Saldır')} ile sen de kapışabilirsin.` : `taret hazır; akıncılar birazdan gelir (üssün yanında bekle).`
      }
      case 'upgrade':
        return foot ? `gemine yürü (⌂) ve ${k('U', 'Geliştir')}: bir yuva ve bir parça seç.` : `gemideyken ${k('U', 'Geliştir')}: bir yuva ve bir parça seç.`
      case 'gate':
        return `◆ işaretindeki mor girdaba (eşik) dal.`
      case 'meet': {
        const ev = this.fleets.find((f) => f.envoy)
        return ev ? `${factionName(ev.faction as OriginId)} elçisi ${Math.round(ev.pos.distanceTo(this.pos))} uzakta, sana geliyor: yanına gelince ${k('I', 'Konuş')} ve bir seçim yap.` : `elçi filosu yolda; birazdan gelir (ya da ${k('O', 'Diplomasi')}).`
      }
      case 'capture':
      case 'border':
        return `ekibinle (${k('K', 'Ekip')}) düşman üssüne in, ${k('6', 'Saldır')} emri ver: savunmacıları ve taretleri düşürün, üs çöker; sonra B ile kendi üssünü kur.`
      case 'avlu':
        return `◆ işaretindeki eşikten Sessiz Avlu'ya geç ve dev kara deliğe yaklaş (içine girme).`
      default:
        return ''
    }
  },

  /** Ekranda bir işareti dünya noktasına yerleştir; ekran dışındaysa kenarda ok. */
  placeMark(this: Game, el: HTMLElement, spot: Vector3) {
    vQ.copy(spot).applyMatrix4(this.camera.matrixWorldInverse)
    const behind = vQ.z > 0
    vQ.copy(spot).project(this.camera)
    let x = vQ.x
    let y = vQ.y
    if (behind) {
      x = -x
      y = -y
    }
    const off = behind || Math.abs(x) > 0.9 || Math.abs(y) > 0.86
    if (off) {
      const m = Math.max(Math.abs(x) / 0.88, Math.abs(y) / 0.8, 1e-3)
      x /= m
      y /= m
    }
    el.style.left = `${(x * 0.5 + 0.5) * 100}%`
    el.style.top = `${(-y * 0.5 + 0.5) * 100}%`
    el.classList.toggle('edge', off)
    const arrow = el.querySelector<HTMLElement>('i')
    if (arrow) arrow.style.transform = off ? `rotate(${Math.atan2(-y, x) + Math.PI / 2}rad)` : ''
  },

  /** Yayayken üs işareti: kendi üssün "⌂ Üssün", düşman üssü "⚔ Düşman çekirdeği" (her zaman, kenarda okla). */
  paintBaseMark(this: Game) {
    const el = document.getElementById('base-mark')
    if (!el) return
    const planet = this.layer === 'foot' ? this.footPlanet : null
    const c = planet ? this.colonyHere(planet) : null
    if (!planet || !c || this.mode !== 'map' || this.photo) {
      el.classList.add('hidden')
      return
    }
    const spot = this.surfacePos(this.worldDir(c.dir, planet, vQ), planet, 6, vU)
    const d = spot.distanceTo(this.pos)
    if (d < 12) {
      el.classList.add('hidden')
      return
    }
    el.classList.remove('hidden')
    el.classList.toggle('enemy', !this.mine(c))
    this.placeMark(el, spot)
    this.domSet('base-mark-name', this.mine(c) ? (c.kind === 'main' ? 'Ana üssün' : 'Kolonin') : `${factionName(c.owner)} çekirdeği`)
    this.domSet('base-mark-dist', fmt(d))
  },

  /** Yayayken en yakın kaynak yatağı işareti (görev "kaynak topla" değilse küçük, ◆ zaten onu gösterir). */
  paintDepositMark(this: Game) {
    const el = document.getElementById('dep-mark')
    if (!el) return
    const planet = this.layer === 'foot' ? this.footPlanet : null
    const spot = planet && this.mode === 'map' && !this.photo && this.quest().id !== 'mine' ? this.nearestDeposit(planet, vT) : null
    const d = spot ? spot.distanceTo(this.pos) : 0
    if (!spot || d < 6 || d > 700) {
      el.classList.add('hidden')
      return
    }
    el.classList.remove('hidden')
    this.placeMark(el, spot)
    this.domSet('dep-dist', fmt(d))
  },

  /** Yayayken gemi uzaktaysa ekranda (ya da kenarda okla) gemi işareti. */
  paintShipMark(this: Game) {
    const el = document.getElementById('ship-mark')
    if (!el) return
    const d = this.pos.distanceTo(this.parkedShip)
    if (this.layer !== 'foot' || this.mode !== 'map' || d < 14 || this.photo || !this.shipReady()) {
      el.classList.add('hidden')
      return
    }
    el.classList.remove('hidden')
    vQ.copy(this.parkedShip).applyMatrix4(this.camera.matrixWorldInverse)
    const behind = vQ.z > 0
    vQ.copy(this.parkedShip).project(this.camera)
    let x = vQ.x
    let y = vQ.y
    if (behind) {
      x = -x
      y = -y
    }
    const off = behind || Math.abs(x) > 0.9 || Math.abs(y) > 0.86
    if (off) {
      const m = Math.max(Math.abs(x) / 0.88, Math.abs(y) / 0.8, 1e-3)
      x /= m
      y /= m
    }
    el.style.left = `${(x * 0.5 + 0.5) * 100}%`
    el.style.top = `${(-y * 0.5 + 0.5) * 100}%`
    el.classList.toggle('edge', off)
    const arrow = el.querySelector<HTMLElement>('i')
    if (arrow) arrow.style.transform = off ? `rotate(${Math.atan2(-y, x) + Math.PI / 2}rad)` : ''
    this.domSet('ship-dist', fmt(d))
  },

  /** Ekrandaki ◆ hedef işareti: hedef görünüyorsa üstünde, değilse ekran kenarında yön oku. */
  paintQuestMark(this: Game) {
    const el = document.getElementById('quest-mark')
    if (!el) return
    const obj = this.objectiveSpot()
    const spot = obj?.pos ?? null
    const onTarget = !obj?.local && this.layer === 'foot' && this.footPlanet && this.route?.kind === 'planet' && this.route.id === this.footPlanet.def.id
    if (!spot || !this.save.settings.guide || this.mode !== 'map' || onTarget || this.photo) {
      el.classList.add('hidden')
      return
    }
    el.classList.remove('hidden')
    vQ.copy(spot).applyMatrix4(this.camera.matrixWorldInverse)
    const behind = vQ.z > 0
    vQ.copy(spot).project(this.camera)
    let x = vQ.x
    let y = vQ.y
    if (behind) {
      x = -x
      y = -y
    }
    const off = behind || Math.abs(x) > 0.9 || Math.abs(y) > 0.86
    if (off) {
      const m = Math.max(Math.abs(x) / 0.88, Math.abs(y) / 0.8, 1e-3)
      x /= m
      y /= m
    }
    el.style.left = `${(x * 0.5 + 0.5) * 100}%`
    el.style.top = `${(-y * 0.5 + 0.5) * 100}%`
    el.classList.toggle('edge', off)
    const arrow = el.querySelector<HTMLElement>('i')
    if (arrow) arrow.style.transform = off ? `rotate(${Math.atan2(-y, x) + Math.PI / 2}rad)` : ''
    this.domSet('quest-dist', fmt(this.pos.distanceTo(spot)))
  },

  /** Gezegene inince: anlatı kartı ve keşif günlüğü. */
  discover(this: Game, planet: Planet) {
    const c = this.colonyHere(planet)
    const owner = c && !this.mine(c) ? factionName(c.owner) : undefined
    const lore = planetLore(planet.def, owner, false)
    if (!this.discovered.some((d) => d.id === planet.def.id)) {
      this.discovered.push({ id: planet.def.id, name: planet.def.name, system: UNIVERSES[this.universeId].name, lore })
      const card = document.getElementById('lore-card')
      if (card) {
        this.domSet('lore-name', `${planet.def.name} · ${UNIVERSES[this.universeId].name}`)
        this.domSet('lore-text', lore)
        card.classList.remove('hidden')
        card.classList.add('on')
        window.clearTimeout(this.loreTimer)
        this.loreTimer = window.setTimeout(() => card.classList.remove('on'), 7000)
      }
    }
  },

  /** Seçimden sonra: önsöz + türün açılış sahnesi, sonra yolculuk başlar. */
  beginStory(this: Game) {
    const race = RACE_STORY[this.originId]
    this.storyPending = true
    this.showStory(`${race.people} · Önsöz`, [...PROLOGUE, race.opening].join('\n'), 'Yola çık')
  },

  /** Oyun içinde açılan katalog/hikâye kartı ya da günlük: okurken dünya bekler. */
  readingOpen(this: Game) {
    if (this.mode !== 'map') return false
    return !must<HTMLElement>('story').classList.contains('hidden') || !must<HTMLElement>('journal').classList.contains('hidden')
  },

  closeReading(this: Game) {
    if (!must<HTMLElement>('story').classList.contains('hidden')) must<HTMLButtonElement>('story-go').click()
    else must<HTMLElement>('journal').classList.add('hidden')
    if (!this.touchy()) this.input.requestLock()
    this.snapCamera = true
  },

  /** Tanıdığın ırk (karşılaştın ya da adını öğrendin): ırklar arası haberler yalnız tanıdıkların için gelir. */
  knownRace(this: Game, f: OriginId | null | undefined) {
    return Boolean(f && (f === this.originId || this.raceSeen.has(f) || this.relOf(f).known))
  },

  /** Barışta (ya da gergin ama savaşta olmayan) bir ırka saldırırsan barış bozulur: artık savaştasınız. */
  /** Müttefikin mi? Müttefike saldırılamaz: önce Diplomasi'den ittifaktan ayrılmak gerekir. */
  allyOfMe(this: Game, f: string | null | undefined) {
    return Boolean(f && f !== this.originId && this.relOf(f as OriginId).ally)
  },

  /** Müttefike saldırı engellendi: ne yapman gerektiğini söyle (sık tekrarlamadan). */
  allyBlocked(this: Game, f: OriginId) {
    const now = performance.now()
    if (now - this.allyWarnT < 6000) return
    this.allyWarnT = now
    this.toast(`${factionName(f)} müttefikin: sen de ekibin de onlara saldıramazsınız. Saldırmak için önce Diplomasi → İttifaktan ayrıl.`)
  },

  /** Barışı bozar; müttefikse bozmaz ve false döner (saldırı geçersiz). */
  breakPeace(this: Game, f: OriginId | undefined) {
    if (!f || f === this.originId || this.finLog) return true
    const r = this.relOf(f)
    if (r.ally) {
      this.allyBlocked(f)
      return false
    }
    if (stance(r) === 'savaş') return true
    r.known = true
    r.rel = Math.min(r.rel, -70)
    r.cool = 0
    this.audio.warning()
    this.toast(`${factionName(f)} ile barışı bozdun: artık savaştasınız! Savunmacıları üstüne geliyor.`)
    this.feed('⚔', `${factionName(f)} ile barış bozuldu: savaştasınız`, 'bad')
    this.dlog(`Barışı bozdun: ${factionName(f)} (saldırın yüzünden) · ilişki −70 · müttefiklerini çağırırlar, savunmacıları sana saldırır, yardım filosu gelir`)
    // Bulunduğun gezegendeki üssü alarma geçer: bütün savunmacılar seni avlar, yardım çağrılır.
    const planet = this.layer === 'foot' ? this.footPlanet : this.focusPlanet
    const here = planet ? this.colonyHere(planet) : null
    if (here && here.owner === f) {
      for (const u of this.units) if (u.alive && u.faction === f && !u.squad && u.kind !== 'worker') u.hunter = true
      this.besiege(here.planetId)
      this.callDefense(here, Math.max(6, this.playerThreat()))
      // Gemideysen üssün hangarından önleyiciler kalkar ve seni avlar (yerdeysen savunmacılar zaten üstünde).
      if (this.layer === 'ship' && planet && (this.shipsOf(here) >= 1 || this.isHomeBase(here) || here.pop >= 4) && !this.fleets.some((x) => x.faction === f && x.state === 'hunt')) {
        const n = clamp(Math.round(this.shipsOf(here)), 2, 5)
        vA.subVectors(this.pos, planet.pos).normalize()
        const at = planet.pos.clone().addScaledVector(vA, planet.def.radius + 18)
        const fl = this.spawnFleet(n, 1 + Math.min(3, this.tierMul(f)), at, 'hunt')
        fl.faction = f
        fl.state = 'hunt'
        fl.talked = true
        fl.crew = n * 3
        fl.funded = true
        fl.lastKnown.copy(this.pos)
        this.toast(`${factionName(f)} üssünden ${n} önleyici kalktı: peşindeler!`)
      }
    }
    this.callAllies(f, this.originId, 'senin saldırın')
    return true
  },

  atWarBots(this: Game, a: OriginId, b: OriginId) {
    const t = this.botWars.get(this.pactKey(a, b))
    return t !== undefined && this.properTime - t < 900 && !this.pacted(a, b)
  },

  warDeclared(this: Game, a: OriginId, b: OriginId, where: string) {
    if (a !== this.originId && b !== this.originId) {
      const fresh = !this.atWarBots(a, b)
      this.botWars.set(this.pactKey(a, b), this.properTime)
      if (fresh) {
        this.raceLog(a, `${factionTo(b)} savaş açtı (${where})`)
        this.raceLog(b, `${factionName(a)} saldırdı (${where})`)
        this.botRel.set(this.pactKey(a, b), Math.min(this.relBetween(a, b), -40))
        // Savaş açılan taraf müttefiklerini yanına çağırır.
        if (!this.finLog) this.callAllies(b, a, where)
      }
    }
    if (this.finLog || !this.knownRace(a) || !this.knownRace(b)) return
    const key = `${a}>${b}`
    if (this.warNews.has(key)) return
    this.warNews.add(key)
    const ra = stance(this.relOf(a))
    const rb = stance(this.relOf(b))
    const note = (n: string, st: string) => (st === 'savaş' ? `${n} ile savaştasın` : st === 'barış' || st === 'ittifak' ? `${n} ile barıştasın` : '')
    const extra = [note(factionName(a), ra), note(factionName(b), rb)].filter(Boolean).join(', ')
    this.feed('⚔', `${factionName(a)}, ${factionTo(b)} savaş açtı (${where})${extra ? ` · ${extra}` : ''}`, 'info')
  },

  /** Bir ırkla ilk karşılaşma (nasıl olursa olsun: savaş, üslerini görmek, filo çatışması, çıkarma): katalog kartı
   *  görüntüsüyle açılır (okurken dünya bekler). Konuşma diyaloğundaysan katalog diyalogun içinde zaten var. */
  meetRace(this: Game, fac: OriginId | undefined, how: string) {
    if (!fac || fac === this.originId || this.raceSeen.has(fac)) return
    this.raceSeen.add(fac)
    this.relOf(fac).known = true
    if (!this.testBrief) return
    this.catalogQueue.push({ fac, how })
  },

  pumpCatalog(this: Game) {
    if (!this.catalogQueue.length || this.mode !== 'map' || this.encounter || this.briefing || this.cine || this.fall || this.fading) return
    if (!must<HTMLElement>('story').classList.contains('hidden')) return
    const next = this.catalogQueue.shift()
    if (next) this.showStory(`Katalog · İlk karşılaşma · ${factionName(next.fac)}`, `${next.how}\n${this.raceCatalog(next.fac)}`, 'Anladım', next.fac)
  },

  raceCatalog(this: Game, fac: OriginId) {
    const w = WAR[fac]
    const r = RACE_STORY[fac]
    return [
      r.who,
      `Gelişmişlik: ${w.tier}. Gemileri: ${w.fleet}.`,
      `Savaş biçimi: ${w.tactic}`,
      w.deterrent ? `⚠ ${w.deterrent}` : 'Caydırıcı özel silahları yok.',
      `Gemi: ${r.ship} — ${r.shipBlurb}`,
      `Karakter: ${CHARACTER[fac].kind}. ${CHARACTER[fac].blurb}`,
      ...this.raceTies(fac),
      ...(this.relOf(fac).known ? this.stanceGuide(fac, true) : []),
      ...this.raceDeals(fac),
      ...this.raceStory(fac, 5),
    ].join('\n')
  },

  /** Müttefikleri ve savaştıkları (tanıdığın ırklar). */
  raceTies(this: Game, fac: OriginId) {
    if (this.extinct.has(fac)) return ['☠ Yok oldu.']
    const pals = ORIGINS.filter((x) => x.id !== fac && x.id !== this.originId && this.pacted(fac, x.id) && this.knownRace(x.id)).map((x) => factionName(x.id))
    const foes = ORIGINS.filter((x) => x.id !== fac && x.id !== this.originId && this.knownRace(x.id) && this.atWarBots(fac, x.id)).map((x) => factionName(x.id))
    const n = Object.values(this.colonies).filter((c) => c.owner === fac).length
    return [`Üsler: ${n} · 🤝 ${pals.length ? pals.join(', ') : 'müttefiki yok'}${foes.length ? ` · ⚔ ${foes.join(', ')}` : ''}`]
  },

  /** İlişkileri (güçlü olanlar) ve süren anlaşmaları. */
  raceDeals(this: Game, fac: OriginId) {
    if (this.extinct.has(fac)) return []
    const out: string[] = []
    const rels = ORIGINS.filter((o) => o.id !== fac && (o.id === this.originId || this.knownRace(o.id)) && !this.extinct.has(o.id))
      .map((o) => ({ id: o.id, v: Math.round(this.relBetween(fac, o.id)) }))
      .filter((x) => Math.abs(x.v) >= 25)
      .sort((a, b) => b.v - a.v)
      .slice(0, 5)
      .map((x) => `${x.id === this.originId ? 'sen' : factionName(x.id)} ${x.v > 0 ? '+' : ''}${x.v}`)
    if (rels.length) out.push(`İlişkileri: ${rels.join(' · ')}`)
    for (const k of this.contracts) if ((k.lender === fac || k.borrower === fac) && ['travel', 'active', 'due'].includes(k.state)) out.push(this.contractText(k))
    return out
  },

  /** Son olaylar (katalog geçmişi). */
  raceStory(this: Game, fac: OriginId, n: number) {
    const h = this.raceHistory[fac] ?? []
    return h.length ? ['Geçmişi:', ...h.slice(-n).map((x) => `• ${x}`)] : []
  },

  showStory(this: Game, eyebrow: string, text: string, button: string, who: OriginId | 'gariban' | null = null) {
    // Kara deliğe düşerken (final ya da spagettileşme) hiçbir bilgi kartı açılmaz.
    if (this.fall) return
    if (this.mode === 'map') this.input.exitLock()
    const shot = document.getElementById('story-shot') as HTMLCanvasElement | null
    if (shot) {
      shot.classList.toggle('hidden', !who)
      if (who) this.raceShot(shot, who)
    }
    this.domSet('story-eyebrow', eyebrow)
    const body = document.getElementById('story-body')
    if (body) {
      body.innerHTML = ''
      for (const para of text.split('\n')) {
        const p = document.createElement('p')
        p.textContent = para
        body.append(p)
      }
    }
    this.domSet('story-go', button)
    must<HTMLElement>('story').classList.remove('hidden')
  },

  openJournal(this: Game, tab: 'quest' | 'story' | 'lore' = 'quest') {
    this.journalTab = tab
    this.renderJournal()
    must<HTMLElement>('journal').classList.remove('hidden')
  },

  renderJournal(this: Game) {
    const body = document.getElementById('journal-body')
    if (!body) return
    document.querySelectorAll<HTMLButtonElement>('#journal .tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === this.journalTab))
    body.innerHTML = ''
    const add = (tag: string, text: string, cls = '') => {
      const el = document.createElement(tag)
      el.textContent = text
      if (cls) el.className = cls
      body.append(el)
      return el
    }
    if (this.journalTab === 'quest') {
      const q = this.quest()
      const t = this.questTarget()
      // "Bu görevi atla" hep aynı yerde: sekmelerin hemen altında, sağda (içerik uzunluğuna göre kaymaz).
      if (q.id !== 'free') {
        const skip = document.createElement('button')
        skip.type = 'button'
        skip.className = 'quest-skip'
        skip.textContent = 'Bu görevi atla'
        skip.addEventListener('click', () => this.skipQuest())
        body.append(skip)
      }
      add('p', q.chapter, 'eyebrow')
      add('h3', this.questTitle(q, t.name))
      add('p', q.story)
      add('p', this.touchy() ? q.touch : q.hint, 'fine')
      if (this.questLog.length) {
        add('p', 'Tamamlananlar', 'eyebrow')
        const ul = document.createElement('ul')
        ul.className = 'done-list'
        for (const line of this.questLog) {
          const li = document.createElement('li')
          li.textContent = `✔ ${line}`
          ul.append(li)
        }
        body.append(ul)
      }
    } else if (this.journalTab === 'story') {
      const race = RACE_STORY[this.originId]
      for (const para of PROLOGUE) add('p', para)
      add('p', race.people, 'eyebrow')
      add('p', race.who)
      add('p', race.opening)
      const sys = SYSTEM_LORE[this.universeId]
      if (sys) {
        add('p', 'Bulunduğun sistem', 'eyebrow')
        add('p', sys)
      }
    } else {
      if (!this.discovered.length) add('p', 'Henüz bir gezegene inmedin. İndiğin her dünyanın hikâyesi buraya yazılır.', 'fine')
      for (const d of this.discovered.slice().reverse()) {
        add('p', `${d.name} · ${d.system}`, 'eyebrow')
        add('p', d.lore)
      }
    }
  },

  /** Görevin şu anki somut hedefi: yayayken yatak, çekirdek, gemi, yerli ya da düşman üssü; gemideyken keşif gemisi.
   *  Yoksa rota hedefi (gezegen/kapı). Ekrandaki ◆ ve radardaki elmas bunu gösterir. */
  objectiveSpot(this: Game): { pos: Vector3; local: boolean } | null {
    const q = this.quest().id
    const out = this.objSpot
    const planet = this.layer === 'foot' ? this.footPlanet : null
    if (planet) {
      const c = this.colonyHere(planet)
      const shipQuest = q === 'silent' || q === 'scan' || q === 'orbit' || q === 'upgrade' || q === 'gate' || q === 'meet' || q === 'avlu' || (q === 'fly' && planet.def.home)
      if (q === 'mine') {
        const d = this.nearestDeposit(planet)
        if (d) return { pos: out.copy(d), local: true }
      }
      if ((q === 'fortify' || q === 'squad' || q === 'order' || q === 'wave') && c && this.mine(c)) {
        return { pos: this.surfacePos(this.worldDir(c.dir, planet, vQ), planet, 2, out), local: true }
      }
      if (q === 'clear' || q === 'outpost' || q === 'capture' || q === 'border') {
        let best: Vector3 | null = null
        let bd = Infinity
        for (const l of this.locals) {
          if (!l.alive || l.friendly) continue
          const d = l.root.position.distanceTo(this.pos)
          if (d < bd) {
            bd = d
            best = l.root.position
          }
        }
        if (best) return { pos: out.copy(best), local: true }
        if (c && !this.mine(c)) return { pos: this.surfacePos(this.worldDir(c.dir, planet, vQ), planet, 2, out), local: true }
      }
      if (shipQuest && this.pos.distanceTo(this.parkedShip) > 10) return { pos: out.copy(this.parkedShip), local: true }
    }
    if (this.layer === 'ship' && q === 'orbit') {
      const f = this.fleets.find((x) => x.gariban)
      if (f) return { pos: out.copy(f.pos), local: true }
    }
    const w = this.waypoint()
    return w ? { pos: w, local: false } : null
  },

  /** Yayayken en yakın kaynak yatağının dünya konumu (yoksa null). */
  nearestDeposit(this: Game, planet: Planet, out = new Vector3()) {
    let best: Deposit | null = null
    let bd = Infinity
    qF.copy(planet.mesh.quaternion).invert()
    vR.copy(this.pos).sub(planet.pos).normalize().applyQuaternion(qF)
    for (const d of planet.deposits) {
      if (d.left <= 0) continue
      const a = vR.angleTo(d.dir)
      if (a < bd) {
        bd = a
        best = d
      }
    }
    if (!best) return null
    return this.surfacePos(this.worldDir(best.dir, planet, vQ), planet, 1.5, out)
  },

  waypoint(this: Game): Vector3 | null {
    if (!this.route) return null
    if (this.route.system === this.universeId) {
      if (this.route.kind === 'planet') {
        const planet = this.planets.find((p) => p.def.id === this.route?.id)
        if (!planet) return null
        // Rota gezegenin ortasına değil, tam gidilecek yere: üs varsa çekirdeğin üstüne (inince üssün yanındasın),
        // yoksa gezegenin sana bakan yüzünün hemen üstüne.
        const c = this.colonies[planet.def.id]
        if (c && planet.def.landable !== false) {
          this.worldDir(c.dir, planet, this.wpUp)
          return this.wpSpot.copy(planet.pos).addScaledVector(this.wpUp, planet.def.radius + 16)
        }
        if (planet.def.heat) return planet.pos
        this.wpUp.subVectors(this.pos, planet.pos)
        if (this.wpUp.lengthSq() < 1e-4) this.wpUp.set(0, 1, 0)
        this.wpUp.normalize()
        return this.wpSpot.copy(planet.pos).addScaledVector(this.wpUp, planet.def.radius + 20)
      }
      if (this.route.kind === 'hole') {
        const hole = this.holes.find((h) => h.kind === 'hole')
        return hole ? hole.pos : null
      }
      const hole = this.holes.find((h) => h.kind === 'worm' && h.to === (this.route?.id as UniId))
      return hole ? hole.pos : null
    }
    const next = this.nextGate(this.universeId, this.route.system)
    if (!next) return null
    const hole = this.holes.find((h) => h.kind === 'worm' && h.to === next)
    return hole ? hole.pos : null
  },

  /** Kapı ağında her sistemin hedefe kaç kapı uzak olduğu. */
  gateDist(this: Game, goal: UniId) {
    return gateDistances(goal)
  },

  /** Hedefe en az kapıdan giden sıradaki kapı. Bulunduğun sistemde eşit seçenekler varsa sana en yakın kapı. */
  nextGate(this: Game, from: UniId, goal: UniId): UniId | null {
    if (from === goal) return null
    const dist = this.gateDist(goal)
    const here = dist.get(from)
    if (here === undefined) return null
    const options = UNIVERSES[from].holes.filter((h) => h.kind === 'worm' && h.to && dist.get(h.to) === here - 1).map((h) => h.to as UniId)
    if (!options.length) return null
    if (from !== this.universeId || options.length === 1) return options[0]
    const c = this.gateChoice
    if (c && c.uni === from && c.goal === goal && options.includes(c.to)) return c.to
    let best = options[0]
    let bd = Infinity
    for (const to of options) {
      const hole = this.holes.find((h) => h.kind === 'worm' && h.to === to)
      const d = hole ? hole.pos.distanceTo(this.pos) : Infinity
      if (d < bd) {
        bd = d
        best = to
      }
    }
    this.gateChoice = { uni: from, goal, to: best }
    return best
  },

  paintRoute(this: Game) {
    const spot = this.waypoint()
    const geo = this.routeLine.geometry as BufferGeometry
    // Hedef gezegenin üstünde yürüyorsan rota çizgisi gerekmez (yerdeki işaretler yol gösterir).
    const onTarget = this.layer === 'foot' && this.route?.kind === 'planet' && this.route.id === this.footPlanet?.def.id
    if (!spot || this.mode !== 'map' || onTarget) {
      this.routeLine.visible = false
      this.domSet('route-hint', '')
      document.getElementById('gps-mark')?.classList.add('hidden')
      return
    }
    this.routeLine.visible = true
    const pos = geo.getAttribute('position') as BufferAttribute
    pos.setXYZ(0, this.pos.x, this.pos.y, this.pos.z)
    pos.setXYZ(1, spot.x, spot.y, spot.z)
    pos.needsUpdate = true
    const route = this.route
    let name: string
    if (route && route.system === this.universeId) {
      name =
        route.kind === 'planet'
          ? (this.planets.find((p) => p.def.id === route.id)?.def.name ?? route.id)
          : route.kind === 'hole'
            ? 'kara delik'
            : `eşik → ${UNIVERSES[route.id as UniId]?.name ?? route.id}`
    } else {
      const hops = route ? this.hopsTo(route.system) : 0
      name = `${UNIVERSES[route?.system ?? this.universeId].name} (${hops} kapı) · sıradaki eşik → ${UNIVERSES[this.nextGate(this.universeId, route?.system ?? this.universeId) ?? this.universeId].name}`
    }
    this.domSet('route-hint', `Rota · ${name} · ${fmt(this.pos.distanceTo(spot))}`)
    // GPS işareti: hedef (ya da sıradaki eşik) ekranda; ekran dışındaysa kenarda ok. Süre tahmini hızına göre.
    const gps = document.getElementById('gps-mark')
    if (gps) {
      const show = this.layer === 'ship' && !this.photo && !this.cine
      gps.classList.toggle('hidden', !show)
      if (show) {
        this.placeMark(gps, spot)
        const d = this.pos.distanceTo(spot)
        const v = Math.max(8, this.vel.length())
        this.domSet('gps-name', name.length > 34 ? `${name.slice(0, 32)}…` : name)
        this.domSet('gps-dist', `${fmt(d)} · ~${Math.max(1, Math.round(d / v))} sn`)
      }
    }
  },

  paintBeacons(this: Game) {
    const host = document.getElementById('beacons')
    if (!host) return
    host.innerHTML = ''
    if (this.mode !== 'map' && this.mode !== 'combat') return
    // Yerdeyken gökyüzündeki gezegen etiketleri gizli: ekranda yalnız üs, gemi, görev ve yatak işaretleri kalır.
    if (this.layer === 'foot') return
    const marks: { name: string; pos: Vector3 }[] = []
    for (const planet of this.planets) {
      if (planet === this.footPlanet) continue // üstünde durduğun gezegenin etiketi gereksiz
      marks.push({ name: planet.def.heat ? `☀ ${planet.def.name} · enerji` : planet.def.name, pos: planet.pos })
    }
    for (const hole of this.holes) {
      if (hole.kind === 'worm' && hole.to) marks.push({ name: UNIVERSES[hole.to].name, pos: hole.pos })
    }
    const phone = window.innerWidth <= 820 || window.innerHeight <= 520
    const portrait = phone && window.innerHeight > window.innerWidth
    let shown = 0
    for (const mark of marks) {
      if (shown >= (phone ? 3 : 5)) break
      const p = mark.pos.clone().project(this.camera)
      const inView = p.z < 1 && Math.abs(p.x) < 0.82 && Math.abs(p.y) < 0.78
      if (inView) continue
      let x = 50 + p.x * 42
      let y = 50 - p.y * 42
      if (p.z > 1) {
        x = 100 - x
        y = 100 - y
      }
      // Kenar etiketleri HUD'un üstüne binmesin. Telefonda üstte durum blokları, altta kumandalar var.
      if (portrait) {
        x = clamp(x, 14, 86)
        y = clamp(y, 24, 62)
      } else if (phone) {
        x = clamp(x, 30, 70)
        y = clamp(y, 30, 66)
      } else {
        x = clamp(x, 6, 94)
        y = clamp(y, 16, 74)
        if (x < 14 && y < 24) y = 24
      }
      const dy = mark.pos.y - this.pos.y
      const chip = document.createElement('div')
      chip.className = 'beacon'
      chip.style.left = `${x}%`
      chip.style.top = `${y}%`
      chip.textContent = `${dy > 40 ? '▲ ' : dy < -40 ? '▼ ' : ''}${mark.name} ${fmt(this.pos.distanceTo(mark.pos))}`
      host.append(chip)
      shown += 1
    }
  },

  paintAttitude(this: Game) {
    shipForward(this.quat, vA)
    const heading = Math.round(((Math.atan2(vA.x, -vA.z) * 180) / Math.PI + 360) % 360)
    this.domSet('heading', `Yön ${heading}°`)
  },

  regenRate(this: Game) {
    const base = this.regen * (this.isHome() ? 2.8 : 1) * (1 + this.colonyBonus())
    return this.powerT > 0 ? base * 1.15 : base
  },

  threatMul(this: Game) {
    const ramp = smoothstep(0, 80, this.properTime)
    const eased = lerp(0.58, 0.84, ramp)
    return eased * (this.isHome() ? 0.82 : 1.18)
  },

  applyHeat(this: Game, dt: number) {
    this.heat = 0
    this.solarGain = 0
    this.burning = false
    if (this.layer === 'foot') return
    const sun = this.planets.find((p) => p.def.heat)
    if (!sun) return
    const R = sun.def.radius
    const alt = this.pos.distanceTo(sun.pos) - R
    // Şarj kuşağı: güneşin ~3,5 yarıçap içi (Merkür burada: güvenle şarj olursun).
    // Yanma kuşağı: yüzeye ~1 yarıçaptan yakın; ne kadar dalarsan o kadar hızlı yanarsın.
    const zone = R * 3.5
    if (alt > zone) return
    this.heat = clamp(1 - alt / zone, 0, 1)
    if (this.mode !== 'map') return
    this.solarGain = 3 + this.heat * this.heat * 30
    this.solarBank += this.solarGain * dt
    if (this.solarBank >= 1) {
      const n = Math.floor(this.solarBank)
      this.solarBank -= n
      this.energy += n
    }
    const burnAlt = R * 0.95
    if (alt > burnAlt) return
    this.burning = true
    const k = clamp(1 - alt / burnAlt, 0, 1)
    const dps = 10 + k * 40
    this.hitCd = Math.max(this.hitCd, 0.6) // yanarken kalkan dolmaz
    this.hurtPlayer(dps * dt, true)
    this.hurtV = Math.max(this.hurtV, 0.3 + k * 0.45)
    this.trauma = Math.min(1, Math.max(this.trauma, 0.1 + k * 0.2))
    this.heatWarnT -= dt
    if (this.heatWarnT <= 0) {
      this.heatWarnT = 1.3 - k * 0.8
      this.audio.warning()
      this.toast(this.shield <= 0 ? 'Gövde eriyor! Güneşten uzaklaş.' : 'Kalkan ısıyla eriyor — uzaklaş.')
    }
  },

  /** Yakındaki kaynak yatağını kaz: maden +3, kristal +1; yatak tükenince ufalanır. */
  mineDeposit(this: Game, planet: Planet) {
    if (!planet.deposits.length) return false
    qF.copy(planet.mesh.quaternion).invert()
    vR.copy(this.pos).sub(planet.pos).normalize().applyQuaternion(qF)
    const reach = 5.2 / planet.def.radius
    for (const d of planet.deposits) {
      if (d.left <= 0 || vR.angleTo(d.dir) > reach) continue
      d.left -= 1
      this.mined.set(d.key, d.left)
      const g = d.kind === 'ore' ? { ore: 3 } : { crystal: 1 }
      this.addRes(g)
      this.surfacePos(this.worldDir(d.dir, planet, vJ), planet, 1.4, vM)
      this.sparks.burst(vM, d.kind === 'ore' ? 0xffb43a : 0x6af0ff, 14, 9, 1.1, vJ)
      this.feed(d.kind === 'ore' ? '⛏' : '◆', `+${d.kind === 'ore' ? '3 maden' : '1 kristal'}`, 'good')
      this.questEvent('mine')
      this.audio.collect()
      if (d.left <= 0) {
        d.obj.visible = false
        this.regrow.set(d.key, this.clockT + 300)
        this.toast(`Yatak tükendi (5 dakikada yeniden dolar). Bu gezegende ${this.depositsLeft(planet)} yatak kaldı.`)
      } else d.obj.scale.setScalar(1.7 * (0.55 + 0.45 * (d.left / (d.kind === 'ore' ? 5 : 3))))
      return true
    }
    return false
  },

  depositsLeft(this: Game, planet: Planet) {
    return planet.deposits.filter((d) => d.left > 0).length
  },

  /** Yaya: yakında yatak varsa istem metni. */
  nearDeposit(this: Game, planet: Planet) {
    qF.copy(planet.mesh.quaternion).invert()
    vR.copy(this.pos).sub(planet.pos).normalize().applyQuaternion(qF)
    const reach = 5.2 / planet.def.radius
    return planet.deposits.find((d) => d.left > 0 && vR.angleTo(d.dir) < reach) ?? null
  },

  /** Görünürlük çarpanı: ev sisteminde çok az, kendi kolonin olan sistemde az, yabancı sistemde çok. */
  visMul(this: Game) {
    if (this.isHome()) return 0.22
    const ours = Object.values(this.colonies).some((c) => c && c.universe === this.universeId && this.mine(c))
    return ours ? 0.6 : 1.7
  },

  /** Radarlara düştüğünde bildir (bir kez; görünürlük düşünce yeniden kurulur). */
  tickVisNotice(this: Game) {
    if (!this.visCaught && this.vis > 22) {
      this.visCaught = true
      this.feed('📡', this.isHome() ? 'Sinyalin sistemde duyuluyor' : 'Radarlara yakalandın!', 'bad')
      if (!this.isHome()) this.toast('📡 Radarlara yakalandın! Sessiz süzülmeye geç (V) ya da gezegen arkasına saklan.')
    }
    if (this.visCaught && this.vis < 10) this.visCaught = false
  },

  toggleSilent(this: Game) {
    if (this.layer !== 'ship') return
    this.silent = !this.silent
    this.toast(this.silent ? 'Sessiz süzülme: motor kapalı, iticilerle yavaş ilerliyorsun. Görünürlük hızla düşer.' : 'Motorlar açık.')
    this.questEvent(this.silent ? 'silent' : 'loud')
    this.audio.ui()
  },

  /** Tarama: bütün sistemin istihbaratını (türler, koloniler, askerler, taretler, filolar) gösterir;
   *  yakındaki filoları ve yatakları 10 sn işaretler. Bedeli: 10 sn boyunca sen de radarda parlarsın. */
  scan(this: Game) {
    if (this.layer !== 'ship' || this.scanCd > 0) {
      if (this.scanCd > 0) this.toast(`Tarayıcı soğuyor: ${Math.ceil(this.scanCd)} sn`)
      return
    }
    this.scanT = 10
    this.scanCd = 12
    this.vis = Math.min(100, this.vis + 18 * this.visMul())
    if (this.silent) this.silent = false
    const near = this.fleets.filter((f) => f.pos.distanceTo(this.pos) < SCAN_RANGE)
    for (const f of near) {
      f.revealed = 10
      if (f.faction) this.relOf(f.faction).known = true
    }
    let deposits = 0
    for (const p of this.planets) if (p.pos.distanceTo(this.pos) < SCAN_RANGE + p.def.radius) deposits += this.depositsLeft(p)
    // Bedel: 10 sn boyunca sen de radarda parlarsın (görünürlük yüksek kalır).
    this.exposedT = 10
    this.showScanReport(deposits, near.length)
    this.questEvent('scan')
    this.audio.scan()
    if (!this.scanFx) {
      const m = new Mesh(new SphereGeometry(1, 32, 16), new MeshBasicMaterial({ color: 0x7ad7ff, transparent: true, opacity: 0.25, wireframe: true, depthWrite: false }))
      this.mapRoot.add(m)
      this.scanFx = m
    }
    this.scanFx.userData.t = 0
    this.scanFx.visible = true
  },

  /** Tarama raporu: bu sistemde Garibanlar dışında kaç tür var; kolonileri, tahmini askerleri, taretleri, filoları. */
  showScanReport(this: Game, deposits: number, nearFleets: number) {
    const el = document.getElementById('scan-panel')
    if (!el) return
    type Row = { colonies: number; soldiers: number; kara: number; hava: number; fleets: number; ships: number }
    const rows = new Map<OriginId, Row>()
    const row = (o: OriginId) => {
      let r = rows.get(o)
      if (!r) {
        r = { colonies: 0, soldiers: 0, kara: 0, hava: 0, fleets: 0, ships: 0 }
        rows.set(o, r)
      }
      return r
    }
    for (const c of Object.values(this.colonies)) {
      if (!c || c.universe !== this.universeId) continue
      const r = row(c.owner)
      r.colonies++
      r.soldiers += Math.floor(Math.min(c.pop, this.capOf(c)))
      for (const t of c.turrets) if (t.alive) t.kind === 'hava' ? r.hava++ : r.kara++
    }
    for (const f of this.fleets) {
      if (!f.faction || f.gariban) continue
      const r = row(f.faction)
      r.fleets++
      r.ships += f.count
      if (f.faction) this.relOf(f.faction).known = true
    }
    const wild = this.planets.filter((p) => !p.def.home && !p.def.heat && p.def.landable !== false && !this.colonies[p.def.id] && !this.cleared.has(p.def.id)).length
    const others = [...rows.keys()].filter((o) => o !== this.originId)
    const lines = [`<h4>Tarama · ${UNIVERSES[this.universeId].name}</h4>`, `<div>${others.length ? `${others.length} yabancı tür` : 'Yabancı tür yok'} · ${wild} Gariban gezegeni · ${deposits} yatak yakında</div>`]
    for (const [o, r] of [...rows.entries()].sort((a, b) => Number(a[0] === this.originId) - Number(b[0] === this.originId))) {
      const name = o === this.originId ? 'Sen' : factionName(o)
      lines.push(
        `<div class="sr"><span class="sw" style="background:${this.ownerColor(o)}"></span><b>${name}</b></div><div class="sx">${r.colonies} koloni · ~${r.soldiers} asker · ◈ ${r.kara} kara · ✈ ${r.hava} hava taret · ${r.fleets} filo (${r.ships} gemi)</div>`,
      )
    }
    lines.push(`<div class="warn">⚠ 10 sn boyunca sen de radarda görünüyorsun${nearFleets ? ` · yakında ${nearFleets} filo` : ''}.</div>`)
    el.innerHTML = lines.join('')
    el.classList.remove('hidden')
    document.body.classList.add('scan-on')
    this.scanPanelT = 10
  },

  tickScan(this: Game, dt: number) {
    this.exposedT = Math.max(0, this.exposedT - dt)
    if (this.exposedT > 0) this.vis = Math.max(this.vis, 60)
    if (this.scanPanelT > 0) {
      this.scanPanelT -= dt
      if (this.scanPanelT <= 0) {
        document.getElementById('scan-panel')?.classList.add('hidden')
        document.body.classList.remove('scan-on')
      }
    }
    this.scanCd = Math.max(0, this.scanCd - dt)
    this.scanT = Math.max(0, this.scanT - dt)
    for (const f of this.fleets) if (f.revealed) f.revealed = Math.max(0, f.revealed - dt)
    const fx = this.scanFx
    if (fx?.visible) {
      fx.userData.t = (fx.userData.t as number) + dt
      const k = (fx.userData.t as number) / 1.3
      fx.position.copy(this.pos)
      fx.scale.setScalar(Math.max(1, k * SCAN_RANGE))
      ;(fx.material as MeshBasicMaterial).opacity = 0.3 * (1 - k)
      if (k >= 1) fx.visible = false
    }
  },

  /** Dağ, kristal, ağaç gibi büyük yapıların içinden geçme: yüzey boyunca dışarı it. */
  pushOutOfFeatures(this: Game, planet: Planet, radius: number) {
    const center = planet.pos
    const dist = this.pos.distanceTo(center)
    vR.copy(this.pos).sub(center).normalize()
    this.blockDir(vR, planet, PLAYER_RADIUS)
    this.pos.copy(center).addScaledVector(vR, dist)
    void radius
  },

  /** Yüzeydeki bir yönü (dünya çerçevesi, birim) dağlardan, yapılardan ve üs anıtından dışarı iter.
   *  Oyuncu da birlikler de bunu kullanır: kimse anıtların ve dağların içinden geçmez. */
  blockDir(this: Game, dir: Vector3, planet: Planet, pad: number) {
    const R = planet.def.radius
    qF.copy(planet.mesh.quaternion).invert()
    vS.copy(dir).applyQuaternion(qF)
    const push = (center: Vector3, ang0: number) => {
      const ang = vS.angleTo(center)
      if (ang >= ang0 || ang < 1e-6) return
      vT.crossVectors(center, vS).normalize()
      vS.applyAxisAngle(vT, ang0 - ang)
    }
    for (const f of planet.features) if (f.obj.visible) push(f.dir, f.r + pad / R)
    const c = this.colonies[planet.def.id]
    if (c && c.universe === this.universeId) {
      push(c.dir, (CORE_RADIUS + 0.25 * (c.level - 1) + pad) / R)
      for (const b of (c.root?.userData.blocks as { dir: Vector3; r: number }[] | undefined) ?? []) push(b.dir, (b.r + pad) / R)
      for (const b of (c.core?.userData.blocks as { dir: Vector3; r: number }[] | undefined) ?? []) push(b.dir, (b.r + pad) / R)
    }
    dir.copy(vS).applyQuaternion(planet.mesh.quaternion)
  },

  /** Sağ tık / Z basılı ya da dokunmatik "Bak" açık: kamera karakterin/geminin çevresinde döner. */
  orbitKey(this: Game) {
    return this.input.rightDown || this.input.down('KeyZ') || this.lookMode
  },

  /** Dokunmatik kontroller kullanılıyor mu (telefon / tablet ya da zorla açılmış). */
  touchy(this: Game) {
    return document.body.classList.contains('force-touch') || COARSE.matches
  },

  axes(this: Game, ship = false) {
    const i = this.input
    let f = (i.down('KeyW') || i.down('ArrowUp') ? 1 : 0) - (i.down('KeyS') || i.down('ArrowDown') ? 1 : 0)
    let s = (i.down('KeyD') || i.down('ArrowRight') ? 1 : 0) - (i.down('KeyA') || i.down('ArrowLeft') ? 1 : 0)
    let u = (i.down('Space') || i.touchUp ? 1 : 0) - (i.down('ControlLeft') || i.down('ControlRight') || i.touchDown ? 1 : 0)
    const dead = this.save.settings.stickDead
    const stick = (v: number) => {
      const a = Math.abs(v)
      if (a < dead) return 0
      return Math.sign(v) * clamp(((a - dead) / (1 - dead)) * this.save.settings.stickSens, 0, 1)
    }
    const sy = stick(i.stickY)
    const sx = stick(i.stickX)
    if (sy) f = clamp(f + sy, -1, 1)
    // Gemide dokunmatik joystick'in yatay ekseni gemiyi döndürür (steer), yana kaydırmaz.
    if (sx && !(ship && this.touchy())) s = clamp(s + sx, -1, 1)
    const boost = i.down('ShiftLeft') || i.down('ShiftRight') || i.touchBoost
    return { f, s, u, boost }
  },

  checkBands(this: Game) {
    if (this.vis < 12) this.bandFired = [false, false, false]
    BANDS.forEach((band, i) => {
      if (this.bandFired[i] || this.vis < band.at || this.fleets.length >= 3) return
      this.bandFired[i] = true
      if (this.isHome()) {
        // Ev sistemi öğrenme alanı: yalnız çok gürültü (en yüksek eşik) tek küçük gemi çeker.
        if (i < BANDS.length - 1 || this.fleets.some((f) => f.small)) return
        const fleet = this.spawnFleet(1, 0, undefined, 'hunt')
        fleet.small = true
        return
      }
      this.spawnFleet(band.n, band.threat, undefined, 'hunt')
    })
  },

  updateFleets(this: Game, worldDt: number) {
    // Sen yerdeyken gezegenin üstünde öylece bekleyen düşman filosu yok: ~8 sn içinde iner (asker indirir) ve
    // bir kısmı havadan saldırır. Eskiden ancak sen ateş edince harekete geçiyorlardı.
    if (this.layer === 'foot' && this.footPlanet && this.mode === 'map' && !this.fading) {
      const planet = this.footPlanet
      let go = false
      for (const f of this.fleets) {
        if (!f.faction || f.small || f.bomber || f.drone || f.gariban || f.scout || f.envoy || f.sortie || f.state === 'leave') continue
        if (!this.hostileToPlayer(f.faction) || f.pos.distanceTo(planet.pos) > planet.def.radius + 520) {
          f.idleT = 0
          continue
        }
        f.idleT = (f.idleT ?? 0) + worldDt
        if (f.idleT > 8) {
          f.state = 'hunt'
          f.stashed = false
          go = true
        }
      }
      if (go) this.followDown(planet, null)
    }
    // Elçi kaybolduysa (vuruldu, çekildi) ve konuşulmadıysa bir süre sonra yenisi gelir.
    if (this.quest().id === 'meet' && !this.questFlags.has('meet') && !this.fleets.some((f) => f.envoy) && this.layer === 'ship') {
      this.envoyT += worldDt
      if (this.envoyT > 20) {
        this.envoyT = 0
        this.spawnEnvoy()
      }
    } else this.envoyT = 0
    this.seenNotice = Math.max(0, this.seenNotice - worldDt)
    const aim = this.fleetAim()
    for (let i = this.fleets.length - 1; i >= 0; i--) {
      const fleet = this.fleets[i]
      this.fleetLook(fleet)
      if (fleet.gariban) {
        const gp = this.planets.find((p) => p.def.id === fleet.gariban)
        if (gp) {
          fleet.angle += worldDt * 0.25
          const R = gp.def.radius + 40
          fleet.pos.set(Math.cos(fleet.angle) * R, 14, Math.sin(fleet.angle) * R).add(gp.pos)
          fleet.root.position.copy(fleet.pos)
        }
        if (fleet.pos.distanceTo(this.pos) < 55 && this.mode === 'map' && this.layer === 'ship' && !this.fading) {
          this.beginCombat(fleet)
          return
        }
        continue
      }
      if (fleet.bomber) {
        // Akıncı kendi yolunda (bomberTick); yalnız gemiyle yaklaşınca çatışma başlar.
        if (fleet.pos.distanceTo(this.pos) < 30 && this.mode === 'map' && this.layer === 'ship' && !this.fading) {
          this.beginCombat(fleet)
          return
        }
        continue
      }
      if (!fleet.funded) this.fundFleet(fleet)
      if (fleet.around && fleet.offset) {
        fleet.center.copy(fleet.around.pos).add(fleet.offset)
        if (fleet.state === 'search' && this.layer === 'foot') fleet.lastKnown.copy(fleet.center)
      }
      // Irklar birbiriyle de savaşır: yakında düşman ırkın filosu varsa (ve sen daha yakın değilsen) onunla çatışır.
      if (this.fleetDuel(fleet, worldDt)) {
        if (!this.fleets.includes(fleet)) continue
        if (fleet.pos.distanceTo(this.pos) >= 30) continue
      }
      const dist = fleet.pos.distanceTo(aim)
      const calm = Boolean(fleet.faction && friendly(this.rel[fleet.faction]))
      // Ev sistemindeki küçük eğitim gemileri yalnız çok gürültüde ya da çok yakında fark eder; yerdeyken hiç.
      let sees = !calm && (fleet.small ? (this.vis > 45 || dist < 35) && this.layer === 'ship' : this.vis > 18 || dist < 64)
      if (fleet.scout) {
        // Keşif gemisi avlamaz: gürültülü yaklaşırsan seni fark edip kaçar. Sessiz yaklaşan yakalar.
        fleet.revealed = Math.max(fleet.revealed ?? 0, 2)
        const spotted = dist < 160 && this.vis > 34
        if (spotted && fleet.state === 'patrol') {
          fleet.state = 'leave'
          this.toast('📡 Keşif gemisi seni fark etti ve kaçıyor! Daha sessiz yaklaş (V).')
          this.feed('📡', 'Keşif gemisi kaçtı: çok gürültülüydün', 'bad')
        }
        sees = false
      }
      if (sees && fleet.state !== 'hunt' && fleet.state !== 'leave' && this.seenNotice <= 0) {
        this.seenNotice = 6
        this.feed('📡', `${fleet.faction ? factionName(fleet.faction) : 'Bir'} filosu seni radarında gördü`, 'bad')
      }
      // Seferdeki filo kendi yolunda (bkz. sortieTick); kaçan filo kimseyi kovalamaz.
      // Kaçan ya da kovalayan filo işinin peşinde: yoldan geçerken sana dönmez (sen saldırırsan karşılık verir).
      const busyS = this.sortieById(fleet.sortie)
      const fleeing = Boolean(busyS?.flee || busyS?.chase != null)
      if (fleeing) sees = false
      if (fleet.state === 'patrol') {
        if (!fleet.sortie) {
          fleet.angle += worldDt * 0.12
          vD.set(
            fleet.center.x + Math.cos(fleet.angle) * fleet.orbit,
            fleet.center.y,
            fleet.center.z + Math.sin(fleet.angle) * fleet.orbit,
          )
          this.seekFleet(fleet, vD, worldDt, 16)
        }
        if (sees) fleet.state = 'hunt'
      } else if (fleet.state === 'hunt') {
        if (sees) fleet.lastKnown.copy(aim)
        this.seekFleet(fleet, fleet.lastKnown, worldDt, 22 + fleet.threat * 8)
        if (!sees && fleet.pos.distanceTo(fleet.lastKnown) < 18) {
          fleet.state = 'search'
          fleet.searchLeft = 14
        }
      } else if (fleet.state === 'search') {
        fleet.searchLeft -= worldDt
        fleet.angle += worldDt * 0.7
        vD.set(
          fleet.lastKnown.x + Math.cos(fleet.angle) * 22,
          fleet.lastKnown.y,
          fleet.lastKnown.z + Math.sin(fleet.angle) * 22,
        )
        this.seekFleet(fleet, vD, worldDt, 16)
        if (sees) fleet.state = 'hunt'
        // Seferdeki filo aramayı bırakınca yoluna döner; ötekiler sistemden çıkar.
        if (fleet.searchLeft <= 0) fleet.state = fleet.sortie ? 'patrol' : 'leave'
      } else {
        if (fleet.scout) {
          // Kaçan keşif gemisi oyuncudan uzaklaşır.
          vD.subVectors(fleet.pos, this.pos).setLength(800).add(fleet.pos)
        } else {
          vD.copy(fleet.pos)
          if (vD.lengthSq() < 1) vD.set(0, 0, 1)
          vD.setLength(800)
        }
        this.seekFleet(fleet, vD, worldDt, 30)
        if ((fleet.pos.length() > 640 && !fleet.scout) || dist > 520) this.removeFleet(fleet)
      }
      const now = fleet.pos.distanceTo(this.pos)
      // Düşman ırkın devriyesi yanına geldiyse (gemideyken) seni görmezden gelmez: saldırıya geçer.
      if (fleet.state === 'patrol' && !fleeing && !fleet.scout && !fleet.small && !calm && fleet.faction && this.hostileToPlayer(fleet.faction) && now < 110 && this.layer === 'ship') {
        fleet.state = 'hunt'
        fleet.lastKnown.copy(this.pos)
      }
      // Kesintisiz karşılaşma: savaştaysanız seni tanıyıp menzile girince (70) ateş açarlar, ayrı bir giriş yok.
      // Savaşta değilseniz zorla diyalog yok: avlayan (gergin) filo yanına gelip seni durdurmak ister (I ile
      // konuşursun); görmezden gelirsen bir süre peşinden gelir, sonra söylenerek çekilir.
      const relNow = fleet.faction ? this.rel[fleet.faction] : undefined
      const atWar = !fleet.faction || Boolean(relNow && stance(relNow) === 'savaş')
      const reach = atWar && !fleet.small && !fleet.scout ? 70 : 30
      if (now < reach && fleet.state !== 'leave' && (fleet.state !== 'patrol' || fleet.scout) && this.mode === 'map' && this.layer === 'ship' && !this.fading) {
        if (fleet.faction && !atWar && !fleet.talked && !fleet.scout && !this.noTalk) {
          if (fleet.hailT === undefined) {
            fleet.hailT = 16
            this.audio.warning()
            this.toast(fleet.envoy ? `🏳 ${factionName(fleet.faction)} elçisi yanında: "${PERSONA[fleet.faction].greet}" — I ile konuş.` : `📡 ${factionName(fleet.faction)} filosu seni durdurmak istiyor: "${PERSONA[fleet.faction].greet}" — I ile konuş, ya da yoluna devam et.`)
            this.feed('📡', `${factionName(fleet.faction)} filosu yanına geldi (I — konuş)`, 'info')
          }
          if (!fleet.envoy) fleet.hailT -= worldDt
          if (fleet.hailT <= 0) {
            fleet.talked = true
            fleet.state = 'leave'
            bump(this.relOf(fleet.faction), -3)
            this.toast(`${factionName(fleet.faction)} filosu seni görmezden gelmekle suçlayıp çekildi (ilişki −3).`)
          }
          continue
        }
        if (atWar && fleet.faction && !fleet.talked) this.toast(`${factionName(fleet.faction)}: savaştasınız, seni tanıyıp ateş açtılar!`)
        this.beginCombat(fleet)
        return
      }
    }
  },
}

// Bu dosyadaki metotların imzaları (Game sınıfına eklenir). Yeni metot eklersen imzasını buraya da yaz.
declare module '../game' {
  interface Game {
    darkForest(): void;
    coreTour(): boolean;
    celebrate(title: string, sub: string): void;
    shipReady(): boolean;
    applyReveal(): void;
    tutorialAt(id: string): boolean;
    setQuestMini(on: boolean): void;
    showMiniTut(): void;
    closeMiniTut(): void;
    paintQuest(force: boolean): void;
    questNow(id: QuestId, t: {
        route: RouteTarget | null;
        name: string;
    }): string;
    placeMark(el: HTMLElement, spot: Vector3): void;
    paintBaseMark(): void;
    paintDepositMark(): void;
    paintShipMark(): void;
    paintQuestMark(): void;
    discover(planet: Planet): void;
    beginStory(): void;
    readingOpen(): boolean;
    closeReading(): void;
    knownRace(f: OriginId | null | undefined): boolean;
    allyOfMe(f: string | null | undefined): boolean;
    allyBlocked(f: OriginId): void;
    breakPeace(f: OriginId | undefined): boolean;
    atWarBots(a: OriginId, b: OriginId): boolean;
    warDeclared(a: OriginId, b: OriginId, where: string): void;
    meetRace(fac: OriginId | undefined, how: string): void;
    pumpCatalog(): void;
    raceCatalog(fac: OriginId): string;
    raceTies(fac: OriginId): string[];
    raceDeals(fac: OriginId): string[];
    raceStory(fac: OriginId, n: number): string[];
    showStory(eyebrow: string, text: string, button: string, who?: OriginId | 'gariban' | null): void;
    openJournal(tab?: 'quest' | 'story' | 'lore'): void;
    renderJournal(): void;
    objectiveSpot(): {
        pos: Vector3;
        local: boolean;
    } | null;
    nearestDeposit(planet: Planet, out?: Vector3): Vector3;
    waypoint(): Vector3 | null;
    gateDist(goal: UniId): Map<UniId, number>;
    nextGate(from: UniId, goal: UniId): UniId | null;
    paintRoute(): void;
    paintBeacons(): void;
    paintAttitude(): void;
    regenRate(): number;
    threatMul(): number;
    applyHeat(dt: number): void;
    mineDeposit(planet: Planet): boolean;
    depositsLeft(planet: Planet): number;
    nearDeposit(planet: Planet): Deposit;
    visMul(): 0.6 | 1.7 | 0.22;
    tickVisNotice(): void;
    toggleSilent(): void;
    scan(): void;
    showScanReport(deposits: number, nearFleets: number): void;
    tickScan(dt: number): void;
    pushOutOfFeatures(planet: Planet, radius: number): void;
    blockDir(dir: Vector3, planet: Planet, pad: number): void;
    orbitKey(): boolean;
    touchy(): boolean;
    axes(ship?: boolean): {
        f: number;
        s: number;
        u: number;
        boost: boolean;
    };
    checkBands(): void;
    updateFleets(worldDt: number): void;
  }
}
