// Yaya dövüşü, yetenekler, emir paneli (Game sınıfının metotları; game.ts bunları Game.prototype'a ekler).
import { Game } from '../game'
import { AdditiveBlending, Box3, BoxGeometry, Color, DoubleSide, Group, Matrix4, CylinderGeometry, MeshStandardMaterial, OctahedronGeometry, Mesh, MeshBasicMaterial, Quaternion, RingGeometry, SphereGeometry, Sprite, TorusGeometry, SpriteMaterial, Vector3 } from 'three'
import { buildDwelling, buildBar, buildCuteAlien, paintBar, paintLabel, type Rig, buildTurret } from '../meshes'
import { ORIGINS, UNIVERSES, homeSystem, type OriginId, type PlanetDef, type UniId } from '../origins'
import { SETTLER, BASE_COST_HOME, CORE_RADIUS, CORE_REACH, FIRST_WAVE_DELAY, OUTPOST_COST, TURRET_HULL, TURRET_RADIUS, coreHullMax, settlerCap, isHero, POSTURES, TRAIN_COST, TRAIN_TIME, type TurretKind, turretLvlMul, COMMANDER_COST, COMMANDER_TIME, type Colony, type ColonyOrder, type SquadOrder, COLONY_ORDERS, SQUAD_ORDERS, type Turret, type Unit } from '../colony'
import { FEET, buildCreature, buildMinion } from '../creatures'
import { buildLandmark, planetLook, spinLandmark } from '../planets'
import { factionName, footTrait, originLook } from '../species'
import { skillOf } from '../skills'
import { friendly } from '../diplomacy'
import { PLANET_SIZE } from '../worldgen'
import { writeRun } from '../persist'
import { type Fleet, type Enemy, type Planet, type Local, COLONY_KEYS, type Gate, vA, vB, vH, vI, vJ, vK, vL, vM, vO1, vO2, vFa, vFb, qB, basis, WORLD_UP, AXIS_X, AXIS_Y, clamp, fmt, type HitBy } from './shared'

