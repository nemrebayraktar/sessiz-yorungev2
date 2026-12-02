import { ACESFilmicToneMapping, AmbientLight, BufferGeometry, DirectionalLight, Group, HemisphereLight, Line, LineSegments, LineBasicMaterial, MeshStandardMaterial, Mesh, MeshBasicMaterial, PerspectiveCamera, PointLight, Points, Quaternion, Scene, ShaderMaterial, SRGBColorSpace, Vector2, Vector3, WebGLRenderer } from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { AudioBus } from './audio'
import { Input } from './input'
import { buildWormhole, type PlayerVisual, type Rig, tickWormhole } from './meshes'
import { type OriginId, type PlanetDef, type UniId, type WeaponId } from './origins'
import { type Colony, type SquadOrder, type SettlerKind, type Turret, type Unit } from './colony'
import { RigFlash, Sparks, Swing, Tracers } from './groundfx'
import { type Contract, type WarCall } from './alliance'
import { setHumanGender, setVillagesOpen } from './species'
import { Fx } from './fx'
import { type Relation } from './diplomacy'
import { loadSave, type SaveData } from './persist'
import { LensShader } from './shaders'
import { MAP_LIMIT, SKY_RADIUS, LINES, type Mode, type UpId, type Party, type CamMode, type Sortie, type Brawl, type Fleet, type Loot, type Frag, type Enemy, ROCKET_RANGE, type Shot, type Boom, type THREEGroup, type Planet, type Local, type FinEvent, type FallState, type RouteTarget, type Gate, type CineShot, type Bookmark, type Hole, FOOT_PITCH0, clamp, must } from './game/shared'
import { donguMethods } from './game/dongu'
import { diplomasiMethods } from './game/diplomasi'
import { gorevlerMethods } from './game/gorevler'
import { uzaysavasiMethods } from './game/uzaysavasi'
import { kayitMethods } from './game/kayit'
import { haritaMethods } from './game/harita'
import { sahneMethods } from './game/sahne'
import { evrenMethods } from './game/evren'
import { inisMethods } from './game/inis'
import { yayaMethods } from './game/yaya'
import { birliklerMethods } from './game/birlikler'
import { eslikMethods } from './game/eslik'
import { irklarMethods } from './game/irklar'
import { karasavasiMethods } from './game/karasavasi'
import { testkancalariMethods } from './game/testkancalari'

// Game'in metotları konu konu src/game/*.ts dosyalarındadır; burada sınıfın alanları, yapıcısı ve çekirdek döngüsü durur.
export class Game {
  mode: Mode = 'intro'
  pausedFrom: Mode = 'map'
  camMode: CamMode = 'chase'
  fading = false
  ending = false
  snapCamera = true
  pr = Math.min(window.devicePixelRatio || 1, 1.5)
  readonly prMax = Math.min(window.devicePixelRatio || 1, 1.5)
  fastRun = 0
  slow = 0
  clockT = 0
  diskTime = 0
  introT = 0
  lineShown = -1
  bangPlayed = false
  skipLock = 0
  fadeToken = 0
  properTime = 0
  coordTime = 0
  tf = 1
  worldScale = 1
  score = 0
  best = 0
  energy = 0
  kills = 0
  fights = 0
  vis = 0
  grace = 2
  scoreTick = 0
  fragTimer = 0
  fireCd = 0
  hitCd = 0
  muzzleT = 0
  muzzleSide = 1
  stabilizeT = 0
  trauma = 0
  hurtV = 0
  shieldFlash = 0
  boosting = false
  lastLoot = 0
  /** Yerinde uzay savaşı sürüyor mu (ayrı sahne yok). */
  skirmish = false
  loot: Loot[] = []
  lootSum = 0
  lootToastT = 0
  homePatrols = 0
  homePatrolT = 0
  coreSpots: { c: Colony; planet: Planet; pos: Vector3; up: Vector3 }[] = []
  unitFrame = 0
  unitSeq = 0
  toastT = 0
  tipI = 0
  tipT = 1.4
  tipsOn = true
  /** Test: oyuncu hasar almaz. */
  god = false
  /** Tek seferlik eğitim ipuçları (ilk uçuş, ilk çatışma). */
  tipFly = false
  tipDodge = false
  hullWarned = false
  suppressPause = false
  fps = 60
  fleetSeq = 1
  bandFired = [false, false, false]
  combatCount = 2
  combatThreat = 1
  combatTime = 0
  forceAim = false
  autoFire = false
  holdPose = false
  muteMem = 0.72
  originId: OriginId = 'earth'
  originIndex = 0
  universeId: UniId = 'avlu'
  wins = 0
  cd1 = 0
  cd2 = 0
  cloakT = 0
  wellLife = 0
  wellPos = new Vector3()
  enemyWells: { alive: boolean; pos: Vector3; life: number; owner: Enemy | null; mesh: Group; size?: number }[] = []
  boltMat!: MeshBasicMaterial
  homingMat!: MeshBasicMaterial
  gooMat!: MeshBasicMaterial
  transitionLock = 0
  ab1Was = false
  ab2Was = false
  layer: 'ship' | 'foot' = 'ship'
  footPlanet: Planet | null = null
  weapon: WeaponId = 'laser'
  owned: WeaponId[] = ['laser']
  floats: { el: HTMLElement; life: number; pos: Vector3; up?: Vector3 }[] = []
  powerT = 0
  yawSm = 0
  pitchSm = 0
  heat = 0
  hitMark = 0
  lockTarget: Enemy | null = null
  /** Tab ile seçilen hedef: nişan yardımı ve eşlik gemileri buna odaklanır. */
  pickedTarget: Enemy | null = null
  escortOrder: 'takip' | 'saldir' | 'koru' = 'takip'
  dodgeT = 0
  /** Uzaktayken kolonine baskın: süre dolmadan inersen dalga olarak savaşırsın, inmezsen üs hasar alır. */
  raid: { planetId: string; by: OriginId; t: number; sid?: number } | null = null
  raidT = 300
  dodgeCd = 0
  planets: Planet[] = []
  planetMeshes: Group[] = []
  pois: Group[] = []
  villages: Group[] = []
  locals: Local[] = []
  colonies: Record<string, Colony> = {}
  units: Unit[] = []
  botSeeded = new Set<string>()
  botT = 40
  cleared = new Set<string>()
  /** Gezegende kalan düşman yerli sayısı: inip kalkınca yenilenmez, gemiden vurulanlar da düşer. */
  nativesLeft = new Map<string, number>()
  /** Yıkılan karakolların gezegenleri: planetId -> yıkıldığı an (properTime). */
  razed = new Map<string, number>()
  walkerLook = ''
  incomeAcc = 0
  waveBearing = 0
  buildWas = false
  turretWas = false
  waveWas = false
  tmpTurretDir = new Vector3()
  sepList: { dir: Vector3; r: number; kind: 0 | 1 | 2 }[] = []
  sepCore = new Vector3()
  sepTurrets: Vector3[] = []
  flash = new RigFlash()
  sparks!: Sparks
  tracers!: Tracers
  swing!: Swing
  walkerRig!: Rig
  walker!: Group
  route: RouteTarget | null = null
  routeLine!: Line
  ambushCd = 20
  ambushes = 0
  punchT = 0
  mobileCam = false
  footForward = new Vector3(0, 0, -1)
  /** Yayada kameranın baktığı yön (yüzey teğeti). Karakter hareket yönüne döner, kamera bu yönden bakar. */
  footView = new Vector3(0, 0, -1)
  /** Dururken sürükleyerek kamerayı karakterin çevresinde çevirme (yüzünü görmek için). */
  orbitYaw = 0
  orbitPitch = 0
  playingClass = false
  atmoHidden: Planet | null = null
  lookMode = false
  /** Fotoğraf modu: dünya durur, arayüz gizlenir, kamera serbestçe döner. */
  photo = false
  photoYaw = 0
  photoPitch = 0.25
  photoDist = 16
  photoFilter = 0
  silentWas = false
  scanWas = false
  /** Sessiz süzülme: motor kapalı, küçük iticilerle yavaş ilerler; görünürlük neredeyse artmaz. */
  silent = false
  /** Tarama: menzil içindeki filolar ve kaynaklar kısa süre görünür (ama seni de duyarlar). */
  scanT = 0
  scanCd = 0
  scanFx: Mesh | null = null
  seenNotice = 0
  visCaught = false
  /** Kaynaklar: maden ve kristal (enerji ayrı tutuluyor: this.energy). */
  ore = 0
  crystal = 0
  /** Irklarla ilişkiler. */
  rel: Partial<Record<OriginId, Relation>> = {}
  encounter: { fleet: Fleet; faction: OriginId } | null = null
  feedItems: { key: string; el: HTMLElement; n: number; life: number }[] = []
  /** Tükenen kaynak yatakları (gezegen:sıra → kalan). */
  mined = new Map<string, number>()
  resAcc = 0
  /* ---- Görev zinciri ---- */
  questIdx = 0
  questBase = { colonies: 0, turrets: 0, level: 0, wave: 0, captured: 0 }
  questFlags = new Set<string>()
  questWalk = 0
  questSilentT = 0
  routeByQuest = false
  /** Görev brifingi açık mı (dünya durur), ve gösterilmeyi bekleyen brifing. */
  briefing = false
  /** Test: eğitim kapıları ve brifingler kapatılabilir (eski testler serbest dünyada koşar). */
  testGates = true
  testBrief = true
  gateWarnT = 0
  briefPending = -1
  briefT = 0
  /** Test: karşılaşma diyaloğunu atla (eski testler doğrudan savaş bekler). */
  noTalk = false
  scoutT = 0
  scoutFight = false
  garibanFight = false

