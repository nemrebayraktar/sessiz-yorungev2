import {
  AdditiveBlending,
  BoxGeometry,
  CapsuleGeometry,
  CircleGeometry,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  type BufferGeometry,
  Group,
  IcosahedronGeometry,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  type Object3D,
  OctahedronGeometry,
  Shape,
  ShapeGeometry,
  SphereGeometry,
  TorusGeometry,
  Box3,
  Raycaster,
  Vector3,
  type Material,
  SRGBColorSpace,
  TextureLoader,
  type Texture,
} from 'three'
import type { Rig, RigStyle } from './meshes'

/* Türlerin yaya gövdeleri. Her tür kendine has: kimi tatlı (koca göbek, kocaman gözler), kimi korkunç.
   Hepsi aynı `Rig` arayüzünü verir (kol, bacak, kafa, kalça); yürüyüş animasyonu `stepRig` değişmeden çalışır.
   Kökün (root) yeri eskisi gibi yüzeyden ~1,05 yukarıdadır; ayakları yere değsin diye gövde `FEET` kadar aşağıda kurulur. */

export type CreatureForm =
  | 'astronaut'
  | 'colonist'
  | 'shade'
  | 'bighead'
  | 'crystal'
  | 'belly'
  | 'sprout'
  | 'golem'
  | 'regal'
  | 'yeti'
  | 'wild'
  | 'gariban'
  | 'garibanBoss'
  | 'cherub'
  | 'goldKey'
  | 'goldKeyBoss'

export type CreatureLook = {
  id: string
  form: CreatureForm
  style: RigStyle
  body?: number
  skin?: number
  leg?: number
  /** Yabani yerliler için gezegen boyuna göre biçim: 'small' sekici, 'mid' sümüklü, 'large' böcek. */
  variant?: 'small' | 'mid' | 'large'
  /** Dünya insanı: erkek ya da kadın astronot (seçim ekranında seçilir; varsayılan erkek). */
  gender?: 'm' | 'f'
}

export const FEET = -1.05

const geoCache = new Map<string, BufferGeometry>()
function cached(key: string, make: () => BufferGeometry) {
  let g = geoCache.get(key)
  if (!g) {
    g = make()
    g.userData.keep = true
    geoCache.set(key, g)
  }
  return g
}
const sph = (r: number, w = 14, h = 10) => cached(`s${r}:${w}:${h}`, () => new SphereGeometry(r, w, h))
const box = (x: number, y: number, z: number) => cached(`b${x}:${y}:${z}`, () => new BoxGeometry(x, y, z))
const cone = (r: number, h: number, s = 8) => cached(`c${r}:${h}:${s}`, () => new ConeGeometry(r, h, s))
const cyl = (a: number, b: number, h: number, s = 10) => cached(`y${a}:${b}:${h}:${s}`, () => new CylinderGeometry(a, b, h, s))
const cap = (r: number, l: number) => cached(`p${r}:${l}`, () => new CapsuleGeometry(r, l, 4, 10))
const tor = (r: number, t: number) => cached(`t${r}:${t}`, () => new TorusGeometry(r, t, 8, 28))
const ico = (r: number, d = 0) => cached(`i${r}:${d}`, () => new IcosahedronGeometry(r, d))
const oct = (r: number) => cached(`o${r}`, () => new OctahedronGeometry(r))

function mat(color: number, opt: { rough?: number; metal?: number; glow?: number; emissive?: number; opacity?: number } = {}) {
  const m = new MeshStandardMaterial({
    color,
    roughness: opt.rough ?? 0.55,
    metalness: opt.metal ?? 0.05,
    emissive: opt.emissive ?? color,
    emissiveIntensity: opt.glow ?? 0.12,
  })
  if (opt.opacity !== undefined) {
    m.transparent = true
    m.opacity = opt.opacity
    m.depthWrite = false
  }
  return m
}

function shine(color: number, boost = 1.6) {
  const m = new MeshBasicMaterial({ color })
  m.color.multiplyScalar(boost)
  m.toneMapped = false
  return m
}

function part(geo: BufferGeometry, material: MeshStandardMaterial | MeshBasicMaterial, x = 0, y = 0, z = 0) {
  const m = new Mesh(geo, material)
  m.position.set(x, y, z)
  return m
}

/** Tatlı göz: beyaz küre, iri bebek, parlak nokta. `look` öne bakar (+z). */
function cuteEye(size: number, iris: number, x: number, y: number, z: number) {
  const g = new Group()
  g.position.set(x, y, z)
  const white = part(sph(size, 14, 12), mat(0xffffff, { rough: 0.2, glow: 0.35 }))
  white.scale.set(1, 1.08, 0.7)
  const pupil = part(sph(size * 0.62, 12, 10), new MeshBasicMaterial({ color: iris }), 0, -size * 0.06, size * 0.5)
  pupil.scale.set(1, 1.1, 0.5)
  const glint = part(sph(size * 0.2, 8, 6), new MeshBasicMaterial({ color: 0xffffff }), size * 0.22, size * 0.24, size * 0.78)
  const glint2 = part(sph(size * 0.1, 6, 6), new MeshBasicMaterial({ color: 0xffffff }), -size * 0.2, -size * 0.2, size * 0.8)
  g.add(white, pupil, glint, glint2)
  return g
}

function blush(x: number, y: number, z: number, r = 0.08) {
  const m = new MeshBasicMaterial({ color: 0xff8fa8, transparent: true, opacity: 0.75, depthWrite: false })
  const b = part(sph(r, 8, 6), m, x, y, z)
  b.scale.set(1.3, 0.7, 0.3)
  return b
}

function smile(width: number, y: number, z: number, color = 0x3a1a24) {
  const g = new Group()
  const m = new Mesh(cached(`smile${width}`, () => new TorusGeometry(width, width * 0.18, 6, 12, Math.PI)), new MeshBasicMaterial({ color }))
  m.rotation.z = Math.PI
  g.position.set(0, y, z)
  g.add(m)
  return g
}

/** Omuz/kalça eklemi: grup eklemde durur, uzuv aşağı sarkar; `stepRig` x ekseninde döndürür. */
function joint(x: number, y: number, z = 0) {
  const g = new Group()
  g.position.set(x, y, z)
  return g
}

type Parts = { hips: Group; head: Group; armL: Group; armR: Group; legL: Group; legR: Group; wiggle: Object3D[] }

function frame(): Parts {
  return { hips: new Group(), head: new Group(), armL: joint(0, 0), armR: joint(0, 0), legL: joint(0, 0), legR: joint(0, 0), wiggle: [] }
}

/* ---------------- Dünya: ayrıntılı uzay giysili insan ----------------
   Panelli beyaz giysi (omuz/dirsek/diz pedleri, eldiven, nervürlü bot), göğüste ışıklı kontrol kutusu,
   iticili sırt çantası ve hortumlar, ayna vizörlü kask (yanlardan yüz ve saç görünür), kask lambaları, arma. */
function astronaut(look: CreatureLook): Parts {
  const p = frame()
  const suit = mat(0xf2f4f8, { rough: 0.5 })
  const seam = mat(0xc6ccd6, { rough: 0.55 })
  const trim = mat(look.body ?? 0x5a86c8, { glow: 0.22 })
  const dark = mat(0x3d4658, { rough: 0.6 })
  const glove = mat(0x8a94a6, { rough: 0.6 })
  const body = part(cap(0.33, 0.34), suit, 0, 0.92, 0)
  body.scale.set(1.12, 1, 0.92)
  const belt = part(tor(0.355, 0.055), dark, 0, 0.74, 0)
  belt.rotation.x = Math.PI / 2
  const buckle = part(box(0.14, 0.08, 0.04), trim, 0, 0.74, 0.34)
  // Göğüs kontrol kutusu: ışıklar ve ekran.
  const chest = part(box(0.34, 0.22, 0.1), seam, 0, 1.02, 0.3)
  const screen = part(box(0.16, 0.08, 0.02), shine(0x7ad7ff, 1.4), -0.05, 1.05, 0.36)
  const ledG = part(sph(0.022, 6, 4), shine(0x6aff8a, 2), 0.09, 1.07, 0.36)
  const ledR = part(sph(0.022, 6, 4), shine(0xff6a5a, 2), 0.09, 1.0, 0.36)
  // Mavi omuz şeridi ve arma.
  const stripeL = part(box(0.08, 0.36, 0.5), trim, -0.36, 1.08, 0)
  const stripeR = part(box(0.08, 0.36, 0.5), trim, 0.36, 1.08, 0)
  const badge = part(cyl(0.07, 0.07, 0.02, 12), trim, -0.2, 1.16, 0.3)
  badge.rotation.x = Math.PI / 2
  // Sırt çantası: iki itici, hortumlar, anten.
  const pack = part(box(0.54, 0.6, 0.28), mat(0xd0d5de, { metal: 0.3 }), 0, 1.0, -0.38)
  const packTop = part(box(0.44, 0.08, 0.24), dark, 0, 1.32, -0.38)
  const nozL = part(cyl(0.06, 0.09, 0.14, 10), dark, -0.16, 0.66, -0.42)
  const nozR = part(cyl(0.06, 0.09, 0.14, 10), dark, 0.16, 0.66, -0.42)
  const glowL = part(sph(0.05, 8, 6), shine(0x8fd0ff, 1.6), -0.16, 0.58, -0.42)
  const glowR = part(sph(0.05, 8, 6), shine(0x8fd0ff, 1.6), 0.16, 0.58, -0.42)
  const hoseL = part(tor(0.16, 0.025), dark, -0.24, 1.18, -0.16)
  hoseL.rotation.y = Math.PI / 2
  const hoseR = part(tor(0.16, 0.025), dark, 0.24, 1.18, -0.16)
  hoseR.rotation.y = Math.PI / 2
  const light = part(sph(0.04, 6, 6), shine(0x7dff9a), 0.2, 1.3, -0.52)
  // Kask: içte yüz ve saç, önde ayna vizör, kenarda lambalar, üstte anten.
  p.head.position.set(0, 1.64, 0)
  const face = part(sph(0.3, 18, 14), mat(look.skin ?? 0xffe1c4, { glow: 0.12 }), 0, -0.02, 0.04)
  const male = look.gender !== 'f'
  const hairM = mat(male ? 0x2e2018 : 0x5a3420, { rough: 0.8 })
  const hair = part(sph(0.31, 16, 10), hairM, 0, male ? 0.11 : 0.08, -0.03)
  hair.scale.set(male ? 1.0 : 1.02, male ? 0.7 : 0.85, male ? 0.95 : 1)
  const fringe = part(box(male ? 0.3 : 0.36, male ? 0.05 : 0.07, 0.1), hairM, 0, male ? 0.22 : 0.2, 0.2)
  fringe.rotation.x = -0.3
  const extra: Mesh[] = []
  if (male) {
    // Kısa saç, kalın kaşlar, belirgin çene ve sakal gölgesi.
    const browM = mat(0x2e2018, { rough: 0.9 })
    const bl = part(box(0.11, 0.025, 0.03), browM, -0.11, 0.09, 0.27)
    bl.rotation.z = 0.12
    const br = part(box(0.11, 0.025, 0.03), browM, 0.11, 0.09, 0.27)
    br.rotation.z = -0.12
    const jaw = part(sph(0.24, 14, 10), mat(look.skin ?? 0xffe1c4, { glow: 0.1 }), 0, -0.14, 0.06)
    jaw.scale.set(1.08, 0.7, 0.95)
    const stubble = part(sph(0.245, 14, 10), mat(0x3a2a20, { rough: 1, opacity: 0.35 }), 0, -0.17, 0.07)
    stubble.scale.set(1.06, 0.55, 0.96)
    const nose = part(sph(0.045, 8, 6), mat(look.skin ?? 0xffe1c4, { glow: 0.1 }), 0, -0.06, 0.32)
    nose.scale.set(0.9, 1.2, 1)
    extra.push(bl, br, jaw, stubble, nose)
  } else {
    // Uzun saç: arkada atkuyruğu.
    const tail = part(cap(0.07, 0.22), hairM, 0, -0.02, -0.3)
    tail.rotation.x = 0.5
    const lips = part(box(0.08, 0.02, 0.02), mat(0xc85a6a), 0, -0.15, 0.31)
    extra.push(tail, lips)
  }
  const shell = part(sph(0.47, 22, 18), mat(0xf2f4f8, { rough: 0.35, metal: 0.15, opacity: 0.28 }))
  // Vizör yukarı kaldırılmış: yüz görünür, alında altın ayna şerit.
  const glint = part(sph(0.05, 6, 4), shine(0xffffff, 1.4), 0.17, 0.3, 0.36)
  glint.scale.set(1.6, 0.6, 0.3)
  const rim = part(tor(0.43, 0.06), seam, 0, -0.32, 0)
  rim.rotation.x = Math.PI / 2
  const lampL = part(cyl(0.05, 0.05, 0.08, 8), dark, -0.42, 0.06, 0.12)
  lampL.rotation.z = Math.PI / 2
  const lampR = part(cyl(0.05, 0.05, 0.08, 8), dark, 0.42, 0.06, 0.12)
  lampR.rotation.z = Math.PI / 2
  const lampLG = part(sph(0.035, 6, 4), shine(0xfff2c0, 1.8), -0.45, 0.06, 0.17)
  const lampRG = part(sph(0.035, 6, 4), shine(0xfff2c0, 1.8), 0.45, 0.06, 0.17)
  const ant = part(cyl(0.012, 0.012, 0.3, 5), seam, 0.22, 0.52, -0.1)
  const bulb = part(sph(0.045, 8, 6), shine(0xff6a5a), 0, 0.17, 0)
  ant.add(bulb)
  p.wiggle.push(ant)
  const eyeS = male ? 0.06 : 0.075
  p.head.add(face, hair, fringe, ...extra, cuteEye(eyeS, 0x2a1a0e, -0.11, 0.0, 0.27), cuteEye(eyeS, 0x2a1a0e, 0.11, 0.0, 0.27), ...(male ? [] : [smile(0.05, -0.14, 0.31)]), shell, glint, rim, lampL, lampR, lampLG, lampRG, ant)
  // Kollar: üst kol, dirsek pedi, ön kol, eldiven, bilek bilgisayarı (sol).
  p.armL.position.set(-0.45, 1.16, 0)
  p.armR.position.set(0.45, 1.16, 0)
  for (const [arm, side] of [[p.armL, -1], [p.armR, 1]] as const) {
    arm.add(part(sph(0.15, 10, 8), seam, 0, 0, 0))
    arm.add(part(cap(0.105, 0.18), suit, 0, -0.18, 0))
    arm.add(part(sph(0.11, 10, 8), seam, 0, -0.34, 0.02))
    arm.add(part(cap(0.1, 0.16), suit, 0, -0.48, 0))
    arm.add(part(sph(0.12, 10, 8), glove, 0, -0.64, 0))
    if (side < 0) {
      arm.add(part(box(0.12, 0.06, 0.16), dark, 0, -0.52, 0.06))
      arm.add(part(box(0.08, 0.02, 0.1), shine(0x7ad7ff, 1.3), 0, -0.49, 0.08))
    }
  }
  // Bacaklar: diz pedi, nervürlü bot.
  p.legL.position.set(-0.17, 0.56, 0)
  p.legR.position.set(0.17, 0.56, 0)
  for (const leg of [p.legL, p.legR]) {
    leg.add(part(cap(0.125, 0.14), suit, 0, -0.14, 0))
    leg.add(part(sph(0.12, 10, 8), seam, 0, -0.27, 0.05))
    leg.add(part(cap(0.115, 0.1), suit, 0, -0.38, 0))
    const boot = part(box(0.25, 0.17, 0.34), dark, 0, -0.5, 0.05)
    const sole = part(box(0.26, 0.04, 0.36), mat(0x1e2430), 0, -0.6, 0.05)
    const strap = part(box(0.26, 0.03, 0.2), trim, 0, -0.44, 0.06)
    leg.add(boot, sole, strap)
  }
  p.hips.add(body, belt, buckle, chest, screen, ledG, ledR, stripeL, stripeR, badge, pack, packTop, nozL, nozR, glowL, glowR, hoseL, hoseR, light)
  return p
}

