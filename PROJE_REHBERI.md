# Sessiz Yörünge — proje rehberi

Türkçe tarayıcı oyunu. Tek sayfa, sunucusuz. Oyuncu bir gemi seçer, kara deliklerin ve yıldız sistemlerinin arasında uçar, solucan deliğiyle evren değiştirir, gezegene inip yürür.  Taban commit: `8ad4cc1`; üs savunması, kolonizasyon ve üretilmiş sistemler bunun üstüne eklendi.

Bu dosya kodun yanında durur. Yeni bir oturumda önce bunu oku, sonra `src/game.ts` içine dal.

## Çalıştırma

Gereken: Node.js ve npm. Bağımlılık yalnızca `three` (0.187). Tipler `@types/three@0.187`.

```bash
npm install
npm run dev
```

Adres: http://127.0.0.1:4317 (`vite.config.ts`, `host: 0.0.0.0`, `strictPort`). Üretim:

```bash
npm run build
npm run preview
```

`npm run build` önce `tsc`, sonra Vite. Çıktı `dist/`. `dist/` ve `node_modules/` kaynağın parçası değildir.

Headless test, dev sunucu ayaktayken:

```bash
node scripts/e2e-v6.mjs
```

Playwright Chromium ister (`npx playwright install chromium`). WebGL için scriptler `--use-gl=angle --use-angle=swiftshader` kullanır. `requestAnimationFrame` headless ortamda yavaşlar; hasar testleri duvar saatiyle değil, `window.__sessiz` üzerinden sabit `dt` adımlarıyla yazılır.

## Klasör

| Yol | Ne işe yarar |
|---|---|
| `index.html` | Bütün DOM: intro, seçim, HUD, dokunmatik düğmeler, harita paneli, duraklatma. Metinler Türkçe. |
| `src/main.ts` | Fontları ve CSS'i import eder, `boot()` çağırır. |
| `src/game.ts` | Simülasyonun tamamı. `Game` sınıfı: modlar, uçuş, savaş, yaya, evren, kamera, HUD. En büyük dosya; yeni davranış buraya eklenir. |
| `src/origins.ts` | 9 köken, silah kademeleri, 12 evren (`UNIVERSES`), gezegen tanımları, `homeSystem`, `starterWeapons`. Güneş Sistemi elle yazılıdır; diğer 11 evrenin gezegenleri `worldgen.ts` ile üretilir. |
| `src/worldgen.ts` | Evren kimliğinden türeyen sabit tohumla gezegen sistemi üretir: sayı, tür, boyut, renk, halka, isim, köy. Kara delik ve solucan deliğine yörünge çarpışması denetler. Saf veri, Three.js yok. |
| `src/colony.ts` | Üs/koloni/dalga sabitleri ve saf mantığı (maliyetler, taret/çekirdek/nüfus formülleri, istilacı ve yerleşimci birimleri, `waveRoster`) ile `Colony`, `Turret`, `Unit` tipleri. |
| `src/species.ts` | Türler: `originLook`, `nativeLook`, `factionName`, `footTrait`. Köken ve yerli görünümleri, türlerin yerdeki farkları tek yerde. |
| `src/creatures.ts` | Türlerin yaya gövdeleri (`buildCreature`): astronot, kolonist, Gölge, Koca kafa, kristal, göbekli Deniz, Filiz, lav golemi, Altın, yeti ve üç yabani yerli biçimi. Ortak `Rig` arayüzü, paylaşılan geometri önbelleği. |
| `src/groundfx.ts` | Yüzey dövüşü görselleri: `RigFlash` (vuruş parlaması), `Sparks`, `Tracers` (mermi izi), `Swing` (yumruk yayı). |
| `src/meshes.ts` | Three.js gövdeleri: gemiler, yaya rig'i (`buildRig`), yerliler, gezegen, solucan deliği, etiket. |
| `src/shaders.ts` | Yıldız, bulutsu, kara delik diski ve mercek post-process. |
| `src/input.ts` | Klavye, fare, sağdaki bakış dokunuşu, sol joystick, `data-act` düğmeleri. |
| `src/persist.ts` | `localStorage` ayar/rekor (`sessiz-yorunge-v1`). Koşu yedeği `sessionStorage` (`sessiz-yorunge-run`). |
| `src/audio.ts` | Küçük WebAudio bus. Dosya çalmaz. |
| `src/portraits.ts` | Seçim ekranındaki pilot portrelerini canvas'a çizer. |
| `src/style.css` | HUD, seçim çubuğu, 820px altı mobil yerleşim. |
| `scripts/e2e*.mjs` | Playwright. `e2e.mjs` ilk tur, `e2e-v3` … `e2e-v11` sonraki turlar. Hepsi `window.__sessiz` kullanır. |
| `public/` | `favicon.svg`, `icons.svg`. Küçük, prosedürel ikonlar. |
| `vite.config.ts` | `base: '/'`, port 4317. |
| `tsconfig.json` | `verbatimModuleSyntax`, `erasableSyntaxOnly`, `noUnusedLocals`. Enum ve parametre property yok. |
| `vercel.json` | Statik Vite çıktısı. Oyun sunucusuz. |

## Mimari kurallar

- Vite `base` `'/'` kalır. GitHub Pages alt yolu (`/sessiz-yorunge/`) için kullanıcı derlenmiş `index.html` içindeki `/assets/...` yollarını elle `./` yapar. Kaynakta yeni mutlak `/dosya` yüklemesi ekleme. Font, shader, doku ve model `import` ile gelsin. `index.html` favicon'u `./favicon.svg`.
- Sahne Three.js r152+ API'si (projede 0.187). `EffectComposer`: RenderPass, mercek, bloom, OutputPass. Tek `WebGLRenderer`.
- Oyun durumu `Game` alanlarında. Ayrı bir state kütüphanesi yok. Kalıcı rekor ve ayar `persist.ts`. Evren değişince can, kalkan, silah ve yetenek beklemesi bellektekidir; konum evren başına `returns` içinde.
- Modlar: `intro | title | select | map | combat | upgrade | pause | gameover`. Yaya/gemi `layer: 'ship' | 'foot'`. Yaya yalnız haritada.
- Dokunmatik: `#touch` (`pointer: coarse` veya testlerde `body.force-touch`). Joystick `#stick`. Düğmeler `data-act` (`fire`, `land`, `jump`, `punch`, `weapon`, `ab1`, `ab2`, …). `Input` bunları boolean bayrak yapar; oyun kenar tetiklerini kendi sayar.
- Test kancası `window.__sessiz` (`Game.expose`). Yeni davranışı headless doğrulamak için buraya ince bir metod ekle; rAF'a güvenme.
- UI metni Türkçe kalsın. Dokuz köken, G/H yetenekleri, seçim çubuğu ve mevcut evrenler bozulmasın.
- Performans: yalnız aktif evrenin gezegenleri ve köyleri sahnededir (`layoutUniverse`). Uzak ilgi noktaları gizlenir.

## Oynanışın iskeleti

Dokuz köken: Dünya, Ross 128 b (eski Marslılar), Proxima b, Alpha Centauri B, TRAPPIST-1e, K2-18b, Kepler-186f, Gliese 667 Cc, Kepler-452b. Her birinin evi bir yıldız sistemidir (`homeSystem`). Dünya'nın evi `gunes` (Güneş, Merkür, Venüs, Dünya, Ay, Mars, Jüpiter, Satürn, Titan, Uranüs, Neptün). Ara bölgeler: Sessiz Avlu, Kızıl Sığ, Soluk Derin. Kapı ağı aşağıda (Aşama 9).

Kendi evine girince kalkan hızlanır (`Ev sistemi`). Ev gezegenine inince tam iyileşme ve kısa silah gücü. Yabancı köken evine girince pusu filosu çıkar.

Silahlar sırayla: lazer, saçma, roket, plazma, şimşek. Başlangıç köken kademesine göredir (Dünya/Ross 128 b yalnız lazer, Kepler-452b beşi). Skor 80 / 180 / 320 / 500 ile sonrakiler açılır.

Gezegenler yatay düzlemde yavaş yörünge çizer; Y sabittir. Kendi eksenlerinde dönerler. İniş `L` veya İn. Yürüyüş eklemli rig (`buildRig`): yön `footForward`, kamera arkada.

## Türler, üs savunması ve kolonizasyon

Yaya modunda (`layer: 'foot'`) çalışır; mantık `game.ts` içinde "Üs savunması, koloniler, türler ve yüzey dövüşü" bloğundadır (`updateGround` giriş noktası, `updateFoot` çağırır).

**Türler (`src/species.ts`).** Her köken bir türdür (`originLook`). Seçtiğin gemi yürüyen karakterin görünümünü belirler (`syncWalker`, `buildRig(style, palette)`). Gezegen yerlileri gezegenin köyüne göre kendi türündedir (`nativeLook`): köyü olmayan gezegende renginden türeyen yabani bir tür. Aynı türden yerliler dost sayılır. Yerliler temizlenince (`cleared`) ya da gezegende üs varsa yeniden doğmaz. Üs kuran, istila eden, bot ve oyuncu aynı kuralları kullanır; her `Unit` bir `faction` (köken kimliği) taşır ve farklı hizip = düşman.

**Üs ve koloni.**
- **B**: üs yoksa kurar. Kendi ev gezegeninde **Ana üs** (30 enerji, bir taret bedava, sınırsız dalga). Başka her inilebilir gezegende **karakol** (60 enerji, bir taret bedava): üç dalgayı (`SIEGE_WAVES`) savuşturursan **koloni** olur (sonra da seyrek baskın alır). Üssün yanında B: hasar varsa onarır, yoksa seviye yükseltir (en çok 5).
- **T**: taret (20 enerji, yuva `turretSlots`). **V**: sıradaki dalgayı erken çağırır.
- **Nüfus:** üssün türünden yerleşimciler `settlerCap(level, taretSayısı)` tavanına kadar doğar (seviye 1'de 3, seviye 5'te 32+). Nüfus (`Colony.pop`) gezegen yüklü değilken de büyür; ölen yerleşimci nüfusu düşürür. Yüksek seviyede Nişancı ve Koruyucu da çıkar (`settlerKind`).
- **Savunma:** dalgayı bir hizip gönderir (`pickAttacker`); yerleşimciler istilacıları uzaktan fark edip saldırır (`updateUnits`), taretler de vurur. Dalga yalnız oyuncu o gezegende yürürken ilerler; gemiye binersen yarıda kalır.
- Çekirdek düşerse oyuncunun üssü silinir; bot üssü ise istilacının türüne geçer (`flipOwner`). İstilacı türü oyuncununki ise bot üssü oyuncunun olur.
- Koloniler pasif enerji (`accrueIncome`) ve kalkan bonusu (`colonyBonus`) verir. Üsler `Game.colonies` içinde bellektedir; `resetRun` ile silinir. Rekor dalga `save.bestWave`.

**Botlar (diğer türler).** Evren ilk kurulduğunda tohumla (`seedBotColonies`) ev sahibi tür ev gezegenini, bazı gezegenleri rastgele türler tutar. Bot üsleri de aynı mekanikle nüfus büyütür, taret ve çekirdeğe sahiptir; oyuncu yürürken kendi dalgalarını alırlar. Düşman bot yerleşimcileri ve taretleri oyuncuya saldırır; çekirdeğe ve taretlere yumruk atarak yıkılır (+40 enerji, gezegen boşalır). `botEvent` her ~70 sn'de bulunduğun evrende yeni üs kurar, üs büyütür ya da iki bot üssünü savaştırıp birini el değiştirir.

**Yüzey.** Üstünde yürüdüğün gezegen kendi ekseninde dönmez (`Planet.spin`). `separate()` oyuncuyu, yerlileri, birimleri, taretleri ve çekirdeği daire gibi iter. Vuruşlar `impact()`/`footHurt()` ile görünür (hasar sayısı, kıvılcım, parlama, yumruk yayı, sarsıntı). Dost birimin ayağında yeşil, düşmanın ayağında kırmızı halka vardır.

## Gezegen sistemleri

`UNIVERSES` yüklenirken `tilted()` (yıldızlı ev sistemleri) ve `courtyard()` (kara delik avluları) `generateSystem` çağırır. Tohum `sessiz:<evren id>` olduğundan bir evren her oyunda aynıdır ama evrenler birbirine benzemez. Değişmez kurallar: ev gezegeni `<id>-ev` (büyük, inilebilir, köylü), her sistemde en az bir küçük ve bir büyük inilebilir dünya var. Eski sabit kimlikler (`cakil`, `yuk`, `kutle`, `dev`, `boncuk`...) artık yoktur; testlerde türden (`kind`) bul.

## Test

`scripts/e2e-v7.mjs` sistem benzersizliğini, üs/dalga/taret akışını ve kolonizasyonu dener. Yeni test kancaları: `landOnId`, `giveEnergy`, `setLevel`, `botColonies`, `conquer`, `foundBase`, `placeTurret`, `baseAction`, `callWave`, `stepGround`, `punch`, `faceNearest`, `approachLocal`, `groundOverlap`; `snap()` içinde `colonies`, `invaders`, `settlers`, `pops`, `walkerLook`, `locals`, `queued`, `bestWave`.

## Dokunma

`src/game.ts` tek sınıf ve uzundur. Küçük bir değişiklik için önce ilgili özel metodu ara (`updateFoot`, `updateCamera`, `layoutUniverse`, `transit`, `firePrimary`). Davranışı `origins.ts` verisine çekmek, `game.ts`'e yeni sabit gömmekten iyidir.