  /** 'Yörüngeyi temizle' adımı: ikinci gezegenin çevresinde Gariban hurda gemileri (yoksa yeniden belirir). */
  ensureGaribanGuard() {
    if (this.fleets.some((f) => f.gariban) || this.garibanFight || !this.questPlanet2) return
    const gp = this.planets.find((p) => p.def.id === this.questPlanet2)
    if (!gp) return
    const f = this.spawnFleet(3, 0.4, gp.pos.clone().add(new Vector3(gp.def.radius + 40, 14, 0)), 'patrol')
    f.faction = undefined
    f.gariban = gp.def.id
    f.small = true
    f.talked = true
  }
  questPlanetId = ''
  questT = 0
  questDoneT = 0
  questLog: string[] = []
  captured = 0
  discovered: { id: string; name: string; system: string; lore: string }[] = []
  lookWas = false
  shipOrbitYaw = 0
  shipOrbitPitch = 0
  footAlt = 1.1
  footVel = 0
  footSpeed = 0
  grounded = true
  parkedShip = new Vector3()
  parkOffset = new Vector3() // park yeri gezegene göre; gezegen yörüngede ilerledikçe gemi de gider
  fleetAimPos = new Vector3()
  footCenter = new Vector3() // yayayken gezegen merkezinin önceki konumu: karakter yüzeyde kaymasın
  jumpBuf = 0
  punchCd = 0
  landWas = false
  jumpWas = false
  punchWas = false
  weaponWas = false
  returns: Partial<Record<UniId, Bookmark>> = {}
  enemyGates: Gate[] = []
  laserMat!: MeshBasicMaterial
  pelletMat!: MeshBasicMaterial
  rocketMat!: MeshBasicMaterial
  plasmaMat!: MeshBasicMaterial
  chainMat!: MeshBasicMaterial
  ships: Partial<Record<OriginId, PlayerVisual>> = {}
  pilots: Partial<Record<OriginId, Group>> = {}
  holes: Hole[] = []
  diskMeshes: Mesh[] = []
  wormMeshes: Group[] = []
  diskGeo!: BufferGeometry
  wellMesh!: Group
  bhLight!: PointLight
  mapLimit = MAP_LIMIT
  edgeToastCd = 0
  clickWas = false
  upgradeWas = false
  /** Baskın ekibi: gemideyken taşınan yancılar ve ana karakterler. */
  squad: { kind: SettlerKind; hull: number; hullMax: number }[] = []
  escorts: Group[] = []
  escortCd = 0
  squadWas = false
  radarMode: 'radar' | 'system' = 'radar'
  camUp = new Vector3(0, 1, 0)
  fragInner = 120
  sky!: Mesh
  stars!: Points

  pos = new Vector3(0, 48, 220)
  vel = new Vector3()
  quat = new Quaternion()
  hull = 100
  hullMax = 100
  shield = 52
  shieldMax = 52
  regen = 7
  weaponMul = 1
  /** Roket: menzil (birim, geminin hızından bağımsız), patlama alanı çarpanı, yanıcı başlık gücü. */
  rocketRange = ROCKET_RANGE
  rocketBlast = 1
  rocketBurn = 0
  engineMul = 1
  stealthMul = 1
  up: Record<UpId, number> = { hull: 1, shield: 1, weapon: 1, engine: 1, stealth: 1, rocket: 1 }
  /** Takılı parça kimlikleri (kademe sırasıyla). */
  parts: string[] = []
  skillCd = 0
  skillT = 0
  skillWas = false
  squadOrder: SquadOrder = 'takip'
  squadHold: Vector3 | null = null
  orderOpen = false
  orderWas = false
  /** Geliştirme ekranında seçili yuva. */
  upSlot: UpId = 'hull'
  saved = { pos: new Vector3(), vel: new Vector3(), quat: new Quaternion() }

  save: SaveData
  audio = new AudioBus()
  input: Input
  renderer: WebGLRenderer
  scene = new Scene()
  camera: PerspectiveCamera
  composer: EffectComposer
  lensPass: ShaderPass
  bloom: UnrealBloomPass
  visual!: PlayerVisual
  mapRoot = new Group()
  combatRoot = new Group()
  diskMat: ShaderMaterial
  starMat!: ShaderMaterial
  nebulaMat!: ShaderMaterial
  introPoints: Points
  introPos = new Float32Array()
  introVel = new Float32Array()
  introHome = new Float32Array()
  fleets: Fleet[] = []
  frags: Frag[] = []
  enemies: Enemy[] = []
  shots: Shot[] = []
  booms: Boom[] = []
  radar: CanvasRenderingContext2D