/* ---------------- Eski Marslı (Ross 128 b): tıknaz, pas rengi zırh ve kubbe miğfer ---------------- */
function colonist(look: CreatureLook): Parts {
  const p = frame()
  const armor = mat(look.body ?? 0xc45a32, { rough: 0.7, metal: 0.25 })
  const dark = mat(0x5a2a1c, { rough: 0.8 })
  const body = part(box(0.78, 0.72, 0.56), armor, 0, 0.95, 0)
  const chest = part(box(0.5, 0.32, 0.08), mat(0xe8b07a, { glow: 0.2 }), 0, 1.02, 0.3)
  const vent = part(box(0.36, 0.05, 0.03), shine(0xffb26a, 1.3), 0, 0.92, 0.35)
  const tankL = part(cyl(0.12, 0.12, 0.55), mat(0xd9d4cc, { metal: 0.5 }), -0.18, 1.0, -0.38)
  const tankR = part(cyl(0.12, 0.12, 0.55), mat(0xd9d4cc, { metal: 0.5 }), 0.18, 1.0, -0.38)
  const padL = part(sph(0.22, 10, 8), armor, -0.46, 1.25, 0)
  const padR = part(sph(0.22, 10, 8), armor, 0.46, 1.25, 0)
  padL.scale.set(1, 0.6, 1)
  padR.scale.set(1, 0.6, 1)
  p.head.position.set(0, 1.6, 0)
  const helm = part(sph(0.36, 18, 14), armor)
  helm.scale.set(1.08, 1, 1.05)
  const visor = part(box(0.5, 0.15, 0.1), shine(0xffa04a, 1.5), 0, 0.02, 0.33)
  const mask = part(cyl(0.12, 0.15, 0.18, 8), dark, 0, -0.2, 0.3)
  mask.rotation.x = Math.PI / 2
  const ant = part(cyl(0.02, 0.02, 0.4, 5), dark, -0.24, 0.38, -0.08)
  p.wiggle.push(ant)
  p.head.add(helm, visor, mask, ant)
  p.armL.position.set(-0.5, 1.2, 0)
  p.armR.position.set(0.5, 1.2, 0)
  for (const arm of [p.armL, p.armR]) {
    arm.add(part(cap(0.13, 0.32), armor, 0, -0.28, 0))
    arm.add(part(box(0.26, 0.24, 0.26), dark, 0, -0.58, 0))
  }
  p.legL.position.set(-0.22, 0.6, 0)
  p.legR.position.set(0.22, 0.6, 0)
  for (const leg of [p.legL, p.legR]) {
    leg.add(part(cap(0.15, 0.24), armor, 0, -0.24, 0))
    leg.add(part(box(0.3, 0.2, 0.38), dark, 0, -0.52, 0.05))
  }
  p.hips.add(body, chest, vent, tankL, tankR, padL, padR)
  return p
}

/* ---------------- Proxima: Gölge — korkunç, kambur avcı ----------------
   Kemik plakalı omurga (aralarında kızıl ışık), göğüste çatlak ve parlayan çekirdek, damarlar,
   omuzlardan sarkan yırtık pelerin şeritleri, üç göz (büyük orta + iki küçük), ayrık çene ve dişler,
   kıvrık boynuzlar, eklemli uzun pençeler, dikenli dirsekler, ters dizli bacaklar. */
function shade(look: CreatureLook): Parts {
  const p = frame()
  const skin = mat(look.body ?? 0x2a1426, { rough: 0.9, glow: 0.06 })
  const hide = mat(0x1a0a16, { rough: 0.95 })
  const bone = mat(0xd8cbb8, { rough: 0.6 })
  const ember = shine(0xff2a2a, 2.2)
  const vein = shine(0xff3a3a, 1.4)
  const torso = part(cone(0.42, 1.35, 9), skin, 0, 1.45, -0.05)
  torso.rotation.x = Math.PI + 0.35
  const hip = part(sph(0.3, 12, 10), skin, 0, 0.95, 0)
  hip.scale.set(1, 0.7, 0.9)
  // Göğüs: çatlak ve parlayan çekirdek, yanlarda damarlar.
  const crack = part(box(0.05, 0.32, 0.04), ember, 0, 1.32, 0.3)
  crack.rotation.z = 0.25
  const coreGlow = part(sph(0.07, 10, 8), ember, 0, 1.38, 0.28)
  const coreHalo = new Mesh(sph(0.18, 10, 8), new MeshBasicMaterial({ color: 0xff2020, transparent: true, opacity: 0.22, blending: AdditiveBlending, depthWrite: false }))
  coreHalo.position.set(0, 1.38, 0.26)
  const veins: Mesh[] = []
  for (const [x, y, rz] of [[-0.18, 1.2, 0.6], [0.18, 1.2, -0.6], [-0.12, 1.5, -0.5], [0.12, 1.5, 0.5]] as const) {
    const v = part(box(0.015, 0.24, 0.015), vein, x, y, 0.27)
    v.rotation.z = rz
    veins.push(v)
  }
  const ribs: Mesh[] = []
  for (let i = 0; i < 3; i++) {
    const r = part(box(0.46 - i * 0.06, 0.045, 0.16), bone, 0, 1.12 + i * 0.1, 0.2)
    r.rotation.x = 0.2
    ribs.push(r)
  }
  // Omurga plakaları ve aralarında kızıl ışık.
  const spikes: Mesh[] = []
  for (let i = 0; i < 6; i++) {
    const s = part(cone(0.08, 0.42 - i * 0.04, 5), bone, 0, 1.9 - i * 0.18, -0.34 + i * 0.045)
    s.rotation.x = -0.9
    spikes.push(s)
    if (i < 5) spikes.push(part(sph(0.03, 6, 4), ember, 0, 1.82 - i * 0.18, -0.3 + i * 0.045))
  }
  // Omuz dikenleri ve yırtık pelerin şeritleri.
  const cloak: Mesh[] = []
  for (const side of [-1, 1]) {
    const sp = part(cone(0.07, 0.4, 5), bone, side * 0.42, 1.9, -0.05)
    sp.rotation.set(-0.3, 0, side * -0.9)
    spikes.push(sp)
    for (let k = 0; k < 3; k++) {
      const len = 0.9 - k * 0.15
      const strip = part(box(0.14, len, 0.02), mat(0x120610, { rough: 1, opacity: 0.85 }), side * (0.2 + k * 0.1), 1.7 - len / 2, -0.32 - k * 0.03)
      strip.rotation.set(0.25, 0, side * 0.08)
      cloak.push(strip)
    }
  }
  // Baş: uzun kafatası, üç göz, ayrık çene, dişler, kıvrık boynuzlar.
  p.head.position.set(0, 2.1, 0.32)
  const skull = part(sph(0.32, 16, 12), skin)
  skull.scale.set(0.9, 1.25, 1.2)
  const crest = part(cone(0.18, 0.5, 6), hide, 0, 0.3, -0.25)
  crest.rotation.x = -1.2
  const brow = part(box(0.5, 0.08, 0.16), mat(0x14080f), 0, 0.12, 0.26)
  brow.rotation.x = 0.3
  const eyeGlow = part(sph(0.12, 14, 12), shine(0xff2a2a, 2.4), 0, 0.02, 0.31)
  const slit = part(box(0.022, 0.19, 0.04), new MeshBasicMaterial({ color: 0x120000 }), 0, 0.02, 0.42)
  const halo = new Mesh(sph(0.3, 12, 10), new MeshBasicMaterial({ color: 0xff2020, transparent: true, opacity: 0.18, blending: AdditiveBlending, depthWrite: false }))
  halo.position.set(0, 0.02, 0.32)
  const eyeL = part(sph(0.045, 8, 6), shine(0xff5a3a, 2), -0.17, 0.12, 0.28)
  const eyeR = part(sph(0.045, 8, 6), shine(0xff5a3a, 2), 0.17, 0.12, 0.28)
  const jaw = part(box(0.36, 0.08, 0.2), new MeshBasicMaterial({ color: 0x0a0306 }), 0, -0.27, 0.26)
  jaw.name = 'jaw'
  const mandL = part(cone(0.04, 0.26, 4), bone, -0.16, -0.32, 0.3)
  mandL.rotation.set(Math.PI - 0.5, 0, 0.4)
  const mandR = part(cone(0.04, 0.26, 4), bone, 0.16, -0.32, 0.3)
  mandR.rotation.set(Math.PI - 0.5, 0, -0.4)
  p.head.add(skull, crest, brow, eyeGlow, slit, halo, eyeL, eyeR, jaw, mandL, mandR)
  for (let i = 0; i < 7; i++) {
    const tooth = part(cone(0.024, 0.11, 4), bone, -0.15 + i * 0.05, -0.21, 0.35)
    tooth.rotation.x = Math.PI
    p.head.add(tooth)
  }
  for (const side of [-1, 1]) {
    // İki parçalı kıvrık boynuz.
    const horn = part(cone(0.065, 0.42, 6), bone, side * 0.2, 0.36, -0.1)
    horn.rotation.set(-0.6, 0, side * -0.35)
    const horn2 = part(cone(0.04, 0.32, 6), bone, side * 0.34, 0.6, -0.36)
    horn2.rotation.set(-1.4, 0, side * -0.6)
    p.head.add(horn, horn2)
  }
  // Kollar: uzun, dirsek dikeni, eklemli dört pençe.
  p.armL.position.set(-0.4, 1.75, 0.18)
  p.armR.position.set(0.4, 1.75, 0.18)
  for (const arm of [p.armL, p.armR]) {
    arm.add(part(cyl(0.07, 0.055, 0.7, 7), skin, 0, -0.35, 0))
    arm.add(part(sph(0.07, 8, 6), hide, 0, -0.72, 0))
    const elbow = part(cone(0.04, 0.22, 5), bone, 0, -0.72, -0.1)
    elbow.rotation.x = -1.8
    arm.add(elbow)
    arm.add(part(cyl(0.055, 0.04, 0.65, 7), skin, 0, -1.05, 0.02))
    arm.add(part(box(0.016, 0.3, 0.016), vein, 0.03, -1.0, 0.06))
    for (let k = -1.5; k <= 1.5; k++) {
      const knuckle = part(cyl(0.02, 0.018, 0.14, 5), hide, k * 0.05, -1.42, 0.03)
      const claw = part(cone(0.03, 0.34, 5), bone, k * 0.05, -1.6, 0.1)
      claw.rotation.x = Math.PI - 0.5
      arm.add(knuckle, claw)
    }
  }
  // Bacaklar: ters diz, tırnaklı ayak.
  p.legL.position.set(-0.2, 0.95, 0)
  p.legR.position.set(0.2, 0.95, 0)
  for (const leg of [p.legL, p.legR]) {
    const thigh = part(cyl(0.09, 0.065, 0.5, 7), skin, 0, -0.24, 0.08)
    thigh.rotation.x = -0.35
    const knee = part(sph(0.07, 8, 6), hide, 0, -0.47, 0.16)
    const shin = part(cyl(0.065, 0.045, 0.5, 7), skin, 0, -0.7, 0.04)
    shin.rotation.x = 0.35
    for (let k = -1; k <= 1; k++) {
      const toe = part(cone(0.03, 0.26, 4), bone, k * 0.06, -0.95, 0.12)
      toe.rotation.x = Math.PI / 2
      leg.add(toe)
    }
    leg.add(thigh, knee, shin)
  }
  p.hips.add(torso, hip, crack, coreGlow, coreHalo, ...veins, ...ribs, ...spikes, ...cloak)
  p.wiggle.push(...cloak.filter((_, i) => i % 2 === 0))
  return p
}

