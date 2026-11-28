# FPS Sandbox — Plan

Sürüm 0.1 · 2026-11-19 · durum: **plan** (uygulama Forge WebGPU Faz 6'yı bekliyor)

## 1. Amaç

Takım tabanlı, arena ölçekli bir birinci şahıs nişancı: oynanış mekanikleri
bakımından incelenen referans oyunla aynı düzeyde. Hareket, silah hissi ve
özelleştirme, botlu takım maçı, HUD ve ilerleme.

Bu depo yalnız oyundur. Oyun yalnız `@forge/sdk` (ve gerekirse
`@forge/editor-sdk`) import eder; motorda eksik olan her şey motor deposunda
yapılır (§4).

## 2. Referans ve sınır

- **Referans:** claude.ai'deki "GOLDEN HOUR — Solstice Hotel (Copy)" yapıtı.
  Yapay zekâyla oyun yapanların birbirine örnek olsun diye paylaştığı bir
  proje; örnek almak, esinlenmek ve kodundaki çözümleri kullanmak serbest.
  Tek, küçültülmüş bir paket (three r180, WebGL, 2,8 MB, bütün geometri
  kodda üretiliyor); okunabilir kaynak yok, çözümler paketten okunur.
- **Ne alınır:** mekanikler, kurallar, sayılar (bu belgedeki tablolar) ve
  kodun çözüm yolları (hareket, silah, özelleştirme).
- **Oyunun kimliği bizim:** silah ve eklenti adları, harita, görünüm ve
  metinler bu oyuna göre yazılır.

## 3. Mekanik envanteri (referanstan)

Değerler paketten okundu; bizim oyunda başlangıç değeridir ve hepsi veri
olarak (şemalı asset ya da bileşen alanı) düzenlenebilir olacak.

### 3.1 Hareket

| Öğe | Referans değeri |
|---|---|
| Kapsül | yarıçap 0,32 m; boy ayakta 1,80 / çömelik 1,20 / kayarken 0,95 / dalışta 0,90 / yüzüstü 0,62 m |
| Göz yüksekliği | 1,62 / 1,00 / 0,72 / 0,60 / 0,36 m (aynı sırayla) |
| Hız (m/sn) | yürüme 4,7 · koşu 6,9 · taktik koşu 7,9 · çömelik 2,6 · yüzüstü 1,15 · nişanlı en çok 3,0 × silahın `adsMoveSpeed`'i; hepsi × silahın `mobility`'si |
| Taktik koşu | 2,8 sn dayanıklılık; koşarken 0,25/sn, değilken 0,8/sn dolar |
| Zıplama | dikey hız 6,9 m/sn, yer çekimi 22 m/sn², coyote süresi 0,11 sn, zıplama tamponu |
| Basamak | 0,42 m (dalışta 0), yere yapışma |
| Kayma | koşarken çömel: tampon 0,22 sn, bekleme 0,35 sn; kayarken zıplama kaymayı keser |
| Dalış / karın üstü kayma | koşarken yüzüstü tuşu; yere sırtüstü iniş |
| Tırmanma (mantle) | zıplama tuşuyla bel / göğüs hizasındaki kenara |
| Su | yer çekimi × 0,55, zıplama × 0,75, sönüm |
| Kamera | yürüme sallantısı, inişte çökme, FOV vuruşu, nişanda FOV daralması |

### 3.2 Silahlar ve özelleştirme

Veri şeması bitti (`src/weapons/`, M0). Referanstaki 4 silah, 5 eklenti
yuvası, 19 eklenti, 10 kamuflaj ve kilit kuralları bu şemayla anlatılabiliyor.
`content/weapons/`'da şimdilik 2 silah, 6 eklenti ve 2 kamuflaj örneği var;
gerisi M2'de kendi adlarımızla girilir.

Davranış kuralları (runtime'da yazılacak):

- **Hitscan**, en çok 140 m. Saçmalı silahta her saçma ayrı ışın.
- Hasar menzile göre smoothstep ile düşer; kafa × silahın çarpanı, bacak × 0,9.
- **Delme:** tek mermili silah, kalınlığı ≤ 0,24 m olan ahşap / alçı / kumaş /
  plastik / seramik / bitki / halı / cam yüzeyden bir kez geçer, hasar × 0,55.
  Her cam tabakası × 0,92; su yüzeyi × 0,6 ve ışın devam eder.
- Fizik nesnesine itme; kırılabilir nesne kırılır, cam parçalanır.
- **Durumlar:** hazır / ateş / şarjör değiştirme (2,0 sn, boşsa 2,4) /
  pompalıda tek tek doldurma (0,45 + 0,5 × mermi + 0,45) / silah değiştirme
  (çekme 0,4, indirme 0,22) / yakın dövüş (0,45) / bomba atma (0,55) / inceleme.
- Nişan alma (ADS), geri tepme (dikey, yatay, tırmanma, ilk atış, toparlanma),
  kalçadan / hareketli / nişanlı dağılma, kamera sarsıntısı.
- Yakın mermi vızıltısı (oyuncunun 1,3 m yakınından geçen mermi).
- **El bombası:** 7 m yarıçap, 170 hasar, görüş açıklığı denetimi; atana
  × 0,6, takım arkadaşına 0.
- **Yakın dövüş:** 2,2 m, ön koni, 150 hasar.
- Yüklenen build: birincil (AR / SMG / pompalı) + ikincil (tabanca) + bomba;
  değişiklik bir sonraki doğuşta geçerli.

### 3.3 Sağlık ve ölüm

- 100 sağlık; çatışmadan birkaç saniye uzak kalınca yenilenir (gecikme ve hız
  ölçülecek).
- Hasar yönü göstergesi, ölümde öldüreni gösteren kart (silah, kalan sağlık).
- Yeniden doğma 4,2 sn, takım tarafındaki doğuş noktalarından.

### 3.4 Maç

- **Takım ölüm maçı:** 5'e 5 (oyuncu + 4 bot, karşı takım 5 bot).
- Skor sınırı 40, süre 8 dk; son dakika uyarısı, eşitlik, maç noktası.
- Başlangıçta harita tanıtımı ve geri sayım; bitişte ağır çekim (× 0,22,
  2,6 sn) ve sonuç ekranı.
- **Madalyalar:** kafa vuruşu; 4 sn içinde çoklu öldürme (double / triple /
  fury / frenzy); seri 5 / 10; kayarken, dalışta, havadayken öldürme; uzak
  atış, yakın atış, son öldürme, intikam vb. Madalya başına +25 puan.

### 3.5 Botlar

- Botlar yol bulma, algı (görüş + ses), hedef seçimi, nişan gecikmesi ve
  dağılma, siper, silah çeşidi (AR / SMG / pompalı karışımı).
- Takım rengiyle isim etiketleri, düşmanda sağlık çubuğu.
- AI mantığı oyun kodunda yazılır (motor kararı K12: BT / State Tree yok).

### 3.6 K9 birimi (saha yükseltmesi)

- Dolum: 80 sn; maç başında %50; öldürme başına +%10.
- Robot köpek düşmanları arar, haritada ve ekran kenarında işaretler,
  düşmanı yere yatırır; 220 sağlık, 40 sn pil; vurularak ya da yakın dövüşle
  yok edilir. Düşman K9'u için uyarı, yakınlık göstergesi.

### 3.7 HUD ve menüler

- **HUD:** nişangâh (silaha göre), isabet işaretleri (gövde / kafa / öldürme),
  hasar yönü, mermi uyarısı, skor şeridi ve süre, kill feed, sağlık ve duruş,
  silah modülü (şarjör, yedek, eklenti bayrakları, ikincil, bombalar), saha
  yükseltmesi göstergesi, olay puanları ve madalyalar, mini harita (pusula
  bandı, düşman ateş noktaları), TAB skor tablosu, isim etiketleri, bomba
  uyarısı, ipuçları.
- **Menüler:** ana menü, silah seçimi ve gunsmith (yuva başına seçim, değer
  çubukları, kamuflajlar ve kilit ilerlemesi), ayarlar (fare hassasiyeti,
  nişanlı çarpan, dikey ters çevirme, FOV, nişangâh rengi, HUD ölçeği, kalite,
  hareket bulanıklığı, ses düzeyleri, HRTF), duraklatma, maç sonu.
- **İlerleme:** 55 rütbe, XP eşiği `350·(r−1)² + 650·(r−1)`, her 5 rütbede
  unvan.

### 3.8 Dünya

- Bina içi arena (referansta otel lobisi, havuz terası, bar, koridorlar):
  bizimki kendi tasarımımız, editörde greybox'tan başlar.
- Kırılan cam, devrilen / kırılan eşya, su, ses yansıması.

## 4. Katman ayrımı

**Kural:** her FPS'in ve her karakterli oyunun işine yarayacak olan motora,
bu oyunun kuralı olan oyuna gider.

| Parça | Motor (Faz 6) | Oyun (bu depo) |
|---|---|---|
| Girdi | eylem haritası, fare kilidi, fare / gamepad bakışı, yeniden atama verisi | eylem adları ve varsayılan tuşlar |
| Karakter | kapsül çarpışmalı hareket (kayarak ilerleme, basamak, yere yapışma, eğim), boy değiştirme ve sığma denetimi, Player Start | yürüme / koşu / taktik koşu / kayma / dalış / tırmanma kuralları, duruşlar |
| Kamera | birinci şahıs kamera kipi, FOV, sarsıntı / vuruş katmanları | sallantı, nişanda FOV, geri tepme kamerası |
| Fizik | World'e bağlı Rapier: ışın / şekil sorgusu (yüzey materyali, aktör, normal), itme, kırılma | hitscan, delme, el bombası, yakın dövüş |
| Görüntü | kameraya bağlı model (view model: ayrı FOV, duvara girmez), skeletal mesh ve animasyon, partikül, iz / çarpma efekti | silah ve kol animasyon seçimi, efekt tetikleme |
| Ses | 3B ses, kod kütüphanesi | ateş / adım / çarpma sesleri |
| UI | oyun UI'ı (`engine/ui`: widget, bağlama, tema), dünya widget'ı | HUD ve menülerin içeriği |
| AI | Recast / Detour navigasyon, algı | bot davranışı |
| Durum | save-game, zaman ölçeği / duraklatma | build'ler, ilerleme, maç durumu |

## 5. Motordan istenenler (Faz 6 için öneri)

Motor deposunun ana planına (`FORGE_WEBGPU_REBUILD_PLAN.md` Faz 6) §6'daki
kararlar verildikten sonra işlenir. Taşınmış kod var ama World'e ve SDK'ya bağlı
değil.

| # | İstek | Faz 6 kutusu | Taşınmış kod |
|---|---|---|---|
| E1 | Girdi: eylem haritası, fare kilidi, bakış; SDK'dan okunur | input | `engine/input` (299 satır) |
| E2 | Karakter hareketi: kapsül hareketi sorgusu (istenen yer değiştirme → çözülmüş yer değiştirme, zemin, temas) + boy değiştirme; SDK'dan | karakter hareketi | `engine/movement` (2.106 satır, Forge TPS) |
| E3 | Kamera: birinci şahıs kipi; oyun her kare konum / yön / FOV verir; sarsıntı katmanı | kamera yöneticisi | `engine/camera` (152) |
| E4 | Player Start ve doğuş: oyun kendi takım doğuş bileşenini tanımlayabilir | Player Start | `world-role` `marker:playerStart` |
| E5 | Fizik World'de: ışın / şekil sorgusu (yüzey materyali, isabet eden aktör), itme, kırılabilir nesne; SDK'dan | Rapier fizik | `engine/physics` (8.755) |
| E6 | View model: kameraya bağlı model bileşeni, ayrı FOV, derinlik önceliği | yok (yeni) | — |
| E7 | Skeletal mesh + animasyon (bot karakterleri, birinci şahıs kolları) | skeletal / animasyon | `engine/animation` (128) |
| E8 | VFX: namlu alevi, mermi izi, çarpma partikülü; çarpma izi (decal) | VFX | `engine/vfx` (1.190) |
| E9 | Ses: 3B ses, oyundan tetikleme | ses | `engine/audio` + `runtime/audio` |
| E10 | Oyun UI'ı: HUD ve menü | oyun UI'ı | `engine/ui` (1.516) |
| E11 | Navigasyon + algı | Recast / Detour, algı | `engine/navigation`, `engine/perception` |
| E12 | Zaman ölçeği, duraklatma; save-game (build ve ilerleme) | save-game | `engine/time`, `engine/persistence` |
| E13 | SDK yüzeyi: E1–E12'nin oyuna açılan tipli servisleri | (A8, SDK) | `createServiceKey` var |

## 6. Açık kararlar

Hepsi kullanıcı kararı; öneriler bu planın görüşüdür.

- **D1 — Pilot sırası.** Faz 6'nın karakter / kamera / girdi / fizik kutuları
  FPS Sandbox'la sınansın mı? K8'de Faz 6'nın pilotu Ridgebound (araç).
  *Öneri:* FPS Sandbox karakter tarafının pilotu olsun, Ridgebound araç
  tarafının pilotu olarak kalsın; kapı ikisini de görür.
- **D2 — Birinci şahıs nerede?** Plan Faz 6'da TPS / araç / RTS kiplerini
  sayıyor; FPS kipi yok. *Öneri:* motor genel parçaları verir (kapsül hareketi,
  birinci şahıs kamera kipi, view model); FPS'e özgü hareket kuralları oyunda.
  Motora hazır bir "FPS kipi" konmaz.
- **D3 — HUD ve menüler.** `engine/ui` widget'larıyla mı (şemalı JSON; ileride
  editörde düzenlenir), oyunun kendi DOM koduyla mı? *Öneri:* `engine/ui`;
  K12'de açık kalan UI widget editörü kararı Faz 6 başında bununla birlikte
  verilsin.
- **D4 — Isabet kutuları.** Hitscan dünya için Rapier sorgusu; karakter
  isabeti kemiğe bağlı kapsüllerle mi, tek kapsül + kafa küresiyle mi? *Öneri:*
  M1'de tek kapsül + kafa küresi, E7 gelince kemiğe bağlı.
- **D5 — Ağ.** Referans çevrimdışı (botlar). *Öneri:* çok oyunculu kapsam
  dışı; sonradan istenirse ayrı karar.

## 7. Kilometre taşları

Her taş oynanabilir bir dilim; motor bağımlılıkları §5'teki numaralar.

| Taş | İçerik | Motor bağımlılığı | Durum |
|---|---|---|---|
| M0 | Silah / eklenti / kamuflaj / loadout veri şeması, build çözücü, örnekler | — | ✅ 2026-11-19 |
| M1 | Oyuncu: bakış, yürüme, koşu, zıplama, çömelme; greybox level; hitscan ile hedef mankenleri, hasar, şarjör / reload; nişangâh ve mermi sayacı | E1–E5, E10 (asgari), E13 | ⏳ Faz 6 |
| M2 | Silah hissi: ADS, geri tepme, dağılma, view model, namlu alevi, iz, çarpma, ses, silah değiştirme; loadout'tan build | E6, E8, E9 | — |
| M3 | İleri hareket: taktik koşu, kayma, yüzüstü, dalış, tırmanma, su; motorun hareket servisinin üstünde, Golden Hour'un çözümleri örnek | E2 | — |
| M4 | Botlar: yol bulma, algı, savaş, takımlar, yeniden doğma, isim etiketleri | E7, E11 | — |
| M5 | Maç: TDM 5'e 5, skor / süre, kill feed, skor tablosu, madalyalar, sonuç | E10, E12 | — |
| M6 | Gunsmith ve ilerleme: build menüsü, kamuflaj kilitleri, rütbe / XP, kayıt | E10, E12 | — |
| M7 | El bombası, yakın dövüş, K9, kırılan cam / eşya | E5, E8 | — |
| M8 | Harita: kendi otel / bina arenamız, greybox → görsel geçiş | editör | — |

M1'in kabulü: başlıklı tarayıcıda gerçek WebGPU'da, oyuncu greybox level'da
yürür, mankenleri vurur; mermi ve reload doğru; `forge check` ve motorun
`check:projects`'i yeşil.

## 8. İlerleme kaydı

- **2026-11-19:** Proje `create-project` ile açıldı (`fpssandbox`, port 5190),
  motorun yerel proje listesine kaydedildi. M0 bitti: `src/weapons/`.
  Referans incelendi, mekanik envanteri ve motor istekleri yazıldı. Uygulama
  Faz 6 kararlarını (D1–D5) bekliyor.
- **2026-11-28:** Düz zeminde takılma (M1) motorda ele alınıyor: motor planı
  Faz 6, "6b karakter hareketi" bölümü (v2.38). Play'in kapsül fırlatması
  yerine Forge'un taşınmış çözücüsü aynı `CharacterMovementService`'in
  arkasına bağlanacak; `src/player.ts` değişmez. Basamak 0,42 m bileşen
  alanıyla verilecek. §2 düzeltildi: Golden Hour örnek olsun diye paylaşılmış
  bir proje, çözümleri doğrudan örnek alınır.
