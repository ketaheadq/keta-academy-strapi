---
name: playlist-aktar
description: KetaLearn'e YouTube çalma listesi aktarır. Use when asked to import, add or upload a YouTube playlist or videos as lessons into a KetaLearn course ("playlist aktar", "çalma listesini kursa ekle", "videoları ders olarak yükle", "import playlist"), or to add missing topics (konu) to lessons already imported ("derslere konu ekle", "konusuz dersler"). Reads the playlist with scripts/import-playlist.py, rewrites each raw YouTube title into a clean lesson title, slug, description, SEO fields and MEB topic (konu), shows the plan for approval, dry-runs, then creates the lessons, links them to the course and to their topics (selecting an existing topic or creating it) in Strapi.
---

# KetaLearn çalma listesi aktarıcı

Bir YouTube çalma listesindeki videoları Strapi'deki bir kursa **ders** olarak eklersin. Asıl işin, YouTube başlıklarını sitede ders başlığı olarak durabilecek hâle getirmektir. Kanal başlıkları genellikle şöyle gelir:

```
Atom Modelleri ve Atomun Yapısı + PDF 📌 9.SINIF KİMYA YENİ MÜFREDAT 2025 📌1.ÜNİTE GÜN-4
```

Sitede bu ders `Atom Modelleri ve Atomun Yapısı` olarak görünmelidir. Betiğin kendi temizleyicisi yalnızca kaba bir ilk geçiştir. Son başlıkları sen yazarsın ve kullanıcıya onaylatırsın.

