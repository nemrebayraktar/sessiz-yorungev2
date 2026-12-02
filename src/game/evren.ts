// Kara delikler, geçiş, baskınlar, gezegen yerleşimi (Game sınıfının metotları; game.ts bunları Game.prototype'a ekler).
import { Game } from '../game'
import { AdditiveBlending, BoxGeometry, Color, BufferAttribute, BufferGeometry, DoubleSide, Group, Line, LineSegments, LineBasicMaterial, Matrix4, CylinderGeometry, MeshStandardMaterial, Mesh, MeshBasicMaterial, SphereGeometry, Sprite, TorusGeometry, SpriteMaterial, Vector3 } from 'three'
import { buildPlanet, buildPoi, glowTexture, paintPlanet } from '../meshes'
import { ABILITY_INFO, ORIGINS, UNIVERSES, WEAPONS, starterWeapons, type AbilityId, type PlanetDef, type UniId, type WeaponId } from '../origins'
import { type Colony, COLONY_ORDERS } from '../colony'
import { WAR } from '../races'
import { dressPlanet, planetLook, scatterDeposits, scatterFeatures } from '../planets'
import { factionName } from '../species'
import { friendly } from '../diplomacy'
import { type Enemy, type ShotKind, type THREEGroup, type Planet, COLONY_KEYS, type Hole, vA, vB, vC, vD, vE, qA, vH, vI, vK, vL, vM, vO1, vO6, AXIS_Z, clamp, quatFromForward, shipForward, shipRight, shipUp, must } from './shared'