/* ---------------- Alpha: Koca kafa — mor, kocaman parlak gözler, titreyen antenler ---------------- */
function bighead(look: CreatureLook): Parts {
  const p = frame()
  const skin = mat(look.body ?? 0x8d5ae0, { glow: 0.18, rough: 0.4 })
  const pale = mat(look.skin ?? 0xd2b0ff, { glow: 0.2 })
  const body = part(sph(0.3, 14, 10), skin, 0, 0.72, 0)
  body.scale.set(0.95, 1.15, 0.85)
  const tummy = part(sph(0.2, 12, 10), pale, 0, 0.68, 0.14)
  tummy.scale.set(1, 1.1, 0.6)
  p.head.position.set(0, 1.42, 0)
  const skull = part(sph(0.62, 22, 18), skin)
  skull.scale.set(1.15, 0.95, 1)
  const chin = part(sph(0.34, 14, 10), skin, 0, -0.38, 0.12)
  p.head.add(skull, chin)
  p.head.add(cuteEye(0.24, 0x1b1030, -0.27, 0.02, 0.44), cuteEye(0.24, 0x1b1030, 0.27, 0.02, 0.44))
  p.head.add(blush(-0.42, -0.2, 0.42, 0.1), blush(0.42, -0.2, 0.42, 0.1), smile(0.07, -0.3, 0.48))
  for (const side of [-1, 1]) {
    const stalk = part(cyl(0.02, 0.02, 0.5, 5), pale, side * 0.28, 0.75, -0.05)
    stalk.rotation.z = side * -0.35
    const tip = part(sph(0.09, 10, 8), shine(0x9cf2ff, 1.8), 0, 0.28, 0)
    stalk.add(tip)
    p.head.add(stalk)
    p.wiggle.push(stalk)
  }
  p.armL.position.set(-0.3, 0.88, 0)
  p.armR.position.set(0.3, 0.88, 0)
  for (const arm of [p.armL, p.armR]) {
    arm.add(part(cap(0.07, 0.24), skin, 0, -0.18, 0))
    arm.add(part(sph(0.09, 8, 6), pale, 0, -0.36, 0))
  }
  p.legL.position.set(-0.13, 0.46, 0)
  p.legR.position.set(0.13, 0.46, 0)
  for (const leg of [p.legL, p.legR]) {
    leg.add(part(cap(0.08, 0.2), skin, 0, -0.2, 0))
    const foot = part(sph(0.12, 10, 8), pale, 0, -0.4, 0.06)
    foot.scale.set(1, 0.55, 1.4)
    leg.add(foot)
  }
  p.hips.add(body, tummy)
  return p
}

/* ---------------- TRAPPIST: Işıltı — parlayan kristal peri, seker ---------------- */
function crystal(look: CreatureLook): Parts {
  const p = frame()
  const glass = mat(look.body ?? 0x2f9a90, { rough: 0.1, metal: 0.2, glow: 0.55, opacity: 0.78 })
  const pale = mat(look.skin ?? 0xbfeee6, { glow: 0.5, rough: 0.2 })
  const shell = part(oct(0.45), glass, 0, 0.95, 0)
  shell.scale.set(1, 1.35, 0.9)
  const core = part(sph(0.17, 12, 10), shine(0xbffcff, 2.2), 0, 0.95, 0)
  const ring = part(tor(0.5, 0.025), shine(0x9ff7ea, 1.6), 0, 0.95, 0)
  ring.rotation.x = Math.PI / 2 - 0.3
  p.wiggle.push(ring)
  p.head.position.set(0, 1.62, 0)
  const face = part(sph(0.3, 16, 12), pale)
  face.scale.set(1.1, 0.95, 0.95)
  p.head.add(face, cuteEye(0.12, 0x0c3a3a, -0.13, 0.03, 0.22), cuteEye(0.12, 0x0c3a3a, 0.13, 0.03, 0.22), smile(0.045, -0.12, 0.28), blush(-0.2, -0.08, 0.24), blush(0.2, -0.08, 0.24))
  for (const [x, z, h, tilt] of [[0, 0, 0.42, 0], [-0.17, -0.05, 0.3, 0.45], [0.17, -0.05, 0.3, -0.45]]) {
    const shard = part(cone(0.07, h, 4), glass, x, 0.3 + h * 0.3, z)
    shard.rotation.z = tilt
    p.head.add(shard)
  }
  p.armL.position.set(-0.36, 1.1, 0)
  p.armR.position.set(0.36, 1.1, 0)
  for (const arm of [p.armL, p.armR]) {
    const a = part(cone(0.07, 0.42, 4), glass, 0, -0.22, 0)
    a.rotation.x = Math.PI
    arm.add(a)
  }
  p.legL.position.set(-0.14, 0.45, 0)
  p.legR.position.set(0.14, 0.45, 0)
  for (const leg of [p.legL, p.legR]) {
    const l = part(cone(0.08, 0.42, 4), glass, 0, -0.22, 0)
    l.rotation.x = Math.PI
    leg.add(l)
  }
  p.hips.add(shell, core, ring)
  return p
}

/* ---------------- K2-18: Deniz — kocaman göbek, iri gözler, aksolotl solungaçları ---------------- */
function belly(look: CreatureLook): Parts {
  // Deniz halkı (K2-18 b): ince, uzun, suya göre yapılmış bir tür. Gözyaşı biçimli baş ve tepesinde
  // saydam yüzgeç tacı, yanlarda tüylü mercan solungaçları, iri badem gözler, benekli parlayan ten,
  // perdeli yüzgeç elleri, sırtta yüzgeç sırtı, belde saydam kuyruk yüzgeci, palet ayaklar.
  const p = frame()
  const skin = mat(look.body ?? 0x2f8fbf, { glow: 0.18, rough: 0.3, metal: 0.12 })
  const pale = mat(0xbfe9f0, { glow: 0.2, rough: 0.35 })
  const deep = mat(0x14506e, { rough: 0.35 })
  const finM = new MeshStandardMaterial({ color: 0x7ae8f0, roughness: 0.2, metalness: 0.1, emissive: 0x3ad0e0, emissiveIntensity: 0.45, transparent: true, opacity: 0.55, side: DoubleSide, depthWrite: false })
  const gillM = mat(0xff8fb0, { glow: 0.55, rough: 0.4 })
  const spotM = shine(0x9afcff, 1.8)
  // Gövde: ince uzun, açık karın şeridi, parlayan benekler.
  const torso = part(cap(0.22, 0.6), skin, 0, 1.02, 0)
  torso.scale.set(1.05, 1, 0.82)
  const bellyStripe = part(cap(0.15, 0.55), pale, 0, 1.0, 0.09)
  bellyStripe.scale.set(0.9, 1, 0.5)
  const spots: Mesh[] = []
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2
    spots.push(part(sph(0.025, 6, 4), spotM, Math.cos(a) * 0.2, 0.8 + (i % 4) * 0.14, Math.sin(a) * 0.16 - 0.04))
  }
  // Sırt yüzgeci (boydan), bel kuyruk yüzgeci.
  const dorsal = part(cached('seaDorsal', () => new ConeGeometry(0.28, 0.9, 3, 1, true)), finM, 0, 1.08, -0.2)
  dorsal.scale.set(0.06, 1, 1)
  const tail = part(cached('seaTail', () => new CircleGeometry(0.34, 18, 0, Math.PI)), finM, 0, 0.55, -0.24)
  tail.rotation.set(-0.9, Math.PI / 2, 0)
  // Baş: gözyaşı (arkaya uzayan), tepede yüzgeç tacı, yanlarda solungaç tüyleri.
  p.head.position.set(0, 1.72, 0.02)
  const headM = part(sph(0.26, 18, 14), skin)
  headM.scale.set(1, 1.05, 1.15)
  const back = part(cone(0.2, 0.5, 14), skin, 0, 0.05, -0.32)
  back.rotation.x = -Math.PI / 2 - 0.2
  const muzzle = part(sph(0.17, 14, 10), pale, 0, -0.08, 0.16)
  muzzle.scale.set(1.15, 0.75, 0.9)
  const crown = part(cached('seaCrown', () => new CircleGeometry(0.3, 16, 0, Math.PI)), finM, 0, 0.18, -0.08)
  crown.rotation.set(0, Math.PI / 2, 0)
  // İri badem gözler (koyu, parlak bebek, ışık noktası).
  const eyes: Object3D[] = []
  for (const side of [-1, 1]) {
    const e = new Group()
    e.position.set(side * 0.13, 0.04, 0.19)
    e.rotation.set(0, side * 0.45, side * -0.25)
    const white = part(sph(0.085, 12, 10), mat(0xeaf8ff, { rough: 0.15, glow: 0.3 }))
    white.scale.set(1.25, 0.8, 0.55)
    const iris = part(sph(0.06, 12, 10), new MeshBasicMaterial({ color: 0x0a2a3a }), 0, 0, 0.035)
    iris.scale.set(1.1, 0.9, 0.5)
    const glint = part(sph(0.016, 6, 4), new MeshBasicMaterial({ color: 0xffffff }), 0.025, 0.02, 0.07)
    e.add(white, iris, glint)
    eyes.push(e)
  }
  const mouth = part(box(0.1, 0.012, 0.01), new MeshBasicMaterial({ color: 0x0c2a38 }), 0, -0.12, 0.31)
  const gills: Mesh[] = []
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const g1 = part(cap(0.03, 0.22), gillM, side * (0.24 + i * 0.02), 0.06 - i * 0.09, -0.06 - i * 0.04)
      g1.rotation.set(0.3, 0, side * (-1.1 - i * 0.22))
      gills.push(g1)
      for (let k = 0; k < 2; k++) {
        const fr = part(sph(0.025, 6, 4), gillM, side * (0.34 + i * 0.03), 0.1 - i * 0.09 + k * 0.04, -0.06 - i * 0.04)
        gills.push(fr)
      }
    }
  }
  p.head.add(headM, back, muzzle, crown, ...eyes, mouth, ...gills)
  // Kollar: ince, ön kolda yüzgeç, perdeli yüzgeç el.
  p.armL.position.set(-0.3, 1.32, 0)
  p.armR.position.set(0.3, 1.32, 0)
  for (const [arm, side] of [[p.armL, -1], [p.armR, 1]] as const) {
    arm.add(part(cap(0.065, 0.3), skin, 0, -0.22, 0))
    arm.add(part(cap(0.055, 0.26), skin, 0, -0.56, 0.02))
    const armFin = part(cached('seaArmFin', () => new CircleGeometry(0.16, 10, 0, Math.PI)), finM, side * 0.04, -0.5, -0.04)
    armFin.rotation.set(0, side * Math.PI / 2, Math.PI / 2)
    const hand = part(cached('seaHand', () => new CircleGeometry(0.12, 12)), finM, 0, -0.8, 0.02)
    hand.rotation.y = Math.PI / 2
    const palm = part(sph(0.05, 8, 6), deep, 0, -0.74, 0.02)
    arm.add(armFin, hand, palm)
  }
  // Bacaklar: ince, palet ayak.
  p.legL.position.set(-0.13, 0.62, 0)
  p.legR.position.set(0.13, 0.62, 0)
  for (const leg of [p.legL, p.legR]) {
    leg.add(part(cap(0.075, 0.24), skin, 0, -0.18, 0))
    leg.add(part(cap(0.06, 0.2), skin, 0, -0.44, 0))
    const flip = part(sph(0.13, 10, 8), deep, 0, -0.6, 0.12)
    flip.scale.set(0.9, 0.25, 1.8)
    leg.add(flip)
  }
  p.hips.add(torso, bellyStripe, ...spots, dorsal, tail)
  p.wiggle.push(tail, crown, ...gills.filter((_, i) => i % 3 === 0))
  return p
}

