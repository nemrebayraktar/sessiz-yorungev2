// Sahne kurulumu, havuzlar, final montajı (Game sınıfının metotları; game.ts bunları Game.prototype'a ekler).
import { Game } from '../game'
import { AdditiveBlending, AmbientLight, BoxGeometry, Color, BufferAttribute, BufferGeometry, DepthFormat, DepthTexture, DoubleSide, BackSide, DirectionalLight, FogExp2, Group, LineSegments, LineBasicMaterial, MathUtils, CylinderGeometry, MeshStandardMaterial, Mesh, MeshBasicMaterial, Points, PointsMaterial, Quaternion, RingGeometry, ShaderMaterial, SphereGeometry, Sprite, SpriteMaterial, UnsignedIntType, Vector3, WebGLRenderer, WebGLRenderTarget } from 'three'
import { buildDwelling, buildCuteAlien, buildFragment, buildPilot, buildPlanet, buildPoi, buildShip, buildWormhole, glowTexture, paintLabel, paintPlanet, type PlayerVisual, buildTurret } from '../meshes'
import { ORIGINS, UNIVERSES, homeSystem, originById, type OriginId, type PlanetDef, type UniId } from '../origins'
import { drawPortrait } from '../portraits'
import { Swing } from '../groundfx'
import { buildCreature } from '../creatures'
import { WAR } from '../races'
import { buildLandmark, dressPlanet, planetLook, scatterFeatures } from '../planets'
import { spinShip } from '../ships'
import { RACE_STORY } from '../story'
import { GARIBAN_BOSS_LOOK, GARIBAN_LOOK, factionName, footTrait, originLook, setHumanGender } from '../species'

import { hashSeed, starColor } from '../worldgen'
import { writeSave } from '../persist'
import { diskFrag, diskVert, nebulaFrag, nebulaVert, starFrag, starVert } from '../shaders'
import { MAP_LIMIT, SKY_RADIUS, type THREEGroup, type FinEvent, type Object3D, type Vignette, type FallState, type Hole, vA, vB, qA, vO1, vO2, vO3, vO4, vO5, WORLD_UP, clamp, lerp, smoothstep, fmt, timeFactorAt, quatFromForward, must } from './shared'