  dom = {
    intro: must<HTMLDivElement>('intro'),
    introText: must<HTMLParagraphElement>('intro-text'),
    title: must<HTMLDivElement>('title'),
    hud: must<HTMLDivElement>('hud'),
    controls: must<HTMLDivElement>('controls'),
    pause: must<HTMLDivElement>('pause'),
    upgrade: must<HTMLDivElement>('upgrade'),
    gameover: must<HTMLDivElement>('gameover'),
    fade: must<HTMLDivElement>('fade'),
    flash: must<HTMLDivElement>('flash'),
    grav: must<HTMLDivElement>('grav'),
    hurt: must<HTMLDivElement>('hurt'),
    prompt: must<HTMLParagraphElement>('prompt'),
    toast: must<HTMLParagraphElement>('toast'),
    lock: must<HTMLParagraphElement>('lock-hint'),
    vis: must<HTMLDivElement>('vis'),
    cross: must<HTMLDivElement>('crosshair'),
    horizon: must<HTMLSpanElement>('horizon-line'),
    easyTitle: must<HTMLInputElement>('easy-title'),
    easyPause: must<HTMLInputElement>('set-easy'),
    vol: must<HTMLInputElement>('set-vol'),
    sens: must<HTMLInputElement>('set-sens'),
    dead: must<HTMLInputElement>('set-dead'),
    stick: must<HTMLInputElement>('set-stick'),
    upList: must<HTMLDivElement>('up-list'),
    orders: must<HTMLDivElement>('orders'),
    orderList: must<HTMLDivElement>('order-list'),
    upLoot: must<HTMLParagraphElement>('up-loot'),
    upEnergy: must<HTMLParagraphElement>('up-energy'),
    goTitle: must<HTMLHeadingElement>('go-title'),
    goReason: must<HTMLParagraphElement>('go-reason'),
    goScore: must<HTMLElement>('go-score'),
    goKills: must<HTMLElement>('go-kills'),
    goBest: must<HTMLElement>('go-best'),
    levels: must<HTMLParagraphElement>('pa-levels'),
    fatal: must<HTMLParagraphElement>('fatal'),
  }

  constructor() {
    this.save = loadSave()
    setHumanGender(this.save.settings.gender)
    this.best = this.save.best
    this.wins = this.save.wins
    this.audio.setVolume(this.save.settings.volume)
    this.audio.musicOn = this.save.settings.music
    const canvasParent = must<HTMLDivElement>('app')
    let renderer: WebGLRenderer
    try {
      renderer = new WebGLRenderer({
        antialias: false,
        powerPreference: 'high-performance',
        stencil: false,
        alpha: false,
      })
    } catch {
      this.dom.fatal.hidden = false
      throw new Error('WebGL yok')
    }
    this.renderer = renderer
    if (!renderer.getContext()) {
      this.dom.fatal.hidden = false
      throw new Error('WebGL yok')
    }
    renderer.outputColorSpace = SRGBColorSpace
    renderer.toneMapping = ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.05
    renderer.setClearColor(0x03040a, 1)
    renderer.domElement.id = 'view'
    renderer.domElement.tabIndex = 0
    canvasParent.prepend(renderer.domElement)
    this.input = new Input(renderer.domElement)

    this.camera = new PerspectiveCamera(68, 1, 0.08, SKY_RADIUS * 1.2)
    this.camera.position.set(0, 12, 86)

    this.scene.add(new AmbientLight(0xc5d0e4, 0.42))
    this.scene.add(new HemisphereLight(0x8ea0c8, 0x2a140c, 0.55))
    const sun = new DirectionalLight(0xe7eefc, 2.35)
    sun.position.set(48, 32, 18)
    this.scene.add(sun)

    this.buildSky()
    this.diskMat = this.buildDisk()
    this.scene.add(this.mapRoot)
    this.scene.add(this.combatRoot)
    this.combatRoot.visible = false
    this.bhLight = new PointLight(0xff7a3c, 9000, 460, 2)
    this.mapRoot.add(this.bhLight)
    this.syncWalker()
    this.sparks = new Sparks(this.mapRoot)
    this.fx = new Fx(this.scene)
    this.tracers = new Tracers(this.mapRoot)
    const routeGeo = new BufferGeometry().setFromPoints([new Vector3(), new Vector3(0, 0, 1)])
    const routeMat = new LineBasicMaterial({ color: 0x9adfff })
    this.routeLine = new Line(routeGeo, routeMat)
    this.routeLine.frustumCulled = false
    this.routeLine.visible = false
    this.mapRoot.add(this.routeLine)
    this.enemyGates = Array.from({ length: 2 }, () => {
      const mesh = buildWormhole()
      mesh.scale.setScalar(0.48)
      mesh.visible = false
      this.combatRoot.add(mesh)
      return { alive: false, pos: new Vector3(), life: 0, owner: null, to: 'kizil' as UniId, mesh, brought: false }
    })
    this.layoutUniverse('avlu')
    this.showShip('earth')
    this.visual.root.visible = false
    this.wellMesh = this.makeWell(0xffe2b0, 4.1)
    this.scene.add(this.wellMesh)
    this.enemyWells = Array.from({ length: 4 }, () => {
      const mesh = this.makeWell(0xb9a6ff, 3.1)
      this.scene.add(mesh)
      return { alive: false, pos: new Vector3(), life: 0, owner: null, mesh }
    })
    this.buildMotes()
    this.introPoints = this.buildIntro()

    this.composer = new EffectComposer(renderer)
    this.composer.addPass(new RenderPass(this.scene, this.camera))
    // Parıltı (bloom) merceğin önünde: ışık bükülür ama olay ufkunun siyahına taşmaz.
    this.bloom = new UnrealBloomPass(new Vector2(window.innerWidth, window.innerHeight), 0.4, 0.45, 0.84)
    this.composer.addPass(this.bloom)
    this.lensPass = new ShaderPass(LensShader)
    this.composer.addPass(this.lensPass)
    this.composer.addPass(new OutputPass())
    this.patchLens()
    this.layoutUniverse(this.universeId)
    this.applySize()
    this.buildPools()
    this.bindUi()
    this.expose()
    const radar = must<HTMLCanvasElement>('radar').getContext('2d')
    if (!radar) throw new Error('radar yok')
    this.radar = radar
    this.syncSettingsUi()
    this.dom.introText.textContent = LINES[0][1]
    this.lineShown = 0
    window.addEventListener('resize', () => this.applySize())
    document.addEventListener('pointerlockchange', () => {
      const locked = document.pointerLockElement === this.renderer.domElement
      // Diyalog, brifing, emir/diplomasi paneli ya da fotoğraf modu için imleç serbest bırakılınca oyun duraklamaz.
      const panel = this.encounter || this.briefing || this.photo || this.orderOpen || this.cine || this.fall || this.readingOpen() || !must<HTMLElement>('diplo').classList.contains('hidden') || !must<HTMLElement>('boarding').classList.contains('hidden') || this.cursorFree || this.cursorPanelOpen() || !document.getElementById('mini-tut')?.classList.contains('hidden')
      if (!locked && (this.mode === 'map' || this.mode === 'combat') && !this.suppressPause && !panel) this.pause()
    })
  }

