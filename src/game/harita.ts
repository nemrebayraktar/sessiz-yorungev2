// Rota, galaksi ve sistem haritaları (Game sınıfının metotları; game.ts bunları Game.prototype'a ekler).
import { Game } from '../game'
import { AdditiveBlending, Color, DoubleSide, Group, MeshStandardMaterial, Mesh, MeshBasicMaterial, Quaternion, RingGeometry, SphereGeometry, Sprite, SpriteMaterial, Vector3 } from 'three'
import { buildBar, buildCuteAlien, buildFleetIcon, buildHumanFighter, addPilotSeat, buildShip, glowTexture, paintBar } from '../meshes'
import { ORIGINS, UNIVERSES, homeSystem, originById, type OriginId, type UniId } from '../origins'
import { WAR } from '../races'
import { factionName, originLook } from '../species'
import { bump, friendly, type Choice } from '../diplomacy'
import { writeSave } from '../persist'
import { SKY_RADIUS, type FleetState, type Fleet, type Enemy, type ShotKind, type Shot, type THREEGroup, type Planet, type RouteTarget, type Hole, vA, vH, vO5, vO7, clamp, fmt, quatFromForward, must } from './shared'

export const haritaMethods = {
  spawnFleet(this: Game, count: number, threat: number, at: Vector3 | undefined, state: FleetState) {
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
  },

  randomFleetPos(this: Game) {
    for (let k = 0; k < 8; k++) {
      const a = Math.random() * Math.PI * 2
      const elev = (Math.random() - 0.5) * 0.6
      const rad = 230 + Math.random() * 80
      vA.set(Math.cos(a), elev, Math.sin(a)).multiplyScalar(rad).add(this.pos)
      if (vA.length() > 80) return vA.clone()
    }
    return this.pos.clone().add(new Vector3(0, 10, -250))
  },

  removeFleet(this: Game, fleet: Fleet) {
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
  },

  /** keep: sistemden ayrılırken ırk filoları yok olmaz; sefere dönüşüp (eve ya da işlerine) yol almaya devam eder. */
  clearFleets(this: Game, keep = false) {
    if (keep) for (const f of this.fleets) if (!f.sortie && f.count > 0) this.ensureSortie(f)
    for (const f of [...this.fleets]) this.removeFleet(f)
  },

  /** Irk filosunun gemi ve mürettebatı bir üsten gelir (aynı sistemdeki üs önce); o üsten düşülür. */
  fundFleet(this: Game, f: Fleet) {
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
  },

  /** Filo yarısını kaybetti ve geride: en yakın kendi üssüne ya da boş gezegene kaçar; kazanan peşine düşer. */
  fleetFlee(this: Game, loser: Fleet, winner: Fleet) {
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
  },

  nearestFleet(this: Game, maxDist: number) {
    let best: { fleet: Fleet; dist: number } | null = null
    for (const fleet of this.fleets) {
      const dist = fleet.pos.distanceTo(this.pos)
      if (dist < maxDist && (!best || dist < best.dist)) best = { fleet, dist }
    }
    return best
  },

  spawnFragment(this: Game, angle?: number, radius?: number, y?: number) {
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
  },

  /** Irkın kendi gemi modeli düşman olarak: kokpit/kalkan gizli, ışık yok; gövde malzemesi parlama için. */
  raceShipVisual(this: Game, fac: OriginId) {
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
  },

  spawnEnemies(this: Game, count: number, threat: number, at?: Vector3, small = false, faction?: OriginId, from: { pos: Vector3; quat: Quaternion }[] = [], fvel?: Vector3) {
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
  },

  clearCombat(this: Game) {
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
  },

  spawnShot(this: Game, friendly: boolean, origin: Vector3, dir: Vector3, dmg: number, kind: ShotKind = 'bolt', hops = 1, inherit: Vector3 | null = null) {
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
  },

  killShot(this: Game, shot: Shot) {
    shot.alive = false
    shot.mesh.visible = false
  },

  clearShots(this: Game) {
    for (const s of this.shots) this.killShot(s)
  },

  spawnBoom(this: Game, pos: Vector3, scale: number, color = 0xffd2b4) {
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
  },

  disposeMats(this: Game, root: THREEGroup) {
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
  },

  fadeTo(this: Game, apply: () => void) {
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
  },

  toggleMute(this: Game) {
    if (this.save.settings.volume > 0.01) {
      this.muteMem = this.save.settings.volume
      this.setVolume(0)
    } else this.setVolume(this.muteMem || 0.72)
  },

  setVolume(this: Game, v: number) {
    this.save.settings.volume = v
    this.audio.setVolume(v)
    this.dom.vol.value = String(v)
    writeSave(this.save)
  },

  setEasy(this: Game, on: boolean) {
    this.save.settings.easy = on
    this.dom.easyTitle.checked = on
    this.dom.easyPause.checked = on
    writeSave(this.save)
  },

  syncSettingsUi(this: Game) {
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
  },

  showSettings(this: Game) {
    this.syncSettingsUi()
    must<HTMLElement>('settings').classList.remove('hidden')
  },

  hideSettings(this: Game) {
    must<HTMLElement>('settings').classList.add('hidden')
  },

  /** Ev gezegenine rota: başka sistemdeysen kapı kapı, evdeysen doğrudan gezegene. */
  routeHome(this: Game) {
    const home = homeSystem(this.originId)
    const planet = UNIVERSES[home].planets.find((p) => p.home)
    this.route = planet ? { kind: 'planet', id: planet.id, system: home } : { kind: 'worm', id: home, system: home }
    const hops = this.hopsTo(home)
    this.toast(hops > 0 ? `Rota: eve (${UNIVERSES[home].name}) · ${hops} kapı` : `Rota: ${planet?.name ?? 'ev'}`)
  },

  /** Kapı ağında iki sistem arası en az geçiş sayısı. */
  hopsTo(this: Game, goal: UniId, from: UniId = this.universeId) {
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
  },

  paintFarHole(this: Game) {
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
  },

  /** Sahiplik rengi: oyuncu yeşil, ırklar kendi savaş rengi. */
  ownerColor(this: Game, o: OriginId) {
    if (o === this.originId) return '#7dff8a'
    return `#${WAR[o].color.toString(16).padStart(6, '0')}`
  },

  routePath(this: Game): UniId[] {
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
  },

  drawNetMap(this: Game) {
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
  },

  netClick(this: Game, event: MouseEvent) {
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
  },

  drawSysMap(this: Game) {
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
  },

  sysClick(this: Game, event: MouseEvent) {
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
  },

  mapTab(this: Game, tab: 'planet' | 'sys' | 'net') {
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
  },

  /** Gezegen haritası: ortada sen (yukarısı baktığın yön), gezegenin tamamı bir daire içinde (kenar = tam karşı taraf).
   *  Üsler ırk renginde, taretler, yataklar, yerliler, birlikler, gemin. */
  drawPlanetMap(this: Game) {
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
  },

  openMap(this: Game) {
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
  },

  hideControls(this: Game) {
    this.dom.controls.classList.add('hidden')
  },

  showControls(this: Game) {
    this.dom.controls.classList.remove('hidden')
  },

  bindUi(this: Game) {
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
    must<HTMLButtonElement>('quest').addEventListener('click', () => {
      if (this.save.settings.questMini) this.setQuestMini(false)
      else this.openJournal('quest')
    })
    must<HTMLElement>('quest-x').addEventListener('click', (e) => {
      e.stopPropagation()
      this.setQuestMini(true)
    })
    must<HTMLButtonElement>('mini-tut-ok').addEventListener('click', () => this.closeMiniTut())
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
  },
}