/* ---------------- Kepler-186: Filiz — fasulye gövde, başında filiz, pembe yanaklar ---------------- */
function sprout(look: CreatureLook): Parts {
  const p = frame()
  const green = mat(look.body ?? 0x4e8f38, { glow: 0.14, rough: 0.5 })
  const leaf = mat(0x8fd86a, { glow: 0.25, rough: 0.4 })
  const root = mat(0x7a5a32, { rough: 0.8 })
  const bodyM = part(cap(0.4, 0.4), green, 0, 0.92, 0)
  bodyM.scale.set(1, 1, 0.9)
  const tummy = part(sph(0.28, 14, 10), mat(look.skin ?? 0xcfe8a8, { glow: 0.2 }), 0, 0.82, 0.24)
  tummy.scale.set(1, 1.15, 0.5)
  p.head.position.set(0, 1.38, 0)
  const face = part(sph(0.36, 18, 14), green)
  p.head.add(face, cuteEye(0.12, 0x10200a, -0.14, 0.05, 0.28), cuteEye(0.12, 0x10200a, 0.14, 0.05, 0.28), blush(-0.24, -0.08, 0.28, 0.09), blush(0.24, -0.08, 0.28, 0.09), smile(0.06, -0.14, 0.33))
  const stem = part(cyl(0.03, 0.04, 0.4, 6), leaf, 0, 0.5, 0)
  p.wiggle.push(stem)
  for (const side of [-1, 1]) {
    const lf = part(sph(0.2, 10, 8), leaf, side * 0.17, 0.18, 0)
    lf.scale.set(1.2, 0.18, 0.6)
    lf.rotation.z = side * 0.5
    stem.add(lf)
  }
  const bud = part(sph(0.09, 10, 8), shine(0xffd0e8, 1.3), 0, 0.24, 0)
  stem.add(bud)
  p.head.add(stem)
  p.armL.position.set(-0.4, 1.08, 0)
  p.armR.position.set(0.4, 1.08, 0)
  for (const arm of [p.armL, p.armR]) {
    const a = part(sph(0.18, 10, 8), leaf, 0, -0.22, 0)
    a.scale.set(0.5, 1.3, 0.25)
    arm.add(a)
  }
  p.legL.position.set(-0.15, 0.5, 0)
  p.legR.position.set(0.15, 0.5, 0)
  for (const leg of [p.legL, p.legR]) {
    leg.add(part(cap(0.1, 0.22), root, 0, -0.22, 0))
    const toe = part(sph(0.12, 8, 6), root, 0, -0.44, 0.05)
    toe.scale.set(1.1, 0.5, 1.3)
    leg.add(toe)
  }
  p.hips.add(bodyM, tummy)
  return p
}

/* ---------------- Gliese: Kızıl — lav çatlaklı kaya dev, boynuzlu, ürkütücü ---------------- */
function golem(look: CreatureLook): Parts {
  const p = frame()
  const rock = mat(0x5a3a2c, { rough: 0.95, glow: 0.04 })
  const crust = mat(look.body ?? 0xc45a22, { rough: 0.9, glow: 0.08 })
  const lava = shine(0xff6a1a, 1.8)
  const torso = part(ico(0.62, 0), rock, 0, 1.05, 0)
  torso.scale.set(1.15, 1, 0.9)
  const plate = part(ico(0.36, 0), crust, 0, 1.15, 0.36)
  plate.scale.set(1.2, 0.9, 0.5)
  const cracks: Mesh[] = []
  for (const [x, y, rz] of [[-0.2, 0.95, 0.6], [0.18, 1.25, -0.5], [0.05, 0.75, 0.1]]) {
    const c = part(box(0.05, 0.34, 0.04), lava, x, y, 0.5)
    c.rotation.z = rz
    cracks.push(c)
  }
  const core = part(sph(0.12, 10, 8), lava, 0, 1.02, 0.52)
  p.head.position.set(0, 1.82, 0.08)
  const skull = part(ico(0.34, 0), rock)
  skull.scale.set(1.15, 0.85, 1)
  const brow = part(box(0.5, 0.1, 0.16), crust, 0, 0.08, 0.24)
  const eyeL = part(box(0.11, 0.05, 0.04), lava, -0.12, -0.02, 0.32)
  const eyeR = part(box(0.11, 0.05, 0.04), lava, 0.12, -0.02, 0.32)
  eyeL.rotation.z = -0.25
  eyeR.rotation.z = 0.25
  const mouth = part(box(0.24, 0.04, 0.04), lava, 0, -0.18, 0.3)
  p.head.add(skull, brow, eyeL, eyeR, mouth)
  for (const side of [-1, 1]) {
    const horn = part(cone(0.08, 0.45, 6), mat(0x2a1a12, { rough: 0.6 }), side * 0.32, 0.25, 0)
    horn.rotation.z = side * -0.7
    p.head.add(horn)
  }
  p.armL.position.set(-0.72, 1.35, 0)
  p.armR.position.set(0.72, 1.35, 0)
  for (const arm of [p.armL, p.armR]) {
    arm.add(part(ico(0.2, 0), rock, 0, -0.25, 0))
    const fist = part(ico(0.3, 0), crust, 0, -0.62, 0.05)
    arm.add(fist, part(box(0.04, 0.2, 0.04), lava, 0, -0.62, 0.3))
  }
  p.legL.position.set(-0.3, 0.55, 0)
  p.legR.position.set(0.3, 0.55, 0)
  for (const leg of [p.legL, p.legR]) {
    leg.add(part(ico(0.22, 0), rock, 0, -0.22, 0))
    const foot = part(box(0.36, 0.18, 0.42), crust, 0, -0.46, 0.05)
    leg.add(foot)
  }
  p.hips.add(torso, plate, core, ...cracks)
  return p
}

/* ---------------- Kepler-452: Altın — kadim soylu: uzun boylu, altın zırhlı, taçlı, asalı ve gerçek dalgalanan pelerinli ---------------- */
function regal(look: CreatureLook): Parts {
  const p = frame()
  const gold = mat(look.body ?? 0xe0b15a, { metal: 0.85, rough: 0.22, glow: 0.12 })
  const goldDark = mat(0x9a7230, { metal: 0.8, rough: 0.35, glow: 0.05 })
  const ivory = mat(0xf0d8b0, { glow: 0.16, rough: 0.4 })
  const gemM = shine(0x8fe8ff, 2)
  const line = shine(0xffe7a0, 1.6)
  // Bacaklar: dizlik ve altın çizme (eteğin altından görünür).
  p.legL.position.set(-0.12, 0.62, 0)
  p.legR.position.set(0.12, 0.62, 0)
  for (const leg of [p.legL, p.legR]) {
    leg.add(part(cap(0.075, 0.26), ivory, 0, -0.18, 0))
    leg.add(part(cyl(0.085, 0.075, 0.2, 10), gold, 0, -0.42, 0.01))
    const boot = part(box(0.13, 0.08, 0.24), gold, 0, -0.56, 0.05)
    leg.add(boot)
  }
  // Etek: fildişi iç etek + altın dilimli zırh etekleri.
  const skirt = part(cached('regalSkirt', () => new CylinderGeometry(0.24, 0.4, 0.62, 18, 1, true)), new MeshStandardMaterial({ color: 0xf4ead8, roughness: 0.75, side: DoubleSide }), 0, 0.56, 0)
  const tassets: Mesh[] = []
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6
    const t = part(box(0.2, 0.34, 0.025), gold, Math.sin(a) * 0.29, 0.7, Math.cos(a) * 0.29)
    t.rotation.y = a
    t.rotation.x = 0.18
    tassets.push(t)
  }
  const belt = part(tor(0.25, 0.04), gold, 0, 0.88, 0)
  belt.rotation.x = Math.PI / 2
  const buckle = part(oct(0.065), gemM, 0, 0.88, 0.26)
  // Göğüs zırhı: biçimli zırh, kakma ışık çizgileri, boyunluk.
  const torso = part(cap(0.23, 0.32), gold, 0, 1.16, 0)
  torso.scale.set(1.18, 1, 0.82)
  const plate = part(sph(0.2, 16, 12), gold, 0, 1.22, 0.1)
  plate.scale.set(1.1, 1.05, 0.55)
  const lines: Mesh[] = []
  for (const side of [-1, 1]) {
    const l = part(box(0.02, 0.26, 0.01), line, side * 0.08, 1.16, 0.205)
    l.rotation.z = side * 0.45
    lines.push(l)
  }
  const heart = part(oct(0.05), gemM, 0, 1.3, 0.21)
  const gorget = part(tor(0.15, 0.045), gold, 0, 1.47, 0)
  gorget.rotation.x = Math.PI / 2
  const neck = part(cyl(0.065, 0.075, 0.16, 10), ivory, 0, 1.55, 0)
  // Omuzluklar (gövdeye sabit; kollar altında döner).
  const pauldrons: Mesh[] = []
  for (const side of [-1, 1]) {
    const pd = part(sph(0.14, 14, 10, ), gold, side * 0.33, 1.43, 0)
    pd.scale.set(1.2, 0.75, 1.05)
    const rim = part(tor(0.13, 0.02), goldDark, side * 0.33, 1.38, 0)
    rim.rotation.x = Math.PI / 2
    const fin = part(cone(0.035, 0.22, 4), gold, side * 0.38, 1.56, -0.02)
    fin.rotation.z = side * -0.5
    pauldrons.push(pd, rim, fin)
  }
  // Kollar: üst kol, altın bileklik, el; sağ elde asa.
  p.armL.position.set(-0.36, 1.38, 0)
  p.armR.position.set(0.36, 1.38, 0)
  for (const arm of [p.armL, p.armR]) {
    arm.add(part(cap(0.058, 0.22), goldDark, 0, -0.17, 0))
    arm.add(part(cyl(0.07, 0.06, 0.2, 10), gold, 0, -0.38, 0))
    arm.add(part(sph(0.06, 10, 8), ivory, 0, -0.53, 0.01))
  }
  const staff = new Group()
  staff.position.set(0, -0.53, 0.05)
  staff.add(part(cyl(0.018, 0.018, 1.35, 6), gold, 0, 0.1, 0))
  const crescent = part(tor(0.09, 0.016), gold, 0, 0.82, 0)
  const orb = part(sph(0.06, 12, 10), gemM, 0, 0.82, 0)
  staff.add(crescent, orb, part(cone(0.03, 0.1, 6), gold, 0, -0.6, 0))
  staff.children[staff.children.length - 1].rotation.x = Math.PI
  p.armR.add(staff)
  // Baş: uzun zarif yüz, ince altın gözler, alın tacı, taç sivrileri, arkaya uzanan başlık ve hale.
  p.head.position.set(0, 1.8, 0)
  const face = part(sph(0.2, 18, 14), ivory, 0, 0, 0.01)
  face.scale.set(0.86, 1.18, 0.92)
  const jaw = part(sph(0.12, 12, 10), ivory, 0, -0.14, 0.04)
  jaw.scale.set(0.9, 0.75, 0.9)
  // Gözler: koyu badem göz yuvasında parlayan beş köşeli altın yıldız.
  const eyeM = shine(0xffc23a, 2.4)
  eyeM.side = DoubleSide
  const socketM = mat(0x2a1a10, { rough: 0.4 })
  const starGeo = cached('regalStar', () => {
    const sh = new Shape()
    for (let i = 0; i < 10; i++) {
      const a = Math.PI / 2 + (i / 10) * Math.PI * 2
      const r = i % 2 === 0 ? 0.05 : 0.021
      const x = Math.cos(a) * r
      const y = Math.sin(a) * r
      if (i === 0) sh.moveTo(x, y)
      else sh.lineTo(x, y)
    }
    sh.closePath()
    return new ShapeGeometry(sh)
  })
  const eL = new Group()
  const eR = new Group()
  for (const [g, x, tilt] of [[eL, -0.078, -0.12], [eR, 0.078, 0.12]] as const) {
    g.position.set(x, 0.025, 0.162)
    g.rotation.set(-0.05, x * 2.2, tilt)
    const sock = part(sph(0.048, 12, 8), socketM)
    sock.scale.set(1.25, 0.95, 0.35)
    const star = new Mesh(starGeo, eyeM)
    star.position.z = 0.018
    const glint = part(sph(0.009, 6, 4), shine(0xffffff, 2), 0.016, 0.016, 0.022)
    g.add(sock, star, glint)
  }
  const nose = part(box(0.018, 0.07, 0.03), ivory, 0, -0.03, 0.185)
  const circlet = part(tor(0.17, 0.022), gold, 0, 0.1, 0)
  circlet.rotation.x = Math.PI / 2 - 0.12
  const brow = part(oct(0.035), gemM, 0, 0.12, 0.17)
  const crownParts: Mesh[] = []
  for (let i = 0; i < 5; i++) {
    const a = -0.9 + i * 0.45
    const h = i === 2 ? 0.26 : 0.16 + (i % 2) * 0.03
    const sp = part(cone(0.025, h, 4), gold, Math.sin(a) * 0.15, 0.17 + h / 2, -Math.cos(a) * 0.05 + 0.02)
    crownParts.push(sp)
  }
  // Altın başlık: başın üstünü örten kask ve arkaya uzanan zarif tepelik.
  const helm = part(cached('regalHelm', () => new SphereGeometry(0.185, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.42)), gold, 0, 0.035, -0.005)
  helm.scale.set(0.95, 1.2, 1)
  // Saç: başlığın altından sırta dökülen ince, uzun, sarı tutamlar; yürürken hafifçe salınır.
  const hairM = mat(0xf6dc7a, { rough: 0.45, metal: 0.25, glow: 0.22 })
  const hood = new Group()
  hood.name = 'hair'
  const STRANDS = 21
  for (let i = 0; i < STRANDS; i++) {
    const t = i / (STRANDS - 1)
    const a = -1.95 + t * 3.9
    const len = 0.62 + Math.sin(t * Math.PI) * 0.26 + ((i * 7) % 3) * 0.04
    const strand = new Group()
    strand.position.set(Math.sin(a) * 0.17, 0.06, -Math.cos(a) * 0.16 - 0.03)
    strand.rotation.set(0.34 + Math.cos(a) * 0.1, 0, Math.sin(a) * 0.16)
    const s = part(cyl(0.015, 0.005, len, 4), hairM, 0, -len / 2, 0)
    strand.add(s)
    hood.add(strand)
  }
  // Alnın iki yanından öne düşen iki ince perçem.
  for (const side of [-1, 1]) {
    const lock = new Group()
    lock.position.set(side * 0.155, 0.06, 0.06)
    lock.rotation.z = side * 0.06
    lock.add(part(cyl(0.011, 0.004, 0.46, 4), hairM, 0, -0.23, 0))
    hood.add(lock)
  }
  const halo = part(tor(0.3, 0.018), shine(0xffe7a0, 1.8), 0, 0.12, -0.26)
  halo.name = 'halo'
  const rays: Mesh[] = []
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2
    const r = part(box(0.012, 0.08, 0.01), line, Math.cos(a) * 0.36, 0.12 + Math.sin(a) * 0.36, -0.26)
    r.rotation.z = a - Math.PI / 2
    rays.push(r)
  }
  p.head.add(face, jaw, eL, eR, nose, helm, circlet, brow, hood, halo, ...crownParts, ...rays)
  // Pelerin: omuzlardan sarkan, zincirleme bölümlerden oluşan kumaş; yürürken arkaya savrulur ve dalgalanır.
  const capeM = new MeshStandardMaterial({ color: 0x8a1a28, roughness: 0.7, side: DoubleSide, emissive: 0x3a0810, emissiveIntensity: 0.3 })
  const capeIn = new MeshStandardMaterial({ color: 0xd8b050, roughness: 0.5, metalness: 0.5, side: DoubleSide })
  const capeRoot = new Group()
  capeRoot.position.set(0, 1.45, -0.17)
  const segs: Group[] = []
  let parent: Group = capeRoot
  const SEG = 5
  for (let i = 0; i < SEG; i++) {
    const h = 0.26
    const w0 = 0.3 + i * 0.045
    const pivot = new Group()
    if (i > 0) pivot.position.y = -h
    const geo = cached(`capeSeg${i}`, () => {
      const g = new CylinderGeometry(w0, w0 + 0.045, h, 12, 1, true, Math.PI * 0.62, Math.PI * 0.76)
      g.translate(0, -h / 2, 0)
      return g
    })
    const panel = new Mesh(geo, capeM)
    panel.scale.z = 0.55
    pivot.add(panel)
    if (i === SEG - 1) {
      const hem = new Mesh(cached('capeHem', () => {
        const g = new CylinderGeometry(w0 + 0.046, w0 + 0.05, 0.04, 12, 1, true, Math.PI * 0.62, Math.PI * 0.76)
        g.translate(0, -h, 0)
        return g
      }), capeIn)
      hem.scale.z = 0.55
      pivot.add(hem)
    }
    parent.add(pivot)
    segs.push(pivot)
    parent = pivot
  }
  const clasp = part(sph(0.05, 10, 8), gemM, 0, 1.45, 0.02)
  p.hips.add(skirt, ...tassets, belt, buckle, torso, plate, ...lines, heart, gorget, neck, ...pauldrons, capeRoot, clasp)
  p.hips.userData.cape = segs
  p.hips.userData.hair = hood.children
  p.wiggle.push(halo)
  return p
}