  start() {
    let last = performance.now()
    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      this.fps = this.fps * 0.92 + (dt > 0 ? 1 / dt : 60) * 0.08
      if (dt > 0.022) this.slow++
      else this.slow = Math.max(0, this.slow - 1)
      // Otomatik çözünürlük: kalabalık savaşta kare süresi uzarsa çözünürlük kademeli düşer, rahatlayınca geri çıkar.
      if (this.slow > 40 && this.pr > 0.62) {
        this.pr = Math.max(0.6, this.pr - 0.15)
        this.applySize()
        this.slow = -240
        this.fastRun = 0
      }
      if (dt < 0.0145) this.fastRun++
      else this.fastRun = 0
      if (this.fastRun > 900 && this.pr < this.prMax - 0.01) {
        this.pr = Math.min(this.prMax, this.pr + 0.15)
        this.applySize()
        this.fastRun = 0
      }
      this.tick(dt)
      requestAnimationFrame(frame)
    }
    requestAnimationFrame(frame)
  }

  tick(dt: number) {
    this.clockT += dt
    this.skipLock = Math.max(0, this.skipLock - dt)
    this.diskTime += dt * (this.mode === 'map' ? Math.min(8, 1 / Math.max(0.08, this.tf)) : 1) * 0.35
    for (const worm of this.wormMeshes) tickWormhole(worm, this.clockT, dt)
    this.starMat.uniforms.uTime.value = this.clockT
    this.nebulaMat.uniforms.uTime.value = this.clockT
    this.diskMat.uniforms.uTime.value = this.diskTime
    if (this.fading) {
      this.tracers.update(dt)
      // İniş/kalkış/geçiş sırasında motor sesi asılı kalmasın.
      this.audio.setThrust(0)
      this.composer.render()
      this.input.endFrame()
      return
    }
    this.handleGlobalKeys()
    // Dokunmatik düğmeler yalnız oyun sırasında görünür (giriş, menü, seçim ekranında gizli).
    const playing = this.mode === 'map' || this.mode === 'combat'
    if (playing !== this.playingClass) {
      this.playingClass = playing
      document.body.classList.toggle('playing', playing)
    }
    if (this.mode !== 'select' && this.selActive) {
      this.selActive = false
      this.leaveSelectStage()
    }
    if (this.mode === 'intro') this.updateIntro(dt)
    else if (this.mode === 'title' || this.mode === 'gameover') this.updateTitle(dt)
    else if (this.mode === 'select') this.updateSelect(dt)
    else if (this.mode === 'map') this.updateMap(dt)
    else if (this.mode === 'combat') this.updateCombat(dt)
    else if (this.mode === 'upgrade') this.updateUpgrade()
    // Motor sesi yalnız gemide uçarken: yaya, menü, oyun sonu, diyalog ve fotoğrafta susar.
    // Kara deliğe düşerken (spagettileşme ve final) motor susar: sahneyi bozmasın.
    if (!playing || this.layer !== 'ship' || this.encounter || this.photo || this.holdPose || this.briefing || this.fall) this.audio.setThrust(0)
    this.updateBooms(dt)
    if (this.fires.length) this.updateFires(dt)
    if (playing) this.updateBaseBurns(dt)
    this.fx.update(dt)
    // Atış izleri ve vuruş parlaması her katmanda söner (eskiden yalnız yerdeyken; gemiden vurulan yerli bembeyaz kalıyordu).
    this.tracers.update(dt)
    this.flash.update(dt)
    // Müzik: bulunulan sistemin teması; savaşta ya da üs dalgasında gerilim katmanı.
    if (this.mode === 'map' || this.mode === 'combat') {
      this.audio.setMusicTheme(this.universeId)
      const wave = this.layer === 'foot' && this.units.some((u) => u.alive && u.invader)
      this.audio.setMusicFight(this.fighting() || this.mode === 'combat' ? 1 : wave ? 0.7 : this.vis > 60 ? 0.3 : 0)
    } else this.audio.setMusicFight(0)
    this.tickFeed(dt)
    this.avluSound(dt)
    this.applyPresentation()
    this.updateCamera(dt)
    // Gökyüzü sonsuz uzakta durur: uzak gezegenler küre duvarının arkasında kalmasın.
    this.sky.position.copy(this.camera.position)
    this.stars.position.copy(this.camera.position)
    this.paintFarHole()
    this.updateLens()
    if (!this.skipRender) this.composer.render()
    this.input.endFrame()
  }

  /** Sessiz Avlu'nun sesi: girer girmez tema müziği (döngü) ve çok kısık kara delik sesi. Deliğe yaklaştıkça
   *  kara delik sesi yükselir ve müziği bastırır; uzaklaşınca yavaşça geri iner. Olay ufkuna girince (düşüş)
   *  kara delik sesi tamamen susar, tema kalır. Avlu dışında ikisi de susar; sistemin üretilen müziği geri gelir. */
  avluHole = 0
  avluMixNow = { hole: 0, theme: 0 }
  avluSound(dt: number) {
    const inAvlu = this.universeId === 'avlu' && (this.mode === 'map' || this.mode === 'combat' || this.mode === 'pause' || this.mode === 'upgrade')
    let near = 0
    if (inAvlu) {
      const hole = this.holes.find((h) => h.kind === 'hole' && h.rs > 100)
      if (hole) {
        // Eşiklerin olduğu yerde (≈3,4 ufuk boyu) kısık (0); ufkun 1,3 katına gelince tam (1); yumuşak eğri.
        const d = this.pos.distanceTo(hole.pos) / hole.rs
        near = clamp((3.3 - d) / 2, 0, 1)
        near = near * near * (3 - 2 * near)
      }
    }
    // Yükselirken ve inerken yumuşak (ani sıçrama olmaz).
    this.avluHole += (near - this.avluHole) * Math.min(1, 0.9 * dt)
    const falling = Boolean(this.fall)
    const hole = inAvlu && !falling ? 0.06 + 0.94 * this.avluHole : 0
    const theme = inAvlu ? 0.55 * (falling ? 1 : 1 - 0.85 * this.avluHole) : 0
    this.avluMixNow = { hole, theme }
    this.audio.setLoop('karadelik', hole * 1.1, false, falling ? 0.25 : 0.6)
    this.audio.setLoop('avlu-tema', theme, true, 1.2)
    this.audio.setMusicDuck(inAvlu ? 0 : 1)
  }

  /** Test kancası: yazılımsal GL'de çizim maliyetini ölçmek için çizimi atlar. */
  skipRender = false
  fx!: Fx
  /** Kovalama kamerasının yumuşak yönelimi ve uzaklığı. */
  camQ = new Quaternion()
  camDist = 9

  orderWasShip = false
  ordersRefreshT = 1
  /** Fareyi isteyen bir pencere açık mı (harita, diplomasi, emirler, günlük, geliştirme). */
  cursorPanelOpen() {
    return ['starmap', 'diplo', 'orders', 'journal', 'upgrade'].some((id) => !document.getElementById(id)?.classList.contains('hidden'))
  }
  /** Pencere açıkken V: fareyi göster/gizle (kilitliyse bırakır, serbestse geri kilitler). */
  cursorFree = false
  toggleCursor() {
    const locked = Boolean(document.pointerLockElement)
    if (locked) {
      this.input.exitLock()
      this.cursorFree = true
      this.toast('Fare açık: tıklayıp seç. Bitince V ile gizle.')
    } else {
      this.input.requestLock()
      this.cursorFree = false
    }
    return !locked
  }
  handleGlobalKeys() {
    // Kısa eğitim kartı: Enter kapatır; 45 sn sonra kendiliğinden kapanır (V'yi sessiz süzülmeden almaz).
    const tut = document.getElementById('mini-tut')
    if (tut && !tut.classList.contains('hidden')) {
      this.miniTutT += 1 / 60
      if (this.input.pressed('Enter') || this.miniTutT > 45) {
        this.input.consume('Enter')
        this.closeMiniTut()
      }
    }
    // Pencere kapandıktan sonra fare hâlâ açıksa V önce fareyi gizler (sessiz süzülme ikinci basışta).
    const freeLeft = this.cursorFree && !document.pointerLockElement && !this.touchy()
    if (this.input.pressed('KeyV') && (this.cursorPanelOpen() || freeLeft) && (this.mode === 'map' || this.mode === 'combat')) {
      this.input.consume('KeyV')
      this.toggleCursor()
    }
    // M: harita (aç/kapat); Shift+M: sesi kapat/aç.
    if (this.input.pressed('KeyM')) {
      if (this.input.down('ShiftLeft') || this.input.down('ShiftRight')) this.toggleMute()
      else if (this.mode === 'map' || this.mode === 'combat') {
        const open = !must<HTMLElement>('starmap').classList.contains('hidden')
        if (open) {
          must<HTMLElement>('starmap').classList.add('hidden')
          if (this.cursorFree && !this.cursorPanelOpen() && !this.touchy()) {
            this.cursorFree = false
            this.input.requestLock()
          }
        } else this.openMap()
      }
    }
    if (!must<HTMLElement>('starmap').classList.contains('hidden')) {
      // Gezegen haritası canlı: birlikler yürüdükçe yarım saniyede bir yenilenir.
      this.mapRefreshT -= 1 / 60
      if (this.mapRefreshT <= 0) {
        this.mapRefreshT = this.mapTabNow === 'sys' ? 0.1 : 0.5
        if (this.mapTabNow === 'planet') this.drawPlanetMap()
        // Sistem haritası canlı: rota çizgisi ve yoldaki filolar akar.
        if (this.mapTabNow === 'sys') this.drawSysMap()
      }
      if (this.input.pressed('Digit1')) this.mapTab('planet')
      if (this.input.pressed('Digit2')) this.mapTab('sys')
      if (this.input.pressed('Digit3')) this.mapTab('net')
      for (const d of ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9', 'Digit0']) this.input.consume(d)
    }
    const shipOrder = this.input.touchOrder && !this.orderWasShip
    this.orderWasShip = this.input.touchOrder
    if ((this.input.pressed('KeyY') || shipOrder) && this.mode === 'map' && this.layer === 'ship') this.toggleOrders()
    this.paintPlanetCard(1 / 60)
    this.paintCmdStrip()
    if (this.orderOpen) {
      this.ordersRefreshT -= 1 / 60
      if (this.ordersRefreshT <= 0) {
        this.ordersRefreshT = 1
        // Yalnız eğitim sürerken yenile (tıklamaları bozmasın).
        if (Object.values(this.colonies).some((c) => c && this.mine(c) && ((c.trainQ ?? 0) > 0 || (c.cmdT ?? 0) > 0))) this.renderOrders()
      }
    }
    if (this.input.pressed('KeyJ') && (this.mode === 'map' || this.mode === 'combat')) {
      const j = must<HTMLElement>('journal')
      if (j.classList.contains('hidden')) this.openJournal('quest')
      else j.classList.add('hidden')
    }
    const controlsOpen = !this.dom.controls.classList.contains('hidden')
    const settingsOpen = !must<HTMLElement>('settings').classList.contains('hidden')
    if (this.photo && this.input.pressed('Escape')) {
      this.closePhoto()
      return
    }
    const journalOpen = !must<HTMLElement>('journal').classList.contains('hidden')
    if (this.input.pressed('Escape') && journalOpen) must<HTMLElement>('journal').classList.add('hidden')
    else if (this.input.pressed('Escape') && settingsOpen) this.hideSettings()
    else if (this.input.pressed('Escape')) {
      if (controlsOpen) this.hideControls()
      else if (this.mode === 'pause') this.resume()
      else if (this.mode === 'upgrade') this.continueRun()
      else if (this.briefing) this.closeBriefing()
      else if (this.readingOpen()) this.closeReading()
      else if ((this.mode === 'map' || this.mode === 'combat') && !this.encounter && !this.fall) this.pause()
      else if (this.mode === 'select') this.goTitle()
      else if (this.mode === 'intro') this.skipIntro()
    }
    if (this.mode === 'select' && this.dom.controls.classList.contains('hidden')) {
      if (this.input.pressed('ArrowRight') || this.input.pressed('KeyD')) this.stepOrigin(1)
      if (this.input.pressed('ArrowLeft') || this.input.pressed('KeyA')) this.stepOrigin(-1)
    }
    if (this.input.pressed('Enter')) {
      if (controlsOpen) this.hideControls()
      else if (this.mode === 'title' && this.skipLock <= 0) this.openSelect()
      else if (this.mode === 'select' && !must<HTMLElement>('story').classList.contains('hidden')) must<HTMLButtonElement>('story-go').click()
      else if (this.mode === 'select') this.beginStory()
      else if (this.mode === 'pause') this.resume()
      else if (this.mode === 'upgrade') this.continueRun()
      else if (this.mode === 'gameover') this.startRun()
    }
    if (this.mode === 'intro' && this.input.anyPressed()) this.skipIntro()
  }

  titleSpin = 0.85

  /** Tükenen yatakların yeniden dolma zamanı (oyun saati). */
  regrow = new Map<string, number>()
  regrowT = 0

  photoBound = false

  static FILTERS = [
    { name: 'Normal', css: '' },
    { name: 'Sinematik', css: 'contrast(1.15) saturate(1.25) sepia(0.12)' },
    { name: 'Neon', css: 'saturate(1.9) contrast(1.1) brightness(1.05)' },
    { name: 'Siyah-beyaz', css: 'grayscale(1) contrast(1.25)' },
  ]

  lastTalk: Partial<Record<OriginId, number>> = {}
  encSel = 0

  encounterAfter: (() => void) | null = null

  diploT = 0
  resCd = new Map<OriginId, number>()
  talkWas = false
  talkReady = false

  /** İlk görev gezegeni: ev sistemindeki, eve en yakın inilebilir komşu (Dünya için Ay). */
  questPlanet2 = ''

  /** Eğitim akıncıları: ev üssünü yukarıdan bombalayan küçük filo. Hava savunma onları vurur. */
  bomberT = -1
  /** Hava savunma eğitimi: 0 = eğitim hedeflerini gemiyle vur, 1 = hava savunma tareti kur, 2 = taretin akıncıları vurmasını izle. */
  airStage = 2
  droneKills = 0

  /* ---------- Tanıtım çekimi: kamera bir yeri (çekirdek) dolaşır, altyazılar anlatır ---------- */
  cine: { t: number; caps: string[]; each: number; at: Vector3; up: Vector3; radius: number; height: number; shots?: CineShot[]; look?: Vector3; fresh?: boolean } | null = null
  tourDone = false
  tourPending = false
  cineTap = false

  /** Eğitimin sonu: "Karanlık orman başladı". Kamera eşiği gösterir; diğer türler ve diplomasi açılır. */
  dfOn = false
  /** Karanlık orman açıkken ırk köyleri başka gezegenlerde de görünür (önce herkes kendi evinde). */
  get darkForestOn() {
    return this.dfOn
  }
  set darkForestOn(on: boolean) {
    this.dfOn = on
    setVillagesOpen(on)
  }

  /** Sade başlangıç: HUD parçaları öğretildikleri adıma gelince belirir (önce yalnız can, kalkan ve saat). */
  revealKey = ''
  questMiniIdx = -1
  /** Başlangıçta bir kez: fare (V) ve harita için kısa eğitim kartı. */
  miniTutT = 0

  loreTimer = 0
  storyPending = false
  allyWarnT = -1e9

  /** "X, Y'ye savaş açtı" haberi: iki ırkı da tanıyorsan, çift başına bir kez. */
  warNews = new Set<string>()
  /** Irklar arası savaş durumu (son çatışma zamanı): diplomasi kartında ⚔, ittifak kararlarında kullanılır. */
  botWars = new Map<string, number>()
  /** Sırada bekleyen katalog kartları: başka kart ya da diyalog açık değilken birer birer açılır. */
  catalogQueue: { fac: OriginId; how: string }[] = []

  /** Bir ırkın katalog kartı: kim oldukları, gemileri, savaş biçimleri ve caydırıcı silahları. */
  raceSeen = new Set<OriginId>()

  journalTab: 'quest' | 'story' | 'lore' = 'quest'

  objSpot = new Vector3()

  wpUp = new Vector3()
  wpSpot = new Vector3()
  /** Bu sistemde seçilen kapı: aynı kapı sayısında en yakın kapı; sistem değişene kadar sabit kalır. */
  gateChoice: { uni: UniId; goal: UniId; to: UniId } | null = null

  /** Güneş ısısı: dış kuşakta panel şarjı (enerji kazanırsın), iç kuşakta önce kalkan sonra gövde yanar.
   * Ekran kızarır, uyarı sesi çalar; ne kadar yakınsan o kadar hızlı. */
  heatWarnT = 0
  solarGain = 0
  burning = false
  solarBank = 0

  exposedT = 0
  scanPanelT = 0

  /** İki ırkın filosu karşılaşınca: birbirinin çevresinde döner, ateşleşir; isabet alan filo gemi kaybeder.
   *  İttifaktaki ırklar ve barış içindeki komşular çatışmaz. Döner: bu filo şu an çatışıyor mu. */
  duelSeen = new Set<string>()

  routed = false
  lureNoted = false
  foeWinning = false

  shipShake = 0
  playerSmoke = { smokeT: 0 }

  ckYaw = 0
  ckPitch = 0
  ckKick = 0
  ckFire = [0, 0]

  /** Yerinde savaşın güncellemesi (harita modunda çalışır). */
  /** Düşman ırk da kendi yeteneğini kullanır (uzayda: ırk renginde şok dalgası; yerde: kahramanı yeteneğini patlatır). */
  foeSkillT = 9

  foeGroundT = 12
  /** Düşman ırkın kendini güçlendiren yeteneği (Zırh kabuğu, Altın hale): bitene kadar birlikleri az hasar alır. */
  foeBuff = new Map<OriginId, { until: number; mul: number }>()

  /* ---------- Kayıt / Devam et ---------- */
  saveT = 30

  /** Sağ üst olay akışı: aynı olay tekrarlanınca ×N sayacı artar, birkaç saniyede söner. */
  /** Son akış satırları (sınamalar için). */
  feedLog: string[] = []

  combatFaction: OriginId | null = null

  /** Kapı ağı: zayıf ırklar solda, en gelişmişler sağda. Bulunduğun yer, evin ve rotanın yolu işaretli. */
  /** Uzak dev kara delik: Avlu dışındaki her sistemin göğünde, haritadaki Avlu yönünde parlayan halka. */
  farHole: Group | null = null

  static readonly NET_LAYOUT: Record<UniId, [number, number]> = {
    gunes: [0.08, 0.27],
    marskol: [0.08, 0.73],
    kizil: [0.24, 0.5],
    avlu: [0.5, 0.5],
    alpha: [0.36, 0.14],
    proxima: [0.36, 0.86],
    k218: [0.64, 0.14],
    kepler186: [0.64, 0.86],
    trappist: [0.78, 0.33],
    soluk: [0.78, 0.67],
    gliese: [0.92, 0.28],
    kepler452: [0.92, 0.72],
  }

  /** Bu sistemin üstten haritası: gezegenler sahiplerinin renginde, eşikler, güneş ve sen. Dokun: GPS rotası. */
  sysSpots: { x: number; y: number; r: number; route: RouteTarget; name: string }[] = []

  /** Harita sekmesi: gezegen (yayayken), sistem (gemide), galaksi. */
  mapTabNow: 'planet' | 'sys' | 'net' = 'sys'
  mapRefreshT = 0

  selYaw = 0
  selSpin = 0
  selDrag = false
  /** Eğim (yukarı-aşağı sürükleme) ve elle çevirdikten sonra kendiliğinden dönmeme süresi. */
  selPitch = 0
  selHold = 0
  /** İnceleme: ikisi birden, yalnız karakter ya da yalnız gemi (yakın çekim). */
  selView: 'both' | 'char' | 'ship' = 'both'
  selCreatures: Partial<Record<OriginId, Rig>> = {}
  selActive = false
  selAttackP = -1
  /** Test/önizleme: seçim sahnesinde köken yerine başka bir türü (Tombiş, Gariban) gösterir. */
  selOverride: Rig | null = null

  /** Dev kara deliğin iki kutbundan fışkıran ışık hüzmeleri (yalnız Avlu). */
  jets: Group | null = null

  /* ---------- Kara deliğe düşüş ----------
     Küçük deliklerde: dönüşü olmayan noktada kamera dışarı çıkar, gemi ve eşlik gemileri gelgit kuvvetiyle
     ip gibi uzar (spagettileşme), sonra ışık tozuna dönüşüp sarmal çizerek ufka akar.
     Avlu'nun dev deliğinde: büyük final. Yavaşça karanlığa çekilirken kamera arkada kalan galaksiyi gösterir:
     zaman dışarıda hızla akar, ırklar birbirini vurur, yakar, ittifak kurup bozar; anlaşmaya zamanları yetmez. */
  fall: FallState | null = null
  finLog: FinEvent[] | null = null

  /** Test: finali hızlandırmaya izin (oyunda geçilemez). */
  finSkipTest = false
  /** Bilerek girilen rota dışı kapı (4 sn). */
  gateOk: { to: UniId; t: number } | null = null

  avluSeen = false
  storyAfterCine: { eyebrow: string; text: string; button: string } | null = null

  /** Baskın zamanlayıcısı: eğitim karakol adımına gelince, ara sıra düşman bir ırk kolonilerinden birine saldırır. */
  /** Yaşayan galaksi: bulunduğun sistemdeki yabancı koloniler gemi kaldırır (devriye ya da seni duydularsa av). */
  launchT = 50

  /* ---------- Fırsatlar: 5–8 dakikada bir küçük ödül ya da sana gelen küçük tehdit ---------- */
  oppT = 300
  opp: { mesh: THREEGroup; pos: Vector3; t: number } | null = null

  /** Tuş şeridi: gemide 1/2/3 silahlar ve (eşlik varsa) 4/5/6 eşlik emirleri; yayayken (ekip varsa) 4/5/6 ekip
   *  emirleri ve kendi üssündeysen 7/8/9/0 üs dizilimi. Düğmeler tıklanır. */
  cmdKey = ''

  dodgeWas = false
  camWas = false
  dodgeDir = 1

  /* ---------- Tam kapasite uçuş: B. Motorlar 4,5 sn sınırın %10 üstüne çıkar, gemi ileri fırlar (savaştan kaçarken
     de). Efekt: motor ateşlemesinde mavi itki halkaları, motor parlaması, hız çizgileri, görüş açısı genişler. 20 sn soğuma. */
  sonicT = 0
  sonicCd = 0
  burstWas = false
  sonicFx: { cone: THREEGroup; ring: Mesh; lines: LineSegments; age: number } | null = null
  static readonly SONIC_TIME = 4.5
  static readonly SONIC_CD = 20

  /** F: hedefe kilitlen / kilidi bırak. Seri silahlar (lazer, saçma, şimşek) kilitli hedefe kendiliğinden
   *  nişan alır; ağır silahları (roket, plazma) sen tutturursun. */
  lockOn = false
  thornT = 0
  recoil = 0

  /* ---------- Kalıcı yerliler ----------
     Her gezegenin yerlileri (Garibanlar, Ağalar, öteki yerliler) gezegene sabit konumlarda yaşar: kamplarının
     çevresinde dolaşırlar; inmen ya da gemiyle geçmen konumlarını değiştirmez. Yalnız yakındaki (odak) gezegen
     canlandırılır ve çizilir; ötekiler oldukları yerde bekler. Seni görünce gemideysen altına koşarlar, Ağa taş atar. */
  pops = new Map<string, Local[]>()
  focusPlanet: Planet | null = null

  cardT = 0

  /** Bu gezegene inişte yanındaki ekip sayısı (biniş panelinde gösterilir). */
  landedCrew = 0

  /* ---------- Peşindeki filo yere kadar izler ----------
     İndiğinde seni kovalayan düşman gemileri ikiye bölünür: yarısı (yukarı yuvarlanır) yanına iner ve içindeki
     bütün mürettebatı indirir (2 gemi → 1 iner, 3 gemi → 2 iner 1 havada), kalanlar tepende dönüp dalışla tarar.
     İnen askerler sana koşar, yakınsan yumruk atar. Kalkınca sağ kalanlar koşup gemilerine biner, gemi kalkar
     ve uzayda yeniden peşine düşer. Kimse yok olmaz: ölen ölür, kalan gemide geri gelir. */
  combatCrew: number | null = null
  parties: Party[] = []
  partySeq = 0
  lifts: { root: Group; planet: Planet; ldir: Vector3; t: number; then?: () => void }[] = []

  /** İniş: geminin altındaki noktaya iner. Kendi üssüne ~150 birimden yakınsan ya da `toBase` (Shift+L)
   * ise üssün yanına iner; düşman üssünün dibine inmezsin (45 birim ötesi). */
  baseLandId: string | null = null

  boardPick: Set<Unit> | null = null

  /** Ekibe alınacak kişi sayısı (Y panelinden seçilir; null = sığabildiği kadar). */
  squadWant: number | null = null

  /** Düşman gezegeninde yayayken: üssün savunma kanadı (garnizon gemileri) ve yakındaki devriye filoları
   *  havalanır, tepende döner ve sırayla dalışa geçip seni tarar. Sessizsen ya da görünmezsen gelmezler.
   *  Gemine binersen kalan gemiler uzay savaşına döner (onlarla gemiyle kapışırsın). */
  strafeT = 14
  strafe: { ships: { root: Group; ang: number; dive: number; fireT: number; fired: number; aim?: Unit | null }[]; owner: OriginId; planet: Planet; pursuit?: boolean; crew?: number } | null = null
  /** Üs başına kalan savunma gemisi (kalkıp uzaya dönenler bir süre sonra yenilenir). */
  wingLeft = new Map<string, { n: number; t: number }>()

  /* ---------- Karakter canı (gemi gövdesinden ayrı) ----------
     Yayayken alınan hasar karakterin canından düşer; gemi gövdesi ayrıdır. Can kendiliğinden yavaşça (en çok %60'a)
     dolar; kendi üssünün çekirdeğine ya da evlerine yakınken hızla tam dolar. Can biterse bayılırsın: üssündeysen
     halkın seni çekirdeğe taşır, değilsen gemine çekilirsin (can %35). Gemi gövdesi Tersane'de (U) onarılır;
     gemi kendi üssünde park ederken de yavaşça onarılır. */
  hp = 100
  hpMax = 100
  healNote = 0
  /** Can bitti. Kendi üssündeysen ve bu inişte kurtarılmadıysan halkın seni bir kez çekirdeğe taşır (can %35);
   *  başka her yerde (ya da ikinci kez) ölürsün: oyun biter. Tek başına bir gezegeni ölmeden alamazsın. */
  baseRescue = true

  lookPitch = FOOT_PITCH0
  lookPitchT = FOOT_PITCH0
  pitchIdle = 0

  /** Gezegende kalan Ağa sayısı (gezegen kimliğine göre 1 ya da 2; yenilenler bir daha doğmaz). */
  agaLeft = new Map<string, number>()
  /* ---------- Ağa taşları ----------
     Ağa 2–3 sn'de bir taş atar: sana, ekibine ya da yakındaki başka bir ırkın birimine. Taş yay çizer,
     düştüğü yerde biraz can götürür (basit yaratık: hasar düşük). Gemideyken de alçaktan geçersen yerden atarlar. */
  stones: { mesh: Mesh; from: Vector3; to: Vector3; t: number; dur: number; target: Unit | 'player' | 'ship'; planet: Planet | null; arc: number }[] = []
  stoneGeo: BufferGeometry | null = null
  stoneMat: MeshStandardMaterial | null = null

  /** Garibanların kataloğu ilk inişte bir kez gösterilir. */
  garibanSeen = false

  /** Üssün yan yapıları: çekirdeğin çevresinde, ondan küçük. Seviye arttıkça çoğalır.
   *  Evler nüfus, kışla (sv2+) ekip sınırı, atölye (sv3+) parça indirimi, gözcü kulesi (sv4+) taret menzili. */
  static districtOf(level: number) {
    const out: { kind: 'ev' | 'kisla' | 'atolye' | 'gozcu'; name: string }[] = []
    const houses = Math.min(6, 1 + level)
    for (let i = 0; i < houses; i++) out.push({ kind: 'ev', name: 'Yaşam evi' })
    if (level >= 2) out.push({ kind: 'kisla', name: 'Kışla' })
    if (level >= 3) out.push({ kind: 'atolye', name: 'Atölye' })
    if (level >= 4) out.push({ kind: 'gozcu', name: 'Gözcü kulesi' })
    return out
  }
  skillShown = false
  skillBannerT = 0

  /** Ekipteki kahramanlar savaşta ırk yeteneğini kendiliğinden kullanır (yakında düşman varken, 14–20 sn'de bir). */
  squadSkillT = 6

  squadCommander = false

  workerHaul = { ore: 0, crystal: 0, t: 0 }

  /** Eşlik gemisi yok olur: içindeki ekipten iki kişi de ölür. */
  /** Mahsur kalan ekip: düşen eşlik gemisinden sağ kurtulanlar. Gezegene inince sana katılırlar. */
  stranded: { planetId: string; universe: UniId; dir: Vector3; crew: { kind: SettlerKind; hull: number; hullMax: number }[] }[] = []

  /** Düşman mürettebatı: vurulan gemi bir gezegene yakınsa içindekiler yaralı olarak yüzeye düşer
   *  (yükseklik arttıkça ölme olasılığı artar); uzay boşluğunda patlayan gemiden kimse kurtulmaz. */
  fallen: { planetId: string; universe: UniId; dir: Vector3; faction: OriginId; n: number }[] = []
  escortAi: { target: Enemy | null; t: number; burst: number; cd: number; side: number; phase: number }[] = []

  /* ---------- Kalıcı üs askerleri ----------
     Başka ırkın üssündeki askerler senin inmene bağlı değildir: gemiyle yaklaşınca da üssün çevresinde dolaşırlar,
     alçaktan geçersen uzak menzilliler gemine ateş eder, yakın dövüşçüler altına koşar. İnince aynı yerlerinden
     devam ederler; uzaklaşınca konumları kaydedilir (`colonyRoster`). */
  shipGround: string | null = null
  groundFireCd = 0
  colonyRoster = new Map<string, { kind: SettlerKind; ldir: Vector3; hull: number }[]>()
  unitLdir = new WeakMap<Unit, Vector3>()
  unitBase = new WeakMap<Unit, number>()
  unitJump = new WeakMap<Unit, number>()

  /* ---------- Görünür ırk savaşı: çıkarma ----------
     Bir ırk, bulunduğun gezegendeki (odak) başka bir ırkın üssüne saldırırsa sonuç hemen hesaplanmaz: indirme gemisi
     iner, istilacılar çıkar, savunmacılarla çatışır. Savunmacılar ve çekirdek düşerse üs el değiştirir; istilacılar
     ölürse çıkarma püskürtülür. Uzaklaşırsan sonuç eski usul (güç oranıyla) hesaplanır. */
  groundWar: { planetId: string; by: OriginId; t: number; drop: { root: Group; t: number; ldir: Vector3 } | null; landed: boolean; sid?: number; n: number; reserve: number; at?: Vector3 } | null = null
  /** Jüpiter anıtının yanındaysan (yaya) kaset oynatılabilir. */
  memorialPlaying = false

  /** Oyun başında tek düşman: yurdu sana en yakın ırk (kapı komşusu). Öteki ırklar barışta başlar (sen ya da
   *  onlar bozana dek saldırmazlar). Rakip, senin sisteminde küçük bir karakol tutar: eğitimin hava savunma ve
   *  işgal adımları onunla yapılır (az asker, yardım çağırmaz). Ana üslerine saldırmak ileride, güçlenince. */
  rival: OriginId | null = null

  /** Yerde yanan alevler: gezegene sabit; titreyen alev, kıvılcım ve koyu duman. */
  fires: { planet: Planet; ldir: Vector3; t: number; life: number; plasma: boolean; tick: number; burn?: number; burnTick?: number }[] = []

  /** Yanan üs parçaları (yanıcı roket): taret ya da çekirdek 2 sn hafifçe yanar. */
  baseBurns: { spot: { c: Colony; planet: Planet; pos: Vector3; up: Vector3; t?: Turret }; t: number; dps: number; tick: number }[] = []

  /** Uzaydan bot karakoluna isabet: çekirdeğin canı seviyeyle artar, zırhı hasarı azaltır. */
  aaWarned = false
  /** Gemiyle vurduğun düşman üssü: eşlik gemilerin de ona (önce taretlerine, sonra çekirdeğine) saldırır. */
  baseFocus: { id: string; t: number } | null = null

  coreFloorT = 0

  /** Uzaydan vurulabilen taretler (düşman üslerinde). */
  turretSpots: { c: Colony; planet: Planet; t: Turret; pos: Vector3; up: Vector3 }[] = []

  /** Geliştirici portalı (`?gelistirici`): parçalar bedava, geliştirme ekranı her yerde açılır. */
  devFree = false

  /** Bot zamanlayıcısı: her turda iki tür hamle yapar. */
  /* ---------- Irk ekonomisi ----------
     Her ırk kolonilerinden kaynak biriktirir (nüfus ve seviyeyle artar; işçiler taşıdıkça üs deposu da dolar).
     Hamleler kaynağa bağlıdır: karakol kurmak, üs büyütmek ve başka sisteme çıkarma yapmak para ister. */
  botStock: Partial<Record<OriginId, number>> = {}
  static readonly BOT_COST = { found: 30, grow: 22, raid: 55, ship: 18 }

  /* ---------- Irkların kendi aralarındaki diplomasi: ittifak kurar, bozar, bazen sana karşı birleşir ---------- */
  botPacts = new Set<string>()
  /** Son ittifak/ihanet olayları (finalde ve testte kullanılır). */
  diploLog: string[] = []

  /* ---------- İttifak: savaşa çağrı, asker ödünç, fetih payı, dost üste onarım ----------
     Her ikili (sen dahil) arasında ilişki puanı: seninle olan `rel`, ırklar arası `botRel` (ittifakta ~65, savaşta
     ~−55). Savaş açılan taraf müttefiklerini çağırır; kabul eden ortak savaşa girer, reddeden ilişkiyi kaybeder
     (ittifak bozulabilir). Müttefikler birbirine asker ödünç verir: askerler gerçek seferle yol alır, anlaşma
     "N fetihte bir gezegen verenin" der; süre dolarsa ve fetih eksikse tazminat istenir. */
  /** Diplomasi günlüğü: her kararın sonucu ve gerekçesi (şans, ilişki değişimi). Diplomasi ekranında görünür. */
  diploJournal: string[] = []
  botRel = new Map<string, number>()
  warCalls: WarCall[] = []
  contracts: Contract[] = []
  allySeq = 0
  allyClock = 0
  /** Çağrı soğuması: aynı taraf aynı düşmana karşı sık çağırmaz. */
  callCd = new Map<string, number>()
  /** Asker isteme soğuması (ırk başına). */
  loanCd = new Map<string, number>()
  /** Dost üste onarım soğuması (gezegen başına). */
  restCd = new Map<string, number>()
  campaignNews = new Set<string>()

  /* ---------- Eşzamanlı dünya: her ırkın kendi saati ---------- */
  botClock: Partial<Record<OriginId, number>> = {}
  raceDiploT = 40
  extinct = new Set<OriginId>()
  extinctT = 5
  /** Irkın kısa geçmişi (katalogda görünür). */
  raceHistory: Partial<Record<OriginId, string[]>> = {}

  /* ---------- Gerçek savaş: seferler, uzay çatışması, kovalamaca ve kara çatışmaları ----------
     Her ırkın üslerinde gerçek asker (nüfus) ve gemi (hangar) vardır. Sefer, kaynak üsten asker ve gemi alır;
     gemiler gerçekten yol alır (gerekirse solucan deliğinden geçer) ve hedefe varınca iner. Sen o sistemdeysen
     filoyu uçarken görürsün; uzaktaysan aynı sayılar aynı kuralla arka planda işler. Kurallar tek:
     – Kara çatışması: iki taraf her saniye güçleri oranında kayıp verir (asker sayısı × ırk gücü).
       Karakol için gezegenin Garibanları (ve Ağası), baskın için savunmacılar, taretler ve çekirdek düşmelidir.
     – Uzay çatışması: iki düşman filo karşılaşınca ateşleşir; batan gemiyle içindeki mürettebat da ölür.
       Gemilerinin yarısını kaybeden ve geride kalan filo en yakın gezegene kaçıp iner; kazanan peşinden gelir,
       gemilerinin yarısı (yukarı yuvarlanır) inip askerlerini indirir, kalanı havadan tarar.
     – Çatışmadan sağ çıkanlar gemilerine biner: sefer sürer ya da eve döner. Kimse yoktan var olmaz, kimse yok olmaz. */
  static readonly SORTIE_SPEED = 34
  static readonly WAR_RATE = 0.08
  static readonly VIEW_CAP = 14
  sorties: Sortie[] = []
  brawls: Brawl[] = []
  warSeq = 0
  warT = 0
  static DEFS = new Map<string, { def: PlanetDef; uid: UniId }>()


  /* ---------- Akıllı savunma ----------
     Bir ırkın üssüne saldırı başlayınca yardım çağrılır. Ana üs (yurt) saldırı altındaysa ırk eldeki her şeyi gönderir:
     aynı ve komşu sistemlerdeki bütün üslerden askerlerin çoğu ve gemiler. Uzak, sonradan alınmış bir koloniye
     saldırıda yalnız yakın üsler, tehdide yetecek kadar ve kendi savunmalarını boşaltmadan (en çok %40) yardım eder.
     Yardım sen oradayken gelirse gemilerin bir kısmı yanına iner, kalanı havadan tarar (peşindeki filo kuralı). */
  defT = new Map<string, number>()
  /** Irkların kaybettiği üsler (geri alma hedefi): gezegen → { kimden, ne zaman }. */
  lostBy = new Map<string, { fac: OriginId; t: number }>()
}

Object.assign(Game.prototype, donguMethods, diplomasiMethods, gorevlerMethods, uzaysavasiMethods, kayitMethods, haritaMethods, sahneMethods, evrenMethods, inisMethods, yayaMethods, birliklerMethods, eslikMethods, irklarMethods, karasavasiMethods, testkancalariMethods)


export function boot() {
  const game = new Game()
  game.start()
  return game
}
