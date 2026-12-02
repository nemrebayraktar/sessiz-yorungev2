// Atışlar, roket, uzay savaşı, HUD (Game sınıfının metotları; game.ts bunları Game.prototype'a ekler).
import { Game } from '../game'
import { Group, MathUtils, Mesh, MeshBasicMaterial, Sprite, SpriteMaterial, Vector2, Vector3 } from 'three'
import { paintBar } from '../meshes'
import { UNIVERSES, WEAPONS, homeSystem, type UniId } from '../origins'
import { WAR } from '../races'
import { setShipHalos } from '../ships'
import { factionName } from '../species'
import { friendly, stance } from '../diplomacy'
import { RADAR_RANGE, SCAN_RANGE, type Fleet, type Enemy, BURN_TIME, type Shot, type THREEGroup, type Planet, vA, vB, vC, vD, vE, vF, vQ, vR, vU, vV, qF, eTmp, qA, COARSE, vG, vO4, vO5, WORLD_UP, clamp, lerp, smoothstep, fmt, fmt2, clock, quatFromForward, shipForward, shipRight, shipUp, distPointSeg, must } from './shared'

export const uzaysavasiMethods = {
  /** Haritadaki filoya ateş: isabet çatışmayı başlatır (barıştaysanız barış bozulur). */
  shootFleet(this: Game, shot: Shot) {
    if (this.mode !== 'map' || this.layer !== 'ship' || this.fading) return false
    for (const fleet of this.fleets) {
      if (fleet.state === 'leave' && !fleet.faction) continue
      if (distPointSeg(fleet.pos, shot.prev, shot.pos) > 6.5) continue
      const f = fleet.faction
      if (f && this.allyOfMe(f)) {
        this.allyBlocked(f)
        continue
      }
      this.impactFx(shot.kind, fleet.pos, shot.pos)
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
  },

  /** Çatışma başlayınca bu filodan kaç gemi çıkar (haritada da tam bu kadar gemi görünür). */
  combatSize(this: Game, fleet: Fleet) {
    return fleet.small ? Math.max(1, Math.min(8, fleet.count)) : Math.min(8, fleet.count + 3)
  },

  /** Filonun görünüşü: ırkının gerçek gemileri, çatışmada çıkacak sayı kadar (kama düzeni).
   *  Irkı yoksa (Gariban hurdası) eski simge kalır. Irk ya da sayı değişince yeniden kurulur.
   *  Çatışma başlayınca düşman gemileri tam bu gemilerin yerinden ve yönünden doğar (ışınlanmaz). */
  fleetLook(this: Game, fleet: Fleet) {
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
  },

  fleetDuel(this: Game, fleet: Fleet, worldDt: number) {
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
  },

  /** Bir ırkın başka bir ırka baskını bu sistemdeyse: saldıran ve savunan filolar hedef gezegenin yakınında belirir. */
  /** Gemiler ve filolar gezegenlerin içinden geçmez; yüzeyin `pad` kadar dışına itilir. */
  keepOutOfPlanets(this: Game, pos: Vector3, pad: number) {
    for (const planet of this.planets) {
      const min = planet.def.radius + pad
      const d = pos.distanceTo(planet.pos)
      if (d >= min) continue
      if (d < 1e-3) pos.y += min
      else pos.sub(planet.pos).multiplyScalar(min / d).add(planet.pos)
    }
  },

  seekFleet(this: Game, fleet: Fleet, target: Vector3, worldDt: number, speed: number) {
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
  },

  updateFragments(this: Game, worldDt: number) {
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
  },

  updateEnemy(this: Game, e: Enemy, dt: number) {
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
  },

  /** Bozgun: kaybettiğini anlayan filo kaçar. Eğitimde (rehber sürerken), eğitim gemilerinde ve görev
   *  savaşlarında olmaz. Kalanlar azaldıysa (≤ üçte bir) ya da son gemi ağır hasarlıysa ve sen ayaktaysan. */
  routCheck(this: Game) {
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
  },

  /** Kaçan düşmanın sığınağı: bu sistemde taretli üssü olan gezegen (en yakın). */
  fleeHaven(this: Game): Planet | null {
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
  },

  /** Kaçan gemi: senden uzağa tam gaz, ara ara yan kırar; ~330 birim uzaklaşınca kurtulur. */
  fleeStep(this: Game, e: Enemy, dist: number, dt: number) {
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
  },

  /** Hasarlı gemiden ateş ve duman izi: gövde %50'nin altında başlar, azaldıkça yoğunlaşır. */
  damageTrail(this: Game, o: { smokeT?: number }, at: Vector3, frac: number, dt: number, size = 1) {
    if (frac >= 0.5 || frac <= 0) return
    o.smokeT = (o.smokeT ?? 0) - dt
    if (o.smokeT > 0) return
    const bad = 1 - frac / 0.5
    o.smokeT = 0.22 - bad * 0.12
    this.fx.puff(at, 0x2a2624, 1, 0.9 * size + bad * 0.6, 1.3, undefined, false)
    if (bad > 0.35 || Math.random() < 0.5) this.fx.puff(at, 0xff7a2a, 1, 0.55 * size, 0.35, undefined, true)
  },

  paintEnemyBar(this: Game, e: Enemy) {
    if (!e.bar) return
    const ctx = e.bar.userData.ctx as CanvasRenderingContext2D | null
    const tex = e.bar.userData.tex as { needsUpdate: boolean } | undefined
    if (!ctx || !tex) return
    paintBar(ctx, tex, e.hull / Math.max(1, e.hullMax), e.shield / Math.max(1, e.shieldMax))
  },

  enemyShoot(this: Game, e: Enemy, dist: number) {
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
  },

  openEnemyWell(this: Game, e: Enemy) {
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
  },

  updateShots(this: Game, dt: number) {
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
  },

  hurtPlayer(this: Game, dmg: number, quiet = false) {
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
  },

  /** Roket sıçraması: hasar + (yanıcı başlıkta) tutuşma. */
  rocketHit(this: Game, e: Enemy, dmg: number) {
    this.hurtEnemy(e, dmg)
    if (e.alive) this.igniteEnemy(e, dmg)
  },

  /** Yanıcı başlık: düşman gemi 2 sn hafifçe yanar (vuruş başına küçük bir pay). */
  igniteEnemy(this: Game, e: Enemy, dmg: number) {
    if (this.rocketBurn <= 0) return
    e.burnDps = Math.max(e.burnT && e.burnT > 0 ? (e.burnDps ?? 0) : 0, dmg * 0.07 * this.rocketBurn)
    e.burnT = BURN_TIME
    e.burnTick = e.burnTick ?? 0
  },

  /** Yanan düşman: her yarım saniyede küçük hasar ve alev. */
  burnEnemy(this: Game, e: Enemy, dt: number) {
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
  },

  hurtEnemy(this: Game, e: Enemy, dmg: number) {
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
  },

  updateBooms(this: Game, dt: number) {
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
  },

  updateCamera(this: Game, dt: number) {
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
  },

  /** Kokpit içi canlılık: kumanda kolları dönüşe göre eğilir, eller onlarla gider, ateşte geri teper, düğmeler yanıp söner. */
  cockpitFx(this: Game, on: boolean) {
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
  },

  /** Giriş, başlık ve seçim ekranı: Avlu sahnesi eski, sakin boyutuyla görünür (dev hüzmeler/hale yok). */
  preGame(this: Game) {
    return this.mode === 'intro' || this.mode === 'title' || this.mode === 'select'
  },

  titleCalm(this: Game) {
    const pre = this.preGame()
    if (this.jets) this.jets.visible = !pre && this.universeId === 'avlu'
    const giant = this.holes.find((h) => h.kind === 'hole' && h.rs > 100)
    const i = giant ? this.holes.filter((h) => h.kind === 'hole').indexOf(giant) : -1
    const disk = i >= 0 ? this.diskMeshes[i] : null
    if (disk && giant) disk.scale.setScalar(pre ? 1 : Math.max(0.5, giant.rs / 18) * 0.8)
  },

  updateLens(this: Game) {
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
  },

  refreshHud(this: Game) {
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
  },

  toggleRadar(this: Game) {
    this.radarMode = this.radarMode === 'radar' ? 'system' : 'radar'
    this.audio.ui()
  },

  /** Tek bakışta sistem: yörüngeler, gezegenler, karakollar, kapılar (nereye gittikleriyle), sen ve rotan. Kuzey yukarıda. */
  drawSystemMap(this: Game) {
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
  },

  drawRadar(this: Game) {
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
  },

  applyPresentation(this: Game) {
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
  },
}

// Bu dosyadaki metotların imzaları (Game sınıfına eklenir). Yeni metot eklersen imzasını buraya da yaz.
declare module '../game' {
  interface Game {
    shootFleet(shot: Shot): boolean;
    combatSize(fleet: Fleet): number;
    fleetLook(fleet: Fleet): void;
    fleetDuel(fleet: Fleet, worldDt: number): boolean;
    keepOutOfPlanets(pos: Vector3, pad: number): void;
    seekFleet(fleet: Fleet, target: Vector3, worldDt: number, speed: number): void;
    updateFragments(worldDt: number): void;
    updateEnemy(e: Enemy, dt: number): void;
    routCheck(): void;
    fleeHaven(): Planet | null;
    fleeStep(e: Enemy, dist: number, dt: number): void;
    damageTrail(o: {
        smokeT?: number;
    }, at: Vector3, frac: number, dt: number, size?: number): void;
    paintEnemyBar(e: Enemy): void;
    enemyShoot(e: Enemy, dist: number): void;
    openEnemyWell(e: Enemy): void;
    updateShots(dt: number): void;
    hurtPlayer(dmg: number, quiet?: boolean): void;
    rocketHit(e: Enemy, dmg: number): void;
    igniteEnemy(e: Enemy, dmg: number): void;
    burnEnemy(e: Enemy, dt: number): void;
    hurtEnemy(e: Enemy, dmg: number): void;
    updateBooms(dt: number): void;
    updateCamera(dt: number): void;
    cockpitFx(on: boolean): void;
    preGame(): boolean;
    titleCalm(): void;
    updateLens(): void;
    refreshHud(): void;
    toggleRadar(): void;
    drawSystemMap(): void;
    drawRadar(): void;
    applyPresentation(): void;
  }
}