export const evrenMethods = {
  clearVignette(this: Game) {
    const v = this.fall?.vig
    if (!v || !this.fall) return
    v.group.removeFromParent()
    this.disposeMats(v.group as unknown as THREEGroup)
    this.fall.vig = null
  },

  hazards(this: Game) {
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
        // Rotan bu kapıdan geçmiyorsa yanlışlıkla başka sisteme atlama: ilk değişte kenara it, 4 sn içinde
        // yeniden girersen geçersin (bilerek girmek serbest).
        const want = this.routeGate()
        if (want && want !== hole.to && !(this.gateOk && this.gateOk.to === hole.to && this.gateOk.t > 0)) {
          vB.subVectors(this.pos, hole.pos).normalize()
          this.pos.copy(hole.pos).addScaledVector(vB, 16)
          this.vel.multiplyScalar(0.3).addScaledVector(vB, 12)
          this.gateOk = { to: hole.to, t: 4 }
          this.toast(`Bu kapı ${UNIVERSES[hole.to].name} sistemine çıkıyor; rotan ${UNIVERSES[want].name} kapısından. Yine de girmek istiyorsan 4 sn içinde tekrar gir.`)
          return false
        }
        this.gateOk = null
        this.transit(hole.to)
        return true
      }
    }
    if (this.gateOk) {
      this.gateOk.t -= 1 / 60
      if (this.gateOk.t <= 0) this.gateOk = null
    }
    return false
  },

  /** Rotanın bu sistemde kullandığı kapı (yoksa null). */
  routeGate(this: Game): UniId | null {
    const r = this.route
    if (!r) return null
    if (r.system === this.universeId) return r.kind === 'worm' && r.id !== this.universeId ? (r.id as UniId) : null
    return this.nextGate(this.universeId, r.system)
  },

  transit(this: Game, to: UniId) {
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
  },

  /** Sessiz Avlu'ya ilk varış: kara deliğin ve ona bağlanan bütün eşiklerin tanıtımı. */
  avluIntro(this: Game) {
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
  },

  lensFocus(this: Game) {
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
  },

  makeWell(this: Game, ringColor = 0xffe2b0, radius = 4.1) {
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
  },

  updateWell(this: Game, dt: number) {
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
  },

  useAbilities(this: Game, dt: number) {
    this.cd1 = Math.max(0, this.cd1 - dt)
    this.cd2 = Math.max(0, this.cd2 - dt)
    const a1 = this.input.touchAb1
    const a2 = this.input.touchAb2
    if (this.input.pressed('KeyG') || (a1 && !this.ab1Was)) this.tryAbility(1)
    if (this.input.pressed('KeyH') || (a2 && !this.ab2Was)) this.tryAbility(2)
    this.ab1Was = a1
    this.ab2Was = a2
  },

  tryAbility(this: Game, slot: 1 | 2) {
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
  },

  paintAbilities(this: Game) {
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
  },

  shotMat(this: Game, kind: ShotKind, friendly: boolean) {
    if (kind === 'goo') return this.gooMat
    if (kind === 'homing') return this.homingMat
    if (kind === 'laser') return this.laserMat
    if (kind === 'pellet') return this.pelletMat
    if (kind === 'rocket') return this.rocketMat
    if (kind === 'plasma') return this.plasmaMat
    if (kind === 'chain') return this.chainMat
    if (kind === 'flak') return this.rocketMat
    return friendly ? this.laserMat : this.boltMat
  },

  weaponNoise(this: Game) {
    if (this.weapon === 'laser') return 16
    if (this.weapon === 'spread') return 42
    if (this.weapon === 'rocket') return 34
    if (this.weapon === 'plasma') return 30
    return 22
  },

  /** Silaha göre isabet efekti: roket patlaması, plazma topu, yıldırım çakması, lazer kıvılcımı. */
  impactFx(this: Game, kind: ShotKind, at: Vector3, _from: Vector3) {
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
  },

  /** Yıldırım: iki nokta arasında kırık, parlayan bir çizgi; kısa sürede söner. */
  zap(this: Game, a: Vector3, b: Vector3, color: number) {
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
  },

  botLaunch(this: Game, dt: number) {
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
  },

  oppTick(this: Game, dt: number) {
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
  },

  spawnOpp(this: Game) {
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
  },

  clearOpp(this: Game) {
    if (!this.opp) return
    this.opp.mesh.removeFromParent()
    this.disposeMats(this.opp.mesh)
    this.opp.mesh.traverse((o) => (o as Mesh).geometry?.dispose())
    this.opp = null
    document.getElementById('opp-mark')?.classList.add('hidden')
  },

  /** Senin kolonine baskın: düşman ırk gerçek gemi ve askerle yola çıkar (sefer). Uyarı süresi, filonun
   *  varış süresidir; yetişirsen askerler dalga olarak iner, yetişemezsen üs kendi gücüyle (aynı kuralla) savunur. */
  raidTick(this: Game, dt: number) {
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
  },

  /** Uzay savaşı taktikleri: Tab hedef seç, R kaçınma taklası, B tam itki (kısa dokunulmazlık), 1–3 eşlik gemisi emirleri. */
  shipTactics(this: Game, dt: number) {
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
  },

  paintCmdStrip(this: Game) {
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
  },

  /** Savaş başında düşman rollerinin kısa özeti. */
  roleSummary(this: Game) {
    const n = (r: string) => this.enemies.filter((e) => e.alive && e.role === r).length
    const parts = [n('avci') ? `${n('avci')} avcı (hızlı, yakın)` : '', n('bombaci') ? `${n('bombaci')} bombacı (uzaktan füze)` : '', n('kalkan') ? `${n('kalkan')} kalkanlı (önce kalkanı kır)` : '']
    const giants = this.enemies.filter((e) => e.alive && e.giant).length
    if (giants) parts.push(`${giants} dev`)
    return parts.filter(Boolean).join(', ') || 'Filo üstüne geldi'
  },

  cycleTarget(this: Game) {
    const alive = this.enemies.filter((e) => e.alive)
    if (!alive.length) {
      this.pickedTarget = null
      return
    }
    alive.sort((a, b) => a.pos.distanceTo(this.pos) - b.pos.distanceTo(this.pos))
    const i = this.pickedTarget ? alive.indexOf(this.pickedTarget) : -1
    this.pickedTarget = alive[(i + 1) % alive.length]
    this.audio.ui()
  },

  sonic(this: Game) {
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
  },

  updateSonic(this: Game, dt: number) {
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
  },

  dodge(this: Game) {
    this.dodgeCd = 2.6
    this.dodgeT = 0.45
    const side = this.input.down('KeyA') ? -1 : this.input.down('KeyD') ? 1 : Math.random() < 0.5 ? -1 : 1
    this.dodgeDir = -side
    shipRight(this.quat, vH)
    this.vel.addScaledVector(vH, side * 46)
    this.fx.puff(this.pos, 0x9adfff, 4, 1.2, 0.5, undefined, true)
    this.audio.sweep(300, 900, 0.25, 'sine', 0.05)
  },

  toggleLock(this: Game) {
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
  },

  shotAssist(this: Game, fwd: Vector3): Vector3 | null {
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
  },

  /** Gemiden yere ateş: bakış yönüne yakın (seri silahta ~8°, ağırda ~3°) yerli ya da düşman askerine hafif nişan. */
  groundAssist(this: Game, fwd: Vector3): Vector3 | null {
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
  },

  firePrimary(this: Game) {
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
  },

  pollGear(this: Game) {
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
  },

  shipWeapons(this: Game) {
    return (this.owned.length ? this.owned : starterWeapons(this.originId)).slice(0, 3)
  },

  pickWeapon(this: Game, id: WeaponId) {
    if (this.weapon === id) return
    this.weapon = id
    const info = WEAPONS.find((item) => item.id === id)
    this.toast(info ? `${info.name}. ${info.blurb}` : 'Silah')
    this.audio.ui()
    this.cmdKey = ''
    this.mirrorRun()
  },

  cycleWeapon(this: Game) {
    const ids = this.owned.length ? this.owned : starterWeapons(this.originId)
    const next = ids[(Math.max(0, ids.indexOf(this.weapon)) + 1) % ids.length]
    this.weapon = next
    const info = WEAPONS.find((item) => item.id === next)
    this.toast(info ? `${info.name}. ${info.blurb}` : 'Silah')
    this.mirrorRun()
  },

  ensureBeacon(this: Game) {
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
  },

  layoutPlanets(this: Game, uni: { planets: PlanetDef[] }) {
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
  },

  scatterPois(this: Game, def: PlanetDef, mesh: Group) {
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
  },

  /** Bütün gezegenlerin yerlilerini kaldırır (yeni evren ya da yeni oyun). */
  clearLocals(this: Game) {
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
  },

  dropPop(this: Game, id: string) {
    const pop = this.pops.get(id)
    if (!pop) return
    for (const local of pop) {
      this.mapRoot.remove(local.root)
      this.disposeMats(local.root)
    }
    this.pops.delete(id)
    if (this.focusPlanet?.def.id === id) this.locals = []
  },

  setFocus(this: Game, planet: Planet | null) {
    if (planet && (this.cleared.has(planet.def.id) || this.colonyHere(planet)) && this.pops.has(planet.def.id)) {
      // Üs kurulan ya da temizlenen gezegende yerli kalmaz.
      if (this.pops.get(planet.def.id)?.every((l) => !l.alive) || this.colonyHere(planet)) this.dropPop(planet.def.id)
    }
    if (planet === this.focusPlanet) return
    for (const l of this.locals) l.root.visible = false
    this.focusPlanet = planet
    this.locals = planet ? this.ensurePop(planet) : []
    for (const l of this.locals) l.root.visible = l.alive
  },
}