export const sahneMethods = {
  domSet(this: Game, id: string, text: string) {
    const el = document.getElementById(id)
    if (el && el.textContent !== text) el.textContent = text
  },

  buildSky(this: Game) {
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
  },

  buildDisk(this: Game) {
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
  },

  buildMotes(this: Game) {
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
  },

  buildIntro(this: Game) {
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
  },

  resetIntroParticles(this: Game) {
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
  },

  stepIntroParticles(this: Game, dt: number) {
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
  },

  buildPools(this: Game) {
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
  },

  patchLens(this: Game) {
    const pass = this.lensPass
    const orig = pass.render.bind(pass)
    pass.render = (renderer: WebGLRenderer, write: WebGLRenderTarget, read: WebGLRenderTarget, delta?: number, mask?: boolean) => {
      pass.uniforms.tDepth.value = read.depthTexture
      orig(renderer, write, read, delta ?? 0, mask ?? false)
    }
  },

  attachDepth(this: Game, rt: WebGLRenderTarget) {
    if (!rt.depthTexture) {
      const depth = new DepthTexture(rt.width, rt.height)
      depth.type = UnsignedIntType
      depth.format = DepthFormat
      rt.depthTexture = depth
    } else {
      rt.depthTexture.image.width = rt.width
      rt.depthTexture.image.height = rt.height
    }
  },

  applySize(this: Game) {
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
  },

  origin(this: Game) {
    return originById(this.originId)
  },

  showShip(this: Game, id: OriginId) {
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
  },

  /** Yürüyen karakter, seçilen türün görünümünü taşır. */
  syncWalker(this: Game) {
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
  },

  openSelect(this: Game) {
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
  },

  stepOrigin(this: Game, dir: number) {
    this.originIndex = (this.originIndex + dir + ORIGINS.length) % ORIGINS.length
    this.showShip(ORIGINS[this.originIndex].id)
    this.renderSelect()
    this.audio.ui()
  },

  /** Seçim ekranında Dünya insanı için erkek/kadın astronot seçimi. */
  paintGender(this: Game, show: boolean) {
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
  },

  setGender(this: Game, g: 'm' | 'f') {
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
  },

  renderSelect(this: Game) {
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
  },

  setSelView(this: Game, v: 'both' | 'char' | 'ship') {
    this.selView = v
    this.selPitch = 0
    document.querySelectorAll<HTMLButtonElement>('#sel-stage .stage-views button').forEach((b) => b.classList.toggle('on', b.dataset.view === v))
    this.audio.ui()
  },

  /** Seçim sahnesi: gerçek 3B karakter ve gemi, sürükleyerek döner; kamera sahne alanını ortalar. */
  updateSelect(this: Game, dt: number) {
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
  },

  /** Seçim ekranından çıkınca kamera görüş kaydırmasını ve sahne modellerini kaldır. */
  leaveSelectStage(this: Game) {
    this.camera.clearViewOffset()
    this.visual.root.scale.setScalar(1)
    this.visual.root.visible = true
    for (const r of Object.values(this.selCreatures)) if (r) r.root.visible = false
  },

  showJets(this: Game, at: Vector3, rs: number) {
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
  },

  layoutUniverse(this: Game, id: UniId) {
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
  },

  sampleTime(this: Game, pos: Vector3) {
    let tf = 1
    for (const hole of this.holes) {
      if (hole.kind !== 'hole') continue
      tf = Math.min(tf, timeFactorAt(pos.distanceTo(hole.pos), hole.rs, hole.curve))
    }
    const uni = UNIVERSES[this.universeId]
    return { tf, worldScale: Math.min(8, (1 / Math.max(0.08, tf)) * uni.timeMul) }
  },

  pullGravity(this: Game, dt: number) {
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
  },

  startFall(this: Game, hole: Hole) {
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
  },

  fallCap(this: Game, text: string, i: number) {
    const f = this.fall
    if (!f || f.capI === i) return
    f.capI = i
    this.domSet('cine-cap', text)
  },

  tickFall(this: Game, dt: number) {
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
  },

  /** Gemileri ışık tozuna çevirir: her parçacık kendi yarıçapında sarmal çizip ufka iner. */
  burstDust(this: Game, f: FallState, n: number) {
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
  },

  tickDust(this: Game, f: FallState, dt: number) {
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
  },

  endFall(this: Game) {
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
  },

  /* ---------- Büyük final ---------- */
  /** Dışarıda geçen "sonsuz zaman": bot dünyası hızla ileri sarılır; olaylar montajın çekimleri olur. */
  finaleEvents(this: Game) {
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
  },

  planetColorOf(this: Game, uid: UniId, name: string) {
    return UNIVERSES[uid]?.planets.find((p) => p.name === name)?.color ?? 0x6a7a8a
  },

  finYear(this: Game, i: number) {
    return Math.round(70 * Math.pow(2.7, i) + Math.random() * 30 * (i + 1))
  },

  /** Montaj sahnelerinin süresi: zaman hızlandıkça kısalır (6,6 sn'den 3,6 sn'ye). */
  finVigDur(this: Game, i: number) {
    return Math.max(3.6, 6.6 - i * 0.5)
  },

  finVigStart(this: Game, i: number) {
    let t = 0
    for (let j = 0; j < i; j++) t += this.finVigDur(j)
    return t
  },

  tickFinale(this: Game, dt: number, skip: boolean) {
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
  },

  finYearAt(this: Game, i: number) {
    const f = this.fall
    if (!f) return 0
    f.yearAt ??= f.events.map((_, j) => this.finYear(j))
    return f.yearAt[Math.max(0, Math.min(i, f.yearAt.length - 1))]
  },

  /** Gemi ve eşlik gemileri ufka doğru sıralanır; `stretch` gelgitle uzama. */
  placeFinShip(this: Game, r: number, ang: number, stretch: number) {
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
  },

  /* Montaj çekimi: ana sahneden çok uzakta kurulan küçük bir savaş sahnesi (gezegen, gemiler, askerler). */
  /** Final montajı için oyundaki gerçek gezegen: olayın gezegeni ya da o sistemin en büyük inilebilir gezegeni. */
  vignettePlanet(this: Game, ev: FinEvent, radius: number, ground: boolean) {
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
  },

  buildVignette(this: Game, ev: FinEvent, i: number) {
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
  },

  tickVignette(this: Game, dt: number, p: number) {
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
  },
}

// Bu dosyadaki metotların imzaları (Game sınıfına eklenir). Yeni metot eklersen imzasını buraya da yaz.
declare module '../game' {
  interface Game {
    domSet(id: string, text: string): void;
    buildSky(): void;
    buildDisk(): ShaderMaterial;
    buildMotes(): void;
    buildIntro(): Points<BufferGeometry<import("three").NormalBufferAttributes, import("three").BufferGeometryEventMap>, PointsMaterial, import("three").Object3DEventMap>;
    resetIntroParticles(): void;
    stepIntroParticles(dt: number): void;
    buildPools(): void;
    patchLens(): void;
    attachDepth(rt: WebGLRenderTarget): void;
    applySize(): void;
    origin(): import("../origins").Origin;
    showShip(id: OriginId): void;
    syncWalker(): void;
    openSelect(): void;
    stepOrigin(dir: number): void;
    paintGender(show: boolean): void;
    setGender(g: 'm' | 'f'): void;
    renderSelect(): void;
    setSelView(v: 'both' | 'char' | 'ship'): void;
    updateSelect(dt: number): void;
    leaveSelectStage(): void;
    showJets(at: Vector3, rs: number): void;
    layoutUniverse(id: UniId): void;
    sampleTime(pos: Vector3): {
        tf: number;
        worldScale: number;
    };
    pullGravity(dt: number): void;
    startFall(hole: Hole): void;
    fallCap(text: string, i: number): void;
    tickFall(dt: number): void;
    burstDust(f: FallState, n: number): void;
    tickDust(f: FallState, dt: number): void;
    endFall(): void;
    finaleEvents(): void;
    planetColorOf(uid: UniId, name: string): number;
    finYear(i: number): number;
    finVigDur(i: number): number;
    finVigStart(i: number): number;
    tickFinale(dt: number, skip: boolean): void;
    finYearAt(i: number): number;
    placeFinShip(r: number, ang: number, stretch: number): void;
    vignettePlanet(ev: FinEvent, radius: number, ground: boolean): Group<import("three").Object3DEventMap>;
    buildVignette(ev: FinEvent, i: number): void;
    tickVignette(dt: number, p: number): void;
  }
}
