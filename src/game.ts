import {
  ACESFilmicToneMapping,
  AdditiveBlending,
  AmbientLight,
  Box3,
  BoxGeometry,
  Color,
  BufferAttribute,
  BufferGeometry,
  DepthFormat,
  DepthTexture,
  DoubleSide,
  Euler,
  BackSide,
  DirectionalLight,
  FogExp2,
  Group,
  HemisphereLight,
  IcosahedronGeometry,
  Line,
  LineSegments,
  LineBasicMaterial,
  MathUtils,
  Matrix4,
  CylinderGeometry,
  MeshStandardMaterial,
  OctahedronGeometry,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  PointLight,
  Points,
  PointsMaterial,
  Quaternion,
  RingGeometry,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  Sprite,
  TorusGeometry,
  SpriteMaterial,
  SRGBColorSpace,
  TextureLoader,
  PlaneGeometry,
  UnsignedIntType,
  Vector2,
  Vector3,
  WebGLRenderer,
  WebGLRenderTarget,
} from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { AudioBus } from './audio'
import { Input } from './input'
import { buildDwelling, buildBar, buildCuteAlien, buildFleetIcon, buildFragment, buildHumanFighter, buildPilot, addPilotSeat, buildPlanet, buildPoi, buildShip, buildWormhole, glowTexture, paintBar, paintLabel, paintPlanet, type PlayerVisual, type Rig, tickWormhole } from './meshes'
import { cruiseSpeed, ABILITY_INFO, ORIGINS, UNIVERSES, WEAPONS, homeSystem, originById, signatureWeapon, starterWeapons, type AbilityId, type OriginId, type PlanetDef, type UniId, type WeaponId } from './origins'
import { drawPortrait } from './portraits'
import {
  BASE_COST_HOME,
  BOT_START_LEVEL,
  HOME_GRACE,
  LOOT_TO_OUTPOST,
  RAZE_LOCK,
  coreArmor,
  BOT_WAVE_GAP,
  BUILD_REACH,
  CORE_RADIUS,
  CORE_REACH,
  FIRST_WAVE_DELAY,
  INVADER,
  MAX_LEVEL,
  OUTPOST_COST,
  PLAYER_RADIUS,
  REPAIR_COST,
  SETTLER,
  SIEGE_WAVES,
  TURRET_COST,
  TURRET_HULL,
  TURRET_RADIUS,
  TURRET_RANGE,
  UPGRADE_COST,
  WAVE_GAP,
  coreHullMax,
  popGrowth,
  settlerCap,
  heroCap,
  heroKind,
  isHero,
  POSTURES,
  type Posture,
  postureOrder,
  workerShare,
  TRAIN_COST,
  TRAIN_TIME,
  trainCap,
  WORKER_RATE,
  type TurretKind,
  TURRET_MAX_LVL,
  turretUpCost,
  turretLvlMul,
  AA_RANGE,
  COMMANDER_COST,
  COMMANDER_TIME,
  COMMANDER_NAMES,
  turretCooldown,
  turretDamage,
  turretSlots,
  waveHullMul,
  waveReward,
  waveRoster,
  type Colony,
  type ColonyOrder,
  type SquadOrder,
  COLONY_ORDERS,
  SQUAD_ORDERS,
  type InvaderKind,
  type SettlerKind,
  type Turret,
  type Unit,
  type UnitKind,
} from './colony'
import { RigFlash, Sparks, Swing, Tracers } from './groundfx'
import { FEET, buildCreature, buildMinion } from './creatures'
import { buildTurret } from './meshes'
import { CHARACTER, WAR } from './races'
import { CALL_ANSWER, DUE_ANSWER, LOAN_TIME, compensation, judgeCall, judgeHonor, judgeLoan, type Contract, type WarCall } from './alliance'
import { SAVE_VERSION, readGame, writeGame, type SavedColony, type SavedGame, type V3 } from './savegame'
import { buildLandmark, dressPlanet, planetLook, planetYield, scatterDeposits, scatterFeatures, spinLandmark, tickPlanet, type Deposit, type Feature, type PlanetLook } from './planets'
import { SHIP_STYLE, setShipHalos, spinShip } from './ships'
import { QUESTS, RACE_STORY, PROLOGUE, EPILOGUE, SYSTEM_LORE, planetLore, type QuestText, type QuestId } from './story'
import { CHERUB_LOOK, GARIBAN_BOSS_LOOK, GARIBAN_LOOK, KEY_BOSS_LOOK, factionName, footTrait, nativeLook, originLook, setHumanGender, setVillagesOpen } from './species'
import { skillOf } from './skills'
import { Fx } from './fx'
import { SLOTS, nextOptions, partById, sumMods, tierCost, type Cost, type Part } from './parts'
import { PERSONA, bump, friendly, newRelation, price, resolve, stance, type Choice, type Relation, type Stance } from './diplomacy'
import { PLANET_SIZE, hashSeed, makeRng, starColor } from './worldgen'
import { clearRun, loadSave, writeRun, writeSave, type SaveData } from './persist'
import {
  diskFrag,
  diskVert,
  LensShader,
  nebulaFrag,
  nebulaVert,
  starFrag,
  starVert,
} from './shaders'

const RS = 18
const MAP_LIMIT = 2600 // en küçük sınır; gerçek sınır evrenin boyuna göre `mapLimit`
const SKY_RADIUS = 20000 // gökyüzü küresi kamerayla birlikte gider
const CRUISE_CAP = 215 // savaşta / gövde yakınında hız sınırı (ırkın seyir hızını aşmaz)
const RADAR_RANGE = 280
/** Tarama menzili. */
const SCAN_RANGE = 700
const BANDS = [
  { at: 36, n: 2, threat: 1 },
  { at: 64, n: 3, threat: 2 },
  { at: 88, n: 5, threat: 3 },
] as const

const LINES: [number, string][] = [
  [0, '13,8 milyar yıl önce…'],
  [5.2, 'Tek bir nokta vardı.\nSonra ışık.'],
  [9.6, 'Uzay açıldı.\nİlk yıldızlar tutuştu.'],
  [14.8, 'Yandılar, söndüler.\nGeriye kara delikler kaldı.'],
  [20.2, 'Galaksiler örüldü.\nSayısız dünya, sayısız uygarlık.'],
  [26.2, 'Karanlık orman:\nkimse konuşmaz. Duyulan, bulunur.'],
  [32.2, 'Bulunan da avlanır.'],
]

const TIPS = [
  'Yörüngedesin. Motoru yakmak seni görünür kılar.',
  'Parçaları topla. Delik yaklaştıkça dış zaman hızlanır.',
  'Kırmızı filolar gürültüye gelir. Ateş edersen çatışma başlar; uzaklaşırsan kaçabilirsin. I ile konuşursun.',
]

type Mode = 'intro' | 'title' | 'select' | 'map' | 'combat' | 'upgrade' | 'pause' | 'gameover'
type UpId = 'hull' | 'shield' | 'weapon' | 'engine' | 'stealth' | 'rocket'
type FleetState = 'patrol' | 'hunt' | 'search' | 'leave'
/** Seni yere kadar izleyen filo (bölünmeden önceki hâli). */
type Pursuit = { faction: OriginId; n: number; crew: number; threat: number }
/** Yanına inmiş düşman gemisi ve mürettebatı. */
type Party = {
  id: number
  planetId: string
  universe: string
  faction: OriginId
  root: THREEGroup
  ldir: Vector3
  t: number
  phase: 'down' | 'parked'
  crew: number
  live: number
  threat: number
  empty?: boolean
}
type CamMode = 'chase' | 'cockpit'
/** Gerçek savaş: bir ırkın gemi ve askerleriyle başka bir gezegene seferi (karakol kurmak, baskın, eve dönüş).
 *  Asker ve gemi sayıları gerçektir: kaynak üsten düşer, ölen ölür, kalan hedefte kalır ya da eve döner. */
type Sortie = {
  id: number
  by: OriginId
  kind: 'found' | 'raid' | 'back' | 'loan' | 'rest'
  from: string
  target: string
  targetUid: UniId
  uid: UniId
  pos: Vector3
  ships: number
  troops: number
  start: number
  fleetId?: number
  /** İnmiş: kara çatışmasının kimliği (−1: görünür çıkarma). */
  land?: number
  /** Kaçış: inilecek gezegen. */
  flee?: string
  /** Kovalama: peşine düşülen seferin kimliği. */
  chase?: number
  air?: number
  airCrew?: number
  hold?: number
  /** Kaçarken asıl hedef saklanır (kurtulursa yoluna devam eder). */
  goT?: string
  goU?: UniId
  /** Saldırı altındaki kendi üssüne yardım. */
  relief?: boolean
  /** Dost üste onarıldı (bir kez). */
  rested?: boolean
}
type BrawlSide = { fac: OriginId; n: number; sid: number | null; ldir: Vector3; acc: number; landed: number }
/** Kara çatışması: Garibanlara karşı karakol savaşı, kovalamaca sonrası iki ırk ya da bir üsse baskın. */
type Brawl = {
  id: number
  kind: 'natives' | 'chase' | 'raid'
  planetId: string
  uid: UniId
  a: BrawlSide
  b: BrawlSide | null
  accD: number
  tHit: number
  t: number
  view?: { roots: THREEGroup[]; air: { root: THREEGroup; ang: number; fireT: number }[] }
}

type Fleet = {
  /** Seni durdurmak isteyen (savaşta olmayan) filo: kalan sabır (sn). */
  hailT?: number
  id: number
  pos: Vector3
  vel: Vector3
  threat: number
  count: number
  state: FleetState
  lastKnown: Vector3
  searchLeft: number
  angle: number
  orbit: number
  center: Vector3
  root: THREEGroup
  /** Ev sistemindeki eğitim gemileri: tek, küçük ve zayıf. */
  small?: boolean
  /** Bir gezegene bağlı devriye: merkez gezegenle birlikte yörüngede ilerler. */
  around?: Planet
  offset?: Vector3
  /** İnişte yörüngeye çekilen savaş filosu; kalkınca yeniden saldırır. */
  stashed?: boolean
  /** Filodaki toplam mürettebat (yere inen gemiler bu kadar asker indirir; ölenler geri gelmez). */
  crew?: number
  /** Filonun ırkı (diplomasi ve karşılaşma diyaloğu için). */
  faction?: OriginId
  /** Karşılaşma diyaloğu yapıldı mı. */
  talked?: boolean
  /** Taramayla görünür kalan süre. */
  revealed?: number
  /** Eğitimdeki izci gemi. */
  scout?: boolean
  /** Eğitim akıncısı: ev üssünün üstünde dönüp bombalar. */
  bomber?: boolean
  /** Eğitim hedefi (hava savunma eğitiminin 1. aşaması): bombalamaz, ateş etmez; gemiyle vurulur. */
  drone?: boolean
  /** Garibanların hurda gemileri: bu gezegenin yörüngesinde dolaşır. */
  gariban?: string
  /** Başka bir ırkın filosuyla çatışma: atış sayacı. */
  duelT?: number
  /** Bu kare çatışıyor mu (sefer sürücüsü o sırada filoyu itmez). */
  duelNow?: boolean
  /** Çatışmaya girdiğindeki gemi sayısı (yarısını kaybedince kaçar). */
  duelStart?: number
  /** Bu filo bir seferin görünen hâli. */
  sortie?: number
  /** Gemilerin ve mürettebatın geldiği üs. */
  homeCol?: string
  /** Asker ve gemisi bir üsten düşüldü mü. */
  funded?: boolean
}

/** Uzay savaşında düşen ganimet parçası: yakına gelince oyuncuya çekilir. */
type Loot = {
  alive: boolean
  pos: Vector3
  vel: Vector3
  value: number
  age: number
  mesh: THREEGroup
}

type Frag = {
  alive: boolean
  angle: number
  radius: number
  y: number
  spin: number
  phase: number
  mesh: THREEGroup
}

type Enemy = {
  root: THREEGroup
  pos: Vector3
  vel: Vector3
  quat: Quaternion
  hull: number
  hullMax: number
  shield: number
  shieldMax: number
  cool: number
  strafe: number
  strafeT: number
  alive: boolean
  threat: number
  stun: number
  flashT: number
  human: boolean
  attack: 'bolt' | 'homing' | 'goo' | 'well' | 'gate'
  giant: boolean
  scale: number
  weak: Mesh | null
  bar: Sprite | null
  bodyFlash: () => void
  /** Eğitim gemisi: az can, az hasar, az ganimet. */
  small?: boolean
  /** Eğitim hedefi: ateş etmez. */
  drone?: boolean
  /** Uzay savaşı rolü: avcı (hızlı, yakın), bombacı (uzaktan füze), kalkanlı (önce kalkanı kırılmalı). */
  role?: 'avci' | 'bombaci' | 'kalkan'
  bubble?: Mesh | null
  /** Hasarlı gemi duman/ateş izi zamanlayıcısı. */
  smokeT?: number
  /** Kaybettiğini anlayan gemi kaçıyor (ateş etmez, senden uzaklaşır). */
  fleeing?: boolean
  /** Kaçıp kurtuldu (ganimet ve leş yok). */
  escaped?: boolean
  /** Seni kendi taretlerine çekti (orada savaşır). */
  lured?: boolean
  /** Yanıcı roket: kalan yanma süresi ve saniyedeki hasar. */
  burnT?: number
  burnDps?: number
  burnTick?: number
}

/** Oyuncu roketinin taban menzili (geliştirmeyle en çok ~200). */
const ROCKET_RANGE = 130
/** Yanıcı başlığın yanma süresi (sn). */
const BURN_TIME = 2

type ShotKind = 'bolt' | 'homing' | 'goo' | 'laser' | 'pellet' | 'rocket' | 'plasma' | 'chain' | 'flak'

type Shot = {
  alive: boolean
  friendly: boolean
  pos: Vector3
  prev: Vector3
  vel: Vector3
  age: number
  dmg: number
  kind: ShotKind
  hops: number
  mesh: Mesh
  /** Hız tavanı (güdümlü füze/roket): atanın ya da hedefin hızına göre ayarlanır. */
  cap?: number
  /** Oyuncu roketi: gidebileceği en uzun yol ve şimdiye kadar gittiği yol. */
  range?: number
  dist?: number
}

type Boom = {
  alive: boolean
  age: number
  life: number
  points: Points
  positions: Float32Array
  vels: Float32Array
  mat: PointsMaterial
  sprite: Sprite
  spriteMat: SpriteMaterial
}

type THREEGroup = Group

type Planet = { def: PlanetDef; pos: Vector3; mesh: Group; village: Group | null; anchor: Vector3; rate: number; spin: number; spinRate: number; features: Feature[]; look: PlanetLook; deposits: Deposit[] }

type Local = {
  /** Gemini kovalarken tetikte kalma süresi (sn): inince de üstüne gelmeyi sürdürürler. */
  alertT?: number
  alive: boolean
  root: Group
  rig: Rig
  home: Vector3
  axis: Vector3
  phase: number
  hull: number
  cool: number
  attack: number
  friendly: boolean
  /** Gariban Ağası: gezegenin reisi; uzaktan taş atar. */
  boss?: boolean
  /** Ağa: can yarıya inince bir kez çığlık atar. */
  screamed?: boolean
  stoneT?: number
  /** Gezegene sabit (gezegenle döner) konum; yerliler inip inmemenden bağımsız yaşar. */
  ldir: Vector3
  /** Kampın gezegene sabit yönü: boştayken çevresinde dolaşır. */
  camp: Vector3
  goal: Vector3 | null
  base: number
  /** Gemiye zıplayıp vurma (gemi alçakta, yanındayken). */
  jumpT?: number
}

type FinEvent = { kind: 'flip' | 'found' | 'pact' | 'betray'; uid: UniId; a: OriginId; b: OriginId | null; planet: string; color: number }
type Object3D = import("three").Object3D
type Vignette = {
  group: Group
  O: Vector3
  ground: boolean
  t: number
  ships: { obj: Group; att: boolean; r: number; w: number; ph: number; tilt: Quaternion; alive: boolean; die: number; fall: Vector3 | null; col: number }[]
  units: { rig: Rig; att: boolean; alive: boolean; hits: number; down: number; col: number }[]
  domes: Mesh[]
  /** Yer sahnesi: savunanın üssü, anıtı, taretleri; el değişince yükselen yeni anıt. */
  base?: Group
  landmark?: Object3D
  turrets: Object3D[]
  rise?: Object3D
  flipped: boolean
  fireT: number
  tracers: LineSegments | null
  trLife: number[]
  fly: Group | null
  camFrom: Vector3
  camTo: Vector3
  look: Vector3
  ev: FinEvent
}
type FallState = {
  hole: Hole
  t: number
  giant: boolean
  r0: number
  dir: Vector3
  side: Vector3
  up: Vector3
  ships: Group[]
  base: number[]
  dust: Points | null
  dustR: Float32Array | null
  dustA: Float32Array | null
  dustH: Float32Array | null
  dustV: Float32Array | null
  stage: number
  stageT: number
  events: FinEvent[]
  vig: Vignette | null
  vigI: number
  capI: number
  years: number
  playMin: number
  from: UniId
  yearAt?: number[]
  camAt?: Vector3
}

/** İlk Gariban gezegenine inişte açılan katalog. */
const GARIBAN_CATALOG = [
  'Garibanlar. Galaksinin ilk insanları. Bir zamanlar onlar da yıldızlar arasında uçan bir medeniyet kurdu; savaşlar ve unutuş onu çökertti. Bugün yalnızca gezegen yerlisi olabilecek kadar zekiler: hurdadan alet yapar, kalabalık gezer, yabancıyı kovalarlar.',
  'Her sistemde, kimsenin üs kurmadığı her gezegende yaşarlar. Senin gibi diğer ırklar da bir gezegene karakol kurmadan önce onları yenmek zorundadır; sen ilerlerken onlar da kendi sistemlerinde aynısını yapıyor.',
  'Gariban: tombul, pembe, zayıf. Yakına gelip vurur, vururken homurdanır.',
  'Gariban Ağası: her gezegende bir ya da iki tane. Uzak durur, 2–3 saniyede bir taş atar; gemiyle alçaktan geçersen yerden bile atar. Taşlar az can götürür. Canı yarıya inince çığlık atar; en sert yumruk onu iki vuruşta yıkar. Ağaları düşünce kalan Garibanlar dağılır.',
  'Gezegeni temizleyince B ile karakol kur.',
].join('\n')

/** Ağanın canı: en sert yumruk (Kızıllar, 12 × 1,65 ≈ 20) onu iki vuruşta yıkar. */
const AGA_HULL = 40

/** Üs dizilimi tuşları: 7 Serbest, 8 Taret önü, 9 Taret arkası, 0 Hücum. */
const COLONY_KEYS = [
  { key: '7', code: 'Digit7' },
  { key: '8', code: 'Digit8' },
  { key: '9', code: 'Digit9' },
  { key: '0', code: 'Digit0' },
]

type RouteTarget = { kind: 'planet' | 'worm' | 'hole'; id: string; system: UniId }

type Gate = {
  alive: boolean
  pos: Vector3
  life: number
  owner: Enemy | null
  to: UniId
  mesh: Group
  brought: boolean
}

type CineShot = { a0: number; a1: number; d0: number; d1: number; h0: number; h1: number; f0: number; f1: number; side?: number }
type Bookmark = { pos: Vector3; vel: Vector3; quat: Quaternion }

type Hole = {
  kind: 'hole' | 'worm'
  pos: Vector3
  rs: number
  gm: number
  curve: number
  to?: UniId
  disk: Mesh | null
  worm: Group | null
}


/** Irk adının yönelme hâli: "Proxima Centauri b halkı" → "…halkına", "Tombişler" → "Tombişlere". */
function factionTo(f: OriginId) {
  const n = factionName(f)
  if (/[ıiuü]$/.test(n)) return `${n}na`
  if (/ler$/.test(n)) return `${n}e`
  if (/lar$/.test(n)) return `${n}a`
  return `${n}'a`
}

const vA = new Vector3()
const vB = new Vector3()
const vC = new Vector3()
const vD = new Vector3()
const vE = new Vector3()
const vF = new Vector3()
const vQ = new Vector3()
const vR = new Vector3()
const vS = new Vector3()
const vT = new Vector3()
const vU = new Vector3()
const vV = new Vector3()
const qF = new Quaternion()
const eTmp = new Euler()
/** Yayayken varsayılan bakış eğimi (hafif aşağı, karakterin üstünden). */
const FOOT_PITCH0 = -0.21
const qA = new Quaternion()
/** Güneş ışığının geldiği uzak nokta (şehir ışıkları gece yüzünde yanar). */
const SUN_FAR = new Vector3(48, 32, 18).multiplyScalar(1e5)
/** Tek bir MediaQueryList: her karede matchMedia çağırıp yeni nesne üretme. */
const COARSE = window.matchMedia('(pointer: coarse)')
const vG = new Vector3()
const vH = new Vector3()
const vI = new Vector3()
const vJ = new Vector3()
const vK = new Vector3()
const vL = new Vector3()
const vM = new Vector3()
const vH2 = new Vector3()
const vI2 = new Vector3()
const vJ2 = new Vector3()
const vO1 = new Vector3()
const vO2 = new Vector3()
const vO3 = new Vector3()
const vO4 = new Vector3()
const vO5 = new Vector3()
const vO6 = new Vector3()
/** Diplomasi kuralları (Diplomasi ekranındaki "Nasıl çalışır?"). */
const DIPLO_HELP = [
  'İlişki −100…100. Durum: −30 ve altı savaş · −30…10 gergin · 10 ve üstü barış · ticaret anlaşması (25+) · müttefik (ticaret + 55+). Barış ve üstünde filoları seni avlamaz, taretleri ateş etmez.',
  'Hediye: 30 enerji → ilişki +8, güven +4 (30 sn arayla). Ticaret (ilişki 25+): dakikada kaynak. İttifak (ticaret + 55+): müttefik olursunuz; ilişki 55\'in altına düşerse ittifak, 25\'in altına düşerse ticaret kendiliğinden biter.',
  'Haraç iste: ancak onlardan ÇOK üssün varsa şansın olur (%50 + fark×10 − gurur×30). Öderlerse +25 enerji, +6 maden ama ilişki −20; ödemezlerse ilişki −15. Savaşta olduğun ırktan haraç istersen çoğu zaman reddeder ve daha da kızar.',
  'Ateşkes (savaştayken): bedel öde, şans gösterilir. Kabul → ilişki −10 (gergin), filoları çekilir. Ret → bedel alınmaz, ilişki −4.',
  'Sömürge yap: onlardan en az 2 fazla üssün olmalı; boyun eğerse her dakika haraç öder, reddederse ilişki −25. Savaş ilan et: ilişki −60; o ırk müttefiklerini yardıma çağırır.',
  'Dost üs: barış ve üstündeki ırkın üssüne inersen gemin onarılır, canın dolar (90 sn arayla); orada üs kuramazsın.',
  'Savaşa çağrı: savaş açılan ırk müttefiklerini çağırır. Seni çağırırlarsa 75 sn içinde Katıl/Reddet: kabul → ortak savaş, ilişki +8; ret (ya da yanıtsız) → ilişki −12…−24, ittifak bozulabilir. Savaştığın ırkın kartında "Müttefiklerimi çağır" ile sen de çağırırsın.',
  'Asker iste (müttefikten): 5–20 asker, şart "N fetihte 1 gezegen onların". Asker azsa ya da savaşı kazanamayacak kadar zayıfsan reddeder; açgözlüyse karşı teklif verir. Askerler gerçek seferle gelir; 15 dk içinde N fetih (üs ele geçirme ya da yıkma) yap, sonra bir gezegen ver (vermezsen ilişki −35, savaş çıkabilir). Süre dolarsa tazminat ister (öde ya da reddet: −22).',
  'Kaynak iste (müttefikten, 2 dk arayla): ilişki, güven ve üs sayısı şansı artırır, açgözlülük düşürür. Verirlerse enerji/maden/kristal + ilişki −2; vermezlerse ilişki −4.',
  'İttifaktan ayrıl: ittifak biter, ilişki −12, güven −15; süren anlaşman bozulmuş sayılır.',
  'Savaşta: gemileri konuşmadan saldırır, taretleri yaklaşınca ateş eder, indiğinde savunmacıları saldırır. Barıştaki bir ırkın üssünü vurursan barış bozulur: o gezegendeki bütün savunmacılar seni avlar, yardım filosu çağrılır, müttefikleri de çağrılır.',
  'Kaybeden filo kaçar: uzay savaşında gemilerinin çoğu düştüyse ya da son gemi ağır hasarlıysa kalanlar kaçmaya çalışır (eğitimde olmaz). Yetişip düşürebilir ya da bırakabilirsin.',
]
const vO7 = new Vector3()
const vO8 = new Vector3()
const vFa = new Vector3()
const vFb = new Vector3()
const bX = new Vector3()
const bY = new Vector3()
const bZ = new Vector3()
const qB = new Quaternion()
const qC = new Quaternion()
const basis = new Matrix4()
const WORLD_UP = new Vector3(0, 1, 0)
const AXIS_X = new Vector3(1, 0, 0)
const AXIS_Y = new Vector3(0, 1, 0)
const AXIS_Z = new Vector3(0, 0, 1)

function clamp(n: number, a: number, b: number) {
  return Math.max(a, Math.min(b, n))
}
function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t
}
function smoothstep(e0: number, e1: number, x: number) {
  const t = clamp((x - e0) / (e1 - e0), 0, 1)
  return t * t * (3 - 2 * t)
}
function fmt(n: number) {
  return Math.floor(n).toLocaleString('tr-TR')
}
function fmt2(n: number) {
  return n.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}
function clock(seconds: number) {
  const s = Math.max(0, Math.floor(seconds))
  const pad = (v: number) => v.toString().padStart(2, '0')
  const hh = Math.floor(s / 3600)
  const mm = Math.floor(s / 60) % 60
  const ss = s % 60
  return hh > 0 ? `${hh}:${pad(mm)}:${pad(ss)}` : `${pad(mm)}:${pad(ss)}`
}
/** Yürüyüş yerçekimi: çok alçak yerçekiminde oyun "uçmaya" dönmesin diye taban 7, çok ağırda tavan 22. */
function footGravity(g: number) {
  return clamp(g, 9, 22)
}
function timeFactorAt(r: number, rs = RS, curve = 1.65) {
  const safe = Math.max(r, rs + 0.04)
  const gr = Math.sqrt(Math.max(0, 1 - rs / safe))
  return Math.max(0.08, Math.pow(gr, curve))
}
/** Baskın ekibi sınırları ve eşlik gemilerinin kanat düzeni (gemi yerel ekseni; ileri −Z). */
const SQUAD_HEROES = 3
const ESCORT_SLOTS: [number, number, number][] = [
  [-5.5, -0.6, -2],
  [5.5, -0.6, -2],
  [-3.2, 1.8, 1],
  [3.2, 1.8, 1],
  [-8.5, 0.8, 3],
  [8.5, 0.8, 3],
]
/** Senin gemin 4 kişi taşır; her eşlik (nakliye) gemisi 5 kişi daha. */
const SHIP_CREW = 4
const ESCORT_CREW = 5
type HitBy = 'player' | 'turret' | 'unit' | 'local'
/** Türkçe yönelme eki: Merkür'e, Ay'a, Titan'a, TRAPPIST-1e'ye. */
function dative(name: string) {
  const low = name.toLocaleLowerCase('tr')
  const vowels = 'aıoueiöü'
  let last = ''
  for (const ch of low) if (vowels.includes(ch)) last = ch
  const front = 'eiöü'.includes(last)
  const endsVowel = vowels.includes(low[low.length - 1] ?? '')
  return `${name}'${endsVowel ? 'y' : ''}${front ? 'e' : 'a'}`
}
function quatFromForward(out: Quaternion, forward: Vector3) {
  bZ.set(-forward.x, -forward.y, -forward.z)
  if (bZ.lengthSq() < 1e-8) bZ.set(0, 0, 1)
  else bZ.normalize()
  bX.crossVectors(WORLD_UP, bZ)
  if (bX.lengthSq() < 1e-6) bX.set(1, 0, 0)
  else bX.normalize()
  bY.crossVectors(bZ, bX).normalize()
  basis.makeBasis(bX, bY, bZ)
  out.setFromRotationMatrix(basis)
  return out
}
function shipForward(q: Quaternion, out: Vector3) {
  return out.set(0, 0, -1).applyQuaternion(q)
}
function shipRight(q: Quaternion, out: Vector3) {
  return out.set(1, 0, 0).applyQuaternion(q)
}
function shipUp(q: Quaternion, out: Vector3) {
  return out.set(0, 1, 0).applyQuaternion(q)
}
function levelWings(q: Quaternion, dt: number, strength: number) {
  shipForward(q, vA)
  shipUp(q, vB)
  // Burun dik yukarı/aşağı bakarken "ufuk" tanımsızdır; düzlemeye çalışmak gemiyi her karede
  // rastgele yuvarlıyordu (takla). Dikleştikçe düzleme gücü sıfıra iner.
  const steep = Math.abs(WORLD_UP.dot(vA))
  // Ters dönmüş gemiyi (takla sonrası) kendiliğinden çevirmeye kalkmaz: saniyede yüzlerce derece yuvarlanıyordu.
  const upright = clamp((WORLD_UP.dot(vB) + 0.1) / 0.4, 0, 1)
  const fade = clamp((0.92 - steep) / 0.25, 0, 1) * upright
  if (fade <= 0) return
  strength *= fade
  vC.copy(WORLD_UP).addScaledVector(vA, -WORLD_UP.dot(vA))
  if (vC.lengthSq() < 1e-6) return
  vC.normalize()
  vD.crossVectors(vB, vC)
  const sin = Math.min(1, vD.length())
  const cos = clamp(vB.dot(vC), -1, 1)
  const angle = Math.atan2(sin, cos)
  if (angle < 0.0008) return
  vD.normalize()
  qA.setFromAxisAngle(vD, angle * (1 - Math.exp(-strength * dt)))
  q.premultiply(qA)
}
function stabilizeFull(q: Quaternion, dt: number) {
  shipForward(q, vE)
  vE.y = 0
  if (vE.lengthSq() < 1e-6) vE.set(0, 0, -1)
  else vE.normalize()
  quatFromForward(qB, vE)
  q.slerp(qB, 1 - Math.exp(-4 * dt))
}
function distPointSeg(p: Vector3, a: Vector3, b: Vector3) {
  vG.subVectors(b, a)
  const l2 = vG.lengthSq()
  if (l2 < 1e-6) return p.distanceTo(a)
  const t = clamp(vF.subVectors(p, a).dot(vG) / l2, 0, 1)
  return p.distanceTo(vF.copy(a).addScaledVector(vG, t))
}

function must<T extends HTMLElement>(id: string) {
  const el = document.getElementById(id)
  if (!el) throw new Error(`#${id} yok`)
  return el as T
}

class Game {
  mode: Mode = 'intro'
  pausedFrom: Mode = 'map'
  camMode: CamMode = 'chase'
  fading = false
  ending = false
  snapCamera = true
  pr = Math.min(window.devicePixelRatio || 1, 1.5)
  readonly prMax = Math.min(window.devicePixelRatio || 1, 1.5)
  private fastRun = 0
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
  private ensureGaribanGuard() {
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
      const panel = this.encounter || this.briefing || this.photo || this.orderOpen || this.cine || this.fall || this.readingOpen() || !must<HTMLElement>('diplo').classList.contains('hidden') || !must<HTMLElement>('boarding').classList.contains('hidden')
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

  private tick(dt: number) {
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
  private avluSound(dt: number) {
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

  private orderWasShip = false
  private ordersRefreshT = 1
  private handleGlobalKeys() {
    // M: harita (aç/kapat); Shift+M: sesi kapat/aç.
    if (this.input.pressed('KeyM')) {
      if (this.input.down('ShiftLeft') || this.input.down('ShiftRight')) this.toggleMute()
      else if (this.mode === 'map' || this.mode === 'combat') {
        const open = !must<HTMLElement>('starmap').classList.contains('hidden')
        if (open) must<HTMLElement>('starmap').classList.add('hidden')
        else this.openMap()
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

  private updateIntro(dt: number) {
    this.introT += dt
    this.syncLine()
    if (this.introT > 5 && !this.bangPlayed) {
      this.bangPlayed = true
      this.audio.bang()
    }
    const flash = this.introT > 4.7 && this.introT < 6.3 ? Math.sin(clamp((this.introT - 4.7) / 1.5, 0, 1) * Math.PI) : 0
    this.dom.flash.style.opacity = String(flash)
    this.stepIntroParticles(dt)
    const p1 = smoothstep(12, 24, this.introT)
    const p2 = smoothstep(24, 36, this.introT)
    this.camera.position.set(lerp(lerp(0, 55, p1), 140, p2), lerp(lerp(12, 30, p1), 54, p2), lerp(lerp(86, 100, p1), 130, p2))
    this.camera.up.set(0, 1, 0)
    this.camera.lookAt(0, 0, 0)
    this.diskMat.uniforms.uAlpha.value = smoothstep(18, 26, this.introT)
    if (this.introT > 37.8) this.finishIntro()
  }

  private updateTitle(dt: number) {
    this.titleSpin += dt * 0.065
    const a = this.titleSpin
    this.camera.position.set(Math.cos(a) * 178, 58, Math.sin(a) * 168)
    this.camera.up.set(0, 1, 0)
    this.camera.lookAt(0, 2, 0)
    this.diskMat.uniforms.uAlpha.value = 1
    if (this.mode === 'title' && this.skipLock <= 0 && this.input.pressed('Space') && this.dom.controls.classList.contains('hidden')) {
      this.openSelect()
    }
  }

  titleSpin = 0.85

  private updateMap(dt: number) {
    this.updatePlanets(dt)
    if (this.fall) {
      this.tickFall(dt)
      return
    }
    if (this.cine) {
      this.tickCine(dt)
      this.refreshHud()
      return
    }
    // Karşılaşma diyaloğu ya da fotoğraf modu açıkken dünya durur.
    const reading = this.readingOpen()
    if (this.holdPose || this.encounter || this.photo || this.briefing || reading) {
      if (this.encounter) this.encounterKeys()
      const ok = this.input.pressed('Enter') || this.input.pressed('Space') || this.input.pressed('NumpadEnter')
      if (this.briefing && ok) this.closeBriefing()
      else if (reading && ok) this.closeReading()
      if (this.layer !== 'foot') {
        this.visual.root.position.copy(this.pos)
        this.visual.root.quaternion.copy(this.quat)
      } else this.poseWalker()
      const sample = this.sampleTime(this.pos)
      this.tf = sample.tf
      this.worldScale = sample.worldScale
      this.refreshHud()
      return
    }
    this.questTick(dt)
    this.tickDiplo(dt)
    spinShip(this.visual.root, dt)
    for (const e of this.escorts) spinShip(e, dt)
    this.transitionLock = Math.max(0, this.transitionLock - dt)
    if (this.route && !this.isHome()) this.ambushCd -= dt
    if (this.route && !this.isHome() && this.ambushCd <= 0 && this.fleets.length < 2 && this.mode === 'map') {
      this.ambushCd = 32
      this.raiseAmbush()
    }
    if (this.layer === 'foot') this.updateFoot(dt)
    else {
      this.flight(dt, true)
      this.setFocus(this.pickFocus())
      this.updateLocals(dt)
      this.updateShipGround(dt)
    }
    this.updateGroundWar(dt)
    this.updateParties(dt)
    this.pumpCatalog()
    const sample = this.sampleTime(this.pos)
    this.tf = sample.tf
    this.worldScale = sample.worldScale
    const worldDt = dt * this.worldScale
    this.properTime += dt
    this.coordTime += worldDt
    this.accrueIncome(dt)
    this.scoreTick += dt
    if (this.scoreTick >= 3) {
      this.scoreTick = 0
      this.addScore(1)
    }
    this.grace = Math.max(0, this.grace - dt)
    this.gateWarnT = Math.max(0, this.gateWarnT - dt)
    // Eğitimde ev sistemi sakin: keşif gemisi görevine kadar gürültü filo çağırmaz.
    if (this.grace <= 0 && (!this.isHome() || this.tutorialAt('gate'))) this.checkBands()
    this.updateFleets(worldDt)
    this.updateWar(dt, worldDt)
    if (this.layer === 'ship') this.updateSkirmish(dt)
    this.updateEscorts(dt)
    this.keepHomePatrols(dt)
    this.updateLoot(dt)
    this.updateOutpostGuns(dt)
    this.updateFragments(worldDt)
    this.updateShots(dt)
    this.fragTimer += worldDt
    if (this.fragTimer > 6.5 && this.frags.filter((f) => f.alive).length < 12) {
      this.fragTimer = 0
      this.spawnFragment()
    }
    if (this.layer === 'ship' && this.pos.length() > this.mapLimit) this.edgeReturn(dt)
    this.edgeToastCd = Math.max(0, this.edgeToastCd - dt)
    if (this.hazards()) return
    if (this.tipsOn) {
      this.tipT -= dt
      if (this.tipT <= 0 && this.tipI < TIPS.length) {
        this.toast(TIPS[this.tipI])
        this.tipI++
        this.tipT = 6.2
      }
    }
    this.pollGear()
    // F: savaşta hedefe kilitlen (kilitliyken roketler güdümlü). Çatışmaya girmek için tuş yok: ateş etmen yeter.
    if (this.layer === 'ship' && this.input.pressed('KeyF') && this.fighting()) this.toggleLock()
    else if (this.layer === 'ship' && this.input.pressed('KeyF') && this.nearestFleet(160)) this.toast('Çatışma için ateş et (barıştaysanız barış bozulur). F savaşta hedefe kilitlenir; I ile konuşursun.')
    // I: iletişim. Yakındaki filoyla konuş (karşılaşma diyaloğu); savaş sırasında değil.
    const talkEdge = this.input.pressed('KeyI') || (this.input.touchTalk && !this.talkWas)
    this.talkWas = this.input.touchTalk
    if (this.layer === 'ship' && this.mode === 'map' && talkEdge && !this.fighting() && !this.encounter) {
      const near = this.nearestFleet(160)
      if (near && near.fleet.faction && near.fleet.state !== 'leave' && !near.fleet.gariban) this.openEncounter(near.fleet)
      else this.toast('Konuşacak filo yok (160 birim içinde olmalı).')
    }
    // Dokunmatik "Konuş" yalnız yakında konuşulabilir bir filo varken görünür (ana düğme sayısı az kalsın).
    const canTalk = this.layer === 'ship' && this.mode === 'map' && !this.fighting() && !this.encounter && Boolean(this.nearestFleet(160)?.fleet.faction)
    if (canTalk !== this.talkReady) {
      this.talkReady = canTalk
      document.body.classList.toggle('talk-ready', canTalk)
    }
    if (this.input.pressed('KeyU')) this.openUpgrades()
    // V: sessiz süzülme, T: tarama (gemide), O: diplomasi, P: fotoğraf modu.
    const silentEdge = this.input.pressed('KeyV') || (this.input.touchSilent && !this.silentWas)
    this.silentWas = this.input.touchSilent
    if (this.layer === 'ship' && silentEdge) this.toggleSilent()
    const scanEdge = (this.layer === 'ship' && this.input.pressed('KeyT')) || (this.input.touchScan && !this.scanWas)
    this.scanWas = this.input.touchScan
    if (scanEdge) this.scan()
    if (this.input.pressed('KeyO')) this.openDiplo()
    this.shipTactics(dt)
    this.raidTick(dt)
    this.botLaunch(dt)
    this.bomberTick(dt)
    this.oppTick(dt)
    this.autosave(dt)
    if (this.input.pressed('KeyP')) this.openPhoto()
    if (this.layer === 'ship' && (this.input.pressed('KeyC') || (this.input.touchCam && !this.camWas))) this.toggleCam()
    this.camWas = this.input.touchCam
    if (this.input.pressed('KeyN')) this.toggleRadar()
    if (this.layer === 'ship') this.useAbilities(dt)
    else {
      this.cd1 = Math.max(0, this.cd1 - dt)
      this.cd2 = Math.max(0, this.cd2 - dt)
    }
    this.updateWell(dt)
    this.audio.setMood(this.vis, this.tf)
    this.refreshHud()
  }

  private updateCombat(dt: number) {
    if (this.holdPose) {
      this.visual.root.position.copy(this.pos)
      this.visual.root.quaternion.copy(this.quat)
      for (const e of this.enemies) {
        e.root.position.copy(e.pos)
        e.root.quaternion.copy(e.quat)
      }
      this.refreshHud()
      return
    }
    this.combatTime += dt
    this.flight(dt, false)
    this.tf = 1
    this.worldScale = 1
    this.properTime += dt
    this.coordTime += dt
    this.scoreTick += dt
    if (this.scoreTick >= 3) {
      this.scoreTick = 0
      this.addScore(1)
    }
    if (this.pos.length() > 260) {
      const pull = this.pos.length() - 260
      this.vel.addScaledVector(this.pos, (-pull * 0.8 * dt) / this.pos.length())
    }
    for (const e of this.enemies) this.updateEnemy(e, dt)
    this.routCheck()
    this.updateEscorts(dt)
    this.updateShots(dt)
    this.updateGates(dt)
    if (this.input.pressed('KeyC')) this.toggleCam()
    if (this.input.pressed('KeyF') && this.canFlee()) this.flee()
    this.pollGear()
    this.useAbilities(dt)
    this.updateWell(dt)
    this.audio.setMood(this.vis, 1)
    this.refreshHud()
  }

  private updateUpgrade() {
    if (this.dom.controls.classList.contains('hidden')) {
      const keys: UpId[] = ['hull', 'shield', 'weapon', 'engine', 'stealth', 'rocket']
      keys.forEach((id, i) => {
        if (this.input.pressed(`Digit${i + 1}`)) {
          this.upSlot = id
          this.renderUpgrades()
        }
      })
      if (this.input.pressed('KeyR')) this.repairShip()
    }
    this.refreshHud()
  }

  private flight(dt: number, gravity: boolean) {
    this.steer(dt)
    if (this.forceAim && this.enemies.length) this.aimAssist(dt)
    const axes = this.axes(true)
    const move = Math.abs(axes.f) + Math.abs(axes.s) * 0.75 + Math.abs(axes.u) * 0.75
    // Takviye (Shift) yalnız ileri giderken: geri vitesle hızlanılmaz.
    this.boosting = axes.boost && move > 0.04 && axes.f >= 0
    if (this.silent && axes.boost) this.boosting = false
    const quiet = this.silent ? 0.24 : 1
    const thrust = 62 * this.engineMul * (this.boosting ? 2.35 : 1) * quiet
    const strafe = 40 * this.engineMul * (axes.boost && !this.silent ? 1.35 : 1) * quiet
    shipForward(this.quat, vA)
    shipRight(this.quat, vB)
    shipUp(this.quat, vC)
    const coast = move > 0.04 ? 0.05 : 0.2
    this.vel.multiplyScalar(1 - dt * coast)
    // Geri itiş ileri itişin üçte biri; geri hız gemi hız sınırının %30'unu geçmez.
    this.vel.addScaledVector(vA, axes.f * thrust * (axes.f < 0 ? 0.32 : 0.9) * dt)
    this.vel.addScaledVector(vB, axes.s * strafe * 0.9 * dt)
    this.vel.addScaledVector(vC, axes.u * strafe * 0.9 * dt)
    if (gravity) this.pullGravity(dt)
    this.powerT = Math.max(0, this.powerT - dt)
    this.applyHeat(dt)
    const cap = this.silent ? Math.min(this.speedCap(), 34) : this.speedCap()
    if (this.vel.length() > cap) this.vel.setLength(cap)
    // Burun yönü yeniden alınır: çekim/ısı hesapları vA'yı geçici olarak kullanıyor (eskiden hız patlıyordu).
    shipForward(this.quat, vO4)
    const back = this.vel.dot(vO4)
    const backCap = cap * 0.3
    if (back < -backCap) this.vel.addScaledVector(vO4, -back - backCap)
    this.pos.addScaledVector(this.vel, dt)
    this.visual.root.position.copy(this.pos)
    // Geri tepme: gemi gövdesi atışla bir an geri kayar, yayla yerine döner.
    if (this.recoil > 0.001) {
      this.visual.root.position.addScaledVector(vO4, -this.recoil * 0.7)
      this.recoil *= Math.exp(-14 * dt)
    }
    this.visual.root.quaternion.copy(this.quat)
    // Hasarlı gemi duman ve alev izi bırakır (her simülasyon adımında; çizimden bağımsız).
    vO5.copy(this.pos).addScaledVector(vO4, -1.6)
    this.damageTrail(this.playerSmoke, vO5, this.hull / this.hullMax, dt)

    const firing = (this.input.mouseDown || this.input.touchFire || this.autoFire) && this.fireCd <= 0
    let gain = 0
    if (firing && this.silent) {
      this.silent = false
      this.toast('Ateş ettin: sessiz süzülme bozuldu.')
    }
    if (move > 0.04) gain += (this.silent ? 1.1 : 16) * move * (this.boosting ? 2.15 : 1)
    if (firing) gain += this.weaponNoise()
    // Kendi sisteminde az, yabancı sistemde çok duyulursun.
    gain *= this.stealthMul * this.visMul()
    if (this.cloakT > 0) {
      this.cloakT -= dt
      gain *= 0.12
      this.vis = Math.max(0, this.vis - 12 * dt)
    }
    if (gain > 0.01) this.vis = Math.min(100, this.vis + gain * dt)
    const fade = this.silent ? 10 : this.isHome() ? 8 : this.visMul() < 1 ? 6.5 : 4.5
    if (gain <= 0.01 || this.silent) this.vis = Math.max(0, this.vis - fade * dt)
    this.tickVisNotice()
    this.tickScan(dt)

    this.fireCd = Math.max(0, this.fireCd - dt)
    if (firing) this.firePrimary()
    // Çarpma kalkanı (pasif): çok yaklaşan düşmana kalkan her 0,8 sn'de bir şimşekle çarpar.
    if (this.fighting()) {
      this.thornT -= dt
      if (this.thornT <= 0) {
        this.thornT = 0.8
        for (const e of this.enemies) {
          if (!e.alive || e.pos.distanceTo(this.pos) > 8) continue
          this.zap(this.pos, e.pos, 0x9adfff)
          this.hurtEnemy(e, 3 + this.up.shield * 2)
        }
      }
    }
    this.hitCd = Math.max(0, this.hitCd - dt)
    if (this.hitCd <= 0) this.shield = Math.min(this.shieldMax, this.shield + this.regenRate() * dt)
    if (this.isHome() && this.hitCd <= 0) this.hull = Math.min(this.hullMax, this.hull + 1.3 * dt)
    this.shieldFlash = Math.max(0, this.shieldFlash - dt * 2.6)
    this.visual.shieldMat.uniforms.uFlash.value = this.shieldFlash
    this.visual.shieldMat.uniforms.uLevel.value = this.shieldMax > 0 ? this.shield / this.shieldMax : 0
    const throttle = clamp(move, 0, 1) * (this.silent ? 0.25 : 1)
    const showPlume = throttle > 0.01 && this.camMode !== 'cockpit'
    this.visual.plumes.forEach((plume, i) => {
      plume.visible = showPlume
      plume.scale.y = 0.2 + throttle * (this.boosting ? 1.9 : 1.05)
      this.visual.plumeMats[i].opacity = showPlume ? 0.28 + throttle * 0.55 : 0
      this.visual.plumeMats[i].color.set(this.boosting ? 0xfff1e2 : 0xffc49a)
    })
    this.visual.engineLight.intensity = showPlume ? (this.boosting ? 12 : 5) * throttle : 0
    this.muzzleT -= dt
    const muz = this.visual.muzzle.material as SpriteMaterial
    this.visual.muzzle.visible = this.muzzleT > 0 && !this.visual.cockpit.visible
    muz.opacity = this.muzzleT > 0 ? 0.95 : 0
    this.audio.setThrust(throttle * (this.boosting ? 1.45 : 1))
    if (this.hull < 30 && !this.hullWarned) {
      this.hullWarned = true
      this.toast('Gövde kritik.')
    }
    if (this.hull > 55) this.hullWarned = false
  }

  private steer(dt: number) {
    const sens = 0.00185 * this.save.settings.sens
    const follow = 1 - Math.exp(-12 * dt)
    // Bak modu: gemi yavaşken fare/sürükleme gemiyi değil kamerayı döndürür.
    const lookEdge = this.input.touchLook && !this.lookWas
    this.lookWas = this.input.touchLook
    if (lookEdge) {
      this.lookMode = !this.lookMode
      this.toast(this.lookMode ? 'Bak modu: sürükleyerek gemini çevresinden izle. Tekrar bas ya da hızlan: kapanır.' : 'Bak modu kapandı.')
    }
    if (this.lookMode && (this.vel.length() > 8 || this.input.touchFire || this.input.mouseDown)) this.lookMode = false
    document.querySelector('[data-act="look"]')?.classList.toggle('lit', this.lookMode)
    if (this.orbitKey() && this.vel.length() < 8) {
      this.shipOrbitYaw -= this.input.mouseX * 0.004 * this.save.settings.sens
      this.shipOrbitPitch = clamp(this.shipOrbitPitch + this.input.mouseY * 0.004 * this.save.settings.sens, -1.1, 1.1)
      this.input.mouseX = 0
      this.input.mouseY = 0
    } else {
      this.shipOrbitYaw *= Math.exp(-4 * dt)
      this.shipOrbitPitch *= Math.exp(-4 * dt)
    }
    this.yawSm = lerp(this.yawSm, -this.input.mouseX * sens, follow)
    this.pitchSm = lerp(this.pitchSm, -this.input.mouseY * sens * (this.save.settings.invert ? -1 : 1), follow)
    const pitch = this.pitchSm
    let yaw = this.yawSm
    if (this.touchy() && this.input.stickX) {
      const dead = this.save.settings.stickDead
      const a = Math.abs(this.input.stickX)
      if (a > dead) yaw -= Math.sign(this.input.stickX) * ((a - dead) / (1 - dead)) * 1.7 * this.save.settings.stickSens * dt
    }
    // Q/E: basılı tutuldukça sürekli yuvarlanır (takla atarak uçulabilir). Otomatik düzleme yok.
    let roll = 0
    if (this.input.down('KeyQ') || this.input.touchRollL) roll += 2.8 * dt
    if (this.input.down('KeyE') || this.input.touchRollR) roll -= 2.8 * dt
    if (this.save.settings.easy && !roll) {
      qA.setFromAxisAngle(AXIS_Y, yaw)
      this.quat.premultiply(qA)
      qA.setFromAxisAngle(AXIS_X, pitch)
      this.quat.multiply(qA)
      // Kolay modda burun ~80°'den fazla dikleşmez: takla yok, ters dönme yok.
      shipForward(this.quat, vF)
      if (Math.abs(vF.y) > 0.985 && Math.sign(vF.y) === Math.sign(pitch)) {
        qA.setFromAxisAngle(AXIS_X, -pitch)
        this.quat.multiply(qA)
      }
      levelWings(this.quat, dt, 8)
    } else {
      qA.setFromAxisAngle(AXIS_Y, yaw)
      this.quat.multiply(qA)
      qA.setFromAxisAngle(AXIS_X, pitch)
      this.quat.multiply(qA)
      qA.setFromAxisAngle(AXIS_Z, roll)
      this.quat.multiply(qA)
    }
    // Burnu hedefe çeken yumuşak nişan yalnız kolay modda: normalde gemi tam baktığın yere bakar.
    if (this.enemies.length && !this.forceAim && this.save.settings.easy) this.softAim(dt)
    if (this.input.down('KeyR')) this.stabilizeT = 1.15
    if (this.stabilizeT > 0) {
      this.stabilizeT -= dt
      stabilizeFull(this.quat, dt)
    }
    this.quat.normalize()
  }

  private aimAssist(dt: number) {
    const target = this.enemies.find((e) => e.alive)
    if (!target) return
    const dist = vA.subVectors(target.pos, this.pos).length()
    vB.copy(target.pos).addScaledVector(target.vel, dist / 215)
    vC.subVectors(vB, this.pos)
    if (vC.lengthSq() < 1e-6) return
    vC.normalize()
    quatFromForward(qA, vC)
    this.quat.slerp(qA, 1 - Math.exp(-14 * dt))
  }

  private softAim(dt: number) {
    shipForward(this.quat, vA)
    let best: Enemy | null = null
    let bestDot = 0.95
    for (const enemy of this.enemies) {
      if (!enemy.alive) continue
      vB.subVectors(enemy.pos, this.pos)
      const dist = vB.length()
      if (dist > 170 || dist < 0.5) continue
      vB.multiplyScalar(1 / dist)
      const dot = vA.dot(vB)
      if (dot > bestDot) {
        bestDot = dot
        best = enemy
      }
    }
    this.lockTarget = best
    if (!best) return
    vC.subVectors(best.pos, this.pos).normalize()
    quatFromForward(qA, vC)
    this.quat.slerp(qA, 1 - Math.exp(-2.2 * dt))
  }

  /** Yerinde uzay savaşı: canlı düşman gemisi var mı. */
  private fighting() {
    return this.enemies.some((e) => e.alive)
  }

  private isHome() {
    return this.universeId === homeSystem(this.originId)
  }

  private foreignHome(id: UniId) {
    if (id === homeSystem(this.originId)) return false
    return ORIGINS.some((origin) => homeSystem(origin.id) === id)
  }

  private raiseAmbush() {
    this.ambushes += 1
    this.ambushCd = 32
    const at = this.pos.clone().add(new Vector3(36, 8, -28))
    this.spawnFleet(2, 1, at, 'hunt')
    this.toast('Pusu. Bu sistemin avcıları yola çıktı.')
  }

  /** Kendi ekseninde dönüş: yüzey hızı sabit (~2,4 birim/sn). Sabit açısal hız büyük gezegenlerde
   * yüzeyi (ve üstündeki karakolları) saniyede 30–60 birim akıtıyordu. */
  private spinRateOf(radius: number) {
    return Math.min(0.12, 2.4 / Math.max(1, radius))
  }

  /** Tükenen yatakların yeniden dolma zamanı (oyun saati). */
  regrow = new Map<string, number>()
  private regrowT = 0
  private regrowDeposits() {
    for (const [key, at] of this.regrow) {
      if (this.clockT < at) continue
      this.regrow.delete(key)
      this.mined.delete(key)
      for (const p of this.planets)
        for (const d of p.deposits)
          if (d.key === key) {
            d.left = d.kind === 'ore' ? 5 : 3
            d.obj.visible = true
            d.obj.scale.setScalar(1.7)
          }
    }
  }

  private updatePlanets(dt: number) {
    this.regrowT -= dt
    if (this.regrowT <= 0) {
      this.regrowT = 3
      if (this.regrow.size) this.regrowDeposits()
    }
    for (const planet of this.planets) {
      // Üstünde yürüdüğün gezegen kendi ekseninde dönmez: üs, taretler ve yürüyüş aynı zeminde kalır.
      const standing = this.layer === 'foot' && this.footPlanet === planet
      if (!standing) planet.spin += dt * planet.spinRate
      const a = this.clockT * planet.rate
      const x = planet.anchor.x
      const z = planet.anchor.z
      const c = Math.cos(a)
      const s = Math.sin(a)
      planet.mesh.position.set(x * c - z * s, planet.anchor.y, x * s + z * c)
      planet.mesh.rotation.y = planet.spin
      tickPlanet(planet.mesh, planet.mesh.children[0] as Mesh, SUN_FAR, this.clockT, dt)
    }
  }

  private stepRig(rig: Rig, speed: number, jumping: boolean, punch: number) {
    const moving = speed > 0.25 && !jumping
    const t = this.clockT + (rig.root.id % 17) * 0.37 // her gövde biraz farklı fazda
    const st = rig.style
    const freq = st === 'waddle' ? 3.4 : st === 'hop' ? 6.5 : st === 'purple' ? 4.6 : st === 'stalk' ? 2.8 : st === 'float' ? 3 : 8
    const amp = st === 'waddle' ? 0.38 : st === 'hop' ? 1.05 : st === 'stalk' ? 0.55 : st === 'float' ? 0.22 : 0.72
    const swing = moving ? Math.sin(t * freq) * amp : 0
    rig.legL.rotation.x = jumping ? -0.95 : swing
    rig.legR.rotation.x = jumping ? -0.95 : -swing
    const form = rig.root.userData.form as string | undefined
    // Paytak yürüyüş: bacaklar dışa açılır (eskiden içe dönüp çapraz duruyordu). Garibanlar aynen kalır.
    const pig = form === 'gariban' || form === 'garibanBoss'
    const splay = st !== 'waddle' ? 0 : pig ? 0.4 : -0.16
    rig.legL.rotation.z = splay
    rig.legR.rotation.z = -splay
    const punchK = punch > 0 && !form ? Math.sin(clamp(1 - punch / 0.36, 0, 1) * Math.PI) : 0
    const reach = st === 'stalk' ? 0.35 : 0 // Gölge kollarını hep biraz önde tutar
    rig.armL.rotation.x = jumping ? -1.2 : -swing * 0.8 - reach
    rig.armR.rotation.x = punchK > 0.04 ? -1.6 * punchK : jumping ? -1.2 : swing * 0.8 - reach
    rig.head.rotation.x = jumping ? -0.25 : 0
    rig.head.rotation.z = (st === 'waddle' || st === 'purple') && moving ? Math.sin(t * freq) * 0.18 : 0
    const hips = rig.hips
    if (hips) {
      const bounce = Math.abs(Math.sin(t * freq))
      let y = FEET
      if (st === 'hop') y += moving ? bounce * 0.3 : Math.abs(Math.sin(t * 2.2)) * 0.04
      else if (st === 'float') y += 0.26 + Math.sin(t * 2.1) * 0.08
      else if (moving) y += bounce * (st === 'stalk' ? 0.05 : 0.06)
      hips.position.y = y
      hips.rotation.x = st === 'stalk' ? 0.14 + (moving ? 0.08 : 0) : 0
      hips.rotation.z = st === 'waddle' && moving ? Math.sin(t * freq) * 0.12 : 0
      const breathe = 1 + Math.sin(t * 2.4) * 0.025
      hips.scale.set(1, breathe, 1)
    }
    // Taban poz: saldırı animasyonunun değiştirdiği eksenleri sıfırla.
    rig.armL.rotation.z = 0
    rig.armR.rotation.z = 0
    rig.armL.scale.set(1, 1, 1)
    rig.armR.scale.set(1, 1, 1)
    if (hips) {
      hips.rotation.y = 0
      hips.position.z = 0
    }
    if (punch > 0) this.attackPose(rig, clamp(1 - punch / 0.36, 0, 1))
    const cape = rig.root.userData.cape as Group[] | undefined
    if (cape) {
      // Kumaş: hıza göre arkaya savrulur, bölümden bölüme gecikmeli dalga ilerler; yanlara hafif salınır.
      const flare = moving ? 0.22 + Math.min(1, speed / 6) * 0.35 : 0.04
      cape.forEach((seg, k) => {
        const wave = Math.sin(t * (moving ? 6.5 : 2.2) - k * 0.95) * (moving ? 0.16 : 0.05) * (0.6 + k * 0.2)
        seg.rotation.x = (k === 0 ? flare : flare * 0.35) + wave
        seg.rotation.z = Math.sin(t * (moving ? 3.2 : 1.4) - k * 0.7) * (moving ? 0.05 : 0.02) * (k + 1) * 0.5
      })
    }
    const hair = rig.root.userData.hair as Group[] | undefined
    if (hair) {
      // Uzun ince saç: yürürken arkaya savrulur, dururken hafifçe dalgalanır.
      hair.forEach((h, k) => {
        if (h.userData.hx === undefined) h.userData.hx = h.rotation.x
        const sway = Math.sin(t * (moving ? 5.5 : 1.8) - k * 0.6) * (moving ? 0.08 : 0.03)
        h.rotation.x = (h.userData.hx as number) + (moving ? 0.18 + Math.min(1, speed / 6) * 0.2 : 0) + sway
      })
    }
    if (rig.wiggle) {
      rig.wiggle.forEach((obj, k) => {
        if (obj.userData.wz === undefined) obj.userData.wz = obj.rotation.z
        obj.rotation.z = (obj.userData.wz as number) + Math.sin(t * (moving ? 7 : 3) + k * 1.3) * (moving ? 0.22 : 0.1)
        // Tombiş kanatçıkları çırpar (yürürken ve saldırırken hızlı).
        if (obj.name === 'wing') {
          if (obj.userData.wy === undefined) obj.userData.wy = obj.rotation.y
          const side = (obj.userData.side as number) ?? 1
          obj.rotation.y = (obj.userData.wy as number) + side * Math.sin(t * (moving || punch > 0 ? 16 : 6)) * (moving || punch > 0 ? 0.55 : 0.2)
        }
      })
    }
    if (form === 'cherub') {
      // Bebek yürüyüşü: koca kafa iki yana sallanır ve başını sallar, gövde yalpalar; kollar hevesle öne açık,
      // dururken yavaşça nefes alıp etrafına bakar.
      const wob = Math.sin(t * freq * 1.25)
      rig.head.rotation.z = moving ? wob * 0.17 : Math.sin(t * 1.1) * 0.05
      rig.head.rotation.y = moving ? 0 : Math.sin(t * 0.6) * 0.35
      if (!punch) rig.head.rotation.x = jumping ? -0.25 : moving ? Math.abs(wob) * 0.1 - 0.04 : Math.sin(t * 1.7) * 0.04
      if (hips) hips.rotation.z = moving ? wob * 0.1 : 0
      if (punch <= 0) {
        const open = moving ? 0.55 + Math.sin(t * freq * 2.5) * 0.12 : 0.25 + Math.sin(t * 2) * 0.05
        rig.armL.rotation.z = open
        rig.armR.rotation.z = -open
        rig.armL.rotation.x = jumping ? -1.4 : moving ? -0.7 - swing * 0.3 : -0.2
        rig.armR.rotation.x = jumping ? -1.4 : moving ? -0.7 + swing * 0.3 : -0.2
      }
    }
  }



  /** Irka özgü saldırı: p = 0 (başlangıç) → 1 (bitiş). Kurulma (wind) ve vuruş (strike) eğrileri. */
  private attackPose(rig: Rig, p: number) {
    const form = rig.root.userData.form as string | undefined
    const hips = rig.hips
    const wind = p < 0.4 ? Math.sin((p / 0.4) * Math.PI * 0.5) * (p < 0.4 ? 1 : 0) : Math.max(0, 1 - (p - 0.4) / 0.2)
    const strike = p < 0.35 ? 0 : Math.sin(clamp((p - 0.35) / 0.65, 0, 1) * Math.PI)
    const both = (x: number) => {
      rig.armL.rotation.x = x
      rig.armR.rotation.x = x
    }
    switch (form) {
      case 'astronaut': // düz yumruk: geri çek, gövdeyi çevirip vur
        rig.armR.rotation.x = 0.8 * wind - 1.9 * strike
        rig.armL.rotation.x = 0.5 * strike
        if (hips) {
          hips.rotation.y = -0.35 * wind + 0.45 * strike
          hips.position.z = 0.15 * strike
        }
        break
      case 'colonist': // iki elle tepeden balyoz
        both(-2.8 * wind * (1 - strike) - 0.5 * strike)
        if (hips) hips.rotation.x = -0.15 * wind + 0.35 * strike
        break
      case 'shade': { // atılıp ısırır, pençeyle savurur
        if (hips) {
          hips.rotation.x += -0.15 * wind + 0.32 * strike
          hips.position.z = 0.4 * strike
        }
        rig.head.rotation.x = -0.45 * wind + 0.35 * strike
        const jaw = rig.head.getObjectByName('jaw')
        if (jaw) {
          if (jaw.userData.y0 === undefined) jaw.userData.y0 = jaw.position.y
          jaw.position.y = (jaw.userData.y0 as number) - 0.16 * wind * (1 - strike)
        }
        both(-1.4 * strike)
        rig.armL.rotation.z = 0.5 * strike
        rig.armR.rotation.z = -0.5 * strike
        break
      }
      case 'bighead': // kafa atar
        if (hips) {
          hips.rotation.x = -0.18 * wind + 0.3 * strike
          hips.position.z = 0.25 * strike
        }
        rig.head.rotation.x = -0.25 * wind + 0.45 * strike
        both(0.6 * strike)
        break
      case 'crystal': // dönerek keser
        if (hips) hips.rotation.y = p * Math.PI * 2
        rig.armL.rotation.z = 1.3 * Math.max(wind, strike)
        rig.armR.rotation.z = -1.3 * Math.max(wind, strike)
        break
      case 'belly': // göbekle iter
        if (hips) {
          hips.position.z = -0.15 * wind + 0.5 * strike
          hips.scale.set(1 + 0.18 * strike, 1 - 0.14 * strike + 0.06 * wind, 1 + 0.2 * strike)
          hips.rotation.x = -0.25 * wind + 0.1 * strike
        }
        both(0.5 * wind)
        break
      case 'sprout': // sarmaşık kırbaç: kol uzar ve yandan çarpar
        rig.armR.rotation.z = -1.5 * wind + 1.4 * strike
        rig.armR.rotation.x = -1.3 * strike
        rig.armR.scale.set(1, 1 + 1.1 * strike, 1)
        if (hips) hips.rotation.y = 0.3 * wind - 0.3 * strike
        break
      case 'golem': // iki yumrukla yeri döver
        both(-3.0 * wind * (1 - strike) - 0.4 * strike)
        if (hips) {
          hips.position.y += 0.22 * wind * (1 - strike)
          hips.rotation.x = 0.45 * strike
          hips.scale.set(1 + 0.12 * strike, 1 - 0.12 * strike, 1 + 0.12 * strike)
        }
        break
      case 'cherub': { // Tombiş: kocaman kafayla tos vurur, iki minik elle şaplak atar, havada zıplar
        if (hips) {
          hips.position.z = -0.12 * wind + 0.45 * strike
          hips.position.y += 0.3 * Math.sin(Math.min(1, p * 1.4) * Math.PI)
          hips.rotation.x = -0.3 * wind + 0.5 * strike
          hips.scale.set(1 + 0.12 * strike, 1 - 0.1 * strike + 0.08 * wind, 1 + 0.12 * strike)
        }
        rig.head.rotation.x = -0.4 * wind + 0.6 * strike
        rig.armL.rotation.x = -2.2 * wind * (1 - strike) - 0.6 * strike
        rig.armR.rotation.x = -2.2 * wind * (1 - strike) - 0.6 * strike
        rig.armL.rotation.z = 0.6 * wind
        rig.armR.rotation.z = -0.6 * wind
        break
      }
      case 'regal': // asasını kaldırıp büyü yapar, süzülür
        rig.armR.rotation.x = -2.6 * Math.max(wind, strike)
        rig.armL.rotation.x = -0.8 * strike
        rig.head.rotation.x = -0.25 * wind
        if (hips) hips.position.y += 0.25 * Math.max(wind, strike)
        break
      case 'yeti': // kükreyip iki kolla ezer
        both(-2.5 * wind * (1 - strike) - 1.1 * strike)
        rig.head.rotation.x = -0.5 * wind + 0.2 * strike
        if (hips) hips.rotation.x = -0.2 * wind + 0.4 * strike
        break
      case 'wild': // sıçrayıp pençeler
        if (hips) {
          hips.position.z = 0.55 * strike
          hips.position.y += 0.35 * Math.sin(strike * Math.PI * 0.5) * (1 - p)
          hips.rotation.x = -0.3 * wind + 0.4 * strike
        }
        both(-1.5 * strike - 0.4 * wind)
        break
      default:
        rig.armR.rotation.x = -1.6 * Math.sin(p * Math.PI)
    }
  }

  /** Saldırı başında ırka özgü ses (bkz. audio.attackFx). */
  private attackSound(rig: Rig, at: Vector3, scale = 1) {
    const form = (rig.root.userData.form as string | undefined) ?? 'wild'
    // Garibanlar her vuruşta domuz gibi homurdanır.
    if (form === 'gariban') {
      this.audio.oink(this.earGain(at) * scale, 'attack')
      return
    }
    // Jüpiter'in Altın Anahtarları: küçükler "keys keys", Büyük Anahtar bağırır (yalnız Jüpiter'de yaşarlar).
    if (form === 'goldKey') {
      this.audio.sample('anahtar-keys', clamp(this.earGain(at) * scale * 1.3, 0, 1.3), 0.9)
      return
    }
    if (form === 'goldKeyBoss') {
      this.audio.sample('anahtar-bagirma', clamp(this.earGain(at) * scale * 1.4, 0, 1.4), 3)
      return
    }
    this.audio.attackFx(form, this.earGain(at) * scale, Boolean(rig.root.userData.minion))
  }



  /* ---------- Fotoğraf modu ---------- */

  openPhoto() {
    if (this.photo || (this.mode !== 'map' && this.mode !== 'combat')) return
    this.photo = true
    document.body.classList.add('photo')
    must<HTMLElement>('photo-ui').classList.remove('hidden')
    this.photoDist = this.layer === 'foot' ? 9 : 18
    this.photoYaw = 0
    this.photoPitch = 0.25
    if (document.pointerLockElement) document.exitPointerLock()
    this.bindPhotoInput()
    this.questEvent('photo')
  }

  closePhoto() {
    if (!this.photo) return
    this.photo = false
    document.body.classList.remove('photo')
    must<HTMLElement>('photo-ui').classList.add('hidden')
    this.renderer.domElement.style.filter = ''
    this.snapCamera = true
  }

  private photoBound = false

  /** Fotoğraf modunda sürükleme (döndür), tekerlek ve iki parmak (yakınlaş). */
  private bindPhotoInput() {
    if (this.photoBound) return
    this.photoBound = true
    const el = this.renderer.domElement
    const pts = new Map<number, { x: number; y: number }>()
    let pinch = 0
    el.addEventListener('pointerdown', (e) => {
      if (!this.photo) return
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY })
    })
    window.addEventListener('pointermove', (e) => {
      if (!this.photo || !pts.has(e.pointerId)) return
      const p = pts.get(e.pointerId) as { x: number; y: number }
      if (pts.size === 1) {
        this.photoYaw -= (e.clientX - p.x) * 0.008
        this.photoPitch = clamp(this.photoPitch + (e.clientY - p.y) * 0.006, -1.2, 1.4)
      }
      p.x = e.clientX
      p.y = e.clientY
      if (pts.size === 2) {
        const [a, b] = [...pts.values()]
        const d = Math.hypot(a.x - b.x, a.y - b.y)
        if (pinch) this.photoDist = clamp(this.photoDist * (pinch / d), 3, 120)
        pinch = d
      }
    })
    const up = (e: PointerEvent) => {
      pts.delete(e.pointerId)
      if (pts.size < 2) pinch = 0
    }
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
    el.addEventListener(
      'wheel',
      (e) => {
        if (!this.photo) return
        e.preventDefault()
        this.photoDist = clamp(this.photoDist * (1 + Math.sign(e.deltaY) * 0.1), 3, 120)
      },
      { passive: false },
    )
  }

  private photoCamera() {
    const target = this.pos
    const up = vA
    if (this.layer === 'foot' && this.footPlanet) up.copy(this.pos).sub(this.footPlanet.pos).normalize()
    else shipUp(this.quat, up)
    const fwd = vB
    if (this.layer === 'foot') fwd.copy(this.footView)
    else shipForward(this.quat, fwd)
    fwd.addScaledVector(up, -fwd.dot(up)).normalize()
    vC.copy(fwd).multiplyScalar(-1).applyAxisAngle(up, this.photoYaw)
    vD.crossVectors(up, vC).normalize()
    vC.applyAxisAngle(vD, -this.photoPitch)
    this.camera.position.copy(target).addScaledVector(vC, this.photoDist)
    this.camera.up.copy(up)
    this.camera.lookAt(target)
  }

  private static FILTERS = [
    { name: 'Normal', css: '' },
    { name: 'Sinematik', css: 'contrast(1.15) saturate(1.25) sepia(0.12)' },
    { name: 'Neon', css: 'saturate(1.9) contrast(1.1) brightness(1.05)' },
    { name: 'Siyah-beyaz', css: 'grayscale(1) contrast(1.25)' },
  ]

  cyclePhotoFilter() {
    this.photoFilter = (this.photoFilter + 1) % Game.FILTERS.length
    const f = Game.FILTERS[this.photoFilter]
    this.renderer.domElement.style.filter = f.css
    this.domSet('photo-filter', `Filtre: ${f.name}`)
  }

  /** O anki kareyi (filtreyle) PNG olarak indir. */
  savePhoto() {
    this.composer.render()
    const src = this.renderer.domElement
    const out = document.createElement('canvas')
    out.width = src.width
    out.height = src.height
    const g = out.getContext('2d')
    if (!g) return
    g.filter = Game.FILTERS[this.photoFilter].css || 'none'
    g.drawImage(src, 0, 0)
    g.filter = 'none'
    g.font = `${Math.round(out.height * 0.022)}px sans-serif`
    g.fillStyle = 'rgba(255,255,255,0.55)'
    g.textAlign = 'right'
    g.fillText('Sessiz Yörünge', out.width - 16, out.height - 16)
    const a = document.createElement('a')
    a.download = `sessiz-yorunge-${Date.now()}.png`
    a.href = out.toDataURL('image/png')
    a.click()
    this.toast('Fotoğraf kaydedildi.')
    this.audio.ui()
  }

  /* ---------- Diplomasi ve karşılaşmalar ---------- */

  relOf(id: OriginId): Relation {
    let r = this.rel[id]
    if (!r) {
      r = newRelation()
      this.rel[id] = r
    }
    return r
  }

  /** Filonun ırkı: bu sistem bir ırkın eviyse o ırk, değilse komşu sistemlerden biri. */
  private fleetFaction(): OriginId {
    // Bu sistemde kolonisi olan türler (kolonisi çok olan daha sık) gemi kaldırır.
    const here: OriginId[] = []
    for (const c of Object.values(this.colonies)) if (c && c.universe === this.universeId && !this.mine(c)) here.push(c.owner)
    if (here.length) return here[Math.floor(Math.random() * here.length)]
    const owner = ORIGINS.find((o) => homeSystem(o.id) === this.universeId)?.id
    if (owner && owner !== this.originId) return owner
    const links = UNIVERSES[this.universeId].holes.filter((h) => h.kind === 'worm' && h.to).map((h) => h.to as UniId)
    const near = ORIGINS.filter((o) => o.id !== this.originId && links.includes(homeSystem(o.id))).map((o) => o.id)
    const pool = near.length ? near : ORIGINS.filter((o) => o.id !== this.originId).map((o) => o.id)
    return pool[Math.floor(Math.random() * pool.length)]
  }

  /** Irk gücü: genç 1, gelişmiş 1,35, kadim 1,8 (savunmacıların sayısı ve gücü, ana üs seviyesi). */
  tierMul(o: OriginId) {
    const t = WAR[o].tier
    return t === 'kadim' ? 1.8 : t === 'gelişmiş' ? 1.35 : 1
  }

  /** Oyuncu gücü / filo gücü: gövde + silah + gemi parçaları kabaca. */
  private powerRatio(fleet: Fleet) {
    const mine = (this.hullMax + this.shieldMax) * (1 + 0.15 * (this.up.weapon - 1))
    const theirs = 90 * fleet.count * (1 + fleet.threat * 0.5)
    return mine / Math.max(1, theirs)
  }

  /** Aynı ırkla 3 dakika içinde konuşulduysa ya da savaştaysanız diyalog yeniden açılmaz: doğrudan çatışma. */
  private talkedRecently(fac: OriginId) {
    const r = this.relOf(fac)
    // İlk karşılaşma her zaman konuşma; savaştaysanız hiç konuşulmaz (diplomasi panelinden ateşkes teklif edilir).
    if (!r.known) return false
    if (stance(r) === 'savaş') return true
    const t = this.lastTalk[fac]
    return t !== undefined && this.clockT - t < 600
  }

  lastTalk: Partial<Record<OriginId, number>> = {}
  encSel = 0

  private openEncounter(fleet: Fleet) {
    const fac = fleet.faction as OriginId
    this.lastTalk[fac] = this.clockT
    // Fare imleci serbest kalsın: seçim için Esc'ye basmak gerekmesin.
    this.input.exitLock()
    this.encSel = 0
    const r = this.relOf(fac)
    // Katalog: bu ırkla ilk yüz yüze karşılaşma (taramayla adını öğrenmiş olsan da kart bir kez açılır).
    const first = !this.raceSeen.has(fac)
    this.raceSeen.add(fac)
    r.known = true
    this.encounter = { fleet, faction: fac }
    fleet.talked = true
    const p = PERSONA[fac]
    this.domSet('enc-race', `${factionName(fac)} · ${fleet.count} gemi`)
    // Irkın görüntüsü her konuşmada (yalnız ilk karşılaşmada değil).
    this.racePreview(fac)
    {
      // İlk karşılaşma: ırk tanıtım kartı (gelişmişlik, gemiler, savaş biçimi, caydırıcı yetenek).
      const w = WAR[fac]
      const box = must<HTMLElement>('enc-intro')
      box.classList.toggle('hidden', !first)
      if (first) {
        const hex = `#${w.color.toString(16).padStart(6, '0')}`
        box.innerHTML = `<b>Katalog · İlk karşılaşma · ${factionName(fac)}</b><span class="tier ${w.tier}">${w.tier}</span>
          <div>${RACE_STORY[fac].who}</div>
          <div><span class="swatch" style="background:${hex}"></span>Gemiler: ${w.fleet}</div>
          <div>Savaş biçimi: ${w.tactic}</div>
          ${w.deterrent ? `<div class="warn">⚠ ${w.deterrent}</div>` : '<div class="fine">Caydırıcı özel silahları yok.</div>'}`
      }
    }
    this.domSet('enc-leader', p.leader)
    this.domSet('enc-line', r.rel >= 10 ? p.warm : r.rel <= -30 ? p.angry : p.greet)
    this.domSet('enc-stance', `${stance(r)} · ilişki ${Math.round(r.rel)}`)
    const ratio = this.powerRatio(fleet)
    this.domSet('enc-power', ratio > 1.3 ? 'Senden zayıflar' : ratio < 0.75 ? 'Senden güçlüler' : 'Güçleriniz denk')
    const pay = 12 * fleet.count
    const set = (id: string, label: string, ok = true) => {
      const b = must<HTMLButtonElement>(id)
      b.textContent = label
      b.disabled = !ok
    }
    set('enc-peace', 'Barış teklif et')
    set('enc-pay', `Haraç öde (${pay} enerji değeri)`)
    set('enc-demand', ratio > 1.15 ? 'Haraç iste' : 'Haraç iste (riskli)')
    set('enc-trade', 'Ticaret yap', r.rel >= 0)
    set('enc-attack', 'Saldır')
    set('enc-flee', 'Geri çekil')
    must<HTMLElement>('enc-trade-box').classList.add('hidden')
    must<HTMLElement>('enc-choices').classList.remove('hidden')
    must<HTMLElement>('enc-after').classList.add('hidden')
    must<HTMLElement>('encounter').classList.remove('hidden')
    this.paintEncSel()
    if (first) this.feed('✦', `Yeni tür: ${factionName(fac)}`, 'info')
    this.questEvent('meet')
    this.audio.warning()
  }

  encounterChoose(choice: Choice) {
    const enc = this.encounter
    if (!enc) return
    const p = PERSONA[enc.faction]
    const r = this.relOf(enc.faction)
    if (choice === 'trade') {
      this.renderTrade()
      must<HTMLElement>('enc-trade-box').classList.remove('hidden')
      must<HTMLElement>('enc-choices').classList.add('hidden')
      return
    }
    if (choice === 'pay') {
      // Haraç enerjiyle, yetmezse madenle (4) ve kristalle (9) ödenir.
      const price = 12 * enc.fleet.count
      if (this.energy + this.ore * 4 + this.crystal * 9 < price) {
        this.domSet('enc-line', `Bu kadar kaynağın yok: ${price} enerji değeri gerekir (maden 4, kristal 9 sayılır).`)
        this.audio.ui()
        return
      }
    }
    const out = resolve(choice, p, r, this.powerRatio(enc.fleet), enc.fleet.count, Math.random())
    bump(r, out.rel)
    if (out.cost?.energy) {
      let due = out.cost.energy
      const e = Math.min(this.energy, due)
      this.energy -= e
      due -= e
      const o = Math.min(this.ore, Math.ceil(due / 4))
      this.ore -= o
      due -= o * 4
      if (due > 0) this.crystal = Math.max(0, this.crystal - Math.ceil(due / 9))
    }
    if (out.gain) this.addRes(out.gain)
    this.domSet('enc-line', out.line)
    this.domSet('enc-stance', `${stance(r)} · ilişki ${Math.round(r.rel)}`)
    const fleet = enc.fleet
    let next = ''
    if (out.fight) {
      next = 'Çatışma başlıyor!'
      this.encounterAfter = () => this.beginCombat(fleet)
    } else if (out.leave) {
      fleet.state = 'leave'
      next = out.gain ? `Kazandın: ${this.resText(out.gain)}` : 'Filo yoluna devam ediyor.'
      this.encounterAfter = null
    } else if (out.escape) {
      fleet.state = 'search'
      fleet.lastKnown.copy(this.pos).add(new Vector3(60, 0, 60))
      this.vis = Math.max(0, this.vis - 30)
      this.cloakT = Math.max(this.cloakT, 3)
      this.silent = true
      next = 'Geri çekildin. Sessiz süzülmeye geçtin; izini kaybettirmeye çalış.'
      this.encounterAfter = null
    }
    this.domSet('enc-next', next)
    must<HTMLElement>('enc-choices').classList.add('hidden')
    must<HTMLElement>('enc-after').classList.remove('hidden')
    this.questEvent('diplo')
  }

  encounterAfter: (() => void) | null = null

  /** Diyalog klavyeyle: 1–6 doğrudan seçer, oklar gezer, Enter/Boşluk onaylar. */
  private encounterKeys() {
    const after = !document.getElementById('enc-after')?.classList.contains('hidden')
    const trade = !document.getElementById('enc-trade-box')?.classList.contains('hidden')
    const i = this.input
    const ok = i.pressed('Enter') || i.pressed('Space') || i.pressed('NumpadEnter')
    if (after) {
      if (ok || i.pressed('Escape')) this.closeEncounter()
      return
    }
    if (trade) {
      if (ok || i.pressed('Escape')) must<HTMLButtonElement>('enc-trade-done').click()
      return
    }
    const ids = ['enc-peace', 'enc-trade', 'enc-pay', 'enc-demand', 'enc-attack', 'enc-flee']
    for (let k = 0; k < 6; k++) {
      if (i.pressed(`Digit${k + 1}`) || i.pressed(`Numpad${k + 1}`)) {
        const b = must<HTMLButtonElement>(ids[k])
        if (!b.disabled) b.click()
        return
      }
    }
    let sel = this.encSel
    if (i.pressed('ArrowRight') || i.pressed('KeyD')) sel = sel % 2 === 0 ? sel + 1 : sel
    if (i.pressed('ArrowLeft') || i.pressed('KeyA')) sel = sel % 2 === 1 ? sel - 1 : sel
    if (i.pressed('ArrowDown') || i.pressed('KeyS')) sel = Math.min(5, sel + 2)
    if (i.pressed('ArrowUp') || i.pressed('KeyW')) sel = Math.max(0, sel - 2)
    if (sel !== this.encSel) {
      this.encSel = sel
      this.paintEncSel()
    }
    if (ok) {
      const b = must<HTMLButtonElement>(ids[this.encSel])
      if (!b.disabled) b.click()
    }
  }

  private paintEncSel() {
    const ids = ['enc-peace', 'enc-trade', 'enc-pay', 'enc-demand', 'enc-attack', 'enc-flee']
    ids.forEach((id, k) => {
      const b = must<HTMLButtonElement>(id)
      b.classList.toggle('kbd', k === this.encSel)
      const label = b.textContent?.replace(/^\d · /, '') ?? ''
      b.textContent = `${k + 1} · ${label}`
    })
  }

  closeEncounter() {
    this.racePreview(null)
    must<HTMLElement>('encounter').classList.add('hidden')
    if (!this.touchy()) this.input.requestLock()
    const after = this.encounterAfter
    this.encounter = null
    this.encounterAfter = null
    after?.()
  }

  private renderTrade() {
    const enc = this.encounter
    const fac = enc?.faction
    if (!fac) return
    const p = PERSONA[fac]
    const r = this.relOf(fac)
    const box = must<HTMLElement>('enc-trade-rows')
    box.innerHTML = ''
    const row = (label: string, ok: boolean, fn: () => void) => {
      const b = document.createElement('button')
      b.type = 'button'
      b.textContent = label
      b.disabled = !ok
      b.addEventListener('click', () => {
        fn()
        bump(r, 1)
        this.renderTrade()
      })
      box.append(b)
    }
    const ore = price(p, r, 'ore')
    const cry = price(p, r, 'crystal')
    row(`5 maden al (${ore * 5} enerji)`, this.energy >= ore * 5, () => {
      this.energy -= ore * 5
      this.ore += 5
    })
    row(`2 kristal al (${cry * 2} enerji)`, this.energy >= cry * 2, () => {
      this.energy -= cry * 2
      this.crystal += 2
    })
    row(`5 maden sat (+${Math.round(ore * 5 * 0.7)} enerji)`, this.ore >= 5, () => {
      this.ore -= 5
      this.energy += Math.round(ore * 5 * 0.7)
    })
    row(`2 kristal sat (+${Math.round(cry * 2 * 0.7)} enerji)`, this.crystal >= 2, () => {
      this.crystal -= 2
      this.energy += Math.round(cry * 2 * 0.7)
    })
    this.domSet('enc-wallet', `Sende: ${Math.floor(this.energy)} enerji · ${this.ore} maden · ${this.crystal} kristal`)
  }

  addRes(g: { energy?: number; ore?: number; crystal?: number }) {
    if (g.energy) this.energy += g.energy
    if (g.ore) this.ore += g.ore
    if (g.crystal) this.crystal += g.crystal
  }

  private resText(g: { energy?: number; ore?: number; crystal?: number }) {
    return [g.energy ? `${g.energy} enerji` : '', g.ore ? `${g.ore} maden` : '', g.crystal ? `${g.crystal} kristal` : ''].filter(Boolean).join(' · ')
  }

  diploT = 0

  /** Ticaret ve ittifak gelirleri, soğuma süreleri (dakikada bir). */
  private tickDiplo(dt: number) {
    for (const r of Object.values(this.rel)) if (r) r.cool = Math.max(0, r.cool - dt)
    this.diploT += dt
    if (this.diploT < 60) return
    this.diploT = 0
    for (const [id, r] of Object.entries(this.rel) as [OriginId, Relation][]) {
      if (r?.vassal) {
        // Sömürge haracı; ilişki yavaşça düşer, çok düşerse ayaklanma.
        const g = { energy: 15, ore: 3 }
        this.addRes(g)
        bump(r, -2)
        this.feed('♛', `${factionName(id)} haracı: +${this.resText(g)}`, 'good')
        if (r.rel < -15 && Math.random() < 0.3) {
          r.vassal = false
          bump(r, -30)
          this.feed('⚠', `${factionName(id)} ayaklandı! Artık sömürgen değil.`, 'bad')
          this.toast(`⚠ ${factionName(id)} ayaklandı ve bağımsızlığını ilan etti.`)
        }
        continue
      }
      if (!r?.trade) continue
      const p = PERSONA[id]
      const g = p.sells === 'ore' ? { ore: 4 } : p.sells === 'crystal' ? { crystal: 1 } : { energy: 12 }
      this.addRes(g)
      this.feed('⇄', `${factionName(id)} ticareti: +${this.resText(g)}`, 'good')
    }
  }

  openDiplo() {
    if (this.mode !== 'map' && this.mode !== 'combat') return
    if (!this.darkForestOn && !this.tutorialAt('gate')) {
      this.toast('Diplomasi karanlık orman başlayınca açılır: önce kendi sistemini kur.')
      return
    }
    this.input.exitLock()
    this.renderDiplo()
    must<HTMLElement>('diplo').classList.remove('hidden')
  }

  /** Diplomasi ekranının başı: senden yanıt bekleyenler (çağrı, asker isteği, pay, tazminat) ve galaksideki
   *  ittifaklar, savaşlar, anlaşmalar (tanıdığın ırklar). */
  private renderAllyBoard(list: HTMLElement) {
    const me = this.originId
    const box = document.createElement('div')
    box.className = 'ally-board'
    const h = (t: string) => {
      const e = document.createElement('h3')
      e.textContent = t
      box.append(e)
    }
    const line = (t: string, cls = '') => {
      const p = document.createElement('p')
      p.className = `fine ${cls}`
      p.textContent = t
      box.append(p)
      return p
    }
    const btn = (row: HTMLElement, label: string, fn: () => void, primary = false) => {
      const b = document.createElement('button')
      b.type = 'button'
      b.textContent = label
      if (primary) b.className = 'primary'
      b.addEventListener('click', () => {
        fn()
        this.renderDiplo()
        this.questEvent('diplo')
      })
      row.append(b)
      return b
    }
    const waits = [...this.warCalls.filter((c) => c.to === me), ...this.contracts.filter((k) => this.waitingOnPlayer(k))]
    if (waits.length) {
      h('Senden yanıt bekleyenler')
      for (const c of this.warCalls.filter((x) => x.to === me)) {
        const p = line(`📯 ${factionName(c.from)} seni ${factionTo(c.foe)} karşı savaşa çağırıyor · ${Math.ceil(c.t)} sn · güçler: siz ${Math.round(this.partyPower(me) + this.partyPower(c.from))} – onlar ${Math.round(this.partyPower(c.foe))}`, 'wait')
        const row = document.createElement('div')
        row.className = 'diplo-acts'
        btn(row, 'Katıl (ortak savaş)', () => this.answerCall(c.id, true), true)
        btn(row, 'Reddet (ilişki düşer)', () => this.answerCall(c.id, false))
        p.after(row)
      }
      for (const k of this.contracts.filter((x) => this.waitingOnPlayer(x))) {
        const row = document.createElement('div')
        row.className = 'diplo-acts'
        if (k.state === 'ask') {
          line(`🛡 ${factionName(k.borrower)} senden ${k.troops} asker istiyor${k.foe ? ` (${factionTo(k.foe)} karşı)` : ''}: ${k.need} fetihte 1 gezegen senin · verebileceğin ${this.freeTroops(me)} · ${Math.ceil(k.t)} sn`, 'wait')
          btn(row, `${k.troops} asker ver`, () => this.answerLoan(k.id, 'accept'), true)
          btn(row, 'Reddet', () => this.answerLoan(k.id, 'refuse'))
        } else if (k.state === 'offer') {
          line(`🛡 ${factionName(k.lender)} karşı teklif: ${k.troops} asker, ${k.counter} fetihte 1 gezegen onların ("${k.note ?? ''}") · ${Math.ceil(k.t)} sn`, 'wait')
          btn(row, 'Kabul et', () => this.answerLoan(k.id, 'accept'), true)
          btn(row, 'Vazgeç', () => this.answerLoan(k.id, 'refuse'))
        } else if (k.state === 'due') {
          line(`🤝 ${factionName(k.lender)} payını istiyor: ${k.need} fetih tamam, bir gezegen onların · ${Math.ceil(k.t)} sn`, 'wait')
          const held = k.won.filter((pid) => this.colonies[pid] && this.mine(this.colonies[pid]))
          const opts = held.length ? held : k.won.slice(-1)
          for (const pid of opts) btn(row, `Ver: ${this.defInfo(pid)?.def.name ?? pid}`, () => this.answerLoan(k.id, 'give', pid), true)
          btn(row, 'Reddet (anlaşma bozulur)', () => this.answerLoan(k.id, 'refuse'))
        } else if (k.state === 'failed') {
          const cost = compensation(k.troops)
          line(`✖ ${factionName(k.lender)} ile anlaşma başarısız (${k.note ?? ''}): tazminat ${cost.energy} enerji, ${cost.ore} maden · ${Math.ceil(k.t)} sn`, 'wait')
          btn(row, 'Tazminatı öde', () => this.answerLoan(k.id, 'pay'), true)
          btn(row, 'Reddet', () => this.answerLoan(k.id, 'refuse'))
        }
        box.append(row)
      }
    }
    // Senin anlaşmaların (yolda, sürüyor).
    const mineK = this.contracts.filter((k) => (k.borrower === me || k.lender === me) && ['ask', 'travel', 'active'].includes(k.state) && !this.waitingOnPlayer(k))
    if (mineK.length) {
      h('Anlaşmaların')
      for (const k of mineK) line(this.contractText(k))
    }
    const myCalls = this.warCalls.filter((c) => c.from === me)
    for (const c of myCalls) line(`📯 ${factionName(c.to)} çağrını düşünüyor (${factionName(c.foe)})…`)
    // Galaksi: tanıdığın ırklar arası ittifaklar, savaşlar ve anlaşmalar.
    const known = ORIGINS.filter((o) => o.id !== me && this.knownRace(o.id) && !this.extinct.has(o.id)).map((o) => o.id)
    const pacts: string[] = []
    const wars: string[] = []
    for (let i = 0; i < known.length; i++)
      for (let j = i + 1; j < known.length; j++) {
        const a = known[i]
        const b = known[j]
        const rv = Math.round(this.relBetween(a, b))
        if (this.pacted(a, b)) pacts.push(`${factionName(a)} 🤝 ${factionName(b)} (${rv})`)
        else if (this.atWarBots(a, b)) wars.push(`${factionName(a)} ⚔ ${factionName(b)} (${rv})`)
      }
    const deals = this.contracts.filter((k) => k.lender !== me && k.borrower !== me && this.knownRace(k.lender) && this.knownRace(k.borrower) && ['travel', 'active', 'due'].includes(k.state)).map((k) => this.contractText(k))
    if (pacts.length || wars.length || deals.length) {
      h('Galakside')
      if (pacts.length) line(`İttifaklar: ${pacts.join(' · ')}`)
      if (wars.length) line(`Savaşlar: ${wars.join(' · ')}`)
      for (const d of deals) line(d)
      const recent = this.diploLog.slice(-4)
      if (recent.length) line(`Son: ${recent.join(' · ')}`)
    }
    // Son kararlar: neyi yaptın, ne oldu, neden (şans ve ilişki değişimi).
    const jr = this.diploJournal.slice(-8).reverse()
    if (jr.length) {
      h('Son kararlar')
      for (const j of jr) line(j)
    }
    const help = document.createElement('details')
    help.className = 'diplo-help'
    const sum = document.createElement('summary')
    sum.textContent = 'Nasıl çalışır?'
    help.append(sum)
    for (const t of DIPLO_HELP) {
      const p = document.createElement('p')
      p.className = 'fine'
      p.textContent = t
      help.append(p)
    }
    box.append(help)
    list.append(box)
  }
  contractText(k: Contract) {
    const nm = (p: OriginId) => (p === this.originId ? 'sen' : factionName(p))
    const left = Math.max(0, Math.ceil((k.deadline - this.allyClock) / 60))
    const st =
      k.state === 'ask'
        ? 'karar bekleniyor'
        : k.state === 'offer'
          ? `karşı teklif: ${k.counter} fetihte 1`
          : k.state === 'travel'
            ? 'askerler yolda'
            : k.state === 'active'
              ? `fetih ${k.won.length}/${k.need} · ${left} dk kaldı`
              : k.state === 'due'
                ? 'pay isteniyor'
                : k.state === 'done'
                  ? `tamam (pay: ${this.defInfo(k.owed ?? '')?.def.name ?? '—'})`
                  : k.state === 'failed'
                    ? `başarısız (${k.note ?? ''})`
                    : k.state === 'lost'
                      ? `düştü (${k.note ?? ''})`
                      : `reddedildi (${k.note ?? ''})`
    return `🛡 ${nm(k.lender)} → ${nm(k.borrower)}: ${k.troops} asker, ${k.need} fetihte 1 gezegen · ${st}`
  }
  /** Irk kartına ittifak eklentileri: ortak düşmanlar, anlaşmalar, asker iste / müttefik çağır / ittifaktan ayrıl. */
  /** İlişki durumuna göre neler yapabilirsin (diplomasi kartı ve katalog). full: bütün basamaklar (katalog). */
  stanceGuide(f: OriginId, full = false): string[] {
    const r = this.relOf(f)
    const now = stance(r)
    const n = factionName(f)
    const ladder: { st: Stance; head: string; can: string }[] = [
      { st: 'savaş', head: 'Savaş (ilişki −30 ve altı)', can: `Gemileri seni görünce konuşmadan saldırır; yaklaşınca taretleri ateş eder; gezegenlerine inersen savunmacıları üstüne gelir. Üslerini ele geçirebilir ya da yıkabilirsin. Müttefiklerini çağırırlar; sen de çağırabilirsin. Ateşkes teklif edebilirsin.` },
      { st: 'gergin', head: 'Gergin (−30…10)', can: `Henüz savaş yok ama dost da değilsiniz: devriyeleri yanına gelince seni durdurur (önce konuşma), taretleri ateş eder, indiğinde savunmacıları saldırır. Onarım yok. Hediye vererek ilişkiyi düzeltebilirsin.` },
      { st: 'barış', head: 'Barış (10 ve üstü)', can: `Gemileri seni avlamaz, taretleri ateş etmez. Üslerine inip gemini onarabilir, ekibini toparlayabilirsin (90 sn arayla); orada üs kuramazsın. Üslerini vurursan barış bozulur: savaş başlar, savunmacılar ve yardım filosu gelir. İlişki 25'e çıkınca ticaret.` },
      { st: 'ticaret', head: 'Ticaret (ilişki 25+, anlaşma)', can: `Barışın bütün hakları + dakikada bir kaynak gelir. İlişki 55'e çıkınca ittifak önerebilirsin; 25'in altına düşerse ticaret biter.` },
      { st: 'müttefik', head: 'Müttefik (ticaret + ilişki 55+)', can: `Ticaretin bütün hakları + savaşa çağırabilirsin (onlar da seni çağırır), asker isteyebilirsin (fetih payı şartlı), kaynak isteyebilirsin (2 dk arayla), taretleri senin askerlerine ateş etmez. Çağrılarını reddedersen ya da sözünü tutmazsan ittifak bozulabilir.` },
      { st: 'sömürge', head: 'Sömürge', can: `Her dakika haraç öder. İlişki −20'nin altına düşerse ayaklanır. Bağımsızlık verirsen ilişki +30.` },
    ]
    if (!full) {
      const cur = ladder.find((x) => x.st === now)
      const next = now === 'savaş' ? 'Ateşkes ya da hediyelerle gergine, sonra barışa çıkabilirsin.' : now === 'gergin' ? `İlişki 10'a çıkınca barış: üslerine inip onarılabilirsin.` : now === 'barış' ? `İlişki 25'te ticaret anlaşması imzalanabilir.` : now === 'ticaret' ? `İlişki 55'te ittifak önerebilirsin.` : ''
      return [`Şu an ${n} ile neler yapabilirsin — ${cur?.head ?? now}: ${cur?.can ?? ''}${next ? ` Sonraki adım: ${next}` : ''}`]
    }
    return ['Diplomasi durumları (▶ şu anki):', ...ladder.map((x) => `${x.st === now ? '▶' : '·'} ${x.head}: ${x.can}`)]
  }

  /** Müttefikten kaynak iste: ilişki, güven ve açgözlülüğe göre verir ya da reddeder (2 dk arayla). */
  askResources(f: OriginId, roll = Math.random()) {
    const r = this.relOf(f)
    if (!r.ally) return { ok: false, why: 'Yalnız müttefikten kaynak istenebilir.' }
    const last = this.resCd.get(f) ?? -1e9
    if (this.allyClock - last < 120) return { ok: false, why: `Az önce istedin (${Math.ceil(120 - (this.allyClock - last))} sn sonra).` }
    this.resCd.set(f, this.allyClock)
    const p = PERSONA[f]
    const bases = Object.values(this.colonies).filter((c) => c && c.owner === f).length
    const chance = clamp(0.4 + (r.rel - 55) / 90 + (r.trust - 50) / 200 - p.greed * 0.3 + Math.min(0.2, bases * 0.04), 0.1, 0.95)
    if (roll < chance) {
      const g = { energy: 25 + bases * 6, ore: 4 + bases, crystal: p.sells === 'crystal' ? 3 : 1 }
      if (p.sells === 'energy') g.energy += 20
      if (p.sells === 'ore') g.ore += 6
      this.addRes(g)
      bump(r, -2)
      this.raceLog(f, `sana kaynak yolladı (${this.resText(g)})`)
      this.dlog(`Kaynak iste → ${factionName(f)}: VERDİ (şans %${Math.round(chance * 100)}) · +${this.resText(g)} · ilişki −2`)
      this.toast(`${factionName(f)} kaynak yolladı: +${this.resText(g)}. (İlişki −2: sık isteme.)`)
      return { ok: true, why: '' }
    }
    bump(r, -4)
    const why = p.greed > 0.55 ? 'açgözlüler, vermek istemediler' : bases < 3 ? 'kendileri de darda' : 'şu an veremeyiz dediler'
    this.dlog(`Kaynak iste → ${factionName(f)}: REDDETTİ — ${why} (şans %${Math.round(chance * 100)}) · ilişki −4`)
    this.toast(`${factionName(f)} kaynak vermedi: ${why}. İlişki −4.`)
    return { ok: false, why }
  }
  resCd = new Map<OriginId, number>()
  talkWas = false
  talkReady = false

  private allyCardExtras(f: OriginId, act: (label: string, ok: boolean, fn: () => void) => void) {
    const me = this.originId
    const r = this.relOf(f)
    const out: HTMLElement[] = []
    const p = (t: string) => {
      const e = document.createElement('p')
      e.className = 'fine ties'
      e.textContent = t
      out.push(e)
    }
    {
      const g = document.createElement('p')
      g.className = `fine can-do s-${stance(r)}`
      g.textContent = this.stanceGuide(f)[0]
      out.push(g)
    }
    const common = ORIGINS.filter((o) => o.id !== f && o.id !== me && this.knownRace(o.id) && this.atWarWith(me, o.id) && this.atWarWith(f, o.id)).map((o) => factionName(o.id))
    if (common.length) p(`Ortak düşmanlarınız: ${common.join(', ')}`)
    const rels = ORIGINS.filter((o) => o.id !== f && o.id !== me && this.knownRace(o.id) && !this.extinct.has(o.id))
      .map((o) => ({ id: o.id, v: Math.round(this.relBetween(f, o.id)) }))
      .filter((x) => Math.abs(x.v) >= 25)
      .sort((a, b) => b.v - a.v)
      .slice(0, 4)
      .map((x) => `${factionName(x.id)} ${x.v > 0 ? '+' : ''}${x.v}`)
    if (rels.length) p(`İlişkileri: ${rels.join(' · ')}`)
    for (const k of this.contracts.filter((k) => (k.lender === f || k.borrower === f) && ['travel', 'active', 'due', 'ask', 'offer'].includes(k.state))) p(this.contractText(k))
    if (r.ally) {
      const foe = this.mainFoe(me)
      const box = document.createElement('div')
      box.className = 'loan-row'
      const sel = (vals: number[], lab: (v: number) => string, def: number) => {
        const s = document.createElement('select')
        for (const v of vals) {
          const o = document.createElement('option')
          o.value = String(v)
          o.textContent = lab(v)
          if (v === def) o.selected = true
          s.append(o)
        }
        return s
      }
      const nT = sel([5, 10, 15, 20], (v) => `${v} asker`, 10)
      const nN = sel([2, 3, 4, 5], (v) => `${v} fetihte 1 gezegen onların`, 3)
      const go = document.createElement('button')
      go.type = 'button'
      go.textContent = 'Asker iste'
      const busy = this.contracts.some((k) => k.borrower === me && k.lender === f && ['ask', 'offer', 'travel', 'active', 'due'].includes(k.state))
      go.disabled = !foe || busy
      go.title = !foe ? 'Önce bir savaşın olmalı' : busy ? 'Bu müttefikle süren bir anlaşman var' : `Ödünç askerler gerçek seferle gelir; ${LOAN_TIME / 60} dk içinde fetihleri tamamla.`
      go.addEventListener('click', () => {
        this.askTroops(f, Number(nT.value), Number(nN.value))
        this.renderDiplo()
      })
      box.append(nT, nN, go)
      const note = document.createElement('p')
      note.className = 'fine'
      note.textContent = foe ? `Verebilecekleri ~${this.freeTroops(f)} asker · ${factionTo(foe)} karşı` : 'Asker istemek için bir savaşın olmalı.'
      out.push(box, note)
      const lastR = this.resCd.get(f) ?? -1e9
      act(this.allyClock - lastR < 120 ? `Kaynak iste (${Math.ceil(120 - (this.allyClock - lastR))} sn)` : 'Kaynak iste', this.allyClock - lastR >= 120, () => this.askResources(f))
      act('İttifaktan ayrıl', true, () => this.leaveAlliance(f))
    }
    if (this.atWarWith(me, f)) {
      const mine = this.alliesOf(me).filter((a) => !this.atWarWith(a, f))
      act(`Müttefiklerimi çağır (${mine.length})`, mine.length > 0 && !this.warCalls.some((c) => c.from === me && c.foe === f), () => {
        const n = this.callAllies(me, f, 'senin çağrın', true)
        this.toast(n ? `${n} müttefikin ${factionTo(f)} karşı çağrıldı; düşünüyorlar…` : 'Çağıracak müttefikin yok.')
      })
    }
    return out
  }

  private renderDiplo() {
    const list = must<HTMLElement>('diplo-list')
    list.innerHTML = ''
    this.renderAllyBoard(list)
    const order = [...ORIGINS].sort((a, b) => Number(this.relOf(b.id).known) - Number(this.relOf(a.id).known))
    for (const o of order) {
      if (o.id === this.originId) continue
      const r = this.relOf(o.id)
      const card = document.createElement('div')
      card.className = `diplo-card ${r.known ? '' : 'unknown'}`
      const head = document.createElement('div')
      head.className = 'diplo-head'
      const name = document.createElement('strong')
      name.textContent = r.known ? factionName(o.id) : '???'
      const st = document.createElement('span')
      st.className = `stance s-${stance(r)}`
      st.textContent = r.known ? stance(r) : 'bilinmiyor'
      head.append(name, st)
      card.append(head)
      if (!r.known) {
        const p = document.createElement('p')
        p.className = 'fine'
        p.textContent = 'Henüz karşılaşmadınız. Filolarıyla karşılaşınca tanışırsınız.'
        card.append(p)
        list.append(card)
        continue
      }
      const leader = document.createElement('p')
      leader.className = 'fine'
      leader.textContent = `${PERSONA[o.id].leader} · ilişki ${Math.round(r.rel)}`
      // Irklar arası ilişkiler: kiminle müttefik, kiminle savaşta (tanıdığın ırklar).
      const pals = ORIGINS.filter((x) => x.id !== o.id && x.id !== this.originId && this.pacted(o.id, x.id) && this.knownRace(x.id)).map((x) => factionName(x.id))
      if (r.ally) pals.unshift('sen')
      const foes = ORIGINS.filter((x) => x.id !== o.id && x.id !== this.originId && this.knownRace(x.id) && this.atWarBots(o.id, x.id)).map((x) => factionName(x.id))
      const ties = document.createElement('p')
      ties.className = 'fine ties'
      ties.textContent = `${CHARACTER[o.id].kind} · 🤝 ${pals.length ? pals.join(', ') : 'müttefiki yok'}${foes.length ? ` · ⚔ ${foes.join(', ')}` : ''}`
      const last = (this.raceHistory[o.id] ?? []).slice(-2)
      if (last.length) ties.textContent += `\n${last.map((x) => `• ${x}`).join('\n')}`
      ties.style.whiteSpace = 'pre-line'
      const bar = document.createElement('div')
      bar.className = 'rel-bar'
      const fill = document.createElement('i')
      fill.style.left = r.rel < 0 ? `${50 + r.rel / 2}%` : '50%'
      fill.style.width = `${Math.abs(r.rel) / 2}%`
      fill.className = r.rel < 0 ? 'neg' : 'pos'
      bar.append(fill)
      const acts = document.createElement('div')
      acts.className = 'diplo-acts'
      const act = (label: string, ok: boolean, fn: () => void) => {
        const b = document.createElement('button')
        b.type = 'button'
        b.textContent = label
        b.disabled = !ok
        b.addEventListener('click', () => {
          fn()
          this.renderDiplo()
          this.questEvent('diplo')
        })
        acts.append(b)
      }
      act('Hediye (30 enerji)', this.energy >= 30 && r.cool <= 0, () => {
        this.energy -= 30
        bump(r, 8)
        r.cool = 30
        r.trust = Math.min(100, r.trust + 4)
        this.dlog(`Hediye → ${factionName(o.id)}: −30 enerji · ilişki +8 (şimdi ${Math.round(r.rel)}), güven +4`)
        this.toast(`${factionName(o.id)}: "${PERSONA[o.id].warm}"`)
      })
      act(r.trade ? 'Ticaret anlaşması var' : 'Ticaret anlaşması', !r.trade && r.rel >= 25, () => {
        r.trade = true
        this.dlog(`Ticaret anlaşması: ${factionName(o.id)} (ilişki ${Math.round(r.rel)} ≥ 25) · dakikada bir kaynak`)
        this.toast(`${factionName(o.id)} ile ticaret anlaşması imzalandı: dakikada bir kaynak gelir.`)
      })
      act(r.ally ? 'Müttefiksiniz' : 'İttifak öner', !r.ally && r.trade && r.rel >= 55, () => {
        r.ally = true
        this.dlog(`İttifak: ${factionName(o.id)} (ticaret var, ilişki ${Math.round(r.rel)} ≥ 55)`)
        this.toast(`${factionName(o.id)} artık müttefikin. Filoları seni avlamaz, üslerine saldırmazlar.`)
      })
      act('Katalog', true, () => {
        this.showStory(`Katalog · ${factionName(o.id)}`, [this.raceCatalog(o.id).replace(/Geçmişi:[\s\S]*$/, ''), ...this.raceStory(o.id, 12)].join('\n'), 'Kapat', o.id)
      })
      {
        // Haraç: ancak onlardan çok üssün varsa şansın olur; gururlu ırk zor öder. Ödese de ödemese de ilişki düşer.
        const theirsH = Object.values(this.colonies).filter((c) => c && c.owner === o.id).length
        const mineH = this.colonyCount()
        const chanceH = mineH > theirsH ? clamp(0.5 + (mineH - theirsH) * 0.1 - PERSONA[o.id].pride * 0.3, 0, 0.95) : 0
        act(`Haraç iste (şans %${Math.round(chanceH * 100)})`, r.cool <= 0 && !r.ally, () => {
          r.cool = 45
          if (Math.random() < chanceH) {
            const g = { energy: 25, ore: 6 }
            this.addRes(g)
            bump(r, -20)
            this.dlog(`Haraç → ${factionName(o.id)}: ÖDEDİ (şans %${Math.round(chanceH * 100)}; üslerin ${mineH} – onların ${theirsH}) · +${this.resText(g)} · ilişki −20 (şimdi ${Math.round(r.rel)})`)
            this.toast(`${factionName(o.id)} haraç ödedi: +${this.resText(g)}. Ama ilişki −20: seni unutmayacaklar.`)
          } else {
            bump(r, -15)
            const why = mineH <= theirsH ? `onlardan çok üssün yok (${mineH} – ${theirsH}): şansın sıfırdı` : `gururları ağır bastı (şans %${Math.round(chanceH * 100)})`
            this.dlog(`Haraç → ${factionName(o.id)}: REDDETTİ — ${why} · ilişki −15 (şimdi ${Math.round(r.rel)})`)
            this.toast(`${factionName(o.id)} haraç vermedi: ${why}. İlişki −15. "${PERSONA[o.id].angry}"`)
          }
        })
      }
      const theirs = Object.values(this.colonies).filter((c) => c && c.owner === o.id).length
      const mineN = this.colonyCount()
      if (stance(r) === 'savaş') {
        const cost = { energy: 40 + Math.max(0, theirs - mineN) * 15, ore: 4, crystal: 0 }
        const chance = clamp(0.35 + (mineN - theirs) * 0.1 + (r.rel + 30) / 150 - PERSONA[o.id].pride * 0.2, 0.1, 0.9)
        act(`Ateşkes teklif et (${this.costText(cost)} · şans %${Math.round(chance * 100)})`, r.cool <= 0 && this.canPay(cost), () => {
          r.cool = 45
          if (Math.random() < chance) {
            this.energy -= cost.energy
            this.ore -= cost.ore
            r.rel = -10
            r.trust = Math.min(100, r.trust + 5)
            for (const f of this.fleets) if (f.faction === o.id && f.state !== 'leave') f.state = 'leave'
            this.dlog(`Ateşkes → ${factionName(o.id)}: KABUL (şans %${Math.round(chance * 100)}) · bedel ödendi · ilişki −10 (gergin)`)
            this.toast(`${factionName(o.id)} ateşkesi kabul etti: haraç ödendi, filoları geri çekiliyor. İlişki artık gergin.`)
          } else {
            bump(r, -4)
            this.dlog(`Ateşkes → ${factionName(o.id)}: RET (şans %${Math.round(chance * 100)}) · bedel ödenmedi · ilişki −4`)
            this.toast(`${factionName(o.id)} ateşkesi reddetti: "${PERSONA[o.id].angry}" (bedel ödenmedi)`)
          }
        })
      }
      act(r.vassal ? 'Sömürgen' : `Sömürge yap (senin ${mineN} – onların ${theirs} üs)`, !r.vassal && !r.ally && r.cool <= 0 && mineN >= theirs + 2, () => {
        r.cool = 60
        // Güçlüysen boyun eğerler; gururlu ırklar direnir.
        const chance = 0.35 + (mineN - theirs) * 0.12 - PERSONA[o.id].pride * 0.35 + r.rel / 200
        if (Math.random() < chance) {
          r.vassal = true
          r.trade = false
          bump(r, -5)
          this.dlog(`Sömürge → ${factionName(o.id)}: BOYUN EĞDİ (şans %${Math.round(clamp(chance, 0, 1) * 100)}) · her dakika haraç`)
          this.toast(`${factionName(o.id)} sana boyun eğdi: artık sömürgen. Her dakika haraç öder; ama ilişki çok kötüleşirse ayaklanır.`)
        } else {
          bump(r, -25)
          this.dlog(`Sömürge → ${factionName(o.id)}: RET (şans %${Math.round(clamp(chance, 0, 1) * 100)}) · ilişki −25`)
          this.toast(`${factionName(o.id)}: "${PERSONA[o.id].angry}"`)
        }
      })
      act(r.vassal ? 'Bağımsızlık ver' : 'Savaş ilan et', r.vassal || r.rel > -60, () => {
        if (r.vassal) {
          r.vassal = false
          bump(r, 30)
          this.toast(`${factionName(o.id)} özgür. Bunu unutmayacaklar.`)
          return
        }
        bump(r, -60)
        r.trade = false
        r.ally = false
        this.dlog(`Savaş ilanı → ${factionName(o.id)}: ilişki −60 (şimdi ${Math.round(r.rel)}); müttefiklerini yardıma çağırırlar`)
        this.toast(`${factionName(o.id)} ile savaştasın.`)
        this.callAllies(o.id, this.originId, 'savaş ilanın')
      })
      const extra = this.allyCardExtras(o.id, act)
      card.append(leader, ties, bar, ...extra, acts)
      list.append(card)
    }
    this.domSet('diplo-wallet', `${Math.floor(this.energy)} enerji · ${this.ore} maden · ${this.crystal} kristal`)
  }

  /* ---------- Görevler: hikâye zinciri ve yol gösterici ---------- */

  private quest(): QuestText {
    return QUESTS[Math.min(this.questIdx, QUESTS.length - 1)]
  }

  private homePlanetId() {
    return UNIVERSES[homeSystem(this.originId)].planets.find((p) => p.home)?.id ?? ''
  }

  /** İlk görev gezegeni: ev sistemindeki, eve en yakın inilebilir komşu (Dünya için Ay). */
  questPlanet2 = ''
  /** İkinci eğitim gezegeni: ev sisteminde, ilkinden ve evden farklı en yakın inilebilir gezegen. */
  private pickSecondPlanet() {
    const home = this.planets.find((p) => p.def.home)
    let best = ''
    let bd = Infinity
    for (const p of this.planets) {
      if (p.def.home || p.def.landable === false || p.def.heat || p.def.id === this.questPlanetId) continue
      const d = home ? p.pos.distanceTo(home.pos) : p.pos.length()
      if (d < bd) {
        bd = d
        best = p.def.id
      }
    }
    return best
  }

  private pickFirstPlanet() {
    if (this.planets.some((p) => p.def.id === 'ay')) return 'ay'
    const home = this.planets.find((p) => p.def.home)
    let best = ''
    let bd = Infinity
    for (const p of this.planets) {
      if (p.def.home || p.def.landable === false || p.def.heat) continue
      const d = home ? p.pos.distanceTo(home.pos) : p.pos.length()
      if (d < bd) {
        bd = d
        best = p.def.id
      }
    }
    return best
  }

  private planetName(id: string, system?: UniId) {
    const live = this.planets.find((p) => p.def.id === id)
    if (live) return live.def.name
    const uni = system ? UNIVERSES[system] : Object.values(UNIVERSES).find((u) => u.planets.some((p) => p.id === id))
    return uni?.planets.find((p) => p.id === id)?.name ?? id
  }

  /** Görevin hedefi (rota) ve ekranda yazılacak adı. */
  private questTarget(): { route: RouteTarget | null; name: string } {
    const q = this.quest()
    const home = homeSystem(this.originId)
    const homeId = this.homePlanetId()
    switch (q.id) {
      case 'fly':
      case 'land':
      case 'clear':
      case 'outpost':
        return { route: { kind: 'planet', id: this.questPlanetId, system: home }, name: this.planetName(this.questPlanetId, home) }
      case 'orbit':
      case 'outpost2':
        return { route: { kind: 'planet', id: this.questPlanet2, system: home }, name: this.planetName(this.questPlanet2, home) }
      case 'silent':
      case 'scan':
      case 'meet':
        return { route: null, name: '' }
      case 'walk':
      case 'mine':
      case 'order':
      case 'fortify':
      case 'wave':
      case 'squad':
        return { route: { kind: 'planet', id: homeId, system: home }, name: this.planetName(homeId, home) }
      case 'upgrade':
        return { route: null, name: '' }
      case 'gate': {
        const next = UNIVERSES[this.universeId === home ? home : this.universeId].holes.find((h) => h.kind === 'worm' && h.to)?.to as UniId | undefined
        const to = this.universeId === home ? next : null
        return to ? { route: { kind: 'worm', id: to, system: to }, name: UNIVERSES[to].name } : { route: null, name: '' }
      }
      case 'aa':
      case 'capture':
      case 'border': {
        let best: Colony | null = null
        let score = Infinity
        for (const c of Object.values(this.colonies)) {
          if (!c || this.mine(c)) continue
          const hops = this.hopsTo(c.universe)
          if (hops < 0) continue
          // Önce eğitim karakolu (aa/capture: senin sisteminde; border: rakibin sınır karakolu), sonra düşman
          // ırkın küçük kolonileri; ana üsler ve barıştaki ırklar en sona.
          const post = q.id === 'border' ? c.borderPost : c.tutorialPost && !c.borderPost
          const isHomeBase = Boolean(UNIVERSES[c.universe]?.planets.find((d) => d.id === c.planetId)?.home)
          const sc = (post ? 0 : 1000) + (this.hostileToPlayer(c.owner) ? 0 : 500) + (isHomeBase ? 200 : 0) + hops * 10 + c.level
          if (sc < score) {
            score = sc
            best = c
          }
        }
        return best ? { route: { kind: 'planet', id: best.planetId, system: best.universe }, name: `${best.planetName} (${factionName(best.owner)})` } : { route: null, name: '' }
      }
      case 'avlu':
        return { route: { kind: 'hole', id: 'avlu', system: 'avlu' }, name: 'Sessiz Avlu' }
      default:
        return { route: null, name: '' }
    }
  }

  private questDone(): boolean {
    const q = this.quest()
    const homeC = this.homeColony()
    switch (q.id) {
      case 'fly': {
        const p = this.planets.find((x) => x.def.id === this.questPlanetId)
        return Boolean(p && (this.footPlanet === p || (this.universeId === homeSystem(this.originId) && this.pos.distanceTo(p.pos) < p.def.radius * 3 + 30)))
      }
      case 'land':
        return this.layer === 'foot' && this.footPlanet?.def.id === this.questPlanetId
      case 'walk':
        return this.questWalk >= 22
      case 'mine':
        return this.questFlags.has('mine')
      case 'silent':
        return this.questSilentT >= 3
      case 'scan':
        return this.questFlags.has('scan')
      case 'clear': {
        const p = this.planets.find((x) => x.def.id === this.questPlanetId)
        return Boolean(p && (this.cleared.has(p.def.id) || this.nativesLeftOf(p) <= 0 || this.colonies[p.def.id]))
      }
      case 'orbit':
        return this.questFlags.has('garibanGone') || Boolean(this.colonies[this.questPlanet2])
      case 'outpost2': {
        const c = this.colonies[this.questPlanet2]
        return Boolean(c && this.mine(c))
      }
      case 'order':
        return this.questFlags.has('order')
      case 'meet':
        return this.questFlags.has('meet') || this.questFlags.has('diplo')
      case 'fortify':
        return Boolean(homeC && (homeC.turrets.length > this.questBase.turrets || homeC.level > this.questBase.level))
      case 'wave':
        return Boolean(homeC && homeC.wave > this.questBase.wave)
      case 'upgrade':
        return this.questFlags.has('upgrade')
      case 'gate':
        return this.universeId !== homeSystem(this.originId) || this.questFlags.has('gate')
      case 'outpost': {
        const c = this.colonies[this.questPlanetId]
        return Boolean(c && this.mine(c)) || this.colonyCount() > this.questBase.colonies
      }
      case 'squad':
        return this.questFlags.has('squad') || this.squadSize() > 0
      case 'capture':
      case 'border':
        return this.captured > this.questBase.captured
      case 'airdef':
        // İki aşama: önce eğitim hedeflerini gemiyle vur, sonra hava savunma kur ve taretin akıncıları düşürmesini izle.
        return this.airStage >= 2 && this.questFlags.has('bomberGone')
      case 'aa': {
        if (this.questFlags.has('aaDown') || this.captured > this.questBase.captured) return true
        const tc = this.questTargetColony()
        return Boolean(tc && !tc.turrets.some((t) => t.alive && t.kind === 'hava'))
      }
      case 'avlu': {
        if (this.universeId !== 'avlu') return false
        const hole = this.holes.find((h) => h.kind === 'hole')
        return Boolean(hole && this.pos.distanceTo(hole.pos) < hole.rs * (hole.rs > 100 ? 2.4 : 7))
      }
      default:
        return false
    }
  }

  private questStart(i: number, quiet = false) {
    this.questIdx = Math.min(i, QUESTS.length - 1)
    const homeC = this.homeColony()
    this.questBase = {
      colonies: this.colonyCount(),
      turrets: homeC?.turrets.length ?? 0,
      level: homeC?.level ?? 0,
      wave: homeC?.wave ?? 0,
      captured: this.captured,
    }
    this.questFlags.clear()
    this.questWalk = 0
    this.questSilentT = 0
    this.scoutT = 0
    const t = this.questTarget()
    // Önceki görevin rotası (ve çizgisi) yeni görevde asılı kalmasın.
    if (t.route) this.route = t.route
    else if (this.routeByQuest) this.route = null
    this.routeByQuest = Boolean(t.route)
    if (!quiet) {
      // Görev tamamlanınca kısa bir kutlama, ardından yeni görevin brifingi (dünya durur, okunmadan geçilmez).
      this.briefPending = this.questIdx
      this.briefT = 3.2
      document.getElementById('quest')?.classList.add('fresh')
    }
    if (this.quest().id === 'aa') {
      // Hedef üssün en az bir hava savunma tareti olsun (yoksa birini hava savunmaya çevir).
      const tc = this.questTargetColony()
      if (tc && !tc.turrets.some((t) => t.kind === 'hava') && tc.turrets.length) {
        tc.turrets[0].kind = 'hava'
        const pl = this.planetOf(tc)
        if (pl && tc.root) this.attachColony(tc, pl)
      }
    }
    if (this.quest().id === 'airdef') {
      this.airStage = 0
      this.droneKills = 0
      this.bomberT = -1
      this.spawnDrones()
    }
    if (this.quest().id === 'orbit') this.ensureGaribanGuard()
    if (this.quest().id === 'walk' && !this.save.settings.guide && this.testBrief && !quiet) this.tourPending = !this.tourDone
    if (this.quest().id === 'wave') {
      // Dalga görevi başlayınca bekletmeden ilk dalga yaklaşır.
      const homeC = this.homeColony()
      if (homeC && homeC.state === 'idle') homeC.countdown = Math.min(homeC.countdown, 25)
    }
    this.paintQuest(true)
  }

  private questTitle(q: QuestText, target: string) {
    const name = target || 'hedef'
    return q.title.replace("{target}'a", dative(name)).replace('{target}', name)
  }

  /** 'aa' ve 'capture' adımlarının hedef düşman üssü. */
  private questTargetColony(): Colony | null {
    const r = this.route
    if (r && r.kind === 'planet') {
      const c = this.colonies[r.id]
      if (c && !this.mine(c)) return c
    }
    const t = this.questTarget()
    const id = t.route?.kind === 'planet' ? t.route.id : ''
    const c = id ? this.colonies[id] : null
    return c && !this.mine(c) ? c : null
  }

  /** Eğitim akıncıları: ev üssünü yukarıdan bombalayan küçük filo. Hava savunma onları vurur. */
  bomberT = -1
  /** Hava savunma eğitimi: 0 = eğitim hedeflerini gemiyle vur, 1 = hava savunma tareti kur, 2 = taretin akıncıları vurmasını izle. */
  airStage = 2
  droneKills = 0
  private bomberTick(dt: number) {
    if (this.quest().id === 'airdef' && this.mode === 'map') {
      const homeC = this.homeColony()
      const hasAA = Boolean(homeC?.turrets.some((t) => t.alive && t.kind === 'hava'))
      if (this.airStage === 0 && this.questFlags.has('droneHit') && !this.fleets.some((f) => f.drone) && !this.enemies.some((e) => e.alive && e.drone)) {
        // Çatışmadan kaçıldıysa hedefler yeniden belirir; ikisi de vurulunca 2. aşama.
        if (this.droneKills >= 2) this.questFlags.add('droneGone')
        else {
          this.questFlags.delete('droneHit')
          this.spawnDrones()
        }
      }
      if (this.airStage === 0 && this.questFlags.has('droneGone')) {
        this.airStage = 1
        this.questFlags.delete('bomberGone')
        this.celebrate('✔ Hedefler düştü', 'Şimdi üssüne hava savunma tareti kur')
        this.paintQuest(true)
      }
      if (this.airStage === 1 && hasAA) {
        this.airStage = 2
        this.questFlags.delete('bomberGone')
        this.bomberT = 6
        this.toast('Hava savunma tareti kuruldu. Akıncılar geliyor: yukarı bak ve taretin onları nasıl düşürdüğünü izle.')
        this.paintQuest(true)
      }
    }
    if (this.bomberT > 0) {
      this.bomberT -= dt
      if (this.bomberT <= 0) this.spawnBombers()
    }
    for (const f of this.fleets) {
      if (!f.bomber) continue
      const c = this.homeColony()
      const planet = c ? this.planetOf(c) : null
      if (!c || !planet) continue
      const up = this.worldDir(c.dir, planet, vO1)
      // Üssün üstünde dönerek bombalar.
      f.angle += dt * 0.5
      vO2.set(Math.cos(f.angle), 0, Math.sin(f.angle)).multiplyScalar(26)
      vO2.addScaledVector(up, -vO2.dot(up))
      const want = vO3.copy(planet.pos).addScaledVector(up, planet.def.radius + 55).add(vO2)
      f.pos.lerp(want, 1 - Math.exp(-0.8 * dt))
      f.root.position.copy(f.pos)
      f.searchLeft -= dt
      if (f.drone) continue
      if (f.searchLeft <= 0) {
        f.searchLeft = 4
        const at = this.surfacePos(up, planet, 2, new Vector3())
        this.tracers.fire(f.pos, at, 0xff5a3a, 0.35, 0.3)
        this.fx.explosion(at, 0xff7a3a, 1.2, up.clone())
        c.hull = Math.max(c.hullMax * 0.35, c.hull - c.hullMax * 0.04)
        this.paintCoreBar(c)
      }
    }
  }

  /** Eğitim hedefleri: üssün üstünde süzülen iki zararsız akıncı; gemine binip vurursun. */
  private spawnDrones() {
    const c = this.homeColony()
    const planet = c ? this.planetOf(c) : null
    if (!c || !planet) return
    const up = this.worldDir(c.dir, planet, new Vector3())
    const at = planet.pos.clone().addScaledVector(up, planet.def.radius + 55)
    this.spawnFleet(2, 1, at, 'hunt')
    const f = this.fleets[this.fleets.length - 1]
    if (f) {
      f.bomber = true
      f.drone = true
      f.faction = this.pickAttacker(c)
      f.talked = true
      f.small = true
      f.searchLeft = 999
    }
    this.toast('Üssünün üstünde iki eğitim hedefi süzülüyor. Gemine bin (L), yanlarına uç ve vur: ateş etmezler.')
  }

  private spawnBombers() {
    const c = this.homeColony()
    const planet = c ? this.planetOf(c) : null
    if (!c || !planet) return
    const foe = this.pickAttacker(c)
    const up = this.worldDir(c.dir, planet, new Vector3())
    const at = planet.pos.clone().addScaledVector(up, planet.def.radius + 160)
    this.spawnFleet(2, 1, at, 'hunt')
    const f = this.fleets[this.fleets.length - 1]
    if (f) {
      f.bomber = true
      f.faction = foe
      f.talked = true
      f.small = true
      f.searchLeft = 3
    }
    this.raidAlarm(`${factionName(foe)} akıncıları üssünü bombalamaya geliyor! Hava savunma taretin vurur; sen de gemiyle kapışabilirsin.`)
  }

  private raidAlarm(msg: string) {
    this.audio.warning()
    this.toast(msg)
    this.feed('⚠', msg, 'bad')
  }

  questEvent(kind: string, _id = '') {
    this.questFlags.add(kind)
    if (kind === 'capture') this.captured++
    if (kind === 'capture' && _id) this.noteConquest(this.originId, _id)
  }

  /** Görev ilerlemesi: dört kez saniyede kontrol; tamamlanınca ödül ve sıradaki adım. */
  private questTick(dt: number) {
    if (this.briefPending >= 0) {
      this.briefT -= dt
      const calm = this.mode === 'map' && !this.encounter && !this.fading && !this.enemies.some((e) => e.alive) && !this.photo
      if (!this.testBrief) this.briefPending = -1
      else if (this.briefT <= 0 && calm && this.save.settings.guide) {
        const i = this.briefPending
        this.briefPending = -1
        this.openBriefing(i)
      } else if (!this.save.settings.guide) this.briefPending = -1
    }
    if (this.tourPending && !this.briefing && this.layer === 'foot' && this.mode === 'map' && !this.fading && !this.encounter && this.footPlanet?.def.id === this.homePlanetId()) {
      this.tourPending = false
      this.coreTour()
    }
    if (this.quest().id === 'orbit' && this.universeId === homeSystem(this.originId) && !this.fighting()) this.ensureGaribanGuard()
    if (this.layer === 'foot' && this.footSpeed > 0.5) this.questWalk += this.footSpeed * dt
    if (this.layer === 'ship' && this.silent && this.mode === 'map') this.questSilentT += dt
    this.questDoneT = Math.max(0, this.questDoneT - dt)
    this.questT -= dt
    if (this.questT > 0) return
    this.questT = 0.25
    const q = this.quest()
    if (q.id !== 'free' && this.questDone()) {
      const name = this.questTarget().name
      this.questLog.push(this.questTitle(q, name))
      const reward = 10 + this.questIdx * 5
      this.energy += reward
      this.addScore(15)
      this.audio.quest()
      this.feed('✔', `Görev: ${this.questTitle(q, name)} +${reward}`, 'good')
      this.celebrate(`✔ ${this.questTitle(q, name)}`, `+${reward} enerji`)
      this.questDoneT = 1.6
      if (q.id === 'avlu') this.showStory('Son', EPILOGUE, 'Devam et')
      if (q.id === 'upgrade') this.darkForest()
      this.questStart(this.questIdx + 1)
      return
    }
    // Rota başka yere çevrildiyse ve görevin hedefi varsa, varılınca görev hedefine geri dön.
    const t = this.questTarget()
    if (t.route && !this.route) {
      this.route = t.route
      this.routeByQuest = true
    }
    this.paintQuest(false)
  }

  private skipQuest() {
    const q = this.quest()
    if (q.id === 'free') return
    this.questLog.push(`${this.questTitle(q, this.questTarget().name)} (atlandı)`)
    this.questStart(this.questIdx + 1)
    this.renderJournal()
  }

  /** Görev brifingi: ne yapacağın, neden ve hangi tuşla. Kapatana kadar dünya bekler. */
  openBriefing(i: number) {
    const q = QUESTS[Math.min(i, QUESTS.length - 1)]
    const t = this.questTarget()
    this.briefing = true
    this.input.exitLock()
    this.domSet('brief-ch', q.id === 'free' ? q.chapter : `${q.chapter} · Adım ${i + 1}/${QUESTS.length - 1}`)
    this.domSet('brief-title', this.questTitle(q, t.name))
    this.domSet('brief-story', q.story)
    this.domSet('brief-how', this.touchy() ? q.touch : q.hint)
    this.domSet('brief-go', this.touchy() ? 'Anladım' : 'Anladım (Enter)')
    must<HTMLElement>('briefing').classList.remove('hidden')
    this.audio.quest()
  }

  closeBriefing() {
    if (!this.briefing) return
    this.briefing = false
    if (!this.touchy()) this.input.requestLock()
    must<HTMLElement>('briefing').classList.add('hidden')
    this.snapCamera = true
    window.setTimeout(() => document.getElementById('quest')?.classList.remove('fresh'), 2500)
    if (this.quest().id === 'walk' && !this.tourDone) this.tourPending = true
  }

  /* ---------- Tanıtım çekimi: kamera bir yeri (çekirdek) dolaşır, altyazılar anlatır ---------- */
  cine: { t: number; caps: string[]; each: number; at: Vector3; up: Vector3; radius: number; height: number; shots?: CineShot[]; look?: Vector3; fresh?: boolean } | null = null
  tourDone = false
  tourPending = false

  startCine(at: Vector3, up: Vector3, caps: string[], radius = 16, height = 7, each = 4.2, title = '') {
    this.cine = { t: 0, caps, each, at: at.clone(), up: up.clone().normalize(), radius, height }
    this.domSet('cine-title', title)
    this.input.exitLock()
    document.body.classList.add('cine-on')
    must<HTMLElement>('cine').classList.remove('hidden')
    this.domSet('cine-cap', caps[0])
  }

  private endCine() {
    this.cine = null
    const st = this.storyAfterCine
    this.storyAfterCine = null
    if (st) window.setTimeout(() => this.showStory(st.eyebrow, st.text, st.button), 50)
    document.body.classList.remove('cine-on')
    must<HTMLElement>('cine').classList.add('hidden')
    this.snapCamera = true
    if (!this.touchy() && this.mode === 'map') this.input.requestLock()
  }

  /** Çekim karesi: döner kamera + altyazı; Enter/Boşluk/dokunuş sonraki altyazıya geçer. */
  private tickCine(dt: number) {
    const c = this.cine
    if (!c) return
    const skip = this.input.pressed('Enter') || this.input.pressed('Space') || this.input.pressed('Escape') || this.cineTap
    this.cineTap = false
    const idx0 = Math.floor(c.t / c.each)
    c.t += dt
    if (skip) c.t = (idx0 + 1) * c.each
    const idx = Math.floor(c.t / c.each)
    if (idx >= c.caps.length) {
      this.endCine()
      return
    }
    if (idx !== idx0) {
      this.domSet('cine-cap', c.caps[idx])
      if (idx >= 2) this.domSet('cine-title', '')
    }
    vO1.set(1, 0, 0)
    if (Math.abs(vO1.dot(c.up)) > 0.9) vO1.set(0, 0, 1)
    vO1.addScaledVector(c.up, -vO1.dot(c.up)).normalize()
    const shot = c.shots?.[Math.min(idx, c.shots.length - 1)]
    if (shot) {
      // Çekim listesi: her altyazının kendi kamera hareketi (vinç yukarı/aşağı, yaklaşma, yan kayma).
      // Hareket yumuşak başlar ve yavaşlayarak biter; çekimler arası geçiş kamerayı kaydırarak bağlanır.
      const local = clamp((c.t - idx * c.each) / c.each, 0, 1)
      const e = local * local * (3 - 2 * local)
      const R = c.radius
      const ang = shot.a0 + (shot.a1 - shot.a0) * e
      const dist = (shot.d0 + (shot.d1 - shot.d0) * e) * R
      const h = (shot.h0 + (shot.h1 - shot.h0) * e) * R
      const fh = (shot.f0 + (shot.f1 - shot.f0) * e) * R
      vO1.applyAxisAngle(c.up, ang)
      vO3.copy(c.at).addScaledVector(vO1, dist).addScaledVector(c.up, h)
      if (shot.side) {
        vO2.crossVectors(c.up, vO1).normalize()
        vO3.addScaledVector(vO2, (e - 0.5) * shot.side * R)
      }
      vO2.copy(c.at).addScaledVector(c.up, fh)
      const k = c.fresh === false ? 1 - Math.exp(-3.2 * dt) : 1
      c.fresh = false
      this.camera.position.lerp(vO3, k)
      if (!c.look) c.look = vO2.clone()
      c.look.lerp(vO2, k)
      this.camera.up.copy(c.up)
      this.camera.lookAt(c.look)
      return
    }
    // Varsayılan: yerden yükselen yavaş bir yörünge.
    vO1.applyAxisAngle(c.up, c.t * 0.22)
    this.camera.position.copy(c.at).addScaledVector(vO1, c.radius).addScaledVector(c.up, c.height + Math.sin(c.t * 0.3) * 1.5)
    this.camera.up.copy(c.up)
    this.camera.lookAt(vO2.copy(c.at).addScaledVector(c.up, 2.5))
  }
  cineTap = false

  /** Eğitimin sonu: "Karanlık orman başladı". Kamera eşiği gösterir; diğer türler ve diplomasi açılır. */
  private dfOn = false
  /** Karanlık orman açıkken ırk köyleri başka gezegenlerde de görünür (önce herkes kendi evinde). */
  get darkForestOn() {
    return this.dfOn
  }
  set darkForestOn(on: boolean) {
    this.dfOn = on
    setVillagesOpen(on)
  }
  darkForest() {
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
  }

  /** Çekirdek turu: üssün kalbini ve başka ırkların çekirdeklerini anlatır (bir kez). */
  private coreTour() {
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
  }

  /** Ekran ortasında kısa kutlama yazısı (görev tamamlandı). */
  private celebrate(title: string, sub: string) {
    const el = document.getElementById('celebrate')
    if (!el) return
    this.domSet('cel-title', title)
    this.domSet('cel-sub', sub)
    el.classList.remove('on')
    void el.offsetWidth
    el.classList.add('on')
  }

  /** Gemi eğitimde "Gemine bin" adımında ortaya çıkar (rehber kapalıysa hep hazır). */
  shipReady() {
    // Brifingsiz test kipinde (eski testler) gemi baştan hazırdır.
    return !this.testBrief || this.tutorialAt('fly')
  }

  /** Sade başlangıç: HUD parçaları öğretildikleri adıma gelince belirir (önce yalnız can, kalkan ve saat). */
  private revealKey = ''
  private applyReveal() {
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
  }

  /** Eğitim kapısı: rehber açıkken bir mekanik, öğretildiği adıma gelmeden açılmaz. */
  tutorialAt(id: string) {
    if (!this.save.settings.guide || this.testGates === false) return true
    const at = QUESTS.findIndex((q) => q.id === id)
    return at < 0 || this.questIdx >= at
  }

  private paintQuest(force: boolean) {
    const el = document.getElementById('quest')
    if (!el) return
    const show = this.save.settings.guide && (this.mode === 'map' || this.mode === 'combat')
    el.classList.toggle('hidden', !show)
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
  }

  /** Görevin şu anki tek adımı: nerede olduğuna bakar (yanlış gezegen, gemide, yayada) ve tuşu söyler. */
  private questNow(id: QuestId, t: { route: RouteTarget | null; name: string }): string {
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
      case 'meet':
        return `bu sistemdeki bir filoya yaklaş; konuşma açılınca bir seçim yap (ya da ${k('O', 'Diplomasi')}).`
      case 'capture':
      case 'border':
        return `ekibinle (${k('K', 'Ekip')}) düşman üssüne in, ${k('6', 'Saldır')} emri ver: savunmacıları ve taretleri düşürün, üs çöker; sonra B ile kendi üssünü kur.`
      case 'avlu':
        return `◆ işaretindeki eşikten Sessiz Avlu'ya geç ve dev kara deliğe yaklaş (içine girme).`
      default:
        return ''
    }
  }

  /** Ekranda bir işareti dünya noktasına yerleştir; ekran dışındaysa kenarda ok. */
  private placeMark(el: HTMLElement, spot: Vector3) {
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
  }

  /** Yayayken üs işareti: kendi üssün "⌂ Üssün", düşman üssü "⚔ Düşman çekirdeği" (her zaman, kenarda okla). */
  private paintBaseMark() {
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
  }

  /** Yayayken en yakın kaynak yatağı işareti (görev "kaynak topla" değilse küçük, ◆ zaten onu gösterir). */
  private paintDepositMark() {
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
  }

  /** Yayayken gemi uzaktaysa ekranda (ya da kenarda okla) gemi işareti. */
  private paintShipMark() {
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
  }

  /** Ekrandaki ◆ hedef işareti: hedef görünüyorsa üstünde, değilse ekran kenarında yön oku. */
  private paintQuestMark() {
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
  }

  /** Gezegene inince: anlatı kartı ve keşif günlüğü. */
  private discover(planet: Planet) {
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
  }

  loreTimer = 0
  storyPending = false

  /** Seçimden sonra: önsöz + türün açılış sahnesi, sonra yolculuk başlar. */
  private beginStory() {
    const race = RACE_STORY[this.originId]
    this.storyPending = true
    this.showStory(`${race.people} · Önsöz`, [...PROLOGUE, race.opening].join('\n'), 'Yola çık')
  }

  /** Oyun içinde açılan katalog/hikâye kartı ya da günlük: okurken dünya bekler. */
  private readingOpen() {
    if (this.mode !== 'map') return false
    return !must<HTMLElement>('story').classList.contains('hidden') || !must<HTMLElement>('journal').classList.contains('hidden')
  }

  private closeReading() {
    if (!must<HTMLElement>('story').classList.contains('hidden')) must<HTMLButtonElement>('story-go').click()
    else must<HTMLElement>('journal').classList.add('hidden')
    if (!this.touchy()) this.input.requestLock()
    this.snapCamera = true
  }

  /** Tanıdığın ırk (karşılaştın ya da adını öğrendin): ırklar arası haberler yalnız tanıdıkların için gelir. */
  knownRace(f: OriginId | null | undefined) {
    return Boolean(f && (f === this.originId || this.raceSeen.has(f) || this.relOf(f).known))
  }
  /** Barışta (ya da gergin ama savaşta olmayan) bir ırka saldırırsan barış bozulur: artık savaştasınız. */
  breakPeace(f: OriginId | undefined) {
    if (!f || f === this.originId || this.finLog) return
    const r = this.relOf(f)
    if (stance(r) === 'savaş') return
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
  }

  /** "X, Y'ye savaş açtı" haberi: iki ırkı da tanıyorsan, çift başına bir kez. */
  warNews = new Set<string>()
  /** Irklar arası savaş durumu (son çatışma zamanı): diplomasi kartında ⚔, ittifak kararlarında kullanılır. */
  botWars = new Map<string, number>()
  atWarBots(a: OriginId, b: OriginId) {
    const t = this.botWars.get(this.pactKey(a, b))
    return t !== undefined && this.properTime - t < 900 && !this.pacted(a, b)
  }
  private warDeclared(a: OriginId, b: OriginId, where: string) {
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
  }

  /** Bir ırkla ilk karşılaşma (nasıl olursa olsun: savaş, üslerini görmek, filo çatışması, çıkarma): katalog kartı
   *  görüntüsüyle açılır (okurken dünya bekler). Konuşma diyaloğundaysan katalog diyalogun içinde zaten var. */
  private meetRace(fac: OriginId | undefined, how: string) {
    if (!fac || fac === this.originId || this.raceSeen.has(fac)) return
    this.raceSeen.add(fac)
    this.relOf(fac).known = true
    if (!this.testBrief) return
    this.catalogQueue.push({ fac, how })
  }
  /** Sırada bekleyen katalog kartları: başka kart ya da diyalog açık değilken birer birer açılır. */
  catalogQueue: { fac: OriginId; how: string }[] = []
  private pumpCatalog() {
    if (!this.catalogQueue.length || this.mode !== 'map' || this.encounter || this.briefing || this.cine || this.fall || this.fading) return
    if (!must<HTMLElement>('story').classList.contains('hidden')) return
    const next = this.catalogQueue.shift()
    if (next) this.showStory(`Katalog · İlk karşılaşma · ${factionName(next.fac)}`, `${next.how}\n${this.raceCatalog(next.fac)}`, 'Anladım', next.fac)
  }

  /** Bir ırkın katalog kartı: kim oldukları, gemileri, savaş biçimleri ve caydırıcı silahları. */
  raceSeen = new Set<OriginId>()
  raceCatalog(fac: OriginId) {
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
  }
  /** Müttefikleri ve savaştıkları (tanıdığın ırklar). */
  raceTies(fac: OriginId) {
    if (this.extinct.has(fac)) return ['☠ Yok oldu.']
    const pals = ORIGINS.filter((x) => x.id !== fac && x.id !== this.originId && this.pacted(fac, x.id) && this.knownRace(x.id)).map((x) => factionName(x.id))
    const foes = ORIGINS.filter((x) => x.id !== fac && x.id !== this.originId && this.knownRace(x.id) && this.atWarBots(fac, x.id)).map((x) => factionName(x.id))
    const n = Object.values(this.colonies).filter((c) => c.owner === fac).length
    return [`Üsler: ${n} · 🤝 ${pals.length ? pals.join(', ') : 'müttefiki yok'}${foes.length ? ` · ⚔ ${foes.join(', ')}` : ''}`]
  }
  /** İlişkileri (güçlü olanlar) ve süren anlaşmaları. */
  raceDeals(fac: OriginId) {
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
  }
  /** Son olaylar (katalog geçmişi). */
  raceStory(fac: OriginId, n: number) {
    const h = this.raceHistory[fac] ?? []
    return h.length ? ['Geçmişi:', ...h.slice(-n).map((x) => `• ${x}`)] : []
  }

  private showStory(eyebrow: string, text: string, button: string, who: OriginId | 'gariban' | null = null) {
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
  }

  private openJournal(tab: 'quest' | 'story' | 'lore' = 'quest') {
    this.journalTab = tab
    this.renderJournal()
    must<HTMLElement>('journal').classList.remove('hidden')
  }

  journalTab: 'quest' | 'story' | 'lore' = 'quest'

  private renderJournal() {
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
  }

  objSpot = new Vector3()
  /** Görevin şu anki somut hedefi: yayayken yatak, çekirdek, gemi, yerli ya da düşman üssü; gemideyken keşif gemisi.
   *  Yoksa rota hedefi (gezegen/kapı). Ekrandaki ◆ ve radardaki elmas bunu gösterir. */
  private objectiveSpot(): { pos: Vector3; local: boolean } | null {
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
  }

  /** Yayayken en yakın kaynak yatağının dünya konumu (yoksa null). */
  nearestDeposit(planet: Planet, out = new Vector3()) {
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
  }

  private wpUp = new Vector3()
  private wpSpot = new Vector3()
  private waypoint(): Vector3 | null {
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
  }

  private nextGate(from: UniId, goal: UniId): UniId | null {
    const queue: { id: UniId; via: UniId | null }[] = [{ id: from, via: null }]
    const seen = new Set<UniId>([from])
    while (queue.length) {
      const cur = queue.shift()
      if (!cur) break
      const links = UNIVERSES[cur.id].holes.filter((h) => h.kind === 'worm' && h.to)
      for (const link of links) {
        const to = link.to as UniId
        if (seen.has(to)) continue
        if (to === goal) return cur.id === from ? to : cur.via
        seen.add(to)
        queue.push({ id: to, via: cur.id === from ? to : cur.via })
      }
    }
    return null
  }

  private paintRoute() {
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
  }

  private paintBeacons() {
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
  }

  private paintAttitude() {
    shipForward(this.quat, vA)
    const heading = Math.round(((Math.atan2(vA.x, -vA.z) * 180) / Math.PI + 360) % 360)
    this.domSet('heading', `Yön ${heading}°`)
  }

  private regenRate() {
    const base = this.regen * (this.isHome() ? 2.8 : 1) * (1 + this.colonyBonus())
    return this.powerT > 0 ? base * 1.15 : base
  }

  private threatMul() {
    const ramp = smoothstep(0, 80, this.properTime)
    const eased = lerp(0.58, 0.84, ramp)
    return eased * (this.isHome() ? 0.82 : 1.18)
  }

  /** Güneş ısısı: dış kuşakta panel şarjı (enerji kazanırsın), iç kuşakta önce kalkan sonra gövde yanar.
   * Ekran kızarır, uyarı sesi çalar; ne kadar yakınsan o kadar hızlı. */
  heatWarnT = 0
  solarGain = 0
  burning = false
  private solarBank = 0
  private applyHeat(dt: number) {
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
  }

  /** Yakındaki kaynak yatağını kaz: maden +3, kristal +1; yatak tükenince ufalanır. */
  private mineDeposit(planet: Planet) {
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
  }

  depositsLeft(planet: Planet) {
    return planet.deposits.filter((d) => d.left > 0).length
  }

  /** Yaya: yakında yatak varsa istem metni. */
  private nearDeposit(planet: Planet) {
    qF.copy(planet.mesh.quaternion).invert()
    vR.copy(this.pos).sub(planet.pos).normalize().applyQuaternion(qF)
    const reach = 5.2 / planet.def.radius
    return planet.deposits.find((d) => d.left > 0 && vR.angleTo(d.dir) < reach) ?? null
  }

  /** Görünürlük çarpanı: ev sisteminde çok az, kendi kolonin olan sistemde az, yabancı sistemde çok. */
  private visMul() {
    if (this.isHome()) return 0.22
    const ours = Object.values(this.colonies).some((c) => c && c.universe === this.universeId && this.mine(c))
    return ours ? 0.6 : 1.7
  }

  /** Radarlara düştüğünde bildir (bir kez; görünürlük düşünce yeniden kurulur). */
  private tickVisNotice() {
    if (!this.visCaught && this.vis > 22) {
      this.visCaught = true
      this.feed('📡', this.isHome() ? 'Sinyalin sistemde duyuluyor' : 'Radarlara yakalandın!', 'bad')
      if (!this.isHome()) this.toast('📡 Radarlara yakalandın! Sessiz süzülmeye geç (V) ya da gezegen arkasına saklan.')
    }
    if (this.visCaught && this.vis < 10) this.visCaught = false
  }

  toggleSilent() {
    if (this.layer !== 'ship') return
    this.silent = !this.silent
    this.toast(this.silent ? 'Sessiz süzülme: motor kapalı, iticilerle yavaş ilerliyorsun. Görünürlük hızla düşer.' : 'Motorlar açık.')
    this.questEvent(this.silent ? 'silent' : 'loud')
    this.audio.ui()
  }

  /** Tarama: bütün sistemin istihbaratını (türler, koloniler, askerler, taretler, filolar) gösterir;
   *  yakındaki filoları ve yatakları 10 sn işaretler. Bedeli: 10 sn boyunca sen de radarda parlarsın. */
  scan() {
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
  }

  exposedT = 0
  private scanPanelT = 0

  /** Tarama raporu: bu sistemde Garibanlar dışında kaç tür var; kolonileri, tahmini askerleri, taretleri, filoları. */
  private showScanReport(deposits: number, nearFleets: number) {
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
  }

  private tickScan(dt: number) {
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
  }

  /** Dağ, kristal, ağaç gibi büyük yapıların içinden geçme: yüzey boyunca dışarı it. */
  private pushOutOfFeatures(planet: Planet, radius: number) {
    const center = planet.pos
    const dist = this.pos.distanceTo(center)
    vR.copy(this.pos).sub(center).normalize()
    this.blockDir(vR, planet, PLAYER_RADIUS)
    this.pos.copy(center).addScaledVector(vR, dist)
    void radius
  }

  /** Yüzeydeki bir yönü (dünya çerçevesi, birim) dağlardan, yapılardan ve üs anıtından dışarı iter.
   *  Oyuncu da birlikler de bunu kullanır: kimse anıtların ve dağların içinden geçmez. */
  blockDir(dir: Vector3, planet: Planet, pad: number) {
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
  }

  /** Sağ tık / Z basılı ya da dokunmatik "Bak" açık: kamera karakterin/geminin çevresinde döner. */
  private orbitKey() {
    return this.input.rightDown || this.input.down('KeyZ') || this.lookMode
  }

  /** Dokunmatik kontroller kullanılıyor mu (telefon / tablet ya da zorla açılmış). */
  private touchy() {
    return document.body.classList.contains('force-touch') || COARSE.matches
  }

  private axes(ship = false) {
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
  }

  private checkBands() {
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
  }

  private updateFleets(worldDt: number) {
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
            this.toast(`📡 ${factionName(fleet.faction)} filosu seni durdurmak istiyor: "${PERSONA[fleet.faction].greet}" — I ile konuş, ya da yoluna devam et.`)
            this.feed('📡', `${factionName(fleet.faction)} filosu yanına geldi (I — konuş)`, 'info')
          }
          fleet.hailT -= worldDt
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
  }

  /** Haritadaki filoya ateş: isabet çatışmayı başlatır (barıştaysanız barış bozulur). */
  private shootFleet(shot: Shot) {
    if (this.mode !== 'map' || this.layer !== 'ship' || this.fading) return false
    for (const fleet of this.fleets) {
      if (fleet.state === 'leave' && !fleet.faction) continue
      if (distPointSeg(fleet.pos, shot.prev, shot.pos) > 6.5) continue
      this.impactFx(shot.kind, fleet.pos, shot.pos)
      const f = fleet.faction
      if (f && stance(this.relOf(f)) !== 'savaş') this.breakPeace(f)
      fleet.talked = true
      this.beginCombat(fleet)
      // İlk mermi de sayılır: en yakın gemiye hasar.
      let best: Enemy | null = null
      for (const e of this.enemies) if (e.alive && (!best || e.pos.distanceTo(shot.pos) < best.pos.distanceTo(shot.pos))) best = e
      if (best) this.hurtEnemy(best, shot.dmg)
      return true
    }
    return false
  }

  /** Çatışma başlayınca bu filodan kaç gemi çıkar (haritada da tam bu kadar gemi görünür). */
  private combatSize(fleet: Fleet) {
    return fleet.small ? Math.max(1, Math.min(8, fleet.count)) : Math.min(8, fleet.count + 3)
  }

  /** Filonun görünüşü: ırkının gerçek gemileri, çatışmada çıkacak sayı kadar (kama düzeni).
   *  Irkı yoksa (Gariban hurdası) eski simge kalır. Irk ya da sayı değişince yeniden kurulur.
   *  Çatışma başlayınca düşman gemileri tam bu gemilerin yerinden ve yönünden doğar (ışınlanmaz). */
  private fleetLook(fleet: Fleet) {
    const fac = fleet.faction
    if (!fac || fleet.gariban) return
    const n = this.combatSize(fleet)
    const key = `${fac}:${n}`
    if (fleet.root.userData.look === key) return
    for (const ch of [...fleet.root.children]) {
      fleet.root.remove(ch)
      this.disposeMats(ch as THREEGroup)
      ;(ch as THREEGroup).traverse((o) => (o as Mesh).geometry?.dispose())
    }
    // Kama düzeni (+z geri): önde lider, iki yana ve arkaya açılır.
    const slots = [
      [0, 0, 0],
      [-6.5, 0.6, 5.5],
      [6.5, -0.5, 5.5],
      [0, 1.4, 10],
      [-13, 1, 11],
      [13, -1, 11],
      [-6.5, -1.2, 15.5],
      [6.5, 1.2, 15.5],
    ]
    for (let k = 0; k < n; k++) {
      const v = this.raceShipVisual(fac).root
      v.scale.setScalar(fleet.small ? 0.9 : 1.3)
      v.position.set(slots[k][0], slots[k][1], slots[k][2])
      fleet.root.add(v)
    }
    fleet.root.userData.look = key
  }

  /** İki ırkın filosu karşılaşınca: birbirinin çevresinde döner, ateşleşir; isabet alan filo gemi kaybeder.
   *  İttifaktaki ırklar ve barış içindeki komşular çatışmaz. Döner: bu filo şu an çatışıyor mu. */
  duelSeen = new Set<string>()
  private fleetDuel(fleet: Fleet, worldDt: number) {
    fleet.duelNow = false
    const fa = fleet.faction
    if (!fa || fleet.scout || fleet.small || fleet.bomber || fleet.gariban || fleet.state === 'leave') return false
    if (this.sortieById(fleet.sortie)?.flee) return false
    let rival: Fleet | null = null
    let bd = 260
    for (const o of this.fleets) {
      if (o === fleet || !o.faction || o.faction === fa || o.scout || o.small || o.bomber || o.gariban || o.state === 'leave') continue
      if (this.pacted(fa, o.faction)) continue
      if (this.sortieById(o.sortie)?.flee) continue
      const d = o.pos.distanceTo(fleet.pos)
      if (d < bd) {
        bd = d
        rival = o
      }
    }
    if (!rival || !rival.faction) return false
    // Sen yakındaysan ve düşmansan önce seninle uğraşır (yanına gelip bekleyen filo olmaz).
    const me = fleet.pos.distanceTo(this.pos)
    if (this.hostileToPlayer(fa) && !friendly(this.rel[fa]) && (me < 150 || (fleet.state === 'hunt' && me < bd * 0.5))) return false
    fleet.duelNow = true
    fleet.duelStart ??= fleet.count
    rival.duelStart ??= rival.count
    // Rakibin çevresinde döner (çarpışmaz).
    fleet.angle += worldDt * 0.6
    vD.copy(rival.pos)
    vD.x += Math.cos(fleet.angle) * 38
    vD.z += Math.sin(fleet.angle) * 38
    this.seekFleet(fleet, vD, worldDt, 26)
    const key = [fa, rival.faction].sort().join('|')
    if (!this.duelSeen.has(key) && fleet.pos.distanceTo(this.pos) < 700) {
      this.duelSeen.add(key)
      // Gözünün önündeyse (400) ırkları tanırsın ve haber gelir; uzaktaysa yalnız tanıdığın ırklar için.
      if (fleet.pos.distanceTo(this.pos) < 400) {
        this.meetRace(fa, 'Filoları başka bir ırkla çatışırken gördün.')
        this.meetRace(rival.faction, 'Filoları başka bir ırkla çatışırken gördün.')
        this.toast(`${factionName(fa)} ve ${factionName(rival.faction)} filoları birbirine girdi!`)
      }
      if (this.knownRace(fa) && this.knownRace(rival.faction)) this.feed('⚔', `${factionName(fa)} ile ${factionName(rival.faction)} filoları çatışıyor`, 'info')
    }
    fleet.duelT = (fleet.duelT ?? Math.random() * 0.8) - worldDt
    if (fleet.duelT > 0 || bd > 140) return true
    fleet.duelT = 0.8 + Math.random() * 0.6
    const col = WAR[fa].color
    vE.copy(rival.pos).add(vF.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(6))
    this.tracers.fire(fleet.pos, vE, col, 0.3, 0.22)
    this.fx.flash(vE, col, 2.4, 0.18)
    if (fleet.pos.distanceTo(this.pos) < 220) this.audio.laser(true)
    // İsabet: kalabalık ve güçlü filo daha sık vurur (uzak sistemlerdeki kuralla aynı oran). Batan gemiyle
    // içindeki mürettebat da ölür.
    if (Math.random() < Math.min(0.9, fleet.count * this.tierMul(fa) * 0.12)) {
      const crew = rival.crew ?? rival.count * this.shipCrew()
      rival.crew = Math.max(0, Math.round(crew - crew / Math.max(1, rival.count)))
      rival.count--
      this.fx.shipBlast(rival.pos, 1.1, col)
      if (rival.pos.distanceTo(this.pos) < 260) this.audio.boom()
      if (rival.count <= 0) {
        this.feed('✖', `${factionName(fa)}, ${factionName(rival.faction)} filosunu düşürdü`, 'info')
        this.removeFleet(rival)
      } else if (rival.count < fleet.count && rival.count <= Math.ceil((rival.duelStart ?? rival.count) / 2)) this.fleetFlee(rival, fleet)
    }
    return true
  }

  /** Bir ırkın başka bir ırka baskını bu sistemdeyse: saldıran ve savunan filolar hedef gezegenin yakınında belirir. */
  /** Gemiler ve filolar gezegenlerin içinden geçmez; yüzeyin `pad` kadar dışına itilir. */
  private keepOutOfPlanets(pos: Vector3, pad: number) {
    for (const planet of this.planets) {
      const min = planet.def.radius + pad
      const d = pos.distanceTo(planet.pos)
      if (d >= min) continue
      if (d < 1e-3) pos.y += min
      else pos.sub(planet.pos).multiplyScalar(min / d).add(planet.pos)
    }
  }

  private seekFleet(fleet: Fleet, target: Vector3, worldDt: number, speed: number) {
    const tx = target.x
    const ty = target.y
    const tz = target.z
    vA.set(tx - fleet.pos.x, ty - fleet.pos.y, tz - fleet.pos.z)
    const d = vA.length()
    if (d > 0.6) vA.multiplyScalar(1 / d)
    else vA.set(0, 0, 0)
    for (const h of this.holes) {
      if (h.kind !== 'hole') continue
      const dist = fleet.pos.distanceTo(h.pos)
      if (dist < h.rs * 2.6) {
        vB.subVectors(fleet.pos, h.pos).normalize()
        vA.addScaledVector(vB, 1.6)
      }
    }
    if (vA.lengthSq() > 0.0001) vA.normalize()
    vA.multiplyScalar(speed)
    fleet.vel.lerp(vA, 1 - Math.exp(-1.7 * Math.max(worldDt, 0.001)))
    fleet.pos.addScaledVector(fleet.vel, worldDt)
    this.keepOutOfPlanets(fleet.pos, 40)
    if (fleet.vel.lengthSq() > 0.5) {
      vB.copy(fleet.vel).normalize()
      quatFromForward(fleet.root.quaternion, vB)
    }
    fleet.root.position.copy(fleet.pos)
  }

  private updateFragments(worldDt: number) {
    const reach = 8 + this.vel.length() * worldDt * 0.25 + this.vel.length() * 0.016
    for (const frag of this.frags) {
      if (!frag.alive) continue
      frag.angle += worldDt * frag.spin
      const bob = Math.sin(this.coordTime * 0.8 + frag.phase) * 1.4
      frag.mesh.position.set(Math.cos(frag.angle) * frag.radius, frag.y + bob, Math.sin(frag.angle) * frag.radius)
      frag.mesh.rotation.y = this.coordTime * 0.5 + frag.phase
      if (frag.mesh.position.distanceTo(this.pos) < reach) {
        frag.alive = false
        frag.mesh.visible = false
        this.energy += 8
        this.addScore(12)
        this.audio.collect()
        this.spawnBoom(frag.mesh.position, 0.45, 0xffc48a)
      }
    }
  }

  private updateEnemy(e: Enemy, dt: number) {
    if (!e.alive) return
    this.burnEnemy(e, dt)
    if (!e.alive) return
    if (e.stun > 0) {
      e.stun -= dt
      e.vel.multiplyScalar(0.9)
      e.root.position.copy(e.pos)
      this.paintEnemyBar(e)
      return
    }
    vA.subVectors(this.pos, e.pos)
    const dist = Math.max(0.001, vA.length())
    vB.copy(vA).multiplyScalar(1 / dist)
    e.strafeT -= dt
    if (e.strafeT <= 0) {
      e.strafe = Math.random() < 0.5 ? -1 : 1
      e.strafeT = 1.2 + Math.random() * 1.8
    }
    vC.crossVectors(vB, WORLD_UP)
    if (vC.lengthSq() < 1e-4) vC.set(1, 0, 0)
    vC.normalize()
    if (e.fleeing) {
      this.fleeStep(e, dist, dt)
      return
    }
    const scared = e.hull < e.hullMax * 0.34 && e.role !== 'avci'
    // Rolüne göre tercih edilen uzaklık: avcı dibine girer, bombacı uzakta durur, kalkanlı orta mesafede.
    const near = e.role === 'avci' ? 12 : e.role === 'bombaci' ? 70 : 22
    const far = e.role === 'avci' ? 40 : e.role === 'bombaci' ? 120 : 74
    const mid = (near + far) / 2
    if (scared) vD.copy(vB).multiplyScalar(-1).addScaledVector(vC, e.strafe * 1.15)
    else if (dist > far) vD.copy(vB).addScaledVector(vC, e.strafe * 0.7)
    else if (dist < near) vD.copy(vB).multiplyScalar(-1).addScaledVector(vC, e.strafe)
    else vD.copy(vC).multiplyScalar(e.strafe).addScaledVector(vB, (dist - mid) * 0.035)
    // Açık kara delikten kaçınır (açan da dahil): yakındaysa dümen dışarı kırılır; yine de içine düşen parçalanır.
    for (const well of this.enemyWells) {
      if (!well.alive) continue
      vO4.subVectors(e.pos, well.pos)
      const wd = vO4.length()
      // Kendi tarafının kara deliğini görür: 45 birimden itibaren dümen kırar, yakınsa tam gaz uzaklaşır.
      if (wd < 45 && wd > 0.01) vD.addScaledVector(vO4.normalize(), ((45 - wd) / 45) * 6)
    }
    if (vD.lengthSq() < 1e-6) vD.copy(vB)
    vD.normalize()
    const uniMul = UNIVERSES[this.universeId].enemyMul
    const roleSpeed = e.role === 'avci' ? 1.6 : e.role === 'bombaci' ? 0.75 : e.role === 'kalkan' ? 0.85 : 1
    e.vel.addScaledVector(vD, (40 + e.threat * 6) * uniMul * roleSpeed * dt)
    const maxS = (34 + e.threat * 6) * roleSpeed
    if (e.vel.length() > maxS) e.vel.setLength(maxS)
    e.vel.multiplyScalar(Math.max(0, 1 - dt * 0.12))
    e.pos.addScaledVector(e.vel, dt)
    const keep = e.giant ? 16 : 7
    if (dist < keep) e.pos.addScaledVector(vB, -(keep - dist) * 0.45)
    this.keepOutOfPlanets(e.pos, e.giant ? 14 : 6)
    // Atışa hazırlanırken (sıra gelince) burnunu sana çevirir: çevrende dönen gemi de ateş eder.
    // Dönüş yumuşak: düzenden çıkan gemi burnunu birden çevirmez, kavis çizerek döner.
    if (e.cool < 0.55 && dist < 165 && !e.drone) quatFromForward(qA, vO4.copy(vD).lerp(vB, 0.85).normalize())
    else quatFromForward(qA, vD)
    e.quat.slerp(qA, 1 - Math.exp(-(e.role === 'avci' ? 7 : 4.5) * dt))
    e.root.position.copy(e.pos)
    if (e.flashT > 0) {
      e.flashT -= dt
      e.root.position.x += Math.sin(this.clockT * 48) * 0.18
      e.root.position.y += Math.cos(this.clockT * 53) * 0.12
    }
    e.root.quaternion.copy(e.quat)
    this.paintEnemyBar(e)
    this.damageTrail(e, e.pos, e.hull / e.hullMax, dt, e.giant ? 1.8 : 1)
    if (e.bubble) {
      // Kalkanlı: kalkan küresi kalkan bittikçe söner; yavaşça yeniden dolar.
      const k = e.shieldMax > 0 ? e.shield / e.shieldMax : 0
      e.bubble.visible = k > 0.02
      ;(e.bubble.material as MeshBasicMaterial).opacity = 0.1 + 0.25 * k + (e.flashT > 0 ? 0.3 : 0)
      if (e.flashT <= 0) e.shield = Math.min(e.shieldMax, e.shield + e.shieldMax * 0.04 * dt)
    }
    e.cool -= dt
    shipForward(e.quat, vE)
    if (e.cool <= 0 && dist < 165 && (e.attack === 'well' || e.attack === 'gate' || vE.dot(vB) > 0.8)) {
      this.enemyShoot(e, dist)
      const pause = (e.attack === 'well' || e.attack === 'gate' ? 5.1 : e.attack === 'homing' ? 2.1 : e.attack === 'goo' ? 2.4 : 1.3) * (e.role === 'avci' ? 0.55 : e.role === 'bombaci' ? 1.4 : 1)
      e.cool = (pause + Math.random() * 0.6) * (e.giant ? 1.45 : 1) - e.threat * 0.08
    }
  }

  /** Bozgun: kaybettiğini anlayan filo kaçar. Eğitimde (rehber sürerken), eğitim gemilerinde ve görev
   *  savaşlarında olmaz. Kalanlar azaldıysa (≤ üçte bir) ya da son gemi ağır hasarlıysa ve sen ayaktaysan. */
  private routCheck() {
    if (this.routed || this.enemies.length < 2) return
    if (this.save.settings.guide && !this.tutorialAt('avlu')) return
    if (this.garibanFight || this.scoutFight) return
    const left = this.enemies.filter((e) => e.alive)
    if (!left.length || left.some((e) => e.small || e.drone)) return
    if (this.hull < this.hullMax * 0.3) return
    const total = this.enemies.length
    const hurt = left.reduce((a, e) => a + e.hull / Math.max(1, e.hullMax), 0) / left.length
    const lose = (total >= 3 && left.length / total <= 0.34 && hurt < 0.75) || (left.length === 1 && hurt < 0.45)
    if (!lose) return
    this.routed = true
    for (const e of left) e.fleeing = true
    const who = this.combatFaction ? factionName(this.combatFaction) : 'Düşman'
    this.toast(`${who} kaybettiğini anladı: kalan ${left.length} gemi kaçıyor! Yetişip düşür ya da bırak gitsin.`)
    this.feed('⇢', `${who} filosu bozguna uğradı`, 'good')
  }

  routed = false
  lureNoted = false
  foeWinning = false
  /** Kaçan düşmanın sığınağı: bu sistemde taretli üssü olan gezegen (en yakın). */
  private fleeHaven(): Planet | null {
    const f = this.combatFaction
    if (!f) return null
    let best: Planet | null = null
    let bd = 700
    for (const c of Object.values(this.colonies)) {
      if (!c || c.owner !== f || c.universe !== this.universeId || !c.turrets?.length) continue
      const pl = this.planetOf(c)
      if (!pl) continue
      const d = pl.pos.distanceTo(this.pos)
      if (d < bd) {
        bd = d
        best = pl
      }
    }
    return best
  }

  /** Kaçan gemi: senden uzağa tam gaz, ara ara yan kırar; ~330 birim uzaklaşınca kurtulur. */
  private fleeStep(e: Enemy, dist: number, dt: number) {
    vD.copy(vB).multiplyScalar(-1).addScaledVector(vC, e.strafe * 0.45)
    // Kendi sistemlerindeyse taretli üslerine kaçar (seni taretlerin menziline çeker); varınca orada döner, savaşır.
    const haven = this.fleeHaven()
    if (haven) {
      vO5.subVectors(haven.pos, e.pos)
      const hd = vO5.length()
      if (hd < haven.def.radius + 70) {
        e.fleeing = false
        e.lured = true
        if (!this.lureNoted) {
          this.lureNoted = true
          this.toast(`${this.combatFaction ? factionName(this.combatFaction) : 'Düşman'} seni ${haven.def.name} üssünün taretlerine çekti!`)
        }
        return
      }
      vD.copy(vO5.multiplyScalar(1 / Math.max(1, hd))).addScaledVector(vC, e.strafe * 0.25)
    }
    for (const well of this.enemyWells) {
      if (!well.alive) continue
      vO4.subVectors(e.pos, well.pos)
      const wd = vO4.length()
      if (wd < 45 && wd > 0.01) vD.addScaledVector(vO4.normalize(), ((45 - wd) / 45) * 6)
    }
    vD.normalize()
    const roleSpeed = e.role === 'avci' ? 1.6 : e.role === 'bombaci' ? 0.75 : e.role === 'kalkan' ? 0.85 : 1
    const maxS = (34 + e.threat * 6) * roleSpeed * 1.45
    e.vel.addScaledVector(vD, (60 + e.threat * 8) * dt)
    if (e.vel.length() > maxS) e.vel.setLength(maxS)
    e.pos.addScaledVector(e.vel, dt)
    this.keepOutOfPlanets(e.pos, e.giant ? 14 : 6)
    quatFromForward(e.quat, vO4.copy(e.vel).normalize())
    e.root.position.copy(e.pos)
    e.root.quaternion.copy(e.quat)
    this.paintEnemyBar(e)
    this.damageTrail(e, e.pos, e.hull / e.hullMax, dt, e.giant ? 1.8 : 1)
    if (dist > 330) {
      e.alive = false
      e.escaped = true
      e.root.visible = false
      this.feed('⇢', `${this.combatFaction ? factionName(this.combatFaction) : 'Düşman'} gemisi kaçıp kurtuldu`, 'info')
      if (this.enemies.every((en) => !en.alive)) {
        this.toast('Kalanlar kaçtı. Meydan senin.')
        this.winCombat()
      }
    }
  }

  /** Hasarlı gemiden ateş ve duman izi: gövde %50'nin altında başlar, azaldıkça yoğunlaşır. */
  private damageTrail(o: { smokeT?: number }, at: Vector3, frac: number, dt: number, size = 1) {
    if (frac >= 0.5 || frac <= 0) return
    o.smokeT = (o.smokeT ?? 0) - dt
    if (o.smokeT > 0) return
    const bad = 1 - frac / 0.5
    o.smokeT = 0.22 - bad * 0.12
    this.fx.puff(at, 0x2a2624, 1, 0.9 * size + bad * 0.6, 1.3, undefined, false)
    if (bad > 0.35 || Math.random() < 0.5) this.fx.puff(at, 0xff7a2a, 1, 0.55 * size, 0.35, undefined, true)
  }

  shipShake = 0
  private playerSmoke = { smokeT: 0 }

  private paintEnemyBar(e: Enemy) {
    if (!e.bar) return
    const ctx = e.bar.userData.ctx as CanvasRenderingContext2D | null
    const tex = e.bar.userData.tex as { needsUpdate: boolean } | undefined
    if (!ctx || !tex) return
    paintBar(ctx, tex, e.hull / Math.max(1, e.hullMax), e.shield / Math.max(1, e.shieldMax))
  }

  private enemyShoot(e: Enemy, dist: number) {
    if (e.drone) return
    if (e.attack === 'well') {
      this.openEnemyWell(e)
      return
    }
    if (e.attack === 'gate') {
      this.openEnemyGate(e)
      return
    }
    // Eşlik gemileri de hedef olur (ekip onların içinde taşınır).
    const esc = this.escorts.length && Math.random() < 0.3 ? this.escorts[Math.floor(Math.random() * this.escorts.length)] : null
    if (esc && esc.visible) {
      vG.subVectors(esc.position, e.pos)
      vG.x += (Math.random() - 0.5) * 3
      vG.y += (Math.random() - 0.5) * 2
      if (vG.lengthSq() > 1e-4) {
        vG.normalize()
        this.spawnShot(false, e.pos, vG, (8 + e.threat * 3) * this.threatMul(), 'bolt')
        this.audio.laser(true)
        return
      }
    }
    const miss = lerp(1.45, 1.05, smoothstep(0, 80, this.properTime))
    const err = (e.attack === 'bolt' ? 7.5 - e.threat * 1.2 : 2.4) * miss
    const fan = e.giant && (e.attack === 'bolt' || e.attack === 'homing') ? 3 : 1
    const dmg = (e.attack === 'goo' ? 6 : 8 + e.threat * 3) * (e.giant ? 1.45 : 1) * (e.small ? 0.45 : 1) * this.threatMul()
    for (let i = 0; i < fan; i++) {
      vF.copy(this.pos).addScaledVector(this.vel, e.attack === 'bolt' ? dist / 128 : 0)
      vF.x += (Math.random() - 0.5) * err + (i - (fan - 1) / 2) * 6
      vF.y += (Math.random() - 0.5) * err * 0.6
      vF.z += (Math.random() - 0.5) * err
      vG.subVectors(vF, e.pos)
      if (vG.lengthSq() < 1e-4) continue
      vG.normalize()
      this.spawnShot(false, e.pos, vG, dmg, e.attack === 'homing' || e.attack === 'goo' ? e.attack : 'bolt')
    }
    // Düşman atışı da görünür: namlu ışığı (ırk renginde).
    this.fx.flash(e.pos, this.combatFaction ? WAR[this.combatFaction].color : 0xff6a4a, e.giant ? 3 : 1.6, 0.08)
    this.audio.laser(true)
  }

  openEnemyWell(e: Enemy) {
    const slot = this.enemyWells.find((well) => !well.alive)
    if (!slot) return
    vA.subVectors(this.pos, e.pos)
    if (vA.lengthSq() < 1) vA.set(0, 0, -1)
    vA.normalize()
    slot.owner = e
    // Kara delik sana yakın açılır (12 birim önünde), kendi filosundan uzakta: amiral gemisi kendi tuzağına koşmaz.
    const gap = e.pos.distanceTo(this.pos)
    slot.pos.copy(e.pos).addScaledVector(vA, Math.max(18, gap - 12))
    slot.life = 4.5
    this.toast(`⚠ ${this.combatFaction ? factionName(this.combatFaction) : 'Amiral'} kara delik açtı! Olay ufkuna düşen parçalanır — uzaklaş.`)
    slot.alive = true
    slot.size = 1
    slot.mesh.visible = true
    slot.mesh.position.copy(slot.pos)
    this.audio.warning()
  }

  private updateShots(dt: number) {
    for (const shot of this.shots) {
      if (!shot.alive) continue
      shot.prev.copy(shot.pos)
      shot.pos.addScaledVector(shot.vel, dt)
      shot.age += dt
      if (shot.range !== undefined) shot.dist = (shot.dist ?? 0) + shot.vel.length() * dt
      // Roket ve güdümlü füzeler arkasında duman izi bırakır.
      if ((shot.kind === 'rocket' || shot.kind === 'homing' || shot.kind === 'flak') && Math.floor(shot.age / 0.035) !== Math.floor((shot.age - dt) / 0.035)) {
        // Füze: koyu duman izi + alev çekirdeği; flak: kısa sıcak iz.
        if (shot.kind !== 'flak') this.fx.puff(shot.prev, shot.friendly ? 0x8a8680 : 0x6a4a44, 1, 1.2, 1.1)
        this.fx.flash(shot.prev, shot.kind === 'flak' ? 0xff9a50 : 0xffa040, shot.kind === 'flak' ? 0.8 : 1.4, 0.07)
      }
      if (shot.kind === 'rocket' || (!shot.friendly && (shot.kind === 'homing' || shot.kind === 'goo'))) {
        let target: Enemy | null = null
        if (shot.friendly) {
          // Normal modda roket yalnız F ile kilitlenince güdümlü; kolay modda en yakına kendisi döner.
          let bestD = this.save.settings.easy ? 240 : -1
          // Güdümlü roket önce kilitli hedefe gider.
          if (this.lockOn && this.pickedTarget?.alive) {
            target = this.pickedTarget
            bestD = -1
          }
          for (const e of this.enemies) {
            if (bestD < 0) break
            if (!e.alive) continue
            const d = e.pos.distanceTo(shot.pos)
            if (d < bestD) {
              target = e
              bestD = d
            }
          }
        }
        if (shot.friendly && target) {
          // Güdümlü roket: hedefin gideceği yere döner (dönüş hızı sınırlı: çok çevik hedef yine sıyırabilir).
          const sp = Math.max(60, shot.vel.length())
          const d = target.pos.distanceTo(shot.pos)
          vB.copy(target.pos).addScaledVector(target.vel, Math.min(1.2, d / sp)).sub(shot.pos)
          if (vB.lengthSq() > 0.01) {
            vB.normalize()
            const turn = (this.lockOn ? 4.2 : 2.4) * dt
            vC.copy(shot.vel).normalize()
            const ang = vC.angleTo(vB)
            if (ang > 1e-4) vC.lerp(vB, Math.min(1, turn / ang)).normalize()
            const cap = shot.cap ?? 170
            shot.vel.copy(vC).multiplyScalar(Math.min(cap, sp + 80 * dt))
          }
          vB.set(0, 0, 0)
        } else if (!shot.friendly) vB.subVectors(this.pos, shot.pos)
        else vB.set(0, 0, 0)
        if (vB.lengthSq() > 1) {
          vB.normalize()
          const fast = !shot.friendly && shot.kind === 'homing' ? Math.min(1.6, this.vel.length() / 120) : 0
          const steer = (shot.kind === 'goo' ? 26 : shot.kind === 'rocket' ? 90 : 48) * (1 + fast * 0.6)
          shot.vel.addScaledVector(vB, steer * dt)
          const cap = shot.cap ?? (shot.kind === 'goo' ? 46 : shot.kind === 'rocket' ? 170 : 96)
          if (shot.vel.length() > cap) shot.vel.setLength(cap)
        }
      }
      shot.mesh.position.copy(shot.pos)
      if (shot.vel.lengthSq() > 0.01) shot.mesh.lookAt(vA.copy(shot.pos).add(shot.vel))
      // Menziller: oyuncunun silahları ~130–260 birim; taretlerin flak mermisi ~350 (taret seni önce vurur).
      const life =
        shot.kind === 'goo' ? 3.5 : shot.kind === 'flak' ? 1.55 : shot.kind === 'homing' ? 2.6 : shot.kind === 'rocket' ? 1.6 : shot.kind === 'pellet' ? 0.55 : shot.kind === 'laser' || shot.kind === 'chain' ? 0.62 : shot.kind === 'plasma' ? 1.1 : 1.45
      if (shot.range !== undefined ? (shot.dist ?? 0) > shot.range || shot.age > 4 : shot.age > life) {
        // Füze menzilinin sonunda havada patlar (sessizce kaybolmaz); geniş başlık çevresini de vurur.
        if (shot.kind === 'rocket' && shot.friendly) {
          this.fx.shipBlast(shot.pos, 0.7 * this.rocketBlast, 0xff8a3a)
          this.audio.boom()
          if (this.rocketBlast > 1) {
            const r = 12 * this.rocketBlast
            this.fx.wave(shot.pos, 0xffb070, r, 0.5)
            for (const e of this.enemies) {
              if (!e.alive) continue
              const d = e.pos.distanceTo(shot.pos)
              if (d < r) this.rocketHit(e, shot.dmg * 0.6 * (1 - (d / r) * 0.5))
            }
          }
        }
        this.killShot(shot)
        continue
      }
      // Yerdeki hedefler ve gezegen ilk karelerden itibaren denetlenir (yakın hedefte hızlı lazer içinden geçmesin).
      if (shot.friendly && (this.hitOutpost(shot) || this.hitNatives(shot))) {
        this.killShot(shot)
        continue
      }
      if (shot.age < 0.04 && !this.shotPlanet(shot)) continue
      // Gezegene çarpan mermi içinden geçmez: yere vurur; füze ve plazma patlayıp alev alır.
      {
        const ground = this.shotPlanet(shot)
        if (ground) {
          if (shot.friendly) this.groundBlast(shot, ground)
          else this.fx.flash(shot.pos, 0xffb070, 1.2, 0.15)
          this.killShot(shot)
          continue
        }
      }
      if (shot.friendly && !this.fighting() && this.fleets.length && this.shootFleet(shot)) {
        this.killShot(shot)
        continue
      }
      if (shot.friendly && this.enemies.length) {
        let hit: Enemy | null = null
        let weak = false
        let best = 99
        for (const e of this.enemies) {
          if (!e.alive) continue
          const bodyR = e.giant ? 2.6 * e.scale : 3.4
          const bodyD = distPointSeg(e.pos, shot.prev, shot.pos)
          if (e.weak) {
            e.root.updateWorldMatrix(true, true)
            e.weak.getWorldPosition(vC)
            const weakD = distPointSeg(vC, shot.prev, shot.pos)
            if (weakD < 0.7 * e.scale && weakD < best) {
              hit = e
              weak = true
              best = weakD
              continue
            }
          }
          if (!weak && bodyD < bodyR && bodyD < best) {
            hit = e
            weak = false
            best = bodyD
          }
        }
        if (hit) {
          this.hurtEnemy(hit, shot.dmg * (weak ? 2.7 : 1))
          this.impactFx(shot.kind, hit.pos, shot.pos)
          if (shot.kind === 'rocket') {
            // Roket büyük patlar: ateş topu + çevresindekilere de hasar.
            this.fx.shipBlast(shot.pos, 1.1, 0xff8a3a)
            this.fx.wave(shot.pos, 0xffb070, 14, 0.5)
            this.trauma = Math.min(0.6, this.trauma + 0.12)
            const r = 12 * this.rocketBlast
            if (this.rocketBlast > 1) this.fx.wave(shot.pos, 0xffd090, r, 0.45)
            if (hit.alive) this.igniteEnemy(hit, shot.dmg)
            for (const other of this.enemies) {
              if (!other.alive || other === hit) continue
              if (other.pos.distanceTo(hit.pos) < r) this.rocketHit(other, shot.dmg * 0.6)
            }
          }
          if (shot.kind === 'plasma') {
            this.fx.flash(shot.pos, 0x9affd0, 5, 0.3)
            this.fx.puff(shot.pos, 0x6affb0, 5, 1.6, 0.7, undefined, true)
            const splash = this.originId === 'gliese' ? 8 : 6
            for (const other of this.enemies) {
              if (!other.alive || other === hit) continue
              if (other.pos.distanceTo(hit.pos) < splash) this.hurtEnemy(other, shot.dmg * 0.45)
            }
          }
          if (shot.kind === 'chain' && shot.hops > 1) {
            let next: Enemy | null = null
            let nextD = 42
            for (const other of this.enemies) {
              if (!other.alive || other === hit) continue
              const d = other.pos.distanceTo(hit.pos)
              if (d < nextD) {
                next = other
                nextD = d
              }
            }
            if (next) {
              this.zap(hit.pos, next.pos, 0xb8e6ff)
              vG.subVectors(next.pos, hit.pos)
              if (vG.lengthSq() > 0.01) {
                vG.normalize()
                this.spawnShot(true, hit.pos, vG, shot.dmg * 0.72, 'chain', shot.hops - 1)
              }
            }
          }
          this.killShot(shot)
        }
      } else if (!shot.friendly && distPointSeg(this.pos, shot.prev, shot.pos) < (shot.kind === 'goo' ? 2.3 : shot.kind === 'flak' ? 3.6 : 1.85)) {
        if (shot.kind === 'flak') {
          // Flak yakınında patlar: şarapnel bulutu.
          this.fx.flash(shot.pos, 0xffb060, 4, 0.18)
          this.fx.puff(shot.pos, 0x4a4440, 6, 1.6, 0.9)
          this.sparks.burst(shot.pos, 0xffc070, 10, 9, 0.5)
        }
        this.hurtPlayer(shot.dmg)
        if (shot.kind === 'goo') this.vel.multiplyScalar(0.62)
        this.killShot(shot)
      } else if (!shot.friendly && this.escorts.length) {
        for (let i = 0; i < this.escorts.length; i++) {
          const es = this.escorts[i]
          if (!es.visible || distPointSeg(es.position, shot.prev, shot.pos) > 1.6) continue
          es.userData.hull = ((es.userData.hull as number) ?? 70) - shot.dmg
          this.fx.flash(es.position, 0xff7a3a, 1.6, 0.15)
          this.killShot(shot)
          if ((es.userData.hull as number) <= 0) this.loseEscort(i, 'Eşlik gemin düşürüldü.')
          break
        }
      }
    }
  }

  private hurtPlayer(dmg: number, quiet = false) {
    if (this.god) return
    // Kaçınma taklası sırasında mermiler sıyırır.
    if (this.dodgeT > 0 && this.layer === 'ship') return
    if (!quiet) this.hitCd = 2.25
    const shieldBefore = this.shield
    if (this.shield > 0) {
      this.shield -= dmg
      if (this.shield < 0) {
        this.hull += this.shield
        this.shield = 0
      }
      if (!quiet) {
        this.shieldFlash = 1
        this.hurtV = Math.max(this.hurtV, shieldBefore > dmg ? 0.4 : 0.75)
        this.audio.hit(true)
      }
    } else {
      this.hull -= dmg
      if (!quiet) {
        this.hurtV = 1
        this.audio.hit(false)
      }
    }
    if (!quiet) this.trauma = Math.min(1, this.trauma + 0.42)
    if (!quiet && this.layer === 'ship') this.shipShake = Math.min(1, this.shipShake + (shieldBefore > 0 ? 0.45 : 0.85))
    if (!quiet && this.layer === 'ship') {
      // Gemiye isabet belirgin: kıvılcım, ışık ve kırmızı hasar sayısı.
      this.fx.flash(this.pos, shieldBefore > 0 ? 0x7ad7ff : 0xff5a3a, 3, 0.2)
      if (shieldBefore <= 0) this.fx.debris(this.pos, vU.set(0, 1, 0), 0x4a4a50, 4, 6, 0.8, 'metal')
      this.floatDamage(vU.copy(this.pos).add(vV.set(0, 1.6, 0)), dmg, 'hurt')
    }
    if (this.hull <= 0) {
      this.hull = 0
      this.lose('combat')
    }
  }

  /** Roket sıçraması: hasar + (yanıcı başlıkta) tutuşma. */
  private rocketHit(e: Enemy, dmg: number) {
    this.hurtEnemy(e, dmg)
    if (e.alive) this.igniteEnemy(e, dmg)
  }

  /** Yanıcı başlık: düşman gemi 2 sn hafifçe yanar (vuruş başına küçük bir pay). */
  private igniteEnemy(e: Enemy, dmg: number) {
    if (this.rocketBurn <= 0) return
    e.burnDps = Math.max(e.burnT && e.burnT > 0 ? (e.burnDps ?? 0) : 0, dmg * 0.07 * this.rocketBurn)
    e.burnT = BURN_TIME
    e.burnTick = e.burnTick ?? 0
  }

  /** Yanan düşman: her yarım saniyede küçük hasar ve alev. */
  private burnEnemy(e: Enemy, dt: number) {
    if (!e.burnT || e.burnT <= 0) return
    e.burnT -= dt
    e.burnTick = (e.burnTick ?? 0) - dt
    if (Math.random() < dt * 14) this.fx.puff(e.pos, Math.random() < 0.5 ? 0xff8a2a : 0xffc040, 1, 0.9, 0.4, undefined, true)
    if (e.burnTick > 0) return
    e.burnTick = 0.5
    const keep = this.trauma
    this.hurtEnemy(e, (e.burnDps ?? 0) * 0.5)
    // Yanma vuruşu ekranı sarsmaz (yalnız gerçek isabet sarsar).
    if (e.alive) this.trauma = keep
    if (e.burnT <= 0) e.burnDps = 0
  }

  private hurtEnemy(e: Enemy, dmg: number) {
    if (e.shield > 0) {
      e.shield -= dmg
      if (e.shield < 0) {
        e.hull += e.shield
        e.shield = 0
      }
    } else e.hull -= dmg
    e.flashT = 0.16
    e.bodyFlash()
    this.floatDamage(e.pos, dmg)
    this.hitMark = 0.18
    this.trauma = Math.min(0.45, this.trauma + 0.1)
    if (e.hull <= 0) {
      e.alive = false
      e.root.visible = false
      this.spawnBoom(e.pos, e.giant ? 2.4 : 1.4, 0xff6644)
      this.fx.shipBlast(e.pos, e.giant ? 3.6 : e.small ? 1.3 : 2)
      if (e.drone) this.droneKills++
      // Yakındaki düşmanlar patlamadan pay alır (zincirleme patlamalar).
      for (const o of this.enemies) if (o !== e && o.alive && o.pos.distanceTo(e.pos) < (e.giant ? 14 : 7)) this.hurtEnemy(o, e.giant ? 30 : 10)
      this.dropLoot(e.pos, e.small ? 12 : Math.round((14 + e.threat * 6) * (e.giant ? 2.5 : 1)), e.small ? 2 : e.giant ? 6 : 3)
      if (this.combatFaction && !e.human) this.crewFall(e.pos, this.combatFaction, e.small ? 1 : e.giant ? 4 : 2)
      this.kills++
      this.addScore(45)
      this.audio.boom()
      this.trauma = Math.min(1, this.trauma + 0.18)
      if (this.enemies.every((en) => !en.alive)) this.winCombat()
    }
  }

  private updateBooms(dt: number) {
    for (const b of this.booms) {
      if (!b.alive) continue
      b.age += dt
      const pos = b.positions
      const vel = b.vels
      for (let i = 0; i < pos.length; i += 3) {
        pos[i] += vel[i] * dt
        pos[i + 1] += vel[i + 1] * dt
        pos[i + 2] += vel[i + 2] * dt
      }
      b.points.geometry.attributes.position.needsUpdate = true
      const k = 1 - b.age / b.life
      b.mat.opacity = Math.max(0, k)
      b.sprite.scale.setScalar(1.2 + b.age * 8)
      b.spriteMat.opacity = Math.max(0, k * 0.8)
      if (b.age >= b.life) {
        b.alive = false
        b.points.visible = false
        b.sprite.visible = false
      }
    }
  }

  private updateCamera(dt: number) {
    if (this.photo) {
      this.photoCamera()
      return
    }
    const flight = this.mode === 'map' || this.mode === 'combat' || this.mode === 'upgrade' || this.mode === 'pause'
    if (this.mode === 'select' || !flight) return
    const onFoot = this.layer === 'foot' && !(this.mode === 'combat' || (this.mode === 'pause' && this.pausedFrom === 'combat'))
    if (this.cine || this.fall) return
    if (onFoot && this.footPlanet) {
      this.footCamera(dt)
      return
    }
    const cockpit = this.camMode === 'cockpit' && this.mode !== 'upgrade'
    shipForward(this.quat, vB)
    shipUp(this.quat, vC)
    const coarse = this.mobileCam || COARSE.matches || window.innerWidth < 820
    if (cockpit) {
      // Kokpit: kamera pilotun gözünde, gemiye kilitli (gecikme yok: iç mekân kameradan kaçmaz).
      vA.copy(this.pos).addScaledVector(vB, 0.22).addScaledVector(vC, 0.36)
      this.camera.position.copy(vA)
      this.camera.quaternion.copy(this.quat)
      this.camQ.copy(this.quat)
    } else {
      // Kovalama kamerası: geminin yönelimini yumuşakça izleyen bir "kamera yönelimi" (camQ) tutulur;
      // kamera her zaman tam o yönelimin arkasında sabit uzaklıkta durur. Ani dönüşte konum sıçramaz,
      // kamera titremez; sadece dönüş biraz gecikmeyle (yumuşak) izlenir.
      if (this.snapCamera) this.camQ.copy(this.quat)
      else this.camQ.slerp(this.quat, 1 - Math.exp(-(coarse ? 4.2 : 5.5) * dt))
      const want = clamp((coarse ? 14 : 9) + this.vel.length() * (coarse ? 0.045 : 0.03), coarse ? 14 : 9, coarse ? 26 : 16)
      this.camDist = this.snapCamera ? want : this.camDist + (want - this.camDist) * (1 - Math.exp(-3 * dt))
      const dist = this.camDist
      shipForward(this.camQ, vB)
      shipUp(this.camQ, vC)
      vD.copy(vB).multiplyScalar(-dist).addScaledVector(vC, dist * 0.18)
      if (Math.abs(this.shipOrbitYaw) + Math.abs(this.shipOrbitPitch) > 0.002) {
        // Gemi çevresinde yörünge: ofseti kameranın yukarı ve sağ ekseninde döndür.
        shipRight(this.camQ, vF)
        vD.applyAxisAngle(vC, this.shipOrbitYaw).applyAxisAngle(vF.applyAxisAngle(vC, this.shipOrbitYaw), this.shipOrbitPitch)
      }
      this.camera.position.copy(this.pos).add(vD)
      vE.copy(this.pos).addScaledVector(vB, coarse ? 0.25 : 0.55)
      this.camUp.copy(vC)
      this.camera.up.copy(vC)
      this.camera.lookAt(vE)
    }
    this.snapCamera = false
    const targetFov = clamp(62 + this.vel.length() * 0.03 + (this.boosting ? 2 : 0) + this.trauma * 2 + this.recoil * 3, 62, 74) + (this.sonicT > 0 && this.layer === 'ship' ? 9 * Math.min(1, this.sonicT / 0.8) : 0)
    this.camera.fov += (targetFov - this.camera.fov) * (1 - Math.exp(-6 * dt))
    this.camera.updateProjectionMatrix()
    if (this.trauma > 0) {
      this.trauma = Math.max(0, this.trauma - dt * 1.7)
      const s = this.trauma * this.trauma
      this.camera.position.x += (Math.random() - 0.5) * s * 0.18
      this.camera.position.y += (Math.random() - 0.5) * s * 0.18
      if (!cockpit) this.camera.lookAt(vE)
    }
    if (this.shipShake > 0) {
      // İsabet sarsıntısı: gemi gövdesi (ve kokpit içi) belirgin biçimde sarsılır.
      this.shipShake = Math.max(0, this.shipShake - dt * 2.4)
      const s = this.shipShake * this.shipShake
      const r = this.visual.root
      r.position.x += (Math.random() - 0.5) * s * (cockpit ? 0.05 : 0.5)
      r.position.y += (Math.random() - 0.5) * s * (cockpit ? 0.05 : 0.5)
      qF.setFromEuler(eTmp.set((Math.random() - 0.5) * s * 0.16, (Math.random() - 0.5) * s * 0.1, (Math.random() - 0.5) * s * 0.22))
      r.quaternion.multiply(qF)
      if (cockpit) {
        qF.setFromEuler(eTmp.set((Math.random() - 0.5) * s * 0.03, (Math.random() - 0.5) * s * 0.03, (Math.random() - 0.5) * s * 0.05))
        this.camera.quaternion.multiply(qF)
      }
    }
    if (this.layer === 'ship' && (this.mode === 'map' || this.mode === 'combat')) {
      shipForward(this.quat, vF)
      vG.copy(this.pos).addScaledVector(vF, -1.6)
      for (const es of this.escorts) if (es.visible) this.damageTrail(es.userData as { smokeT?: number }, es.position, ((es.userData.hull as number) ?? 70) / 70, dt, 0.7)
    }
    this.cockpitFx(cockpit)
  }

  ckYaw = 0
  ckPitch = 0
  ckKick = 0
  ckFire = [0, 0]

  /** Kokpit içi canlılık: kumanda kolları dönüşe göre eğilir, eller onlarla gider, ateşte geri teper, düğmeler yanıp söner. */
  private cockpitFx(on: boolean) {
    const ck = this.visual?.cockpit
    if (!on || !ck?.visible) return
    const dt = 1 / 60
    const yaw = clamp(this.input.mouseX * 0.04 + this.input.stickX, -1, 1)
    const pitch = clamp(this.input.mouseY * 0.04 - this.input.stickY * 0.5, -1, 1)
    this.ckYaw += (yaw - this.ckYaw) * 0.18
    this.ckPitch += (pitch - this.ckPitch) * 0.18
    const firing = this.input.mouseDown || this.input.touchFire
    if (firing) this.ckKick = Math.min(1, this.ckKick + 0.5)
    this.ckKick = Math.max(0, this.ckKick - dt * 6)
    const sticks = ck.userData.sticks as Group[] | undefined
    const arms = ck.userData.arms as Group[] | undefined
    sticks?.forEach((st, i) => {
      st.rotation.z = -this.ckYaw * 0.35
      st.rotation.x = this.ckPitch * 0.3 + (i === 1 ? this.ckKick * 0.12 : 0)
    })
    arms?.forEach((arm, i) => {
      const side = i === 0 ? -1 : 1
      arm.position.set(side * 0.17 - this.ckYaw * 0.03, 0.25 - this.ckPitch * 0.02, -0.56 + this.ckKick * 0.025)
      arm.rotation.set(0.95 + this.ckPitch * 0.12, side * 0.45, -this.ckYaw * 0.25)
    })
    const guns = ck.userData.guns as Group[] | undefined
    const flashes = ck.userData.flashes as Sprite[] | undefined
    guns?.forEach((gun, i) => {
      this.ckFire[i] = Math.max(0, this.ckFire[i] - dt * 9)
      gun.position.z = -0.9 + this.ckFire[i] * 0.06
      const f = flashes?.[i]
      if (f) {
        ;(f.material as SpriteMaterial).opacity = this.ckFire[i]
        f.scale.setScalar(0.25 + this.ckFire[i] * 0.35)
        f.material.rotation = Math.random() * 6
      }
    })
    const buttons = ck.userData.buttons as Mesh[] | undefined
    if (buttons) {
      const t = this.clockT
      buttons.forEach((b, i) => {
        b.visible = Math.sin(t * (1.3 + (i % 5) * 0.7) + i * 1.7) > -0.55
      })
    }
  }

  /** Giriş, başlık ve seçim ekranı: Avlu sahnesi eski, sakin boyutuyla görünür (dev hüzmeler/hale yok). */
  private preGame() {
    return this.mode === 'intro' || this.mode === 'title' || this.mode === 'select'
  }
  private titleCalm() {
    const pre = this.preGame()
    if (this.jets) this.jets.visible = !pre && this.universeId === 'avlu'
    const giant = this.holes.find((h) => h.kind === 'hole' && h.rs > 100)
    const i = giant ? this.holes.filter((h) => h.kind === 'hole').indexOf(giant) : -1
    const disk = i >= 0 ? this.diskMeshes[i] : null
    if (disk && giant) disk.scale.setScalar(pre ? 1 : Math.max(0.5, giant.rs / 18) * 0.8)
  }

  private updateLens() {
    const u = this.lensPass.uniforms
    this.titleCalm()
    const focus = this.lensFocus()
    // Dev kara deliğin yakınında parıltı (bloom) kısılır: ışık siyah olay ufkunun içine taşmasın.
    const giant = this.holes.find((h) => h.kind === 'hole' && h.rs > 100)
    const near = giant && !this.preGame() ? clamp(1 - (this.camera.position.distanceTo(giant.pos) - giant.rs) / (giant.rs * 12), 0, 1) : 0
    this.bloom.strength = 0.4 - near * 0.3
    this.bloom.threshold = 0.84 + near * 0.1
    // Seçim ekranında mercek kapalı: karakter sahnesi bükülmesin (oyundaki mercek etkisi aynen duruyor).
    const show = focus && !(this.mode === 'intro' && this.introT < 17) && this.mode !== 'select' && !this.fall?.vig
    if (!show || !focus) {
      u.uEnabled.value = 0
      return
    }
    vA.copy(focus.pos).applyMatrix4(this.camera.matrixWorldInverse)
    if (vA.z > -0.25) {
      u.uEnabled.value = 0
      return
    }
    vB.copy(focus.pos).project(this.camera)
    u.uEnabled.value = 1
    ;(u.uBhUv.value as Vector2).set(vB.x * 0.5 + 0.5, vB.y * 0.5 + 0.5)
    u.uBhDepth.value = vB.z * 0.5 + 0.5
    const dist = Math.max(this.camera.position.distanceTo(focus.pos), 0.5)
    const half = Math.tan(MathUtils.degToRad(this.camera.fov) / 2)
    const ndcR = Math.tan(Math.atan(focus.rs / dist)) / half
    u.uBhRadius.value = ndcR * 0.5
    // Dev delik: daha güçlü bükülme ve kapkara (kenar parıltısız) olay ufku.
    const huge = focus.rs > 100
    u.uStrength.value = huge ? 11 : 6.5
    u.uRim.value = huge ? 0.08 : 0.55
    u.uAspect.value = this.camera.aspect
  }

  private refreshHud() {
    this.applyReveal()
    const r = this.pos.length()
    this.domSet('clk-local', clock(this.properTime))
    this.domSet('clk-out', clock(this.coordTime))
    this.domSet('time-ratio', `${fmt2(this.tf)}×`)
    this.domSet('world-mul', `dış dünya ×${fmt2(this.worldScale)}`)
    must<HTMLElement>('ratio-fill').style.width = `${clamp(this.tf, 0, 1) * 100}%`
    this.domSet('speed', fmt(this.vel.length()))
    this.domSet('dist', fmt(r))
    this.domSet('score', fmt(this.score))
    this.domSet('best', fmt(this.best))
    this.domSet('energy', fmt(this.energy))
    // Yayayken üst çubuk karakterin canı ("Can"), gemideyken geminin gövdesi; kalkan yalnız gemide.
    const footHud = this.layer === 'foot' && (this.mode === 'map' || this.mode === 'pause')
    document.body.classList.toggle('foot-hud', footHud)
    this.domSet('hull-lbl', footHud ? 'Can' : 'Gövde')
    this.domSet('hull-num', fmt(Math.max(0, footHud ? this.hp : this.hull)))
    this.domSet('shield-num', fmt(Math.max(0, this.shield)))
    this.domSet('vis-num', fmt(this.vis))
    must<HTMLElement>('hull-fill').style.width = `${clamp(footHud ? this.hp / this.hpMax : this.hull / this.hullMax, 0, 1) * 100}%`
    must<HTMLElement>('shield-fill').style.width = `${clamp(this.shield / this.shieldMax, 0, 1) * 100}%`
    must<HTMLElement>('vis-fill').style.width = `${clamp(this.vis, 0, 100)}%`
    this.dom.vis.classList.toggle('warm', this.vis >= 36 && this.vis < 80)
    this.dom.vis.classList.toggle('hot', this.vis >= 80)
    must<HTMLDivElement>('badge-easy').classList.toggle('hidden', !this.save.settings.easy)
    must<HTMLDivElement>('badge-stable').classList.toggle('hidden', this.stabilizeT <= 0)
    this.hurtV = Math.max(0, this.hurtV - 0.016)
    this.dom.hurt.style.opacity = String(this.hurtV)
    this.dom.grav.style.opacity = this.mode === 'map' ? String(clamp((78 - r) / 58, 0, 1) * 0.9) : '0'
    shipForward(this.quat, vA)
    shipUp(this.quat, vB)
    shipRight(this.quat, vC)
    const pitch = Math.asin(clamp(vA.y, -1, 1))
    const roll = Math.atan2(vC.y, vB.y)
    const pitchPx = clamp(-pitch, -0.7, 0.7) * 120
    this.dom.horizon.style.transform = `translateY(${pitchPx}px) rotate(${roll}rad)`
    let hot = false
    if (this.fighting()) {
      for (const e of this.enemies) {
        if (!e.alive) continue
        vD.subVectors(e.pos, this.pos)
        const d = vD.length()
        if (d < 170 && vA.dot(vD.multiplyScalar(1 / d)) > 0.985) hot = true
      }
    }
    this.dom.cross.classList.toggle('hot', hot)
    this.dom.lock.classList.toggle('hidden', this.holdPose || this.input.locked || (this.mode !== 'map' && this.mode !== 'combat'))
    let prompt = ''
    const gate = this.enemyGates.find((item) => item.alive && this.pos.distanceTo(item.pos) < 18)
    if (this.mode === 'combat') {
      const alive = this.enemies.filter((e) => e.alive).length
      if (gate) prompt = `Eşik → ${UNIVERSES[gate.to].name}`
      else prompt = this.canFlee() ? 'F — kaç' : `Düşman ${alive}`
    } else if (this.mode === 'map') {
      const near = this.nearestFleet(150)
      const lethal = this.holes.find((h) => h.kind === 'hole' && this.pos.distanceTo(h.pos) < h.rs * (h.rs > 100 ? 1.6 : 2.1))
      const throat = this.holes.find((h) => h.kind === 'worm' && this.pos.distanceTo(h.pos) < 46)
      const land = this.layer === 'ship' ? this.nearestLandable() : null
      if (this.layer === 'foot' && this.footPlanet) {
        prompt = this.footPrompt()
      } else if (this.fighting() && this.layer === 'ship') {
        const t = this.lockOn && this.pickedTarget?.alive ? this.pickedTarget : null
        const td = t ? Math.round(t.pos.distanceTo(this.pos)) : 0
        const reach = this.weapon === 'rocket' ? this.rocketRange : 200
        prompt = t ? `Kilit: ${td} uzakta${td > reach ? ' — menzil dışı, yaklaş' : ' — menzilde, ateş et'} · F — bırak · Tab — sıradaki` : 'F — hedefe kilitlen · Tab — hedef seç · R — kaçınma taklası · B — tam itki'
      } else if (lethal) prompt = 'Olay ufkuna çok yakınsın'
      else if (throat?.to) prompt = `Eşik → ${UNIVERSES[throat.to].name}`
      else if (land) {
        const lc = this.colonies[land.def.id]
        prompt = lc && lc.universe === this.universeId && this.mine(lc) ? `L — buraya in · Shift+L — üsse in · ${land.def.name}` : `L — in · ${land.def.name}`
      }
      else if (near && near.fleet.state !== 'leave') {
        const nf = near.fleet.faction
        const war = nf ? stance(this.relOf(nf)) === 'savaş' : true
        prompt = nf && !war ? `${factionName(nf)} filosu · I — konuş · ateş edersen çatışma başlar${near.fleet.hailT ? ' · seni durdurmak istiyorlar' : ''}` : `${nf ? factionName(nf) : 'Düşman'} filosu · savaştasınız: yaklaşırsan saldırır`
      }
    }
    const names = this.holes.filter((h) => h.kind === 'worm' && h.to).map((h) => UNIVERSES[h.to as UniId].name)
    const home = UNIVERSES[homeSystem(this.originId)]
    this.domSet('worm-net', names.length ? `Ağ → ${names.join(' · ')}` : '')
    this.domSet('netmap', `Ev: ${home.name}${this.isHome() ? ' · buradasın' : ''}${names.length ? ` · kapı: ${names.join(', ')}` : ''}`)
    must<HTMLElement>('home-flag').classList.toggle('hidden', !this.isHome())
    // Telefonda saatler yalnız zaman bükülürken görünür; yeteneği olmayan ırkta G/H düğmesi gizlenir.
    document.body.classList.toggle('rel', this.tf < 0.97 || this.worldScale > 1.03)
    const affordable = this.mode === 'map' && this.canUpgrade() && this.tutorialAt('upgrade')
    must<HTMLElement>('upgrade-hint').classList.toggle('hidden', !(affordable && this.layer === 'ship' && !this.fighting()))
    document.body.classList.toggle('upgrade-ready', affordable && this.nearParkedShip())
    const origin = this.origin()
    document.body.classList.toggle('no-ab1', !origin.ability)
    document.body.classList.toggle('no-ab2', !origin.ability2)
    const heatEl = must<HTMLElement>('heat')
    heatEl.classList.toggle('hidden', this.heat < 0.01)
    heatEl.classList.toggle('burn', this.burning)
    must<HTMLElement>('heat-fill').style.width = `${clamp(this.heat, 0, 1) * 100}%`
    must<HTMLElement>('heat-txt').textContent = this.burning ? 'Isı: yanıyorsun!' : `Güneş şarjı +${this.solarGain.toFixed(0)}/sn`
    must<HTMLElement>('hitmark').classList.toggle('on', this.hitMark > 0)
    this.hitMark = Math.max(0, this.hitMark - 0.016)
    this.paintLock()
    this.paintFloats()
    this.paintBase()
    const weapon = WEAPONS.find((item) => item.id === this.weapon)
    this.domSet('weapon-name', weapon?.name ?? 'Lazer')
    const landBtn = document.querySelector<HTMLButtonElement>('#touch-buttons button[data-act="land"]')
    if (landBtn) landBtn.textContent = this.layer === 'foot' ? 'Bin' : 'İn'
    this.domSet('uni-name', UNIVERSES[this.universeId].name)
    this.paintAbilities()
    this.updateLod()
    this.paintBeacons()
    this.paintRoute()
    this.paintQuestMark()
    this.paintShipMark()
    this.paintDepositMark()
    this.paintBaseMark()
    this.paintAttitude()
    if (this.dom.prompt.textContent !== prompt) this.dom.prompt.textContent = prompt
    {
      const mb = document.getElementById('memorial-play')
      if (mb) {
        const show = this.nearMemorial()
        mb.classList.toggle('hidden', !show)
        mb.classList.toggle('playing', this.memorialPlaying)
        const label = this.memorialPlaying ? '▶ Kayıt çalıyor…' : '▶ Kaseti oynat (E)'
        if (show && mb.textContent !== label) mb.textContent = label
        if (!mb.onclick) mb.onclick = (ev) => {
          ev.stopPropagation()
          this.playMemorial()
        }
      }
    }
    if (this.toastT > 0) {
      this.toastT -= 0.016
      if (this.toastT <= 0) this.dom.toast.textContent = ''
    }
    this.drawRadar()
  }

  private toggleRadar() {
    this.radarMode = this.radarMode === 'radar' ? 'system' : 'radar'
    this.audio.ui()
  }

  /** Tek bakışta sistem: yörüngeler, gezegenler, karakollar, kapılar (nereye gittikleriyle), sen ve rotan. Kuzey yukarıda. */
  private drawSystemMap() {
    const ctx = this.radar
    const w = 180
    ctx.clearRect(0, 0, w, w)
    ctx.save()
    ctx.beginPath()
    ctx.arc(90, 90, 86, 0, Math.PI * 2)
    ctx.clip()
    ctx.fillStyle = 'rgba(7,9,13,0.55)'
    ctx.fillRect(0, 0, w, w)
    const extent = Math.max(400, this.mapLimit - 900)
    const scale = 80 / extent
    const X = (p: Vector3) => 90 + p.x * scale
    const Y = (p: Vector3) => 90 + p.z * scale
    ctx.lineWidth = 1
    for (const planet of this.planets) {
      const flat = Math.hypot(planet.pos.x, planet.pos.z)
      if (flat < 1) continue
      ctx.strokeStyle = 'rgba(231,227,218,0.09)'
      ctx.beginPath()
      ctx.arc(90, 90, flat * scale, 0, Math.PI * 2)
      ctx.stroke()
    }
    for (const h of this.holes) {
      if (h.kind !== 'hole') continue
      ctx.strokeStyle = 'rgba(228,161,92,0.9)'
      ctx.beginPath()
      ctx.arc(X(h.pos), Y(h.pos), 3, 0, Math.PI * 2)
      ctx.stroke()
    }
    const target = this.waypoint()
    for (const planet of this.planets) {
      const r = Math.max(planet.def.heat ? 4 : 1.8, Math.min(6, planet.def.radius * scale * 1.6))
      ctx.fillStyle = `#${planet.def.color.toString(16).padStart(6, '0')}`
      ctx.beginPath()
      ctx.arc(X(planet.pos), Y(planet.pos), r, 0, Math.PI * 2)
      ctx.fill()
      const c = this.colonies[planet.def.id]
      if (c) {
        ctx.strokeStyle = this.mine(c) ? '#7dff8a' : '#ff5a4a'
        ctx.lineWidth = 1.6
        ctx.beginPath()
        ctx.arc(X(planet.pos), Y(planet.pos), r + 2.4, 0, Math.PI * 2)
        ctx.stroke()
        ctx.lineWidth = 1
      }
    }
    ctx.font = 'bold 9px sans-serif'
    ctx.textAlign = 'center'
    for (const h of this.holes) {
      if (h.kind !== 'worm' || !h.to) continue
      const hot = target === h.pos
      ctx.strokeStyle = hot ? '#ffe27a' : '#7ad7ff'
      ctx.lineWidth = hot ? 2.2 : 1.4
      ctx.beginPath()
      ctx.arc(X(h.pos), Y(h.pos), 4, 0, Math.PI * 2)
      ctx.stroke()
      ctx.fillStyle = hot ? '#ffe27a' : '#bfeaff'
      const label = UNIVERSES[h.to].name.split(' ')[0].slice(0, 7)
      ctx.fillText(h.to === homeSystem(this.originId) ? `⌂${label}` : label, X(h.pos), Y(h.pos) - 7)
    }
    for (const fl of this.fleets) {
      ctx.fillStyle = '#e15b4c'
      ctx.fillRect(X(fl.pos) - 1.5, Y(fl.pos) - 1.5, 3, 3)
    }
    if (target) {
      ctx.strokeStyle = 'rgba(255,226,122,0.7)'
      ctx.setLineDash([3, 3])
      ctx.beginPath()
      ctx.moveTo(X(this.pos), Y(this.pos))
      ctx.lineTo(X(target), Y(target))
      ctx.stroke()
      ctx.setLineDash([])
    }
    ctx.restore()
    shipForward(this.quat, vA)
    const ang = Math.atan2(vA.x, -vA.z)
    const px = clamp(X(this.pos), 8, 172)
    const py = clamp(Y(this.pos), 8, 172)
    ctx.save()
    ctx.translate(px, py)
    ctx.rotate(ang)
    ctx.fillStyle = '#ffffff'
    ctx.beginPath()
    ctx.moveTo(0, -7)
    ctx.lineTo(-4.5, 5)
    ctx.lineTo(4.5, 5)
    ctx.closePath()
    ctx.fill()
    ctx.restore()
  }

  private drawRadar() {
    const label = this.radarMode === 'system' && !this.fighting() ? `Sistem · N` : 'Radar · N'
    this.domSet('radar-label', label)
    if (this.radarMode === 'system' && !this.fighting()) {
      this.drawSystemMap()
      return
    }
    const ctx = this.radar
    const w = 180
    ctx.clearRect(0, 0, w, w)
    ctx.save()
    ctx.beginPath()
    ctx.arc(90, 90, 84, 0, Math.PI * 2)
    ctx.clip()
    ctx.fillStyle = 'rgba(7,9,13,0.2)'
    ctx.fillRect(0, 0, w, w)
    ctx.strokeStyle = 'rgba(231,227,218,0.16)'
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.arc(90, 90, 36, 0, Math.PI * 2)
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(90, 90, 64, 0, Math.PI * 2)
    ctx.stroke()
    const combat = this.fighting()
    const range = combat ? 170 : RADAR_RANGE
    const scale = 76 / range
    shipForward(this.quat, vA)
    const yaw = Math.atan2(vA.x, -vA.z)
    const c = Math.cos(-yaw)
    const s = Math.sin(-yaw)
    const blip = (p: Vector3, color: string, rad: number) => {
      const dx = p.x - this.pos.x
      const dz = p.z - this.pos.z
      const rx = dx * c - dz * s
      const rz = dx * s + dz * c
      const x = 90 + rx * scale
      const y = 90 + rz * scale
      if ((x - 90) ** 2 + (y - 90) ** 2 > 80 ** 2) return
      ctx.fillStyle = color
      ctx.beginPath()
      ctx.arc(x, y, rad, 0, Math.PI * 2)
      ctx.fill()
    }
    if (!combat) {
      for (const h of this.holes) {
        if (h.kind === 'worm') blip(h.pos, '#7ad7ff', 3.5)
        else {
          blip(h.pos, '#07080c', 5)
          const dx = h.pos.x - this.pos.x
          const dz = h.pos.z - this.pos.z
          const x = 90 + (dx * c - dz * s) * scale
          const y = 90 + (dx * s + dz * c) * scale
          ctx.strokeStyle = 'rgba(228,161,92,0.8)'
          ctx.beginPath()
          ctx.arc(x, y, Math.max(3, h.rs * scale), 0, Math.PI * 2)
          ctx.stroke()
        }
      }
      ctx.font = '10px sans-serif'
      for (const planet of this.planets) {
        blip(planet.pos, planet.def.kind === 'small' ? '#8fd0c6' : '#e4a15c', planet.def.kind === 'small' ? 2.4 : 4)
        const dy = planet.pos.y - this.pos.y
        if (Math.abs(dy) < 28) continue
        const dx = planet.pos.x - this.pos.x
        const dz = planet.pos.z - this.pos.z
        const x = 90 + (dx * c - dz * s) * scale
        const y = 90 + (dx * s + dz * c) * scale
        if ((x - 90) ** 2 + (y - 90) ** 2 > 70 ** 2) continue
        ctx.fillStyle = dy > 0 ? '#f3d7b0' : '#8fd0c8'
        ctx.fillText(dy > 0 ? '▲' : '▼', x - 3, y - 6)
      }
      for (const f of this.frags) if (f.alive) blip(f.mesh.position, '#e4a15c', 2)
      for (const fl of this.fleets) {
        const friend = fl.faction && friendly(this.rel[fl.faction])
        blip(fl.pos, fl.revealed ? '#ffd27a' : friend ? '#8ff0a4' : '#e15b4c', fl.revealed ? 4.5 : 3.5)
      }
      if (this.scanT > 0) {
        ctx.strokeStyle = 'rgba(122, 215, 255, 0.5)'
        ctx.beginPath()
        ctx.arc(90, 90, Math.min(76, (SCAN_RANGE / range) * 76), 0, Math.PI * 2)
        ctx.stroke()
      }
      // Görev hedefi: radarda kenara yapışan altın elmas.
      const obj = this.save.settings.guide ? this.objectiveSpot() : null
      if (obj) {
        const dx = obj.pos.x - this.pos.x
        const dz = obj.pos.z - this.pos.z
        let x = (dx * c - dz * s) * scale
        let y = (dx * s + dz * c) * scale
        const m = Math.hypot(x, y)
        if (m > 74) {
          x *= 74 / m
          y *= 74 / m
        }
        ctx.save()
        ctx.translate(90 + x, 90 + y)
        ctx.rotate(Math.PI / 4)
        ctx.fillStyle = '#ffd38a'
        ctx.shadowColor = '#ffb050'
        ctx.shadowBlur = 8
        ctx.fillRect(-4, -4, 8, 8)
        ctx.restore()
      }
      if (this.layer === 'foot' && this.footPlanet) {
        for (const d of this.footPlanet.deposits) {
          if (d.left <= 0) continue
          blip(this.surfacePos(this.worldDir(d.dir, this.footPlanet, vQ), this.footPlanet, 1, vR), d.kind === 'ore' ? '#ffb43a' : '#6af0ff', 2.5)
        }
      }
    } else {
      for (const e of this.enemies) if (e.alive) blip(e.pos, e.stun > 0 ? '#9ae7ff' : e.giant ? '#ffd27a' : e.human ? '#d5dbe6' : '#e15b4c', e.giant ? 6 : 3.2)
      for (const g of this.enemyGates) if (g.alive) blip(g.pos, '#7ad7ff', 4)
      if (this.wellLife > 0) blip(this.wellPos, '#ffe2b0', 4)
    }
    ctx.restore()
    ctx.fillStyle = '#e7e3da'
    ctx.beginPath()
    ctx.moveTo(90, 80)
    ctx.lineTo(85, 98)
    ctx.lineTo(95, 98)
    ctx.closePath()
    ctx.fill()
  }

  private applyPresentation() {
    const flight = this.mode === 'map' || this.mode === 'combat' || this.mode === 'pause' || this.mode === 'upgrade'
    const combatView = this.mode === 'combat' || (this.mode === 'pause' && this.pausedFrom === 'combat')
    this.mapRoot.visible = !combatView && this.mode !== 'intro' && this.mode !== 'select'
    if (this.mode === 'intro') this.mapRoot.visible = this.introT > 16
    this.combatRoot.visible = combatView || flight
    let showShip = flight || this.mode === 'select'
    if (this.mode === 'select' && this.selView === 'char') showShip = false
    // Düşüşte: gemi toza dönünce ya da montaj çekimindeyken görünmez; montajda Avlu sahnesi de gizlenir.
    if (this.fall && (this.fall.vig || (!this.fall.giant && this.fall.t >= 3.1))) showShip = false
    if (this.fall?.vig) this.mapRoot.visible = false
    // Eğitimin başında gemi yoktur: "Gemine bin" adımına gelince ortaya çıkar.
    if (this.layer === 'foot' && flight && !this.shipReady()) showShip = false
    this.visual.root.visible = showShip
    const onFoot = this.layer === 'foot' && !combatView
    // Üzerinde yürünen gezegenin atmosfer kabuğu ve bulutları içeriden görünmesin.
    if (this.atmoHidden !== (onFoot ? this.footPlanet : null)) {
      for (const p of this.planets) {
        const hide = onFoot && p === this.footPlanet
        for (const name of ['atmo', 'clouds']) {
          const o = p.mesh.getObjectByName(name)
          if (o) o.visible = !hide
        }
      }
      this.atmoHidden = onFoot ? this.footPlanet : null
    }
    setShipHalos(this.visual.root, !onFoot || this.mode === 'select')
    const cockpit = this.camMode === 'cockpit' && flight && this.mode !== 'upgrade' && !onFoot
    this.visual.body.visible = !cockpit
    this.visual.cockpit.visible = cockpit
    this.visual.shield.visible = !cockpit && this.shield > 0 && !onFoot && this.mode !== 'select'
    const beacon = this.visual.root.getObjectByName('beacon')
    if (beacon) beacon.visible = !cockpit
    if (this.walker) this.walker.visible = onFoot && this.mapRoot.visible
    document.body.classList.toggle('on-foot', onFoot)
    document.body.classList.toggle('cockpit', cockpit && (this.mode === 'map' || this.mode === 'combat' || this.mode === 'pause'))
    document.body.classList.toggle('paused', this.mode === 'pause')
    // Büyük final geçilemez: "geç" ipucu gösterilmez.
    document.body.classList.toggle('fin-giant', Boolean(this.fall?.giant))
    this.dom.hud.classList.toggle('hidden', !flight)
    this.dom.intro.classList.toggle('hidden', this.mode !== 'intro')
    this.dom.title.classList.toggle('hidden', this.mode !== 'title')
    must<HTMLDivElement>('select').classList.toggle('hidden', this.mode !== 'select')
    this.dom.pause.classList.toggle('hidden', this.mode !== 'pause')
    this.dom.upgrade.classList.toggle('hidden', this.mode !== 'upgrade')
    this.dom.gameover.classList.toggle('hidden', this.mode !== 'gameover')
    this.dom.cross.classList.toggle('hidden', !flight || (this.layer === 'foot' && !combatView))
    this.introPoints.visible = this.mode === 'intro' && this.introT > 4.6 && this.introT < 33
  }

  private toggleCam() {
    this.camMode = this.camMode === 'chase' ? 'cockpit' : 'chase'
    this.snapCamera = true
    this.audio.ui()
  }

  private canFlee() {
    if (this.combatTime < 3) return false
    let min = Infinity
    for (const e of this.enemies) if (e.alive) min = Math.min(min, e.pos.distanceTo(this.pos))
    return this.pos.length() > 175 && min > 105
  }

  /** Filo yakalayınca savaş olduğun yerde başlar: sahne, kamera ve mod değişmez. */
  private beginCombat(fleet: Fleet) {
    if (this.fading || this.mode !== 'map' || this.layer !== 'ship') return
    const fresh = !this.enemies.some((e) => e.alive)
    if (fresh) {
      this.clearCombat()
      this.combatTime = 0
      this.combatCount = 0
      this.combatThreat = 0
    }
    if (fresh) this.combatCrew = null
    if (fleet.sortie) this.releaseSortie(fleet)
    if (fleet.crew !== undefined) this.combatCrew = (this.combatCrew ?? 0) + fleet.crew
    this.combatCount += fleet.count
    this.combatThreat = Math.max(this.combatThreat, fleet.threat)
    const at = fleet.pos.clone()
    // Haritadaki gemilerin gerçek yerleri ve yönü: savaş gemileri tam oradan doğup savaş yerlerine dağılır.
    fleet.root.position.copy(fleet.pos)
    fleet.root.updateMatrixWorld(true)
    const from = fleet.root.children.map((ch) => ({ pos: ch.getWorldPosition(new Vector3()), quat: fleet.root.quaternion.clone() }))
    const fvel = fleet.vel.clone()
    if (fleet.scout) this.scoutFight = true
    this.garibanFight = Boolean(fleet.gariban)
    const small = Boolean(fleet.small)
    if (small) this.homePatrols = Math.max(0, this.homePatrols - 1)
    this.removeFleet(fleet)
    this.tipsOn = false
    this.skirmish = true
    this.ending = false
    const before = this.enemies.length
    if (!small) this.meetRace(fleet.faction, 'Filoları sana saldırdı.')
    this.spawnEnemies(fleet.count, fleet.threat, at, small, fleet.faction, from, fvel)
    if (!this.tipDodge && this.save.settings.guide) {
      this.tipDodge = true
      window.setTimeout(() => this.feed('ℹ', 'Mermi geliyorsa R: kaçınma taklası. Kaçmak için B: tam itki. Tab hedef değiştirir, F kilitlenir.', 'info'), 1500)
    }
    if (fleet.drone) for (const e of this.enemies.slice(before)) e.drone = true
    if (fleet.faction && !small) this.feed('⚔', `${factionName(fleet.faction)}: ${WAR[fleet.faction].tactic}`, 'bad')
    this.audio.warning()
    this.toast(
      small
        ? 'Küçük bir uzaylı gemisi saldırıyor. Vur, düşen ganimeti topla.'
        : this.enemies.some((e) => e.alive && e.giant)
          ? 'Temas. İçlerinde dev bir avcı var.'
          : `Temas! ${this.roleSummary()} — Tab ile hedef seç, B ile kaç.`,
    )
  }

  /** Yerinde savaşın güncellemesi (harita modunda çalışır). */
  /** Düşman ırk da kendi yeteneğini kullanır (uzayda: ırk renginde şok dalgası; yerde: kahramanı yeteneğini patlatır). */
  private foeSkillT = 9
  private foeSkillSpace(dt: number) {
    const fac = this.combatFaction
    if (!fac) return
    this.foeSkillT -= dt
    if (this.foeSkillT > 0) return
    this.foeSkillT = 13 + Math.random() * 6
    const alive = this.enemies.filter((e) => e.alive)
    if (!alive.length) return
    const caster = alive.find((e) => e.giant) ?? alive[Math.floor(Math.random() * alive.length)]
    const sk = skillOf(fac)
    const R = 34
    this.fx.wave(caster.pos, sk.color, R, 0.9)
    this.fx.flash(caster.pos, sk.color, 10, 0.4)
    this.fx.ring(caster.pos, new Vector3(0, 1, 0), sk.color, R, 0.8, 0.06)
    this.audio.sweep(180, 700, 0.5, 'sawtooth', 0.06)
    const hit = this.pos.distanceTo(caster.pos) < R && this.layer === 'ship'
    const dmgS = Math.round(10 + 8 * this.tierMul(fac))
    if (hit) this.hurtPlayer(dmgS)
    this.toast(`${factionName(fac)} gemisi ${sk.name} şok dalgası yaydı: ${hit ? `sana çarptı (−${dmgS} gövde)` : 'sana ulaşmadı'}. Dalga ${R} birim: uzak dur.`)
    for (let i = this.escorts.length - 1; i >= 0; i--) {
      const es = this.escorts[i]
      if (es.position.distanceTo(caster.pos) > R) continue
      es.userData.hull = ((es.userData.hull as number) ?? 70) - 18
      if ((es.userData.hull as number) <= 0) this.loseEscort(i, 'Eşlik gemin düşmanın yeteneğiyle düştü.')
    }
  }

  private foeGroundT = 12
  /** Yerde düşman üssünün kahramanı ırk yeteneğini kullanır: oyuncuya ve ekibe alan hasarı. */
  private foeSkillGround(planet: Planet, c: Colony | null, dt: number) {
    this.squadSkill(planet, dt)
    if (!c || this.mine(c)) return
    // Yalnız seninle gerçekten çatışan üs kullanır: savaştaysanız ya da üs alarmdaysa (seni avlıyorlarsa).
    // Barışta/gergin ama sakin bir üse inince kimse sana yetenek basmaz.
    const fighting = this.hostileToPlayer(c.owner) && (stance(this.relOf(c.owner)) === 'savaş' || this.units.some((u) => u.alive && u.colonyId === c.planetId && u.hunter))
    if (!fighting) return
    this.foeGroundT -= dt
    if (this.foeGroundT > 0) return
    this.foeGroundT = 15 + Math.random() * 8
    const hero = this.units.find((u) => u.alive && !u.squad && u.colonyId === c.planetId && isHero(u.kind))
    if (!hero) return
    const sk = skillOf(c.owner)
    const R = Math.max(10, sk.radius || 12)
    const at = hero.root.position
    const up = hero.dir.clone()
    // Kahraman yalnız sen ya da ekibin menzildeyken basar (boşa yetenek yok).
    const meIn = this.layer === 'foot' && this.footPlanet === planet && this.pos.distanceTo(at) < R + 2
    const squadIn = this.units.filter((u) => u.alive && u.squad && u.root.position.distanceTo(at) <= R)
    if (sk.foeKind !== 'buff' && !meIn && !squadIn.length) return
    if (sk.foeKind === 'buff' && this.pos.distanceTo(at) > 60 && !squadIn.length) return
    this.fx.ring(at, up, sk.color, R, 0.9, 0.08)
    this.fx.column(at, up, sk.color, 10, 1.6, 0.8)
    if (sk.foeKind !== 'buff') this.fx.cracks(at, up, sk.color, R * 0.8, 1.4)
    this.audio.sweep(140, 520, 0.5, 'sawtooth', 0.07)
    const who = `${factionName(c.owner)} kahramanı`
    if (sk.foeKind === 'buff') {
      // Kendini güçlendirir: o ırkın birlikleri bir süre az hasar alır (Altın hale: daha sert de vurur).
      this.foeBuff.set(c.owner, { until: this.properTime + (sk.dur || 6), mul: sk.id === 'shell' ? 0.35 : 0.6 })
      this.skillBanner(`${who}: ${sk.name}`, sk.foe, sk.color, 2.6)
      this.feed('⚠', `${who} ${sk.name} kullandı: askerleri ${sk.dur || 6} sn az hasar alır`, 'bad')
      return
    }
    const dmg = Math.round((sk.dmg || 20) * 0.5 * this.tierMul(c.owner))
    if (meIn) this.footHurt(dmg)
    for (const u of squadIn) this.hitUnit(u, dmg, hero.dir, planet, false, 'unit', `${who} (${sk.name})`)
    if (sk.foeKind === 'heal') for (const u of this.units) if (u.alive && !u.squad && u.colonyId === c.planetId) u.hull = Math.min(u.hullMax, u.hull + u.hullMax * 0.2)
    const got = meIn ? `sen −${dmg} can` : 'sana ulaşmadı'
    const sq = squadIn.length ? ` · ekibinden ${squadIn.length} kişi vuruldu` : ''
    this.skillBanner(`${who}: ${sk.name}`, `${sk.foe} → ${got}${sq}.${meIn ? ' Halkanın dışına çık!' : ''}`, sk.color, 2.6)
    this.feed('⚠', `${who} ${sk.name} kullandı: ${got}${sq}`, 'bad')
  }
  /** Düşman ırkın kendini güçlendiren yeteneği (Zırh kabuğu, Altın hale): bitene kadar birlikleri az hasar alır. */
  foeBuff = new Map<OriginId, { until: number; mul: number }>()

  private updateSkirmish(dt: number) {
    if (!this.enemies.length) return
    this.combatTime += dt
    this.foeSkillSpace(dt)
    let alive = 0
    let near = Infinity
    vA.set(0, 0, 0)
    // Güç dengesi: kalan gövde+kalkan (onlar) / senin gövde+kalkan ve eşliklerin.
    let them = 0
    for (const e of this.enemies) if (e.alive && !e.fleeing) them += Math.max(0, e.hull) + Math.max(0, e.shield)
    const us = Math.max(1, this.hull + this.shield + this.escorts.length * 40)
    const winning = them > us * 0.7
    this.foeWinning = winning
    for (const e of this.enemies) {
      this.updateEnemy(e, dt)
      if (!e.alive) continue
      alive++
      vA.add(e.pos)
      const d = e.pos.distanceTo(this.pos)
      near = Math.min(near, d)
      // Kazanacağını sanan taraf kaçanı kovalar (yakalamaya çalışır); kaybeden kovalamaz, kaçar.
      if (d > 120 && !e.fleeing && winning) {
        vB.subVectors(this.pos, e.pos).normalize()
        e.vel.addScaledVector(vB, (e.small ? 30 : 55) * dt)
        if (e.vel.length() > 120) e.vel.setLength(120)
      }
    }
    this.updateGates(dt)
    if (!alive) {
      if (this.skirmish) this.winCombat()
      return
    }
    this.routCheck()
    // Çok uzaklaşırsan savaş biter; kalanlar yeniden filo olur ve iz sürer.
    if (near > 420) {
      vA.multiplyScalar(1 / alive)
      const left = this.enemies.filter((e) => e.alive)
      const small = left.every((e) => e.small)
      const threat = Math.max(0, ...left.map((e) => e.threat))
      const fac = this.combatFaction
      const crew = this.combatCrew
      const cnt = this.combatCount
      const chase = this.foeWinning && !left.every((e) => e.fleeing)
      this.clearCombat()
      this.skirmish = false
      // Kalanlar aynı ırkın filosu olarak kalır: kazanıyorlardıysa iz sürer (görünürlüğünü düşür, V), yoksa çekilir.
      const fleet = this.spawnFleet(Math.max(1, left.length), threat, vA.clone(), small ? 'patrol' : chase ? 'search' : 'leave')
      if (fac) fleet.faction = fac
      fleet.talked = true
      fleet.funded = true
      if (crew != null) fleet.crew = Math.max(left.length, Math.round(crew * (left.length / Math.max(1, cnt || left.length))))
      fleet.lastKnown.copy(this.pos)
      fleet.small = small
      if (small) this.homePatrols++
      this.toast(chase ? 'Uzaklaştın ama peşindeler: iz sürüyorlar. Görünürlüğünü düşür (V sessiz süzülme) ya da daha da uzaklaş.' : 'Uzaklaştın. Geri çekiliyorlar.')
    }
  }

  private dropLoot(at: Vector3, value: number, pieces: number) {
    const per = Math.max(1, Math.round(value / pieces))
    for (let i = 0; i < pieces; i++) {
      let item = this.loot.find((l) => !l.alive)
      if (!item) {
        const mesh = new Group()
        const coreMat = new MeshBasicMaterial({ color: 0xffc46a })
        coreMat.toneMapped = false
        const gem = new Mesh(new OctahedronGeometry(0.75), coreMat)
        const haloMat = new MeshBasicMaterial({ color: 0xffd79a, transparent: true, opacity: 0.35, blending: AdditiveBlending, depthWrite: false })
        haloMat.toneMapped = false
        const halo = new Mesh(new SphereGeometry(1.5, 10, 8), haloMat)
        mesh.add(gem, halo)
        mesh.name = 'loot'
        this.mapRoot.add(mesh)
        item = { alive: false, pos: new Vector3(), vel: new Vector3(), value: 0, age: 0, mesh }
        this.loot.push(item)
      }
      item.alive = true
      item.age = 0
      item.value = per
      item.pos.copy(at)
      item.vel.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize().multiplyScalar(6 + Math.random() * 6)
      item.mesh.visible = true
      item.mesh.position.copy(item.pos)
    }
  }

  private updateLoot(dt: number) {
    for (const l of this.loot) {
      if (!l.alive) continue
      l.age += dt
      const d = l.pos.distanceTo(this.pos)
      if (this.layer === 'ship' && d < 48) {
        vA.subVectors(this.pos, l.pos).normalize()
        l.vel.lerp(vA.multiplyScalar(Math.max(40, this.vel.length() + 20)), 1 - Math.exp(-4 * dt))
      } else l.vel.multiplyScalar(Math.max(0, 1 - dt * 1.5))
      l.pos.addScaledVector(l.vel, dt)
      l.mesh.position.copy(l.pos)
      l.mesh.rotation.y += dt * 2.4
      l.mesh.scale.setScalar(1 + Math.sin(l.age * 6) * 0.12)
      if (this.layer === 'ship' && d < 6.5) {
        l.alive = false
        l.mesh.visible = false
        this.collectLoot(l.value)
      } else if (l.age > 45) {
        l.alive = false
        l.mesh.visible = false
      }
    }
    if (this.lootSum > 0) {
      this.lootToastT -= dt
      if (this.lootToastT <= 0) {
        const c = this.homeColony()
        const tail = c
          ? c.level >= MAX_LEVEL
            ? ` · karakol sv ${c.level} (azami)`
            : ` · karakol deposu ${Math.floor(c.store ?? 0)}/${UPGRADE_COST[c.level + 1]}`
          : ''
        this.toast(`Ganimet +${this.lootSum} enerji${tail}`)
        this.lootSum = 0
      }
    }
  }

  private clearLoot() {
    for (const l of this.loot) {
      l.alive = false
      l.mesh.visible = false
    }
    this.lootSum = 0
  }

  /** Ganimet enerji verir; bir payı da ana karakolun deposuna gider ve depo dolunca karakol seviye atlar. */
  private collectLoot(value: number) {
    this.energy += value
    this.lastLoot = value
    this.addScore(4)
    this.audio.collect()
    this.lootSum += value
    this.lootToastT = 0.35
    this.feedOutpost(value)
  }

  private feedOutpost(value: number) {
    const c = this.homeColony()
    if (!c || c.level >= MAX_LEVEL) return
    c.store = (c.store ?? 0) + value * LOOT_TO_OUTPOST
    while (c.level < MAX_LEVEL && (c.store ?? 0) >= UPGRADE_COST[c.level + 1]) {
      c.store = (c.store ?? 0) - UPGRADE_COST[c.level + 1]
      c.level++
      c.hullMax = coreHullMax(c.level)
      c.hull = c.hullMax
      const planet = this.planetOf(c)
      if (planet) this.attachColony(c, planet)
      this.toast(`Ganimetle karakol büyüdü: seviye ${c.level}. ${c.planetName} nüfus tavanı ${this.capOf(c)}.`)
      this.audio.collect()
    }
  }

  /** Filonun tamamı düştü: ekran değişmez, ganimet parçaları ortada kalır. */
  private winCombat() {
    if (!this.skirmish) return
    this.skirmish = false
    this.fights++
    this.wins += 1
    this.save.wins = this.wins
    writeSave(this.save)
    this.addScore(40 + this.combatCount * 20)
    this.vis = Math.min(this.vis, 34)
    this.grace = 3
    if (this.garibanFight) {
      this.garibanFight = false
      this.questEvent('garibanGone')
      if (this.questPlanet2) {
        this.cleared.add(this.questPlanet2)
        this.nativesLeft.set(this.questPlanet2, 0)
      }
      this.toast('Hurda gemiler düştü; yerdeki Garibanlar korkup kaçtı. İn ve karakolunu kur.')
    }
    if (this.scoutFight) {
      this.scoutFight = false
      this.questEvent('scout')
      this.feed('✔', 'Keşif gemisi düştü', 'good')
    }
    this.clearCombat()
    this.toast('Filo düştü. Parlayan ganimeti topla. Gemine parça takmak için bir gezegene in, gemine yürü ve U tuşuna bas.')
  }

  private flee() {
    if (this.ending) return
    this.ending = true
    this.fadeTo(() => {
      const count = this.combatCount
      const threat = this.combatThreat
      const fac = this.combatFaction
      const crew = this.combatCrew
      this.restoreMap()
      this.clearCombat()
      this.clearShots()
      shipForward(this.quat, vA)
      vB.copy(this.pos).addScaledVector(vA, -190)
      const back = this.spawnFleet(count, threat, vB, 'search')
      back.faction = fac ?? back.faction
      back.funded = true
      if (crew != null) back.crew = crew
      this.vis = Math.min(100, Math.max(this.vis, 60))
      this.mode = 'map'
      this.ending = false
      this.toast('Kaçtın. Hâlâ iz sürüyorlar.')
      this.input.requestLock()
    })
  }

  private lose(reason: 'ufuk' | 'combat' | 'sonsuz', text = '') {
    if (this.ending || this.mode === 'gameover') return
    this.ending = true
    this.spawnBoom(this.pos, 1.7, 0xffd0b0)
    this.audio.boom()
    this.fadeTo(() => {
      this.mode = 'gameover'
      this.ending = false
      this.clearCombat()
      this.clearShots()
      this.visual.root.visible = false
      this.input.exitLock()
      this.dom.goTitle.textContent = reason === 'sonsuz' ? 'Sonsuzluk' : reason === 'ufuk' ? 'Ufuk' : 'Avlandın'
      this.dom.goReason.textContent =
        reason === 'sonsuz' || text ? text : reason === 'ufuk' ? 'Gelgit kuvveti seni ve filonu atom atom çekti; olay ufku yuttu. Dışarıda zaman akıp gitti.' : 'Sessizliği bozdun. Orman cevap verdi.'
      this.dom.goScore.textContent = fmt(this.score)
      this.dom.goKills.textContent = fmt(this.kills)
      this.dom.goBest.textContent = fmt(this.best)
    })
  }

  private restoreMap() {
    this.pos.copy(this.saved.pos)
    this.vel.copy(this.saved.vel)
    this.quat.copy(this.saved.quat)
    this.visual.root.position.copy(this.pos)
    this.visual.root.quaternion.copy(this.quat)
    this.snapCamera = true
  }

  private startRun() {
    this.audio.preload('aga-vurus', 'aga-olum', 'avlu-tema', 'karadelik')
    this.fadeTo(() => {
      this.resetRun()
      this.mode = 'map'
      // Oyun evde, yayayken başlar: önce evini tanı, sonra gemine bin. Rehber kapalıysa (deneyimli oyuncu) yörüngede başlar.
      if (this.save.settings.guide && this.testGates !== false) this.startAtHome()
      this.snapCamera = true
      this.input.requestLock()
    })
  }

  /** Ev gezegeninde, çekirdeğin yanında yere indir (gemi yanında park eder). */
  private startAtHome() {
    const planet = this.planets.find((p) => p.def.id === this.homePlanetId())
    const c = planet ? this.colonies[planet.def.id] : null
    if (!planet || !c) return
    const up = this.worldDir(c.dir, planet, new Vector3())
    this.pos.copy(planet.pos).addScaledVector(up, planet.def.radius + 30)
    this.vel.set(0, 0, 0)
    quatFromForward(this.quat, up.clone().negate())
    this.layer = 'ship'
    this.land(true)
  }

  private resetRun() {
    if (this.fall) this.endFall()
    this.clearCombat()
    this.clearGround()
    this.clearColonies()
    this.botSeeded.clear()
    this.cleared.clear()
    this.agaLeft.clear()
    this.clearStones()
    this.botPacts.clear()
    this.nativesLeft.clear()
    this.rel = {}
    this.stranded = []
    this.tourDone = false
    this.avluSeen = false
    this.garibanSeen = false
    this.raceSeen.clear()
    this.wingLeft.clear()
    this.duelSeen.clear()
    this.warNews.clear()
    this.botStock = {}
    this.catalogQueue = []
    this.endGroundWar()
    this.colonyRoster.clear()
    this.clearStrafe()
    this.clearParties()
    this.darkForestOn = false
    this.mined.clear()
    this.regrow.clear()
    this.botT = 40
    this.clearFleets()
    this.sorties = []
    this.brawls = []
    this.warSeq = 0
    this.raceHistory = {}
    this.extinct.clear()
    this.botClock = {}
    this.lostBy.clear()
    this.botWars.clear()
    this.botRel.clear()
    this.warCalls = []
    this.contracts = []
    this.allyClock = 0
    this.callCd.clear()
    this.loanCd.clear()
    this.restCd.clear()
    this.campaignNews.clear()
    this.clearShots()
    this.squad = []
    this.clearEscorts()
    this.score = 0
    this.energy = 0
    this.kills = 0
    this.fights = 0
    this.vis = 0
    this.grace = 2.4
    this.properTime = 0
    this.coordTime = 0
    this.tf = 1
    this.scoreTick = 0
    this.fragTimer = 0
    this.hitCd = 0
    this.fireCd = 0
    this.stabilizeT = 0
    this.trauma = 0
    this.hurtV = 0
    this.ending = false
    this.tipsOn = true
    this.tipI = 0
    this.tipT = 1.6
    this.hullWarned = false
    this.bandFired = [false, false, false]
    this.lastLoot = 0
    this.camMode = 'chase'
    this.cd1 = 0
    this.cd2 = 0
    this.cloakT = 0
    this.wellLife = 0
    if (this.wellMesh) this.wellMesh.visible = false
    this.layer = 'ship'
    this.footPlanet = null
    this.returns = {}
    clearRun()
    this.clearLocals()
    this.owned = starterWeapons(this.originId)
    this.weapon = signatureWeapon(this.originId)
    this.powerT = 0
    this.razed.clear()
    this.clearLoot()
    this.skirmish = false
    this.homePatrols = 0
    this.homePatrolT = 90
    // Bütün türler baştan dünyada: her biri kendi ev sisteminde karakolla başlar.
    this.seedWorld()
    this.seedRival()
    // Tombişler Altın kuzenleriyle baştan müttefik (sonra bozuşabilirler). Oyuncu biriyse öteki ona yakın başlar.
    if (this.originId !== 'tombis' && this.originId !== 'kepler452') this.botPacts.add(this.pactKey('kepler452', 'tombis'))
    else {
      const kin: OriginId = this.originId === 'tombis' ? 'kepler452' : 'tombis'
      this.relOf(kin).rel = 40
    }
    this.layoutUniverse(homeSystem(this.originId))
    this.up = { hull: 1, shield: 1, weapon: 1, engine: 1, stealth: 1, rocket: 1 }
    this.parts = []
    this.upSlot = 'hull'
    this.skillCd = 0
    this.skillT = 0
    this.squadOrder = 'takip'
    this.squadHold = null
    this.applyUpgradeStats()
    this.refreshShipLook()
    this.captured = 0
    this.questLog = []
    this.discovered = []
    this.route = null
    this.questPlanetId = this.pickFirstPlanet()
    this.questPlanet2 = this.pickSecondPlanet()
    this.tipsOn = false
    this.hull = this.hullMax
    this.hp = this.hpMax
    this.shield = this.shieldMax
    const homePlanet = this.planets.find((p) => p.def.home) ?? null
    if (homePlanet) {
      vA.set(-homePlanet.pos.x, 0, -homePlanet.pos.z)
      if (vA.lengthSq() < 1) vA.set(0, 0, 1)
      vA.normalize().applyAxisAngle(AXIS_Y, 0.35)
      vA.y = 0.18
      vA.normalize()
      this.pos.copy(homePlanet.pos).addScaledVector(vA, homePlanet.def.radius + 34)
      this.vel.set(0, 0, 0)
      vB.copy(homePlanet.pos).sub(this.pos).normalize()
      vC.crossVectors(vB, WORLD_UP).normalize()
      vB.addScaledVector(vC, 0.9).normalize()
      quatFromForward(this.quat, vB)
      this.foundStartOutpost(homePlanet, vA)
    } else {
      this.pos.set(0, 48, 220)
      this.vel.set(0, 0, 0)
      quatFromForward(this.quat, vB.set(1, 0, 0))
    }
    this.visual.root.position.copy(this.pos)
    this.visual.root.quaternion.copy(this.quat)
    for (const f of this.frags) {
      f.alive = false
      f.mesh.visible = false
    }
    for (let i = 0; i < 4; i++) this.spawnFragment(Math.PI / 2 - 0.4 - i * 0.32, this.fragInner + 85 + i * 12, 18 + i * 6)
    for (let i = 0; i < 7; i++) this.spawnFragment()
    // Ev sistemi sakin: başta eğitim devriyesi yok (keşif gemisi görevinden sonra en çok bir tane).
    this.homePatrols = 0
    this.questStart(0, true)
    // İlk görevin brifingi oyun açılınca gelir.
    this.briefPending = 0
    this.briefT = 1.2
    this.briefing = false
    this.spawnHomePatrols(this.homePatrols)
    this.tipT = 7
    if (homePlanet) this.toast(`${homePlanet.def.name}: ev gezegenin. Üssün kuruldu (sv 1). Sol üstteki görev kartını izle.`)
    this.diskMat.uniforms.uAlpha.value = 1
    this.hideControls()
  }

  /* ---------- İlk karşılaşma kataloğu: ırkın kendisi ve gemisi, seçim ekranındaki gibi döner ---------- */
  /** Katalog görüntüsü: ırkın yaya karakteri ve gemisi (ya da Garibanlar ve Ağaları). Ayrı bir WebGL bağlamı
   *  açmadan ana çizicide bir kez çizilir ve 2B tuvale kopyalanır (bazı makinelerde ikinci bağlam açılmıyordu). */
  private racePreview(fac: OriginId | null, canvasId = 'enc-shot') {
    const canvas = document.getElementById(canvasId) as HTMLCanvasElement | null
    if (!canvas) return
    canvas.classList.toggle('hidden', !fac)
    if (fac) this.raceShot(canvas, fac)
  }

  raceShot(canvas: HTMLCanvasElement, who: OriginId | 'gariban') {
    const W = 520
    const H = 300
    const ctx = canvas.getContext('2d')
    if (!ctx) return false
    const scene = new Scene()
    scene.add(new HemisphereLight(0xffffff, 0x2a2030, 1.5))
    const key = new DirectionalLight(0xfff0d8, 2.4)
    key.position.set(3, 5, 4)
    scene.add(key)
    const rim = new DirectionalLight(0x9ab8ff, 1.2)
    rim.position.set(-4, 3, -3)
    scene.add(rim)
    const cam = new PerspectiveCamera(32, W / H, 0.1, 100)
    cam.position.set(0, 2.2, 9)
    cam.lookAt(0, 1.1, 0)
    const rigs: Rig[] = []
    if (who === 'gariban') {
      const boss = buildCreature(GARIBAN_BOSS_LOOK)
      boss.root.position.set(1.4, 0, 0)
      boss.root.scale.multiplyScalar(1.45)
      boss.root.rotation.y = -0.35
      const a = buildCreature(GARIBAN_LOOK)
      a.root.position.set(-1.6, 0, 0.4)
      a.root.scale.multiplyScalar(1.2)
      a.root.rotation.y = 0.4
      const b = buildCreature(GARIBAN_LOOK)
      b.root.position.set(-0.2, 0, -0.8)
      b.root.scale.multiplyScalar(1.1)
      rigs.push(boss, a, b)
    } else {
      const rig = buildCreature(originLook(who))
      rig.root.position.set(-2.1, 0, 0)
      rig.root.scale.multiplyScalar(1.35)
      rig.root.rotation.y = 0.35
      rigs.push(rig)
      const ship = buildShip(who)
      ship.root.position.set(1.9, 1.3, 0)
      ship.root.scale.setScalar(0.85)
      ship.root.rotation.set(0.25, Math.PI * 0.72, 0)
      ship.cockpit.visible = false
      ship.shield.visible = false
      scene.add(ship.root)
    }
    for (const rg of rigs) {
      scene.add(rg.root)
      this.stepRig(rg, 0, false, 0)
    }
    const rt = new WebGLRenderTarget(W, H)
    rt.texture.colorSpace = SRGBColorSpace
    const r = this.renderer
    const prev = r.getRenderTarget()
    const prevAlpha = r.getClearAlpha()
    const prevColor = new Color()
    r.getClearColor(prevColor)
    let ok = true
    try {
      r.setRenderTarget(rt)
      r.setClearColor(0x000000, 0)
      r.clear()
      r.render(scene, cam)
      const buf = new Uint8Array(W * H * 4)
      r.readRenderTargetPixels(rt, 0, 0, W, H, buf)
      const img = ctx.createImageData(W, H)
      // GL alttan üste okur: satırları çevir.
      for (let y = 0; y < H; y++) img.data.set(buf.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4)
      ctx.clearRect(0, 0, W, H)
      ctx.putImageData(img, 0, 0)
    } catch {
      ok = false
    } finally {
      r.setRenderTarget(prev)
      r.setClearColor(prevColor, prevAlpha)
      rt.dispose()
      this.disposeMats(scene as unknown as THREEGroup)
    }
    canvas.classList.toggle('hidden', !ok)
    return ok
  }

  /* ---------- Kayıt / Devam et ---------- */
  private saveT = 30
  private v3(v: Vector3): V3 {
    return [v.x, v.y, v.z]
  }

  /** Oyunun kalıcı durumunun anlık görüntüsü. */
  snapshotGame(): SavedGame {
    const colonies: SavedColony[] = []
    for (const c of Object.values(this.colonies)) {
      if (!c) continue
      const out: Record<string, unknown> = {}
      for (const [k, v] of Object.entries(c)) {
        if (k === 'root' || k === 'core' || k === 'coreBar' || k === 'turrets' || k === 'dir') continue
        out[k] = v
      }
      out.dir = this.v3(c.dir)
      out.turrets = c.turrets.map((t) => ({ dir: this.v3(t.dir), hull: t.hull, kind: t.kind, lvl: t.lvl }))
      colonies.push(out as SavedColony)
    }
    // Yayayken kayıt: gezegenin üstünde, gemide uyanırsın.
    const pos = this.layer === 'foot' && this.footPlanet ? this.footPlanet.pos.clone().addScaledVector(vO1.copy(this.pos).sub(this.footPlanet.pos).normalize(), this.footPlanet.def.radius + 40) : this.pos
    return {
      v: SAVE_VERSION,
      at: Date.now(),
      origin: this.originId,
      universe: this.universeId,
      pos: this.v3(pos),
      quat: [this.quat.x, this.quat.y, this.quat.z, this.quat.w],
      hull: Math.max(1, this.hull),
      shield: this.shield,
      energy: this.energy,
      ore: this.ore,
      crystal: this.crystal,
      score: this.score,
      kills: this.kills,
      properTime: this.properTime,
      clockT: this.clockT,
      up: { ...this.up },
      parts: [...this.parts],
      owned: [...this.owned],
      weapon: this.weapon,
      questIdx: this.questIdx,
      captured: this.captured,
      questLog: [...this.questLog],
      discovered: [...this.discovered],
      colonies,
      rel: JSON.parse(JSON.stringify(this.rel)) as Record<string, unknown>,
      cleared: [...this.cleared],
      aga: [...this.agaLeft],
      pacts: [...this.botPacts],
      stock: { ...this.botStock },
      razed: [...this.razed],
      nativesLeft: [...this.nativesLeft],
      mined: [...this.mined],
      regrow: [...this.regrow].map(([k, t]) => [k, t - this.clockT] as [string, number]),
      botSeeded: [...this.botSeeded],
      squad: [...this.squad, ...this.units.filter((u) => u.alive && u.squad).map((u) => ({ kind: u.kind as SettlerKind, hull: u.hull, hullMax: u.hullMax }))],
      stranded: this.stranded.map((x) => ({ planetId: x.planetId, universe: x.universe, dir: this.v3(x.dir), crew: x.crew })),
      lastTalk: {},
      flags: { tour: this.tourDone, avlu: this.avluSeen, df: this.darkForestOn, gariban: this.garibanSeen, seen: [...this.raceSeen] },
      war: this.warSnapshot(),
    }
  }

  /** Otomatik kayıt: yalnız sakin anda (savaşta, inişte, geçişte değil). */
  saveGame(force = false) {
    if (!force && (this.mode !== 'map' || this.fading || this.fighting() || this.hull <= 0)) return false
    const ok = writeGame(this.snapshotGame())
    this.refreshContinue()
    return ok
  }

  private autosave(dt: number) {
    this.saveT -= dt
    if (this.saveT > 0) return
    this.saveT = 30
    if (this.saveGame()) document.getElementById('save-dot')?.classList.add('on')
    window.setTimeout(() => document.getElementById('save-dot')?.classList.remove('on'), 1200)
  }

  refreshContinue() {
    const g = readGame()
    const b = document.getElementById('btn-continue')
    if (!b) return
    b.classList.toggle('hidden', !g)
    if (g) {
      const o = ORIGINS.find((x) => x.id === g.origin)
      const mins = Math.round(g.properTime / 60)
      b.textContent = `Devam et · ${o ? originLook(o.id).name : ''} · ${mins} dk`
    }
  }

  /** Kayıtlı oyunu yükle. */
  loadGame() {
    this.audio.preload('aga-vurus', 'aga-olum', 'avlu-tema', 'karadelik')
    const g = readGame()
    if (!g || !ORIGINS.some((o) => o.id === g.origin)) return false
    this.showShip(g.origin as OriginId)
    this.fadeTo(() => {
      this.resetRun()
      this.applySaved(g)
      this.mode = 'map'
      this.snapCamera = true
      this.input.requestLock()
    })
    return true
  }

  applySaved(g: SavedGame) {
    this.clearColonies()
    this.colonies = {}
    for (const raw of g.colonies) {
      const c = { ...raw } as unknown as Colony
      c.dir = new Vector3(...raw.dir)
      c.root = null
      c.core = null
      c.coreBar = null
      c.turrets = raw.turrets.map((t) => ({ dir: new Vector3(...t.dir), root: new Group(), head: new Group(), cool: 0.5, hull: t.hull, alive: true, kind: t.kind, lvl: t.lvl }))
      this.colonies[c.planetId] = c
    }
    this.rel = g.rel as typeof this.rel
    this.cleared = new Set(g.cleared)
    this.agaLeft = new Map(g.aga ?? [])
    for (const id of g.bossDown ?? []) this.agaLeft.set(id, 0)
    this.botPacts = new Set(g.pacts ?? [])
    this.botStock = { ...(g.stock ?? {}) } as Partial<Record<OriginId, number>>
    this.warRestore(g.war)
    this.razed = new Map(g.razed)
    this.nativesLeft = new Map(g.nativesLeft)
    this.mined = new Map(g.mined)
    this.botSeeded = new Set(g.botSeeded)
    this.clockT = g.clockT
    this.properTime = g.properTime
    this.regrow = new Map(g.regrow.map(([k, t]) => [k, this.clockT + t]))
    this.up = { ...this.up, ...(g.up as Record<UpId, number>) }
    this.parts = [...g.parts]
    this.owned = g.owned as WeaponId[]
    this.weapon = g.weapon as WeaponId
    this.applyUpgradeStats()
    this.refreshShipLook()
    this.layoutUniverse(g.universe as UniId)
    this.pos.set(...g.pos)
    this.keepOutOfPlanets(this.pos, 30)
    this.quat.set(...g.quat)
    this.vel.set(0, 0, 0)
    this.visual.root.position.copy(this.pos)
    this.visual.root.quaternion.copy(this.quat)
    this.hull = Math.min(this.hullMax, g.hull)
    this.shield = Math.min(this.shieldMax, g.shield)
    this.energy = g.energy
    this.ore = g.ore
    this.crystal = g.crystal
    this.score = g.score
    this.kills = g.kills
    this.questLog = [...g.questLog]
    this.discovered = [...g.discovered]
    this.squad = g.squad.map((m) => ({ kind: m.kind as SettlerKind, hull: m.hull, hullMax: m.hullMax }))
    this.stranded = g.stranded.map((x) => ({ planetId: x.planetId, universe: x.universe as UniId, dir: new Vector3(...x.dir), crew: x.crew.map((m) => ({ kind: m.kind as SettlerKind, hull: m.hull, hullMax: m.hullMax })) }))
    this.buildEscorts()
    this.captured = g.captured
    this.tourDone = Boolean(g.flags?.tour)
    this.avluSeen = Boolean(g.flags?.avlu)
    this.darkForestOn = Boolean(g.flags?.df)
    this.garibanSeen = Boolean(g.flags?.gariban)
    this.raceSeen = new Set((g.flags?.seen ?? []).filter((x): x is OriginId => ORIGINS.some((o) => o.id === x)))
    this.questStart(g.questIdx, true)
    this.briefPending = -1
    this.briefing = false
    this.toast(`Kaldığın yerden devam: ${UNIVERSES[this.universeId].name}.`)
  }

  private continueRun() {
    this.mode = 'map'
    this.grace = Math.max(this.grace, 2)
    this.input.requestLock()
  }

  private pause() {
    if (this.mode !== 'map' && this.mode !== 'combat') return
    this.suppressPause = true
    this.pausedFrom = this.mode
    this.mode = 'pause'
    this.input.exitLock()
    this.dom.levels.textContent = `Gövde ${this.up.hull} · Kalkan ${this.up.shield} · Silah ${this.up.weapon} · Motor ${this.up.engine} · Gizlilik ${this.up.stealth}`
    window.setTimeout(() => {
      this.suppressPause = false
    }, 0)
  }

  private resume() {
    this.mode = this.pausedFrom === 'combat' ? 'combat' : 'map'
    this.input.requestLock()
  }

  private goTitle() {
    this.refreshContinue()
    this.fadeToken++
    this.fading = false
    this.dom.fade.classList.remove('on')
    this.clearCombat()
    this.clearFleets()
    this.clearShots()
    this.mode = 'title'
    this.visual.root.visible = false
    this.mapRoot.visible = true
    this.diskMat.uniforms.uAlpha.value = 1
    this.input.exitLock()
    this.hideControls()
    this.applyPresentation()
  }

  private skipIntro() {
    if (this.mode !== 'intro') return
    this.finishIntro()
    this.skipLock = 0.45
    this.dom.title.style.pointerEvents = 'none'
    const block = this.dom.title.querySelector('.title-block')
    if (block instanceof HTMLElement) block.style.pointerEvents = 'none'
    window.setTimeout(() => {
      this.dom.title.style.pointerEvents = ''
      if (block instanceof HTMLElement) block.style.pointerEvents = ''
    }, 380)
  }

  private finishIntro() {
    this.mode = 'title'
    this.introPoints.visible = false
    this.dom.flash.style.opacity = '0'
    this.diskMat.uniforms.uAlpha.value = 1
    this.bangPlayed = true
    this.applyPresentation()
  }

  private syncLine() {
    let idx = 0
    for (let i = 0; i < LINES.length; i++) if (this.introT >= LINES[i][0]) idx = i
    if (idx !== this.lineShown) {
      this.lineShown = idx
      this.dom.introText.textContent = LINES[idx][1]
    }
  }

  /** Atölye (kendi üssün sv3+) parça fiyatlarını %15 düşürür. */
  partCost(tier: number): Cost {
    // Geliştirici portalı: parçalar bedava.
    if (this.devFree) return { energy: 0, ore: 0, crystal: 0 }
    const c = tierCost(tier)
    const shop = Object.values(this.colonies).some((x) => x && this.mine(x) && x.level >= 3)
    if (!shop) return c
    return { energy: Math.round(c.energy * 0.85), ore: Math.round(c.ore * 0.85), crystal: Math.round(c.crystal * 0.85) }
  }

  /** Üs yükseltme: enerji + maden; üst seviyeler kristal de ister. */
  colonyUpCost(target: number): Cost {
    return { energy: UPGRADE_COST[target] ?? 0, ore: 2 + target * 2, crystal: target >= 4 ? target - 3 : 0 }
  }

  turretCost(): Cost {
    return { energy: TURRET_COST, ore: 2, crystal: 0 }
  }

  private canPay(c: Cost) {
    return this.energy >= c.energy && this.ore >= c.ore && this.crystal >= c.crystal
  }

  private costText(c: Cost) {
    const bits = [`${fmt(c.energy)} enerji`]
    if (c.ore) bits.push(`⛏ ${c.ore}`)
    if (c.crystal) bits.push(`◆ ${c.crystal}`)
    return bits.join(' · ')
  }

  /** Parça tak: yuvanın bir sonraki kademesinden seçilen parça. */
  private buy(id: UpId, partId?: string) {
    const level = this.up[id]
    if (level >= 5) return false
    const opts = nextOptions(this.originId, id, level)
    const part = opts.find((o) => o.id === partId) ?? opts[0]
    if (!part) return false
    const cost = this.partCost(level + 1)
    if (!this.canPay(cost)) {
      this.toast(`Yetersiz kaynak: ${this.costText(cost)}`)
      return false
    }
    this.energy -= cost.energy
    this.ore -= cost.ore
    this.crystal -= cost.crystal
    this.up[id] = level + 1
    this.parts.push(part.id)
    this.applyUpgradeStats()
    this.questEvent('upgrade')
    if (id === 'hull') this.hull = Math.min(this.hullMax, this.hull + 30)
    if (id === 'shield') this.shield = this.shieldMax
    this.audio.ui()
    this.toast(part.legend ? `Efsane parça takıldı: ${part.name}` : `Takıldı: ${part.name}`)
    this.refreshShipLook()
    this.renderUpgrades()
    return true
  }

  private applyUpgradeStats() {
    const o = originById(this.originId)
    const m = sumMods(this.originId, this.parts)
    // Taban kademe artışı küçük; asıl fark seçilen parçalardan gelir.
    this.hullMax = Math.round(o.hull + (this.up.hull - 1) * 14 + m.hull)
    this.shieldMax = Math.round(o.shield + (this.up.shield - 1) * 8 + m.shield)
    this.regen = (o.regen + (this.up.shield - 1) * 0.8) * 1.32 * m.regen
    this.weaponMul = o.weapon * (1 + (this.up.weapon - 1) * 0.1) * m.weapon
    this.engineMul = o.engine * (1 + (this.up.engine - 1) * 0.06) * m.engine
    this.stealthMul = (o.stealth / (1 + (this.up.stealth - 1) * 0.1)) * m.noise
    this.rocketRange = ROCKET_RANGE + m.range
    this.rocketBlast = 1 + m.blast
    this.rocketBurn = m.burn
    this.hull = Math.min(this.hull, this.hullMax)
    this.shield = Math.min(this.shield, this.shieldMax)
  }

  /** Takılı parçalar gemiye görünür ekler verir: kademe 3+ yan kanatçık, efsane parça parlayan halka. */
  private refreshShipLook() {
    const ship = this.visual?.root
    if (!ship) return
    const old = ship.getObjectByName('parts-fx')
    if (old) {
      ship.remove(old)
      old.traverse((o) => {
        const mm = o as Mesh
        if (mm.isMesh) {
          mm.geometry.dispose()
          ;(mm.material as MeshBasicMaterial).dispose()
        }
      })
    }
    const top = Math.max(...Object.values(this.up))
    if (top < 3) return
    const g = new Group()
    g.name = 'parts-fx'
    const tint = new Color((SHIP_STYLE[this.originId] ?? SHIP_STYLE.earth).neon)
    const legends = this.parts.filter((id) => id.startsWith('legend-')).length
    const fin = new MeshBasicMaterial({ color: tint.clone().multiplyScalar(1.6), toneMapped: false, transparent: true, opacity: 0.85 })
    const n = top >= 4 ? 2 : 1
    for (let i = 0; i < n; i++) {
      for (const side of [-1, 1]) {
        const blade = new Mesh(new BoxGeometry(0.08, 0.05, 1.6 - i * 0.4), fin)
        blade.position.set(side * (1.55 + i * 0.35), -0.05 - i * 0.12, 0.2 + i * 0.3)
        blade.rotation.z = side * 0.25
        g.add(blade)
      }
    }
    if (legends > 0) {
      // Efsane parça: motorların arkasında küçük, parlayan halkalar (her efsane parça bir halka).
      const halo = new MeshBasicMaterial({ color: tint.clone().multiplyScalar(1.6), toneMapped: false, transparent: true, opacity: 0.7 })
      for (let i = 0; i < Math.min(3, legends); i++) {
        const ring = new Mesh(new TorusGeometry(0.3 + i * 0.06, 0.025, 6, 32), halo)
        ring.position.z = 2.3 + i * 0.35
        ring.name = 'legend-ring'
        g.add(ring)
      }
    }
    ship.add(g)
  }

  private renderUpgrades() {
    this.dom.upLoot.textContent = this.lastLoot > 0 ? `Ganimet +${fmt(this.lastLoot)} enerji` : ''
    this.dom.upEnergy.textContent = `Enerji ${fmt(this.energy)} · ⛏ Maden ${this.ore} · ◆ Kristal ${this.crystal}`
    const list = this.dom.upList
    list.innerHTML = ''
    // Onarım: hasarlı gövde enerji ve madenle onarılır (kendi üssünde park ederken de yavaşça onarılır).
    {
      const miss = Math.ceil(this.hullMax - this.hull)
      const row = document.createElement('div')
      row.className = 'up-repair'
      if (miss > 0) {
        const cost = this.repairCost(miss)
        const b = document.createElement('button')
        b.type = 'button'
        b.className = 'primary'
        b.textContent = `⚒ Gemiyi onar (R): +${miss} gövde · ${cost.energy} enerji${cost.ore ? ` · ⛏ ${cost.ore}` : ''}`
        b.disabled = this.energy < cost.energy || this.ore < cost.ore
        b.addEventListener('click', () => this.repairShip())
        row.append(b)
        if (b.disabled) {
          const p = document.createElement('p')
          p.className = 'fine'
          p.textContent = 'Kaynak yetmiyor: kendi üssünde park edersen gemi yavaşça kendiliğinden onarılır.'
          row.append(p)
        }
      } else {
        const p = document.createElement('p')
        p.className = 'fine'
        p.textContent = `Gövde sağlam (${Math.round(this.hull)}/${this.hullMax}).`
        row.append(p)
      }
      list.append(row)
    }
    const tabs = document.createElement('div')
    tabs.className = 'up-tabs'
    SLOTS.forEach((sl, i) => {
      const b = document.createElement('button')
      b.type = 'button'
      b.className = 'up-tab' + (sl.id === this.upSlot ? ' on' : '')
      const pips = Array.from({ length: 5 }, (_, k) => `<i class="${k < this.up[sl.id] ? 'on' : ''}"></i>`).join('')
      b.innerHTML = `<b>${i + 1}</b> ${sl.name}<span class="pips">${pips}</span>`
      b.addEventListener('click', () => {
        this.upSlot = sl.id
        this.renderUpgrades()
      })
      tabs.append(b)
    })
    list.append(tabs)
    const slot = this.upSlot
    const level = this.up[slot]
    const fitted = this.parts.map((id) => partById(this.originId, id)).filter((p): p is Part => Boolean(p && p.slot === slot))
    const have = document.createElement('p')
    have.className = 'up-have'
    have.textContent = fitted.length ? `Takılı: ${fitted.map((p) => p.name).join(' → ')}` : 'Takılı: fabrika parçası'
    list.append(have)
    const opts = nextOptions(this.originId, slot, level)
    if (!opts.length) {
      const done = document.createElement('p')
      done.className = 'up-have'
      done.textContent = 'Bu yuva tamam: efsane parça takılı.'
      list.append(done)
      return
    }
    const cost = this.partCost(level + 1)
    const row = document.createElement('div')
    row.className = 'up-cards'
    for (const part of opts) {
      const b = document.createElement('button')
      b.type = 'button'
      b.className = 'up-card' + (part.legend ? ' legend' : '')
      b.disabled = !this.canPay(cost)
      b.innerHTML = `<strong>${part.name}</strong><small>${part.blurb}</small><em>${this.costText(cost)}</em>`
      b.addEventListener('click', () => this.buy(slot, part.id))
      row.append(b)
    }
    list.append(row)
    if (level + 1 < 5) {
      const hint = document.createElement('p')
      hint.className = 'up-hint'
      hint.textContent = `Kademe ${level + 1}/5 · ikisinden birini seç, seçim kalıcı. 5. kademe ırkına özel efsane parça.`
      list.append(hint)
    }
  }

  private addScore(n: number) {
    this.score += n
    this.checkUnlocks()
    if (this.score > this.best) {
      this.best = this.score
      this.save.best = this.best
      writeSave(this.save)
    }
  }

  private toast(msg: string) {
    this.dom.toast.textContent = msg
    this.toastT = 3.6
  }

  private checkUnlocks() {
    const order = WEAPONS.map((item) => item.id)
    const bonus = this.score >= 500 ? 4 : this.score >= 320 ? 3 : this.score >= 180 ? 2 : this.score >= 80 ? 1 : 0
    const want = Math.min(order.length, starterWeapons(this.originId).length + bonus)
    while (this.owned.length < want) {
      const next = order.find((id) => !this.owned.includes(id))
      if (!next) break
      this.owned.push(next)
      const info = WEAPONS.find((item) => item.id === next)
      const text = `Yeni silah: ${info?.name ?? next}`
      this.toast(text)
      const banner = document.getElementById('unlock')
      if (banner) {
        banner.textContent = text
        banner.classList.add('on')
        window.setTimeout(() => banner.classList.remove('on'), 2600)
      }
    }
  }

  /** Sağ üst olay akışı: aynı olay tekrarlanınca ×N sayacı artar, birkaç saniyede söner. */
  /** Son akış satırları (sınamalar için). */
  feedLog: string[] = []
  private feed(icon: string, text: string, tone: 'good' | 'bad' | 'info' = 'info') {
    this.feedLog.push(`${icon} ${text}`)
    if (this.feedLog.length > 120) this.feedLog.shift()
    const host = document.getElementById('feed')
    if (!host) return
    const key = `${icon}|${text}`
    const hit = this.feedItems.find((f) => f.key === key)
    if (hit) {
      hit.n++
      hit.life = 3.2
      const b = hit.el.querySelector('b')
      if (b) b.textContent = `×${hit.n}`
      return
    }
    const el = document.createElement('div')
    el.className = `feed-item ${tone}`
    const i = document.createElement('i')
    i.textContent = icon
    const span = document.createElement('span')
    span.textContent = text
    const b = document.createElement('b')
    el.append(i, span, b)
    host.prepend(el)
    this.feedItems.unshift({ key, el, n: 1, life: 3.2 })
    while (this.feedItems.length > 4) this.feedItems.pop()?.el.remove()
  }

  private tickFeed(dt: number) {
    for (let i = this.feedItems.length - 1; i >= 0; i--) {
      const f = this.feedItems[i]
      f.life -= dt
      f.el.style.opacity = String(clamp(f.life * 1.5, 0, 1))
      if (f.life <= 0) {
        f.el.remove()
        this.feedItems.splice(i, 1)
      }
    }
  }

  private floatDamage(at: Vector3, amount: number, cls = '', up?: Vector3) {
    const host = document.getElementById('floats')
    if (!host) return
    const el = document.createElement('span')
    el.textContent = String(Math.max(1, Math.round(amount)))
    if (cls) el.className = cls
    host.append(el)
    this.floats.push({ el, life: cls ? 1 : 0.8, pos: at.clone(), up: up?.clone() })
  }

  /** Yüzen yazı (ör. Ninni'nin "Z z z"si): hasar sayısı gibi yükselip söner. */
  private floatText(at: Vector3, text: string, color: number) {
    const host = document.getElementById('floats')
    if (!host) return
    const el = document.createElement('span')
    el.textContent = text
    el.style.color = `#${color.toString(16).padStart(6, '0')}`
    el.style.fontSize = '26px'
    host.append(el)
    this.floats.push({ el, life: 1.6, pos: at.clone() })
  }

  private paintFloats() {
    for (let i = this.floats.length - 1; i >= 0; i--) {
      const item = this.floats[i]
      item.life -= 0.016
      if (item.up) item.pos.addScaledVector(item.up, 0.12)
      else item.pos.y += 0.12
      const p = item.pos.clone().project(this.camera)
      if (item.life <= 0 || p.z > 1) {
        item.el.remove()
        this.floats.splice(i, 1)
        continue
      }
      item.el.style.left = `${(p.x * 0.5 + 0.5) * 100}%`
      item.el.style.top = `${(-p.y * 0.5 + 0.5) * 100}%`
      item.el.style.opacity = String(clamp(item.life * 1.4, 0, 1))
    }
  }

  private paintLock() {
    const el = document.getElementById('lock-on')
    if (!el) return
    const target = this.fighting() ? (this.pickedTarget?.alive ? this.pickedTarget : this.lockTarget) : null
    if (!target?.alive) {
      el.classList.add('hidden')
      return
    }
    const p = target.pos.clone().project(this.camera)
    if (p.z > 1) {
      el.classList.add('hidden')
      return
    }
    el.classList.remove('hidden')
    el.style.left = `${(p.x * 0.5 + 0.5) * 100}%`
    el.style.top = `${(-p.y * 0.5 + 0.5) * 100}%`
    el.classList.toggle('picked', target === this.pickedTarget)
    el.dataset.role = target.role === 'avci' ? 'AVCI' : target.role === 'bombaci' ? 'BOMBACI' : target.role === 'kalkan' ? (target.shield > 0 ? 'KALKANLI' : 'KALKAN KIRILDI') : target.giant ? 'DEV' : ''
  }

  private updateLod() {
    for (const planet of this.planets) {
      const dist = this.pos.distanceTo(planet.pos)
      if (planet.village) planet.village.visible = dist < Math.max(420, planet.def.radius * 4) && !this.colonies[planet.def.id]
    }
    for (const poi of this.pois) {
      poi.getWorldPosition(vA)
      poi.visible = this.pos.distanceTo(vA) < Math.max(520, (poi.parent?.scale.x ?? 0) * 2)
    }
    // Üs garnizonu yörüngeden görünür (yayayken gerçek askerler var); sayısı nüfusa göre.
    for (const c of Object.values(this.colonies)) {
      if (!c?.root || c.universe !== this.universeId) continue
      const planet = this.planetOf(c)
      if (!planet) continue
      const show = this.layer === 'ship' && this.pos.distanceTo(planet.pos) < Math.max(420, planet.def.radius * 4) && this.shipGround !== c.planetId
      let g = c.root.userData.garrison as Group | undefined
      if (!g && show) g = this.buildGarrisonShow(c, planet, c.root)
      if (!g) continue
      g.visible = show
      if (!show) continue
      const n = Math.min(6, Math.floor(c.pop))
      const rigs = (g.userData.rigs as Rig[] | undefined) ?? []
      for (let ri = 0; ri < rigs.length; ri++) {
        rigs[ri].root.visible = ri < n
        if (ri < n) this.stepRig(rigs[ri], 0, false, 0)
      }
    }
    // Köy figürleri yalnız yörüngeden görülen yaşam izidir: yüzeye inince gerçek yerliler doğar,
    // gezegen temizlenince ya da üs kurulunca kaybolurlar. Vurulamayan, donmuş yerli kalmaz.
    for (const planet of this.planets) {
      const village = planet.village
      if (!village?.visible) continue
      const id = planet.def.id
      // Odaktaki gezegende gerçek (kalıcı) yerliler görünür; köy figürleri yalnız uzaktaki gezegenlerin yaşam izi.
      const life = !this.cleared.has(id) && !this.colonies[id] && planet !== this.focusPlanet && !(this.layer === 'foot' && this.footPlanet === planet)
      const left = this.nativesLeftOf(planet)
      const rigs = (village.userData.rigs as Rig[] | undefined) ?? []
      for (let ri = 0; ri < rigs.length; ri++) {
        const rig = rigs[ri]
        rig.root.visible = life && ri < left
        if (rig.root.visible) this.stepRig(rig, rig.style === 'hop' ? 2.4 : 1.2, false, 0)
      }
    }
  }

  /** Jüpiter savaş anıtı: kaide üstünde iki portre (oyuncunun eklediği fotoğraflar), ortada altın anahtar heykeli.
   *  İnsan boyunun 2–3 katı: ne kaybolacak kadar küçük ne manzarayı kapatacak kadar büyük. */
  private buildMonument() {
    const m = new Group()
    m.name = 'monument'
    const stone = new MeshStandardMaterial({ color: 0x6f665a, roughness: 0.9, flatShading: true })
    const dark = new MeshStandardMaterial({ color: 0x3e3830, roughness: 0.85, flatShading: true })
    const gold = new MeshStandardMaterial({ color: 0xd9a63a, metalness: 0.85, roughness: 0.3, emissive: 0x3a2808, emissiveIntensity: 0.4 })
    const add = (o: Mesh, x: number, y: number, z: number) => {
      o.position.set(x, y, z)
      m.add(o)
      return o
    }
    // Basamaklı kaide.
    add(new Mesh(new BoxGeometry(10.5, 0.6, 3.4), dark), 0, -0.1, 0)
    add(new Mesh(new BoxGeometry(9.6, 0.7, 2.6), stone), 0, 0.55, 0)
    const loader = new TextureLoader()
    const frame = (file: string, w: number, h: number, x: number) => {
      const tex = loader.load(file)
      tex.colorSpace = SRGBColorSpace
      const cy = 0.9 + 0.5 + h / 2
      // Taş dikme, altın çerçeve, fotoğraf (iki yüzü de görünür).
      add(new Mesh(new BoxGeometry(w + 0.7, h + 0.7, 0.5), stone), x, cy, -0.05)
      for (const [fx, fy, fw, fh] of [
        [0, h / 2 + 0.17, w + 0.5, 0.16],
        [0, -h / 2 - 0.17, w + 0.5, 0.16],
        [w / 2 + 0.17, 0, 0.16, h + 0.5],
        [-w / 2 - 0.17, 0, 0.16, h + 0.5],
      ] as const)
        add(new Mesh(new BoxGeometry(fw, fh, 0.14), gold), x + fx, cy + fy, 0.24)
      const photo = new MeshStandardMaterial({ map: tex, roughness: 0.6, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.35 })
      add(new Mesh(new PlaneGeometry(w, h), photo), x, cy, 0.215)
      const backPhoto = add(new Mesh(new PlaneGeometry(w, h), photo), x, cy, -0.315)
      backPhoto.rotation.y = Math.PI
      add(new Mesh(new BoxGeometry(0.5, 0.5, 0.5), dark), x, 0.95 + 0.25, 0)
    }
    frame('tex/jupiter/anit-1.jpg', 3.6, 2.7, -2.5)
    frame('tex/jupiter/anit-2.jpg', 2.1, 3.0, 2.4)
    // Ortada altın anahtar heykeli.
    const key = buildCreature(KEY_BOSS_LOOK)
    key.root.scale.setScalar(1.25)
    key.root.position.set(0, 0.9 + 1.05 * 1.25, 0.6)
    m.add(key.root)
    // Altın plaket.
    add(new Mesh(new BoxGeometry(3.2, 0.42, 0.08), gold), 0, 0.6, 1.33)
    return m
  }

  private buildVillage(def: PlanetDef, mesh: Group) {
    const g = new Group()
    g.scale.setScalar(1 / def.radius)
    const purple = def.village === 'purple'
    const rigs: Rig[] = []
    const huts: Vector3[] = []
    for (let i = 0; i < 6; i++) {
      const y = 1 - ((i + 0.5) / 6) * 2
      const ring = Math.sqrt(Math.max(0, 1 - y * y))
      const phi = i * 2.4
      const up = new Vector3(Math.cos(phi) * ring, y, Math.sin(phi) * ring).normalize()
      const hut = buildDwelling(nativeLook(def).form, purple ? 0x8d5ae0 : def.color, i)
      const tangent = new Vector3(0, 1, 0).cross(up)
      if (tangent.lengthSq() < 1e-4) tangent.set(1, 0, 0)
      tangent.normalize()
      const bit = new Vector3().crossVectors(tangent, up).normalize()
      hut.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(tangent, up, bit))
      hut.position.copy(up).multiplyScalar(def.radius - 0.15)
      huts.push(up.clone())
      // Yerli evleri insan boyunda: üs çekirdeğinin yanında dev görünüp onu gizlemesin.
      hut.scale.setScalar(2.2)
      g.add(hut)
      if (i < 4) {
        const look = nativeLook(def)
        const rig = buildCreature(look)
        const size = purple ? 2.4 : 1.8
        rig.root.position.copy(up).multiplyScalar(def.radius - FEET * size + 0.05).addScaledVector(tangent, 4)
        rig.root.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(tangent, up, bit))
        rig.root.scale.setScalar(size)
        rig.root.userData.rig = rig
        rigs.push(rig)
        g.add(rig.root)
      }
    }
    if (def.id === 'jupiter' && huts.length) {
      // Savaş anıtı: Altın Anahtarların kampının 18 birim yanında, yüzü kampa dönük.
      const camp = huts[Math.abs(hashSeed(def.id)) % huts.length]
      const side = new Vector3(0, 1, 0).cross(camp)
      if (side.lengthSq() < 1e-4) side.set(1, 0, 0)
      side.normalize()
      const up = camp.clone().applyAxisAngle(side, 24 / def.radius).normalize()
      const face = camp.clone().addScaledVector(up, -camp.dot(up)).normalize()
      const x = new Vector3().crossVectors(up, face).normalize()
      const mon = this.buildMonument()
      mon.scale.setScalar(1.6)
      mon.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(x, up, face))
      mon.position.copy(up).multiplyScalar(def.radius - 0.1)
      g.userData.monument = up.clone()
      // Anıt köyden ayrı durur: üs kurulunca köy gizlenir ama anıt yerinde kalır.
      const mg = new Group()
      mg.scale.setScalar(1 / def.radius)
      mg.add(mon)
      mesh.add(mg)
      this.pois.push(mg)
    }
    g.userData.rigs = rigs
    g.userData.huts = huts
    mesh.add(g)
    this.villages.push(g)
    return g
  }

  private spawnFleet(count: number, threat: number, at: Vector3 | undefined, state: FleetState) {
    const pos = at ? at.clone() : this.randomFleetPos()
    const root = buildFleetIcon(count)
    root.position.copy(pos)
    this.mapRoot.add(root)
    const fleet: Fleet = {
      id: ++this.fleetSeq,
      pos,
      vel: new Vector3(),
      threat,
      count,
      state,
      lastKnown: this.pos.clone(),
      searchLeft: 16,
      angle: Math.random() * Math.PI * 2,
      orbit: 26 + Math.random() * 10,
      center: pos.clone(),
      root,
      faction: this.fleetFaction(),
    }
    // Dost ırkın filosu avlamaz; yoldan geçen tüccar gibi devriye gezer.
    if (fleet.faction && friendly(this.rel[fleet.faction]) && state === 'hunt') fleet.state = 'patrol'
    this.fleets.push(fleet)
    if (fleet.state === 'hunt') {
      const who = fleet.faction ? factionName(fleet.faction) : 'Bilinmeyen'
      this.toast(this.isHome() ? `⚠ ${who} gemisi sistemine girdi ve sinyalini izliyor.` : `Sinyal yayıldı. ${who} filosu rotanı aldı.`)
      this.feed('⚠', `${who} filosu yaklaşıyor`, 'bad')
      this.audio.warning()
    }
    return fleet
  }

  private randomFleetPos() {
    for (let k = 0; k < 8; k++) {
      const a = Math.random() * Math.PI * 2
      const elev = (Math.random() - 0.5) * 0.6
      const rad = 230 + Math.random() * 80
      vA.set(Math.cos(a), elev, Math.sin(a)).multiplyScalar(rad).add(this.pos)
      if (vA.length() > 80) return vA.clone()
    }
    return this.pos.clone().add(new Vector3(0, 10, -250))
  }

  private removeFleet(fleet: Fleet) {
    if (fleet.sortie) {
      const s = this.sortieById(fleet.sortie)
      fleet.sortie = undefined
      if (s && fleet.count <= 0) this.dropSortie(s)
      else if (s) s.fleetId = undefined
    }
    if (fleet.drone && !this.fleets.some((f) => f !== fleet && f.drone)) this.questFlags.add('droneHit')
    else if (fleet.bomber && !this.fleets.some((f) => f !== fleet && f.bomber)) this.questEvent('bomberGone')
    const i = this.fleets.indexOf(fleet)
    if (i >= 0) this.fleets.splice(i, 1)
    this.mapRoot.remove(fleet.root)
    this.disposeMats(fleet.root)
  }

  /** keep: sistemden ayrılırken ırk filoları yok olmaz; sefere dönüşüp (eve ya da işlerine) yol almaya devam eder. */
  private clearFleets(keep = false) {
    if (keep) for (const f of this.fleets) if (!f.sortie && f.count > 0) this.ensureSortie(f)
    for (const f of [...this.fleets]) this.removeFleet(f)
  }

  /** Irk filosunun gemi ve mürettebatı bir üsten gelir (aynı sistemdeki üs önce); o üsten düşülür. */
  private fundFleet(f: Fleet) {
    f.funded = true
    const fac = f.faction
    f.crew ??= f.count * this.shipCrew()
    if (!fac || fac === this.originId || f.gariban || f.small || f.scout || f.drone || f.bomber) return
    const own = Object.values(this.colonies).filter((c) => c.owner === fac && !this.mine(c))
    const c = (f.homeCol ? this.colonies[f.homeCol] : undefined) ?? own.filter((x) => x.universe === this.universeId).sort((a, b) => b.pop - a.pop)[0] ?? own.sort((a, b) => b.pop - a.pop)[0]
    if (!c) return
    f.homeCol = c.planetId
    c.ships = Math.max(0, this.shipsOf(c) - f.count)
    c.pop = Math.max(1, c.pop - (f.crew ?? 0))
  }

  /** Filo yarısını kaybetti ve geride: en yakın kendi üssüne ya da boş gezegene kaçar; kazanan peşine düşer. */
  private fleetFlee(loser: Fleet, winner: Fleet) {
    const s = this.ensureSortie(loser)
    if (!s || s.flee) return
    const w = this.ensureSortie(winner)
    this.startFlee(s, w)
    if (!s.flee) return
    loser.state = 'patrol'
    if (w) winner.state = 'patrol'
    const where = this.defInfo(s.flee)?.def.name ?? ''
    if (loser.pos.distanceTo(this.pos) < 700 && this.knownRace(s.by)) {
      this.feed('↯', `${factionName(s.by)} filosu (${s.ships} gemi) ${where}'a kaçıyor${w ? `, ${factionName(w.by)} peşinde` : ''}`, 'info')
      if (loser.pos.distanceTo(this.pos) < 400) this.toast(`${factionName(s.by)} kaçıyor → ${where}! ${w ? `${factionName(w.by)} peşinden iniyor.` : ''}`)
    }
  }

  private nearestFleet(maxDist: number) {
    let best: { fleet: Fleet; dist: number } | null = null
    for (const fleet of this.fleets) {
      const dist = fleet.pos.distanceTo(this.pos)
      if (dist < maxDist && (!best || dist < best.dist)) best = { fleet, dist }
    }
    return best
  }

  private spawnFragment(angle?: number, radius?: number, y?: number) {
    const frag = this.frags.find((f) => !f.alive)
    if (!frag) return
    frag.alive = true
    frag.mesh.visible = true
    frag.angle = angle ?? Math.random() * Math.PI * 2
    frag.radius = radius ?? this.fragInner + Math.random() * 260
    frag.y = y ?? (Math.random() - 0.5) * 40
    frag.spin = 0.05 + Math.random() * 0.08
    frag.phase = Math.random() * Math.PI * 2
    frag.mesh.position.set(Math.cos(frag.angle) * frag.radius, frag.y, Math.sin(frag.angle) * frag.radius)
  }

  /** Irkın kendi gemi modeli düşman olarak: kokpit/kalkan gizli, ışık yok; gövde malzemesi parlama için. */
  private raceShipVisual(fac: OriginId) {
    const ship = buildShip(fac)
    ship.cockpit.visible = false
    addPilotSeat(ship.body, fac)
    ship.shield.visible = false
    ship.muzzle.visible = false
    ship.engineLight.removeFromParent()
    let bodyMat: MeshStandardMaterial | null = null
    ship.body.traverse((o) => {
      const m = (o as Mesh).material as MeshStandardMaterial | undefined
      if (!bodyMat && m && m.isMeshStandardMaterial) bodyMat = m
    })
    const bm = (bodyMat ?? new MeshStandardMaterial({ color: WAR[fac].color })) as MeshStandardMaterial
    bm.emissive.set(WAR[fac].color).multiplyScalar(0.25)
    bm.emissiveIntensity = 0.55
    ship.root.scale.setScalar(1)
    ship.root.userData.ownGeo = true
    return { root: ship.root, bodyMat: bm, eyeMat: new MeshBasicMaterial() }
  }

  combatFaction: OriginId | null = null
  private spawnEnemies(count: number, threat: number, at?: Vector3, small = false, faction?: OriginId, from: { pos: Vector3; quat: Quaternion }[] = [], fvel?: Vector3) {
    this.combatFaction = faction ?? null
    this.routed = false
    this.lureNoted = false
    const prof = faction ? WAR[faction] : null
    let special = false
    if (!at) this.clearCombat()
    const center = at ?? new Vector3(0, 0, -46)
    const spots = [
      new Vector3(0, 1, -46),
      new Vector3(-16, 5, -34),
      new Vector3(15, -3, -52),
      new Vector3(-8, 9, -68),
      new Vector3(12, -7, -28),
      new Vector3(-22, -4, -40),
      new Vector3(20, 8, -58),
      new Vector3(6, -8, -74),
    ]
    const attacks = ['bolt', 'homing', 'goo', 'well', 'gate'] as const
    const room = Math.max(0, 10 - this.enemies.filter((e) => e.alive).length)
    const n = Math.min(room, small ? Math.max(1, count) : Math.min(8, count + 3))
    const humanHunt = originById(this.originId).species === 'alien'
    for (let i = 0; i < n; i++) {
      const giant = !small && n >= 4 && i >= n - 2
      // Irkın silah karışımı; kara delik ve geçit yalnız gelişmiş ırkların amiral gemisinde ve savaş başına bir kez.
      let attack: (typeof attacks)[number] = small ? 'bolt' : prof ? prof.attacks[i % prof.attacks.length] : attacks[i % 3]
      if (giant && !special && prof?.well) {
        attack = 'well'
        special = true
      } else if (giant && !special && prof?.gate) {
        attack = 'gate'
        special = true
      }
      const human = !small && humanHunt && !prof && attack !== 'well' && attack !== 'gate' && i % 3 === 0
      if (human) attack = 'bolt'
      // Roller: normal gemilerin bir kısmı avcı, bombacı ya da kalkanlı olur.
      const role: Enemy['role'] = small || giant || attack === 'well' || attack === 'gate' ? undefined : (['avci', 'bombaci', 'kalkan'] as const)[i % 3]
      if (role === 'bombaci') attack = 'homing'
      if (role === 'avci') attack = 'bolt'
      // Irkı belli olan filo kendi gemileriyle gelir (ilk karşılaşma kataloğunda gördüğün gemi).
      const raceShip = Boolean(prof && !human && faction)
      const visual = human ? buildHumanFighter() : raceShip ? this.raceShipVisual(faction as OriginId) : buildCuteAlien(attack === 'well' || attack === 'gate' ? 4 : i % 4, 1)
      // Irk gemileri biraz daha iri: kokpitteki pilot seçilsin.
      const scale = (small ? 0.9 : giant ? (human ? 2.7 : 3.35) : human ? 1 : raceShip ? 1.3 : 1.05) * (role === 'avci' ? 0.85 : role === 'bombaci' ? 1.25 : role === 'kalkan' ? 1.15 : 1)
      visual.root.scale.setScalar(scale)
      if (role === 'avci') visual.bodyMat.emissive.set(0x8a1a10)
      if (role === 'bombaci') visual.bodyMat.emissive.set(0x8a5a10)
      let bubble: Mesh | null = null
      if (role === 'kalkan') {
        const bm = new MeshBasicMaterial({ color: new Color(0x6ac8ff).multiplyScalar(1.3), transparent: true, opacity: 0.28, blending: AdditiveBlending, depthWrite: false })
        bm.toneMapped = false
        bubble = new Mesh(new SphereGeometry(2.1 / scale, 20, 14), bm)
        visual.root.add(bubble)
      }
      // Irk rengi: hangi ırkla dövüştüğün gemilerden anlaşılır.
      if (prof && !human && !raceShip) visual.bodyMat.color.set(prof.color)
      if (this.universeId === 'kizil' && !human && !prof) visual.bodyMat.color.set(0x6a2418)
      if (this.garibanFight && !human) visual.bodyMat.color.set(0x7a8a6a)
      if (this.universeId === 'soluk' && !human) visual.bodyMat.emissive.set(0x123a4a)
      let weak: Mesh | null = null
      let bar: Sprite | null = null
      if (giant) {
        const weakMat = new MeshBasicMaterial({ color: 0xffe08a })
        weakMat.toneMapped = false
        weak = new Mesh(new SphereGeometry(0.22, 10, 8), weakMat)
        weak.name = 'weak'
        weak.position.set(0.2, 0.95, 0.4)
        visual.root.add(weak)
        const built = buildBar()
        bar = built.sprite
        bar.position.set(0, 1.85, 0)
        bar.scale.set(5.2 / scale, 0.85 / scale, 1)
        visual.root.add(bar)
        if (built.ctx) paintBar(built.ctx, built.tex, 1, 1)
        bar.userData.ctx = built.ctx
        bar.userData.tex = built.tex
      }
      const hull = (small ? 18 : (34 + threat * 10) * (giant ? scale * 2.15 : 1)) * (role === 'avci' ? 0.7 : role === 'bombaci' ? 1.2 : 1)
      const shield = small ? 0 : (12 + threat * 6) * (giant ? 2.3 : 1) * (role === 'kalkan' ? 3.2 : role === 'avci' ? 0.5 : 1)
      const e: Enemy = {
        root: visual.root,
        pos: spots[i % spots.length].clone().add(vH.set(0, 0, 46)).add(center),
        vel: fvel ? fvel.clone() : new Vector3(),
        quat: new Quaternion(),
        hullMax: hull,
        hull,
        shieldMax: shield,
        shield,
        cool: 0.6 + Math.random() + (giant ? 0.8 : 0),
        strafe: Math.random() < 0.5 ? -1 : 1,
        strafeT: 1,
        alive: true,
        threat,
        stun: 0,
        flashT: 0,
        human,
        attack,
        giant,
        scale,
        weak,
        bar,
        small,
        role,
        bubble,
        bodyFlash: () => {
          visual.bodyMat.emissiveIntensity = 1.8
          window.setTimeout(() => {
            visual.bodyMat.emissiveIntensity = 0.55
          }, 70)
        },
      }
      if (from.length) {
        // Haritadaki filo gemisinin yerinden ve yönünden başla; fazlası düzenin arkasından gelir.
        const src = from[i] ?? from[from.length - 1]
        e.quat.copy(src.quat)
        e.pos.copy(src.pos)
        if (!from[i]) {
          const j = i - from.length + 1
          vH.set((j % 2 ? -1 : 1) * 7 * Math.ceil(j / 2), (j % 3) - 1, 9 * Math.ceil(j / 2)).applyQuaternion(src.quat)
          e.pos.add(vH)
        }
      } else quatFromForward(e.quat, vA.set(0, 0, 1))
      e.root.position.copy(e.pos)
      e.root.quaternion.copy(e.quat)
      this.combatRoot.add(e.root)
      this.enemies.push(e)
    }
  }

  private clearCombat() {
    for (const well of this.enemyWells) {
      well.alive = false
      well.owner = null
      well.mesh.visible = false
    }
    for (const e of this.enemies) {
      this.combatRoot.remove(e.root)
      this.disposeMats(e.root)
      // Irk gemileri kendi geometrilerini taşır (paylaşılmaz): onları da bırak.
      if (e.root.userData.ownGeo) e.root.traverse((o) => (o as Mesh).geometry?.dispose())
    }
    this.enemies.length = 0
    this.routed = false
    this.lockOn = false
    this.skirmish = false
    for (const gate of this.enemyGates) {
      gate.alive = false
      gate.owner = null
      gate.mesh.visible = false
    }
  }

  private spawnShot(friendly: boolean, origin: Vector3, dir: Vector3, dmg: number, kind: ShotKind = 'bolt', hops = 1, inherit: Vector3 | null = null) {
    let shot = this.shots.find((s) => !s.alive && s.friendly === friendly)
    if (!shot) {
      // Havuz doluysa en eski mermi yeniden kullanılır (atış asla boşa gitmez).
      let old: Shot | null = null
      for (const s of this.shots) if (s.friendly === friendly && (!old || s.age > old.age)) old = s
      shot = old ?? undefined
    }
    if (!shot) return
    const ox = origin.x
    const oy = origin.y
    const oz = origin.z
    const dx = dir.x
    const dy = dir.y
    const dz = dir.z
    shot.alive = true
    shot.age = 0
    shot.dmg = dmg
    shot.hops = hops
    shot.kind = kind
    shot.mesh.material = this.shotMat(kind, friendly)
    if (kind === 'goo') shot.mesh.scale.set(3.1, 3.1, 0.9)
    else if (kind === 'homing' || kind === 'rocket') shot.mesh.scale.set(0.7, 0.7, 2.1)
    else if (kind === 'plasma') shot.mesh.scale.set(1.25, 1.25, 1.25)
    else if (kind === 'pellet') shot.mesh.scale.set(0.42, 0.42, 0.42)
    else if (kind === 'laser' || kind === 'chain') shot.mesh.scale.set(0.16, 0.16, 4.2)
    else if (kind === 'flak') shot.mesh.scale.set(1.6, 1.6, 2.6)
    else shot.mesh.scale.set(1.35, 1.35, 1.6)
    const speed =
      kind === 'flak' ? 230 : kind === 'laser' || kind === 'chain' ? 340 : kind === 'pellet' ? 230 : kind === 'rocket' ? (friendly ? 150 : 74) : kind === 'plasma' ? (friendly ? 200 : 102) : kind === 'goo' ? 38 : kind === 'homing' ? 82 : friendly ? 260 : 128
    // Gemi çok hızlı: atanın ileri hızı mermiye eklenir (kendi roketini geçmezsin); düşman füzesi de
    // senin hızına göre hızlanır (kaçan hızlı gemiye yetişebilsin, ama R taklası ile atlatılabilir).
    let sp = speed
    shot.cap = undefined
    if (inherit) sp += Math.max(0, inherit.x * dx + inherit.y * dy + inherit.z * dz)
    if (!friendly && (kind === 'homing' || kind === 'rocket')) {
      const ps = this.vel.length()
      sp = Math.max(sp, ps * 0.9 + 30)
      shot.cap = Math.max(96, ps * 1.18 + 24)
    } else if (friendly && kind === 'rocket') shot.cap = Math.max(170, sp + 20)
    // Roket menzili gidilen yolla ölçülür: geminin hızı yalnız yarısı kadar menzil ekler (hızlıyken çok uzağı vuramazsın).
    shot.range = friendly && kind === 'rocket' ? this.rocketRange + 0.5 * (sp - speed) : undefined
    shot.dist = 0
    shot.vel.set(dx, dy, dz).multiplyScalar(sp)
    shot.pos.set(ox + dx * 1.6, oy + dy * 1.6, oz + dz * 1.6)
    shot.prev.copy(shot.pos)
    shot.mesh.visible = true
    shot.mesh.position.copy(shot.pos)
  }

  private killShot(shot: Shot) {
    shot.alive = false
    shot.mesh.visible = false
  }

  private clearShots() {
    for (const s of this.shots) this.killShot(s)
  }

  private spawnBoom(pos: Vector3, scale: number, color = 0xffd2b4) {
    const b = this.booms.find((x) => !x.alive) ?? this.booms[0]
    b.alive = true
    b.age = 0
    b.life = 0.55 + scale * 0.25
    b.points.position.copy(pos)
    b.sprite.position.copy(pos)
    b.points.visible = true
    b.sprite.visible = true
    b.mat.color.set(color)
    b.mat.opacity = 1
    b.spriteMat.color.set(color)
    b.sprite.scale.setScalar(scale * 2)
    for (let i = 0; i < b.positions.length; i += 3) {
      b.positions[i] = 0
      b.positions[i + 1] = 0
      b.positions[i + 2] = 0
      const dir = vA.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize()
      const sp = (4 + Math.random() * 14) * scale
      b.vels[i] = dir.x * sp
      b.vels[i + 1] = dir.y * sp
      b.vels[i + 2] = dir.z * sp
    }
    b.points.geometry.attributes.position.needsUpdate = true
  }

  private disposeMats(root: THREEGroup) {
    const gone = new Set<object>()
    root.traverse((obj) => {
      const mesh = obj as Mesh
      // Geometri de bırakılır (sistem değiştikçe GPU belleği şişmesin); paylaşılan önbellek geometrileri kalır.
      const geo = mesh.geometry as { dispose?: () => void; userData?: { keep?: boolean } } | undefined
      if (geo?.dispose && !geo.userData?.keep && !gone.has(geo)) {
        gone.add(geo)
        geo.dispose()
      }
      const mat = mesh.material as { dispose?: () => void } | { dispose?: () => void }[] | undefined
      if (!mat) return
      const list = Array.isArray(mat) ? mat : [mat]
      for (const m of list) {
        if (!m || gone.has(m) || !m.dispose) continue
        gone.add(m)
        m.dispose()
      }
    })
  }

  private fadeTo(apply: () => void) {
    const token = ++this.fadeToken
    this.fading = true
    this.dom.fade.classList.add('on')
    window.setTimeout(() => {
      if (token !== this.fadeToken) return
      try {
        apply()
      } catch (err) {
        // Geçişte bir hata olsa bile ekran kararmış ve oyun kilitli kalmasın.
        console.error('fade apply failed', err)
      } finally {
        this.fading = false
        this.snapCamera = true
        this.applyPresentation()
        this.dom.fade.classList.remove('on')
      }
    }, 420)
  }

  private toggleMute() {
    if (this.save.settings.volume > 0.01) {
      this.muteMem = this.save.settings.volume
      this.setVolume(0)
    } else this.setVolume(this.muteMem || 0.72)
  }

  private setVolume(v: number) {
    this.save.settings.volume = v
    this.audio.setVolume(v)
    this.dom.vol.value = String(v)
    writeSave(this.save)
  }

  private setEasy(on: boolean) {
    this.save.settings.easy = on
    this.dom.easyTitle.checked = on
    this.dom.easyPause.checked = on
    writeSave(this.save)
  }

  private syncSettingsUi() {
    this.dom.easyTitle.checked = this.save.settings.easy
    this.dom.easyPause.checked = this.save.settings.easy
    this.dom.vol.value = String(this.save.settings.volume)
    this.dom.sens.value = String(this.save.settings.sens)
    this.dom.dead.value = String(this.save.settings.stickDead)
    this.dom.stick.value = String(this.save.settings.stickSens)
    must<HTMLInputElement>('set-invert').checked = this.save.settings.invert
    must<HTMLInputElement>('set-guide').checked = this.save.settings.guide
    must<HTMLInputElement>('set-music').checked = this.save.settings.music
    const right = this.save.settings.stickSide === 'right'
    document.body.classList.toggle('stick-right', right)
    must<HTMLElement>('set-side-left').classList.toggle('on', !right)
    must<HTMLElement>('set-side-right').classList.toggle('on', right)
    document.body.classList.toggle('no-guide', !this.save.settings.guide)
  }

  private showSettings() {
    this.syncSettingsUi()
    must<HTMLElement>('settings').classList.remove('hidden')
  }

  private hideSettings() {
    must<HTMLElement>('settings').classList.add('hidden')
  }

  /** Ev gezegenine rota: başka sistemdeysen kapı kapı, evdeysen doğrudan gezegene. */
  private routeHome() {
    const home = homeSystem(this.originId)
    const planet = UNIVERSES[home].planets.find((p) => p.home)
    this.route = planet ? { kind: 'planet', id: planet.id, system: home } : { kind: 'worm', id: home, system: home }
    const hops = this.hopsTo(home)
    this.toast(hops > 0 ? `Rota: eve (${UNIVERSES[home].name}) · ${hops} kapı` : `Rota: ${planet?.name ?? 'ev'}`)
  }

  /** Kapı ağında iki sistem arası en az geçiş sayısı. */
  private hopsTo(goal: UniId, from: UniId = this.universeId) {
    if (goal === from) return 0
    const dist = new Map<UniId, number>([[from, 0]])
    const queue: UniId[] = [from]
    while (queue.length) {
      const cur = queue.shift() as UniId
      for (const h of UNIVERSES[cur].holes) {
        if (h.kind !== 'worm' || !h.to || dist.has(h.to)) continue
        dist.set(h.to, (dist.get(cur) ?? 0) + 1)
        if (h.to === goal) return dist.get(h.to) ?? -1
        queue.push(h.to)
      }
    }
    return -1
  }

  /** Kapı ağı: zayıf ırklar solda, en gelişmişler sağda. Bulunduğun yer, evin ve rotanın yolu işaretli. */
  /** Uzak dev kara delik: Avlu dışındaki her sistemin göğünde, haritadaki Avlu yönünde parlayan halka. */
  private farHole: Group | null = null
  private paintFarHole() {
    if (!this.farHole) {
      const g = new Group()
      const ring = new SpriteMaterial({ map: glowTexture(), color: 0xff9a4a, transparent: true, blending: AdditiveBlending, depthWrite: false, fog: false, opacity: 0.9 })
      ring.toneMapped = false
      const halo = new Sprite(ring)
      halo.scale.set(2600, 2600, 1)
      const darkM = new MeshBasicMaterial({ color: 0x000000, fog: false, depthWrite: false })
      const dark = new Mesh(new SphereGeometry(330, 24, 16), darkM)
      dark.renderOrder = 2
      const diskM = new MeshBasicMaterial({ color: 0xffb070, fog: false, transparent: true, opacity: 0.55, blending: AdditiveBlending, depthWrite: false, side: DoubleSide })
      diskM.toneMapped = false
      const disk = new Mesh(new RingGeometry(420, 1300, 48), diskM)
      disk.rotation.x = -Math.PI / 2 + 0.35
      g.add(halo, disk, dark)
      g.name = 'farHole'
      this.scene.add(g)
      this.farHole = g
    }
    const g = this.farHole
    const show = this.universeId !== 'avlu' && (this.mode === 'map' || this.mode === 'combat' || this.mode === 'pause')
    g.visible = show
    if (!show) return
    const a = Game.NET_LAYOUT[this.universeId]
    const b = Game.NET_LAYOUT.avlu
    vO5.set(b[0] - a[0], -0.08, b[1] - a[1])
    if (vO5.lengthSq() < 1e-6) vO5.set(1, -0.08, 0)
    vO5.normalize()
    g.position.copy(this.camera.position).addScaledVector(vO5, SKY_RADIUS * 0.8)
  }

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

  /** Sahiplik rengi: oyuncu yeşil, ırklar kendi savaş rengi. */
  ownerColor(o: OriginId) {
    if (o === this.originId) return '#7dff8a'
    return `#${WAR[o].color.toString(16).padStart(6, '0')}`
  }

  private routePath(): UniId[] {
    const goal = this.route?.system
    if (!goal) return []
    const path: UniId[] = [this.universeId]
    let cur = this.universeId
    for (let i = 0; i < 12 && cur !== goal; i++) {
      const next = this.nextGate(cur, goal)
      if (!next) break
      path.push(next)
      cur = next
    }
    return path
  }

  private drawNetMap() {
    const canvas = must<HTMLCanvasElement>('net-map')
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const W = canvas.width
    const H = canvas.height
    ctx.clearRect(0, 0, W, H)
    const at = (id: UniId) => [Game.NET_LAYOUT[id][0] * W, Game.NET_LAYOUT[id][1] * H] as const
    const path = this.routePath()
    const onPath = (a: UniId, b: UniId) => {
      for (let i = 0; i + 1 < path.length; i++) if ((path[i] === a && path[i + 1] === b) || (path[i] === b && path[i + 1] === a)) return true
      return false
    }
    const ids = Object.keys(UNIVERSES) as UniId[]
    // Ortadaki dev kara delik: Sessiz Avlu.
    {
      const [x, y] = at('avlu')
      const t = performance.now() / 1000
      const g = ctx.createRadialGradient(x, y, 10, x, y, 120)
      g.addColorStop(0, 'rgba(0,0,0,1)')
      g.addColorStop(0.32, 'rgba(0,0,0,1)')
      g.addColorStop(0.36, 'rgba(255,200,120,0.95)')
      g.addColorStop(0.5, 'rgba(255,120,40,0.45)')
      g.addColorStop(1, 'rgba(255,90,20,0)')
      ctx.fillStyle = g
      ctx.beginPath()
      ctx.arc(x, y, 120, 0, Math.PI * 2)
      ctx.fill()
      ctx.save()
      ctx.translate(x, y)
      ctx.rotate(t * 0.2)
      ctx.scale(1, 0.32)
      ctx.strokeStyle = 'rgba(255,210,150,0.75)'
      ctx.lineWidth = 6
      ctx.beginPath()
      ctx.arc(0, 0, 92, 0, Math.PI * 2)
      ctx.stroke()
      ctx.restore()
      ctx.fillStyle = '#000'
      ctx.beginPath()
      ctx.arc(x, y, 36, 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.lineCap = 'round'
    for (const a of ids) {
      for (const h of UNIVERSES[a].holes) {
        if (h.kind !== 'worm' || !h.to || a > h.to) continue
        const [x1, y1] = at(a)
        const [x2, y2] = at(h.to)
        const hot = onPath(a, h.to)
        ctx.strokeStyle = hot ? '#ffe27a' : 'rgba(170,130,255,0.35)'
        ctx.lineWidth = hot ? 7 : 3
        ctx.setLineDash(hot ? [] : [10, 8])
        ctx.beginPath()
        ctx.moveTo(x1, y1)
        ctx.lineTo(x2, y2)
        ctx.stroke()
      }
    }
    ctx.setLineDash([])
    // Sahiplik: her sistemde kimin kaç kolonisi var (halka dilimleri ırk renginde).
    const owners = new Map<UniId, Map<OriginId, number>>()
    for (const c of Object.values(this.colonies)) {
      if (!c) continue
      const m = owners.get(c.universe) ?? new Map<OriginId, number>()
      m.set(c.owner, (m.get(c.owner) ?? 0) + 1)
      owners.set(c.universe, m)
    }
    const home = homeSystem(this.originId)
    ctx.textAlign = 'center'
    for (const id of ids) {
      if (id === 'avlu') continue
      const [x, y] = at(id)
      const here = id === this.universeId
      const R = here ? 30 : 25
      const m = owners.get(id)
      const total = m ? [...m.values()].reduce((a, b) => a + b, 0) : 0
      ctx.fillStyle = 'rgba(20,24,32,0.95)'
      ctx.beginPath()
      ctx.arc(x, y, R, 0, Math.PI * 2)
      ctx.fill()
      if (m && total) {
        let a0 = -Math.PI / 2
        // En çok koloniye sahip olan ortayı boyar.
        const top = [...m.entries()].sort((p, q) => q[1] - p[1])[0][0]
        ctx.fillStyle = this.ownerColor(top)
        ctx.globalAlpha = 0.35
        ctx.beginPath()
        ctx.arc(x, y, R - 6, 0, Math.PI * 2)
        ctx.fill()
        ctx.globalAlpha = 1
        for (const [o, n] of m) {
          const a1 = a0 + (n / total) * Math.PI * 2
          ctx.strokeStyle = this.ownerColor(o)
          ctx.lineWidth = 9
          ctx.beginPath()
          ctx.arc(x, y, R, a0, a1)
          ctx.stroke()
          a0 = a1
        }
      } else {
        ctx.strokeStyle = 'rgba(140,150,166,0.6)'
        ctx.lineWidth = 3
        ctx.beginPath()
        ctx.arc(x, y, R, 0, Math.PI * 2)
        ctx.stroke()
      }
      if (here) {
        ctx.strokeStyle = '#ffffff'
        ctx.lineWidth = 3
        ctx.beginPath()
        ctx.arc(x, y, R + 9, 0, Math.PI * 2)
        ctx.stroke()
      }
      ctx.fillStyle = '#f3ead8'
      ctx.font = `${here || id === home ? 'bold ' : ''}24px sans-serif`
      ctx.fillText(`${id === home ? '⌂ ' : ''}${UNIVERSES[id].name}`, x, y - R - 12)
      ctx.font = '19px sans-serif'
      ctx.fillStyle = '#c9b89a'
      ctx.fillText(total ? `${total} koloni` : 'boş · Garibanlar', x, y + R + 24)
      // O sistemde yoldaki seferler ve süren kara çatışmaları (tanıdığın ırklarınki).
      const flying = this.sorties.filter((q) => q.uid === id && q.land == null && this.knownRace(q.by)).length
      const fights = this.brawls.filter((q) => q.uid === id && this.knownRace(q.a.fac)).length
      if (flying || fights) {
        ctx.fillStyle = '#ff9a7a'
        ctx.fillText([flying ? `🚀 ${flying} filo yolda` : '', fights ? `⚔ ${fights} çatışma` : ''].filter(Boolean).join(' · '), x, y + R + 46)
      }
      if (here) {
        ctx.fillStyle = '#ffe27a'
        ctx.fillText('buradasın', x, y + 7)
      }
    }
    {
      const [x, y] = at('avlu')
      ctx.fillStyle = '#ffe2b0'
      ctx.font = 'bold 24px sans-serif'
      ctx.fillText('Sessiz Avlu', x, y + 150)
      ctx.font = '18px sans-serif'
      ctx.fillStyle = '#c9b89a'
      ctx.fillText('galaksinin kalbi · dev kara delik', x, y + 174)
    }
    // Lejant: ırk renkleri.
    ctx.textAlign = 'left'
    ctx.font = '17px sans-serif'
    let lx = 16
    for (const o of ORIGINS) {
      const col = this.ownerColor(o.id)
      ctx.fillStyle = col
      ctx.fillRect(lx, H - 24, 14, 14)
      ctx.fillStyle = '#e7e3da'
      const name = o.id === this.originId ? 'Sen' : originLook(o.id).name
      ctx.fillText(name, lx + 19, H - 12)
      lx += 22 + ctx.measureText(name).width + 14
    }
    const hops = this.hopsTo(home)
    this.domSet('net-line', `Halka dilimleri: o sistemde kimin kaç kolonisi var. Sarı çizgi: rotan. ${hops > 0 ? `Eve ${hops} kapı.` : 'Evdesin.'} Bir sisteme dokun: GPS oraya götürür.`)
  }

  private netClick(event: MouseEvent) {
    const canvas = event.currentTarget as HTMLCanvasElement
    const rect = canvas.getBoundingClientRect()
    const x = ((event.clientX - rect.left) / rect.width) * canvas.width
    const y = ((event.clientY - rect.top) / rect.height) * canvas.height
    let best: UniId | null = null
    let bestD = 70
    for (const id of Object.keys(Game.NET_LAYOUT) as UniId[]) {
      const d = Math.hypot(Game.NET_LAYOUT[id][0] * canvas.width - x, Game.NET_LAYOUT[id][1] * canvas.height - y)
      if (d < bestD) {
        bestD = d
        best = id
      }
    }
    if (!best) return
    if (best === this.universeId) return
    if (best === 'avlu') {
      this.route = { kind: 'hole', id: 'avlu', system: 'avlu' }
      this.toast(`GPS: Sessiz Avlu'nun kara deliği · ${this.hopsTo('avlu')} kapı`)
      this.drawNetMap()
      return
    }
    const planet = UNIVERSES[best].planets.find((p) => p.home)
    this.route = planet ? { kind: 'planet', id: planet.id, system: best } : { kind: 'worm', id: best, system: best }
    this.toast(`Rota: ${UNIVERSES[best].name} · ${this.hopsTo(best)} kapı`)
    this.drawNetMap()
  }

  /** Bu sistemin üstten haritası: gezegenler sahiplerinin renginde, eşikler, güneş ve sen. Dokun: GPS rotası. */
  private sysSpots: { x: number; y: number; r: number; route: RouteTarget; name: string }[] = []
  private drawSysMap() {
    const canvas = document.getElementById('sys-map') as HTMLCanvasElement | null
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const W = canvas.width
    const H = canvas.height
    ctx.clearRect(0, 0, W, H)
    this.domSet('sys-title', `Bu sistem · ${UNIVERSES[this.universeId].name}`)
    // Merkez: yıldız (yoksa sistemin ortası). Uzaklık karekökle açılır: iç gezegenler ve aylar sıkışmaz.
    const star = this.planets.find((p) => p.def.heat)
    const cx0 = star ? star.pos.x : 0
    const cz0 = star ? star.pos.z : 0
    let ext = 100
    for (const p of this.planets) ext = Math.max(ext, Math.hypot(p.pos.x - cx0, p.pos.z - cz0))
    for (const h of this.holes) ext = Math.max(ext, Math.hypot(h.pos.x - cx0, h.pos.z - cz0))
    const RX = W / 2 - 70
    const RY = H / 2 - 46
    const proj = (v: Vector3) => {
      const dx = v.x - cx0
      const dz = v.z - cz0
      const d = Math.hypot(dx, dz)
      if (d < 1e-3) return { x: W / 2, y: H / 2 }
      const f = Math.sqrt(Math.min(1.15, d / ext))
      return { x: W / 2 + (dx / d) * f * RX, y: H / 2 + (dz / d) * f * RY }
    }
    type Body = { x: number; y: number; r: number; p?: Planet; h?: Hole }
    const bodies: Body[] = []
    // Geniş yerleşim: her gövde gerçek yönünde kalır ama uzaklığı SIRASINA göre eşit halkalara dağıtılır,
    // böylece iç gezegenler/aylar merkezde yığılmaz; harita tüm tuvali kullanır.
    const order: { v: Vector3; r: number; p?: Planet; h?: Hole }[] = []
    for (const p of this.planets) order.push({ v: p.pos, r: p.def.heat ? 16 : clamp(6 + p.def.radius * 0.07, 7, 22), p })
    for (const h of this.holes) order.push({ v: h.pos, r: h.kind === 'hole' ? 16 : 10, h })
    const ringed = order.filter((o) => !o.p?.def.heat).sort((a, b) => Math.hypot(a.v.x - cx0, a.v.z - cz0) - Math.hypot(b.v.x - cx0, b.v.z - cz0))
    const nR = Math.max(1, ringed.length)
    const rank = new Map<object, number>()
    ringed.forEach((o, i) => rank.set(o, 0.2 + (0.8 * (i + 1)) / nR))
    for (const o of order) {
      if (o.p?.def.heat) {
        const q = proj(o.v)
        bodies.push({ ...q, r: o.r, p: o.p })
        continue
      }
      const dx = o.v.x - cx0
      const dz = o.v.z - cz0
      const a = Math.hypot(dx, dz) < 1e-3 ? 0 : Math.atan2(dz, dx)
      const f = rank.get(o) ?? 1
      bodies.push({ x: W / 2 + Math.cos(a) * f * RX, y: H / 2 + Math.sin(a) * f * RY, r: o.r, p: o.p, h: o.h })
    }
    // Yörünge halkaları (silik): sıranın okunmasını kolaylaştırır.
    ctx.strokeStyle = 'rgba(200,190,160,0.10)'
    ctx.lineWidth = 1
    for (const o of ringed) {
      const f = rank.get(o) ?? 1
      ctx.beginPath()
      ctx.ellipse(W / 2, H / 2, f * RX, f * RY, 0, 0, Math.PI * 2)
      ctx.stroke()
    }
    // Çok yakın gövdeleri ayır (yalnız çizimde): birbirini itip en az 34 piksel boşluk bırakırlar.
    for (let it = 0; it < 24; it++) {
      for (let i = 0; i < bodies.length; i++) {
        for (let j = i + 1; j < bodies.length; j++) {
          const A = bodies[i]
          const B = bodies[j]
          let dx = B.x - A.x
          let dy = B.y - A.y
          let d = Math.hypot(dx, dy)
          const need = A.r + B.r + 70
          if (d >= need) continue
          if (d < 0.01) {
            dx = 1
            dy = 0
            d = 1
          }
          const push = (need - d) / 2
          const heavyA = A.p?.def.heat ? 0 : 1
          const heavyB = B.p?.def.heat ? 0 : 1
          A.x -= (dx / d) * push * heavyA
          A.y -= (dy / d) * push * heavyA
          B.x += (dx / d) * push * heavyB
          B.y += (dy / d) * push * heavyB
        }
      }
      for (const b of bodies) {
        b.x = clamp(b.x, 40, W - 40)
        b.y = clamp(b.y, 34, H - 34)
      }
    }
    this.sysSpots = []
    ctx.textAlign = 'center'
    ctx.font = '600 21px sans-serif'
    // Yazılar çakışmasın: her etiket yerleştirilen kutularla karşılaştırılır, çakışırsa aşağı/yukarı kayar.
    const boxes: { x0: number; y0: number; x1: number; y1: number }[] = []
    for (const b of bodies) boxes.push({ x0: b.x - b.r, y0: b.y - b.r, x1: b.x + b.r, y1: b.y + b.r })
    const label = (text: string, x: number, y: number, color: string) => {
      if (!text) return
      const w = ctx.measureText(text).width + 6
      const tries = [0, 22, -22, 44, -44, 66, -66, 88, -88]
      for (const dy of tries) {
        const yy = y + dy
        const r = { x0: x - w / 2, y0: yy - 18, x1: x + w / 2, y1: yy + 5 }
        if (!boxes.some((o) => r.x0 < o.x1 && r.x1 > o.x0 && r.y0 < o.y1 && r.y1 > o.y0) || dy === tries[tries.length - 1]) {
          boxes.push(r)
          ctx.fillStyle = color
          ctx.fillText(text, x, yy)
          return
        }
      }
    }
    const target = this.route && this.route.system === this.universeId ? this.route : null
    for (const b of bodies) {
      const p = b.p
      if (!p) continue
      const { x, y, r } = b
      const c = this.colonies[p.def.id]
      if (p.def.heat) {
        const g = ctx.createRadialGradient(x, y, 0, x, y, r * 1.8)
        g.addColorStop(0, '#fff6c8')
        g.addColorStop(0.5, '#ffb84a')
        g.addColorStop(1, 'rgba(255,140,40,0)')
        ctx.fillStyle = g
        ctx.beginPath()
        ctx.arc(x, y, r * 1.8, 0, Math.PI * 2)
        ctx.fill()
        continue
      }
      ctx.fillStyle = `#${p.def.color.toString(16).padStart(6, '0')}`
      ctx.beginPath()
      ctx.arc(x, y, r, 0, Math.PI * 2)
      ctx.fill()
      if (c && c.universe === this.universeId) {
        ctx.strokeStyle = this.ownerColor(c.owner)
        ctx.lineWidth = 5
        ctx.beginPath()
        ctx.arc(x, y, r + 4, 0, Math.PI * 2)
        ctx.stroke()
      }
      if (target && target.kind === 'planet' && target.id === p.def.id) {
        ctx.strokeStyle = '#ffe27a'
        ctx.lineWidth = 3
        ctx.setLineDash([6, 5])
        ctx.beginPath()
        ctx.arc(x, y, r + 11, 0, Math.PI * 2)
        ctx.stroke()
        ctx.setLineDash([])
      }
      this.sysSpots.push({ x, y, r: r + 12, route: { kind: 'planet', id: p.def.id, system: this.universeId }, name: p.def.name })
    }
    for (const b of bodies) {
      const h = b.h
      if (!h) continue
      const { x, y } = b
      if (h.kind === 'worm' && h.to) {
        ctx.strokeStyle = '#b48aff'
        ctx.lineWidth = 4
        ctx.beginPath()
        ctx.arc(x, y, 10, 0, Math.PI * 2)
        ctx.stroke()
        this.sysSpots.push({ x, y, r: 22, route: { kind: 'worm', id: h.to, system: this.universeId }, name: `eşik → ${UNIVERSES[h.to].name}` })
      } else if (h.kind === 'hole') {
        ctx.fillStyle = '#000'
        ctx.strokeStyle = '#ffb870'
        ctx.lineWidth = 4
        ctx.beginPath()
        ctx.arc(x, y, 16, 0, Math.PI * 2)
        ctx.fill()
        ctx.stroke()
        this.sysSpots.push({ x, y, r: 26, route: { kind: 'hole', id: this.universeId, system: this.universeId }, name: 'kara delik' })
      }
    }
    // Bir noktanın haritadaki yeri: en yakın gövdeye göre (ayrılmış çizimde de doğru yerde görünsün).
    const place = (pos: Vector3) => {
      let at = proj(pos)
      let near: Body | null = null
      let nd = Infinity
      for (const b of bodies) {
        const src = b.p ? b.p.pos : b.h ? b.h.pos : null
        if (!src) continue
        const d = src.distanceTo(pos)
        if (d < nd) {
          nd = d
          near = b
        }
      }
      const src = near?.p?.pos ?? near?.h?.pos
      if (near && src && nd < 700) {
        const raw = proj(src)
        const q = proj(pos)
        at = { x: near.x + (q.x - raw.x), y: near.y + (q.y - raw.y) }
        if (Math.hypot(at.x - near.x, at.y - near.y) < near.r + 8) {
          const a = Math.atan2(at.y - near.y, at.x - near.x) || -Math.PI / 2
          at = { x: near.x + Math.cos(a) * (near.r + 12), y: near.y + Math.sin(a) * (near.r + 12) }
        }
      }
      return at
    }
    const me = place(this.pos)
    // Canlı rota çizgisi: senden gideceğin yere (başka sistemse oraya giden eşiğe); harita açıkken sürekli güncellenir.
    if (this.route) {
      const r = this.route
      const next = r.system === this.universeId ? null : this.nextGate(this.universeId, r.system)
      const goal =
        r.system === this.universeId
          ? bodies.find((b) => (r.kind === 'planet' ? b.p?.def.id === r.id : r.kind === 'worm' ? b.h?.kind === 'worm' && b.h.to === r.id : b.h?.kind === 'hole'))
          : bodies.find((b) => b.h?.kind === 'worm' && b.h.to === next)
      if (goal) {
        const dx = goal.x - me.x
        const dy = goal.y - me.y
        const L = Math.hypot(dx, dy)
        if (L > goal.r + 14) {
          const ux = dx / L
          const uy = dy / L
          const ex = goal.x - ux * (goal.r + 8)
          const ey = goal.y - uy * (goal.r + 8)
          ctx.save()
          ctx.strokeStyle = 'rgba(255,226,122,0.95)'
          ctx.lineWidth = 4
          ctx.setLineDash([14, 10])
          ctx.lineDashOffset = -((this.clockT * 40) % 24)
          ctx.shadowColor = 'rgba(255,200,90,0.8)'
          ctx.shadowBlur = 8
          ctx.beginPath()
          ctx.moveTo(me.x + ux * 12, me.y + uy * 12)
          ctx.lineTo(ex, ey)
          ctx.stroke()
          ctx.setLineDash([])
          // Ok ucu.
          ctx.fillStyle = 'rgba(255,226,122,0.95)'
          ctx.beginPath()
          ctx.moveTo(ex, ey)
          ctx.lineTo(ex - ux * 16 - uy * 8, ey - uy * 16 + ux * 8)
          ctx.lineTo(ex - ux * 16 + uy * 8, ey - uy * 16 - ux * 8)
          ctx.closePath()
          ctx.fill()
          ctx.restore()
          const wp = this.waypoint()
          const dist = wp ? Math.round(wp.distanceTo(this.pos)) : 0
          const dest = r.system === this.universeId ? '' : ` → ${UNIVERSES[r.system].name}`
          label(`${dist.toLocaleString('tr-TR')}${dest}`, (me.x + ex) / 2, (me.y + ey) / 2 - 8, '#ffe27a')
        }
      }
    }
    // Yoldaki filolar (seferler): ırk renginde, gemi sayısıyla; inmiş çatışmalar ⚔.
    ctx.font = '600 17px sans-serif'
    for (const fl of this.fleets) {
      if (!fl.faction || fl.gariban) continue
      const q = place(fl.pos)
      const s = this.sortieById(fl.sortie)
      ctx.fillStyle = this.ownerColor(fl.faction)
      ctx.beginPath()
      ctx.moveTo(q.x, q.y - 8)
      ctx.lineTo(q.x + 7, q.y)
      ctx.lineTo(q.x, q.y + 8)
      ctx.lineTo(q.x - 7, q.y)
      ctx.closePath()
      ctx.fill()
      const tag = s ? (s.flee ? 'kaçıyor' : s.chase != null ? 'kovalıyor' : s.kind === 'raid' ? 'baskın' : s.kind === 'found' ? 'karakol' : 'dönüş') : ''
      ctx.fillStyle = '#f3ead8'
      ctx.fillText(`${fl.count}${tag ? ' · ' + tag : ''}`, q.x, q.y - 12)
      if (s && !s.flee) {
        const g = this.sortieGoal(s, vO7)
        if (g) {
          const t = place(g.pt)
          ctx.save()
          ctx.strokeStyle = this.ownerColor(fl.faction)
          ctx.globalAlpha = 0.45
          ctx.lineWidth = 2
          ctx.setLineDash([4, 6])
          ctx.beginPath()
          ctx.moveTo(q.x, q.y)
          ctx.lineTo(t.x, t.y)
          ctx.stroke()
          ctx.restore()
        }
      }
    }
    for (const b of this.brawls) {
      if (b.uid !== this.universeId) continue
      const body = bodies.find((x) => x.p?.def.id === b.planetId)
      if (!body) continue
      ctx.fillStyle = '#ff7a5a'
      ctx.font = '700 22px sans-serif'
      ctx.fillText('⚔', body.x + body.r + 10, body.y - body.r - 2)
    }
    if (this.groundWar && this.colonies[this.groundWar.planetId]?.universe === this.universeId) {
      const body = bodies.find((x) => x.p?.def.id === this.groundWar?.planetId)
      if (body) {
        ctx.fillStyle = '#ff7a5a'
        ctx.font = '700 22px sans-serif'
        ctx.fillText('⚔', body.x + body.r + 10, body.y - body.r - 2)
      }
    }
    ctx.font = '600 21px sans-serif'
    ctx.fillStyle = '#ffffff'
    ctx.beginPath()
    ctx.moveTo(me.x, me.y - 11)
    ctx.lineTo(me.x - 8, me.y + 8)
    ctx.lineTo(me.x + 8, me.y + 8)
    ctx.closePath()
    ctx.fill()
    boxes.push({ x0: me.x - 9, y0: me.y - 12, x1: me.x + 9, y1: me.y + 9 })
    label('sen', me.x, me.y + 26, '#ffe27a')
    // Etiketler en sonda (çakışma denetimiyle): ad üstte, sahibi altta.
    for (const b of bodies) {
      const p = b.p
      if (p) {
        if (p.def.heat) {
          label(p.def.name, b.x, b.y - b.r * 1.8 - 6, '#ffe2b0')
          continue
        }
        const c = this.colonies[p.def.id]
        const wild = !c && !p.def.home && !this.cleared.has(p.def.id) && p.def.landable !== false
        label(p.def.name, b.x, b.y - b.r - 8, '#f3ead8')
        label(c ? (this.mine(c) ? (c.kind === 'main' ? 'ana üssün' : 'senin') : originLook(c.owner).name) : wild ? 'Garibanlar' : '', b.x, b.y + b.r + 18, c ? this.ownerColor(c.owner) : '#a8b89a')
      } else if (b.h?.kind === 'worm' && b.h.to) label(`eşik → ${UNIVERSES[b.h.to].name}`, b.x, b.y + 28, '#d8c4ff')
      else if (b.h?.kind === 'hole') label('kara delik', b.x, b.y + 34, '#ffe2b0')
    }
  }

  private sysClick(event: MouseEvent) {
    const canvas = event.currentTarget as HTMLCanvasElement
    const rect = canvas.getBoundingClientRect()
    const x = ((event.clientX - rect.left) / rect.width) * canvas.width
    const y = ((event.clientY - rect.top) / rect.height) * canvas.height
    let best: (typeof this.sysSpots)[number] | null = null
    let bd = Infinity
    for (const s of this.sysSpots) {
      const d = Math.hypot(s.x - x, s.y - y)
      if (d < Math.max(s.r, 30) && d < bd) {
        bd = d
        best = s
      }
    }
    if (!best) return
    this.route = best.route
    this.routeByQuest = false
    this.toast(`GPS: ${best.name}`)
    this.drawSysMap()
    this.drawNetMap()
  }

  /** Harita sekmesi: gezegen (yayayken), sistem (gemide), galaksi. */
  private mapTabNow: 'planet' | 'sys' | 'net' = 'sys'
  private mapRefreshT = 0
  mapTab(tab: 'planet' | 'sys' | 'net') {
    if (tab === 'planet' && !(this.layer === 'foot' && this.footPlanet)) tab = 'sys'
    this.mapTabNow = tab
    for (const b of document.querySelectorAll<HTMLButtonElement>('#map-tabs button')) {
      b.classList.toggle('on', b.dataset.tab === tab)
      if (b.dataset.tab === 'planet') b.disabled = !(this.layer === 'foot' && this.footPlanet)
    }
    for (const id of ['planet', 'sys', 'net']) document.getElementById(`map-${id}`)?.classList.toggle('on', id === tab)
    if (tab === 'planet') this.drawPlanetMap()
    if (tab === 'sys') this.drawSysMap()
    if (tab === 'net') this.drawNetMap()
  }

  /** Gezegen haritası: ortada sen (yukarısı baktığın yön), gezegenin tamamı bir daire içinde (kenar = tam karşı taraf).
   *  Üsler ırk renginde, taretler, yataklar, yerliler, birlikler, gemin. */
  private drawPlanetMap() {
    const planet = this.footPlanet
    const cv = document.getElementById('planet-map') as HTMLCanvasElement | null
    if (!planet || !cv) return
    const ctx = cv.getContext('2d')
    if (!ctx) return
    const W = cv.width
    const cx = W / 2
    const rad = W / 2 - 14
    const R = planet.def.radius
    const me = this.pos.clone().sub(planet.pos).normalize()
    // Yön: "yukarı" baktığın yön (ileri), sağ = ileri × yukarı.
    const fwd = this.footForward.clone().addScaledVector(me, -this.footForward.dot(me)).normalize()
    const right = new Vector3().crossVectors(fwd, me).normalize()
    const proj = (dir: Vector3) => {
      const a = Math.acos(clamp(dir.dot(me), -1, 1))
      const t = new Vector3().copy(dir).addScaledVector(me, -dir.dot(me))
      if (t.lengthSq() < 1e-9) return { x: cx, y: cx, arc: 0 }
      t.normalize()
      const r = (a / Math.PI) * rad
      return { x: cx + t.dot(right) * r, y: cx - t.dot(fwd) * r, arc: a * R }
    }
    ctx.clearRect(0, 0, W, W)
    const col = `#${planet.def.color.toString(16).padStart(6, '0')}`
    const g = ctx.createRadialGradient(cx, cx, 10, cx, cx, rad)
    g.addColorStop(0, col)
    g.addColorStop(1, '#0a0c12')
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.arc(cx, cx, rad, 0, Math.PI * 2)
    ctx.fill()
    // Uzaklık halkaları (her biri yürüyerek ne kadar).
    ctx.strokeStyle = 'rgba(255,255,255,0.14)'
    ctx.fillStyle = 'rgba(255,255,255,0.45)'
    ctx.font = '600 14px Outfit, sans-serif'
    for (const f of [0.25, 0.5, 0.75]) {
      ctx.beginPath()
      ctx.arc(cx, cx, rad * f, 0, Math.PI * 2)
      ctx.stroke()
      ctx.fillText(`${fmt(f * Math.PI * R)} m`, cx + 6, cx - rad * f + 16)
    }
    const dot = (p: { x: number; y: number }, color: string, size: number, label?: string, glyph?: string) => {
      ctx.fillStyle = color
      if (glyph) {
        ctx.font = `700 ${size * 2.2}px Outfit, sans-serif`
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText(glyph, p.x, p.y)
      } else {
        ctx.beginPath()
        ctx.arc(p.x, p.y, size, 0, Math.PI * 2)
        ctx.fill()
      }
      if (label) {
        ctx.font = '700 15px Outfit, sans-serif'
        ctx.textAlign = 'center'
        ctx.textBaseline = 'top'
        ctx.fillStyle = 'rgba(0,0,0,0.6)'
        const w = ctx.measureText(label).width + 10
        ctx.fillRect(p.x - w / 2, p.y + size + 4, w, 20)
        ctx.fillStyle = '#fff'
        ctx.fillText(label, p.x, p.y + size + 6)
      }
      ctx.textAlign = 'start'
      ctx.textBaseline = 'alphabetic'
    }
    // Yataklar.
    for (const d of planet.deposits) {
      if (d.left <= 0) continue
      const p = proj(this.worldDir(d.dir, planet, new Vector3()))
      dot(p, d.kind === 'crystal' ? '#9af0ff' : '#ffc85a', 5, undefined, d.kind === 'crystal' ? '◆' : '⛏')
    }
    // Yerliler.
    for (const l of this.locals) if (l.alive) dot(proj(l.home), l.friendly ? '#9adf9a' : '#ff9a6a', 3.5)
    // Üs, taretler.
    const c = this.colonyHere(planet)
    if (c) {
      const owner = this.mine(c) ? '#7ad7ff' : `#${WAR[c.owner].color.toString(16).padStart(6, '0')}`
      for (const t of c.turrets) if (t.alive) dot(proj(this.worldDir(t.dir, planet, new Vector3())), owner, 7, undefined, t.kind === 'hava' ? '✦' : '▲')
      const p = proj(this.worldDir(c.dir, planet, new Vector3()))
      dot(p, owner, 11, `${this.mine(c) ? 'Üssün' : factionName(c.owner)} · ${fmt(p.arc)} m`, '⌂')
    }
    // Birlikler: senin ekibin yeşil, düşman kırmızı, üs halkı soluk.
    for (const u of this.units) {
      if (!u.alive) continue
      const col2 = u.squad ? '#7cf09a' : this.hostileToPlayer(u.faction) ? '#ff5a4a' : 'rgba(255,255,255,0.55)'
      dot(proj(u.dir), col2, u.squad ? 4 : 3)
    }
    // Gemin.
    if (this.parkedShip) {
      const sp = proj(this.parkedShip.clone().sub(planet.pos).normalize())
      dot(sp, '#ffe2a8', 9, `Gemin · ${fmt(sp.arc)} m`, '✈')
    }
    // Sen: ortada, yukarı bakan ok.
    ctx.fillStyle = '#fff'
    ctx.beginPath()
    ctx.moveTo(cx, cx - 16)
    ctx.lineTo(cx + 10, cx + 10)
    ctx.lineTo(cx, cx + 4)
    ctx.lineTo(cx - 10, cx + 10)
    ctx.closePath()
    ctx.fill()
    this.domSet('pmap-title', `${planet.def.name} · yüzey haritası`)
    this.domSet('pmap-legend', 'Ortada sen; yukarısı baktığın yön, kenar gezegenin tam karşı tarafı. ⌂ üs · ▲ kara tareti · ✦ hava savunma · ⛏ maden · ◆ kristal · ✈ gemin · yeşil ekibin · kırmızı düşman · turuncu yerli.')
  }

  openMap() {
    this.mapTab(this.layer === 'foot' && this.footPlanet ? 'planet' : 'sys')
    const list = must<HTMLDivElement>('map-list')
    list.innerHTML = ''
    const add = (label: string, route: RouteTarget) => {
      const btn = document.createElement('button')
      btn.type = 'button'
      btn.textContent = label
      btn.addEventListener('click', () => {
        this.route = route
        must<HTMLElement>('starmap').classList.add('hidden')
        this.toast(`Rota: ${label}`)
      })
      list.append(btn)
    }
    for (const planet of this.planets) {
      if (planet.def.heat) continue
      const colony = this.colonies[planet.def.id]
      const tag = colony ? (!this.mine(colony) ? ` · ${factionName(colony.owner)}` : colony.kind === 'main' ? ' · Ana üs' : colony.founded ? ' · Koloni' : ' · Karakol') : ''
      add(`${planet.def.name}${tag}`, { kind: 'planet', id: planet.def.id, system: this.universeId })
      if (colony && this.mine(colony) && colony.universe === this.universeId) {
        add(`⌂ Üsse in · ${planet.def.name}`, { kind: 'planet', id: planet.def.id, system: this.universeId })
        const b = list.lastElementChild as HTMLButtonElement
        b.addEventListener('click', () => {
          this.baseLandId = planet.def.id
          this.toast(`Rota: ${planet.def.name}. Yaklaşınca L ile doğrudan üssün yanına inersin.`)
        })
      }
    }
    for (const hole of this.holes) {
      if (hole.kind !== 'worm' || !hole.to) continue
      add(`Eşik → ${UNIVERSES[hole.to].name}`, { kind: 'worm', id: hole.to, system: this.universeId })
    }
    for (const origin of ORIGINS) {
      const system = homeSystem(origin.id)
      if (system === this.universeId) continue
      add(`Sistem · ${UNIVERSES[system].name}`, { kind: 'worm', id: system, system })
    }
    must<HTMLElement>('starmap').classList.remove('hidden')
  }

  private hideControls() {
    this.dom.controls.classList.add('hidden')
  }

  private showControls() {
    this.dom.controls.classList.remove('hidden')
  }

  private bindUi() {
    const click = () => this.audio.ensure()
    window.addEventListener('pointerdown', click)
    window.addEventListener('keydown', () => this.audio.ensure())
    this.dom.intro.addEventListener('pointerdown', (e) => {
      if (this.mode !== 'intro') return
      e.preventDefault()
      this.skipIntro()
    })
    must<HTMLButtonElement>('btn-start').addEventListener('click', () => {
      this.audio.ensure()
      this.audio.ui()
      this.openSelect()
    })
    must<HTMLButtonElement>('sel-go').addEventListener('click', () => this.beginStory())
    must<HTMLElement>('cine').addEventListener('pointerdown', () => {
      this.cineTap = true
    })
    must<HTMLButtonElement>('btn-continue').addEventListener('click', () => {
      this.audio.ensure()
      this.audio.ui()
      this.loadGame()
    })
    this.refreshContinue()
    must<HTMLButtonElement>('story-go').addEventListener('click', () => {
      must<HTMLElement>('story').classList.add('hidden')
      if (this.mode === 'map' && !this.touchy()) this.input.requestLock()
      if (this.storyPending) {
        this.storyPending = false
        this.startRun()
      }
    })
    must<HTMLButtonElement>('quest').addEventListener('click', () => this.openJournal('quest'))
    must<HTMLButtonElement>('pa-journal').addEventListener('click', () => this.openJournal('quest'))
    must<HTMLButtonElement>('journal-x').addEventListener('click', () => must<HTMLElement>('journal').classList.add('hidden'))
    must<HTMLElement>('journal').addEventListener('click', (e) => {
      if (e.target === e.currentTarget) must<HTMLElement>('journal').classList.add('hidden')
    })
    document.querySelectorAll<HTMLButtonElement>('#journal .tabs button').forEach((b) =>
      b.addEventListener('click', () => {
        this.journalTab = (b.dataset.tab as 'quest' | 'story' | 'lore') ?? 'quest'
        this.renderJournal()
      }),
    )
    must<HTMLButtonElement>('sel-prev').addEventListener('click', () => this.stepOrigin(-1))
    {
      // Seçim sahnesini sürükleyerek döndür (fare ve dokunmatik).
      const stage = must<HTMLElement>('sel-stage')
      let lastX = 0
      let lastY = 0
      let id = -1
      stage.querySelectorAll<HTMLButtonElement>('.stage-views button').forEach((b) => {
        b.addEventListener('pointerdown', (e) => e.stopPropagation())
        b.addEventListener('click', () => this.setSelView((b.dataset.view as 'both' | 'char' | 'ship') ?? 'both'))
      })
      stage.addEventListener('pointerdown', (e) => {
        id = e.pointerId
        lastX = e.clientX
        lastY = e.clientY
        this.selDrag = true
        this.selHold = 4
        stage.setPointerCapture(e.pointerId)
      })
      stage.addEventListener('pointermove', (e) => {
        if (e.pointerId !== id) return
        this.selYaw += (e.clientX - lastX) * 0.012
        this.selPitch = clamp(this.selPitch + (e.clientY - lastY) * 0.01, -1.25, 1.25)
        lastX = e.clientX
        lastY = e.clientY
      })
      const up = (e: PointerEvent) => {
        if (e.pointerId !== id) return
        id = -1
        this.selDrag = false
      }
      stage.addEventListener('pointerup', up)
      stage.addEventListener('pointercancel', up)
    }
    must<HTMLButtonElement>('sel-next').addEventListener('click', () => this.stepOrigin(1))
    must<HTMLButtonElement>('ab1').addEventListener('click', () => this.tryAbility(1))
    must<HTMLButtonElement>('ab2').addEventListener('click', () => this.tryAbility(2))
    must<HTMLButtonElement>('btn-controls').addEventListener('click', () => this.showControls())
    must<HTMLButtonElement>('btn-map').addEventListener('click', () => this.openMap())
    for (const b of document.querySelectorAll<HTMLButtonElement>('#map-tabs button')) b.addEventListener('click', () => this.mapTab(b.dataset.tab as 'planet' | 'sys' | 'net'))
    must<HTMLButtonElement>('btn-diplo').addEventListener('click', () => this.openDiplo())
    must<HTMLButtonElement>('diplo-x').addEventListener('click', () => must<HTMLElement>('diplo').classList.add('hidden'))
    must<HTMLButtonElement>('orders-x').addEventListener('click', () => this.toggleOrders(false))
    must<HTMLButtonElement>('brief-go').addEventListener('click', () => this.closeBriefing())
    // Dokunmatik "⋯": ikincil düğmeleri aç/kapa.
    must<HTMLButtonElement>('touch-more').addEventListener('click', () => {
      document.body.classList.toggle('more-open')
      this.audio.ui()
    })
    must<HTMLElement>('diplo').addEventListener('click', (e) => {
      if (e.target === e.currentTarget) must<HTMLElement>('diplo').classList.add('hidden')
    })
    const enc: [string, Choice][] = [
      ['enc-peace', 'peace'],
      ['enc-trade', 'trade'],
      ['enc-pay', 'pay'],
      ['enc-demand', 'demand'],
      ['enc-attack', 'attack'],
      ['enc-flee', 'flee'],
    ]
    for (const [id, choice] of enc) must<HTMLButtonElement>(id).addEventListener('click', () => this.encounterChoose(choice))
    must<HTMLButtonElement>('enc-continue').addEventListener('click', () => this.closeEncounter())
    must<HTMLButtonElement>('enc-trade-done').addEventListener('click', () => {
      const enc = this.encounter
      if (enc) {
        enc.fleet.state = 'leave'
        bump(this.relOf(enc.faction), 3)
      }
      this.encounterAfter = null
      this.closeEncounter()
    })
    must<HTMLButtonElement>('photo-x').addEventListener('click', () => this.closePhoto())
    must<HTMLButtonElement>('photo-shot').addEventListener('click', () => this.savePhoto())
    must<HTMLButtonElement>('photo-filter').addEventListener('click', () => this.cyclePhotoFilter())
    must<HTMLButtonElement>('map-home').addEventListener('click', () => {
      this.routeHome()
      must<HTMLElement>('starmap').classList.add('hidden')
    })
    must<HTMLCanvasElement>('net-map').addEventListener('click', (event) => this.netClick(event))
    document.querySelector<HTMLElement>('.radar-wrap')?.addEventListener('click', (event) => {
      event.stopPropagation()
      this.toggleRadar()
    })
    must<HTMLButtonElement>('map-close').addEventListener('click', () => must<HTMLElement>('starmap').classList.add('hidden'))
    must<HTMLCanvasElement>('sys-map').addEventListener('click', (e) => this.sysClick(e))
    must<HTMLButtonElement>('controls-close').addEventListener('click', () => this.hideControls())
    must<HTMLButtonElement>('pa-resume').addEventListener('click', () => this.resume())
    must<HTMLButtonElement>('pa-controls').addEventListener('click', () => this.showControls())
    must<HTMLButtonElement>('pa-settings').addEventListener('click', () => this.showSettings())
    must<HTMLButtonElement>('btn-settings').addEventListener('click', () => this.showSettings())
    must<HTMLButtonElement>('settings-close').addEventListener('click', () => this.hideSettings())
    must<HTMLButtonElement>('settings-x').addEventListener('click', () => this.hideSettings())
    must<HTMLButtonElement>('controls-x').addEventListener('click', () => this.hideControls())
    // Panelin dışına (karartılmış alana) dokununca kapanır.
    for (const id of ['controls', 'settings']) {
      const el = must<HTMLElement>(id)
      el.addEventListener('click', (e) => {
        if (e.target === el) el.classList.add('hidden')
      })
    }
    const side = (v: 'left' | 'right') => {
      this.save.settings.stickSide = v
      writeSave(this.save)
      this.syncSettingsUi()
    }
    must<HTMLButtonElement>('set-side-left').addEventListener('click', () => side('left'))
    must<HTMLButtonElement>('set-side-right').addEventListener('click', () => side('right'))
    must<HTMLInputElement>('set-invert').addEventListener('change', (e) => {
      this.save.settings.invert = (e.target as HTMLInputElement).checked
      writeSave(this.save)
    })
    must<HTMLInputElement>('set-guide').addEventListener('change', (e) => {
      this.save.settings.guide = (e.target as HTMLInputElement).checked
      writeSave(this.save)
      this.syncSettingsUi()
    })
    must<HTMLInputElement>('set-music').addEventListener('change', (e) => {
      this.save.settings.music = (e.target as HTMLInputElement).checked
      writeSave(this.save)
      this.audio.setMusicOn(this.save.settings.music)
    })
    must<HTMLButtonElement>('pa-upgrade').addEventListener('click', () => this.openUpgrades())
    must<HTMLButtonElement>('pa-restart').addEventListener('click', () => this.openSelect())
    must<HTMLButtonElement>('pa-menu').addEventListener('click', () => this.goTitle())
    must<HTMLButtonElement>('up-continue').addEventListener('click', () => this.continueRun())
    must<HTMLButtonElement>('go-retry').addEventListener('click', () => this.openSelect())
    must<HTMLButtonElement>('go-menu').addEventListener('click', () => this.goTitle())
    this.dom.easyTitle.addEventListener('change', () => this.setEasy(this.dom.easyTitle.checked))
    this.dom.easyPause.addEventListener('change', () => this.setEasy(this.dom.easyPause.checked))
    this.dom.vol.addEventListener('input', () => this.setVolume(Number(this.dom.vol.value)))
    this.dom.sens.addEventListener('input', () => {
      this.save.settings.sens = Number(this.dom.sens.value)
      writeSave(this.save)
    })
    this.dom.dead.addEventListener('input', () => {
      this.save.settings.stickDead = Number(this.dom.dead.value)
      writeSave(this.save)
    })
    this.dom.stick.addEventListener('input', () => {
      this.save.settings.stickSens = Number(this.dom.stick.value)
      writeSave(this.save)
    })
    this.renderer.domElement.addEventListener('click', () => {
      if (this.mode === 'map' || this.mode === 'combat') this.input.requestLock()
    })
  }

  private domSet(id: string, text: string) {
    const el = document.getElementById(id)
    if (el && el.textContent !== text) el.textContent = text
  }

  private buildSky() {
    const n = 3400
    const pos = new Float32Array(n * 3)
    const phase = new Float32Array(n)
    const size = new Float32Array(n)
    const col = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) {
      const u = Math.random()
      const v = Math.random()
      const th = 2 * Math.PI * u
      const ph = Math.acos(2 * v - 1)
      const r = SKY_RADIUS * (0.86 + Math.random() * 0.1)
      pos[i * 3] = Math.sin(ph) * Math.cos(th) * r
      pos[i * 3 + 1] = Math.cos(ph) * r
      pos[i * 3 + 2] = Math.sin(ph) * Math.sin(th) * r
      phase[i] = Math.random() * Math.PI * 2
      size[i] = Math.random() < 0.06 ? 2.6 + Math.random() * 1.8 : 1.1 + Math.random() * 1.1
      const roll = Math.random()
      if (roll > 0.92) {
        col[i * 3] = 1
        col[i * 3 + 1] = 0.84
        col[i * 3 + 2] = 0.68
      } else if (roll < 0.1) {
        col[i * 3] = 0.7
        col[i * 3 + 1] = 0.82
        col[i * 3 + 2] = 1
      } else {
        const g = 0.75 + Math.random() * 0.25
        col[i * 3] = g
        col[i * 3 + 1] = g
        col[i * 3 + 2] = g + 0.04
      }
    }
    const geo = new BufferGeometry()
    geo.setAttribute('position', new BufferAttribute(pos, 3))
    geo.setAttribute('aPhase', new BufferAttribute(phase, 1))
    geo.setAttribute('aSize', new BufferAttribute(size, 1))
    geo.setAttribute('color', new BufferAttribute(col, 3))
    this.starMat = new ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uTint: { value: new Color(1, 1, 1) } },
      vertexShader: starVert,
      fragmentShader: starFrag,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
    })
    const stars = new Points(geo, this.starMat)
    stars.frustumCulled = false
    stars.renderOrder = -10
    this.scene.add(stars)
    this.stars = stars
    this.nebulaMat = new ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uTint: { value: new Color(1, 1, 1) } },
      vertexShader: nebulaVert,
      fragmentShader: nebulaFrag,
      side: BackSide,
      depthWrite: true,
    })
    const sky = new Mesh(new SphereGeometry(SKY_RADIUS, 48, 32), this.nebulaMat)
    sky.frustumCulled = false
    sky.renderOrder = -20
    this.scene.add(sky)
    this.sky = sky
  }

  private buildDisk() {
    const mat = new ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uInner: { value: 24 },
        uOuter: { value: 112 },
        uAlpha: { value: 0 },
        uHot: { value: new Color(1.25, 1.05, 0.82) },
        uMid: { value: new Color(0.95, 0.4, 0.09) },
        uEdge: { value: new Color(0.28, 0.045, 0.015) },
      },
      vertexShader: diskVert,
      fragmentShader: diskFrag,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      side: DoubleSide,
    })
    this.diskGeo = new RingGeometry(24, 112, 128, 4)
    return mat
  }

  private buildMotes() {
    const n = 180
    const pos = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2
      const r = 50 + Math.random() * 260
      pos[i * 3] = Math.cos(a) * r
      pos[i * 3 + 1] = (Math.random() - 0.5) * 70
      pos[i * 3 + 2] = Math.sin(a) * r
    }
    const geo = new BufferGeometry()
    geo.setAttribute('position', new BufferAttribute(pos, 3))
    const motes = new Points(
      geo,
      new PointsMaterial({ color: 0xaeb6c4, size: 0.35, transparent: true, opacity: 0.35, depthWrite: false }),
    )
    this.mapRoot.add(motes)
  }

  private buildIntro() {
    const n = 1500
    this.introPos = new Float32Array(n * 3)
    this.introVel = new Float32Array(n * 3)
    this.introHome = new Float32Array(n * 3)
    this.resetIntroParticles()
    const geo = new BufferGeometry()
    geo.setAttribute('position', new BufferAttribute(this.introPos, 3))
    const mat = new PointsMaterial({
      color: 0xe7eefc,
      size: 1.7,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      blending: AdditiveBlending,
      sizeAttenuation: true,
    })
    const pts = new Points(geo, mat)
    pts.frustumCulled = false
    pts.visible = false
    this.scene.add(pts)
    return pts
  }

  private resetIntroParticles() {
    const n = this.introPos.length / 3
    for (let i = 0; i < n; i++) {
      const arm = i % 3
      const u = (i % Math.floor(n / 3)) / (n / 3)
      const ang = u * Math.PI * 5.5 + arm * ((Math.PI * 2) / 3)
      const rad = 5 + u * 46
      this.introHome[i * 3] = Math.cos(ang) * rad
      this.introHome[i * 3 + 1] = (Math.random() - 0.5) * 3.5
      this.introHome[i * 3 + 2] = Math.sin(ang) * rad
      const th = Math.random() * Math.PI * 2
      const ph = Math.acos(2 * Math.random() - 1)
      const sp = 10 + Math.random() * 28
      this.introVel[i * 3] = Math.sin(ph) * Math.cos(th) * sp
      this.introVel[i * 3 + 1] = Math.cos(ph) * sp
      this.introVel[i * 3 + 2] = Math.sin(ph) * Math.sin(th) * sp
      this.introPos[i * 3] = 0
      this.introPos[i * 3 + 1] = 0
      this.introPos[i * 3 + 2] = 0
    }
  }

  private stepIntroParticles(dt: number) {
    const attr = this.introPoints.geometry.attributes.position as BufferAttribute
    const mat = this.introPoints.material as PointsMaterial
    const swirl = smoothstep(15, 26, this.introT)
    mat.opacity = this.introT < 4.6 ? 0 : 1 - smoothstep(25, 32, this.introT)
    mat.color.set(this.introT < 8 ? 0xffffff : this.introT < 16 ? 0xffe1c4 : 0xb7c6ea)
    if (this.introT < 4.6) {
      attr.needsUpdate = true
      return
    }
    for (let i = 0; i < this.introPos.length; i += 3) {
      let x = this.introPos[i]
      let y = this.introPos[i + 1]
      let z = this.introPos[i + 2]
      x += this.introVel[i] * dt * (1 - swirl)
      y += this.introVel[i + 1] * dt * (1 - swirl)
      z += this.introVel[i + 2] * dt * (1 - swirl)
      this.introVel[i] *= 1 - dt * 0.28
      this.introVel[i + 1] *= 1 - dt * 0.28
      this.introVel[i + 2] *= 1 - dt * 0.28
      if (swirl > 0) {
        x += (this.introHome[i] - x) * swirl * dt * 1.5
        y += (this.introHome[i + 1] - y) * swirl * dt * 1.5
        z += (this.introHome[i + 2] - z) * swirl * dt * 1.5
      }
      this.introPos[i] = x
      this.introPos[i + 1] = y
      this.introPos[i + 2] = z
    }
    attr.needsUpdate = true
  }

  private buildPools() {
    const friendlyMat = new MeshBasicMaterial({ color: 0xffe1c4 })
    friendlyMat.color.multiplyScalar(2.1)
    friendlyMat.toneMapped = false
    this.boltMat = new MeshBasicMaterial({ color: 0xff4a3a })
    this.boltMat.color.multiplyScalar(1.8)
    this.boltMat.toneMapped = false
    this.homingMat = new MeshBasicMaterial({ color: 0xffb15a })
    this.homingMat.color.multiplyScalar(1.7)
    this.homingMat.toneMapped = false
    this.gooMat = new MeshBasicMaterial({ color: 0x7dff72 })
    this.gooMat.color.multiplyScalar(1.5)
    this.gooMat.toneMapped = false
    this.laserMat = new MeshBasicMaterial({ color: 0x9ae7ff })
    this.laserMat.toneMapped = false
    this.pelletMat = new MeshBasicMaterial({ color: 0xffe08a })
    this.pelletMat.toneMapped = false
    this.rocketMat = new MeshBasicMaterial({ color: 0xff8a3a })
    this.rocketMat.toneMapped = false
    this.plasmaMat = new MeshBasicMaterial({ color: 0xd07bff })
    this.plasmaMat.toneMapped = false
    this.chainMat = new MeshBasicMaterial({ color: 0xf4f7ff })
    this.chainMat.toneMapped = false
    const geo = new BoxGeometry(0.07, 0.07, 1.7)
    // Dost mermiler (sen, eşlik gemilerin, taretlerin) aynı havuzu paylaşır: kalabalık üste tıklaman boşa gitmesin.
    for (let i = 0; i < 160; i++) {
      const friendly = i < 96
      const mesh = new Mesh(geo, friendly ? friendlyMat : this.boltMat)
      mesh.visible = false
      mesh.frustumCulled = false
      this.scene.add(mesh)
      this.shots.push({
        alive: false,
        friendly,
        pos: new Vector3(),
        prev: new Vector3(),
        vel: new Vector3(),
        age: 0,
        dmg: 0,
        kind: 'bolt',
        hops: 1,
        mesh,
      })
    }
    for (let i = 0; i < 6; i++) {
      const count = 22
      const positions = new Float32Array(count * 3)
      const geometry = new BufferGeometry()
      geometry.setAttribute('position', new BufferAttribute(positions, 3))
      const mat = new PointsMaterial({
        color: 0xffd2b4,
        size: 0.55,
        transparent: true,
        opacity: 1,
        depthWrite: false,
        blending: AdditiveBlending,
      })
      const points = new Points(geometry, mat)
      points.frustumCulled = false
      points.visible = false
      const spriteMat = new SpriteMaterial({
        map: glowTexture(),
        color: 0xffd2b4,
        transparent: true,
        depthWrite: false,
        blending: AdditiveBlending,
        opacity: 0.8,
      })
      spriteMat.toneMapped = false
      const sprite = new Sprite(spriteMat)
      sprite.visible = false
      this.scene.add(points, sprite)
      this.booms.push({
        alive: false,
        age: 0,
        life: 0.8,
        points,
        positions,
        vels: new Float32Array(count * 3),
        mat,
        sprite,
        spriteMat,
      })
    }
    for (let i = 0; i < 16; i++) {
      const mesh = buildFragment()
      mesh.visible = false
      this.mapRoot.add(mesh)
      this.frags.push({
        alive: false,
        angle: 0,
        radius: 150,
        y: 0,
        spin: 0.08,
        phase: 0,
        mesh,
      })
    }
  }

  private patchLens() {
    const pass = this.lensPass
    const orig = pass.render.bind(pass)
    pass.render = (renderer: WebGLRenderer, write: WebGLRenderTarget, read: WebGLRenderTarget, delta?: number, mask?: boolean) => {
      pass.uniforms.tDepth.value = read.depthTexture
      orig(renderer, write, read, delta ?? 0, mask ?? false)
    }
  }

  private attachDepth(rt: WebGLRenderTarget) {
    if (!rt.depthTexture) {
      const depth = new DepthTexture(rt.width, rt.height)
      depth.type = UnsignedIntType
      depth.format = DepthFormat
      rt.depthTexture = depth
    } else {
      rt.depthTexture.image.width = rt.width
      rt.depthTexture.image.height = rt.height
    }
  }

  private applySize() {
    const w = window.innerWidth
    const h = Math.max(1, window.innerHeight)
    this.renderer.setPixelRatio(this.pr)
    this.renderer.setSize(w, h, false)
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    this.composer.setPixelRatio(this.pr)
    this.composer.setSize(w, h)
    this.attachDepth(this.composer.renderTarget1)
    this.attachDepth(this.composer.renderTarget2)
  }

  private origin() {
    return originById(this.originId)
  }

  private showShip(id: OriginId) {
    this.originId = id
    const index = ORIGINS.findIndex((o) => o.id === id)
    if (index >= 0) this.originIndex = index
    if (!this.ships[id]) {
      const ship = buildShip(id)
      this.scene.add(ship.root)
      this.ships[id] = ship
    }
    if (!this.pilots[id]) {
      const pilot = buildPilot(id)
      pilot.visible = false
      this.scene.add(pilot)
      this.pilots[id] = pilot
    }
    for (const item of ORIGINS) {
      const ship = this.ships[item.id]
      if (ship) ship.root.visible = false
      const pilot = this.pilots[item.id]
      if (pilot) pilot.visible = false
    }
    this.visual = this.ships[id] as PlayerVisual
    this.audio.setRace(id)
    this.ensureBeacon()
    this.syncWalker()
  }

  /** Yürüyen karakter, seçilen türün görünümünü taşır. */
  private syncWalker() {
    const look = originLook(this.originId)
    if (this.walker && this.walkerLook === look.id) return
    if (this.walker) {
      this.flash.forget(this.walker)
      this.mapRoot.remove(this.walker)
      this.disposeMats(this.walker)
    }
    this.walkerRig = buildCreature(look)
    this.walker = this.walkerRig.root
    this.walker.visible = false
    this.mapRoot.add(this.walker)
    this.swing = new Swing(this.walker)
    this.walkerLook = look.id
  }

  private openSelect() {
    this.fadeToken++
    this.fading = false
    this.ending = false
    this.dom.fade.classList.remove('on')
    this.mode = 'select'
    this.showShip(this.originId)
    this.renderSelect()
    this.hideControls()
    this.input.exitLock()
    this.applyPresentation()
  }

  private stepOrigin(dir: number) {
    this.originIndex = (this.originIndex + dir + ORIGINS.length) % ORIGINS.length
    this.showShip(ORIGINS[this.originIndex].id)
    this.renderSelect()
    this.audio.ui()
  }

  /** Seçim ekranında Dünya insanı için erkek/kadın astronot seçimi. */
  private paintGender(show: boolean) {
    const box = must<HTMLElement>('sel-gender')
    box.classList.toggle('hidden', !show)
    const g = this.save.settings.gender
    if (!box.dataset.bound) {
      box.dataset.bound = '1'
      box.querySelectorAll<HTMLButtonElement>('button').forEach((b) =>
        b.addEventListener('click', () => this.setGender(b.dataset.g === 'f' ? 'f' : 'm')),
      )
    }
    box.querySelectorAll<HTMLButtonElement>('button').forEach((b) => b.classList.toggle('on', b.dataset.g === g))
  }

  setGender(g: 'm' | 'f') {
    this.save.settings.gender = g
    writeSave(this.save)
    setHumanGender(g)
    const old = this.selCreatures.earth
    if (old) {
      old.root.removeFromParent()
      this.disposeMats(old.root as unknown as THREEGroup)
      delete this.selCreatures.earth
    }
    this.audio.ui()
    this.paintGender(true)
  }

  private renderSelect() {
    const o = this.origin()
    const race = RACE_STORY[o.id]
    this.domSet('sel-planet', o.planet)
    this.domSet('sel-dist', o.distance)
    this.domSet('sel-fact', o.fact)
    this.domSet('sel-people', race.people)
    this.domSet('sel-who', race.who)
    const foot = footTrait(o.id)
    this.domSet('sel-foot-name', originLook(o.id).name)
    this.domSet('sel-foot', foot.blurb[0].toLocaleUpperCase('tr') + foot.blurb.slice(1))
    this.domSet('sel-ship-name', race.ship)
    this.domSet('sel-ship', race.shipBlurb)
    this.domSet('sel-race-tag', originLook(o.id).name)
    this.domSet('sel-ship-tag', race.ship)
    this.domSet('sel-pilot', `${o.pilot} · gemi ${o.ship} · yerde ${originLook(o.id).name}: ${foot.blurb}`)
    this.domSet('sel-ability', o.abilityText)
    this.paintGender(o.id === 'earth')
    {
      const w = WAR[o.id]
      this.domSet('sel-war', `Filo (${w.tier}): ${w.tactic}${w.deterrent ? ` Caydırıcı: ${w.deterrent.split(':')[0]}.` : ''}`)
    }
    const legend = must<HTMLElement>('sel-legend')
    legend.classList.toggle('hidden', !o.legend)
    legend.textContent = this.wins > 0 ? 'Efsane · kanıtlandı' : 'Efsane · zor kazanılan'
    drawPortrait(must<HTMLCanvasElement>('sel-portrait'), o.id)
    const stats = must<HTMLDivElement>('sel-stats')
    const bar = (label: string, n: number) => `<div class="stat"><span>${label}</span><i style="--w:${n * 20}%"></i></div>`
    stats.innerHTML = `${bar('Hız', o.speed)}${bar('Zırh', o.armor)}${bar('Silah', o.weaponBar)}${bar('Giz', o.stealthBar)}`
    const row = must<HTMLDivElement>('sel-bar')
    if (!row.dataset.wheel) {
      row.dataset.wheel = '1'
      row.addEventListener(
        'wheel',
        (event) => {
          if (Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return
          row.scrollLeft += event.deltaY
          event.preventDefault()
        },
        { passive: false },
      )
    }
    row.innerHTML = ''
    ORIGINS.forEach((item, i) => {
      const button = document.createElement('button')
      button.type = 'button'
      button.textContent = originLook(item.id).name
      if (i === this.originIndex) button.classList.add('on')
      button.addEventListener('click', () => {
        this.originIndex = i
        this.showShip(item.id)
        this.renderSelect()
      })
      row.append(button)
    })
    const active = row.children[this.originIndex] as HTMLElement | undefined
    if (this.originIndex === 0) row.scrollLeft = 0
    else active?.scrollIntoView({ inline: 'center', block: 'nearest' })
  }

  selYaw = 0
  selSpin = 0
  selDrag = false
  /** Eğim (yukarı-aşağı sürükleme) ve elle çevirdikten sonra kendiliğinden dönmeme süresi. */
  selPitch = 0
  selHold = 0
  /** İnceleme: ikisi birden, yalnız karakter ya da yalnız gemi (yakın çekim). */
  selView: 'both' | 'char' | 'ship' = 'both'
  setSelView(v: 'both' | 'char' | 'ship') {
    this.selView = v
    this.selPitch = 0
    document.querySelectorAll<HTMLButtonElement>('#sel-stage .stage-views button').forEach((b) => b.classList.toggle('on', b.dataset.view === v))
    this.audio.ui()
  }
  selCreatures: Partial<Record<OriginId, Rig>> = {}
  selActive = false
  selAttackP = -1
  /** Test/önizleme: seçim sahnesinde köken yerine başka bir türü (Tombiş, Gariban) gösterir. */
  selOverride: Rig | null = null

  /** Seçim sahnesi: gerçek 3B karakter ve gemi, sürükleyerek döner; kamera sahne alanını ortalar. */
  private updateSelect(dt: number) {
    this.selActive = true
    const id = this.originId
    for (const o of ORIGINS) {
      const pilot = this.pilots[o.id]
      if (pilot) pilot.visible = false
    }
    let rig = this.selOverride ?? this.selCreatures[id]
    if (this.selOverride) this.selOverride.root.visible = this.mode === 'select'
    if (!rig) {
      rig = buildCreature(originLook(id))
      this.scene.add(rig.root)
      this.selCreatures[id] = rig
    }
    for (const [k, r] of Object.entries(this.selCreatures)) if (r) r.root.visible = !this.selOverride && k === id && this.mode === 'select'
    this.selHold = Math.max(0, this.selHold - dt)
    if (!this.selDrag && this.selHold <= 0) this.selSpin += dt * 0.35
    const yaw = this.selYaw + this.selSpin
    const cx = 33
    const cz = 3
    const view = this.selView
    // İkisi: karakter solda, gemi sağda (kameradan bakınca). Tek inceleme: seçilen ortada, yakın.
    const scale = view === 'char' ? 2.3 : 1.35
    rig.root.visible = rig.root.visible && view !== 'ship'
    rig.root.scale.setScalar(scale)
    rig.root.position.set(view === 'char' ? cx : cx + 1.9, view === 'char' ? 0.4 : 1.05 * scale - 0.2, cz)
    rig.root.rotation.set(this.selPitch * 0.6, Math.PI + yaw, 0)
    this.stepRig(rig, 0, false, this.selAttackP >= 0 ? 0.36 * (1 - this.selAttackP) : 0)
    const wobble = id === 'alpha' ? Math.sin(this.clockT * 6.5) * 0.12 : 0
    this.visual.root.scale.setScalar(view === 'ship' ? 1.1 : 1)
    this.visual.root.position.set(view === 'ship' ? cx : cx - 1.7, (view === 'ship' ? 1.6 : 1.9) + Math.sin(this.clockT * 1.5) * 0.1, view === 'ship' ? cz : cz + 1.2)
    this.visual.root.rotation.set(0.18 + this.selPitch, Math.PI * 0.75 + yaw, wobble)
    spinShip(this.visual.root, dt)
    // Kamera: sahne alanının ortasına bakar (dikey telefonda üst bant, masaüstünde sağ taraf).
    const stage = document.getElementById('sel-stage')?.getBoundingClientRect()
    const W = window.innerWidth
    const H = window.innerHeight
    this.camera.fov = 40
    this.camera.clearViewOffset()
    this.camera.updateProjectionMatrix()
    // Sahne alanının merkezini ekran koordinatında bul; kamerayı o noktada modeller görünecek şekilde nişanla.
    let fx = 0
    let fy = 0
    let sw = 1
    let sh = 1
    if (stage && stage.width > 10 && stage.height > 10) {
      fx = ((stage.left + stage.width / 2) / W) * 2 - 1
      fy = 1 - ((stage.top + stage.height / 2) / H) * 2
      sw = stage.width / W
      sh = stage.height / H
    }
    // Modeller sahne alanına sığsın: ~7 birim genişlik, ~4,6 birim yükseklik.
    const tanH = Math.tan(MathUtils.degToRad(this.camera.fov / 2))
    const dist = clamp(Math.max(8.6 / (2 * tanH * this.camera.aspect * sw), 4.8 / (2 * tanH * sh)), 7, 32)
    const halfH = dist * tanH
    const halfW = halfH * this.camera.aspect
    this.camera.position.set(cx + fx * halfW, 2.6 - fy * halfH, cz - dist)
    this.camera.up.set(0, 1, 0)
    this.camera.lookAt(cx + fx * halfW, 1.55 - fy * halfH, cz)
    this.diskMat.uniforms.uAlpha.value = 1
  }

  /** Seçim ekranından çıkınca kamera görüş kaydırmasını ve sahne modellerini kaldır. */
  private leaveSelectStage() {
    this.camera.clearViewOffset()
    this.visual.root.scale.setScalar(1)
    this.visual.root.visible = true
    for (const r of Object.values(this.selCreatures)) if (r) r.root.visible = false
  }

  /** Dev kara deliğin iki kutbundan fışkıran ışık hüzmeleri (yalnız Avlu). */
  private jets: Group | null = null
  private showJets(at: Vector3, rs: number) {
    if (!this.jets) {
      const g = new Group()
      for (const side of [1, -1]) {
        const m = new MeshBasicMaterial({ color: 0x9ac8ff, transparent: true, opacity: 0.32, blending: AdditiveBlending, depthWrite: false, side: DoubleSide, fog: false })
        m.toneMapped = false
        const jl = Math.max(3200, rs * 6)
        const cone = new Mesh(new CylinderGeometry(rs * 0.3, rs * 1.1, jl, 24, 1, true), m)
        cone.position.y = side * (rs + jl / 2)
        if (side < 0) cone.rotation.x = Math.PI
        const core = new Mesh(new CylinderGeometry(rs * 0.07, rs * 0.3, jl, 12, 1, true), m.clone())
        ;(core.material as MeshBasicMaterial).opacity = 0.6
        core.position.copy(cone.position)
        core.rotation.copy(cone.rotation)
        g.add(cone, core)
      }
      // Dev hale: kara deliğin çevresindeki sıcak ışık (Avlu'ya girer girmez gözü alır).
      const hm = new SpriteMaterial({ map: glowTexture(), color: 0xff8a3a, transparent: true, blending: AdditiveBlending, depthWrite: false, fog: false, opacity: 0.3 })
      hm.toneMapped = false
      const halo = new Sprite(hm)
      halo.scale.set(2400 + rs * 4.5, 2400 + rs * 4.5, 1)
      const hm2 = hm.clone()
      hm2.color.set(0xffd9a0)
      hm2.opacity = 0.18
      const inner = new Sprite(hm2)
      inner.scale.set(rs * 4.2, rs * 4.2, 1)
      g.add(halo, inner)
      // Olay ufku: kapkara dev küre (önündeki ışığı değil, arkasındakini yutar).
      const ball = new Mesh(new SphereGeometry(rs, 48, 32), new MeshBasicMaterial({ color: 0x000000, fog: false }))
      ball.name = 'horizonBall'
      g.add(ball)
      this.mapRoot.add(g)
      this.jets = g
    }
    this.jets.visible = true
    this.jets.position.copy(at)
    this.jets.rotation.set(0, 0, 0)
  }

  layoutUniverse(id: UniId) {
    this.clearStones()
    if (this.jets) this.jets.visible = false
    this.clearOpp()
    const uni = UNIVERSES[id]
    this.universeId = id
    const holeDefs = uni.holes.filter((h) => h.kind === 'hole')
    const wormDefs = uni.holes.filter((h) => h.kind === 'worm')
    while (this.diskMeshes.length < holeDefs.length) {
      const mesh = new Mesh(this.diskGeo, this.diskMat)
      mesh.rotation.x = -Math.PI / 2
      mesh.renderOrder = 1
      this.mapRoot.add(mesh)
      this.diskMeshes.push(mesh)
    }
    while (this.wormMeshes.length < wormDefs.length) {
      const worm = buildWormhole()
      this.mapRoot.add(worm)
      this.wormMeshes.push(worm)
    }
    for (const mesh of this.diskMeshes) mesh.visible = false
    for (const worm of this.wormMeshes) worm.visible = false
    this.holes = []
    holeDefs.forEach((def, i) => {
      const disk = this.diskMeshes[i]
      disk.visible = true
      disk.position.set(def.x, def.y, def.z)
      // Sessiz Avlu galaksinin kalbi: birikim diski çok daha geniş (görsel şölen).
      disk.scale.setScalar(Math.max(0.5, def.rs / 18) * (id === 'avlu' && def.rs > 30 ? 0.8 : 1))
      if (id === 'avlu' && def.rs > 30) this.showJets(disk.position, def.rs)
      this.holes.push({
        kind: 'hole',
        pos: disk.position,
        rs: def.rs,
        gm: def.gm,
        curve: def.curve,
        disk,
        worm: null,
      })
    })
    wormDefs.forEach((def, i) => {
      const worm = this.wormMeshes[i]
      worm.visible = true
      worm.position.set(def.x, def.y, def.z)
      const label = worm.getObjectByName('label')
      if (label && def.to) paintLabel(label as Sprite, `→ ${UNIVERSES[def.to].name}`)
      this.holes.push({
        kind: 'worm',
        pos: worm.position,
        rs: 0,
        gm: 0,
        curve: 1,
        to: def.to,
        disk: null,
        worm,
      })
    })
    this.layoutPlanets(uni)
    const paint = (value: { set?: (hex: number) => void; setRGB?: (r: number, g: number, b: number) => void }, rgb: [number, number, number]) => {
      if (value.setRGB) value.setRGB(rgb[0], rgb[1], rgb[2])
    }
    paint(this.nebulaMat.uniforms.uTint.value as Color, uni.tint)
    paint(this.starMat.uniforms.uTint.value as Color, uni.tint)
    paint(this.diskMat.uniforms.uHot.value as Color, uni.hot)
    paint(this.diskMat.uniforms.uMid.value as Color, uni.mid)
    paint(this.diskMat.uniforms.uEdge.value as Color, uni.edge)
    if (this.lensPass) {
      const lensTint = this.lensPass.uniforms.uTint.value as Vector3
      lensTint.set(uni.tint[0], uni.tint[1], uni.tint[2])
    }
    const sun = this.planets.find((p) => p.def.heat)
    if (this.holes[0]) this.bhLight.position.copy(this.holes[0].pos)
    else if (sun) this.bhLight.position.copy(sun.pos)
    else if (this.planets[0]) this.bhLight.position.copy(this.planets[0].pos)
    this.scene.fog = new FogExp2(new Color(uni.fog[0], uni.fog[1], uni.fog[2]), uni.fogDensity)
    this.domSet('uni-name', uni.name)
    // Evrenin boyuna göre: dış sınır en uzak yörüngenin ötesinde, parçalar merkez gövdenin dışında.
    let far = 0
    for (const def of uni.planets) far = Math.max(far, Math.hypot(def.x, def.y, def.z) + def.radius * (def.rings ? 1.7 : 1))
    for (const h of uni.holes) far = Math.max(far, Math.hypot(h.x, h.y, h.z))
    this.mapLimit = Math.max(MAP_LIMIT, far + 900)
    const core = uni.planets.find((def) => Math.hypot(def.x, def.y, def.z) < 1)
    this.fragInner = Math.max(120, core ? core.radius + (core.heat ? core.radius * 1.4 : 60) : 120)
  }

  private sampleTime(pos: Vector3) {
    let tf = 1
    for (const hole of this.holes) {
      if (hole.kind !== 'hole') continue
      tf = Math.min(tf, timeFactorAt(pos.distanceTo(hole.pos), hole.rs, hole.curve))
    }
    const uni = UNIVERSES[this.universeId]
    return { tf, worldScale: Math.min(8, (1 / Math.max(0.08, tf)) * uni.timeMul) }
  }

  private pullGravity(dt: number) {
    const uni = UNIVERSES[this.universeId]
    for (const hole of this.holes) {
      vA.subVectors(hole.pos, this.pos)
      const r = Math.max(0.8, vA.length())
      const gm = hole.kind === 'worm' ? 5000 : hole.gm * uni.gravMul
      this.vel.addScaledVector(vA, (gm / (r * r) / r) * dt)
    }
    for (const planet of this.planets) {
      vA.subVectors(planet.pos, this.pos)
      const dist = Math.max(1, vA.length())
      const alt = dist - planet.def.radius
      if (alt < planet.def.radius * 2.3) {
        const falloff = clamp(1 - Math.max(0, alt) / (planet.def.radius * 2.3), 0, 1)
        const accel = Math.min(6, planet.def.gravity * 0.18) * falloff
        this.vel.addScaledVector(vA, (accel / dist) * dt)
      }
      if (dist < planet.def.radius + 2.5) {
        vB.copy(this.pos).sub(planet.pos).normalize()
        this.pos.copy(planet.pos).addScaledVector(vB, planet.def.radius + 2.5)
        const inward = this.vel.dot(vB)
        if (inward < 0) this.vel.addScaledVector(vB, -inward)
      }
    }
  }

  /* ---------- Kara deliğe düşüş ----------
     Küçük deliklerde: dönüşü olmayan noktada kamera dışarı çıkar, gemi ve eşlik gemileri gelgit kuvvetiyle
     ip gibi uzar (spagettileşme), sonra ışık tozuna dönüşüp sarmal çizerek ufka akar.
     Avlu'nun dev deliğinde: büyük final. Yavaşça karanlığa çekilirken kamera arkada kalan galaksiyi gösterir:
     zaman dışarıda hızla akar, ırklar birbirini vurur, yakar, ittifak kurup bozar; anlaşmaya zamanları yetmez. */
  fall: FallState | null = null

  startFall(hole: Hole) {
    if (this.fall || this.ending) return
    const giant = hole.rs > 100
    const dir = this.pos.clone().sub(hole.pos)
    const r0 = Math.max(dir.length(), hole.rs * 1.05)
    dir.normalize()
    const up = new Vector3(0, 1, 0)
    if (Math.abs(up.dot(dir)) > 0.9) up.set(1, 0, 0)
    const side = new Vector3().crossVectors(dir, up).normalize()
    up.crossVectors(side, dir).normalize()
    const ships = [this.visual.root, ...this.escorts.filter((e) => e.visible)]
    // Açık bilgi kartı/katalog kapanır: düşüşün önüne geçmesin.
    document.getElementById('story')?.classList.add('hidden')
    this.catalogQueue.length = 0
    this.fall = {
      hole, t: 0, giant, r0, dir, side, up, ships, base: ships.map((s) => s.scale.x),
      dust: null, dustR: null, dustA: null, dustH: null, dustV: null,
      stage: 0, stageT: 0, events: [], vig: null, vigI: 0, capI: -1, years: 0,
      playMin: Math.max(1, Math.round(this.properTime / 60)), from: this.universeId,
    }
    this.vel.set(0, 0, 0)
    this.input.exitLock()
    this.clearShots()
    document.body.classList.add('cine-on')
    must<HTMLElement>('cine').classList.remove('hidden')
    this.domSet('cine-title', giant ? '' : 'DÖNÜŞÜ OLMAYAN NOKTA')
    this.domSet('fin-clock', '')
    this.audio.warning()
    if (giant) this.finaleEvents()
  }

  private fallCap(text: string, i: number) {
    const f = this.fall
    if (!f || f.capI === i) return
    f.capI = i
    this.domSet('cine-cap', text)
  }

  private tickFall(dt: number) {
    const f = this.fall
    if (!f) return
    const skip = this.input.pressed('Enter') || this.input.pressed('Space') || this.input.pressed('Escape') || this.cineTap
    this.cineTap = false
    f.t += dt
    if (f.giant) {
      // Büyük final geçilemez (yalnız testte hızlandırılabilir): bir tıkla iki sahne atlanmasın.
      this.tickFinale(dt, skip && this.finSkipTest)
      return
    }
    const T = 6.2
    if (skip && f.t < T - 0.6) f.t = Math.max(f.t, 3.3)
    const h = f.hole
    const k = clamp(f.t / 3.3, 0, 1)
    const e = k * k
    const r = lerp(f.r0, h.rs * 1.02, e)
    const ang = e * 1.8
    const stretch = 1 + 9 * Math.pow(clamp((f.t - 0.7) / 2.6, 0, 1), 2)
    f.ships.forEach((s, i) => {
      vO2.copy(f.dir).applyAxisAngle(f.up, ang - i * 0.06)
      const rr = r + i * 3.4 * (1 + e * 2.5)
      s.position.copy(h.pos).addScaledVector(vO2, rr)
      vO3.copy(vO2).negate()
      quatFromForward(qA, vO3)
      s.quaternion.copy(qA)
      s.rotateZ(f.t * (2 + i) * (i % 2 ? 1 : -1) * e)
      const b = f.base[i]
      s.scale.set(b / Math.sqrt(stretch), b / Math.sqrt(stretch), b * stretch)
      s.visible = f.t < 3.1
    })
    this.pos.copy(f.ships[0].position)
    if (f.t >= 3.1 && !f.dust) this.burstDust(f, 900)
    if (f.dust) this.tickDust(f, dt)
    if (f.t < 1.9) this.fallCap('Dönüşü olmayan nokta: kara deliğin çekimi motorlarından güçlü.', 0)
    else if (f.t < 3.6) {
      this.domSet('cine-title', '')
      this.fallCap('Gelgit kuvveti: burnunla kuyruğun arasındaki çekim farkı filonu ip gibi uzatıyor.', 1)
    } else {
      this.fallCap('Spagettileşme. Gemiler atom atom ışığa dönüşüp olay ufkuna akıyor.', 2)
      this.domSet('cine-title', '')
    }
    // Kamera dışarıda, filonun yanında: gemiler önde uzayıp parçalanır, arkada kapkara ufuk.
    // Gemiler toza dönünce kamera izlemeyi bırakır ve geri çekilir.
    if (f.t < 3.1) f.camAt = (f.camAt ?? new Vector3()).copy(this.pos)
    const back = clamp((f.t - 3.1) / 2.5, 0, 1)
    const near = Math.max(9, h.rs * 0.45)
    vO4.copy(f.camAt ?? this.pos).addScaledVector(f.side, near * (1 + back * 1.4)).addScaledVector(f.up, near * (0.3 + back * 0.5)).addScaledVector(f.dir, near * (0.5 + back))
    this.camera.position.lerp(vO4, f.t < 0.05 ? 1 : 1 - Math.exp(-4 * dt))
    vO5.copy(f.camAt ?? this.pos).lerp(h.pos, 0.18 + back * 0.3)
    this.camera.up.copy(f.up)
    this.camera.lookAt(vO5)
    if (f.t > T) {
      this.endFall()
      this.lose('ufuk')
    }
  }

  /** Gemileri ışık tozuna çevirir: her parçacık kendi yarıçapında sarmal çizip ufka iner. */
  private burstDust(f: FallState, n: number) {
    const pos = new Float32Array(n * 3)
    const col = new Float32Array(n * 3)
    f.dustR = new Float32Array(n)
    f.dustA = new Float32Array(n)
    f.dustH = new Float32Array(n)
    f.dustV = new Float32Array(n)
    const c = new Color()
    for (let i = 0; i < n; i++) {
      const s = f.ships[i % f.ships.length]
      vO1.copy(s.position).sub(f.hole.pos)
      const r = vO1.length()
      f.dustR[i] = r + (Math.random() - 0.5) * 6
      f.dustA[i] = (Math.random() - 0.5) * 0.08 + Math.atan2(vO1.dot(f.side), vO1.dot(f.dir))
      f.dustH[i] = vO1.dot(f.up) + (Math.random() - 0.5) * 2.4
      f.dustV[i] = 0.6 + Math.random() * 0.9
      c.setHSL(Math.random() < 0.5 ? 0.08 : 0.58, 0.9, 0.6 + Math.random() * 0.3)
      col[i * 3] = c.r
      col[i * 3 + 1] = c.g
      col[i * 3 + 2] = c.b
    }
    const geo = new BufferGeometry()
    geo.setAttribute('position', new BufferAttribute(pos, 3))
    geo.setAttribute('color', new BufferAttribute(col, 3))
    const m = new PointsMaterial({ map: glowTexture(), size: Math.max(0.9, f.hole.rs * 0.08), vertexColors: true, transparent: true, opacity: 1, blending: AdditiveBlending, depthWrite: false, fog: false })
    m.toneMapped = false
    f.dust = new Points(geo, m)
    f.dust.frustumCulled = false
    this.scene.add(f.dust)
    this.spawnBoom(f.ships[0].position, 1.2, 0xffd8a0)
    this.audio.boom()
  }

  private tickDust(f: FallState, dt: number) {
    const d = f.dust
    if (!d || !f.dustR || !f.dustA || !f.dustH || !f.dustV) return
    const rs = f.hole.rs
    const pos = d.geometry.getAttribute('position') as BufferAttribute
    const arr = pos.array as Float32Array
    for (let i = 0; i < f.dustR.length; i++) {
      let r = f.dustR[i]
      if (r <= rs * 0.97) {
        arr[i * 3] = f.hole.pos.x
        arr[i * 3 + 1] = f.hole.pos.y
        arr[i * 3 + 2] = f.hole.pos.z
        continue
      }
      r -= rs * 0.55 * f.dustV[i] * dt * (1 + (rs * 1.6) / r)
      f.dustR[i] = r
      f.dustA[i] += dt * f.dustV[i] * 2.4 * Math.pow(rs / Math.max(r, rs), 1.5)
      f.dustH[i] *= 1 - Math.min(1, 1.6 * dt)
      const a = f.dustA[i]
      arr[i * 3] = f.hole.pos.x + f.dir.x * Math.cos(a) * r + f.side.x * Math.sin(a) * r + f.up.x * f.dustH[i]
      arr[i * 3 + 1] = f.hole.pos.y + f.dir.y * Math.cos(a) * r + f.side.y * Math.sin(a) * r + f.up.y * f.dustH[i]
      arr[i * 3 + 2] = f.hole.pos.z + f.dir.z * Math.cos(a) * r + f.side.z * Math.sin(a) * r + f.up.z * f.dustH[i]
    }
    pos.needsUpdate = true
  }

  private endFall() {
    const f = this.fall
    if (!f) return
    if (f.dust) {
      f.dust.removeFromParent()
      f.dust.geometry.dispose()
      ;(f.dust.material as PointsMaterial).dispose()
    }
    this.clearVignette()
    f.ships.forEach((s, i) => {
      s.scale.setScalar(f.base[i])
      s.visible = true
    })
    this.mapRoot.visible = true
    this.fall = null
    document.body.classList.remove('cine-on')
    must<HTMLElement>('cine').classList.add('hidden')
    this.domSet('fin-clock', '')
    this.domSet('cine-title', '')
  }

  /* ---------- Büyük final ---------- */
  /** Dışarıda geçen "sonsuz zaman": bot dünyası hızla ileri sarılır; olaylar montajın çekimleri olur. */
  private finaleEvents() {
    const f = this.fall
    if (!f) return
    this.darkForestOn = true
    this.finLog = []
    for (let i = 0; i < 140; i++) this.botEvent()
    const log = this.finLog
    this.finLog = null
    const pick: FinEvent[] = []
    const take = (kind: FinEvent['kind'], n: number) => {
      for (const e of log.filter((x) => x.kind === kind).sort(() => Math.random() - 0.5)) {
        if (n <= 0) break
        if (pick.some((p) => p.a === e.a && p.b === e.b && p.kind === e.kind)) continue
        pick.push(e)
        n--
      }
    }
    take('flip', 3)
    // Kuzenlerin kavgası (Tombişler ↔ Altınlar) finalde hep görünür: oyuncu ikisinden biri değilse.
    if (this.originId !== 'tombis' && this.originId !== 'kepler452') {
      pick.push({ kind: 'betray', uid: 'soluk', a: 'kepler452', b: 'tombis', planet: '', color: UNIVERSES.soluk.planets.find((p) => p.home)?.color ?? 0xf2c860 })
    }
    take('betray', pick.some((e) => e.kind === 'betray') ? 0 : 1)
    take('found', 1)
    take('pact', 1)
    // Senin geride bıraktığın üslerin de sonu gelir.
    const mine = Object.values(this.colonies).filter((c) => this.mine(c))
    const foes = ORIGINS.map((o) => o.id).filter((id) => id !== this.originId)
    if (mine.length) {
      const c = mine[Math.floor(Math.random() * mine.length)]
      pick.push({ kind: 'flip', uid: c.universe, a: foes[Math.floor(Math.random() * foes.length)], b: this.originId, planet: c.planetName, color: this.planetColorOf(c.universe, c.planetName) })
    }
    while (pick.length < 7) {
      const a = foes[Math.floor(Math.random() * foes.length)]
      const b = foes.filter((x) => x !== a)[Math.floor(Math.random() * (foes.length - 1))]
      const uid = homeSystem(b)
      const def = UNIVERSES[uid].planets.find((p) => p.landable !== false && !p.heat)
      pick.push({ kind: 'flip', uid, a, b, planet: def?.name ?? UNIVERSES[uid].name, color: def?.color ?? 0x6a7a8a })
    }
    // Sıra: ittifak → ihanet bir arada; geri kalanı karışık; senin üssün sonda.
    const order = pick.slice(0, 7)
    const pi = order.findIndex((e) => e.kind === 'pact')
    const bi = order.findIndex((e) => e.kind === 'betray')
    if (pi > 0) order.unshift(...order.splice(pi, 1))
    if (bi > 0 && pi >= 0) order.splice(1, 0, ...order.splice(order.findIndex((e) => e.kind === 'betray'), 1))
    f.events = order
  }
  finLog: FinEvent[] | null = null

  private planetColorOf(uid: UniId, name: string) {
    return UNIVERSES[uid]?.planets.find((p) => p.name === name)?.color ?? 0x6a7a8a
  }

  private finYear(i: number) {
    return Math.round(70 * Math.pow(2.7, i) + Math.random() * 30 * (i + 1))
  }

  /** Test: finali hızlandırmaya izin (oyunda geçilemez). */
  finSkipTest = false
  /** Montaj sahnelerinin süresi: zaman hızlandıkça kısalır (6,6 sn'den 3,6 sn'ye). */
  finVigDur(i: number) {
    return Math.max(3.6, 6.6 - i * 0.5)
  }
  finVigStart(i: number) {
    let t = 0
    for (let j = 0; j < i; j++) t += this.finVigDur(j)
    return t
  }
  private tickFinale(dt: number, skip: boolean) {
    const f = this.fall
    if (!f) return
    f.stageT += dt
    const h = f.hole
    const SHORE = 8.5
    const END = 15
    if (f.stage === 0) {
      if (skip) f.stageT = SHORE
      const k = clamp(f.stageT / SHORE, 0, 1)
      const r = lerp(f.r0, lerp(f.r0, h.rs * 1.02, 0.5), k)
      this.placeFinShip(r, k * 0.15, 1)
      this.fallCap(f.stageT < 4.2 ? 'Dönüşü olmayan nokta. Galaksinin kalbi seni yavaşça içine çekiyor.' : 'Burada zaman neredeyse durur. Senin bir nefesin, dışarıda bir çağ.', f.stageT < 4.2 ? 0 : 1)
      f.years = Math.round(k * k * 40)
      this.domSet('fin-clock', `Dışarıda geçen zaman · ${fmt(f.years)} yıl`)
      // Kamera: geminin arkasında, kapkara ufka bakar; yavaşça geri çekilir.
      vO4.copy(this.pos).addScaledVector(f.dir, 16 + k * 26).addScaledVector(f.up, 5 + k * 6).addScaledVector(f.side, 7)
      this.camera.position.lerp(vO4, f.stageT < 0.05 ? 1 : 1 - Math.exp(-2.4 * dt))
      this.camera.up.copy(f.up)
      this.camera.lookAt(h.pos)
      if (f.stageT >= SHORE) {
        f.stage = 1
        f.stageT = 0
        f.vigI = -1
      }
      return
    }
    if (f.stage === 1) {
      let i = 0
      while (i < f.events.length && f.stageT >= this.finVigStart(i + 1)) i++
      if (skip) f.stageT = this.finVigStart(i + 1)
      if (i >= f.events.length) {
        this.clearVignette()
        this.mapRoot.visible = true
        for (const s of f.ships) s.visible = true
        f.stage = 2
        f.stageT = 0
        return
      }
      if (i !== f.vigI) {
        f.vigI = i
        this.buildVignette(f.events[i], i)
        this.mapRoot.visible = false
        for (const s of f.ships) s.visible = false
      }
      const VIG = this.finVigDur(i)
      const lt = f.stageT - this.finVigStart(i)
      // Yıllar her sahnede katlanarak ve sahne içinde de hızlanarak akar (sağ üstte saat dönerken hikâye sürer).
      const y0 = Math.max(40, i === 0 ? 40 : this.finYearAt(i - 1))
      const y1 = Math.max(y0 + 1, this.finYearAt(i))
      const u = clamp(lt / VIG, 0, 1)
      f.years = Math.round(y0 * Math.pow(y1 / y0, u * u))
      this.domSet('fin-clock', `Dışarıda geçen zaman · ${fmt(f.years)} yıl`)
      this.tickVignette(dt, u)
      return
    }
    if (f.stage === 2) {
      if (skip) f.stageT = Math.min(END, (Math.floor(f.stageT / 4.6) + 1) * 4.6)
      const k = clamp(f.stageT / END, 0, 1)
      const r = lerp(lerp(f.r0, h.rs * 1.02, 0.5), h.rs * 1.002, k)
      this.placeFinShip(r, 0.15 + k * 0.25, 1 + 5 * k * k)
      const mins = f.playMin
      const caps = [
        'Irklar sonsuz zamanda birbirlerine her şeyi yaptılar: savaştılar, yaktılar, yıktılar, birbirlerinin gemilerini düşürdüler.',
        'Yalnızca birbirleriyle anlaşmaya zamanları yetmedi.',
        `Senin için ${mins} dakika geçti. Dışarıda sonsuzluk geçti; yine de anlaşamadılar.`,
      ]
      const ci = Math.min(2, Math.floor(f.stageT / 4.6))
      this.fallCap(caps[ci], 10 + ci)
      f.years = Math.round(lerp(this.finYearAt(f.events.length - 1), 9_999_999, k * k))
      this.domSet('fin-clock', k > 0.92 ? 'Dışarıda geçen zaman · ∞' : `Dışarıda geçen zaman · ${fmt(f.years)} yıl`)
      if (ci === 2) this.domSet('cine-title', 'SONSUZLUK')
      // Kamera geri çekilir: gemi küçülür, siyah ekranı doldurur.
      vO4.copy(this.pos).addScaledVector(f.dir, 18 + k * 160).addScaledVector(f.up, 6 + k * 40).addScaledVector(f.side, 8 + k * 30)
      this.camera.position.lerp(vO4, f.stageT < 0.05 ? 1 : 1 - Math.exp(-1.6 * dt))
      this.camera.up.copy(f.up)
      this.camera.lookAt(vO5.copy(this.pos).lerp(h.pos, 0.02 + k * 0.1))
      if (f.stageT >= END) {
        const reason = caps.join(' ')
        this.endFall()
        this.lose('sonsuz', reason)
      }
    }
  }

  private finYearAt(i: number) {
    const f = this.fall
    if (!f) return 0
    f.yearAt ??= f.events.map((_, j) => this.finYear(j))
    return f.yearAt[Math.max(0, Math.min(i, f.yearAt.length - 1))]
  }

  /** Gemi ve eşlik gemileri ufka doğru sıralanır; `stretch` gelgitle uzama. */
  private placeFinShip(r: number, ang: number, stretch: number) {
    const f = this.fall
    if (!f) return
    f.ships.forEach((s, i) => {
      vO2.copy(f.dir).applyAxisAngle(f.up, ang - i * 0.0015)
      s.position.copy(f.hole.pos).addScaledVector(vO2, r + i * 5 + (i ? 4 : 0))
      s.position.addScaledVector(f.side, (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 4)
      vO3.copy(vO2).negate()
      quatFromForward(qA, vO3)
      s.quaternion.copy(qA)
      const b = f.base[i]
      s.scale.set(b / Math.sqrt(stretch), b / Math.sqrt(stretch), b * stretch)
    })
    this.pos.copy(f.ships[0].position)
  }

  /* Montaj çekimi: ana sahneden çok uzakta kurulan küçük bir savaş sahnesi (gezegen, gemiler, askerler). */
  /** Final montajı için oyundaki gerçek gezegen: olayın gezegeni ya da o sistemin en büyük inilebilir gezegeni. */
  private vignettePlanet(ev: FinEvent, radius: number, ground: boolean) {
    const uni = UNIVERSES[ev.uid]
    const pool = uni?.planets.filter((d) => !d.heat && d.landable !== false) ?? []
    const def = pool.find((d) => d.name === ev.planet) ?? [...pool].sort((a, b) => b.radius - a.radius)[0]
    const mesh = buildPlanet(def?.kind ?? 'large')
    if (!def) {
      paintPlanet(mesh, 'large', ev.color)
      mesh.scale.setScalar(radius)
      return mesh
    }
    paintPlanet(mesh, def.kind, def.color, Boolean(def.rings), false)
    const sphere = mesh.children[0] as Mesh
    sphere.geometry.dispose()
    sphere.geometry = new SphereGeometry(1, ground ? 96 : 64, ground ? 60 : 40)
    const look = planetLook(def, ev.uid)
    dressPlanet(mesh, sphere, look, hashSeed(def.id) % 997)
    // Uzaydan bakışta oyundaki gibi dağlar, kristaller, ağaçlar da yüzeyde dursun.
    if (!ground) scatterFeatures(mesh, def, look, hashSeed(def.id) % 997)
    mesh.userData.def = def
    mesh.scale.setScalar(radius)
    // Güneş yönü sahnenin ışığıyla aynı (yoksa yüzey gece/gündüz karışık ve soluk görünür).
    const u = (sphere.material as MeshStandardMaterial).userData.uniforms as { uSun?: { value: Vector3 } } | undefined
    u?.uSun?.value.set(-300, 200, 260).normalize()
    // Yüzeyden bakarken atmosfer kabuğu, bulutlar ve halka içeriden görünmesin.
    if (ground) for (const name of ['atmo', 'clouds', 'orbital']) {
      const o = mesh.getObjectByName(name)
      if (o) o.visible = false
    }
    return mesh
  }

  private buildVignette(ev: FinEvent, i: number) {
    this.clearVignette()
    const f = this.fall
    if (!f) return
    const O = new Vector3(0, 60000 + i * 3000, 0)
    const g = new Group()
    g.position.copy(O)
    this.scene.add(g)
    const sun = new DirectionalLight(0xfff0dc, 2.4)
    sun.position.set(-300, 200, 260)
    g.add(sun, sun.target)
    g.add(new AmbientLight(0x404a60, 0.9))
    const ground = i % 2 === 1
    const aName = factionName(ev.a)
    const bName = ev.b ? factionName(ev.b) : 'Garibanlar'
    const sys = UNIVERSES[ev.uid]?.name ?? ''
    const year = fmt(this.finYearAt(i))
    let cap = ''
    if (ev.kind === 'pact') cap = `${year}. yıl · ${sys}: ${aName} ile ${bName} el sıkıştı. Birlikte komşularının gemilerini düşürdüler.`
    else if (ev.kind === 'betray' && [ev.a, ev.b].includes('kepler452') && [ev.a, ev.b].includes('tombis'))
      cap = `${year}. yıl · ${sys}: kuzenler bozuştu. Altınlar Tombişlerin beşiklerine taç diktirmek istedi; Tombişler ağladı, sonra vurdu. Aile kavgası galaksiye taştı.`
    else if (ev.kind === 'betray') cap = `${year}. yıl · ${sys}: ittifak uzun sürmedi. ${aName} ihanet etti; ${bName} arkadan vuruldu.`
    else if (ev.kind === 'found') cap = `${year}. yıl · ${sys}: ${aName}, ${ev.planet} gezegenindeki Garibanları kökünden kazıdı.`
    else if (ev.b === this.originId) cap = `${year}. yıl · ${sys}: geride bıraktığın ${ev.planet} üssü düştü. ${aName} senin bayrağını indirdi, halkını kılıçtan geçirdi.`
    else cap = `${year}. yıl · ${sys}: ${aName}, ${bName} elindeki ${ev.planet} gezegenini yaktı, yıktı, aldı.`
    this.fallCap(cap, 100 + i)
    const v: Vignette = { group: g, O, ground, t: 0, ships: [], units: [], domes: [], turrets: [], flipped: false, fireT: 0, tracers: null, trLife: [], fly: null, camFrom: new Vector3(), camTo: new Vector3(), look: new Vector3(), ev }
    // Ateş izleri (tek çizgi nesnesi, 48 parça).
    const N = 48
    const tg = new BufferGeometry()
    tg.setAttribute('position', new BufferAttribute(new Float32Array(N * 6), 3))
    tg.setAttribute('color', new BufferAttribute(new Float32Array(N * 6), 3))
    const tm = new LineBasicMaterial({ vertexColors: true, transparent: true, blending: AdditiveBlending, depthWrite: false, fog: false })
    tm.toneMapped = false
    v.tracers = new LineSegments(tg, tm)
    v.tracers.frustumCulled = false
    v.trLife = new Array(N).fill(0)
    g.add(v.tracers)
    const aCol = WAR[ev.a]?.color ?? 0xff6040
    const bCol = ev.b ? WAR[ev.b]?.color ?? 0x60a0ff : 0xf2b6b0
    if (!ground) {
      // Uzay: gezegen, yıldız, yörüngede kovalaşan iki filo.
      // Olayın geçtiği gerçek gezegen (oyundaki yüzeyi, atmosferi, bulutu ve halkasıyla).
      const pm = this.vignettePlanet(ev, 60, false)
      g.add(pm)
      const star = new Sprite(new SpriteMaterial({ map: glowTexture(), color: starColor(ev.color), transparent: true, blending: AdditiveBlending, depthWrite: false, fog: false }))
      star.position.set(-700, 260, -900)
      star.scale.setScalar(620)
      g.add(star)
      // Kamera yönündeki yüzeyde savunanın üssü: oyundaki ırk anıtı + taretler (Garibanlarda kulübeler).
      for (let d = 0; d < 5; d++) {
        vO1.set(0.55 + (d - 2) * 0.09, 0.25 + (d % 2) * 0.08, 0.8).normalize()
        const up = vO1.clone()
        const q = new Quaternion().setFromUnitVectors(WORLD_UP, up)
        let obj: Object3D
        if (d === 2 && ev.b) obj = buildLandmark(ev.b, 3, bCol)
        else if (ev.b && d % 2 === 1) obj = buildTurret(originLook(ev.b).form, originLook(ev.b).body ?? 0x8a8f9c, d === 1 ? 'hava' : 'kara', 2).root
        else obj = buildDwelling(ev.b ? originLook(ev.b).form : GARIBAN_LOOK.form, ev.b ? originLook(ev.b).body ?? bCol : 0xb8946a, d)
        obj.scale.multiplyScalar(d === 2 ? 0.5 : 1.05)
        obj.quaternion.copy(q)
        obj.position.copy(up).multiplyScalar(59.6)
        g.add(obj)
        // Üssün ışığı (el değiştirince saldıranın rengine döner).
        const dome = new Mesh(new SphereGeometry(d === 2 ? 1.3 : 0.6, 12, 8), new MeshBasicMaterial({ color: bCol, fog: false }))
        dome.position.copy(up).multiplyScalar(d === 2 ? 72 : 64)
        g.add(dome)
        v.domes.push(dome)
      }
      const add = (fac: OriginId | null, n: number, att: boolean) => {
        for (let k = 0; k < n; k++) {
          const root = fac ? this.raceShipVisual(fac).root : buildCuteAlien(k % 4, 1).root
          root.scale.multiplyScalar(3.4)
          g.add(root)
          const tilt = new Quaternion().setFromAxisAngle(vO1.set(Math.random() - 0.5, 0, Math.random() - 0.5).normalize(), (Math.random() - 0.5) * 0.9)
          v.ships.push({ obj: root, att, r: 95 + Math.random() * 45, w: 0.55 + Math.random() * 0.25, ph: (att ? -0.35 : 0) + k * 0.42 + Math.random() * 0.2, tilt, alive: true, die: att ? (k === 0 ? 3.8 : 99) : 1.0 + k * 0.75 + Math.random() * 0.3, fall: null, col: att ? aCol : bCol })
        }
      }
      add(ev.a, 6, true)
      add(ev.kind === 'found' ? null : ev.b, 5, false)
      vO1.set(0.6, 0.18, 1).normalize()
      v.camFrom.copy(vO1).multiplyScalar(250)
      v.camTo.copy(vO1).applyAxisAngle(WORLD_UP, 0.5).multiplyScalar(165)
      v.camTo.y += 30
      v.look.set(0, 0, 0)
    } else {
      // Yer: gezegen yüzeyi, üs çekirdeği, iki ırkın askerleri; tepeden geçen bombardıman gemisi.
      const planet = this.vignettePlanet(ev, 520, true)
      planet.position.set(0, -520, 0)
      g.add(planet)
      // Savunanın gerçek üssü: oyundaki ırk anıtı, iki yanında kara/hava taretleri, arkada evleri.
      // Garibanlarda reisin büyük kulübesi ve köy evleri.
      const def = planet.userData.def as PlanetDef | undefined
      const bLook = ev.b ? originLook(ev.b) : GARIBAN_LOOK
      const bTint = ev.b ? bLook.body ?? bCol : 0xb8946a
      const base = new Group()
      base.position.set(0, 0, -16)
      g.add(base)
      v.base = base
      const lm = ev.b ? buildLandmark(ev.b, 3, bCol) : buildDwelling(GARIBAN_LOOK.form, 0xb8946a, 3)
      lm.scale.multiplyScalar(ev.b ? 0.5 : 2.2)
      base.add(lm)
      v.landmark = lm
      const orb = new Mesh(new SphereGeometry(0.9, 14, 10), new MeshBasicMaterial({ color: bCol }))
      orb.position.set(0, ev.b ? 12.5 : 6, 0)
      base.add(orb)
      v.domes.push(orb)
      if (ev.b) {
        for (const [x, z, kind] of [[-9, 4, 'kara'], [9, 4, 'kara'], [-15, -3, 'hava'], [15, -3, 'hava']] as [number, number, 'kara' | 'hava'][]) {
          const t = buildTurret(bLook.form, bTint, kind, 2)
          t.root.position.set(x, 0, z)
          t.root.rotation.y = Math.atan2(-x, 20 - z) // ön tarafa (saldıranlara) bakar
          t.root.scale.multiplyScalar(1.1)
          base.add(t.root)
          v.turrets.push(t.root)
        }
      }
      for (let k = 0; k < 6; k++) {
        const hx = (k % 2 ? 1 : -1) * (11 + Math.floor(k / 2) * 7)
        const hz = -8 - (k % 3) * 5
        const hut = buildDwelling(bLook.form, bTint, k)
        hut.position.set(hx, 0, hz)
        hut.rotation.y = Math.random() * Math.PI * 2
        hut.scale.multiplyScalar(1.6)
        base.add(hut)
      }
      // Yüzey ayrıntısı: o gezegenin renginde kayalar ve bitkiler (yol açık kalır).
      const pc = def?.color ?? ev.color
      for (let k = 0; k < 26; k++) {
        const kind = k % 3 === 0 ? 'plant' : 'rock'
        let x = (Math.random() - 0.5) * 80
        if (Math.abs(x) < 8) x += Math.sign(x || 1) * 10
        const z = -40 + Math.random() * 62
        // Kameranın kaydığı yolu (sağ ön) boş bırak: önüne dev bitki/kaya çıkmasın.
        if (Math.hypot(x - 12, z - 12) < 14) continue
        const poi = buildPoi(kind, pc)
        poi.position.set(x, kind === 'rock' ? 0.2 : 0, z)
        poi.rotation.y = Math.random() * 6
        poi.scale.setScalar(kind === 'rock' ? 0.8 + Math.random() * 2.2 : 1 + Math.random())
        g.add(poi)
      }
      const lookOf = (fac: OriginId | null, k: number) => (fac ? originLook(fac) : k === 0 ? GARIBAN_BOSS_LOOK : GARIBAN_LOOK)
      for (let k = 0; k < 6; k++) {
        const rig = buildCreature(lookOf(ev.kind === 'found' ? null : ev.b, k))
        rig.root.position.set(-6 + k * 2.4 + (Math.random() - 0.5), 1.05, -6 - Math.random() * 4)
        rig.root.rotation.y = 0
        g.add(rig.root)
        v.units.push({ rig, att: false, alive: true, hits: 0, down: 0, col: bCol })
      }
      for (let k = 0; k < 6; k++) {
        const rig = buildCreature(lookOf(ev.a, k))
        rig.root.position.set(-6 + k * 2.4 + (Math.random() - 0.5), 1.05, 9 + Math.random() * 3)
        rig.root.rotation.y = Math.PI
        g.add(rig.root)
        v.units.push({ rig, att: true, alive: true, hits: 0, down: 0, col: aCol })
      }
      for (let k = 0; k < 4; k++) {
        const fire = new Sprite(new SpriteMaterial({ map: glowTexture(), color: 0xff7a30, transparent: true, blending: AdditiveBlending, depthWrite: false, fog: false }))
        fire.position.set(-14 + k * 9, 1.2, -18 + (k % 2) * 4)
        fire.scale.setScalar(6)
        g.add(fire)
        v.domes.push(fire as unknown as Mesh)
      }
      const fly = this.raceShipVisual(ev.a).root
      fly.scale.multiplyScalar(2.2)
      g.add(fly)
      v.fly = fly
      v.camFrom.set(16, 3.2, 10)
      v.camTo.set(9, 2.2, 14)
      v.look.set(0, 1.4, -4)
    }
    f.vig = v
  }

  private tickVignette(dt: number, p: number) {
    const f = this.fall
    const v = f?.vig
    if (!f || !v) return
    v.t += dt
    const O = v.O
    // Kamera: yavaş ama sürekli kayan bir çekim (hızlandırılmış hissi gemilerde).
    const e = p * p * (3 - 2 * p)
    vO4.copy(v.camFrom).lerp(v.camTo, e).add(O)
    this.camera.position.copy(vO4)
    this.camera.up.set(0, 1, 0)
    this.camera.lookAt(vO5.copy(v.look).add(O))
    const tr = v.tracers
    const shoot = (from: Vector3, to: Vector3, col: number) => {
      if (!tr) return
      const j = v.trLife.findIndex((l) => l <= 0)
      if (j < 0) return
      v.trLife[j] = 0.14
      const pa = tr.geometry.getAttribute('position') as BufferAttribute
      const ca = tr.geometry.getAttribute('color') as BufferAttribute
      pa.setXYZ(j * 2, from.x, from.y, from.z)
      pa.setXYZ(j * 2 + 1, to.x, to.y, to.z)
      const c = new Color(col).multiplyScalar(1.6)
      ca.setXYZ(j * 2, c.r, c.g, c.b)
      ca.setXYZ(j * 2 + 1, 1, 1, 1)
      pa.needsUpdate = true
      ca.needsUpdate = true
    }
    if (tr) {
      const pa = tr.geometry.getAttribute('position') as BufferAttribute
      let dirty = false
      v.trLife.forEach((l, j) => {
        if (l <= 0) return
        v.trLife[j] = l - dt
        if (v.trLife[j] <= 0) {
          pa.setXYZ(j * 2 + 1, pa.getX(j * 2), pa.getY(j * 2), pa.getZ(j * 2))
          dirty = true
        }
      })
      if (dirty) pa.needsUpdate = true
    }
    v.fireT -= dt
    if (!v.ground) {
      for (const s of v.ships) {
        if (s.fall) {
          // Düşen gemi: döne döne gezegene iner, yüzeyde patlar.
          s.fall.multiplyScalar(1 + dt * 0.9)
          s.obj.position.addScaledVector(s.fall, dt)
          s.obj.rotateX(dt * 4)
          s.obj.rotateZ(dt * 3)
          if (s.obj.visible && s.obj.position.length() < 61) {
            s.obj.visible = false
            this.spawnBoom(vO1.copy(s.obj.position).add(O), 3.2, 0xff8a40)
          }
          continue
        }
        if (!s.alive) continue
        const a = s.ph + v.t * s.w
        vO1.set(Math.cos(a) * s.r, Math.sin(a * 0.7) * 14, Math.sin(a) * s.r).applyQuaternion(s.tilt)
        vO2.set(-Math.sin(a), 0, Math.cos(a)).applyQuaternion(s.tilt)
        s.obj.position.copy(vO1)
        quatFromForward(qA, vO2)
        s.obj.quaternion.copy(qA)
        if (v.t > s.die) {
          s.alive = false
          s.fall = vO3.copy(s.obj.position).normalize().multiplyScalar(-22).add(vO2.multiplyScalar(10)).clone()
          this.spawnBoom(vO1.copy(s.obj.position).add(O), 3.6, s.col)
          this.audio.boom()
        }
      }
      if (v.fireT <= 0) {
        v.fireT = 0.07
        const alive = v.ships.filter((s) => s.alive)
        const shooter = alive[Math.floor(Math.random() * alive.length)]
        const foes = alive.filter((s) => s.att !== shooter?.att)
        if (shooter && foes.length) {
          const t = foes[Math.floor(Math.random() * foes.length)]
          shoot(vO1.copy(shooter.obj.position).add(O), vO2.copy(t.obj.position).add(O).addScalar((Math.random() - 0.5) * 6), shooter.col)
        }
        // Yüzey bombardımanı.
        if (v.t > 2.2 && Math.random() < 0.35) {
          const d = v.domes[Math.floor(Math.random() * v.domes.length)]
          this.spawnBoom(vO1.copy(d.position).multiplyScalar(1.02).add(O), 2.4 + Math.random() * 2, 0xffa050)
        }
      }
    } else {
      const att = v.units.filter((u) => u.att && u.alive)
      const def = v.units.filter((u) => !u.att && u.alive)
      for (const u of v.units) {
        const root = u.rig.root
        if (!u.alive) {
          u.down = Math.min(1, u.down + dt * 3)
          root.rotation.x = -u.down * Math.PI * 0.5
          root.position.y = 1.05 - u.down * 0.7
          this.stepRig(u.rig, 0, false, 0)
          continue
        }
        let speed = 0
        if (u.att) {
          const front = def.length ? Math.max(...def.map((d) => d.rig.root.position.z)) + 3 : -14
          if (root.position.z > front) {
            root.position.z -= dt * 3.2
            speed = 3
          }
        } else if (def.length <= 2) {
          root.position.z -= dt * 2.4
          root.rotation.y = Math.PI
          speed = 3
        }
        this.stepRig(u.rig, speed, false, u.att ? 0.6 : 0)
      }
      if (v.fireT <= 0) {
        v.fireT = 0.12
        const shooter = (Math.random() < 0.78 ? att : def)[Math.floor(Math.random() * (Math.random() < 0.78 ? att.length : def.length))]
        const pool = shooter?.att ? def : att
        if (shooter && pool.length) {
          const t = pool[Math.floor(Math.random() * pool.length)]
          shoot(vO1.copy(shooter.rig.root.position).add(O).setY(O.y + 1.6), vO2.copy(t.rig.root.position).add(O).setY(O.y + 1.4), shooter.col)
          t.hits++
          if (t.hits >= (t.att ? 6 : 3)) {
            t.alive = false
            this.spawnBoom(vO1.copy(t.rig.root.position).add(O).setY(O.y + 1), 0.7, 0xffd0a0)
          }
        }
      }
      // Tepeden geçen gemi alçaktan tarar, üsse bomba bırakır.
      if (v.fly) {
        const k = clamp((v.t - 0.6) / 3.2, 0, 1)
        v.fly.position.set(lerp(-60, 60, k), 14 - Math.sin(k * Math.PI) * 4, -8)
        quatFromForward(qA, vO3.set(1, -0.05, 0))
        v.fly.quaternion.copy(qA)
        if (k > 0.35 && k < 0.65 && Math.random() < 0.3) this.spawnBoom(vO1.set(lerp(-14, 14, Math.random()), 0.6, -14 + (Math.random() - 0.5) * 8).add(O), 1.6, 0xff9040)
      }
      for (const d of v.domes) if (d instanceof Sprite) d.scale.setScalar(5 + Math.sin(v.t * 13 + d.position.x) * 1.4)
    }
    // Üs el değiştirir: çekirdek ışıkları saldıranın rengine döner.
    if (!v.flipped && p > 0.62) {
      v.flipped = true
      const col = v.ev.kind === 'pact' ? WAR[v.ev.a]?.color ?? 0xffffff : WAR[v.ev.a]?.color ?? 0xff6040
      for (const d of v.domes) if (!(d instanceof Sprite)) (d.material as MeshBasicMaterial).color?.set(col)
      if (v.ground) {
        this.spawnBoom(vO1.set(0, 6, -16).add(O), 2.6, 0xffc060)
        // Taretler yıkılır, anıtın yerine saldıranın anıtı yükselir.
        for (const t of v.turrets) {
          this.spawnBoom(vO1.copy(t.position).add(v.base?.position ?? vO2.set(0, 0, 0)).add(O), 1.8, 0xff8a40)
          t.visible = false
        }
        if (v.base && v.landmark && v.ev.kind !== 'pact') {
          v.landmark.visible = false
          const nl = buildLandmark(v.ev.a, 3, col)
          nl.scale.multiplyScalar(0.5)
          nl.position.y = -6
          v.base.add(nl)
          v.rise = nl
        }
      }
    }
    if (v.rise && v.rise.position.y < 0) v.rise.position.y = Math.min(0, v.rise.position.y + dt * 5)
  }

  private clearVignette() {
    const v = this.fall?.vig
    if (!v || !this.fall) return
    v.group.removeFromParent()
    this.disposeMats(v.group as unknown as THREEGroup)
    this.fall.vig = null
  }

  private hazards() {
    for (const hole of this.holes) {
      const dist = this.pos.distanceTo(hole.pos)
      // Dönüşü olmayan nokta: küçük deliklerde spagettileşme, dev delikte büyük final.
      if (hole.kind === 'hole' && dist < hole.rs * (hole.rs > 100 ? 1.25 : 1.45) && this.layer === 'ship' && !this.ending) {
        this.startFall(hole)
        return true
      }
      if (hole.kind === 'hole' && dist < hole.rs) {
        this.lose('ufuk')
        return true
      }
      if (hole.kind === 'worm' && dist < 15 && this.transitionLock <= 0 && !this.fading && hole.to) {
        if (!this.tutorialAt('gate')) {
          // Eğitim bitmeden kapı kapalı: geri it ve söyle.
          vB.subVectors(this.pos, hole.pos).normalize()
          this.pos.copy(hole.pos).addScaledVector(vB, 16)
          this.vel.addScaledVector(vB, 20)
          if (this.gateWarnT <= 0) {
            this.gateWarnT = 4
            this.toast('Solucan deliği henüz kapalı: önce kendi sistemindeki eğitim görevlerini bitir (sol üstteki görev kartı).')
          }
          return false
        }
        this.transit(hole.to)
        return true
      }
    }
    return false
  }

  private transit(to: UniId) {
    if (this.cine) {
      this.storyAfterCine = null
      this.endCine()
    }
    if (this.fading || this.layer === 'foot') return
    if (this.mode === 'combat') {
      this.ending = true
      this.clearCombat()
      this.clearShots()
      this.mode = 'map'
      this.pos.copy(this.saved.pos)
      this.vel.copy(this.saved.vel)
      this.quat.copy(this.saved.quat)
      this.ending = false
      this.mapRoot.visible = true
      this.combatRoot.visible = false
    }
    if (this.mode !== 'map') return
    this.bookmark()
    const from = this.universeId
    const uni = UNIVERSES[to]
    this.questEvent('gate')
    // Işık tüneli: geçiş boyunca halkalar ve yıldız çizgileri, varış sistemi adı.
    const warp = document.getElementById('warp')
    if (warp) {
      this.domSet('warp-to', `→ ${uni.name}`)
      warp.classList.add('on')
      window.setTimeout(() => warp.classList.remove('on'), 1250)
    }
    this.audio.warp()
    this.fadeTo(() => {
      this.clearCombat()
      this.clearFleets(true)
      this.clearLoot()
      this.layoutUniverse(to)
      const saved = this.returns[to]
      if (saved) {
        this.pos.copy(saved.pos)
        this.vel.copy(saved.vel)
        this.quat.copy(saved.quat)
        this.escapeThroats()
      } else {
        const worm = this.holes.find((h) => h.kind === 'worm' && h.to === from) ?? this.holes.find((h) => h.kind === 'worm')
        const anchor = worm ? worm.pos : new Vector3()
        vA.set(anchor.x > 30 ? -70 : 40, 22, anchor.z > 10 ? -76 : 76)
        this.pos.copy(anchor).add(vA)
        vB.copy(vA).normalize()
        this.vel.copy(vB).multiplyScalar(34)
        quatFromForward(this.quat, vB)
      }
      this.layer = 'ship'
      this.visual.root.position.copy(this.pos)
      this.visual.root.quaternion.copy(this.quat)
      this.transitionLock = 2.8
      this.snapCamera = true
      this.toast(this.isHome() ? `${uni.name}. Ev sistemi — kalkanın burada çabuk döner.` : `${uni.name}. ${uni.line}`)
      // (Eğitim gemileri eğitimden sonra sistemler arası geçişte yeniden doğmaz.)
      if (this.foreignHome(to)) this.raiseAmbush()
      if (to === 'avlu' && !this.avluSeen) {
        this.avluSeen = true
        this.avluIntro()
      }
      this.mirrorRun()
    })
  }

  avluSeen = false
  /** Sessiz Avlu'ya ilk varış: kara deliğin ve ona bağlanan bütün eşiklerin tanıtımı. */
  private avluIntro() {
    const links = this.holes.filter((h) => h.kind === 'worm' && h.to).map((h) => UNIVERSES[h.to as UniId]?.name ?? h.to)
    const text = [
      "Galaksinin ortasındaki bu kara delik, Sessiz Avlu'nun kalbi. Bütün eşikler (solucan delikleri) bir ipliğin uçları gibi buraya bağlanır; her sistemden buraya, buradan her sisteme yol vardır.",
      `Çevresindeki mor girdaplar diğer sistemlere açılır: ${links.join(', ')}.`,
      'Kara deliğe yaklaştıkça zaman yavaşlar (sol üstteki zaman oranına bak) ve ışık bükülür. Olay ufkuna düşen hiçbir şey geri dönmez; kenarına kadar yaklaş, içine girme.',
    ].join('\n')
    // Önce sinematik: kamera dev kara deliğin çevresinde süzülür (ilk varışta bir kez).
    const hole = this.holes.find((h) => h.kind === 'hole')
    if (hole && !this.cine) {
      this.startCine(hole.pos, new Vector3(0, 1, 0), [
        'Sessiz Avlu. Galaksinin kalbinde dev bir kara delik.',
        "Bütün eşikler buraya bağlanır: her sistemden buraya, buradan her sisteme yol vardır.",
        `Çevresindeki girdaplar: ${links.join(', ')}.`,
        'Yaklaştıkça zaman yavaşlar, ışık bükülür. Olay ufkuna düşen geri dönmez.',
      ], Math.max(60, hole.rs / 3.5), 1, 6, 'SESSİZ AVLU')
      const c = (this as { cine: Game['cine'] }).cine
      if (c) {
        c.fresh = true
        // R = olay ufku: uzaktan yaklaşma, diskin hizasından geçiş, kutup hüzmesine yükselme, geri çekilme.
        // R = 60; olay ufku 3,5 R: kamera ufka yaklaştıkça siyahlık ekranı doldurur.
        c.shots = [
          { a0: 0.4, a1: 0.7, d0: 30, d1: 18, h0: 6, h1: 3, f0: 0, f1: 0 },
          { a0: 0.7, a1: 1.5, d0: 16, d1: 9, h0: 2, h1: 0.6, f0: 0, f1: 0 },
          { a0: 1.5, a1: 2.1, d0: 8.5, d1: 6.2, h0: 0.5, h1: 4, f0: 0, f1: 1.5 },
          { a0: 2.1, a1: 2.6, d0: 7, d1: 26, h0: 4, h1: 9, f0: 1, f1: 0 },
        ]
      }
    }
    if (this.cine) this.storyAfterCine = { eyebrow: 'Sessiz Avlu · Kavşak', text, button: 'Anladım' }
    else this.showStory('Sessiz Avlu · Kavşak', text, 'Anladım')
  }
  private storyAfterCine: { eyebrow: string; text: string; button: string } | null = null

  private lensFocus() {
    if (this.wellLife > 0) return { pos: this.wellPos, rs: 5.4 }
    const enemyWell = this.enemyWells.find((well) => well.alive)
    if (enemyWell) return { pos: enemyWell.pos, rs: 3.8 }
    if (this.mode === 'combat' || (this.mode === 'pause' && this.pausedFrom === 'combat')) return null
    let best: Hole | null = null
    let score = 0
    for (const hole of this.holes) {
      if (hole.kind !== 'hole') continue
      const ang = hole.rs / Math.max(1, this.camera.position.distanceTo(hole.pos))
      if (ang > score) {
        score = ang
        best = hole
      }
    }
    if (best && best.rs > 100 && this.preGame()) return { pos: best.pos, rs: 18 }
    return best ? { pos: best.pos, rs: best.rs } : null
  }

  private makeWell(ringColor = 0xffe2b0, radius = 4.1) {
    const group = new Group()
    const dark = new Mesh(new SphereGeometry(radius, 22, 16), new MeshBasicMaterial({ color: 0x000000 }))
    const ringMat = new MeshBasicMaterial({
      color: ringColor,
      transparent: true,
      opacity: 0.95,
      blending: AdditiveBlending,
      depthWrite: false,
      side: DoubleSide,
    })
    ringMat.toneMapped = false
    const ring = new Mesh(new TorusGeometry(radius * 1.55, 0.18, 10, 36), ringMat)
    group.add(dark, ring)
    group.visible = false
    return group
  }

  private updateWell(dt: number) {
    if (this.wellLife <= 0) this.wellMesh.visible = false
    else {
    this.wellLife -= dt
    this.wellMesh.visible = true
    this.wellMesh.position.copy(this.wellPos)
    this.wellMesh.rotation.y += dt
    this.wellMesh.scale.setScalar(0.9 + Math.sin(this.clockT * 7) * 0.06)
    {
      // Senin kara deliğin de gerçek: olay ufkuna giren düşman parçalanır; sen de girersen ölürsün.
      const selfDist = this.pos.distanceTo(this.wellPos)
      // Kendi kara deliğin seni de çeker (yakında güçlü); olay ufku herkes için aynı.
      if (selfDist < 24 && this.layer === 'ship') {
        vA.subVectors(this.wellPos, this.pos)
        this.vel.addScaledVector(vA.normalize(), Math.min(90, 900 / Math.max(1, selfDist * selfDist)) * dt)
      }
      if (selfDist < 4.2) {
        this.fx.explosion(this.pos, 0xffe2b0, 2.4)
        this.hull = 0
        this.shield = 0
        this.toast('Kendi kara deliğine düştün: gemi parçalandı.')
        this.lose('combat')
        return
      }
      if (selfDist < 9) this.hurtPlayer(6 * dt, true)
      for (const enemy of [...this.enemies]) {
        if (!enemy.alive) continue
        vA.subVectors(this.wellPos, enemy.pos)
        const dist = Math.max(0.5, vA.length())
        enemy.vel.addScaledVector(vA, (64 / dist) * dt)
        if (dist < 4.2) {
          this.fx.explosion(enemy.pos, 0xffe2b0, 1.6)
          this.hurtEnemy(enemy, enemy.hull + enemy.shield + 1)
        } else if (dist < 24) this.hurtEnemy(enemy, 14 * dt)
      }
      // İki kara delik birleşirse büyür: düşmanın kara deliğine seninkini atarsan dev bir kara delik olur.
      for (const well of this.enemyWells) {
        if (!well.alive || well.pos.distanceTo(this.wellPos) > 22) continue
        well.size = Math.min(3, (well.size ?? 1) * 1.7)
        well.life += 3
        well.pos.lerp(this.wellPos, 0.5)
        this.wellLife = 0
        this.wellMesh.visible = false
        this.fx.wave(well.pos, 0xffe2b0, 40, 0.8)
        this.fx.flash(well.pos, 0xffffff, 30, 0.4)
        this.trauma = 1
        this.audio.boom()
        this.toast('İki kara delik birleşti: daha büyük ve daha aç!')
        break
      }
    }
    }
    for (const well of this.enemyWells) {
      if (!well.alive) continue
      well.life -= dt
      well.mesh.visible = well.life > 0
      well.mesh.position.copy(well.pos)
      well.mesh.rotation.y += dt * 1.4
      const sz = well.size ?? 1
      well.mesh.scale.setScalar(sz)
      if (well.life <= 0) {
        well.alive = false
        well.owner = null
        continue
      }
      // Gerçek kara delik: olay ufkuna (WELL_EH) düşen her gemi parçalanır; çevresi güçlü çeker ve yakar.
      const WELL_EH = 4.2 * sz
      for (const enemy of [...this.enemies]) {
        if (!enemy.alive) continue
        vA.subVectors(well.pos, enemy.pos)
        const dist = Math.max(0.4, vA.length())
        // Açan gemi de dahil: herkes aynı güçle çekilir; olay ufkuna giren parçalanır.
        enemy.vel.addScaledVector(vA, Math.min(120, Math.max(18 * sz / dist, 900 * sz * sz / (dist * dist))) * dt)
        // Geminin gövdesi olay ufkuna değdiği an (yalnız merkezi değil) parçalanır.
        const bodyR = enemy.giant ? 2.6 * enemy.scale : 2.2
        if (dist < WELL_EH + bodyR * 0.6) {
          this.fx.explosion(enemy.pos, 0xffe2b0, enemy.giant ? 2.4 : 1.4)
          this.hurtEnemy(enemy, enemy.hull + enemy.shield + 1)
          if (enemy === well.owner) this.toast('Amiral gemisi kendi kara deliğine düştü!')
        } else if (dist < 16 * sz) this.hurtEnemy(enemy, 12 * dt)
      }
      for (let i = this.escorts.length - 1; i >= 0; i--) {
        if (this.escorts[i].position.distanceTo(well.pos) < WELL_EH + 1) this.loseEscort(i, 'Eşlik gemin kara deliğe düştü ve parçalandı.', true)
      }
      const playerDist = this.pos.distanceTo(well.pos)
      if (playerDist < 26 * sz && (this.mode === 'combat' || this.mode === 'map') && this.layer === 'ship') {
        vC.subVectors(well.pos, this.pos)
        this.vel.addScaledVector(vC, (40 * sz / Math.max(0.4, playerDist)) * dt)
        if (playerDist < WELL_EH) {
          // Olay ufku: gemi parçalanır.
          this.fx.explosion(this.pos, 0xffe2b0, 2.4)
          this.shield = 0
          this.hull = 0
          this.toast('Kara deliğin olay ufkuna düştün: gemi parçalandı.')
          this.lose('combat')
          return
        }
        if (playerDist < 14 * sz) {
          this.hitCd = Math.max(this.hitCd, 0.5)
          this.hurtPlayer(14 * dt, true)
          this.hurtV = Math.max(this.hurtV, 0.5)
          this.trauma = Math.min(1, Math.max(this.trauma, 0.4))
        }
      }
    }
  }

  private useAbilities(dt: number) {
    this.cd1 = Math.max(0, this.cd1 - dt)
    this.cd2 = Math.max(0, this.cd2 - dt)
    const a1 = this.input.touchAb1
    const a2 = this.input.touchAb2
    if (this.input.pressed('KeyG') || (a1 && !this.ab1Was)) this.tryAbility(1)
    if (this.input.pressed('KeyH') || (a2 && !this.ab2Was)) this.tryAbility(2)
    this.ab1Was = a1
    this.ab2Was = a2
  }

  private tryAbility(slot: 1 | 2) {
    const origin = this.origin()
    const id = (slot === 1 ? origin.ability : origin.ability2) as AbilityId | undefined
    if (!id) {
      this.toast('Bu geminin o yuvası boş.')
      return
    }
    const left = slot === 1 ? this.cd1 : this.cd2
    if (left > 0) {
      this.toast(`${ABILITY_INFO[id].name} ${Math.ceil(left)} sn`)
      return
    }
    if (id === 'stun') {
      if (!this.fighting()) {
        this.toast('Sersemletme yalnız savaşta.')
        return
      }
      let hit = 0
      for (const enemy of this.enemies) {
        if (!enemy.alive) continue
        if (enemy.pos.distanceTo(this.pos) < 56) {
          enemy.stun = 3.4
          hit += 1
        }
      }
      this.cd1 = 14
      this.toast(hit ? 'Sersemletme dalgası.' : 'Menzilde kimse yok.')
      this.audio.warning()
      return
    }
    if (id === 'well') {
      shipForward(this.quat, vA)
      this.wellPos.copy(this.pos).addScaledVector(vA, 32)
      this.wellLife = 4.6
      this.wellMesh.visible = true
      this.wellMesh.position.copy(this.wellPos)
      this.cd2 = 22
      this.toast('Mini kara delik açıldı.')
      this.audio.boom()
      return
    }
    if (id === 'cloak') {
      this.cloakT = 3.6
      this.cd1 = 16
      this.vis = Math.max(0, this.vis - 20)
      this.toast('Karanlığa gömüldün.')
      this.audio.ui()
      return
    }
    if (id === 'mend') {
      this.hull = Math.min(this.hullMax, this.hull + 34)
      this.cd1 = 16
      this.toast('Gövde filizlendi.')
      this.audio.collect()
    }
  }

  private paintAbilities() {
    const origin = this.origin()
    const paint = (slot: 1 | 2, id: AbilityId | undefined) => {
      const button = must<HTMLButtonElement>(slot === 1 ? 'ab1' : 'ab2')
      if (!id || (this.mode !== 'map' && this.mode !== 'combat' && this.mode !== 'pause')) {
        button.classList.add('hidden')
        return
      }
      button.classList.remove('hidden')
      if (this.layer === 'foot') {
        button.classList.add('hidden')
        return
      }
      const info = ABILITY_INFO[id]
      this.domSet(slot === 1 ? 'ab1-name' : 'ab2-name', info.name)
      const left = slot === 1 ? this.cd1 : this.cd2
      this.domSet(slot === 1 ? 'ab1-cd' : 'ab2-cd', left > 0.15 ? `${Math.ceil(left)}` : 'hazır')
      const touch = document.querySelector<HTMLButtonElement>(`#touch-buttons button[data-act="ab${slot}"]`)
      const text = left > 0.15 ? `${slot === 1 ? 'G' : 'H'} ${Math.ceil(left)}` : `${slot === 1 ? 'G' : 'H'} · ${info.name}`
      if (touch && touch.textContent !== text) touch.textContent = text
    }
    paint(1, origin.ability)
    paint(2, origin.ability2)
  }

  private shotMat(kind: ShotKind, friendly: boolean) {
    if (kind === 'goo') return this.gooMat
    if (kind === 'homing') return this.homingMat
    if (kind === 'laser') return this.laserMat
    if (kind === 'pellet') return this.pelletMat
    if (kind === 'rocket') return this.rocketMat
    if (kind === 'plasma') return this.plasmaMat
    if (kind === 'chain') return this.chainMat
    if (kind === 'flak') return this.rocketMat
    return friendly ? this.laserMat : this.boltMat
  }

  private weaponNoise() {
    if (this.weapon === 'laser') return 16
    if (this.weapon === 'spread') return 42
    if (this.weapon === 'rocket') return 34
    if (this.weapon === 'plasma') return 30
    return 22
  }

  /** Silaha göre isabet efekti: roket patlaması, plazma topu, yıldırım çakması, lazer kıvılcımı. */
  private impactFx(kind: ShotKind, at: Vector3, _from: Vector3) {
    if (kind === 'rocket') {
      this.spawnBoom(at, 2.2, 0xffa050)
      this.spawnBoom(at, 1.2, 0xfff0c0)
      this.fx.explosion(at, 0xffa050, 2)
      this.audio.boom()
      this.trauma = Math.min(0.5, this.trauma + 0.12)
    } else if (kind === 'plasma') {
      this.spawnBoom(at, 1.4, this.originId === 'gliese' ? 0xff6a2a : 0x9a7aff)
    } else if (kind === 'chain') {
      this.spawnBoom(at, 0.9, 0xb8e6ff)
    } else if (kind === 'pellet') {
      this.spawnBoom(at, 0.45, 0xffd890)
      this.sparks.burst(at, 0xffd890, 5, 8, 0.4)
    } else {
      this.spawnBoom(at, 0.55, 0xffe2c4)
      this.sparks.burst(at, 0xfff0c0, 4, 7, 0.35)
    }
    // İsabet "tık"ı: vurduğunu kulağınla da duy.
    this.audio.sweep(1900, 1300, 0.035, 'square', 0.018)
  }

  /** Yıldırım: iki nokta arasında kırık, parlayan bir çizgi; kısa sürede söner. */
  private zap(a: Vector3, b: Vector3, color: number) {
    const pts: number[] = []
    const n = 9
    vK.subVectors(b, a)
    const len = vK.length()
    vL.set(vK.y, -vK.x, vK.z * 0.3)
    if (vL.lengthSq() < 1e-6) vL.set(1, 0, 0)
    vL.normalize()
    vM.crossVectors(vK, vL).normalize()
    for (let i = 0; i <= n; i++) {
      const t = i / n
      const j = i === 0 || i === n ? 0 : (Math.random() - 0.5) * len * 0.12
      const k = i === 0 || i === n ? 0 : (Math.random() - 0.5) * len * 0.12
      pts.push(a.x + vK.x * t + vL.x * j + vM.x * k, a.y + vK.y * t + vL.y * j + vM.y * k, a.z + vK.z * t + vL.z * j + vM.z * k)
    }
    const geo = new BufferGeometry()
    geo.setAttribute('position', new BufferAttribute(new Float32Array(pts), 3))
    const mat = new LineBasicMaterial({ color: new Color(color).multiplyScalar(2.2), transparent: true, opacity: 1, blending: AdditiveBlending, depthWrite: false })
    mat.toneMapped = false
    const line = new Line(geo, mat)
    this.scene.add(line)
    const t0 = performance.now()
    const fade = () => {
      const k = (performance.now() - t0) / 220
      if (k >= 1) {
        line.removeFromParent()
        geo.dispose()
        mat.dispose()
        return
      }
      mat.opacity = 1 - k
      requestAnimationFrame(fade)
    }
    requestAnimationFrame(fade)
  }

  /** Baskın zamanlayıcısı: eğitim karakol adımına gelince, ara sıra düşman bir ırk kolonilerinden birine saldırır. */
  /** Yaşayan galaksi: bulunduğun sistemdeki yabancı koloniler gemi kaldırır (devriye ya da seni duydularsa av). */
  private launchT = 50
  botLaunch(dt: number) {
    if (!this.tutorialAt('gate') || this.mode !== 'map') return
    this.launchT -= dt
    if (this.launchT > 0) return
    this.launchT = 55 + Math.random() * 40
    if (this.fleets.filter((f) => !f.gariban && !f.bomber).length >= 3) return
    // Hangarında gemisi ve askeri olan üs filo kaldırır (gemiler ve mürettebat o üsten düşer).
    const hostile = Object.values(this.colonies).filter((c) => c && c.universe === this.universeId && !this.mine(c) && !friendly(this.rel[c.owner]) && this.shipsOf(c) >= 1 && c.pop >= 4 && !c.tutorialPost)
    if (!hostile.length) return
    const c = hostile[Math.floor(Math.random() * hostile.length)]
    const planet = this.planetOf(c)
    if (!planet) return
    const up = this.worldDir(c.dir, planet, new Vector3())
    const at = planet.pos.clone().addScaledVector(up, planet.def.radius + 24)
    const n = Math.min(this.shipsOf(c), Math.round(2 + this.tierMul(c.owner) + Math.random()))
    const crew = Math.min(Math.floor(c.pop) - 2, n * this.shipCrew())
    const hunt = this.vis > 40 && this.layer === 'ship'
    const f = this.spawnFleet(n, 1 + (this.tierMul(c.owner) - 1) * 2, at, hunt ? 'hunt' : 'patrol')
    f.faction = c.owner
    f.homeCol = c.planetId
    f.crew = crew
    f.funded = true
    c.ships = this.shipsOf(c) - n
    c.pop -= crew
    this.fx.column(at, up, WAR[c.owner].color, 30, 3, 1.2)
    this.feed('🚀', `${factionName(c.owner)}, ${c.planetName} gezegeninden ${n} gemi kaldırdı${hunt ? ' — seni arıyorlar' : ''}`, hunt ? 'bad' : 'info')
  }

  /* ---------- Fırsatlar: 5–8 dakikada bir küçük ödül ya da sana gelen küçük tehdit ---------- */
  oppT = 300
  opp: { mesh: THREEGroup; pos: Vector3; t: number } | null = null
  private oppTick(dt: number) {
    const el = document.getElementById('opp-mark')
    if (this.opp) {
      const o = this.opp
      o.t -= dt
      o.mesh.rotation.y += dt * 1.5
      const d = this.pos.distanceTo(o.pos)
      if (el) {
        el.classList.toggle('hidden', this.layer !== 'ship' || this.mode !== 'map')
        if (this.layer === 'ship') {
          this.placeMark(el, o.pos)
          this.domSet('opp-dist', `${Math.round(d)}`)
        }
      }
      if (this.layer === 'ship' && this.mode === 'map' && d < 12) {
        const g = { energy: 35 + Math.round(Math.random() * 30), ore: 6 + Math.round(Math.random() * 6), crystal: 1 + Math.round(Math.random() * 2) }
        this.addRes(g)
        this.audio.collect()
        this.fx.flash(o.pos, 0xffd27a, 6, 0.3)
        this.toast(`Yük kapsülü açıldı: +${this.resText(g)}`)
        this.feed('🎁', `Kapsül: +${this.resText(g)}`, 'good')
        this.clearOpp()
      } else if (o.t <= 0) {
        this.feed('🎁', 'Yük kapsülü kayboldu', 'bad')
        this.clearOpp()
      }
      return
    }
    el?.classList.add('hidden')
    if (!this.tutorialAt('gate') || this.mode !== 'map') return
    this.oppT -= dt
    if (this.oppT > 0) return
    this.oppT = 300 + Math.random() * 180
    if (this.layer !== 'ship' || Math.random() < 0.6) this.spawnOpp()
    else {
      // Küçük tehdit: sana doğru gelen bir avcı çifti (yenince ganimet).
      const foes = ORIGINS.map((o) => o.id).filter((id) => id !== this.originId && !friendly(this.rel[id]))
      if (!foes.length) return this.spawnOpp()
      shipForward(this.quat, vO1)
      this.spawnFleet(2, 1, this.pos.clone().addScaledVector(vO1, 220).add(new Vector3(0, 40, 0)), 'hunt')
      const f = this.fleets[this.fleets.length - 1]
      if (f) f.faction = foes[Math.floor(Math.random() * foes.length)]
      this.raidAlarm(`${f?.faction ? factionName(f.faction) : 'Avcı'} gemileri seni fark etti ve geliyor! Kapış ya da sessizce sıvış.`)
    }
  }

  private spawnOpp() {
    const mesh = new Group()
    const m = new MeshBasicMaterial({ color: new Color(0xffc46a).multiplyScalar(1.5) })
    m.toneMapped = false
    const body = new Mesh(new BoxGeometry(2.2, 1.4, 1.4), new MeshStandardMaterial({ color: 0x6a6f7a, metalness: 0.6, roughness: 0.4 }))
    const band = new Mesh(new BoxGeometry(2.3, 0.3, 1.5), m)
    const beamM = new MeshBasicMaterial({ color: new Color(0xffc46a).multiplyScalar(1.2), transparent: true, opacity: 0.25, blending: AdditiveBlending, depthWrite: false })
    beamM.toneMapped = false
    const beam = new Mesh(new CylinderGeometry(0.4, 0.4, 120, 8, 1, true), beamM)
    mesh.add(body, band, beam)
    // Oyuncunun önünde, yakın bir gezegenin içine düşmeyen bir nokta.
    shipForward(this.quat, vO1)
    const pos = this.pos.clone().addScaledVector(vO1, 180 + Math.random() * 80).add(new Vector3((Math.random() - 0.5) * 120, (Math.random() - 0.5) * 50, (Math.random() - 0.5) * 120))
    this.keepOutOfPlanets(pos, 30)
    mesh.position.copy(pos)
    this.mapRoot.add(mesh)
    this.opp = { mesh, pos, t: 150 }
    this.audio.quest()
    this.toast('📡 Sinyal: terk edilmiş bir yük kapsülü yakında. Altın işareti izle; 150 sn içinde al.')
  }

  private clearOpp() {
    if (!this.opp) return
    this.opp.mesh.removeFromParent()
    this.disposeMats(this.opp.mesh)
    this.opp.mesh.traverse((o) => (o as Mesh).geometry?.dispose())
    this.opp = null
    document.getElementById('opp-mark')?.classList.add('hidden')
  }

  /** Senin kolonine baskın: düşman ırk gerçek gemi ve askerle yola çıkar (sefer). Uyarı süresi, filonun
   *  varış süresidir; yetişirsen askerler dalga olarak iner, yetişemezsen üs kendi gücüyle (aynı kuralla) savunur. */
  private raidTick(dt: number) {
    if (this.raid) {
      const c = this.colonies[this.raid.planetId]
      const s = this.sortieById(this.raid.sid)
      if (!c || !this.mine(c) || !s) {
        this.raid = null
        return
      }
      if (s.land != null) this.raid.t = 0
      return
    }
    if (!this.tutorialAt('gate')) return
    this.raidT -= dt
    if (this.raidT > 0) return
    this.raidT = 240 + Math.random() * 240
    const mineList = Object.values(this.colonies).filter((c) => c && this.mine(c) && !this.standingOn(c.planetId))
    const foes = ORIGINS.map((o) => o.id).filter((id) => id !== this.originId && !friendly(this.rel[id]))
    if (!mineList.length || !foes.length) return
    const c = mineList[Math.floor(Math.random() * mineList.length)]
    // Saldıran: o sisteme ya da komşusuna üssü olan, askeri yeten düşman.
    const near = (x: Colony) => x.universe === c.universe || UNIVERSES[x.universe].holes.some((h) => h.kind === 'worm' && h.to === c.universe)
    const bases = Object.values(this.colonies)
      .filter((x) => x && foes.includes(x.owner) && !this.mine(x) && x.pop >= 5 && this.shipsOf(x) >= 1 && !this.standingOn(x.planetId) && !x.tutorialPost)
      .sort((a, b) => Number(near(b)) - Number(near(a)) || b.pop - a.pop)
    const src = bases[0]
    if (!src) return
    const troops = Math.max(3, Math.floor(src.pop * 0.6))
    const s = this.launchSortie(src, 'raid', c.planetId, c.universe, troops, Math.ceil(troops / 3))
    if (!s) return
    const by = src.owner
    this.raid = { planetId: c.planetId, by, t: this.sortieEta(s), sid: s.id }
    this.route = { kind: 'planet', id: c.planetId, system: c.universe }
    this.routeByQuest = false
    this.audio.warning()
    this.feed('⚠', `${factionName(by)} ${s.ships} gemi, ${s.troops} askerle ${c.planetName} kolonine geliyor!`, 'bad')
    this.toast(`⚠ ${factionName(by)} ${c.planetName} kolonine ${s.troops} askerle geliyor (${src.planetName}'dan, ~${Math.round(this.raid.t)} sn)! Yetiş ve savun — rota kuruldu.`)
  }

  /** Uzay savaşı taktikleri: Tab hedef seç, R kaçınma taklası, B tam itki (kısa dokunulmazlık), 1–3 eşlik gemisi emirleri. */
  private shipTactics(dt: number) {
    this.dodgeCd = Math.max(0, this.dodgeCd - dt)
    this.dodgeT = Math.max(0, this.dodgeT - dt)
    if (this.layer !== 'ship') return
    if (this.input.pressed('Tab')) this.cycleTarget()
    // R: kaçınma taklası (savaşta mermiden kaçış). B: tam kapasite uçuş (20 sn'de bir; savaştan kaçmak için de).
    if ((this.input.pressed('KeyR') || (this.input.touchDodge && !this.dodgeWas)) && this.dodgeCd <= 0) this.dodge()
    this.dodgeWas = this.input.touchDodge
    if (this.input.pressed('KeyB') || (this.input.touchBurst && !this.burstWas)) this.sonic()
    this.burstWas = this.input.touchBurst
    this.updateSonic(dt)
    if (this.dodgeT > 0) {
      // Takla: geminin kendi ileri ekseni çevresinde hızlı dönüş.
      qA.setFromAxisAngle(AXIS_Z, (Math.PI * 2 / 0.45) * dt * this.dodgeDir)
      this.quat.multiply(qA)
    }
    if (this.escorts.length && !this.orderOpen) {
      const orders: ('takip' | 'saldir' | 'koru')[] = ['takip', 'saldir', 'koru']
      orders.forEach((o, i) => {
        if (this.input.pressed(`Digit${i + 4}`) && this.escortOrder !== o) {
          this.setEscortOrder(o)
          this.toast(`Eşlik gemileri: ${o === 'takip' ? 'Takip (yanında uçar)' : o === 'saldir' ? 'Saldır (seçili hedefe yüklenir)' : 'Koru (sana yaklaşanı vurur)'}`)
          this.audio.ui()
        }
      })
    }
  }

  /** Tuş şeridi: gemide 1/2/3 silahlar ve (eşlik varsa) 4/5/6 eşlik emirleri; yayayken (ekip varsa) 4/5/6 ekip
   *  emirleri ve kendi üssündeysen 7/8/9/0 üs dizilimi. Düğmeler tıklanır. */
  cmdKey = ''
  private paintCmdStrip() {
    const el = document.getElementById('cmd-strip')
    if (!el) return
    const ship = this.layer === 'ship'
    // Tuş şeritleri öğretildikleri adımda belirir: ekip emirleri Ay'da dövüşürken, üs dizilimi komuta adımında.
    const squad = !ship && this.units.some((u) => u.alive && u.squad) && this.tutorialAt('clear')
    const planet = this.footPlanet
    const c = !ship && planet ? this.colonyHere(planet) : null
    const base = Boolean(c && this.mine(c)) && this.tutorialAt('order')
    const show = (ship || squad || base) && (this.mode === 'map' || this.mode === 'combat') && !this.cine && !this.photo && !this.fall
    el.classList.toggle('hidden', !show)
    if (!show) {
      this.cmdKey = ''
      return
    }
    const ws = ship ? this.shipWeapons() : []
    const key = ship ? `s:${this.weapon}:${ws.join(',')}:${this.escortOrder}:${this.escorts.length}` : `f:${this.squadOrder}:${this.squadSize()}:${base ? c?.order ?? 'serbest' : '-'}`
    if (key === this.cmdKey) return
    this.cmdKey = key
    el.innerHTML = ''
    const group = (title: string, items: [string, boolean, string, () => void][]) => {
      const g = document.createElement('div')
      g.className = 'cmd-group'
      const label = document.createElement('span')
      label.textContent = title
      g.append(label)
      for (const [k, on, name, act] of items) {
        const b = document.createElement('button')
        b.type = 'button'
        b.className = on ? 'on' : ''
        b.innerHTML = `<kbd>${k}</kbd>${name}`
        b.addEventListener('click', () => {
          act()
          this.cmdKey = ''
        })
        g.append(b)
      }
      el.append(g)
    }
    if (ship) {
      group('Silah', ws.map((id, i) => [String(i + 1), this.weapon === id, WEAPONS.find((w) => w.id === id)?.name ?? id, () => this.pickWeapon(id)]))
      if (this.escorts.length) {
        const o = this.escortOrder
        const setE = (x: 'takip' | 'saldir' | 'koru') => () => {
          this.setEscortOrder(x)
          this.audio.ui()
        }
        group(`Eşlik ${this.escorts.length}`, [['4', o === 'takip', '◎ Takip', setE('takip')], ['5', o === 'saldir', '⚔ Saldır', setE('saldir')], ['6', o === 'koru', '⛨ Koru', setE('koru')]])
      }
    } else {
      if (squad) {
        const o = this.squadOrder
        group(`Ekip ${this.squadSize()}`, [['4', o === 'takip', '◎ Takip', () => this.setSquadOrder('takip')], ['5', o === 'bekle', '■ Bekle', () => this.setSquadOrder('bekle')], ['6', o === 'saldir', '⚔ Saldır', () => this.setSquadOrder('saldir')]])
      }
      if (base) {
        const cur = c?.order ?? 'serbest'
        group('Üs dizilimi', COLONY_ORDERS.map((o, i) => [COLONY_KEYS[i].key, cur === o.id, o.name, () => this.setColonyOrder(o.id)]))
      }
    }
  }

  dodgeWas = false
  camWas = false
  dodgeDir = 1

  /** Savaş başında düşman rollerinin kısa özeti. */
  private roleSummary() {
    const n = (r: string) => this.enemies.filter((e) => e.alive && e.role === r).length
    const parts = [n('avci') ? `${n('avci')} avcı (hızlı, yakın)` : '', n('bombaci') ? `${n('bombaci')} bombacı (uzaktan füze)` : '', n('kalkan') ? `${n('kalkan')} kalkanlı (önce kalkanı kır)` : '']
    const giants = this.enemies.filter((e) => e.alive && e.giant).length
    if (giants) parts.push(`${giants} dev`)
    return parts.filter(Boolean).join(', ') || 'Filo üstüne geldi'
  }

  private cycleTarget() {
    const alive = this.enemies.filter((e) => e.alive)
    if (!alive.length) {
      this.pickedTarget = null
      return
    }
    alive.sort((a, b) => a.pos.distanceTo(this.pos) - b.pos.distanceTo(this.pos))
    const i = this.pickedTarget ? alive.indexOf(this.pickedTarget) : -1
    this.pickedTarget = alive[(i + 1) % alive.length]
    this.audio.ui()
  }

  /* ---------- Tam kapasite uçuş: B. Motorlar 4,5 sn sınırın %10 üstüne çıkar, gemi ileri fırlar (savaştan kaçarken
     de). Efekt: motor ateşlemesinde mavi itki halkaları, motor parlaması, hız çizgileri, görüş açısı genişler. 20 sn soğuma. */
  sonicT = 0
  sonicCd = 0
  private burstWas = false
  private sonicFx: { cone: THREEGroup; ring: Mesh; lines: LineSegments; age: number } | null = null
  static readonly SONIC_TIME = 4.5
  static readonly SONIC_CD = 20
  sonic() {
    if (this.layer !== 'ship' || this.mode !== 'map') return false
    if (this.sonicCd > 0) {
      this.toast(`Motorlar soğuyor: tam itki ${Math.ceil(this.sonicCd)} sn sonra`)
      return false
    }
    this.sonicT = Game.SONIC_TIME
    this.sonicCd = Game.SONIC_CD + Game.SONIC_TIME
    shipForward(this.quat, vH)
    const cap = this.speedCap() * 1.1
    const along = this.vel.dot(vH)
    this.vel.addScaledVector(vH, Math.max(0, cap - along))
    this.trauma = Math.min(1, this.trauma + 0.4)
    this.audio.sweep(90, 900, 0.7, 'sawtooth', 0.06)
    this.audio.sweep(220, 1600, 0.45, 'sine', 0.05)
    shipForward(this.quat, vH)
    this.fx.flash(this.pos.clone().addScaledVector(vH, -2.2), 0x8fd8ff, 6, 0.35)
    if (!this.sonicFx) {
      // İtki halkaları: motorların arkasında geriye doğru açılan üç ince mavi halka.
      const coneMat = new MeshBasicMaterial({ color: 0x7fd0ff, transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false, side: DoubleSide })
      const cone = new Group()
      ;[
        [0.9, 0],
        [1.7, -1.3],
        [2.5, -2.6],
      ].forEach(([r, z]) => {
        const m = new Mesh(new TorusGeometry(r, 0.03 + r * 0.012, 6, 40), coneMat)
        m.position.z = z
        cone.add(m)
      })
      const ringMat = new MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false, side: DoubleSide })
      const ring = new Mesh(new TorusGeometry(1, 0.08, 8, 48), ringMat)
      const pts: number[] = []
      for (let i = 0; i < 46; i++) {
        const a = Math.random() * Math.PI * 2
        const r = 3 + Math.random() * 9
        const z = (Math.random() - 0.5) * 40
        const L = 4 + Math.random() * 7
        pts.push(Math.cos(a) * r, Math.sin(a) * r, z, Math.cos(a) * r, Math.sin(a) * r, z + L)
      }
      const g = new BufferGeometry()
      g.setAttribute('position', new BufferAttribute(new Float32Array(pts), 3))
      const lines = new LineSegments(g, new LineBasicMaterial({ color: 0xcfe8ff, transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false }))
      lines.frustumCulled = false
      cone.frustumCulled = false
      ring.frustumCulled = false
      this.mapRoot.add(cone, ring, lines)
      this.sonicFx = { cone, ring, lines, age: 0 }
    }
    this.sonicFx.age = 0
    this.toast('⚡ Tam kapasite!')
    this.questEvent('sonic')
    return true
  }
  private updateSonic(dt: number) {
    this.sonicCd = Math.max(0, this.sonicCd - dt)
    if (this.sonicT > 0) {
      this.sonicT = Math.max(0, this.sonicT - dt)
      // İtki: sınırın üstünde kalmak için ileri doğru destek.
      shipForward(this.quat, vH)
      this.vel.addScaledVector(vH, 40 * dt)
      if (this.layer !== 'ship') this.sonicT = 0
    }
    const fx = this.sonicFx
    if (!fx) return
    fx.age += dt
    const on = this.sonicT > 0 && this.layer === 'ship'
    shipForward(this.quat, vH)
    // Buhar konisi: geminin çevresinde, burnun hemen arkasında; ilk 0,8 sn parlar, sonra söner.
    const coneK = clamp(1 - fx.age / 0.9, 0, 1)
    fx.cone.visible = coneK > 0.01 && on
    if (fx.cone.visible) {
      fx.cone.position.copy(this.pos).addScaledVector(vH, -2.4 - (1 - coneK) * 3)
      quatFromForward(qA, vH)
      fx.cone.quaternion.copy(qA)
      fx.cone.scale.setScalar(0.8 + (1 - coneK) * 0.9)
      ;((fx.cone.children[0] as Mesh).material as MeshBasicMaterial).opacity = 0.5 * coneK * (0.8 + Math.random() * 0.2)
    }
    // Şok halkası: geminin geçtiği yerde genişler.
    const ringK = clamp(fx.age / 0.75, 0, 1)
    // Uzayda şok dalgası olmaz: geniş halka yalnız motor ateşlemesinin ışık dalgası (soluk, kısa).
    fx.ring.visible = ringK < 1 && fx.age < 0.8
    if (fx.ring.visible) {
      if (fx.age <= dt * 1.5) {
        fx.ring.position.copy(this.pos).addScaledVector(vH, -2.4)
        quatFromForward(qA, vH)
        fx.ring.quaternion.copy(qA)
      }
      fx.ring.scale.setScalar(2 + ringK * 26)
      ;(fx.ring.material as MeshBasicMaterial).opacity = 0.35 * (1 - ringK)
    }
    // Hız çizgileri: atılım boyunca geminin çevresinde geriye akar.
    const k = on ? Math.min(1, this.sonicT / 0.8, (Game.SONIC_TIME - this.sonicT) / 0.2 + 0.2) : 0
    fx.lines.visible = k > 0.02
    if (fx.lines.visible) {
      fx.lines.position.copy(this.pos)
      quatFromForward(qA, vH)
      fx.lines.quaternion.copy(qA)
      fx.lines.position.addScaledVector(vH, -(((fx.age * 60) % 20) - 10))
      ;(fx.lines.material as LineBasicMaterial).opacity = 0.55 * k
    }
  }
  private dodge() {
    this.dodgeCd = 2.6
    this.dodgeT = 0.45
    const side = this.input.down('KeyA') ? -1 : this.input.down('KeyD') ? 1 : Math.random() < 0.5 ? -1 : 1
    this.dodgeDir = -side
    shipRight(this.quat, vH)
    this.vel.addScaledVector(vH, side * 46)
    this.fx.puff(this.pos, 0x9adfff, 4, 1.2, 0.5, undefined, true)
    this.audio.sweep(300, 900, 0.25, 'sine', 0.05)
  }

  /** F: hedefe kilitlen / kilidi bırak. Seri silahlar (lazer, saçma, şimşek) kilitli hedefe kendiliğinden
   *  nişan alır; ağır silahları (roket, plazma) sen tutturursun. */
  lockOn = false
  private thornT = 0
  toggleLock() {
    if (this.lockOn) {
      this.lockOn = false
      this.toast('Kilit bırakıldı.')
      this.audio.ui()
      return
    }
    shipForward(this.quat, vH)
    let best: Enemy | null = null
    let ba = Infinity
    for (const e of this.enemies) {
      if (!e.alive) continue
      vI.subVectors(e.pos, this.pos)
      const d = vI.length()
      if (d > 280) continue
      const a = vI.multiplyScalar(1 / d).angleTo(vH) + d / 900
      if (a < ba) {
        ba = a
        best = e
      }
    }
    if (!best) return
    this.pickedTarget = best
    this.lockOn = true
    this.audio.sweep(500, 1300, 0.12, 'square', 0.04)
    this.toast(
      this.weapon === 'rocket'
        ? `Kilitlendi: roketlerin bu gemiyi kovalar (menzil ${Math.round(this.rocketRange)}). Burnunu kabaca ona çevirmen yeter. (F: bırak, Tab: sıradaki)`
        : 'Kilitlendi: burnunu kabaca hedefe çevir, atışların onun gideceği yere gider. (F: bırak, Tab: sıradaki)',
    )
  }

  private shotAssist(fwd: Vector3): Vector3 | null {
    if (!this.fighting()) return this.groundAssist(fwd)
    const rapid = this.weapon === 'laser' || this.weapon === 'spread' || this.weapon === 'chain'
    if (this.lockOn && !this.pickedTarget?.alive) this.lockOn = false
    // Nişan yardımı yalnız kolay modda geniş; normalde atış nişangâhın baktığı yere gider (yalnız ~2° düzeltme).
    const easy = this.save.settings.easy
    if (this.lockOn && this.pickedTarget) {
      const t = this.pickedTarget
      vH.subVectors(t.pos, this.pos)
      const d = vH.length()
      // Kilit (F): hedef önündeki koninin içindeyse atış onun gideceği yere (öne alarak) yönelir.
      // Normal modda koni seri silahta ~14°, ağır silahta ~9°; kolay modda ~70°. Küçük bir saçılma kalır.
      const cone = easy ? 1.2 : rapid ? 0.25 : 0.16
      if (d < 300 && vH.normalize().angleTo(fwd) < cone) {
        const base = this.weapon === 'rocket' ? 150 : this.weapon === 'plasma' ? 200 : this.weapon === 'spread' ? 230 : 340
        const speed = base + Math.max(0, this.vel.dot(fwd))
        vI.copy(t.pos).addScaledVector(t.vel, d / speed).addScaledVector(this.vel, -d / speed).sub(this.pos).normalize()
        const jit = rapid ? 0.028 : 0.01
        vI.x += (Math.random() - 0.5) * jit
        vI.y += (Math.random() - 0.5) * jit
        vI.z += (Math.random() - 0.5) * jit
        return vI.normalize()
      }
    }
    let best: Enemy | null = null
    // Ağır silahlarda yardım dar: sen tutturursun.
    let bestA = easy ? (rapid ? 0.26 : 0.1) : rapid ? 0.035 : 0.02
    const p = this.pickedTarget
    if (p?.alive) {
      vH.subVectors(p.pos, this.pos)
      if (vH.length() < 260 && vH.normalize().angleTo(fwd) < (easy ? (rapid ? 0.42 : 0.14) : rapid ? 0.05 : 0.025)) {
        best = p
        bestA = -1
      }
    }
    for (const e of this.enemies) {
      if (!e.alive || bestA < 0) continue
      vH.subVectors(e.pos, this.pos)
      const d = vH.length()
      if (d > 220 || d < 1) continue
      const a = vH.multiplyScalar(1 / d).angleTo(fwd)
      if (a < bestA) {
        bestA = a
        best = e
      }
    }
    if (!best) return null
    const d = best.pos.distanceTo(this.pos)
    const speed = this.weapon === 'rocket' ? 150 : this.weapon === 'plasma' ? 200 : this.weapon === 'spread' ? 230 : 340
    vI.copy(best.pos).addScaledVector(best.vel, d / speed).sub(this.pos).normalize()
    if (!easy) {
      // Normal mod: atış nişangâhtan en çok ~2,5° sapar (öne alma dahil); gerisi senin nişanın.
      const lim = 0.044
      const ang = vI.angleTo(fwd)
      if (ang > lim) {
        vH.copy(vI).addScaledVector(fwd, -vI.dot(fwd))
        if (vH.lengthSq() < 1e-9) return null
        vH.normalize()
        vI.copy(fwd).multiplyScalar(Math.cos(lim)).addScaledVector(vH, Math.sin(lim)).normalize()
      }
    }
    return vI
  }

  /** Gemiden yere ateş: bakış yönüne yakın (seri silahta ~8°, ağırda ~3°) yerli ya da düşman askerine hafif nişan. */
  private groundAssist(fwd: Vector3): Vector3 | null {
    if (this.layer !== 'ship' || !this.focusPlanet) return null
    const rapid = this.weapon === 'laser' || this.weapon === 'spread' || this.weapon === 'chain'
    let bestA = this.save.settings.easy ? (rapid ? 0.14 : 0.05) : rapid ? 0.04 : 0.02
    let best: Vector3 | null = null
    const consider = (at: Vector3) => {
      vH.subVectors(at, this.pos)
      const d = vH.length()
      if (d > 260 || d < 1) return
      const a = vH.normalize().angleTo(fwd)
      if (a < bestA) {
        bestA = a
        best = (best ?? new Vector3()).copy(vH)
      }
    }
    for (const l of this.locals) if (l.alive && !l.friendly) consider(vO6.copy(l.root.position).addScaledVector(l.home, 1))
    for (const u of this.units) if (u.alive && this.hostileToPlayer(u.faction)) consider(vO6.copy(u.root.position).addScaledVector(u.dir, 1))
    return best
  }

  private firePrimary() {
    this.muzzleSide *= -1
    shipForward(this.quat, vA)
    shipRight(this.quat, vB)
    shipUp(this.quat, vC)
    vD.copy(this.pos).addScaledVector(vA, 1.2).addScaledVector(vB, this.muzzleSide * 0.32)
    const ck = this.visual.cockpit
    if (ck.visible) {
      // Kokpitte mermi o yandaki toptan çıkar; namlu parlar, top geri teper.
      const guns = ck.userData.guns as Group[] | undefined
      const gi = this.muzzleSide < 0 ? 0 : 1
      if (guns?.[gi]) {
        guns[gi].updateWorldMatrix(true, false)
        vD.set(0, 0, -0.62).applyMatrix4(guns[gi].matrixWorld)
        this.ckFire[gi] = 1
      }
      this.trauma = Math.min(0.35, this.trauma + 0.04)
    }
    // Nişan yardımı: bakış yönüne ~9° içindeki en yakın düşmana, hareketini önceden hesaplayarak yönel.
    const aim = this.shotAssist(vA)
    if (aim) vA.copy(aim)
    const mul =
      this.weaponMul *
      1.45 *
      (this.originId === 'gliese' && this.weapon === 'plasma' ? 1.35 : 1) *
      (this.originId === 'kepler452' && this.weapon === 'chain' ? 1.2 : 1) *
      (this.powerT > 0 ? 1.28 : 1)
    const dx = vA.x
    const dy = vA.y
    const dz = vA.z
    if (this.weapon === 'spread') {
      this.fireCd = 0.36
      for (let i = 0; i < 5; i++) {
        vE.set(dx, dy, dz).applyAxisAngle(vC, (i - 2) * 0.1)
        this.spawnShot(true, vD, vE, 5 * mul, 'pellet', 1, this.vel)
      }
    } else if (this.weapon === 'rocket') {
      this.fireCd = 0.45
      this.spawnShot(true, vD, vA, 28 * mul, 'rocket', 1, this.vel)
    } else if (this.weapon === 'plasma') {
      this.fireCd = 0.34
      this.spawnShot(true, vD, vA, 22 * mul, 'plasma', 1, this.vel)
    } else if (this.weapon === 'chain') {
      this.fireCd = 0.42
      const hops = this.originId === 'kepler452' ? 3 : 2
      // Zincir: kolay modda yakındaki ilk düşmana sıçrar; normalde nişangâhın ~10° içindekine.
      const target = this.fighting() ? this.enemies.find((e) => e.alive && e.pos.distanceTo(this.pos) < 130 && (this.save.settings.easy || vH.subVectors(e.pos, this.pos).normalize().angleTo(vA) < 0.18)) : undefined
      if (target) {
        vE.subVectors(target.pos, vD).normalize()
        this.zap(vD, target.pos, 0xd8f0ff)
      } else vE.set(dx, dy, dz)
      this.spawnShot(true, vD, vE, 16 * mul, 'chain', hops, this.vel)
    } else {
      this.fireCd = 0.11
      this.spawnShot(true, vD, vA, 9 * mul, 'laser', 1, this.vel)
    }
    // Atış hissi: silaha özel ses, namlu ateşi, geri tepme, kamera vuruşu ve iz.
    const w = this.weapon
    const kind = w === 'spread' ? 'spread' : w === 'rocket' ? 'rocket' : w === 'plasma' ? 'plasma' : w === 'chain' ? 'chain' : 'laser'
    this.audio.weaponShot(kind)
    if (kind === 'laser') this.audio.shipShot()
    const flashCol = kind === 'rocket' ? 0xffa040 : kind === 'plasma' ? 0x9affd0 : kind === 'chain' ? 0xc8e8ff : kind === 'spread' ? 0xffd890 : 0xfff0c0
    this.fx.flash(vD, flashCol, kind === 'laser' ? 1.3 : kind === 'chain' ? 2 : 3.2, kind === 'laser' ? 0.05 : 0.1)
    const kick = kind === 'laser' ? 0.09 : kind === 'chain' ? 0.18 : kind === 'plasma' ? 0.32 : kind === 'spread' ? 0.42 : 0.5
    this.recoil = Math.min(0.9, this.recoil + kick)
    this.trauma = Math.min(0.5, this.trauma + kick * 0.18)
    if (kind === 'laser') {
      // Taramalı iz: namludan ileri uzanan kısa parlak çizgi.
      vE.copy(vD).addScaledVector(vA, 34)
      this.tracers.fire(vD, vE, 0xffe6b0, 0.09, 0.05)
    } else if (kind === 'spread') this.fx.puff(vD, 0xb0a898, 4, 0.9, 0.35)
    else if (kind === 'rocket') {
      this.fx.puff(vD, 0x9a948c, 6, 1.4, 0.8)
      this.fx.flash(vD, 0xff7a30, 4, 0.16)
    }
    this.muzzleT = kind === 'laser' ? 0.045 : 0.09
    this.visual.muzzle.position.set(this.muzzleSide * 0.32, 0, -2.35)
  }
  recoil = 0

  private pollGear() {
    const controlsOpen = !this.dom.controls.classList.contains('hidden')
    const landEdge = this.input.pressed('KeyL') || (this.input.touchLand && !this.landWas)
    const weaponEdge = this.input.pressed('KeyX') || (this.input.touchWeapon && !this.weaponWas)
    this.landWas = this.input.touchLand
    this.weaponWas = this.input.touchWeapon
    if (!controlsOpen && landEdge && this.mode === 'map') {
      const shift = this.input.down('ShiftLeft') || this.input.down('ShiftRight')
      if (shift && this.layer === 'ship') this.land(true)
      else if (shift && this.layer === 'foot') this.openBoarding()
      else this.toggleSurface()
    }
    if (!controlsOpen && weaponEdge && this.layer === 'ship' && (this.mode === 'map' || this.mode === 'combat')) this.cycleWeapon()
    // Gemide 1/2/3: silah seç (sahip olunan silahların sırası).
    if (!controlsOpen && this.layer === 'ship' && (this.mode === 'map' || this.mode === 'combat') && !this.orderOpen) {
      const ids = this.shipWeapons()
      for (let i = 0; i < 3; i++) if (this.input.pressed(`Digit${i + 1}`) && ids[i]) this.pickWeapon(ids[i])
    }
  }

  private shipWeapons() {
    return (this.owned.length ? this.owned : starterWeapons(this.originId)).slice(0, 3)
  }

  private pickWeapon(id: WeaponId) {
    if (this.weapon === id) return
    this.weapon = id
    const info = WEAPONS.find((item) => item.id === id)
    this.toast(info ? `${info.name}. ${info.blurb}` : 'Silah')
    this.audio.ui()
    this.cmdKey = ''
    this.mirrorRun()
  }

  private cycleWeapon() {
    const ids = this.owned.length ? this.owned : starterWeapons(this.originId)
    const next = ids[(Math.max(0, ids.indexOf(this.weapon)) + 1) % ids.length]
    this.weapon = next
    const info = WEAPONS.find((item) => item.id === next)
    this.toast(info ? `${info.name}. ${info.blurb}` : 'Silah')
    this.mirrorRun()
  }

  private ensureBeacon() {
    if (this.visual.root.getObjectByName('beacon')) return
    const mat = new SpriteMaterial({
      map: glowTexture(),
      color: 0xfff1d6,
      transparent: true,
      blending: AdditiveBlending,
      depthWrite: false,
      opacity: 0.92,
    })
    mat.toneMapped = false
    const beacon = new Sprite(mat)
    beacon.name = 'beacon'
    beacon.scale.set(1.7, 1.7, 1)
    this.visual.root.add(beacon)
  }

  private layoutPlanets(uni: { planets: PlanetDef[] }) {
    this.fires = []
    this.endGroundWar()
    this.clearLocals()
    this.clearGround()
    for (const c of Object.values(this.colonies)) this.detachColony(c)
    for (const poi of this.pois) {
      poi.removeFromParent()
      this.disposeMats(poi)
    }
    this.pois = []
    for (const village of this.villages) {
      village.removeFromParent()
      this.disposeMats(village)
    }
    this.villages = []
    while (this.planetMeshes.length < uni.planets.length) {
      const mesh = buildPlanet('small')
      this.mapRoot.add(mesh)
      this.planetMeshes.push(mesh)
    }
    for (const mesh of this.planetMeshes) mesh.visible = false
    this.planets = uni.planets.map((def, i) => {
      const mesh = this.planetMeshes[i]
      mesh.visible = true
      mesh.position.set(def.x, def.y, def.z)
      mesh.rotation.set(0, 0, 0)
      mesh.scale.setScalar(def.radius)
      paintPlanet(mesh, def.kind, def.color, Boolean(def.rings), Boolean(def.heat))
      // Yıldız: çok parlak, uzaktan seçilen ışık halesi (iki katman: geniş hale + sıcak çekirdek).
      {
        let glow = mesh.getObjectByName('starGlow') as Sprite | undefined
        if (def.heat && !glow) {
          const mk = (scale: number, opacity: number) => {
            const m = new SpriteMaterial({ map: glowTexture(), color: 0xffffff, transparent: true, blending: AdditiveBlending, depthWrite: false, opacity, fog: false })
            m.toneMapped = false
            const sp = new Sprite(m)
            sp.scale.set(scale, scale, 1)
            return sp
          }
          glow = mk(7.5, 0.85)
          glow.name = 'starGlow'
          glow.add(mk(0.45, 1))
          mesh.add(glow)
        }
        if (glow) {
          glow.visible = Boolean(def.heat)
          ;(glow.material as SpriteMaterial).color.set(def.color)
          const core = glow.children[0] as Sprite | undefined
          if (core) (core.material as SpriteMaterial).color.set(0xfff6e0)
        }
      }
      if (def.landable !== false || def.heat || def.radius > 50) {
        const sphere = mesh.children[0] as Mesh
        sphere.geometry.dispose()
        const fine = def.radius > 200 ? 64 : def.radius > 70 ? 40 : 24
        sphere.geometry = new SphereGeometry(1, fine, Math.round(fine * 0.62))
      }
      if (def.landable !== false) this.scatterPois(def, mesh)
      // Her yabani gezegende yerli kampı: yörüngeden görünür, gemiden vurulabilir.
      const village = def.village || (def.landable !== false && !def.heat && !def.home) ? this.buildVillage(def, mesh) : null
      const flat = Math.hypot(def.x, def.z)
      // İhtişamlı yüzey: prosedürel malzeme, atmosfer, bulut, halka ve büyük yapılar.
      const look = planetLook(def, this.universeId)
      const seed = (i + 1) * 13 + this.universeId.length * 7
      for (const name of ['features', 'deposits']) {
        const old = mesh.getObjectByName(name)
        if (old) {
          old.removeFromParent()
          this.disposeMats(old as THREEGroup)
        }
      }
      dressPlanet(mesh, mesh.children[0] as Mesh, look, seed)
      const features = scatterFeatures(mesh, def, look, seed)
      const deposits = scatterDeposits(mesh, def, look, seed, this.mined)
      return { def, pos: mesh.position, mesh, village, anchor: new Vector3(def.x, def.y, def.z), rate: 0.32 / Math.max(48, flat), spin: this.clockT * this.spinRateOf(def.radius), spinRate: this.spinRateOf(def.radius), features, look, deposits }
    })
    this.footPlanet = null
    if (this.layer === 'foot') this.layer = 'ship'
    this.seedBotColonies()
    this.attachColonies()
  }

  private scatterPois(def: PlanetDef, mesh: Group) {
    const kinds = ['hut', 'plant', 'rock'] as const
    for (let i = 0; i < 8; i++) {
      const y = 1 - ((i + 0.5) / 8) * 2
      const ring = Math.sqrt(Math.max(0, 1 - y * y))
      const phi = i * Math.PI * (3 - Math.sqrt(5))
      const up = new Vector3(Math.cos(phi) * ring, y, Math.sin(phi) * ring).normalize()
      const poi = buildPoi(kinds[i % 3], def.color)
      const tangent = new Vector3(0, 1, 0).cross(up)
      if (tangent.lengthSq() < 1e-6) tangent.set(1, 0, 0)
      tangent.normalize()
      const bit = new Vector3().crossVectors(tangent, up).normalize()
      poi.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(tangent, up, bit))
      const lift = kinds[i % 3] === 'hut' ? 0.2 : 0
      poi.position.copy(up).multiplyScalar(1 + lift / def.radius)
      poi.scale.setScalar(Math.max(1, def.radius / 30) / def.radius)
      mesh.add(poi)
      this.pois.push(poi)
    }
  }

  /** Bütün gezegenlerin yerlilerini kaldırır (yeni evren ya da yeni oyun). */
  private clearLocals() {
    this.clearStones()
    for (const pop of this.pops.values()) {
      for (const local of pop) {
        this.mapRoot.remove(local.root)
        this.disposeMats(local.root)
      }
    }
    this.pops.clear()
    this.focusPlanet = null
    this.locals = []
  }

  /* ---------- Kalıcı yerliler ----------
     Her gezegenin yerlileri (Garibanlar, Ağalar, öteki yerliler) gezegene sabit konumlarda yaşar: kamplarının
     çevresinde dolaşırlar; inmen ya da gemiyle geçmen konumlarını değiştirmez. Yalnız yakındaki (odak) gezegen
     canlandırılır ve çizilir; ötekiler oldukları yerde bekler. Seni görünce gemideysen altına koşarlar, Ağa taş atar. */
  pops = new Map<string, Local[]>()
  focusPlanet: Planet | null = null
  private dropPop(id: string) {
    const pop = this.pops.get(id)
    if (!pop) return
    for (const local of pop) {
      this.mapRoot.remove(local.root)
      this.disposeMats(local.root)
    }
    this.pops.delete(id)
    if (this.focusPlanet?.def.id === id) this.locals = []
  }
  private setFocus(planet: Planet | null) {
    if (planet && (this.cleared.has(planet.def.id) || this.colonyHere(planet)) && this.pops.has(planet.def.id)) {
      // Üs kurulan ya da temizlenen gezegende yerli kalmaz.
      if (this.pops.get(planet.def.id)?.every((l) => !l.alive) || this.colonyHere(planet)) this.dropPop(planet.def.id)
    }
    if (planet === this.focusPlanet) return
    for (const l of this.locals) l.root.visible = false
    this.focusPlanet = planet
    this.locals = planet ? this.ensurePop(planet) : []
    for (const l of this.locals) l.root.visible = l.alive
  }
  /** Gemideyken odak: alçağında olduğun (600 birim) en yakın inilebilir gezegen. */
  private pickFocus() {
    if (this.layer === 'foot') return this.footPlanet
    let best: Planet | null = null
    let alt = 600
    for (const p of this.planets) {
      if (p.def.landable === false || p.def.heat) continue
      const a = this.pos.distanceTo(p.pos) - p.def.radius
      if (a < alt) {
        alt = a
        best = p
      }
    }
    return best
  }
  /** Gezegenin kampı (gezegene sabit): ilk kulübe ya da gezegen kimliğinden türetilen bir yer. */
  private campOf(planet: Planet, out: Vector3) {
    const huts = (planet.village?.userData.huts as Vector3[] | undefined) ?? []
    if (huts.length) return out.copy(huts[Math.abs(hashSeed(planet.def.id)) % huts.length]).normalize()
    const rnd = makeRng(hashSeed(`camp:${planet.def.id}`))
    out.set(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5)
    if (out.lengthSq() < 1e-4) out.set(0, 1, 0)
    return out.normalize()
  }
  private ensurePop(planet: Planet): Local[] {
    const have = this.pops.get(planet.def.id)
    if (have) return have
    const pop: Local[] = []
    this.pops.set(planet.def.id, pop)
    if (this.cleared.has(planet.def.id) || this.colonyHere(planet) || planet.def.landable === false || planet.def.heat) return pop
    const look = nativeLook(planet.def)
    const friendly = look.id === originLook(this.originId).id
    // Kalan yerli sayısı kalıcıdır: inip kalkınca yenilenmez.
    const count = friendly ? 4 : this.nativesLeftOf(planet)
    if (count <= 0) {
      this.cleared.add(planet.def.id)
      return pop
    }
    const camp = this.campOf(planet, new Vector3())
    const campW = this.worldDir(camp, planet, new Vector3())
    // Gariban gezegenlerinde Ağa (reis) da vardır; ilk yerli odur.
    const agas = (look.id === 'gariban' || look.id === 'anahtar') && !friendly ? this.agaLeftOf(planet.def.id) : 0
    const R = planet.def.radius
    for (let i = 0; i < count; i++) {
      const boss = i < agas
      const rig = buildCreature(boss ? (look.id === 'anahtar' ? KEY_BOSS_LOOK : GARIBAN_BOSS_LOOK) : look)
      const base = rig.root.scale.x * (boss ? 1.25 : 0.94 + (i % 3) * 0.06)
      rig.root.scale.setScalar(base)
      const axis = new Vector3(1, 0, 0).cross(campW)
      if (axis.lengthSq() < 1e-4) axis.set(0, 0, 1)
      axis.normalize()
      const ring = 3 + (i % 5) * 2.2 + Math.floor(i / 5) * 3.5
      const home = campW.clone().applyAxisAngle(axis, ring / R).applyAxisAngle(campW, i * 1.3).normalize()
      rig.root.position.copy(planet.pos).addScaledVector(home, R + 1.05)
      rig.root.visible = false
      this.mapRoot.add(rig.root)
      pop.push({ alive: true, root: rig.root, rig, home, axis, phase: i * 0.7, hull: boss ? AGA_HULL : 16, cool: 0.8, attack: 0, friendly, boss, stoneT: boss ? 1.2 + i * 1.1 : undefined, ldir: this.toLocal(home, planet, new Vector3()), camp: camp.clone(), goal: null, base })
    }
    return pop
  }

  /** Gezegenin inilebilir menzili. Gemi yüzeye `yarıçap + 2,5`'ten yakına giremez; o yüzden alt sınır yok. */
  private landReach(planet: Planet) {
    return Math.max(40, planet.def.radius * 0.35)
  }

  private cardT = 0

  /** Gezegen bilgi kartı: gemideyken bir gezegene yaklaşınca yataklar, yerliler ve düşman savunması. */
  private paintPlanetCard(dt: number) {
    this.cardT -= dt
    if (this.cardT > 0) return
    this.cardT = 0.5
    const el = document.getElementById('planet-card')
    if (!el) return
    let planet: Planet | null = null
    if (this.mode === 'map' && this.layer === 'ship') {
      let best = Infinity
      for (const p of this.planets) {
        if (p.def.landable === false || p.def.heat) continue
        const alt = this.pos.distanceTo(p.pos) - p.def.radius
        if (alt < Math.max(260, p.def.radius * 1.2) && alt < best) {
          best = alt
          planet = p
        }
      }
    }
    el.classList.toggle('hidden', !planet)
    if (!planet) {

      return
    }
    const ore = planet.deposits.filter((d) => d.left > 0 && d.kind === 'ore').length
    const cry = planet.deposits.filter((d) => d.left > 0 && d.kind === 'crystal').length
    const c = this.colonies[planet.def.id]
    const kind = planet.def.kind === 'small' ? 'hafif' : planet.def.kind === 'large' ? 'ağır' : 'orta'
    const rows = [`<b>${planet.def.name}</b> <span class="pc-sub">${kind} yerçekimi</span>`, `⛏ ${ore} maden yatağı · ◆ ${cry} kristal yatağı`]
    if (c && c.universe === this.universeId) {
      const aa = c.turrets.filter((t) => t.alive && t.kind === 'hava').length
      const ground = c.turrets.filter((t) => t.alive && t.kind !== 'hava').length
      if (this.mine(c)) {
        const plan = this.colonyPlan(c)
        rows.push(`<span class="pc-good">${c.kind === 'main' ? 'Ana üssün' : 'Kolonin'} · sv ${c.level}</span>`, `⚔ ${plan.soldiers} asker · ⛏ ${plan.workers} işçi · ◈ ${ground} kara · ✈ ${aa} hava`)
        rows.push('<span class="pc-sub">Shift+L: üssün yanına in</span>')
      } else {
        const pop = Math.floor(Math.min(c.pop, this.capOf(c)))
        rows.push(`<span class="pc-bad">${factionName(c.owner)} üssü · sv ${c.level}</span>`, `Savunma: ~${pop} asker · ◈ ${ground} kara · ✈ ${aa} hava taret`)
        rows.push(aa ? '<span class="pc-bad">Hava savunması var: inmeden önce yörüngeden vur.</span>' : '<span class="pc-sub">Hava savunması yok: ekibinle inebilirsin.</span>')
      }
    } else if (!planet.def.home) {
      const n = this.cleared.has(planet.def.id) ? 0 : this.nativesLeftOf(planet)
      rows.push(n > 0 ? `<span class="pc-bad">Yerliler: ${n}</span> · yen, sonra B ile karakol kur` : '<span class="pc-good">Boş: karakol kurulabilir</span>')
    }
    const lost = this.stranded.filter((x) => x.planetId === planet?.def.id && x.universe === this.universeId).reduce((a, x) => a + x.crew.length, 0)
    if (lost) rows.push(`<span class="pc-bad">⚑ ${lost} mahsur ekip üyesi: in ve kurtar</span>`)
    el.innerHTML = rows.join('<br>')
  }

  private nearestLandable() {
    let best: Planet | null = null
    let bestAlt = Infinity
    for (const planet of this.planets) {
      if (planet.def.landable === false || planet.def.heat) continue
      const alt = this.pos.distanceTo(planet.pos) - planet.def.radius
      if (alt < this.landReach(planet) && alt < bestAlt) {
        best = planet
        bestAlt = alt
      }
    }
    return best
  }

  /** İniş olmadığında neden olmadığını söyler: yıldız mı, yoksa ne kadar uzak. */
  private landMiss() {
    let near: Planet | null = null
    let nearAlt = Infinity
    for (const planet of this.planets) {
      const alt = this.pos.distanceTo(planet.pos) - planet.def.radius
      if (alt < nearAlt) {
        near = planet
        nearAlt = alt
      }
    }
    if (!near) return 'İnecek kadar yakın gezegen yok.'
    if (near.def.heat || near.def.landable === false) return `${near.def.name} bir yıldız; inilmez.`
    const left = nearAlt - this.landReach(near)
    if (left < 2000) return `${near.def.name} yüzeyine ${fmt(Math.ceil(left))} birim daha yaklaş.`
    return 'İnecek kadar yakın gezegen yok.'
  }

  /** Açık uzayda gemi daha hızlı seyreder; savaşta ve gövdelerin yakınında eski sınır geçerli. */
  /** Sistemin kenarı: dışa doğru hız sönümlenir, gemi yavaşça merkeze döner. Eskiden yay gibi geri çekiyordu;
   * burun dışarı bakarken gemi geri geri uçuyor, oyuncu ileri bastıkça sınırda takılıp kalıyordu. */
  private edgeReturn(dt: number) {
    const r = this.pos.length()
    vA.copy(this.pos).multiplyScalar(-1 / r) // merkeze doğru
    const outward = -this.vel.dot(vA)
    if (outward > 0) this.vel.addScaledVector(vA, outward * (1 - Math.exp(-3 * dt)))
    this.vel.addScaledVector(vA, 24 * dt)
    quatFromForward(qB, vA)
    this.quat.slerp(qB, 1 - Math.exp(-1.4 * dt))
    const hard = this.mapLimit + 400
    if (r > hard) this.pos.multiplyScalar(hard / r)
    if (this.edgeToastCd <= 0) {
      this.edgeToastCd = 8
      this.toast('Sistemin kenarı. Gemi merkeze dönüyor — kapılar haritada (sağ alt).')
    }
  }

  /** Irkın açık uzay seyir hızı (motor geliştirmesiyle biraz artar). */
  private openCap() {
    return cruiseSpeed(this.originId) * (1 + 0.05 * (this.up.engine - 1))
  }

  /** Açık uzayda ırkın seyir hızına çıkılır; savaşta ve gövdelerin yakınında daha düşük sınır geçerli. */
  private speedCap() {
    const open = this.openCap()
    const near = Math.min(CRUISE_CAP, open * 0.85)
    if (this.fighting() || this.layer !== 'ship') return near * (this.sonicT > 0 ? 1.1 : 1)
    let clear = Infinity
    for (const planet of this.planets) clear = Math.min(clear, this.pos.distanceTo(planet.pos) - planet.def.radius * (planet.def.rings ? 1.7 : 1))
    for (const hole of this.holes) clear = Math.min(clear, this.pos.distanceTo(hole.pos) - (hole.kind === 'hole' ? Math.min(hole.rs * 6, hole.rs + 260) : 60))
    const k = clamp((clear - 260) / 700, 0, 1)
    return lerp(near, open, k) * (this.sonicT > 0 ? 1.1 : 1)
  }


  private toggleSurface() {
    if (this.layer === 'foot') {
      // Ekibin ya da üssünde asker varsa önce kimlerin bineceği, kimlerin kalacağı sorulur.
      if (!this.boardingAsk()) this.board()
    } else this.land()
  }

  /** Binişte sorulacak bir şey var mı: ekip ya da kendi üssünde ekibe alınabilecek asker. */
  private boardingAsk() {
    if (!this.footPlanet || this.pos.distanceTo(this.parkedShip) > 18) return false
    const squad = this.units.some((u) => u.alive && u.squad)
    const c = this.colonyHere(this.footPlanet)
    const garrison = Boolean(c && this.mine(c) && this.garrisonUnits(c).length)
    if (!squad && !garrison) return false
    return this.openBoarding()
  }

  /** Üssün ekibe alınabilecek askerleri (işçiler hariç): yerde duranlar. */
  private garrisonUnits(c: Colony) {
    return this.units.filter((u) => u.alive && !u.squad && !u.invader && u.colonyId === c.planetId && u.faction === c.owner && (u.kind === 'settler' || isHero(u.kind) || u.kind === 'commander'))
  }

  /** Bu gezegene inişte yanındaki ekip sayısı (biniş panelinde gösterilir). */
  landedCrew = 0

  /** Üssü terk et: herkes (sığdığı kadar) gemiye biner, sığmayanlar gezegende bekler; üs kalkar, gezegen boşalır. */
  abandonColony() {
    const planet = this.footPlanet
    const c = planet ? this.colonyHere(planet) : null
    if (!planet || !c || !this.mine(c)) return false
    if (planet.def.id === this.homePlanetId()) {
      this.toast('Ev üssün terk edilemez.')
      return false
    }
    if (this.pos.distanceTo(this.parkedShip) > 18) {
      this.toast('Gemi uzakta. Önce gemine yürü, sonra üssü terk et.')
      return false
    }
    const garrison = this.garrisonUnits(c)
    for (const u of garrison) u.squad = true
    const everyone = this.bestCrew(this.units.filter((u) => u.alive && u.squad))
    this.boardPick = new Set(everyone.slice(0, this.crewCap()))
    // Yerde görünmeyen (henüz doğmamış) üs halkı da gelir.
    const unseen = Math.max(0, Math.floor(c.pop) - garrison.length)
    const hullOf = garrison.find((u) => u.kind === 'settler')?.hullMax ?? 30
    const name = planet.def.name
    // Önce üs kalkar (binmeyenler üsse değil, gezegende bekleyen ekibe yazılır), sonra herkes biner.
    this.detachColony(c)
    delete this.colonies[c.planetId]
    if (!this.board()) return false
    const room = Math.max(0, this.crewCap() - this.squad.length)
    const come = Math.min(room, unseen)
    for (let i = 0; i < come; i++) this.squad.push({ kind: 'settler', hull: hullOf, hullMax: hullOf })
    const left = unseen - come
    if (left > 0) {
      const dir = this.toLocal(vO1.copy(this.parkedShip).sub(planet.pos).normalize(), planet, new Vector3())
      this.stranded.push({ planetId: planet.def.id, universe: this.universeId, dir, crew: Array.from({ length: left }, () => ({ kind: 'settler' as SettlerKind, hull: hullOf, hullMax: hullOf })) })
    }
    if (come) this.buildEscorts()
    this.feed('⚑', `${name} üssünü terk ettin; gezegen boşaldı.`, 'info')
    this.toast(`${name} terk edildi. ${this.squad.length} kişi gemide${left > 0 ? `, ${left} kişi yer yetmediği için gezegende bekliyor` : ''}.`)
    this.mirrorRun()
    return true
  }

  /** İnerken süren savaş askıya alınır: düşman gemileri yere inmez, yörüngede bekler; kalkınca yeniden saldırır. */
  private stashSkirmish(planet: Planet, up: Vector3): Pursuit | null {
    const left = this.enemies.filter((e) => e.alive)
    this.clearShots()
    if (!this.enemies.length) return null
    const small = left.length > 0 && left.every((e) => e.small)
    const threat = Math.max(0, ...left.map((e) => e.threat))
    const fac = this.combatFaction
    const crewKnown = this.combatCrew
    this.clearCombat()
    this.skirmish = false
    if (!left.length) return null
    // Gerçek bir ırk filosu (eğitim/izci/Gariban değil) peşindeyse yörüngede beklemez: bölünür, bir kısmı
    // havadan saldırır, kalanı iner ve mürettebatını indirir (bkz. followDown).
    if (fac && this.hostileToPlayer(fac) && !small && !this.garibanFight && !this.scoutFight && !left.some((e) => e.drone || e.human)) {
      const crew = crewKnown ?? left.reduce((n, e) => n + this.shipCrew(e.giant), 0)
      return { faction: fac, n: left.length, crew, threat }
    }
    const at = planet.pos.clone().addScaledVector(up, planet.def.radius + 160)
    const fleet = this.spawnFleet(left.length, threat, at, 'search')
    fleet.small = small
    fleet.lastKnown.copy(at)
    fleet.searchLeft = 45
    fleet.around = planet
    fleet.offset = at.clone().sub(planet.pos)
    fleet.stashed = true
    fleet.funded = true
    if (fac) fleet.faction = fac
    if (crewKnown != null) fleet.crew = crewKnown
    // Yarıda kalan çatışma sürer: yeniden diyalog açılmaz.
    fleet.talked = true
    if (small) this.homePatrols++
    return null
  }

  /* ---------- Peşindeki filo yere kadar izler ----------
     İndiğinde seni kovalayan düşman gemileri ikiye bölünür: yarısı (yukarı yuvarlanır) yanına iner ve içindeki
     bütün mürettebatı indirir (2 gemi → 1 iner, 3 gemi → 2 iner 1 havada), kalanlar tepende dönüp dalışla tarar.
     İnen askerler sana koşar, yakınsan yumruk atar. Kalkınca sağ kalanlar koşup gemilerine biner, gemi kalkar
     ve uzayda yeniden peşine düşer. Kimse yok olmaz: ölen ölür, kalan gemide geri gelir. */
  combatCrew: number | null = null
  parties: Party[] = []
  partySeq = 0
  lifts: { root: Group; planet: Planet; ldir: Vector3; t: number; then?: () => void }[] = []
  shipCrew(giant = false) {
    return giant ? 6 : 3
  }
  /** Yere inişte: savaş filosu + yakında seni avlayan filolar bölünür. */
  followDown(planet: Planet, fromFight: Pursuit | null) {
    const list: Pursuit[] = []
    if (fromFight) list.push(fromFight)
    for (const f of [...this.fleets]) {
      if (f.state !== 'hunt' || !f.faction || f.small || f.bomber || f.drone || f.gariban || f.scout || f.stashed) continue
      if (!this.hostileToPlayer(f.faction)) continue
      if (f.pos.distanceTo(planet.pos) > planet.def.radius + 520) continue
      if (f.sortie) this.releaseSortie(f)
      list.push({ faction: f.faction, n: f.count, crew: f.crew ?? f.count * this.shipCrew(), threat: f.threat })
      this.removeFleet(f)
    }
    if (!list.length) return
    const R = planet.def.radius
    const me = this.pos.clone().sub(planet.pos).normalize()
    for (const g of list) {
      const landers = g.n <= 1 ? 1 : Math.ceil(g.n / 2)
      const air = g.n - landers
      // Mürettebat gemilere paylaştırılır; inenler kendi paylarını indirir, havadakiler gemide kalır.
      const per = g.crew / g.n
      let landCrew = Math.round(per * landers)
      const airCrew = Math.max(0, g.crew - landCrew)
      for (let i = 0; i < landers; i++) {
        const crew = i === landers - 1 ? landCrew : Math.round(per)
        landCrew -= crew
        const root = this.raceShipVisual(g.faction).root
        root.scale.setScalar(1.8)
        this.mapRoot.add(root)
        const d = this.offsetDir(me, Math.random() * Math.PI * 2, 24 + Math.random() * 10 + i * 6, R, new Vector3())
        this.parties.push({ id: ++this.partySeq, planetId: planet.def.id, universe: this.universeId, faction: g.faction, root, ldir: this.toLocal(d, planet, new Vector3()), t: 0, phase: 'down', crew, live: crew, threat: g.threat })
      }
      if (air > 0) {
        const up = me
        const ships = this.strafe && this.strafe.planet === planet ? this.strafe.ships : []
        for (let i = 0; i < air; i++) {
          const root = this.raceShipVisual(g.faction).root
          root.scale.setScalar(1.6)
          root.position.copy(this.pos).addScaledVector(up, 140 + i * 12)
          this.mapRoot.add(root)
          ships.push({ root, ang: Math.random() * Math.PI * 2, dive: 0, fireT: 2.5 + i * 1.4, fired: 0 })
        }
        if (!this.strafe || this.strafe.planet !== planet) {
          this.clearStrafe()
          this.strafe = { ships, owner: g.faction, planet, pursuit: true, crew: airCrew }
        } else this.strafe.crew = (this.strafe.crew ?? 0) + airCrew
      }
      const total = Math.round(per * landers)
      this.toast(`${factionName(g.faction)} peşini bırakmadı: ${landers} gemi yanına iniyor (${total} asker)${air ? `, ${air} gemi havadan saldırıyor` : ''}!`)
      this.feed('⬇', `${factionName(g.faction)}: ${landers} gemi ${planet.def.name}'a indi${air ? `, ${air} gemi havada` : ''}`, 'bad')
    }
    this.audio.warning()
  }
  private updateParties(dt: number) {
    // Kalkıp giden gemiler: yükselir, sonra (varsa) filoya dönüşür.
    for (const l of [...this.lifts]) {
      l.t += dt
      const d = this.worldDir(l.ldir, l.planet, vO5)
      const h = 2 + l.t * l.t * 26
      l.root.position.copy(l.planet.pos).addScaledVector(d, l.planet.def.radius + h)
      l.root.up.copy(d)
      l.root.lookAt(vO4.copy(l.root.position).addScaledVector(d, 10))
      if (l.t > 3.2) {
        this.lifts.splice(this.lifts.indexOf(l), 1)
        l.root.removeFromParent()
        this.disposeMats(l.root)
        l.then?.()
      }
    }
    for (const p of [...this.parties]) {
      const planet = this.planets.find((q) => q.def.id === p.planetId)
      if (!planet || p.universe !== this.universeId) {
        this.dropParty(p)
        continue
      }
      const onFoot = this.layer === 'foot' && this.footPlanet === planet
      p.t += dt
      const d = this.worldDir(p.ldir, planet, vO5)
      const R = planet.def.radius
      if (p.phase === 'down') {
        const h = p.t < 3 ? 150 * (1 - p.t / 3) ** 2 + 1.6 : 1.6
        p.root.position.copy(planet.pos).addScaledVector(d, R + h)
        if (p.t >= 3) {
          p.phase = 'parked'
          if (onFoot) this.unloadParty(p, planet)
        }
      } else p.root.position.copy(planet.pos).addScaledVector(d, R + 1.6)
      vO6.set(1, 0, 0).cross(d)
      if (vO6.lengthSq() < 1e-4) vO6.set(0, 0, 1)
      p.root.up.copy(d)
      p.root.lookAt(vO4.copy(p.root.position).add(vO6))
      if (p.phase === 'parked' && onFoot) {
        p.live = this.units.filter((u) => u.alive && u.chaser === p.id).length
        // Hepsi öldüyse gemi boş kalır (içinde kimse yok); oradan ayrılınca kaybolur.
        if (!p.live && !p.empty) {
          p.empty = true
          this.toast(`${factionName(p.faction)} çıkarma ekibi temizlendi: gemileri boş kaldı.`)
        }
      }
      // Sen kalktıysan (ya da yerden düştüysen): sağ kalanlar gemiye biner, gemi kalkar ve peşine düşer.
      if (!onFoot && p.phase !== 'down') this.partyLift(p, planet)
      else if (!onFoot && p.phase === 'down' && p.t > 0.5) this.partyLift(p, planet)
    }
  }
  /** Gemi yere değince mürettebatı iner: gemideki kişi sayısı kadar (koşucu, tükürgen, iri karışık). */
  private unloadParty(p: Party, planet: Planet) {
    const R = planet.def.radius
    const d = this.worldDir(p.ldir, planet, new Vector3())
    const m = this.tierMul(p.faction)
    for (let i = 0; i < p.crew; i++) {
      const kind: InvaderKind = i % 4 === 3 ? 'brute' : i % 3 === 2 ? 'spitter' : 'runner'
      const at = this.offsetDir(d, (i / Math.max(1, p.crew)) * Math.PI * 2, 2 + Math.random() * 2, R, new Vector3())
      const u = this.makeUnit(kind, p.faction, true, null, planet, at)
      u.hullMax = Math.round(u.hullMax * m)
      u.hull = u.hullMax
      u.chaser = p.id
      u.hunter = true
      this.surfacePos(at, planet, 1.2, vO2)
      this.sparks.burst(vO2, u.spec.color, 6, 6, 1, at)
    }
    p.live = p.crew
    if (p.crew) this.toast(`${factionName(p.faction)} gemisi indi: ${p.crew} asker sana koşuyor!`)
  }
  /** Kalkışta (board öncesi çağrılır): yerdeki mürettebat sayılır, kaldırılır ve gemilerine biner. */
  private partiesBoard() {
    const planet = this.footPlanet
    if (!planet) return
    let back = 0
    for (const p of this.parties) {
      if (p.planetId !== planet.def.id) continue
      if (p.phase === 'parked') {
        p.live = this.units.filter((u) => u.alive && u.chaser === p.id).length
        back += p.live
      }
    }
    // Uzaktan gelen düşmüş yaralılar da kaybolmaz: düştükleri yere geri kaydedilir.
    for (const u of this.units) {
      if (!u.alive || !u.fallen) continue
      this.fallen.push({ planetId: planet.def.id, universe: this.universeId, dir: this.toLocal(u.dir, planet, new Vector3()), faction: u.faction, n: 1 })
    }
    if (back) this.toast(`Kalkıyorsun: ${back} düşman askeri gemilerine koşup biniyor — peşine düşecekler!`)
  }
  private partyLift(p: Party, planet: Planet) {
    this.parties.splice(this.parties.indexOf(p), 1)
    const live = p.phase === 'down' ? p.crew : p.live
    if (!live) {
      // Boş gemi: kimse kaldıramaz, gezegende kalır gibi görünür; biz sahneden kaldırırız.
      p.root.removeFromParent()
      this.disposeMats(p.root)
      return
    }
    const root = p.root
    const ldir = p.ldir.clone()
    const fac = p.faction
    const threat = p.threat
    this.lifts.push({
      root,
      planet,
      ldir,
      t: -1.2, // 1,2 sn biniş beklemesi
      then: () => {
        if (!this.hostileToPlayer(fac)) return
        const at = root.position.clone()
        const f = this.spawnFleet(1, threat, at, 'hunt')
        f.faction = fac
        f.talked = true
        f.crew = live
        f.funded = true
        f.lastKnown.copy(this.pos)
      },
    })
  }
  private dropParty(p: Party) {
    const i = this.parties.indexOf(p)
    if (i >= 0) this.parties.splice(i, 1)
    p.root.removeFromParent()
    this.disposeMats(p.root)
  }
  private clearParties() {
    for (const p of [...this.parties]) this.dropParty(p)
    for (const l of this.lifts) {
      l.root.removeFromParent()
      this.disposeMats(l.root)
    }
    this.lifts = []
  }

  /** Filoların kovaladığı nokta: yayayken yüzey değil, oyuncunun üstündeki yörünge. */
  private fleetAim() {
    if (this.layer === 'foot' && this.footPlanet) {
      const center = this.footPlanet.pos
      return this.fleetAimPos.copy(this.pos).sub(center).setLength(this.footPlanet.def.radius + 160).add(center)
    }
    return this.pos
  }

  /** İniş: geminin altındaki noktaya iner. Kendi üssüne ~150 birimden yakınsan ya da `toBase` (Shift+L)
   * ise üssün yanına iner; düşman üssünün dibine inmezsin (45 birim ötesi). */
  baseLandId: string | null = null
  private land(toBase = false) {
    if (this.cine) this.endCine()
    const planet = this.nearestLandable()
    if (planet && this.baseLandId === planet.def.id) {
      toBase = true
      this.baseLandId = null
    }
    if (!planet || this.mode !== 'map') {
      this.toast(this.mode === 'map' ? this.landMiss() : 'İnecek kadar yakın gezegen yok.')
      return false
    }
    vA.copy(this.pos).sub(planet.pos).normalize()
    // Üssü olan gezegende iniş noktası üssün yanı: kendi üssünde 18 birim, düşman üssünde 45 birim ötesi.
    const landC = this.colonies[planet.def.id]
    if (landC && landC.universe === this.universeId) {
      const R = planet.def.radius
      const core = this.worldDir(landC.dir, planet, vD)
      const own = this.mine(landC)
      const gap = this.arc(core, vA, R)
      if (own && (toBase || gap < 150) && gap > 18) {
        vE.copy(vA)
        vA.copy(core)
        this.slideToward(vA, vE, 18, R)
      } else if (!own && gap > 45 && gap < 150) {
        // Yakındaki düşman üssü: baskın için 45 birim ötesine in (ekip hemen hücum edebilsin).
        vE.copy(vA)
        vA.copy(core)
        this.slideToward(vA, vE, 45, R)
      } else if (!own && gap < 45) {
        if (gap < 0.5) this.offsetDir(core, 0.6, 45, R, vA)
        else this.slideAway(vA, core, 45 - gap, R)
      } else if (gap < 14) {
        // Tam çekirdeğin üstüne inme: yanına (meydanın kenarına) in.
        if (gap < 0.5) this.offsetDir(core, 0.6, 14, R, vA)
        else this.slideAway(vA, core, 14 - gap, R)
      }
    }
    vB.crossVectors(WORLD_UP, vA)
    if (vB.lengthSq() < 1e-4) vB.set(1, 0, 0)
    vB.normalize()
    vC.crossVectors(vA, vB).normalize()
    // Gemi yere yatık park eder: gövdesi yüzeye değer, burnu yüzeye paralel (dik durup havada asılı kalmaz).
    vD.copy(vA).multiplyScalar(planet.def.radius).addScaledVector(vC, 7).normalize()
    this.parkedShip.copy(planet.pos).addScaledVector(vD, planet.def.radius + 0.75)
    this.parkOffset.copy(this.parkedShip).sub(planet.pos)
    this.footCenter.copy(planet.pos)
    this.visual.root.position.copy(this.parkedShip)
    const pursuit = this.stashSkirmish(planet, vA)
    vE.copy(vB).addScaledVector(vD, -vB.dot(vD)).normalize() // burun yönü (teğet)
    vF.crossVectors(vD, vE.clone().negate()).normalize() // sağ = yukarı × arka
    basis.makeBasis(vF, vD, vE.clone().negate())
    this.visual.root.quaternion.setFromRotationMatrix(basis)
    quatFromForward(this.quat, vA)
    this.pos.copy(planet.pos).addScaledVector(vA, planet.def.radius + 1.08)
    this.vel.set(0, 0, 0)
    this.footAlt = 1.08
    this.footVel = 0
    this.footSpeed = 0
    this.grounded = true
    this.footForward.copy(vB)
    this.footView.copy(vB)
    this.orbitYaw = 0
    this.orbitPitch = 0
    this.layer = 'foot'
    // Her inişte kendi üssünde bir kez kurtarılma hakkın var.
    this.baseRescue = true
    this.footPlanet = planet
    this.spawnLocals(planet)
    if (!this.garibanSeen && this.locals.some((l) => l.alive && !l.friendly && nativeLook(planet.def).id === 'gariban')) {
      this.garibanSeen = true
      if (this.testBrief) window.setTimeout(() => this.showStory('Katalog · Garibanlar', GARIBAN_CATALOG, 'Anladım', 'gariban'), 400)
    } else {
      // Başka bir ırkın gezegenine ilk inişte o ırkın kataloğu (okurken dünya bekler).
      this.meetRace(this.colonies[planet.def.id]?.owner, `${planet.def.name}: onların gezegenine indin.`)
    }
    this.snapCamera = true
    if (planet.def.home && this.isHome()) {
      this.hp = this.hpMax
      this.shield = this.shieldMax
      this.powerT = 18
      this.toast(`${planet.def.name}. Evindesin — iyileştin, kısa süre daha sertsin.`)
    } else if (this.allyRest(planet)) {
      // Dost ırkın üssüne indin: onarıldın (toast allyRest'te).
    } else if (planet.def.lore) this.toast(planet.def.lore)
    else this.toast(planet.def.kind === 'small' ? `${planet.def.name}. Hafif — zıplama yükselir, havada süzülürsün.` : `${planet.def.name}. Ağır — adım yavaş, zıplama alçak.`)
    // Gemideyken başka bir üssün askerleri canlıysa önce yerlerine kaydedilir.
    // Düşman üssü olmayan gezegende gemiden gördüğün ekibin kaydedilir; aşağıda olduğu yerlerden sana katılır.
    const foeBase = this.colonyHere(planet)
    if (this.shipGround && (this.shipGround !== planet.def.id || !foeBase || this.mine(foeBase))) this.stashGround()
    if (this.colonyHere(planet)) this.onLandColony(planet)
    else this.clearGround()
    this.disembark(planet)
    this.rescueStranded(planet)
    this.spawnFallen(planet)
    this.landingResponse(planet)
    // Yerliler inişini duyar: oba nerede olursa olsun sana doğru yola çıkar (görünmez kalıp üssü kilitlemezler).
    for (const l of this.locals) if (l.alive) l.alertT = Math.max(l.alertT ?? 0, 90)
    this.followDown(planet, pursuit)
    // Önceden inmiş ve hâlâ yerde bekleyen gemiler: mürettebatı yeniden iner.
    for (const p of this.parties) if (p.planetId === planet.def.id && p.phase === 'parked' && !p.empty) this.unloadParty(p, planet)
    this.discover(planet)
    this.mirrorRun()
    return true
  }

  /** Düşman gezegenine iniş: sessiz (V) ve görünmez gelmediysen üs inişini fark eder, bir karşılama ekibi
   *  yollar (yanına doğru koşar); çekirdeğin başında da canı yüksek iri nöbetçiler kalır. */
  private landingResponse(planet: Planet) {
    const c = this.colonyHere(planet)
    if (!c || this.mine(c) || !this.hostileToPlayer(c.owner)) return
    const sneaky = this.silent && this.vis < 25
    const R = planet.def.radius
    const coreDir = this.worldDir(c.dir, planet, new Vector3())
    const playerDir = this.pos.clone().sub(planet.pos).normalize()
    // Çekirdek nöbetçileri: 2 iri (tank) — yoksa ekle.
    const guards = this.units.filter((u) => u.alive && u.colonyId === c.planetId && u.guard).length
    for (let i = guards; i < 2; i++) {
      const dir = this.offsetDir(coreDir, i * Math.PI + 0.6, 4.5, R, new Vector3())
      const u = this.makeUnit('guard', c.owner, false, c, planet, dir)
      u.hullMax *= 2.2 * this.tierMul(c.owner)
      u.hull = u.hullMax
      u.guard = true
    }
    if (sneaky) {
      this.toast('Sessiz indin: üs seni fark etmedi (şimdilik).')
      return
    }
    const n = Math.min(8, 2 + c.level + (planet.def.home ? 2 : 0))
    for (let i = 0; i < n; i++) {
      // Karşılama ekibi çekirdek ile senin aranda, sana yakın belirir ve üstüne yürür.
      const mix = vO1.copy(playerDir).lerp(coreDir, 0.35).normalize()
      const dir = this.offsetDir(mix, Math.random() * Math.PI * 2, 10 + Math.random() * 6, R, new Vector3())
      const u = this.makeUnit(i % 3 === 2 ? 'archer' : 'settler', c.owner, false, c, planet, dir)
      u.hunter = true
    }
    this.raidAlarm(`${factionName(c.owner)} inişini fark etti: ${n} kişilik karşılama ekibi geliyor!`)
  }

  private board() {
    if (this.cine) this.endCine()
    if (!this.footPlanet || this.mode !== 'map') return false
    if (!this.shipReady()) {
      this.toast('Gemin henüz hazır değil: önce evindeki görevleri bitir.')
      return false
    }
    if (this.pos.distanceTo(this.parkedShip) > 18) {
      this.toast('Gemi uzakta. Yürüyerek dön.')
      return false
    }
    vA.copy(this.parkedShip).sub(this.footPlanet.pos).normalize()
    this.partiesBoard()
    const all = this.units.filter((u) => u.alive && u.squad)
    // Biniş: seçim yapıldıysa onlar, yoksa en iyiler (gemi kapasitesi kadar). Kalanlar garnizon olur.
    const picked = this.boardPick ? all.filter((u) => this.boardPick?.has(u)) : this.bestCrew(all).slice(0, this.crewCap())
    this.boardPick = null
    const crew = picked.slice(0, this.crewCap())
    let stay = all.filter((u) => !crew.includes(u))
    // Düşman üssünün gezegeninde binmeyen ekip yerde savaşmayı sürdürür: sen gemiden hava desteği verirsin.
    const foeHere = this.colonyHere(this.footPlanet)
    if (stay.length && foeHere && !this.mine(foeHere) && this.hostileToPlayer(foeHere.owner)) {
      for (const u of stay) {
        u.assault = true
        u.invader = true
        u.colonyId = foeHere.planetId
      }
      this.toast(`${stay.length} kişilik ekibin ${foeHere.planetName}'da saldırıyı sürdürüyor. Gemiden taretleri vur; inince yanlarına katılırsın.`)
      stay = []
    }
    if (stay.length) this.leaveGarrison(stay, this.footPlanet)
    this.squad = crew.map((u) => ({ kind: u.kind as SettlerKind, hull: u.hull, hullMax: u.hullMax }))
    for (const u of stay) u.alive = false
    this.onBoardColony()
    // Yerliler gezegende kalır (kalıcı); yalnız havadaki taşlar temizlenir.
    this.clearStones()
    this.pos.copy(this.parkedShip).addScaledVector(vA, 8)
    this.vel.copy(vA).multiplyScalar(12)
    quatFromForward(this.quat, vA)
    this.visual.root.position.copy(this.pos)
    this.visual.root.quaternion.copy(this.quat)
    this.layer = 'ship'
    this.strafeToFleet()
    // Yörüngede bekleyen filo kalkışını görür ve yeniden saldırır.
    for (const fleet of this.fleets) {
      if (!fleet.stashed) continue
      fleet.stashed = false
      fleet.around = undefined
      fleet.state = 'hunt'
      fleet.lastKnown.copy(this.pos)
    }
    this.footPlanet = null
    this.walker.visible = false
    this.snapCamera = true
    this.buildEscorts()
    this.toast(this.squad.length ? `Kalktın. Ekibin (${this.squad.length}) eşlik gemilerinde.` : 'Kalktın.')
    if (!this.tipFly && this.save.settings.guide) {
      this.tipFly = true
      window.setTimeout(() => this.toast('İpucu: Q / E gemiyi sola / sağa yatırır · Shift hızlandırır · R kaçınma taklası · B tam kapasite uçuş (20 sn arayla).'), 2600)
    }
    this.mirrorRun()
    return true
  }

  boardPick: Set<Unit> | null = null

  /** Gemi + eşlik gemilerinin taşıyabileceği ekip (gövde geliştirmesiyle artar). */
  crewCap() {
    // Gemin ve eşlik/nakliye gemilerin: gövde geliştirmesi her kademede 5 kişilik yer açar (en çok 32).
    return 12 + (this.up.hull - 1) * 5
  }

  /** Ekibe alınacak kişi sayısı (Y panelinden seçilir; null = sığabildiği kadar). */
  squadWant: number | null = null

  /** En iyiler: komutan, sonra ana karakterler, sonra canı yüksek olanlar. */
  private bestCrew(list: Unit[]) {
    const rank = (u: Unit) => (u.kind === 'commander' ? 3 : isHero(u.kind) ? 2 : 1) * 1000 + u.hull
    return list.slice().sort((a, b) => rank(b) - rank(a))
  }

  /** Binmeyenler: kendi üssündeysen o üssün halkına katılır; değilse olduğu yerde garnizon kurar (sonra gelip alırsın). */
  private leaveGarrison(stay: Unit[], planet: Planet) {
    const c = this.colonyHere(planet)
    if (c && this.mine(c)) {
      // Üs tavanı kadarı garnizona girer; sığmayan kimse silinmez: üssün yanında kamp kurup seni bekler.
      const room = Math.max(0, Math.floor(this.capOf(c) - c.pop))
      const inBase = stay.slice(0, room)
      const camp = stay.slice(room)
      c.pop += inBase.length
      if (inBase.some((u) => isHero(u.kind))) c.trained = Math.min(trainCap(c.level), (c.trained ?? 0) + inBase.filter((u) => isHero(u.kind)).length)
      if (camp.length) {
        const dir = this.toLocal(vO1.copy(this.pos).sub(planet.pos).normalize(), planet, new Vector3())
        this.stranded.push({ planetId: planet.def.id, universe: this.universeId, dir, crew: camp.map((u) => ({ kind: u.kind as SettlerKind, hull: u.hull, hullMax: u.hullMax })) })
        this.toast(`${inBase.length} kişi garnizona girdi; üs dolu, ${camp.length} kişi ${planet.def.name}'da kampta bekliyor (üssü geliştir ya da gelip al).`)
      } else if (inBase.length) this.toast(`${inBase.length} kişi ${planet.def.name} garnizonunda kaldı.`)
      return
    }
    const dir = this.toLocal(vO1.copy(this.pos).sub(planet.pos).normalize(), planet, new Vector3())
    this.stranded.push({ planetId: planet.def.id, universe: this.universeId, dir, crew: stay.map((u) => ({ kind: u.kind as SettlerKind, hull: u.hull, hullMax: u.hullMax })) })
    this.toast(`${stay.length} kişi ${planet.def.name}'da bekliyor; inince yeniden katılırlar.`)
  }

  /** Biniş seçimi ekranı (Shift+L / dokunmatikte uzun "Bin" yerine Emir panelinden). */
  openBoarding() {
    if (!this.footPlanet || this.mode !== 'map') return false
    if (!this.shipReady()) {
      this.toast('Gemin henüz hazır değil: önce evindeki görevleri bitir.')
      return false
    }
    if (this.pos.distanceTo(this.parkedShip) > 18) {
      this.toast('Gemi uzakta. Yürüyerek dön.')
      return false
    }
    const here = this.colonyHere(this.footPlanet)
    const own = Boolean(here && this.mine(here))
    const squadNow = this.bestCrew(this.units.filter((u) => u.alive && u.squad))
    const garrison = here && own ? this.bestCrew(this.garrisonUnits(here)) : []
    const all = [...squadNow, ...garrison]
    if (!all.length) return this.board()
    const pick = new Set(squadNow.slice(0, this.crewCap()))
    const box = must<HTMLElement>('board-list')
    const planetName = this.footPlanet.def.name
    // Kendi üssünden kalkarken: üste kalacak kişi üs tavanını aşıyorsa fazlası seninle binmek zorunda.
    const overBase = () => {
      if (!here || !own) return 0
      const pickedG = garrison.filter((u) => pick.has(u)).length
      const leftS = squadNow.filter((u) => !pick.has(u)).length
      return Math.ceil(here.pop - pickedG + leftS - this.capOf(here))
    }
    const forceOverflow = () => {
      let over = overBase()
      const pool = [...squadNow.slice().reverse(), ...garrison.slice().reverse()]
      for (const u of pool) {
        if (over <= 0 || pick.size >= this.crewCap()) break
        if (pick.has(u)) continue
        pick.add(u)
        over--
      }
      return over
    }
    const paint = () => {
      box.innerHTML = ''
      for (const u of all) {
        const l = document.createElement('label')
        if (u.kind === 'commander') l.className = 'cmd'
        const cb = document.createElement('input')
        cb.type = 'checkbox'
        cb.checked = pick.has(u)
        cb.addEventListener('change', () => {
          if (cb.checked) pick.add(u)
          else pick.delete(u)
          paint()
        })
        const name = document.createElement('b')
        name.textContent = `${this.unitLabel(u)}${u.squad ? '' : ' · garnizon'}`
        const hp = document.createElement('span')
        hp.textContent = `${Math.round(u.hull)}/${u.hullMax}`
        l.append(cb, name, hp)
        box.append(l)
      }
      const esc = Math.min(6, Math.ceil(Math.max(0, pick.size - SHIP_CREW) / ESCORT_CREW))
      this.domSet('board-cap', `Gemiye binecek: ${pick.size}/${this.crewCap()} kişi · gemin ${SHIP_CREW} kişi taşır, fazlası ${esc ? `${esc} eşlik gemisine` : 'eşlik gemilerine'} biner (her biri ${ESCORT_CREW}; gövde geliştirmesi kapasiteyi artırır)`)
      this.domSet('board-landed', `${planetName}: seninle ${this.landedCrew} kişi indi · ekipte şimdi ${squadNow.length} kişi${own ? ` · üssün garnizonunda ${garrison.length} asker` : ''}`)
      const stay = all.length - pick.size
      const stayG = garrison.filter((u) => !pick.has(u)).length + squadNow.filter((u) => !pick.has(u)).length
      let left: string
      if (own) {
        left = stayG > 0 ? `Üste ${stayG} kişi kalır: sen yokken üssü savunur (taretlerle birlikte).` : '⚠ Üste kimse kalmıyor: yalnız taretler savunur, baskında kolayca düşer.'
      } else left = stay > 0 ? `Binmeyen ${stay} kişi burada bekler; yeniden inince sana katılır.` : 'Herkes biniyor; gezegende kimse kalmıyor.'
      const over = overBase()
      if (over > 0) left = `⚠ Üs ${here ? this.capOf(here) : 0} kişi alır: ${over} kişi fazla. Bin ve kalk dersen fazlası seninle zorunlu biner (sığmayan üssün yanında kampta bekler); ya da önce üssü geliştir.`
      this.domSet('board-left', left)
      must<HTMLElement>('board-left').classList.toggle('warn', over > 0)
      must<HTMLButtonElement>('board-go').disabled = pick.size > this.crewCap()
      const ab = must<HTMLButtonElement>('board-abandon')
      ab.classList.toggle('hidden', !own || this.footPlanet?.def.id === this.homePlanetId())
    }
    must<HTMLButtonElement>('board-best').onclick = () => {
      pick.clear()
      for (const u of all.slice(0, this.crewCap())) pick.add(u)
      paint()
    }
    must<HTMLButtonElement>('board-all').onclick = () => {
      // Herkes kalsın: kimseyi almadan hemen tek başına kalk (ekip üste/burada kalır). Üs doluysa fazlası biner.
      pick.clear()
      if (overBase() > 0) {
        forceOverflow()
        this.toast(`Üs dolu: ${pick.size} kişi seninle zorunlu biniyor.`)
      }
      must<HTMLButtonElement>('board-go').click()
    }
    must<HTMLButtonElement>('board-abandon').onclick = () => {
      must<HTMLElement>('boarding').classList.add('hidden')
      this.abandonColony()
    }
    must<HTMLButtonElement>('board-go').onclick = () => {
      must<HTMLElement>('boarding').classList.add('hidden')
      if (overBase() > 0) {
        const n0 = pick.size
        forceOverflow()
        if (pick.size > n0) this.toast(`Üs dolu: ${pick.size - n0} kişi daha seninle zorunlu biniyor.`)
      }
      // Seçilen garnizon askerleri ekibe katılır (üssün nüfusundan düşer).
      for (const u of garrison) {
        if (!pick.has(u) || !here) continue
        u.squad = true
        here.pop = Math.max(0, here.pop - 1)
        if (isHero(u.kind)) here.trained = Math.max(0, (here.trained ?? 0) - 1)
      }
      this.boardPick = new Set(pick)
      this.board()
    }
    must<HTMLButtonElement>('board-x').onclick = () => must<HTMLElement>('boarding').classList.add('hidden')
    paint()
    this.input.exitLock()
    must<HTMLElement>('boarding').classList.remove('hidden')
    return true
  }

  /** İnişte: o gezegenin kalıcı yerlileri odaklanır (yeniden doğmazlar, oldukları yerden devam ederler). */
  private spawnLocals(planet: Planet) {
    this.setFocus(planet)
  }

  /** Düşman gezegeninde yayayken: üssün savunma kanadı (garnizon gemileri) ve yakındaki devriye filoları
   *  havalanır, tepende döner ve sırayla dalışa geçip seni tarar. Sessizsen ya da görünmezsen gelmezler.
   *  Gemine binersen kalan gemiler uzay savaşına döner (onlarla gemiyle kapışırsın). */
  strafeT = 14
  strafe: { ships: { root: Group; ang: number; dive: number; fireT: number; fired: number; aim?: Unit | null }[]; owner: OriginId; planet: Planet; pursuit?: boolean; crew?: number } | null = null
  /** Üs başına kalan savunma gemisi (kalkıp uzaya dönenler bir süre sonra yenilenir). */
  wingLeft = new Map<string, { n: number; t: number }>()
  private wingOf(c: Colony) {
    const max = Math.min(3, Math.max(0, c.level) + (c.turrets.some((t) => t.alive && t.kind === 'hava') ? 1 : 0))
    const w = this.wingLeft.get(c.planetId)
    if (!w) return max
    if (this.clockT - w.t > 120) {
      this.wingLeft.delete(c.planetId)
      return max
    }
    return Math.min(max, w.n)
  }
  private clearStrafe() {
    if (!this.strafe) return
    for (const sh of this.strafe.ships) {
      sh.root.removeFromParent()
      this.disposeMats(sh.root)
    }
    this.strafe = null
  }
  /** Kalkışta: havadaki savunma gemileri uzayda seni kovalayan bir filoya dönüşür. */
  private strafeToFleet() {
    const s = this.strafe
    if (!s) return
    const n = s.ships.length
    const at = s.ships[0]?.root.position.clone()
    this.clearStrafe()
    if (!n || !at) return
    this.spawnFleet(n, 1, at, 'hunt')
    const f = this.fleets[this.fleets.length - 1]
    if (f) {
      f.faction = s.owner
      f.talked = true
      f.lastKnown.copy(at)
      if (s.crew !== undefined) f.crew = s.crew
    }
  }
  private updateStrafe(dt: number) {
    const planet = this.footPlanet
    const c = planet ? this.colonyHere(planet) : null
    if (this.strafe) {
      const s = this.strafe
      // Gezegenden ayrıldıysan ya da üs düştüyse / barış olduysa kanat dağılır.
      if (s.pursuit) {
        // Peşindeki filonun havadaki gemileri: sen nereye gidersen (kalkarsan uzayda) peşinde.
        if (s.planet !== planet) return this.strafeToFleet()
        if (!this.hostileToPlayer(s.owner)) return this.clearStrafe()
      } else if (s.planet !== planet || !c || this.mine(c) || !this.hostileToPlayer(c.owner)) return this.clearStrafe()
      const up = vO1.copy(this.pos).sub(s.planet.pos).normalize()
      vO4.set(0.3, 1, 0.2).cross(up).normalize()
      vO5.crossVectors(up, vO4)
      for (const sh of s.ships) {
        sh.ang += dt * 0.55
        sh.fireT -= dt
        // Dönüş: tepende 34 birim yarıçapta; dalış: 2,4 sn'de yanına iner, tarar ve yükselir.
        if (sh.dive <= 0 && sh.fireT <= 0) {
          sh.dive = 2.4
          sh.fired = 0
        }
        let k = 0
        if (sh.dive > 0) {
          sh.dive -= dt
          k = Math.sin(clamp(1 - sh.dive / 2.4, 0, 1) * Math.PI)
          if (sh.dive <= 0) sh.fireT = 3.5 + Math.random() * 3
        }
        const rad = 34 * (1 - 0.55 * k)
        const alt = 26 - 16 * k
        vO2.copy(this.pos).addScaledVector(up, alt).addScaledVector(vO4, Math.cos(sh.ang) * rad).addScaledVector(vO5, Math.sin(sh.ang) * rad)
        vO3.copy(vO4).multiplyScalar(-Math.sin(sh.ang)).addScaledVector(vO5, Math.cos(sh.ang)).normalize()
        sh.root.position.lerp(vO2, 1 - Math.exp(-3 * dt))
        sh.root.up.copy(up)
        sh.root.lookAt(vO6.copy(sh.root.position).sub(vO3))
        // Dalışın dibinde üç salvo: hedef senin yakının (koşarsan kaçabilirsin).
        const salvo = sh.dive > 0 ? Math.floor((1 - sh.dive / 2.4) * 10) : 0
        if (salvo >= 4 && salvo <= 6 && salvo > sh.fired) {
          // Her dalışta hedef seçer: sen ya da yakınındaki kara birliklerinden biri (ekibin de taranır).
          if (salvo === 4 || !sh.aim?.alive) {
            const crew = this.units.filter((u) => u.alive && u.squad && u.root.position.distanceTo(this.pos) < 70)
            sh.aim = crew.length && Math.random() < 0.55 ? crew[Math.floor(Math.random() * crew.length)] : null
          }
          sh.fired = salvo
          const aim = sh.aim?.alive ? sh.aim : null
          const at = aim ? aim.root.position : this.pos
          for (let i = 0; i < 3; i++) {
            vO2.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(aim ? 5 : 7)
            vO2.addScaledVector(up, -vO2.dot(up))
            const hit = vO3.copy(at).add(vO2)
            this.tracers.fire(sh.root.position, hit, WAR[s.owner].color, 0.12, 0.14)
            this.fx.explosion(hit, 0xff8a3a, 0.7, up.clone())
            if (hit.distanceTo(this.pos) < 3.2) this.footHurt(4 * this.tierMul(s.owner))
            if (planet) {
              for (const u of this.units) {
                if (!u.alive || !u.squad || u.root.position.distanceTo(hit) > 3.4) continue
                this.hitUnit(u, 6 * this.tierMul(s.owner), up, planet, false, 'unit', `${factionName(s.owner)} gemisi`)
              }
            }
          }
          this.audio.laser(true)
        }
      }
      return
    }
    if (!planet || !c || this.mine(c) || !this.hostileToPlayer(c.owner) || this.mode !== 'map') return
    if (this.silent && this.vis < 25) return
    // Yakındaki devriye filoları (aynı ırk) da yardıma gelir.
    const helpers = this.fleets.filter((f) => f.faction === c.owner && !f.bomber && !f.gariban && !f.sortie && f.pos.distanceTo(planet.pos) < planet.def.radius + 420)
    const garrison = this.wingOf(c)
    if (!garrison && !helpers.length) return
    this.strafeT -= dt
    if (this.strafeT > 0) return
    this.strafeT = 30 + Math.random() * 15
    const fromHelp = Math.min(3, helpers.reduce((n, f) => n + f.count, 0))
    for (const f of helpers) this.removeFleet(f)
    const n = Math.min(4, garrison + fromHelp)
    this.wingLeft.set(c.planetId, { n: Math.max(0, garrison - n), t: this.clockT })
    const up = this.pos.clone().sub(planet.pos).normalize()
    const ships: { root: Group; ang: number; dive: number; fireT: number; fired: number }[] = []
    for (let i = 0; i < n; i++) {
      const root = this.raceShipVisual(c.owner).root
      root.scale.setScalar(1.6)
      // Üssün yanından (ya da yukarıdan, devriyeyse) havalanır.
      root.position.copy(this.pos).addScaledVector(up, i < garrison ? 4 : 160)
      this.mapRoot.add(root)
      ships.push({ root, ang: (i / n) * Math.PI * 2, dive: 0, fireT: 3 + i * 1.6, fired: 0 })
    }
    this.strafe = { ships, owner: c.owner, planet }
    const parts = [garrison ? `üssün ${Math.min(garrison, n)} savunma gemisi kalktı` : '', fromHelp ? `${fromHelp} devriye gemisi geliyor` : ''].filter(Boolean).join(', ')
    this.toast(`${factionName(c.owner)}: ${parts}! Dalışa geçtiklerinde koş, siper al ya da gemine binip havada kapış.`)
    this.audio.warning()
  }

  private updateFoot(dt: number) {
    this.updateStrafe(dt)
    const planet = this.footPlanet
    if (!planet) {
      this.layer = 'ship'
      return
    }
    // Gezegen yörüngede ilerler; yürüyen karakter ve park edilen gemi onunla birlikte gider.
    this.pos.add(vA.copy(planet.pos).sub(this.footCenter))
    this.footCenter.copy(planet.pos)
    this.parkedShip.copy(planet.pos).add(this.parkOffset)
    this.visual.root.position.copy(this.parkedShip)
    const trait = footTrait(this.originId)
    const center = planet.pos
    const radius = planet.def.radius
    vA.copy(this.pos).sub(center)
    if (vA.lengthSq() < 1) vA.set(0, 1, 0)
    vA.normalize()
    this.footForward.addScaledVector(vA, -this.footForward.dot(vA))
    if (this.footForward.lengthSq() < 1e-6) this.footForward.set(1, 0, 0)
    this.footForward.normalize()
    this.footView.addScaledVector(vA, -this.footView.dot(vA))
    if (this.footView.lengthSq() < 1e-6) this.footView.copy(this.footForward)
    this.footView.normalize()
    // Baygınken yerde yatarsın: yürüyemez, vuramazsın.
    const axes = this.axes()
    const wish = Math.min(1, Math.hypot(axes.f, axes.s))
    // Sürükleme / fare: yürürken bakış yönünü çevirir; dururken kamerayı karakterin çevresinde döndürür.
    const look = -this.input.mouseX * 0.0022 * this.save.settings.sens
    // Dikey bakış daha az hassas (yatayın yarısı); küçük titremeler ölü bölgede yutulur.
    const rawUp = this.input.mouseY * 0.0011 * this.save.settings.sens * (this.save.settings.invert ? -1 : 1)
    const lookUp = Math.abs(this.input.mouseY) < 1.5 ? 0 : rawUp
    const orbiting = wish <= 0.08 && (this.touchy() || this.orbitKey())
    if (!orbiting) {
      if (look) this.footView.applyAxisAngle(vA, look)
      // Yukarı/aşağı bakış: gökyüzündeki saldırıyı görebilmek için kamera yukarı dönebilir.
      if (lookUp) {
        this.lookPitchT = clamp(this.lookPitchT - lookUp, FOOT_PITCH0 - 0.35, FOOT_PITCH0 + 1.05)
        this.pitchIdle = 0
      } else this.pitchIdle += dt
      // Yürürken bir süre dikey hareket yoksa bakış yavaşça ufka döner (oynanışı bozmaz).
      if (wish > 0.08 && this.pitchIdle > 1.6) this.lookPitchT += (FOOT_PITCH0 - this.lookPitchT) * (1 - Math.exp(-1.2 * dt))
      // Gerçek eğim hedefe yumuşakça yaklaşır: kayma ve sarsıntı olmaz.
      this.lookPitch += (this.lookPitchT - this.lookPitch) * (1 - Math.exp(-7 * dt))
      // Yürümeye başlayınca yörünge kamerası yumuşakça arkaya döner.
      this.orbitYaw *= Math.exp(-5 * dt)
      this.orbitPitch *= Math.exp(-5 * dt)
    } else {
      this.orbitYaw += look
      this.orbitPitch = clamp(this.orbitPitch + lookUp, -0.35, 0.9)
    }
    // Kamera-göreli hareket: ileri = bakış yönü, sağ = ekranın sağı.
    vB.crossVectors(this.footView, vA).normalize()
    // Ağır gezegende de yürüyüş sürünmeye dönmesin (taban ×0,75); havadayken yatay hız biraz düşer.
    const cap = 9.5 * Math.max(0.75, planet.def.move) * trait.speed * (this.grounded ? 1 : 0.75)
    const rate = planet.def.kind === 'large' ? 2.2 : 9
    this.footSpeed += ((wish > 0.08 ? cap : 0) - this.footSpeed) * (1 - Math.exp(-rate * dt))
    if (wish > 0.08) {
      vC.copy(this.footView).multiplyScalar(axes.f).addScaledVector(vB, axes.s)
      if (vC.lengthSq() > 1e-6) {
        vC.normalize()
        // Karakter gittiği yöne döner (yumuşak).
        const turn = Math.atan2(vF.crossVectors(this.footForward, vC).dot(vA), this.footForward.dot(vC))
        const maxTurn = 11 * dt
        this.footForward.applyAxisAngle(vA, clamp(turn, -maxTurn, maxTurn))
        // Dokunmatikte yana basınca kamera yavaşça arkaya geçer (geniş daire çizer).
        if (this.touchy() && axes.f > -0.2) {
          const side = Math.atan2(vF.crossVectors(this.footView, vC).dot(vA), this.footView.dot(vC))
          this.footView.applyAxisAngle(vA, clamp(side, -1, 1) * 1.6 * dt * Math.abs(axes.s))
        }
        if (this.footSpeed > 0.12) {
          vD.crossVectors(vA, vC).normalize()
          const angle = (this.footSpeed * dt) / radius
          vE.copy(this.pos).sub(center).applyAxisAngle(vD, angle)
          this.footForward.applyAxisAngle(vD, angle)
          this.footView.applyAxisAngle(vD, angle)
          this.pos.copy(center).add(vE)
          this.pushOutOfFeatures(planet, radius)
        }
      }
    }
    const jumpEdge = this.input.pressed('Space') || (this.input.touchJump && !this.jumpWas)
    this.jumpWas = this.input.touchJump
    if (this.jumpBuf > 0) {
      this.footVel = Math.min(11, this.jumpBuf)
      this.jumpBuf = 0
      this.grounded = false
    } else if (this.grounded && jumpEdge) {
      // Zıplama yüksekliği sınırlı: alçak yerçekiminde bile 3 sn'den uzun havada kalınmaz.
      this.footVel = Math.min(11, planet.def.jump * trait.jump)
      this.grounded = false
    }
    if (!this.grounded) this.footVel -= footGravity(planet.def.gravity) * (this.footAlt > 1.22 ? Math.max(0.85, planet.def.glide) : 1) * dt
    this.footAlt += this.footVel * dt
    if (this.footAlt <= 1.08) {
      this.footAlt = 1.08
      this.footVel = 0
      this.grounded = true
    } else this.grounded = false
    vA.copy(this.pos).sub(center)
    if (vA.lengthSq() < 1e-6) vA.set(0, 1, 0)
    vA.normalize()
    this.pos.copy(center).addScaledVector(vA, radius + this.footAlt)
    this.poseWalker()
    this.updateLocals(dt)
    this.tryPunch()
    this.updateGround(dt)
    this.punchCd = Math.max(0, this.punchCd - dt)
    this.powerT = Math.max(0, this.powerT - dt)
    if (this.hitCd <= 0) this.shield = Math.min(this.shieldMax, this.shield + this.regenRate() * dt)
    this.footHeal(dt, trait.regen)
  }

  /* ---------- Karakter canı (gemi gövdesinden ayrı) ----------
     Yayayken alınan hasar karakterin canından düşer; gemi gövdesi ayrıdır. Can kendiliğinden yavaşça (en çok %60'a)
     dolar; kendi üssünün çekirdeğine ya da evlerine yakınken hızla tam dolar. Can biterse bayılırsın: üssündeysen
     halkın seni çekirdeğe taşır, değilsen gemine çekilirsin (can %35). Gemi gövdesi Tersane'de (U) onarılır;
     gemi kendi üssünde park ederken de yavaşça onarılır. */
  hp = 100
  hpMax = 100
  healNote = 0
  private footHeal(dt: number, regen: number) {
    const planet = this.footPlanet
    const c = planet ? this.colonyHere(planet) : null
    const atBase = Boolean(planet && c && this.mine(c) && this.coreDistance(c, planet) <= this.coreReach(c) * 2.4)
    if (atBase) {
      if (this.hp < this.hpMax && this.healNote <= 0) {
        this.healNote = 12
        this.toast('Üssündesin: canın doluyor.')
      }
      this.hp = Math.min(this.hpMax, this.hp + 14 * dt)
    } else if (this.hitCd <= 0 && this.hp < this.hpMax * 0.6) this.hp = Math.min(this.hpMax * 0.6, this.hp + 1.5 * dt)
    if (regen > 0) this.hp = Math.min(this.hpMax, this.hp + regen * dt)
    this.healNote = Math.max(0, this.healNote - dt)
    // Gemi kendi üssünde park ederken tersane onu yavaşça onarır.
    if (planet && c && this.mine(c) && this.hull < this.hullMax) this.hull = Math.min(this.hullMax, this.hull + 2 * dt)
  }
  /** Can bitti. Kendi üssündeysen ve bu inişte kurtarılmadıysan halkın seni bir kez çekirdeğe taşır (can %35);
   *  başka her yerde (ya da ikinci kez) ölürsün: oyun biter. Tek başına bir gezegeni ölmeden alamazsın. */
  baseRescue = true
  private knockedOut() {
    const planet = this.footPlanet
    if (!planet) return
    const c = this.colonyHere(planet)
    if (c && this.mine(c) && this.baseRescue) {
      this.baseRescue = false
      this.hp = Math.round(this.hpMax * 0.35)
      this.hurtV = 1
      const core = this.worldDir(c.dir, planet, new Vector3())
      const at = this.offsetDir(core, Math.random() * Math.PI * 2, this.coreReach(c) + 2, planet.def.radius, new Vector3())
      this.pos.copy(planet.pos).addScaledVector(at, planet.def.radius + this.footAlt)
      this.snapCamera = true
      this.toast('Ağır yaralandın! Halkın seni çekirdeğe taşıdı (bu inişte tek hak). Bir daha düşersen ölürsün.')
      this.feed('✚', 'Üssünde kurtarıldın (tek hak)', 'bad')
      return
    }
    this.hp = 0
    this.feed('✖', 'Yerde düştün', 'bad')
    this.lose('combat', c && this.mine(c) ? 'Üssünü son nefesine kadar savundun. Halkın bu kez seni kurtaramadı.' : 'Yerde, tek başına düştün. Gemin yörüngede sahipsiz kaldı.')
  }

  private poseWalker() {
    const planet = this.footPlanet
    if (!planet) return
    vA.copy(this.pos).sub(planet.pos).normalize()
    this.footForward.addScaledVector(vA, -this.footForward.dot(vA))
    if (this.footForward.lengthSq() < 1e-6) this.footForward.set(1, 0, 0)
    this.footForward.normalize()
    vB.crossVectors(vA, this.footForward).normalize()
    basis.makeBasis(vB, vA, this.footForward)
    this.quat.setFromRotationMatrix(basis)
    this.walker.position.copy(this.pos)
    this.walker.quaternion.copy(this.quat)
    this.walker.visible = true
    this.punchT = Math.max(0, this.punchT - 0.016)
    const jumping = !this.grounded
    this.stepRig(this.walkerRig, jumping ? 0 : this.footSpeed, jumping, this.punchT)
  }

  lookPitch = FOOT_PITCH0
  lookPitchT = FOOT_PITCH0
  pitchIdle = 0
  private footCamera(dt: number) {
    vA.copy(this.pos).sub(this.footPlanet ? this.footPlanet.pos : this.pos).normalize()
    vB.copy(this.footView)
    if (this.orbitYaw) vB.applyAxisAngle(vA, this.orbitYaw)
    // Dikey telefonda karakter ekranı kaplamasın: kamera biraz daha geride ve yukarıda.
    const narrow = this.camera.aspect < 1
    const up = Math.max(0, this.lookPitch - FOOT_PITCH0)
    // Yukarı bakarken kamera hafifçe alçalır ve yaklaşır (az): görüntü kaymaz, yalnız bakış döner.
    const back = (narrow ? 7.8 : 5.4) * (1 - this.orbitPitch * 0.25) * (1 - up * 0.1)
    const lift = Math.max(0.9, (narrow ? 3.1 : 2.4) + this.orbitPitch * 3.2 - up * 0.5)
    vC.copy(this.pos).addScaledVector(vA, lift).addScaledVector(vB, -back)
    const k = this.snapCamera ? 1 : 1 - Math.exp(-8 * dt)
    this.camera.position.lerp(vC, k)
    vD.subVectors(this.camera.position, this.pos)
    if (vD.dot(vB) > -1.2) this.camera.position.copy(this.pos).addScaledVector(vB, -back).addScaledVector(vA, lift)
    this.camera.up.copy(vA) // yüzeyde yukarı = gezegenin normali; gezegenin yanında kamera yan yatmaz
    vE.copy(this.pos).addScaledVector(vA, 1.15).addScaledVector(vB, 0.4)
    const tilt = this.lookPitch - FOOT_PITCH0
    if (Math.abs(tilt) > 0.005) {
      // Bakış eğimi: karakterin omzunun üstünden yukarı (gökyüzü) ya da aşağı; varsayılandan sürekli döner.
      vF.subVectors(vE, this.camera.position).normalize()
      vG.crossVectors(vF, vA).normalize()
      vF.applyAxisAngle(vG, tilt)
      vE.copy(this.camera.position).addScaledVector(vF, 8)
    }
    this.camera.lookAt(vE)
    this.snapCamera = false
    const target = 64
    this.camera.fov += (target - this.camera.fov) * (1 - Math.exp(-6 * dt))
    this.camera.updateProjectionMatrix()
  }

  /** Gezegende kalan Ağa sayısı (gezegen kimliğine göre 1 ya da 2; yenilenler bir daha doğmaz). */
  agaLeft = new Map<string, number>()
  /* ---------- Ağa taşları ----------
     Ağa 2–3 sn'de bir taş atar: sana, ekibine ya da yakındaki başka bir ırkın birimine. Taş yay çizer,
     düştüğü yerde biraz can götürür (basit yaratık: hasar düşük). Gemideyken de alçaktan geçersen yerden atarlar. */
  stones: { mesh: Mesh; from: Vector3; to: Vector3; t: number; dur: number; target: Unit | 'player' | 'ship'; planet: Planet | null; arc: number }[] = []
  private stoneGeo: BufferGeometry | null = null
  private stoneMat: MeshStandardMaterial | null = null
  private agaTarget(local: Local, planet: Planet, gap: number): Unit | 'player' | null {
    if (gap < 42 && this.layer === 'foot') return 'player'
    let best: Unit | null = null
    let bd = 34
    for (const u of this.units) {
      if (!u.alive) continue
      const d = this.arc(u.dir, local.home, planet.def.radius)
      if (d < bd) {
        bd = d
        best = u
      }
    }
    return best
  }
  private stoneMesh() {
    this.stoneGeo ??= new IcosahedronGeometry(0.32, 0)
    this.stoneMat ??= new MeshStandardMaterial({ color: 0x7a6a58, roughness: 0.95, flatShading: true })
    const m = new Mesh(this.stoneGeo, this.stoneMat)
    m.userData.keep = true
    this.stoneGeo.userData.keep = true
    return m
  }
  private throwStone(local: Local, planet: Planet, target: Unit | 'player') {
    const from = local.root.position.clone().addScaledVector(local.home, 1.6)
    const to = target === 'player' ? this.pos.clone() : target.root.position.clone()
    const mesh = this.stoneMesh()
    mesh.position.copy(from)
    this.mapRoot.add(mesh)
    const dist = from.distanceTo(to)
    this.stones.push({ mesh, from, to, t: 0, dur: clamp(dist / 16, 0.45, 1.6), target, planet, arc: Math.min(6, 1.5 + dist * 0.18) })
    if (local.root.userData.form === 'goldKeyBoss') this.audio.sample('anahtar-bagirma', clamp(this.earGain(local.root.position) * 1.4, 0.25, 1.3), 3)
    else this.audio.sample('aga-vurus', clamp(this.earGain(local.root.position) * 1.4, 0.25, 1.3))
  }
  /** Test kancası: odak gezegendeki Ağaların yüzeyden yüksekliği ve gemiyi görüp görmediği. */
  orbitAgaInfo() {
    const planet = this.focusPlanet
    if (!planet) return []
    return this.locals.filter((l) => l.alive && l.boss).map((l) => ({ alt: l.root.position.distanceTo(planet.pos) - planet.def.radius - 1.05, see: this.pos.clone().sub(l.root.position).normalize().dot(l.home) }))
  }
  private updateStones(dt: number) {
    for (const s of this.stones) {
      s.t += dt / s.dur
      const k = Math.min(1, s.t)
      // Gemiye atılan taş geminin peşinden gider (yavaş, kaçılabilir).
      if (s.target === 'ship') s.to.lerp(this.pos, Math.min(1, dt * 1.2))
      s.mesh.position.copy(s.from).lerp(s.to, k)
      if (s.arc > 0 && s.planet) {
        vO3.copy(s.mesh.position).sub(s.planet.pos).normalize()
        s.mesh.position.addScaledVector(vO3, Math.sin(k * Math.PI) * s.arc)
      }
      s.mesh.rotation.x += dt * 9
      s.mesh.rotation.y += dt * 7
      if (k < 1) continue
      s.t = 2
      if (s.target === 'player') {
        if (this.layer === 'foot' && this.pos.distanceTo(s.to) < 2.6) this.footHurt(this.isHome() ? 2 : 4)
      } else if (s.target === 'ship') {
        if (this.layer === 'ship' && this.pos.distanceTo(s.mesh.position) < 7) {
          this.hurtPlayer(3)
          this.toast(this.focusPlanet?.def.id === 'jupiter' ? 'Altın Anahtarlar yerden taş atıyor! Alçaktan geçme ya da in ve Büyük Anahtar\'ı yen.' : 'Garibanlar yerden taş atıyor! Alçaktan geçme ya da in ve Ağalarını yen.')
        }
      } else if (s.target.alive && s.planet && s.target.root.position.distanceTo(s.to) < 3) {
        this.hitUnit(s.target, 4, s.target.dir, s.planet, false, 'local', 'Ağa taşı')
      }
      this.spawnBoom(s.mesh.position, 0.25, 0xb8a080)
    }
    for (const s of this.stones) if (s.t >= 2) s.mesh.removeFromParent()
    this.stones = this.stones.filter((s) => s.t < 2)
  }
  private clearStones() {
    for (const s of this.stones) s.mesh.removeFromParent()
    this.stones = []
  }

  /** Garibanların kataloğu ilk inişte bir kez gösterilir. */
  garibanSeen = false

  agaLeftOf(id: string) {
    return this.agaLeft.get(id) ?? (hashSeed(`aga:${id}`) % 3 === 0 ? 2 : 1)
  }
  private updateLocals(dt: number) {
    const planet = this.focusPlanet
    if (!planet) return
    this.updateStones(dt)
    const R = planet.def.radius
    const onFoot = this.layer === 'foot' && this.footPlanet === planet
    vA.copy(this.pos).sub(planet.pos)
    const alt = vA.length() - R
    vA.normalize()
    // Gemideyken uzaktan da seçilsinler: yükseldikçe biraz irileşirler (yerde gerçek boyda).
    const grow = onFoot ? 1 : clamp(1 + alt / 70, 1, 3)
    // Gemiyi görme: alçaktaysan (260) ve kampın ufkundaysan.
    const shipSeen = !onFoot && this.layer === 'ship' && alt < 260 && !(this.silent && this.vis < 20)
    for (const local of this.locals) {
      if (!local.alive) continue
      // Gemideyken gezegen döner: konum gezegene sabit yönden yeniden hesaplanır (yerde dönüş durur).
      if (!onFoot) this.worldDir(local.ldir, planet, local.home)
      local.phase += dt
      local.cool = Math.max(0, local.cool - dt)
      local.alertT = Math.max(0, (local.alertT ?? 0) - dt)
      const gap = Math.acos(clamp(local.home.dot(vA), -1, 1)) * R
      const peaceful = Boolean(planet.def.home && this.isHome()) || local.friendly
      let engaged = false
      let moved = false
      // Karakol kurmaya gelen başka ırkın askerleri: Garibanlar (sana daha yakın değilse) onlara saldırır.
      const rv = peaceful ? null : this.raiderNear(local, R)
      const vsRaider = Boolean(rv && !(onFoot && gap < 40 && gap < rv.d))
      if (rv && vsRaider) {
        engaged = true
        const tu = rv.u
        if (local.boss) {
          local.stoneT = (local.stoneT ?? 2) - dt
          if (rv.d > 14) {
            this.slideToward(local.home, tu.dir, 4 * dt, R)
            moved = true
          } else if ((local.stoneT ?? 0) <= 0) {
            local.stoneT = 2.3 + Math.random() * 0.8
            local.attack = 0.4
            this.throwStone(local, planet, tu)
          }
        } else if (rv.d > 2.6) {
          this.slideToward(local.home, tu.dir, Math.min(rv.d - 2.4, 6.5 * dt), R)
          moved = true
        } else if (local.cool <= 0) {
          local.cool = 1.3
          local.attack = 0.35
          this.attackSound(local.rig, local.root.position, 0.7)
          this.botHit(tu, 4, planet)
        }
      } else if (onFoot) {
        // Gemini kovalarken indiysen yarıda bırakıp kampa dönmezler: indiğin yere doğru gelmeyi sürdürürler.
        // İndiğini duyan oba (iniş anında tetikte) gezegenin neresinde olursa olsun sana gelir.
        const alert = (local.alertT ?? 0) > 0
        engaged = !peaceful && (gap < 40 || alert)
        if (engaged) local.alertT = Math.max(local.alertT ?? 0, 6)
        // Ağa uzak durur (7–14 birim) ve taş atar; yakına gelirsen geri çekilir.
        if (local.boss && !peaceful) {
          engaged = gap < 80 || alert
          if (gap < 7) this.slideToward(local.home, vF.copy(local.home).multiplyScalar(2).sub(vA).normalize(), 3.2 * dt, R)
          else if (gap > 14 && (gap < 80 || alert)) this.slideToward(local.home, vA, (gap > 60 ? 9 : 4.5) * dt, R)
          moved = engaged
          local.stoneT = (local.stoneT ?? 2.5) - dt
          if ((local.stoneT ?? 0) <= 0) {
            const target = this.agaTarget(local, planet, gap)
            if (target) {
              local.stoneT = 2.3 + Math.random() * 0.8
              local.attack = 0.4
              this.throwStone(local, planet, target)
            } else local.stoneT = 0.6
          }
        } else if (engaged && gap > 2.5) {
          // Uzaktaysa koşar (gezegenin öbür yüzünden de gelirler).
          this.slideToward(local.home, vA, Math.min(gap - 2.4, (gap > 60 ? 11 : 6.5) * dt), R)
          moved = true
        } else if (peaceful && gap < 9 && gap > 2.5) local.home.lerp(vA, 1 - Math.exp(-1.5 * dt)).normalize()
        if (!peaceful && !local.boss && gap < 3.1 && local.cool <= 0) {
          local.cool = 1.25
          local.attack = 0.35
          // Havadaysan zıplayıp vurur.
          if (this.footAlt > 1.6) local.jumpT = 0.6
          this.attackSound(local.rig, local.root.position)
          this.footHurt(this.isHome() ? 3 : 6)
        } else if (!peaceful && !local.boss && local.cool <= 0) {
          // Yerliler baskın ekibine de karşılık verir.
          for (const u of this.units) {
            if (!u.alive || !u.squad || this.arc(u.dir, local.home, R) > 3.1) continue
            local.cool = 1.4
            local.attack = 0.35
            this.attackSound(local.rig, local.root.position, 0.8)
            this.hitUnit(u, 4, local.home, planet, false, 'local', 'Yerli')
            break
          }
        }
      } else if (shipSeen && !peaceful && gap < 170) {
        // Gemi tepeden geçiyor: Garibanlar altına koşar (yetişemezler ama kovalarlar), Ağa taş atar.
        engaged = true
        // Bütün obanın tetikte kalması: inersen de kovalamayı sürdürürler.
        for (const o of this.locals) if (o.alive) o.alertT = 30
        if (local.boss) {
          if (gap > 18) {
            this.slideToward(local.home, vA, 4.5 * dt, R)
            moved = true
          }
          local.stoneT = (local.stoneT ?? 2) - dt
          if ((local.stoneT ?? 0) <= 0) {
            vO2.copy(this.pos).sub(local.root.position)
            const d = vO2.length()
            if (d < 460 && vO2.dot(local.home) / d > 0.12) {
              local.stoneT = 2.3 + Math.random() * 0.8
              local.attack = 0.5
              this.throwShipStone(local, planet, alt)
            } else local.stoneT = 0.5
          }
        } else if (gap > 2.5) {
          this.slideToward(local.home, vA, Math.min(gap - 2.4, 6.5 * dt), R)
          moved = true
        }
        // Gemi alçakta ve yanındaysa zıplayıp vurmaya çalışır (bekleyip durmaz).
        if (!local.boss && gap < 6 && alt < 10 && local.cool <= 0) {
          local.cool = 1.3
          local.attack = 0.4
          local.jumpT = 0.6
          this.attackSound(local.rig, local.root.position, 0.9)
          if (local.root.position.distanceTo(this.pos) < 9) {
            this.hurtPlayer(2)
            this.hitMark = 0.12
          }
        }
      }
      if (!engaged && !moved) {
        // Boşta: kampının çevresinde kendi halinde dolaşır.
        const campW = this.worldDir(local.camp, planet, vG)
        if (!local.goal || this.arc(local.home, local.goal, R) < 1.2 || local.phase > 9 + (local.root.id % 5)) {
          local.goal ??= new Vector3()
          this.offsetDir(campW, Math.random() * Math.PI * 2, 2 + Math.random() * (local.boss ? 8 : 18), R, local.goal)
          local.phase = 0
        }
        if (this.arc(local.home, local.goal, R) > 1.2) {
          this.slideToward(local.home, local.goal, (local.boss ? 1.2 : 1.7) * dt, R)
          moved = true
        }
      }
      local.ldir.copy(this.toLocal(local.home, planet, vH))
      // Yerinde sallanma birim cinsinden: büyük gezegende yerli metrelerce kaymaz, yumruk ıskalamaz.
      vC.copy(local.home).applyAxisAngle(local.axis, (Math.sin(local.phase) * (local.rig.style === 'waddle' ? 1.2 : 0.5)) / R).normalize()
      local.jumpT = Math.max(0, (local.jumpT ?? 0) - dt)
      const hop = local.jumpT > 0 ? Math.sin((1 - local.jumpT / 0.6) * Math.PI) * 3.2 : 0
      local.root.position.copy(planet.pos).addScaledVector(vC, R + 1.05 + hop)
      local.root.scale.setScalar(local.base * grow)
      // Yüzü: kovalıyorsa sana/gemine, boştaysa yürüdüğü yere.
      const face = vsRaider && rv ? rv.u.dir : engaged || !local.goal ? vA : local.goal
      const toward = vD.copy(face).addScaledVector(vC, -face.dot(vC))
      if (toward.lengthSq() > 1e-6) {
        toward.normalize()
        const right = vE.crossVectors(vC, toward)
        if (right.lengthSq() > 1e-6) {
          right.normalize()
          basis.makeBasis(right, vC, toward)
          local.root.quaternion.setFromRotationMatrix(basis)
        }
      }
      // Saldırı animasyonu vuruş anında başlar (local.cool sıfırlandığında); burada yalnız söner.
      local.attack = Math.max(0, local.attack - dt)
      const pace = local.rig.style === 'hop' ? 2.2 : local.rig.style === 'waddle' ? 1.1 : 1.6
      this.stepRig(local.rig, moved ? (engaged ? pace : pace * 0.5) : 0.3, hop > 0.2, local.attack)
    }
  }

  /** Ağa gemiye taş atar (gemideyken): taş elinden çıkar, gemiyi kovalar; isabet 3 hasar. */
  private throwShipStone(local: Local, planet: Planet, alt: number) {
    const from = local.root.position.clone().addScaledVector(local.home, local.root.scale.x * 1.8)
    const mesh = this.stoneMesh()
    mesh.scale.setScalar(clamp(local.root.scale.x / local.base, 1, 2.2))
    mesh.position.copy(from)
    this.mapRoot.add(mesh)
    this.stones.push({ mesh, from, to: this.pos.clone(), t: 0, dur: clamp(from.distanceTo(this.pos) / 90, 0.6, 2.6), target: 'ship', planet, arc: 0 })
    if (local.root.userData.form === 'goldKeyBoss') this.audio.sample('anahtar-bagirma', clamp(1 - alt / 300, 0.3, 1.2), 3)
    else this.audio.sample('aga-vurus', clamp(1 - alt / 300, 0.3, 1.2))
  }

  private tryPunch() {
    const planet = this.footPlanet
    const click = this.input.mouseDown && !this.clickWas
    this.clickWas = this.input.mouseDown
    // Geliştirme artık yumrukla değil, ayrı tuşla (U / E): gemi yanında düşmanla dövüşürken menü açılmaz.
    void click
    void this.hostileNear
    const want = this.input.pressed('KeyF') || this.input.mouseDown || this.input.touchPunch
    if (!want || this.punchCd > 0 || !planet) return
    this.punchCd = 0.4
    this.punchT = 0.36
    this.attackSound(this.walkerRig, this.pos, 1.2)
    const trait = footTrait(this.originId)
    const dmg = Math.round(12 * trait.punch * (this.powerT > 0 ? 1.5 : 1) * this.skillDmgMul(true))
    const reach = 3.6 * trait.reach
    vJ.copy(this.pos).sub(planet.pos).normalize()
    let landed = this.mineDeposit(planet)
    for (const local of this.locals) {
      if (!local.alive || local.friendly) continue
      vK.subVectors(local.root.position, this.pos)
      const dist = vK.length()
      if (dist > reach || dist < 0.001) continue
      if (this.footForward.dot(vK.multiplyScalar(1 / dist)) < 0.15) continue
      landed = true
      this.hitLocal(local, dmg, planet, undefined, 'player')
    }
    for (const u of this.units.slice()) {
      if (!u.alive || u.faction === this.originId) continue
      vK.subVectors(u.root.position, this.pos)
      const dist = vK.length()
      if (dist > reach + u.spec.radius || dist < 0.001) continue
      if (this.footForward.dot(vK.multiplyScalar(1 / dist)) < 0.1) continue
      // Barıştaki ırkın askerine vurursan barış bozulur.
      this.breakPeace(u.faction)
      landed = true
      this.hitUnit(u, dmg, vJ, planet, true, 'player')
    }
    // Düşman üssünün taretleri ve çekirdeği de yumrukla yıkılır.
    const c = this.colonyHere(planet)
    if (c && !this.mine(c)) {
      for (const t of c.turrets.slice()) {
        if (!t.alive) continue
        this.surfacePos(this.worldDir(t.dir, planet, vL), planet, 1, vK)
        if (vK.distanceTo(this.pos) < reach + TURRET_RADIUS) this.breakPeace(c.owner)
        vK.sub(this.pos)
        const dist = vK.length()
        if (dist > reach + TURRET_RADIUS || dist < 0.001) continue
        if (this.footForward.dot(vK.multiplyScalar(1 / dist)) < 0.1) continue
        landed = true
        t.hull -= dmg
        this.besiege(c.planetId)
        this.surfacePos(vL, planet, 1.6, vM)
        this.impact(vM, dmg, null, 0xffb15a, vL, 'player')
        if (t.hull <= 0) this.destroyTurret(c, t, planet)
      }
      this.surfacePos(this.worldDir(c.dir, planet, vL), planet, 1, vK)
      vK.sub(this.pos)
      const dist = vK.length()
      const coreR = CORE_RADIUS + 0.25 * (c.level - 1) + 0.8
      // Anıt geniş: gövdesinin herhangi bir parçasına (çarpışma bloklarına) dokunuyorsan çekirdeğe vurursun.
      const meL = this.toLocal(vO1.copy(this.pos).sub(planet.pos).normalize(), planet, new Vector3())
      const R0 = planet.def.radius
      const touching = ((c.core?.userData.blocks as { dir: Vector3; r: number }[] | undefined) ?? []).some((b) => this.arc(meL, b.dir, R0) <= b.r + reach)
      if (dist > 0.001 && ((dist < reach + coreR && this.footForward.dot(vK.multiplyScalar(1 / dist)) > -0.35) || touching)) {
        this.breakPeace(c.owner)
        landed = true
        c.hull -= dmg
        this.besiege(c.planetId)
        this.surfacePos(vL, planet, 2.4, vM)
        this.impact(vM, dmg, null, 0xffe2b0, vL, 'player')
        this.paintCoreBar(c)
        if (c.hull <= 0) {
          this.spawnBoom(vM, 2.4, 0xffa060)
          this.dropLoot(vO2.copy(vM).addScaledVector(vL, 10), 30 + c.level * 25, 6)
          this.baseLost(c, planet, null)
          this.swing.play(true)
          return
        }
      }
    }
    this.swing.play(landed)
    this.audio.punch(landed)
  }

  private bookmark() {
    let slot = this.returns[this.universeId]
    if (!slot) {
      slot = { pos: new Vector3(), vel: new Vector3(), quat: new Quaternion() }
      this.returns[this.universeId] = slot
    }
    slot.pos.copy(this.pos)
    slot.vel.copy(this.vel)
    slot.quat.copy(this.quat)
    for (const hole of this.holes) {
      if (hole.kind !== 'worm') continue
      if (slot.pos.distanceTo(hole.pos) < 42) {
        vA.copy(slot.pos).sub(hole.pos)
        if (vA.lengthSq() < 1) vA.set(0, 26, 52)
        vA.setLength(54)
        slot.pos.copy(hole.pos).add(vA)
      }
    }
    this.mirrorRun()
  }

  private escapeThroats() {
    for (const hole of this.holes) {
      if (hole.kind !== 'worm') continue
      if (this.pos.distanceTo(hole.pos) < 36) {
        vA.copy(this.pos).sub(hole.pos)
        if (vA.lengthSq() < 1) vA.set(0, 20, 48)
        vA.setLength(48)
        this.pos.copy(hole.pos).add(vA)
      }
    }
  }

  private mirrorRun() {
    this.saveGame()
    const returns: Record<string, { pos: number[]; vel: number[]; quat: number[] }> = {}
    for (const id of Object.keys(this.returns) as UniId[]) {
      const slot = this.returns[id]
      if (!slot) continue
      returns[id] = {
        pos: [slot.pos.x, slot.pos.y, slot.pos.z],
        vel: [slot.vel.x, slot.vel.y, slot.vel.z],
        quat: [slot.quat.x, slot.quat.y, slot.quat.z, slot.quat.w],
      }
    }
    writeRun({
      origin: this.originId,
      weapon: this.weapon,
      hull: this.hull,
      shield: this.shield,
      cd1: this.cd1,
      cd2: this.cd2,
      universe: this.universeId,
      returns,
    })
  }

  private openEnemyGate(e: Enemy) {
    const slot = this.enemyGates.find((gate) => !gate.alive)
    if (!slot) return
    const order: UniId[] = ['avlu', 'kizil', 'soluk', 'marskol', 'proxima', 'alpha', 'trappist', 'k218', 'kepler186', 'gliese', 'kepler452', 'gunes']
    const next = order[(order.indexOf(this.universeId) + 1) % order.length]
    vA.crossVectors(WORLD_UP, vB.subVectors(this.pos, e.pos).normalize())
    if (vA.lengthSq() < 1e-4) vA.set(1, 0, 0)
    vA.normalize()
    slot.owner = e
    slot.to = next
    slot.pos.copy(e.pos).addScaledVector(vA, 14)
    slot.life = 7
    slot.alive = true
    slot.brought = false
    slot.mesh.visible = true
    slot.mesh.position.copy(slot.pos)
    const label = slot.mesh.getObjectByName('label')
    if (label) paintLabel(label as Sprite, `→ ${UNIVERSES[slot.to].name}`)
    if (Math.random() < 0.55) this.bringThrough(slot)
    this.audio.warning()
  }

  private bringThrough(gate: Gate) {
    if (gate.brought) return
    gate.brought = true
    if (this.enemies.filter((e) => e.alive).length >= 8) return
    this.spawnMinion(gate.pos)
  }

  private spawnMinion(at: Vector3) {
    const visual = buildCuteAlien(1, 0.9)
    const e: Enemy = {
      root: visual.root,
      pos: at.clone().add(new Vector3(5, 1.5, 3)),
      vel: new Vector3(),
      quat: new Quaternion(),
      hullMax: 28,
      hull: 28,
      shieldMax: 8,
      shield: 8,
      cool: 1.2,
      strafe: 1,
      strafeT: 1,
      alive: true,
      threat: 1,
      stun: 0,
      flashT: 0,
      human: false,
      attack: 'bolt',
      giant: false,
      scale: 0.9,
      weak: null,
      bar: null,
      bodyFlash: () => {
        visual.bodyMat.emissiveIntensity = 1.6
      },
    }
    e.root.position.copy(e.pos)
    this.combatRoot.add(e.root)
    this.enemies.push(e)
  }

  private updateGates(dt: number) {
    for (const gate of this.enemyGates) {
      if (!gate.alive) continue
      gate.life -= dt
      gate.mesh.visible = gate.life > 0
      gate.mesh.position.copy(gate.pos)
      gate.mesh.rotation.y += dt * 0.8
      if (gate.life <= 0) {
        gate.alive = false
        gate.owner = null
        continue
      }
      const owner = gate.owner
      if (owner?.alive && owner.pos.distanceTo(gate.pos) < 11) {
        this.bringThrough(gate)
        owner.alive = false
        owner.root.visible = false
        gate.owner = null
        if (this.skirmish && this.enemies.every((e) => !e.alive)) this.winCombat()
      }
      if (this.pos.distanceTo(gate.pos) < 6.5 && this.transitionLock <= 0 && !this.fading) {
        this.transit(gate.to)
        return
      }
    }
  }

  /* ---------- Üs savunması, koloniler, türler ve yüzey dövüşü ---------- */

  private colonyHere(planet: Planet | null = this.footPlanet) {
    return planet ? (this.colonies[planet.def.id] ?? null) : null
  }

  private arc(a: Vector3, b: Vector3, radius: number) {
    return Math.acos(clamp(a.dot(b), -1, 1)) * radius
  }

  /** `dir` birim yönünü `from` yönünden uzağa, büyük daire boyunca `dist` kadar kaydırır. */
  private slideAway(dir: Vector3, from: Vector3, dist: number, radius: number) {
    vH.copy(dir).multiplyScalar(dir.dot(from)).sub(from)
    if (vH.lengthSq() < 1e-8) {
      vH.crossVectors(dir, AXIS_X)
      if (vH.lengthSq() < 1e-6) vH.crossVectors(dir, AXIS_Y)
    }
    vH.normalize()
    const phi = dist / radius
    dir.multiplyScalar(Math.cos(phi)).addScaledVector(vH, Math.sin(phi)).normalize()
  }

  /** `dir`'i `target` yönüne doğru büyük daire boyunca `dist` kadar ilerletir (aşmaz). */
  private slideToward(dir: Vector3, target: Vector3, dist: number, radius: number) {
    vH.copy(target).addScaledVector(dir, -dir.dot(target))
    if (vH.lengthSq() < 1e-10) return
    vH.normalize()
    const phi = Math.min(dist / radius, Math.acos(clamp(dir.dot(target), -1, 1)))
    dir.multiplyScalar(Math.cos(phi)).addScaledVector(vH, Math.sin(phi)).normalize()
  }

  private worldDir(local: Vector3, planet: Planet, out: Vector3) {
    return out.copy(local).applyQuaternion(planet.mesh.quaternion).normalize()
  }

  private surfacePos(dir: Vector3, planet: Planet, lift: number, out: Vector3) {
    return out.copy(planet.pos).addScaledVector(dir, planet.def.radius + lift)
  }

  private stand(obj: Group, dir: Vector3, radius: number, lift = 0) {
    obj.position.copy(dir).multiplyScalar(radius + lift)
    vH.copy(AXIS_Y).cross(dir)
    if (vH.lengthSq() < 1e-6) vH.set(1, 0, 0)
    vH.normalize()
    vI.crossVectors(vH, dir).normalize()
    obj.quaternion.setFromRotationMatrix(basis.makeBasis(vH, dir, vI))
  }

  private detachColony(c: Colony) {
    const planet = this.planets.find((p) => p.def.id === c.planetId)
    if (planet) for (const f of planet.features) if (f.obj.userData.hiddenBy === c.planetId) f.obj.visible = true
    if (c.root) {
      c.root.removeFromParent()
      this.disposeMats(c.root)
    }
    c.root = null
    c.core = null
    for (const t of c.turrets) {
      t.root = new Group()
      t.head = new Group()
    }
  }

  private clearColonies() {
    for (const c of Object.values(this.colonies)) this.detachColony(c)
    this.colonies = {}
    this.incomeAcc = 0
  }

  private buildTurretMesh(c: Colony, kind: TurretKind = 'kara', lvl = 1) {
    const look = originLook(c.owner)
    return buildTurret(look.form, look.body ?? 0x8a8f9c, kind, lvl)
  }

  private attachColony(c: Colony, planet: Planet) {
    this.detachColony(c)
    const R = planet.def.radius
    const root = new Group()
    root.scale.setScalar(1 / R)
    planet.mesh.add(root)
    c.root = root
    const core = this.buildCoreMesh(c, R)
    this.stand(core, c.dir, R)
    root.add(core)
    c.core = core
    core.userData.blocks = this.coreFootprint(core, R)
    {
      let ext = 0
      for (const b of core.userData.blocks as { dir: Vector3; r: number }[]) ext = Math.max(ext, this.arc(b.dir, c.dir, R) + b.r)
      core.userData.reach = ext + 4.5
    }
    // Üssün dibindeki büyük doğal yapıları gizle (anıt ve taretlerle çakışmasın).
    for (const f of planet.features) {
      const near = f.dir.angleTo(c.dir) < 26 / R + f.r
      f.obj.visible = !near
      f.obj.userData.hiddenBy = near ? c.planetId : undefined
    }
    for (const t of c.turrets) {
      const m = this.buildTurretMesh(c, t.kind ?? 'kara', t.lvl ?? 1)
      t.root = m.root
      t.head = m.head
      this.stand(t.root, t.dir, R)
      root.add(t.root)
    }
    this.buildDistrict(c, planet, root)
    root.userData.garrisonOf = c.planetId
    this.pullDeposits(c, planet)
    // Üs kurulan gezegende yerli köyü (eski evler) görünmez: üs yerleşimin kendisi olur.
    if (planet.village) planet.village.visible = false
  }

  /** Yörüngeden görünen garnizon: üssün çevresinde nöbet tutan figürler (en çok 8). Gemiyle yaklaşınca
   *  üssün savunmasını görürsün; inince yerlerini gerçek askerler alır. */
  private buildGarrisonShow(c: Colony, planet: Planet, root: Group) {
    const R = planet.def.radius
    const g = new Group()
    // Yalnız gemiyle yaklaşınca bir kez kurulur (her koloni için baştan kurmak pahalı).
    g.name = 'garrison'
    const look = originLook(c.owner)
    const rigs: Rig[] = []
    const ring = ((c.core?.userData.reach as number | undefined) ?? 10) + 3
    for (let i = 0; i < 6; i++) {
      const rig = i % 3 === 0 ? buildCreature(look) : buildMinion(look)
      const dir = this.offsetDir(c.dir, (i / 6) * Math.PI * 2 + 0.3, ring + (i % 2) * 3, R, new Vector3())
      const up = dir.clone().normalize()
      const tangent = new Vector3(0, 1, 0).cross(up)
      if (tangent.lengthSq() < 1e-4) tangent.set(1, 0, 0)
      tangent.normalize()
      const bit = new Vector3().crossVectors(tangent, up).normalize()
      const size = 1.6
      rig.root.position.copy(up).multiplyScalar(R - FEET * size + 0.05)
      rig.root.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(tangent, up, bit))
      rig.root.scale.setScalar(size)
      rigs.push(rig)
      g.add(rig.root)
    }
    g.userData.rigs = rigs
    g.visible = false
    root.add(g)
    root.userData.garrison = g
    return g
  }

  /** Üssün yakınında hep birkaç yatak olsun: en yakın yataklar uzaktaysa 25–45 birim ötesine taşınır
   *  (işçiler ve oyuncu kaynak için gezegenin öbür ucuna yürümesin). */
  private pullDeposits(c: Colony, planet: Planet) {
    const R = planet.def.radius
    const live = planet.deposits.filter((d) => d.left > 0)
    const near = live.filter((d) => this.arc(d.dir, c.dir, R) < 60).length
    if (near >= 3) return
    const far = live.filter((d) => this.arc(d.dir, c.dir, R) >= 60).sort((a, b) => this.arc(a.dir, c.dir, R) - this.arc(b.dir, c.dir, R))
    const want = Math.min(far.length, 4 - near)
    for (let i = 0; i < want; i++) {
      const d = far[i]
      const dist = Math.min(25 + i * 7, Math.PI * R * 0.45)
      this.offsetDir(c.dir, 1.9 + i * 1.57, dist, R, d.dir)
      d.obj.position.copy(d.dir).multiplyScalar(R - 0.2)
      vH.copy(AXIS_Y).cross(d.dir)
      if (vH.lengthSq() < 1e-6) vH.set(1, 0, 0)
      vH.normalize()
      vI.crossVectors(vH, d.dir).normalize()
      d.obj.quaternion.setFromRotationMatrix(basis.makeBasis(vH, d.dir, vI))
    }
  }

  /** Anıtın gerçek ayak izi: yere yakın her parçanın yatay sınırı bir engel dairesine dönüşür
   *  (ör. Dünya'nın cam kulesi çekirdekten uzağa taşıyor; eskiden içinden geçiliyordu). */
  private coreFootprint(core: Group, R: number) {
    core.updateMatrix()
    core.updateMatrixWorld(true)
    const inv = new Matrix4().copy(core.matrixWorld).invert()
    const rel = new Matrix4()
    const box = new Box3()
    const out: { dir: Vector3; r: number }[] = []
    core.traverse((o) => {
      const m = o as Mesh
      if (!m.isMesh || !m.geometry) return
      const mat = m.material as MeshBasicMaterial
      if (mat && mat.transparent && mat.opacity < 0.5) return
      if (!m.geometry.boundingBox) m.geometry.computeBoundingBox()
      rel.multiplyMatrices(inv, m.matrixWorld)
      box.copy(m.geometry.boundingBox as Box3).applyMatrix4(rel)
      if (box.min.y > 3.2 || box.max.y - box.min.y > 200) return
      if (box.max.y < 1.6) return // yassı zemin/meydan: üstünde yürünür
      const hx = (box.max.x - box.min.x) / 2
      const hz = (box.max.z - box.min.z) / 2
      const r = Math.max(hx, hz) * 0.92
      if (r < 0.5) return
      const cx = (box.max.x + box.min.x) / 2
      const cz = (box.max.z + box.min.z) / 2
      // Çekirdek yerel (x, z) → gezegen yerel yön.
      const p = new Vector3(cx, 0, cz).applyQuaternion(core.quaternion).add(core.position)
      out.push({ dir: p.normalize(), r })
    })
    out.sort((a, b) => b.r - a.r)
    void R
    return out.slice(0, 28)
  }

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

  private buildDistrict(c: Colony, planet: Planet, root: Group) {
    const R = planet.def.radius
    const list = Game.districtOf(c.level)
    const blocks: { dir: Vector3; r: number }[] = []
    root.userData.blocks = blocks
    const form = originLook(c.owner).form
    const tint = originLook(c.owner).body ?? 0x8a8f9c
    list.forEach((b, i) => {
      const bearing = (i / list.length) * Math.PI * 2 + 0.4
      const ring = b.kind === 'ev' ? 15 + (i % 2) * 3 : 13
      const dir = this.offsetDir(c.dir, bearing, ring, R, new Vector3())
      blocks.push({ dir, r: b.kind === 'ev' ? 2.2 : 2.6 })
      let g: Group
      if (b.kind === 'ev') {
        g = buildDwelling(form, tint, i)
        g.scale.setScalar(1.35)
      } else {
        g = new Group()
        const hall = buildDwelling(form, tint, i + 7)
        hall.scale.setScalar(1.6)
        g.add(hall)
        const neon = new MeshBasicMaterial({ color: new Color(b.kind === 'kisla' ? 0xff6a4a : b.kind === 'atolye' ? 0x6af0ff : 0xffd76a).multiplyScalar(1.6) })
        neon.toneMapped = false
        if (b.kind === 'kisla') {
          const pole = new Mesh(new CylinderGeometry(0.06, 0.06, 5, 6), new MeshStandardMaterial({ color: 0x3a3f48 }))
          pole.position.set(1.8, 2.5, 0)
          const flag = new Mesh(new BoxGeometry(1.2, 0.7, 0.04), neon)
          flag.position.set(2.4, 4.5, 0)
          g.add(pole, flag)
        } else if (b.kind === 'atolye') {
          const gear = new Mesh(new TorusGeometry(0.8, 0.14, 6, 12), neon)
          gear.position.set(0, 4.2, 0)
          gear.name = 'spin'
          g.add(gear)
        } else {
          const tower = new Mesh(new CylinderGeometry(0.3, 0.5, 7, 6), new MeshStandardMaterial({ color: 0x4a4f58, metalness: 0.4 }))
          tower.position.set(1.6, 3.5, 0)
          const lamp = new Mesh(new SphereGeometry(0.45, 10, 8), neon)
          lamp.position.set(1.6, 7.2, 0)
          g.add(tower, lamp)
        }
      }
      g.position.copy(dir).multiplyScalar(R - 0.2)
      vH.copy(AXIS_Y).cross(dir)
      if (vH.lengthSq() < 1e-6) vH.set(1, 0, 0)
      vH.normalize()
      vI.crossVectors(vH, dir).normalize()
      g.quaternion.setFromRotationMatrix(basis.makeBasis(vH, dir, vI))
      g.name = `bina-${b.kind}`
      root.add(g)
    })
  }

  private attachColonies() {
    for (const c of Object.values(this.colonies)) {
      if (c.universe !== this.universeId) continue
      const planet = this.planets.find((p) => p.def.id === c.planetId)
      if (planet) this.attachColony(c, planet)
    }
  }

  private addTurret(c: Colony, planet: Planet, localDir: Vector3, kind: TurretKind = 'kara', lvl = 1) {
    const m = this.buildTurretMesh(c, kind, lvl)
    const t: Turret = { dir: localDir.clone().normalize(), root: m.root, head: m.head, cool: 0.6, hull: Math.round(TURRET_HULL * turretLvlMul(lvl)), alive: true, kind, lvl }
    this.stand(t.root, t.dir, planet.def.radius)
    c.root?.add(t.root)
    c.turrets.push(t)
    return t
  }

  private toLocal(worldDir: Vector3, planet: Planet, out: Vector3) {
    return out.copy(worldDir).applyQuaternion(qB.copy(planet.mesh.quaternion).invert()).normalize()
  }

  /** Çekirdekle etkileşim mesafesi: anıtın gerçek ayak izinin kenarından ~4 birim (büyük anıtlarda içine girilemiyor). */
  private coreReach(c: Colony) {
    const r = c.core?.userData.reach as number | undefined
    return Math.max(CORE_REACH, r ?? 0)
  }

  private coreDistance(c: Colony, planet: Planet) {
    this.worldDir(c.dir, planet, vJ)
    vK.copy(this.pos).sub(planet.pos).normalize()
    return this.arc(vJ, vK, planet.def.radius)
  }

  private impact(at: Vector3, dmg: number, rig: Rig | null, hex: number, up: Vector3, by: HitBy = 'player') {
    const near = at.distanceTo(this.camera.position) < 30
    vM.copy(at).addScaledVector(up, 1.0)
    this.sparks.burst(vM, hex, by === 'player' ? 9 : 5, 8, 0.95, up)
    // Gövde kısa süre sıcak bir renge döner (beyaz patlama yok; gemiden bakınca da göz almaz).
    if (rig) this.flash.flash(rig.root, 0xff8a5a, 0.12, this.layer === 'ship' ? 0.45 : 0.75)
    if (by !== 'player') {
      // Taret / birlik vuruşu: ekrana nişan karesi koyma, kamerayı sarsma; yakınsa küçük sayı ve kısık ses.
      if (near) {
        vL.copy(at).addScaledVector(up, 2.1)
        this.floatDamage(vL, dmg, 'hit soft', up)
        this.audio.hit(false, 0.35)
      }
      return
    }
    vL.copy(at).addScaledVector(up, 2.1)
    this.floatDamage(vL, dmg, 'hit', up)
    this.hitMark = 0.18
    this.trauma = Math.min(0.5, this.trauma + 0.06)
    this.audio.hit(false)
  }

  private footHurt(dmg: number) {
    if (this.god) return
    const planet = this.footPlanet
    dmg = Math.max(1, Math.round(dmg * this.skillGuardMul()))
    this.hitCd = Math.max(this.hitCd, 1)
    // Yaya hasarı karakterin canından düşer (gemi gövdesi ayrı).
    this.hp -= dmg
    if (this.hp <= 0) {
      this.knockedOut()
      return
    }
    this.hurtV = Math.max(this.hurtV, 0.55)
    this.trauma = Math.min(0.85, this.trauma + 0.25)
    if (planet) {
      vL.copy(this.pos).sub(planet.pos).normalize()
      vM.copy(this.pos).addScaledVector(vL, 2.3)
      this.floatDamage(vM, dmg, 'hurt', vL)
      vM.copy(this.pos).addScaledVector(vL, 1)
      this.sparks.burst(vM, 0xff6a4a, 8, 6, 0.9, vL)
    }
    this.flash.flash(this.walker, 0xff3a2a, 0.2)
    this.audio.hit(this.shield > 0)
  }

  private destroyTurret(c: Colony, t: Turret, planet: Planet) {
    t.alive = false
    this.surfacePos(this.worldDir(t.dir, planet, vJ), planet, 1.2, vM)
    this.sparks.burst(vM, 0xffa060, 16, 10, 1.3, vJ)
    this.spawnBoom(vM, 0.6, 0xffa060)
    t.root.removeFromParent()
    this.disposeMats(t.root)
    c.turrets = c.turrets.filter((x) => x !== t)
    this.audio.boom()
  }

  private paintCoreBar(c: Colony | null) {
    if (!c?.core) return
    const crystal = c.core.userData.crystal as Mesh | undefined
    if (crystal) crystal.rotation.y += 0.02
    spinLandmark(c.core, 1 / 60)
    // Seviye değiştiyse anıtı yeniden kur (büyür, yan yapılar eklenir).
    if (c.core.userData.level !== c.level) {
      const planet = this.planets.find((p) => p.def.id === c.planetId)
      if (planet) {
        this.attachColony(c, planet)
        return
      }
    }
    const bar = c.core.userData.bar as ReturnType<typeof buildBar> | undefined
    const last = c.core.userData.last as number
    const now = Math.round((c.hull / c.hullMax) * 100)
    if (bar && now !== last) {
      c.core.userData.last = now
      paintBar(bar.ctx, bar.tex, c.hull / c.hullMax, -1)
    }
  }

  private mine(c: Colony) {
    return c.owner === this.originId
  }

  private colonyCount() {
    return Object.values(this.colonies).filter((c) => this.mine(c) && c.founded).length
  }

  private colonyBonus() {
    return Math.min(0.6, this.colonyCount() * 0.1)
  }

  private hostileToPlayer(faction: string) {
    return faction !== this.originId && !friendly(this.rel[faction as OriginId])
  }

  /** Gezegenin yaşanabilirliği nüfus tavanını değiştirir: yeşil/okyanus dünyalar kalabalık, buz ve lav seyrek. */
  planetCapMul(planetId: string, system: UniId) {
    const def = UNIVERSES[system]?.planets.find((p) => p.id === planetId)
    if (!def) return 1
    const b = planetLook(def, system).biome
    const rich = b === 'earth' || b === 'ocean' || b === 'forest' ? 1.35 : b === 'ice' || b === 'lava' || b === 'dark' ? 0.8 : b === 'dwarf' ? 0.7 : 1
    const size = clamp(def.radius / (90 * PLANET_SIZE), 0.75, 1.3)
    return rich * size
  }

  capOf(c: Colony) {
    const base = settlerCap(c.level, c.turrets.length) * this.planetCapMul(c.planetId, c.universe)
    if (this.mine(c)) return Math.max(2, Math.round(base))
    // Güçlü ırkların üsleri kalabalık; ana üsler daha da kalabalık.
    const homeBase = Boolean(UNIVERSES[c.universe]?.planets.find((d) => d.id === c.planetId)?.home)
    return Math.max(2, Math.min(34, Math.round(base * this.tierMul(c.owner) * (homeBase ? 1.45 : 1))))
  }

  /** Eğitimdeki keşif gemisi komşu türden gelir (ilk solucan deliğinin arkasındaki ırk). */
  private scoutFaction(): OriginId {
    const home = homeSystem(this.originId)
    const to = UNIVERSES[home].holes.find((h) => h.kind === 'worm' && h.to)?.to as UniId | undefined
    const o = to ? ORIGINS.find((x) => homeSystem(x.id) === to) : undefined
    return o && o.id !== this.originId ? o.id : (ORIGINS.find((x) => x.id !== this.originId)?.id ?? 'mars')
  }


  spawnScout() {
    // Oyuncudan ~260 birim ötede, gezegenlerin dışında yavaşça dolaşır.
    const at = new Vector3()
    for (let k = 0; k < 12; k++) {
      const a = Math.random() * Math.PI * 2
      at.set(Math.cos(a), (Math.random() - 0.5) * 0.3, Math.sin(a)).multiplyScalar(260).add(this.pos)
      this.keepOutOfPlanets(at, 40)
      if (at.distanceTo(this.pos) > 200) break
    }
    const fleet = this.spawnFleet(1, 0.3, at, 'patrol')
    fleet.scout = true
    fleet.small = true
    fleet.faction = this.scoutFaction()
    fleet.orbit = 40
    fleet.center.copy(at)
    fleet.revealed = 12
    this.relOf(fleet.faction).known = true
    const who = factionName(fleet.faction)
    this.toast(`📡 Radar: ${who} keşif gemisi sisteminde dolaşıyor. Sessizce yaklaş ve vur!`)
    this.feed('📡', `${who} keşif gemisi radarda`, 'bad')
    this.audio.warning()
    return fleet
  }

  /** Birlikler hep gezegen yüzeyine dik durur: baktıkları yön korunur, "yukarı" yüzey normalidir.
   *  (Eskiden inişteki düzleme göre kalan yönelim yüzünden bazıları yan yatıyordu.) */
  private uprightUnits() {
    for (const u of this.units) {
      if (!u.alive) continue
      vO1.set(0, 0, 1).applyQuaternion(u.root.quaternion)
      vO1.addScaledVector(u.dir, -vO1.dot(u.dir))
      if (vO1.lengthSq() < 1e-6) {
        vO1.set(1, 0, 0).addScaledVector(u.dir, -u.dir.x)
        if (vO1.lengthSq() < 1e-6) vO1.set(0, 0, 1).addScaledVector(u.dir, -u.dir.z)
      }
      vO1.normalize()
      vO2.crossVectors(u.dir, vO1).normalize()
      basis.makeBasis(vO2, u.dir, vO1)
      u.root.quaternion.setFromRotationMatrix(basis)
    }
  }

  /** Etkin yetenekten gelen hasar çarpanı (Altın hale; Gölge adımında oyuncunun yumruğu). */
  skillDmgMul(player = false) {
    if (this.skillT <= 0) return 1
    const id = skillOf(this.originId).id
    if (id === 'halo') return 1.5
    if (id === 'shadow' && player) return 3
    return 1
  }

  skillGuardMul() {
    if (this.skillT <= 0) return 1
    const id = skillOf(this.originId).id
    return id === 'shell' ? 0.3 : id === 'halo' ? 0.7 : 1
  }

  /** Irk yeteneği: anlık alan etkisi ya da süreli güçlendirme. */
  private useSkill(planet: Planet) {
    const sk = skillOf(this.originId)
    if (this.skillCd > 0) {
      this.toast(`${sk.name} ${Math.ceil(this.skillCd)} sn sonra hazır.`)
      return
    }
    this.skillCd = sk.cd
    this.skillT = sk.dur
    const R = planet.def.radius
    const up = vFa.copy(this.pos).sub(planet.pos).normalize()
    this.audio.attackFx(sk.sound, 1.2)
    if (sk.id === 'quake' || sk.id === 'strike') this.audio.boom()
    this.audio.voice(this.originId, 'attack', 1.3)
    this.trauma = Math.min(0.9, this.trauma + (sk.id === 'quake' ? 0.7 : 0.25))
    if (sk.id === 'shadow') {
      // İleri ışınlan: yüzeyde bakılan yöne 10 birim.
      vFb.copy(up).addScaledVector(this.footForward, 0.5).normalize()
      this.slideToward(up, vFb, 10, R)
      this.pos.copy(planet.pos).addScaledVector(up, R + this.footAlt)
      this.sparks.burst(this.pos, sk.color, 12, 8, 1, up)
    }
    const myDir = vFa.copy(this.pos).sub(planet.pos).normalize()
    this.skillVisual(sk.id, planet, myDir.clone(), sk.color, sk.radius || 7, sk.dur)
    if (sk.radius > 0) {
      for (const u of this.units.slice()) {
        if (!u.alive || !this.hostileToPlayer(u.faction)) continue
        if (this.arc(u.dir, myDir, R) > sk.radius) continue
        if (sk.id === 'mind' || sk.id === 'roots' || sk.id === 'lullaby') u.cool = Math.max(u.cool, sk.id === 'roots' ? 3 : 4)
        if (sk.id === 'roots' || sk.id === 'lullaby') u.attack = 0
        if (sk.id === 'tide') this.slideAway(u.dir, myDir, 8, R)
        if (sk.dmg) this.hitUnit(u, sk.dmg, myDir, planet, true, 'player')
      }
      for (const l of this.locals) {
        if (!l.alive || l.friendly) continue
        if (this.arc(l.home, myDir, R) > sk.radius) continue
        if (sk.id === 'mind' || sk.id === 'roots' || sk.id === 'lullaby') l.cool = Math.max(l.cool, 4)
        if (sk.id === 'tide') this.slideAway(l.home, myDir, 6, R)
        if (sk.dmg) this.hitLocal(l, sk.dmg, planet, myDir, 'player')
      }
    }
    if (sk.id === 'lullaby') {
      // Ninni: esneyen dev kafa; sen ve ekibin biraz dinlenirsiniz.
      this.hp = Math.min(this.hpMax, this.hp + this.hpMax * 0.15)
      for (const u of this.units) if (u.alive && (u.squad || (!u.invader && u.faction === this.originId))) u.hull = Math.min(u.hullMax, u.hull + u.hullMax * 0.2)
    }
    if (sk.id === 'tide' || sk.id === 'roots') {
      this.hull = Math.min(this.hullMax, this.hull + this.hullMax * 0.25)
      this.shield = Math.min(this.shieldMax, this.shield + this.shieldMax * 0.4)
      for (const u of this.units) if (u.alive && (u.squad || (!u.invader && u.faction === this.originId))) u.hull = Math.min(u.hullMax, u.hull + u.hullMax * 0.4)
    }
    if (sk.id === 'strike') {
      // Üç ışın gökten iner.
      // Işınlar kameranın önüne değil karakterin önüne iner (kamerayı kör etmesin).
      vO1.crossVectors(myDir, this.footForward).normalize()
      for (let i = 0; i < 3; i++) {
        vFb.copy(myDir).addScaledVector(this.footForward, 7 / R).addScaledVector(vO1, ((i - 1) * 4.5) / R).normalize()
        this.surfacePos(vFb, planet, 0.5, vM)
        vL.copy(vM).addScaledVector(vFb, 60)
        this.tracers.fire(vL, vM, sk.color, 0.12, 0.35)
        this.sparks.burst(vM, sk.color, 8, 7, 1, vFb)
        const at = vM.clone()
        const up = vFb.clone()
        window.setTimeout(() => {
          this.fx.column(at, up, sk.color, 40, 1.2, 0.5)
          this.fx.explosion(at, 0xffa050, 1.6, up)
          this.audio.boom()
        }, 120 + i * 140)
      }
    }
    this.feed('✦', `${sk.name}${sk.dur ? ` (${sk.dur} sn)` : ''}`, 'good')
    this.questEvent('skill')
    // Ekranda adı ve ne yaptığı: ilk kullanımda uzun anlatım, sonra kısa.
    const hits = sk.radius > 0 ? this.units.filter((u) => u.alive && this.hostileToPlayer(u.faction) && this.arc(u.dir, myDir, R) <= sk.radius).length : 0
    const first = !this.skillShown
    this.skillShown = true
    const what = `${sk.blurb}${sk.radius ? ` · etki alanı ${sk.radius} m` : ''}${sk.dmg ? ` · ${sk.dmg} hasar` : ''}${sk.radius ? ` · ${hits} düşman etkilendi` : ''} · bekleme ${sk.cd} sn`
    this.skillBanner(sk.name, first ? `${what}. Ekibindeki kahramanlar da savaşta bu yeteneği kendiliğinden kullanır.` : what, sk.color, first ? 5 : 1.8)
  }
  private skillShown = false
  private skillBannerT = 0
  private skillBanner(name: string, text: string, color: number, sec: number) {
    const el = document.getElementById('skill-banner')
    if (!el) return
    this.domSet('skill-banner-name', name)
    this.domSet('skill-banner-text', text)
    el.style.setProperty('--skill', `#${color.toString(16).padStart(6, '0')}`)
    el.classList.remove('hidden')
    // Animasyonu yeniden başlat.
    el.style.animation = 'none'
    void el.offsetWidth
    el.style.animation = ''
    window.clearTimeout(this.skillBannerT)
    this.skillBannerT = window.setTimeout(() => el.classList.add('hidden'), sec * 1000)
  }

  /** Ekipteki kahramanlar savaşta ırk yeteneğini kendiliğinden kullanır (yakında düşman varken, 14–20 sn'de bir). */
  private squadSkillT = 6
  private squadSkill(planet: Planet, dt: number) {
    this.squadSkillT -= dt
    if (this.squadSkillT > 0) return
    this.squadSkillT = 14 + Math.random() * 6
    const R = planet.def.radius
    const heroes = this.units.filter((u) => u.alive && u.squad && (isHero(u.kind) || u.kind === 'commander'))
    for (const h of heroes) {
      const sk = skillOf(h.faction)
      const rad = Math.max(7, sk.radius || 9)
      const foes = this.units.filter((u) => u.alive && this.hostileToPlayer(u.faction) && this.arc(u.dir, h.dir, R) <= rad)
      if (!foes.length) continue
      const at = h.root.position
      this.skillVisual(sk.id, planet, h.dir.clone(), sk.color, rad, Math.min(3, sk.dur || 1.5))
      this.fx.ring(at, h.dir, sk.color, rad, 0.9, 0.08)
      this.audio.attackFx(sk.sound, 0.9 * this.earGain(at))
      const dmg = Math.round((sk.dmg || 18) * 0.6)
      for (const u of foes) {
        if (sk.id === 'mind' || sk.id === 'roots' || sk.id === 'lullaby') u.cool = Math.max(u.cool, 3)
        if (sk.id === 'tide') this.slideAway(u.dir, h.dir, 6, R)
        this.hitUnit(u, dmg, h.dir, planet, true, 'unit', this.unitLabel(h))
      }
      if (sk.id === 'tide' || sk.id === 'roots' || sk.id === 'halo' || sk.id === 'shell' || sk.id === 'lullaby') for (const u of this.units) if (u.alive && u.squad) u.hull = Math.min(u.hullMax, u.hull + u.hullMax * 0.2)
      this.feed('✦', `${this.unitLabel(h)}: ${sk.name} (${foes.length} düşman)`, 'good')
      this.skillBanner(sk.name, `${this.unitLabel(h)} yeteneğini kullandı · ${foes.length} düşman`, sk.color, 1.6)
      break
    }
  }

  /** Irk yeteneklerinin görünümü: her biri kendi efekt dizisi (yarıklar, kubbe, sütun, kristal fırtınası...). */
  private skillVisual(id: string, planet: Planet, up: Vector3, color: number, radius: number, dur: number) {
    const at = this.surfacePos(up, planet, 0.2, new Vector3())
    const fx = this.fx
    switch (id) {
      case 'quake':
        // Golem yere vurur: yarıklar açılır, kayalar fırlar, toz bulutu yükselir, iki şok dalgası.
        this.punchT = 0.36
        this.jumpBuf = 6
        fx.cracks(at, up, 0xff5a1a, radius, 1.8)
        fx.debris(at, up, 0x3a2418, 18, 11, 1.4, 'rock')
        fx.debris(at, up, 0xff6a2a, 8, 9, 1.0, 'rock', true)
        fx.puff(at, 0x6a4a34, 12, 3.2, 1.8, up)
        fx.ring(at, up, 0xff7a3a, radius, 0.55, 0.1)
        window.setTimeout(() => fx.ring(at, up, 0xffb060, radius * 1.3, 0.7, 0.05), 180)
        break
      case 'strike':
        fx.ring(at, up, color, 6, 0.4)
        break
      case 'shell':
        fx.dome(this.pos, up, color, 3.4, dur)
        fx.ring(at, up, color, 5, 0.5)
        break
      case 'shadow':
        fx.puff(at, 0x1a0a14, 10, 2.2, 1.0, up)
        fx.puff(at, 0xff2a6a, 6, 1.4, 0.6, up, true)
        fx.ring(at, up, color, 6, 0.4)
        break
      case 'lullaby':
        // Ninni: dev kafa esner; pembe yumuşak dalgalar ve uçuşan uyku baloncukları (Z).
        fx.wave(this.pos, color, radius, 1.1)
        fx.ring(at, up, color, radius, 1.0, 0.06)
        window.setTimeout(() => fx.ring(at, up, 0xfff0f6, radius * 0.6, 0.8, 0.04), 260)
        window.setTimeout(() => fx.ring(at, up, color, radius * 1.15, 0.9, 0.03), 520)
        fx.puff(at, 0xffe0ee, 14, 2.6, 1.6, up, true)
        this.floatText(at.clone().addScaledVector(up, 3), 'Z z z', color)
        break
      case 'mind':
        fx.wave(this.pos, color, radius, 0.8)
        fx.ring(at, up, color, radius, 0.7)
        window.setTimeout(() => fx.ring(at, up, 0xffffff, radius * 0.7, 0.5, 0.04), 150)
        break
      case 'shards':
        fx.debris(this.pos.clone().addScaledVector(up, 1.2), up, color, 24, 12, 1.1, 'crystal', true)
        fx.ring(at, up, color, radius, 0.6)
        break
      case 'tide':
        fx.ring(at, up, 0x4ad8ff, radius, 0.7, 0.18)
        fx.wave(this.pos, 0x2a9aff, radius * 0.8, 0.6)
        fx.puff(at, 0x9ae8ff, 10, 2.4, 1.0, up, true)
        break
      case 'roots':
        fx.cracks(at, up, 0x7aff7a, radius, 2.4)
        fx.debris(at, up, 0x3a8a2a, 12, 5, 1.6, 'crystal')
        fx.ring(at, up, 0x7aff7a, radius, 0.8)
        break
      case 'halo':
        fx.column(at, up, 0xffd76a, 30, 2.2, 1.2)
        fx.dome(this.pos, up, 0xffd76a, 3.6, dur)
        fx.ring(at, up, 0xffe8a0, 10, 0.8)
        break
      default:
        this.skillFx(planet, color, radius)
    }
  }

  /** Yeteneğin yüzeyde genişleyen halkası. */
  private skillFx(planet: Planet, color: number, radius: number) {
    const up = vFb.copy(this.pos).sub(planet.pos).normalize()
    const mat = new MeshBasicMaterial({ color: new Color(color).multiplyScalar(1.1), toneMapped: false, transparent: true, opacity: 0.55, side: DoubleSide, depthWrite: false, blending: AdditiveBlending })
    const ring = new Mesh(new RingGeometry(0.93, 1, 64), mat)
    ring.position.copy(planet.pos).addScaledVector(up, planet.def.radius + 0.4)
    ring.lookAt(vL.copy(ring.position).add(up))
    this.scene.add(ring)
    const t0 = performance.now()
    const grow = () => {
      const k = (performance.now() - t0) / 600
      if (k >= 1 || !ring.parent) {
        ring.removeFromParent()
        ring.geometry.dispose()
        mat.dispose()
        return
      }
      ring.scale.setScalar(1 + k * radius)
      mat.opacity = 0.55 * (1 - k)
      requestAnimationFrame(grow)
    }
    requestAnimationFrame(grow)
  }

  /** Dizilim noktası: her birim sırayla bir tarete atanır; önünde (dışa doğru) ya da arkasında (çekirdeğe doğru) durur. */
  private formationGoal(u: Unit, c: Colony, planet: Planet, coreDir: Vector3, ord: ColonyOrder, out: Vector3) {
    const R = planet.def.radius
    const live = c.turrets.filter((t) => t.alive)
    const idx = (u.seq ?? 0) % Math.max(1, live.length || 6)
    const spread = (((u.seq ?? 0) / Math.max(1, live.length || 6)) | 0) % 3
    if (!live.length) {
      const ring = ord === 'on' ? 17 : 6
      this.offsetDir(coreDir, (idx / 6) * Math.PI * 2 + spread * 0.35, ring + spread * 1.5, R, out)
      return
    }
    const t = live[idx]
    const td = this.worldDir(t.dir, planet, vFa)
    const tc = this.arc(td, coreDir, R)
    if (ord === 'on') {
      out.copy(td)
      this.slideAway(out, coreDir, 5 + spread * 1.6, R)
    } else {
      out.copy(td)
      this.slideToward(out, coreDir, Math.min(tc - 2.5, 3 + spread * 1.2), R)
    }
    // Yan yana: aynı tarete düşenleri yana kaydır.
    if (spread) {
      vFb.crossVectors(out, coreDir)
      if (vFb.lengthSq() > 1e-8) out.addScaledVector(vFb.normalize(), ((spread % 2 ? 1 : -1) * 2.2) / R).normalize()
    }
  }

  private setColonyOrder(o: ColonyOrder) {
    const planet = this.footPlanet
    const c = this.colonyHere(planet)
    if (!planet || !c || !this.mine(c)) {
      this.toast('Dizilim emri için kendi üssünün gezegeninde ol.')
      return false
    }
    c.order = o
    for (const u of this.units) if (!u.invader && !u.squad && u.colonyId === c.planetId) u.goal = null
    const info = COLONY_ORDERS.find((x) => x.id === o)
    this.toast(`Üs birlikleri: ${info?.name}. ${info?.blurb ?? ''}`)
    this.audio.ui()
    this.questEvent('order')
    this.renderOrders()
    return true
  }

  private setSquadOrder(o: SquadOrder) {
    this.squadOrder = o
    if (o === 'bekle') this.squadHold = this.footPlanet ? this.pos.clone().sub(this.footPlanet.pos).normalize() : null
    else this.squadHold = null
    const info = SQUAD_ORDERS.find((x) => x.id === o)
    this.toast(`Ekip: ${info?.name}. ${info?.blurb ?? ''}`)
    this.audio.ui()
    this.questEvent('order')
    this.renderOrders()
  }

  private toggleOrders(force?: boolean) {
    this.orderOpen = force ?? !this.orderOpen
    this.dom.orders.classList.toggle('hidden', !this.orderOpen)
    if (this.orderOpen) this.input.exitLock()
    else if (!this.touchy() && this.mode === 'map') this.input.requestLock()
    if (this.orderOpen) this.renderOrders()
  }

  private renderOrders() {
    if (!this.orderOpen) return
    const c = this.colonyHere(this.footPlanet)
    const mineC = Boolean(c && this.mine(c))
    const box = this.dom.orderList
    box.innerHTML = ''
    const head1 = document.createElement('h4')
    head1.textContent = mineC ? `Üs birlikleri · ${c?.planetName}` : 'Üs birlikleri (kendi üssünde açılır)'
    box.append(head1)
    const row1 = document.createElement('div')
    row1.className = 'ord-row'
    COLONY_ORDERS.forEach((o, i) => {
      const b = document.createElement('button')
      b.type = 'button'
      b.className = 'ord' + ((c?.order ?? 'serbest') === o.id && mineC ? ' on' : '')
      b.disabled = !mineC
      b.title = o.blurb
      b.innerHTML = `<b>${COLONY_KEYS[i].key}</b>${o.name}`
      b.addEventListener('click', () => this.setColonyOrder(o.id))
      row1.append(b)
    })
    box.append(row1)
    const head2 = document.createElement('h4')
    head2.textContent = `Ekip (${this.squadSize()} kişi)`
    box.append(head2)
    const row2 = document.createElement('div')
    row2.className = 'ord-row'
    SQUAD_ORDERS.forEach((o, i) => {
      const b = document.createElement('button')
      b.type = 'button'
      b.className = 'ord' + (this.squadOrder === o.id ? ' on' : '')
      b.title = o.blurb
      b.innerHTML = `<b>${i + 4}</b>${o.name}`
      b.addEventListener('click', () => this.setSquadOrder(o.id))
      row2.append(b)
    })
    box.append(row2)
    const tip = document.createElement('p')
    tip.className = 'ord-tip'
    tip.textContent = mineC ? COLONY_ORDERS.find((o) => o.id === (c?.order ?? 'serbest'))?.blurb ?? '' : 'Taret kur, sonra birliklerini önüne ya da arkasına diz.'
    box.append(tip)
    // Komuta: bütün kolonilerin; sayılar, tek tıkla duruş, kışla eğitimi, burada taret kurma.
    // Ekibe kaç kişi alınacak (K basınca): sen seçersin; gemin + eşlik gemilerin taşıyabildiği kadar.
    {
      const row = document.createElement('div')
      row.className = 'squad-want'
      const want = this.squadWant ?? this.crewCap()
      const minus = document.createElement('button')
      minus.type = 'button'
      minus.textContent = '−'
      const plus = document.createElement('button')
      plus.type = 'button'
      plus.textContent = '+'
      const lab = document.createElement('span')
      lab.textContent = `Ekibe alınacak: ${want} kişi (en çok ${this.crewCap()}: gemin 4 + her eşlik gemisi 5; gövde geliştirmesi artırır)`
      minus.addEventListener('click', () => {
        this.squadWant = Math.max(1, want - 1)
        this.renderOrders()
      })
      plus.addEventListener('click', () => {
        this.squadWant = Math.min(this.crewCap(), want + 1)
        this.renderOrders()
      })
      row.append(minus, plus, lab)
      box.append(row)
    }
    const head3 = document.createElement('h4')
    head3.textContent = 'Kolonilerin'
    box.append(head3)
    const help = document.createElement('p')
    help.className = 'ord-tip'
    help.textContent = 'Duruş, halkın ne kadarının işçi ne kadarının asker olacağını seçer. Ekonomi: işçiler yataklardan maden/kristal taşır. Savunma: askerler taret önüne dizilir, taretler %25 sert. Saldırı hazırlığı: kışla iki kat hızlı, ekip +2. ⚔ asker · ⛏ işçi · ◈ kara taret · ✈ hava taret.'
    box.append(help)
    const own = Object.values(this.colonies).filter((x): x is Colony => Boolean(x && this.mine(x)))
    own.sort((a, b) => Number(b.kind === 'main') - Number(a.kind === 'main'))
    for (const col of own) {
      const plan = this.colonyPlan(col)
      const aa = col.turrets.filter((t) => t.alive && t.kind === 'hava').length
      const ground = col.turrets.filter((t) => t.alive && t.kind !== 'hava').length
      const card = document.createElement('div')
      card.className = 'col-card' + (col === c ? ' here' : '')
      const title = document.createElement('div')
      title.className = 'col-title'
      title.innerHTML = `<b>${col.planetName}</b> <span>${col.kind === 'main' ? 'Ana üs' : 'Koloni'} · sv ${col.level} · ${UNIVERSES[col.universe].name}</span>`
      const counts = document.createElement('div')
      counts.className = 'col-counts'
      const train = col.trainQ ? ` · eğitimde ${col.trainQ} (${Math.ceil((col.trainT ?? 0) / (col.posture === 'saldiri' ? 2 : 1))} sn)` : ''
      counts.textContent = `⚔ ${plan.soldiers} asker (${plan.heroes} ana) · ⛏ ${plan.workers} işçi · ◈ ${ground} kara · ✈ ${aa} hava taret${train}`
      const posts = document.createElement('div')
      posts.className = 'ord-row'
      for (const pz of POSTURES) {
        const b = document.createElement('button')
        b.type = 'button'
        b.className = 'ord' + ((col.posture ?? 'ekonomi') === pz.id ? ' on' : '')
        b.title = pz.blurb
        b.textContent = pz.name
        b.addEventListener('click', () => this.setPosture(col, pz.id))
        posts.append(b)
      }
      const acts = document.createElement('div')
      acts.className = 'ord-row'
      const tb = document.createElement('button')
      tb.type = 'button'
      tb.className = 'ord'
      tb.disabled = col.level < 2
      tb.title = col.level < 2 ? 'Kışla üs seviye 2 ile açılır.' : `Kışla: ${this.costText(TRAIN_COST)}, ${TRAIN_TIME} sn (saldırı hazırlığında yarısı).`
      tb.textContent = `Asker eğit ×1`
      tb.addEventListener('click', () => {
        this.trainSoldier(col)
        this.renderOrders()
      })
      acts.append(tb)
      const tb5 = document.createElement('button')
      tb5.type = 'button'
      tb5.className = 'ord'
      tb5.disabled = col.level < 2
      tb5.textContent = '×5'
      tb5.addEventListener('click', () => {
        for (let i = 0; i < 5; i++) if (!this.trainSoldier(col)) break
        this.renderOrders()
      })
      acts.append(tb5)
      // Nüfus ve eğitim ilerlemesi.
      const cap = this.capOf(col)
      const bar = document.createElement('div')
      bar.className = 'col-pop'
      const pct = Math.min(100, (Math.floor(col.pop) / cap) * 100)
      const tq = col.trainQ ?? 0
      const left = tq ? Math.ceil((col.trainT ?? 0) / (col.posture === 'saldiri' ? 2 : 1)) : 0
      bar.innerHTML = `<span>Nüfus ${Math.floor(col.pop)}/${cap}${tq ? ` · kışlada ${tq} kişi · sıradaki ${left} sn` : ''}</span><i style="width:${pct}%"></i>${tq ? `<b style="width:${Math.round((1 - (col.trainT ?? TRAIN_TIME) / TRAIN_TIME) * 100)}%"></b>` : ''}`
      card.append(bar)
      const cb = document.createElement('button')
      cb.type = 'button'
      cb.className = 'ord'
      cb.disabled = col.level < 3
      cb.title = col.level < 3 ? 'Komutan üs seviye 3 ile açılır.' : `Komutan: ${this.costText(COMMANDER_COST)}, ${COMMANDER_TIME} sn. Ekibe +%25 hasar, yavaş iyileşme.`
      cb.textContent = (col.cmdT ?? 0) > 0 ? `Komutan yetişiyor (${Math.ceil(col.cmdT ?? 0)} sn)` : 'Komutan yetiştir'
      cb.addEventListener('click', () => {
        this.trainCommander(col)
        this.renderOrders()
      })
      acts.append(cb)
      if (col === c) {
        for (const [k, label] of [['kara', 'Kara taret kur'], ['hava', 'Hava taret kur']] as const) {
          const b = document.createElement('button')
          b.type = 'button'
          b.className = 'ord'
          b.textContent = label
          b.title = k === 'hava' ? 'Gezegene yaklaşan gemileri vurur (Shift+T).' : 'Yerdeki saldırganları vurur (T).'
          b.addEventListener('click', () => {
            this.placeTurret(k)
            this.renderOrders()
          })
          acts.append(b)
        }
      }
      card.append(title, counts, posts, acts)
      box.append(card)
    }
    if (this.layer === 'foot' && this.units.some((u) => u.alive && u.squad)) {
      const bb = document.createElement('button')
      bb.type = 'button'
      bb.className = 'ord'
      bb.textContent = `Binecekleri seç (ekip ${this.squadSize()}, kapasite ${this.crewCap()}) · Shift+L`
      bb.addEventListener('click', () => {
        this.toggleOrders(false)
        this.openBoarding()
      })
      box.append(bb)
    }
    if (!own.length) {
      const p = document.createElement('p')
      p.className = 'ord-tip'
      p.textContent = 'Henüz kolonin yok.'
      box.append(p)
    }
  }

  private offsetDir(base: Vector3, bearing: number, dist: number, radius: number, out: Vector3) {
    vH.crossVectors(base, AXIS_Y)
    if (vH.lengthSq() < 1e-6) vH.crossVectors(base, AXIS_X)
    vH.normalize()
    vI.crossVectors(base, vH).normalize()
    const phi = dist / radius
    return out
      .copy(base)
      .multiplyScalar(Math.cos(phi))
      .addScaledVector(vH, Math.sin(phi) * Math.cos(bearing))
      .addScaledVector(vI, Math.sin(phi) * Math.sin(bearing))
      .normalize()
  }

  private clearGround() {
    for (const u of this.units) {
      this.flash.forget(u.root)
      this.mapRoot.remove(u.root)
      this.disposeMats(u.root)
    }
    this.units = []
    this.shipGround = null
    this.flash.clear()
    this.sparks?.clear()
    this.tracers?.clear()
  }

  private buildCoreMesh(c: Colony, R = 400) {
    const g = new Group()
    const tint = c.kind === 'main' ? 0xe4a15c : originLook(c.owner).body ?? 0x6fe0d0
    const steel = new MeshStandardMaterial({ color: 0x8a8f9c, roughness: 0.5, metalness: 0.45, emissive: 0x20242c, emissiveIntensity: 0.4 })
    const base = new Mesh(new CylinderGeometry(3.1, 3.6, 0.9, 20), steel)
    base.position.y = 0.45
    // Irka özel anıt: dağ kalesi, volkan, kristal küme, dünya ağacı... Seviye arttıkça büyür.
    const dome = buildLandmark(c.owner, c.level, tint)
    dome.position.y = 0.8
    // Meydan gezegenin eğrisine oturur: düz disk yerine küresel kapak + yere gömülen temel eteği
    // (küçük gezegende kenarları havada kalmaz, altı boş görünmez).
    {
      const flat = dome.getObjectByName('plaza') as Mesh | undefined
      const flatRim = dome.getObjectByName('plaza-rim') as Mesh | undefined
      if (flat) {
        flat.visible = false
        const mat = flat.material as MeshStandardMaterial
        const Rc = R + 0.45
        const th = Math.min(0.7, 11.5 / R)
        const cap = new Mesh(new SphereGeometry(Rc, 56, Math.max(3, Math.ceil(th * 40)), 0, Math.PI * 2, 0, th), mat)
        cap.position.y = -R
        cap.name = 'plaza-cap'
        const edgeR = Rc * Math.sin(th)
        const edgeY = Rc * Math.cos(th) - R
        const skirt = new Mesh(new CylinderGeometry(edgeR, edgeR * 0.97, 3.2, 56, 1, true), new MeshStandardMaterial({ color: mat.color.clone().multiplyScalar(0.6), roughness: 0.9, side: DoubleSide }))
        skirt.position.y = edgeY - 1.5
        skirt.name = 'plaza-skirt'
        g.add(cap, skirt)
        if (flatRim) {
          flatRim.visible = false
          const rim = new Mesh(new TorusGeometry(edgeR, 0.13, 6, 72), flatRim.material as MeshBasicMaterial)
          rim.rotation.x = Math.PI / 2
          rim.position.y = edgeY + 0.12
          g.add(rim)
        }
      }
      for (const o of dome.children) if (o.name === 'sat') o.position.y -= (8 * 8) / (2 * R) + 0.15
    }
    g.userData.level = c.level
    const crystalMat = new MeshBasicMaterial({ color: tint })
    crystalMat.color.multiplyScalar(1.8)
    crystalMat.toneMapped = false
    const crystal = new Mesh(new OctahedronGeometry(0.95), crystalMat)
    crystal.position.y = 1.6
    const ring = new Mesh(new TorusGeometry(2.9, 0.12, 6, 28), new MeshBasicMaterial({ color: tint, transparent: true, opacity: 0.7 }))
    ring.rotation.x = Math.PI / 2
    ring.position.y = 0.95
    const pillarMat = new MeshBasicMaterial({ color: tint, transparent: true, opacity: 0.3, blending: AdditiveBlending, depthWrite: false })
    pillarMat.toneMapped = false
    const pillar = new Mesh(new CylinderGeometry(0.35, 0.35, 70, 8, 1, true), pillarMat)
    pillar.position.y = 36
    const bar = buildBar()
    // Sabit ekran boyutu: uzaktan da görünür, yakından HUD'u örtmez.
    ;(bar.sprite.material as SpriteMaterial).sizeAttenuation = false
    bar.sprite.scale.set(0.11, 0.024, 1)
    bar.sprite.position.y = 22 + c.level * 2.5
    paintBar(bar.ctx, bar.tex, c.hull / c.hullMax, -1)
    g.add(base, dome, crystal, ring, pillar, bar.sprite)
    g.userData.crystal = crystal
    g.userData.bar = bar
    g.userData.last = -1
    return g
  }

  private newColony(planet: { def: PlanetDef }, owner: OriginId, main: boolean, level: number, dir: Vector3, uid: UniId = this.universeId): Colony {
    const hullMax = coreHullMax(level)
    return {
      planetId: planet.def.id,
      planetName: planet.def.name,
      universe: uid,
      owner,
      pop: 1,
      settleT: 0,
      attacker: null,
      kind: main ? 'main' : 'colony',
      dir,
      level,
      hull: hullMax,
      hullMax,
      wave: 0,
      state: 'idle',
      countdown: FIRST_WAVE_DELAY,
      founded: main,
      early: false,
      queue: [],
      spawnT: 0,
      turrets: [],
      root: null,
      core: null,
      coreBar: null,
    }
  }

  private foundBase() {
    const planet = this.footPlanet
    if (!planet || this.mode !== 'map') return false
    const existing = this.colonyHere(planet)
    if (existing) {
      if (!this.mine(existing)) this.toast(this.hostileToPlayer(existing.owner) ? `Bu gezegen ${factionName(existing.owner)} üssü. Çekirdeğine vurup yık (F).` : `Burası dost ${factionName(existing.owner)} üssü: üs kuramazsın, ama inip onarılabilirsin.`)
      return false
    }
    if (planet.def.landable === false || planet.def.heat) return false
    if (this.nearMonument(planet, 60)) {
      this.toast('Burası Jüpiter savaş anıtının alanı: anıtın çevresine üs kurulamaz. Biraz uzaklaş (60 birim).')
      return false
    }
    const main = Boolean(planet.def.home && this.isHome())
    if (!main && !this.tutorialAt('outpost')) {
      this.toast('Koloni kurmayı eğitimin "Karakol kur" adımında öğreneceksin. Şimdilik görev kartındaki hedefi izle.')
      return false
    }
    const wild = this.locals.filter((l) => l.alive && !l.friendly).length
    if (!main && wild > 0) {
      this.toast(`Önce bu gezegenin yerlilerini yen: ${wild} kaldı. Baskın ekibi getirirsen daha kolay olur.`)
      return false
    }
    const cost = main ? BASE_COST_HOME : OUTPOST_COST
    if (this.energy < cost) {
      this.toast(`${main ? 'Üs' : 'Karakol'} için ${cost} enerji gerek. Elinde ${fmt(this.energy)} var.`)
      return false
    }
    const R = planet.def.radius
    vJ.copy(this.pos).sub(planet.pos).normalize()
    vK.copy(vJ)
    vL.copy(vJ).addScaledVector(this.footForward, 0.6).normalize()
    this.slideToward(vK, vL, 6.5, R)
    const local = this.toLocal(vK, planet, new Vector3())
    this.energy -= cost
    const colony = this.newColony(planet, this.originId, main, 1, local)
    // Yerliler zaten yenildi: kuşatma dalgası beklemeden koloni olur, halkın hemen yerleşir.
    colony.founded = true
    colony.pop = Math.max(colony.pop, Math.min(this.capOf(colony), 4))
    colony.countdown = main ? FIRST_WAVE_DELAY : this.waveGap(colony)
    this.colonies[planet.def.id] = colony
    this.attachColony(colony, planet)
    const joined = this.joinSquad(colony)
    vL.copy(vK)
    vM.copy(vK).addScaledVector(this.footForward, 0.6).normalize()
    this.slideToward(vL, vM, 6.5, R)
    this.addTurret(colony, planet, this.toLocal(vL, planet, new Vector3()))
    this.surfacePos(vK, planet, 2, vL)
    this.sparks.burst(vL, 0xffe2b0, 22, 10, 1.4, vK)
    this.audio.collect()
    this.toast(
      main
        ? `Üs kuruldu. ${FIRST_WAVE_DELAY} sn sonra ilk dalga. Seviye yükseldikçe ${originLook(this.originId).name} yerleşimciler çoğalır.`
        : joined
          ? `${planet.def.name} artık senin kolonin! Ekibin (${joined}) ve halkın buraya yerleşti. T ile taret ekle.`
          : `${planet.def.name} artık senin kolonin! Halkın yerleşti ve çoğalacak. T ile taret ekle, B ile büyüt.`,
    )
    this.mirrorRun()
    return true
  }

  private baseAction() {
    const planet = this.footPlanet
    if (!planet) return
    const c = this.colonyHere(planet)
    if (!c) {
      this.foundBase()
      return
    }
    if (!this.mine(c)) {
      this.toast(`${factionName(c.owner)} üssü. Çekirdeğine vurup yıkmadan senin olmaz.`)
      return
    }
    if (this.coreDistance(c, planet) > this.coreReach(c)) {
      this.toast('Çekirdeğe yaklaş.')
      return
    }
    if (c.hull < c.hullMax * 0.999) {
      if (this.energy < REPAIR_COST) {
        this.toast(`Onarım ${REPAIR_COST} enerji.`)
        return
      }
      this.energy -= REPAIR_COST
      c.hull = Math.min(c.hullMax, c.hull + c.hullMax * 0.35)
      this.audio.ui()
      this.toast('Çekirdek onarıldı.')
      return
    }
    if (c.level >= MAX_LEVEL) {
      this.toast('Üs zaten en üst seviyede.')
      return
    }
    const uc = this.colonyUpCost(c.level + 1)
    if (!this.canPay(uc)) {
      this.toast(`Yükseltme: ${this.costText(uc)}. Maden ve kristal yataklardan çıkar.`)
      return
    }
    this.energy -= uc.energy
    this.ore -= uc.ore
    this.crystal -= uc.crystal
    c.level++
    c.hullMax = coreHullMax(c.level)
    c.hull = c.hullMax
    this.attachColony(c, planet)
    this.audio.collect()
    this.toast(`Üs seviye ${c.level}. Nüfus tavanı ${this.capOf(c)}, taret yuvası ${turretSlots(c.level)}.`)
  }

  /** Yakındaki kendi taretin (yükseltmek için). */
  private nearTurret(c: Colony, planet: Planet, reach = 4.5) {
    let best: Turret | null = null
    let bd = reach
    for (const t of c.turrets) {
      if (!t.alive) continue
      const d = this.worldDir(t.dir, planet, vJ).multiplyScalar(planet.def.radius).add(planet.pos).distanceTo(this.pos)
      if (d < bd) {
        bd = d
        best = t
      }
    }
    return best
  }

  private upgradeTurret(c: Colony, planet: Planet, t: Turret) {
    const lvl = t.lvl ?? 1
    if (lvl >= TURRET_MAX_LVL) {
      this.toast('Taret en üst seviyede (3).')
      return
    }
    const cost = turretUpCost(lvl)
    if (!this.canPay(cost)) {
      this.toast(`Taret seviye ${lvl + 1}: ${this.costText(cost)}.`)
      return
    }
    this.energy -= cost.energy
    this.ore -= cost.ore
    this.crystal -= cost.crystal
    t.lvl = lvl + 1
    t.hull = Math.round(TURRET_HULL * turretLvlMul(t.lvl))
    const m = this.buildTurretMesh(c, t.kind ?? 'kara', t.lvl)
    t.root.removeFromParent()
    this.disposeMats(t.root as THREEGroup)
    t.root = m.root
    t.head = m.head
    this.stand(t.root, t.dir, planet.def.radius)
    c.root?.add(t.root)
    this.surfacePos(this.worldDir(t.dir, planet, vL), planet, 1.6, vM)
    this.fx.column(vM, vL.clone(), t.kind === 'hava' ? 0x6af0ff : 0xffa040, 8, 1.4, 0.7)
    this.audio.collect()
    this.toast(`${t.kind === 'hava' ? 'Hava savunma' : 'Kara'} tareti seviye ${t.lvl}: daha sert, daha uzun menzil, daha dayanıklı.`)
    this.questEvent('turretUp')
  }

  private placeTurret(kind: TurretKind = 'kara') {
    const planet = this.footPlanet
    const c = this.colonyHere(planet)
    if (!planet || !c) {
      this.toast('Önce üs kur (B).')
      return
    }
    if (!this.mine(c)) {
      this.toast('Bu üs senin değil.')
      return
    }
    const nearT = this.nearTurret(c, planet)
    if (nearT) {
      this.upgradeTurret(c, planet, nearT)
      return
    }
    const slots = turretSlots(c.level)
    if (c.turrets.length >= slots) {
      this.toast(`Taret yuvaları dolu (${slots}). Üssü yükselt.`)
      return
    }
    const tc = this.turretCost()
    if (!this.canPay(tc)) {
      this.toast(`Taret: ${this.costText(tc)}. Maden yataklardan çıkar.`)
      return
    }
    if (this.coreDistance(c, planet) > BUILD_REACH) {
      this.toast('Üsse çok uzaksın.')
      return
    }
    const R = planet.def.radius
    vL.copy(this.pos).sub(planet.pos).normalize()
    this.slideToward(vL, vM.copy(vL).addScaledVector(this.footForward, 0.6).normalize(), 3.6, R)
    const local = this.toLocal(vL, planet, new Vector3())
    const toCore = this.arc(local, c.dir, R)
    if (toCore < 6.2) this.slideAway(local, c.dir, 6.2 - toCore, R)
    for (const t of c.turrets) {
      if (this.arc(local, t.dir, R) < 3.4) {
        this.toast('Burada başka bir taret var.')
        return
      }
    }
    this.energy -= tc.energy
    this.ore -= tc.ore
    this.crystal -= tc.crystal
    this.addTurret(c, planet, local, kind)
    this.worldDir(local, planet, vL)
    this.surfacePos(vL, planet, 1.2, vM)
    this.sparks.burst(vM, 0xe4a15c, 10, 6, 0.9, vL)
    this.audio.ui()
    this.toast(`${kind === 'hava' ? 'Hava savunma tareti (gemileri vurur)' : 'Kara tareti (yerdeki saldırganı vurur)'} kuruldu (${c.turrets.length}/${slots}). Yanında T: yükselt.`)
    this.questEvent(kind === 'hava' ? 'turretAA' : 'turret')
  }

  private callWave() {
    const c = this.colonyHere()
    if (!c) return
    if (!this.mine(c)) {
      this.toast('Bu üs senin değil.')
      return
    }
    if (c.state === 'wave') {
      this.toast('Dalga zaten sürüyor.')
      return
    }
    c.countdown = 0
    c.early = true
  }

  private waveGap(c: Colony) {
    if (!this.mine(c)) return BOT_WAVE_GAP
    return c.kind === 'colony' && c.founded ? WAVE_GAP * 3 : WAVE_GAP
  }

  private pickAttacker(c: Colony): OriginId {
    let pool = ORIGINS.map((o) => o.id).filter((id) => id !== c.owner)
    // Oyuncunun üslerine barıştaki ırklar saldırmaz.
    if (this.mine(c)) {
      const foes = pool.filter((id) => !friendly(this.rel[id]))
      if (foes.length) pool = foes
    }
    const local = Object.values(this.colonies)
      .filter((x) => x.universe === c.universe && x.owner !== c.owner)
      .map((x) => x.owner)
    const from = local.length && Math.random() < 0.6 ? local : pool
    return from[Math.floor(Math.random() * from.length)]
  }

  /** Dalgadaki askerler gerçek: saldıran ırkın üslerinden düşülür (yakın sistemdekiler önce). */
  private drawTroops(fac: OriginId, want: number, uid: UniId) {
    if (fac === this.originId) return 0
    let got = 0
    const list = Object.values(this.colonies)
      .filter((c) => c.owner === fac && !this.mine(c) && !this.standingOn(c.planetId) && !c.tutorialPost)
      .sort((a, b) => Number(b.universe === uid) - Number(a.universe === uid) || b.pop - a.pop)
    for (const c of list) {
      const take = Math.min(want - got, Math.floor(c.pop - 2))
      if (take > 0) {
        c.pop -= take
        got += take
      }
      if (got >= want) break
    }
    return got
  }

  private startWave(c: Colony) {
    c.attacker = c.attacker ?? this.pickAttacker(c)
    const roster = waveRoster(c.wave + 1)
    let n = c.waveN ?? 0
    c.waveN = 0
    // Baskın filosuyla gelen asker sayısı kadar iner; yoksa saldıran ırk üslerinden asker çeker.
    if (!n) n = this.drawTroops(c.attacker, roster.length, c.universe)
    if (n <= 0 && !c.waveN) {
      // Bu ırkın askeri tükendiyse başka bir düşman dener.
      for (const o of ORIGINS.map((x) => x.id).filter((id) => id !== c.owner && id !== this.originId && (!this.mine(c) || !friendly(this.rel[id])))) {
        n = this.drawTroops(o, roster.length, c.universe)
        if (n > 0) {
          c.attacker = o
          break
        }
      }
    }
    // Eğitimdeki ilk dalga her durumda gelir.
    if (n <= 0 && this.mine(c) && this.quest().id === 'wave') n = roster.length
    if (n <= 0) {
      c.state = 'idle'
      c.countdown = this.waveGap(c)
      if (this.mine(c)) this.toast(`${factionName(c.attacker)} saldıracak asker bulamadı; dalga gelmedi.`)
      c.attacker = null
      return
    }
    while (roster.length < n) roster.push(roster.length % 4 === 3 ? 'brute' : 'runner')
    c.state = 'wave'
    c.queue = roster.slice(0, n)
    c.spawnT = 0.6
    this.waveBearing = Math.random() * Math.PI * 2
    const who = factionName(c.attacker)
    if (this.mine(c)) {
      this.toast(`Dalga ${c.wave + 1} — ${who} saldırıyor (${c.queue.length} kişi)!`)
      this.audio.warning()
    } else this.toast(`${factionName(c.owner)} üssüne ${who} saldırıyor.`)
  }

  private finishWave(c: Colony, planet: Planet) {
    c.wave++
    c.state = 'idle'
    c.attacker = null
    c.countdown = this.waveGap(c)
    c.hull = Math.min(c.hullMax, c.hull + c.hullMax * 0.2)
    for (const t of c.turrets) t.hull = TURRET_HULL
    if (!this.mine(c)) {
      this.toast(`${factionName(c.owner)} üssü saldırıyı püskürttü.`)
      return
    }
    const reward = waveReward(c.wave, c.early)
    c.early = false
    this.energy += reward
    this.lastLoot = reward
    this.addScore(60 + c.wave * 20)
    this.audio.collect()
    if (c.kind === 'colony' && !c.founded && c.wave >= SIEGE_WAVES) {
      c.founded = true
      c.countdown = this.waveGap(c)
      this.energy += 60
      this.addScore(300)
      this.toast(`${planet.def.name} kolonileşti! Pasif enerji, kalkan bonusu ve nüfus artışı kazandın.`)
      this.mirrorRun()
      return
    }
    this.toast(`Dalga ${c.wave} savuşturuldu. +${reward} enerji.`)
    if (c.kind === 'main' && c.wave > this.save.bestWave) {
      this.save.bestWave = c.wave
      writeSave(this.save)
    }
  }

  /** Üs el değiştirir: yeni sahip düşük seviyeyle başlar, eski taretler ve yerleşimciler gider. */
  private flipOwner(c: Colony, planet: Planet | null, owner: OriginId, transfer = false) {
    if (c.owner !== owner && !transfer) this.noteConquest(owner, c.planetId)
    if (c.owner !== owner && !transfer) {
      this.lostBy.set(c.planetId, { fac: c.owner, t: this.properTime })
      const homeLost = this.isHomeBase(c)
      const who = (f: OriginId) => (f === this.originId ? 'senin' : factionName(f))
      this.raceLog(owner, `${who(c.owner)} elinden ${c.planetName} gezegenini aldı${homeLost ? ' (yurtlarını!)' : ''}`)
      this.raceLog(c.owner, `${homeLost ? 'YURDUNU' : c.planetName} ${owner === this.originId ? 'sana' : factionTo(owner)} kaptırdı`)
    }
    this.units = this.units.filter((u) => {
      if (u.colonyId !== c.planetId || u.invader) return true
      this.flash.forget(u.root)
      this.mapRoot.remove(u.root)
      this.disposeMats(u.root)
      return false
    })
    for (const t of c.turrets) {
      t.root.removeFromParent()
      this.disposeMats(t.root)
    }
    c.turrets = []
    c.owner = owner
    c.level = Math.max(1, c.level - 2)
    c.hullMax = coreHullMax(c.level)
    c.hull = c.hullMax
    c.pop = 2
    c.wave = 0
    c.state = 'idle'
    c.queue = []
    c.attacker = null
    c.founded = true
    c.kind = 'colony'
    c.countdown = this.waveGap(c)
    if (planet) this.attachColony(c, planet)
  }

  private baseLost(c: Colony, planet: Planet, conqueror: OriginId | null) {
    if (!this.mine(c) && conqueror) {
      if (conqueror === this.originId) this.questEvent('capture', planet.def.id)
      // Baskın ekibi üssü aldıysa ekip ölmez: yeni koloninin ilk nüfusu olur.
      const raid = conqueror === this.originId ? this.units.filter((u) => u.alive && u.squad) : []
      if (raid.length) {
        for (const u of this.units) {
          if (raid.includes(u)) continue
          this.flash.forget(u.root)
          this.mapRoot.remove(u.root)
          this.disposeMats(u.root)
        }
        this.units = raid
        this.tracers?.clear()
      }
      const survivors = raid.length ? 0 : this.units.filter((u) => u.alive && u.invader && u.faction === conqueror && !u.brawl).length
      if (!raid.length) {
        for (const u of this.units) if (u.invader) u.alive = false
        this.clearGround()
      }
      this.flipOwner(c, planet, conqueror)
      // Üssü alan saldırganların sağ kalanları yeni üssün nüfusu olur.
      if (survivors) c.pop = Math.max(c.pop, survivors)
      for (const u of raid) {
        u.squad = false
        u.colonyId = c.planetId
        u.goal = null
      }
      if (raid.length) c.pop = Math.max(c.pop, raid.length)
      this.trauma = Math.min(1, this.trauma + 0.4)
      this.audio.boom()
      this.toast(
        raid.length
          ? `Baskın başarılı! Ekibin ${planet.def.name} üssünü ele geçirdi; ${raid.length} kişi burada kaldı.`
          : conqueror === this.originId
            ? `Türün ${planet.def.name} üssünü ele geçirdi!`
            : `${factionName(conqueror)} ${planet.def.name} üssünü ele geçirdi.`,
      )
      this.mirrorRun()
      return
    }
    const wasMine = this.mine(c)
    // Üssü yıkan saldırganların sağ kalanları evlerine döner (yok olmazlar).
    if (conqueror && conqueror !== this.originId) {
      const surv = this.units.filter((u) => u.alive && u.invader && u.faction === conqueror && !u.brawl).length
      const home = surv ? this.nearestOwn(conqueror, c.universe) : null
      if (home) home.pop += surv
    }
    if (wasMine) this.clearGround()
    else {
      // Ekibin yerde kalır (üssü sen yıktın, onlar seninle); geri kalan herkes sahneden kalkar.
      // Sen gemideyken yıkıldıysa yerdeki ekibin gezegende seni bekler (inince katılır).
      const assault = this.units.filter((u) => u.alive && u.assault)
      if (assault.length) {
        // Olduğu yerde kalırlar ve gemiden görünmeye devam ederler.
        for (const u of assault) {
          u.invader = false
          u.colonyId = ''
        }
        this.toast(`Yerdeki ekibin ${c.planetName} üssünü düşürdü! ${assault.length} kişi orada seni bekliyor; in ve B ile üssünü kur.`)
      }
      const keep = this.units.filter((u) => u.alive && (u.squad || u.assault))
      for (const u of this.units) {
        if (keep.includes(u)) continue
        this.flash.forget(u.root)
        this.mapRoot.remove(u.root)
        this.disposeMats(u.root)
      }
      this.units = keep
      // Gemideyken yerde kalan ekibin görünmeye devam eder (gezegen artık boş: kendi ekibinin alanı).
      this.shipGround = this.layer === 'ship' && keep.some((u) => u.assault) ? c.planetId : null
    }
    this.detachColony(c)
    delete this.colonies[c.planetId]
    this.trauma = 1
    this.audio.boom()
    if (wasMine) this.toast(`${c.kind === 'main' ? 'Üs' : 'Karakol'} düştü. Yeniden kurabilirsin (B).`)
    else {
      // Yıkılan karakolun gezegeninde yeni doğum yok: yerli gelmez, botlar bir süre kuramaz.
      // Eski sahibi burayı unutmaz: sonra kurulan üsse geri almaya gelir.
      this.lostBy.set(c.planetId, { fac: c.owner, t: this.properTime })
      this.raceLog(c.owner, `${c.planetName} üssü${this.isHomeBase(c) ? ' (YURTLARI)' : ''} senin elinde yıkıldı`)
      this.cleared.add(c.planetId)
      this.razed.set(c.planetId, this.properTime)
      this.energy += 40
      this.addScore(150)
      // Yıkmak da sayılır: "düşman üssünü ele geçir" adımı ilerler (eskiden yalnız teslim alma sayılıyordu, eğitim burada takılıyordu).
      this.questEvent('capture', c.planetId)
      this.toast(`${factionName(c.owner)} üssü yıkıldı. +40 enerji. Gezegen boş; kendi üssünü kurabilirsin (B).`)
    }
    this.mirrorRun()
  }

  private makeUnit(kind: UnitKind, faction: OriginId, invader: boolean, c: Colony | null, planet: Planet, dir: Vector3): Unit {
    const spec = invader ? INVADER[kind as InvaderKind] : SETTLER[kind as SettlerKind]
    const look = originLook(faction)
    // Yancılar ve koşucular ırkın küçük sürümüdür; ana karakterler ve ağır istilacılar tam gövde.
    const rig = kind === 'settler' || kind === 'runner' || kind === 'worker' ? buildMinion(look) : buildCreature(look)
    rig.root.scale.multiplyScalar(spec.scale)
    const friendly = faction === this.originId
    const marker = new Mesh(
      new RingGeometry(0.55, 0.74, 16),
      new MeshBasicMaterial({ color: friendly ? 0x7dff8a : 0xff5a4a, side: DoubleSide, transparent: true, opacity: 0.8, depthWrite: false }),
    )
    marker.rotation.x = -Math.PI / 2
    marker.position.y = FEET + 0.05
    rig.root.add(marker)
    if (kind === 'commander') {
      // Komutan: sırtında ırk renginde sancak, başında ışıklı halka.
      const pole = new Mesh(new CylinderGeometry(0.04, 0.04, 2.6, 6), new MeshStandardMaterial({ color: 0x3a3f48, metalness: 0.5 }))
      pole.position.set(0.25, 1.6, -0.45)
      const flagM = new MeshBasicMaterial({ color: new Color(look.body ?? 0xffd27a).multiplyScalar(1.3), side: DoubleSide })
      flagM.toneMapped = false
      const flag = new Mesh(new BoxGeometry(0.02, 0.6, 0.9), flagM)
      flag.position.set(0.25, 2.55, -0.9)
      flag.name = 'flag'
      const ringM = new MeshBasicMaterial({ color: new Color(0xffd27a).multiplyScalar(1.7) })
      ringM.toneMapped = false
      const crown = new Mesh(new TorusGeometry(0.32, 0.04, 6, 20), ringM)
      crown.rotation.x = Math.PI / 2
      crown.position.y = 1.55
      rig.root.add(pole, flag, crown)
    }
    if (kind === 'worker') {
      // İşçi: sırtında ışıyan yük (taşırken görünür) ve elinde kazma.
      const packMat = new MeshBasicMaterial({ color: 0xffb43a })
      packMat.toneMapped = false
      const pack = new Mesh(new OctahedronGeometry(0.32), packMat)
      pack.position.set(0, 1.45, -0.45)
      pack.visible = false
      rig.root.add(pack)
      rig.root.userData.pack = pack
      const pick = new Mesh(new BoxGeometry(0.06, 0.06, 0.9), new MeshStandardMaterial({ color: 0x6a5a48 }))
      const head = new Mesh(new BoxGeometry(0.5, 0.08, 0.08), new MeshStandardMaterial({ color: 0xb8bcc8, metalness: 0.6 }))
      head.position.z = 0.42
      pick.add(head)
      pick.position.set(0.45, 0.9, 0.2)
      pick.rotation.x = -0.6
      rig.root.add(pick)
    }
    rig.root.position.copy(planet.pos).addScaledVector(dir, planet.def.radius + 1.05)
    this.mapRoot.add(rig.root)
    const hull = !c ? spec.hull : invader ? Math.round(spec.hull * waveHullMul(c.wave + 1)) : Math.round(spec.hull * (1 + 0.12 * (c.level - 1)))
    const unit: Unit = {
      alive: true,
      kind,
      spec,
      faction,
      invader,
      colonyId: c?.planetId ?? '',
      root: rig.root,
      rig,
      dir,
      hull,
      hullMax: hull,
      cool: 0.5 + Math.random() * 0.6,
      phase: Math.random() * 6,
      attack: 0,
      goal: null,
    }
    unit.seq = this.unitSeq++
    if (kind === 'commander') unit.name = COMMANDER_NAMES[Math.floor(Math.random() * COMMANDER_NAMES.length)]
    this.units.push(unit)
    return unit
  }

  private spawnInvader(c: Colony, planet: Planet, kind: InvaderKind) {
    const R = planet.def.radius
    const core = this.worldDir(c.dir, planet, vJ)
    const far = Math.min(54, Math.PI * R * 0.8)
    const dist = Math.max(18, far - 6 * Math.random())
    const dir = this.offsetDir(core, this.waveBearing + (Math.random() - 0.5) * 1.5, Math.min(dist, far), R, new Vector3())
    const unit = this.makeUnit(kind, c.attacker ?? this.pickAttacker(c), true, c, planet, dir)
    this.surfacePos(dir, planet, 1.5, vM)
    this.sparks.burst(vM, unit.spec.color, 6, 6, 1.0, dir)
  }

  private spawnSettler(c: Colony, planet: Planet, kind: SettlerKind) {
    const R = planet.def.radius
    const core = this.worldDir(c.dir, planet, vJ)
    const dir = this.offsetDir(core, Math.random() * Math.PI * 2, Math.min(5.5 + Math.random() * 5, Math.PI * R * 0.4), R, new Vector3())
    const u = this.makeUnit(kind, c.owner, false, c, planet, dir)
    if (!this.mine(c)) {
      const m = this.tierMul(c.owner)
      u.hullMax = Math.round(u.hullMax * m)
      u.hull = u.hullMax
      u.dmgMul = m
    }
    this.surfacePos(dir, planet, 1.2, vM)
    this.sparks.burst(vM, 0xfff1c4, 5, 4, 0.8, dir)
  }

  private updateSettlers(c: Colony, planet: Planet, dt: number) {
    const cap = this.capOf(c)
    // Sınır üstü askerler silinmez, kışlada bekler: sahadakiler düştükçe çıkar.
    const target = Math.floor(Math.min(c.pop, cap))
    let alive = 0
    let heroes = 0
    let workers = 0
    for (const u of this.units) {
      if (!u.alive || u.invader || u.squad || u.colonyId !== c.planetId) continue
      alive++
      if (isHero(u.kind)) heroes++
      else if (u.kind === 'worker') workers++
    }
    c.settleT -= dt
    if (c.besieged && !this.mine(c)) {
      // Kuşatılan üs takviye çıkaramaz; savunma tükenince teslim olur.
      if (alive === 0 && !c.turrets.some((t) => t.alive)) this.surrender(c, planet)
      return
    }
    if (c.cmdWaiting && this.mine(c)) {
      c.cmdWaiting = 0
      this.spawnSettler(c, planet, 'commander')
    }
    if (alive < target && c.settleT <= 0) {
      // Baskın sürerken düşman üssü savunmacısını yavaş çıkarır; baskın sürpriz etkisi taşır.
      c.settleT = !this.mine(c) && this.units.some((u) => u.alive && u.squad) ? 3 : 0.4
      const plan = this.colonyPlan(c)
      this.spawnSettler(c, planet, heroes < plan.heroes ? heroKind(heroes) : workers < plan.workers ? 'worker' : 'settler')
    }
  }

  /** Koloninin hedef dağılımı: ana karakterler (seviye + kışla eğitimi), işçiler (duruşa göre), kalan askerler. */
  colonyPlan(c: Colony) {
    const pop = Math.floor(Math.min(c.pop, this.capOf(c)))
    const heroes = Math.min(pop, heroCap(c.level) + (c.trained ?? 0))
    const workers = Math.floor(Math.max(0, pop - heroes) * workerShare(c.posture))
    return { pop, heroes, workers, soldiers: pop - workers }
  }


  /** Savunmacılar ve taretler düştü: üs kendini korumaz, çekirdek patlar. Gezegen boşalır; üssünü B ile sen kurarsın. */
  private surrender(c: Colony, planet: Planet) {
    const owner = c.owner
    const up = this.worldDir(c.dir, planet, new Vector3())
    const at = this.surfacePos(up, planet, 2.2, new Vector3())
    this.spawnBoom(at, 2.4, 0xffa060)
    this.dropLoot(vO2.copy(at).addScaledVector(up, 10), 30 + c.level * 25, 6)
    this.baseLost(c, planet, null)
    this.feed('⚑', `${factionName(owner)} üssü çöktü`, 'good')
  }

  /** Oyuncu tarafı düşman üssüne saldırınca kuşatma başlar. */
  private besiege(colonyId: string) {
    const c = this.colonies[colonyId]
    if (!c || this.mine(c) || c.besieged) return
    c.besieged = true
    this.callDefense(c, this.playerThreat())
    this.toast(`${c.planetName} kuşatıldı: takviye gelmiyor. Kalan savunmacıları ve taretleri düşür.`)
  }

  private killUnit(u: Unit, planet: Planet, credit: boolean) {
    const was = u.alive
    u.alive = false
    if (was && u.brawl) this.brawlLoss(u)
    this.flash.forget(u.root)
    this.mapRoot.remove(u.root)
    this.disposeMats(u.root)
    this.surfacePos(u.dir, planet, 1.2, vM)
    this.sparks.burst(vM, u.spec.color, 14, 10, 1.4, u.dir)
    if (!u.invader && !u.squad) {
      const col = this.colonies[u.colonyId]
      if (col) {
        col.pop = Math.max(0, col.pop - 1)
        if (isHero(u.kind) && (col.trained ?? 0) > 0) col.trained = (col.trained ?? 0) - 1
      }
    }
    if (credit) {
      this.spawnBoom(vM, u.kind === 'queen' ? 1.4 : 0.5, u.spec.color)
      this.audio.boom()
      if (u.invader || u.faction !== this.originId) {
        this.kills++
        this.addScore(Math.max(6, u.spec.score))
      }
    }
  }

  private hitUnit(u: Unit, dmg: number, from: Vector3, planet: Planet, credit: boolean, by: HitBy = 'unit', who = '') {
    // Baskın ekibi kalkanlı iner: aldığı hasar yarıya düşer.
    if (u.squad) dmg *= 0.5 * this.skillGuardMul()
    else if (!u.invader) {
      const col = this.colonies[u.colonyId]
      if (col && col.order === 'arka') dmg *= 0.7
      if (col && col.owner === this.originId) dmg *= this.skillGuardMul()
      const fb = this.foeBuff.get(u.faction as OriginId)
      if (fb && fb.until > this.properTime) dmg *= fb.mul
    }
    u.hull -= dmg
    this.impact(u.root.position, dmg, u.rig, u.spec.color, vK.copy(u.dir), by)
    this.slideAway(u.dir, from, u.kind === 'queen' ? 0.15 : u.kind === 'brute' || u.kind === 'guard' ? 0.45 : 0.9, planet.def.radius)
    const ours = u.faction === this.originId
    this.audio.voice(u.faction, u.hull <= 0 ? 'die' : 'hurt', this.earGain(u.root.position))
    if (!ours && !u.invader && credit) this.besiege(u.colonyId)
    if (by !== 'player') this.feed(by === 'turret' ? '◈' : by === 'local' ? '✦' : ours ? '▼' : '▲', `${who || 'Birlik'} → ${this.unitLabel(u)}`, ours ? 'bad' : 'good')
    if (u.hull <= 0) {
      if (by !== 'player') this.feed('✖', `${this.unitLabel(u)} düştü`, ours ? 'bad' : 'good')
      this.killUnit(u, planet, credit)
    }
  }

  /** Uzaklığa göre ses kazancı: kameraya yakın olaylar duyulur, uzaktakiler sessiz. */
  private earGain(at: Vector3) {
    return clamp(1 - at.distanceTo(this.camera.position) / 45, 0, 1)
  }

  private unitLabel(u: Unit) {
    if (u.kind === 'commander') return `Komutan ${u.name ?? ''}`.trim()
    const ours = u.faction === this.originId
    return `${ours ? '' : u.invader ? 'İstilacı ' : ''}${u.spec.name}${ours ? '' : ''}`
  }

  private hitLocal(local: Local, dmg: number, planet: Planet, from?: Vector3, by: HitBy = 'player', quiet = false) {
    const R = planet.def.radius
    local.hull -= dmg
    // Ağa canı yarıya inince çığlık atar (bir kez).
    if (local.boss && !local.screamed && local.hull <= AGA_HULL / 2) {
      local.screamed = true
      if (local.root.userData.form === 'goldKeyBoss') this.audio.sample('anahtar-bagirma', clamp(this.earGain(local.root.position) * 1.5, 0.35, 1.5))
      else this.audio.sample('aga-olum', clamp(this.earGain(local.root.position) * 1.3, 0.35, 1.4))
    }
    if (from) vJ.copy(from)
    else vJ.copy(this.pos).sub(planet.pos).normalize()
    this.impact(local.root.position, dmg, local.rig, 0xffe2b0, vK.copy(local.home), by)
    this.audio.voice(nativeLook(planet.def).id, local.hull <= 0 ? 'die' : 'hurt', this.earGain(local.root.position))
    if (by !== 'player' && !quiet) this.feed('▲', 'Ekibin → yerli', 'good')
    this.slideAway(local.home, vJ, 0.9, R)
    local.ldir.copy(this.toLocal(local.home, planet, vH))
    if (local.hull <= 0) {
      local.alive = false
      this.flash.forget(local.root)
      local.root.visible = false
      if (!quiet) this.addScore(12)
      this.spawnBoom(local.root.position, 0.4, 0xffd2b4)
      if (!local.friendly) this.nativesLeft.set(planet.def.id, Math.max(0, this.nativesLeftOf(planet) - 1))
      if (local.boss) {
        const left = Math.max(0, this.agaLeftOf(planet.def.id) - 1)
        this.agaLeft.set(planet.def.id, left)
        this.addScore(40)
        this.spawnBoom(local.root.position, 0.9, 0xffc060)
        if (quiet) {
          // Başka bir ırkın askerleri düşürdü: sana ödül ve duyuru yok.
        } else if (left === 0) {
          if (planet.def.id === 'jupiter') this.skillBanner('Büyük Anahtar düştü', 'Reisleri yenilince küçük anahtarların altını söndü: daha az can, daha zayıf vuruş.', 0xffc060, 4)
          else this.skillBanner('Gariban Ağası düştü', 'Reisleri yenilince kalan Garibanların yüreği ağzına geldi: daha az can, daha zayıf vuruş.', 0xffc060, 4)
          for (const l of this.locals) if (l.alive && !l.friendly) l.hull = Math.min(l.hull, 8)
        } else this.toast(planet.def.id === 'jupiter' ? `Bir Büyük Anahtar düştü; ${left} tane daha var.` : `Bir Ağa düştü; ${left} Ağa daha var.`)
      }
      if (this.locals.every((l) => !l.alive)) {
        this.cleared.add(planet.def.id)
        if (!quiet) this.toast(`${planet.def.name} yerlilerinden temizlendi. Karakol kurunca türün burada çoğalır (B).`)
      }
    }
  }

  private updateColonyWave(c: Colony, planet: Planet, dt: number) {
    if (c.state === 'idle') {
      // Eğitimde dalgalar "İlk dalgayı savuştur" adımına kadar bekler.
      if (this.mine(c) && !this.tutorialAt('wave')) return
      // Eğitimin dalga adımında uzun bekletme: geldiğinde en çok 15 sn.
      if (this.mine(c) && this.quest().id === 'wave' && c.countdown > 15) c.countdown = 15
      c.countdown -= dt
      if (c.countdown <= 0) this.startWave(c)
      return
    }
    c.spawnT -= dt
    if (c.queue.length && c.spawnT <= 0) {
      c.spawnT = 0.85
      const next = c.queue.shift()
      if (next) this.spawnInvader(c, planet, next)
    }
    if (!c.queue.length && !this.units.some((u) => u.alive && u.invader)) this.finishWave(c, planet)
  }

  squadCommander = false
  private updateUnits(planet: Planet, c: Colony | null, dt: number) {
    this.unitFrame++
    this.foeSkillGround(planet, c, dt)
    const R = planet.def.radius
    this.units = this.units.filter((u) => u.alive)
    // Komutan ekipteyse: herkes %25 sert vurur ve yavaşça iyileşir.
    this.squadCommander = this.units.some((u) => u.squad && u.kind === 'commander')
    if (this.squadCommander) for (const u of this.units) if (u.squad && u.hull < u.hullMax) u.hull = Math.min(u.hullMax, u.hull + 1.5 * dt)
    const crew = this.units.some((u) => u.squad || u.fallen || u.chaser || u.brawl)
    if (!c && !crew) {
      if (this.units.length) this.clearGround()
      return
    }
    const playerDir = vH2.copy(this.pos).sub(planet.pos).normalize()
    const coreDir = c ? this.worldDir(c.dir, planet, vI2) : null
    const peaceful = Boolean(planet.def.home && this.isHome())
    const list = this.units.slice()
    for (const u of list) {
      if (!u.alive) continue
      u.phase += dt
      u.cool = Math.max(0, u.cool - dt)
      u.attack = Math.max(0, u.attack - dt)
      let kind: 'none' | 'player' | 'unit' | 'turret' | 'core' | 'local' = 'none'
      let target: Vector3 | null = null
      let radius = 0
      let enemy: Unit | null = null
      let prey: Local | null = null
      let turret: Turret | null = null
      let best = 99
      if (this.hostileToPlayer(u.faction)) {
        const d = this.arc(u.dir, playerDir, R)
        // Düşen mürettebat seni arar (uzaktan da gelir); üs askerleri yakındaysa saldırır.
        if (d < (u.fallen || u.hunter ? 90 : u.guard ? 9 : 12)) {
          best = d
          kind = 'player'
          target = playerDir
          radius = PLAYER_RADIUS
        }
      }
      for (const v of list) {
        if (!v.alive || v.faction === u.faction || this.pacted(u.faction, v.faction)) continue
        // Barıştaki ırkla ekibin ve onların askerleri kendiliğinden kapışmaz (ekibe "Saldır" dersen barış bozulur).
        if (u.squad && !v.invader && !this.hostileToPlayer(v.faction) && this.squadOrder !== 'saldir') continue
        if (v.squad && !u.invader && !this.hostileToPlayer(u.faction)) continue
        const d = this.arc(u.dir, v.dir, R)
        // Yerleşimciler üssü savunmak için istilacıları uzaktan da fark eder.
        // Baskın ekibi daha uzağı görür; düşman yerleşimci baskıncıyı da istilacı gibi karşılar.
        let sight = !u.invader && (v.invader || v.squad) ? 34 : u.squad ? 22 : 10
        if (u.squad) sight = this.squadOrder === 'saldir' ? 40 : this.squadOrder === 'bekle' ? 15 : 22
        // Kara çatışmasının askerleri rakip tarafı gezegenin her yerinde bulur (aynı çatışmanın öteki tarafı).
        if (u.brawl && v.brawl === u.brawl) sight = 400
        else if (u.kind === 'worker') sight = 3 // işçi savaşmaz; yalnız dibine geleni iter
        else if (!u.invader && c && c.owner === u.faction && sight > 10) {
          const ord = c.order ?? 'serbest'
          if (ord === 'hucum') sight = 60
          else if (ord === 'arka') {
            // Taret arkası: yalnız üsse yaklaşanı karşılar.
            if (!coreDir || this.arc(v.dir, coreDir, R) > 20) sight = 0
          }
        }
        if (d < sight && d < best) {
          best = d
          kind = 'unit'
          enemy = v
          target = v.dir
          radius = v.spec.radius
        }
      }
      const wildLand = !c && u.invader && originLook(u.faction).id !== nativeLook(planet.def).id
      if ((u.squad || u.raider || wildLand) && !peaceful) {
        for (const local of this.locals) {
          if (!local.alive || (local.friendly && u.squad)) continue
          const d = this.arc(u.dir, local.home, R)
          if (d < (u.raider ? 400 : u.squad ? 30 : 26) && d < best) {
            best = d
            kind = 'local'
            prey = local
            enemy = null
            target = local.home
            radius = 0.8
          }
        }
      }
      // Emirler kesin: "Bekle"de ekip mevzisinden ayrılmaz (yalnız yanına gelene vurur), "Takip"te seni izler;
      // üsse (taret, çekirdek) yalnız "Saldır" (7) emriyle gider.
      const squadHolds = u.squad && this.squadOrder !== 'saldir'
      const holdLim = this.squadOrder === 'bekle' ? 9 : 16
      if (squadHolds && ((kind === 'unit' && enemy && this.arc(u.dir, enemy.dir, R) > holdLim) || (kind === 'local' && prey && this.arc(u.dir, prey.home, R) > holdLim))) {
        kind = 'none'
        enemy = null
        prey = null
        target = null
        best = 99
      }
      if (!squadHolds && (u.invader || u.squad) && c && coreDir && u.faction !== c.owner) {
        // Savunmacı kalmadıysa ekip kalan taretlere yürür (hepsi düşünce üs teslim olur; çekirdeği yıkmak yerine).
        const noDef = u.squad && kind === 'none' && !list.some((x) => x.alive && !x.invader && !x.squad && x.colonyId === c.planetId && x.faction === c.owner && x.kind !== 'worker')
        for (const t of c.turrets) {
          if (!t.alive) continue
          const td = this.worldDir(t.dir, planet, vJ2)
          const d = this.arc(u.dir, td, R)
          if ((d < 11 || noDef) && d < best) {
            best = d
            kind = 'turret'
            turret = t
            enemy = null
            target = this.tmpTurretDir.copy(td)
            radius = TURRET_RADIUS
          }
        }
        // Baskın ekibi uzaktaki çekirdeğe tek başına yürümez; oyuncu yaklaştırınca hücum eder.
        if (kind === 'none' && (!u.squad || this.squadOrder === 'saldir')) {
          kind = 'core'
          target = coreDir
          radius = CORE_RADIUS
        }
      }
      let moving = false
      if (kind === 'none' && u.squad) {
        // Baskın ekibi boştayken oyuncunun peşinden gelir; "Bekle" emrinde mevzisinde durur.
        const anchor = this.squadOrder === 'bekle' && this.squadHold ? this.squadHold : playerDir
        const gap = this.arc(u.dir, anchor, R)
        if (gap > 4.5) {
          // Takipte seninle aynı hızda yürürler (geride kalmazlar); yakında yavaşlar.
          const pace = 9.5 * Math.max(0.75, planet.def.move) * footTrait(this.originId).speed
          const sp = gap > 6 ? Math.max(u.spec.speed * 1.25, pace * (gap > 14 ? 1.4 : 1.08)) : Math.max(u.spec.speed * 0.9, pace * 0.6)
          this.slideToward(u.dir, anchor, sp * dt, R)
          moving = true
          vK.copy(anchor).addScaledVector(u.dir, -u.dir.dot(anchor))
          if (vK.lengthSq() > 1e-8) {
            vK.normalize()
            vL.crossVectors(u.dir, vK).normalize()
            u.root.quaternion.setFromRotationMatrix(basis.makeBasis(vL, u.dir, vK))
          }
        }
        if (moving) this.blockDir(u.dir, planet, u.spec.radius)
        u.root.position.copy(planet.pos).addScaledVector(u.dir, R + 1.05)
        if (this.animNow(u)) this.stepRig(u.rig, moving ? u.spec.speed : 0, false, u.attack)
        continue
      }
      if (kind === 'none' && u.kind === 'worker' && c && coreDir && c.owner === u.faction) {
        this.workerTick(u, c, planet, coreDir, dt)
        continue
      }
      if (kind === 'none') {
        // Yerleşimci: üssün çevresinde dolaşır.
        if (!u.invader && coreDir) {
          const home = coreDir
          if (!u.goal) u.goal = new Vector3()
          const ord = c && c.owner === u.faction ? (c.order ?? 'serbest') : 'serbest'
          if (ord !== 'serbest' && ord !== 'hucum' && c) {
            this.formationGoal(u, c, planet, coreDir, ord, u.goal)
          } else if (u.phase > 1e8 || u.goal.lengthSq() < 0.5 || this.arc(u.dir, u.goal, R) < 1.2) {
            // Askerler sahadaki işçilere eşlik eder; yoksa üssün çevresinde dolaşır.
            const escort = u.kind === 'settler' && Math.random() < 0.65 ? this.fieldWorker(u, planet, home) : null
            if (escort) this.offsetDir(escort, Math.random() * Math.PI * 2, 3 + Math.random() * 3, R, u.goal)
            else this.offsetDir(home, Math.random() * Math.PI * 2, 4 + Math.random() * 18, R, u.goal)
            u.phase = 0
          }
          if (this.arc(u.dir, u.goal, R) > 1.2) {
            this.slideToward(u.dir, u.goal, u.spec.speed * 0.45 * dt, R)
            moving = true
            vK.copy(u.goal).addScaledVector(u.dir, -u.dir.dot(u.goal))
            if (vK.lengthSq() > 1e-8) {
              vK.normalize()
              vL.crossVectors(u.dir, vK).normalize()
              u.root.quaternion.setFromRotationMatrix(basis.makeBasis(vL, u.dir, vK))
            }
          }
        }
        if (moving) this.blockDir(u.dir, planet, u.spec.radius)
        u.root.position.copy(planet.pos).addScaledVector(u.dir, R + 1.05)
        if (this.animNow(u)) this.stepRig(u.rig, moving ? u.spec.speed * 0.5 : 0, false, u.attack)
        continue
      }
      if (!target) continue
      const gap = this.arc(u.dir, target, R)
      const hold = u.spec.reach * 0.8 + radius + u.spec.radius
      const reach = u.spec.reach + radius + u.spec.radius
      if (gap > hold) {
        this.slideToward(u.dir, target, u.spec.speed * dt, R)
        moving = true
      }
      if (moving) this.blockDir(u.dir, planet, u.spec.radius)
      u.root.position.copy(planet.pos).addScaledVector(u.dir, R + 1.05)
      vK.copy(target).addScaledVector(u.dir, -u.dir.dot(target))
      if (vK.lengthSq() > 1e-8) {
        vK.normalize()
        vL.crossVectors(u.dir, vK).normalize()
        u.root.quaternion.setFromRotationMatrix(basis.makeBasis(vL, u.dir, vK))
      }
      if (gap <= reach && u.cool <= 0) {
        u.cool = u.spec.cool
        u.attack = 0.35
        this.attackSound(u.rig, u.root.position, 0.8)
        if (Math.random() < 0.25) this.audio.voice(u.faction, 'attack', this.earGain(u.root.position) * 0.6)
        const ordMul = !u.invader && !u.squad && c && c.owner === u.faction ? (c.order === 'hucum' ? 1.3 : 1) : 1
        const dmg = u.squad
          ? Math.round(u.spec.dmg * 1.5 * this.skillDmgMul() * (this.squadCommander ? 1.25 : 1))
          : u.invader
            ? Math.round(u.spec.dmg * (1 + (c?.wave ?? 0) * 0.04))
            : Math.round(u.spec.dmg * (1 + 0.15 * ((c?.level ?? 1) - 1)) * ordMul * (u.dmgMul ?? 1))
        if (u.spec.reach > 6) {
          vM.copy(u.root.position).addScaledVector(u.dir, 1.4)
          if (kind === 'player') vL.copy(this.pos).addScaledVector(playerDir, 1)
          else this.surfacePos(target, planet, 1.5, vL)
          this.tracers.fire(vM, vL, u.spec.color, 0.14, 0.18)
        }
        if (u.squad && (kind === 'unit' || kind === 'turret' || kind === 'core')) this.breakPeace(kind === 'unit' && enemy ? enemy.faction : c?.owner)
        if (kind === 'player') this.footHurt(dmg)
        else if (kind === 'unit' && enemy) this.hitUnit(enemy, dmg, u.dir, planet, u.faction === this.originId, 'unit', this.unitLabel(u))
        else if (kind === 'local' && prey) this.hitLocal(prey, dmg, planet, u.dir, 'unit', !u.squad)
        else if (kind === 'turret' && turret && c) {
          turret.hull -= dmg
          this.surfacePos(target, planet, 1.5, vM)
          this.sparks.burst(vM, 0xffb15a, 6, 6, 0.9, target)
          if (turret.hull <= 0) this.destroyTurret(c, turret, planet)
        } else if (kind === 'core' && c) {
          c.hull -= dmg
          this.surfacePos(target, planet, 2.2, vM)
          this.sparks.burst(vM, 0xffb15a, 6, 7, 1, target)
          this.trauma = Math.min(0.6, this.trauma + 0.05)
          if (c.hull <= 0) {
            // Senin ekibin çekirdeği yıkarsa üs patlar (B ile kendin kurarsın); başka ırk yıkarsa alır.
            this.baseLost(c, planet, u.faction === this.originId ? null : u.faction)
            return
          }
        }
      }
      if (this.animNow(u)) this.stepRig(u.rig, moving ? u.spec.speed : 0.4, false, u.attack)
    }
  }

  /** Üssünden uzakta çalışan bir işçi (eşlik edilecek). */
  private fieldWorker(u: Unit, planet: Planet, home: Vector3) {
    const R = planet.def.radius
    const list = this.units.filter((w) => w.alive && w.kind === 'worker' && w.colonyId === u.colonyId && w.job !== 'back' && this.arc(w.dir, home, R) > 12)
    return list.length ? list[Math.floor(Math.random() * list.length)].dir : null
  }

  workerHaul = { ore: 0, crystal: 0, t: 0 }

  /** İşçi: en yakın yataklardan birine yürür, kazar, yükü çekirdeğe taşır. */
  private workerTick(u: Unit, c: Colony, planet: Planet, coreDir: Vector3, dt: number) {
    const R = planet.def.radius
    let moving = false
    let target: Vector3 | null = null
    if (!u.job) u.job = 'go'
    const pack = u.root.userData.pack as Mesh | undefined
    if (u.job === 'go') {
      let dep = u.depKey ? planet.deposits.find((d) => d.key === u.depKey && d.left > 0) : undefined
      if (!dep) {
        const open = planet.deposits
          .filter((d) => d.left > 0)
          .map((d) => ({ d, gap: this.arc(this.worldDir(d.dir, planet, vJ2), coreDir, R) }))
          .filter((x) => x.gap < 260)
          .sort((a, b) => a.gap - b.gap)
          .slice(0, 3)
        dep = open.length ? open[Math.floor(Math.random() * open.length)].d : undefined
        u.depKey = dep?.key
      }
      if (dep) {
        target = this.worldDir(dep.dir, planet, this.tmpTurretDir)
        if (this.arc(u.dir, target, R) > 2.4) {
          this.slideToward(u.dir, target, u.spec.speed * 0.8 * dt, R)
          moving = true
        } else {
          u.job = 'dig'
          u.jobT = 3.2
        }
      } else {
        // Yatak kalmadı: çekirdeğe yığılmazlar; üssün çevresinde devriye gezerler (savunma halkası). Irk üssü
        // ekonomiden savunma duruşuna geçer.
        if (!this.mine(c) && c.posture !== 'savunma') c.posture = 'savunma'
        let goal = u.root.userData.patrol as Vector3 | undefined
        if (!goal || this.arc(u.dir, goal, R) < 1.5 || this.arc(goal, coreDir, R) > 30) {
          const wait = (u.root.userData.patrolT as number | undefined) ?? 0
          if (goal && wait > 0) {
            u.root.userData.patrolT = wait - dt
            target = goal
          } else {
            goal = this.offsetDir(coreDir, Math.random() * Math.PI * 2, 11 + Math.random() * 13, R, new Vector3())
            u.root.userData.patrol = goal
            u.root.userData.patrolT = 2 + Math.random() * 3
          }
        }
        if (goal && this.arc(u.dir, goal, R) >= 1.5) {
          target = goal
          this.slideToward(u.dir, goal, u.spec.speed * 0.45 * dt, R)
          moving = true
        }
      }
    } else if (u.job === 'dig') {
      const dep = planet.deposits.find((d) => d.key === u.depKey)
      u.jobT = (u.jobT ?? 0) - dt
      if (dep) target = this.worldDir(dep.dir, planet, this.tmpTurretDir)
      if (u.cool <= 0) {
        u.cool = 0.75
        u.attack = 0.35
        if (dep && this.animNow(u)) {
          this.surfacePos(target as Vector3, planet, 1.2, vM)
          this.sparks.burst(vM, dep.kind === 'ore' ? 0xffb43a : 0x6af0ff, 4, 4, 0.6, target as Vector3)
        }
      }
      if ((u.jobT ?? 0) <= 0) {
        if (!dep || dep.left <= 0) {
          u.job = 'go'
          u.depKey = undefined
        } else {
          u.carry = dep.kind
          // Her iki taşımada bir yatak bir birim azalır (oyuncuya da kaynak kalsın).
          if (Math.random() < 0.5) {
            dep.left -= 1
            this.mined.set(dep.key, dep.left)
            if (dep.left <= 0) {
              dep.obj.visible = false
              this.regrow.set(dep.key, this.clockT + 300)
              u.depKey = undefined
            }
          }
          u.job = 'back'
        }
      }
    } else {
      target = coreDir
      if (this.arc(u.dir, coreDir, R) > CORE_RADIUS + 2.4) {
        this.slideToward(u.dir, coreDir, u.spec.speed * 0.7 * dt, R)
        moving = true
      } else {
        if (this.mine(c)) {
          if (u.carry === 'crystal') {
            this.crystal += 1
            this.workerHaul.crystal += 1
          } else {
            this.ore += 2
            this.workerHaul.ore += 2
          }
        } else c.store = (c.store ?? 0) + 3
        u.carry = null
        u.job = 'go'
      }
    }
    if (pack) {
      pack.visible = Boolean(u.carry)
      if (u.carry) (pack.material as MeshBasicMaterial).color.setHex(u.carry === 'ore' ? 0xffb43a : 0x6af0ff).multiplyScalar(1.6)
    }
    if (target) {
      vK.copy(target).addScaledVector(u.dir, -u.dir.dot(target))
      if (vK.lengthSq() > 1e-8) {
        vK.normalize()
        vL.crossVectors(u.dir, vK).normalize()
        u.root.quaternion.setFromRotationMatrix(basis.makeBasis(vL, u.dir, vK))
      }
    }
    if (moving) this.blockDir(u.dir, planet, u.spec.radius)
    u.root.position.copy(planet.pos).addScaledVector(u.dir, R + 1.05)
    if (this.animNow(u)) this.stepRig(u.rig, moving ? u.spec.speed * 0.8 : 0, false, u.attack)
  }

  /** Mobil performans: uzak birimlerin uzuv animasyonu her 3 karede bir, çok uzaktakiler her 6 karede bir işlenir. */
  private animNow(u: Unit) {
    const d2 = u.root.position.distanceToSquared(this.pos)
    if (d2 < 30 * 30) return true
    const every = d2 < 60 * 60 ? 3 : 6
    return (this.unitFrame + (u.seq ?? 0)) % every === 0
  }

  private updateTurrets(planet: Planet, c: Colony | null, dt: number) {
    if (!c) return
    const mine = this.mine(c)
    for (const t of c.turrets) {
      if (!t.alive || t.kind === 'hava') continue
      t.cool = Math.max(0, t.cool - dt)
      const td = this.worldDir(t.dir, planet, vJ)
      this.surfacePos(td, planet, 1.7, vK)
      let target: Unit | null = null
      const lv = turretLvlMul(t.lvl ?? 1)
      // Gözcü kulesi (sv4+) taret menzilini %25 artırır; seviye de menzili açar.
      const range = TURRET_RANGE * (c.level >= 4 ? 1.25 : 1) * (1 + 0.15 * ((t.lvl ?? 1) - 1))
      let best = range
      for (const u of this.units) {
        if (!u.alive || u.faction === c.owner) continue
        // Müttefik ve dost birliklere ateş edilmez.
        if (u.faction === this.originId ? (mine || !this.hostileToPlayer(c.owner)) : mine ? !this.hostileToPlayer(u.faction) : this.pacted(u.faction, c.owner)) continue
        const d = vK.distanceTo(u.root.position)
        if (d < best) {
          best = d
          target = u
        }
      }
      let atPlayer = false
      if (!mine && this.hostileToPlayer(c.owner)) {
        const d = vK.distanceTo(this.pos)
        if (d < Math.min(best, range * 0.8)) {
          best = d
          target = null
          atPlayer = true
        }
      }
      if (!target && !atPlayer) continue
      t.root.updateWorldMatrix(true, false)
      vL.copy(atPlayer ? this.pos : (target as Unit).root.position)
      t.root.worldToLocal(vL)
      const yaw = Math.atan2(vL.x, vL.z)
      let dy = yaw - t.head.rotation.y
      dy = Math.atan2(Math.sin(dy), Math.cos(dy))
      t.head.rotation.y += dy * (1 - Math.exp(-12 * dt))
      if (t.cool > 0) continue
      t.cool = turretCooldown(c.level) * (atPlayer ? 1.4 : 1)
      const dmg = turretDamage(c.level) * lv * (c.posture === 'savunma' ? 1.25 : 1)
      if (atPlayer) {
        vM.copy(this.pos).addScaledVector(td, 1)
        this.tracers.fire(vK, vM, 0xff7a5a, 0.12, 0.14)
        this.audio.laser(true)
        this.footHurt(Math.round(dmg * 0.8))
        continue
      }
      const u = target as Unit
      vM.copy(u.root.position).addScaledVector(u.dir, 0.9)
      this.tracers.fire(vK, vM, 0xffd27a, 0.1, 0.12)
      this.audio.turret(mine, this.earGain(vK))
      this.hitUnit(u, Math.round(dmg), td, planet, mine, 'turret', mine ? 'Taretin' : 'Düşman tareti')
    }
  }

  private separate(planet: Planet, c: Colony | null) {
    const R = planet.def.radius
    const list = this.sepList
    list.length = 0
    const pd = vH2.copy(this.pos).sub(planet.pos).normalize()
    const playerStart = vJ2.copy(pd)
    list.push({ dir: pd, r: PLAYER_RADIUS, kind: 1 })
    if (c) {
      list.push({ dir: this.worldDir(c.dir, planet, this.sepCore), r: CORE_RADIUS, kind: 0 })
      c.turrets.forEach((t, i) => {
        if (!t.alive) return
        if (!this.sepTurrets[i]) this.sepTurrets[i] = new Vector3()
        list.push({ dir: this.worldDir(t.dir, planet, this.sepTurrets[i]), r: TURRET_RADIUS, kind: 0 })
      })
    }
    for (const local of this.locals) if (local.alive) list.push({ dir: local.home, r: 0.8, kind: 2 })
    for (const u of this.units) if (u.alive) list.push({ dir: u.dir, r: u.spec.radius, kind: 2 })
    for (let pass = 0; pass < 3; pass++) {
      for (let i = 0; i < list.length; i++) {
        for (let j = i + 1; j < list.length; j++) {
          const a = list[i]
          const b = list[j]
          if (a.kind === 0 && b.kind === 0) continue
          const gap = this.arc(a.dir, b.dir, R)
          const need = a.r + b.r
          if (gap >= need) continue
          const over = need - gap + 0.001
          const lo = a.kind <= b.kind ? a : b
          const hi = lo === a ? b : a
          if (lo.kind < hi.kind) this.slideAway(hi.dir, lo.dir, over, R)
          else {
            this.slideAway(a.dir, b.dir, over * 0.5, R)
            this.slideAway(b.dir, a.dir, over * 0.5, R)
          }
        }
      }
    }
    if (pd.dot(playerStart) < 0.9999999) this.pos.copy(planet.pos).addScaledVector(pd, R + this.footAlt)
  }

  private updateGround(dt: number) {
    const planet = this.footPlanet
    if (!planet) return
    this.hitCd = Math.max(0, this.hitCd - dt)
    this.sparks.update(dt)
    this.swing.update(dt)
    const controlsOpen = !this.dom.controls.classList.contains('hidden')
    const buildEdge = this.input.pressed('KeyB') || (this.input.touchBuild && !this.buildWas)
    const turretEdge = this.input.pressed('KeyT') || (this.input.touchTurret && !this.turretWas)
    const upgradeEdge = this.input.pressed('KeyE') || (this.input.touchUpgrade && !this.upgradeWas)
    this.upgradeWas = this.input.touchUpgrade
    this.skillCd = Math.max(0, this.skillCd - dt)
    this.skillT = Math.max(0, this.skillT - dt)
    const skillEdge = this.input.pressed('KeyG') || (this.input.touchSkill && !this.skillWas)
    this.skillWas = this.input.touchSkill
    if (skillEdge && !controlsOpen) this.useSkill(planet)
    const orderEdge = this.input.pressed('KeyY') || (this.input.touchOrder && !this.orderWas)
    this.orderWas = this.input.touchOrder
    if (orderEdge && !controlsOpen) this.toggleOrders()
    if (!controlsOpen) {
      // Yerde: 4/5/6 yanındaki ekip, 7/8/9/0 üssün dizilimi.
      for (let i = 0; i < 4; i++) if (this.input.pressed(COLONY_KEYS[i].code)) this.setColonyOrder(COLONY_ORDERS[i].id)
      for (let i = 0; i < 3; i++) if (this.input.pressed(`Digit${i + 4}`)) this.setSquadOrder(SQUAD_ORDERS[i].id)
    }
    const squadEdge = this.input.pressed('KeyK') || (this.input.touchSquad && !this.squadWas)
    this.squadWas = this.input.touchSquad
    if (squadEdge && !controlsOpen) this.squadAction()
    // Anıtın yanında E kaseti oynatır (gemi yanındaysa parça takmak için U).
    if (upgradeEdge && !controlsOpen && this.nearMemorial()) this.playMemorial()
    else if (upgradeEdge && !controlsOpen && this.nearParkedShip()) this.openUpgrades()
    this.buildWas = this.input.touchBuild
    this.turretWas = this.input.touchTurret
    if (!controlsOpen) {
      if (buildEdge) this.baseAction()
      if (turretEdge) {
        const shift = this.input.down('ShiftLeft') || this.input.down('ShiftRight')
        // Dokunmatik: eksik olan tür (hava savunma yoksa önce o).
        const cc = this.colonyHere(planet)
        const auto: TurretKind = cc && cc.turrets.some((t) => t.alive && (t.kind ?? 'kara') === 'kara') && !cc.turrets.some((t) => t.alive && t.kind === 'hava') ? 'hava' : 'kara'
        this.placeTurret(shift ? 'hava' : this.input.touchTurret ? auto : 'kara')
      }
    }
    const c = this.colonyHere(planet)
    if (c) {
      this.updateColonyWave(c, planet, dt)
      this.updateSettlers(c, planet, dt)
    }
    this.updateUnits(planet, this.colonyHere(planet), dt)
    this.uprightUnits()
    this.updateTurrets(planet, this.colonyHere(planet), dt)
    this.separate(planet, this.colonyHere(planet))
    this.paintCoreBar(this.colonyHere(planet))
  }

  /** Kendi üssünün yanında: K ekibi toplar ya da yerdeki ekibi koloniye geri bırakır. */
  private squadAction() {
    const planet = this.footPlanet
    if (!planet) return
    const c = this.colonyHere(planet)
    const ground = this.units.filter((u) => u.alive && u.squad)
    if (!c || !this.mine(c) || this.coreDistance(c, planet) > this.coreReach(c) * 2) {
      this.toast(ground.length ? `Ekibin seninle (${ground.length}). Bir gezegene in, yerlilere ve düşman üssüne saldırsınlar.` : 'Ekip toplamak için kendi üssünün çekirdeğine yaklaş (K).')
      return
    }
    if (ground.length) {
      for (const u of ground) {
        u.squad = false
        u.colonyId = c.planetId
        u.goal = null
      }
      c.pop += ground.length
      this.toast(`Ekip koloniye döndü. Nüfus ${Math.floor(c.pop)}.`)
      return
    }
    const pool = this.units.filter((u) => u.alive && !u.invader && !u.squad && u.colonyId === c.planetId && u.faction === this.originId && u.kind !== 'worker')
    if (pool.length < 2) {
      this.toast('Ekip için üste en az 2 yerleşimci olmalı. Üssü yükselt, nüfus artsın.')
      return
    }
    const heroes = pool.filter((u) => isHero(u.kind)).slice(0, SQUAD_HEROES)
    const cmd = pool.filter((u) => u.kind === 'commander')
    const minions = pool.filter((u) => !isHero(u.kind) && u.kind !== 'commander')
    // Kışla (üs sv2+) ekip sınırını 2 artırır; komutan sınıra sayılmaz.
    const limit = Math.min(this.squadWant ?? this.crewCap(), this.crewCap())
    const room = Math.min(limit, pool.length - 1 - cmd.length)
    const pick = [...cmd, ...[...heroes, ...minions].slice(0, Math.max(0, room))]
    for (const u of pick) {
      u.squad = true
      u.colonyId = ''
      u.goal = null
    }
    c.pop = Math.max(0, c.pop - pick.filter((u) => u.kind !== 'commander').length)
    const h = pick.filter((u) => isHero(u.kind)).length
    this.questEvent('squad')
    this.toast(`Ekibin hazır: ${pick.length} kişi${h ? ` (${h} ana karakter)` : ''}. Gemine bin; indiğin gezegende yerlilere ve düşman üssüne saldırırlar.`)
    this.audio.collect()
  }

  /** Yerdeki ekip yeni kurulan karakola katılır; katılan sayısını döndürür. */
  private joinSquad(c: Colony) {
    const crew = this.units.filter((u) => u.alive && u.squad)
    for (const u of crew) {
      u.squad = false
      u.colonyId = c.planetId
      u.goal = null
    }
    c.pop += crew.length
    return crew.length
  }

  private squadSize() {
    if (this.layer === 'ship') return this.squad.length
    let n = 0
    for (const u of this.units) if (u.alive && u.squad) n++
    return n
  }

  private disembark(planet: Planet) {
    this.clearEscorts()
    this.landedCrew = this.squad.length
    if (this.squad.length) this.toast(`${planet.def.name}: ${this.squad.length} kişilik ekibinle indin. Kalkarken (L) kimlerin bineceğini, kimlerin kalacağını seçersin.`)
    if (!this.squad.length) return
    const R = planet.def.radius
    const me = vA.copy(this.pos).sub(planet.pos).normalize().clone()
    this.squad.forEach((m, i) => {
      const dir = this.offsetDir(me, (i / this.squad.length) * Math.PI * 2, 3.5 + (i % 2) * 1.5, R, new Vector3())
      const u = this.makeUnit(m.kind, this.originId, false, null, planet, dir)
      u.squad = true
      u.hullMax = m.hullMax
      u.hull = Math.max(1, m.hull)
    })
    this.squad = []
  }

  /** Eşlik gemisi yok olur: içindeki ekipten iki kişi de ölür. */
  /** Mahsur kalan ekip: düşen eşlik gemisinden sağ kurtulanlar. Gezegene inince sana katılırlar. */
  stranded: { planetId: string; universe: UniId; dir: Vector3; crew: { kind: SettlerKind; hull: number; hullMax: number }[] }[] = []

  /** Eşlik gemisi yok olur. İçindeki iki kişi: kara delikte ölür; bir gezegenin yakınındaysa düşer —
   *  yükseklik arttıkça ölme olasılığı artar; sağ kalanlar gezegende mahsur kalır, inince seni bulurlar. */
  private loseEscort(i: number, why: string, noSurvivors = false) {
    const e = this.escorts[i]
    if (!e) return
    const at = e.position.clone()
    this.fx.explosion(at, 0xff8a3a, 1.6)
    e.removeFromParent()
    this.disposeMats(e)
    this.escorts.splice(i, 1)
    this.escortAi.splice(i, 1)
    // Düşen gemideki ekip: o geminin taşıdığı kadar (en çok 5).
    const crew = this.squad.splice(0, Math.min(ESCORT_CREW, Math.max(0, this.squad.length - SHIP_CREW)))
    this.audio.boom()
    if (!crew.length) {
      this.toast(why)
      return
    }
    // En yakın inilebilir gezegen (uzay savaşı ayrı bir alanda olsa da savaşın başladığı yerin gezegeni sayılır).
    const from = this.pos
    let planet: Planet | null = null
    let alt = Infinity
    for (const p of this.planets) {
      if (p.def.landable === false || p.def.heat) continue
      const a = from.distanceTo(p.pos) - p.def.radius
      if (a < alt) {
        alt = a
        planet = p
      }
    }
    if (noSurvivors || !planet || alt > 320) {
      this.toast(`${why} İçindeki ${crew.length} kişi uzayda kayboldu.`)
      this.feed('✖', `Eşlik gemisi düştü: ${crew.length} kişi öldü`, 'bad')
      return
    }
    const live = crew.filter(() => Math.random() < clamp(1.05 - alt / 260, 0.1, 0.9))
    const dead = crew.length - live.length
    if (live.length) {
      const dir = this.toLocal(vO1.copy(from).sub(planet.pos).normalize(), planet, new Vector3())
      this.stranded.push({ planetId: planet.def.id, universe: this.universeId, dir, crew: live })
    }
    this.toast(`${why} Ekip ${planet.def.name}'a düştü: ${dead ? `${dead} kişi öldü` : 'herkes sağ'}${live.length ? `, ${live.length} kişi mahsur — inip kurtar.` : '.'}`)
    this.feed('⚑', `${planet.def.name}: ${live.length} mahsur ekip üyesi`, live.length ? 'bad' : 'bad')
  }

  /** Düşman mürettebatı: vurulan gemi bir gezegene yakınsa içindekiler yaralı olarak yüzeye düşer
   *  (yükseklik arttıkça ölme olasılığı artar); uzay boşluğunda patlayan gemiden kimse kurtulmaz. */
  fallen: { planetId: string; universe: UniId; dir: Vector3; faction: OriginId; n: number }[] = []
  crewFall(at: Vector3, faction: OriginId, n: number) {
    let planet: Planet | null = null
    let alt = Infinity
    for (const p of this.planets) {
      if (p.def.landable === false || p.def.heat) continue
      const a = at.distanceTo(p.pos) - p.def.radius
      if (a < alt) {
        alt = a
        planet = p
      }
    }
    if (!planet || alt > 320) return 0
    let live = 0
    for (let i = 0; i < n; i++) if (Math.random() < clamp(1.05 - alt / 260, 0.1, 0.9)) live++
    if (!live) return 0
    // Kendi türünün üssü varsa oraya sığınırlar.
    const c = this.colonies[planet.def.id]
    if (c && c.owner === faction && !this.mine(c)) {
      c.pop += live
      this.feed('⬇', `${live} ${factionName(faction)} mürettebatı ${planet.def.name} üssüne düştü`, 'info')
      return live
    }
    const dir = this.toLocal(vO1.copy(at).sub(planet.pos).normalize(), planet, new Vector3())
    this.fallen.push({ planetId: planet.def.id, universe: this.universeId, dir, faction, n: live })
    this.fx.column(vO2.copy(planet.pos).addScaledVector(vO1, planet.def.radius), vO1, 0xff9a5a, 18, 1.2, 0.8)
    this.feed('⬇', `${live} ${factionName(faction)} mürettebatı ${planet.def.name} yüzeyine düştü (yaralı)`, 'bad')
    if (this.layer === 'foot' && this.footPlanet === planet) this.spawnFallen(planet)
    return live
  }

  /** Düşen düşman mürettebatı: o gezegene inince (ya da oradaysan hemen) düştükleri yerde yarı canla belirir, saldırır. */
  private spawnFallen(planet: Planet) {
    const here = this.fallen.filter((f) => f.planetId === planet.def.id && f.universe === this.universeId)
    if (!here.length) return
    this.fallen = this.fallen.filter((f) => !here.includes(f))
    let n = 0
    for (const f of here) {
      const w = this.worldDir(f.dir, planet, new Vector3())
      for (let i = 0; i < f.n; i++) {
        const dir = this.offsetDir(w, Math.random() * Math.PI * 2, 1.5 + Math.random() * 3, planet.def.radius, new Vector3())
        const u = this.makeUnit(i % 3 === 2 ? 'brute' : 'runner', f.faction, true, null, planet, dir)
        u.hull = Math.max(1, u.hullMax * 0.5)
        u.fallen = true
        n++
      }
    }
    if (n) this.toast(`${n} düşman mürettebatı bu gezegene düşmüştü — yaralılar ama silahlılar!`)
  }

  /** İndiğin gezegende mahsur ekip varsa: konumlarında belirir, sana katılırlar. */
  private rescueStranded(planet: Planet) {
    const here = this.stranded.filter((s) => s.planetId === planet.def.id && s.universe === this.universeId)
    if (!here.length) return
    this.stranded = this.stranded.filter((s) => !here.includes(s))
    let n = 0
    for (const s of here) {
      const w = this.worldDir(s.dir, planet, new Vector3())
      for (const m of s.crew) {
        const dir = s.crew.length === 1 ? w.clone() : this.offsetDir(w, Math.random() * Math.PI * 2, 2 + Math.random() * 3, planet.def.radius, new Vector3())
        const u = this.makeUnit(m.kind, this.originId, false, null, planet, dir)
        u.squad = true
        u.hullMax = m.hullMax
        u.hull = Math.max(1, m.hull)
        n++
      }
    }
    this.toast(`Mahsur kalan ${n} ekip üyesi seni gördü ve sana katılıyor.`)
    this.feed('⚑', `${n} mahsur ekip üyesi kurtarıldı`, 'good')
    this.questEvent('rescue')
  }

  private buildEscorts() {
    this.clearEscorts()
    const n = Math.min(ESCORT_SLOTS.length, Math.ceil(Math.max(0, this.squad.length - SHIP_CREW) / ESCORT_CREW))
    for (let i = 0; i < n; i++) {
      const ship = buildShip(this.originId)
      ship.shield.visible = false
      // Eşlik gemisinde birinci şahıs kokpit (kollar, konsol) görünmez; camda senin ırkının pilotu oturur.
      ship.cockpit.visible = false
      ship.muzzle.visible = false
      addPilotSeat(ship.body, this.originId)
      ship.engineLight.removeFromParent()
      ship.root.scale.multiplyScalar(0.62)
      ship.root.position.copy(this.pos)
      ship.root.quaternion.copy(this.quat)
      this.scene.add(ship.root)
      this.escorts.push(ship.root)
      ship.root.userData.hull = 70
    }
  }

  private clearEscorts() {
    for (const e of this.escorts) {
      e.removeFromParent()
      this.disposeMats(e)
      // Eşlik gemilerinin geometrisi kendine ait: onu da bırak.
      e.traverse((o) => (o as Mesh).geometry?.dispose())
    }
    this.escorts = []
    this.escortAi = []
  }

  /** Eşlik gemileri: barışta kanat düzeni; savaşta her biri kendi hedefini seçer, çevresinde dalgalı
   *  manevra yapar, kısa seriler halinde ateş eder ve bazen ıskalar (Takip: yakındakini, Saldır: senin hedefine,
   *  Koru: sana yaklaşanı). */
  /** Eşlik gemilerinin dalacağı üs noktası: vurduğun üs ya da (Saldır emrinde) yakındaki düşman üssü; önce hava
   *  taretleri, sonra kara taretleri, en son çekirdek. */
  private escortBaseSpot(dt: number): { pos: Vector3; up: Vector3 } | null {
    if (this.baseFocus) {
      this.baseFocus.t -= dt
      if (this.baseFocus.t <= 0 || !this.colonies[this.baseFocus.id]) this.baseFocus = null
    }
    if (this.layer !== 'ship' || this.mode !== 'map') return null
    // Takip emri saldırıyı bırakır: eşlik gemileri yanına döner.
    if (this.escortOrder === 'takip') {
      this.baseFocus = null
      return null
    }
    let id = this.baseFocus?.id ?? null
    // Vurduğun üsten uzaklaştıysan (başka gezegene indin, döndün) eski hedefe kendiliğinden dalmazlar.
    if (id) {
      const core = this.coreSpots.find((x) => x.c.planetId === id)
      if (!core || core.pos.distanceTo(this.pos) > 300) {
        this.baseFocus = null
        id = null
      }
    }
    if (!id && this.escortOrder === 'saldir') {
      let bd = 260
      for (const sp of this.coreSpots) {
        if (!this.colonies[sp.c.planetId] || this.mine(sp.c) || !this.hostileToPlayer(sp.c.owner)) continue
        const d = sp.pos.distanceTo(this.pos)
        if (d < bd) {
          bd = d
          id = sp.c.planetId
        }
      }
    }
    if (!id) return null
    const tur = this.turretSpots.filter((x) => x.t.alive && x.c.planetId === id)
    const t = tur.find((x) => x.t.kind === 'hava') ?? tur[0]
    if (t) return t
    return this.coreSpots.find((x) => x.c.planetId === id) ?? null
  }
  escortAi: { target: Enemy | null; t: number; burst: number; cd: number; side: number; phase: number }[] = []
  setEscortOrder(o: 'takip' | 'saldir' | 'koru') {
    this.escortOrder = o
    // Emir değişince eski hedefler bırakılır (Takip: hemen yanına dönerler).
    for (const ai of this.escortAi) {
      ai.target = null
      ai.t = 0
    }
    if (o === 'takip') this.baseFocus = null
  }
  private updateEscorts(dt: number) {
    if (!this.escorts.length) return
    const show = this.layer === 'ship' && (this.mode === 'map' || this.mode === 'combat')
    const fight = this.fighting()
    while (this.escortAi.length < this.escorts.length) this.escortAi.push({ target: null, t: 0, burst: 0, cd: Math.random(), side: Math.random() < 0.5 ? -1 : 1, phase: Math.random() * 6 })
    const k = 1 - Math.exp(-(fight ? 2.6 : 5) * dt)
    const focus = this.pickedTarget?.alive ? this.pickedTarget : null
    const spot = show ? this.escortBaseSpot(dt) : null
    this.escorts.forEach((e, i) => {
      e.visible = show
      const ai = this.escortAi[i]
      ai.t -= dt
      // Hedef seçimi (birkaç saniyede bir yeniden düşünür).
      if (fight && (ai.t <= 0 || !ai.target?.alive)) {
        ai.t = 2.5 + Math.random() * 2.5
        let best: Enemy | null = this.escortOrder === 'saldir' && focus ? focus : null
        if (!best) {
          let bd = Infinity
          for (const en of this.enemies) {
            if (!en.alive) continue
            if (this.escortOrder === 'koru' && en.pos.distanceTo(this.pos) > 80) continue
            // Takip: yanından ayrılmaz, yalnız sana yaklaşanı (90 birim) yerinden vurur.
            if (this.escortOrder === 'takip' && en.pos.distanceTo(this.pos) > 90) continue
            const d = en.pos.distanceTo(e.position) * (0.7 + Math.random() * 0.6)
            if (d < bd) {
              bd = d
              best = en
            }
          }
        }
        ai.target = best
        ai.side = Math.random() < 0.5 ? -1 : 1
      }
      if (!fight) ai.target = null
      const slot = ESCORT_SLOTS[i % ESCORT_SLOTS.length]
      // Üsse saldırı: gemi hedefi yoksa (ya da Saldır emrinde) vurduğun üssün taretlerine ve çekirdeğine dalarlar.
      const onBase = spot && (!ai.target?.alive || !fight || (this.escortOrder === 'saldir' && !focus))
      if (onBase && spot) {
        ai.phase += dt * (0.6 + (i % 3) * 0.12)
        const r = 18 + Math.sin(ai.phase * 0.7) * 6
        const a = ai.phase * ai.side + i * 1.9
        vB.set(Math.cos(a), 0, Math.sin(a))
        vB.addScaledVector(spot.up, -vB.dot(spot.up)).normalize()
        vA.copy(spot.pos).addScaledVector(spot.up, 16 + (i % 3) * 4).addScaledVector(vB, r)
        if (e.position.distanceToSquared(this.pos) > 400 * 400) e.position.copy(this.pos)
        else e.position.lerp(vA, 1 - Math.exp(-2.4 * dt))
        vB.subVectors(spot.pos, e.position)
        if (vB.lengthSq() > 1e-4) {
          quatFromForward(qA, vB.normalize())
          e.quaternion.slerp(qA, 1 - Math.exp(-4 * dt))
        }
        if (!show || this.mode === 'upgrade') return
        ai.cd -= dt
        if (ai.cd > 0) return
        if (ai.burst <= 0) ai.burst = 3
        ai.burst--
        ai.cd = ai.burst > 0 ? 0.2 : 1.2 + Math.random() * 0.9
        const d = spot.pos.distanceTo(e.position)
        if (d > 120) return
        vB.copy(spot.pos).sub(e.position).normalize()
        const err = 0.03 + Math.random() * 0.04
        vB.x += (Math.random() - 0.5) * err
        vB.y += (Math.random() - 0.5) * err
        vB.z += (Math.random() - 0.5) * err
        vB.normalize()
        this.spawnShot(true, e.position, vB, (5 + Math.min(10, this.squad.length * 0.4)) * (this.escortOrder === 'saldir' ? 1.25 : 1), 'laser')
        return
      }
      if (ai.target?.alive && fight && this.escortOrder !== 'takip') {
        // Hedefin çevresinde dalgalı yörünge: yaklaş, yana kay, uzaklaş.
        ai.phase += dt * (0.7 + (i % 3) * 0.15)
        const r = 16 + Math.sin(ai.phase * 0.6) * 8
        const a = ai.phase * ai.side + i * 1.7
        vA.set(Math.cos(a) * r, Math.sin(ai.phase * 1.3 + i) * 7, Math.sin(a) * r).add(ai.target.pos)
        if (this.escortOrder === 'koru') vA.lerp(this.pos, 0.5)
      } else {
        const spread = this.escortOrder === 'koru' ? 0.55 : 1
        vA.set(slot[0] * spread, slot[1] * spread, slot[2] * spread).applyQuaternion(this.quat).add(this.pos)
      }
      // Çok uzakta kaldıysa ışınlanmaz: yanına gelir (seninle birlikte uçar).
      if (e.position.distanceToSquared(this.pos) > 400 * 400) e.position.copy(this.pos)
      else if (fight) {
        // Savaşta düzenden çıkıp savaş yerine uçarak geçer (hız sınırlı, sıçramaz).
        vB.subVectors(vA, e.position).multiplyScalar(k)
        const cap = (this.vel.length() + 70) * dt
        if (vB.length() > cap) vB.setLength(cap)
        e.position.add(vB)
      } else e.position.lerp(vA, k)
      // Yön: savaşta hedefe, barışta seninle aynı.
      if (ai.target?.alive && fight) {
        vB.subVectors(ai.target.pos, e.position)
        if (vB.lengthSq() > 1e-4) {
          quatFromForward(qA, vB.normalize())
          qB.copy(qA).multiply(qC.setFromAxisAngle(AXIS_Z, Math.sin(ai.phase * 2) * 0.5 * ai.side))
          e.quaternion.slerp(qB, 1 - Math.exp(-4 * dt))
        }
      } else e.quaternion.slerp(this.quat, k)
      if (!show || this.mode === 'upgrade' || !fight || !ai.target?.alive) return
      // Kısa seriler: 3 atış, sonra nefes; isabet kusursuz değil.
      ai.cd -= dt
      if (ai.cd > 0) return
      if (ai.burst <= 0) ai.burst = 3
      ai.burst--
      ai.cd = ai.burst > 0 ? 0.18 : 1.1 + Math.random() * 0.9
      const d = ai.target.pos.distanceTo(e.position)
      if (d > 190) return
      vB.copy(ai.target.pos).addScaledVector(ai.target.vel, d / 260).sub(e.position).normalize()
      const err = 0.05 + Math.random() * 0.06
      vB.x += (Math.random() - 0.5) * err
      vB.y += (Math.random() - 0.5) * err
      vB.z += (Math.random() - 0.5) * err
      vB.normalize()
      this.spawnShot(true, e.position, vB, (6 + Math.min(12, this.squad.length * 0.5)) * (this.escortOrder === 'saldir' ? 1.25 : 1), 'laser')
    })
  }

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
  /** Üssün askerlerini oluşturur: kayıtlı konumlardan ya da (ilk kez) çekirdeğin çevresinde. */
  private raiseGarrison(c: Colony, planet: Planet) {
    const n = Math.floor(Math.min(c.pop, this.capOf(c)))
    const saved = this.colonyRoster.get(c.planetId) ?? []
    // Üssün düzeni: kahramanlar (muhafız, okçu…), kaynak taşıyan işçiler ve dolaşan askerler.
    const plan = this.colonyPlan(c)
    let heroes = 0
    let workers = 0
    for (let i = 0; i < n; i++) {
      const was = saved[i]?.kind
      const kind: SettlerKind = was ?? (heroes < Math.min(plan.heroes, heroCap(c.level)) ? heroKind(heroes) : workers < plan.workers ? 'worker' : 'settler')
      if (isHero(kind)) heroes++
      else if (kind === 'worker') workers++
      this.spawnSettler(c, planet, kind)
      const u = this.units[this.units.length - 1]
      const at = saved[i]
      if (u && at) {
        this.worldDir(at.ldir, planet, u.dir)
        u.hull = Math.min(u.hullMax, Math.max(1, at.hull))
        u.root.position.copy(planet.pos).addScaledVector(u.dir, planet.def.radius + 1.05)
      }
    }
    return n
  }
  /** Gemideyken: istilacı için en yakın savunmacı, savunmacı için en yakın istilacı (26 birim içinde). */
  private groundFoe(u: Unit, R: number): Unit | null {
    let best: Unit | null = null
    let bd = u.invader ? 30 : 26
    for (const v of this.units) {
      if (!v.alive || v === u || v.faction === u.faction || v.invader === u.invader || this.pacted(u.faction, v.faction)) continue
      if (!u.invader && v.kind === 'worker') continue
      const d = this.arc(u.dir, v.dir, R)
      if (d < bd) {
        bd = d
        best = v
      }
    }
    return best
  }
  /** Botlar arası vuruş (bildirim akışını doldurmaz). */
  private botHit(u: Unit, dmg: number, planet: Planet) {
    u.hull -= dmg
    this.flash.flash(u.root, 0xff8a5a, 0.12, 0.5)
    if (u.hull <= 0) this.killUnit(u, planet, false)
  }

  /* ---------- Görünür ırk savaşı: çıkarma ----------
     Bir ırk, bulunduğun gezegendeki (odak) başka bir ırkın üssüne saldırırsa sonuç hemen hesaplanmaz: indirme gemisi
     iner, istilacılar çıkar, savunmacılarla çatışır. Savunmacılar ve çekirdek düşerse üs el değiştirir; istilacılar
     ölürse çıkarma püskürtülür. Uzaklaşırsan sonuç eski usul (güç oranıyla) hesaplanır. */
  groundWar: { planetId: string; by: OriginId; t: number; drop: { root: Group; t: number; ldir: Vector3 } | null; landed: boolean; sid?: number; n: number; reserve: number; at?: Vector3 } | null = null
  startGroundWar(v: Colony, by: OriginId, s?: Sortie, at?: Vector3) {
    if (this.groundWar) return false
    const planet = this.planetOf(v)
    if (!planet || planet !== this.focusPlanet || this.mine(v)) return false
    const n = s ? s.troops : 4 + Math.min(4, Math.floor(this.tierMul(by) * 2))
    this.groundWar = { planetId: v.planetId, by, t: 0, drop: null, landed: false, sid: s?.id, n, reserve: 0, at }
    if (s) {
      s.land = -1
      const f = s.fleetId ? this.fleets.find((x) => x.id === s.fleetId) : undefined
      if (f) {
        f.sortie = undefined
        this.removeFleet(f)
        s.fleetId = undefined
      }
    }
    this.callDefense(v, n * this.tierMul(by) / Math.max(1, this.tierMul(v.owner)))
    this.meetRace(by, `${v.planetName}'daki üsse çıkarma yaparken gördün.`)
    this.meetRace(v.owner, `${v.planetName}'daki üslerini gördün.`)
    this.feed('⚔', `${factionName(by)}, ${factionName(v.owner)} üssüne (${v.planetName}) ${n} asker indiriyor`, 'info')
    this.toast(`${factionName(by)} gemisi ${v.planetName}'daki ${factionName(v.owner)} üssüne ${n} asker indiriyor!`)
    return true
  }
  private endGroundWar() {
    const w = this.groundWar
    if (w?.drop) {
      const planet = this.planets.find((p) => p.def.id === w.planetId)
      if (planet && planet === this.focusPlanet) this.lifts.push({ root: w.drop.root, planet, ldir: w.drop.ldir, t: 0 })
      else {
        w.drop.root.removeFromParent()
        this.disposeMats(w.drop.root)
      }
    }
    this.groundWar = null
  }
  private gwInvaders(by: OriginId) {
    return this.units.filter((u) => u.alive && u.invader && u.faction === by && !u.brawl && !u.chaser && !u.fallen)
  }
  /** Görünür çıkarma yarıda kaldı (uzaklaştın): kalan askerlerle aynı kuralla soyut sürer. */
  private groundWarAbstract(w: NonNullable<Game['groundWar']>) {
    const inv = this.gwInvaders(w.by)
    const left = (w.landed ? inv.length : w.n) + w.reserve
    const s = this.sortieById(w.sid)
    for (const u of inv) {
      u.alive = false
      this.flash.forget(u.root)
      this.mapRoot.remove(u.root)
      this.disposeMats(u.root)
    }
    this.endGroundWar()
    if (!s) return
    s.land = undefined
    s.troops = left
    if (left <= 0) return this.dropSortie(s)
    this.startBrawl('raid', s, false)
  }
  private updateGroundWar(dt: number) {
    const w = this.groundWar
    if (!w) return
    const planet = this.planets.find((p) => p.def.id === w.planetId) ?? null
    const c = this.colonies[w.planetId]
    if (!planet || !c || c.owner === w.by || this.mine(c)) {
      const s = this.sortieById(w.sid)
      const left = this.gwInvaders(w.by).length + w.reserve
      this.endGroundWar()
      if (s && c && c.owner === w.by) {
        s.land = undefined
        s.troops = left
        this.joinGarrison(s, c)
      } else if (s) this.dropSortie(s)
      return
    }
    w.t += dt
    if (planet !== this.focusPlanet || w.t > 240) return this.groundWarAbstract(w)
    const onFoot = this.layer === 'foot' && this.footPlanet === planet
    const active = onFoot || this.shipGround === planet.def.id
    if (!active) return
    const R = planet.def.radius
    const core = this.worldDir(c.dir, planet, new Vector3())
    if (!w.drop && !w.landed) {
      const root = this.raceShipVisual(w.by).root
      root.scale.setScalar(1.8)
      this.mapRoot.add(root)
      const d = w.at ? this.worldDir(w.at, planet, new Vector3()) : this.offsetDir(core, Math.random() * Math.PI * 2, 24 + Math.random() * 8, R, new Vector3())
      w.drop = { root, t: 0, ldir: this.toLocal(d, planet, new Vector3()) }
    }
    const spawnAt = (d: Vector3, k: number, total: number) => {
      const kind: InvaderKind = k % 4 === 3 ? 'brute' : k % 3 === 2 ? 'spitter' : 'runner'
      const at = this.offsetDir(d, (k / Math.max(1, total)) * Math.PI * 2, 2 + Math.random() * 2, R, new Vector3())
      const u = this.makeUnit(kind, w.by, true, c, planet, at)
      const m = this.tierMul(w.by)
      u.hullMax = Math.round(u.hullMax * m)
      u.hull = u.hullMax
      if (!onFoot) this.unitLdir.set(u, this.toLocal(at, planet, new Vector3()))
      this.surfacePos(at, planet, 1.2, vO2)
      this.sparks.burst(vO2, u.spec.color, 6, 6, 1, at)
    }
    if (w.drop) {
      const dp = w.drop
      dp.t += dt
      const d = this.worldDir(dp.ldir, planet, vO5)
      // 0–3 sn iner; çatışma bitene dek yerde bekler (askerleri sağ kalırsa ona döner), sonra kalkıp gider.
      const h = dp.t < 3 ? 160 * (1 - dp.t / 3) ** 2 + 3 : 3
      dp.root.position.copy(planet.pos).addScaledVector(d, R + h)
      vO6.set(1, 0, 0).cross(d)
      if (vO6.lengthSq() < 1e-4) vO6.set(0, 0, 1)
      dp.root.up.copy(d)
      dp.root.lookAt(vO4.copy(dp.root.position).add(vO6))
      if (dp.t >= 3 && !w.landed) {
        w.landed = true
        // Gemideki asker sayısı kadar iner (aynı anda en çok 16; düştükçe gemiden yenisi çıkar).
        const first = Math.min(w.n, 16)
        w.reserve = w.n - first
        for (let i = 0; i < first; i++) spawnAt(d, i, first)
        this.audio.warning()
      }
    }
    if (!w.landed) return
    const inv = this.gwInvaders(w.by)
    if (w.reserve > 0 && inv.length < 16 && w.drop) {
      w.reserve--
      spawnAt(this.worldDir(w.drop.ldir, planet, new Vector3()), inv.length, 16)
    }
    const def = this.units.filter((u) => u.alive && !u.invader && u.colonyId === c.planetId && u.kind !== 'worker')
    if (!inv.length && w.reserve <= 0) {
      this.feed('⛨', `${factionName(c.owner)}, ${factionName(w.by)} çıkarmasını püskürttü (${c.planetName})`, 'info')
      c.hull = Math.max(1, c.hull - c.hullMax * 0.1)
      const s = this.sortieById(w.sid)
      this.endGroundWar()
      if (s) this.dropSortie(s)
      return
    }
    if (!def.length || c.hull <= 0) {
      const prev = c.owner
      const left = inv.length + w.reserve
      const s = this.sortieById(w.sid)
      this.endGroundWar()
      this.flipOwner(c, planet, w.by)
      c.pop = Math.max(1, left)
      if (s) {
        c.ships = s.ships
        this.dropSortie(s)
      }
      this.colonyRoster.delete(c.planetId)
      this.finLog?.push({ kind: 'flip', uid: c.universe, a: w.by, b: prev, planet: c.planetName, color: this.planetColorOf(c.universe, c.planetName) })
      this.feed('⚑', `${factionName(w.by)}, ${factionName(prev)} elindeki ${c.planetName} üssünü ele geçirdi (${left} asker kaldı)`, 'bad')
      this.toast(`${c.planetName}: ${factionName(w.by)} üssü ele geçirdi!`)
      // Yeni sahibin askerleri: gemideysen gelecek karede, yerdeysen hemen çıkar.
      if (onFoot) this.onLandColony(planet)
      else this.clearGround()
      return
    }
  }

  /** Gemideyken canlanan üs askerlerini kaydedip kaldırır. */
  private stashGround() {
    const id = this.shipGround
    if (!id) return
    const planet = this.planets.find((p) => p.def.id === id)
    const list = this.units.filter((u) => u.alive && u.colonyId === id && !u.invader && !u.squad && !u.assault)
    if (planet && this.colonies[id]) this.colonyRoster.set(id, list.map((u) => ({ kind: u.kind as SettlerKind, ldir: this.unitLdir.get(u)?.clone() ?? this.toLocal(u.dir, planet, new Vector3()), hull: u.hull })))
    // Yerdeki ekibin kaybolmaz: her biri olduğu yerde kalır (gemiyle dönünce yine orada görürsün, inince katılır).
    if (planet) this.strandUnits(this.units.filter((u) => u.alive && u.assault), planet)
    this.shipGround = null
    this.clearGround()
  }
  /** Yerdeki ekip üyelerini olduğu yerde kayda alır (kişi başı konum) ve sahneden kaldırır. */
  private strandUnits(list: Unit[], planet: Planet) {
    for (const u of list) {
      const at = this.unitLdir.get(u)?.clone() ?? this.toLocal(u.dir, planet, new Vector3())
      this.stranded.push({ planetId: planet.def.id, universe: this.universeId, dir: at, crew: [{ kind: u.kind as SettlerKind, hull: u.hull, hullMax: u.hullMax }] })
      u.alive = false
    }
  }
  /** Gezegende bıraktığın ekip üyelerini (mahsur kaydı) olduğu yerlerde canlı birim yapar: gemiden görünürler. */
  private unstrandHere(planet: Planet, foe: Colony | null) {
    const here = this.stranded.filter((x) => x.planetId === planet.def.id && x.universe === this.universeId)
    if (!here.length) return 0
    this.stranded = this.stranded.filter((x) => !here.includes(x))
    const hostile = Boolean(foe && !this.mine(foe) && this.hostileToPlayer(foe.owner))
    let n = 0
    for (const x of here) {
      const w = this.worldDir(x.dir, planet, new Vector3())
      x.crew.forEach((m, i) => {
        const dir = i === 0 ? w.clone() : this.offsetDir(w, Math.random() * Math.PI * 2, 1 + Math.random() * 2.5, planet.def.radius, new Vector3())
        const u = this.makeUnit(m.kind, this.originId, false, null, planet, dir)
        u.hullMax = m.hullMax
        u.hull = Math.max(1, m.hull)
        u.assault = true
        u.invader = hostile
        u.colonyId = hostile && foe ? foe.planetId : ''
        this.unitLdir.set(u, this.toLocal(u.dir, planet, new Vector3()))
        n++
      })
    }
    return n
  }
  /** Gemideyken, düşman üssü olmayan bir gezegende bıraktığın ekip: olduğu yerde bekler, gemiden görünür. */
  private updateOwnGround(planet: Planet, alt: number, dt: number) {
    const id = planet.def.id
    if (this.shipGround !== id) {
      if (this.shipGround) this.stashGround()
      if (!this.stranded.some((x) => x.planetId === id && x.universe === this.universeId)) return
      this.clearGround()
      this.shipGround = id
    }
    this.unstrandHere(planet, null)
    const grow = clamp(1 + alt / 70, 1, 3)
    const R = planet.def.radius
    for (const u of this.units) {
      if (!u.alive) continue
      const ld = this.unitLdir.get(u) ?? this.toLocal(u.dir, planet, new Vector3())
      this.worldDir(ld, planet, u.dir)
      u.phase += dt
      u.cool = Math.max(0, u.cool - dt)
      // Yerliler (Gariban, Ağa) yakındaysa ekibin onlarla savaşır: sen gemiden izlerken de.
      let prey: Local | null = null
      let pd = 45
      for (const l of this.locals) {
        if (!l.alive || l.friendly) continue
        const d = this.arc(u.dir, l.home, R)
        if (d < pd) {
          pd = d
          prey = l
        }
      }
      if (prey) {
        if (pd > 2.6) {
          this.slideToward(u.dir, prey.home, Math.min(pd - 2.4, u.spec.speed * dt), R)
          this.toLocal(u.dir, planet, ld)
          this.unitLdir.set(u, ld)
        } else if (u.cool <= 0) {
          u.cool = u.spec.cool ?? 1.1
          u.attack = 0.3
          this.hitLocal(prey, u.spec.dmg, planet, u.dir, 'unit', true)
        }
        u.attack = Math.max(0, u.attack - dt)
      }
      u.root.position.copy(planet.pos).addScaledVector(u.dir, planet.def.radius + 1.05 * grow)
      const b = this.unitBase.get(u) ?? u.root.scale.x
      if (!this.unitBase.has(u)) this.unitBase.set(u, b)
      u.root.scale.setScalar(b * grow)
      vO2.set(0, 1, 0).addScaledVector(u.dir, -u.dir.y)
      if (vO2.lengthSq() < 1e-6) vO2.set(1, 0, 0).addScaledVector(u.dir, -u.dir.x)
      vO2.normalize()
      vO3.crossVectors(u.dir, vO2).normalize()
      if (prey) {
        vO2.copy(prey.home).addScaledVector(u.dir, -prey.home.dot(u.dir))
        if (vO2.lengthSq() > 1e-8) {
          vO2.normalize()
          vO3.crossVectors(u.dir, vO2).normalize()
        }
      }
      u.root.quaternion.setFromRotationMatrix(basis.makeBasis(vO3, u.dir, vO2))
      this.stepRig(u.rig, prey && pd > 2.6 ? u.spec.speed * 0.6 : 0, false, u.attack)
    }
  }
  /** Gemideyken: odaktaki başka ırk üssünün askerleri (ve orada bıraktığın ekibin) yaşar. */
  private updateShipGround(dt: number) {
    const planet = this.layer === 'ship' ? this.focusPlanet : null
    const c = planet ? this.colonyHere(planet) : null
    if (!planet) {
      if (this.shipGround) this.stashGround()
      return
    }
    const R = planet.def.radius
    vO1.copy(this.pos).sub(planet.pos)
    const alt = vO1.length() - R
    vO1.normalize()
    if (alt > 600) {
      if (this.shipGround) this.stashGround()
      return
    }
    if (!c || this.mine(c)) {
      this.updateOwnGround(planet, alt, dt)
      return
    }
    if (this.shipGround !== c.planetId) {
      if (this.shipGround) this.stashGround()
      this.clearGround()
      this.raiseGarrison(c, planet)
      for (const u of this.units) this.unitLdir.set(u, this.toLocal(u.dir, planet, new Vector3()))
      this.shipGround = c.planetId
      this.unstrandHere(planet, c)
      this.meetRace(c.owner, `${planet.def.name}: gemiden bir üslerini gördün.`)
    }
    this.groundFireCd = Math.max(0, this.groundFireCd - dt)
    const hostile = this.hostileToPlayer(c.owner)
    // Yerde savaşan ekibin (sen gemideyken): kuşatma sürer; savunmacılar ve taretler düşerse ya da çekirdek
    // yıkılırsa üs çöker.
    if (hostile && this.units.some((u) => u.alive && u.assault)) {
      const defs = this.units.filter((u) => u.alive && !u.invader && u.colonyId === c.planetId).length
      if (c.hull <= 0 || (defs === 0 && !c.turrets.some((t) => t.alive))) {
        this.surrender(c, planet)
        return
      }
      if (!c.besieged) this.besiege(c.planetId)
    }
    const seen = hostile && alt < 200 && !(this.silent && this.vis < 20)
    const core = this.worldDir(c.dir, planet, vO4)
    const grow = clamp(1 + alt / 70, 1, 3)
    for (const u of this.units) {
      if (!u.alive) continue
      const ld = this.unitLdir.get(u) ?? this.toLocal(u.dir, planet, new Vector3())
      this.worldDir(ld, planet, u.dir)
      u.phase += dt
      u.cool = Math.max(0, u.cool - dt)
      u.attack = Math.max(0, u.attack - dt)
      const gap = this.arc(u.dir, vO1, R)
      let moving = false
      let face: Vector3 | null = null
      // Irklar arası çıkarma: istilacı ile savunmacı birbirine girer (sen gemideyken de).
      const foe = this.groundFoe(u, R)
      if (foe) {
        const fg = this.arc(u.dir, foe.dir, R)
        const reach = u.spec.reach + foe.spec.radius + u.spec.radius
        if (fg > reach * 0.8) {
          this.slideToward(u.dir, foe.dir, u.spec.speed * dt, R)
          moving = true
        }
        if (fg <= reach && u.cool <= 0) {
          u.cool = u.spec.cool
          u.attack = 0.35
          if (u.spec.reach > 6) this.tracers.fire(vO2.copy(u.root.position).addScaledVector(u.dir, 1.4), vO3.copy(foe.root.position).addScaledVector(foe.dir, 1), u.spec.color, 0.14, 0.18)
          this.botHit(foe, u.spec.dmg * (u.invader ? 1 : 1 + 0.15 * (c.level - 1)), planet)
        }
        face = foe.dir
      } else if (u.invader) {
        // Savunmacı kalmadıysa istilacı çekirdeğe yürür ve vurur.
        const cg = this.arc(u.dir, core, R)
        if (cg > CORE_RADIUS + 1.5) {
          this.slideToward(u.dir, core, u.spec.speed * dt, R)
          moving = true
        } else if (u.cool <= 0) {
          u.cool = u.spec.cool
          u.attack = 0.35
          c.hull -= u.spec.dmg
          this.surfacePos(core, planet, 2.2, vO2)
          this.sparks.burst(vO2, 0xffb15a, 5, 6, 0.9, core)
        }
        face = core
      }
      if (foe || u.invader) {
        ld.copy(this.toLocal(u.dir, planet, vO3))
        this.unitLdir.set(u, ld)
        u.root.position.copy(planet.pos).addScaledVector(u.dir, R + 1.05)
        if (!this.unitBase.has(u)) this.unitBase.set(u, u.root.scale.x)
        u.root.scale.setScalar((this.unitBase.get(u) ?? 1) * grow)
        if (face) {
          vO2.copy(face).addScaledVector(u.dir, -u.dir.dot(face))
          if (vO2.lengthSq() > 1e-8) {
            vO2.normalize()
            vO3.crossVectors(u.dir, vO2).normalize()
            u.root.quaternion.setFromRotationMatrix(basis.makeBasis(vO3, u.dir, vO2))
          }
        }
        this.stepRig(u.rig, moving ? u.spec.speed : 0.4, false, u.attack)
        continue
      }
      if (u.kind === 'worker' && !(seen && gap < 8)) {
        // İşçi: gemiden bakınca da yataklara gidip kazar, yükünü üsse taşır.
        this.workerTick(u, c, planet, core, dt)
        ld.copy(this.toLocal(u.dir, planet, vO3))
        this.unitLdir.set(u, ld)
        if (!this.unitBase.has(u)) this.unitBase.set(u, u.root.scale.x)
        u.root.scale.setScalar((this.unitBase.get(u) ?? 1) * grow)
        continue
      }
      // Muhafız ve diğer kahramanlar üssün dibinde nöbet tutar; askerler çevrede dolaşır.
      const keep = u.kind === 'guard' || isHero(u.kind) ? 8 : 22
      if (seen && gap < 120 && u.kind !== 'worker') {
        face = vO1
        if (u.spec.reach > 6) {
          // Uzak menzilli: gemine ateş eder (seyrek, az hasar).
          // Yerden ateş sınırlı: bütün üs için en çok 0,7 sn'de bir atış (kalabalık üs gemiyi eritmesin).
          if (u.cool <= 0 && this.groundFireCd <= 0 && gap < 70) {
            u.cool = u.spec.cool * 3
            this.groundFireCd = 0.7
            u.attack = 0.35
            vO2.copy(u.root.position).addScaledVector(u.dir, 1.4)
            this.tracers.fire(vO2, this.pos, u.spec.color, 0.14, 0.2)
            if (Math.random() < 0.4) this.hurtPlayer(1.5 * this.tierMul(c.owner))
          }
        } else {
          // Yakın dövüşçü: üssünden çok uzaklaşmadan altına koşar; gemi alçakta ve yanındaysa zıplayıp vurur.
          if (this.arc(u.dir, core, R) < 45 && gap > 2.5) {
            this.slideToward(u.dir, vO1, u.spec.speed * dt, R)
            moving = true
          }
          if (gap < 6 && alt < 10 && u.cool <= 0) {
            u.cool = u.spec.cool * 1.5
            u.attack = 0.4
            this.unitJump.set(u, 0.6)
            this.attackSound(u.rig, u.root.position, 0.9)
            if (u.root.position.distanceTo(this.pos) < 9) {
              this.hurtPlayer(Math.max(1.5, u.spec.dmg * 0.25) * this.tierMul(c.owner))
              this.hitMark = 0.12
            }
          }
        }
      } else {
        // Boşta: üssün çevresinde dolaşır.
        if (!u.goal || u.phase > 10 || this.arc(u.dir, u.goal, R) < 1.2) {
          u.goal ??= new Vector3()
          this.offsetDir(core, Math.random() * Math.PI * 2, 3 + Math.random() * (keep - 3), R, u.goal)
          u.phase = 0
        }
        if (this.arc(u.dir, u.goal, R) > 1.2) {
          this.slideToward(u.dir, u.goal, u.spec.speed * 0.45 * dt, R)
          moving = true
        }
        face = u.goal
      }
      ld.copy(this.toLocal(u.dir, planet, vO3))
      this.unitLdir.set(u, ld)
      const jt = Math.max(0, (this.unitJump.get(u) ?? 0) - dt)
      this.unitJump.set(u, jt)
      const hop = jt > 0 ? Math.sin((1 - jt / 0.6) * Math.PI) * 3.2 : 0
      u.root.position.copy(planet.pos).addScaledVector(u.dir, R + 1.05 + hop)
      if (!this.unitBase.has(u)) this.unitBase.set(u, u.root.scale.x)
      u.root.scale.setScalar((this.unitBase.get(u) ?? 1) * grow)
      if (face) {
        vO2.copy(face).addScaledVector(u.dir, -u.dir.dot(face))
        if (vO2.lengthSq() > 1e-8) {
          vO2.normalize()
          vO3.crossVectors(u.dir, vO2).normalize()
          u.root.quaternion.setFromRotationMatrix(basis.makeBasis(vO3, u.dir, vO2))
        }
      }
      this.stepRig(u.rig, moving ? u.spec.speed * 0.6 : 0, hop > 0.2, u.attack)
    }
  }

  private onLandColony(planet: Planet) {
    const c = this.colonyHere(planet)
    // Gemideyken bu üssün askerleri zaten canlıydı: oldukları yerden devam ederler.
    const live = Boolean(c && !this.mine(c) && this.shipGround === planet.def.id)
    this.shipGround = null
    if (!live) this.clearGround()
    else {
      // Gemiden görünürken irileşmişlerdi: yerde gerçek boylarına döner.
      for (const u of this.units) {
        const b = this.unitBase.get(u)
        if (b) u.root.scale.setScalar(b)
        u.root.position.copy(planet.pos).addScaledVector(u.dir, planet.def.radius + 1.05)
        if (u.assault) {
          // Yerde savaşan ekibin yeniden senin ekibin.
          u.assault = false
          u.invader = false
          u.squad = true
          u.colonyId = ''
        }
      }
    }
    if (!c) return
    c.state = 'idle'
    c.queue = []
    c.attacker = null
    c.countdown = Math.max(c.countdown, 12)
    c.besieged = false
    if (this.raid && this.raid.planetId === c.planetId && this.mine(c)) {
      // Baskına yetiştin: gemileri yolda; varınca askerleri dalga olarak iner.
      const by = this.raid.by
      const s = this.sortieById(this.raid.sid)
      this.raid = null
      if (s) this.toast(`Yetiştin! ${factionName(by)} gemileri yolda (${s.troops} asker, ~${this.sortieEta(s)} sn). Taretlerini hazırla.`)
      else this.toast(`Yetiştin! ${factionName(by)} saldırısı başlıyor; savun.`)
    }
    if (!this.mine(c)) {
      // Düşman üssü tüm birlikleriyle hazır bekler (gemideyken gördüklerin aynı yerlerinde).
      const n = live ? this.units.filter((u) => u.alive && u.colonyId === c.planetId).length : this.raiseGarrison(c, planet)
      this.toast(`${planet.def.name}: ${factionName(c.owner)} üssü — ${n} savunmacı. Hepsini ve taretleri düşürürsen (ya da çekirdeği yıkarsan) üs çöker; sonra B ile kendi üssünü kurarsın.`)
    }
    else if (c.kind === 'colony' && c.founded) this.toast(`${planet.def.name}: koloniye döndün. Nüfus ${Math.floor(c.pop)}.`)
    else this.toast(`${planet.def.name}: üssündesin. Sonraki dalga ${Math.ceil(c.countdown)} sn.`)
  }

  private onBoardColony() {
    const c = this.colonyHere()
    const had = this.units.some((u) => u.invader && !u.fallen && !u.chaser)
    // Başka ırkın üssünde: askerleri yerlerinde kalır, gemideyken de yaşarlar (konumları gezegene sabitlenir).
    const keep = c && !this.mine(c) ? this.units.filter((u) => u.alive && ((!u.invader && !u.squad && !u.fallen && u.colonyId === c.planetId) || u.assault)) : []
    const planet = this.footPlanet
    if (keep.length && planet && c) {
      for (const u of this.units) {
        if (keep.includes(u)) continue
        this.flash.forget(u.root)
        this.mapRoot.remove(u.root)
        this.disposeMats(u.root)
      }
      this.units = keep
      for (const u of keep) this.unitLdir.set(u, this.toLocal(u.dir, planet, new Vector3()))
      this.shipGround = c.planetId
    } else this.clearGround()
    if (c && (c.state === 'wave' || had)) {
      c.state = 'idle'
      c.queue = []
      c.attacker = null
      c.countdown = this.mine(c) ? 18 : BOT_WAVE_GAP
      if (this.mine(c)) this.toast('Dalga yarıda kaldı. Üs seni bekliyor.')
    }
  }

  /** Dar (dikey telefon) ekranda istem tek satırda kalsın: yalnız ilk iki eylem. */
  private footPrompt(): string {
    const text = this.footPromptFull()
    return this.camera.aspect < 1 ? text.split(' · ').slice(0, 2).join(' · ') : text
  }

  /** Jüpiter anıtına yakınlık (yürürken; üs kurma yasağı için). */
  private nearMonument(planet: Planet, reach: number) {
    if (planet.def.id !== 'jupiter') return false
    const up0 = planet.village?.userData.monument as Vector3 | undefined
    if (!up0) return false
    const at = this.worldDir(up0, planet, vO7).multiplyScalar(planet.def.radius).add(planet.pos)
    return at.distanceTo(this.pos) < reach
  }
  /** Jüpiter anıtının yanındaysan (yaya) kaset oynatılabilir. */
  memorialPlaying = false
  private nearMemorial(): boolean {
    const planet = this.footPlanet
    if (!planet || planet.def.id !== 'jupiter' || this.layer !== 'foot') return false
    const up0 = planet.village?.userData.monument as Vector3 | undefined
    if (!up0) return false
    const at = this.worldDir(up0, planet, vO7).multiplyScalar(planet.def.radius).add(planet.pos)
    return at.distanceTo(this.pos) < 16
  }
  playMemorial() {
    if (this.memorialPlaying || !this.nearMemorial()) return false
    this.memorialPlaying = true
    this.toast('▶ Anıt kaydı çalıyor…')
    this.audio.playClip('anit-kayit', () => {
      this.memorialPlaying = false
      this.toast('■ Kayıt bitti. İstersen yeniden oynat (E).')
    })
    return true
  }
  private footPromptFull(): string {
    const planet = this.footPlanet
    if (!planet) return ''
    if (this.nearMemorial()) return this.memorialPlaying ? '▶ Anıt kaydı çalıyor…' : 'E — kaseti oynat (anıt kaydı)'
    const dep = this.nearDeposit(planet)
    if (dep) return `F / Yumruk — kaz: ${dep.kind === 'ore' ? 'maden' : 'kristal'} yatağı (${dep.left} vuruş kaldı)`
    if (this.nearParkedShip() && this.shipReady()) {
      const price = this.tutorialAt('upgrade') ? this.cheapestUpgrade() : null
      if (price !== null && this.canUpgrade()) return 'U — gemiye parça tak · L — bin'
      if (price !== null) return `Gemi · sonraki parça: ${this.costText(price)} · L — bin`
    }
    const nearShip = this.pos.distanceTo(this.parkedShip) < 14 && this.shipReady()
    const tail = nearShip ? `L — bin · ${planet.def.name}` : `${planet.def.name} · Boşluk zıpla · F yumruk`
    const c = this.colonyHere(planet)
    if (!c) {
      if (planet.def.landable === false || planet.def.heat) return tail
      const main = Boolean(planet.def.home && this.isHome())
      return `B — ${main ? 'üs kur' : 'karakol kur'} (${main ? BASE_COST_HOME : OUTPOST_COST}) · ${tail}`
    }
    if (!this.mine(c)) return `${factionName(c.owner)} üssü — çekirdeğe vur (F) · ${tail}`
    const near = this.coreDistance(c, planet) <= this.coreReach(c)
    if (near) {
      const act = c.hull < c.hullMax * 0.999 ? `onar (${REPAIR_COST})` : c.level < MAX_LEVEL ? `yükselt (${this.costText(this.colonyUpCost(c.level + 1))})` : 'üs tam'
      const crew = this.units.some((u) => u.alive && u.squad)
      const bits = [this.tutorialAt('fortify') ? `B — ${act}` : '', this.tutorialAt('squad') ? `K — ${crew ? 'ekibi bırak' : 'ekip topla'}` : '', this.tutorialAt('fortify') ? `T — taret (${TURRET_COST} · ⛏ 2)` : '', tail]
      return bits.filter(Boolean).join(' · ')
    }
    return this.tutorialAt('fortify') ? `T — taret (${TURRET_COST} · ⛏ 2) · ${tail}` : tail
  }

  private paintBase() {
    const hud = must<HTMLElement>('base-hud')
    const planet = this.footPlanet
    const c = this.layer === 'foot' ? this.colonyHere(planet) : null
    hud.classList.toggle('hidden', !c)
    document.body.classList.toggle('base-on', Boolean(c))
    this.domSet('colony-flag', `Koloni ${this.colonyCount()}`)
    must<HTMLElement>('colony-flag').classList.toggle('hidden', this.colonyCount() === 0)
    this.domSet('res-chip', `⛏ ${this.ore} · ◆ ${this.crystal}`)
    must<HTMLElement>('silent-flag').classList.toggle('hidden', !(this.silent && this.layer === 'ship'))
    const raidEl = must<HTMLElement>('raid-flag')
    raidEl.classList.toggle('hidden', !this.raid)
    if (this.raid) this.domSet('raid-flag', `⚠ ${this.colonies[this.raid.planetId]?.planetName ?? ''} ${this.raid.t > 0 ? `· düşman ${Math.ceil(this.raid.t)} sn uzakta` : '· çatışma sürüyor'}`)
    const crew = this.squadSize()
    this.domSet('squad-flag', `Ekip ${crew}`)
    must<HTMLElement>('squad-flag').classList.toggle('hidden', crew === 0)
    const own = c && this.mine(c) && planet && this.coreDistance(c, planet) <= this.coreReach(c) * 2
    document.body.classList.toggle('squad-ready', Boolean(own))
    document.body.classList.toggle('order-ready', this.layer === 'foot' && Boolean((c && this.mine(c)) || crew > 0))
    const sk = skillOf(this.originId)
    const skBtn = document.querySelector<HTMLButtonElement>('#touch-buttons button[data-act="skill"]')
    const skTxt = this.skillCd > 0 ? `${Math.ceil(this.skillCd)} sn` : sk.name
    if (skBtn && skBtn.textContent !== skTxt) skBtn.textContent = skTxt
    this.domSet('skill-chip', this.layer === 'foot' ? (this.skillCd > 0 ? `G · ${sk.name} ${Math.ceil(this.skillCd)} sn` : `G · ${sk.name} hazır`) : '')
    must<HTMLElement>('skill-chip').classList.toggle('hidden', this.layer !== 'foot')
    if (!c) return
    let title: string
    if (!this.mine(c)) title = `${factionName(c.owner)} üssü · sv ${c.level} · düşman`
    else if (c.kind === 'main') title = `Ana üs · sv ${c.level} · rekor dalga ${this.save.bestWave}`
    else title = c.founded ? `Koloni · sv ${c.level}` : `Karakol · kuşatma ${Math.min(c.wave, SIEGE_WAVES)}/${SIEGE_WAVES}`
    this.domSet('base-title', title)
    must<HTMLElement>('base-core-fill').style.width = `${clamp(c.hull / c.hullMax, 0, 1) * 100}%`
    const left = c.queue.length + this.units.filter((u) => u.alive && u.invader).length
    const cap = this.capOf(c)
    let line: string
    if (c.state === 'wave') line = `Dalga ${c.wave + 1} · ${c.attacker ? factionName(c.attacker) : ''} · kalan ${left}`
    else if (this.mine(c)) line = `Sıradaki dalga ${Math.max(0, Math.ceil(c.countdown))} sn`
    else {
      const def = this.units.filter((u) => u.alive && !u.invader && u.colonyId === c.planetId).length
      const tur = c.turrets.filter((t) => t.alive).length
      const core = Math.max(0, Math.round((c.hull / c.hullMax) * 100))
      line = c.besieged ? `Kuşatma · savunmacı ${def} · taret ${tur} · çekirdek %${core}` : `Savunmacı ${def} · taret ${tur} · çekirdek %${core} — hepsi düşerse ya da çekirdek yıkılırsa üs çöker`
    }
    if (!this.mine(c)) {
      this.domSet('base-line', line)
      return
    }
    const store = this.mine(c) && c.level < MAX_LEVEL && c === this.homeColony() ? ` · Ganimet deposu ${Math.floor(c.store ?? 0)}/${UPGRADE_COST[c.level + 1]}` : ''
    const d = Game.districtOf(c.level)
    const houses = d.filter((b) => b.kind === 'ev').length
    const extra = [c.level >= 2 ? 'Kışla +2 ekip' : '', c.level >= 3 ? 'Atölye −%15 parça' : '', c.level >= 4 ? 'Gözcü +%25 menzil' : ''].filter(Boolean).join(' · ')
    this.domSet('base-line', `${line} · Nüfus ${Math.floor(c.pop)}/${cap} · Taret ${c.turrets.length}/${turretSlots(c.level)}${store} · ${houses} ev${extra ? ' · ' + extra : ''}`)
  }

  /* ---------- Botlar: diğer türlerin üsleri ---------- */

  private botColony(planet: { def: PlanetDef }, owner: OriginId, level: number, rnd: () => number, uid: UniId = this.universeId) {
    const R = planet.def.radius
    const dir = new Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5)
    if (dir.lengthSq() < 1e-4) dir.set(0, 1, 0)
    dir.normalize()
    const c = this.newColony(planet, owner, false, level, dir, uid)
    c.founded = true
    c.countdown = BOT_WAVE_GAP * (0.5 + rnd())
    c.pop = settlerCap(level, 0) * 0.75
    const count = Math.min(turretSlots(level), level + 1)
    for (let i = 0; i < count; i++) {
      const d = this.offsetDir(dir, (i / count) * Math.PI * 2 + rnd(), 8 + rnd() * 4, R, new Vector3())
      const lvl = Math.max(1, Math.min(TURRET_MAX_LVL, Math.ceil(level / 2)))
      c.turrets.push({ dir: d, root: new Group(), head: new Group(), cool: rnd(), hull: Math.round(TURRET_HULL * turretLvlMul(lvl)), alive: true, kind: i % 2 === 1 ? 'hava' : 'kara', lvl })
    }
    this.colonies[planet.def.id] = c
    return c
  }

  private seedBotColonies() {
    const uid = this.universeId
    if (this.botSeeded.has(uid)) return
    this.botSeeded.add(uid)
    // Ev sistemleri dünya kurulurken tohumlanır (seedWorld); oyuncunun ev sisteminde başta bot yok.
    if (ORIGINS.some((o) => homeSystem(o.id) === uid)) return
    const rnd = makeRng(hashSeed(`bots:${uid}`))
    const others = ORIGINS.map((o) => o.id).filter((id) => id !== this.originId)
    const homeOwner = ORIGINS.find((o) => homeSystem(o.id) === uid && o.id !== this.originId)
    const homePlanet = this.planets.find((p) => p.def.home)
    if (homeOwner && homePlanet && !this.colonies[homePlanet.def.id]) this.botColony(homePlanet, homeOwner.id, 3, rnd)
    const free = () => this.planets.filter((p) => p.def.landable !== false && !p.def.heat && !p.def.home && !this.colonies[p.def.id])
    const count = Math.floor(rnd() * 3)
    for (let i = 0; i < count; i++) {
      const pool = free()
      if (!pool.length) break
      const planet = pool[Math.floor(rnd() * pool.length)]
      this.botColony(planet, others[Math.floor(rnd() * others.length)], 1 + Math.floor(rnd() * 2), rnd)
    }
  }

  /* ---------- Dünya: türler, ev sistemleri, bot genişlemesi ---------- */

  /** Her tür kendi ev sisteminde, ev gezegeninde karakolla başlar. Oyuncunun sistemi oyuncunun. */
  private seedWorld() {
    for (const o of ORIGINS) {
      const uid = homeSystem(o.id)
      this.botSeeded.add(uid)
      if (o.id === this.originId) continue
      const def = UNIVERSES[uid].planets.find((d) => d.home)
      if (!def || this.colonies[def.id]) continue
      const rnd = makeRng(hashSeed(`world:${uid}`))
      const t = WAR[o.id].tier
      const c = this.botColony({ def }, o.id, t === 'kadim' ? 4 : t === 'gelişmiş' ? 3 : BOT_START_LEVEL, rnd, uid)
      c.countdown = BOT_WAVE_GAP
      c.pop = this.capOf(c)
    }
  }

  /** Oyun başında tek düşman: yurdu sana en yakın ırk (kapı komşusu). Öteki ırklar barışta başlar (sen ya da
   *  onlar bozana dek saldırmazlar). Rakip, senin sisteminde küçük bir karakol tutar: eğitimin hava savunma ve
   *  işgal adımları onunla yapılır (az asker, yardım çağırmaz). Ana üslerine saldırmak ileride, güçlenince. */
  rival: OriginId | null = null
  private seedRival() {
    const home = homeSystem(this.originId)
    const links = UNIVERSES[home].holes.filter((h) => h.kind === 'worm' && h.to).map((h) => h.to as UniId)
    const kin = (id: OriginId) => (this.originId === 'tombis' && id === 'kepler452') || (this.originId === 'kepler452' && id === 'tombis')
    const others = ORIGINS.map((o) => o.id).filter((id) => id !== this.originId)
    const pool = others.filter((id) => !kin(id))
    const rival = pool.find((id) => links.includes(homeSystem(id))) ?? pool[0]
    this.rival = rival
    for (const id of others) {
      const r = this.relOf(id)
      r.rel = id === rival ? -40 : Math.max(r.rel, 12)
    }
    const homeDef = UNIVERSES[home].planets.find((d) => d.home)
    const far = (d: PlanetDef) => (homeDef ? Math.hypot(d.x - homeDef.x, d.y - homeDef.y, d.z - homeDef.z) : 0)
    const spots = UNIVERSES[home].planets
      .filter((d) => d.landable !== false && !d.heat && !d.home && !this.colonies[d.id] && d.radius >= 30 && !d.village)
      .sort((a, b) => far(b) - far(a))
    const def = spots[0]
    if (!def || !rival) return
    const c = this.botColony({ def }, rival, 1, makeRng(hashSeed(`rival:${home}`)), home)
    c.pop = 4
    c.ships = 1
    c.tutorialPost = true
    c.countdown = BOT_WAVE_GAP
    this.cleared.add(def.id)
    this.nativesLeft.set(def.id, 0)
    // Rakibin yurdunda, ana üssünden uzak küçük sınır karakolu: solucan deliğinden sonraki ilk işgal (ana üs sonra).
    const rh = homeSystem(rival)
    const rHome = UNIVERSES[rh].planets.find((d) => d.home)
    const rFar = (d: PlanetDef) => (rHome ? Math.hypot(d.x - rHome.x, d.y - rHome.y, d.z - rHome.z) : 0)
    const bSpot = UNIVERSES[rh].planets
      .filter((d) => d.landable !== false && !d.heat && !d.home && !this.colonies[d.id] && d.radius >= 24 && !d.village)
      .sort((a, b) => rFar(b) - rFar(a))[0]
    if (!bSpot) return
    const b = this.botColony({ def: bSpot }, rival, 1, makeRng(hashSeed(`border:${rh}`)), rh)
    b.pop = 4
    b.ships = 1
    b.tutorialPost = true
    b.borderPost = true
    b.countdown = BOT_WAVE_GAP
    this.cleared.add(bSpot.id)
    this.nativesLeft.set(bSpot.id, 0)
  }

  /** Oyuncunun ev gezegeninde başlangıç karakolu (sv 1, bir taret). */
  private foundStartOutpost(planet: Planet, towardWorld: Vector3) {
    const R = planet.def.radius
    const local = this.toLocal(towardWorld, planet, new Vector3())
    const c = this.newColony(planet, this.originId, true, 1, local)
    c.countdown = 90
    c.store = 0
    this.colonies[planet.def.id] = c
    this.attachColony(c, planet)
    this.addTurret(c, planet, this.offsetDir(local, 0.8, 7, R, new Vector3()))
    this.cleared.add(planet.def.id)
  }

  private homeColony() {
    const list = Object.values(this.colonies).filter((c) => this.mine(c))
    return list.find((c) => c.kind === 'main') ?? list[0] ?? null
  }

  private planetOf(c: Colony) {
    if (c.universe !== this.universeId) return null
    return this.planets.find((p) => p.def.id === c.planetId) ?? null
  }

  private spawnHomePatrols(n: number) {
    const home = this.planets.find((p) => p.def.home)
    const at = home ? home.pos : new Vector3()
    for (let i = 0; i < n; i++) {
      const a = (i / Math.max(1, n)) * Math.PI * 2 + Math.random() * 0.6
      const r = (home ? home.def.radius : 40) + 110 + Math.random() * 70
      const pos = new Vector3(Math.cos(a) * r, (Math.random() - 0.5) * 30, Math.sin(a) * r).add(at)
      const fleet = this.spawnFleet(1, 0, pos, 'patrol')
      fleet.small = true
      if (home) {
        fleet.around = home
        fleet.offset = pos.clone().sub(home.pos)
      }
    }
  }

  /** Ev sisteminde eğitim gemileri 3-5 arasında tutulur. */
  private keepHomePatrols(dt: number) {
    // Eğitimden sonra gökyüzünde yalnız gerçek ırkların gemileri olur: ev sisteminde eğitim gemisi yeniden doğmaz,
    // kalanlar çekip gider.
    if (this.tutorialAt('aa')) {
      if (this.testGates !== false) for (const f of this.fleets) if (f.small && f.state !== 'leave' && !this.enemies.some((e) => e.alive)) f.state = 'leave'
      return
    }
    if (!this.isHome() || this.layer !== 'ship') return
    this.homePatrolT -= dt
    const live = this.fleets.filter((f) => f.small).length + this.enemies.filter((e) => e.alive && e.small).length
    this.homePatrols = this.fleets.filter((f) => f.small).length
    if (live >= 1 || this.homePatrolT > 0) return
    this.homePatrolT = 90
    this.spawnHomePatrols(1)
    this.homePatrols++
  }

  nativesLeftOf(planet: { def: PlanetDef }) {
    const id = planet.def.id
    if (this.cleared.has(id)) return 0
    const n = this.nativesLeft.get(id)
    if (n !== undefined) return n
    // Kalabalık yerliler: gezegen büyüdükçe daha çok (6–10); hepsi yenilince karakol hemen kurulur.
    const base = clamp(6 + Math.floor(planet.def.radius / 80), 6, 10)
    this.nativesLeft.set(id, base)
    return base
  }

  /** Gemiden yerli kampına ateş: görünen yerli figürü vurulursa bir yerli eksilir. */
  /** Gemiden ateş: odak gezegendeki yerlilere ve üs askerlerine isabet (kalıcı yerliler gemiden de vurulur). */
  private hitNatives(shot: Shot) {
    if (this.layer !== 'ship') return false
    const planet = this.focusPlanet
    if (!planet || planet.pos.distanceTo(shot.pos) > planet.def.radius + 60) return false
    for (const local of this.locals) {
      if (!local.alive || local.friendly) continue
      const k = local.root.scale.x / Math.max(0.01, local.base)
      vO1.copy(local.root.position).addScaledVector(local.home, 1.1 * k)
      if (distPointSeg(vO1, shot.prev, shot.pos) > 1.4 * k + (shot.kind === 'rocket' ? 1.5 : 0)) continue
      this.hitMark = 0.18
      this.hitLocal(local, shot.dmg, planet, local.home, 'player')
      if (shot.kind === 'rocket' || shot.kind === 'plasma') this.groundBlast(shot, planet)
      return true
    }
    for (const u of this.units.slice()) {
      if (!u.alive || !this.hostileToPlayer(u.faction)) continue
      const k = u.root.scale.x / Math.max(0.01, this.unitBase.get(u) ?? u.root.scale.x)
      vO1.copy(u.root.position).addScaledVector(u.dir, 1.1 * k)
      if (distPointSeg(vO1, shot.prev, shot.pos) > 1.4 * k + (shot.kind === 'rocket' ? 1.5 : 0)) continue
      this.hitMark = 0.18
      this.hitUnit(u, shot.dmg, u.dir, planet, false, 'player')
      this.unitLdir.set(u, this.toLocal(u.dir, planet, new Vector3()))
      if (shot.kind === 'rocket' || shot.kind === 'plasma') this.groundBlast(shot, planet)
      return true
    }
    return false
  }

  /** Merminin içine girdiği gezegen (yüzeyin hemen altı). */
  private shotPlanet(shot: Shot) {
    for (const p of this.planets) {
      if (p.def.heat) continue
      const d = p.pos.distanceTo(shot.pos)
      if (d < p.def.radius + 0.4 && d > p.def.radius * 0.5) return p
    }
    return null
  }

  /** Yere isabet: füze/plazma büyük patlar, yer alev alır (birkaç saniye yanar); çevredekilere sıçrama hasarı. */
  private groundBlast(shot: Shot, planet: Planet) {
    const up = vO2.copy(shot.pos).sub(planet.pos).normalize().clone()
    const at = planet.pos.clone().addScaledVector(up, planet.def.radius + 0.3)
    const big = shot.kind === 'rocket' || shot.kind === 'plasma'
    if (!big) {
      this.fx.flash(at, 0xffd090, 1.6, 0.18)
      this.fx.puff(at, 0x6a6058, 3, 0.8, 0.8, up)
      return
    }
    const col = shot.kind === 'plasma' ? 0x6affb0 : 0xff7a3a
    // Yer patlaması: ışık, ateş topu, yükselen koyu duman (iri moloz yok: yakından kutu gibi görünüyordu).
    this.fx.flash(at, 0xfff0d0, 7, 0.22)
    this.fx.flash(vO6.copy(at).addScaledVector(up, 1.5), shot.kind === 'plasma' ? 0x9affd0 : 0xffb060, 10, 0.45)
    this.fx.puff(at, col, 7, 1.6, 0.6, up, true)
    this.fx.puff(vO6.copy(at).addScaledVector(up, 1), 0x2a2622, 6, 1.8, 1.8, up)
    this.fx.wave(at, shot.kind === 'plasma' ? 0x9affd0 : 0xffb070, 9, 0.5)
    this.audio.boom()
    this.trauma = Math.min(0.6, this.trauma + 0.08)
    const rocket = shot.kind === 'rocket' && shot.friendly
    // Yanıcı başlık: alev 2 sn boyunca çevresindeki askerleri hafifçe yakar.
    const burn = rocket && this.rocketBurn > 0 ? shot.dmg * 0.07 * this.rocketBurn : 0
    this.fires.push({ planet, ldir: this.toLocal(up, planet, new Vector3()), t: 0, life: (burn ? 3.6 : 3.2) + Math.random(), plasma: shot.kind === 'plasma', tick: 0, burn, burnTick: 0.5 })
    // Sıçrama: 6 birim (geniş başlıkla daha geniş) içindeki yerliler ve düşman askerleri.
    if (planet !== this.focusPlanet) return
    const r = 6 * (rocket ? this.rocketBlast : 1)
    if (r > 6) this.fx.wave(at, 0xffd090, r * 1.4, 0.45)
    for (const local of this.locals) {
      if (!local.alive || local.friendly) continue
      const d = local.root.position.distanceTo(at)
      if (d < r) this.hitLocal(local, shot.dmg * 0.6 * (1 - (d / r) * 0.75), planet, up, 'player')
    }
    for (const u of this.units.slice()) {
      if (!u.alive || !this.hostileToPlayer(u.faction)) continue
      const d = u.root.position.distanceTo(at)
      if (d < r) {
        this.hitUnit(u, shot.dmg * 0.6 * (1 - (d / r) * 0.75), up, planet, false, 'player')
        if (u.alive && this.layer === 'ship') this.unitLdir.set(u, this.toLocal(u.dir, planet, new Vector3()))
      }
    }
  }

  /** Yerde yanan alevler: gezegene sabit; titreyen alev, kıvılcım ve koyu duman. */
  fires: { planet: Planet; ldir: Vector3; t: number; life: number; plasma: boolean; tick: number; burn?: number; burnTick?: number }[] = []
  private updateFires(dt: number) {
    for (const f of this.fires) {
      f.t += dt
      if (f.burn && f.t <= BURN_TIME + 0.05 && (this.mode === 'map' || this.mode === 'combat')) {
        f.burnTick = (f.burnTick ?? 0.5) - dt
        if (f.burnTick <= 0) {
          f.burnTick = 0.5
          this.fireBurn(f.planet, this.worldDir(f.ldir, f.planet, new Vector3()), f.burn * 0.5)
        }
      }
      f.tick -= dt
      if (f.tick > 0) continue
      f.tick = 0.09
      const up = this.worldDir(f.ldir, f.planet, vO3)
      const at = vO4.copy(f.planet.pos).addScaledVector(up, f.planet.def.radius + 0.6)
      const k = 1 - f.t / f.life
      this.fx.puff(at, f.plasma ? 0x6affb0 : Math.random() < 0.5 ? 0xff8a2a : 0xffc040, 2, 1.1 * k + 0.3, 0.45, up, true)
      if (Math.random() < 0.5) this.fx.flash(at, f.plasma ? 0x9affd0 : 0xffa040, 2.2 * k + 0.5, 0.12)
      if (Math.random() < 0.35) this.fx.puff(vO5.copy(at).addScaledVector(up, 1.2), 0x2a2622, 1, 1.4, 1.6, up)
    }
    this.fires = this.fires.filter((f) => f.t < f.life)
  }

  /** Yanıcı alev: 5 birim içindeki düşman askerleri ve yerliler hafifçe yanar (sen ve dostların yanmaz). */
  private fireBurn(planet: Planet, up: Vector3, dmg: number) {
    if (planet !== this.focusPlanet && planet !== this.footPlanet) return
    const at = planet.pos.clone().addScaledVector(up, planet.def.radius + 0.3)
    for (const local of this.locals) {
      if (!local.alive || local.friendly) continue
      if (local.root.position.distanceTo(at) < 5) this.hitLocal(local, dmg, planet, up, 'player', true)
    }
    for (const u of this.units.slice()) {
      if (!u.alive || !this.hostileToPlayer(u.faction)) continue
      if (u.root.position.distanceTo(at) < 5) this.hitUnit(u, dmg, up, planet, false, 'player')
    }
  }

  /** Yanan üs parçaları (yanıcı roket): taret ya da çekirdek 2 sn hafifçe yanar. */
  baseBurns: { spot: { c: Colony; planet: Planet; pos: Vector3; up: Vector3; t?: Turret }; t: number; dps: number; tick: number }[] = []
  private updateBaseBurns(dt: number) {
    if (!this.baseBurns.length) return
    for (const b of this.baseBurns) {
      b.t -= dt
      b.tick -= dt
      if (Math.random() < dt * 10) this.fx.puff(b.spot.pos, Math.random() < 0.5 ? 0xff8a2a : 0xffc040, 1, 1.1, 0.5, b.spot.up, true)
      if (b.tick > 0) continue
      b.tick = 0.5
      const c = b.spot.c
      if (!this.colonies[c.planetId]) {
        b.t = 0
        continue
      }
      const dmg = b.dps * 0.5
      const tur = b.spot.t
      if (tur) {
        if (!tur.alive) {
          b.t = 0
          continue
        }
        tur.hull -= dmg
        this.floatDamage(b.spot.pos, Math.max(1, Math.round(dmg)))
        if (tur.hull <= 0) {
          this.destroyTurret(c, tur, b.spot.planet)
          this.fx.explosion(b.spot.pos, 0xff8a3a, 1.5, b.spot.up)
          b.t = 0
        }
      } else {
        // Yanma da yörünge tabanının (%30) altına indiremez.
        const real = dmg * coreArmor(c.level) * 0.5
        if (c.hull - real <= c.hullMax * 0.3) {
          b.t = 0
          continue
        }
        this.damageOutpost(c, b.spot.planet, dmg * 0.5, b.spot.pos, b.spot.up)
      }
    }
    this.baseBurns = this.baseBurns.filter((b) => b.t > 0)
  }

  private igniteBase(spot: { c: Colony; planet: Planet; pos: Vector3; up: Vector3; t?: Turret }, shot: Shot) {
    if (shot.kind !== 'rocket' || this.rocketBurn <= 0) return
    const dps = shot.dmg * 0.07 * this.rocketBurn
    const old = this.baseBurns.find((b) => b.spot.c === spot.c && b.spot.t === spot.t)
    if (old) {
      old.t = BURN_TIME
      old.dps = Math.max(old.dps, dps)
    } else this.baseBurns.push({ spot, t: BURN_TIME, dps, tick: 0.5 })
  }

  /** Uzaydan bot karakoluna isabet: çekirdeğin canı seviyeyle artar, zırhı hasarı azaltır. */
  aaWarned = false
  /** Gemiyle vurduğun düşman üssü: eşlik gemilerin de ona (önce taretlerine, sonra çekirdeğine) saldırır. */
  baseFocus: { id: string; t: number } | null = null
  private hitOutpost(shot: Shot) {
    if (this.layer !== 'ship') return false
    for (const spot of this.turretSpots) {
      if (!spot.t.alive || !this.colonies[spot.c.planetId]) continue
      if (distPointSeg(spot.pos, shot.prev, shot.pos) < 2.8) {
        this.baseFocus = { id: spot.c.planetId, t: 14 }
        this.breakPeace(spot.c.owner)
        spot.t.hull -= shot.dmg
        this.floatDamage(spot.pos, Math.max(1, Math.round(shot.dmg)))
        if (spot.t.hull > 0) this.igniteBase(spot, shot)
        this.hitMark = 0.18
        this.sparks.burst(spot.pos, 0xffb15a, 8, 7, 0.9, spot.up)
        if (spot.t.hull <= 0) {
          this.destroyTurret(spot.c, spot.t, spot.planet)
          this.fx.explosion(spot.pos, 0xff8a3a, 1.5, spot.up)
          this.feed('◈', `${spot.t.kind === 'hava' ? 'Hava savunma' : 'Kara'} tareti yörüngeden düşürüldü`, 'good')
          if (spot.t.kind === 'hava') this.questEvent('aaDown')
        }
        return true
      }
    }
    for (const spot of this.coreSpots) {
      if (!this.colonies[spot.c.planetId]) continue
      if (distPointSeg(spot.pos, shot.prev, shot.pos) < 4.6) {
        this.baseFocus = { id: spot.c.planetId, t: 14 }
        this.breakPeace(spot.c.owner)
        this.callDefense(spot.c, this.playerThreat())
        // Yörüngeden bombardıman çekirdeği en fazla %30'a kadar indirir: üssü almak için inmek gerekir.
        const floor = spot.c.hullMax * 0.3
        const real = shot.dmg * coreArmor(spot.c.level) * 0.5
        if (spot.c.hull - real <= floor) {
          spot.c.hull = Math.min(spot.c.hull, floor)
          this.sparks.burst(spot.pos, 0x9adfff, 6, 5, 0.6, spot.up)
          if (this.coreFloorT <= 0) {
            this.coreFloorT = 8
            this.toast('Çekirdeğin kalkanı tuttu: yörüngeden ancak bu kadar zayıflar. Ele geçirmek için in ve ekibinle saldır.')
          }
          this.paintCoreBar(spot.c)
          return true
        }
        this.damageOutpost(spot.c, spot.planet, shot.dmg * 0.5, spot.pos, spot.up)
        if (this.colonies[spot.c.planetId]) this.igniteBase({ c: spot.c, planet: spot.planet, pos: spot.pos, up: spot.up }, shot)
        return true
      }
    }
    return false
  }

  coreFloorT = 0
  private damageOutpost(c: Colony, planet: Planet, dmg: number, at: Vector3, up: Vector3) {
    const real = dmg * coreArmor(c.level)
    c.hull -= real
    this.floatDamage(at, Math.max(1, Math.round(real)))
    this.hitMark = 0.18
    this.paintCoreBar(c)
    if (c.hull > 0) return
    vO2.copy(at).addScaledVector(up, 10)
    this.spawnBoom(at, 2.4, 0xffa060)
    this.audio.boom()
    this.dropLoot(vO2, 30 + c.level * 25, 6)
    this.baseLost(c, planet, null)
  }

  /** Uzaydan vurulabilen taretler (düşman üslerinde). */
  turretSpots: { c: Colony; planet: Planet; t: Turret; pos: Vector3; up: Vector3 }[] = []

  /** Hava savunma tareti: menzildeki hedefe (oyuncu gemisi ya da düşman filo) ateş eder. */
  private aaRange(t: Turret) {
    return AA_RANGE * (1 + 0.2 * ((t.lvl ?? 1) - 1))
  }

  /** Kendi hava savunman: gezegene yaklaşan düşman filolarını vurur (filoyu küçültür, sonunda düşürür). */
  private updateOwnAA(dt: number) {
    for (const c of Object.values(this.colonies)) {
      if (!c || c.universe !== this.universeId || !this.mine(c)) continue
      const planet = this.planetOf(c)
      if (!planet) continue
      for (const t of c.turrets) {
        // Kara taretleri de alçaktan geçen düşman gemilerine ateş eder (sen gemideyken de): menzili kısa, vuruşu hafif.
        if (!t.alive) continue
        const ground = t.kind !== 'hava'
        t.cool = Math.max(0, t.cool - dt)
        if (t.cool > 0) continue
        const up = this.worldDir(t.dir, planet, vO1)
        const pos = this.surfacePos(up, planet, 2.6, vO2)
        const range = ground ? 150 : this.aaRange(t)
        let target: Fleet | null = null
        let bd = range
        for (const f of this.fleets) {
          if (f.drone || (!f.bomber && (!f.faction || !this.hostileToPlayer(f.faction) || f.state === 'leave'))) continue
          if (ground && f.pos.distanceTo(planet.pos) - planet.def.radius > 120) continue
          const d = f.pos.distanceTo(pos)
          if (d < bd) {
            bd = d
            target = f
          }
        }
        // Tepende dönüp seni tarayan gemiler de hedef (en yakını vurulur).
        const st = this.strafe
        let sTarget: NonNullable<Game['strafe']>['ships'][number] | null = null
        if (st && st.planet === planet && this.hostileToPlayer(st.owner)) {
          for (const sh of st.ships) {
            const d = sh.root.position.distanceTo(pos)
            if (d < bd) {
              bd = d
              sTarget = sh
            }
          }
        }
        if (sTarget && st) {
          const lvl = t.lvl ?? 1
          t.cool = (1.1 / (1 + 0.25 * (lvl - 1))) * (c.posture === 'savunma' ? 0.8 : 1) * (ground ? 1.6 : 1)
          this.tracers.fire(pos, sTarget.root.position, 0x6af0ff, 0.25, 0.2)
          this.fx.flash(sTarget.root.position, 0x6af0ff, 2.2, 0.18)
          if (this.pos.distanceTo(pos) < 200) this.audio.turret(true, 0.5)
          const hp = ((sTarget.root.userData.aa as number | undefined) ?? 0) + (ground ? 6 : 10) * turretLvlMul(lvl)
          sTarget.root.userData.aa = hp
          if (hp >= 40) {
            const at = sTarget.root.position.clone()
            this.fx.explosion(at, 0xff8a3a, 1.4)
            this.audio.boom()
            sTarget.root.removeFromParent()
            this.disposeMats(sTarget.root)
            st.ships.splice(st.ships.indexOf(sTarget), 1)
            // Mürettebatı (payı kadar) yere düşer.
            const share = st.crew ? Math.round(st.crew / (st.ships.length + 1)) : 2
            if (st.crew) st.crew = Math.max(0, st.crew - share)
            this.crewFall(at, st.owner, Math.max(1, share))
            this.feed('◈', `Hava savunman tependeki ${factionName(st.owner)} gemisini düşürdü`, 'good')
            if (!st.ships.length) this.strafe = null
          }
          continue
        }
        // Seninle it dalaşına girmiş (peşindeki) gemiler de hedef: üssünün üstüne çekersen taretler onları vurur.
        let eTarget: Enemy | null = null
        if (this.enemies.length && (!this.combatFaction || this.hostileToPlayer(this.combatFaction))) {
          for (const e of this.enemies) {
            if (!e.alive) continue
            if (ground && e.pos.distanceTo(planet.pos) - planet.def.radius > 120) continue
            const d = e.pos.distanceTo(pos)
            if (d < bd) {
              bd = d
              eTarget = e
            }
          }
        }
        if (eTarget) {
          const lvl = t.lvl ?? 1
          t.cool = (1.1 / (1 + 0.25 * (lvl - 1))) * (c.posture === 'savunma' ? 0.8 : 1) * (ground ? 1.6 : 1)
          this.tracers.fire(pos, eTarget.pos, ground ? 0xffc36a : 0x6af0ff, 0.25, 0.2)
          this.fx.flash(eTarget.pos, 0x6af0ff, 2.2, 0.18)
          if (this.pos.distanceTo(pos) < 200) this.audio.turret(true, 0.5)
          this.hurtEnemy(eTarget, (ground ? 9 : 16) * turretLvlMul(lvl))
          continue
        }
        if (!target) continue
        const lvl = t.lvl ?? 1
        t.cool = (1.1 / (1 + 0.25 * (lvl - 1))) * (c.posture === 'savunma' ? 0.8 : 1) * (ground ? 1.6 : 1)
        this.tracers.fire(pos, target.pos, ground ? 0xffc36a : 0x6af0ff, 0.25, 0.2)
        this.fx.flash(target.pos, 0x6af0ff, 2.2, 0.18)
        if (this.pos.distanceTo(pos) < 200) this.audio.turret(true, 0.5)
        const hp = ((target.root.userData.aa as number | undefined) ?? 0) + (ground ? 6 : 10) * turretLvlMul(lvl)
        target.root.userData.aa = hp
        if (hp >= 45) {
          target.root.userData.aa = 0
          target.count--
          this.fx.explosion(target.pos, 0xff8a3a, 1.4)
          if (target.faction) this.crewFall(target.pos, target.faction, 2)
          this.feed('◈', `Hava savunman bir ${target.faction ? factionName(target.faction) : 'düşman'} gemisini düşürdü`, 'good')
          if (target.count <= 0) {
            this.removeFleet(target)
            this.questEvent('aaKill')
          }
        }
      }
    }
  }

  /** Bot karakolları yakındaki oyuncu gemisine ateş eder; seviye arttıkça daha sık ve sert.
   *  Hava savunma taretleri de menzildeki gemiye ateş eder; uzaydan vurularak düşürülebilirler. */
  private updateOutpostGuns(dt: number) {
    this.coreFloorT = Math.max(0, this.coreFloorT - dt)
    this.coreSpots.length = 0
    this.turretSpots.length = 0
    if (this.mode === 'map') this.updateOwnAA(dt)
    if (this.layer !== 'ship') return
    for (const c of Object.values(this.colonies)) {
      if (c.universe !== this.universeId || this.mine(c) || !c.core) continue
      const planet = this.planetOf(c)
      if (!planet) continue
      const up = this.worldDir(c.dir, planet, new Vector3())
      const pos = this.surfacePos(up, planet, 2.2, new Vector3())
      this.coreSpots.push({ c, planet, pos, up })
      // Dost (barış, ticaret, ittifak) üssün taretleri sana ateş etmez.
      const foeBase = this.hostileToPlayer(c.owner)
      for (const t of c.turrets) {
        if (!t.alive) continue
        const tu = this.worldDir(t.dir, planet, new Vector3())
        const tp = this.surfacePos(tu, planet, 1.8, new Vector3())
        this.turretSpots.push({ c, planet, t, pos: tp, up: tu })
        if (this.mode !== 'map' || !foeBase) continue
        const td = tp.distanceTo(this.pos)
        if (t.kind !== 'hava') {
          // Kara tareti de alçaktan geçen gemiye ateş eder (yaklaşınca gemiyle üs almak kolay olmasın).
          const alt = vO2.copy(this.pos).sub(planet.pos).length() - planet.def.radius
          if (td > 150 || alt > 90) continue
          t.cool = Math.max(0, t.cool - dt)
          if (t.cool > 0) continue
          t.cool = 1.1
          vO1.copy(this.pos).addScaledVector(this.vel, td / 160).sub(tp)
          vO1.x += (Math.random() - 0.5) * 3
          vO1.z += (Math.random() - 0.5) * 3
          if (vO1.lengthSq() < 1e-4) continue
          this.spawnShot(false, tp, vO1.normalize(), (7 + 3 * c.level) * turretLvlMul(t.lvl ?? 1) * this.tierMul(c.owner), 'flak')
          this.fx.flash(tp, 0xffb060, 2.4, 0.12)
          continue
        }
        if (td > this.aaRange(t)) continue
        t.cool = Math.max(0, t.cool - dt)
        if (t.cool > 0) continue
        const lvl = t.lvl ?? 1
        t.cool = Math.max(0.45, 1.25 - 0.2 * lvl)
        vO1.copy(this.pos).addScaledVector(this.vel, td / 230).sub(tp)
        vO1.x += (Math.random() - 0.5) * 4
        vO1.y += (Math.random() - 0.5) * 3
        vO1.z += (Math.random() - 0.5) * 4
        if (vO1.lengthSq() < 1e-4) continue
        vO1.normalize()
        this.spawnShot(false, tp, vO1, (7 + 3 * c.level) * turretLvlMul(lvl) * this.tierMul(c.owner), 'flak')
        this.fx.flash(tp, 0xffb060, 3, 0.14)
        this.audio.laser(true)
        if (!this.aaWarned) {
          this.aaWarned = true
          this.toast(`Hava savunma tareti ateş ediyor! Menzili (~${Math.round(this.aaRange(t))}) senin silahlarından uzun: hızla yaklaş, alçal, kaçın ya da önce ekibinle in.`)
        }
      }
      const d = pos.distanceTo(this.pos)
      if (d > 170 || !foeBase) continue
      c.shipCool = (c.shipCool ?? 1.2) - dt
      if (c.shipCool > 0) continue
      c.shipCool = Math.max(0.55, 2.4 - 0.3 * c.level)
      vO1.copy(this.pos).addScaledVector(this.vel, d / 230).sub(pos)
      vO1.x += (Math.random() - 0.5) * 3
      vO1.y += (Math.random() - 0.5) * 2
      vO1.z += (Math.random() - 0.5) * 3
      if (vO1.lengthSq() < 1e-4) continue
      vO1.normalize()
      this.spawnShot(false, pos, vO1, (5 + 3 * c.level) * this.tierMul(c.owner), 'flak')
      this.audio.laser(true)
    }
  }

  private hostileNear(reach: number) {
    for (const l of this.locals) if (l.alive && !l.friendly && l.root.position.distanceTo(this.pos) < reach) return true
    for (const u of this.units) if (u.alive && this.hostileToPlayer(u.faction) && u.root.position.distanceTo(this.pos) < reach + u.spec.radius) return true
    return false
  }

  /** En ucuz açık geliştirmenin fiyatı; hepsi tam ise null. */
  private cheapestUpgrade() {
    let best: Cost | null = null
    for (const sl of SLOTS) {
      if (this.up[sl.id] >= 5) continue
      const c = this.partCost(this.up[sl.id] + 1)
      if (best === null || c.energy < best.energy) best = c
    }
    return best
  }

  private canUpgrade() {
    return SLOTS.some((sl) => this.up[sl.id] < 5 && this.canPay(this.partCost(this.up[sl.id] + 1)))
  }

  /** Gemi geliştirme yalnız yüzeyde, park edilmiş geminin yanında yapılır. */
  private nearParkedShip(reach = 9) {
    return this.layer === 'foot' && Boolean(this.footPlanet) && this.pos.distanceTo(this.parkedShip) < reach
  }

  private repairCost(miss: number) {
    return { energy: Math.ceil(miss * 0.6), ore: Math.ceil(miss / 30) }
  }
  /** Tersanede gövde onarımı (U ekranında ya da R ile). */
  repairShip() {
    const miss = Math.ceil(this.hullMax - this.hull)
    if (miss <= 0) return false
    const cost = this.repairCost(miss)
    if (this.energy < cost.energy || this.ore < cost.ore) {
      this.toast(`Onarım: ${cost.energy} enerji · ⛏ ${cost.ore} gerekir.`)
      return false
    }
    this.energy -= cost.energy
    this.ore -= cost.ore
    this.hull = this.hullMax
    this.audio.collect()
    this.toast('Gemi onarıldı: gövde tam.')
    if (this.mode === 'upgrade') this.renderUpgrades()
    return true
  }

  /** Geliştirici portalı (`?gelistirici`): parçalar bedava, geliştirme ekranı her yerde açılır. */
  devFree = false
  private openUpgrades() {
    if (this.mode !== 'map' && this.mode !== 'pause') return
    if (this.devFree) {
      this.mode = 'upgrade'
      this.input.exitLock()
      this.renderUpgrades()
      return
    }
    if (!this.nearParkedShip()) {
      if (this.mode === 'pause') this.resume()
      this.toast(this.layer === 'foot' ? 'Gemine yürü; yanındayken U ile parça tak.' : 'Gemiye parça takmak için bir gezegene in, gemine yürü ve U\'ya bas.')
      return
    }
    if (this.enemies.some((e) => e.alive)) {
      this.toast('Savaş sürerken geliştirme yok.')
      if (this.mode === 'pause') this.resume()
      return
    }
    this.mode = 'upgrade'
    this.input.exitLock()
    this.renderUpgrades()
  }

  private razedLocked(id: string) {
    const t = this.razed.get(id)
    return t !== undefined && this.properTime - t < RAZE_LOCK
  }

  private standingOn(id: string) {
    return this.layer === 'foot' && this.footPlanet?.def.id === id
  }

  private freeDefs(uid: UniId, allowHome: boolean) {
    return UNIVERSES[uid].planets.filter(
      (d) => d.landable !== false && !d.heat && (allowHome || !d.home) && !this.colonies[d.id] && !this.standingOn(d.id) && !this.razedLocked(d.id),
    )
  }

  private botNotice(uid: UniId, msg: string, big = false, a?: OriginId, b?: OriginId) {
    if (this.finLog) return
    // Irklar arası haberler: yalnız tanıdığın ırklar (ikisi de) için.
    if ((a && !this.knownRace(a)) || (b && !this.knownRace(b))) return
    if (uid === this.universeId || uid === homeSystem(this.originId)) this.toast(msg)
    // Karanlık orman başladıktan sonra galaksideki fetihler olay akışına düşer (harita renkleri de değişir).
    else if (big && this.darkForestOn) this.feed('⚑', `${UNIVERSES[uid].name}: ${msg}`, 'info')
  }

  private botFound(def: PlanetDef, uid: UniId, owner: OriginId, level: number) {
    const c = this.botColony({ def }, owner, level, Math.random, uid)
    c.countdown = BOT_WAVE_GAP
    if (uid === this.universeId) {
      const planet = this.planetOf(c)
      if (planet) this.attachColony(c, planet)
    }
    this.finLog?.push({ kind: 'found', uid, a: owner, b: null, planet: def.name, color: def.color })
    this.raceLog(owner, `${def.name} gezegenine karakol kurdu${uid !== homeSystem(owner) ? ` (${UNIVERSES[uid].name})` : ''}`)
    this.botNotice(uid, `${factionName(owner)} ${def.name} gezegenindeki Garibanları kovup karakol kurdu.`, false, owner)
    return c
  }

  /** Bot zamanlayıcısı: her turda iki tür hamle yapar. */
  /* ---------- Irk ekonomisi ----------
     Her ırk kolonilerinden kaynak biriktirir (nüfus ve seviyeyle artar; işçiler taşıdıkça üs deposu da dolar).
     Hamleler kaynağa bağlıdır: karakol kurmak, üs büyütmek ve başka sisteme çıkarma yapmak para ister. */
  botStock: Partial<Record<OriginId, number>> = {}
  static readonly BOT_COST = { found: 30, grow: 22, raid: 55, ship: 18 }
  private botIncome(f: OriginId, k = 1) {
    let inc = 0
    for (const c of Object.values(this.colonies)) {
      if (c.owner !== f) continue
      inc += 4 + c.level * 3 + Math.min(this.capOf(c), c.pop) * 0.25
      // İşçilerin taşıdığı yük (sen gezegendeyken görünür) de ırkın kasasına geçer.
      if ((c.store ?? 0) > 0) {
        inc += c.store ?? 0
        c.store = 0
      }
    }
    this.botStock[f] = Math.min(600, (this.botStock[f] ?? 40) + inc * this.tierMul(f) * k)
  }
  private botPay(f: OriginId, n: number) {
    if ((this.botStock[f] ?? 0) < n) return false
    this.botStock[f] = (this.botStock[f] ?? 0) - n
    return true
  }

  /** Toplu ilerletme (final montajı ve test): her ırk birer hamle yapar, diplomasi işler. Oyun içinde ırklar
   *  kendi saatlerinde ilerler (bkz. botClocks). */
  private botEvent() {
    const factions = ORIGINS.map((o) => o.id).filter((id) => id !== this.originId && !this.extinct.has(id))
    for (const f of factions) {
      this.botIncome(f)
      this.botMove(f)
    }
    this.botDiplomacy(factions)
    this.checkExtinct()
  }

  /* ---------- Irkların kendi aralarındaki diplomasi: ittifak kurar, bozar, bazen sana karşı birleşir ---------- */
  botPacts = new Set<string>()
  private pactKey(a: OriginId, b: OriginId) {
    return a < b ? `${a}|${b}` : `${b}|${a}`
  }
  pacted(a: OriginId, b: OriginId) {
    return a !== b && this.botPacts.has(this.pactKey(a, b))
  }
  private botDiplomacy(factions: OriginId[]) {
    const alive = factions.filter((f) => Object.values(this.colonies).some((c) => c.owner === f))
    if (alive.length < 2) return
    const roll = Math.random()
    if (roll < 0.22) {
      // Yeni ittifak: iki tür el sıkışır (çoğu zaman ortak bir düşmana karşı).
      // Mantıklı ittifak: ortak düşmanı olanlar ve komşular birbirini seçer; yeni savaştığıyla el sıkışmaz.
      const a = alive[Math.floor(Math.random() * alive.length)]
      const others = alive.filter((b) => b !== a && !this.pacted(a, b) && !this.atWarBots(a, b))
      if (!others.length) return
      const score = (b: OriginId) => {
        let k = Math.random() * 0.8
        for (const x of alive) if (x !== a && x !== b && this.atWarBots(a, x) && this.atWarBots(b, x)) k += 1.5
        const ha = homeSystem(a)
        const hb = homeSystem(b)
        if (UNIVERSES[ha].holes.some((h) => h.kind === 'worm' && h.to === hb)) k += 0.6
        return k
      }
      const b = others.sort((x, y) => score(y) - score(x))[0]
      this.botPacts.add(this.pactKey(a, b))
      this.botWars.delete(this.pactKey(a, b))
      this.raceLog(a, `${factionName(b)} ile ittifak kurdu`)
      this.raceLog(b, `${factionName(a)} ile ittifak kurdu`)
      if (this.finLog) {
        this.finLog.push({ kind: 'pact', uid: homeSystem(a), a, b, planet: '', color: UNIVERSES[homeSystem(a)].planets.find((p) => !p.heat)?.color ?? 0x6a7a8a })
        return
      }
      const vsYou = !friendly(this.rel[a]) && !friendly(this.rel[b]) && Math.random() < 0.45
      const told = this.knownRace(a) && this.knownRace(b)
      if (vsYou) {
        if (told) this.feed('⚔', `${factionName(a)} ile ${factionName(b)} sana karşı anlaştı`, 'bad')
        this.raidT = Math.min(this.raidT, 60)
      } else if (told) this.feed('🤝', `${factionName(a)} ile ${factionName(b)} ittifak kurdu`, 'info')
      this.diploLog.push(`${factionName(a)} + ${factionName(b)}${vsYou ? ' (sana karşı)' : ''}`)
    } else if (roll < 0.36 && this.botPacts.size) {
      // İhanet: ittifaklar uzun sürmez.
      // İhanet: en dengesiz ittifak bozulur (güçlenen taraf zayıfı sırtından vurur). Kuzenler (Altın-Tombiş) daha sadıktır.
      const power = (f: OriginId) => Object.values(this.colonies).reduce((n, c) => n + (c.owner === f ? c.pop + c.level * 3 : 0), 0)
      const keys = [...this.botPacts].sort((x, y) => {
        const r = (k: string) => {
          const [p, q] = k.split('|') as OriginId[]
          const pp = power(p) + 1
          const qq = power(q) + 1
          return Math.max(pp / qq, qq / pp) * (k === this.pactKey('kepler452', 'tombis') ? 0.35 : 1) * (0.7 + Math.random() * 0.6)
        }
        return r(y) - r(x)
      })
      const k = keys[0]
      this.botPacts.delete(k)
      let [a, b] = k.split('|') as OriginId[]
      if (power(b) > power(a)) [a, b] = [b, a]
      this.botWars.set(k, this.properTime)
      this.raceLog(a, `${factionName(b)} ile ittifakını bozdu (ihanet)`)
      this.raceLog(b, `${factionName(a)} ihanet etti`)
      if (this.finLog) {
        this.finLog.push({ kind: 'betray', uid: homeSystem(b), a, b, planet: '', color: UNIVERSES[homeSystem(b)].planets.find((p) => !p.heat)?.color ?? 0x6a7a8a })
        return
      }
      if (this.knownRace(a) && this.knownRace(b)) this.feed('✖', `${factionName(a)} ile ${factionName(b)} arasındaki ittifak bozuldu`, 'info')
      this.diploLog.push(`${factionName(a)} ✖ ${factionName(b)}`)
    }
  }
  /** Son ittifak/ihanet olayları (finalde ve testte kullanılır). */
  diploLog: string[] = []

  /* ---------- İttifak: savaşa çağrı, asker ödünç, fetih payı, dost üste onarım ----------
     Her ikili (sen dahil) arasında ilişki puanı: seninle olan `rel`, ırklar arası `botRel` (ittifakta ~65, savaşta
     ~−55). Savaş açılan taraf müttefiklerini çağırır; kabul eden ortak savaşa girer, reddeden ilişkiyi kaybeder
     (ittifak bozulabilir). Müttefikler birbirine asker ödünç verir: askerler gerçek seferle yol alır, anlaşma
     "N fetihte bir gezegen verenin" der; süre dolarsa ve fetih eksikse tazminat istenir. */
  /** Diplomasi günlüğü: her kararın sonucu ve gerekçesi (şans, ilişki değişimi). Diplomasi ekranında görünür. */
  diploJournal: string[] = []
  dlog(text: string) {
    const m = Math.floor(this.properTime / 60)
    this.diploJournal.push(`${m}. dk · ${text}`)
    if (this.diploJournal.length > 60) this.diploJournal.splice(0, this.diploJournal.length - 60)
  }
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

  relBetween(a: OriginId, b: OriginId): number {
    if (a === b) return 100
    if (a === this.originId) return this.relOf(b).rel
    if (b === this.originId) return this.relOf(a).rel
    const v = this.botRel.get(this.pactKey(a, b))
    if (v !== undefined) return v
    return this.pacted(a, b) ? 65 : this.atWarBots(a, b) ? -55 : 5
  }
  alliedWith(a: OriginId, b: OriginId) {
    if (a === b) return false
    if (a === this.originId) return this.relOf(b).ally
    if (b === this.originId) return this.relOf(a).ally
    return this.pacted(a, b)
  }
  atWarWith(a: OriginId, b: OriginId) {
    if (a === b) return false
    if (a === this.originId || b === this.originId) {
      const r = this.relOf(a === this.originId ? b : a)
      return !r.ally && !r.vassal && r.rel <= -30
    }
    return this.atWarBots(a, b)
  }
  /** İlişkiyi değiştir; düşen ittifak bozulur (gerekçesi geçmişe yazılır). */
  shiftRel(a: OriginId, b: OriginId, d: number, why = '') {
    if (a === b) return
    if (a === this.originId || b === this.originId) {
      const o = a === this.originId ? b : a
      const r = this.relOf(o)
      const was = r.ally
      bump(r, d)
      if (d < 0) r.trust = Math.max(0, r.trust + d * 0.6)
      else r.trust = Math.min(100, r.trust + d * 0.3)
      if (was && !r.ally) {
        this.raceLog(o, `seninle ittifakı bozuldu${why ? ` (${why})` : ''}`)
        this.feed('✖', `${factionName(o)} ile ittifakın bozuldu${why ? `: ${why}` : ''}`, 'bad')
      }
      return
    }
    const k = this.pactKey(a, b)
    const v = clamp(this.relBetween(a, b) + d, -100, 100)
    this.botRel.set(k, v)
    if (this.pacted(a, b) && v < 15) {
      this.botPacts.delete(k)
      this.raceLog(a, `${factionName(b)} ile ittifakı bozuldu${why ? ` (${why})` : ''}`)
      this.raceLog(b, `${factionName(a)} ile ittifakı bozuldu${why ? ` (${why})` : ''}`)
      this.diploLog.push(`${factionName(a)} ✖ ${factionName(b)}${why ? ` (${why})` : ''}`)
      if (this.knownRace(a) && this.knownRace(b)) this.feed('✖', `${factionName(a)} ile ${factionName(b)} ittifakı bozuldu${why ? `: ${why}` : ''}`, 'info')
    }
  }
  /** a, b'ye savaş açar (sen de olabilirsin). */
  declareWarOn(a: OriginId, b: OriginId, where: string) {
    if (a === b || this.alliedWith(a, b)) return
    if (a === this.originId || b === this.originId) {
      const o = a === this.originId ? b : a
      const r = this.relOf(o)
      r.known = true
      r.rel = Math.min(r.rel, -70)
      r.trade = false
      r.ally = false
      if (b === this.originId) this.raceLog(a, `sana savaş açtı (${where})`)
      return
    }
    this.botRel.set(this.pactKey(a, b), Math.min(this.relBetween(a, b), -55))
    this.warDeclared(a, b, where)
  }
  /** Tarafın gücü (sen için: kolonilerin, ekibin, eşlik gemilerin). */
  partyPower(p: OriginId) {
    if (p !== this.originId) return this.botPower(p)
    let n = 0
    for (const c of Object.values(this.colonies)) if (c && this.mine(c)) n += Math.min(c.pop, this.capOf(c)) + this.shipsOf(c) * 2 + c.turrets.filter((t) => t.alive).length * 2
    n += this.squad.length + this.units.filter((u) => u.alive && (u.squad || u.assault)).length + this.escorts.length * 2
    return n
  }
  /** Verilebilir asker: her üste en az 4 (senin üslerinde 2) kalır. */
  freeTroops(p: OriginId) {
    let n = 0
    for (const c of Object.values(this.colonies)) {
      if (!c || c.owner !== p || c.tutorialPost) continue
      n += Math.max(0, Math.floor(c.pop) - (p === this.originId ? 2 : 4))
    }
    return n
  }
  /** Tarafın en güçlü savaş düşmanı (yoksa null). */
  mainFoe(p: OriginId): OriginId | null {
    let best: OriginId | null = null
    let bp = -1
    for (const o of ORIGINS) {
      if (o.id === p || this.extinct.has(o.id) || !this.atWarWith(p, o.id)) continue
      const pw = this.partyPower(o.id)
      if (pw > bp) {
        bp = pw
        best = o.id
      }
    }
    if (p !== this.originId && this.atWarWith(p, this.originId) && this.partyPower(this.originId) > bp) best = this.originId
    return best
  }
  private alliesOf(p: OriginId) {
    const out: OriginId[] = []
    for (const o of ORIGINS) if (o.id !== p && !this.extinct.has(o.id) && this.alliedWith(p, o.id)) out.push(o.id)
    if (p !== this.originId && this.relOf(p).ally && !out.includes(this.originId)) out.push(this.originId)
    return out
  }
  private hopsBetween(a: UniId, b: UniId) {
    const h = this.hopsTo(b, a)
    return h < 0 ? 9 : h
  }
  private allyAlert() {
    const pending = this.warCalls.some((c) => c.to === this.originId) || this.contracts.some((k) => this.waitingOnPlayer(k))
    document.getElementById('btn-diplo')?.classList.toggle('alert', pending)
    if (pending && !must<HTMLElement>('diplo').classList.contains('hidden')) this.renderDiplo()
  }
  waitingOnPlayer(k: Contract) {
    const me = this.originId
    return (k.state === 'ask' && k.lender === me) || (k.state === 'offer' && k.borrower === me) || (k.state === 'due' && k.borrower === me) || (k.state === 'failed' && k.borrower === me && k.t > 0)
  }

  /** Savaş açılan taraf müttefiklerini çağırır (sen çağrıldıysan Diplomasi'den yanıtlarsın). */
  callAllies(victim: OriginId, aggressor: OriginId, where: string, manual = false) {
    if (this.finLog || victim === aggressor) return 0
    const key = `${victim}>${aggressor}`
    if (!manual && (this.callCd.get(key) ?? -1e9) > this.allyClock - 240) return 0
    this.callCd.set(key, this.allyClock)
    let n = 0
    for (const z of this.alliesOf(victim)) {
      if (z === aggressor || this.extinct.has(z)) continue
      if (this.atWarWith(z, aggressor)) continue
      if (this.warCalls.some((c) => c.from === victim && c.to === z && c.foe === aggressor)) continue
      const quick = Math.random() < 0.3
      const call: WarCall = { id: ++this.allySeq, from: victim, to: z, foe: aggressor, t: z === this.originId ? CALL_ANSWER : quick ? 1 + Math.random() * 2 : 6 + Math.random() * 34, made: this.allyClock }
      this.warCalls.push(call)
      n++
      this.raceLog(victim, `${factionName(z)}'yi ${factionTo(aggressor)} karşı savaşa çağırdı (${where})`)
      if (z === this.originId) {
        this.audio.warning()
        this.toast(`Müttefikin ${factionName(victim)} seni ${factionTo(aggressor)} karşı savaşa çağırıyor! Diplomasi'den yanıtla (${CALL_ANSWER} sn).`)
        this.feed('📯', `${factionName(victim)} seni ${factionTo(aggressor)} karşı savaşa çağırıyor`, 'bad')
      } else if (victim === this.originId) {
        this.feed('📯', `${factionName(z)}'yi ${factionTo(aggressor)} karşı savaşa çağırdın; düşünüyorlar…`, 'info')
      } else if (this.knownRace(victim) && this.knownRace(z)) this.feed('📯', `${factionName(victim)}, ${factionName(z)}'yi ${factionTo(aggressor)} karşı savaşa çağırdı`, 'info')
    }
    this.allyAlert()
    return n
  }
  /** Çağrının sonucu: kabul edilirse ortak savaş, reddedilirse ilişki düşer. */
  private resolveCall(call: WarCall, accept: boolean, why: string) {
    this.warCalls = this.warCalls.filter((c) => c !== call)
    const { from, to, foe } = call
    const me = this.originId
    const nm = (p: OriginId) => (p === me ? 'sen' : factionName(p))
    if (from === me || to === me || foe === me) this.dlog(`Savaşa çağrı: ${nm(from)} → ${nm(to)} (${nm(foe)} karşı): ${accept ? 'KABUL' : 'RET'} — "${why}"${accept ? ' · ortak savaş, ilişki +8' : ' · ilişki −12…−24 (ittifak bozulabilir)'}`)
    if (accept) {
      this.declareWarOn(to, foe, `${factionName(from)} çağrısı`)
      this.shiftRel(to, from, 8)
      this.raceLog(to, `${factionName(from)} çağrısına uyup ${factionTo(foe)} savaş açtı`)
      this.raceLog(from, `${factionName(to)} çağrıya uydu: ${factionName(foe)} ile ortak savaş`)
      if (to === me) this.toast(`${factionName(from)} ile ortak savaştasın: ${factionName(foe)} artık düşmanın.`)
      else if (from === me) {
        this.toast(`${factionName(to)}: "${why}" ${factionTo(foe)} savaş açtılar.`)
        this.feed('🤝', `${factionName(to)} çağrına uydu: ${factionName(foe)} ile ortak savaş`, 'good')
      } else if (foe === me) {
        this.feed('⚔', `${factionName(to)}, ${factionName(from)} çağrısıyla sana savaş açtı`, 'bad')
        this.audio.warning()
      } else if (this.knownRace(to) && this.knownRace(from)) this.feed('🤝', `${factionName(to)}, ${factionName(from)} çağrısıyla ${factionTo(foe)} savaş açtı`, 'info')
    } else {
      const hit = -(12 + Math.random() * 12)
      this.shiftRel(to, from, hit, 'savaşa çağrıya uymadı')
      this.raceLog(to, `${factionName(from)} çağrısını reddetti (${why})`)
      this.raceLog(from, `${factionName(to)} çağrısını reddetti`)
      if (from === me) {
        this.toast(`${factionName(to)} çağrını reddetti: "${why}"`)
        this.feed('✖', `${factionName(to)} savaşa çağrını reddetti`, 'info')
      } else if (to === me) this.feed('✖', `${factionName(from)} çağrısını reddettin: ilişkiniz düştü`, 'bad')
      else if (this.knownRace(to) && this.knownRace(from)) this.feed('✖', `${factionName(to)}, ${factionName(from)} çağrısını reddetti`, 'info')
    }
    this.allyAlert()
  }
  /** Sen: çağrıya yanıt. */
  answerCall(id: number, accept: boolean) {
    const call = this.warCalls.find((c) => c.id === id && c.to === this.originId)
    if (!call) return false
    this.resolveCall(call, accept, accept ? 'katıldın' : 'reddettin')
    return true
  }
  private judgeCallFor(call: WarCall) {
    const { from, to, foe } = call
    return judgeCall({
      kind: CHARACTER[to].kind,
      rel: this.relBetween(to, from),
      myPower: this.partyPower(to),
      callerPower: this.partyPower(from),
      foePower: this.partyPower(foe),
      myFree: this.freeTroops(to),
      commonFoe: this.relBetween(to, foe) < -25,
      pactWithFoe: this.alliedWith(to, foe),
      roll: Math.random(),
    })
  }

  /** Asker ödünç iste (borrower ister, lender karar verir). */
  requestLoan(borrower: OriginId, lender: OriginId, troops: number, need: number, foe: OriginId | null = this.mainFoe(borrower)) {
    if (borrower === lender || !this.alliedWith(borrower, lender)) return null
    if (this.contracts.some((k) => k.borrower === borrower && k.lender === lender && ['ask', 'offer', 'travel', 'active', 'due'].includes(k.state))) return null
    const k: Contract = { id: ++this.allySeq, lender, borrower, troops, need, foe, state: 'ask', t: lender === this.originId ? DUE_ANSWER : 3 + Math.random() * 20, made: this.allyClock, start: 0, deadline: 0, won: [] }
    this.contracts.push(k)
    this.loanCd.set(borrower, this.allyClock)
    this.raceLog(borrower, `${factionName(lender)}'den ${troops} asker istedi (${need} fetihte 1 gezegen)`)
    if (lender === this.originId) {
      this.audio.warning()
      this.toast(`${factionName(borrower)} senden ${troops} asker istiyor (${need} fetihte 1 gezegen senin). Diplomasi'den yanıtla.`)
      this.feed('🛡', `${factionName(borrower)} senden ${troops} asker istiyor${foe ? ` (${factionTo(foe)} karşı)` : ''}`, 'info')
    } else if (borrower === this.originId) this.toast(`${factionName(lender)} isteğini düşünüyor…`)
    else if (this.knownRace(borrower) && this.knownRace(lender)) this.feed('🛡', `${factionName(borrower)}, ${factionName(lender)}'den ${troops} asker istedi`, 'info')
    this.allyAlert()
    return k
  }
  private judgeLoanFor(k: Contract) {
    const foePow = k.foe ? this.partyPower(k.foe) : 0
    return judgeLoan({
      kind: CHARACTER[k.lender].kind,
      greed: PERSONA[k.lender].greed,
      rel: this.relBetween(k.lender, k.borrower),
      trust: k.borrower === this.originId ? this.relOf(k.lender).trust : 55,
      lenderFree: this.freeTroops(k.lender),
      troops: k.troops,
      need: k.need,
      borrowerPower: this.partyPower(k.borrower),
      // Fetih tek tek üslere: düşmanın bütün gücüyle değil yarısıyla karşılaşılır (ortak savaştaki dostlar da sayılır).
      foePower: k.foe ? Math.max(1, foePow * 0.55 - this.alliesOf(k.borrower).filter((a) => a !== k.lender && k.foe && this.atWarWith(a, k.foe)).reduce((n, a) => n + this.partyPower(a) * 0.2, 0)) : 1e9,
      roll: Math.random(),
    })
  }
  private refuseLoan(k: Contract, why: string) {
    k.state = 'refused'
    k.note = why
    if (k.borrower === this.originId || k.lender === this.originId) this.dlog(`Asker isteği reddedildi: ${k.lender === this.originId ? 'sen' : factionName(k.lender)} → ${k.borrower === this.originId ? 'sen' : factionName(k.borrower)}, ${k.troops} asker — "${why}" · ilişki −4`)
    this.shiftRel(k.lender, k.borrower, -4)
    this.raceLog(k.lender, `${factionName(k.borrower)}'e asker vermedi (${why})`)
    if (k.borrower === this.originId) {
      this.toast(`${factionName(k.lender)} asker vermedi: "${why}"`)
      this.feed('✖', `${factionName(k.lender)} asker isteğini reddetti`, 'info')
    } else if (this.knownRace(k.lender) && this.knownRace(k.borrower)) this.feed('✖', `${factionName(k.lender)}, ${factionName(k.borrower)}'e asker vermedi`, 'info')
  }
  /** Ödünç askerler yola çıkar: lender'ın en uygun üssünden borrower'ın cepheye en yakın üssüne gerçek sefer. */
  private startLoan(k: Contract) {
    const own = Object.values(this.colonies).filter((c) => c && c.owner === k.lender && !c.tutorialPost && Math.floor(c.pop) - (k.lender === this.originId ? 2 : 4) > 0)
    const dest = Object.values(this.colonies).filter((c) => c && c.owner === k.borrower && !c.tutorialPost)
    if (!own.length || !dest.length) {
      this.refuseLoan(k, 'Yol yok')
      return
    }
    const src = own.sort((a, b) => b.pop - a.pop)[0]
    const tgt = dest.sort((a, b) => this.hopsBetween(src.universe, a.universe) - this.hopsBetween(src.universe, b.universe) || b.pop - a.pop)[0]
    const troops = Math.min(k.troops, Math.floor(src.pop) - (k.lender === this.originId ? 2 : 4))
    if (troops < 1) {
      this.refuseLoan(k, 'Askerimiz az')
      return
    }
    if (this.shipsOf(src) < 1) src.ships = 1
    const s = this.launchSortie(src, 'loan', tgt.planetId, tgt.universe, troops, Math.max(1, Math.ceil(troops / 6)))
    if (!s) {
      this.refuseLoan(k, 'Yola çıkamadık')
      return
    }
    k.troops = troops
    k.sortie = s.id
    k.state = 'travel'
    if (k.borrower === this.originId || k.lender === this.originId) this.dlog(`Asker ödünç KABUL: ${k.lender === this.originId ? 'sen' : factionName(k.lender)} ${troops} asker yolladı (${src.planetName} → ${tgt.planetName}); şart: ${k.need} fetihte 1 gezegen lender'ın, ${LOAN_TIME / 60} dk süre`)
    this.raceLog(k.lender, `${factionName(k.borrower)}'e ${troops} asker yolladı (${k.need} fetihte 1 gezegen)`)
    this.raceLog(k.borrower, `${factionName(k.lender)}'den ${troops} asker geliyor`)
    if (k.borrower === this.originId) {
      this.toast(`${factionName(k.lender)} kabul etti: ${troops} asker ${src.planetName}'dan ${tgt.planetName} üssüne yola çıktı.`)
      this.feed('🤝', `${factionName(k.lender)}: ${troops} asker yolda → ${tgt.planetName} (${k.need} fetihte 1 gezegen onların)`, 'good')
    } else if (k.lender === this.originId) this.feed('🤝', `${troops} askerin ${src.planetName}'dan ${factionName(k.borrower)} üssüne (${tgt.planetName}) yola çıktı`, 'info')
    else if (this.knownRace(k.lender) && this.knownRace(k.borrower)) this.feed('🤝', `${factionName(k.lender)}, ${factionName(k.borrower)}'e ${troops} asker yolladı`, 'info')
  }
  /** Ödünç sefer vardı: askerler borrower'ın üssüne katılır, anlaşmanın süresi başlar. */
  private loanArrive(s: Sortie) {
    const k = this.contracts.find((x) => x.sortie === s.id && x.state === 'travel')
    let c = this.colonies[s.target]
    if (k && (!c || c.owner !== k.borrower)) c = Object.values(this.colonies).find((x) => x && x.owner === k.borrower && x.universe === s.uid) ?? (undefined as unknown as Colony)
    this.dropSortie(s)
    if (!k) return
    if (!c) {
      k.state = 'lost'
      k.note = 'varacak üs kalmadı'
      return
    }
    c.pop += s.troops
    k.troops = s.troops
    k.state = 'active'
    k.start = this.allyClock
    k.deadline = this.allyClock + LOAN_TIME
    k.won = []
    this.raceLog(k.borrower, `${factionName(k.lender)} askerleri (${s.troops}) ${c.planetName} üssüne vardı`)
    if (k.borrower === this.originId) {
      this.toast(`${factionName(k.lender)} askerleri (${s.troops}) ${c.planetName} üssüne vardı. Anlaşma başladı: ${LOAN_TIME / 60} dk içinde ${k.need} fetih; biri onların.`)
      this.feed('🤝', `${s.troops} ödünç asker ${c.planetName} garnizonunda · ${k.need} fetihte 1 gezegen ${factionName(k.lender)}'in`, 'good')
    } else if (k.lender === this.originId) this.feed('🤝', `Askerlerin ${factionName(k.borrower)} üssüne (${c.planetName}) vardı`, 'info')
  }
  /** Sen dost (barış, ticaret, ittifak) bir ırkın üssüne indin: gemin onarılır, iyileşirsin, ekibin toparlanır.
   *  Üs kuramazsın; aynı gezegende 90 sn'de bir. */
  allyRest(planet: Planet) {
    const c = this.colonyHere(planet)
    if (!c || this.mine(c) || this.hostileToPlayer(c.owner)) return false
    const last = this.restCd.get(planet.def.id) ?? -1e9
    if (this.allyClock - last < 90) {
      this.toast(`${factionName(c.owner)} üssü: dost topraktasın (onarım az önce yapıldı).`)
      return true
    }
    this.restCd.set(planet.def.id, this.allyClock)
    const fixed = Math.round(this.hullMax - this.hull)
    this.hull = this.hullMax
    this.shield = this.shieldMax
    this.hp = this.hpMax
    for (const m of this.squad) m.hull = m.hullMax
    const ally = this.relOf(c.owner).ally
    this.raceLog(c.owner, `seni ${c.planetName} üssünde ağırladı`)
    this.toast(`${factionName(c.owner)} üssü (${ally ? 'müttefik' : 'dost'}): gemin onarıldı${fixed > 0 ? ` (+${fixed})` : ''}, ekibin toparlandı. Burada üs kuramazsın.`)
    this.feed('🛠', `${factionName(c.owner)}'in ${c.planetName} üssünde onarıldın`, 'good')
    return true
  }
  /** Dost üste iniş: gemiler onarılır (sefer başındaki sayıya döner), yaralılar toparlanır; sonra yola devam. */
  private restArrive(s: Sortie) {
    const c = this.colonies[s.target]
    s.rested = true
    if (c && this.pacted(s.by, c.owner)) {
      const fixed = s.start - s.ships
      s.ships = s.start
      s.troops = Math.round(s.troops * 1.15 + 1)
      s.hold = 20
      this.raceLog(s.by, `müttefiki ${factionName(c.owner)}'in ${c.planetName} üssüne inip onarıldı (${fixed} gemi)`)
      this.raceLog(c.owner, `${factionName(s.by)} filosunu ${c.planetName}'da ağırladı`)
      if (this.knownRace(s.by) && this.knownRace(c.owner)) this.feed('🛠', `${factionName(s.by)} filosu müttefiki ${factionName(c.owner)}'in ${c.planetName} üssünde onarıldı`, 'info')
    }
    s.kind = 'back'
    s.target = s.goT ?? s.from
    s.targetUid = s.goU ?? s.uid
    s.goT = undefined
    s.goU = undefined
  }
  /** Fetih: aktif anlaşmalarda borrower'ın ilerlemesi. */
  noteConquest(by: OriginId, planetId: string) {
    for (const k of this.contracts) {
      if (k.state !== 'active' || k.borrower !== by || k.won.includes(planetId)) continue
      k.won.push(planetId)
      if (by === this.originId) this.feed('🤝', `Anlaşma (${factionName(k.lender)}): fetih ${k.won.length}/${k.need}`, 'info')
    }
  }
  /** Payı ver: gezegen lender'a geçer (üssün varsa olduğu gibi, boşsa lender oraya karakol kurmaya gelir). */
  private payShare(k: Contract, planetId: string) {
    const c = this.colonies[planetId]
    k.state = 'done'
    k.owed = planetId
    const name = c?.planetName ?? this.defInfo(planetId)?.def.name ?? planetId
    if (c && c.owner === k.borrower) {
      this.transferColony(c, k.lender)
    } else if (!c && k.lender !== this.originId) {
      const src = Object.values(this.colonies).filter((x) => x && x.owner === k.lender && x.pop >= 5 && this.shipsOf(x) >= 1).sort((a, b) => b.pop - a.pop)[0]
      const info = this.defInfo(planetId)
      if (src && info) this.launchSortie(src, 'found', planetId, info.uid, Math.min(6, Math.floor(src.pop) - 3), 1)
    }
    this.shiftRel(k.lender, k.borrower, 12)
    if (k.borrower === this.originId || k.lender === this.originId) this.dlog(`Fetih payı ödendi: ${name} → ${k.lender === this.originId ? 'sana' : factionName(k.lender)} · ilişki +12`)
    this.raceLog(k.borrower, `anlaşma gereği ${name} gezegenini ${factionTo(k.lender)} verdi`)
    this.raceLog(k.lender, `${factionName(k.borrower)}'den payını aldı: ${name}`)
    if (k.lender === this.originId) {
      this.toast(`${factionName(k.borrower)} sözünü tuttu: ${name} artık senin.`)
      this.feed('🤝', `Anlaşma tamam: ${name} senin`, 'good')
    } else if (k.borrower === this.originId) this.feed('🤝', `Anlaşma tamam: ${name}, ${factionTo(k.lender)} geçti`, 'info')
    else if (this.knownRace(k.lender) && this.knownRace(k.borrower)) this.feed('🤝', `${factionName(k.borrower)} payı ödedi: ${name} → ${factionName(k.lender)}`, 'info')
  }
  private breakDeal(k: Contract, why: string) {
    k.state = 'refused'
    k.note = why
    if (k.borrower === this.originId || k.lender === this.originId) this.dlog(`Anlaşma BOZULDU (${why}) · ilişki −35; −30'un altına düşerse savaş`)
    this.shiftRel(k.lender, k.borrower, -35, why)
    this.raceLog(k.lender, `${factionName(k.borrower)} sözünü tutmadı (${why})`)
    this.raceLog(k.borrower, `${factionName(k.lender)} ile anlaşmayı bozdu (${why})`)
    if (this.relBetween(k.lender, k.borrower) < -30 && !this.alliedWith(k.lender, k.borrower)) this.declareWarOn(k.lender, k.borrower, 'bozulan anlaşma')
    if (k.lender === this.originId) this.feed('✖', `${factionName(k.borrower)} anlaşmayı bozdu: ${why}`, 'bad')
    else if (k.borrower === this.originId) this.feed('✖', `${factionName(k.lender)} ile anlaşmayı bozdun: ${why}`, 'bad')
    else if (this.knownRace(k.lender) && this.knownRace(k.borrower)) this.feed('✖', `${factionName(k.borrower)}, ${factionName(k.lender)} ile anlaşmayı bozdu`, 'info')
  }
  /** Gezegeni olduğu gibi devret (seviye ve nüfus korunur, taretler yeni sahibine kurulur). */
  transferColony(c: Colony, to: OriginId) {
    const lvl = c.level
    const pop = c.pop
    const planet = this.planetOf(c)
    this.flipOwner(c, planet ?? null, to, true)
    c.level = lvl
    c.hullMax = coreHullMax(lvl)
    c.hull = c.hullMax
    c.pop = Math.max(2, pop)
    this.lostBy.delete(c.planetId)
  }
  /** Sen: anlaşma yanıtları. */
  answerLoan(id: number, what: 'accept' | 'refuse' | 'pay' | 'give', planetId = '') {
    const k = this.contracts.find((x) => x.id === id)
    if (!k) return false
    const me = this.originId
    if (k.state === 'ask' && k.lender === me) {
      if (what === 'accept') {
        if (this.freeTroops(me) < 1) {
          this.toast('Verecek askerin yok: üslerinde en az 2 kişi kalmalı.')
          return false
        }
        this.startLoan(k)
        this.shiftRel(me, k.borrower, 6)
      } else this.refuseLoan(k, 'reddettin')
    } else if (k.state === 'offer' && k.borrower === me) {
      if (what === 'accept') {
        k.need = k.counter ?? k.need
        k.counter = undefined
        this.startLoan(k)
      } else {
        k.state = 'refused'
        k.note = 'karşı teklifi reddettin'
      }
    } else if (k.state === 'due' && k.borrower === me) {
      if (what === 'give') {
        const pid = planetId || k.won.find((p) => this.colonies[p] && this.mine(this.colonies[p])) || k.won[k.won.length - 1]
        this.payShare(k, pid)
      } else this.breakDeal(k, 'payı vermedin')
    } else if (k.state === 'failed' && k.borrower === me) {
      if (what === 'pay') {
        const cost = compensation(k.troops)
        if (!this.canPay({ energy: cost.energy, ore: cost.ore, crystal: 0 })) {
          this.toast(`Tazminat: ${cost.energy} enerji, ${cost.ore} maden. Yetmiyor.`)
          return false
        }
        this.energy -= cost.energy
        this.ore -= cost.ore
        k.t = 0
        k.note = 'tazminat ödendi'
        this.shiftRel(me, k.lender, -4)
        this.raceLog(k.lender, `tazminatını senden aldı`)
        this.toast(`${factionName(k.lender)} tazminatı aldı. İlişki biraz soğudu ama kırılmadı.`)
      } else {
        k.t = 0
        k.note = 'tazminatı reddettin'
        this.shiftRel(me, k.lender, -22, 'tazminatı ödemedin')
      }
    } else return false
    this.allyAlert()
    return true
  }
  /** Sen: müttefikinden asker iste. */
  askTroops(lender: OriginId, troops: number, need: number) {
    const foe = this.mainFoe(this.originId)
    if (!foe) {
      this.toast('Önce bir savaşın olmalı: kime karşı asker istiyorsun?')
      return null
    }
    return this.requestLoan(this.originId, lender, troops, need, foe)
  }
  /** Sen: ittifaktan ayrıl. */
  leaveAlliance(f: OriginId) {
    const r = this.relOf(f)
    if (!r.ally) return false
    r.ally = false
    bump(r, -12)
    r.trust = Math.max(0, r.trust - 15)
    this.raceLog(f, 'seninle ittifakını bitirdin')
    for (const k of this.contracts) {
      if (k.borrower === this.originId && k.lender === f && ['travel', 'active', 'due'].includes(k.state)) this.breakDeal(k, 'ittifaktan ayrıldın')
      if (k.lender === this.originId && k.borrower === f && k.state === 'ask') this.refuseLoan(k, 'ittifak bitti')
    }
    this.toast(`${factionName(f)} ile ittifakı bitirdin. Barış sürüyor ama artık dost değilsiniz.`)
    this.feed('✖', `${factionName(f)} ile ittifaktan ayrıldın`, 'info')
    return true
  }

  /** Her kare: çağrı kararları, anlaşma adımları, ırkların birbirinden asker istemesi. */
  allianceTick(dt: number) {
    if (this.finLog) return
    this.allyClock += dt
    const me = this.originId
    for (const call of [...this.warCalls]) {
      call.t -= dt
      if (call.t > 0) continue
      if (call.to === me) this.resolveCall(call, false, 'yanıt vermedin')
      else if (this.extinct.has(call.to) || this.extinct.has(call.from)) this.warCalls = this.warCalls.filter((c) => c !== call)
      else {
        const j = this.judgeCallFor(call)
        this.resolveCall(call, j.accept, j.why)
      }
    }
    for (const k of this.contracts) {
      if (k.state === 'ask') {
        k.t -= dt
        if (k.t > 0) continue
        if (k.lender === me) {
          this.refuseLoan(k, 'yanıt vermedin')
          continue
        }
        const j = this.judgeLoanFor(k)
        if (j.accept) this.startLoan(k)
        else if (j.counter || j.offer) {
          if (j.offer) k.troops = j.offer
          k.counter = j.counter ?? k.need
          k.note = j.why
          if (k.borrower === me) this.dlog(`Karşı teklif: ${factionName(k.lender)} — "${j.why}"`)
          if (k.borrower === me) {
            k.state = 'offer'
            k.t = DUE_ANSWER
            this.toast(`${factionName(k.lender)} karşı teklif: "${j.why}" Diplomasi'den yanıtla.`)
            this.feed('🛡', `${factionName(k.lender)} karşı teklif verdi: ${k.troops} asker, ${k.counter} fetihte 1 gezegen`, 'info')
          } else {
            k.need = k.counter
            k.counter = undefined
            this.startLoan(k)
          }
        } else this.refuseLoan(k, j.why)
      } else if (k.state === 'offer') {
        k.t -= dt
        if (k.t <= 0) {
          k.state = 'refused'
          k.note = 'karşı teklif yanıtsız kaldı'
        }
      } else if (k.state === 'travel') {
        if (!this.sorties.some((s) => s.id === k.sortie)) {
          k.state = 'lost'
          k.note = 'askerler yolda düştü'
          this.raceLog(k.lender, `${factionName(k.borrower)}'e giden askerleri yolda düştü`)
          if (k.borrower === me || k.lender === me) this.feed('✖', `Ödünç askerler (${factionName(k.lender)}) yolda düştü: anlaşma düştü`, 'bad')
        }
      } else if (k.state === 'active') {
        if (k.won.length >= k.need) {
          k.state = 'due'
          k.owed = [...k.won].reverse().find((p) => this.colonies[p]?.owner === k.borrower) ?? k.won[k.won.length - 1]
          k.t = k.borrower === me ? DUE_ANSWER : 4 + Math.random() * 10
          const nm = this.defInfo(k.owed)?.def.name ?? k.owed
          this.raceLog(k.lender, `${factionName(k.borrower)}'den payını istedi: ${nm}`)
          if (k.borrower === me) {
            this.audio.warning()
            this.toast(`${factionName(k.lender)} payını istiyor: anlaşma gereği bir gezegen (öneri: ${nm}). Diplomasi'den yanıtla.`)
            this.feed('🤝', `${factionName(k.lender)} payını istiyor (${k.need} fetih tamam)`, 'info')
          } else if (k.lender === me) this.feed('🤝', `${factionName(k.borrower)} ${k.need} fethi tamamladı: payın (${nm}) isteniyor`, 'info')
        } else if (this.allyClock > k.deadline) {
          k.state = 'failed'
          k.t = k.borrower === me ? DUE_ANSWER : 3
          k.note = `süre doldu (${k.won.length}/${k.need} fetih)`
          if (k.borrower === me || k.lender === me) this.dlog(`Anlaşma başarısız: ${k.note}; tazminat isteniyor (${this.resText(compensation(k.troops))}) · ilişki −6`)
          this.shiftRel(k.lender, k.borrower, -6)
          this.raceLog(k.lender, `${factionName(k.borrower)} ile anlaşması başarısız: ${k.note}; tazminat istedi`)
          if (k.borrower === me) {
            const cost = compensation(k.troops)
            this.audio.warning()
            this.toast(`Anlaşma başarısız (${k.won.length}/${k.need}). ${factionName(k.lender)} tazminat istiyor: ${cost.energy} enerji, ${cost.ore} maden.`)
          } else if (k.lender === me) this.feed('✖', `${factionName(k.borrower)} anlaşmayı tamamlayamadı (${k.won.length}/${k.need}): tazminat istendi`, 'info')
        }
      } else if (k.state === 'due') {
        k.t -= dt
        if (k.t > 0) continue
        if (k.borrower === me) {
          this.breakDeal(k, 'payı vermedin')
          continue
        }
        const ok = judgeHonor({
          kind: CHARACTER[k.borrower].kind,
          greed: PERSONA[k.borrower].greed,
          rel: this.relBetween(k.borrower, k.lender),
          trust: k.lender === me ? this.relOf(k.borrower).trust : 55,
          ratio: this.partyPower(k.borrower) / Math.max(1, this.partyPower(k.lender)),
          roll: Math.random(),
        })
        if (ok && k.owed) this.payShare(k, k.owed)
        else this.breakDeal(k, 'payı vermedi')
      } else if (k.state === 'failed' && k.t > 0) {
        k.t -= dt
        if (k.t > 0) continue
        if (k.borrower === me) {
          k.note = 'tazminat yanıtsız: reddedildi'
          this.shiftRel(me, k.lender, -22, 'tazminatı ödemedin')
          continue
        }
        const cost = compensation(k.troops).energy / 4
        if ((this.botStock[k.borrower] ?? 0) >= cost) {
          this.botStock[k.borrower] = (this.botStock[k.borrower] ?? 0) - cost
          if (k.lender === me) this.addRes(compensation(k.troops))
          else this.botStock[k.lender] = (this.botStock[k.lender] ?? 0) + cost
          k.note = 'tazminat ödendi'
          this.raceLog(k.borrower, `${factionTo(k.lender)} tazminat ödedi`)
          if (k.lender === me) this.feed('🤝', `${factionName(k.borrower)} tazminat ödedi: ${this.resText(compensation(k.troops))}`, 'good')
        } else {
          k.note = 'tazminat ödenmedi'
          this.shiftRel(k.borrower, k.lender, -22, 'tazminat ödenmedi')
        }
      }
    }
    if (this.contracts.length > 40) this.contracts = this.contracts.filter((k) => !['done', 'failed', 'lost', 'refused'].includes(k.state) || this.allyClock - k.made < 1200)
    this.allyAlert()
  }
  /** Irk, seferi için askeri yetmezse müttefikinden asker ister (sen de olabilirsin). */
  private botAskTroops(f: OriginId, foe: OriginId, short: number) {
    if ((this.loanCd.get(f) ?? -1e9) > this.allyClock - 240) return false
    if (this.contracts.some((k) => k.borrower === f && ['ask', 'offer', 'travel', 'active', 'due'].includes(k.state))) return false
    const allies = this.alliesOf(f).filter((a) => a !== foe && !this.alliedWith(a, foe) && this.freeTroops(a) >= 4)
    if (!allies.length) return false
    const lender = allies.sort((a, b) => this.freeTroops(b) - this.freeTroops(a))[0]
    const troops = Math.max(5, Math.min(20, Math.ceil(short / 5) * 5))
    const need = 2 + Math.floor(Math.random() * 3)
    return Boolean(this.requestLoan(f, lender, troops, need, foe))
  }

  /** Bir türün hamlesi (kendi saatinde): karakterine göre ağırlıklı seçim. Karakol seferi (Garibanları yenerek),
   *  üs büyütme, gemi yapma, taret kurma, asker yetiştirme, ticaret, başka sisteme karakol ya da baskın, kaybettiğini
   *  geri alma. Yurdu tehlikedeyse dışarı sefer açmaz. */
  private botMove(f: OriginId) {
    const own = Object.values(this.colonies).filter((c) => c.owner === f)
    if (!own.length) return
    const ch = CHARACTER[f].kind
    const busy = this.sorties.filter((s) => s.by === f).length
    const home = homeSystem(f)
    const playerHome = homeSystem(this.originId)
    const early = this.properTime < HOME_GRACE
    const atHome = own.filter((c) => c.universe === home)
    const targeted = (id: string) => this.sorties.some((s) => s.target === id && s.by === f)
    const src = (list: Colony[]) => list.filter((c) => c.pop >= 5 && this.shipsOf(c) >= 1 && !this.standingOn(c.planetId) && !c.tutorialPost).sort((a, b) => b.pop - a.pop)[0]
    const usable = own.filter((x) => !x.tutorialPost)
    const near = (uid: UniId) => own.filter((c) => c.universe === uid || UNIVERSES[c.universe].holes.some((h) => h.kind === 'worm' && h.to === uid))
    const homeHot = own.some((c) => this.isHomeBase(c) && (c.besieged || this.brawls.some((b) => b.planetId === c.planetId) || this.groundWar?.planetId === c.planetId || (this.standingOn(c.planetId) && this.hostileToPlayer(f))))
    type Act = { w: number; run: () => void }
    const acts: Act[] = []
    const add = (w: number, run: () => void) => {
      if (w > 0) acts.push({ w, run })
    }
    const K = (agg: number, exp: number, def: number, trd: number) => (ch === 'saldırgan' ? agg : ch === 'yayılmacı' ? exp : ch === 'savunmacı' ? def : trd)
    // Asker yetiştir (her zaman mümkün).
    const trainPool = usable.filter((c) => c.pop < this.capOf(c))
    if (trainPool.length) {
      add(K(1, 0.8, 1.6, 1) * (homeHot ? 3 : 1), () => {
        const c = trainPool[Math.floor(Math.random() * trainPool.length)]
        if (this.botPay(f, 8)) c.pop = Math.min(this.capOf(c), c.pop + 3)
        else c.pop = Math.min(this.capOf(c), c.pop + 1)
      })
    }
    // Taret kur.
    const tur = usable.filter((c) => c.turrets.length < turretSlots(c.level) && !this.standingOn(c.planetId))
    if (tur.length && (this.botStock[f] ?? 0) >= 16) {
      add(K(0.6, 0.8, 2.4, 1.2) * (homeHot ? 2 : 1), () => {
        const c = tur.sort((a, b) => Number(this.isHomeBase(b)) - Number(this.isHomeBase(a)) || a.turrets.length - b.turrets.length)[0]
        if (!this.botPay(f, 16)) return
        this.botTurret(c)
      })
    }
    // Üs büyüt.
    const grow = usable.filter((c) => c.level < 4 && !this.standingOn(c.planetId)).sort((a, b) => a.level - b.level)
    if (grow.length && (this.botStock[f] ?? 0) >= Game.BOT_COST.grow * grow[0].level) {
      add(K(0.8, 1.2, 1.6, 1.4), () => {
        const c = grow[0]
        if (!this.botPay(f, Game.BOT_COST.grow * c.level)) return
        c.level++
        c.hullMax = coreHullMax(c.level)
        c.hull = c.hullMax
        const planet = this.planetOf(c)
        if (planet) this.attachColony(c, planet)
        this.raceLog(f, `${c.planetName} üssünü büyüttü (sv ${c.level})`)
        this.botNotice(c.universe, `${factionName(f)} ${c.planetName} karakolunu büyüttü (sv ${c.level}).`, false, f)
      })
    }
    // Gemi yap.
    const yard = usable.filter((c) => this.shipsOf(c) < c.level + 2 && !this.standingOn(c.planetId)).sort((a, b) => this.shipsOf(a) - this.shipsOf(b))
    if (yard.length && (this.botStock[f] ?? 0) >= Game.BOT_COST.ship) {
      add(K(2.2, 1.2, 1, 0.9), () => {
        if (this.botPay(f, Game.BOT_COST.ship)) yard[0].ships = this.shipsOf(yard[0]) + 1
      })
    }
    // Ticaret: tüccar ırk zenginleşir ve komşularıyla ilişkisini ısıtır.
    if (ch === 'tüccar') {
      add(1.4, () => {
        this.botStock[f] = Math.min(600, (this.botStock[f] ?? 0) + 18 + own.length * 4)
      })
    }
    // Sefer işleri: yurt tehlikedeyse ya da çok sefer varsa yok.
    if (!homeHot && busy < (ch === 'yayılmacı' ? 4 : 3)) {
      // Kaybettiğini geri al (son 10 dk).
      for (const [pid, l] of this.lostBy) {
        if (l.fac !== f || this.properTime - l.t > 600) continue
        const v = this.colonies[pid]
        if (!v || v.owner === f || this.pacted(f, v.owner) || this.standingOn(pid) || targeted(pid)) continue
        if (this.mine(v) && friendly(this.rel[f])) continue
        const base = src(near(v.universe))
        if (!base) continue
        const troops = Math.floor(base.pop * 0.75)
        if (troops * this.tierMul(f) < this.defenseOf(v) * 0.8) continue
        add(K(4, 2.5, 4, 2), () => {
          if (!this.botPay(f, Game.BOT_COST.raid)) return
          this.warDeclared(f, v.owner, `${UNIVERSES[v.universe].name} · ${v.planetName}`)
          const s = this.launchSortie(base, 'raid', pid, v.universe, troops, this.shipsOf(base))
          if (s && this.mine(v) && !this.raid) {
            this.raid = { planetId: pid, by: f, t: this.sortieEta(s), sid: s.id }
            this.feed('⚠', `${factionName(f)} kaybettiği ${v.planetName}'ı geri almaya geliyor: ${s.troops} asker!`, 'bad')
            this.toast(`⚠ ${factionName(f)} ${v.planetName}'ı geri almak için ${s.troops} askerle yola çıktı (~${Math.round(this.raid.t)} sn).`)
          }
        })
        break
      }
      // Yurtta karakol.
      const freeHome = this.freeDefs(home, true).filter((d) => !targeted(d.id))
      const homeSrc = src(atHome)
      if (freeHome.length && homeSrc && (this.botStock[f] ?? 0) >= Game.BOT_COST.found) {
        add(K(1, 3, 1.4, 1.4), () => {
          if (!this.botPay(f, Game.BOT_COST.found)) return
          const d = freeHome[Math.floor(Math.random() * freeHome.length)]
          const troops = Math.min(Math.floor(homeSrc.pop) - 2, 8 + homeSrc.level * 3)
          this.launchSortie(homeSrc, 'found', d.id, home, troops, Math.ceil(troops / 3))
        })
      }
      // Başka sisteme: karakol ya da baskın (senin yurduna ilk dakikalarda girilmez).
      const from = [...new Set(own.map((c) => c.universe))]
      const targets = new Set<UniId>(from)
      for (const u of from) for (const h of UNIVERSES[u].holes) if (h.kind === 'worm' && h.to) targets.add(h.to)
      const list = [...targets].filter((u) => !(u === playerHome && early))
      if (list.length) {
        const uid = list[Math.floor(Math.random() * list.length)]
        const base = src(near(uid))
        if (base) {
          const open = this.freeDefs(uid, uid !== playerHome).filter((d) => !targeted(d.id))
          if (open.length && (uid !== home || !freeHome.length) && (this.botStock[f] ?? 0) >= Game.BOT_COST.found) {
            add(K(1, 2.6, 0.6, 1), () => {
              if (!this.botPay(f, Game.BOT_COST.found)) return
              const d = open[Math.floor(Math.random() * open.length)]
              const troops = Math.min(Math.floor(base.pop) - 2, 9 + base.level * 3)
              this.launchSortie(base, 'found', d.id, uid, troops, Math.ceil(troops / 3))
            })
          }
          const victims = Object.values(this.colonies)
            .filter((c) => c.universe === uid && c.owner !== f && !this.mine(c) && !this.standingOn(c.planetId) && !this.pacted(f, c.owner) && !targeted(c.planetId) && !c.tutorialPost)
            .sort((a, b) => this.defenseOf(a) - this.defenseOf(b))
          const v = victims[0]
          const troops = Math.floor(base.pop * 0.75)
          // Saldırgan daha az üstünlükle saldırır; savunmacı ve tüccar ancak açık üstünken.
          const margin = K(0.6, 0.8, 1.3, 1.1)
          if (v && troops * this.tierMul(f) >= this.defenseOf(v) * margin && (this.botStock[f] ?? 0) >= Game.BOT_COST.raid) {
            add(K(3.2, 1.4, 0.6, 0.8) * (this.isHomeBase(v) ? 0.6 : 1), () => {
              if (!this.botPay(f, Game.BOT_COST.raid)) return
              this.warDeclared(f, v.owner, `${UNIVERSES[uid].name} · ${v.planetName}`)
              this.launchSortie(base, 'raid', v.planetId, uid, troops, this.shipsOf(base))
            })
          }
        }
      }
    }
    // Savaş seferi: savaştığı ırka üstünse önce yan kolonilerini, çok üstünse ya da yan koloni kalmadıysa ana
    // üssünü hedefler; amaç o ırkın bütün kolonilerini bitirmek.
    const camp = homeHot ? null : this.warCampaign(f)
    if (camp && busy < (ch === 'yayılmacı' ? 5 : 4)) {
      const v = camp.target
      const base = src(near(v.universe)) ?? src(usable)
      if (base && !targeted(v.planetId) && !this.standingOn(v.planetId)) {
        // Gördüğü (yanılabilen) savunmaya göre asker ayırır: gözü kara ırk az yollayıp püskürtülebilir.
        const seenDef = this.defenseOf(v) * camp.seen
        const need = Math.ceil((seenDef * (camp.finish ? 1.25 : 1.15)) / Math.max(0.5, this.tierMul(f)))
        const troops = Math.min(Math.floor(base.pop) - 2, Math.max(need, Math.floor(base.pop * 0.6)))
        // Askeri yetmiyorsa müttefikinden ödünç ister (gerçek seferle gelir; fetih payı anlaşmalı).
        if (troops * this.tierMul(f) < seenDef * 1.05) this.botAskTroops(f, camp.foe, Math.ceil(seenDef * 1.15 / Math.max(0.5, this.tierMul(f))) - Math.max(0, troops))
        if (troops >= 3 && troops * this.tierMul(f) >= seenDef * 1.05 && (this.botStock[f] ?? 0) >= Game.BOT_COST.raid) {
          add(K(5, 3.5, 2.4, 2.4) * (camp.finish ? 1.3 : 1), () => {
            if (!this.botPay(f, Game.BOT_COST.raid)) return
            const key = this.pactKey(f, camp.foe)
            if (!this.campaignNews.has(key)) {
              this.campaignNews.add(key)
              this.raceLog(f, `${factionTo(camp.foe)} karşı yok etme seferi başlattı`)
              this.raceLog(camp.foe, `${factionName(f)} bütün kolonilerini hedef aldı`)
              if (this.knownRace(f) && this.knownRace(camp.foe)) this.feed('⚔', `${factionName(f)}, ${factionTo(camp.foe)} karşı yok etme seferine çıktı`, 'info')
            }
            this.warDeclared(f, v.owner, `${UNIVERSES[v.universe].name} · ${v.planetName}`)
            this.launchSortie(base, 'raid', v.planetId, v.universe, troops, this.shipsOf(base))
          })
        }
      }
    }
    if (!acts.length) return
    let r = Math.random() * acts.reduce((n, a) => n + a.w, 0)
    for (const a of acts) {
      r -= a.w
      if (r <= 0) return a.run()
    }
    acts[acts.length - 1].run()
  }

  /** Irkın savaş gücü: üslerindeki asker (tavan kadar) + gemi, yoldaki seferler; ırk kademesiyle çarpılır. */
  botPower(f: OriginId) {
    let n = 0
    for (const c of Object.values(this.colonies)) if (c && c.owner === f) n += Math.min(c.pop, this.capOf(c)) + this.shipsOf(c) * 2 + c.turrets.filter((t) => t.alive).length * 2
    for (const s of this.sorties) if (s.by === f) n += s.troops + s.ships * 2
    return n * this.tierMul(f)
  }
  campaignNews = new Set<string>()
  /** Savaşta olduğu ırklardan en çok üstün olduğunu seçer. Üstünlük yeterliyse (karaktere göre) hedef: önce en
   *  zayıf yan koloni; düşman çok zayıfsa ya da yan kolonisi kalmadıysa ana üs. */
  warCampaign(f: OriginId): { foe: OriginId; target: Colony; finish: boolean; seen: number } | null {
    const ch = CHARACTER[f].kind
    // Kadim ırklar (Altınlar) daha az üstünlükle sefere çıkar ve ana üsse daha erken yüklenir.
    const elder = WAR[f].tier === 'kadim'
    const need = (ch === 'saldırgan' ? 1.15 : ch === 'yayılmacı' ? 1.3 : ch === 'savunmacı' ? 1.7 : 1.5) * (elder ? 0.85 : 1)
    // Algı: saldırgan ve kadim ırklar düşmanı olduğundan zayıf görür (yanılıp yenilebilirler); tüccar hesaplıdır.
    const seen = ch === 'tüccar' ? 1 : (ch === 'saldırgan' ? 0.75 : 0.9) * (elder ? 0.9 : 1) * (0.9 + Math.random() * 0.25)
    const mine = this.botPower(f)
    let best: { foe: OriginId; ratio: number } | null = null
    for (const o of ORIGINS) {
      const e = o.id
      if (e === f || e === this.originId || this.extinct.has(e) || !this.atWarBots(f, e)) continue
      const ratio = mine / Math.max(1, this.botPower(e) * seen)
      // Savunmacı ırk ancak toprağı alınmışsa ya da ezici üstünse sefere çıkar.
      if (ch === 'savunmacı' && ratio < need * 1.5 && ![...this.lostBy].some(([pid, l]) => l.fac === f && this.colonies[pid]?.owner === e)) continue
      if (ratio >= need && (!best || ratio > best.ratio)) best = { foe: e, ratio }
    }
    if (!best) return null
    const foe = best.foe
    const cols = Object.values(this.colonies).filter((c) => c && c.owner === foe && !this.standingOn(c.planetId) && !c.tutorialPost)
    if (!cols.length) return null
    const ownUnis = new Set(Object.values(this.colonies).filter((c) => c && c.owner === f).map((c) => c.universe))
    const close = (c: Colony) => (ownUnis.has(c.universe) ? 0 : UNIVERSES[c.universe].holes.some((h) => h.kind === 'worm' && h.to && ownUnis.has(h.to as UniId)) ? 1 : 3)
    const side = cols.filter((c) => !this.isHomeBase(c))
    const homes = cols.filter((c) => this.isHomeBase(c))
    const crush = best.ratio >= need * (elder ? 1.5 : 2)
    let target: Colony | undefined
    // Kaybettiğini geri almak her karakterde önce gelir (savunmacıda asıl amaç budur).
    const lost = cols.find((c) => this.lostBy.get(c.planetId)?.fac === f)
    if (lost && ch !== 'saldırgan') target = lost
    else if (ch === 'saldırgan' && crush && homes.length) {
      // Baş kesme: zayıf gördüğü ırkın doğrudan yurduna yüklenir, sonra yan üsleri temizler.
      target = homes[0]
    } else {
      // Yayılmacı ve tüccar: önce yakındaki yan koloniler; yurt en sona (ya da ezici üstünken).
      side.sort((a, b) => close(a) - close(b) || this.defenseOf(a) - this.defenseOf(b))
      target = side[0] ?? (homes.length && (crush || ch !== 'tüccar') ? homes[0] : undefined)
    }
    return target ? { foe, target, finish: this.isHomeBase(target), seen } : null
  }

  /** Irk üssüne taret kurar (hava ya da kara, eksik olana göre); gezegen yüklüyse hemen görünür. */
  private botTurret(c: Colony) {
    const R = this.defInfo(c.planetId)?.def.radius ?? 60
    const air = c.turrets.filter((t) => t.kind === 'hava').length
    const ground = c.turrets.length - air
    const kind: TurretKind = air < ground ? 'hava' : 'kara'
    const lvl = Math.max(1, Math.min(TURRET_MAX_LVL, Math.ceil(c.level / 2)))
    const d = this.offsetDir(c.dir, Math.random() * Math.PI * 2, 8 + Math.random() * 5, R, new Vector3())
    c.turrets.push({ dir: d, root: new Group(), head: new Group(), cool: 0.5, hull: Math.round(TURRET_HULL * turretLvlMul(lvl)), alive: true, kind, lvl })
    const planet = this.planetOf(c)
    if (planet && !this.standingOn(c.planetId)) this.attachColony(c, planet)
  }

  /* ---------- Eşzamanlı dünya: her ırkın kendi saati ---------- */
  botClock: Partial<Record<OriginId, number>> = {}
  private raceDiploT = 40
  extinct = new Set<OriginId>()
  private extinctT = 5
  /** Gerçek zamanda: her ırk kendi temposunda hamle yapar (gelir o süreye göre); diplomasi baştan işler. */
  private botClocks(dt: number) {
    const factions = ORIGINS.map((o) => o.id).filter((id) => id !== this.originId && !this.extinct.has(id))
    for (const f of factions) {
      const tempo = CHARACTER[f].tempo
      let t = this.botClock[f] ?? tempo * Math.random()
      t -= dt
      if (t <= 0) {
        t = tempo * (0.8 + Math.random() * 0.4)
        this.botIncome(f, tempo / 40)
        this.botMove(f)
      }
      this.botClock[f] = t
    }
    this.raceDiploT -= dt
    if (this.raceDiploT <= 0) {
      this.raceDiploT = 45 + Math.random() * 30
      this.botDiplomacy(factions)
    }
    this.extinctT -= dt
    if (this.extinctT <= 0) {
      this.extinctT = 5
      this.checkExtinct()
    }
  }
  /** Üssü ve yolda seferi kalmayan ırk yok olur. */
  private checkExtinct() {
    for (const o of ORIGINS) {
      const f = o.id
      if (f === this.originId || this.extinct.has(f)) continue
      if (Object.values(this.colonies).some((c) => c.owner === f) || this.sorties.some((s) => s.by === f)) continue
      this.extinct.add(f)
      for (const k of [...this.botPacts]) if (k.split('|').includes(f)) this.botPacts.delete(k)
      this.raceLog(f, 'yok oldu: son üssü de düştü')
      if (this.knownRace(f)) {
        this.feed('☠', `${factionName(f)} yok oldu: son üsleri de düştü`, 'info')
        this.toast(`☠ ${factionName(f)} galaksiden silindi.`)
      }
    }
  }
  /** Irkın kısa geçmişi (katalogda görünür). */
  raceHistory: Partial<Record<OriginId, string[]>> = {}
  raceLog(f: OriginId, text: string) {
    if (this.finLog || f === this.originId) return
    const list = (this.raceHistory[f] ??= [])
    list.push(`${Math.max(1, Math.round(this.properTime / 60))}. dk: ${text}`)
    if (list.length > 14) list.shift()
  }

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
  private warT = 0
  private static DEFS = new Map<string, { def: PlanetDef; uid: UniId }>()
  private defInfo(id: string) {
    if (!Game.DEFS.size) for (const u of Object.values(UNIVERSES)) for (const d of u.planets) Game.DEFS.set(d.id, { def: d, uid: u.id })
    return Game.DEFS.get(id) ?? null
  }
  shipsOf(c: Colony) {
    return c.ships ?? Math.max(1, c.level + 1)
  }
  /** Üssün savunma gücü: askerler (seviyeyle sertleşir) + taretler, ırk gücüyle. */
  defenseOf(c: Colony) {
    const tur = c.turrets.filter((t) => t.alive).length
    const tier = this.mine(c) ? 1 : this.tierMul(c.owner)
    return (Math.floor(c.pop) * (1 + 0.15 * (c.level - 1)) + tur * 2.2) * tier * (c.posture === 'savunma' ? 1.25 : 1)
  }
  private planetPt(uid: UniId, id: string, out: Vector3) {
    if (uid === this.universeId) {
      const p = this.planets.find((q) => q.def.id === id)
      if (p) return out.copy(p.pos)
    }
    const d = this.defInfo(id)?.def
    return d ? out.set(d.x, d.y, d.z) : out.set(0, 0, 0)
  }
  private wormPt(uid: UniId, to: UniId, out: Vector3) {
    if (uid === this.universeId) {
      const h = this.holes.find((x) => x.kind === 'worm' && x.to === to)
      if (h) return out.copy(h.pos)
    }
    const h = UNIVERSES[uid].holes.find((x) => x.kind === 'worm' && x.to === to)
    return h ? out.set(h.x, h.y, h.z) : out.set(0, 0, 0)
  }
  private sortieById(id: number | null | undefined) {
    return id == null ? undefined : this.sorties.find((s) => s.id === id)
  }

  /** Sefer başlat: kaynak üsten asker ve gemi düşer. */
  launchSortie(c: Colony, kind: Sortie['kind'], target: string, targetUid: UniId, troops: number, ships: number) {
    troops = Math.floor(Math.min(troops, c.pop))
    ships = Math.max(1, Math.min(ships, this.shipsOf(c), Math.max(1, troops)))
    if (troops < 1 || this.shipsOf(c) < 1) return null
    c.pop -= troops
    c.ships = this.shipsOf(c) - ships
    const def = this.defInfo(c.planetId)?.def
    const pos = this.planetPt(c.universe, c.planetId, new Vector3())
    pos.y += (def?.radius ?? 40) + 40
    const s: Sortie = { id: ++this.warSeq, by: c.owner, kind, from: c.planetId, target, targetUid, uid: c.universe, pos, ships, troops, start: ships }
    this.sorties.push(s)
    if (this.finLog) {
      // Final montajı: dünya hızla ileri sarılır, sefer anında sonuçlanır (aynı kural).
      s.uid = targetUid
      this.sortieArrive(s, true)
      return s
    }
    const tname = this.defInfo(target)?.def.name ?? target
    if ((c.universe === this.universeId || targetUid === this.universeId) && this.knownRace(c.owner)) {
      this.feed('🚀', `${factionName(c.owner)}: ${c.planetName}'dan ${ships} gemi, ${troops} asker → ${tname} (${kind === 'raid' ? 'baskın' : kind === 'found' ? 'karakol' : kind === 'loan' ? 'ödünç asker' : kind === 'rest' ? 'dost üste onarım' : 'dönüş'})`, 'info')
    }
    return s
  }
  private dropSortie(s: Sortie) {
    const i = this.sorties.indexOf(s)
    if (i >= 0) this.sorties.splice(i, 1)
    const f = s.fleetId ? this.fleets.find((x) => x.id === s.fleetId && x.sortie === s.id) : undefined
    if (f) {
      f.sortie = undefined
      this.removeFleet(f)
    }
    // Peşine düşenler: hedef kalmadı, kendi işlerine döner.
    for (const o of this.sorties) if (o.chase === s.id) o.chase = undefined
  }
  /** Filo artık başka bir işte (seninle çatışıyor, peşinden iniyor): sefer kaydı kalkar, gemiler o işi görür. */
  private releaseSortie(f: Fleet) {
    const s = this.sortieById(f.sortie)
    f.sortie = undefined
    if (!s) return
    f.homeCol = s.from
    f.crew = s.troops
    f.funded = true
    const i = this.sorties.indexOf(s)
    if (i >= 0) this.sorties.splice(i, 1)
    for (const o of this.sorties) if (o.chase === s.id) o.chase = undefined
  }
  /** Sıradan bir ırk filosunu sefere çevirir (kaçarken, kovalarken ya da sistemden ayrılırken). */
  private ensureSortie(f: Fleet): Sortie | null {
    const have = this.sortieById(f.sortie)
    if (have) return have
    const fac = f.faction
    if (!fac || fac === this.originId || f.gariban || f.small || f.scout || f.drone || f.bomber) return null
    const home = (f.homeCol && this.colonies[f.homeCol]?.owner === fac ? this.colonies[f.homeCol] : null) ?? this.nearestOwn(fac, this.universeId)
    const s: Sortie = {
      id: ++this.warSeq,
      by: fac,
      kind: home ? 'back' : 'found',
      from: f.homeCol ?? home?.planetId ?? '',
      target: home?.planetId ?? '',
      targetUid: home?.universe ?? this.universeId,
      uid: this.universeId,
      pos: f.pos.clone(),
      ships: f.count,
      troops: Math.round(f.crew ?? f.count * this.shipCrew()),
      start: f.duelStart ?? f.count,
      fleetId: f.id,
    }
    if (!home) {
      const open = this.freeDefs(this.universeId, false)
      if (!open.length) return null
      s.target = open[0].id
    }
    f.sortie = s.id
    f.funded = true
    this.sorties.push(s)
    return s
  }
  private nearestOwn(fac: OriginId, uid: UniId) {
    const own = Object.values(this.colonies).filter((c) => c.owner === fac)
    return own.find((c) => c.universe === uid) ?? own[0] ?? null
  }
  /** Sefer filosunun görünen hâli (bulunduğun sistemde). */
  private sortieFleet(s: Sortie) {
    const f = this.spawnFleet(s.ships, 0.9 + (this.tierMul(s.by) - 1) * 1.5, s.pos.clone(), 'patrol')
    f.faction = s.by
    f.sortie = s.id
    f.crew = s.troops
    f.funded = true
    f.homeCol = s.from
    f.duelStart = s.start
    if (friendly(this.rel[s.by])) f.state = 'patrol'
    s.fleetId = f.id
    return f
  }

  useSkillPub(planet: Planet) {
    this.useSkill(planet)
  }
  planetOfPub(c: Colony) {
    return this.planetOf(c)
  }
  hostileToPlayerPub(f: string) {
    return this.hostileToPlayer(f)
  }
  questTargetColonyPub() {
    return this.questTargetColony()
  }
  speedCapPub() {
    return this.speedCap()
  }
  botClocksPub(dt: number) {
    this.botClocks(dt)
  }
  checkExtinctPub() {
    this.checkExtinct()
  }
  defTReset() {
    this.defT.clear()
  }
  updateOwnAAPub(dt: number) {
    this.updateOwnAA(dt)
  }
  warSnapshotPub() {
    return this.warSnapshot()
  }
  warRestorePub(w: unknown) {
    this.warRestore(w)
  }
  defInfoPub(id: string) {
    return this.defInfo(id)
  }
  updateWar(dt: number, worldDt: number) {
    if (this.fall || this.finLog || this.mode === 'intro' || this.mode === 'title' || this.mode === 'select') return
    for (const s of [...this.sorties]) if (this.sorties.includes(s)) this.sortieTick(s, dt, worldDt)
    this.warT -= dt
    if (this.warT <= 0) {
      this.warT = 1
      this.clashTick(1)
    }
    for (const b of [...this.brawls]) if (this.brawls.includes(b)) this.brawlTick(b, dt)
    this.allianceTick(dt)
    if (this.raid?.sid) {
      const s = this.sortieById(this.raid.sid)
      if (s && !s.land) this.raid.t = this.sortieEta(s)
    }
  }

  /** Kalan yol süresi (sn): delik sayısı ve uzaklıkla kabaca. */
  sortieEta(s: Sortie) {
    const g = this.sortieGoal(s, vO7)
    if (!g) return 0
    let d = s.pos.distanceTo(g.pt)
    if (g.hop) {
      let at: UniId = g.hop
      let n = 0
      while (at !== s.targetUid && n < 6) {
        const nx = this.nextGate(at, s.targetUid)
        if (!nx) break
        at = nx
        n++
        d += 700
      }
      d += 500
    }
    return Math.max(1, Math.round(d / Game.SORTIE_SPEED))
  }

  private sortieGoal(s: Sortie, out: Vector3): { pt: Vector3; r: number; hop?: UniId } | null {
    let id = s.target
    let tUid = s.targetUid
    if (s.chase != null) {
      const t = this.sortieById(s.chase)
      if (!t || t.uid !== s.uid) s.chase = undefined
      else {
        if (t.land == null && !t.flee) {
          // Kaçmıyor ve inmedi: kovalama bitti.
          s.chase = undefined
        } else {
          id = t.flee ?? t.target
          tUid = t.uid
        }
      }
    }
    if (s.chase == null && s.flee) {
      id = s.flee
      tUid = s.uid
    }
    if (!id) return null
    if (s.uid !== tUid) {
      const next = this.nextGate(s.uid, tUid)
      if (!next) return null
      this.wormPt(s.uid, next, out)
      return { pt: out, r: 14, hop: next }
    }
    this.planetPt(s.uid, id, out)
    const R = this.defInfo(id)?.def.radius ?? 40
    return { pt: out, r: R + 46 }
  }

  private sortieTick(s: Sortie, dt: number, worldDt: number) {
    if (s.land != null) return
    if (s.ships <= 0 || s.troops < 0) return this.dropSortie(s)
    // Yaralı dönüş: aynı sistemde müttefik üssü varsa oraya inip onarılır, sonra yoluna devam eder.
    if (s.kind === 'back' && !s.rested && s.ships < s.start && !s.hold) {
      const ally = Object.values(this.colonies).find((c) => c && c.universe === s.uid && c.owner !== s.by && this.pacted(s.by, c.owner) && !this.brawls.some((b) => b.planetId === c.planetId))
      if (ally) {
        s.goT = s.target
        s.goU = s.targetUid
        s.kind = 'rest'
        s.target = ally.planetId
        s.targetUid = ally.universe
      }
    }
    if (s.hold) {
      s.hold -= dt
      if (s.hold > 0) return
      s.hold = 0
    }
    let fleet = s.fleetId ? this.fleets.find((f) => f.id === s.fleetId && f.sortie === s.id) : undefined
    const here = s.uid === this.universeId
    if (!fleet) s.fleetId = undefined
    if (here && !fleet && this.mode === 'map') fleet = this.sortieFleet(s)
    const goal = this.sortieGoal(s, vO7)
    if (!goal) {
      // Yol yok (kapı kapalı / hedef kayboldu): en yakın kendi üssüne döner.
      const home = this.nearestOwn(s.by, s.uid)
      if (home && (s.kind !== 'back' || s.target !== home.planetId)) {
        s.kind = 'back'
        s.target = home.planetId
        s.targetUid = home.universe
        s.flee = undefined
        return
      }
      return this.dropSortie(s)
    }
    if (fleet) {
      s.pos.copy(fleet.pos)
      s.ships = fleet.count
      s.troops = Math.max(0, Math.round(fleet.crew ?? s.troops))
      if (fleet.state === 'patrol' && !fleet.duelNow) {
        this.seekFleet(fleet, goal.pt, worldDt, s.flee ? 34 : 22)
        s.pos.copy(fleet.pos)
      }
    } else {
      vO8.subVectors(goal.pt, s.pos)
      const d = vO8.length()
      const step = Game.SORTIE_SPEED * (here ? worldDt : dt) * (s.flee ? 1.4 : 1)
      if (d > 1e-3) s.pos.addScaledVector(vO8, Math.min(1, step / d))
    }
    if (s.pos.distanceTo(goal.pt) > goal.r) return
    if (goal.hop) return this.sortieHop(s, goal.hop, fleet)
    if (s.chase != null) {
      const t = this.sortieById(s.chase)
      const b = t?.land != null ? this.brawls.find((x) => x.id === t.land) : undefined
      if (b && b.kind === 'chase' && !b.b) return this.joinChase(s, b)
      s.hold = 1
      return
    }
    if (s.flee) return this.fleeLand(s)
    this.sortieArrive(s, false)
  }

  private sortieHop(s: Sortie, to: UniId, fleet: Fleet | undefined) {
    const prev = s.uid
    if (fleet) {
      this.fx.flash(fleet.pos, WAR[s.by].color, 8, 0.4)
      fleet.sortie = undefined
      this.removeFleet(fleet)
      s.fleetId = undefined
      if (this.knownRace(s.by)) this.feed('⇢', `${factionName(s.by)} filosu (${s.ships} gemi) eşikten ${UNIVERSES[to].name} yönüne geçti`, 'info')
    }
    s.uid = to
    this.wormPt(to, prev, s.pos)
    s.pos.add(vO8.set(Math.random() - 0.5, 0.3, Math.random() - 0.5).normalize().multiplyScalar(40))
    if (to === this.universeId && this.knownRace(s.by)) {
      this.feed('⇠', `${factionName(s.by)} filosu (${s.ships} gemi, ${s.troops} asker) sistemine girdi → ${this.defInfo(s.target)?.def.name ?? ''}`, this.hostileToPlayer(s.by) ? 'bad' : 'info')
    }
  }

  /** Hedefe vardı: kendi üssüne katılır, boş gezegende Garibanlarla, dolu gezegende üsle savaşır. */
  private sortieArrive(s: Sortie, instant: boolean) {
    if (s.kind === 'loan') return this.loanArrive(s)
    if (s.kind === 'rest') return this.restArrive(s)
    const c = this.colonies[s.target]
    const info = this.defInfo(s.target)
    if (!info) return this.dropSortie(s)
    if (!instant && this.brawls.some((b) => b.planetId === s.target)) {
      s.hold = 3
      return
    }
    if (!instant && this.groundWar?.planetId === s.target) {
      s.hold = 3
      return
    }
    if (c && c.owner === s.by) {
      const planet = this.planetOf(c)
      if (s.relief && planet && this.layer === 'foot' && this.footPlanet === planet && this.hostileToPlayer(s.by)) {
        this.followDown(planet, { faction: s.by, n: s.ships, crew: s.troops, threat: 0.9 + (this.tierMul(s.by) - 1) * 1.5 })
        this.toast(`${factionName(s.by)} takviyesi geldi: ${s.ships} gemi, ${s.troops} asker!`)
        this.dropSortie(s)
        return
      }
      if (s.relief) c.besieged = false
      return this.joinGarrison(s, c)
    }
    if (c && !this.mine(c) && this.pacted(s.by, c.owner) && s.relief) {
      // Müttefikin üssüne yardım: sen oradaysan ve düşmanıysan yanına iner; değilse savunmaya katılır.
      const planet = this.planetOf(c)
      if (planet && this.layer === 'foot' && this.footPlanet === planet && this.hostileToPlayer(s.by)) {
        this.followDown(planet, { faction: s.by, n: s.ships, crew: s.troops, threat: 0.9 + (this.tierMul(s.by) - 1) * 1.5 })
        this.toast(`${factionName(s.by)}, müttefiki ${factionName(c.owner)} için geldi: ${s.troops} asker!`)
      } else c.pop += s.troops
      if (this.knownRace(s.by)) this.feed('🤝', `${factionName(s.by)} müttefiki ${factionName(c.owner)}'in ${c.planetName} üssüne ${s.troops} asker yolladı`, 'info')
      return this.dropSortie(s)
    }
    if (s.kind === 'back') {
      const home = this.nearestOwn(s.by, s.uid)
      if (home) {
        s.target = home.planetId
        s.targetUid = home.universe
        return
      }
      if (c) return this.dropSortie(s)
      s.kind = 'found'
    }
    if (c) {
      if (!this.mine(c) && this.pacted(s.by, c.owner)) {
        const home = this.nearestOwn(s.by, s.uid)
        if (!home) return this.dropSortie(s)
        s.kind = 'back'
        s.target = home.planetId
        s.targetUid = home.universe
        return
      }
      if (this.mine(c) && friendly(this.rel[s.by])) {
        const home = this.nearestOwn(s.by, s.uid)
        if (!home) return this.dropSortie(s)
        s.kind = 'back'
        s.target = home.planetId
        s.targetUid = home.universe
        return
      }
      return this.startRaid(s, c, instant)
    }
    const n = this.nativesLeftOf(info)
    if (n <= 0 || this.cleared.has(info.def.id)) return this.foundFrom(s, s.troops)
    // Kendi soyunun köyü (ör. Tombişlerin kuzen köyü): savaşmadan katılırlar.
    if (nativeLook(info.def).id === originLook(s.by).id) {
      if (s.uid === this.universeId && this.knownRace(s.by)) this.feed('🤝', `${factionName(s.by)} ${info.def.name}'daki soydaşlarıyla birleşti (${n} kişi katıldı)`, 'info')
      return this.foundFrom(s, s.troops + n)
    }
    this.startBrawl('natives', s, instant)
  }

  private joinGarrison(s: Sortie, c: Colony) {
    c.pop += s.troops
    c.ships = this.shipsOf(c) + s.ships
    // Bu üsse kaçan filonun peşindekiler artık üsse baskın yapar.
    for (const o of this.sorties) {
      if (o.chase !== s.id) continue
      o.chase = undefined
      o.kind = 'raid'
      o.target = c.planetId
      o.targetUid = c.universe
    }
    if (s.kind !== 'back' && c.universe === this.universeId && this.knownRace(s.by)) this.feed('⛨', `${factionName(s.by)} ${c.planetName} üssüne ${s.troops} asker kattı`, 'info')
    this.dropSortie(s)
  }

  private foundFrom(s: Sortie, troops: number) {
    const info = this.defInfo(s.target)
    if (!info) return this.dropSortie(s)
    if (this.colonies[s.target]) {
      const c = this.colonies[s.target]
      if (c.owner === s.by) {
        s.troops = troops
        return this.joinGarrison(s, c)
      }
      return this.dropSortie(s)
    }
    this.cleared.add(info.def.id)
    this.nativesLeft.set(info.def.id, 0)
    this.dropPop(info.def.id)
    const c = this.botFound(info.def, info.uid, s.by, 1)
    c.pop = Math.max(1, troops)
    c.ships = s.ships
    this.dropSortie(s)
  }

  private startRaid(s: Sortie, c: Colony, instant: boolean) {
    if (!this.mine(c)) this.warDeclared(s.by, c.owner, `${UNIVERSES[c.universe].name} · ${c.planetName}`)
    if (!instant && this.mine(c) && this.standingOn(c.planetId)) return this.raidVisibleWave(s, c)
    if (!instant && !this.mine(c) && this.startGroundWar(c, s.by, s)) return
    this.startBrawl('raid', s, instant)
  }

  /** Senin üssüne baskın ve sen oradasın: gelen askerler dalga olarak iner (sayıları gerçek). */
  private raidVisibleWave(s: Sortie, c: Colony) {
    c.attacker = s.by
    c.waveN = (c.waveN ?? 0) + s.troops
    if (c.state === 'idle') c.countdown = Math.min(c.countdown, 2)
    if (this.raid?.planetId === c.planetId) this.raid = null
    this.toast(`${factionName(s.by)} gemileri ${c.planetName} üstüne geldi: ${s.troops} asker iniyor!`)
    this.audio.warning()
    this.dropSortie(s)
  }

  private startBrawl(kind: Brawl['kind'], s: Sortie, instant: boolean) {
    const info = this.defInfo(s.target)
    if (!info) return this.dropSortie(s)
    const c = this.colonies[s.target]
    let ldir: Vector3
    if (c && kind === 'raid') {
      ldir = c.dir.clone().add(vO8.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(0.25)).normalize()
    } else ldir = new Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize()
    const b: Brawl = {
      id: ++this.warSeq,
      kind,
      planetId: s.target,
      uid: s.uid,
      a: { fac: s.by, n: s.troops, sid: s.id, ldir, acc: 0, landed: s.ships },
      b: null,
      accD: 0,
      tHit: 0,
      t: 0,
    }
    if (s.flee) b.planetId = s.flee
    s.land = b.id
    if (kind === 'raid' && c && !this.mine(c) && !instant) this.callDefense(c, s.troops * this.tierMul(s.by) / Math.max(1, this.tierMul(c.owner)))
    const f = s.fleetId ? this.fleets.find((x) => x.id === s.fleetId) : undefined
    if (f) {
      f.sortie = undefined
      this.removeFleet(f)
      s.fleetId = undefined
    }
    this.brawls.push(b)
    if (instant) {
      for (let i = 0; i < 800 && this.brawls.includes(b); i++) this.brawlStep(b, 0.5)
      if (this.brawls.includes(b)) this.brawlEnd(b, 'def')
      return
    }
    const name = info.def.name
    if (s.uid === this.universeId && this.knownRace(s.by)) {
      if (kind === 'natives') this.feed('⚔', `${factionName(s.by)} ${name}'a indi: ${s.troops} asker Garibanlarla savaşıyor`, 'info')
      else if (kind === 'raid' && c) this.feed('⚔', `${factionName(s.by)} ${name}'daki ${this.mine(c) ? 'üssüne' : `${factionName(c.owner)} üssüne`} ${s.troops} asker indirdi`, this.mine(c) ? 'bad' : 'info')
    }
  }

  /** Kaçan filo gezegene indi: kendi üssüyse katılır, değilse yere iner ve peşindekileri bekler. */
  private fleeLand(s: Sortie) {
    const id = s.flee as string
    const c = this.colonies[id]
    if (c && c.owner === s.by) {
      s.flee = undefined
      return this.joinGarrison(s, c)
    }
    if (c) {
      s.flee = undefined
      return
    }
    s.goT = s.target
    s.goU = s.targetUid
    s.target = id
    s.targetUid = s.uid
    this.startBrawl('chase', s, false)
    s.flee = undefined
    if (s.uid === this.universeId && this.knownRace(s.by)) this.feed('⬇', `${factionName(s.by)} filosu kaçıp ${this.defInfo(id)?.def.name}'a indi (${s.troops} asker)`, 'info')
  }

  /** Kovalayan filo gezegene vardı: gemilerinin yarısı (yukarı yuvarlanır) iner, kalanı havadan tarar. */
  private joinChase(s: Sortie, b: Brawl) {
    const landers = s.ships <= 1 ? 1 : Math.ceil(s.ships / 2)
    const air = s.ships - landers
    const per = s.troops / Math.max(1, s.ships)
    const landCrew = Math.min(s.troops, Math.round(per * landers))
    s.air = air
    s.airCrew = s.troops - landCrew
    const ldir = b.a.ldir.clone().add(vO8.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(0.18)).normalize()
    b.b = { fac: s.by, n: landCrew, sid: s.id, ldir, acc: 0, landed: landers }
    s.land = b.id
    s.chase = undefined
    const f = s.fleetId ? this.fleets.find((x) => x.id === s.fleetId) : undefined
    if (f) {
      f.sortie = undefined
      this.removeFleet(f)
      s.fleetId = undefined
    }
    if (b.view) this.dropBrawlView(b)
    if (s.uid === this.universeId && this.knownRace(s.by)) {
      this.feed('⬇', `${factionName(s.by)} peşinden indi: ${landers} gemi ${landCrew} asker indirdi${air ? `, ${air} gemi havadan tarıyor` : ''}`, 'info')
    }
  }

  /** Uzaktaki sistemlerde iki düşman sefer karşılaşırsa: aynı uzay kuralı (gemi ve mürettebat kaybı, kaçış). */
  private clashTick(dt: number) {
    const live = this.sorties.filter((s) => s.land == null && s.uid !== this.universeId)
    for (let i = 0; i < live.length; i++) {
      for (let j = i + 1; j < live.length; j++) {
        const a = live[i]
        const b = live[j]
        if (a.uid !== b.uid || a.by === b.by || this.pacted(a.by, b.by)) continue
        if (a.pos.distanceTo(b.pos) > 140) continue
        if (a.ships <= 0 || b.ships <= 0) continue
        if ((a.flee && b.chase === a.id) || (b.flee && a.chase === b.id)) continue
        const ka = b.ships * this.tierMul(b.by) * 0.11 * dt
        const kb = a.ships * this.tierMul(a.by) * 0.11 * dt
        this.loseShips(a, ka)
        this.loseShips(b, kb)
        for (const [x, y] of [[a, b], [b, a]] as const) {
          if (x.ships <= 0) continue
          if (!x.flee && x.ships < y.ships && x.ships <= Math.ceil(x.start / 2)) this.startFlee(x, y)
        }
      }
    }
  }
  private loseShips(s: Sortie, k: number) {
    let lost = Math.floor(k)
    if (Math.random() < k - lost) lost++
    lost = Math.min(lost, s.ships)
    if (!lost) return
    const per = s.troops / Math.max(1, s.ships)
    s.ships -= lost
    s.troops = Math.max(0, Math.round(s.troops - per * lost))
    if (s.ships <= 0) this.dropSortie(s)
  }
  /** Kaçış: en yakın kendi üssüne ya da boş bir gezegene; kazanan peşinden gelir. */
  private startFlee(x: Sortie, y: Sortie | null) {
    const defs = UNIVERSES[x.uid].planets.filter((d) => d.landable !== false && !d.heat && (!this.colonies[d.id] || this.colonies[d.id].owner === x.by))
    if (!defs.length) return
    const pt = (d: PlanetDef) => this.planetPt(x.uid, d.id, vO8).distanceTo(x.pos) - (this.colonies[d.id] ? 400 : 0)
    defs.sort((a, b) => pt(a) - pt(b))
    x.flee = defs[0].id
    if (y && y.land == null) {
      y.chase = x.id
      y.flee = undefined
    }
  }

  /* ---------- Kara çatışması ---------- */
  private brawlVisible(b: Brawl) {
    if (b.uid !== this.universeId || this.focusPlanet?.def.id !== b.planetId) return false
    const planet = this.focusPlanet
    if (this.layer === 'foot') return this.footPlanet === planet
    return this.layer === 'ship' && this.pos.distanceTo(planet.pos) - planet.def.radius < 600
  }
  private brawlTick(b: Brawl, dt: number) {
    const c = this.colonies[b.planetId]
    if (b.kind === 'raid' && c && b.uid === this.universeId) {
      // Baskın görünür olunca gerçek çıkarmaya döner (senin üssünse dalga olarak iner).
      const s = this.sortieById(b.a.sid)
      if (s && this.mine(c) && this.standingOn(c.planetId)) {
        s.troops = b.a.n
        s.land = undefined
        this.removeBrawl(b)
        return this.raidVisibleWave(s, c)
      }
      if (s && !this.mine(c) && this.focusPlanet?.def.id === c.planetId && !this.groundWar) {
        s.troops = b.a.n
        s.land = undefined
        const at = b.a.ldir.clone()
        this.removeBrawl(b)
        if (this.startGroundWar(c, s.by, s, at)) return
        s.land = undefined
        this.startBrawl('raid', s, false)
        return
      }
    }
    if (b.kind !== 'raid' && this.brawlVisible(b)) {
      const planet = this.focusPlanet as Planet
      this.brawlView(b, planet, dt)
      this.brawlCheck(b)
      return
    }
    if (b.view) this.dropBrawlView(b)
    this.brawlStep(b, dt)
  }
  /** Soyut adım (görünmezken): aynı kayıp kuralı. */
  private brawlStep(b: Brawl, dt: number) {
    b.t += dt
    const R8 = Game.WAR_RATE * dt
    const A = b.a
    const info = this.defInfo(b.planetId)
    if (!info) return this.removeBrawl(b)
    if (b.kind === 'natives') {
      const nat = this.nativesLeftOf(info)
      const aga = Math.min(nat, this.agaLeftOf(info.def.id))
      A.acc += ((nat - aga) * 0.8 + aga * 3) * R8
      b.accD += A.n * this.tierMul(A.fac) * R8
      while (A.acc >= 1 && A.n > 0) {
        A.acc -= 1
        A.n--
      }
      while (b.accD >= 1 && this.nativesLeftOf(info) > 0) {
        b.accD -= 1
        this.killNativeAbstract(info.def)
      }
    } else if (b.kind === 'raid') {
      const c = this.colonies[b.planetId]
      if (!c || c.owner === A.fac) return this.brawlEnd(b, 'a')
      const tur = c.turrets.filter((t) => t.alive)
      A.acc += this.defenseOf(c) * R8
      b.accD += A.n * this.tierMul(A.fac) * R8
      while (A.acc >= 1 && A.n > 0) {
        A.acc -= 1
        A.n--
      }
      while (b.accD >= 1) {
        b.accD -= 1
        if (c.pop >= 1) c.pop -= 1
        else if (tur.length) {
          b.tHit++
          if (b.tHit >= 2) {
            b.tHit = 0
            const t = tur.pop() as Turret
            t.alive = false
            t.hull = 0
            if (t.root.parent) t.root.visible = false
          }
        } else c.hull -= c.hullMax * 0.2
      }
      if (c.hull <= 0 || (c.pop < 1 && !tur.length && c.hull <= 0)) return this.brawlEnd(b, 'a')
    } else {
      if (!b.b) {
        if (b.t > 30) this.brawlEnd(b, 'a')
        return
      }
      const B = b.b
      const sb = this.sortieById(B.sid)
      const air = (sb?.air ?? 0) * 1.2
      A.acc += (B.n * this.tierMul(B.fac) + air) * R8
      B.acc += A.n * this.tierMul(A.fac) * R8
      while (A.acc >= 1 && A.n > 0) {
        A.acc -= 1
        A.n--
      }
      while (B.acc >= 1 && B.n > 0) {
        B.acc -= 1
        B.n--
      }
    }
    this.brawlCheck(b)
  }
  /** Sonuç denetimi (görünür ya da soyut). */
  private brawlCheck(b: Brawl) {
    if (!this.brawls.includes(b)) return
    const info = this.defInfo(b.planetId)
    if (!info) return this.removeBrawl(b)
    if (b.kind === 'natives') {
      if (this.nativesLeftOf(info) <= 0) return this.brawlEnd(b, 'a')
      if (b.a.n <= 0) return this.brawlEnd(b, 'def')
    } else if (b.kind === 'raid') {
      const c = this.colonies[b.planetId]
      if (!c) return this.brawlEnd(b, 'a')
      if (b.a.n <= 0) return this.brawlEnd(b, 'def')
    } else if (b.b) {
      if (b.a.n <= 0 && b.b.n <= 0) return this.brawlEnd(b, 'def')
      if (b.b.n <= 0) return this.brawlEnd(b, 'a')
      if (b.a.n <= 0) return this.brawlEnd(b, 'b')
    }
  }
  private killNativeAbstract(def: PlanetDef) {
    const left = Math.max(0, this.nativesLeftOf({ def }) - 1)
    this.nativesLeft.set(def.id, left)
    const aga = this.agaLeftOf(def.id)
    const bossDies = aga > 0 && left < aga
    if (bossDies) this.agaLeft.set(def.id, aga - 1)
    const pop = this.pops.get(def.id)
    if (pop) {
      const l = pop.find((x) => x.alive && Boolean(x.boss) === bossDies) ?? pop.find((x) => x.alive)
      if (l) {
        l.alive = false
        l.root.visible = false
      }
    }
    if (left <= 0) this.cleared.add(def.id)
  }
  private removeBrawl(b: Brawl) {
    if (b.view) this.dropBrawlView(b)
    const i = this.brawls.indexOf(b)
    if (i >= 0) this.brawls.splice(i, 1)
  }
  /** Çatışma bitti: kazanan gemilerine biner (karakol kurar, üssü alır ya da yoluna devam eder). */
  private brawlEnd(b: Brawl, win: 'a' | 'b' | 'def') {
    const info = this.defInfo(b.planetId)
    const name = info?.def.name ?? ''
    const sa = this.sortieById(b.a.sid)
    const sb = b.b ? this.sortieById(b.b.sid) : undefined
    const planet = b.uid === this.universeId ? this.planets.find((p) => p.def.id === b.planetId) ?? null : null
    const lift = (side: BrawlSide) => {
      if (!b.view || !planet) return
      for (const r of b.view.roots) {
        if (r.userData.side !== (side === b.a ? 0 : 1)) continue
        this.lifts.push({ root: r, planet, ldir: (r.userData.ldir as Vector3).clone(), t: -1.2 })
        r.userData.lifted = true
      }
    }
    const told = b.uid === this.universeId || this.knownRace(b.a.fac)
    if (b.kind === 'natives') {
      if (win === 'a' && sa) {
        if (told && this.knownRace(b.a.fac)) this.feed('⚑', `${factionName(b.a.fac)} ${name}'daki Garibanları yendi ve karakol kurdu (${b.a.n} asker kaldı)`, 'info')
        this.removeBrawl(b)
        sa.land = undefined
        return this.foundFrom(sa, b.a.n)
      }
      if (told && this.knownRace(b.a.fac)) this.feed('✦', `${name}'daki Garibanlar ${factionName(b.a.fac)} çıkarmasını püskürttü`, 'info')
      this.raceLog(b.a.fac, `${name}'da Garibanlara yenildi`)
      this.removeBrawl(b)
      if (sa) this.dropSortie(sa)
      return
    }
    if (b.kind === 'raid') {
      const c = this.colonies[b.planetId]
      this.removeBrawl(b)
      // Senin üssün: çatışmada düşen taretler yıkılmaz, hasarlı kalır (ekibin onarır); halktan en az biri kalır.
      if (c && this.mine(c)) {
        for (const t of c.turrets) {
          if (t.alive) continue
          t.alive = true
          t.hull = Math.round(TURRET_HULL * 0.3)
          if (t.root.parent) t.root.visible = true
        }
        c.pop = Math.max(1, c.pop)
      }
      if (!sa) return
      sa.land = undefined
      if (win === 'a' && c && c.owner !== b.a.fac) {
        const prev = c.owner
        if (this.mine(c) && c.kind === 'main') {
          // Ana üs düşmez: yağmalanır, saldırganlar ganimetle döner.
          c.hull = Math.max(1, c.hullMax * 0.35)
          this.feed('⚠', `${c.planetName}: ${factionName(b.a.fac)} ana üssünü yağmaladı`, 'bad')
          this.toast(`⚠ ${factionName(b.a.fac)} ana üssünü yağmaladı! Taret ve asker ekle.`)
          sa.troops = b.a.n
          const home = this.nearestOwn(sa.by, sa.uid)
          if (!home) return this.dropSortie(sa)
          sa.kind = 'back'
          sa.target = home.planetId
          sa.targetUid = home.universe
          return
        }
        this.flipOwner(c, this.planetOf(c), b.a.fac)
        this.colonyRoster.delete(c.planetId)
        c.pop = Math.max(1, b.a.n)
        c.ships = sa.ships
        this.finLog?.push({ kind: 'flip', uid: c.universe, a: b.a.fac, b: prev, planet: c.planetName, color: this.planetColorOf(c.universe, c.planetName) })
        if (prev === this.originId) {
          this.feed('⚠', `${c.planetName} düştü: ${factionName(b.a.fac)} aldı (${b.a.n} asker kaldı)`, 'bad')
          this.toast(`⚠ ${c.planetName} kolonini ${factionName(b.a.fac)} ele geçirdi. Geri almak için ekibinle saldır.`)
        } else this.botNotice(c.universe, `${factionName(b.a.fac)}, ${factionName(prev)} elindeki ${c.planetName} karakolunu ele geçirdi (${b.a.n} asker kaldı).`, true, b.a.fac, prev)
        sa.troops = 0
        this.dropSortie(sa)
        return
      }
      if (c && this.mine(c)) {
        this.feed('🛡', `${c.planetName} saldırıyı püskürttü: ${factionName(b.a.fac)} askerlerinin hepsi düştü`, 'good')
        this.toast(`${c.planetName}: taretlerin ve halkın ${factionName(b.a.fac)} baskınını püskürttü.`)
      } else if (c) {
        this.botNotice(c.universe, `${factionName(c.owner)}, ${factionName(b.a.fac)} baskınını ${c.planetName}'da püskürttü.`, true, c.owner, b.a.fac)
        this.raceLog(b.a.fac, `${factionName(c.owner)} elindeki ${c.planetName}'a saldırdı, püskürtüldü`)
        this.raceLog(c.owner, `${c.planetName}'da ${factionName(b.a.fac)} baskınını püskürttü`)
      }
      this.dropSortie(sa)
      return
    }
    // Kovalamaca: kazanan biner ve yoluna devam eder; kaybedenin askerleri ölmüştür, gemileri boş kalır.
    const W = win === 'a' ? b.a : win === 'b' ? b.b : null
    const sw = win === 'a' ? sa : win === 'b' ? sb : undefined
    const sl = win === 'a' ? sb : win === 'b' ? sa : undefined
    if (W && sw) {
      lift(W)
      sw.troops = W.n + (sw.airCrew ?? 0)
      sw.air = 0
      sw.airCrew = 0
      sw.land = undefined
      sw.flee = undefined
      sw.chase = undefined
      if (planet) this.planetPt(b.uid, b.planetId, sw.pos).addScaledVector(vO8.copy(this.worldDir(W.ldir, planet, vO8)), (info?.def.radius ?? 40) + 50)
      else {
        this.planetPt(b.uid, b.planetId, sw.pos)
        sw.pos.y += (info?.def.radius ?? 40) + 50
      }
      sw.hold = 1.6
      if (sw.goT && sw.goU) {
        sw.target = sw.goT
        sw.targetUid = sw.goU
      }
      sw.goT = undefined
      sw.goU = undefined
      if (told && this.knownRace(W.fac)) this.feed('⚑', `${name}: ${factionName(W.fac)} kara çatışmasını kazandı (${W.n} asker kaldı) ve gemilerine bindi`, 'info')
    }
    this.removeBrawl(b)
    if (sl) this.dropSortie(sl)
    if (!W && sa) this.dropSortie(sa)
    if (!W && sb) this.dropSortie(sb)
  }

  /* ---------- Görünür kara çatışması: gemiler iner, askerler çıkar, çatışma gözünün önünde ---------- */
  private brawlView(b: Brawl, planet: Planet, dt: number) {
    const R = planet.def.radius
    const onFoot = this.layer === 'foot'
    if (!b.view) {
      b.view = { roots: [], air: [] }
      for (const [side, k] of [[b.a, 0], [b.b, 1]] as const) {
        if (!side) continue
        for (let i = 0; i < Math.min(3, side.landed); i++) {
          const root = this.raceShipVisual(side.fac).root
          root.scale.setScalar(1.8)
          const ld = this.offsetDir(side.ldir, i * 2.1, 6 + i * 5, R, new Vector3())
          root.userData.ldir = ld
          root.userData.side = k
          this.mapRoot.add(root)
          b.view.roots.push(root)
        }
      }
      const sb = b.b ? this.sortieById(b.b.sid) : undefined
      for (let i = 0; i < Math.min(3, sb?.air ?? 0); i++) {
        const root = this.raceShipVisual((b.b as BrawlSide).fac).root
        root.scale.setScalar(1.6)
        this.mapRoot.add(root)
        b.view.air.push({ root, ang: i * 2.1, fireT: 1.5 + i })
      }
    }
    for (const r of b.view.roots) {
      if (r.userData.lifted) continue
      const d = this.worldDir(r.userData.ldir as Vector3, planet, vO8)
      r.position.copy(planet.pos).addScaledVector(d, R + 1.6)
      vO6.set(1, 0, 0).cross(d)
      if (vO6.lengthSq() < 1e-4) vO6.set(0, 0, 1)
      r.up.copy(d)
      r.lookAt(vO4.copy(r.position).add(vO6))
    }
    // Asker sayısı kadar (en çok 14 aynı anda; düştükçe gemiden yenisi iner).
    for (const [side, k] of [[b.a, 0], [b.b, 1]] as const) {
      if (!side || side.n <= 0) continue
      const live = this.units.filter((u) => u.alive && u.brawl === b.id && u.side === k).length
      const want = Math.min(side.n, Game.VIEW_CAP) - live
      const m = this.tierMul(side.fac)
      const base = this.worldDir(side.ldir, planet, new Vector3())
      for (let i = 0; i < want; i++) {
        const kind: InvaderKind = (live + i) % 4 === 3 ? 'brute' : (live + i) % 3 === 2 ? 'spitter' : 'runner'
        const at = this.offsetDir(base, Math.random() * Math.PI * 2, 2 + Math.random() * 4, R, new Vector3())
        const u = this.makeUnit(kind, side.fac, true, null, planet, at)
        u.hullMax = Math.round(u.hullMax * m)
        u.hull = u.hullMax
        u.brawl = b.id
        u.side = k
        u.raider = b.kind === 'natives'
        this.unitBase.set(u, u.root.scale.x)
        this.unitLdir.set(u, this.toLocal(at, planet, new Vector3()))
        this.surfacePos(at, planet, 1.2, vO2)
        this.sparks.burst(vO2, u.spec.color, 5, 6, 1, at)
      }
    }
    // Havadaki gemiler dönüp tarar: rakip askerlere ateş eder.
    const foesOf = (k: 0 | 1) => this.units.filter((u) => u.alive && u.brawl === b.id && u.side !== k)
    if (b.b) {
      const center = this.worldDir(b.b.ldir, planet, new Vector3())
      for (const a of b.view.air) {
        a.ang += dt * 0.5
        vO6.set(1, 0, 0).cross(center)
        if (vO6.lengthSq() < 1e-4) vO6.set(0, 0, 1)
        vO6.normalize()
        vO3.crossVectors(center, vO6)
        a.root.position.copy(planet.pos).addScaledVector(center, R + 55).addScaledVector(vO6, Math.cos(a.ang) * 30).addScaledVector(vO3, Math.sin(a.ang) * 30)
        a.root.lookAt(planet.pos)
        a.fireT -= dt
        if (a.fireT <= 0) {
          a.fireT = 2.2 + Math.random()
          const list = foesOf(1)
          const t = list[Math.floor(Math.random() * list.length)]
          if (t) {
            this.tracers.fire(a.root.position, t.root.position, WAR[b.b.fac].color, 0.3, 0.25)
            this.botHit(t, 6 * this.tierMul(b.b.fac), planet)
          }
        }
      }
    }
    if (onFoot) {
      // Yerde gerçek boyda.
      for (const u of this.units) if (u.alive && u.brawl === b.id) u.root.scale.setScalar(this.unitBase.get(u) ?? u.root.scale.x)
      return
    }
    this.brawlShipSim(b, planet, dt)
  }
  /** Gemideyken görünen kara çatışması: askerler rakibe (ya da Garibanlara) yürür ve vurur. */
  private brawlShipSim(b: Brawl, planet: Planet, dt: number) {
    const R = planet.def.radius
    const alt = this.pos.distanceTo(planet.pos) - R
    const grow = clamp(1 + alt / 70, 1, 3)
    const mine = this.units.filter((u) => u.alive && u.brawl === b.id)
    for (const u of mine) {
      if (!u.alive) continue
      const ld = this.unitLdir.get(u) ?? this.toLocal(u.dir, planet, new Vector3())
      this.worldDir(ld, planet, u.dir)
      u.phase += dt
      u.cool = Math.max(0, u.cool - dt)
      u.attack = Math.max(0, u.attack - dt)
      let foeU: Unit | null = null
      let foeL: Local | null = null
      let bd = Infinity
      for (const v of mine) {
        if (!v.alive || v.side === u.side) continue
        const d = this.arc(u.dir, v.dir, R)
        if (d < bd) {
          bd = d
          foeU = v
        }
      }
      if (u.raider) {
        for (const l of this.locals) {
          if (!l.alive) continue
          const d = this.arc(u.dir, l.home, R)
          if (d < bd) {
            bd = d
            foeL = l
            foeU = null
          }
        }
      }
      const face = foeU ? foeU.dir : foeL ? foeL.home : null
      let moving = false
      if (face) {
        const reach = u.spec.reach + (foeU ? foeU.spec.radius : 0.8) + u.spec.radius
        if (bd > reach * 0.8) {
          this.slideToward(u.dir, face, u.spec.speed * dt, R)
          moving = true
        }
        if (bd <= reach && u.cool <= 0) {
          u.cool = u.spec.cool
          u.attack = 0.35
          const dmg = u.spec.dmg * this.tierMul(u.faction)
          if (u.spec.reach > 6) this.tracers.fire(vO2.copy(u.root.position).addScaledVector(u.dir, 1.4), vO3.copy(foeU ? foeU.root.position : (foeL as Local).root.position), u.spec.color, 0.14, 0.18)
          if (foeU) this.botHit(foeU, dmg, planet)
          else if (foeL) this.hitLocal(foeL, dmg, planet, u.dir, 'unit', true)
        }
        vO2.copy(face).addScaledVector(u.dir, -u.dir.dot(face))
        if (vO2.lengthSq() > 1e-8) {
          vO2.normalize()
          vO3.crossVectors(u.dir, vO2).normalize()
          u.root.quaternion.setFromRotationMatrix(basis.makeBasis(vO3, u.dir, vO2))
        }
      }
      ld.copy(this.toLocal(u.dir, planet, vO3))
      this.unitLdir.set(u, ld)
      u.root.position.copy(planet.pos).addScaledVector(u.dir, R + 1.05)
      u.root.scale.setScalar((this.unitBase.get(u) ?? 1) * grow)
      if (this.animNow(u)) this.stepRig(u.rig, moving ? u.spec.speed : 0.4, false, u.attack)
    }
  }
  private dropBrawlView(b: Brawl) {
    if (!b.view) return
    for (const r of b.view.roots) {
      if (r.userData.lifted) continue
      r.removeFromParent()
      this.disposeMats(r)
    }
    for (const a of b.view.air) {
      a.root.removeFromParent()
      this.disposeMats(a.root)
    }
    b.view = undefined
    // Askerler sahneden kalkar (ölmez): sayıları çatışmada kalır.
    this.units = this.units.filter((u) => {
      if (u.brawl !== b.id) return true
      this.flash.forget(u.root)
      this.mapRoot.remove(u.root)
      this.disposeMats(u.root)
      return false
    })
  }
  /** Çatışma askeri düştü: tarafının sayısı azalır (görünürken de gerçek). */
  private brawlLoss(u: Unit) {
    const b = this.brawls.find((x) => x.id === u.brawl)
    if (!b) return
    const side = u.side === 1 ? b.b : b.a
    if (side) side.n = Math.max(0, side.n - 1)
  }
  /** Yerli için: yakındaki karakol askeri (Garibanlar kendini savunur). */
  private raiderNear(local: Local, R: number) {
    let best: Unit | null = null
    let bd = 60
    const planet = this.focusPlanet
    const kin = planet ? nativeLook(planet.def).id : ''
    for (const u of this.units) {
      // Garibanlar gezegenlerine inen herkese saldırır: karakol askerleri, peşinden inen mürettebat, düşen yaralılar,
      // ekibin; kendi soylarına (aynı görünüşteki yerliler) dokunmazlar.
      if (!u.alive || !(u.raider || u.chaser || u.fallen || u.squad || u.assault || u.brawl || (u.invader && planet && !this.colonyHere(planet)))) continue
      if (originLook(u.faction).id === kin) continue
      const d = this.arc(u.dir, local.home, R)
      if (d < bd) {
        bd = d
        best = u
      }
    }
    return best ? { u: best, d: bd } : null
  }


  /* ---------- Akıllı savunma ----------
     Bir ırkın üssüne saldırı başlayınca yardım çağrılır. Ana üs (yurt) saldırı altındaysa ırk eldeki her şeyi gönderir:
     aynı ve komşu sistemlerdeki bütün üslerden askerlerin çoğu ve gemiler. Uzak, sonradan alınmış bir koloniye
     saldırıda yalnız yakın üsler, tehdide yetecek kadar ve kendi savunmalarını boşaltmadan (en çok %40) yardım eder.
     Yardım sen oradayken gelirse gemilerin bir kısmı yanına iner, kalanı havadan tarar (peşindeki filo kuralı). */
  private defT = new Map<string, number>()
  /** Irkların kaybettiği üsler (geri alma hedefi): gezegen → { kimden, ne zaman }. */
  lostBy = new Map<string, { fac: OriginId; t: number }>()
  isHomeBase(c: Colony) {
    return Boolean(UNIVERSES[c.universe]?.planets.find((d) => d.id === c.planetId)?.home) && c.universe === homeSystem(c.owner)
  }
  callDefense(c: Colony, threat: number) {
    if (this.mine(c) || this.finLog || c.tutorialPost) return
    const fac = c.owner
    const last = this.defT.get(c.planetId) ?? -1e9
    if (this.properTime - last < 90) return
    this.defT.set(c.planetId, this.properTime)
    const home = this.isHomeBase(c)
    const near = (x: Colony) => x.universe === c.universe || UNIVERSES[x.universe].holes.some((h) => h.kind === 'worm' && h.to === c.universe)
    const helpers = Object.values(this.colonies)
      .filter((x) => x !== c && x.owner === fac && near(x) && !this.standingOn(x.planetId) && this.shipsOf(x) >= 1 && x.pop >= 3 && !x.tutorialPost)
      .sort((a, b) => Number(b.universe === c.universe) - Number(a.universe === c.universe) || b.pop - a.pop)
    // Gereken: tehdit ile mevcut savunma arasındaki fark (ana üste hepsi).
    let need = home ? Infinity : Math.max(0, threat * 1.3 - this.defenseOf(c) / Math.max(1, this.tierMul(fac)))
    if (need <= 0) return
    let sent = 0
    let n = 0
    for (const x of helpers) {
      if (need <= 0) break
      const share = home ? 0.75 : 0.4
      const troops = Math.min(Math.floor(x.pop * share), need === Infinity ? Infinity : Math.ceil(need))
      if (troops < 2) continue
      const s = this.launchSortie(x, 'back', c.planetId, c.universe, troops, Math.max(1, Math.ceil(troops / 3)))
      if (!s) continue
      s.relief = true
      sent += s.troops
      need -= s.troops
      n++
    }
    // Müttefikler (aynı sistemde üsleri varsa) küçük bir yardım yollar.
    if (need > 0) {
      for (const x of Object.values(this.colonies)) {
        if (need <= 0) break
        if (x.owner === fac || this.mine(x) || !this.pacted(fac, x.owner) || x.universe !== c.universe || this.standingOn(x.planetId) || x.pop < 5 || this.shipsOf(x) < 1) continue
        const troops = Math.min(Math.floor(x.pop * 0.25), need === Infinity ? Infinity : Math.ceil(need))
        if (troops < 2) continue
        const s = this.launchSortie(x, 'back', c.planetId, c.universe, troops, Math.max(1, Math.ceil(troops / 3)))
        if (!s) continue
        s.relief = true
        sent += s.troops
        need -= s.troops
        n++
      }
    }
    if (!sent) return
    if (this.knownRace(fac) && (c.universe === this.universeId || home)) {
      this.feed('📯', `${factionName(fac)} ${c.planetName} için yardım çağırdı: ${n} üsten ${sent} asker geliyor${home ? ' (ana üs: tüm gücüyle)' : ''}`, 'bad')
      if (c.universe === this.universeId) this.toast(home ? `⚠ ${factionName(fac)} ana üssüne saldırdın: ırk tüm gücüyle geliyor (${sent} asker)!` : `${factionName(fac)} ${c.planetName}'a takviye gönderdi (${sent} asker).`)
    }
  }
  /** Oyuncunun saldırı gücü (asker cinsinden kabaca): kendisi + yerdeki ekibi. */
  private playerThreat() {
    const squad = this.units.filter((u) => u.alive && u.squad).length + this.squad.length
    return 6 + squad * 1.5
  }

  /* ---------- Kayıt ---------- */
  private warSnapshot() {
    return {
      seq: this.warSeq,
      hist: this.raceHistory,
      extinct: [...this.extinct],
      ally: { rel: [...this.botRel], calls: this.warCalls, contracts: this.contracts, clock: this.allyClock, seq: this.allySeq },
      sorties: this.sorties.map((s) => ({ ...s, pos: this.v3(s.pos), fleetId: undefined })),
      brawls: this.brawls.map((b) => ({ ...b, view: undefined, a: { ...b.a, ldir: this.v3(b.a.ldir) }, b: b.b ? { ...b.b, ldir: this.v3(b.b.ldir) } : null })),
    }
  }
  private warRestore(w: unknown) {
    this.sorties = []
    this.brawls = []
    const g = w as { seq?: number; sorties?: (Omit<Sortie, 'pos'> & { pos: V3 })[]; brawls?: (Omit<Brawl, 'a' | 'b'> & { a: Omit<BrawlSide, 'ldir'> & { ldir: V3 }; b: (Omit<BrawlSide, 'ldir'> & { ldir: V3 }) | null })[] } | undefined
    if (!g) return
    this.warSeq = g.seq ?? 0
    this.raceHistory = (g as { hist?: Partial<Record<OriginId, string[]>> }).hist ?? {}
    this.extinct = new Set((g as { extinct?: OriginId[] }).extinct ?? [])
    const al = (g as { ally?: { rel: [string, number][]; calls: WarCall[]; contracts: Contract[]; clock: number; seq: number } }).ally
    this.botRel = new Map(al?.rel ?? [])
    this.warCalls = al?.calls ?? []
    this.contracts = al?.contracts ?? []
    this.allyClock = al?.clock ?? 0
    this.allySeq = al?.seq ?? 0
    for (const s of g.sorties ?? []) this.sorties.push({ ...s, pos: new Vector3(...s.pos), fleetId: undefined })
    for (const b of g.brawls ?? []) this.brawls.push({ ...b, view: undefined, a: { ...b.a, ldir: new Vector3(...b.a.ldir) }, b: b.b ? { ...b.b, ldir: new Vector3(...b.b.ldir) } : null })
  }

  /** Kışla eğitimi: kuyruktaki asker süresi dolunca nüfusa ve ana karakter sınırına eklenir. */
  private trainTick(c: Colony, dt: number) {
    if ((c.cmdT ?? 0) > 0) {
      c.cmdT = (c.cmdT ?? 0) - dt * (c.posture === 'saldiri' ? 2 : 1)
      if (c.cmdT <= 0) {
        c.cmdT = 0
        c.cmdWaiting = 1
        if (this.mine(c)) this.feed('★', `${c.planetName}: komutan hazır (üsse gelince ekibe al: K)`, 'good')
      }
    }
    if (!c.trainQ) return
    c.trainT = (c.trainT ?? TRAIN_TIME) - dt * (c.posture === 'saldiri' ? 2 : 1)
    if (c.trainT > 0) return
    c.trainQ--
    c.trainT = TRAIN_TIME
    // İlk eğitilenler ana karakter (kışla sınırı kadar), sonrakiler asker.
    const hero = (c.trained ?? 0) < trainCap(c.level)
    if (hero) c.trained = (c.trained ?? 0) + 1
    c.pop = Math.min(this.capOf(c), c.pop + 1)
    if (this.mine(c)) {
      this.feed('⚔', `${c.planetName}: kışladan bir ${hero ? 'kahraman' : 'asker'} çıktı (nüfus ${Math.floor(c.pop)}/${this.capOf(c)})`, 'good')
      // Üstündeysen asker hemen kışlanın yanında belirir.
      const planet = this.footPlanet
      if (planet && this.standingOn(c.planetId)) {
        const kinds = this.units.filter((u) => u.alive && !u.squad && u.colonyId === c.planetId && isHero(u.kind)).length
        this.spawnSettler(c, planet, hero ? heroKind(kinds) : 'settler')
        this.audio.collect()
      }
      if (this.orderOpen) this.renderOrders()
    }
  }

  /** Komutan yetiştir (kışla sv3+, koloni başına bir). */
  trainCommander(c: Colony) {
    if (!this.mine(c)) return false
    if (c.level < 3) {
      this.toast('Komutan için üs seviye 3 gerekir.')
      return false
    }
    const has = (c.cmdT ?? 0) > 0 || (c.cmdWaiting ?? 0) > 0 || this.units.some((u) => u.alive && u.kind === 'commander' && u.colonyId === c.planetId) || this.squad.some((m) => m.kind === 'commander')
    if (has) {
      this.toast('Bu koloninin zaten bir komutanı var (ya da yetişiyor).')
      return false
    }
    if (!this.canPay(COMMANDER_COST)) {
      this.toast(`Komutan: ${this.costText(COMMANDER_COST)}.`)
      return false
    }
    this.energy -= COMMANDER_COST.energy
    this.ore -= COMMANDER_COST.ore
    this.crystal -= COMMANDER_COST.crystal
    c.cmdT = COMMANDER_TIME
    this.audio.ui()
    this.toast(`${c.planetName} kışlası komutan yetiştiriyor (${COMMANDER_TIME} sn). Komutan ekibe katılınca herkes %25 sert vurur.`)
    return true
  }

  /** Kışlada asker eğit (sv2+): enerji + maden, kısa süre. */
  trainSoldier(c: Colony) {
    if (!this.mine(c)) return false
    if (c.level < 2) {
      this.toast('Kışla seviye 2 üste açılır. Üssü yükselt (B).')
      return false
    }
    // Sınır nüfus: kuyruk + mevcut nüfus tavanı geçemez (üssü yükselt ya da ekibe asker al).
    const cap = this.capOf(c)
    if (Math.floor(c.pop) + (c.trainQ ?? 0) >= cap) {
      this.toast(`Nüfus dolu (${Math.floor(c.pop)}/${cap}). Üssü yükselt (B) ya da askerleri ekibine al (K); sonra yeniden eğit.`)
      return false
    }
    if (!this.canPay(TRAIN_COST)) {
      this.toast(`Asker eğitimi: ${this.costText(TRAIN_COST)}.`)
      return false
    }
    this.energy -= TRAIN_COST.energy
    this.ore -= TRAIN_COST.ore
    c.trainQ = (c.trainQ ?? 0) + 1
    if (!c.trainT || c.trainT <= 0) c.trainT = TRAIN_TIME
    this.audio.ui()
    this.toast(`${c.planetName} kışlası: asker eğitiliyor (${Math.ceil(c.trainT / (c.posture === 'saldiri' ? 2 : 1))} sn).`)
    this.questEvent('train')
    return true
  }

  setPosture(c: Colony, p: Posture) {
    if (!this.mine(c)) return
    c.posture = p
    c.order = postureOrder(p)
    const info = POSTURES.find((x) => x.id === p)
    this.toast(`${c.planetName}: ${info?.name}. ${info?.blurb ?? ''}`)
    this.audio.ui()
    this.questEvent('order')
    // Yüklü üste işçi/asker dengesi yeniden kurulur: fazla işçiler askere döner (ve tersi) bir sonraki doğumda.
    if (this.standingOn(c.planetId)) {
      const plan = this.colonyPlan(c)
      const ws = this.units.filter((u) => u.alive && !u.squad && u.colonyId === c.planetId && u.kind === 'worker')
      for (const w of ws.slice(plan.workers)) this.retype(w, 'settler')
      const ss = this.units.filter((u) => u.alive && !u.squad && u.colonyId === c.planetId && u.kind === 'settler')
      for (const x of ss.slice(0, Math.max(0, plan.workers - ws.length))) this.retype(x, 'worker')
    }
    this.renderOrders()
  }

  /** Birimin işini değiştir (işçi ↔ asker): aynı yerde yeni gövde. */
  private retype(u: Unit, kind: SettlerKind) {
    const c = this.colonies[u.colonyId]
    const planet = this.footPlanet
    if (!c || !planet) return
    u.alive = false
    this.flash.forget(u.root)
    this.mapRoot.remove(u.root)
    this.disposeMats(u.root)
    this.makeUnit(kind, c.owner, false, c, planet, u.dir.clone())
  }

  private accrueIncome(dt: number) {
    this.workerHaul.t += dt
    if (this.workerHaul.t > 20) {
      this.workerHaul.t = 0
      const h = this.workerHaul
      if (h.ore + h.crystal > 0) this.feed('⛏', `İşçiler taşıdı: +${h.ore} maden${h.crystal ? ` · +${h.crystal} kristal` : ''}`, 'good')
      h.ore = 0
      h.crystal = 0
    }
    let rate = 0
    for (const c of Object.values(this.colonies)) {
      // Nüfus, gezegen yüklü olmasa da seviyeye göre büyür.
      // Sınırın üstündeki nüfus (gelen asker, sığınan mürettebat) silinmez; yalnız büyüme sınırda durur.
      if (c.pop < (c.tutorialPost ? 5 : this.capOf(c))) c.pop = Math.min(c.tutorialPost ? 5 : this.capOf(c), c.pop + popGrowth(c.level) * dt)
      this.trainTick(c, dt)
      if (!this.mine(c)) continue
      if (c.kind === 'main') rate += 0.08 + 0.05 * c.level
      else if (c.founded) rate += 0.14 + 0.02 * c.turrets.length
    }
    // Koloniler gezegenlerinin kaynağını üretir (dakikada bir, seviyeyle artar).
    this.resAcc += dt
    if (this.resAcc >= 60) {
      this.resAcc = 0
      let ore = 0
      let cry = 0
      for (const c of Object.values(this.colonies)) {
        if (!c || !this.mine(c) || !c.founded) continue
        const def = UNIVERSES[c.universe]?.planets.find((p) => p.id === c.planetId)
        if (!def) continue
        const y = planetYield(planetLook(def, c.universe))
        ore += y.ore * c.level
        cry += y.crystal * Math.ceil(c.level / 2)
        // Uzaktaki koloninin işçileri de çalışır (yanındaysan işçiler yatakları gerçekten taşır).
        if (!this.standingOn(c.planetId)) {
          const w = this.colonyPlan(c).workers
          ore += Math.round(w * WORKER_RATE.ore)
          cry += Math.round(w * WORKER_RATE.crystal)
        }
      }
      if (ore + cry > 0) {
        this.ore += ore
        this.crystal += cry
        this.feed('⛏', `Kolonilerin üretti: +${ore} maden${cry ? ` · +${cry} kristal` : ''}`, 'good')
      }
    }
    // Eşzamanlı dünya: her ırk kendi saatinde.
    this.botClocks(dt)
    if (rate <= 0) return
    this.incomeAcc += rate * dt
    if (this.incomeAcc >= 1) {
      const whole = Math.floor(this.incomeAcc)
      this.incomeAcc -= whole
      this.energy += whole
    }
  }

  private expose() {
    const game = this
    const api = {
      get mode() {
        return game.mode
      },
      get forceAim() {
        return game.forceAim
      },
      set forceAim(v: boolean) {
        game.forceAim = v
      },
      get autoFire() {
        return game.autoFire
      },
      set autoFire(v: boolean) {
        game.autoFire = v
      },
      snap: () => ({
        mode: game.mode,
        fading: game.fading,
        pos: [game.pos.x, game.pos.y, game.pos.z],
        speed: game.vel.length(),
        vis: game.vis,
        hull: game.hull,
        shield: game.shield,
        energy: game.energy,
        score: game.score,
        best: game.best,
        fleets: game.fleets.length,
        enemies: game.enemies.length,
        alive: game.enemies.filter((e) => e.alive).length,
        fragments: game.frags.filter((f) => f.alive).length,
        tf: game.tf,
        cam: game.camMode,
        fps: game.fps,
        fights: game.fights,
        kills: game.kills,
        introT: game.introT,
        intro: game.dom.introText.textContent,
        upgrades: { ...game.up },
        easy: game.save.settings.easy,
        origin: game.originId,
        universe: game.universeId,
        stunned: game.enemies.filter((e) => e.alive && e.stun > 0).length,
        well: game.wellLife,
        enemyWells: game.enemyWells.filter((well) => well.alive).length,
        attacks: game.enemies.map((enemy) => enemy.attack),
        humans: game.enemies.filter((e) => e.human).length,
        layer: game.layer,
        footId: game.footPlanet?.def.id ?? null,
        homeId: game.homePlanetId(),
        shipReady: game.shipReady(),
        weapon: game.weapon,
        owned: [...game.owned],
        home: homeSystem(game.originId),
        atHome: game.universeId === homeSystem(game.originId),
        heat: game.heat,
        regen: game.regenRate(),
        threat: game.threatMul(),
        net: document.getElementById('netmap')?.textContent ?? '',
        ys: game.planets.map((p) => Math.round(p.pos.y)),
        power: game.powerT,
        footAlt: game.footAlt,
        planets: game.planets.map((p) => ({ id: p.def.id, kind: p.def.kind, name: p.def.name, landable: p.def.landable !== false && !p.def.heat })),
        worms: game.holes.filter((h) => h.kind === 'worm').map((h) => h.to),
        pois: game.pois.length,
        giants: game.enemies.filter((e) => e.alive && e.giant).length,
        giantHull: Math.max(0, ...game.enemies.filter((e) => e.giant).map((e) => e.hullMax)),
        normalHull: Math.max(0, ...game.enemies.filter((e) => !e.giant).map((e) => e.hullMax), 0),
        bars: game.enemies.filter((e) => e.giant && e.bar).length,
        gates: game.enemyGates.filter((g) => g.alive).length,
        colonies: Object.values(game.colonies).map((c) => ({
          id: c.planetId,
          kind: c.kind,
          level: c.level,
          hull: c.hull,
          hullMax: c.hullMax,
          wave: c.wave,
          state: c.state,
          founded: c.founded,
          turrets: c.turrets.length,
          countdown: c.countdown,
        })),
        invaders: game.units.filter((i) => i.alive && i.invader).length,
        settlers: game.units.filter((i) => i.alive && !i.invader).length,
        pops: Object.values(game.colonies).map((c) => ({ id: c.planetId, owner: c.owner, level: c.level, pop: c.pop, cap: this.capOf(c) })),
        walkerLook: game.walkerLook,
        locals: game.locals.filter((l) => l.alive).length,
        queued: Object.values(game.colonies).reduce((n, c) => n + c.queue.length, 0),
        bestWave: game.save.bestWave,
        skirmish: game.skirmish,
        enemyHulls: game.enemies.map((e) => (e.alive ? Math.round(e.hull + e.shield) : -1)),
        enemiesAlive: game.enemies.filter((e) => e.alive).length,
        smallEnemies: game.enemies.filter((e) => e.alive && e.small).length,
        loot: game.loot.filter((l) => l.alive).length,
        smallFleets: game.fleets.filter((f) => f.small).length,
        fleetCount: game.fleets.length,
        homeColony: (() => {
          const c = game.homeColony()
          return c ? { id: c.planetId, universe: c.universe, level: c.level, store: c.store ?? 0, kind: c.kind, pop: c.pop } : null
        })(),
        startPlanet: game.planets.find((p) => p.def.home)?.def.id ?? null,
        distHome: (() => {
          const p = game.planets.find((x) => x.def.home)
          return p ? p.pos.distanceTo(game.pos) - p.def.radius : -1
        })(),
        properTime: game.properTime,
      }),
      worldColonies: () =>
        Object.values(game.colonies).map((c) => ({
          id: c.planetId,
          owner: c.owner,
          universe: c.universe,
          level: c.level,
          hull: c.hull,
          hullMax: c.hullMax,
          kind: c.kind,
          mine: game.mine(c),
          home: Boolean(UNIVERSES[c.universe].planets.find((d) => d.id === c.planetId)?.home),
          tutorial: Boolean(c.tutorialPost),
          pop: c.pop,
        })),
      homeOf: (id: OriginId) => homeSystem(id),
      origins: () => ORIGINS.map((o) => o.id),
      botTick: (n = 1, adv = 40) => {
        for (let i = 0; i < n; i++) {
          game.botEvent()
          // Seferler gerçek: hamleler arasında yol ve çatışma süresi geçer.
          for (let k = 0; k < adv * 4; k++) game.updateWar(0.25, 0.25)
        }
        return Object.values(game.colonies).filter((c) => !game.mine(c)).length
      },
      warAdvance: (sec: number, step = 0.25) => {
        for (let k = 0; k < sec / step; k++) game.updateWar(step, step)
        return game.sorties.length
      },
      warInfo: () => ({
        sorties: game.sorties.map((x) => ({ id: x.id, by: x.by, kind: x.kind, uid: x.uid, target: x.target, targetUid: x.targetUid, ships: x.ships, troops: x.troops, land: x.land ?? null, flee: x.flee ?? null, chase: x.chase ?? null, fleet: x.fleetId ?? null, air: x.air ?? 0, airCrew: x.airCrew ?? 0 })),
        brawls: game.brawls.map((b) => ({ id: b.id, kind: b.kind, planet: b.planetId, uid: b.uid, a: { fac: b.a.fac, n: b.a.n }, b: b.b ? { fac: b.b.fac, n: b.b.n, sid: b.b.sid } : null, view: Boolean(b.view) })),
        gw: game.groundWar ? { planet: game.groundWar.planetId, by: game.groundWar.by, n: game.groundWar.n, reserve: game.groundWar.reserve, landed: game.groundWar.landed, sid: game.groundWar.sid ?? null } : null,
      }),
      colonyOf: (id: string) => {
        const c = game.colonies[id]
        return c ? { owner: c.owner, pop: Math.floor(c.pop), ships: game.shipsOf(c), level: c.level, turrets: c.turrets.filter((t) => t.alive).length, hull: c.hull, universe: c.universe, def: game.defenseOf(c) } : null
      },
      setColony: (id: string, v: { pop?: number; ships?: number; owner?: string }) => {
        const c = game.colonies[id]
        if (!c) return false
        if (v.owner) game.transferColony(c, v.owner as OriginId)
        if (v.pop != null) c.pop = v.pop
        if (v.ships != null) c.ships = v.ships
        return true
      },
      killSortie: (id: number) => {
        const x = game.sorties.find((q) => q.id === id)
        if (x) x.ships = 0
        return Boolean(x)
      },
      natives: (id: string) => {
        const info = game.defInfoPub(id)
        return info ? { left: game.nativesLeftOf(info), aga: game.agaLeftOf(id), cleared: game.cleared.has(id) } : null
      },
      planetsOf: (uid: string) => UNIVERSES[uid as UniId].planets.map((d) => ({ id: d.id, name: d.name, landable: d.landable !== false && !d.heat, home: Boolean(d.home), colony: game.colonies[d.id]?.owner ?? null })),
      launch: (fromId: string, kind: 'found' | 'raid' | 'back', target: string, troops: number, ships: number) => {
        const c = game.colonies[fromId]
        const info = game.defInfoPub(target)
        if (!c || !info) return null
        return game.launchSortie(c, kind, target, info.uid, troops, ships)?.id ?? null
      },
      sortiePos: (id: number) => {
        const x = game.sorties.find((q) => q.id === id)
        return x ? [x.pos.x, x.pos.y, x.pos.z] : null
      },
      fleetsInfo: () => game.fleets.map((f) => ({ id: f.id, fac: f.faction ?? null, count: f.count, crew: f.crew ?? null, sortie: f.sortie ?? null, state: f.state, d: Math.round(f.pos.distanceTo(game.pos)) })),
      spawnSortie: (o: { by: string; uid: string; at: number[]; ships: number; troops: number; target: string; kind?: 'found' | 'raid' | 'back' }) => {
        const info = game.defInfoPub(o.target)
        const s: Sortie = { id: ++game.warSeq, by: o.by as OriginId, kind: o.kind ?? 'found', from: '', target: o.target, targetUid: info?.uid ?? (o.uid as UniId), uid: o.uid as UniId, pos: new Vector3(o.at[0], o.at[1], o.at[2]), ships: o.ships, troops: o.troops, start: o.ships }
        game.sorties.push(s)
        return s.id
      },
      onlyTurret: (kind: string) => {
        for (const c of Object.values(game.colonies)) if (c && game.mine(c)) for (const t of c.turrets) if ((t.kind ?? 'kara') !== kind) t.alive = false
        return true
      },
      enemyHp: () => ({ n: game.enemies.filter((e) => e.alive).length, hp: Math.round(game.enemies.reduce((a, e) => a + (e.alive ? Math.max(0, e.hull) + Math.max(0, e.shield) : 0), 0)) }),
      fleetNearMe: (fac: string, n: number, off = 30) => {
        // Gezegenden dışarı doğru (gezegenin içine düşmesin).
        const pl = game.focusPlanet
        const out = pl ? game.pos.clone().sub(pl.pos).normalize() : new Vector3(1, 0, 0)
        const at = game.pos.clone().addScaledVector(out, off)
        const f = game.spawnFleet(n, 1, at, 'patrol')
        f.faction = fac as OriginId
        f.talked = true
        f.crew = n * 3
        f.funded = true
        f.center.copy(at)
        return f.id
      },
      raceFleet: (fac: string, n: number, at: number[], crew?: number) => {
        const f = game.spawnFleet(n, 1, new Vector3(at[0], at[1], at[2]), 'patrol')
        f.faction = fac as OriginId
        f.talked = true
        f.crew = crew ?? n * 3
        f.funded = true
        f.center.set(at[0], at[1], at[2])
        return f.id
      },
      setRelTo: (fac: string, v: number) => {
        game.relOf(fac as OriginId).rel = v
        game.relOf(fac as OriginId).known = true
      },
      pactedPub: (a: string, b: string) => game.pacted(a as OriginId, b as OriginId),
      nativeLookId: (id: string) => {
        const info = game.defInfoPub(id)
        return info ? nativeLook(info.def).id : null
      },
      skillInfo: () => ({ id: skillOf(game.originId).id, cd: game.skillCd }),
      useSkillNow: () => {
        const planet = game.footPlanet
        if (!planet) return false
        game.skillCd = 0
        game.useSkillPub(planet)
        return true
      },
      layoutOnly: (u: string) => game.layoutUniverse(u as UniId),
      callDefense: (id: string, threat: number) => {
        const c = game.colonies[id]
        if (!c) return null
        game.defTReset()
        const before = game.sorties.length
        game.callDefense(c, threat)
        return game.sorties.slice(before).map((x) => ({ from: x.from, troops: x.troops, relief: Boolean(x.relief) }))
      },
      isHomeBase: (id: string) => (game.colonies[id] ? game.isHomeBase(game.colonies[id]) : null),
      strafeInfo: () => (game.strafe ? { n: game.strafe.ships.length, owner: game.strafe.owner, crew: game.strafe.crew ?? 0 } : null),
      stepAA: (n: number, dt = 1 / 30) => {
        for (let i = 0; i < n; i++) game.updateOwnAAPub(dt)
        return game.strafe ? game.strafe.ships.length : 0
      },
      forceTurret: (kind: string) => {
        const planet = game.footPlanet
        const c = planet ? game.colonyHere(planet) : null
        if (!planet || !c) return null
        const core = game.worldDir(c.dir, planet, new Vector3())
        const at = game.offsetDir(core, Math.random() * Math.PI * 2, 12, planet.def.radius, new Vector3())
        game.addTurret(c, planet, game.toLocal(at, planet, new Vector3()), kind as TurretKind)
        return c.turrets.map((t) => t.kind ?? 'kara')
      },
      aaDebug: () => {
        const planet = game.footPlanet
        const c = planet ? game.colonyHere(planet) : null
        if (!planet || !c) return null
        return {
          uni: c.universe === game.universeId,
          mine: game.mine(c),
          strafe: game.strafe ? { same: game.strafe.planet === game.planetOfPub(c), hostile: game.hostileToPlayer(game.strafe.owner), d: game.strafe.ships.map((sh) => Math.round(sh.root.position.distanceTo(planet.pos) - planet.def.radius)), aa: game.strafe.ships.map((sh) => sh.root.userData.aa ?? 0) } : null,
          turrets: c.turrets.map((t) => ({ k: t.kind, alive: t.alive, cool: Math.round(t.cool * 10) / 10 })),
        }
      },
      rivalInfo: () => ({
        rival: game.rival,
        hostile: ORIGINS.map((o) => o.id).filter((id) => id !== game.originId && game.hostileToPlayerPub(id)),
        post: Object.values(game.colonies).filter((c) => c.tutorialPost).map((c) => ({ id: c.planetId, owner: c.owner, uni: c.universe, pop: Math.floor(c.pop), turrets: c.turrets.map((t) => t.kind ?? 'kara') })),
      }),
      questTargetId: () => game.questTargetColonyPub()?.planetId ?? null,
      botWarNow: (a: string, b: string) => {
        game.warDeclared(a as OriginId, b as OriginId, 'test')
        return game.atWarBots(a as OriginId, b as OriginId)
      },
      campaignOf: (f: string) => {
        const c = game.warCampaign(f as OriginId)
        return c ? { foe: c.foe, target: c.target.planetId, home: game.isHomeBase(c.target), finish: c.finish } : null
      },
      assaultInfo: () => ({ n: game.units.filter((u) => u.alive && u.assault).length, defs: game.units.filter((u) => u.alive && !u.invader && !u.squad && !u.assault).length, shipGround: game.shipGround, layer: game.layer }),
      perfInfo: () => {
        let n = 0
        game.scene.traverse(() => n++)
        return { objs: n, units: game.units.length, alive: game.units.filter((u) => u.alive).length, fleets: game.fleets.length, enemies: game.enemies.length, shots: game.shots?.length ?? -1, brawls: game.brawls.length, heap: Math.round(((performance as unknown as { memory?: { usedJSHeapSize: number } }).memory?.usedJSHeapSize ?? 0) / 1e6) }
      },
      // ---------- Geliştirici modu (devmode.ts) ----------
      devRaces: () =>
        ORIGINS.filter((o) => o.id !== game.originId).map((o) => {
          const r = game.relOf(o.id)
          return {
            id: o.id,
            name: factionName(o.id),
            rel: Math.round(r.rel),
            stance: stance(r),
            ally: r.ally,
            trade: r.trade,
            known: r.known,
            extinct: game.extinct.has(o.id),
            bases: Object.values(game.colonies).filter((c) => c.owner === o.id).length,
            power: Math.round(game.partyPower(o.id)),
            free: game.freeTroops(o.id),
            kind: CHARACTER[o.id].kind,
          }
        }),
      devMe: () => ({ id: game.originId, power: Math.round(game.partyPower(game.originId)), free: game.freeTroops(game.originId), uni: game.universeId, layer: game.layer, squad: game.squad.length + game.units.filter((u) => u.alive && u.squad).length }),
      devUniverses: () => Object.values(UNIVERSES).map((u) => ({ id: u.id, name: u.name, planets: u.planets.filter((d) => d.landable !== false && !d.heat).map((d) => ({ id: d.id, name: d.name, owner: game.colonies[d.id]?.owner ?? null })) })),
      devRevealAll: () => {
        for (const o of ORIGINS) {
          if (o.id === game.originId) continue
          game.relOf(o.id).known = true
          game.raceSeen.add(o.id)
        }
        return true
      },
      /** Portal: bedava parça, her yerde geliştirme ekranı. */
      devFreeShop: (on: boolean) => {
        game.devFree = on
        return on
      },
      devOpenUpgrade: () => {
        game.devFree = true
        if (game.mode === 'pause') game.resume()
        if (game.mode !== 'map') return false
        game.openUpgrades()
        return (game.mode as string) === 'upgrade'
      },
      /** Bütün yuvaları 5. kademeye çıkar (pick 0: her kademede ilk seçenek, 1: ikinci). */
      devMaxShip: (pick: number) => {
        const was = game.devFree
        game.devFree = true
        for (const sl of SLOTS) {
          while (game.up[sl.id] < 5) {
            const opts = nextOptions(game.originId, sl.id, game.up[sl.id])
            const part = opts[Math.min(pick, opts.length - 1)]
            if (!part || !game.buy(sl.id, part.id)) break
          }
        }
        game.devFree = was
        game.hull = game.hullMax
        game.shield = game.shieldMax
        return { ...game.up }
      },
      devResetShip: () => {
        for (const sl of SLOTS) game.up[sl.id] = 1
        game.parts = []
        game.applyUpgradeStats()
        game.hull = game.hullMax
        game.shield = game.shieldMax
        game.refreshShipLook()
        if (game.mode === 'upgrade') game.renderUpgrades()
        return { ...game.up }
      },
      devAllWeapons: () => {
        game.owned = WEAPONS.map((w) => w.id)
        game.refreshHud()
        return game.owned.length
      },
      /** Herkesle aynı duruma geç: barış, ticaret, müttefik ya da savaş. */
      devAllStance: (kind: string) => {
        for (const o of ORIGINS) {
          if (o.id === game.originId || game.extinct.has(o.id)) continue
          if (kind === 'savaş') api.devWar(o.id)
          else if (kind === 'müttefik') api.devAlly(o.id)
          else if (kind === 'ticaret') api.devTrade(o.id)
          else {
            const r = game.relOf(o.id)
            r.ally = false
            r.trade = false
            api.devRel(o.id, 15)
          }
        }
        return kind
      },
      devRel: (f: string, v: number) => {
        const r = game.relOf(f as OriginId)
        r.known = true
        r.rel = clamp(v, -100, 100)
        if (r.rel < 25) r.trade = false
        if (r.rel < 55) r.ally = false
        if (r.rel >= 25 && v >= 25) r.trade = r.trade || false
        game.dlog(`[geliştirici] ${factionName(f as OriginId)} ilişkisi ${Math.round(r.rel)}`)
        return r.rel
      },
      devTrade: (f: string) => {
        const r = game.relOf(f as OriginId)
        r.known = true
        r.rel = Math.max(r.rel, 30)
        r.trade = true
        game.dlog(`[geliştirici] ${factionName(f as OriginId)} ile ticaret`)
      },
      devAlly: (f: string) => {
        const r = game.relOf(f as OriginId)
        r.known = true
        r.rel = Math.max(r.rel, 70)
        r.trade = true
        r.ally = true
        r.trust = Math.max(r.trust, 60)
        game.dlog(`[geliştirici] ${factionName(f as OriginId)} müttefikin oldu`)
      },
      devWar: (f: string) => {
        game.declareWarOn(game.originId, f as OriginId, 'geliştirici')
        game.callAllies(f as OriginId, game.originId, 'geliştirici', true)
        game.dlog(`[geliştirici] ${factionName(f as OriginId)} ile savaş`)
      },
      devCallMe: (f: string, foe?: string) => {
        const me = game.originId
        const r = game.relOf(f as OriginId)
        if (!r.ally) {
          r.known = true
          r.rel = Math.max(r.rel, 70)
          r.trade = true
          r.ally = true
        }
        const enemy = (foe ?? ORIGINS.map((o) => o.id).find((x) => x !== me && x !== f && !game.extinct.has(x) && !game.alliedWith(x, f as OriginId) && !game.relOf(x).ally)) as OriginId | undefined
        if (!enemy) return 0
        game.declareWarOn(enemy, f as OriginId, 'geliştirici')
        return game.callAllies(f as OriginId, enemy, 'geliştirici', true)
      },
      devAskMe: (f: string, troops = 10, need = 3) => {
        const me = game.originId
        const r = game.relOf(f as OriginId)
        if (!r.ally) {
          r.known = true
          r.rel = Math.max(r.rel, 70)
          r.trade = true
          r.ally = true
        }
        let foe = game.mainFoe(f as OriginId)
        if (!foe) {
          foe = ORIGINS.map((o) => o.id).find((x) => x !== me && x !== f && !game.extinct.has(x) && !game.alliedWith(x, f as OriginId)) ?? null
          if (foe) game.declareWarOn(foe, f as OriginId, 'geliştirici')
        }
        return game.requestLoan(f as OriginId, me, troops, need, foe)?.id ?? null
      },
      devRacePop: (f: string, n: number) => {
        for (const c of Object.values(game.colonies)) if (c.owner === f && !c.tutorialPost) c.pop = Math.max(1, c.pop + n)
        return game.freeTroops(f as OriginId)
      },
      devMyPop: (n: number) => {
        const mine = Object.values(game.colonies).filter((c) => game.mine(c))
        const here = mine.find((c) => game.standingOn(c.planetId)) ?? mine.find((c) => game.isHomeBase(c)) ?? mine[0]
        if (!here) return 0
        here.pop = Math.max(1, here.pop + n)
        return here.pop
      },
      devSquad: (n: number) => {
        if (game.layer === 'foot' && game.footPlanet) {
          const w = game.pos.clone().sub(game.footPlanet.pos).normalize()
          for (let i = 0; i < n; i++) {
            const dir = game.offsetDir(w, Math.random() * Math.PI * 2, 2 + Math.random() * 3, game.footPlanet.def.radius, new Vector3())
            const u = game.makeUnit('settler', game.originId, false, null, game.footPlanet, dir)
            u.squad = true
          }
        } else for (let i = 0; i < n; i++) game.squad.push({ kind: 'settler', hull: 28, hullMax: 28 })
        return game.squad.length + game.units.filter((u) => u.alive && u.squad).length
      },
      devBotPact: (a: string, b: string, on: boolean) => {
        const k = a < b ? `${a}|${b}` : `${b}|${a}`
        if (on) {
          game.botPacts.add(k)
          game.botWars.delete(k)
          game.botRel.set(k, 65)
        } else game.shiftRel(a as OriginId, b as OriginId, -80, 'geliştirici')
      },
      devBotWar: (a: string, b: string) => game.declareWarOn(a as OriginId, b as OriginId, 'geliştirici'),
      devBotLoan: (borrower: string, lender: string, troops = 10, need = 3) => {
        const k = borrower < lender ? `${borrower}|${lender}` : `${lender}|${borrower}`
        if (!game.botPacts.has(k)) {
          game.botPacts.add(k)
          game.botWars.delete(k)
          game.botRel.set(k, 65)
        }
        return game.requestLoan(borrower as OriginId, lender as OriginId, troops, need)?.id ?? null
      },
      devJournal: () => [...game.diploJournal],
      devResume: () => {
        if (game.mode === 'pause') game.resume()
      },
      /** Paneli açarken fare kilidini bırak ama oyunu duraklatma. */
      devUnlock: () => {
        game.suppressPause = true
        game.input.exitLock()
        window.setTimeout(() => (game.suppressPause = false), 50)
      },
      stanceGuide: (f: string, full = false) => game.stanceGuide(f as OriginId, full),
      askRes: (f: string, roll?: number) => game.askResources(f as OriginId, roll),
      resCdClear: () => game.resCd.clear(),
      killEnemies: (n: number) => {
        let k = 0
        for (const e of game.enemies) if (e.alive && k < n) {
          game.hurtEnemy(e, 1e6)
          k++
        }
        return game.enemies.filter((e) => e.alive).length
      },
      hurtAllEnemies: (frac: number) => {
        for (const e of game.enemies) if (e.alive) {
          e.shield = 0
          e.hull = Math.max(1, e.hullMax * frac)
        }
      },
      fleeInfo: () => ({ routed: game.routed, total: game.enemies.length, alive: game.enemies.filter((e) => e.alive).length, fleeing: game.enemies.filter((e) => e.alive && e.fleeing).length, escaped: game.enemies.filter((e) => e.escaped).length, near: Math.round(Math.min(1e4, ...game.enemies.filter((e) => e.alive).map((e) => e.pos.distanceTo(game.pos)))), skirmish: game.skirmish, mode: game.mode }),
      /** Nişan sınaması: ilk canlı düşmana göre `deg` derece sapık bakışla atış nereye gider (sapma derecesi). */
      aimProbe: (deg: number, easy: boolean) => {
        const e = game.enemies.find((x) => x.alive)
        if (!e) return null
        const was = game.save.settings.easy
        game.save.settings.easy = easy
        game.lockOn = false
        game.pickedTarget = null
        const to = new Vector3().subVectors(e.pos, game.pos).normalize()
        const side = new Vector3().crossVectors(to, new Vector3(0, 1, 0)).normalize()
        const fwd = to.clone().applyAxisAngle(side, (deg * Math.PI) / 180)
        const out = game.shotAssist(fwd.clone())
        game.save.settings.easy = was
        const shot = out ? out.clone() : fwd
        return { assisted: Boolean(out), offDeg: Math.round((shot.angleTo(fwd) * 180) / Math.PI * 10) / 10 }
      },
      /** Kilitliyken (F) bakış `deg` derece saparsa atış hedefin önüne gider mi. */
      lockAimProbe: (deg: number, weapon: string) => {
        const e = game.enemies.find((x) => x.alive)
        if (!e) return null
        const was = game.save.settings.easy
        const w = game.weapon
        game.save.settings.easy = false
        game.weapon = weapon as WeaponId
        game.pickedTarget = e
        game.lockOn = true
        // Öne alma ölçümü bozmasın: hedef ve sen durağan.
        const ev = e.vel.clone()
        const mv = game.vel.clone()
        e.vel.set(0, 0, 0)
        game.vel.set(0, 0, 0)
        const to = new Vector3().subVectors(e.pos, game.pos).normalize()
        const side = new Vector3().crossVectors(to, new Vector3(0, 1, 0)).normalize()
        const fwd = to.clone().applyAxisAngle(side, (deg * Math.PI) / 180)
        const out = game.shotAssist(fwd.clone())
        e.vel.copy(ev)
        game.vel.copy(mv)
        game.save.settings.easy = was
        game.weapon = w
        const shot = out ? out.clone() : fwd
        return { assisted: Boolean(out), toTarget: Math.round((shot.angleTo(to) * 180) / Math.PI * 10) / 10 }
      },
      /** Güdümlü roket: hedef `d` uzakta, yana `side` hızla kayıyor; roket bakışın `deg` derece yanına atılır. Vurdu mu. */
      lockRocketProbe: (d: number, side: number, deg: number, lock: boolean) => {
        const alive = game.enemies.filter((x) => x.alive)
        const e = alive[0]
        if (!e) return null
        for (const o of alive.slice(1)) o.pos.copy(game.pos).add(new Vector3(0, 500, 0))
        const easy = game.save.settings.easy
        game.save.settings.easy = false
        e.shield = 0
        e.hull = e.hullMax = 999
        const fwd = new Vector3()
        shipForward(game.quat, fwd)
        const right = new Vector3().crossVectors(fwd, new Vector3(0, 1, 0)).normalize()
        e.pos.copy(game.pos).addScaledVector(fwd, d)
        e.vel.copy(right).multiplyScalar(side)
        game.pickedTarget = e
        game.lockOn = lock
        const keepVel = game.vel.clone()
        game.vel.set(0, 0, 0)
        for (const x of game.shots) if (x.friendly) game.killShot(x)
        const dir = fwd.clone().applyAxisAngle(new Vector3(0, 1, 0), (deg * Math.PI) / 180)
        game.spawnShot(true, game.pos.clone(), dir, 10, 'rocket', 1, null)
        const h0 = e.hull
        for (let i = 0; i < 240; i++) {
          e.pos.addScaledVector(e.vel, 1 / 60)
          game.updateShots(1 / 60)
          if (!game.shots.some((x) => x.alive && x.friendly)) break
        }
        game.vel.copy(keepVel)
        game.save.settings.easy = easy
        return { hit: e.hull < h0 }
      },
      /** Haritadaki filonun gemi yerleri; çatışmayı başlatır; ilk karedeki düşman yerleri. */
      engagePeek: (id: number) => {
        const f = game.fleets.find((x) => x.id === id)
        if (!f) return null
        game.fleetLook(f)
        f.root.updateMatrixWorld(true)
        const ships = f.root.children.map((c) => c.getWorldPosition(new Vector3()))
        const before = game.enemies.length
        game.beginCombat(f)
        const foes = game.enemies.slice(before).map((e) => e.pos.clone())
        const gap = foes.slice(0, ships.length).map((p, i) => p.distanceTo(ships[i]))
        return { ships: ships.length, foes: foes.length, maxGap: Math.round(Math.max(0, ...gap) * 10) / 10, minToMe: Math.round(Math.min(...foes.map((p) => p.distanceTo(game.pos)))) }
      },
      /** Görsel sınama: ilk düşmanı önüne `d` uzağa koy, sana çaprazdan baksın, dursun. */
      placeFoeAhead: (d: number) => {
        const e = game.enemies.find((x) => x.alive)
        if (!e) return false
        const fwd = new Vector3()
        shipForward(game.quat, fwd)
        const right = new Vector3().crossVectors(fwd, new Vector3(0, 1, 0)).normalize()
        e.pos.copy(game.pos).addScaledVector(fwd, d).addScaledVector(right, d * 0.4).add(new Vector3(0, d * 0.12, 0))
        e.vel.set(0, 0, 0)
        e.stun = 30
        quatFromForward(e.quat, right.clone().multiplyScalar(-1).addScaledVector(fwd, -0.8).normalize())
        e.root.position.copy(e.pos)
        e.root.quaternion.copy(e.quat)
        for (const o of game.enemies) if (o !== e) o.stun = 30
        return true
      },
      /** Her ırkın gemisindeki pilot: ayrıntılı modelin parça sayısı, kubbe/kanopi ve kafanın gövdenin üstünde kalması. */
      pilotAudit: () => {
        const count = (root: THREEGroup) => {
          const lod = root.getObjectByName('pilot-lod') as unknown as { levels: { object: THREEGroup }[] } | undefined
          if (!lod) return { meshes: 0, levels: 0 }
          let n = 0
          lod.levels[0].object.traverse((o) => { if ((o as Mesh).isMesh) n++ })
          return { meshes: n, levels: lod.levels.length }
        }
        const out: Record<string, { meshes: number; levels: number }> = {}
        for (const o of ORIGINS) {
          const v = game.raceShipVisual(o.id)
          out[o.id] = count(v.root)
          v.root.traverse((x) => (x as Mesh).geometry?.dispose())
        }
        return out
      },
      escortPilots: () =>
        game.escorts.map((e) => {
          const lod = e.getObjectByName('pilot-lod') as unknown as { levels: { object: THREEGroup }[] } | undefined
          let n = 0
          lod?.levels[0].object.traverse((o) => { if ((o as Mesh).isMesh) n++ })
          return n
        }),
      rebuildEscorts: () => {
        game.buildEscorts()
        return game.escorts.length
      },
      /** İlk düşman gemisinin pilotu: ayrıntılı modeldeki parça sayısı. */
      pilotDetail: () => {
        const e = game.enemies.find((x) => x.alive)
        const lod = e?.root.getObjectByName('pilot-lod') as unknown as { levels: { object: THREEGroup }[] } | undefined
        if (!lod) return null
        let n = 0
        lod.levels[0].object.traverse((o) => { if ((o as Mesh).isMesh) n++ })
        return { meshes: n, levels: lod.levels.length }
      },
      /** Füze sınaması: oyuncu `speed` hızla uçarken düşman güdümlü füzesinin ilk hızı ve tavanı. */
      missileProbe: (speed: number, kind = 'homing') => {
        const keep = game.vel.clone()
        game.vel.set(0, 0, -speed)
        const from = game.pos.clone().add(new Vector3(0, 0, 60))
        game.spawnShot(false, from, new Vector3(0, 0, -1), 1, kind as ShotKind)
        const shot = game.shots.filter((x) => x.alive && !x.friendly && x.kind === kind).sort((a, b) => a.age - b.age)[0]
        const r = shot ? { sp: Math.round(shot.vel.length()), cap: Math.round(shot.cap ?? 0) } : null
        if (shot) game.killShot(shot)
        game.vel.copy(keep)
        return r
      },
      rocketInfo: () => ({ range: game.rocketRange, blast: game.rocketBlast, burn: game.rocketBurn, up: game.up.rocket }),
      /** Roketi gezegenden uzağa ateşle, sönene kadar uçur: dünyada ve gemiye göre gittiği yol. */
      rocketFly: (speed: number) => {
        const keep = game.vel.clone()
        const lock = game.lockOn
        game.lockOn = false
        const easy = game.save.settings.easy
        game.save.settings.easy = false
        let near = game.planets[0]
        for (const p of game.planets) if (p.pos.distanceTo(game.pos) < near.pos.distanceTo(game.pos)) near = p
        const dir = game.pos.clone().sub(near.pos).normalize()
        game.vel.copy(dir).multiplyScalar(speed)
        for (const x of game.shots) if (x.friendly) game.killShot(x)
        game.spawnShot(true, game.pos.clone(), dir, 1, 'rocket', 1, game.vel)
        const shot = game.shots.find((x) => x.alive && x.friendly && x.kind === 'rocket')
        let world = 0
        let rel = 0
        if (shot) {
          const start = shot.pos.clone()
          let t = 0
          for (let i = 0; i < 600 && shot.alive; i++) {
            game.updateShots(1 / 60)
            t += 1 / 60
            if (shot.alive) {
              world = shot.pos.distanceTo(start)
              rel = world - speed * t
            }
          }
          game.killShot(shot)
        }
        game.vel.copy(keep)
        game.lockOn = lock
        game.save.settings.easy = easy
        return { world: Math.round(world), rel: Math.round(rel) }
      },
      /** Savaşta: ilk canlı düşmana doğrudan roket, ikinci düşmanı `d` uzağına koy; canlar ve yanma döner. */
      rocketSplash: (d: number, dmg: number) => {
        const alive = game.enemies.filter((e) => e.alive)
        if (alive.length < 2) return null
        const [a, b] = alive
        for (const e of alive) {
          e.shield = 0
          e.hull = e.hullMax = 400
          e.vel.set(0, 0, 0)
          e.stun = 5
        }
        b.pos.copy(a.pos).add(new Vector3(d, 0, 0))
        for (const e of alive.slice(2)) e.pos.copy(a.pos).add(new Vector3(0, 300, 0))
        const from = a.pos.clone().add(new Vector3(0, 0, 8))
        game.spawnShot(true, from, new Vector3(0, 0, -1), dmg, 'rocket', 1, null)
        for (let i = 0; i < 10; i++) game.updateShots(1 / 60)
        return { a: Math.round(a.hull), b: Math.round(b.hull), burnA: a.burnT ?? 0, burnB: b.burnT ?? 0 }
      },
      enemyHulls: () => game.enemies.filter((e) => e.alive).slice(0, 2).map((e) => ({ hull: Math.round(e.hull), burn: Math.round((e.burnT ?? 0) * 10) / 10 })),
      /** Oyuncu roketi: geminin ileri hızı eklenir. */
      myRocketProbe: (speed: number) => {
        const keep = game.vel.clone()
        const fwd = new Vector3()
        shipForward(game.quat, fwd)
        game.vel.copy(fwd).multiplyScalar(speed)
        game.spawnShot(true, game.pos.clone(), fwd, 1, 'rocket', 1, game.vel)
        const shot = game.shots.filter((x) => x.alive && x.friendly && x.kind === 'rocket').sort((a, b) => a.age - b.age)[0]
        const r = shot ? Math.round(shot.vel.length()) : null
        if (shot) game.killShot(shot)
        game.vel.copy(keep)
        return r
      },
      drainDeposits: (pid: string) => {
        const pl = game.planets.find((x) => x.def.id === pid)
        if (pl) for (const d of pl.deposits) d.left = 0
        return Boolean(pl)
      },
      /** Bulunduğun gezegendeki işçilerin çekirdeğe uzaklığı (yay birimi). */
      workerSpread: (pid: string) => {
        const pl = game.planets.find((x) => x.def.id === pid)
        const c = game.colonies[pid]
        if (!pl || !c) return null
        const core = game.worldDir(c.dir, pl, new Vector3())
        const ws = game.units.filter((u) => u.alive && u.kind === 'worker' && u.faction === c.owner)
        return { n: ws.length, posture: c.posture, arcs: ws.map((u) => Math.round(game.arc(u.dir, core, pl.def.radius))) }
      },
      breakPeaceNow: (f: string) => {
        const pl = game.layer === 'foot' ? game.footPlanet : game.focusPlanet
        const here = pl ? game.colonyHere(pl) : null
        const info = { layer: game.layer, planet: pl?.def.id ?? null, owner: here?.owner ?? null, stance: stance(game.relOf(f as OriginId)), ships: here ? game.shipsOf(here) : 0, pop: here?.pop ?? 0 }
        game.breakPeace(f as OriginId)
        return info
      },
      feedLog: () => [...game.feedLog],
      closeEncounter: () => game.closeEncounter(),
      /** Filoya doğru dost mermisi (ateş = çatışma). */
      shootAtFleet: (id: number) => {
        const f = game.fleets.find((x) => x.id === id)
        if (!f) return false
        const d = new Vector3().subVectors(f.pos, game.pos).normalize()
        game.spawnShot(true, game.pos.clone(), d, 9, 'laser')
        return true
      },
      /** Filoyu oyuncunun yanına koy (uzaklık, durum). */
      fleetTo: (id: number, off: number, state?: string) => {
        const f = game.fleets.find((x) => x.id === id)
        if (!f) return false
        const pl = game.focusPlanet
        const out = pl ? game.pos.clone().sub(pl.pos).normalize() : new Vector3(1, 0, 0)
        f.pos.copy(game.pos).addScaledVector(out, off)
        f.root.position.copy(f.pos)
        f.center.copy(f.pos)
        if (state) f.state = state as FleetState
        f.lastKnown.copy(game.pos)
        f.talked = false
        f.hailT = undefined
        return true
      },
      fleetMeta: (id: number) => {
        const f = game.fleets.find((x) => x.id === id)
        return f ? { state: f.state, talked: Boolean(f.talked), hailT: f.hailT ?? null, fac: f.faction ?? null, seats: (() => { let n = 0; f.root.traverse((o) => { if (o.name === 'pilot-seat') n++ }); return n })() } : null
      },
      escortSeats: () => game.escorts.map((e) => { let n = 0; e.traverse((o) => { if (o.name === 'pilot-seat') n++ }); return n }),
      enemySeats: () => game.enemies.filter((e) => e.alive).map((e) => { let n = 0; e.root.traverse((o) => { if (o.name === 'pilot-seat') n++ }); return n }),
      /** Oyuncuyu (gemi) şu kadar uzağa taşı: savaştan kopma sınaması. */
      moveAway: (d: number) => {
        const c = new Vector3()
        let k = 0
        for (const e of game.enemies) if (e.alive) { c.add(e.pos); k++ }
        if (!k) return false
        c.multiplyScalar(1 / k)
        const dir = new Vector3().subVectors(game.pos, c).normalize()
        game.pos.copy(c).addScaledVector(dir, d)
        return true
      },
      foeWinning: () => game.foeWinning,
      /** Fotoğraf: düşman gemilerini önüne diz (yan dönük), donmuş halde. */
      posePilots: (dist = 9) => {
        // Güneşe sırtını dön (parlama fotoğrafı yıkamasın).
        quatFromForward(game.quat, game.pos.clone().normalize())
        game.vel.set(0, 0, 0)
        const fwd = new Vector3()
        const right = new Vector3()
        shipForward(game.quat, fwd)
        shipRight(game.quat, right)
        let i = 0
        for (const e of game.enemies) {
          if (!e.alive) continue
          e.pos.copy(game.pos).addScaledVector(fwd, dist + i * 3).addScaledVector(right, (i - 1) * 4)
          e.vel.set(0, 0, 0)
          e.stun = 999
          quatFromForward(e.quat, right.clone().multiplyScalar(i % 2 ? 1 : -1).addScaledVector(fwd, -0.5).normalize())
          e.root.position.copy(e.pos)
          e.root.quaternion.copy(e.quat)
          i++
        }
        return i
      },
      fleeHavenName: () => game.fleeHaven()?.def.name ?? null,
      /** Yerdeki düşman kahramanı yeteneğini hemen dener (kapı denetimi dahil). */
      foeSkillTry: () => {
        const pl = game.footPlanet
        if (!pl) return 'no-planet'
        const c = game.colonyHere(pl)
        if (!c) return 'no-colony'
        const hero = game.units.find((u) => u.alive && !u.squad && u.colonyId === c.planetId && isHero(u.kind))
        if (!hero) return 'no-hero'
        game.pos.copy(hero.root.position)
        game.foeGroundT = 0
        const n = game.feedLog.length
        game.foeSkillGround(pl, c, 0.016)
        return game.feedLog.slice(n).join(' | ') || 'none'
      },
      killFleet: (id: number) => {
        const f = game.fleets.find((x) => x.id === id)
        if (f) game.removeFleet(f)
        return Boolean(f)
      },
      huntersOf: (f: string) => game.units.filter((u) => u.alive && u.faction === f && u.hunter).length,
      devOpenDiplo: () => {
        must<HTMLElement>('diplo').classList.remove('hidden')
        game.renderDiplo()
      },
      sonicNow: () => game.sonic(),
      damageSortie: (id: number, lose: number) => {
        const x = game.sorties.find((q) => q.id === id)
        if (!x) return null
        x.start = Math.max(x.start, x.ships)
        x.ships = Math.max(1, x.ships - lose)
        const fl = x.fleetId ? game.fleets.find((q) => q.id === x.fleetId) : undefined
        if (fl) fl.count = x.ships
        return { ships: x.ships, start: x.start, kind: x.kind }
      },
      sortieOf: (id: number) => {
        const x = game.sorties.find((q) => q.id === id)
        return x ? { id: x.id, by: x.by, kind: x.kind, uid: x.uid, target: x.target, ships: x.ships, start: x.start, troops: x.troops, rested: Boolean(x.rested), hold: x.hold ?? 0 } : null
      },
      sonicInfo: () => ({ dodge: game.dodgeT, t: game.sonicT, cd: game.sonicCd, speed: Math.round(game.vel.length()), cap: Math.round(game.speedCapPub()), fov: Math.round(game.camera.fov) }),
      ally: () => ({
        calls: game.warCalls.map((c) => ({ ...c })),
        contracts: game.contracts.map((k) => ({ ...k, won: [...k.won] })),
        clock: game.allyClock,
      }),
      relBetween: (a: string, b: string) => game.relBetween(a as OriginId, b as OriginId),
      setRelBetween: (a: string, b: string, v: number) => {
        if (a === game.originId || b === game.originId) game.relOf((a === game.originId ? b : a) as OriginId).rel = v
        else game.botRel.set(a < b ? `${a}|${b}` : `${b}|${a}`, v)
      },
      setPact: (a: string, b: string, on: boolean) => {
        if (a === game.originId || b === game.originId) {
          const r = game.relOf((a === game.originId ? b : a) as OriginId)
          r.known = true
          if (on) {
            r.rel = Math.max(r.rel, 70)
            r.trade = true
            r.ally = true
            r.trust = Math.max(r.trust, 60)
          } else {
            r.ally = false
            r.trade = false
          }
          return
        }
        const k = a < b ? `${a}|${b}` : `${b}|${a}`
        if (on) {
          game.botPacts.add(k)
          game.botWars.delete(k)
          game.botRel.set(k, 65)
        } else game.botPacts.delete(k)
      },
      alliedWith: (a: string, b: string) => game.alliedWith(a as OriginId, b as OriginId),
      atWarWith: (a: string, b: string) => game.atWarWith(a as OriginId, b as OriginId),
      declareWar: (a: string, b: string) => game.declareWarOn(a as OriginId, b as OriginId, 'test'),
      callAllies: (victim: string, aggressor: string) => game.callAllies(victim as OriginId, aggressor as OriginId, 'test', true),
      answerCall: (id: number, yes: boolean) => game.answerCall(id, yes),
      requestLoan: (b: string, l: string, troops: number, need: number, foe?: string) => game.requestLoan(b as OriginId, l as OriginId, troops, need, (foe ?? game.mainFoe(b as OriginId)) as OriginId | null)?.id ?? null,
      answerLoan: (id: number, what: 'accept' | 'refuse' | 'pay' | 'give', pid?: string) => game.answerLoan(id, what, pid ?? ''),
      askTroops: (l: string, troops: number, need: number) => game.askTroops(l as OriginId, troops, need)?.id ?? null,
      leaveAlliance: (f: string) => game.leaveAlliance(f as OriginId),
      noteConquest: (by: string, pid: string) => game.noteConquest(by as OriginId, pid),
      freeTroops: (f: string) => game.freeTroops(f as OriginId),
      partyPower: (f: string) => Math.round(game.partyPower(f as OriginId)),
      allyClockAdd: (sec: number) => {
        game.allyClock += sec
        return game.allyClock
      },
      contractTexts: () => game.contracts.map((k) => game.contractText(k)),
      diploHtml: () => {
        game.renderDiplo()
        return document.getElementById('diplo-list')?.textContent ?? ''
      },
      allyRestHere: () => (game.footPlanet ? game.allyRest(game.footPlanet) : false),
      shipHull: () => ({ hull: Math.round(game.hull), max: game.hullMax }),
      powerOf: (f: string) => Math.round(game.botPower(f as OriginId)),
      worldAdvance: (sec: number, step = 0.5) => {
        for (let k = 0; k < sec / step; k++) {
          game.properTime += step
          game.botClocksPub(step)
          game.updateWar(step, step)
        }
        return Object.values(game.colonies).length
      },
      raceStats: () => {
        const out: Record<string, { colonies: number; systems: number; turrets: number; pop: number; hist: number; extinct: boolean }> = {}
        for (const o of ORIGINS) {
          const cs = Object.values(game.colonies).filter((c) => c.owner === o.id)
          out[o.id] = { colonies: cs.length, systems: new Set(cs.map((c) => c.universe)).size, turrets: cs.reduce((n, c) => n + c.turrets.length, 0), pop: Math.round(cs.reduce((n, c) => n + c.pop, 0)), hist: (game.raceHistory[o.id] ?? []).length, extinct: game.extinct.has(o.id) }
        }
        return out
      },
      raceHistoryOf: (f: string) => game.raceHistory[f as OriginId] ?? [],
      wipeRace: (f: string) => {
        for (const c of Object.values(game.colonies)) if (c.owner === f) delete game.colonies[c.planetId]
        game.sorties = game.sorties.filter((x) => x.by !== f)
        game.checkExtinctPub()
        return game.extinct.has(f as OriginId)
      },
      catalogText: (f: string) => game.raceCatalog(f as OriginId),
      warSave: () => JSON.stringify(game.warSnapshotPub()),
      warLoad: (j: string) => game.warRestorePub(JSON.parse(j)),
      brawlUnits: () => game.units.filter((u) => u.alive && u.brawl).map((u) => ({ b: u.brawl, side: u.side, fac: u.faction, raider: Boolean(u.raider) })),
      addTime: (sec: number) => {
        game.properTime += sec
      },
      collectLoot: (v: number) => game.collectLoot(v),
      lootPositions: () => game.loot.filter((l) => l.alive).map((l) => l.pos.distanceTo(game.pos)),
      stepMap: (n: number, dt = 1 / 60) => {
        for (let i = 0; i < n; i++) game.updateMap(dt)
        return game.mode
      },
      shootOutpost: (id: string, dmg: number) => {
        game.updateOutpostGuns(0)
        const spot = game.coreSpots.find((s) => s.c.planetId === id)
        if (!spot) return null
        game.damageOutpost(spot.c, spot.planet, dmg, spot.pos, spot.up)
        const c = game.colonies[id]
        return c ? { hull: c.hull, hullMax: c.hullMax, alive: true } : { hull: 0, hullMax: 0, alive: false }
      },
      flyTo: (id: string, alt = 30) => {
        const planet = game.planets.find((p) => p.def.id === id)
        if (!planet) return false
        game.fadeToken++
        game.fading = false
        game.dom.fade.classList.remove('on')
        game.mode = 'map'
        game.layer = 'ship'
        game.footPlanet = null
        const c = game.colonies[id]
        const up = c ? game.worldDir(c.dir, planet, new Vector3()) : new Vector3(0, 1, 0)
        game.pos.copy(planet.pos).addScaledVector(up, planet.def.radius + alt)
        game.vel.set(0, 0, 0)
        quatFromForward(game.quat, vA.copy(planet.pos).sub(game.pos).normalize())
        game.visual.root.position.copy(game.pos)
        game.visual.root.quaternion.copy(game.quat)
        game.snapCamera = true
        game.applyPresentation()
        return true
      },
      razedLocked: (id: string) => game.razedLocked(id),
      gotoLoot: () => {
        const l = game.loot.find((x) => x.alive)
        if (!l) return false
        game.pos.copy(l.pos).add(new Vector3(0, 0, 20))
        game.vel.set(0, 0, 0)
        return true
      },
      colonyPop: (id: string) => {
        const c = game.colonies[id]
        return c ? { pop: c.pop, cap: this.capOf(c), level: c.level, store: c.store ?? 0 } : null
      },
      locals: () => game.locals.filter((l) => l.alive).length,
      localsNear: () => {
        const pl = game.footPlanet ?? game.focusPlanet
        if (!pl) return null
        const me = game.pos.clone().sub(pl.pos).normalize()
        return { planet: pl.def.id, layer: game.layer, d: game.locals.filter((l) => l.alive).map((l) => Math.round(Math.acos(Math.max(-1, Math.min(1, l.home.dot(me)))) * pl.def.radius)) }
      },
      memorialNear: () => ({ near: game.nearMemorial(), playing: game.memorialPlaying, prompt: game.dom.prompt.textContent, btn: !document.getElementById('memorial-play')?.classList.contains('hidden') }),
      memorialPlay: () => game.playMemorial(),
      monumentShown: () => {
        const planet = game.planets.find((p) => p.def.id === 'jupiter')
        const mon = planet?.mesh.getObjectByName('monument')
        let vis = Boolean(mon)
        for (let o = mon ?? null; o; o = o.parent) if (!o.visible) vis = false
        return vis
      },
      goMemorial: () => {
        const planet = game.planets.find((p) => p.def.id === 'jupiter')
        const up0 = planet?.village?.userData.monument as Vector3 | undefined
        if (!planet || !up0) return false
        const up = game.worldDir(up0, planet, new Vector3())
        const side = new Vector3(0, 1, 0).cross(up).normalize()
        const at = up.clone().applyAxisAngle(side, 9 / planet.def.radius).normalize()
        game.mode = 'map'
        game.layer = 'ship'
        game.footPlanet = null
        game.pos.copy(planet.pos).addScaledVector(at, planet.def.radius + 20)
        game.vel.set(0, 0, 0)
        game.land()
        return true
      },
      localForms: () => ({ forms: [...new Set(game.locals.filter((l) => l.alive).map((l) => l.root.userData.form as string))], n: game.locals.filter((l) => l.alive).length }),
      monumentTex: () => {
        const planet = game.planets.find((p) => p.def.id === 'jupiter')
        const mon = planet?.mesh.getObjectByName('monument')
        let loaded = 0
        mon?.traverse((o) => {
          const m = (o as Mesh).material as MeshStandardMaterial | undefined
          if (m?.map?.image && (m.map.image as HTMLImageElement).width > 0 && (o as Mesh).geometry?.type === 'PlaneGeometry') loaded++
        })
        return { loaded: loaded / 2 }
      },
      monumentView: (alt = 6, back = 16) => {
        const planet = game.planets.find((p) => p.def.id === 'jupiter')
        const up0 = planet?.village?.userData.monument as Vector3 | undefined
        if (!planet || !up0) return null
        const up = game.worldDir(up0, planet, new Vector3())
        const mon = planet.mesh.getObjectByName('monument')
        const face = new Vector3(0, 0, 1)
        if (mon) mon.getWorldQuaternion(new Quaternion()).copy(mon.getWorldQuaternion(new Quaternion()))
        if (mon) face.applyQuaternion(mon.getWorldQuaternion(new Quaternion())).normalize()
        const at = planet.pos.clone().addScaledVector(up, planet.def.radius + 3)
        game.mode = 'map'
        game.layer = 'ship'
        game.footPlanet = null
        game.pos.copy(at).addScaledVector(face, back).addScaledVector(up, alt)
        game.vel.set(0, 0, 0)
        quatFromForward(game.quat, at.clone().sub(game.pos).normalize())
        game.visual.root.position.copy(game.pos)
        game.visual.root.quaternion.copy(game.quat)
        return true
      },
      flyOverCamp: (id: string, alt = 80, off = 0) => {
        const planet = game.planets.find((p) => p.def.id === id)
        if (!planet) return false
        game.mode = 'map'
        game.layer = 'ship'
        game.footPlanet = null
        const camp = game.worldDir(game.campOf(planet, new Vector3()), planet, new Vector3())
        if (off > 0) game.offsetDir(camp.clone(), 0.7, off, planet.def.radius, camp)
        game.pos.copy(planet.pos).addScaledVector(camp, planet.def.radius + alt)
        game.vel.set(0, 0, 0)
        quatFromForward(game.quat, vA.copy(planet.pos).sub(game.pos).normalize())
        game.visual.root.position.copy(game.pos)
        game.visual.root.quaternion.copy(game.quat)
        return true
      },
      planetPos: (id: string) => {
        const planet = game.planets.find((p) => p.def.id === id)
        return planet ? { x: planet.pos.x, y: planet.pos.y, z: planet.pos.z, r: planet.def.radius, landable: planet.def.landable !== false && !planet.def.heat } : null
      },
      stepWorld: (n: number, dt = 1 / 60) => {
        for (let i = 0; i < n && game.mode === 'map'; i++) {
          game.clockT += dt
          game.updateMap(dt)
          game.updateBaseBurns(dt)
          if (game.fires.length) game.updateFires(dt)
        }
        return { alive: game.enemies.filter((e) => e.alive).length, fleets: game.fleets.length, layer: game.layer }
      },
      fallInfo: () => {
        const f = game.fall
        return f ? { on: true, giant: f.giant, stage: f.stage, t: f.t, stageT: f.stageT, vig: Boolean(f.vig), vigI: f.vigI, events: f.events.length, dust: Boolean(f.dust), years: f.years } : { on: false }
      },
      openMap: () => {
        game.openMap()
        game.mapTab('sys')
      },
      closeMap: () => must<HTMLElement>('starmap').classList.add('hidden'),
      chaserGap: () => {
        const planet = game.footPlanet
        const list = game.units.filter((u) => u.alive && u.chaser)
        if (!planet || !list.length) return -1
        const me = game.pos.clone().sub(planet.pos).normalize()
        return list.reduce((m, u) => m + game.arc(u.dir, me, planet.def.radius), 0) / list.length
      },
      freePlanet: () => game.planets.find((p) => !p.def.heat && p.def.landable !== false && !p.def.home && !game.colonies[p.def.id])?.def.id ?? null,
      finSkip: (on: boolean) => {
        game.finSkipTest = on
      },
      finJump: (i: number, frac = 0.5) => {
        const f = game.fall
        if (!f) return false
        f.stage = 1
        f.stageT = game.finVigStart(i) + game.finVigDur(i) * frac
        return true
      },
      finDurs: () => Array.from({ length: game.fall?.events.length ?? 0 }, (_, i) => game.finVigDur(i)),
      pursuit: (n: number, fac: string, crew?: number) => {
        const planet = game.footPlanet
        if (!planet) return false
        const r = game.relOf(fac as OriginId)
        r.rel = -80
        r.known = true
        game.followDown(planet, { faction: fac as OriginId, n, crew: crew ?? n * 3, threat: 1 })
        return true
      },
      partyInfo: () => ({
        parties: game.parties.map((p) => ({ phase: p.phase, crew: p.crew, live: p.live, planet: p.planetId })),
        lifts: game.lifts.length,
        air: game.strafe ? game.strafe.ships.length : 0,
        pursuitAir: Boolean(game.strafe?.pursuit),
        chasers: game.units.filter((u) => u.alive && u.chaser).length,
        crewFleets: game.fleets.filter((f) => f.crew !== undefined).map((f) => ({ n: f.count, crew: f.crew, state: f.state, fac: f.faction })),
        combatCrew: game.enemies.some((e) => e.alive) ? game.combatCrew : null,
      }),
      killChasers: (k: number) => {
        let n = 0
        for (const u of game.units) if (u.alive && u.chaser && n < k) {
          u.alive = false
          n++
        }
        return n
      },
      fallStart: (giant: boolean) => {
        const h = game.holes.find((x) => x.kind === 'hole' && (giant ? x.rs > 100 : x.rs <= 100))
        if (!h) return false
        vO1.set(1, 0.2, 0.4).normalize()
        game.pos.copy(h.pos).addScaledVector(vO1, h.rs * (giant ? 1.2 : 1.4))
        game.startFall(h)
        return Boolean(game.fall)
      },
      pacts: () => [...game.botPacts],
      restart: () => game.startRun(),
      sfx: () => ({ ...Object.fromEntries(game.audio.sampleCount), oink: game.audio.oinkCount }),
      stonesN: () => game.stones.length,
      orbitAgas: () => game.orbitAgaInfo(),
      tracersLive: () => game.tracers.live(),
      unitsDbg: () => ({ shipGround: game.shipGround, focus: game.focusPlanet?.def.id ?? null, n: game.units.filter((u) => u.alive).length, pos: game.units.filter((u) => u.alive).slice(0, 4).map((u) => [Math.round(u.root.position.x * 10) / 10, Math.round(u.root.position.y * 10) / 10, Math.round(u.root.position.z * 10) / 10]) }),
      fireDown: (kind: string) => {
        const planet = game.focusPlanet ?? game.planets[0]
        const d = planet.pos.clone().sub(game.pos).normalize()
        game.spawnShot(true, game.pos.clone(), d, 30, kind as ShotKind)
        return game.pos.distanceTo(planet.pos) - planet.def.radius
      },
      firesN: () => game.fires.length,
      avluMix: () => ({ ...game.avluMixNow, near: game.avluHole, duck: game.audio.musicDuck }),
      nearHole: (k: number) => {
        // Dev deliğe ufkun k katı uzaklığa git (kaçamayacağın kadar yakına değil).
        const h = game.holes.find((x) => x.kind === 'hole' && x.rs > 100)
        if (!h) return false
        game.pos.copy(h.pos).add(new Vector3(1, 0.2, 0.4).normalize().multiplyScalar(h.rs * k))
        game.vel.set(0, 0, 0)
        return true
      },
      holesHere: () => game.holes.filter((h) => h.kind === 'hole').map((h) => h.rs),
      forceGroundWar: (id: string, by: string) => {
        const c = game.colonies[id]
        return c ? game.startGroundWar(c, by as OriginId) : false
      },
      groundWarInfo: () => {
        const w = game.groundWar
        const c = w ? game.colonies[w.planetId] : null
        return { on: Boolean(w), landed: Boolean(w?.landed), drop: Boolean(w?.drop), invaders: game.units.filter((u) => u.alive && u.invader).length, defenders: c ? game.units.filter((u) => u.alive && !u.invader && u.colonyId === c.planetId && u.kind !== 'worker').length : 0 }
      },
      garrisonKinds: () => {
        const by: Record<string, number> = {}
        for (const u of game.units) if (u.alive) by[u.kind] = (by[u.kind] ?? 0) + 1
        return by
      },
      workerJobs: () => game.units.filter((u) => u.alive && u.kind === 'worker').map((u) => u.job ?? ''),
      botStock: () => ({ ...game.botStock }),
      catalogQueue: () => game.catalogQueue.map((x) => x.fac),
      storyText: () => (document.getElementById('story')?.classList.contains('hidden') ? '' : document.getElementById('story-eyebrow')?.textContent ?? ''),
      duelTest: (a: string, b: string) => {
        // İki ırkın filosu yan yana: birbirine girerler.
        const at = game.pos.clone().add(new Vector3(0, 0, -180))
        for (const [fac, x] of [[a, -30], [b, 30]] as const) {
          game.spawnFleet(3, 1, at.clone().add(new Vector3(x, 0, 0)), 'patrol')
          const f = game.fleets[game.fleets.length - 1]
          f.faction = fac as OriginId
          f.talked = true
        }
        return game.fleets.filter((f) => f.faction === a || f.faction === b).map((f) => f.count)
      },
      fleetCounts: (a: string, b: string) => game.fleets.filter((f) => f.faction === a || f.faction === b).map((f) => `${f.faction}:${f.count}`),
      storyShot: () => !document.getElementById('story-shot')?.classList.contains('hidden'),
      encShot: () => !document.getElementById('enc-shot')?.classList.contains('hidden'),
      hoverLocal: (alt: number) => {
        const planet = game.focusPlanet
        const l = game.locals.find((x) => x.alive && !x.boss && !x.friendly)
        if (!planet || !l) return false
        game.pos.copy(planet.pos).addScaledVector(l.home, planet.def.radius + alt)
        game.vel.set(0, 0, 0)
        return true
      },
      flashLive: () => game.flash.liveCount(),
      engageDrone: () => {
        const f = game.fleets.find((x) => x.drone)
        if (!f) return false
        f.pos.copy(game.pos).addScaledVector(new Vector3(0, 0, -1).applyQuaternion(game.quat), 25)
        game.beginCombat(f)
        return true
      },
      fireTracer: () => game.tracers.fire(game.pos, game.pos.clone().add(new Vector3(0, 0, -40)), 0xffffff, 0.1, 0.2),
      raceSeen: () => [...game.raceSeen],
      nativeOf: (id: string) => {
        const p = game.planets.find((x) => x.def.id === id)
        return p ? nativeLook(p.def).id : null
      },
      villagePlanets: () => game.planets.filter((p) => p.def.village && !p.def.home).map((p) => ({ id: p.def.id, village: p.def.village, native: nativeLook(p.def).id })),
      hudHidden: () => [...document.querySelectorAll('.tut-hide')].map((e) => e.id || e.className),
      showStoryNow: () => game.showStory('Katalog · Deneme', 'deneme', 'Anladım', 'gariban'),
      readingOpen: () => game.readingOpen(),
      wing: () => (game.strafe ? game.strafe.ships.length : 0),
      setSilent: (on: boolean) => {
        game.silent = on
      },
      wingDbg: () => {
        const planet = game.footPlanet
        const c = planet ? game.colonyHere(planet) : null
        return { planet: planet?.def.id, c: Boolean(c), mine: c ? game.mine(c) : null, hostile: c ? game.hostileToPlayer(c.owner) : null, silent: game.silent, vis: game.vis, t: game.strafeT, g: c ? game.wingOf(c) : null }
      },
      clockT: () => game.clockT,
      hitAga: (dmg: number) => {
        const l = game.locals.find((x) => x.alive && x.boss)
        if (!l || !game.footPlanet) return null
        game.hitLocal(l, dmg, game.footPlanet, undefined, 'player')
        return { hull: l.hull, screamed: Boolean(l.screamed), alive: l.alive }
      },
      abandonNow: () => game.abandonColony(),
      giantHole: () => {
        const h = game.holes.find((x) => x.kind === 'hole' && x.rs > 100)
        return h ? { rs: h.rs, gm: h.gm, worms: game.holes.filter((x) => x.kind === 'worm').map((w) => Math.round(w.pos.distanceTo(h.pos))) } : null
      },
      ownWeapons: (ids: WeaponId[]) => {
        game.owned = [...ids]
        game.cmdKey = ''
      },
      gender: (g: 'm' | 'f') => game.setGender(g),
      diploLog: () => game.diploLog.slice(-10),
      localsDebug: () => game.locals.map((l) => ({ boss: Boolean(l.boss), alive: l.alive, hull: l.hull, friendly: l.friendly, d: Math.round(l.root.position.distanceTo(game.pos) * 100) / 100 })),
      steerProbe: (mouseY: number, frames: number, easy: boolean) => {
        const was = game.save.settings.easy
        game.save.settings.easy = easy
        game.mode = 'map'
        game.layer = 'ship'
        game.holdPose = false
        const fwd = new Vector3()
        const up0 = new Vector3()
        const up1 = new Vector3()
        let maxRoll = 0
        let camFlip = 0
        shipUp(game.quat, up0)
        for (let i = 0; i < frames; i++) {
          game.input.mouseY = mouseY
          game.steer(1 / 60)
          game.input.mouseY = 0
          game.updateCamera(1 / 60)
          shipForward(game.quat, fwd)
          shipUp(game.quat, up1)
          // yuvarlanma değişimi: önceki "yukarı"nın ileri eksen etrafındaki dönüşü
          const a = up0.clone().addScaledVector(fwd, -up0.dot(fwd))
          if (a.lengthSq() > 1e-8) {
            a.normalize()
            const roll = Math.acos(Math.max(-1, Math.min(1, a.dot(up1)))) * 57.3
            maxRoll = Math.max(maxRoll, roll)
          }
          if (game.camera.up.dot(up1) < 0) camFlip++
          up0.copy(up1)
        }
        game.save.settings.easy = was
        shipForward(game.quat, fwd)
        return { maxRollDegPerFrame: Math.round(maxRoll * 100) / 100, cameraUpsideDownFrames: camFlip, noseY: Math.round(fwd.y * 1000) / 1000 }
      },
      routeNextGate: () => (game.route ? game.nextGate(game.universeId, game.route.system) : null),
      hops: (goal: UniId, from?: UniId) => game.hopsTo(goal, from ?? game.universeId),
      cruise: () => Math.round(game.openCap()),
      gates: () => Object.fromEntries((Object.keys(UNIVERSES) as UniId[]).map((id) => [id, UNIVERSES[id].holes.filter((h) => h.kind === 'worm').map((h) => h.to)])),
      radarMode: () => game.radarMode,
      toggleRadar: () => game.toggleRadar(),
      routeHome: () => game.routeHome(),
      villageLife: (id: string) => {
        const planet = game.planets.find((p) => p.def.id === id)
        const rigs = (planet?.village?.userData.rigs as Rig[] | undefined) ?? []
        return { rigs: rigs.length, visible: rigs.filter((r) => r.root.visible).length }
      },
      shipGap: () => {
        const planet = game.footPlanet
        if (!planet) return null
        return { surface: game.parkedShip.distanceTo(planet.pos) - planet.def.radius, walker: game.parkedShip.distanceTo(game.pos), visual: game.visual.root.position.distanceTo(game.parkedShip) }
      },
      fleetAlt: () => {
        const planet = game.footPlanet
        if (!planet) return null
        return game.fleets.map((f) => f.pos.distanceTo(planet.pos) - planet.def.radius)
      },
      skyOnCamera: () => game.sky.position.distanceTo(game.camera.position) < 1e-6,
      mapLimit: () => game.mapLimit,
      landOnId: (id: string) => {
        const planet = game.planets.find((p) => p.def.id === id)
        if (!planet) return false
        game.fadeToken++
        game.fading = false
        game.ending = false
        game.dom.fade.classList.remove('on')
        game.mode = 'map'
        game.layer = 'ship'
        game.holdPose = false
        // Yerliler kalıcı ve kamplarında yaşar: test, kampın yakınına iner (gerçek oyunda nereye inersen oraya).
        const pop = game.ensurePop(planet)
        const up = new Vector3(0, 1, 0)
        if (pop.some((l) => l.alive)) game.offsetDir(game.worldDir(pop[0].camp, planet, new Vector3()), 0.5, 12, planet.def.radius, up)
        game.pos.copy(planet.pos).addScaledVector(up, planet.def.radius + 14)
        game.vel.set(0, 0, 0)
        game.applyPresentation()
        return game.land()
      },
      giveEnergy: (n: number) => {
        game.energy += n
        game.ore += Math.round(n / 20)
        game.crystal += Math.round(n / 100)
      },
      setLevel: (level: number, fillPop = true) => {
        const c = game.colonyHere()
        const planet = game.footPlanet
        if (!c || !planet) return false
        c.level = level
        c.hullMax = coreHullMax(level)
        c.hull = c.hullMax
        if (fillPop) c.pop = settlerCap(level, c.turrets.length)
        game.attachColony(c, planet)
        return true
      },
      botColonies: () =>
        Object.values(game.colonies)
          .filter((c) => !game.mine(c))
          .map((c) => ({ id: c.planetId, owner: c.owner, level: c.level, turrets: c.turrets.length, universe: c.universe })),
      conquer: () => {
        const planet = game.footPlanet
        const c = game.colonyHere()
        if (!planet || !c || game.mine(c)) return false
        const R = planet.def.radius
        for (let i = 0; i < 400 && game.colonyHere(); i++) {
          const core = game.worldDir(c.dir, planet, new Vector3())
          const d = game.offsetDir(core, 0.7, 4.6, R, new Vector3())
          game.pos.copy(planet.pos).addScaledVector(d, R + game.footAlt)
          game.footForward.copy(core).addScaledVector(d, -d.dot(core)).normalize()
          game.hull = 100
          game.shield = 52
          game.punchCd = 0
          game.input.mouseDown = true
          game.updateFoot(1 / 60)
          game.input.mouseDown = false
        }
        return !game.colonyHere()
      },
      foundBase: () => game.foundBase(),
      squadAction: () => game.squadAction(),
      landHere: () => game.land(),
      landBase: () => game.land(true),
      squadInfo: () => {
        const ground = game.units.filter((u) => u.alive && u.squad)
        const c = game.colonyHere()
        return {
          ship: game.squad.length,
          ground: ground.length,
          heroes: (game.layer === 'ship' ? game.squad.map((m) => m.kind) : ground.map((u) => u.kind)).filter((k) => isHero(k)).length,
          escorts: game.escorts.length,
          escortGap: game.escorts.length ? Math.round(Math.max(...game.escorts.map((e) => e.position.distanceTo(game.pos)))) : 0,
          invader: ground.some((u) => u.invader),
          colony: c ? { owner: c.owner, mine: game.mine(c), pop: c.pop, hull: c.hull, besieged: Boolean(c.besieged), turrets: c.turrets.filter((t) => t.alive).length, units: game.units.filter((u) => u.alive && u.colonyId === c.planetId && !u.invader).length } : null,
          locals: game.locals.filter((l) => l.alive).length,
          ready: document.body.classList.contains('squad-ready'),
          chip: document.getElementById('squad-flag')?.textContent ?? '',
        }
      },
      toShip: () => {
        const planet = game.footPlanet
        if (!planet) return false
        const d = new Vector3().copy(game.parkedShip).sub(planet.pos).normalize()
        game.pos.copy(planet.pos).addScaledVector(d, planet.def.radius + game.footAlt)
        return true
      },
      toCore: (gap = 5) => {
        const planet = game.footPlanet
        const c = game.colonyHere()
        if (!planet || !c) return false
        const core = game.worldDir(c.dir, planet, new Vector3())
        const d = game.offsetDir(core, 0.7, gap, planet.def.radius, new Vector3())
        game.pos.copy(planet.pos).addScaledVector(d, planet.def.radius + game.footAlt)
        return true
      },
      killLocals: () => {
        const planet = game.footPlanet
        if (!planet) return 0
        let n = 0
        for (const l of game.locals) {
          if (!l.alive || l.friendly) continue
          game.hitLocal(l, 9999, planet, undefined, 'player')
          n++
        }
        return n
      },
      weakenDefenders: () => {
        const c = game.colonyHere()
        if (!c) return 0
        let n = 0
        for (const u of game.units) {
          if (u.alive && !u.invader && u.colonyId === c.planetId) {
            u.hull = 1
            u.cool = Math.max(u.cool, 1.5)
            n++
          }
        }
        for (const t of c.turrets) if (t.alive) {
          t.hull = 1
          t.cool = Math.max(t.cool, 1.5)
        }
        // Yedek nüfus da tükenir (kademeli savunmalı yurtlarda testin ekibi yetişebilsin).
        if (!game.mine(c)) c.pop = Math.min(c.pop, n)
        return n
      },
      questInfo: () => ({ idx: game.questIdx, id: game.quest().id, title: document.getElementById('q-title')?.textContent ?? '', route: game.route, mark: !document.getElementById('quest-mark')?.classList.contains('hidden') }),
      questSet: (i: number) => game.questStart(i, true),
      airtime: () => {
        if (game.layer !== 'foot') return -1
        for (let i = 0; i < 30; i++) game.updateFoot(1 / 60)
        game.jumpBuf = 99
        let n = 0
        game.updateFoot(1 / 60)
        while (!game.grounded && n < 3600) {
          game.updateFoot(1 / 60)
          n++
        }
        return n / 60
      },
      walkInto: () => {
        // En yakın yapının merkezine doğru 6 sn yürü; sonunda yapının çarpışma dairesinin dışında mıyız?
        const planet = game.footPlanet
        if (!planet || !planet.features.length) return null
        const f = planet.features[0]
        const R = planet.def.radius
        const w = f.dir.clone().applyQuaternion(planet.mesh.quaternion)
        const start = w.clone()
        game.slideAway(start, w, f.r * R + 12, R)
        game.pos.copy(planet.pos).addScaledVector(start, R + game.footAlt)
        for (let i = 0; i < 360; i++) {
          const d = game.pos.clone().sub(planet.pos).normalize()
          const want = w.clone().addScaledVector(d, -w.dot(d)).normalize()
          game.footView.copy(want)
          game.footForward.copy(want)
          game.input.stickY = 1
          game.updateFoot(1 / 60)
        }
        game.input.stickY = 0
        const d = game.pos.clone().sub(planet.pos).normalize()
        return { gap: (d.angleTo(w) - f.r) * R, r: f.r * R }
      },
      nativeShot: (id: string) => {
        // Gemiden kalıcı bir yerliye ateş (Ağa değil; bir atışta düşen sıradan yerli).
        const planet = game.planets.find((p) => p.def.id === id)
        if (!planet) return null
        game.setFocus(planet)
        const local = game.locals.find((l) => l.alive && !l.boss && !l.friendly)
        if (!local) return { before: game.nativesLeftOf(planet), after: -1 }
        const before = game.nativesLeftOf(planet)
        const at = local.root.position.clone().addScaledVector(local.home, 1)
        const from = at.clone().addScaledVector(local.home, 30)
        game.pos.copy(from).addScaledVector(local.home, 4)
        game.spawnShot(true, from, local.home.clone().negate(), 20, 'laser')
        for (let i = 0; i < 20; i++) game.updateShots(1 / 60)
        return { before, after: game.nativesLeftOf(planet) }
      },
      nativesLeft: (id: string) => {
        const planet = game.planets.find((p) => p.def.id === id)
        return planet ? game.nativesLeftOf(planet) : -1
      },
      camProbe: (frames: number, turn: number) => {
        // Gemi hızla döner; kamera-gemi uzaklığı ve kare başına kamera sıçraması ölçülür.
        game.camMode = 'chase'
        let maxJump = 0
        let minD = 1e9
        let maxD = 0
        const prev = game.camera.position.clone()
        for (let i = 0; i < frames; i++) {
          const q = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), turn * (i % 40 < 20 ? 1 : -1))
          game.quat.premultiply(q)
          game.updateCamera(1 / 60)
          const d = game.camera.position.distanceTo(game.pos)
          minD = Math.min(minD, d)
          maxD = Math.max(maxD, d)
          if (i > 0) maxJump = Math.max(maxJump, game.camera.position.distanceTo(prev))
          prev.copy(game.camera.position)
        }
        return { maxJump, minD, maxD }
      },
      toWorm: () => {
        const worm = game.holes.find((h) => h.kind === 'worm' && h.to)
        if (!worm) return null
        game.mode = 'map'
        game.layer = 'ship'
        game.holdPose = false
        game.transitionLock = 0
        game.pos.copy(worm.pos)
        return game.hazards()
      },
      shipMark: () => !document.getElementById('ship-mark')?.classList.contains('hidden'),
      routeInfo: () => game.route,
      talkedRecently: (fac: string) => game.talkedRecently(fac as OriginId),
      rollProbe: (frames: number) => {
        game.mode = 'map'
        game.layer = 'ship'
        game.holdPose = false
        const up0 = new Vector3(0, 1, 0).applyQuaternion(game.quat)
        game.input.keys.add('KeyQ')
        for (let i = 0; i < frames; i++) game.steer(1 / 60)
        game.input.keys.delete('KeyQ')
        const up1 = new Vector3(0, 1, 0).applyQuaternion(game.quat)
        for (let i = 0; i < 120; i++) game.steer(1 / 60)
        const up2 = new Vector3(0, 1, 0).applyQuaternion(game.quat)
        return { rolled: up0.angleTo(up1), drift: up1.angleTo(up2) }
      },
      cockpitLag: () => {
        game.camMode = 'cockpit'
        game.mode = 'map'
        game.layer = 'ship'
        game.vel.set(0, 0, -150)
        game.pos.add(new Vector3(0, 0, -2.5))
        game.updateCamera(1 / 60)
        const want = game.pos.clone().addScaledVector(new Vector3(0, 0, -1).applyQuaternion(game.quat), 0.22).addScaledVector(new Vector3(0, 1, 0).applyQuaternion(game.quat), 0.36)
        game.vel.set(0, 0, 0)
        return game.camera.position.distanceTo(want)
      },
      unitTilt: () => {
        let worst = 1
        for (const u of game.units) {
          if (!u.alive) continue
          const up = new Vector3(0, 1, 0).applyQuaternion(u.root.quaternion)
          worst = Math.min(worst, up.dot(u.dir))
        }
        return worst
      },
      parkedAlt: () => {
        const planet = game.footPlanet
        if (!planet) return -1
        return game.parkedShip.distanceTo(planet.pos) - planet.def.radius
      },
      clickNearShip: () => {
        game.input.mouseDown = true
        game.clickWas = false
        game.tryPunch()
        game.input.mouseDown = false
        return game.mode
      },
      depositAudit: () => {
        const bad: string[] = []
        let total = 0
        for (const uid of Object.keys(UNIVERSES) as UniId[]) {
          game.layoutUniverse(uid)
          for (const p of game.planets) {
            if (p.def.landable === false || p.def.heat) continue
            total++
            if (p.deposits.length < 2) bad.push(`${uid}/${p.def.name}(${p.look.biome}):${p.deposits.length}`)
          }
        }
        return { total, bad }
      },
      depositInfo: (id: string) => {
        const planet = game.planets.find((p) => p.def.id === id)
        return planet ? { n: planet.deposits.length, beams: planet.deposits.filter((d) => d.obj.getObjectByName('beam')).length } : null
      },
      objective: () => {
        const o = game.objectiveSpot()
        return o ? { local: o.local, d: o.pos.distanceTo(game.pos) } : null
      },
      depMark: () => !document.getElementById('dep-mark')?.classList.contains('hidden'),
      fxCount: () => game.fx.count,
      fxMade: () => game.fx.made,
      perf: () => {
        let objs = 0
        game.scene.traverse(() => objs++)
        const info = game.renderer.info
        return { objs, geo: info.memory.geometries, tex: info.memory.textures, calls: info.render.calls, fx: game.fx.count, pr: game.pr, fps: Math.round(game.fps) }
      },
      dodgeTest: () => {
        game.mode = 'map'
        game.layer = 'ship'
        game.dodgeCd = 0
        game.dodge()
        const h0 = game.hull + game.shield
        game.hurtPlayer(30)
        return { dodgeT: game.dodgeT, lost: h0 - (game.hull + game.shield) }
      },
      cycleTarget: () => {
        game.cycleTarget()
        return Boolean(game.pickedTarget)
      },
      escortOrder: (o: string) => {
        game.setEscortOrder(o as 'takip' | 'saldir' | 'koru')
        return game.escortOrder
      },
      musicState: () => ({ music: Boolean(game.audio.music), on: game.audio.musicOn }),
      district: (id: string) => {
        const c = game.colonies[id]
        if (!c?.root) return null
        return c.root.children.filter((o) => o.name.startsWith('bina-')).map((o) => o.name)
      },
      baseMark: () => !document.getElementById('base-mark')?.classList.contains('hidden'),
      flyOver: (id: string, arc: number, alt = 40) => {
        const planet = game.planets.find((p) => p.def.id === id)
        const c = game.colonies[id]
        if (!planet || !c) return false
        const core = game.worldDir(c.dir, planet, new Vector3())
        const d = game.offsetDir(core, 1.1, arc, planet.def.radius, new Vector3())
        game.mode = 'map'
        game.layer = 'ship'
        game.footPlanet = null
        game.pos.copy(planet.pos).addScaledVector(d, planet.def.radius + alt)
        game.vel.set(0, 0, 0)
        return true
      },
      coreBlocks: () => {
        const c = game.colonyHere()
        return ((c?.core?.userData.blocks as unknown[]) ?? []).length
      },
      walkToCore: () => {
        // Çekirdeğe doğru 8 sn yürü: anıtın gerçek sınırında durmalı (cam kulenin içine girmemeli).
        const planet = game.footPlanet
        const c = game.colonyHere()
        if (!planet || !c) return null
        const R = planet.def.radius
        const blocks = (c.core?.userData.blocks as { dir: Vector3; r: number }[]) ?? []
        const big = blocks[0]
        if (!big) return null
        const w = big.dir.clone().applyQuaternion(planet.mesh.quaternion)
        const start = w.clone()
        game.slideAway(start, w, big.r + 14, R)
        game.pos.copy(planet.pos).addScaledVector(start, R + game.footAlt)
        for (let i = 0; i < 480; i++) {
          const d = game.pos.clone().sub(planet.pos).normalize()
          const want = w.clone().addScaledVector(d, -w.dot(d)).normalize()
          game.footView.copy(want)
          game.footForward.copy(want)
          game.input.stickY = 1
          game.updateFoot(1 / 60)
        }
        game.input.stickY = 0
        const d = game.pos.clone().sub(planet.pos).normalize()
        return { gap: d.angleTo(w) * R - big.r, r: big.r }
      },
      plazaCap: () => {
        const c = game.colonyHere()
        return Boolean(c?.core?.getObjectByName('plaza-cap')) && Boolean(c?.core?.getObjectByName('plaza-skirt'))
      },
      warWith: (fac: string) => {
        const r = game.relOf(fac as OriginId)
        r.known = true
        r.rel = -70
        r.cool = 0
        game.openDiplo()
        return [...document.querySelectorAll('#diplo-list button')].map((b) => b.textContent)
      },
      hurtShip: (dmg: number) => {
        game.hurtPlayer(dmg)
        return game.shipShake
      },
      vitals: () => ({ hp: game.hp, hpMax: game.hpMax, hull: game.hull, hullMax: game.hullMax, label: document.getElementById('hull-lbl')?.textContent ?? '' }),
      setHp: (n: number) => {
        game.hp = n
      },
      repairNow: () => game.repairShip(),
      footHurtNow: (n: number) => game.footHurt(n),
      footHealNow: (sec: number) => {
        game.hitCd = 0
        for (let i = 0; i < sec * 10; i++) game.footHeal(0.1, 0)
        return game.hp
      },
      god: (on: boolean) => {
        game.god = on
      },
      setHullFrac: (k: number) => {
        game.hull = game.hullMax * k
      },
      solar: () => ({ gain: game.solarGain, heat: game.heat }),
      solarCharge: (seconds: number, altK: number) => {
        game.layoutUniverse('gunes')
        game.mode = 'map'
        game.layer = 'ship'
        const sun = game.planets.find((p) => p.def.heat)
        if (!sun) return null
        game.pos.copy(sun.pos).add(new Vector3(0, sun.def.radius * (1 + altK), 0))
        game.vel.set(0, 0, 0)
        game.hull = game.hullMax
        game.shield = game.shieldMax
        const e0 = game.energy
        for (let i = 0; i < Math.round(seconds * 60) && game.hull > 15; i++) game.applyHeat(1 / 60)
        return { gained: game.energy - e0, hull: game.hull, shield: game.shield, heat: game.heat }
      },
      coreGap: () => {
        const planet = game.footPlanet
        const c = planet ? game.colonyHere(planet) : null
        if (!planet || !c) return -1
        return game.arc(game.worldDir(c.dir, planet, new Vector3()), game.pos.clone().sub(planet.pos).normalize(), planet.def.radius)
      },
      villageVisible: (id: string) => Boolean(game.planets.find((p) => p.def.id === id)?.village?.visible),
      partCost: (tier: number) => game.partCost(tier),
      forceRaid: () => {
        game.raidT = 0
        game.raidTick(0.016)
        return game.raid ? { ...game.raid } : null
      },
      raidInfo: () => (game.raid ? { ...game.raid } : null),
      spawnTrainers: (n: number) => {
        game.spawnHomePatrols(n)
        game.homePatrols += n
      },
      homeSmallFleets: () => game.fleets.filter((f) => f.small).length,
      roles: () => game.enemies.filter((e) => e.alive).map((e) => e.role ?? (e.giant ? 'dev' : 'normal')),
      cockpitFire: () => {
        game.camMode = 'cockpit'
        game.applyPresentation()
        game.firePrimary()
        return [...game.ckFire]
      },
      beaconCount: () => document.querySelectorAll('#beacons > *').length,
      tutorial: (gates: boolean, brief: boolean) => {
        game.testGates = gates
        game.testBrief = brief
        // Eski testler gemide başlar: eğitim kapıları kapalıysa evdeki yaya başlangıçtan gemiye bin.
        if (!gates && game.layer === 'foot' && game.mode === 'map') {
          game.board()
          game.fading = false
        }
      },
      briefingOn: () => game.briefing,
      briefDbg: () => ({ p: game.briefPending, t: game.briefT, guide: game.save.settings.guide, tb: game.testBrief, mode: game.mode, enc: Boolean(game.encounter), fading: game.fading, en: game.enemies.filter((e) => e.alive).length, photo: game.photo }),
      closeBriefing: () => game.closeBriefing(),
      noTalk: (on: boolean) => {
        game.noTalk = on
      },
      clearFleetsNow: () => {
        game.clearFleets()
        game.encounter = null
        document.getElementById('encounter')?.classList.add('hidden')
      },
      toDeposit: () => {
        const planet = game.footPlanet
        const d = planet?.deposits.find((x) => x.left > 0)
        if (!planet || !d) return null
        // Yatağın biraz yanına koy (dünya yönü = yerel yön × gezegen dönüşü).
        const w = d.dir.clone().applyQuaternion(planet.mesh.quaternion)
        const side = new Vector3(0, 1, 0).cross(w)
        if (side.lengthSq() < 1e-6) side.set(1, 0, 0)
        w.addScaledVector(side.normalize(), 1.5 / planet.def.radius).normalize()
        game.pos.copy(planet.pos).addScaledVector(w, planet.def.radius + game.footAlt)
        return { kind: d.kind, left: d.left, near: Boolean(game.nearDeposit(planet)) }
      },
      mineHit: () => {
        const planet = game.footPlanet
        if (!planet) return null
        const ok = game.mineDeposit(planet)
        return { ok, ore: game.ore, crystal: game.crystal }
      },
      encounterNow: (fac: string) => {
        if (game.layer !== 'ship') game.board()
        shipForward(game.quat, vA)
        const f = game.spawnFleet(2, 0.6, game.pos.clone().addScaledVector(vA, 20), 'hunt')
        f.faction = fac as OriginId
        game.openEncounter(f)
        return Boolean(game.encounter)
      },
      encounterPick: (c: string) => {
        game.encounterChoose(c as Choice)
        return { open: Boolean(game.encounter), mode: game.mode, fights: game.enemies.filter((e) => e.alive).length }
      },
      relOf: (fac: string) => ({ ...game.relOf(fac as OriginId), stance: stance(game.relOf(fac as OriginId)) }),
      diploOpen: () => {
        game.openDiplo()
        return document.querySelectorAll('#diplo-list .diplo-card').length
      },
      vassalTry: (fac: string, mine: number) => {
        // Test: oyuncuya sahte koloni sayısı vermek yerine ilişkiyi doğrudan dener.
        const r = game.relOf(fac as OriginId)
        r.known = true
        r.cool = 0
        r.rel = 40
        const real = game.colonyCount
        game.colonyCount = () => mine
        game.renderDiplo()
        const btn = [...document.querySelectorAll<HTMLButtonElement>('#diplo-list button')].find((b) => b.textContent?.startsWith('Sömürge yap'))
        const rnd = Math.random
        Math.random = () => 0
        btn?.click()
        Math.random = rnd
        game.colonyCount = real
        return { found: Boolean(btn), disabled: btn?.disabled ?? null, vassal: Boolean(r.vassal), stance: stance(r) }
      },
      diploTick: (sec: number) => {
        game.tickDiplo(sec)
        return { energy: game.energy, ore: game.ore }
      },
      photo: (on: boolean) => {
        if (on) game.openPhoto()
        else game.closePhoto()
        return { photo: game.photo, body: document.body.classList.contains('photo') }
      },
      questGo: (id: string) => game.questStart(QUESTS.findIndex((q) => q.id === id), true),
      questIds: () => QUESTS.map((q) => q.id),
      setRes: (energy: number, ore: number, crystal: number) => {
        game.energy = energy
        game.ore = ore
        game.crystal = crystal
      },
      partsInfo: () => ({ up: { ...game.up }, parts: [...game.parts], hullMax: game.hullMax, shieldMax: game.shieldMax, weaponMul: game.weaponMul, engineMul: game.engineMul, stealthMul: game.stealthMul, ore: game.ore, crystal: game.crystal, energy: game.energy, fx: Boolean(game.visual?.root.getObjectByName('parts-fx')) }),
      buyPart: (slot: string, pick: number) => {
        const opts = nextOptions(game.originId, slot as UpId, game.up[slot as UpId])
        const part = opts[Math.min(pick, opts.length - 1)]
        return part ? game.buy(slot as UpId, part.id) : false
      },
      openUpgradesNow: () => {
        game.mode = 'upgrade'
        game.renderUpgrades()
      },
      useSkill: () => {
        if (game.footPlanet) game.useSkill(game.footPlanet)
        return { cd: game.skillCd, t: game.skillT }
      },
      skillReset: () => {
        game.skillCd = 0
      },
      colonyOrder: (o: string) => game.setColonyOrder(o as ColonyOrder),
      squadOrder: (o: string) => game.setSquadOrder(o as SquadOrder),
      groundInfo: () => ({
        hunters: game.units.filter((u) => u.alive && u.hunter).length,
        guards: game.units.filter((u) => u.alive && u.guard).length,
        strafe: Boolean(game.strafe),
        squad: game.units.filter((u) => u.alive && u.squad).map((u) => ({ kind: u.kind, d: game.footPlanet ? game.arc(u.dir, game.pos.clone().sub(game.footPlanet.pos).normalize(), game.footPlanet.def.radius) : -1 })),
      }),
      strafeNow: () => {
        game.strafeT = 0
        return true
      },
      questNowText: () => document.getElementById('q-now')?.textContent ?? '',
      skillBannerText: () => (document.getElementById('skill-banner')?.classList.contains('hidden') ? '' : document.getElementById('skill-banner')?.textContent ?? ''),
      fleetMeet: (fac: string) => {
        // Bu ırkın bir filosunu yanına getir (karşılaşma ya da doğrudan savaş).
        game.spawnFleet(3, 1, game.pos.clone().add(new Vector3(0, 0, -60)), 'hunt')
        const f = game.fleets[game.fleets.length - 1]
        if (f) {
          f.faction = fac as OriginId
          f.talked = false
          f.scout = false
        }
        return Boolean(f)
      },
      encounterOpen: () => Boolean(game.encounter),
      ordersOpen: (v: boolean) => game.toggleOrders(v),
      ordersHtml: () => game.dom.orderList.innerHTML.length,
      orderSpots: () => {
        const planet = game.footPlanet
        const c = game.colonyHere(planet)
        if (!planet || !c) return null
        const core = game.worldDir(c.dir, planet, new Vector3())
        const R = planet.def.radius
        return game.units.filter((u) => u.alive && !u.invader && !u.squad && u.colonyId === c.planetId).map((u) => ({ d: game.arc(u.dir, core, R), g: u.goal ? game.arc(u.goal, core, R) : -1 }))
      },
      capOf: () => Object.values(game.colonies).map((c) => (c ? { id: c.planetId, cap: game.capOf(c), base: settlerCap(c.level, c.turrets.length) } : null)),
      spawnScout: () => {
        const f = game.spawnScout()
        return { id: f.id, faction: f.faction, dist: f.pos.distanceTo(game.pos) }
      },
      fallTest: (id: string, alt: number, n = 4) => {
        const planet = game.planets.find((p) => p.def.id === id)
        if (!planet) return null
        const at = planet.pos.clone().add(new Vector3(0, planet.def.radius + alt, 0))
        let live = 0
        for (let k = 0; k < 5 && !live; k++) live = game.crewFall(at, 'mars', n)
        return { live, fallen: game.fallen.length }
      },
      invaders: () => game.units.filter((u) => u.alive && u.invader).map((u) => ({ hull: u.hull, max: u.hullMax, faction: u.faction })),
      dfInfo: () => ({ on: game.darkForestOn, cine: Boolean(game.cine), title: document.getElementById('cine-title')?.textContent ?? '', cap: document.getElementById('cine-cap')?.textContent ?? '' }),
      darkForestNow: () => game.darkForest(),
      setDarkForest: (on: boolean) => {
        game.darkForestOn = on
      },
      scanReport: () => ({ shown: !document.getElementById('scan-panel')?.classList.contains('hidden'), text: document.getElementById('scan-panel')?.textContent ?? '', exposed: game.exposedT, vis: game.vis }),
      lockToggle: () => {
        game.toggleLock()
        return { lock: game.lockOn, target: Boolean(game.pickedTarget?.alive) }
      },
      speedNow: () => ({ speed: game.vel.length(), fwd: game.vel.dot(new Vector3(0, 0, -1).applyQuaternion(game.quat)) }),
      wellMerge: () => {
        const e = game.enemies.find((x) => x.alive)
        const slot = game.enemyWells.find((w) => !w.alive) ?? game.enemyWells[0]
        if (!e || !slot) return null
        game.wellPos.copy(game.pos).add(new Vector3(0, 0, -60))
        game.wellLife = 4.6
        game.wellMesh.visible = true
        game.wellMesh.position.copy(game.wellPos)
        slot.owner = e
        slot.pos.copy(game.wellPos).add(new Vector3(6, 0, 0))
        slot.life = 3
        slot.size = 1
        slot.alive = true
        slot.mesh.visible = true
        const before = slot.size ?? 1
        for (let i = 0; i < 10; i++) game.updateWell(1 / 60)
        return { before, after: slot.size ?? 1, life: slot.life, alive: slot.alive }
      },
      launchNow: () => {
        game.launchT = 0
        const n0 = game.fleets.length
        game.botLaunch(0.01)
        return { added: game.fleets.length - n0, factions: game.fleets.map((f) => f.faction ?? '') }
      },
      crew: (want?: number | null) => {
        if (want !== undefined) game.squadWant = want
        return { cap: game.crewCap(), want: game.squadWant }
      },
      cmdStrip: () => ({ shown: !document.getElementById('cmd-strip')?.classList.contains('hidden'), text: document.getElementById('cmd-strip')?.textContent ?? '', buttons: document.querySelectorAll('#cmd-strip button').length }),
      escortAiInfo: () => game.escortAi.map((a) => ({ target: Boolean(a.target?.alive), side: a.side })),
      garibanInfo: () => ({ planet2: game.questPlanet2, fleets: game.fleets.filter((f) => f.gariban).map((f) => ({ planet: f.gariban, count: f.count, dist: f.pos.distanceTo(game.pos) })), fight: game.garibanFight }),
      flyToGariban: (gap: number) => {
        const f = game.fleets.find((x) => x.gariban)
        if (!f) return false
        vA.subVectors(game.pos, f.pos).normalize()
        game.pos.copy(f.pos).addScaledVector(vA, gap)
        game.vel.set(0, 0, 0)
        return true
      },
      scoutInfo: () => game.fleets.filter((f) => f.scout).map((f) => ({ state: f.state, dist: f.pos.distanceTo(game.pos), revealed: f.revealed })),
      flyToScout: (gap: number) => {
        const f = game.fleets.find((x) => x.scout)
        if (!f) return false
        vA.subVectors(game.pos, f.pos).normalize()
        game.pos.copy(f.pos).addScaledVector(vA, gap)
        game.vel.set(0, 0, 0)
        game.vis = 0
        return true
      },
      homeId: () => game.homePlanetId(),
      footKids: () => (game.footPlanet ? game.footPlanet.mesh.children.map((c) => `${c.name || c.type}:${c.visible}:${c.children.length}`) : []),
      hideKid: (i: number) => {
        const c = game.footPlanet?.mesh.children[i]
        if (c) c.visible = false
      },
      counts: () => ({ floats: game.floats.length, booms: game.booms.length, units: game.units.length, alive: game.units.filter((u) => u.alive).length, feed: game.feedItems.length, dom: document.querySelectorAll('*').length, scene: game.scene.children.length, map: game.mapRoot.children.length }),
      skipRender: (on: boolean) => {
        game.skipRender = on
      },
      gpuInfo: () => ({ ...game.renderer.info.memory, programs: game.renderer.info.programs?.length ?? 0 }),
      selLook: (which: 'cherub' | 'gariban' | 'boss' | null) => {
        if (game.selOverride) game.selOverride.root.removeFromParent()
        game.selOverride = which ? buildCreature(which === 'cherub' ? CHERUB_LOOK : which === 'boss' ? GARIBAN_BOSS_LOOK : GARIBAN_LOOK) : null
        if (game.selOverride) game.scene.add(game.selOverride.root)
      },
      selAttack: (p: number, yaw = 0) => {
        game.selAttackP = p
        game.selYaw = yaw
        game.selSpin = 0
        game.selDrag = true
      },
      walkQuest: (n: number) => {
        game.input.stickY = 1
        for (let i = 0; i < n; i++) {
          game.updateFoot(1 / 60)
          game.questTick(1 / 60)
        }
        game.input.stickY = 0
        return { id: game.quest().id, walk: game.questWalk }
      },
      setStick: (x: number, y: number) => {
        game.input.stickX = x
        game.input.stickY = y
      },
      shipFwd: () => {
        const v = new Vector3(0, 0, -1).applyQuaternion(game.quat)
        return [v.x, v.y, v.z]
      },
      loreOn: () => document.getElementById('lore-card')?.classList.contains('on') ?? false,
      discovered: () => game.discovered.map((d) => d.id),
      feedCount: () => game.feedItems.length,
      hitmarkOn: () => document.getElementById('hitmark')?.classList.contains('on') ?? false,
      weakenCore: (hull: number) => {
        const c = game.colonyHere()
        if (!c) return false
        c.hull = Math.min(c.hull, hull)
        return true
      },
      wildPlanet: () => {
        const p = game.planets.find((x) => x.def.landable !== false && !x.def.heat && !game.colonies[x.def.id] && !game.cleared.has(x.def.id) && !x.def.home)
        return p ? p.def.id : null
      },
      placeTurret: () => game.placeTurret(),
      baseAction: () => game.baseAction(),
      callWave: () => game.callWave(),
      selProbeOff: () => {
        return 0
      },
      selProbe: () => {
        const rig = game.selCreatures[game.originId]
        const a = rig ? rig.root.position.clone().project(game.camera) : null
        const b = game.visual.root.position.clone().project(game.camera)
        return { cam: game.camera.position.toArray(), fov: game.camera.fov, view: game.camera.view, creature: a && [a.x, a.y, a.z], ship: [b.x, b.y, b.z], shipPos: game.visual.root.position.toArray(), shipScale: game.visual.root.scale.x, vis: game.visual.root.visible }
      },
      screenOf: () => {
        const v = game.pos.clone().project(game.camera)
        return { x: v.x, y: v.y }
      },
      stepGround: (n: number, dt = 1 / 60) => {
        for (let i = 0; i < n; i++) {
          game.clockT += dt
          game.updatePlanets(dt)
          if (game.layer === 'foot') game.updateFoot(dt)
          // Gerçek döngüdeki gibi: nüfus büyümesi ve koloni geliri accrueIncome'da işler.
          game.accrueIncome(dt)
        }
        return { hull: game.hull, shield: game.shield, alive: game.units.filter((x) => x.alive && game.hostileToPlayer(x.faction)).length }
      },
      faceNearest: () => {
        const planet = game.footPlanet
        if (!planet) return 0
        let best: Vector3 | null = null
        let bd = 1e9
        for (const i of game.units) {
          if (!i.alive || !game.hostileToPlayer(i.faction)) continue
          const d = i.root.position.distanceTo(game.pos)
          if (d < bd) {
            bd = d
            best = i.dir
          }
        }
        if (!best) return 0
        vA.copy(game.pos).sub(planet.pos).normalize()
        game.footForward.copy(best).addScaledVector(vA, -vA.dot(best))
        if (game.footForward.lengthSq() < 1e-9) return bd
        game.footForward.normalize()
        return bd
      },
      approachLocal: (gap = 2) => {
        const planet = game.footPlanet
        const l = game.locals.find((x) => x.alive)
        if (!planet || !l) return false
        const R = planet.def.radius
        const side = new Vector3().crossVectors(l.home, AXIS_X)
        if (side.lengthSq() < 1e-6) side.crossVectors(l.home, AXIS_Y)
        side.normalize()
        const phi = gap / R
        const d = l.home.clone().multiplyScalar(Math.cos(phi)).addScaledVector(side, Math.sin(phi)).normalize()
        game.pos.copy(planet.pos).addScaledVector(d, R + game.footAlt)
        game.footForward.copy(l.home).addScaledVector(d, -d.dot(l.home)).normalize()
        return true
      },
      punch: () => {
        game.punchCd = 0
        game.input.mouseDown = true
        game.updateFoot(1 / 60)
        game.input.mouseDown = false
        return game.units.filter((x) => x.alive && game.hostileToPlayer(x.faction)).length
      },
      groundOverlap: () => {
        const planet = game.footPlanet
        if (!planet) return 0
        const pts: { p: Vector3; r: number }[] = [{ p: game.pos.clone(), r: 0.8 }]
        for (const l of game.locals) if (l.alive) pts.push({ p: l.root.position.clone(), r: 0.8 })
        for (const i of game.units) if (i.alive) pts.push({ p: i.root.position.clone(), r: i.spec.radius })
        let worst = 0
        for (let a = 0; a < pts.length; a++) {
          for (let b = a + 1; b < pts.length; b++) {
            const gap = pts[a].p.distanceTo(pts[b].p)
            worst = Math.max(worst, pts[a].r + pts[b].r - gap)
          }
        }
        return worst
      },
      landOn: (kind: 'small' | 'large') => {
        const planet = game.planets.find((p) => p.def.kind === kind)
        if (!planet) return false
        game.fadeToken++
        game.fading = false
        game.ending = false
        game.dom.fade.classList.remove('on')
        game.mode = 'map'
        game.layer = 'ship'
        game.holdPose = false
        // Yerliler kalıcı ve kamplarında yaşar: test, kampın yakınına iner (gerçek oyunda nereye inersen oraya).
        const pop = game.ensurePop(planet)
        const up = new Vector3(0, 1, 0)
        if (pop.some((l) => l.alive)) game.offsetDir(game.worldDir(pop[0].camp, planet, new Vector3()), 0.5, 12, planet.def.radius, up)
        game.pos.copy(planet.pos).addScaledVector(up, planet.def.radius + 14)
        game.vel.set(0, 0, 0)
        game.applyPresentation()
        return game.land()
      },
      board: () => game.board(),
      measureHop: (kind: 'small' | 'large') => {
        const planet = game.planets.find((p) => p.def.kind === kind)
        if (!planet) return 0
        game.mode = 'map'
        game.layer = 'ship'
        game.holdPose = false
        game.pos.copy(planet.pos).add(new Vector3(0, planet.def.radius + 14, 0))
        game.vel.set(0, 0, 0)
        if (!game.land()) return 0
        game.jumpBuf = planet.def.jump
        let peak = game.footAlt
        for (let i = 0; i < 480; i++) {
          game.updateFoot(1 / 60)
          peak = Math.max(peak, game.footAlt)
          if (i > 8 && game.grounded) break
        }
        return peak
      },
      walk: (sec: number) => {
        const planet = game.footPlanet
        if (!planet) return { angle: 0, alt: 0 }
        const start = game.pos.clone().sub(planet.pos).normalize()
        game.input.keys.add('KeyW')
        const steps = Math.max(1, Math.round(sec * 60))
        for (let i = 0; i < steps; i++) game.updateFoot(1 / 60)
        game.input.keys.delete('KeyW')
        const end = game.pos.clone().sub(planet.pos).normalize()
        const dot = clamp(start.dot(end), -1, 1)
        return { angle: Math.acos(dot), alt: game.pos.distanceTo(planet.pos) - planet.def.radius, pois: game.pois.length }
      },
      setVitals: (hull: number, shield: number, cd1: number, cd2: number) => {
        game.hull = hull
        game.shield = shield
        game.cd1 = cd1
        game.cd2 = cd2
      },
      cycle: () => game.cycleWeapon(),
      setMobile: (on: boolean) => {
        game.mobileCam = on
      },
      simChase: () => {
        game.mode = 'map'
        game.layer = 'ship'
        game.camMode = 'chase'
        game.holdPose = true
        game.pos.set(30, 16, 40)
        game.vel.set(0, 0, -200)
        quatFromForward(game.quat, vA.set(0, 0, -1))
        game.visual.root.position.copy(game.pos)
        game.visual.root.quaternion.copy(game.quat)
        game.snapCamera = true
        const step = (n: number) => {
          for (let i = 0; i < n; i++) {
            game.pos.addScaledVector(game.vel, 1 / 60)
            game.visual.root.position.copy(game.pos)
            game.updateCamera(1 / 60)
          }
        }
        step(50)
        qA.setFromAxisAngle(AXIS_Y, 1.5)
        game.quat.multiply(qA)
        game.vel.set(0, 0, -1).applyQuaternion(game.quat).multiplyScalar(200)
        step(36)
        game.camera.updateMatrixWorld(true)
        const ndc = game.pos.clone().project(game.camera)
        return { x: ndc.x, y: ndc.y, z: ndc.z, dist: game.camera.position.distanceTo(game.pos) }
      },
      simGiant: () => {
        const giant = game.enemies.find((e) => e.alive && e.giant)
        if (!giant) return null
        game.camMode = 'chase'
        game.layer = 'ship'
        shipForward(game.quat, vA)
        giant.pos.copy(game.pos).addScaledVector(vA, 7)
        giant.root.position.copy(giant.pos)
        game.vel.copy(vA).multiplyScalar(150)
        game.snapCamera = true
        for (let i = 0; i < 36; i++) {
          game.pos.addScaledVector(game.vel, 1 / 60)
          giant.pos.addScaledVector(game.vel, 1 / 60)
          giant.root.position.copy(giant.pos)
          game.visual.root.position.copy(game.pos)
          game.updateCamera(1 / 60)
        }
        game.camera.updateMatrixWorld(true)
        const ndc = game.pos.clone().project(game.camera)
        return { x: ndc.x, y: ndc.y, z: ndc.z, dist: game.camera.position.distanceTo(game.pos) }
      },
      strike: (where: 'body' | 'weak') => {
        const pool = game.enemies.filter((e) => e.alive && e.giant)
        const e = where === 'weak' ? pool[0] : pool[1]
        if (!e) return 0
        for (const s of game.shots) if (s.alive) game.killShot(s)
        const before = e.hull + e.shield
        const shot = game.shots.find((s) => !s.alive && s.friendly)
        if (!shot) return 0
        shot.alive = true
        shot.kind = 'laser'
        shot.dmg = 12
        shot.hops = 1
        shot.age = 0.12
        shot.vel.set(0, 0, 0)
        if (where === 'weak' && e.weak) {
          e.root.position.copy(e.pos)
          e.root.updateWorldMatrix(true, true)
          e.weak.getWorldPosition(shot.pos)
        } else shot.pos.copy(e.pos)
        shot.prev.copy(shot.pos)
        shot.mesh.visible = false
        game.updateShots(0.016)
        return before - (e.hull + e.shield)
      },
      dropEnemyGate: () => {
        const enemy = game.enemies.find((item) => item.alive && item.attack === 'gate') ?? game.enemies.find((item) => item.alive)
        if (!enemy) return null
        game.openEnemyGate(enemy)
        const gate = game.enemyGates.find((item) => item.alive)
        if (!gate) return null
        return { to: gate.to, x: gate.pos.x, y: gate.pos.y, z: gate.pos.z }
      },
      swallowGate: () => {
        const gate = game.enemyGates.find((item) => item.alive && item.owner?.alive)
        if (!gate?.owner) return false
        gate.owner.pos.copy(gate.pos)
        const owner = gate.owner
        game.updateGates(0.05)
        return !owner.alive
      },
      enterGate: () => {
        const gate = game.enemyGates.find((item) => item.alive)
        if (!gate) return false
        game.pos.copy(gate.pos)
        game.vel.set(0, 0, 0)
        game.holdPose = false
        game.updateGates(0.05)
        return gate.to
      },
      framePlanet: (kind: 'small' | 'large') => {
        const planet = game.planets.find((p) => p.def.kind === kind)
        if (!planet) return false
        game.mode = 'map'
        game.layer = 'ship'
        game.holdPose = true
        game.camMode = 'chase'
        vA.set(0.15, 0.92, 0.35).normalize()
        game.pos.copy(planet.pos).addScaledVector(vA, planet.def.radius + (kind === 'large' ? 78 : 26))
        game.vel.set(0, 0, 0)
        vB.subVectors(planet.pos, game.pos).normalize()
        quatFromForward(game.quat, vB)
        game.visual.root.position.copy(game.pos)
        game.visual.root.quaternion.copy(game.quat)
        game.snapCamera = true
        game.applyPresentation()
        game.updateCamera(1)
        return true
      },
      frameWorm: () => {
        const worm = game.holes.find((h) => h.kind === 'worm')
        if (!worm) return false
        game.mode = 'map'
        game.layer = 'ship'
        game.holdPose = true
        game.camMode = 'chase'
        game.pos.copy(worm.pos).add(new Vector3(0, 8, 28))
        game.vel.set(0, 0, 0)
        vB.subVectors(worm.pos, game.pos).normalize()
        quatFromForward(game.quat, vB)
        game.visual.root.position.copy(game.pos)
        game.visual.root.quaternion.copy(game.quat)
        game.snapCamera = true
        game.applyPresentation()
        game.updateCamera(1)
        game.refreshHud()
        return worm.to ?? null
      },
      grant: (n: number) => {
        game.addScore(n)
        return [...game.owned]
      },
      heatPulse: (seconds: number) => {
        game.layoutUniverse('gunes')
        game.mode = 'map'
        game.layer = 'ship'
        game.holdPose = true
        const sun = game.planets.find((p) => p.def.heat)
        if (!sun) return null
        game.pos.copy(sun.pos).add(new Vector3(0, sun.def.radius + 70, 0))
        game.vel.set(0, 0, 0)
        game.hull = 100
        game.shield = 60
        const before = game.hull + game.shield
        const steps = Math.round(seconds * 60)
        for (let i = 0; i < steps; i++) game.applyHeat(1 / 60)
        return { loss: before - (game.hull + game.shield), hull: game.hull, shield: game.shield, heat: game.heat }
      },
      landId: (id: string) => {
        game.layoutUniverse(game.universeId)
        const planet = game.planets.find((p) => p.def.id === id)
        if (!planet) return false
        game.fadeToken++
        game.fading = false
        game.mode = 'map'
        game.layer = 'ship'
        game.holdPose = false
        game.pos.copy(planet.pos).add(new Vector3(0, planet.def.radius + 20, 8))
        game.vel.set(0, 0, 0)
        game.applyPresentation()
        return game.land()
      },
      frameBase: (id: string, arc = 40, alt = 12) => {
        const planet = game.planets.find((p) => p.def.id === id)
        const c = game.colonies[id]
        if (!planet || !c) return false
        game.mode = 'map'
        game.layer = 'ship'
        game.footPlanet = null
        game.holdPose = true
        game.camMode = 'chase'
        const core = game.worldDir(c.dir, planet, new Vector3())
        const d = game.offsetDir(core, 1.1, arc, planet.def.radius, new Vector3())
        game.pos.copy(planet.pos).addScaledVector(d, planet.def.radius + alt)
        game.vel.set(0, 0, 0)
        vB.copy(planet.pos).addScaledVector(core, planet.def.radius).sub(game.pos).normalize()
        quatFromForward(game.quat, vB)
        game.visual.root.position.copy(game.pos)
        game.visual.root.quaternion.copy(game.quat)
        game.snapCamera = true
        game.applyPresentation()
        game.updateCamera(1)
        return true
      },
      frameBody: (id: string) => {
        const planet = game.planets.find((p) => p.def.id === id)
        if (!planet) return false
        game.mode = 'map'
        game.layer = 'ship'
        game.holdPose = true
        game.camMode = 'chase'
        vA.set(0.2, 0.72, 0.55).normalize()
        game.pos.copy(planet.pos).addScaledVector(vA, planet.def.radius * 1.85)
        game.vel.set(0, 0, 0)
        vB.subVectors(planet.pos, game.pos).normalize()
        quatFromForward(game.quat, vB)
        game.visual.root.position.copy(game.pos)
        game.visual.root.quaternion.copy(game.quat)
        game.snapCamera = true
        game.applyPresentation()
        game.updateCamera(1)
        game.refreshHud()
        return true
      },
      frameSolar: () => {
        game.layoutUniverse('gunes')
        game.mode = 'map'
        game.layer = 'ship'
        game.holdPose = true
        game.camMode = 'chase'
        const earth = game.planets.find((p) => p.def.id === 'dunya')
        const focus = earth ? earth.pos : new Vector3()
        game.pos.copy(focus).add(new Vector3(-900, 1400, 1300))
        game.vel.set(0, 0, 0)
        vB.copy(focus).sub(game.pos).normalize()
        quatFromForward(game.quat, vB)
        game.visual.root.position.copy(game.pos)
        game.visual.root.quaternion.copy(game.quat)
        game.snapCamera = true
        game.applyPresentation()
        game.updateCamera(1)
        game.refreshHud()
        return true
      },
      rig: () => ({
        legL: game.walkerRig.legL.rotation.x,
        legR: game.walkerRig.legR.rotation.x,
        armL: game.walkerRig.armL.rotation.x,
        armR: game.walkerRig.armR.rotation.x,
      }),
      snapCam: () => {
        game.snapCamera = true
        game.updateCamera(1)
      },
      faceDot: () => {
        const forward = new Vector3(0, 0, 1).applyQuaternion(game.walker.quaternion)
        return forward.dot(game.footForward.clone().normalize())
      },
      behind: () => {
        const back = game.footForward.clone().negate().normalize()
        const off = game.camera.position.clone().sub(game.walker.position).normalize()
        return off.dot(back)
      },
      anchorY: (id: string) => {
        const planet = game.planets.find((p) => p.def.id === id)
        return planet ? planet.pos.y : null
      },
      spinPlanets: (steps: number) => {
        const before = game.planets.find((p) => p.def.kind === 'small')
        const y0 = before ? before.anchor.y : 0
        const p0 = before ? before.pos.clone() : new Vector3()
        for (let i = 0; i < steps; i++) {
          game.clockT += 1 / 60
          game.updatePlanets(1 / 60)
        }
        const after = game.planets.find((p) => p.def.kind === 'small')
        return { y: after?.pos.y ?? 0, y0, drift: after ? after.pos.distanceTo(p0) : 0, anchor: y0 }
      },
      beacons: () => document.querySelectorAll('#beacons .beacon').length,
      setRoute: (id: string) => {
        game.route = { kind: 'planet', id, system: game.universeId }
        game.paintRoute()
        return game.routeLine.visible
      },
      routeOn: () => game.routeLine.visible,
      waypointNow: () => {
        const w = game.waypoint()
        return w ? { x: w.x, y: w.y, z: w.z } : null
      },
      punchPose: () => {
        game.punchT = 0.18
        game.poseWalker()
        return game.walkerRig.armR.rotation.x
      },
      ambushNow: () => {
        const before = game.fleets.length
        game.raiseAmbush()
        return game.fleets.length > before
      },
      showTouch: (on: boolean) => {
        document.body.classList.toggle('force-touch', on)
      },
      pressAct: (name: 'land' | 'jump' | 'punch' | 'weapon', on: boolean) => {
        if (name === 'land') game.input.touchLand = on
        if (name === 'jump') game.input.touchJump = on
        if (name === 'punch') game.input.touchPunch = on
        if (name === 'weapon') game.input.touchWeapon = on
      },
      pick: (id: OriginId) => {
        game.showShip(id)
        if (game.mode === 'select') game.renderSelect()
      },
      confirm: () => game.startRun(),
      cast: (slot: 1 | 2) => game.tryAbility(slot),
      jump: (id: UniId) => game.transit(id),
      ownerWell: () => {
        const e = game.enemies.find((x) => x.alive && x.attack === 'well') ?? game.enemies.find((x) => x.alive)
        if (!e) return null
        game.openEnemyWell(e)
        const well = game.enemyWells.find((w) => w.owner === e)
        return { found: Boolean(well), dist: well ? well.pos.distanceTo(e.pos) : -1, giant: e.giant }
      },
      ownerNear: (gap: number) => {
        const well = game.enemyWells.find((w) => w.alive && w.owner?.alive)
        if (!well || !well.owner) return null
        well.owner.pos.copy(well.pos).add(new Vector3(gap, 0, 0))
        well.owner.vel.set(0, 0, 0)
        return true
      },
      stepCombat: (n: number, dt = 1 / 60) => {
        for (let i = 0; i < n && game.mode === 'combat'; i++) {
          game.clockT += dt
          game.updateCombat(dt)
        }
        return game.mode
      },
      ownerAlive: () => game.enemies.some((x) => x.alive && x.attack === 'well'),
      dropEnemyWell: () => {
        const enemy = game.enemies.find((item) => item.alive)
        if (!enemy) return false
        const slot = game.enemyWells.find((well) => !well.alive) ?? game.enemyWells[0]
        slot.owner = enemy
        slot.pos.copy(enemy.pos)
        slot.life = 3.4
        slot.alive = true
        slot.mesh.visible = true
        slot.mesh.position.copy(slot.pos)
        return true
      },
      parkPlayerInOwnWell: () => {
        game.wellPos.copy(game.pos)
        game.wellLife = 4.6
        game.wellMesh.visible = true
        game.wellMesh.position.copy(game.wellPos)
      },
      skipIntro: () => game.skipIntro(),
      start: () => game.startRun(),
      setIntroTime: (t: number) => {
        game.mode = 'intro'
        game.introT = 0
        game.lineShown = -1
        game.bangPlayed = true
        game.resetIntroParticles()
        game.diskMat.uniforms.uAlpha.value = 0
        while (game.introT < t - 0.001) game.updateIntro(Math.min(0.05, t - game.introT))
        game.applyPresentation()
      },
      place: (x: number, y: number, z: number) => {
        game.fadeToken++
        game.fading = false
        game.ending = false
        game.dom.fade.classList.remove('on')
        game.holdPose = true
        game.mode = 'map'
        game.pos.set(x, y, z)
        game.vel.set(0, 0, 0)
        game.faceOrigin()
        game.visual.root.position.copy(game.pos)
        game.visual.root.quaternion.copy(game.quat)
        game.snapCamera = true
        game.mapRoot.visible = true
        game.combatRoot.visible = false
        game.hideControls()
        game.dom.toast.textContent = ''
        game.dom.prompt.textContent = ''
        game.toastT = 0
        game.applyPresentation()
      },
      hold: (on: boolean) => {
        game.holdPose = on
      },
      faceOrigin: () => game.faceOrigin(),
      setVis: (v: number) => {
        game.vis = v
      },
      engage: () => {
        if (game.mode !== 'map') {
          game.mode = 'map'
          game.applyPresentation()
        }
        if (game.layer !== 'ship') game.board()
        shipForward(game.quat, vA)
        const fleet = game.spawnFleet(3, 2, game.pos.clone().addScaledVector(vA, 60), 'hunt')
        game.beginCombat(fleet)
      },
      engageAs: (fac: string, count = 5) => {
        if (game.layer !== 'ship') game.board()
        game.fadeToken++
        game.fading = false
        game.layer = 'ship'
        game.footPlanet = null
        game.mode = 'map'
        shipForward(game.quat, vA)
        const fleet = game.spawnFleet(count, 2, game.pos.clone().addScaledVector(vA, 60), 'hunt')
        fleet.faction = fac as OriginId
        game.beginCombat(fleet)
        return game.enemies.filter((e) => e.alive).map((e) => e.attack)
      },
      wellAtPlayer: () => {
        const e = game.enemies.find((x) => x.alive)
        const slot = game.enemyWells.find((w) => !w.alive) ?? game.enemyWells[0]
        if (!e || !slot) return false
        slot.owner = e
        slot.pos.copy(game.pos)
        slot.life = 3
        slot.alive = true
        slot.mesh.visible = true
        game.updateWell(1 / 60)
        return true
      },
      colonyPlan: (id: string) => {
        const c = game.colonies[id]
        return c ? game.colonyPlan(c) : null
      },
      unitKinds: () => game.units.filter((u) => u.alive && !u.invader).map((u) => `${u.kind}:${u.job ?? ''}`),
      workerDbg: () => {
        const planet = game.footPlanet
        const c = game.colonyHere()
        if (!planet || !c) return null
        const core = game.worldDir(c.dir, planet, new Vector3())
        const w = game.units.find((u) => u.alive && u.kind === 'worker')
        const deps = planet.deposits.filter((d) => d.left > 0).map((d) => Math.round(game.arc(game.worldDir(d.dir, planet, new Vector3()), core, planet.def.radius))).sort((a, b) => a - b).slice(0, 5)
        return { deps, w: w ? { job: w.job, key: w.depKey, toCore: Math.round(game.arc(w.dir, core, planet.def.radius)) } : null }
      },
      posture: (id: string, p: string) => {
        const c = game.colonies[id]
        if (c) game.setPosture(c, p as Posture)
      },
      train: (id: string) => {
        const c = game.colonies[id]
        return c ? game.trainSoldier(c) : false
      },
      trainInfo: (id: string) => {
        const c = game.colonies[id]
        return c ? { q: c.trainQ ?? 0, t: c.trainT ?? 0, trained: c.trained ?? 0, pop: c.pop } : null
      },
      placeTurretKind: (kind: string) => {
        game.placeTurret(kind as TurretKind)
        const c = game.colonyHere()
        return c ? c.turrets.map((t) => `${t.kind ?? 'kara'}${t.lvl ?? 1}`) : []
      },
      commandText: () => {
        game.orderOpen = true
        game.renderOrders()
        const h = document.getElementById('order-list')?.textContent ?? ''
        game.orderOpen = false
        return h
      },
      bombersNow: () => {
        game.bomberT = 0.01
        game.bomberTick(0.02)
        return game.fleets.filter((f) => f.bomber && !f.drone).length
      },
      bombers: () => game.fleets.filter((f) => f.bomber && !f.drone).map((f) => f.count),
      airInfo: () => ({ stage: game.airStage, drones: game.fleets.filter((f) => f.drone).length, kills: game.droneKills, enemies: game.enemies.filter((e) => e.alive && e.drone).length }),
      airStage: (n: number) => {
        game.airStage = n
        if (n > 0) for (const f of game.fleets.filter((x) => x.drone)) game.removeFleet(f)
      },
      aaDbg: () => {
        const c = game.homeColony()
        const planet = c ? game.planetOf(c) : null
        if (!c || !planet) return null
        const t = c.turrets.find((x) => x.kind === 'hava')
        const f = game.fleets.find((x) => x.bomber)
        if (!t || !f) return { t: Boolean(t), f: Boolean(f), mode: game.mode, uni: game.universeId, cu: c.universe }
        const pos = game.surfacePos(game.worldDir(t.dir, planet, new Vector3()), planet, 2.6, new Vector3())
        return { d: Math.round(pos.distanceTo(f.pos)), range: game.aaRange(t), cool: t.cool, alive: t.alive, mode: game.mode, aa: f.root.userData.aa }
      },
      questFlag: (k: string) => game.questFlags.has(k),
      enemyAA: () => {
        // Hedef: en yakın düşman üssü; hava taretleri ve konumları.
        const list = Object.values(game.colonies).filter((c) => c && !game.mine(c) && c.universe === game.universeId)
        return list.map((c) => ({ id: c.planetId, aa: c.turrets.filter((t) => t.alive && t.kind === 'hava').length, kara: c.turrets.filter((t) => t.alive && t.kind !== 'hava').length }))
      },
      flyOverEnemy: (id: string, alt = 40) => {
        const planet = game.planets.find((p) => p.def.id === id)
        const c = game.colonies[id]
        if (!planet || !c) return false
        if (game.layer !== 'ship') game.board()
        game.mode = 'map'
        game.layer = 'ship'
        const up = game.worldDir(c.dir, planet, new Vector3())
        game.pos.copy(planet.pos).addScaledVector(up, planet.def.radius + alt)
        game.vel.set(0, 0, 0)
        game.updateOutpostGuns(0)
        return true
      },
      /** Yörüngeden çekirdeğe sahte roket: önce/sonra can ve yanan parça sayısı. */
      rocketCore: (dmg: number) => {
        game.updateOutpostGuns(0)
        const spot = game.coreSpots.find((x) => game.colonies[x.c.planetId])
        if (!spot) return null
        const before = spot.c.hull
        const shot = { alive: true, friendly: true, pos: spot.pos.clone().addScaledVector(spot.up, -0.5), prev: spot.pos.clone().addScaledVector(spot.up, 3), vel: new Vector3(), age: 0, dmg, kind: 'rocket' as const, hops: 1, mesh: new Mesh() }
        game.hitOutpost(shot as unknown as Shot)
        return { id: spot.c.planetId, before: Math.round(before), after: Math.round(spot.c.hull), burns: game.baseBurns.length }
      },
      coreHull: (id: string) => Math.round(game.colonies[id]?.hull ?? -1),
      /** Yerdeki düşman askerinin yanına roket: patlama + (yanıcıysa) alev. */
      rocketGround: (dmg: number) => {
        const planet = game.focusPlanet ?? game.footPlanet
        if (!planet) return null
        const u = game.units.find((x) => x.alive && game.hostileToPlayer(x.faction) && x.root.position.distanceTo(planet.pos) < planet.def.radius + 5)
        if (!u) return null
        u.hull = Math.max(u.hull, 400)
        const up = u.root.position.clone().sub(planet.pos).normalize()
        const shot = { alive: true, friendly: true, pos: planet.pos.clone().addScaledVector(up, planet.def.radius), prev: new Vector3(), vel: new Vector3(), age: 0, dmg, kind: 'rocket' as const, hops: 1, mesh: new Mesh() }
        const h0 = u.hull
        game.groundBlast(shot as unknown as Shot, planet)
        const h1 = u.hull
        return { h0: Math.round(h0), h1: Math.round(h1), idx: game.units.indexOf(u), fires: game.fires.filter((f) => f.burn).length }
      },
      unitHp: (i: number) => (game.units[i]?.alive ? Math.round(game.units[i].hull) : -1),
      shootAA: () => {
        // Hava tareti noktasından geçen sahte bir mermi: yörüngeden isabet.
        game.updateOutpostGuns(0)
        const spot = game.turretSpots.find((x) => x.t.alive && x.t.kind === 'hava')
        if (!spot) return null
        const shot = { alive: true, friendly: true, pos: spot.pos.clone().addScaledVector(spot.up, -0.5), prev: spot.pos.clone().addScaledVector(spot.up, 3), vel: new Vector3(), age: 0, dmg: 400, kind: 'bolt' as const, hops: 1, mesh: new Mesh() }
        return game.hitOutpost(shot as unknown as Shot)
      },
      planetCard: () => {
        game.cardT = 0
        game.paintPlanetCard(0.1)
        const el = document.getElementById('planet-card')
        return el && !el.classList.contains('hidden') ? el.textContent : null
      },
      oppNow: () => {
        game.oppT = 0
        game.spawnOpp()
        return game.opp ? game.opp.pos.distanceTo(game.pos) : -1
      },
      oppGrab: () => {
        if (!game.opp) return null
        const e0 = game.energy
        game.pos.copy(game.opp.pos)
        game.oppTick(0.016)
        return { gained: game.energy - e0, left: Boolean(game.opp) }
      },
      razeNearestEnemy: () => {
        const c = Object.values(game.colonies).find((x) => x && !game.mine(x) && x.universe === game.universeId)
        const planet = c ? game.planetOf(c) : null
        if (!c || !planet) return null
        const before = game.captured
        game.damageOutpost(c, planet, 1e6, planet.pos.clone(), new Vector3(0, 1, 0))
        return { before, after: game.captured }
      },
      saveNow: () => game.saveGame(true),
      loadNow: () => {
        const g = readGame()
        if (!g) return false
        game.showShip(g.origin as OriginId)
        game.resetRun()
        game.applySaved(g)
        game.mode = 'map'
        return true
      },
      continueVisible: () => !document.getElementById('btn-continue')?.classList.contains('hidden'),
      stateSig: () => ({
        energy: Math.round(game.energy),
        ore: game.ore,
        crystal: game.crystal,
        quest: game.questIdx,
        colonies: Object.values(game.colonies).filter((c) => c && game.mine(c)).map((c) => `${c.planetId}:${c.level}:${c.turrets.length}`).sort().join(','),
        up: JSON.stringify(game.up),
        universe: game.universeId,
      }),
      strandAt: (id: string) => {
        const planet = game.planets.find((p) => p.def.id === id)
        if (!planet) return false
        game.stranded.push({ planetId: id, universe: game.universeId, dir: new Vector3(0, 1, 0), crew: [{ kind: 'guard', hull: 40, hullMax: 70 }, { kind: 'settler', hull: 18, hullMax: 18 }] })
        return true
      },
      squadCount: () => game.squadSize(),
      boardingOpen: () => game.openBoarding(),
      makeSquad: (n: number) => {
        const planet = game.footPlanet
        if (!planet) return 0
        const w = game.pos.clone().sub(planet.pos).normalize()
        for (let i = 0; i < n; i++) {
          const dir = game.offsetDir(w, Math.random() * Math.PI * 2, 2 + Math.random() * 3, planet.def.radius, new Vector3())
          const u = game.makeUnit('settler', game.originId, false, null, planet, dir)
          u.squad = true
        }
        return game.units.filter((u) => u.alive && u.squad).length
      },
      strandedOn: (id: string) => game.stranded.filter((x) => x.planetId === id).reduce((n, x) => n + x.crew.length, 0),
      escortSpotNow: (id: string) => {
        game.baseFocus = { id, t: 14 }
        game.updateOutpostGuns(0)
        const sp = game.escortBaseSpot(0)
        return sp ? sp.pos.distanceTo(game.pos) : null
      },
      trainCmd: (id: string) => {
        const c = game.colonies[id]
        return c ? game.trainCommander(c) : false
      },
      coreTour: () => {
        game.tourDone = false
        return game.coreTour()
      },
      cineOn: () => Boolean(game.cine),
      cineSkip: () => {
        game.cineTap = true
      },
      setPitch: (p: number) => {
        game.lookPitch = p
        game.lookPitchT = p
      },
      flashTest: () => {
        const w = game.walker
        let m: MeshStandardMaterial | null = null
        w.traverse((o) => {
          const mm = (o as Mesh).material as MeshStandardMaterial | undefined
          if (!m && mm && mm.isMeshStandardMaterial) m = mm
        })
        if (!m) return null
        const before = (m as MeshStandardMaterial).emissive.getHex()
        game.flash.flash(w, 0xff3a2a, 0.2)
        game.clearGround()
        return { before, after: (m as MeshStandardMaterial).emissive.getHex() }
      },
      engageNearest: () => {
        const near = game.nearestFleet(10000)
        if (!near) return false
        const small = Boolean(near.fleet.small)
        // Temas: filo oyuncunun önüne alınır (gerçek oyunda filo yaklaşınca başlar).
        near.fleet.pos.copy(game.pos).addScaledVector(new Vector3(0, 0, -1).applyQuaternion(game.quat), 30)
        game.beginCombat(near.fleet)
        return small
      },
      damage: (n: number) => game.hurtPlayer(n),
      wipe: () => {
        for (const e of game.enemies) if (e.alive) game.hurtEnemy(e, 9999)
      },
      setCam: (m: CamMode) => {
        game.camMode = m
        game.snapCamera = true
        game.applyPresentation()
      },
      arrange: () => {
        const spots = [
          [0, 2, -34],
          [-14, 5, -46],
          [13, -2, -40],
        ]
        const base = game.pos.clone()
        game.enemies.forEach((e, i) => {
          const s = spots[i % spots.length]
          e.pos.set(s[0], s[1] - 0.4, s[2] - 18).add(base)
          e.vel.set(0, 0, 0)
          e.alive = true
          e.root.visible = true
        })
        game.pos.copy(base)
        game.vel.set(0, 0, -6)
        game.quat.identity()
        game.visual.root.position.copy(game.pos)
        game.visual.root.quaternion.copy(game.quat)
        game.enemies.forEach((e) => {
          quatFromForward(e.quat, vA.set(0, 0, 1))
          e.root.position.copy(e.pos)
          e.root.quaternion.copy(e.quat)
        })
        game.holdPose = true
        game.snapCamera = true
      },
      volley: () => {
        shipForward(game.quat, vA)
        for (let i = 0; i < 4; i++) {
          vB.copy(game.pos).addScaledVector(vA, 6 + i * 6)
          game.spawnShot(true, vB, vA, 15)
        }
      },
    }
    ;(window as unknown as { __sessiz: typeof api }).__sessiz = api
  }

  private faceOrigin() {
    if (this.pos.lengthSq() < 1) return
    vA.copy(this.pos).negate().normalize()
    quatFromForward(this.quat, vA)
    this.visual.root.quaternion.copy(this.quat)
  }
}

export function boot() {
  const game = new Game()
  game.start()
  return game
}