/* ---------------- Buz: Kartopu yeti — tüylü, mavi suratlı, minik boynuzlu ---------------- */
function yeti(look: CreatureLook): Parts {
  const p = frame()
  const fur = mat(look.body ?? 0xeef6ff, { rough: 0.9, glow: 0.15 })
  const face = mat(0x8ab4d0, { glow: 0.2 })
  const puff: Mesh[] = []
  for (const [x, y, z, r] of [[0, 0.85, 0, 0.5], [-0.28, 1.0, 0.1, 0.3], [0.28, 1.0, 0.1, 0.3], [0, 0.6, 0.2, 0.32], [-0.2, 0.62, -0.15, 0.3], [0.2, 0.62, -0.15, 0.3]]) puff.push(part(sph(r, 12, 10), fur, x, y, z))
  p.head.position.set(0, 1.42, 0.04)
  const head = part(sph(0.4, 16, 12), fur)
  const mask = part(sph(0.28, 14, 10), face, 0, -0.02, 0.3)
  mask.scale.set(1.15, 0.9, 0.5)
  p.head.add(head, mask, cuteEye(0.1, 0x0a1e30, -0.11, 0.03, 0.34), cuteEye(0.1, 0x0a1e30, 0.11, 0.03, 0.34), smile(0.05, -0.12, 0.37))
  for (const side of [-1, 1]) {
    const horn = part(cone(0.06, 0.22, 6), mat(0xd8e6f0), side * 0.24, 0.34, 0)
    horn.rotation.z = side * -0.4
    p.head.add(horn)
  }
  p.armL.position.set(-0.5, 1.05, 0)
  p.armR.position.set(0.5, 1.05, 0)
  for (const arm of [p.armL, p.armR]) arm.add(part(sph(0.17, 10, 8), fur, 0, -0.22, 0))
  p.legL.position.set(-0.2, 0.4, 0)
  p.legR.position.set(0.2, 0.4, 0)
  for (const leg of [p.legL, p.legR]) leg.add(part(sph(0.17, 10, 8), fur, 0, -0.24, 0.04))
  p.hips.add(...puff)
  return p
}

/* ---------------- Yabani yerliler: gezegenin rengini taşır; boyuna göre üç biçim ---------------- */
function wild(look: CreatureLook): Parts {
  const p = frame()
  const body = look.body ?? 0x8fd0c6
  const skin = mat(body, { glow: 0.16, rough: 0.5 })
  const pale = mat(look.skin ?? 0xffffff, { glow: 0.2 })
  const dark = mat(look.leg ?? 0x333333, { rough: 0.7 })
  if (look.variant === 'large') {
    // Kabuklu böcek: ürkütücü, kıskaçlı.
    const shell = part(sph(0.62, 16, 12), dark, 0, 0.95, -0.08)
    shell.scale.set(1.1, 0.8, 1.2)
    const belly2 = part(sph(0.5, 14, 10), skin, 0, 0.85, 0.12)
    belly2.scale.set(1, 0.8, 1)
    p.head.position.set(0, 1.05, 0.62)
    const h = part(sph(0.3, 12, 10), skin)
    h.scale.set(1.2, 0.8, 1)
    p.head.add(h)
    for (const side of [-1, 1]) {
      const eye = part(sph(0.07, 8, 6), shine(0xfff06a, 2), side * 0.14, 0.1, 0.22)
      const mand = part(cone(0.05, 0.32, 5), pale, side * 0.12, -0.1, 0.3)
      mand.rotation.set(Math.PI / 2, 0, side * 0.6)
      p.head.add(eye, mand)
    }
    p.armL.position.set(-0.6, 1.0, 0.3)
    p.armR.position.set(0.6, 1.0, 0.3)
    for (const arm of [p.armL, p.armR]) {
      arm.add(part(cyl(0.06, 0.05, 0.5, 6), dark, 0, -0.25, 0))
      const claw = part(cone(0.14, 0.32, 5), pale, 0, -0.58, 0.06)
      claw.rotation.x = Math.PI
      arm.add(claw)
    }
    p.legL.position.set(-0.36, 0.55, 0)
    p.legR.position.set(0.36, 0.55, 0)
    for (const leg of [p.legL, p.legR]) leg.add(part(cyl(0.07, 0.05, 0.55, 6), dark, 0, -0.27, 0))
    p.hips.add(shell, belly2)
    return p
  }
  if (look.variant === 'small') {
    // Tek gözlü sekici yumak: tatlı.
    const ball = part(sph(0.5, 18, 14), skin, 0, 0.6, 0)
    p.head.position.set(0, 0.78, 0)
    p.head.add(cuteEye(0.22, 0x101010, 0, 0.02, 0.36), smile(0.07, -0.22, 0.44), blush(-0.3, -0.14, 0.38), blush(0.3, -0.14, 0.38))
    for (const side of [-1, 1]) {
      const ear = part(cap(0.08, 0.3), skin, side * 0.25, 0.45, -0.05)
      ear.rotation.z = side * -0.35
      p.head.add(ear)
      p.wiggle.push(ear)
    }
    p.armL.position.set(-0.42, 0.62, 0)
    p.armR.position.set(0.42, 0.62, 0)
    for (const arm of [p.armL, p.armR]) arm.add(part(sph(0.1, 8, 6), pale, 0, -0.12, 0))
    p.legL.position.set(-0.18, 0.2, 0)
    p.legR.position.set(0.18, 0.2, 0)
    for (const leg of [p.legL, p.legR]) {
      const f = part(sph(0.14, 8, 6), pale, 0, -0.12, 0.06)
      f.scale.set(1, 0.5, 1.4)
      leg.add(f)
    }
    p.hips.add(ball)
    return p
  }
  // Orta: göz saplı sümüklü.
  const bodyM = part(cap(0.36, 0.5), skin, 0, 0.75, 0)
  bodyM.rotation.x = 0.35
  const spots = [[-0.18, 0.95, -0.2], [0.2, 0.7, -0.25], [0.05, 1.1, -0.1]].map(([x, y, z]) => part(sph(0.07, 8, 6), pale, x, y, z))
  p.head.position.set(0, 1.2, 0.22)
  p.head.add(smile(0.08, -0.12, 0.3))
  for (const side of [-1, 1]) {
    const stalk = part(cyl(0.03, 0.04, 0.5, 6), skin, side * 0.14, 0.25, 0)
    stalk.rotation.z = side * -0.3
    stalk.add(cuteEye(0.11, 0x101010, 0, 0.3, 0.02))
    p.head.add(stalk)
    p.wiggle.push(stalk)
  }
  p.armL.position.set(-0.36, 0.9, 0.1)
  p.armR.position.set(0.36, 0.9, 0.1)
  for (const arm of [p.armL, p.armR]) arm.add(part(cap(0.06, 0.25), skin, 0, -0.2, 0))
  p.legL.position.set(-0.17, 0.35, 0)
  p.legR.position.set(0.17, 0.35, 0)
  for (const leg of [p.legL, p.legR]) leg.add(part(cap(0.1, 0.1), dark, 0, -0.18, 0.04))
  p.hips.add(bodyM, ...spots)
  return p
}