export const yayaMethods = {
  /** Ağa gemiye taş atar (gemideyken): taş elinden çıkar, gemiyi kovalar; isabet 3 hasar. */
  throwShipStone(this: Game, local: Local, planet: Planet, alt: number) {
    const from = local.root.position.clone().addScaledVector(local.home, local.root.scale.x * 1.8)
    const mesh = this.stoneMesh()
    mesh.scale.setScalar(clamp(local.root.scale.x / local.base, 1, 2.2))
    mesh.position.copy(from)
    this.mapRoot.add(mesh)
    this.stones.push({ mesh, from, to: this.pos.clone(), t: 0, dur: clamp(from.distanceTo(this.pos) / 90, 0.6, 2.6), target: 'ship', planet, arc: 0 })
    if (local.root.userData.form === 'goldKeyBoss') this.audio.sample('anahtar-bagirma', clamp(1 - alt / 300, 0.3, 1.2), 3)
    else this.audio.sample('aga-vurus', clamp(1 - alt / 300, 0.3, 1.2))
  },

  tryPunch(this: Game) {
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
      // Barıştaki ırkın askerine vurursan barış bozulur; müttefike vurulmaz.
      if (!this.breakPeace(u.faction)) continue
      landed = true
      this.hitUnit(u, dmg, vJ, planet, true, 'player')
    }
    // Düşman üssünün taretleri ve çekirdeği de yumrukla yıkılır.
    const c = this.colonyHere(planet)
    if (c && !this.mine(c)) {
      for (const t of c.turrets.slice()) {
        if (!t.alive) continue
        this.surfacePos(this.worldDir(t.dir, planet, vL), planet, 1, vK)
        if (vK.distanceTo(this.pos) < reach + TURRET_RADIUS && !this.breakPeace(c.owner)) continue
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
      if (dist > 0.001 && ((dist < reach + coreR && this.footForward.dot(vK.multiplyScalar(1 / dist)) > -0.35) || touching) && this.breakPeace(c.owner)) {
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
  },

  bookmark(this: Game) {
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
  },

  escapeThroats(this: Game) {
    for (const hole of this.holes) {
      if (hole.kind !== 'worm') continue
      if (this.pos.distanceTo(hole.pos) < 36) {
        vA.copy(this.pos).sub(hole.pos)
        if (vA.lengthSq() < 1) vA.set(0, 20, 48)
        vA.setLength(48)
        this.pos.copy(hole.pos).add(vA)
      }
    }
  },

  mirrorRun(this: Game) {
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
  },

  openEnemyGate(this: Game, e: Enemy) {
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
  },

  bringThrough(this: Game, gate: Gate) {
    if (gate.brought) return
    gate.brought = true
    if (this.enemies.filter((e) => e.alive).length >= 8) return
    this.spawnMinion(gate.pos)
  },

  spawnMinion(this: Game, at: Vector3) {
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
  },

  updateGates(this: Game, dt: number) {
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
  },

  /* ---------- Üs savunması, koloniler, türler ve yüzey dövüşü ---------- */

  colonyHere(this: Game, planet: Planet | null = this.footPlanet) {
    return planet ? (this.colonies[planet.def.id] ?? null) : null
  },

  arc(this: Game, a: Vector3, b: Vector3, radius: number) {
    return Math.acos(clamp(a.dot(b), -1, 1)) * radius
  },

  /** `dir` birim yönünü `from` yönünden uzağa, büyük daire boyunca `dist` kadar kaydırır. */
  slideAway(this: Game, dir: Vector3, from: Vector3, dist: number, radius: number) {
    vH.copy(dir).multiplyScalar(dir.dot(from)).sub(from)
    if (vH.lengthSq() < 1e-8) {
      vH.crossVectors(dir, AXIS_X)
      if (vH.lengthSq() < 1e-6) vH.crossVectors(dir, AXIS_Y)
    }
    vH.normalize()
    const phi = dist / radius
    dir.multiplyScalar(Math.cos(phi)).addScaledVector(vH, Math.sin(phi)).normalize()
  },

  /** `dir`'i `target` yönüne doğru büyük daire boyunca `dist` kadar ilerletir (aşmaz). */
  slideToward(this: Game, dir: Vector3, target: Vector3, dist: number, radius: number) {
    vH.copy(target).addScaledVector(dir, -dir.dot(target))
    if (vH.lengthSq() < 1e-10) return
    vH.normalize()
    const phi = Math.min(dist / radius, Math.acos(clamp(dir.dot(target), -1, 1)))
    dir.multiplyScalar(Math.cos(phi)).addScaledVector(vH, Math.sin(phi)).normalize()
  },

  worldDir(this: Game, local: Vector3, planet: Planet, out: Vector3) {
    return out.copy(local).applyQuaternion(planet.mesh.quaternion).normalize()
  },

  surfacePos(this: Game, dir: Vector3, planet: Planet, lift: number, out: Vector3) {
    return out.copy(planet.pos).addScaledVector(dir, planet.def.radius + lift)
  },

  stand(this: Game, obj: Group, dir: Vector3, radius: number, lift = 0) {
    obj.position.copy(dir).multiplyScalar(radius + lift)
    vH.copy(AXIS_Y).cross(dir)
    if (vH.lengthSq() < 1e-6) vH.set(1, 0, 0)
    vH.normalize()
    vI.crossVectors(vH, dir).normalize()
    obj.quaternion.setFromRotationMatrix(basis.makeBasis(vH, dir, vI))
  },

  detachColony(this: Game, c: Colony) {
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
  },

  clearColonies(this: Game) {
    for (const c of Object.values(this.colonies)) this.detachColony(c)
    this.colonies = {}
    this.incomeAcc = 0
  },

  buildTurretMesh(this: Game, c: Colony, kind: TurretKind = 'kara', lvl = 1) {
    const look = originLook(c.owner)
    return buildTurret(look.form, look.body ?? 0x8a8f9c, kind, lvl)
  },

  attachColony(this: Game, c: Colony, planet: Planet) {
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
  },

  /** Yörüngeden görünen garnizon: üssün çevresinde nöbet tutan figürler (en çok 8). Gemiyle yaklaşınca
   *  üssün savunmasını görürsün; inince yerlerini gerçek askerler alır. */
  buildGarrisonShow(this: Game, c: Colony, planet: Planet, root: Group) {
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
  },

  /** Üssün yakınında hep birkaç yatak olsun: en yakın yataklar uzaktaysa 25–45 birim ötesine taşınır
   *  (işçiler ve oyuncu kaynak için gezegenin öbür ucuna yürümesin). */
  pullDeposits(this: Game, c: Colony, planet: Planet) {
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
  },

  /** Anıtın gerçek ayak izi: yere yakın her parçanın yatay sınırı bir engel dairesine dönüşür
   *  (ör. Dünya'nın cam kulesi çekirdekten uzağa taşıyor; eskiden içinden geçiliyordu). */
  coreFootprint(this: Game, core: Group, R: number) {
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
  },

  buildDistrict(this: Game, c: Colony, planet: Planet, root: Group) {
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
  },

  attachColonies(this: Game) {
    for (const c of Object.values(this.colonies)) {
      if (c.universe !== this.universeId) continue
      const planet = this.planets.find((p) => p.def.id === c.planetId)
      if (planet) this.attachColony(c, planet)
    }
  },

  addTurret(this: Game, c: Colony, planet: Planet, localDir: Vector3, kind: TurretKind = 'kara', lvl = 1) {
    const m = this.buildTurretMesh(c, kind, lvl)
    const t: Turret = { dir: localDir.clone().normalize(), root: m.root, head: m.head, cool: 0.6, hull: Math.round(TURRET_HULL * turretLvlMul(lvl)), alive: true, kind, lvl }
    this.stand(t.root, t.dir, planet.def.radius)
    c.root?.add(t.root)
    c.turrets.push(t)
    return t
  },

  toLocal(this: Game, worldDir: Vector3, planet: Planet, out: Vector3) {
    return out.copy(worldDir).applyQuaternion(qB.copy(planet.mesh.quaternion).invert()).normalize()
  },

  /** Çekirdekle etkileşim mesafesi: anıtın gerçek ayak izinin kenarından ~4 birim (büyük anıtlarda içine girilemiyor). */
  coreReach(this: Game, c: Colony) {
    const r = c.core?.userData.reach as number | undefined
    return Math.max(CORE_REACH, r ?? 0)
  },

  coreDistance(this: Game, c: Colony, planet: Planet) {
    this.worldDir(c.dir, planet, vJ)
    vK.copy(this.pos).sub(planet.pos).normalize()
    return this.arc(vJ, vK, planet.def.radius)
  },

  impact(this: Game, at: Vector3, dmg: number, rig: Rig | null, hex: number, up: Vector3, by: HitBy = 'player') {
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
  },

  footHurt(this: Game, dmg: number) {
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
  },

  destroyTurret(this: Game, c: Colony, t: Turret, planet: Planet) {
    t.alive = false
    this.surfacePos(this.worldDir(t.dir, planet, vJ), planet, 1.2, vM)
    this.sparks.burst(vM, 0xffa060, 16, 10, 1.3, vJ)
    this.spawnBoom(vM, 0.6, 0xffa060)
    t.root.removeFromParent()
    this.disposeMats(t.root)
    c.turrets = c.turrets.filter((x) => x !== t)
    this.audio.boom()
  },

  paintCoreBar(this: Game, c: Colony | null) {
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
  },

  mine(this: Game, c: Colony) {
    return c.owner === this.originId
  },

  colonyCount(this: Game) {
    return Object.values(this.colonies).filter((c) => this.mine(c) && c.founded).length
  },

  colonyBonus(this: Game) {
    return Math.min(0.6, this.colonyCount() * 0.1)
  },

  hostileToPlayer(this: Game, faction: string) {
    return faction !== this.originId && !friendly(this.rel[faction as OriginId])
  },

  /** Gezegenin yaşanabilirliği nüfus tavanını değiştirir: yeşil/okyanus dünyalar kalabalık, buz ve lav seyrek. */
  planetCapMul(this: Game, planetId: string, system: UniId) {
    const def = UNIVERSES[system]?.planets.find((p) => p.id === planetId)
    if (!def) return 1
    const b = planetLook(def, system).biome
    const rich = b === 'earth' || b === 'ocean' || b === 'forest' ? 1.35 : b === 'ice' || b === 'lava' || b === 'dark' ? 0.8 : b === 'dwarf' ? 0.7 : 1
    // Büyük gezegen daha çok asker barındırır (küçük ×0,6 … dev ×1,6).
    const size = clamp(def.radius / (90 * PLANET_SIZE), 0.6, 1.6)
    return rich * size
  },

  /** Üsse asker ekler, tavanı (gezegen büyüklüğü × üs seviyesi) aşmaz. Sığmayan senin askerinse üssün
   * yanında kamp kurar (silinmez); başka ırkın askeriyse evine döner. Eklenen sayıyı döndürür. */
  addPop(this: Game, c: Colony, n: number) {
    const CAMP_MAX = 30
    if (n <= 0) return 0
    const room = Math.max(0, this.capOf(c) - c.pop)
    const put = Math.min(n, room)
    c.pop += put
    const over = Math.round(n - put)
    if (over > 0 && this.mine(c)) {
      // Kamp da sınırlı (CAMP_MAX): daha fazlası gelmez, sana söylenir.
      const inCamp = this.stranded.filter((s) => s.planetId === c.planetId).reduce((a, s) => a + s.crew.length, 0)
      const toCamp = Math.max(0, Math.min(over, CAMP_MAX - inCamp))
      if (toCamp) this.stranded.push({ planetId: c.planetId, universe: c.universe, dir: c.dir.clone(), crew: Array.from({ length: toCamp }, () => ({ kind: 'settler' as const, hull: SETTLER.settler.hull, hullMax: SETTLER.settler.hull })) })
      const turned = over - toCamp
      this.toast(`${c.planetName} dolu (${this.capOf(c)} kişi, ${c.level}. seviye üs): ${toCamp ? `${toCamp} kişi üssün yanında kampta bekliyor` : 'kamp da dolu'}${turned ? `, ${turned} kişi alınamadı` : ''}. Üssü geliştir ya da ekibine al.`)
    }
    return put
  },

  capOf(this: Game, c: Colony) {
    const base = settlerCap(c.level, c.turrets.length) * this.planetCapMul(c.planetId, c.universe)
    if (this.mine(c)) return Math.max(2, Math.round(base))
    // Güçlü ırkların üsleri kalabalık; ana üsler daha da kalabalık.
    const homeBase = Boolean(UNIVERSES[c.universe]?.planets.find((d) => d.id === c.planetId)?.home)
    return Math.max(2, Math.min(34, Math.round(base * this.tierMul(c.owner) * (homeBase ? 1.45 : 1))))
  },

  /** Eğitimdeki keşif gemisi komşu türden gelir (ilk solucan deliğinin arkasındaki ırk). */
  scoutFaction(this: Game): OriginId {
    const home = homeSystem(this.originId)
    const to = UNIVERSES[home].holes.find((h) => h.kind === 'worm' && h.to)?.to as UniId | undefined
    const o = to ? ORIGINS.find((x) => homeSystem(x.id) === to) : undefined
    return o && o.id !== this.originId ? o.id : (ORIGINS.find((x) => x.id !== this.originId)?.id ?? 'mars')
  },

  spawnScout(this: Game) {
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
  },

  /** Birlikler hep gezegen yüzeyine dik durur: baktıkları yön korunur, "yukarı" yüzey normalidir.
   *  (Eskiden inişteki düzleme göre kalan yönelim yüzünden bazıları yan yatıyordu.) */
  uprightUnits(this: Game) {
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
  },

  /** Etkin yetenekten gelen hasar çarpanı (Altın hale; Gölge adımında oyuncunun yumruğu). */
  skillDmgMul(this: Game, player = false) {
    if (this.skillT <= 0) return 1
    const id = skillOf(this.originId).id
    if (id === 'halo') return 1.5
    if (id === 'shadow' && player) return 3
    return 1
  },

  skillGuardMul(this: Game) {
    if (this.skillT <= 0) return 1
    const id = skillOf(this.originId).id
    return id === 'shell' ? 0.3 : id === 'halo' ? 0.7 : 1
  },

  /** Irk yeteneği: anlık alan etkisi ya da süreli güçlendirme. */
  useSkill(this: Game, planet: Planet) {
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
  },

  skillBanner(this: Game, name: string, text: string, color: number, sec: number) {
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
  },

  squadSkill(this: Game, planet: Planet, dt: number) {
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
  },

  /** Irk yeteneklerinin görünümü: her biri kendi efekt dizisi (yarıklar, kubbe, sütun, kristal fırtınası...). */
  skillVisual(this: Game, id: string, planet: Planet, up: Vector3, color: number, radius: number, dur: number) {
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
  },

  /** Yeteneğin yüzeyde genişleyen halkası. */
  skillFx(this: Game, planet: Planet, color: number, radius: number) {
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
  },

  /** Dizilim noktası: her birim sırayla bir tarete atanır; önünde (dışa doğru) ya da arkasında (çekirdeğe doğru) durur. */
  formationGoal(this: Game, u: Unit, c: Colony, planet: Planet, coreDir: Vector3, ord: ColonyOrder, out: Vector3) {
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
  },

  setColonyOrder(this: Game, o: ColonyOrder) {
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
  },

  setSquadOrder(this: Game, o: SquadOrder) {
    this.squadOrder = o
    if (o === 'bekle') this.squadHold = this.footPlanet ? this.pos.clone().sub(this.footPlanet.pos).normalize() : null
    else this.squadHold = null
    const info = SQUAD_ORDERS.find((x) => x.id === o)
    this.toast(`Ekip: ${info?.name}. ${info?.blurb ?? ''}`)
    this.audio.ui()
    this.questEvent('order')
    this.renderOrders()
  },

  toggleOrders(this: Game, force?: boolean) {
    this.orderOpen = force ?? !this.orderOpen
    this.dom.orders.classList.toggle('hidden', !this.orderOpen)
    if (this.orderOpen) this.input.exitLock()
    else if (!this.touchy() && this.mode === 'map') this.input.requestLock()
    if (this.orderOpen) this.renderOrders()
  },

  renderOrders(this: Game) {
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
  },

  offsetDir(this: Game, base: Vector3, bearing: number, dist: number, radius: number, out: Vector3) {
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
  },

  clearGround(this: Game) {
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
  },

  buildCoreMesh(this: Game, c: Colony, R = 400) {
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
  },

  newColony(this: Game, planet: { def: PlanetDef }, owner: OriginId, main: boolean, level: number, dir: Vector3, uid: UniId = this.universeId): Colony {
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
  },

  foundBase(this: Game) {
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
  },
}

// Bu dosyadaki metotların imzaları (Game sınıfına eklenir). Yeni metot eklersen imzasını buraya da yaz.
declare module '../game' {
  interface Game {
    throwShipStone(local: Local, planet: Planet, alt: number): void;
    tryPunch(): void;
    bookmark(): void;
    escapeThroats(): void;
    mirrorRun(): void;
    openEnemyGate(e: Enemy): void;
    bringThrough(gate: Gate): void;
    spawnMinion(at: Vector3): void;
    updateGates(dt: number): void;
    colonyHere(planet?: Planet | null): Colony;
    arc(a: Vector3, b: Vector3, radius: number): number;
    slideAway(dir: Vector3, from: Vector3, dist: number, radius: number): void;
    slideToward(dir: Vector3, target: Vector3, dist: number, radius: number): void;
    worldDir(local: Vector3, planet: Planet, out: Vector3): Vector3;
    surfacePos(dir: Vector3, planet: Planet, lift: number, out: Vector3): Vector3;
    stand(obj: Group, dir: Vector3, radius: number, lift?: number): void;
    detachColony(c: Colony): void;
    clearColonies(): void;
    buildTurretMesh(c: Colony, kind?: TurretKind, lvl?: number): {
        root: Group<import("three").Object3DEventMap>;
        head: Group<import("three").Object3DEventMap>;
    };
    attachColony(c: Colony, planet: Planet): void;
    buildGarrisonShow(c: Colony, planet: Planet, root: Group): Group<import("three").Object3DEventMap>;
    pullDeposits(c: Colony, planet: Planet): void;
    coreFootprint(core: Group, R: number): {
        dir: Vector3;
        r: number;
    }[];
    buildDistrict(c: Colony, planet: Planet, root: Group): void;
    attachColonies(): void;
    addTurret(c: Colony, planet: Planet, localDir: Vector3, kind?: TurretKind, lvl?: number): Turret;
    toLocal(worldDir: Vector3, planet: Planet, out: Vector3): Vector3;
    coreReach(c: Colony): number;
    coreDistance(c: Colony, planet: Planet): number;
    impact(at: Vector3, dmg: number, rig: Rig | null, hex: number, up: Vector3, by?: HitBy): void;
    footHurt(dmg: number): void;
    destroyTurret(c: Colony, t: Turret, planet: Planet): void;
    paintCoreBar(c: Colony | null): void;
    mine(c: Colony): boolean;
    colonyCount(): number;
    colonyBonus(): number;
    hostileToPlayer(faction: string): boolean;
    planetCapMul(planetId: string, system: UniId): number;
    addPop(c: Colony, n: number): number;
    capOf(c: Colony): number;
    scoutFaction(): OriginId;
    spawnScout(): Fleet;
    uprightUnits(): void;
    skillDmgMul(player?: boolean): 1 | 3 | 1.5;
    skillGuardMul(): 1 | 0.3 | 0.7;
    useSkill(planet: Planet): void;
    skillBanner(name: string, text: string, color: number, sec: number): void;
    squadSkill(planet: Planet, dt: number): void;
    skillVisual(id: string, planet: Planet, up: Vector3, color: number, radius: number, dur: number): void;
    skillFx(planet: Planet, color: number, radius: number): void;
    formationGoal(u: Unit, c: Colony, planet: Planet, coreDir: Vector3, ord: ColonyOrder, out: Vector3): void;
    setColonyOrder(o: ColonyOrder): boolean;
    setSquadOrder(o: SquadOrder): void;
    toggleOrders(force?: boolean): void;
    renderOrders(): void;
    offsetDir(base: Vector3, bearing: number, dist: number, radius: number, out: Vector3): Vector3;
    clearGround(): void;
    buildCoreMesh(c: Colony, R?: number): Group<import("three").Object3DEventMap>;
    newColony(planet: {
        def: PlanetDef;
    }, owner: OriginId, main: boolean, level: number, dir: Vector3, uid?: UniId): Colony;
    foundBase(): boolean;
  }
}