// Bu dosyadaki metotların imzaları (Game sınıfına eklenir). Yeni metot eklersen imzasını buraya da yaz.
declare module '../game' {
  interface Game {
    spawnFleet(count: number, threat: number, at: Vector3 | undefined, state: FleetState): Fleet;
    randomFleetPos(): Vector3;
    removeFleet(fleet: Fleet): void;
    clearFleets(keep?: boolean): void;
    fundFleet(f: Fleet): void;
    fleetFlee(loser: Fleet, winner: Fleet): void;
    nearestFleet(maxDist: number): {
        fleet: Fleet;
        dist: number;
    };
    spawnFragment(angle?: number, radius?: number, y?: number): void;
    raceShipVisual(fac: OriginId): {
        root: Group<import("three").Object3DEventMap>;
        bodyMat: MeshStandardMaterial;
        eyeMat: MeshBasicMaterial;
    };
    spawnEnemies(count: number, threat: number, at?: Vector3, small?: boolean, faction?: OriginId, from?: {
        pos: Vector3;
        quat: Quaternion;
    }[], fvel?: Vector3): void;
    clearCombat(): void;
    spawnShot(friendly: boolean, origin: Vector3, dir: Vector3, dmg: number, kind?: ShotKind, hops?: number, inherit?: Vector3 | null): void;
    killShot(shot: Shot): void;
    clearShots(): void;
    spawnBoom(pos: Vector3, scale: number, color?: number): void;
    disposeMats(root: THREEGroup): void;
    fadeTo(apply: () => void): void;
    toggleMute(): void;
    setVolume(v: number): void;
    setEasy(on: boolean): void;
    syncSettingsUi(): void;
    showSettings(): void;
    hideSettings(): void;
    routeHome(): void;
    hopsTo(goal: UniId, from?: UniId): number;
    paintFarHole(): void;
    ownerColor(o: OriginId): string;
    routePath(): UniId[];
    drawNetMap(): void;
    netClick(event: MouseEvent): void;
    drawSysMap(): void;
    sysClick(event: MouseEvent): void;
    mapTab(tab: 'planet' | 'sys' | 'net'): void;
    drawPlanetMap(): void;
    openMap(): void;
    hideControls(): void;
    showControls(): void;
    bindUi(): void;
  }
}