/* ---------- Uzuvları gövdeye bağlama ----------
   Modeller aynen kalır; yalnız aradaki boşluklar kapanır: omuz/kalça eklem topu, eklemden gövde yüzeyine
   kısa bir bağlantı (kol kökü / uyluk) ve kafa havada duruyorsa boyun. Yüzey, eklemden gövde merkezine
   atılan bir ışınla bulunur; böylece koni ya da küre gövdelerde de tam yüzeye oturur. */
const ray = new Raycaster()
const tmpA = new Vector3()
const tmpB = new Vector3()

function firstMesh(g: Object3D): Mesh | null {
  for (const c of g.children) {
    if (c instanceof Mesh) return c
  }
  for (const c of g.children) {
    const m = firstMesh(c)
    if (m) return m
  }
  return null
}

function bodyMeshes(p: Parts) {
  const skip = new Set<Object3D>([p.head, p.armL, p.armR, p.legL, p.legR])
  return p.hips.children.filter((c): c is Mesh => c instanceof Mesh && !skip.has(c) && !(c.material instanceof MeshBasicMaterial))
}

/** Eklemden gövde merkezine ışın: ilk vurduğu gövde yüzeyi (hips uzayında). */
function surfaceHit(p: Parts, from: Vector3, toward: Vector3) {
  const meshes = bodyMeshes(p)
  if (!meshes.length) return null
  p.hips.updateMatrixWorld(true)
  tmpA.subVectors(toward, from)
  const len = tmpA.length()
  if (len < 1e-4) return null
  ray.set(from, tmpA.normalize())
  ray.far = len + 0.5
  const hits = ray.intersectObjects(meshes, false)
  return hits.length ? hits[0] : null
}

function limbRadius(limb: Group) {
  const m = firstMesh(limb)
  if (!m) return 0.06
  m.geometry.computeBoundingBox()
  const bb = m.geometry.boundingBox as Box3
  const sx = (bb.max.x - bb.min.x) * Math.abs(m.scale.x)
  const sz = (bb.max.z - bb.min.z) * Math.abs(m.scale.z)
  return Math.min(0.15, Math.max(0.03, Math.min(sx, sz) * 0.42))
}

function bridge(from: Vector3, to: Vector3, r: number, material: Material) {
  const len = Math.round(from.distanceTo(to) * 100) / 100
  const rr = Math.round(r * 100) / 100
  // Paylaşılan geometri: kalabalık nüfusta her birim yeni geometri üretmesin.
  const geo = cached(`br${rr}:${len}`, () => new CylinderGeometry(rr * 0.92, rr, len, 10))
  const m = new Mesh(geo, material)
  m.position.copy(from).add(to).multiplyScalar(0.5)
  tmpB.subVectors(to, from).normalize()
  m.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), tmpB)
  m.castShadow = false
  return m
}

function connectParts(p: Parts) {
  const meshes = bodyMeshes(p)
  if (!meshes.length) return
  const box = new Box3()
  p.hips.updateMatrixWorld(true)
  for (const m of meshes) box.expandByObject(m)
  const center = box.getCenter(new Vector3())
  for (const limb of [p.armL, p.armR, p.legL, p.legR]) {
    const m = firstMesh(limb)
    if (!m) continue
    const r = limbRadius(limb)
    const material = m.material as Material
    // Eklem topu: uzuv dönse de omuz/kalça hep dolu görünür.
    const ball = new Mesh(sph(Math.round(r * 112) / 100, 12, 10), material)
    limb.add(ball)
    const pivot = limb.position.clone()
    const isLeg = limb === p.legL || limb === p.legR
    // Bacakta gövde merkezine yukarı-içeri, kolda yatay-içeri bak.
    const aim = isLeg ? new Vector3(pivot.x * 0.4, center.y, pivot.z) : new Vector3(0, pivot.y, pivot.z)
    const inside = box.containsPoint(pivot) && surfaceHit(p, pivot, aim) === null
    if (inside) continue
    const hit = surfaceHit(p, pivot, aim)
    if (!hit) {
      // Işın kaçtıysa kutunun en yakın noktasına bağla.
      const q = box.clampPoint(pivot, new Vector3())
      if (q.distanceTo(pivot) > r * 0.6) p.hips.add(bridge(pivot, q.lerp(center, 0.08), r * 0.9, material))
      continue
    }
    if (hit.distance > r * 0.6) {
      const q = hit.point.clone().lerp(center, 0.06)
      p.hips.add(bridge(pivot, q, r * 0.9, material))
    }
  }
  // Boyun: kafa gövdenin üstünde havada duruyorsa.
  const headMesh = firstMesh(p.head)
  if (headMesh) {
    headMesh.geometry.computeBoundingSphere()
    const hr = (headMesh.geometry.boundingSphere?.radius ?? 0.25) * Math.min(Math.abs(headMesh.scale.y), Math.abs(headMesh.scale.x))
    const hp = p.head.position.clone()
    const hit = surfaceHit(p, hp, new Vector3(center.x, Math.min(center.y, box.max.y - 0.05), center.z))
    const gap = hit ? hit.distance - hr : 0
    if (hit && gap > 0.02) {
      const from = hp.clone().addScaledVector(tmpA.subVectors(hit.point, hp).normalize(), hr * 0.7)
      p.hips.add(bridge(from, hit.point.clone().lerp(center, 0.05), Math.max(0.05, hr * 0.32), headMesh.material as Material))
    }
  }
}

/* ---------------- Garibanlar: her sistemin boş gezegenlerini koruyan minik uzay çöpçüleri ----------------
   Yumru gövde, kocaman iki göz, tepede ışıklı anten, sırtta hurda çantası, yamalı tulum. Tek tip ve basit. */
/* ---------------- Garibanlar: boş gezegenlerin tombul, pembe, tüysüz yerlileri ----------------
   Armut gibi koca göbek, kısa kalın kollar ve toynak uçlu eller, kısa bacaklar ve toynaklar, kıvrık
   minik kuyruk, yuvarlak kafada küçük sivri kulaklar, yassı burun, kocaman saf gözler. Eğitim yaratığı: basit, sevimli, zayıf. */
function piggyBody(p: Parts, skin: MeshStandardMaterial, hoof: MeshStandardMaterial, k = 1) {
  p.legL.position.set(-0.16 * k, 0.3 * k, 0)
  p.legR.position.set(0.16 * k, 0.3 * k, 0)
  for (const leg of [p.legL, p.legR]) {
    const thigh = part(sph(0.13 * k, 12, 10), skin, 0, -0.06 * k, 0)
    thigh.scale.set(1, 1.15, 1)
    const shin = part(cap(0.085 * k, 0.08 * k), skin, 0, -0.18 * k, 0.01)
    const foot = part(cyl(0.085 * k, 0.095 * k, 0.08 * k, 10), hoof, 0, -0.27 * k, 0.03)
    const split = part(box(0.012 * k, 0.085 * k, 0.1 * k), mat(0x2a1a14), 0, -0.27 * k, 0.09 * k)
    leg.add(thigh, shin, foot, split)
  }
  // Gövde: geniş kalça, sarkık koca göbek, göbek deliği, hafif göğüs.
  const body = part(sph(0.34 * k, 18, 14), skin, 0, 0.56 * k, 0)
  body.scale.set(1.12, 1.05, 1)
  const gut = part(sph(0.27 * k, 16, 12), skin, 0, 0.46 * k, 0.12 * k)
  gut.scale.set(1.05, 0.9, 0.85)
  const navel = part(sph(0.022 * k, 6, 4), mat(0xc0707a), 0, 0.44 * k, 0.35 * k)
  const chest = part(sph(0.22 * k, 14, 10), skin, 0, 0.78 * k, 0.04 * k)
  chest.scale.set(1.25, 0.6, 0.9)
  const nipL = part(sph(0.016 * k, 6, 4), mat(0xd06a78), -0.11 * k, 0.78 * k, 0.24 * k)
  const nipR = part(sph(0.016 * k, 6, 4), mat(0xd06a78), 0.11 * k, 0.78 * k, 0.24 * k)
  // Kıvrık kuyruk.
  const tail = new Mesh(cached('pigTail', () => new TorusGeometry(0.06, 0.016, 6, 14, Math.PI * 1.6)), skin)
  tail.position.set(0, 0.5 * k, -0.36 * k)
  tail.scale.setScalar(k)
  // Kollar: kısa, kalın; uçta toynaklı el (iki parmak).
  p.armL.position.set(-0.38 * k, 0.74 * k, 0)
  p.armR.position.set(0.38 * k, 0.74 * k, 0)
  for (const arm of [p.armL, p.armR]) {
    arm.add(part(sph(0.11 * k, 10, 8), skin, 0, -0.02 * k, 0))
    arm.add(part(cap(0.085 * k, 0.16 * k), skin, 0, -0.16 * k, 0.02 * k))
    arm.add(part(cyl(0.07 * k, 0.065 * k, 0.07 * k, 10), hoof, 0, -0.31 * k, 0.03 * k))
    arm.add(part(box(0.01 * k, 0.07 * k, 0.08 * k), mat(0x2a1a14), 0, -0.32 * k, 0.07 * k))
  }
  p.hips.add(body, gut, navel, chest, nipL, nipR, tail)
  p.wiggle.push(tail)
}

function piggyHead(p: Parts, skin: MeshStandardMaterial, k = 1, human = false) {
  p.head.position.set(0, 1.04 * k, 0.03 * k)
  const head = part(sph(0.26 * k, 18, 14), skin)
  head.scale.set(1.05, 1, 0.98)
  const jowl = part(sph(0.2 * k, 14, 10), skin, 0, -0.12 * k, 0.05 * k)
  jowl.scale.set(1.2, 0.7, 0.9)
  // Yassı burun (iki delik), pembe yanaklar, sivri kulaklar.
  const snout = part(cyl(0.085 * k, 0.095 * k, 0.07 * k, 14), mat(0xf0a0a8, { rough: 0.5 }), 0, -0.04 * k, 0.24 * k)
  snout.rotation.x = Math.PI / 2
  const nL = part(sph(0.018 * k, 6, 4), mat(0x5a2a30), -0.03 * k, -0.04 * k, 0.28 * k)
  const nR = part(sph(0.018 * k, 6, 4), mat(0x5a2a30), 0.03 * k, -0.04 * k, 0.28 * k)
  const blushL = part(sph(0.05 * k, 8, 6), mat(0xff8a9a, { glow: 0.2, opacity: 0.6 }), -0.16 * k, -0.06 * k, 0.17 * k)
  blushL.scale.set(1, 0.6, 0.3)
  const blushR = part(sph(0.05 * k, 8, 6), mat(0xff8a9a, { glow: 0.2, opacity: 0.6 }), 0.16 * k, -0.06 * k, 0.17 * k)
  blushR.scale.set(1, 0.6, 0.3)
  const earL = part(cone(0.07 * k, 0.16 * k, 6), skin, -0.18 * k, 0.2 * k, 0)
  earL.rotation.set(0.3, 0, 0.6)
  const earR = part(cone(0.07 * k, 0.16 * k, 6), skin, 0.18 * k, 0.2 * k, 0)
  earR.rotation.set(0.3, 0, -0.6)
  if (human) {
    // Ağa: domuz burnu ve sivri kulak yok; iri, yuvarlak bir burun ve yuvarlak kulaklar.
    const nose = part(sph(0.075 * k, 12, 10), skin, 0, -0.03 * k, 0.26 * k)
    nose.scale.set(1, 1.15, 1)
    const eL = part(sph(0.06 * k, 10, 8), skin, -0.25 * k, 0.02 * k, 0)
    eL.scale.set(0.5, 1, 0.8)
    const eR = part(sph(0.06 * k, 10, 8), skin, 0.25 * k, 0.02 * k, 0)
    eR.scale.set(0.5, 1, 0.8)
    p.head.add(head, jowl, nose, blushL, blushR, eL, eR)
    return
  }
  p.head.add(head, jowl, snout, nL, nR, blushL, blushR, earL, earR)
  p.wiggle.push(earL, earR)
}

function gariban(look: CreatureLook): Parts {
  const p = frame()
  const skin = mat(look.skin ?? 0xf2b6b0, { rough: 0.6, glow: 0.12 })
  const hoof = mat(0x5a3a2e, { rough: 0.7 })
  piggyBody(p, skin, hoof)
  piggyHead(p, skin)
  p.head.add(cuteEye(0.075, 0x1a1012, -0.1, 0.07, 0.21), cuteEye(0.075, 0x1a1012, 0.1, 0.07, 0.21))
  p.head.add(smile(0.045, -0.13, 0.23))
  // Seyrek tepe tüyleri ve boyunda ucuz bir zincir (hurdadan).
  const tuft = part(sph(0.08, 8, 6), mat(0x6a4a3a, { rough: 0.9 }), 0, 0.25, -0.02)
  tuft.scale.set(1.4, 0.4, 1)
  const chain = part(tor(0.17, 0.012), mat(0xb0b4bc, { metal: 0.8, rough: 0.3 }), 0, 0.88, 0.05)
  chain.rotation.x = Math.PI / 2 - 0.35
  p.head.add(tuft)
  p.hips.add(chain)
  return p
}