Her ders bir de **konuya** (Strapi'de `Konu`: MEB programındaki konu adı) bağlanır. Konu, sitede aramanın, soru yazarının ve deneme raporlarının dersleri bulduğu yerdir. Konuyu da sen yazarsın (`konu` sütunu); betik o adla bir konu **varsa onu seçer, yoksa oluşturur** ve dersi ona bağlar.

Bütün Strapi işlemleri `scripts/import-playlist.py` üzerinden yapılır (Python 3.10+ ve `pip install yt-dlp`). Windows'ta `py`, diğer sistemlerde `python3` kullan. Türkçe çıktı için `PYTHONIOENCODING=utf-8` ver.

## Kurulum ve güvenlik

- `STRAPI_URL`: Strapi kök adresi, sonunda `/api` olmadan. `STRAPI_TOKEN`: Strapi admin → Settings → API Tokens'tan alınan token. Betik ortam değişkenlerini, yoksa çalışılan klasördeki ve üst klasörlerdeki `.env` dosyasını okur.
- **Token'ı sohbete yazma**, komut satırına da düz metin olarak koyma. Bir dosyadan oku (`STRAPI_TOKEN="$(cat token.txt)"`) ya da kullanıcıdan ortam değişkenine koymasını iste.
- **Hedefi her zaman söyle.** Betik ilk satırda `🌐 Strapi: <adres>` basar ve localhost değilse `(UZAK SUNUCU)` yazar. Uzak sunucuya yazmak için `--yes` gerekir. Bunu yalnızca kullanıcı o sunucuya yazmayı bu konuşmada açıkça onayladıktan sonra ekle. Kullanıcı hangi ortamı istediğini söylemediyse yerel Strapi'yi öner.
- **Canlı sunucu: `--canli`.** Her komuta `--canli` eklenince betik `STRAPI_URL_PROD` (varsayılan `https://admin.ketalearn.cloud`) ve `STRAPI_TOKEN_PROD` ayarlarını kullanır ve `Canlı sunucu: …` yazar. Yerel ayarlarla (`STRAPI_URL`, `STRAPI_TOKEN`) karışmaz. Canlıya yazmak için yine `--yes` gerekir. `STRAPI_TOKEN_PROD` yoksa kullanıcıdan admin panelinde Full access bir API token oluşturup `.env`'e yazmasını iste.
- **Birden çok liste:** kullanıcı bir kurs için birkaç liste verdiyse sırayla `--fetch-only` ile tara. İlk temiz listede dur, diğerlerine bakma. Hiçbiri temiz değilse ya da temiz liste çok eksikse (ör. birkaç video), YouTube'da aynı sınıf ve ders için başka liste ara ve aynı kontrolden geçir. Seçimini ve sebebini kullanıcıya söyle.
- Bu repodaki `strapi/.env` gerçek bir veritabanını gösterebilir. Strapi'yi yerelde denemek için üst klasördeki `compose.yaml` ile Docker yığınını kullan; o kendi Postgres'ini kullanır.

## Akış

1. **İsteği netleştir.** Gerekenler: çalma listesi URL'si, hedef kurs ve ortam (yerel ya da canlı). Bir de derslerin yayında mı yoksa taslak (`--draft`) mı oluşturulacağı. Canlıda varsayılan taslaktır; yerelde yayında olabilir.

2. **Kursu bul.** Şu komutu çalıştır:
   ```
   py scripts/import-playlist.py --list-courses
   ```
   Kurslar slug, başlık ve ders sayısıyla listelenir. Kurs yoksa **sen oluşturma**. Kursun kapak görseli ve açıklaması zorunludur ve bunlar hocanın işidir. Kullanıcıya admin panelinde Course'u başlık, açıklama, kapak görseli ve slug ile oluşturmasını söyle; slug'ı da öner (ör. `9-sinif-kimya`). Kurs oluşunca devam et. Kursun **Konu (subject)** ve **Sınıf (grades)** alanları da dolu olmalı. Boşsa kurs ana sayfadaki konu ve sınıf filtrelerinde görünmez; kullanıcıya bunları admin panelinden seçmesini hatırlat.

3. **Listeyi oku.** Strapi'ye dokunmadan ham CSV'yi çıkar:
   ```
   py scripts/import-playlist.py --fetch-only --keep-titles --playlist "<URL>" --save-csv <çalışma>/ham.csv
   ```
   Çalışma klasörü olarak repo dışında bir klasör kullan (ör. oturumun scratchpad'i). CSV sütunları şunlardır: `url, raw_title, title, slug, description, metaTitle, metaDescription, keywords, embeddable, konu`.

   **Liste kuralı, her şeyden önce: listenin tamamı temiz değilse aktarma.** Betik her videonun sitede oynatılıp oynatılamayacağını (YouTube gömme izni) kontrol eder ve sonucu `embeddable` sütununa yazar (`evet` / `hayır` / `kaldırılmış` / `bilinmiyor`). Listede gizli ya da silinmiş video varsa onu da sayar.
   - **Tek bir video bile** sitede oynamıyorsa ya da gizli/silinmişse betik `⛔ BU LİSTE AKTARILAMAZ` der ve 2 koduyla çıkar. O zaman **dur.** Kullanıcıya kaç videonun, hangi sebeple sorunlu olduğunu söyle ve listenin reddedildiğini bildir. Videoları tek tek ayıklayıp kalanını aktarmayı **önerme**: yarım bir seri kursta delik bırakır. Aynı konular için bütün videoları oynayan başka bir liste bulmayı öner.
   - Betik bu kuralı aktarım sırasında da yeniden uygular ve Strapi'ye hiçbir şey yazmadan durur. Bu kuralı aşan bir seçenek yok.
   - Sorun çıkmazsa `✅ Liste aktarılabilir` der; 4. adıma geç.

   Mevcut bir kursun videolarını denetlemek için: `py scripts/import-playlist.py --check-course <kurs-slug>`.

4. **Başlıkları, alanları ve konuları yaz.** `ham.csv`'yi okuyup aynı sütunlarla `dersler.csv` yaz. Satır sırası, kurstaki ders sırasıdır. Kurallar aşağıda ("Başlık kuralları", "Konu kuralları" ve "Diğer alanlar"). Konuları yazmadan önce mevcut konulara bak: `py scripts/import-playlist.py --konular` her konuyu dersi, sınıfları ve ders sayısıyla listeler. Aynı konu için **mevcut adı aynen kullan**, yeni bir yazım uydurma.

5. **Planı onaylat.** Kullanıcıya bir tablo göster: sıra, YouTube başlığı (kısaltılmış), yeni başlık, slug ve konu. Ayrıca şunları ayrı ayrı listele:
   - oluşturulacak **yeni konular** (Strapi'de henüz olmayanlar),
   - konusuz bırakılan dersler (yazılıya hazırlık, karma genel tekrar vb.),
   - ders olmayıp çıkarmayı önerdiğin videolar (tanıtım, kanal duyurusu vb.),
   - sırasını değiştirmeyi önerdiğin videolar (ör. `GÜN 23`, `GÜN 22`'den önce geliyorsa),
   - emin olmadığın başlıklar.

   Kullanıcının düzeltmelerini CSV'ye işle. Onay gelmeden 6. adıma geçme.

6. **Kuru çalıştır.**
   ```
   py scripts/import-playlist.py --course <slug> --csv <çalışma>/dersler.csv --dry-run
   ```
   Her satır `oluşturulacak`, `mevcut ders bağlanıyor` ya da `zaten bu kursta` diye gelir; altında `🏷` ile konu işi yazar (`konu oluşturuldu`, `… konusuna bağlandı`, `zaten … konusunda`). Başlığın sonuna `(<kurs adı>)` eklenmişse o başlık başka bir derste zaten kullanılıyordur (ders başlıkları sitede tekil olmalı); başlığı farklılaştırmayı öner. `başka bir derse ait` hatası, o konu adının başka bir dersin (ör. Fen Bilimleri) konusu olduğunu söyler: bu kurs için konuya ayırt edici bir ad ver. Sonunda `0 hata` görmeden gerçek aktarıma geçme.

7. **Aktar.** 6. adımdaki komutu `--dry-run` olmadan çalıştır. Taslak istendiyse `--draft` ekle; uzak sunucuda, onay alındıysa `--yes` ekle. Betik aynı listeyi ikinci kez çalıştırınca derse dokunmaz, `zaten bu kursta` der. Yarıda kalan bir aktarımı aynı komutla güvenle sürdürebilirsin.

8. **Teslim et.** Kullanıcıya şunları ver:
   - kaç dersin oluşturulduğu, kaçının bağlandığı, kaçının atlandığı,
   - oluşturulan yeni konular ve konusuz kalan dersler,
   - çıkarılan videolar,
   - admin linki (`<STRAPI_URL>/admin/content-manager/collection-types/api::lesson.lesson`),
   - hocanın bakması gerekenler: taslaklar, açıklaması zayıf dersler.

## Başlık kuralları

Başlık, dersin **konusunu** söyler; kanalın, sınıfın ya da yayın takviminin bilgisini değil.

- **At:** kanal ve öğretmen adları (`Zeduva`, `📕Zeduva Kimya`, `Yavuz KABUL`); sınıf, ders ve müfredat etiketleri (`9.SINIF KİMYA`, `YENİ MÜFREDAT 2025`); ünite, tema ve gün işaretleri (`1.ÜNİTE`, `2. TEMA`, `GÜN-4`, `GÜN 12`). Bunların hepsini kurs zaten söylüyor. Ayrıca `+ PDF`, emojiler, `📌` sonrası her şey, başlıktaki sıra numaraları (`1)`, `#3`) ve yıllar da gider.
- **Tür bilgisini koru, sonda ve sade yaz:** `SORU ÇÖZÜMÜ` → `… – Soru Çözümü`, `GENEL TEKRAR` / `tam tekrar` → `… – Genel Tekrar`, `Yazılıya Hazırlık` kalır. Aynı konunun anlatımı ile soru çözümü iki ayrı derstir; başlıkları da farklı olmalı.
- **Büyük harfi düzelt:** tamamen büyük harfli kelimeleri Türkçe kurallarla düzelt (`İ/ı` ayrımına dikkat). İlk kelime ve özel adlar büyük, bağlaçlar küçük olsun: `Polar ve Apolar Moleküller`. Kısaltmalar ve bilim adları olduğu gibi kalır: `PDF` dışında `DNA`, `London Kuvvetleri`, `Lewis Yapısı`.
- **Soru biçimindeki başlıklar** olduğu gibi kalabilir (`İyonik Bağ Nasıl Oluşur?`), ama şaka ya da tıklama yemi olanları konuya çevir: `İyonlaşma Enerjisi Bitmiştir` → `İyonlaşma Enerjisi`, `Elektronegatiflik mi? O ne?` → `Elektronegatiflik`. Emin değilsen 5. adımda sor.
- **Uzunluk:** 60 karakteri geçmesin. Konuyu uydurma ya da genişletme; başlıkta olmayan bir alt konuyu ekleme.
- **Ders olmayan videolar** (kanal tanıtımı, "bu yıl ne bekliyor", canlı yayın duyurusu) için satırı silmeyi öner, kendiliğinden silme.
- `--keep-titles` olmadan okuduysan `title` sütunu betiğin kaba temizliğidir. Yine de her satırı `raw_title`'a bakarak yeniden yaz.

## Konu kuralları

`konu` sütunu, dersin MEB programındaki **konusunun** adıdır: ünitenin altındaki konu başlığı. Bir konu birçok dersi kapsar; ders başlığı değildir.

- **Örnek (8. sınıf matematik):** `Tam Kare Pozitif Tam Sayılar ve Karekökleri`, `Kareköklü Bir İfadeyi a√b Şeklinde Yazma` ve `Kareköklü İfadelerde Çarpma ve Bölme İşlemi` derslerinin üçünün de konusu `Kareköklü İfadeler`'dir.
- **Mevcut ada uy:** Strapi'de o konu zaten varsa adını aynen yaz (büyük/küçük harf ve Türkçe karakter farkı sorun değil, betik slug üzerinden eşler; ama yazımı değiştirme). Aynı konu farklı sınıflarda geçiyorsa (ör. `Gazlar` 10. ve 11. sınıf kimyada) aynı adı kullan: betik konuya yeni sınıfı ekler.
- **Bir konu tek bir derse aittir.** Konu adları dersler arasında tekildir. Fen Bilimleri ile Biyoloji'de benzer konular varsa farklı adlar seç (`Biyoçeşitlilik` fende, biyolojide `Canlıların Sınıflandırılması` gibi).
- **Birden çok konu:** bir ders birkaç konuyu kapsıyorsa (ünite değerlendirme soruları gibi) adları noktalı virgülle ayır: `Doğrusal Denklemler;Eşitsizlikler`.
- **Konusuz bırak:** yazılıya hazırlık, dönem sonu genel tekrarı, deneme sınavı çözümü gibi birçok üniteyi karıştıran derslerde hücreyi boş bırak. Tek bir konunun tekrarı ya da soru çözümü (`Gazlar – Genel Tekrar`) o konuya bağlanır.
- **Ad biçimi:** MEB'deki yazımı kullan, ilk harfler büyük, en çok ~50 karakter: `Kimyasal Tepkimelerde Hız`, `Canlılarda Üreme, Büyüme ve Gelişme`. Sınıf ya da ders adı ekleme.

Yeni konu oluştuğunda betik ona kursun dersini (subject) ve sınıflarını yazar. Kursun dersi seçili değilse konu derssiz oluşur ve betik uyarır; önce kursu düzelttir.

### Daha önce aktarılmış derslere konu eklemek

Kurstaki dersleri yeniden oluşturmadan konularına bağlamak için `konu` sütunu doldurulmuş CSV ile:

```
py scripts/import-playlist.py --konusuz                                   # hangi derslerin konusu yok
py scripts/import-playlist.py --konu-ata --course <slug> --csv <dosya> --dry-run
py scripts/import-playlist.py --konu-ata --course <slug> --csv <dosya>
```

`--konu-ata` dersleri video adresinden eşler, yani aynı videolar başka bir kursta da olsa aynı CSV işe yarar. `--csv` bir klasör de olabilir (ör. `../content/ders-listeleri`, strapi klasörünün dışında): içindeki bütün listeler okunur. Uzak sunucuda `--yes` (ve canlı için `--canli`) gerekir. Normal aktarım da aynı işi yapar: `zaten bu kursta` olan derslerin konusu eksikse bağlar.

## Diğer alanlar

- **slug:** boş bırakırsan `<kurs-slug>-<başlık-slug>` olur; bu genellikle doğrudur. Kurs içinde iki başlık aynı slug'a düşecekse (`… Soru Çözümü` dersleri gibi) farklı olduklarını kontrol et.
- **description** (zorunlu): 1–2 cümlelik Türkçe özet. Videonun başlığından ve kursundan çıkar; videoda olmayan içerik vaat etme. Örnek: `9. sınıf kimya dersinde atom modellerinin tarihsel gelişimi ve atomun yapısı anlatılıyor.` Soru çözümü dersleri için: `… konusunda soru çözümü; PDF video açıklamasında.` (yalnızca başlıkta `PDF` varsa).
- **metaTitle:** en çok 60 karakter. Önce `<başlık> | <kurs adı> | KetaLearn` dene; sığmazsa `<başlık> | KetaLearn`.
- **metaDescription:** 120–155 karakter. Description'dan türet; sonunda bir eylem çağrısı olabilir (`Ücretsiz izle, quizle pekiştir.`).
- **keywords:** virgülle 3–6 terim: konu, kurs, sınıf ve ders, `KetaLearn`.
- Boş bıraktığın SEO alanlarını betik kendisi doldurur. Ama kendi yazdığın değerleri sınırlar içinde tut: betik uzunlukları denetlemez.

CSV'yi yazmak için küçük bir Python betiği kullan (`csv` modülü, UTF-8). Elle tırnaklama yapma: başlıklarda virgül ve soru işareti olur.