// Bu dosyadaki metotların imzaları (Game sınıfına eklenir). Yeni metot eklersen imzasını buraya da yaz.
declare module '../game' {
  interface Game {
    clearVignette(): void;
    hazards(): boolean;
    routeGate(): UniId | null;
    transit(to: UniId): void;
    avluIntro(): void;
    lensFocus(): {
        pos: Vector3;
        rs: number;
    };
    makeWell(ringColor?: number, radius?: number): Group<import("three").Object3DEventMap>;
    updateWell(dt: number): void;
    useAbilities(dt: number): void;
    tryAbility(slot: 1 | 2): void;
    paintAbilities(): void;
    shotMat(kind: ShotKind, friendly: boolean): MeshBasicMaterial;
    weaponNoise(): 16 | 42 | 22 | 30 | 34;
    impactFx(kind: ShotKind, at: Vector3, _from: Vector3): void;
    zap(a: Vector3, b: Vector3, color: number): void;
    botLaunch(dt: number): void;
    oppTick(dt: number): void;
    spawnOpp(): void;
    clearOpp(): void;
    raidTick(dt: number): void;
    shipTactics(dt: number): void;
    paintCmdStrip(): void;
    roleSummary(): string;
    cycleTarget(): void;
    sonic(): boolean;
    updateSonic(dt: number): void;
    dodge(): void;
    toggleLock(): void;
    shotAssist(fwd: Vector3): Vector3 | null;
    groundAssist(fwd: Vector3): Vector3 | null;
    firePrimary(): void;
    pollGear(): void;
    shipWeapons(): WeaponId[];
    pickWeapon(id: WeaponId): void;
    cycleWeapon(): void;
    ensureBeacon(): void;
    layoutPlanets(uni: {
        planets: PlanetDef[];
    }): void;
    scatterPois(def: PlanetDef, mesh: Group): void;
    clearLocals(): void;
    dropPop(id: string): void;
    setFocus(planet: Planet | null): void;
  }
}