/* Gariban Ağası: Garibanların reisi. İri, taçlı, pelerinli; kalın düz bıyık, kalın kaşlar,
   göğsünde altın madalyon. Her Gariban gezegeninde bir tane: yenince kalanlar dağılır. */
function garibanBoss(look: CreatureLook): Parts {
  const p = frame()
  const k = 1.15
  const skin = mat(look.skin ?? 0xeaa49e, { rough: 0.55, glow: 0.14 })
  const hoof = mat(0x3a2418, { rough: 0.6 })
  const gold = mat(0xf2c24a, { metal: 0.85, rough: 0.25, glow: 0.25 })
  piggyBody(p, skin, hoof, k)
  piggyHead(p, skin, k, true)
  // Gözler: kısık, kendinden emin; kalın çatık kaşlar.
  p.head.add(cuteEye(0.065, 0x1a1012, -0.11, 0.08, 0.24), cuteEye(0.065, 0x1a1012, 0.11, 0.08, 0.24))
  const browM = mat(0x2a1a14, { rough: 0.9 })
  const browL = part(box(0.13, 0.035, 0.04), browM, -0.11, 0.16, 0.26)
  browL.rotation.z = -0.3
  const browR = part(box(0.13, 0.035, 0.04), browM, 0.11, 0.16, 0.26)
  browR.rotation.z = 0.3
  // Kalın, düz bıyık: burnun altında geniş tek parça, uçları yuvarlak.
  const stache: Mesh[] = []
  const bar = part(box(0.34, 0.07, 0.07), browM, 0, -0.115, 0.29)
  bar.rotation.x = -0.15
  const tipL = part(sph(0.04, 8, 6), browM, -0.17, -0.12, 0.28)
  const tipR = part(sph(0.04, 8, 6), browM, 0.17, -0.12, 0.28)
  stache.push(bar, tipL, tipR)
  // Taç (sivri uçlu altın halka, uçlarda kırmızı taş).
  const crown = part(cyl(0.17, 0.19, 0.1, 14), gold, 0, 0.3, 0)
  const gems: Mesh[] = []
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2
    const spike = part(cone(0.035, 0.11, 4), gold, Math.cos(a) * 0.16, 0.39, Math.sin(a) * 0.16)
    gems.push(spike, part(sph(0.022, 6, 4), shine(0xff3a4a, 1.6), Math.cos(a) * 0.16, 0.45, Math.sin(a) * 0.16))
  }
  p.head.add(browL, browR, ...stache, crown, ...gems)
  // Kırmızı pelerin ve altın madalyon.
  const cape = part(cached('pigCape', () => new CylinderGeometry(0.32, 0.5, 0.85, 16, 1, true, Math.PI * 0.75, Math.PI * 1.5)), new MeshStandardMaterial({ color: 0xa02030, roughness: 0.8, side: DoubleSide }), 0, 0.55 * k, -0.06)
  const clasp = part(cyl(0.05, 0.05, 0.02, 12), gold, 0, 0.92 * k, 0.24)
  clasp.rotation.x = Math.PI / 2
  const medal = part(cyl(0.07, 0.07, 0.02, 16), gold, 0, 0.72 * k, 0.32)
  medal.rotation.x = Math.PI / 2 - 0.2
  const medalGem = part(sph(0.03, 8, 6), shine(0xff3a4a, 1.4), 0, 0.72 * k, 0.34)
  p.hips.add(cape, clasp, medal, medalGem)
  return p
}

/* ---------------- Tombişler: Altınların kuzenleri — tombul, bebek yüzlü, süzülen minikler ----------------
   Koca yuvarlak kafa, pembe yanaklar, yumru göbek, minik kol-bacak. Altın tulum, önlük, tepesinde püsküllü
   yumuşak külah ve alnında Altınlarınkine benzeyen küçük bir yıldız: akraba olduklarını hemen belli eder. */
function cherub(look: CreatureLook): Parts {
  const p = frame()
  const skin = mat(look.skin ?? 0xffd9c2, { rough: 0.55, glow: 0.18 })
  const suit = mat(look.body ?? 0xf2c860, { rough: 0.5, metal: 0.3, glow: 0.14 })
  const bibM = mat(0xfff6e4, { rough: 0.7, glow: 0.12 })
  const starM = shine(0xffd34a, 2.2)
  p.legL.position.set(-0.13, 0.3, 0)
  p.legR.position.set(0.13, 0.3, 0)
  for (const leg of [p.legL, p.legR]) {
    const thigh = part(sph(0.1, 10, 8), suit, 0, -0.08, 0)
    thigh.scale.set(1, 1.2, 1)
    const foot = part(sph(0.085, 10, 8), skin, 0, -0.22, 0.04)
    foot.scale.set(1, 0.7, 1.35)
    leg.add(thigh, foot)
  }
  // Tombul gövde: armut göbek, önlük, önlükte yıldız.
  const body = part(sph(0.28, 16, 12), suit, 0, 0.48, 0)
  body.scale.set(1.1, 1, 1)
  const belly = part(sph(0.2, 12, 10), skin, 0, 0.46, 0.15)
  belly.scale.set(1, 0.95, 0.62)
  const bib = part(sph(0.17, 12, 8), bibM, 0, 0.66, 0.2)
  bib.scale.set(1.05, 0.75, 0.35)
  const bibStar = part(oct(0.035), starM, 0, 0.66, 0.27)
  // Minik kanatçıklar: süzülmelerinin sebebi (kuzenleri gibi havada dururlar).
  const wingM = new MeshBasicMaterial({ color: 0xfff1c0, transparent: true, opacity: 0.55, side: DoubleSide, depthWrite: false })
  const wings: Mesh[] = []
  for (const side of [-1, 1]) {
    const w = part(sph(0.15, 10, 6), wingM, side * 0.2, 0.68, -0.26)
    w.scale.set(1.3, 0.8, 0.12)
    w.rotation.y = side * 0.6
    w.name = 'wing'
    w.userData.side = side
    wings.push(w)
  }
  p.armL.position.set(-0.3, 0.6, 0)
  p.armR.position.set(0.3, 0.6, 0)
  for (const arm of [p.armL, p.armR]) {
    const up = part(sph(0.075, 10, 8), suit, 0, -0.07, 0)
    up.scale.set(1, 1.3, 1)
    arm.add(up, part(sph(0.07, 10, 8), skin, 0, -0.2, 0.02))
  }
  // Kafa: kocaman (gövdenin iki katı), yuvarlak bebek kafası; iri parlak gözler, al yanaklar, emzik,
  // tek tutam perçem ve püsküllü külah.
  p.head.position.set(0, 1.16, 0.02)
  const head = part(sph(0.54, 24, 18), skin)
  head.scale.set(1.1, 1, 1.02)
  p.head.add(head)
  p.head.add(cuteEye(0.15, 0x3a2410, -0.2, 0.04, 0.42), cuteEye(0.15, 0x3a2410, 0.2, 0.04, 0.42))
  p.head.add(blush(-0.34, -0.14, 0.4, 0.1), blush(0.34, -0.14, 0.4, 0.1))
  p.head.add(smile(0.05, -0.2, 0.5))
  // Emzik: pembe kalkan, beyaz halka.
  const pacM = mat(0xff9ec4, { rough: 0.4, glow: 0.2 })
  const pac = part(cyl(0.11, 0.11, 0.03, 16), pacM, 0, -0.27, 0.53)
  pac.rotation.x = Math.PI / 2
  const pacRing = part(tor(0.06, 0.016), bibM, 0, -0.27, 0.57)
  p.head.add(pac, pacRing)
  // Kocaman kulak memeleri.
  for (const side of [-1, 1]) {
    const ear = part(sph(0.1, 10, 8), skin, side * 0.58, 0, 0)
    ear.scale.set(0.5, 1, 0.8)
    p.head.add(ear)
  }
  const curl = part(tor(0.07, 0.022), mat(0xf6dc7a, { rough: 0.5, glow: 0.2 }), 0, 0.46, 0.3)
  curl.rotation.y = Math.PI / 2
  const hat = part(cone(0.3, 0.42, 16), suit, 0, 0.6, -0.08)
  hat.rotation.x = -0.25
  const brim = part(tor(0.3, 0.055), bibM, 0, 0.42, -0.04)
  brim.rotation.x = Math.PI / 2 - 0.25
  const tassel = part(sph(0.08, 10, 8), bibM, 0, 0.84, -0.18)
  const brow = part(oct(0.04), starM, 0, 0.34, 0.46)
  p.head.add(curl, hat, brim, tassel, brow)
  p.hips.add(body, belly, bib, bibStar, ...wings)
  p.wiggle.push(tassel, ...wings)
  return p
}

/* Altın Anahtarlar: yalnız Jüpiter'de yaşayan yerli tür. Yüzlü altın bir anahtar: yuvarlak başında yüz, ucunda
   delik, gövdesi anahtar sapı, altında dişler. Küçükleri sürü hâlinde zıplar, Büyük Anahtar süzülür. */
let keyFaceTex: Texture | null = null
function keyFace() {
  if (!keyFaceTex) {
    keyFaceTex = new TextureLoader().load('tex/jupiter/key-face.png')
    keyFaceTex.colorSpace = SRGBColorSpace
  }
  return keyFaceTex
}
function goldKeyParts(k: number): Parts {
  const p = frame()
  const gold = mat(0xd9a63a, { metal: 0.85, rough: 0.3, glow: 0.12 })
  const deep = mat(0xa8781e, { metal: 0.8, rough: 0.35 })
  // Baş: kalın altın disk, iki yüzünde yüz; tepede halka deliği.
  const bow = part(cached('keyBow', () => new CylinderGeometry(0.46, 0.46, 0.16, 30)), gold, 0, 0.12, 0)
  bow.rotation.x = Math.PI / 2
  const faceM = new MeshStandardMaterial({ map: keyFace(), transparent: true, alphaTest: 0.4, metalness: 0.35, roughness: 0.45, emissive: 0xffffff, emissiveMap: keyFace(), emissiveIntensity: 0.22 })
  const front = part(cached('keyFace', () => new CircleGeometry(0.43, 30)), faceM, 0, 0.12, 0.083)
  const back = part(cached('keyFace', () => new CircleGeometry(0.43, 30)), faceM, 0, 0.12, -0.083)
  back.rotation.y = Math.PI
  const ring = part(cached('keyRing', () => new TorusGeometry(0.13, 0.055, 8, 18)), gold, 0, 0.62, 0)
  const rim = part(cached('keyRim', () => new TorusGeometry(0.46, 0.035, 8, 30)), deep, 0, 0.12, 0)
  p.head.add(bow, front, back, ring, rim)
  p.head.position.set(0, 1.12, 0)
  // Sap ve dişler.
  const neck = part(cyl(0.1, 0.12, 0.12, 12), deep, 0, 0.98, 0)
  const shaft = part(box(0.16, 0.66, 0.1), gold, 0, 0.6, 0)
  const t1 = part(box(0.2, 0.1, 0.09), gold, 0.15, 0.4, 0)
  const t2 = part(box(0.14, 0.09, 0.09), gold, 0.13, 0.28, 0)
  const t3 = part(box(0.22, 0.1, 0.09), gold, 0.16, 0.16, 0)
  const groove = part(box(0.04, 0.5, 0.11), deep, -0.03, 0.62, 0)
  p.hips.add(neck, shaft, t1, t2, t3, groove)
  // Küçük altın ayaklar ve kollar (yürür, vurur).
  const foot = (x: number) => part(box(0.12, 0.14, 0.16), deep, x, -0.07, 0.02)
  p.legL.position.set(-0.08, 0.16, 0)
  p.legR.position.set(0.08, 0.16, 0)
  p.legL.add(foot(0))
  p.legR.add(foot(0))
  const arm = () => part(box(0.07, 0.3, 0.07), gold, 0, -0.15, 0)
  p.armL.position.set(-0.13, 0.82, 0)
  p.armR.position.set(0.13, 0.82, 0)
  p.armL.add(arm())
  p.armR.add(arm())
  p.hips.scale.setScalar(k)
  p.wiggle.push(ring)
  return p
}
function goldKey(_look: CreatureLook): Parts {
  return goldKeyParts(1)
}
function goldKeyBoss(_look: CreatureLook): Parts {
  const p = goldKeyParts(1.35)
  p.head.scale.setScalar(1.35)
  p.head.position.multiplyScalar(1.35)
  // Büyük Anahtar: başının çevresinde altın taç dişleri.
  const gold = mat(0xf2c24a, { metal: 0.9, rough: 0.2, glow: 0.3 })
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2
    const spike = part(cone(0.05, 0.16, 4), gold, Math.cos(a) * 0.5, 0.12 + Math.sin(a) * 0.5, 0)
    spike.rotation.z = a - Math.PI / 2
    p.head.add(spike)
  }
  return p
}