## Aşama 6 (ev sisteminden başlangıç, yerinde savaş, ganimet, karakol canı)
- Başlangıç: `resetRun` → `seedWorld()` dokuz türün hepsine kendi ev sisteminde (homeSystem) ev gezegeninde BOT_START_LEVEL karakol kurar; oyuncu kendi ev sisteminde, ev gezegeninin yanında `foundStartOutpost` ile sv 1 ana karakolla başlar. Oyuncunun ev sisteminde başta bot yok; 3-5 küçük eğitim gemisi (`Fleet.small`) dolaşır (`spawnHomePatrols`, `keepHomePatrols`).
- Savaş: `beginCombat` artık sahne/mod değiştirmez (mode 'map' kalır). Düşmanlar filonun bulunduğu yerde doğar (`spawnEnemies(count, threat, at, small)`), `updateSkirmish` haritada çalışır. 'combat' modu tipte duruyor ama kullanılmıyor.
- Ganimet: düşen gemi/karakol `dropLoot` ile parlak parçalar bırakır; 48 birimde gemiye çekilir, `collectLoot` enerji verir, LOOT_TO_OUTPOST payı ana karakol deposuna (`Colony.store`) gider, depo UPGRADE_COST'a ulaşınca karakol kendiliğinden seviye atlar (`feedOutpost`). Gemi geliştirme: U tuşu / Esc menüsü "Gemiyi geliştir".
- Düşman karakolu: can coreHullMax(level), zırh coreArmor(level); uzaydan vurulabilir (`hitOutpost`, `damageOutpost`), yakındaki gemiye ateş eder (`updateOutpostGuns`). Yıkılınca gezegen `cleared` (yerli doğmaz) ve RAZE_LOCK süre `razed` (bot kuramaz); oyuncu kurabilir. Can çubuğu sabit ekran boyutlu sprite (HUD'u örtmez).
- Botlar: `botEvent` → `botMove(f)` her BOT_TICK'te iki tür: önce ev sistemini karakollaştırır, sonra geliştirir, sonra solucan deliği komşularına baskın (boş gezegene kurar ya da başka botun karakolunu ele geçirir). HOME_GRACE saniye oyuncunun ev sistemine dokunmaz. Oyuncu kolonilerine soyut baskın yok (oyuncu oradayken dalgalar gelir).
- İleride: `Colony.reserve` yerleşimcilerin gemiyle oyuncuyu takip etmesi için ayrıldı (şimdilik kullanılmıyor).
- Mobil performans: uzak yerleşimcilerin uzuv animasyonu `animNow` ile seyreltilir.
- Test: scripts/e2e-v8.mjs (SHOTS_DIR=... ile ekran görüntüsü).

## Aşama 7 (v5: büyük gezegenler, ayrık yörüngeler, iniş düzeltmesi)
- Ölçek sabitleri `worldgen.ts` içinde: `PLANET_SIZE` (2,5; gövde yarıçapı), `SYSTEM_SPREAD` (3,4; elle yazılmış kara delik ve solucan deliği konumları `tone()` içinde bununla dışa açılır, sis yoğunluğu da aynı oranda incelir), `ORBIT_GAP` (200; iki yörünge halkasının yüzeyleri arasındaki en az boşluk), `WORM_CLEAR` (260; solucan deliği çevresinde gezegensiz pay).
- Çakışma kuralı halka tabanlıdır: gezegenler merkez çevresinde farklı açısal hızlarla döndüğü için iki gövdenin konumları değil, yörünge halkaları (düz yarıçap, y) arasındaki mesafe denetlenir (`bodyReach`, halkalı devlerde 1,7 × yarıçap). Böylece hiçbir açıda iki gezegen birbirine girmez. Eski v4'te Dünya ile Ay 44 birim iç içe giriyordu.
- Güneş Sistemi `solarSystem()` ile halka halka dizilir (Güneş 195, Dünya 325, Jüpiter 500 yarıçap; sistem ~6.800 birim). Solucan delikleri halka düzleminin çok üstünde/altındadır (`solarWorm`). Üretilen sistemler 2.400–4.400 birim yayılır.
- Oynanış değerleri (yerçekimi, zıplama, adım) eski boyuttan hesaplanır; yalnız görünür/çarpışma yarıçapı büyüdü. Yıldız dışındaki her gövdeye inilebilir (Jüpiter, Uranüs, Neptün ve üretilmiş gaz devleri dahil).
- İniş hatası: gemi yüzeye `yarıçap + 2,5`'te kenetlenirken `nearestLandable` `irtifa > 3,2` istiyordu, ayrıca `bestAlt = 99` büyük gezegenlerde menzili 99'a kesiyordu. Şimdi alt sınır yok, menzil `landReach()` = max(40, 0,35 × yarıçap). İniş olmazsa `landMiss()` nedenini söyler (yıldız / kaç birim daha yaklaşmalı).
- Evrene göre: harita sınırı `mapLimit` (en uzak yörünge + 900), enerji parçaları merkez gövdenin dışında (`fragInner`), Güneş ısı bölgesi yarıçapla orantılı. Gökyüzü küresi (`SKY_RADIUS` 20.000) ve yıldızlar kamerayla birlikte gider; kamera uzak düzlemi 24.000.
- Seyir: açık uzayda hız sınırı 380'e çıkar (`speedCap`); çatışmada, gövdelerin ve deliklerin yakınında eski 215 geçerli.
- Test kancaları: `planetPos(id)`, `skyOnCamera()`, `mapLimit()`. Test: `scripts/e2e-v9.mjs`.

## Aşama 8 (v6: tür karakterleri, park edilen gemi, yayayken savaş)
- **Tür gövdeleri** `src/creatures.ts`: `buildCreature(look)` her türe ayrı gövde kurar; `Look.form` hangisi olduğunu seçer (`species.ts`). Tatlılar: astronot (Dünya), Koca kafa (Alpha, antenli), kristal Işıltı (TRAPPIST), koca göbekli Deniz (K2-18, solungaçlı), Filiz (Kepler-186f), yeti (buz köyleri). Korkunçlar: Gölge (Proxima; tek kırmızı göz, dişler, pençeler, sırt dikenleri), lav golemi Kızıl (Gliese). Kolonist (Mars) ve Altın (Kepler-452b, haleli, süzülür) ayrı. Yabani yerliler gezegen rengini taşır: küçük gezegende tek gözlü sekici, ortada göz saplı sümüklü, büyükte kıskaçlı böcek.
- `Rig` artık `hips` (zıplama/süzülme katmanı) ve `wiggle` (anten, solungaç, yaprak) taşır. `RigStyle` yeni değerler: `float` (süzülür), `stalk` (kambur, sinsi). Ayaklar kökün `FEET` (−1,05) altındadır; kök eskisi gibi yüzeyden ~1,05 yukarıda kalır. Birim halkası ve yumruk yayı ayak/gövde hizasına göre konumlanır.
- **Yaya özellikleri** `footTrait(origin)`: hız, zıplama, yumruk gücü ve erimi, yerde iyileşme (Kepler-186f, Kepler-452b). Seçim ekranında "yerde <tür>: <özellik>" yazar.
- **Park edilen gemi** gezegene göre saklanır (`parkOffset`); yürüyen karakter de gezegenin yer değiştirmesini alır (`footCenter`). Eskiden gezegen yörüngede ilerlerken gemi yerinde kalıyor, karakter yüzeyde kayıyordu.
- **Yayayken savaş:** inişte süren savaş `stashSkirmish` ile askıya alınır; düşman gemileri gezegenin 160 birim üstünde filo olur, yere inmez. Filolar yayayken oyuncunun üstündeki yörüngeyi hedefler (`fleetAim`). Kalkışta bu filo yeniden saldırır (`Fleet.stashed`). `updateSkirmish` yalnız gemideyken çalışır.
- **Gezegene bağlı devriyeler:** eğitim gemileri ev gezegenine bağlıdır (`Fleet.around/offset`); gemiler ve filolar gezegenlerin içinden geçmez (`keepOutOfPlanets`).
- **Köy figürleri** yalnız yörüngeden görülen yaşam izidir; yüzeye inince, gezegen temizlenince ya da üs kurulunca gizlenir (`updateLod`). Eskiden karakoldan sonra vurulamayan, donmuş bir "yerli" kalıyordu.
- **Yerliler** artık yay boyu (birim) cinsinden doğar ve sallanır; büyük gezegende 50–125 birim uzakta doğmaz, yerinde ±8 birim kaymaz (yumruklar ıskalamaz).
- Test kancaları: `shipGap`, `fleetAlt`, `villageLife`, `localsDebug`, `stepWorld`. Test: `scripts/e2e-v10.mjs`.
- Gezegenin kendi ekseninde dönüşü yüzey hızına göre (`spinRateOf`, ~2,4 birim/sn): v5 büyütmesinde sabit açısal hız büyük gezegenlerde yüzeyi saniyede 30–60 birim akıtıyor, karakol topları gemiyi ıskalıyordu.

## Aşama 9 (v7: Ross 128 b, kapı ağı, ırka göre hız, sınır/kamera, haritalar)
- **Eski Marslılar:** `mars` kökeninin evi artık Ross 128 b (11 ışık yılı, sakin kızıl cüce). Hikâye: Mars'ın eski uygarlığı kuruyan yurdunu bırakıp buraya göç etti. İç kimlikler değişmedi (`mars`, evren `marskol`, gezegen `marskol-ev`); oyuncu "Ross 128" görür. Tür adı "Eski Marslı", `species: 'alien'`. Güneş Sistemi aynen duruyor; oradaki Mars terk edilmiş eski yurt (köyü `mars`, inince `lore` satırı). Yeni köy türü `mars` → Eski Marslı görünümü (eskiden "kızıl" köy Gliese golemi gösteriyordu).
- **Kapı ağı** (`origins.ts`, bütün kapılar iki yönlü): Güneş–Ross 128, Güneş–Avlu, Ross–Avlu, Ross–Proxima, Avlu–Kızıl, Avlu–Alpha, Alpha–Kızıl, Alpha–K2-18, Proxima–Kızıl, Proxima–Kepler-186, Kızıl–Soluk, Kızıl–K2-18, K2-18–TRAPPIST, TRAPPIST–Gliese, TRAPPIST–Kepler-186, Kepler-186–Soluk, Soluk–Gliese, Soluk–Kepler-452, Gliese–Kepler-452. Kepler-452'ye: Dünya ve Ross 4 kapı, Proxima/Alpha/K2-18 3, TRAPPIST/Kepler-186 2, Gliese 1. Sessiz Avlu zayıfların, Kızıl Sığ ortanın, Soluk Derin güçlülerin kavşağı. Eski tek yönlü iki kapı (TRAPPIST→Soluk, Gliese→Mars) yok. Yeni kapı ağı yalnız Kızıl Sığ'ın gezegen dizilimini değiştirdi.
- **Irka göre seyir hızı** `cruiseSpeed(origin)` (`origins.ts`): kademe tablosu `CRUISE_BY_TIER = [140, 175, 210, 250, 290]` × (0,88 + 0,04 × Hız). Dünya 140 … Kepler-452b 313; motor geliştirmesi seviye başına %5. Gövde yakınında ve savaşta sınır `min(215, seyir × 0,85)`. Zayıf ırkla sistemi geçmek ~35–50 sn, güçlüyle ~16 sn.
- **Takla/kamera:** `levelWings` burun dikleştikçe ve gemi ters dönmüşken düzlemez (eskiden dikeyde ve takladan sonra saniyede yüzlerce derece yuvarlıyordu). Kolay modda burun ±80°'yi geçmez. Kovalama kamerası "yukarı"yı gemiden alır (`camUp`), yaya kamerası gezegen normalinden; başlık/seçim kameraları dünya yukarısına döner.
- **Sınır** `edgeReturn`: dışa hız sönümlenir, gemi merkeze döner, `mapLimit + 400`'de sert duvar; 8 sn'de bir uyarı. Eskiden yay gibi çekiyordu, ileri basılıyken sınırda takılıp kalınıyordu.
- **Haritalar:** sağ alt radar N tuşu ya da tıklamayla "Sistem" görünümüne geçer (`drawSystemMap`: yörüngeler, gezegenler, karakollar yeşil/kırmızı, kapılar ve gittikleri yer, rota). Harita panelinde kapı ağı diyagramı (`drawNetMap`, `NET_LAYOUT`; düğüme dokun → rota) ve "⌂ Eve dön" (`routeHome`, kapı kapı ev gezegenine). Rota satırı kalan kapı sayısını ve sıradaki eşiği yazar. Kenar etiketleri HUD'un üstüne binmez.
- Test kancaları: `steerProbe`, `hops`, `cruise`, `gates`, `radarMode`, `toggleRadar`, `routeHome`, `routeNextGate`. Test: `scripts/e2e-v11.mjs`.

## Aşama 10 (v8: telefon ekranı, geminin yanında geliştirme, yancılar, baskın ekibi)
- **Telefon HUD.** Üst bar sıkıştırıldı (`.flight` hız + mesafe, `.chips` rozetleri). Dikey (`max-width 820 portrait`) ve yatay (`max-height 520 landscape`) için ayrı bloklar: radar sağ üstte sabit, saatler yalnız `body.rel` iken (zaman/ölçek bükülmesi), dokunmatik ızgara dikeyde 3, yatayda 4 sütun. Yayayken gemi düğmeleri gizli (`body.on-foot .ship-only`), boş yetenek yuvaları gizli (`no-ab1/no-ab2`). Telefonda en çok 3 işaret, ekran kenarına kıstırılır (`paintBeacons`). Dar ekranda yaya kamerası daha geride (`footCamera`).
- **Gemi geliştirme.** `U` artık yalnız uzayda hatırlatır. Yeterli enerji olunca `#upgrade-hint` parlar ("bir gezegene in, gemine dokun"). Yüzeyde park edilmiş geminin 9 birim yakınında **sol tık** (yakında düşman yoksa) ya da **E** / dokunmatik **Geliştir** menüyü açar (`nearParkedShip`, `canUpgrade`, `openUpgrades`).
- **Yancılar (`buildMinion`, creatures.ts).** Her ırkın küçük, sade sürümü + bir imza parçası (kask, vizör, tek göz, anten, kristal…). `settler` ve istilacı `runner` bu gövdeyi kullanır; ana karakterler (`guard`, `archer`) ve ağır istilacılar tam gövde (`buildCreature`, dokunulmadı). Ana karakter sayısı üs seviyesine bağlı: `heroCap(level) = min(4, level-1)`; geri kalan nüfus yancı.
- **Baskın ekibi.** Kendi üssünün çekirdeğine yakınken **K** / dokunmatik **Ekip** (yalnız `body.squad-ready` iken görünür): önce ana karakterler (en çok 3, `SQUAD_HEROES`), sonra yancılar, toplam en çok 8 (`SQUAD_MAX`); üste en az 1 kişi kalır. Toplananlar `Unit.squad = true`, `colonyId = ''` olur ve nüfustan düşer. Yerdeyken oyuncuyu izler. Aynı yerde K tekrar: ekip koloniye döner.
  - Gemiye binince (`board`) ekip `Game.squad` listesine alınır, 1–4 küçük **eşlik gemisi** (`buildEscorts`, `ESCORT_SLOTS`) arkada kanat düzeninde uçar ve çatışmada her 1,4 sn en yakın düşmana ateş eder (dokunulmaz).
  - İnişte (`land` → `disembark`) ekip oyuncunun çevresine iner. Dost olmayan yerlileri (30 birim), düşman birimlerini (22), düşman taretlerini ve 70 birim içindeki düşman çekirdeğini hedefler. Ekip aldığı hasarı yarıya indirir, 1,5× vurur. Yerliler ekibe karşılık verir. Baskın sürerken düşman üssü savunmacıyı 3 sn'de bir çıkarır.
  - Ekip düşman çekirdeğini düşürürse `baseLost` üssü oyuncunun türüne geçirir ve ekip oraya yerleşir (ölmez). Ekip yerdeyken karakol kurarsan (`foundBase` → `joinSquad`) ekip yeni karakola katılır.
  - HUD: `#squad-flag` rozeti "Ekip N"; üs yanında istem "K — ekip topla / ekibi bırak".
- Test: `scripts/e2e-v12.mjs` (topla → bin → eşlik → yerliler → karakola katılım → yeniden topla → baskın ve ele geçirme → telefon düğmesi). Kancalar: `squadAction`, `squadInfo`, `toShip`, `toCore(gap)`, `weakenCore`, `wildPlanet`, `landHere`.

## Aşama 11 (v9: kontrol düzeltmeleri, 3B seçim ekranı, hikâye ve görevler, neon gemiler, ırk sesleri)
- **Yaya kontrolü yeniden yazıldı.** Eskiden sağ/sol ters çalışıyordu (sağ vektörü `cross(up, forward)` aslında soldu). Artık hareket kameraya göre: `footView` kameranın baktığı yön, `footForward` karakterin yüzü; karakter gittiği yöne döner. Dokunmatikte yana basınca kamera yavaşça arkaya geçer. Dururken sürükleme (dokunmatik) ya da sağ tık / Z basılıyken fare kamerayı karakterin çevresinde döndürür (`orbitYaw/orbitPitch`), yüzünü görürsün.
- **Gemi dokunmatik:** joystick yatay ekseni artık gemiyi döndürür (yana kaymaz). Gemi yavaşken "Bak" düğmesi ya da sağ tık / Z: kamera geminin çevresinde döner (`shipOrbitYaw/Pitch`). Q/E dokunmatik düğmeleri kaldırıldı.
- **Ayarlar ayrı panel** (`#settings`): ana menüden ve duraklatmadan açılır. Joystick tarafı (sol/sağ, `body.stick-right`), ters bakış, görev rehberi aç/kapa, hassasiyetler. Paneller kaydırılabilir, üstte ✕ ve dışına dokununca kapanır (kontroller paneli artık telefonda kilitlenmez). Dokunmatik düğmeler yalnız oyun sırasında (`body.playing`).
- **Uzak vuruş karesi kalktı.** `impact(..., by)`: yalnız oyuncunun vuruşu nişan karesi/sarsıntı yapar. Taret ve birlik vuruşları sağ üstteki **olay akışında** (`#feed`, `feed()`): ×N sayaçlı, birkaç saniyede söner.
- **Dalga/işgal:** V ve "Dalga" düğmesi kaldırıldı, dalgalar zamanla kendiliğinden gelir. Karakol için o gezegenin dost olmayan yerlileri yenilmeli. Düşman üssüne inince tüm savunmacılar hazırdır; oyuncu tarafı saldırınca **kuşatma** başlar (`besieged`: takviye yok), savunmacılar ve taretler düşünce **üs teslim olur** (`surrender` → `baseLost(..., originId)`).
- **Hikâye ve görevler** (`story.ts`): önsöz + ırkın açılış sahnesi seçimden sonra (`#story`). 12 adımlı görev zinciri (`QUESTS`): ilk uçuş/iniş → keşif → eve dönüş → üs güçlendirme → dalga → geliştirme → kapı → karakol → ekip → fetih → Sessiz Avlu kara deliği → serbest oyun. Görev kartı (`#quest`), ekranda ◆ hedef işareti ve kenar oku (`paintQuestMark`), rota otomatik görev hedefine kurulur (`RouteTarget` artık `hole` da olabilir). Günlük (`#journal`, J): görev, hikâye, keşifler. İnilen her gezegenin anlatısı (`planetLore`) bir kartla gösterilir ve günlüğe yazılır. Görev tamamlanınca enerji ödülü.
- **Seçim ekranı:** gerçek 3B karakter (`buildCreature`) ve gemi, sürükleyerek döndürülür; kamera sahne alanını hedefler (dikey telefonda üst bant). Seçim ekranında mercek kapalı (oyundaki mercek aynen duruyor). Irk adı, kim oldukları, yerdeki ve gemideki özellik kartları.
- **Neon gemiler** (`ships.ts`, `buildNeonBody`): her ırka ayrı tasarım; neon şeritler `toneMapped=false` ile bloom'da parlar; dönen parçalar (`spinShip`). Motor alevleri `SHIP_STYLE.engine` konumunda.
- **Sesler** (`audio.ts`): ırka özel sentez sesler (`RACE_TIMBRE`): birim saldırı/acı/ölüm sesleri, yumruk, taret, ırka göre gemi ateşi ve motor tınısı; uzaklığa göre kısılır (`earGain`).
- **Uzuvlar gövdeye bağlı** (`creatures.ts`, `connectParts`): modeller aynen korunur; her kol/bacağa eklem topu eklenir, eklemden gövde yüzeyine (gövde merkezine atılan ışınla bulunur) kısa bir bağlantı silindiri çizilir, kafa havadaysa boyun eklenir. Ana karakterler ve yancılar (`buildMinion`) için ortak. Sivri gövdeli yancılara (Gölge, Işıltı) küçük bir leğen eklendi.
- Test: `scripts/e2e-v13.mjs` (menüde dokunmatik yok, ayarlar/joystick tarafı, kontroller ✕, 3B seçim, önsöz, görev zinciri ve ◆, gezegen anlatısı, D/A yönü, gemi joystick dönüşü, olay akışı/nişan karesi). v12 yeni kurallara göre güncellendi (yerliler temizlenmeden karakol yok; kuşatma ve teslim).
- **Irka özgü saldırılar** (`attackPose`, `attackSound`, `audio.attackFx`): saldırı zamanlayıcısı (0,36 sn) kurulma ve vuruş eğrisine bölünür; gövde biçimine göre poz: Dünya düz yumruk, Marslı tepeden balyoz, Gölge atılıp ısırır (çene açılır) ve pençeler, Koca kafa kafa atar, Işıltı dönerek keser, Deniz göbekle iter, Filiz sarmaşık kolla kırbaçlar, Kızıl (golem) iki yumrukla yeri döver, Altın asa kaldırıp büyü yapar, Buz yetisi kükreyip ezer, yabaniler sıçrar. Her birinin kendi sentez sesi var; yancılarda ses daha ince. Oyuncu, birimler ve yerliler aynı sistemi kullanır.
- **Performans:** gemi gövdesinin sabit parçaları malzemeye göre tek ağa birleştirilir (`mergeStatic`; aynalı parçaların üçgen sırası çevrilir), parıltı sprite'ları gemi park halindeyken kapanır (`setShipHalos`), `matchMedia` her karede değil bir kez oluşturulur (`COARSE`). Test kancası `skipRender`: uzun dövüş döngülerinde yazılımsal GL'nin belleği şişmesin diye v12 çizimi kapatır.

## Aşama 12 (v10: görkemli gezegenler, ırk anıtları, sessizlik, diplomasi, kaynaklar, gemi parçaları, dizilim, yetenekler, öğretici)
- **Gezegenler** (`planets.ts`): her gezegen bir biyomla (kaya, çöl, buz, okyanus, lav, gaz, cüce, dünya, kristal, orman, karanlık, altın, mor) gölgelenir: `planetMaterial` `MeshStandardMaterial.onBeforeCompile` ile fbm/sırt gürültüsü, kıtalar, çatlaklar, kutup başlıkları, gece tarafında şehir ışıkları (uzaktan görünür, yüzeyde söner: `cityFar`). Atmosfer kabuğu (`atmo`), bulut katmanı (`clouds`), gelişmiş dünyalarda yörünge halkası (`orbital`). Ev gezegenleri `HOME_LOOK`: Dünya bulutlu, şehir ışıklı ve halkalı; Ross kızıl çöl, Proxima karanlık, Alpha mor, TRAPPIST kristal, K2-18 okyanus, Kepler-186 orman, Gliese lav, Kepler-452 altın halkalı. Yüzeyde biyoma göre dağlar, meseler, kristal kümeleri, ağaçlar, volkan kayaları (`scatterFeatures`); oyuncu bunlara çarpar (`pushOutOfFeatures`), üs kurulunca çevresindekiler gizlenir.
- **Irk anıtları** (`buildLandmark`): üs çekirdeği düz kare değil, ırka özel görkemli yapı: Dünya cam kule, Marslı dağ kalesi, Proxima obsidyen kuleler, Alpha dönen halkalı zihin kulesi, TRAPPIST kristal küme, K2-18 deniz kabuğu kulesi, Kepler-186 dünya ağacı, Gliese lav akan volkan, Kepler-452 altın zigurat. Seviye arttıkça büyür ve çevresine uydu kuleler eklenir.
- **Nüfus gezegene göre** (`capOf`, `planetCapMul`): yeşil/okyanus/dünya biyomları ×1,35, buz/lav/karanlık ×0,8, cüce ×0,7; büyük gezegen biraz daha kalabalık.
- **Görünürlük ve sessizlik:** `visMul`: ev sisteminde ×0,22, kendi kolonin olan sistemde ×0,6, yabancı sistemde ×1,7. **V** sessiz süzülme (motor kapalı, küçük iticilerle yavaş, görünürlük hızla söner; ateş etmek sessizliği bozar). Görünürlük eşiği aşılınca "📡 Radarlara yakalandın" bildirimi. **T** tarama: 700 birim içindeki filoları (radarda sarı) ve kaynak yataklarını 10 sn gösterir, ama görünürlüğü artırır (bekleme 12 sn).
- **Karşılaşma diyaloğu ve diplomasi** (`diplomacy.ts`): ırklı bir filo yaklaşınca savaş yerine önce diyalog (`#encounter`): Barış, Ticaret, Haraç öde, Haraç iste, Saldır, Geri çekil. Sonuç ırkın mizacına (öfke/açgözlülük/gurur), ilişkiye ve güç oranına bağlı. **O / Diplomasi** paneli: hediye, ticaret anlaşması (ilişki ≥25, dakikada kaynak), ittifak (≥55), haraç iste, **sömürge yap** (senin üs sayın onlarınkinden en az 2 fazlaysa; gururlu ırklar direnir; sömürge dakikada haraç öder, ilişki çok düşerse ayaklanır), savaş ilan et / bağımsızlık ver. Barış ve üstündeki ırkların filoları avlamaz, birlikleri saldırmaz. Kurallar saf fonksiyonlar: çevrimiçi sürümde oyuncular arasında da kullanılabilir.
- **Kaynaklar:** enerji + ⛏ maden + ◆ kristal. Gezegenlerde parlayan yataklar (`scatterDeposits`): yumrukla kazılır (maden 5, kristal 3 vuruş), tükenen yatak kayıtlıdır (`mined`). Koloniler biyoma göre dakikada maden/kristal üretir (`planetYield`). Ticaret anlaşmaları ve sömürgeler de kaynak getirir.
- **Gemi parçaları** (`parts.ts`): düz seviye yerine her yuvada (Gövde, Kalkan, Silah, Motor, Gizlilik) kademe 2–4'te iki parçadan biri seçilir (ör. Zırh plakası ↔ Hafif alaşım, Ağır namlu ↔ Susturucu, Yıldırım iticisi ↔ Fısıltı iticisi); seçim kalıcı. 5. kademe ırka özel **efsane parça** (ör. Kor Topu, Sis Peçesi, Taç Kalkanı); ırkın uzman olduğu yuvada ×1,5 güçlü. Fiyat enerji + maden + kristal (`tierCost`). Kademe 3'te gemiye ışıklı kanatçıklar, efsane parçada parlayan halkalar eklenir (`refreshShipLook`).
- **Dizilim emirleri** (`colony.ts`: `COLONY_ORDERS`, `SQUAD_ORDERS`): **Y** / dokunmatik **Emir** paneli ya da kısayollar. Üs birlikleri: **1** Serbest, **2** Taret önü (her birim bir taretin dışına dizilir), **3** Taret arkası (taretle çekirdek arasında, yalnız üsse yaklaşanı vurur, %30 az hasar), **4** Hücum (uzağı görür, %30 sert vurur). Ekip: **5** Takip, **6** Bekle (bulunduğun yerde mevzi), **7** Saldır (gezegendeki düşman çekirdeğine yürür). `formationGoal` her birimi sırasına göre bir tarete atar.
- **Irk yetenekleri** (`skills.ts`, yayayken **G** / dokunmatik **Yetenek**): Dünya Hava desteği (gökten üç ışın), Marslı Zırh kabuğu (6 sn %70 az hasar, ekip dahil), Proxima Gölge adımı (ileri ışınlan, 4 sn yumruk ×3), Alpha Zihin dalgası (sersemletme), TRAPPIST Kristal fırtınası, K2-18 Gelgit (it + iyileş), Kepler-186 Kök sarmaşığı (bağla + iyileş), Gliese Deprem (geniş ağır hasar), Kepler-452 Altın hale (8 sn herkes ×1,5 vurur). HUD rozetinde bekleme süresi.
- **Solucan deliği tasarımı** (`buildWormhole`): spiral kollu mor girdap, karanlık boğaz, neon halka ve çevresinde altı direk; uzaktan "Solucan deliği" etiketi. Geçişte tünel efekti (`#warp`) ve ses.
- **Fotoğraf modu** (**P**): dünya durur, arayüz gizlenir; sürükleyerek döndür, tekerlek/iki parmakla yakınlaş, filtreler (Normal, Sinematik, Neon, Siyah-beyaz), "Kaydet" filigranlı PNG indirir.
- **Öğretici zincir** (19 adım): Ay'a uç → in → yürü → **kaynak topla** → **sessiz süzül** → **tara** → **keşif gemisini avla** (komşu ırkın keşif gemisi ev sisteminde dolaşır ve radarda görünür; gürültülü yaklaşırsan kaçar, yenisi gelir; sessiz yaklaşınca savaş) → eve dön → üssü güçlendir → **birliklerini diz** → dalga → **gemine parça tak** → solucan deliği → **bir türle konuş** → karakol → ekip → fetih → Sessiz Avlu → serbest oyun.
- **PWA:** `public/manifest.webmanifest`, simgeler (`icon-192/512`, maskable, apple-touch), `public/sw.js` (HTML önce ağdan, dosyalar önbellekten). Yalnız derlenmiş sürümde ve göreli yolla kaydedilir (`main.ts`), GitHub Pages alt klasöründe çalışır. Telefonda "Ana ekrana ekle" ile tam ekran açılır.
- Test: `scripts/e2e-v14.mjs` (PWA bağlantıları, görev sırası, kazı, sessiz/tarama/keşif gemisi, kaçan keşif gemisi, parça seçimi/efsane/görsel, dizilim hedefleri, yetenek bekleme süresi, nüfus çarpanı, karşılaşma barışı, sömürge ve haracı, fotoğraf modu). v13 yeni görev sırasına göre güncellendi.
- **Sonraki tura bırakılanlar:** gezegen şefleri/komutanlar (saldırıda haber verip savunan yancı karakterler), doğal afetler (göktaşı yağmuru, iki kara deliğin birleşmesi), dost gelen / kaybolmuş / ihanet eden ırk olayları, patron karşılaşmaları, uzay savaşına taktik derinlik, bot ırkların kendi aralarında diplomasi ve sömürge kurması. Daha sonra: grafik kalitesi ayarı, dil desteği, skor tablosu.

## Aşama 13 (v11: eğitim akışı, gerçek Dünya/Ay, fizik ve çarpışma, yerliler, diyalog, kamera ve uzay savaşı)
- **Görev brifingi** (`#briefing`, `openBriefing/closeBriefing`): her yeni görevde ekran ortasında kart: bölüm · adım N/18, başlık, neden, "Nasıl yapılır" (masaüstü/dokunmatik ipucu). Kart açıkken dünya durur, Enter/Boşluk/düğme kapatır. Önceki görev bitince ortada yeşil "✔" kutlaması (`#celebrate`). Görev kartında adım sayacı ve yeni görevde parlama (`.fresh`).
- **Eğitim kapıları** (`tutorialAt(id)`, rehber açıkken): solucan deliği "kapı" adımına kadar kapalı (geri iter, söyler); başka gezegende koloni "karakol" adımına kadar yok; ev sisteminde gürültü filoları ve eğitim devriyeleri keşif gemisi görevi bitene kadar gelmez; kendi üslerine dalgalar "dalga" adımına kadar gelmez (o adım başlayınca ilk dalga 25 sn'de). Geliştirme ipucu da kendi adımına kadar gizli. Ayarlardan rehber kapatılırsa kapılar kalkar.
- **Görev sırası:** Ay'a uç → in → yürü → kaynak topla → sessiz süzül → tara → keşif gemisi → eve dön → üssü güçlendir → **ekip topla** → **birliklerini diz** → dalga → parça tak → solucan deliği → bir türle konuş → karakol → fetih → Sessiz Avlu → serbest.
- **Gemi işareti** (`#ship-mark`, `paintShipMark`): yayayken gemi 14 birimden uzaksa ekranda ▲ "Gemin" ve uzaklık; ekran dışındaysa kenarda ok.
- **Eski rota silinir:** hedefi olmayan görev başlayınca görevden gelen rota (ve çizgisi) kaldırılır (`routeByQuest`).
- **Gerçek Dünya ve Ay** (`public/tex`): Dünya NASA Blue Marble renk haritası, gece şehir ışıkları (yalnız gece yüzünde), deniz parlaklığı (su maskesi), gerçek bulut haritası; Ay gerçek Ay haritası + yakından krater ayrıntısı. Kutuplarda ve yakından prosedürel yüzeye karışır. Yörünge halkası Dünya'dan kaldırıldı. Kaynaklar: three-globe örnek görselleri (NASA, kamu malı), Cesium `moonSmall.jpg` (Apache-2.0).
- **Yürüyüş fiziği:** yerçekimi 9–22 aralığında (`footGravity`), zıplama hızı en çok 11: Ay'da ~2,8 sn havada kalınır (eskiden 30 sn uçuluyordu). Havada yatay hız ×0,75. Ağır gezegenlerde yürüyüş hızı tabanı ×0,75.
- **Çarpışma** (`blockDir`): oyuncu ve tüm birlikler dağlara, ağaçlara, kristallere ve üs anıtına çarpar. (v10'da `pushOutOfFeatures` mesafeyi kopyadan sonra ölçtüğü için hatalıydı.) Yapılar eğriliğe göre gömülür (havada kalmaz), boyları gezegene oranlı, sıra dağların çarpışma dairesi genişletildi.
- **Yerliler:** gezegen başına 6–10; sayı kalıcı (`nativesLeft`): inip kalkınca yenilenmez, kalanlar en yakın kamptan (kulübe) doğar. Her yabani gezegende yörüngeden görünen kamp var; **gemiden ateş edilen** yerli figürü düşer ve sayı azalır (`hitNatives`). Düşman yerliler 40 birimden fark edip sabit hızla gelir.
- **Karakol = koloni:** yerliler yenilip karakol kurulunca kuşatma dalgası yok; hemen koloni olur, halk yerleşir.
- **Diyalog:** aynı ırkla 3 dk içinde ya da savaş halindeyken yeniden diyalog açılmaz, doğrudan çatışma (`talkedRecently`). Diyalog açılınca fare imleci serbest kalır (oyun duraklamaz); 1–6 doğrudan seçim, oklar + Enter. Esc diyalogda duraklatma açmaz. Brifing, emir ve diplomasi panelleri de imleci serbest bırakır, kapanınca kilit geri gelir.
- **Motor sesi:** yaya, menü, oyun sonu, geçiş, diyalog ve fotoğrafta susturulur.
- **Kovalama kamerası** (`camQ`, `camDist`): geminin yönelimini yumuşakça izleyen kamera yönelimi; kamera hep onun arkasında sabit uzaklıkta. Eskiden konum gecikmesi + sert sınırlar ani dönüşte kamerayı sıçratıyordu.
- **Kokpit** (`buildCockpit`, `cockpitFx`): konsol, üç ekran (radar, nişan, durum), yanıp sönen düğmeler, kanopi dikmeleri, pilotun iki kolu ve kumanda kolları; kollar dönüşe göre eğilir, ateşte geri teper. Kokpitte nişangah büyük.
- **Uzay savaşı:** nişan yardımı (bakışın ~9° içindeki düşmana, hareketini önceden hesaplayarak), daha büyük isabet kutusu; roket patlar ve çevresine hasar verir; yıldırım namludan hedefe ve hedeften hedefe kırık şimşek çizer; plazma ve saçma isabet efektleri.
- Test: `scripts/e2e-v15.mjs`. Eski testler `tutorial(false, false)` ile serbest dünyada koşar; v14 brifingsiz koşar.

## Aşama 14 (v12: serbest uçuş, kokpit, kaynak bulma, ırk evleri, efektler, ses ve müzik, uzay taktikleri)
- **Serbest uçuş:** normal modda otomatik kanat düzleme kaldırıldı; Q/E basılı tutuldukça saniyede ~160° sürekli yuvarlanır (takla atarak uçulur). Kolay modda düzleme yalnız Q/E'ye basılmıyorken. R hâlâ ufka dengeler.
- **Kokpit:** kamera pilot gözünde gemiye kilitli (eskiden yumuşatılmış kamera hızda geride kalıyor, iç mekân önde uçuyordu). Irka özel kollar (`ARM_STYLE`, `buildArm`): Dünya astronot eldiveni, Marslı zırhlı eldiven, Proxima pençe, Alpha ince parmaklar, TRAPPIST kristal el, K2-18 yüzgeçli el, Kepler-186 yapraklı kol, Gliese lav damarlı kaya yumruk, Kepler-452 altın bilezikli el. Yan duvarlarda ekranlı modüller, tepede anahtar sırası; ön görüş açık.
- **Dik birlikler** (`uprightUnits`): her karede birimlerin "yukarı"sı yüzey normaline hizalanır. **Park:** gemi yüzeye yatık ve değerek park eder.
- **Geliştirme tuşu:** yumruk (sol tık) artık geliştirme açmaz; U (ya da E) ile açılır. Öğretici metni güncellendi.
- **Kaynaklar:** yatak sayısı gezegen boyuyla artar (ev gezegeninde 6 → büyük gezegende ~18); her yatakta yörüngeden görünen ışık sütunu; yayayken radarda yataklar ve ekranda en yakın yatak işareti (`#dep-mark`); "Kaynak topla" görevinde ◆ en yakın yatağı gösterir.
- **Görev hedefi her adımda somut** (`objectiveSpot`): yatak, kendi çekirdeğin, gemin, en yakın yerli, düşman üssü ya da keşif gemisi; ekranda ◆ + kenar oku ve radarda altın elmas. Görev kartında canlı ilerleme (sessiz süzülme süresi, en yakın yatak uzaklığı, keşif gemisine uzaklık ve görünürlük, dalga sayacı, ekip sayısı).
- **Yerli evleri** (`buildDwelling`): türe göre kubbe habitat, kerpiç kule, obsidyen sivri çadır, mantar kubbe, kristal küme, deniz kabuğu, ağaç ev, lav kapılı kaya kulübesi, altın pagoda, buz iglo, yabani yuvarlak kulübe; temeli toprağa gömülü.
- **Efektler** (`fx.ts`): yarıklar, fırlayan kayalar/kristaller/metal parçalar, duman ve toz, şok halkası, kubbe, ışık sütunu, küre dalgası, patlama (ışık+ateş+duman+parça). Her ırk yeteneğinin kendi görünümü (deprem: yarıklar + kayalar + toz + çift şok dalgası, golem zıplayıp yere vurur). Roketlerde duman izi; düşman ölümünde patlama; gemiye isabette kıvılcım, ışık ve kırmızı hasar sayısı; hasar sayıları büyük.
- **Sesler:** hayvansı ses üreteci (`audio.creature`: testere dişi + nefes, formant filtreleri, titreme, pürüz) ırk seslerinde; katmanlı patlama; gerçekçi lazer "piyuv"; kalkan vızıltısı ve gövde ezilmesi.
- **Uzay taktikleri:** Tab hedef seçer (nişan yardımı geniş açıyla ona kilitlenir, kilit işareti onu gösterir); B kaçınma taklası (yana kayma + takla, 0,45 sn hasar almaz, 2,6 sn bekleme; dokunmatikte "Kaç"); eşlik gemilerine 1 takip / 2 saldır (seçili hedefin çevresinde dönüp daha sık ve sert ateş) / 3 koru (yanında kalır, sana yaklaşanı vurur).
- **Müzik** (`music.ts`): tamamen sentezlenen özgün uyarlanır müzik; her sistemin tonu, akor yürüyüşü, temposu ve tınısı ayrı (org, çan, cam, sıcak); org benzeri katmanlar, saat tıkırtısı gibi arpej, dron ve uzay yankısı. Savaşta tempo artar, bas ostinatosu ve davul girer; üs dalgasında yarı gerilim. Ayarlardan kapatılabilir.
- Test: `scripts/e2e-v16.mjs`.

## Aşama 15 (v13: üs yapısı ve oklar, sakin ev sistemi, baskınlar, kokpit topları, sade dokunmatik, düşman rolleri)
- **Üs yapısı** (`buildDistrict`, `Game.districtOf`): çekirdek (ırk anıtı) her zaman en büyük yapı; çevresinde ondan küçük yan yapılar: yaşam evleri (seviyeyle 2→6), kışla (sv2+, ekip sınırı +2), atölye (sv3+, parça fiyatı −%15, `partCost`), gözcü kulesi (sv4+, taret menzili +%25). Yan yapılara çarpılır (`blockDir` → `root.userData.blocks`). Üs paneli yapıları ve etkilerini yazar.
- **Köy evleri:** yerli evleri sabit insan boyunda (eskiden gezegen boyuyla büyüyüp çekirdeği gizliyordu); üs kurulan gezegende köy görünmez.
- **Üs oku** (`#base-mark`, `paintBaseMark`): yayayken kendi üssün yeşil "⌂ Ana üssün / Kolonin", düşman gezegeninde kırmızı "… çekirdeği"; ekran dışındaysa kenarda ok.
- **İniş:** üssü olan gezegende L ile iniş üssün yanına (kendi üssünde 14–18 birim, düşman üssünde 45 birim ötesi).
- **Sakin ev sistemi:** başta eğitim devriyesi yok; keşif gemisi görevinden sonra en çok 1 devriye, 90 sn arayla; küçük gemiler yalnız çok gürültüde (görünürlük 45+) ya da çok yakında fark eder, yerdeyken hiç. Gürültü bantları evde yalnız en yüksek eşikte tek küçük gemi çağırır.
- **Baskınlar** (`raidTick`): "fetih" adımından sonra 4–8 dk'da bir, dost olmayan bir ırk uzaktaki kolonine saldırır: uyarı, olay akışı, kırmızı rozet ve rota. 75 sn içinde inersen saldırganlar hemen gelir ve savunursun; inmezsen üs kendi gücüyle (seviye ve taretler) savunur: püskürtür ya da hasar/nüfus kaybeder, kolonilerse düşebilir.
- **Yerde sade ekran:** yayayken gökyüzündeki gezegen etiketleri gizli.
- **Kokpit topları:** konsolun iki yanında ikiz top; mermi o toptan çıkar, namlu parlar, top geri teper, hafif sarsıntı. Ortadaki eski namlu parlaması kokpitte gizli.
- **Dokunmatik düzen:** gemide Ateş/Hız/Sessiz/Kaç/İn/⋯, yayayken Yumruk/Zıpla/Yetenek/Üs/İn/⋯; duruma göre Parça (gemi yanında) ve Ekip (çekirdek yanında). "⋯" ikincilleri açar: Tara, Silah, **Kamera** (kokpit), Yukarı/Aşağı, Bak, G/H; yayayken Taret, Emir.
- **Düşman rolleri:** avcı (küçük, kırmızımsı, çok hızlı, dibine girer, sık ateş, az can), bombacı (büyük, turuncumsu, uzakta durur, güdümlü füze atar), kalkanlı (mavi kalkan küresi, 3,2× kalkan, yavaşça yeniden dolar). Savaş başında rol özeti; kilit işaretinin altında hedefin rolü (KALKANLI / KALKAN KIRILDI…).
- Test: `scripts/e2e-v17.mjs`.

## Aşama 16 (v14, A turu: düzeltmeler ve his)
- **Ay–Dünya:** Ay artık Dünya'nın hemen yanında, aynı yörünge yarıçapında (aynı açısal hızla birlikte döner, birbirinden ayrılmaz); Merkür güneşe en yakın halkada, Dünya'dan çok uzakta.
- **Güneş ısısı** (`applyHeat`): güneşin ~3,5 yarıçap içi şarj kuşağı (enerji kazanırsın; Merkür burada, güvenli); yüzeye ~1 yarıçaptan yakın yanma kuşağı: önce kalkan sonra gövde erir, kalkan dolmaz, ekran kızarır, uyarı sesi ve yazısı. HUD: "Güneş şarjı +N/sn" ya da yanıp sönen "Isı: yanıyorsun!".
- **Kaynakların anlamı:** taret = enerji + 2 maden; üs yükseltmesi = enerji + maden (sv4+ kristal de); gemi parçaları maden/kristal. "Kaynak topla" ve "Üssünü güçlendir" görevleri bunu anlatır. Tükenen yatak 5 dakikada yeniden dolar.
- **Yatak denetimi:** gaz devlerinde de yatak var (eskiden hiç yoktu; Gümüş/Kehkeşan gibi gezegenler buydu). `depositAudit` 12 sistemin inilebilir 85 gezegeninin hepsinde ≥2 yatak olduğunu doğrular.
- **Anıt çarpışması gerçek sınırdan** (`coreFootprint`): anıtın yere yakın her parçası bir engel dairesi olur (Dünya'nın cam kulesine artık girilmez).
- **İniş:** L geminin altındaki noktaya iner. Kendi üssüne ~150 birimden yakınsan üssün yanına; Shift+L ya da Harita → "⌂ Üsse in" her zaman üssün yanına indirir. Düşman üssünün 45 birim yakınına inilmez.
- **Eğri meydan:** meydan düz disk değil, gezegenin eğrisine oturan küresel kapak + yere gömülen temel eteği; yan kuleler de yüzeye indirilir (küçük gezegende üs havada/altı boş görünmez).
- **Diplomasi:** diyalog yalnız ilk karşılaşmada (ve gerginken 10 dakikada bir); savaştaki ırk konuşmadan saldırır. Diplomasi panelinde savaştaki ırka "Ateşkes teklif et" (bedel + güç ve ilişkiye bağlı şans; kabul ederse ilişki gergin olur, filoları çekilir).
- **Performans:** efekt geometrileri paylaşılır, puf bulutları tek malzeme, efekt üst sınırı (`FX_CAP`), otomatik çözünürlük (kare süresi uzarsa kademeli düşer, rahatlayınca geri çıkar).
- **Hasar hissi:** gövdesi %50'nin altındaki gemilerden (düşman ve oyuncu) duman ve ateş izi; isabette gemi gövdesi ve kokpit belirgin sarsılır.
- Test: `scripts/e2e-v18.mjs`.
- **Oyuncu bildirimi düzeltmeleri (A turu içinde):** "Düşman üssünü ele geçir" adımı çekirdeği yıkınca da tamamlanır (eskiden yalnız teslim alma sayılıyordu, eğitim 17. adımda takılıyordu). Vuruş parlaması temizlenirken renkler geri yüklenir (golemin rengi iniş/binişte kalıcı turuncu kalıyordu).

## Aşama 17 (v14, B turu: ekonomi ve ordu)
- **İşçiler** (`worker`, `workerTick`): halkın bir kısmı işçi; en yakın 3 yataktan birine yürür, kazar (kıvılcım), yükü sırtında (ışıyan taş) çekirdeğe taşır → oyuncuya maden/kristal. Her iki taşımada yatak bir birim azalır. Askerler (`settler`) sahadaki işçilere eşlik eder. Uzaktaki kolonilerin işçileri dakikalık üretime eklenir (`WORKER_RATE`).
- **Duruş** (`Posture`, `setPosture`): Ekonomi (%60 işçi), Savunma (%25 işçi, taret önü dizilim, taretler +%25), Saldırı hazırlığı (%15 işçi, hücum, eğitim 2×, ekip sınırı +2). Yüklü üste işçi/asker hemen yeniden dağılır.
- **Kışla eğitimi** (`trainSoldier`): sv2+, 15 enerji + 3 maden, 14 sn; eğitilmiş ana karakter sınırı seviye×2. Ölen ana karakter eğitimli sayısından düşer.
- **Taretler** (`buildTurret`, `placeTurret(kind)`, `upgradeTurret`): kara (T) ve hava savunma (Shift+T; dokunmatikte eksik olan tür). Irka özel gövde (astronot kubbesi, Marslı altıgen sığınak, Gölge sivri koni, Alpha küre, kristal, kabuk, gövde, kaya, altın), kara: kalın namlu (sv3 çift), hava: radar çanağı + yukarı bakan ikiz/dörtlü namlu. Taretin yanında T: seviye 2–3 (enerji + maden + kristal; hasar/can/menzil artar, yaka ve hale eklenir).
- **Hava savunması:** kendi hava taretlerin gezegene yaklaşan düşman filolarını vurur (filoyu küçültür, düşürür). Düşman üslerinin hava taretleri menzildeki (~130) gemine ateş eder; yörüngeden vurulup düşürülebilir (`turretSpots`, `hitOutpost`).
- **Komuta paneli (Y, gemide de; dokunmatikte ⋯ → Komuta):** bütün kolonilerin; asker/ana/işçi/kara/hava sayıları, eğitim kuyruğu, tek tıkla duruş, Asker eğit, Komutan yetiştir, üstündeysen Kara/Hava taret kur, yayayken "Binecekleri seç".
- **Eğitim:** yeni "Hava saldırısını püskürt" adımı (Bölüm 3: hava taretini kur, akıncılar üssü bombalar, taretin ya da sen düşürürsün) ve "Hava savunmasını kır" adımı (Bölüm 5 · İşgal: hedef üssün hava taretlerini yörüngeden düşür). "Ele geçir" adımı kışlada asker yenilemeyi anlatır. Kontroller ekranında "İşgal nasıl yapılır" ve "Ekonomi" rehberi.
- **Gezegen bilgi kartı** (`#planet-card`): gemideyken yaklaşınca yataklar, yerliler, kolonin ya da düşman savunması (asker, kara, hava), mahsur ekip.
- **Fırsatlar** (`oppTick`): Bölüm 4'ten sonra 5–8 dakikada bir ya yakında altın işaretli yük kapsülü (150 sn; enerji+maden+kristal) ya da sana doğru gelen küçük avcı çifti.
- **Irk savaş profilleri** (`races.ts`, `WAR`): her ırkın gelişmişliği (genç/gelişmiş/kadim), gemi görünüşü (rengi), saldırı biçimi ve caydırıcı yeteneği. Seçim ekranında ve ilk karşılaşmada (tanıtım kartı) gösterilir; savaş başında olay akışında ırkın taktiği. Kara delik yalnız Altınların (kadim) amiral gemisinde, savaş başına bir; geçit yalnız Alpha'da. Kara deliğin olay ufkuna düşen gemi parçalanır (oyuncu, eşlik gemisi, düşman); çevresi güçlü çeker ve yakar, açılınca uyarı.
- **Altın ırkı yeniden tasarlandı:** uzun boylu soylu; altın göğüs zırhı ve kakma ışık çizgileri, omuzluklar, dilimli zırh eteği, bileklikler, alın tacı ve sivri taç, arkaya uzanan başlık, ışınlı hale, hilal başlı asa; pelerin beş zincir bölümden oluşur, yürürken hıza göre arkaya savrulur ve bölümden bölüme dalgalanır.
- Test: `scripts/e2e-v19.mjs`.

## Aşama 18 (v14, C turu: ekip, komutan, kayıt)
- **Eşlik gemileri vurulabilir** (70 can, hasarlıyken duman): düşerse içindeki 2 kişi en yakın gezegene düşer; yükseklik arttıkça ölme olasılığı artar, sağ kalanlar mahsur kalır (`stranded`). O gezegene inince sana katılırlar; bilgi kartında görünür. Kara delikte düşen eşlik gemisinden kimse kurtulmaz.
- **Biniş seçimi** (Shift+L yayayken ya da Y → Binecekleri seç): ekip listesi, kapasite (10 + gövde geliştirmesi), "En iyileri al" (komutan → ana karakterler → canı yüksek). Binmeyenler kendi üssündeysen garnizona katılır, değilse orada bekler; sonra inince seni bulurlar.
- **Komutan** (`commander`): kışla sv3+, 60 enerji + 10 maden + 3 kristal, 30 sn; koloni başına bir; adı, sırtında sancağı, başında ışık halkası var. Ekipteyken herkes %25 sert vurur ve yavaşça iyileşir; ekip sınırına sayılmaz.
- **Kayıt / Devam et** (`savegame.ts`): 30 sn'de bir ve önemli olaylarda (iniş, biniş, üs kazanma/kaybetme) otomatik kayıt (savaşta değil). Başlıkta "Devam et · ırk · dakika". Kaydedilenler: konum, kaynaklar, gemi parçaları, silahlar, görev adımı, bütün koloniler (seviye, taretler, duruş, eğitim), ilişkiler, yerliler, tükenen yataklar, ekip, mahsur ekipler.
- Test: `scripts/e2e-v20.mjs`.

## Aşama 19 (v16, oyuncu geri bildirimi)
- **Yukarı bakış:** yayayken fare yukarı/aşağı bakış eğimini değiştirir (`lookPitch`); gökyüzündeki hava saldırısı görülebilir.
- **Çekirdeğe ulaşma:** etkileşim mesafesi anıtın gerçek ayak izinin kenarından ölçülür (`coreReach`); büyük anıtlarda da yükseltme/taret/ekip çalışır.
- **Y gemideyken:** komuta paneli artık kapanmıyor ve oyun durmuyor; seyahat ederken düzenlenebilir.
- **Kara delik:** açan amiral gemisi de olay ufkuna girerse parçalanır.
- **Son bölüm:** Sessiz Avlu'ya ilk varışta kavşak tanıtımı (kara delik + ona bağlanan bütün eşikler, zaman bükülmesi). Son adım için kara deliğe gerçekten yaklaşmak gerekir (7 rs). "Solucan deliğinden geç" adımı eşiklerin Avlu'ya bağlandığını anlatır.
- **Gemi savaşı:** oyuncu mermileri çok daha hızlı (roket 150, plazma 200, saçma 230, lazer 340), hasar ×1,45, atış hızları arttı, nişan yardımı konisi genişledi.
- **İlk karşılaşma kataloğu:** ırk kartının altında ırkın karakteri ve gemisi dönen 3B önizlemede (`racePreview`). Irkı belli filolar savaşta kendi ırk gemileriyle gelir (`raceShipVisual`).
- **Çekirdek turu** (`coreTour`, `startCine`): "Üssünü güçlendir" brifinginden sonra kamera çekirdeğin çevresinde döner, altyazılar çekirdeği, yapıları, işçileri, diğer ırkların çekirdeklerini ve Y panelini anlatır (Enter/dokunuş geçer).
- **Eğitim temposu:** adımlar arası brifing gecikmesi 3,2 sn; "Komuta panelini tanı (Y)" adımı paneli bölüm bölüm anlatır; panelde duruşları ve simgeleri açıklayan yardım satırı.
- **Karşılaşmada haraç:** "Haraç öde" her zaman tıklanır; enerji yetmezse maden (4) ve kristal (9) ile tamamlanır, hiç yetmiyorsa ne kadar gerektiği söylenir. "Haraç iste" zayıfken de denenebilir (riskli; düşük şans).

- **v16.1 düzeltmeleri:** çekirdek turu artık her altyazıya özel çekimlerle (dibinden vinçle yükselen, yandan yaklaşan, tepeden alçalan, yere yakın kayan, geri çekilip yükselen kamera; çekimler yumuşak geçişle bağlanır). Yukarı bakış yumuşatıldı: dikey hassasiyet yarıya indi, küçük titremeler yok sayılır, eğim hedefe yumuşakça yaklaşır, kamera kaymaz, yürürken bir süre dokunulmazsa bakış ufka döner. Kara delik: herkes (açan da) aynı güçle çekilir, yakında çekim çok artar (8 birimden yakını kaçamaz), gövdesi olay ufkuna değen parçalanır; gemiler açık kara delikten kaçınmaya çalışır. Rota çizgisi gezegenin ortasına değil, tam gidilecek yere: üs varsa çekirdeğin üstüne, yoksa gezegenin sana bakan yüzüne (harita GPS'i de aynı). Sistem değişince eski köy/süs geometrileri bırakılıyor (uzun oyunda bellek şişmesi ve çökme düzeldi).

## Aşama 20 (v17, ikinci büyük geri bildirim: ev, Garibanlar, karanlık orman, gerçek zamanlı galaksi)
- **Evden başlangıç** (`startAtHome`): oyun Dünya'da, yaya, çekirdeğin yanında başlar ("burası senin evin"). Zincir: Bölüm 1 · Evin (yürü, kaz, savun, ekip) → Bölüm 2 · Ay ve ötesi (uç, Ay'a in, yerlileri temizle, karakol kur) → Bölüm 3 · Kendi sistemin (sessiz süzül, tara, ikinci gezegenin yörüngesini Garibanlardan gemiyle temizle, orada üs kur, komuta paneli, dalga, hava savunması, geliştirme) → karanlık orman → kapı, karşılaşma, işgal, Avlu.
- **Garibanlar** (`gariban`, `GARIBAN_LOOK`): köyü olmayan her gezegenin yerlisi; minik, koca gözlü uzay çöpçüleri, hurda kulübeler. "Yörüngeyi temizle" adımında ikinci gezegenin çevresinde 3 Gariban hurda gemisi (`ensureGaribanGuard`).
- **Tombişler** (`cherub`, `CHERUB_LOOK`): Altınların tombul, bebek yüzlü kuzenleri; Soluk Derin'in en büyük iki karasal gezegeninde yaşar (beşik evler, altın tulum, önlük, püsküllü külah, alında küçük yıldız, minik kanatçıklar). Oynanmaz; yerli olarak yurdunu savunur.
- **Altınlar:** gözler badem yuvada parlayan beş köşeli altın yıldız; başlığın altından sırta dökülen ince uzun sarı saç tutamları ve iki ön perçem (yürürken savrulur).
- **Karanlık orman** (`darkForest`): "Üssünü geliştir" bitince sinema: kamera solucan deliğini gösterir, "Ormandan bir ses geldi", büyük "KARANLIK ORMAN BAŞLADI" yazısı, eşiklerin anlatımı, diplomasi açılır, "hazır olduğunda başka sistemleri işgal et". O ana kadar diğer türler yalnız kendi sistemlerinde büyür (kolonileşir, gelişir, asker basar); sonra solucan deliklerinden birbirine ve sana saldırır, fetihler olay akışına düşer.
- **Harita:** ortada dev kara delik (Sessiz Avlu), sistemler sahiplerinin renginde dilimli halka, koloni sayısı, ırk renk açıklaması; sistem haritasına tıklayınca GPS rotası (`#gps-mark`: mesafe ve varış süresi).
- **Tarama (T):** sistemdeki ırklar (Garibanlar hariç), koloniler, tahmini asker, kara/hava taretleri, filolar; tarama seni 10 sn radarda görünür kılar.
- **Gemi savaşı:** F hedefe kilitlenir (seri silahlar kilitli hedefe döner, ağır silahlar elle nişan); güdümlü roket, pasif diken kalkanı (yakındakilere hasar), büyük patlamalar ve zincir sıçraması; kara delik kara deliğe atılırsa büyür; geri vites ileri hızın %30'u, Shift geri giderken hızlandırmaz; kaçmak zor (kovalama, 420 kopma mesafesi).
- **Eşlik gemileri doğal davranır** (`escortAi`): kendi hedefini seçer, dolanır, yatar, üçlü atış yapar, bazen ıskalar. Komuta şeridi (`#cmd-strip`): 1/2/3 eşlik ve 5/6/7 ekip emirleri ekranda, tıklanır.
- **Ekip ve gemi:** gemin 4, her eşlik gemisi 5 kişi taşır (en çok 6 eşlik); Y panelinde "Ekibe alınacak" −/+ ile kaç kişi alacağını seçersin.
- **İniş ve kalkış netliği:** inişte "N kişilik ekibinle indin". Yayayken L (ekibin ya da üssünde asker varsa) biniş panelini açar: bu gezegene kaç kişi indi, ekipte kaç kişi var, üssün garnizonunda kaç asker var; kimlerin bineceğini işaretlersin (garnizondan da alabilirsin), gemi 4 + eşlik gemileri 5'er kişi taşır. Kalanlar: kendi üssündeyse üssü savunur (kimse kalmazsa uyarı), değilse orada bekler. "Herkes kalsın" tek başına kalkar; "Üssü terk et" (ev üssü hariç) herkesi alır, sığmayanlar gezegende bekler, üs kalkar ve gezegen boşalır.
- **Atış hissi:** her silahın kendi sesi (taramalı lazer sert "tak", saçma kalın patlama, roket ateşleme + uzaklaşan tıslama, plazma dolup boşalan uğultu, şimşek çatırtısı), namlu ateşi, geri tepme (gemi bir an geri kayar, kamera vuruşu ve FOV darbesi), lazerde iz çizgisi, roketlerde yoğun duman ve alev izi ile şok dalgası, isabette kıvılcım ve "tık" sesi; düşman atışları da ırk renginde namlu ışığıyla görünür.
- **Menziller ve savunma:** oyuncu silahları sınırlı menzilli (saçma ~130, lazer/şimşek ~210, plazma ~220, roket ~250). Taretler flak atar (~350 menzil, yakında patlar, şarapnel): hava taretlerinin menzili 300, kara taretleri 150 birim ve 90 yükseklik altını, çekirdek topu 170 birimi vurur; hasarlar seviye ve ırk kademesiyle artar. Yani taretler seni sen onları vurmadan önce vurur. Yörüngeden bombardıman çekirdeği en fazla %30'a kadar indirir (hasarın yarısı işler): üssü almak için inip ekibinle saldırmak gerekir.
- **Kara delik ve yapay zekâ:** düşman gemileri açık kara delikten 45 birimden itibaren kaçınır; kara delik sana yakın (önünde) açılır, amiral gemisi kendi tuzağına koşmaz. Çekim kendi taraflarına zayıf (yakında yine güçlü): ara sıra biri düşer, filonun tamamı düşmez. Kendi kara deliğin seni de çeker ve olay ufku herkes için aynı.
- **Düşen mürettebat:** gezegene yakın vurulan düşman gemisinin (ve hava savunmanın düşürdüğü filo gemisinin) içindekiler o gezegene yaralı (yarı can) düşer; yükseklik arttıkça ölme olasılığı artar, uzay boşluğunda (320 birimden uzak) patlayan gemiden kimse kurtulmaz. Kendi türlerinin üssü varsa oraya sığınırlar; yoksa düştükleri yerde bekler, sen inince (ya da oradaysan hemen) seni arayıp saldırırlar.
- **Yörüngeden garnizon:** üssü olan gezegenlere gemiyle yaklaşınca çekirdeğin çevresinde nöbet tutan askerler görünür (nüfusa göre en çok 8); inince yerlerini gerçek askerler alır.
- **Asker eğitimi:** ×1 / ×5, nüfus tavanında durur, panelde nüfus çubuğu ve kuyruk ilerlemesi; üstündeysen yeni asker hemen yanında doğar.
- **Zorluk:** ırk kademesine göre savunma (kadim 1,8×, gelişmiş 1,35×); Altın yurdu ~30 kişilik saldırı ister. Kara taretleri alçaktan geçen gemileri vurur. Irklar G yeteneklerini kullanır (uzayda şok dalgası, yerde kahraman halkası) ve kolonilerinden gemi kaldırır (`botLaunch`); yabancı filolar o ırkın kendi gemileriyle gelir.
- **Performans:** oyun içi panellerde `backdrop-filter` kaldırıldı (yazılımsal/zayıf GPU'da her karede bulanıklık hesaplanıyordu); sistem değişince eski köy/süs/özellik geometrileri de bırakılıyor.
- Test: `scripts/e2e-v21.mjs`.

## Aşama 21 (v18: yıldızlar, dev kara delik, Güneş Sistemi aralıkları)
- **Her sistemde parlak bir yıldız** (Avlu hariç): ırk sistemlerinde merkezde, gerçek adlarıyla (Proxima Centauri, Alpha Centauri A, Kepler-452 …), Kızıl Sığ ve Soluk Derin'de yörünge düzleminin altında. Renk sistemin temasından türetilir (doygun ve açık), iki katmanlı ışık halesi (geniş hale + sıcak çekirdek) uzaktan seçilir; kenar etiketlerinde "☀ … · enerji". Yaklaşınca enerji şarjı (Güneş'teki gibi) bütün sistemlerde çalışır; çok yaklaşırsan yanarsın.
- **Dev kara delik (Sessiz Avlu):** olay ufku 60 (eskiden 18), çekim buna göre, birikim diski ~1.300 birim; iki kutbundan ~2.400 birimlik mavi ışık hüzmeleri ve dev turuncu hale. İlk varışta sinematik (kamera uzaktan yaklaşır, disk hizasından geçer, kutup hüzmesine yükselir, geri çekilir; "SESSİZ AVLU"), ardından kavşak kartı. Diğer sistemlerin göğünde, haritadaki Avlu yönünde uzak bir halka olarak görünür (`paintFarHole`).
- **Güneş Sistemi:** Ay Dünya'ya en yakın gövde ama arası açıldı (~340 birim, eskiden ~180); Dünya ve ötesindeki halkalar iki kat aralıklı (başka gezegende üs kurmak bir yolculuk).
- **Bellek:** ölçümlerde sızıntı yok; sistem geçişinde oluşan geçici çöp, çöp toplayıcı çalışınca geri veriliyor (yazılımsal GL'li başsız tarayıcıda geç toplandığı için testlerde geçişlerden sonra gc çağrılıyor).
- **v18.1 geri bildirim turu:**
  - Rehber: görev kartında "Şimdi:" satırı (`questNow`): nerede olduğuna bakar (yanlış gezegen, gemide, yaya, başka sistem) ve tek adımı tuşuyla söyler ("bu gezegen değil: gemine yürü, L ile bin, sonra Kepler-186f'e uç"). Dalga adımı: dalga yalnız ev üssündeyken gelir; gelince en çok 15 sn.
  - Düşman gezegenine iniş (`landingResponse`): sessiz (V) ve görünmez değilsen üs fark eder; 2 + seviye (ev gezegeninde +2) kişilik karşılama ekibi yanına koşar (`hunter`), çekirdeğin başında canı çok yüksek iki nöbetçi (`guard`). Yayayken düşman gemisi alçaktan geçip tarar (`updateStrafe`, 16–26 sn'de bir; üssün hava savunması varsa ya da seviye ≥ 2 ise; sessizsen gelmez).
  - Savaştaki ırkın filosu konuşma açmaz: doğrudan saldırır.
  - Ekip emirleri kesin: "Bekle"de mevzisinden ayrılmaz (yalnız 9 m'ye gelene vurur), "Takip"te seni izler (16 m), üsse (taret/çekirdek) yalnız "Saldır" (7) ile gider. Takipte senin hızınla yürürler (uzaksa daha hızlı).
  - Irk yeteneği: G'de ekranda adı ve ne yaptığı (alan, hasar, etkilenen düşman, bekleme; ilk kullanımda uzun anlatım). Ekipteki kahramanlar savaşta yeteneği kendiliğinden kullanır (14–20 sn'de bir); düşman kahramanının yeteneği de afişle duyurulur.
  - Test: `scripts/e2e-v22.mjs`.
  - Harita `M` ile (ses Shift+M'ye taşındı), üç sekme: **Gezegen** (yayayken; `drawPlanetMap`: oyuncu ortada, yukarısı baktığı yön, kenar gezegenin karşı tarafı — üs, taretler, yataklar, yerliler, birlikler, gemi; yarım saniyede bir canlı), **Sistem** (`drawSysMap`, tıkla → GPS), **Galaksi** (`drawNetMap`). Açıkken 1/2/3 sekme değiştirir (rakamlar başka emirlere gitmez).
  - **Dev kara delik büyüdü (v18.1):** Avlu olay ufku 500 birim (kapkara; kenar parıltısı yok), çekim çok daha güçlü (`gm` 3,5 milyon; ufka yaklaştıkça 3+ ivme, motorla kaçılabilir), giant delik için mercek kırılması güçlendi (`uStrength` 11, `uRim` 0,08). Eşikler ve ikinci delik 1.650+ birime taşındı; gezegenler ufkun 4 katının dışında. Ölüm ufukta (r < 500), uyarı 1,6 ufukta. Bloom artık merceğin önünde (ışık siyaha taşmaz). Giriş sinematiği ufuk boyuna göre ölçeklenir (R = ufuk / 3,5).
  - **Giriş/başlık/seçim ekranı sakin:** bu ekranlarda Avlu deliği eski (18) boyutunda, hüzmeler ve dev hale kapalı (`preGame`, `titleCalm`).
  - **Yeni görünüşler:** Dünya insanı (panelli giysi, göğüs kontrol kutusu, bilek ekranı, pedler, itici sırt çantası ve hortumlar, ayna vizör, kask lambaları), Gölge (kemik plakalı omurga, göğüs çatlağı ve damarlar, yırtık pelerin, üç göz, ayrık çene, iki parçalı boynuz, eklemli pençeler, ters diz), Deniz halkı (özgün tasarım: gözyaşı biçimli baş, yüzgeç tacı, mercan solungaçlar, badem gözler, parlayan benekler, yüzgeç sırtı ve kuyruk, perdeli el, palet ayak), Dünya gemisi Öncü (çift delta avcı: kokpit kafesi, kanard, kanat ucu silahları, füze askıları, üç motor).

## Aşama 22 (v19: dev ufuk, Garibanlar ve Ağa, ırk ittifakları, spagettileşme, büyük final)
- **Dev kara delik:** Avlu olay ufku 1.400 birim (gm 27 milyon, ufkun karesiyle ölçekli; ufka yakın ivme 5+, motorla kaçılabilir). Eşikler 4.700–5.100, ikinci delik ~5.500 birimde; gezegenler ufkun 4 katı dışında. Hüzmeler ufukla uzar (rs × 6), hale 2.400 + rs × 4,5, disk ölçeği 0,8. Uyarı 1,6 ufukta, dönüşsüz nokta 1,25 ufukta.
- **Garibanlar** (`gariban`): tombul, pembe, tüysüz; koca göbek, kısa toynaklı el ve ayaklar, kıvrık kuyruk, sivri kulak, yassı burun, iri saf gözler. **Gariban Ağası** (`garibanBoss`, her Gariban gezegeninde bir tane, ilk yerli): iri yuvarlak burunlu, taçlı, pelerinli, kalın kaşlı, kıvrık kocaman bıyıklı; 64 can, iki kat vuruş; yenilince kalan Garibanlar 8 cana düşer (`bossDown`, kayıtta).
- **Ağa (güncel):** düz kalın bıyık, domuz burnu yok (iri yuvarlak burun, yuvarlak kulak). Gezegen başına 1 ya da 2 Ağa (`agaLeftOf`: kimliğin özetine göre; kalan sayı kayıtta, `aga`). Can 40 (`AGA_HULL`: en sert yumruk ≈ 20 → iki vuruş). Uzak durur (7–14), 2,3–3,1 sn'de bir taş atar (`throwStone`): sana, ekibine ya da yakındaki başka bir ırkın birimine; taş yay çizer, 4 can (evde 2). Gemiyle Ağalı bir Gariban gezegeninin 230 birim alçağından geçersen yerden taş yağar (`orbitStones`, gemiye 3 hasar, Ağa sayısıyla sıklaşır). Her atışta `sfx/aga-vurus.mp3`, can yarıya inince bir kez `sfx/aga-olum.mp3` (kullanıcının kendi kaydı; `AudioBus.sample`, ilk oyunda önyüklenir).
- **Gariban sesi:** sentezlenmiş domuz homurtusu (`AudioBus.oink`): her vuruşta, vurulunca (iki homurtu), ölünce (üç, alçalan).
- **Katalog:** ilk Gariban gezegenine inişte "Katalog · Garibanlar" kartı (ilk insanlar, çöken medeniyet, Ağa'nın taşları, karakol); bir kez (`flags.gariban`).
- **Irkların diplomasisi** (`botDiplomacy`, karanlık ormandan sonra): türler kendi aralarında ittifak kurar (müttefikler birbirinin üssüne saldırmaz), ittifaklar bozulur; bazen iki tür sana karşı anlaşır ve bir sonraki baskın öne çekilir. `botPacts` kayıtta. Karakol kurulurken "Garibanları kovup karakol kurdu" bildirimi.
- **Spagettileşme** (küçük delikler, `startFall`): dönüşsüz noktada (1,45 ufuk) kamera dışarı çıkar; gemi ve eşlik gemileri delikle hizalanır, dönerek ip gibi uzar, sonra ışık tozuna dönüşüp sarmal çizerek ufka akar; "Ufuk" oyun sonu.
- **Büyük final** (Avlu'nun dev deliği): yavaşça karanlığa çekiliş → dışarıda zaman hızla akarken (sağ üstte "Dışarıda geçen zaman") yedi montaj çekimi: uzayda iki ırkın filoları birbirini düşürür, yerde askerler birbirini vurur, üsler el değiştirir; çekimler bot dünyasının hızla ileri sarılmasından gelir (ittifak, ihanet, fetih, Garibanların sürülmesi, geride bıraktığın üssün düşüşü). Sonra kapanış yazıları ve "Sonsuzluk" oyun sonu. Enter/dokunuş çekimi geçer.
- **Tuşlar:** gemide 1/2/3 silah (X sıradaki), 4/5/6 eşlik gemileri (takip/saldır/koru); yayayken 4/5/6 ekip (takip/bekle/saldır), kendi üssünde 7/8/9/0 dizilim (serbest/taret önü/taret arkası/hücum). Komuta şeridi gemide de yerde de görünür ve tıklanır.
- **Astronot:** varsayılan erkek (kısa saç, kalın kaş, çene, sakal gölgesi); seçim ekranında Erkek/Kadın. Vizör kalkık, yüz görünür.
- **Seçim ekranı:** bilgi kısmı kayar, düğmeler hep aynı yerde; İkisi / Karakter / Gemi inceleme; sürükle: çevir ve eğ.
- **Üssü terk et düzeltmesi:** önce üs kalkar, sonra herkes biner (görünmeyen halk da gelir), sığmayanlar gezegende bekler.
- Test: `scripts/e2e-v23.mjs`.

## Aşama 23 (v20: sade başlangıç, iki aşamalı hava eğitimi, savunma kanadı, ırk kataloğu)
- **Sade başlangıç:** rehber açıkken HUD parçaları öğretildikleri adımda belirir (`applyReveal`, `.tut-hide`): başta yalnız can, kalkan, saat ve görev. Kaynak → `mine`, enerji ve üs paneli → `fortify`, hız/uzaklık/radar/silah/sistem adı → `fly`, yetenek → `clear`, karakol rozeti → `outpost`, görünürlük → `silent`, skor → `orbit`, zaman oranı ve Harita → `gate`, Diplomasi → `meet`. Komuta şeridi: ekip emirleri `clear`, üs dizilimi `order` adımında. Yerdeki ipucu satırı da B/T/K/L/U'yu sırası gelince yazar. Dokunmatik düğmeler hep açık.
- **Gemi sonradan çıkar:** `shipReady()` = `tutorialAt('fly')`. Öncesinde gemi görünmez, ⌂ işareti yok, binilemez; "Gemine bin" adımında ışıkla belirir ("Gemin hazır").
- **İpuçları:** ilk kalkışta Q/E (yatır), Shift (hız), B (kaçınma taklası); ilk çatışmada B/Tab/F. Görev metinleri de Q/E ve iki B'yi (yerde üs, gemide takla) anlatır.
- **Okurken dünya durur:** oyun içindeki hikâye/katalog kartı ve günlük açıkken dünya bekler (`readingOpen`); Enter/Boşluk/Esc kapatır; imleç serbest kalınca duraklatma menüsü açılmaz.
- **Atış izleri:** `Tracers.update` artık her karede (gemide de) çalışır; eskiden yalnız yerdeyken sönüyordu.
- **"Herkes kalsın, yalnız kalk":** kimseyi seçmeden hemen kalkar.
- **Hava savunma eğitimi (`airdef`, `airStage`):** 0) üssün üstünde iki zararsız eğitim hedefi (`drone`: bombalamaz, savaşta ateş etmez, hava savunma vurmaz); gemiyle vurulur (`droneKills` 2; kaçılırsa yeniden belirir). 1) hava savunma tareti kur. 2) 6 sn sonra gerçek akıncılar gelir, taret düşürür → görev biter.
- **Kalıcı yerliler (`pops`, `focusPlanet`):** her gezegenin yerlileri (Garibanlar, Ağalar, öteki yerliler) gezegene sabit yönlerde (`ldir`, gezegenle döner) kamplarının (`campOf`: kulübe ya da kimlikten türetilen yer) çevresinde yaşar. İnmek, kalkmak ya da gemiyle geçmek konumlarını değiştirmez; yeniden doğmazlar. Yalnız odak gezegen (yerdeysen o gezegen, gemideysen 600 birim içindeki en yakın inilebilir gezegen) canlandırılır ve çizilir; ötekiler oldukları yerde bekler. Boştayken dolaşırlar; seni görünce: yerde koşup saldırırlar (Ağa uzak durup taş atar), gemideyken (260 birim alçakta) altına koşarlar, Ağa elinden gemiye taş atar (`throwShipStone`, 3 hasar). Gemiden bakınca yüksekliğe göre biraz irileşirler (en çok 3 kat), yerde gerçek boy. Gemiden ateşle vurulurlar (`hitNatives`).
- **Kalıcı üs askerleri (`shipGround`, `colonyRoster`):** başka ırkın üssündeki askerler gemiyle yaklaşınca da (600 birim) canlıdır: üssün çevresinde dolaşır; alçaktan (200) geçersen uzak menzilliler gemine ateş eder (bütün üs için 0,7 sn'de en çok bir atış), yakın dövüşçüler altına koşar. İnince aynı yerlerinden devam ederler, kalkınca da yerlerinde kalırlar; uzaklaşınca konumları kaydedilir ve dönünce oradan çıkarlar.
- **Füzeler:** menzil sonunda havada patlar; gezegene çarpan her mermi içinden geçmez (`shotPlanet`); füze/plazma yerde patlar, yer birkaç saniye yanar (`fires`, gezegene sabit alev, kıvılcım, duman) ve 6 birim içindekilere sıçrama hasarı verir (`groundBlast`).
- **Irk kataloğu:** bir ırkla ilk yüz yüze karşılaşmada (taramayla adını öğrenmiş olsan da) diyalogda katalog kutusu; ırkın üssüne ilk inişte tam kart (`raceCatalog`, `raceSeen`, kayıtta `flags.seen`).
- **Savunma kanadı (`strafe`):** düşman üssünde yayayken üssün savunma gemileri (seviye + hava savunması, en çok 3) ve 420 birim içindeki aynı ırk devriyeleri havalanır, tepende döner ve sırayla dalışa geçip tarar (dalışın dibinde üç salvo). Gemine binince kalanlar uzayda seni kovalayan bir filo olur (`strafeToFleet`); kalkan gemiler 120 sn sonra yenilenir (`wingLeft`). Sessizken gelmezler.
- **Herkes kendi evinden başlar:** başka ırkların hareketsiz "köyleri" kaldırıldı: ev gezegeni dışındaki ırk köyleri hep Garibanlarındır (Tombiş ve buz yerlileri aynen). Bir ırk başka gezegende ancak gerçekten koloni kurarak bulunur: karanlık ormana dek yalnız kendi sisteminde, delikler açılınca solucan deliklerinden işgal ederek.
- **Modeller:** insan gemisinin gövdesi ters duruyordu (burun açık boru gibiydi) → ince uç öne. Astronotun alnındaki altın vizör şeridi kaldırıldı. Paytak yürüyen türlerin (Deniz, Kızıl) bacakları içe dönüp çapraz duruyordu → hafif dışa açık; Garibanlar aynen. Seçim ekranında gemi görünümü 1,1 kat.
- Test: `scripts/e2e-v24.mjs`.
- **v20.2:** gemiden ateşte vuruş parlaması artık söner (eskiden yalnız yerdeyken sönüyordu; vurulan yerli bembeyaz kalıyordu); seri silahlar (lazer, saçma) yerdeki yerli ve askerlere hafif nişan yardımı alır (`groundAssist`). Gemi alçakta (10) ve yanlarındaysa yerliler ve yakın dövüşçü askerler zıplayıp gemiye vurur; yerde havadaysan yerli zıplayarak vurur.
- **Irklar arası çatışma (`fleetDuel`):** iki ırkın filosu 260 birim içinde karşılaşırsa (ittifak yoksa) birbirinin çevresinde dönüp ateşleşir; isabet alan gemi kaybeder, filo biterse düşer. Bir ırkın baskını bulunduğun sistemdeyse (2.200 birim içinde) saldıran ve savunan filolar hedef gezegenin yakınında belirir (`visibleRaid`).
- **Katalog görüntüsü (`raceShot`):** ırkın karakteri ve gemisi (Garibanlarda Ağa ve iki Gariban) ana çizicide bir kez çizilip 2B tuvale kopyalanır; ikinci WebGL bağlamı açılmaz (bazı makinelerde açılmıyordu). Karşılaşma kataloğunda ve hikâye/katalog kartında görünür.
- **v20.3 · Avlu:** küçük ikinci kara delik kaldırıldı; Avlu'da yalnız dev delik var.
- **Görünür çıkarma (`groundWar`):** bir ırk bulunduğun (odak) gezegendeki başka bir ırkın üssüne saldırırsa sonuç hemen hesaplanmaz: indirme gemisi 3 sn'de iner, 4–8 istilacı (koşucu, tükürük, kaba) çıkar ve savunmacılarla çatışır (gemideysen de, yerdeysen de). Savunmacılar ve çekirdek düşerse üs el değiştirir (yeni sahibin askerleri çıkar), istilacılar ölürse çıkarma püskürtülür. Uzaklaşırsan ya da 150 sn geçerse sonuç güç oranıyla hesaplanır.
- **Üs düzeni gemiden de:** başka ırkın üssünde işçiler yataklara gidip kazar ve yükü üsse taşır (`workerTick`), kahramanlar/muhafızlar çekirdeğin 8 birim çevresinde nöbet tutar, askerler 22 birime kadar dolaşır.
- **Irk ekonomisi (`botStock`):** her ırk kolonilerinden kaynak biriktirir (seviye, nüfus, işçilerin taşıdığı yük; güçlü ırk daha hızlı); karakol 30, üs büyütme 22 × seviye, başka sisteme geçiş 55 ister. Kayıtta `stock`.
- **Her ilk karşılaşmada katalog (`meetRace`, `catalogQueue`):** savaşla başlayan karşılaşma, gemiden üslerini görmek, filolarını çatışırken görmek, çıkarma ya da gezegenlerine iniş; kart görüntüsüyle açılır, sıradaki kartlar birer birer gelir (konuşma diyaloğunda katalog diyalogun içindedir).
- Test: `scripts/e2e-v25.mjs`.
- **Filolar gerçek gemileriyle (`fleetLook`):** ırkı belli filo uzaktan da o ırkın gemileriyle görünür (sayısı kadar, en çok 4 gövde; eski kırmızı simge yalnız Gariban hurdalarında).
- **Yanına gelen filo saldırır:** düşman ırkın devriyesi gemine 110 birim yaklaşınca avlanmaya geçer; başka ırkla çatışan filo sen 150 birim içindeysen önce seninle uğraşır.
- **Sistem haritası:** uzaklık yıldızdan karekökle açılır, çok yakın gövdeler (ay–gezegen) çizimde birbirinden itilir, etiketler çakışma denetimiyle yerleşir; tuval 1040 × 640, yazı 21 px.
- **Ses:** yüklenmemiş bir ses istenirse (ör. Ağa'nın ilk yarı can çığlığı) yüklenince çalınır; Ağa sesleri kayıttan devamda da önyüklenir.
- **Uzayda düşman ateşi:** düşman gemisi çevrende dönerken burnu hareket yönüne bakıyordu ve ateş açısı (25°) hiç tutmuyordu; artık atış sırası gelince (soğuma < 0,55 sn) burnunu sana çevirir, açı 37°.
- **Karakter canı (`hp`, `hpMax` 100) gemi gövdesinden ayrı:** yaya hasarı (`footHurt`) yalnız canı düşürür; HUD yerde "Can" gösterir, kalkan çubuğu gizlenir. Can kendiliğinden en çok %60'a dolar (1,5/sn, hasardan sonra), kendi üssünün çekirdeğine yakınken (erişim × 2,4) 14/sn ile tam dolar; ev gezegenine inişte tam. Can biterse (`knockedOut`): kendi üssündeysen her inişte bir kez (`baseRescue`) halkın seni çekirdeğe taşır (can %35); başka yerde ya da ikinci kez ölürsün (oyun biter). Bayılıp kalkma ve gemiye ışınlanma kaldırıldı (v24).
- **Gemi onarımı:** Tersane (U) ekranında "Gemiyi onar" (R): eksik gövde × 0,6 enerji + eksik/30 maden; gemi kendi üssünde park ederken 2/sn kendiliğinden onarılır.
- **Düşüşte motor sesi:** kara deliğe düşüş (spagettileşme ve büyük final) başlayınca itiş sesi susar.
- **Final montajında gerçek gezegenler (`vignettePlanet`):** her sahnede olayın geçtiği gezegen (yoksa o sistemin en büyük inilebilir gezegeni) oyundaki yüzey malzemesi, atmosferi, bulutu ve halkasıyla çizilir; güneş yönü sahnenin ışığıyla eşlenir; yer sahnesinde atmosfer, bulut ve halka gizlenir.
- **Sessiz Avlu sesi (`avluSound`, `AudioBus.setLoop`):** Avlu'ya girince `sfx/avlu-tema.mp3` (telifsiz, Interstellar havasında; 99,8 sn, +9 dB, uçlarda geçiş) döngüde çalar, sistemin üretilen müziği susar. `sfx/karadelik.mp3` (NASA'nın kara delik sesi; 31,2 sn döngü) çok kısık (0,06) başlar; eşiklerin uzaklığından (≈3,3 ufuk boyu) ufkun 1,3 katına gelinceye dek yumuşak eğriyle yükselir ve müziği %85'e kadar bastırır; uzaklaşınca yavaşça (≈1 sn ölçekli) iner. Olay ufkuna girince (düşüş) kara delik sesi 0,25 sn'de susar, tema kalır. Müzik ayarı kapalıysa tema da susar.

### Aşama 24 (v22)
- **Peşindeki filo yere kadar izler (`followDown`, `Party`):** seni kovalayan düşman ırk filosu (çatışmadaysan ya da 520 birim içinde avlanıyorsa) sen inince bölünür: gemilerin yarısı (yukarı yuvarlanır; 1 → 1, 2 → 1, 3 → 2) yanına iner (3 sn), içindeki mürettebatın TAMAMI çıkar (gemi başına 3, dev gemi 6; filonun bilinen mürettebatı varsa o) ve koşucu/tükürük/kaba olarak sana koşar (yakındaysan yumruk). Kalan gemiler tepende dönüp dalışla tarar (`strafe.pursuit`). Kalkınca (`partiesBoard`) sağ kalanlar gemilerine biner, gemi 1,2 sn bekleyip yükselir ve uzayda seni avlayan bir filoya dönüşür (`Fleet.crew` = sağ kalan sayısı); havadaki gemiler de filoya döner. Ölen ölür, kimse yok olmaz: yerdeki yaralı düşmüş mürettebat da kalkışta yerine geri kaydedilir. Hepsi ölürse inen gemi boş kalır.
- **Irklar arası çıkarmada** indirme gemisi çatışma bitene dek yerde bekler, sonra kalkıp gider (`lifts`).
- **Büyük final geçilemez:** Enter/Boşluk/dokunuş sahneyi atlamaz ("geç" ipucu gizli; testte `finSkip`). Sahneler giderek kısalır (6,6 sn → 3,6 sn) ve yıllar sahne içinde de hızlanarak akar (y0·(y1/y0)^(u²)); sağ üstte saat dönerken hikâye sürer. Oyuncunun ırkının sonu yine montajda. Düşüş başlarken açık kartlar kapanır, düşüş boyunca yeni kart açılmaz.
- **Final sahnelerinde gerçek yapılar:** yer sahnesinde savunanın oyundaki ırk anıtı, iki kara iki hava tareti, evleri; gezegenin renginde kaya ve bitkiler. Üs el değişince taretler patlar, anıtın yerine saldıranın anıtı yükselir. Uzay sahnesinde gezegenin oyundaki dağ/kristal/ağaçları ve yüzeyde savunanın anıtı, taretleri, evleri.
- **Sistem haritası geniş:** her gövde gerçek yönünde kalır ama uzaklığı sırasına göre eşit halkalara dağılır (silik yörünge halkaları), en az 70 piksel ara.
- Test: `scripts/e2e-v26.mjs`.
- **Barışı bozmak (`breakPeace`):** barıştaki ırkın üssüne, taretine, askerine ateş edersen ya da ekibin saldırırsa "barışı bozdun, savaştasınız" uyarısı gelir (ilişki −70). Barıştaki ırkla ekip kendiliğinden kapışmaz.
- **Savaş haberleri yalnız tanıdıkların için (`knownRace`, `warDeclared`):** "X, Y halkına savaş açtı (sistem · gezegen)" ve iki ırkla ilişkin; tanımadığın ırkların çatışma/ittifak/ihanet haberi gelmez.
- **Gemiden ateş:** yerlilere/üsse isabet, mermi yaşı denetiminden önce bakılır (lazer ve saçma artık Ağa'yı ve Garibanları gemiden de vurur); vuruş parlaması gemiden %45 güçte.
- **Karşılaşma diyaloğunda** her seferinde ırkın görüntüsü.


### Aşama 25 (v23): ırklar arası gerçek savaş
Önceki sürümde uzaktaki ırk savaşları zarla çözülüyordu, askerler sayılmıyordu, filolar delikten geçmiyordu. Artık hepsi tek kuralla gerçek:
- **Asker ve gemi gerçek:** bot üssünün `pop` değeri askeri, `ships` (yoksa `shipsOf(c)` = seviye+1) hangarı. `botMove`: karakol seferi, üs büyütme, tersane (`BOT_COST.ship` 18), asker yetiştirme, başka sisteme sefer (en zayıf hedef `defenseOf`; askeri yetmezse saldırmaz). Sınırın üstündeki nüfus silinmez (yalnız büyüme `capOf`'ta durur).
- **Sefer (`Sortie`)**: `launchSortie` kaynak üsten asker+gemi düşer; `sortieTick` hedefe yol alır (`SORTIE_SPEED` 34), başka sistemse `nextGate` ile eşiğe gider ve geçer (`sortieHop`). Bulunduğun sistemde gerçek filo olarak görünür (`sortieFleet`, filo `sortie` alanı; `duelNow` iken sürücü itmez). Seninle çatışmaya girerse ya da peşinden inerse kayıt kalkar (`releaseSortie`), mürettebat sayısı filoya geçer.
- **Varış (`sortieArrive`)**: kendi üssü → garnizona katılır (`joinGarrison`); boş gezegen → Garibanlarla kara çatışması (`Brawl` kind `natives`), kazanırsa sağ kalanlarla karakol (`foundFrom`); başka ırkın üssü → görünürse `startGroundWar` (indirme gemisi gerçek asker sayısı kadar indirir, aynı anda 16, kalanı yedekten), görünmezse `Brawl` kind `raid`; senin üssün → yanındaysan dalga olarak iner (`raidVisibleWave`, `c.waveN`), değilsen aynı kuralla çatışma (ana üs düşmez, yağmalanır).
- **Tek kayıp kuralı (`brawlStep`)**: her taraf saniyede `asker × ırk gücü × WAR_RATE(0.08)` kayıp verdirir. Garibanlar 0.8, Ağa 3; üs savunması `defenseOf` (asker + taret×2.2). Önce askerler, sonra taretler (2 vuruş), sonra çekirdek düşer. Görünürken (odak gezegen, yerde ya da 600 birim altında) gerçek birimler savaşır (`brawlView`, gemideyken `brawlShipSim`, yerde `updateUnits`); ölüm `killUnit`→`brawlLoss` ile sayıdan düşer. Garibanlar karakol askerlerine (`raider`) saldırır (`raiderNear`).
- **Uzay çatışması + kaçış + kovalama**: görünür `fleetDuel` (isabet olasılığı gemi sayısıyla; batan gemiyle mürettebat ölür), uzakta `clashTick` (aynı oran). Yarısını kaybedip geride kalan kaçar (`startFlee`/`fleetFlee`: en yakın kendi üssü ya da boş gezegen); kendi üssüne kaçarsa katılır ve kovalayan o üsse baskın yapar. Boş gezegene inerse `Brawl` kind `chase`; kovalayan varınca `joinChase`: gemilerin yarısı (yukarı yuvarlanır) iner, kalanı havada döner ve tarar (`air`, `airCrew`). Kazanan biner (`lifts`) ve asıl hedefine devam eder (`goT/goU`).
- **Senin üssüne baskın (`raidTick`)**: kaynak üsten gerçek askerle sefer; uyarıdaki süre varış süresi (`sortieEta`). Dalgalar da (`startWave`) saldıran ırkın üslerinden asker çeker (`drawTroops`); askeri olmayan ırk dalga gönderemez (eğitim dalgası hariç).
- **Filolar yoktan var olmaz**: ırk filoları bir üsten finanse edilir (`fundFleet`, `homeCol`); sistemden ayrılırken ırk filoları sefere dönüşüp eve döner (`clearFleets(true)`).
- **Kayıt**: `war` alanı (`warSnapshot`/`warRestore`). Final montajında seferler anında aynı kuralla çözülür.
- **Harita**: sistem haritasında canlı, akan rota çizgisi (oklu, uzaklıklı; başka sistemse oraya giden eşiğe), yoldaki filolar ırk renginde (sayı + görev, hedef çizgisi), çatışmalar ⚔; galaksi haritasında sistem başına yoldaki filo ve çatışma sayısı.
- Test: `scripts/e2e-v27.mjs`.

### Aşama 26 (v24): Tombişler — onuncu ırk
- **Oynanabilir ırk `tombis`** (Tombişler): Altınların koca kafalı, bebek yüzlü kuzenleri. Yurtları Soluk Derin (`homeSystem('tombis') = 'soluk'`): sistemin en büyük Tombiş köyü `home` (ana üs), öteki köy kuzen yerlileri (`VILLAGE_ORIGIN.cherub = 'tombis'`).
- Görünüm (`creatures.ts` `cherub`): kafa gövdenin iki katı (r 0.54), iri gözler, al yanaklar, emzik, kulak memeleri, püsküllü külah, kanatçıklar. Yancı (`minionParts` `cherub`): tombul göbek, büyük kafa (0.44), emzik, önlük yıldızı, kanatçık. Altınların yancıları değişmedi.
- Gemi "Beşik" (`ships.ts` `cradleShip`): basık yumurta gövde, altın kurdele ve fiyonk, pembe tampon, büyük cam kubbe, kanatçıklar, arkada dönen yıldızlı dönence; diğerlerinden küçük (0.86).
- Anıt (`planets.ts` `buildLandmark` `tombis`): beşik saray, kurdele, pembe kubbe, fiyonklar ve dönen yıldızlı dönence. Pilot, portre, kol (`ARM_STYLE`), ses (`RACE_TIMBRE` chirp, `attackFx('cherub')` kıkırdayan ninni).
- Yetenek **Ninni** (`lullaby`): çevredeki düşmanlar 4 sn uyuklar, 8 hasar; can %15, ekip %20 iyileşir; pembe dalgalar ve "Z z z" (`floatText`). Gemi yeteneği: sersemletme.
- Güç: `WAR.tombis.tier = 'gelişmiş'` (Altınlar kadim), silah kademesi 3. Diplomasi: Mama Pıtırcık. Altınlarla müttefik başlar (`botPacts`); oyuncu ikisinden biriyse öteki +40 ilişkiyle başlar. Bozuşabilirler; finalde "kuzenler bozuştu" sahnesi hep yer alır (oyuncu ikisi değilse).
- Gerçek savaş sistemine tam katılır. Bir ırk kendi soyunun yerli köyüne sefer yaparsa savaşmaz: köy katılır (`sortieArrive`, `nativeLook(def).id === originLook(by).id`).
- Test: `scripts/e2e-v28.mjs`.


### Aşama 27 (v24): oyuncu geri bildirimi — ölüm, üs düşüşü, akıllı savunma, ittifaklar
- **Ölüm:** yerde can bitince oyun biter; tek istisna kendi üssünde inişte bir kez kurtarılma (`baseRescue`).
- **Üs düşüşü:** savunmacılar + taretler düşünce (`surrender`) ya da çekirdek yıkılınca üs patlar (ganimet), gezegen boşalır; ekibin yerde kalır; üssü B ile sen kurarsın (otomatik ele geçirme kaldırıldı). Yıkılan üssün eski sahibi onu `lostBy`'a yazar ve sonra kurulan üsse geri almaya gelir.
- **Çekirdek vuruşu:** anıtın herhangi bir çarpışma bloğuna dokunuyorsan yumruk çekirdeğe gider (geniş anıtlarda da); vuruş kuşatmayı başlatır. Üs satırında çekirdek yüzdesi (`base-line`).
- **Gemi ateşi:** dost mermi havuzu 96 (sen + eşlik + taretler); doluysa en eski mermi yeniden kullanılır (tık boşa gitmez).
- **Eğitim gemileri:** eğitimden sonra ev sisteminde yeniden doğmaz, kalanlar çekip gider (`keepHomePatrols`).
- **Hava tareti:** tependeki tarayıcı gemileri de vurur (`updateOwnAA` → `strafe.ships`); düşen geminin mürettebatı yere düşer.
- **Akıllı savunma (`callDefense`):** saldırı başlayınca (kuşatma, yörüngeden çekirdek atışı, ırk çıkarması/baskını) üs yardım çağırır. Ana üs (`isHomeBase`): komşu sistemlerdeki bütün üslerden askerlerin %75'i. Uzak koloni: yalnız yakın üslerden, tehdit − savunma kadar, en çok %40. Müttefikler aynı sistemdeyse %25 yollar. Yardım (`relief`) sen oradayken gelirse yanına iner (yarısı yere, kalanı havadan); değilse garnizona katılır ve kuşatmayı kırar. Yurdu tehlikedeyken ırk dışarı sefer açmaz; önce son 10 dakikada kaybettiğini geri almaya çalışır.
- **Garibanlar:** gezegenlerine inen herkese (karakol askeri, peşinden inen mürettebat, düşen yaralı, ekibin) saldırır; o yabancılar da yakındaki Garibanlara karşılık verir; kendi soylarına dokunmazlar.
- **İttifaklar:** müttefik ırkların askerleri yerde birbirine girmez (`updateUnits`, `groundFoe`); filoları çatışmaz; birbirinin üssüne baskın yapmaz. Diplomasi kartında her ırkın müttefikleri (🤝) ve savaştıkları (⚔, `botWars`/`atWarBots`). Yeni ittifak ortak düşman ve komşuluğa göre seçilir; ihanet en dengesiz ittifakta olur (güçlü taraf vurur); Altın–Tombiş daha sadık.
- **Tombiş animasyonu:** yürürken koca kafa iki yana sallanır, kollar öne açık, kanatçıklar çırpar; saldırıda kafayla tos + şaplak + zıplama (`attackPose` `cherub`).
- Test: `scripts/e2e-v29.mjs`.
- **Tek rakiple başlangıç (`seedRival`):** oyun başında yalnız yurdu sana en yakın ırk (kapı komşusu; Dünya için Eski Marslılar) düşman (-40). Öteki ırklar barışta (+12) başlar; sen ya da onlar bozana dek saldırmazlar. Rakip senin sisteminde, ana gezegenine en uzak gezegende küçük bir eğitim karakolu (`tutorialPost`: sv 1, 4 asker, 1 kara + 1 hava taret) tutar. Hava savunma ve işgal eğitimi bu karakolla yapılır: yardım çağırmaz, büyümez, sefer/filo/dalga kaynağı olmaz. Eğitimdeki akıncılar ve hedefler de yalnız rakipten gelir.

### Aşama 28 (v25): eşzamanlı dünya
- **Her ırkın kendi saati ve karakteri** (`races.ts` `CHARACTER`: saldırgan / yayılmacı / savunmacı / tüccar, tempo 20–26 sn). `botClocks` her ırkı kendi temposunda yürütür; gelir o süreye göre (`botIncome(f, tempo/40)`). Eski toplu `botEvent` yalnız final montajı ve test için (her ırk birer hamle + diplomasi).
- **Ağırlıklı hamle (`botMove`)**: asker yetiştir, taret kur (`botTurret`: eksik türe göre kara/hava, görünürse hemen belirir), üs büyüt, gemi yap, ticaret (tüccar zenginleşir), yurtta karakol, başka sisteme karakol, baskın (saldırgan az üstünlükle saldırır, savunmacı/tüccar açık üstünlük ister), kaybettiğini geri al. Ağırlıklar karaktere göre. Yurdu tehlikedeyse dışarı sefer yok.
- **Baştan yayılma ve diplomasi**: karanlık orman / eğitim kapısı beklenmez; yalnız oyuncunun yurduna ilk 6 dk (`HOME_GRACE`) girilmez. Irklar arası diplomasi 45–75 sn'de bir, baştan.
- **Yok olma** (`checkExtinct`): üssü ve yolda seferi kalmayan ırk yok olur (ittifakları düşer, haber gelir, katalogda ☠).
- **Irk geçmişi** (`raceHistory`, `raceLog`): karakol, üs büyütme, üs kazanma/kaybetme (yurt kaybı vurgulu), Garibanlara yenilgi, savaş ilanı, ittifak, ihanet, yok olma. Katalogda (karakter, üs sayısı, müttefikler, savaştıkları, son olaylar) ve diplomasi kartında (son 2 olay + Katalog düğmesi). Kayda girer.
- Test: `scripts/e2e-v30.mjs`.

### Aşama 29 (v26): oyuncu geri bildirimi — yerliler, görev sırası, biniş, ilk işgal
- **Yerliler tetikte kalır** (`Local.alertT`): gemiyi kovalayan oba (gemi alçakta, kampın 170 birim içinde) 30 sn tetikte kalır; bu sürede uzağa (260 birime kadar) inersen kampa dönmezler, indiğin yere gelmeyi sürdürürler. Görülen yer = indiğinde geldikleri yer.
- **Görev sırası**: `upgrade → aa → capture` (kendi sistemindeki rakip karakolu: hava tareti, sonra karakolu düşür) `→ gate → meet → border → avlu`. Eğitim gemileri `aa` adımında çekilir. Hedef seçimi: önce eğitim/sınır karakolu, sonra düşman ırkın küçük kolonileri; ana üsler ve barıştaki ırklar en sona.
- **Sınır karakolu** (`Colony.borderPost`, `seedRival`): rakibin yurt sisteminde ana üsten en uzak gezegende küçük karakol (sv 1, nüfus 4, kara + hava tareti; `tutorialPost` gibi zayıf kalır). `border` görevi onu hedefler: solucan deliğinden sonraki ilk işgal ana üs değil.
- **Biniş paneli**: liste kendi içinde kayar, başlık küçüldü; Bin ve kalk / Herkes kalsın düğmeleri kalabalık ekipte de ekranda.
- **Üs tavanı ve kayıp yok**: kendi üssünden kalkarken üste kalacak kişi üs tavanını aşıyorsa uyarı çıkar; Bin ve kalk / Herkes kalsın dersen fazlası seninle zorunlu biner. Gemiye de sığmayan kimse silinmez: üssün yanında kampta bekler (`stranded`), inince katılır. `updateSettlers` kendi üssünde tavan üstünü artık silmez (kışlada bekler).
- **Eşlik gemileri üsse dalar** (`baseFocus`, `escortBaseSpot`): gemiyle bir üssün taretine/çekirdeğine vurunca (ya da Saldır emrinde yakındaki düşman üssü) eşlik gemileri önce hava, sonra kara taretlerine, en son çekirdeğe ateş eder.
- Test: `scripts/e2e-v31.mjs` (v12, v21, v24, v27 testleri tek rakipli başlangıca göre güncellendi).
- **Savaş seferi** (`warCampaign`, `botPower`): her ırk hamlesinde savaşta olduğu ırklar arasından en çok üstün olduğunu seçer (güç = üslerdeki asker + gemi + taret + yoldaki sefer, ırk kademesiyle çarpılır). Üstünlük eşiği karaktere göre (saldırgan 1,15 · yayılmacı 1,3 · tüccar 1,5 · savunmacı 1,7; kadim ırklar ×0,85). Hedef önce en zayıf yan koloni; düşman çok zayıfsa (eşiğin 2 katı, kadimde 1,5) ya da yan kolonisi kalmadıysa ana üs. Gerekli askeri hesaplayıp yollar, ağırlığı yüksek; amaç o ırkın bütün kolonilerini bitirmek (yok oluş). Irk geçmişine "yok etme seferi" yazılır. Eğitim/sınır karakolları sefer ve baskın hedefi olmaz (eğitim bozulmasın).
- **Irk doktrinleri** (`warCampaign`): saldırgan ırk ezici üstünse *baş keser* (önce yurt, sonra yan üsler); yayılmacı ve tüccar önce yakındaki yan kolonileri alır, yurt en sona; savunmacı ancak toprağı alınmışsa ya da ezici üstünse sefere çıkar ve önce kaybettiğini geri alır. **Algı yanılgısı**: saldırgan (×0,75) ve kadim ırklar düşmanı olduğundan zayıf görür, asker ayırırken buna göre davranır; gerçek sonuç çatışmada belli olur, püskürtülebilirler (geçmişe "saldırdı, püskürtüldü" yazılır). Tüccar hesaplıdır (×1).
- **Altınlar** (kepler452) artık saldırgan ve hızlı (tempo 18): savaştıkları ırkın yan kolonilerinden ana üssüne kadar her şeyini alır.
- Test: `scripts/e2e-v32.mjs`.
- **Ekibi yerde bırak, gemiden destek ver** (`Unit.assault`): düşman üssünün gezegeninde gemiye binerken binmeyen ekip üyeleri yerde kalır ve saldırıyı sürdürür (gemideyken `updateShipGround` içinde savunmacılarla çatışır, çekirdeğe yürür). Sen gemiden taretleri vurursun. Savunmacılar ve taretler düşerse ya da çekirdek yıkılırsa üs çöker (`surrender`). Uzaklaşırsan (600+) ya da üs düşerse ekip kaybolmaz: gezegende bekler (`stranded`), inince yeniden ekibin olur. Yanlarına inersen doğrudan ekibine döner.
- **Hava kanadı kara birliklerini de tarar**: savunma gemileri her dalışta seni ya da yakınındaki ekip üyelerinden birini hedefler (ekip hasar alır).

### Aşama 30 (v27): yerdeki ekip her yerde gerçek zamanlı, Takip emri, yerliler inişte gelir
- **Yerdeki ekip kalıcı ve görünür**: gezegende bıraktığın ekip (boş gezegen, kendi üssün dışı, düşman üssü, üs çöktükten sonra) artık gemiye binince kaybolmaz. Gemiyle o gezegenin 600 birim yakınındayken olduğu yerlerde canlı birim olarak durur (`updateOwnGround`, `unstrandHere`); düşman üssündeyse saldırıyı sürdürür. Uzaklaşınca her biri kendi konumuyla kaydedilir (`strandUnits`, kişi başı `stranded` kaydı), dönünce aynı yerlerinde yeniden görünür. İnince olduğu yerlerden sana katılır. Üs gemideyken çökerse ekip gezegende görünmeye devam eder (`shipGround` korunur).
- **Takip emri saldırıyı bırakır** (`setEscortOrder`): eşlik gemileri eski hedefi bırakır, yanına döner, yalnız sana 90 birimden yaklaşanı formasyondan vurur; üs hedefi (`baseFocus`) temizlenir. Saldır emrinde vurduğun üsse dalarlar, ama 300 birimden uzaktaki eski üsse kendiliğinden gitmezler. Çok uzakta kalan eşlik gemisi hedefin yanına ışınlanmaz, senin yanından başlar.
- **Yerliler inişini duyar**: iniş anında oba 90 sn tetikte; gezegenin neresinde olursa olsun sana gelir (uzaktan koşarak: Gariban 11, Ağa 9 birim/sn). Satürn gibi büyük gezegenlerde "N yerli var" deyip görünmeme sorunu biter.
- Test: `scripts/e2e-v33.mjs` (Satürn: yerliler gelir; ekip gemiden görünür, uzaklaşıp dönünce aynı yerde, inince katılır; Takip/Saldır).
- **Kendi taretlerin gemideyken de korur** (v27b, `updateOwnAA`): kara taretleri de, sen gemideyken üssün üstünde alçaktan (yüzeyden 120 birime kadar) geçen düşman gemilerine 150 birimden ateş eder (hava taretinden yavaş ve hafif). Böylece peşindeki gemileri yalnız kara taretli üssüne çekip vurdurabilirsin. Test: `scripts/e2e-v34.mjs`.

### Aşama 31 (v28): Jüpiter'in Altın Anahtarları ve savaş anıtı; yerdeki ekip yerlilerle savaşır
- **Yerdeki ekip gemideyken de savaşır** (`updateOwnGround`): bıraktığın ekip 45 birim içindeki yerlilere (Gariban, Ağa, Altın Anahtar) yürür ve vurur; yerliler de onlara saldırır (`raiderNear` artık `assault` birimlerini de görür).
- **Altın Anahtarlar** (yalnız Jüpiter, `species.KEY_LOOK`, `KEY_BOSS_LOOK`, `creatures.goldKey/goldKeyBoss`): yüzlü altın anahtarlar (yüz dokusu `public/tex/jupiter/key-face.png`, oyuncunun eklediği görselden). Küçükleri zıplayarak saldırır; reisleri **Büyük Anahtar** (taçlı, iri, süzülür; Ağa gibi uzaktan taş atar). Reis düşünce kalanlar zayıflar. Yaklaşınca ve inince saldırırlar.
- **Jüpiter savaş anıtı** (`buildMonument`): Altın Anahtar kampının 18 birim yanında, yüzü kampa dönük. Basamaklı taş kaide, altın çerçeveli iki portre (`public/tex/jupiter/anit-1.jpg`, `anit-2.jpg`, oyuncunun eklediği fotoğraflar; iki yüzden görünür), ortada altın anahtar heykeli. Boyu ~5 birim, eni ~10 birim: insanın 2–3 katı.
- Test: `scripts/e2e-v35.mjs`.
- **Taretler it dalaşındaki gemileri de vurur** (v28, `updateOwnAA`): peşindeki filo seni yakalayıp it dalaşına girince gemiler `enemies` olur; kendi üssünün taretleri (hava 16, kara 9 hasar) bunları da menzilde vurur. Kalan sorun buydu: yaklaşınca filo dalaşa döndüğü için taretler önceden yalnız `fleets` listesine bakıyordu.

### Aşama 32 (v29): Jüpiter sesleri ve anıt kaseti
- **Altın Anahtar sesleri** (yalnız Jüpiter; öbür gezegenlerin Garibanları ve Ağaları eski seslerinde): küçük anahtarlar saldırırken `sfx/anahtar-keys.mp3` ("keys keys"), Büyük Anahtar taş atarken ve can yarıya inince `sfx/anahtar-bagirma.mp3` (bağırma). Kaynak: oyuncunun eklediği Oalgo.mp3 (0,02–1,18 sn ve 1,80–4,75 sn).
- **Anıt büyütüldü** (×1,6; kamptan 24 birim): boyu ~8, eni ~17 birim.
- **Anıt kaseti**: Jüpiter'de yayayken anıtın 16 birim yanında `E — kaseti oynat (anıt kaydı)` ve ekranda "▶ Kaseti oynat" düğmesi (dokunmatikte de). `sfx/anit-kayit.mp3` bir kez, hız oynamadan çalar (`audio.playClip`); çalarken yeniden başlamaz, bitince tekrar oynatılabilir. Gemideyken çıkmaz. Anıtın yanında E kaseti oynatır; gemiye parça takmak için U.
- Test: `scripts/e2e-v36.mjs`.

### Aşama 33 (v30): İttifak sistemi ve süpersonik atılım
Kurallar `src/alliance.ts` (saf: `judgeCall`, `judgeLoan`, `judgeHonor`, `compensation`), durum ve akış `game.ts` (`İttifak` bölümü, `allianceTick` her karede `updateWar` içinden).
- **İlişki ağı**: senin her ırkla ilişkin `rel` (−100…100); ırklar arası `botRel` (yoksa ittifakta 65, savaşta −55, değilse 5). `shiftRel` düşen ittifakı bozar (ırklar arası 15'in altı, seninle `bump` 55'in altı) ve gerekçeyi ırk geçmişine yazar. `relBetween`, `alliedWith`, `atWarWith`, `declareWarOn` sen dahil her ikili için.
- **Dost üs**: barış/ticaret/ittifaktaki ırkın üssüne inince gemin onarılır, kalkan ve canın dolar, ekibin toparlanır (`allyRest`, gezegen başına 90 sn). Orada üs kuramazsın. Dost üssün taretleri sana ve dost birliklere ateş etmez (gemi ve yaya; `updateOutpostGuns`, `updateTurrets`); senin taretlerin de dost ırkları vurmaz. Irkların yaralı dönen filoları aynı sistemdeki müttefik üssüne inip onarılır (`kind: 'rest'`, 20 sn, gemiler sefer başı sayısına döner) ve yollarına devam eder.
- **Savaşa çağrı** (`callAllies`, `WarCall`): savaş açılan taraf müttefiklerini çağırır (ırklar kendiliğinden; sen düşman kartındaki "Müttefiklerimi çağır" ile). Çağrılan ırk 1–40 sn düşünür (bazen hemen): ilişki, güç dengesi (kendi + çağıran / düşman), boş asker, karakter, ortak düşman; düşmanla da müttefikse reddeder. Kabul → ortak savaş (+8 ilişki). Ret → −12…−24 ilişki; ittifak bozulabilir. Seni çağırırlarsa Diplomasi ekranında 75 sn'de Katıl/Reddet; yanıtsız = ret.
- **Asker ödünç** (`requestLoan`, `Contract`): müttefikinden 5–20 asker iste; şart "N fetihte bir gezegen onların" (2–5). Lender karar verir: asker azsa ret ya da "en çok X asker" önerisi, zayıfa ve kaybedilecek savaşa vermez, açgözlü/az güvenen daha sık pay ister (karşı teklif). Kabulde askerler **gerçek seferle** (`kind: 'loan'`) lender'ın üssünden borrower'ın cepheye en yakın üssüne yol alır; yolda düşerse anlaşma düşer. Varınca garnizona katılır, 15 dk süre başlar.
  - Fetihler (`noteConquest`: üs ele geçirme ya da yıkma) N'ye ulaşınca pay istenir: sen bir gezegeni verirsin (üssün varsa olduğu gibi devredilir, `transferColony`; boşsa lender oraya karakol kurmaya gelir) ya da reddedersin (−35 ilişki, gerekirse savaş). Bot borrower `judgeHonor` ile karar verir (güçlenen açgözlü sözünden dönebilir).
  - Süre dolar ve fetih eksikse tazminat istenir (asker başına 6 enerji + her 3'e 1 maden): öde ya da reddet (−22 ilişki).
  - Irklar seferi için askeri yetmezse müttefikinden (sen de olabilirsin) kendiliğinden ister (`botAskTroops`, 4 dk'da bir). Sana gelen istekte asker verirsen kendi üssünden yola çıkar.
- **İttifaktan ayrıl** (kart düğmesi): ittifak biter, −12 ilişki ve güven; süren anlaşman varsa bozulmuş sayılır.
- **Diplomasi ekranı**: en üstte "Senden yanıt bekleyenler" (çağrı, asker isteği, karşı teklif, pay, tazminat; düğmelerle), "Anlaşmaların" ve "Galakside" (ittifaklar ve savaşlar puanlarıyla, ırklar arası anlaşmalar, son olaylar). Irk kartında ortak düşmanlarınız, ilişkileri, anlaşmaları; müttefikse Asker iste (asker ve şart seçimi) ve İttifaktan ayrıl; savaştaysanız Müttefiklerimi çağır. Bekleyen yanıt varken Diplomasi düğmesi parlar. Katalogda da ilişkiler ve anlaşmalar görünür; kaydedilir (`warSnapshot.ally`).
- **Süpersonik atılım** (B, çatışma dışında; çatışmada B yine kaçınma taklası): 4,5 sn hız sınırı %10 artar, gemi o hıza fırlar; buhar konisi halkaları, genişleyen şok halkası, hız çizgileri, görüş açısı genişler, sarsıntı ve patlama sesi. 10 sn soğuma.
- Test: `scripts/e2e-v37.mjs` (12 senaryo: dost üs onarımı ve taretler; ırklar arası çağrı kabul/ret ve ittifak bozulması; seni çağırırlar kabul/ret; sen çağırırsın; ödünç kabul, karşı teklif, yolculuk, varış, fetih payı verildi; ret (az asker); süre doldu → tazminat ödendi; ırklar arası ödünç ve pay; yolda düştü; senden asker istenir; ittifaktan ayrılma; bot filosu dost üste onarım; süpersonik ve soğuma).

### Aşama 34 (v31): Tam itki, kaçınma, anıt bölgesi, geliştirici modu, diplomasi rehberi, bozgun, keskin nişan
- **Tam itki (B)**: süpersonik atılımın yerini aldı (uzayda ses duvarı yok): 4,5 sn tam kapasite uçuş, hız sınırı %10 artar; mavi itki halkaları, hız çizgileri, FOV. **20 sn soğuma**; çatışmada da kullanılır (kaçmak için). Dokunmatikte "Tam itki" düğmesi. **R = kaçınma taklası** (`dodge`).
- **Jüpiter anıtı kalıcı**: anıt köy grubundan ayrı (`mg`, gezegen ağına bağlı); üs kurulunca kaybolmaz. Anıtın 60 birim çevresine üs kurulamaz (`nearMonument`, `foundBase`).
- **Geliştirici modu** (`src/devmode.ts`; yalnız `?gelistirici` / `?dev` adresiyle ya da konsolda `hile.ac()`): sol alttaki DEV düğmesi ya da ` tuşu. Sınırsız kaynak, ölümsüz, herkesi tanı, dünyayı ileri sar, ekip/asker bas, ışınlan (sistem + gezegen, uç/in), her ırkla ilişkiyi kur (barış, ticaret, müttefik, savaş), seni savaşa çağırsın, senden asker istesin, ırklar arası ittifak/savaş/ödünç; diplomasi günlüğü. Konsol: `hile.kaynak()`, `hile.olumsuz()`, `hile.ekip(10)`, `hile.us(20)`, `hile.dunya(5)`, `hile.git('gunes','ay')`, `hile.tani()`, `hile.iliski('mars',60)`, `hile.muttefik('mars')`, `hile.savas('gliese')`, `hile.cagir('mars')`, `hile.askerIstesin('mars')`, `hile.irklar()`, `hile.gunluk()`. Normal oyunda hiçbir şey görünmez.
- **Diplomasi günlüğü ve "Nasıl çalışır?"** (`diploJournal`, `dlog`, `DIPLO_HELP`): her diplomatik kararın sonucu ve gerekçesi (haraç ÖDEDİ/REDDETTİ, şans, üs farkı, gurur, ilişki değişimi). Haraç düğmesi şansı gösterir.
- **"Neler yapabilirsin" rehberi** (`stanceGuide`): her ırk kartında şu anki duruma göre yapabileceklerin ve sonraki adım; katalogda bütün basamaklar (▶ şu anki). Savaş: gemiler konuşmadan saldırır, taretler yaklaşınca ateş eder, indiğinde savunmacılar saldırır. Gergin: devriye durdurur, taret ateş eder, onarım yok. Barış: üslerine inip onarım, taretler ateş etmez. Ticaret: + kaynak akışı. Müttefik: + savaşa çağrı, asker ve **kaynak iste** (`askResources`, 2 dk arayla; ilişki/güven/üs sayısı şansı artırır, açgözlülük düşürür; verirse ilişki −2, vermezse −4).
- **Barış bozulunca alarm** (`breakPeace`, bütün ırklar): o gezegendeki bütün savunmacılar seni avlar (`hunter`), kuşatma ve yardım çağrısı; gemideysen üssün hangarından 2–5 önleyici kalkar ve seni avlar.
- **İşçiler yatak bitince yığılmaz**: çekirdeğin 11–24 birim çevresinde devriye gezerler; ırk üssü savunma duruşuna geçer.
- **Bozgun** (`routCheck`, `fleeStep`): uzay savaşında gemilerin ≤ üçte biri kaldıysa ya da son gemi ağır hasarlıysa kalanlar kaçar (ateş etmez, tam gaz uzaklaşır, 330 birimde kurtulur, ganimet yok). Eğitim sürerken, eğitim/görev savaşlarında olmaz.
- **Keskin nişan**: normal modda atış nişangâhın baktığı yere gider (en çok ~2,5° düzeltme); burnu hedefe çeken yumuşak nişan ve kilitte otomatik nişan yalnız **kolay modda**.
- **Füze hızı**: oyuncunun mermileri geminin ileri hızını alır (kendi roketini geçmezsin); düşman güdümlü füzesi (Altınlar dahil) senin hızına göre hızlanır ve döner (tavan ≈ hızın ×1,18), R taklasıyla atlatılabilir.
- Test: `scripts/e2e-v38.mjs` (geliştirici modu, haraç gerekçesi), `scripts/e2e-v39.mjs` (rehber, kaynak iste, işçi devriyesi, barış bozulunca alarm ve önleyiciler, füze hızı, keskin nişan, bozgun).

### Aşama 35 (v32): Kesintisiz gemi savaşı, ırk pilotları, düşman yeteneklerinin kapısı ve dili
- **F'siz karşılaşma**: filolar haritada gerçek gemileriyle görünür; çatışmaya girmek için tuş yok.
  - Savaştaki ırkın filosu seni tanıyınca menzile girer girmez (70 birim) ateş açar; diyalog ya da ayrı giriş yok.
  - Savaşta olmayan (gergin) avcı filo zorla diyalog açmaz: yanına gelip seni durdurmak ister (`hailT`, 16 sn). **I** (dokunmatikte "Konuş") ile karşılaşma diyaloğu açılır; görmezden gelirsen söylenerek çekilir (ilişki −3).
  - Haritadaki bir filoya **ateş edersen** çatışma başlar (`shootFleet`); barıştaysanız barış bozulur (`breakPeace`).
  - **F**: savaşta hedefe kilitlenir; kilitliyken roketler güdümlü (normal modda roket yalnız kilitle güdümlü, kolay modda en yakına döner). Savaş dışında F ipucu verir.
- **Kovalama ve kaçış**: güç dengesi (kalan gövde+kalkan, senin gövde+kalkan+eşlikler) düşmandan yanaysa kaçanı kovalarlar; değilse kovalamazlar. Savaştan 420 birim uzaklaşınca kalanlar **aynı ırkın** filosu olur: kazanıyorlarsa iz sürer (görünürlüğünü V ile düşür), değilse çekilir.
- **Taretlere çekme**: bozguna uğrayan düşman kendi sisteminde taretli üssü varsa oraya kaçar (`fleeHaven`); varınca orada döner, savaşır (seni taretlerin menziline çeker).
- **Irk pilotları** (`addPilotSeat`): düşman ve eşlik gemilerinin üstünde açık cam kubbede o ırkın pilotu (kafa ve omuz) oturur; eşlik gemilerinde birinci şahıs kokpit (kollar) artık görünmez. Irk gemileri savaşta ×1,3 iri.
- **Düşman yeteneği kapısı**: yerdeki düşman kahramanı yalnız seninle gerçekten çatışan üste (savaş ya da alarm) ve sen ya da ekibin menzildeyken yetenek kullanır; barıştaki üsse inince basmaz.
- **Senin gözünden yazı** (`Skill.foe`, `foeKind`): "Dünya insanları kahramanı Hava desteği kullandı: Yörüngeden üç atış indirdiler… → sen −19 can". Kendini güçlendiren yetenekler (Zırh kabuğu, Altın hale) hasar vermez; o ırkın birlikleri bir süre az hasar alır (`foeBuff`). İyileştirenler (Gelgit, Kök, Ninni) kendi askerlerini iyileştirir. Uzayda şok dalgası sana çarptı mı yazar.
- Dokunmatik **Konuş** düğmesi yalnız yakında (160 birim) konuşulabilir bir filo varken görünür (`talk-ready`), ana düğme sayısı 7'de kalır.
- **Günlük**: "Bu görevi atla" Görev sekmesinde hep sekmelerin hemen altında, sağda; günlük paneli sabit boyda (içerik uzayınca hiçbir şey kaymaz).
- Testler: savaştaki filo 70 birimde saldırdığı için v12 (ekip–yerli adımı öncesi filolar temizlenir) ve v24 (ilk karşılaşma I ile açılır) güncellendi.
- Test: `scripts/e2e-v40.mjs`.

### Aşama 36 (v33): Roket menzili ve Roket yuvası
- **Menzil gidilen yolla ölçülür** (`Shot.range`/`dist`): taban 130 birim (`ROCKET_RANGE`). Geminin hızı roketi hızlandırır ama menzile yalnız yarısı kadar eklenir; eskiden süreyle sınırlı olduğu için hızlı gemiden atılan roket ~700 birim gidiyordu.
- **Roket yuvası** (geliştirme panelinde 6. sekme, tuş 6), her kademede iki seçenek, ikisi de +8·k menzil:
  - *Geniş başlık*: patlama alanı %15·k geniş (toplanır); menzil sonunda havada patlarken çevresindekileri de vurur; yerde sıçrama alanı da büyür.
  - *Yanıcı başlık*: vurduğu düşman gemi, taret/çekirdek (`baseBurns`) ve yerdeki alev (`fires.burn`) **2 sn** hafifçe yanar (yarım saniyede bir; vuruşun %7·k'si/sn). Yanma ekranı sarsmaz, çekirdeği yörünge tabanının (%30) altına indirmez; dostlar yanmaz.
  - Efsane: +22 menzil, alan +%20, yanma. En üst seviyede menzil 200 (durağanken), alan ×1,8'i geçmez.
- Test: `scripts/e2e-v41.mjs`.

### Aşama 37 (v33): Kokpitte ırkın gerçek pilotu, işe yarayan F kilidi, ışınlanmayan karşılaşma
- **Pilot** (`addPilotSeat`, meshes.ts): kubbede o ırkın yerde yürüyen karakterinin aynısı (`buildCreature(originLook)`) oturur; bacaklar koltukta, kollar dümende. Alçak, ırk renginde hafif parlayan sırtlık (koyu tenliler seçilsin), konsol, dümen, ırk renginde kubbe çerçevesi. Geminin kendi kanopisi varsa (Dünya, Altın, Tombiş, Koca kafa) pilotu alacak kadar büyür ve berraklaşır; Koca kafa'nın beyni ve Filiz'in tomurcuğu gizlenir (ships.ts'te `canopy`/`brain`/`bud` birleştirilmez). LOD: 150 birime kadar ayrıntılı, 450'ye kadar sade siluet, ötesinde çizilmez.
- **F kilidi**: kilitliyken hedef normal modda seri silahta ~14°, ağır silahta ~9° koninin içindeyse atış onun gideceği yere (öne alarak) gider. Roket kilitli hedefe dönüş hızı sınırlı (4,2 rad/sn) güdümle gider (kilitsizken normal modda düz). Ekranda kilitli hedefin uzaklığı ve "menzilde / menzil dışı" yazar.
- **Karşılaşma**: haritadaki filo, çatışmada çıkacak gemi sayısı kadar (en çok 8, kama düzeninde, savaştaki boyda) görünür (`combatSize`). Çatışma başlayınca düşman gemileri tam bu gemilerin yerinden, filonun yönü ve hızıyla doğar; yumuşak dönüşle savaş yerlerine dağılır. Eşlik gemilerin savaş yerine hız sınırlı uçarak geçer.
- Test: `scripts/e2e-v42.mjs`.

### Aşama 38 (v33): Geliştirici portalı
- Adres: oyunun adresine `?gelistirici` eklenir (ör. `https://nemrebayraktar.github.io/sessiz-yorungev2/?gelistirici`). Konsolda `hile.ac()` normal oyunda bu adrese geçer.
- **Ayrı kayıt** (`devflag.ts`, `DEV_MODE`): portal `sessiz-yorunge-save2-gelistirici` ve `sessiz-yorunge-v1-gelistirici` anahtarlarını kullanır; gerçek oyunun kaydına dokunmaz.
- Açılınca: sınırsız kaynak (açık), oyun başlayınca bütün ırklar tanınır ve bütün silahlar açılır, gemi parçaları bedava ve geliştirme ekranı her yerde açılır (`devFree`).
- Panel (sol alttaki DEV ya da ` tuşu): Genel (kaynak, ölümsüz, dünya ileri sar, ekip +10/+50, üsse asker), **Gemi** (geliştirme ekranı, hepsi en üst 1./2. seçenekler, sıfırla, bütün silahlar), **Herkesle** (barış/ticaret/müttefik/savaş), Işınlan, ırk ırk ilişki/ittifak/savaş/çağrı/asker, ırklar arası ittifak ve savaş, diplomasi günlüğü.
- Eski v3–v6 sınamaları (önsöz kartından önce yazılmış) v32'de de geçmiyordu; tam test v7–v43.
- Test: `scripts/e2e-v43.mjs` (bütün ırk pilotları, yancı gemiler, portal, gerçek kaydın korunması).

### Aşama 39 (v34): İttifak kendiliğinden bozulmaz
- Müttefike saldırılamaz: ekip "Saldır" emrinde bile müttefik askerine, taretine, çekirdeğine yürümez; yumruk, yörüngeden atış ve haritadaki filosuna ateş işlemez (mermi filodan geçer). `breakPeace` müttefikse `false` döner ve "önce Diplomasi → İttifaktan ayrıl" uyarısı verir (6 sn arayla).
- Diplomasi kartında müttefike "Savaş ilan et" kapalı: önce ittifaktan ayrılmak gerekir.
- İttifaktan ayrıl: ittifak ve ticaret biter, ilişki 0'a iner (gergin). Ondan sonra saldırırsan barış bozulur, savaş başlar.
- Diplomatik kurallar (çağrıya uymamak, sözünü tutmamak) ittifakı bozmaya devam eder.
- Test: `scripts/e2e-v44.mjs`. Tam test v7–v44.

### Aşama 40 (v34): görev kartı ×, V ile fare, akıllı galaksi rotası, kısa eğitim
- **Görev kartı:** sağ üst köşedeki × kartı küçültür (yalnız numara yuvarlağı kalır, `settings.questMini` kayıtta); yuvarlağa tıklayınca açılır. Yeni eğitim adımı gelince kart kendiliğinden açılır.
- **V ile fare:** harita, diplomasi, emirler, günlük, geliştirme ya da kısa eğitim kartı açıkken V imleci serbest bırakır / geri kilitler (`toggleCursor`, `cursorPanelOpen`); bu pencereler açıkken imleç serbest kalınca oyun duraklamaz. Pencere yokken V eskisi gibi sessiz süzülme; pencere kapandıktan sonra imleç hâlâ açıksa ilk V onu gizler. M ile harita kapanınca imleç kendiliğinden kilitlenir.
- **Kısa eğitim kartı** (`#mini-tut`, `settings.miniTut`): oyun başında bir kez; M/1/2/3, V ile fare, görev kartı ×. Sonra genişletilecek.
- **Galaksi rotası:** `nextGate` hedefe uzaklığı kapı ağında hesaplar (`gateDist`); bulunduğun sistemde eşit kapı sayılı seçeneklerden sana en yakın kapıyı seçer ve sistem değişene dek o seçimde kalır (`gateChoice`).
- **Kazara kapı geçişi yok:** rotan varken rotanın kullanmadığı bir solucan deliğine değersen kenara itilirsin ve uyarı çıkar; 4 sn içinde yeniden girersen bilerek geçersin (`gateOk`, `routeGate`).
- Test: `scripts/e2e-v45.mjs`. Tam test v7–v45 (yeni kapsayıcıda yazılımsal GL'li tarayıcı belleği 6 GB'a sınırlı; uzun testler çökerse `run3.sh` gibi en çok 3 kez denenir; v32 de aynı yerde çöküyordu).

## Yeni dosya yapısı (v35)

`game.ts` artık tek dev dosya değil. `Game` sınıfının alanları, yapıcısı ve çekirdek döngüsü `src/game.ts`'te (~1.200 satır); metotlar konu konu `src/game/` altında:

| Dosya | İçerik |
| --- | --- |
| `game/shared.ts` | Ortak türler (Planet, Fleet, Enemy, Shot…), sabitler, geçici vektörler (vA, vB…) |
| `game/dongu.ts` | Ana döngü, harita güncellemesi, giriş, kamera |
| `game/diplomasi.ts` | Diplomasi paneli, ittifak kartı, ırk ilişkileri |
| `game/gorevler.ts` | Karanlık orman, görevler, günlük, filolar, rota (nextGate) |
| `game/uzaysavasi.ts` | Atışlar, roket, uzay savaşı, HUD |
| `game/kayit.ts` | Kaçış, yeniden başlatma, kayıt, geliştirme ekranı |
| `game/harita.ts` | Galaksi ve sistem haritaları, arayüz bağlama |
| `game/sahne.ts` | Sahne kurulumu, havuzlar, final montajı |
| `game/evren.ts` | Kara delikler, geçiş, baskınlar, gezegen yerleşimi |
| `game/inis.ts` | İniş, yerliler |
| `game/yaya.ts` | Yaya dövüşü, yetenekler, emir paneli |
| `game/birlikler.ts` | Üs eylemleri, birlikler, işçiler |
| `game/eslik.ts` | Eşlik gemileri, yörüngeden garnizon, hava savunma |
| `game/irklar.ts` | Karakol topları, ırk hamleleri, ittifak anlaşmaları |
| `game/karasavasi.ts` | Irklar arası kara çatışması, savunma, eğitim |
| `game/testkancalari.ts` | `window.__sessiz` test kancaları |
| `game/rota.ts` | Kapı ağı hesapları (saf fonksiyonlar, birim testli) |

Nasıl çalışır: her dosya `export const xMethods = { foo(this: Game, …) { … } }` biçiminde metot taşır; `game.ts` sonunda `Object.assign(Game.prototype, …)` ile sınıfa ekler. Her dosyanın sonundaki `declare module '../game' { interface Game { … } }` bloğu o dosyadaki metotların imzalarıdır. **Yeni metot:** ilgili dosyaya yaz, imzasını aynı dosyanın sonundaki bloğa ekle. Alanlar (durum) `game.ts`'teki sınıfta kalır. Erişim belirleyicileri (`private`) kaldırıldı: parçalar her alana erişir.

Testler:
- `npm test` — birim testleri (vitest, tarayıcısız, ~2 sn): kapı ağı ve rota, diplomasi eşikleri, gemi parçaları ve roket menzili sınırı, dünya tohumu. Saf kural kodu (`diplomacy.ts`, `alliance.ts`, `parts.ts`, `game/rota.ts`) buraya test eklenerek değiştirilir.
- `npm run build && npm run test:e2e` — uçtan uca testlerin hepsi (v7…), sırayla, tarayıcı çökmesinde en çok 3 deneme, özet `test-results/ozet.json`. `npm run test:e2e -- hizli` kısa set; `npm run test:e2e -- 44 45` seçili sürümler.
- Dil: TypeScript kalır (tarayıcı + Three.js için en uygunu; Roblox taşımasında kural modülleri Luau'ya çevrilir).
- Yedek: v34'ün tek dosyalı hali GitHub'da `yedek-v34-dal` dalında (v33: `yedek-v33-dal`). Geri dönmek için: `git checkout yedek-v34-dal`.

### Aşama 41 (v36): keskin görüntü, hızlı ve akıllı askerler, üs tavanı, Marslı kabini
- **Görüntü pikselleşmesi:** otomatik çözünürlük (`game/cozunurluk.ts`, birim testli) kalabalık sahnede düşüyor ama geri çıkmak için 69+ fps istiyordu; 60 Hz ekranda hiç geri çıkmadığı için oyun bir süre sonra pikselleşip öyle kalıyordu. Artık ~6 sn rahat (≥50 fps) karede geri çıkar; en düşük çözünürlük tabanın %60'ı ve en az 0,8.
- **Asker hızı:** yer birliklerinin hızları ~2,1 katı (oyuncu 9,5; yancı 8,8, işçi 9, koruyucu 6,1, nişancı 6,7; koşucu istilacı 9 ile oyuncudan hızlı değil).
- **Asker zekâsı:** hedef seçiminde yaralıyı bitirme, şu an vuranı ve uzaktan atanı önceleme; nişancı/tükürük dibine geleneden geri çekilip mesafe korur; canı %30'un altına düşen savunmacı çekirdeğe çekilir, orada toparlanıp savaşa döner.
- **Üs tavanı:** tavan = seviye tablosu × taret × gezegen çarpanı (zenginlik × büyüklük; büyüklük artık ×0,6…×1,6). Bütün asker eklemeleri `addPop` üzerinden: tavanı aşan senin askerinse üssün yanında kampa (en çok 30), başka ırkınsa evine döner; dolu üsse dönen ekipten sığmayan seninle kalır. Üs satırında "Nüfus x/y (büyük gezegen, sv5) · dolu". Geliştirici "Üssüne +20 asker" de tavana uyar (eskiden tavanı aşıp sonra kaybolan askerler buydu).
- **Marslı gemi:** pilot kubbesi (balon) ve halka yerine köşeli zırhlı kabin: yan duvarlar, alçak arka plaka, eğik ön cam, düz tavan camı; pilot görünür.
- Test: `scripts/e2e-v46.mjs`, `tests/unit/cozunurluk.test.ts`.
- **Fare tuşu:** fareyi göster/gizle artık **Alt** (Mac'te Option), her yerde (harita, pencereler, görev kartı); V her zaman sessiz süzülme (çakışma kalktı). Kısa eğitim kartı brifing/okuma kartı açıkken Enter'ı almaz (v35'teki "brifing Enter ile kapanmıyor" hatası).
- **Dolu üste K:** ekip bırakılamazsa üstteki askerler (komutan dahil) ekibe katılır; yeni karakola ekip tavan kadar girer.

### Aşama 42 (v37): elçi, kubbesiz kokpit, inen gemide boş koltuk, bekleyen filo
- **20. adım "Elçiyle konuş":** adım başlayınca savaşta olmadığın bir ırk (tercihen bu sistemin sahibi ya da komşu) elçi filosu gönderir (`spawnEnvoy`, `Fleet.envoy`). Herkesle savaştaysan komşu ırk ateşkes ister (ilişki gergine çıkar). Elçi ateş etmez, sana gelir, sen konuşana dek bekler (çekilmez); vurulursa/kaybolursa 20 sn sonra yenisi gelir. I ile konuşunca adım biter.
- **Kubbe yok:** bütün ırk gemilerinde pilotun kafasının üstündeki cam kubbe/halka kalktı; geminin kendi kanopisi gizlenir, pilot açık kokpitte alçak kavisli bir ön camın arkasında oturur (Marslı: köşeli kabin).
- **İnen gemi:** çıkarma gemisi yere değince pilot da iner, koltuk boş kalır; sağ kalanlar binince koltuk dolar ve gemi öyle kalkar. Mürettebatın hepsi ölürse sahipsiz gemi infilak eder (+3 maden).
- **Bekleyen filo:** sen yerdeyken gezegenin üstünde öylece duran düşman filosu ~8 sn içinde iner (asker indirir) ya da havadan saldırır; eskiden ancak sen ateş edince harekete geçiyordu.
- Test: `scripts/e2e-v47.mjs`.
