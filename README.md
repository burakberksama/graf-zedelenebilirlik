# Graf Zedelenebilirliği

**Bir ağdan hangi düğümler silinirse ağ en çok zarar görür? Toughness, integrity ve
rupture degree parametrelerini kesin (22 tepeye kadar) ve sezgisel olarak hesaplayan,
bağımlılıksız bir JavaScript kütüphanesi.**

🔗 **Çalışan araç:** <https://burakberksama.com/graf-zedelenebilirlik>

Üç parametre de aynı soruyu sorar: *X tepe kümesini silersem geriye ne kalır?* Fark,
hasarı neyle ölçtükleridir.

| Parametre | Tanım | Ölçtüğü hasar |
|---|---|---|
| **Toughness** t(G) — Chvátal (1973) | min \|X\| / ω(G−X), ω(G−X) > 1 | parça sayısı |
| **Integrity** I(G) — Barefoot, Entringer, Swart (1987) | min \|X\| + m(G−X) | en büyük parça |
| **Rupture degree** r(G) — Li, Zhang, Li (2005) | max ω(G−X) − \|X\| − m(G−X), ω(G−X) > 1 | ikisinin birleşimi |

ω: bileşen sayısı, m: en büyük bileşenin tepe sayısı. Kₙ için t(Kₙ) = ∞ ve
r(Kₙ) = 1 − n; integrity'de X = ∅ de dahildir.

## Kullanım

```js
import { fromEdges, petersen } from './src/graph.js';
import { solve } from './src/heuristic.js';
import { ratioText } from './src/params.js';
import { GRIDS } from './src/grids.js';

const best = solve(petersen());
ratioText(best.t.value);   // '4/3'
best.t.X;                  // [0, 2, 8, 9]  — bu değeri veren silme kümesi
best.exact;                // true

const ieee14 = fromEdges(GRIDS.ieee14.n, GRIDS.ieee14.edges);
const r = solve(ieee14);   // t = 1/2, I = 7, r = −1 (kesin)
```

`solve` her parametre için en iyi değeri **ve onu veren X kümesini** döndürür.
Toughness tam sayıya yuvarlanmaz; rasyonel sayı (`{ p, q }`) olarak tutulur.

## Nasıl hesaplıyor

**Kesin çözücü (n ≤ 22).** Bütün 2ⁿ altküme bir bit maskesiyle taranır; her maske için
bileşenler, komşuluk maskeleri üzerinde bit düzeyinde genişletmeyle bulunur. Bellek
ayırma ve dizi kopyalama yoktur. 22 tepeli bir graf, yani yaklaşık 4,2 milyon küme,
tek çekirdekte 0,2 saniye civarında taranır. Eşit değerlerde daha küçük, sonra
sözlük sırasında daha önce gelen küme seçilir; böylece sonuç belirlenimci olur.

**Sezgisel arama (n > 22).** Her parametre için ayrı, zaman bütçeli bir yerel arama
çalışır. t ve I için bulunan değer bir **üst sınır**, r için bir **alt sınırdır**; araç
bunları "kesin" diye göstermez. Döndürülen her X yeniden değerlendirilerek doğrulanır.

**Hazır aileler.** Yol Pₙ, çevre Cₙ, tam Kₙ, tam iki parçalı Kₐ,ᵦ, yıldız, tekerlek
Wₙ ve Petersen grafı için değer, kaynağı belirtilen kapalı formülden gelir ve en iyi
X yapısıyla birlikte döner.

**Gerçek ağlar.** IEEE 14, 30, 39 ve 57 baralı elektrik iletim test sistemleri hazır
gelir (MATPOWER veri dosyalarından; bara = tepe, hat/trafo = kenar, paralel hatlar tek
kenar).

**Tarayıcıda.** Hesap bir Web Worker'da çalışır ve ilerleme bildirir; büyük graflarda
sayfa donmaz (`src/worker.js`).

## Doğrulama

Çözücünün doğruluğu kendi kendine sınanmıyor. `tests/python/` altındaki betik,
tanımları JavaScript kodundan **bağımsız olarak** ve yalnızca Python standart
kütüphanesiyle uygular, tüm altkümeleri dener ve test verisini üretir.

```bash
npm test        # 1902/1902 kontrol: aileler, 15–19 tepeli rastgele graflar, kapalı formüller,
                #                     sezgisel aramanın sınır yönü, URL ve panel yardımcıları
npm run verify  # 74/74 örnek: test verisi bağımsız kaba kuvvetle yeniden hesaplanır
```

Kapalı formüllerin her biri de kaba kuvvetle karşılaştırılmıştır.

## Bu depoda ne var

```
src/graph.js       graf yapısı, hazır aileler, rastgele G(n, p), bileşenler
src/params.js      rasyonel sayılar, bir X için değerlendirme, kesin çözücü
src/heuristic.js   zaman bütçeli yerel arama ve solve()
src/formulas.js    hazır ailelerin kapalı formülleri ve en iyi X yapıları
src/grids.js       IEEE test sistemleri
src/layout.js      çizim için yerleşim
src/steps.js       "adım adım göster" için silme sırası
src/query.js       grafı paylaşılabilir URL'ye yazma/okuma
src/panel.js       panel metinleri (DOM'dan bağımsız)
src/worker.js      Web Worker sarmalayıcısı
tests/             JavaScript testleri, bağımsız Python doğrulaması, test verisi
```

Sitedeki arayüz (Alpine.js bileşeni, SVG çizimi) ve sunucu tarafındaki yapay zekâ
yorumu bu depoda yok.

## Bağlam

Pamukkale Üniversitesi Bilgisayar Mühendisliği yüksek lisansında verdiğim zedelenebilirlik
parametreleri seminerinde parametreleri canlı göstermek için geliştirildi; seminerden
sonra sitede kalıcı bir araç olarak kaldı. Tez çalışmam bu ailenin baskınlık temelli bir
parametresi olan baskınlık kopma derecesi üzerine.

## Kaynaklar

- V. Chvátal, "Tough graphs and Hamiltonian circuits", *Discrete Mathematics* 5 (1973).
- C. A. Barefoot, R. Entringer, H. Swart, "Vulnerability in graphs — a comparative
  survey", *J. Combin. Math. Combin. Comput.* 1 (1987).
- K. S. Bagga, L. W. Beineke, W. D. Goddard, M. J. Lipman, R. E. Pippert, "A survey of
  integrity", *Discrete Applied Mathematics* 37/38 (1992).
- Y. Li, S. Zhang, X. Li, "Rupture degree of graphs", *Int. J. Comput. Math.* 82 (2005).
- R. D. Zimmerman, C. E. Murillo-Sánchez, R. J. Thomas, "MATPOWER", *IEEE Trans. Power
  Systems* 26 (2011) — IEEE test sistemi verileri.

## Lisans

MIT — bkz. [LICENSE](LICENSE).

Burak Berk Şama · [burakberksama.com](https://burakberksama.com) ·
[LinkedIn](https://www.linkedin.com/in/burakberksama/)