const BUILDERS: Record<CreatureForm, (look: CreatureLook) => Parts> = {
  astronaut,
  colonist,
  shade,
  bighead,
  crystal,
  belly,
  sprout,
  golem,
  regal,
  yeti,
  wild,
  gariban,
  garibanBoss,
  cherub,
  goldKey,
  goldKeyBoss,
}

/** Tür görünümünden yürüyen bir gövde kurar. Ayaklar kökün `FEET` kadar altındadır. */
export function buildCreature(look: CreatureLook): Rig {
  const p = BUILDERS[look.form](look)
  connectParts(p)
  const root = new Group()
  const lift = new Group() // stepRig'in zıplama/süzülme için oynattığı ara katman
  lift.position.y = FEET
  p.hips.add(p.head, p.armL, p.armR, p.legL, p.legR)
  lift.add(p.hips)
  root.add(lift)
  root.userData.form = look.form
  if (p.hips.userData.cape) root.userData.cape = p.hips.userData.cape
  if (p.hips.userData.hair) root.userData.hair = p.hips.userData.hair
  return { root, armL: p.armL, armR: p.armR, legL: p.legL, legR: p.legR, head: p.head, style: look.style, hips: lift, wiggle: p.wiggle }
}

/* ---------------- Yancılar: her ırkın küçük, sade sürümü ----------------
   Ana karakterle aynı renkler ve o ırkı tanıtan tek bir imza parça; 10–14 parça (ana karakterler 25–40).
   Kalabalık nüfus telefonu daha az yorar, büyük = güçlü göz kararıyla okunur. */
function minionParts(look: CreatureLook): Parts {
  const p = frame()
  const bodyHex = look.body ?? 0x8fd0c6
  const skinHex = look.skin ?? bodyHex
  const body = mat(bodyHex, { glow: 0.16, rough: 0.5 })
  const skin = mat(skinHex, { glow: 0.18, rough: 0.45 })
  const dark = mat(look.leg ?? 0x3a3a44, { rough: 0.7 })
  const form = look.form
  // Gövde biçimi
  let torso: Mesh
  if (form === 'crystal') {
    torso = part(oct(0.3), mat(bodyHex, { glow: 0.55, rough: 0.1, opacity: 0.8 }), 0, 0.6, 0)
    torso.scale.set(1, 1.3, 0.9)
  } else if (form === 'golem') {
    torso = part(ico(0.34, 0), mat(0x5a3a2c, { rough: 0.95 }), 0, 0.62, 0)
  } else if (form === 'belly') {
    torso = part(sph(0.4, 14, 12), body, 0, 0.55, 0)
  } else if (form === 'shade') {
    torso = part(cone(0.24, 0.8, 7), body, 0, 0.8, 0)
    torso.rotation.x = Math.PI
  } else if (form === 'regal') {
    torso = part(cone(0.26, 0.75, 10), mat(bodyHex, { metal: 0.6, rough: 0.3, glow: 0.18 }), 0, 0.42, 0)
  } else if (form === 'cherub') {
    // Tombiş yancısı: tombul göbek, önlük.
    torso = part(sph(0.26, 14, 12), body, 0, 0.5, 0)
    torso.scale.set(1.1, 1, 1)
  } else {
    torso = part(sph(0.3, 12, 10), body, 0, 0.6, 0)
    torso.scale.set(1, 1.1, 0.9)
  }
  // Kafa
  const big = form === 'bighead' || form === 'cherub'
  const headR = form === 'cherub' ? 0.44 : big ? 0.36 : form === 'belly' ? 0.26 : 0.24
  p.head.position.set(0, form === 'belly' ? 1.02 : form === 'shade' ? 1.3 : form === 'cherub' ? 1.12 : big ? 1.18 : 1.05, form === 'shade' ? 0.12 : 0)
  const head = part(sph(headR, 14, 12), form === 'golem' ? mat(0x4a2e22, { rough: 0.9 }) : form === 'shade' || form === 'crystal' ? body : skin)
  if (big) head.scale.set(1.15, 0.95, 1)
  p.head.add(head)
  // Gözler: Gölge tek kırmızı göz, golem lav yarıkları, diğerleri tatlı iri gözler
  if (form === 'shade') {
    p.head.add(part(sph(0.08, 10, 8), shine(0xff2a2a, 2.2), 0, 0.02, headR * 0.88))
  } else if (form === 'golem') {
    for (const x of [-0.08, 0.08]) p.head.add(part(box(0.08, 0.03, 0.03), shine(0xff6a1a, 1.8), x, 0, headR * 0.92))
  } else if (form === 'regal') {
    for (const x of [-0.07, 0.07]) p.head.add(part(sph(0.035, 6, 6), shine(0xffc23a, 2), x, 0.02, headR * 0.9))
  } else {
    const e = big ? 0.13 : 0.075
    const iris = form === 'astronaut' || form === 'colonist' ? 0x1c140e : 0x10141e
    p.head.add(cuteEye(e, iris, -headR * 0.42, 0.02, headR * 0.78), cuteEye(e, iris, headR * 0.42, 0.02, headR * 0.78))
  }
  // İmza parça
  switch (form) {
    case 'astronaut': {
      p.head.add(part(sph(headR + 0.08, 14, 12), mat(0x9fd8ff, { rough: 0.05, metal: 0.3, glow: 0.25, opacity: 0.3 })))
      torso.material = mat(0xf2f4f8, { rough: 0.45 })
      break
    }
    case 'colonist': {
      p.head.add(part(box(0.34, 0.08, 0.06), shine(0xffa04a, 1.5), 0, 0.02, headR * 0.92))
      break
    }
    case 'shade': {
      for (const side of [-1, 1]) {
        const horn = part(cone(0.04, 0.3, 5), mat(0xd8cbb8), side * 0.13, 0.24, -0.04)
        horn.rotation.z = side * -0.35
        p.head.add(horn)
      }
      break
    }
    case 'bighead': {
      for (const side of [-1, 1]) {
        const stalk = part(cyl(0.015, 0.015, 0.32, 5), skin, side * 0.17, 0.44, 0)
        stalk.rotation.z = side * -0.35
        stalk.add(part(sph(0.06, 8, 6), shine(0x9cf2ff, 1.8), 0, 0.18, 0))
        p.head.add(stalk)
        p.wiggle.push(stalk)
      }
      break
    }
    case 'crystal': {
      p.head.add(part(cone(0.05, 0.28, 4), mat(bodyHex, { glow: 0.6, opacity: 0.8 }), 0, 0.3, 0))
      break
    }
    case 'cherub': {
      // Al yanaklar, emzik, perçem; sırtta minik kanatçıklar, önlükte yıldız.
      p.head.add(blush(-0.28, -0.12, 0.34, 0.08), blush(0.28, -0.12, 0.34, 0.08))
      const pac = part(cyl(0.08, 0.08, 0.025, 14), mat(0xff9ec4, { rough: 0.4, glow: 0.2 }), 0, -0.22, 0.43)
      pac.rotation.x = Math.PI / 2
      p.head.add(pac)
      const curl = part(tor(0.05, 0.018), mat(0xf6dc7a, { rough: 0.5, glow: 0.2 }), 0, 0.42, 0.18)
      curl.rotation.y = Math.PI / 2
      p.head.add(curl)
      const bib = part(sph(0.15, 10, 8), mat(0xfff6e4, { rough: 0.7, glow: 0.12 }), 0, 0.6, 0.17)
      bib.scale.set(1, 0.7, 0.35)
      p.hips.add(bib, part(oct(0.03), shine(0xffd34a, 2.2), 0, 0.6, 0.23))
      const wingM = new MeshBasicMaterial({ color: 0xfff1c0, transparent: true, opacity: 0.55, side: DoubleSide, depthWrite: false })
      for (const side of [-1, 1]) {
        const w = part(sph(0.12, 8, 6), wingM, side * 0.17, 0.62, -0.22)
        w.scale.set(1.3, 0.8, 0.12)
        w.rotation.y = side * 0.6
        w.name = 'wing'
        w.userData.side = side
        p.hips.add(w)
        p.wiggle.push(w)
      }
      break
    }
    case 'belly': {
      for (const side of [-1, 1]) {
        const frond = part(cap(0.03, 0.16), mat(0xff8fb8, { glow: 0.35 }), side * 0.3, 0.06, -0.03)
        frond.rotation.z = side * -1.1
        p.head.add(frond)
        p.wiggle.push(frond)
      }
      break
    }
    case 'sprout': {
      const stem = part(cyl(0.02, 0.025, 0.24, 5), mat(0x8fd86a, { glow: 0.25 }), 0, 0.32, 0)
      const lf = part(sph(0.12, 8, 6), mat(0x8fd86a, { glow: 0.25 }), 0.08, 0.12, 0)
      lf.scale.set(1.2, 0.2, 0.6)
      stem.add(lf)
      p.head.add(stem)
      p.wiggle.push(stem)
      break
    }
    case 'golem': {
      for (const side of [-1, 1]) {
        const horn = part(cone(0.05, 0.24, 5), mat(0x2a1a12), side * 0.2, 0.18, 0)
        horn.rotation.z = side * -0.7
        p.head.add(horn)
      }
      break
    }
    case 'regal': {
      const halo = part(tor(0.2, 0.022), shine(0xffe7a0, 1.8), 0, 0.36, 0)
      halo.rotation.x = Math.PI / 2
      p.head.add(halo)
      break
    }
    case 'yeti': {
      for (const side of [-1, 1]) {
        const horn = part(cone(0.04, 0.14, 5), mat(0xd8e6f0), side * 0.16, 0.22, 0)
        horn.rotation.z = side * -0.4
        p.head.add(horn)
      }
      break
    }
    default: {
      for (const side of [-1, 1]) {
        const ear = part(cap(0.05, 0.16), body, side * 0.17, 0.26, -0.03)
        ear.rotation.z = side * -0.35
        p.head.add(ear)
        p.wiggle.push(ear)
      }
    }
  }
  // Kollar ve bacaklar: kısa, sade
  const limbMat = form === 'astronaut' ? mat(0xf2f4f8) : form === 'golem' ? mat(0x5a3a2c, { rough: 0.95 }) : body
  const w = form === 'belly' ? 0.42 : form === 'golem' ? 0.38 : 0.3
  p.armL.position.set(-w, 0.74, 0)
  p.armR.position.set(w, 0.74, 0)
  for (const arm of [p.armL, p.armR]) arm.add(part(cap(0.06, 0.16), limbMat, 0, -0.14, 0))
  p.legL.position.set(-0.11, form === 'regal' ? 0.12 : 0.3, 0)
  p.legR.position.set(0.11, form === 'regal' ? 0.12 : 0.3, 0)
  for (const leg of [p.legL, p.legR]) leg.add(part(cap(0.07, form === 'regal' ? 0.02 : 0.12), form === 'astronaut' ? mat(0x3d4658) : dark, 0, -0.15, 0.02))
  p.hips.add(torso)
  // Sivri uçlu gövdelerde (Gölge, Işıltı) bacaklar boşta kalmasın: küçük bir leğen.
  if (form === 'shade' || form === 'crystal') {
    const pelvis = part(sph(0.13, 12, 10), form === 'crystal' ? mat(bodyHex, { glow: 0.45, rough: 0.2 }) : body, 0, 0.36, 0)
    pelvis.scale.set(1.45, 0.85, 1.05)
    p.hips.add(pelvis)
  }
  return p
}

/** Yancı gövdesi: ırkın küçük, sade sürümü. Ayaklar ana karakterlerdeki gibi `FEET` hizasında. */
export function buildMinion(look: CreatureLook): Rig {
  const p = minionParts(look)
  connectParts(p)
  const root = new Group()
  const lift = new Group()
  lift.position.y = FEET
  p.hips.add(p.head, p.armL, p.armR, p.legL, p.legR)
  lift.add(p.hips)
  root.add(lift)
  root.userData.form = look.form
  root.userData.minion = true
  const style: RigStyle = look.style === 'float' ? 'float' : look.style === 'stalk' ? 'stalk' : look.style === 'waddle' ? 'waddle' : 'hop'
  return { root, armL: p.armL, armR: p.armR, legL: p.legL, legR: p.legR, head: p.head, style, hips: lift, wiggle: p.wiggle }
}
