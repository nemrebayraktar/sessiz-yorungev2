// Oyunun ortak türleri, sabitleri ve geçici vektörleri (game.ts'den ayrıldı).
import { Euler, Group, LineSegments, Matrix4, Mesh, Points, PointsMaterial, Quaternion, Sprite, SpriteMaterial, Vector3 } from 'three'
import { type Rig } from '../meshes'
import { type OriginId, type PlanetDef, type UniId } from '../origins'
import { type Deposit, type Feature, type PlanetLook } from '../planets'
import { factionName } from '../species'


export const RS = 18
export const MAP_LIMIT = 2600 // en küçük sınır; gerçek sınır evrenin boyuna göre `mapLimit`
export const SKY_RADIUS = 20000 // gökyüzü küresi kamerayla birlikte gider
export const CRUISE_CAP = 215 // savaşta / gövde yakınında hız sınırı (ırkın seyir hızını aşmaz)
export const RADAR_RANGE = 280
/** Tarama menzili. */
export const SCAN_RANGE = 700
export const BANDS = [
  { at: 36, n: 2, threat: 1 },
  { at: 64, n: 3, threat: 2 },
  { at: 88, n: 5, threat: 3 },
] as const

export const LINES: [number, string][] = [
  [0, '13,8 milyar yıl önce…'],
  [5.2, 'Tek bir nokta vardı.\nSonra ışık.'],
  [9.6, 'Uzay açıldı.\nİlk yıldızlar tutuştu.'],
  [14.8, 'Yandılar, söndüler.\nGeriye kara delikler kaldı.'],
  [20.2, 'Galaksiler örüldü.\nSayısız dünya, sayısız uygarlık.'],
  [26.2, 'Karanlık orman:\nkimse konuşmaz. Duyulan, bulunur.'],
  [32.2, 'Bulunan da avlanır.'],
]

export const TIPS = [
  'Yörüngedesin. Motoru yakmak seni görünür kılar.',
  'Parçaları topla. Delik yaklaştıkça dış zaman hızlanır.',
  'Kırmızı filolar gürültüye gelir. Ateş edersen çatışma başlar; uzaklaşırsan kaçabilirsin. I ile konuşursun.',
]

