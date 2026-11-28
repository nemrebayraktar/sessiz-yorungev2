# Sessiz Yörünge

Kara deliğin çevresinde küçük bir gemi. Karanlık orman kuralı geçerlidir: duyulan avlanır. İtiş, hızlanma ve ateş görünürlük biriktirir; sessiz sürüklenen gemi kaybolur.

Statik bir Vite uygulamasıdır. Sunucu yok, rekor tarayıcının `localStorage` alanına yazılır.

## Çalıştırma

```bash
npm install
npm run dev
```

Oyun [http://127.0.0.1:4317](http://127.0.0.1:4317) adresinde açılır.

Üretim derlemesi:

```bash
npm run build
npm run preview
```

`dist/` klasörü Vercel'e olduğu gibi yüklenebilir.

## Nasıl oynanır

Başla deyince bir yuva seçilir: gezegen, pilot ve gemi. Dokuz köken var; Kepler-452b efsane gemisi `G` ile sersemletir, `H` ile mini kara delik açar. Proxima `G` ile kararır, Kepler-186f `G` ile gövde onarır.

Haritada birden fazla kara delik vardır. Kütleleri ve zaman bükmeleri farklıdır. Açık mavi eşikten geçmek başka bir evrene taşır: Sessiz Avlu, Kızıl Sığ, Soluk Derin. Her birinin göğü, diski ve çekimi ayrıdır. Delik yaklaştıkça yerel zaman yavaşlar, dış saat hızlanır. Olay ufkuna düşmek oyunu bitirir. Sessiz Avlu'nun kalbindeki dev kara deliğin kapkara ufku 1.400 birimdir; çekimi güçlüdür, yakınındaki ışığı belirgin biçimde büker. Küçük deliklere düşen gemi spagettileşir; dev deliğe düşmek oyunun büyük finalidir.

Görünürlük eşikleri avcı filoları çağırır. Oyuncu insan değilse avcılar arasında insanlar da olur.

Savaşta 2–5 avcıya karşı it dalaşı vardır. Kazanınca enerji ganimeti ve geliştirme ekranı gelir. Yeterince uzaklaşırsan `F` ile kaçabilirsin. Gövde sıfırlanırsa avlanmış olursun.

Geliştirmeler: gövde, kalkan, silah, motor, gizlilik. Motor itişi artırır, gizlilik aynı itişin daha az gürültü çıkarmasını sağlar.

**Akış:** oyun ev gezegeninde, yaya ve sade bir ekranla başlar: yalnız can, kalkan, saat ve görev. Göstergeler ve tuşlar sırası gelince belirir; gemin de "Gemine bin" adımında ortaya çıkar. Önce evini tanırsın (yürü, kaz, savun, ekip topla), sonra Ay'a gidip üs kurarsın, ardından kendi sistemindeki gezegenleri Garibanlardan temizleyip kolonileştirirsin. Diğer türler de aynı anda yalnız kendi sistemlerinde büyür; başka gezegenlerdeki ırk köyleri o zamana dek Garibanlarındır. Eğitim bitince **Karanlık Orman** başlar: türler solucan deliklerinden birbirine ve sana saldırır; harita kimin nereyi aldığını renklerle gösterir.

## Kontroller

| Tuş | Eylem |
| --- | --- |
| `W` / `S` | İleri / geri itiş |
| `A` / `D` | Sola / sağa kay |
| `Boşluk` / `Ctrl` | Yukarı / aşağı |
| Fare | Yunuslama ve sapma (tuvale tıkla, işaretçi kilitlenir) |
| `Q` / `E` | Gemiyi sola / sağa yatır (yuvarlanma) |
| `Shift` | Hızlandırma, çok gürültülü |
| Sol tık | Ateş, gürültülü |
| `R` | Ufka dengele |
| `C` | Kovalamaca kamerası / kokpit |
| `F` | Filoyla kapış; savaşta hedefe kilitlen (seri silahlar kilitli hedefe döner, ağır silahları elle nişanla) |
| `G` | Gemide: özel yetenek · Yayayken: ırk yeteneği (Hava desteği, Deprem, Gölge adımı…) |
| `H` | Mini kara delik (Kepler-452b) |
| `X` | Açık silahlar arasında geç |
| `L` | Gezegene in (geminin altına; üssüne ~150 birimden yakınsan üssün yanına) / yüzeyde gemiye bin |
| `Shift+L` | Doğrudan kendi üssünün yanına in (Harita → "⌂ Üsse in" de aynı) |
| `B` | Yüzeyde üs ya da karakol kur; üssün yanında onar / yükselt · Gemide: kaçınma taklası |
| `T` | Yüzeyde: üssün yanında kara tareti kur (taretin yanında: yükselt, 3 seviye) · Gemide: tarama (sistemdeki ırklar, koloniler, asker ve taretler; seni 10 sn görünür kılar) |
| `Shift+T` | Yüzeyde: hava savunma tareti kur (gezegene yaklaşan gemileri vurur) |
| `V` | Sessiz süzülme: motor kapalı, yavaş ama neredeyse görünmez |
| `O` | Diplomasi paneli (hediye, ticaret, ittifak, haraç, sömürge, savaş) |
| `P` | Fotoğraf modu (sürükle: döndür, tekerlek: yakınlaş, filtre, kaydet) |
| `Y` | Komuta paneli: koloniler, asker/işçi/taret sayıları, duruş (Ekonomi / Savunma / Saldırı), asker eğit, komutan yetiştir (gemide de açılır) |
| `Shift+L` (yayayken) | Biniş seçimi: kimler binsin, kalanlar garnizon |
| `1`–`3` | Gemide silah seç |
| `4`–`6` | Gemide eşlik gemileri: Takip / Saldır / Koru · yerde ekip: Takip / Bekle / Saldır |
| `7` `8` `9` `0` | Kendi üssünde dizilim: Serbest / Taret önü / Taret arkası / Hücum |
| `E` / sol tık | Yüzeyde, park ettiğin geminin yanında: gemi parçaları (her kademede iki seçenek, 5. kademe ırka özel efsane parça) |
| `F` (yüzeyde) | Yumruk; parlayan yatağın yanında kazı (⛏ maden, ◆ kristal) |
| `K` | Kendi üssünün yanında baskın ekibi topla / geri bırak |
| `J` | Görev günlüğü (görev, hikâye, keşifler) |
| Sağ tık / `Z` basılı | Kamerayı karakterin ya da durmuş geminin çevresinde döndür |
| `N` | Sağ altta radar ↔ sistem haritası |
| `Esc` | Duraklat |
| `M` | Harita: yayayken **Gezegen** (ortada sen; üs, taretler, yataklar, birlikler, gemin), gemide **Sistem** (gezegenler ve kimde oldukları; tıkla → GPS), **Galaksi** (kim hangi sisteme sahip, solucan delikleri, dev kara delik). İçindeyken `1`/`2`/`3` sekme değiştirir, `M` kapatır |
| `Shift+M` | Sesi kapat / aç |

**Baskın ekibi:** üssündeki yancılar (ırkının küçük sürümü) ve üs seviyesiyle açılan ana karakterler `K` ile ekip olur. Gemin 4, her eşlik gemisi 5 kişi taşır (başta en çok 12, gövde geliştirmesi artırır); kaç kişi alacağını Y panelindeki −/+ ile seçersin. Gemideyken eşlik gemisi olarak yanında uçar ve çatışmada ateş eder; indiğin gezegende yerlilere ve düşman üssüne saldırır. Düşman üssünü düşürürlerse üs senin olur ve ekip oraya yerleşir; boş gezegende karakol kurarsan (`B`) da ekip oraya katılır.

Ok tuşları da yön verir. **Kolay mod** kanatları dünya yukarısına göre düz tutar ve burnun ±80°'den fazla dikleşmesine izin vermez. **Harita** düğmesi kapı ağını gösterir; **⌂ Eve dön** kapı kapı ev gezegenine rota kurar. İşaretçi kilitlenmezse fareyi basılı tutarak bakılır. Dokunmatik ekranda sol çubuk itişi, sağ taraf bakışı yönetir.

## Sınırlar

Yerçekimi Newton çekimi, zaman oranı ise oyun için genişletilmiş bir Schwarzschild eğrisidir; tam genel görelilik yörüngesi değildir. Sesler WebAudio ile üretilir, dışarıdan varlık yüklenmez.

## Görsel kaynaklar
- Dünya renk, gece ışıkları, su ve bulut haritaları: NASA Blue Marble / Black Marble (kamu malı), [three-globe](https://github.com/vasturiano/three-globe) örnek görsellerinden küçültüldü.
- Ay haritası: [CesiumJS](https://cesium.com) `moonSmall.jpg` (Apache-2.0).