export type Mode = 'intro' | 'title' | 'select' | 'map' | 'combat' | 'upgrade' | 'pause' | 'gameover'
export type UpId = 'hull' | 'shield' | 'weapon' | 'engine' | 'stealth' | 'rocket'
export type FleetState = 'patrol' | 'hunt' | 'search' | 'leave'
/** Seni yere kadar izleyen filo (bölünmeden önceki hâli). */
export type Pursuit = { faction: OriginId; n: number; crew: number; threat: number }
/** Yanına inmiş düşman gemisi ve mürettebatı. */
export type Party = {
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
export type CamMode = 'chase' | 'cockpit'
/** Gerçek savaş: bir ırkın gemi ve askerleriyle başka bir gezegene seferi (karakol kurmak, baskın, eve dönüş).
 *  Asker ve gemi sayıları gerçektir: kaynak üsten düşer, ölen ölür, kalan hedefte kalır ya da eve döner. */
export type Sortie = {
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
export type BrawlSide = { fac: OriginId; n: number; sid: number | null; ldir: Vector3; acc: number; landed: number }
/** Kara çatışması: Garibanlara karşı karakol savaşı, kovalamaca sonrası iki ırk ya da bir üsse baskın. */
export type Brawl = {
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

export type Fleet = {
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
  /** "Bir türle konuş" adımının elçi filosu: savaşta olmayan bir ırktan, seni bulup konuşmak ister. */
  envoy?: boolean
  /** Sen yerdeyken gezegenin üstünde boşta bekleme süresi (uzarsa iner ya da havadan saldırır). */
  idleT?: number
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
export type Loot = {
  alive: boolean
  pos: Vector3
  vel: Vector3
  value: number
  age: number
  mesh: THREEGroup
}

export type Frag = {
  alive: boolean
  angle: number
  radius: number
  y: number
  spin: number
  phase: number
  mesh: THREEGroup
}

export type Enemy = {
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
export const ROCKET_RANGE = 130
/** Yanıcı başlığın yanma süresi (sn). */
export const BURN_TIME = 2

export type ShotKind = 'bolt' | 'homing' | 'goo' | 'laser' | 'pellet' | 'rocket' | 'plasma' | 'chain' | 'flak'

export type Shot = {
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

export type Boom = {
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

export type THREEGroup = Group

export type Planet = { def: PlanetDef; pos: Vector3; mesh: Group; village: Group | null; anchor: Vector3; rate: number; spin: number; spinRate: number; features: Feature[]; look: PlanetLook; deposits: Deposit[] }

export type Local = {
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

export type FinEvent = { kind: 'flip' | 'found' | 'pact' | 'betray'; uid: UniId; a: OriginId; b: OriginId | null; planet: string; color: number }
export type Object3D = import("three").Object3D
export type Vignette = {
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
export type FallState = {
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
export const GARIBAN_CATALOG = [
  'Garibanlar. Galaksinin ilk insanları. Bir zamanlar onlar da yıldızlar arasında uçan bir medeniyet kurdu; savaşlar ve unutuş onu çökertti. Bugün yalnızca gezegen yerlisi olabilecek kadar zekiler: hurdadan alet yapar, kalabalık gezer, yabancıyı kovalarlar.',
  'Her sistemde, kimsenin üs kurmadığı her gezegende yaşarlar. Senin gibi diğer ırklar da bir gezegene karakol kurmadan önce onları yenmek zorundadır; sen ilerlerken onlar da kendi sistemlerinde aynısını yapıyor.',
  'Gariban: tombul, pembe, zayıf. Yakına gelip vurur, vururken homurdanır.',
  'Gariban Ağası: her gezegende bir ya da iki tane. Uzak durur, 2–3 saniyede bir taş atar; gemiyle alçaktan geçersen yerden bile atar. Taşlar az can götürür. Canı yarıya inince çığlık atar; en sert yumruk onu iki vuruşta yıkar. Ağaları düşünce kalan Garibanlar dağılır.',
  'Gezegeni temizleyince B ile karakol kur.',
].join('\n')

/** Ağanın canı: en sert yumruk (Kızıllar, 12 × 1,65 ≈ 20) onu iki vuruşta yıkar. */
export const AGA_HULL = 40

/** Üs dizilimi tuşları: 7 Serbest, 8 Taret önü, 9 Taret arkası, 0 Hücum. */
export const COLONY_KEYS = [
  { key: '7', code: 'Digit7' },
  { key: '8', code: 'Digit8' },
  { key: '9', code: 'Digit9' },
  { key: '0', code: 'Digit0' },
]

export type RouteTarget = { kind: 'planet' | 'worm' | 'hole'; id: string; system: UniId }

export type Gate = {
  alive: boolean
  pos: Vector3
  life: number
  owner: Enemy | null
  to: UniId
  mesh: Group
  brought: boolean
}

export type CineShot = { a0: number; a1: number; d0: number; d1: number; h0: number; h1: number; f0: number; f1: number; side?: number }
export type Bookmark = { pos: Vector3; vel: Vector3; quat: Quaternion }

export type Hole = {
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
export function factionTo(f: OriginId) {
  const n = factionName(f)
  if (/[ıiuü]$/.test(n)) return `${n}na`
  if (/ler$/.test(n)) return `${n}e`
  if (/lar$/.test(n)) return `${n}a`
  return `${n}'a`
}

export const vA = new Vector3()
export const vB = new Vector3()
export const vC = new Vector3()
export const vD = new Vector3()
export const vE = new Vector3()
export const vF = new Vector3()
export const vQ = new Vector3()
export const vR = new Vector3()
export const vS = new Vector3()
export const vT = new Vector3()
export const vU = new Vector3()
export const vV = new Vector3()
export const qF = new Quaternion()
export const eTmp = new Euler()
/** Yayayken varsayılan bakış eğimi (hafif aşağı, karakterin üstünden). */
export const FOOT_PITCH0 = -0.21
export const qA = new Quaternion()
/** Güneş ışığının geldiği uzak nokta (şehir ışıkları gece yüzünde yanar). */
export const SUN_FAR = new Vector3(48, 32, 18).multiplyScalar(1e5)
/** Tek bir MediaQueryList: her karede matchMedia çağırıp yeni nesne üretme. */
export const COARSE = window.matchMedia('(pointer: coarse)')
export const vG = new Vector3()
export const vH = new Vector3()
export const vI = new Vector3()
export const vJ = new Vector3()
export const vK = new Vector3()
export const vL = new Vector3()
export const vM = new Vector3()
export const vH2 = new Vector3()
export const vI2 = new Vector3()
export const vJ2 = new Vector3()
export const vO1 = new Vector3()
export const vO2 = new Vector3()
export const vO3 = new Vector3()
export const vO4 = new Vector3()
export const vO5 = new Vector3()
export const vO6 = new Vector3()
/** Diplomasi kuralları (Diplomasi ekranındaki "Nasıl çalışır?"). */
export const DIPLO_HELP = [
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
export const vO7 = new Vector3()
export const vO8 = new Vector3()
export const vFa = new Vector3()
export const vFb = new Vector3()
export const bX = new Vector3()
export const bY = new Vector3()
export const bZ = new Vector3()
export const qB = new Quaternion()
export const qC = new Quaternion()
export const basis = new Matrix4()
export const WORLD_UP = new Vector3(0, 1, 0)
export const AXIS_X = new Vector3(1, 0, 0)
export const AXIS_Y = new Vector3(0, 1, 0)
export const AXIS_Z = new Vector3(0, 0, 1)

export function clamp(n: number, a: number, b: number) {
  return Math.max(a, Math.min(b, n))
}
export function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t
}
export function smoothstep(e0: number, e1: number, x: number) {
  const t = clamp((x - e0) / (e1 - e0), 0, 1)
  return t * t * (3 - 2 * t)
}
export function fmt(n: number) {
  return Math.floor(n).toLocaleString('tr-TR')
}
export function fmt2(n: number) {
  return n.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}
export function clock(seconds: number) {
  const s = Math.max(0, Math.floor(seconds))
  const pad = (v: number) => v.toString().padStart(2, '0')
  const hh = Math.floor(s / 3600)
  const mm = Math.floor(s / 60) % 60
  const ss = s % 60
  return hh > 0 ? `${hh}:${pad(mm)}:${pad(ss)}` : `${pad(mm)}:${pad(ss)}`
}
/** Yürüyüş yerçekimi: çok alçak yerçekiminde oyun "uçmaya" dönmesin diye taban 7, çok ağırda tavan 22. */
export function footGravity(g: number) {
  return clamp(g, 9, 22)
}
export function timeFactorAt(r: number, rs = RS, curve = 1.65) {
  const safe = Math.max(r, rs + 0.04)
  const gr = Math.sqrt(Math.max(0, 1 - rs / safe))
  return Math.max(0.08, Math.pow(gr, curve))
}
/** Baskın ekibi sınırları ve eşlik gemilerinin kanat düzeni (gemi yerel ekseni; ileri −Z). */
export const SQUAD_HEROES = 3
export const ESCORT_SLOTS: [number, number, number][] = [
  [-5.5, -0.6, -2],
  [5.5, -0.6, -2],
  [-3.2, 1.8, 1],
  [3.2, 1.8, 1],
  [-8.5, 0.8, 3],
  [8.5, 0.8, 3],
]
/** Senin gemin 4 kişi taşır; her eşlik (nakliye) gemisi 5 kişi daha. */
export const SHIP_CREW = 4
export const ESCORT_CREW = 5
export type HitBy = 'player' | 'turret' | 'unit' | 'local'
/** Türkçe yönelme eki: Merkür'e, Ay'a, Titan'a, TRAPPIST-1e'ye. */
export function dative(name: string) {
  const low = name.toLocaleLowerCase('tr')
  const vowels = 'aıoueiöü'
  let last = ''
  for (const ch of low) if (vowels.includes(ch)) last = ch
  const front = 'eiöü'.includes(last)
  const endsVowel = vowels.includes(low[low.length - 1] ?? '')
  return `${name}'${endsVowel ? 'y' : ''}${front ? 'e' : 'a'}`
}
export function quatFromForward(out: Quaternion, forward: Vector3) {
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
export function shipForward(q: Quaternion, out: Vector3) {
  return out.set(0, 0, -1).applyQuaternion(q)
}
export function shipRight(q: Quaternion, out: Vector3) {
  return out.set(1, 0, 0).applyQuaternion(q)
}
export function shipUp(q: Quaternion, out: Vector3) {
  return out.set(0, 1, 0).applyQuaternion(q)
}
export function levelWings(q: Quaternion, dt: number, strength: number) {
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
export function stabilizeFull(q: Quaternion, dt: number) {
  shipForward(q, vE)
  vE.y = 0
  if (vE.lengthSq() < 1e-6) vE.set(0, 0, -1)
  else vE.normalize()
  quatFromForward(qB, vE)
  q.slerp(qB, 1 - Math.exp(-4 * dt))
}
export function distPointSeg(p: Vector3, a: Vector3, b: Vector3) {
  vG.subVectors(b, a)
  const l2 = vG.lengthSq()
  if (l2 < 1e-6) return p.distanceTo(a)
  const t = clamp(vF.subVectors(p, a).dot(vG) / l2, 0, 1)
  return p.distanceTo(vF.copy(a).addScaledVector(vG, t))
}

export function must<T extends HTMLElement>(id: string) {
  const el = document.getElementById(id)
  if (!el) throw new Error(`#${id} yok`)
  return el as T
}
