---
name: quiz-yazari
description: KetaLearn ders quizi yazar ve yayınlar. Use when asked to create, write, add, fix or publish a quiz for one or more lessons ("quiz oluştur", "derse quiz ekle", "bu kursun derslerine quiz yaz", "lesson quiz"). Reads the lesson from Strapi, pulls the video's Turkish YouTube captions as a transcript, writes multiple-choice and true/false questions with explanations based on what the video teaches, validates them, publishes the quiz and links it to the lesson.
---

# KetaLearn quiz yazarı

Bir dersin videosuna göre kısa bir quiz yazar, Strapi'de **yayınlar** ve derse bağlarsın. Quiz, sitede dersin altındaki **Quiz Çöz** butonuyla açılır. Öğrenci giriş yapmış olmalıdır. Sonuç sunucuda puanlanır; geçme sınırı %70'tir. Doğru şık ve çözüm öğrenciye cevap verilene kadar gösterilmez.

Bütün işlemler `scripts/quiz.py` ile yapılır (Python 3.10+, transkript için `pip install yt-dlp`). Windows'ta `py`, diğer sistemlerde `python3` kullan ve `PYTHONIOENCODING=utf-8` ver. Aşağıda `Q` şu anlama gelir: `py <skill>/scripts/quiz.py`.

## Kurulum ve güvenlik

- `STRAPI_URL` ve `STRAPI_TOKEN`, `playlist-aktar` ile aynıdır: ortam değişkeni ya da `.env`. Token'ı sohbete ve komut satırına düz yazma; bir dosyadan oku.
- Betik ilk satırda hedefi basar (`🌐 Strapi: …`). Uzak sunucuya yazmak için `--yes` gerekir. Bunu yalnızca kullanıcı o sunucuyu bu konuşmada açıkça onayladıysa ekle. Ortam belirtilmediyse yereli öner.

## Akış

1. **İsteği netleştir.** Hangi ders ya da dersler: tek ders, birkaç ders ya da "kursun quizi olmayan dersleri". Hangi ortam. Kullanıcı belirtmediyse varsayılanlar şunlardır, ne seçtiğini tek satırda söyle:
   - ders başına **8 soru**: 6 çoktan seçmeli (4 şık) ve 2 doğru/yanlış,
   - zorluk karışık: yaklaşık 3 kolay, 4 orta, 1 zor.

2. **Dersleri bul.**
   ```
   Q dersler --course <kurs-slug>
   ```
   Her dersin slug'ını, başlığını ve quizi olup olmadığını listeler. Kurs slug'ını bilmiyorsan `py scripts/import-playlist.py --list-courses` kullan.

3. **Dersi ve transkripti oku.** Çalışma klasörü olarak repo dışında bir klasör kullan (ör. scratchpad'de `quiz/`).
   ```
   Q ders <ders-slug> --transkript <çalışma>/<ders-slug>.txt
   ```
   Ders başlığı, açıklaması, videosu ve varsa mevcut quizi gelir. Transkript, YouTube'un **otomatik Türkçe altyazısından** çıkarılır.
   - Uzun bir ders 8–10 bin kelime tutar. Önce konunun anahtar terimlerini ara (ör. `Dalton`, `Thomson`, `absorpsiyon`), sonra o bölümleri bağlamıyla oku. Gerekirse bütün metni parça parça oku.
   - Otomatik altyazıda özel adlar ve terimler bozuk gelir: `Daltın` → Dalton, `Cedwick` → Chadwick, `Marif` → Maarif. Bunları kendi bilginle düzelt.
   - Selamlaşma, sohbet, reklam, "Instagram'ı takip edin" gibi kısımlar ders içeriği değildir; soru yapma.
   - **Altyazı yoksa** betik bunu söyler. O zaman quizi ders başlığına, açıklamasına ve o sınıfın müfredat bilgisine göre yaz. Kullanıcıya videonun içeriğine bakılamadığını söyle ve soruları dersin başlığının kapsadığı temel bilgilerle sınırlı tut.

4. **Soruları yaz.** `<çalışma>/<ders-slug>.json` dosyasına yaz; biçim ve kurallar aşağıda. Sorular videonun **gerçekten anlattığı** bilgiye dayanmalı. Videoda geçmeyen ama konunun temeli olan bir bilgi soracaksan, müfredatta olduğundan emin ol.

5. **Her cevabı doğrula.** Her soru için bağımsız olarak kontrol et:
   - işaretlenen şık gerçekten doğru mu,
   - başka bir şık da savunulabilir mi,
   - açıklama doğru şıkla tutarlı mı.

   Hesap gerektiren soruları Python ile hesapla. Transkriptte hocanın söylediğiyle bilimsel doğru çelişirse bilimsel doğruyu kullan ve kullanıcıya not düş.

6. **Denetle.**
   ```
   Q kontrol <dosya>
   ```
   Soru sayısını, şık kurallarını ve doğru şık dağılımını denetler. Doğru şıklar hep aynı harfteyse karıştır.

7. **Göster ve yayınla.** Kullanıcıya soruları kısa bir listeyle göster: soru, doğru cevap, zorluk. Ardından yayınla:
   ```
   Q gonder <dosya>
   ```
   Kullanıcı "önce bakayım" dediyse onay bekle. "Yayınla" dediyse ya da birden fazla ders için toplu iş istediyse, ilk quizi gösterip onay aldıktan sonra kalanları aynı tarzda yazıp yayınla.
   - `gonder` quizi oluşturur, yayınlar ve derse bağlar. Yayındaki ders yayında, taslak ders taslak kalır.
   - Dönen `quizDocumentId` dosyaya yazılır. Aynı dosyayı tekrar göndermek **aynı quizi günceller**, yeni quiz açmaz.
   - Dersin zaten başka bir quizi varsa betik durur. O quizin üzerine yazmak (`--uzerine-yaz`) için kullanıcıya sor. Mevcut sorular `Q ders <slug>` ile görünür; doğru cevaplar API'de gizli olduğu için görünmez.

8. **Teslim et.** Her ders için soru sayısını ve admin linkini (betik basar) ver. Sitede görünmesi 5 dakikayı bulabilir, çünkü site Strapi verisini önbellekte tutar. Toplu işte bir özet tablosu ver: ders, soru sayısı, transkript var/yok.

## quiz.json biçimi

```json
{
  "lesson": "9-sinif-kimya-maarif-atom-modelleri",
  "title": "Atom Modelleri Quizi",
  "description": "Dalton'dan Bohr'a atom modellerini 8 soruyla pekiştir.",
  "questions": [
    {
      "type": "multipleChoice",
      "text": "İlk bilimsel atom modeli kabul edilen ve atomu bilardo topuna benzeten model hangisidir?",
      "options": ["Thomson atom modeli", "Dalton atom modeli", "Rutherford atom modeli", "Bohr atom modeli"],
      "correct": 1,
      "explanation": "Dalton atom modeli gözleme dayandığı için ilk bilimsel modeldir; Dalton atomları bilardo topuna benzetir."
    },
    {
      "type": "trueFalse",
      "text": "Dalton atom modelinde atomun içinde proton, nötron ve elektron bulunduğu belirtilir.",
      "correct": false,
      "explanation": "Dalton atom altı tanecikleri gözlemleyemezdi; modelinde bunlar yoktur."
    }
  ]
}
```

- `lesson`: dersin slug'ı. `title`: `<Ders başlığı> Quizi`. `description`: tek cümle.
- `multipleChoice`: `options` 3–5 şık (varsayılan 4). `correct` doğru şıkkın **0'dan başlayan** sırasıdır.
- `trueFalse`: `correct` true ya da false. Şıklar (Doğru/Yanlış) otomatik eklenir.
- `text` ve `explanation` düz metindir. Paragraf için boş satır bırak. Markdown ve HTML kullanma; sitede düz yazı görünür.
- `quizDocumentId`'yi elle yazma; `gonder` ekler.
- `image` (isteğe bağlı): sorunun görseli; yol, JSON dosyasına göredir (png, jpg, webp ya da svg; en çok 5 MB). Görsel, sitede soru metninin altında görünür ve sonuç ekranındaki soru incelemesinde tekrar gösterilir. `imageAlt` görseli olan soruda zorunludur.
- `imageFile`'ı elle yazma: `gonder` görseli yükleyip buraya yazar. Dosya ve `imageAlt` değişmedikçe aynı görsel yeniden yüklenmez.

## Görselli sorular

Görsel, soruyu **çözmek için gerekiyorsa** eklenir: diyagram, şema, grafik, deney düzeneği, orbital kutuları, periyodik tablo kesiti gibi. Süs olsun diye görsel koyma. Görselli sorular quizin bir kısmı olsun (8 sorunun 3–5'i gibi); konu görsele elverişli değilse hiç koyma.

- **Çiz, kopyalama.** Görseli SVG olarak kendin çiz; videodan, kitaptan ya da internetten görüntü alma. Benzer diyagramları üreten küçük bir Python betiği yaz (aynı kutu boyu, renk ve yazı tipi), böylece görseller birbirine benzer. Çalışma klasöründe dur, repoya koyma.
- **SVG kuralları:** beyaz arka plan (`<rect width="100%" height="100%" fill="#ffffff"/>`), `width`/`height`/`viewBox` tanımlı, yazılar `font-family="Arial, Helvetica, sans-serif"`. Alt/üst simgeler için `₇`, `²` gibi Unicode karakterleri değil `<tspan dy>` kullan; bazı ortamlarda bozuk görünür. Genişlik 300–800 piksel arası, yazılar en az 16 px.
- **Cevabı görselde verme.** Görsel soruyu taşır, cevabı söylemez: "Hund kuralına uymaz" gibi etiket ya da işaret koyma. Doğru/yanlış sorularında da görsel tek başına cevabı ele vermemeli.
- **Bak ve düzelt.** Yüklemeden önce görselleri bir HTML sayfasında yan yana açıp ekran görüntüsüyle kontrol et: taşan ya da üst üste binen yazı, bozuk karakter, metinle çelişen sayı. Yerel dosya tarayıcıda açılmazsa klasörü `py -m http.server <port> --bind 127.0.0.1` ile sun, işin bitince sunucuyu kapat.
- **imageAlt:** görseli göremeyen biri için soruyu çözülebilir kılacak kadar ayrıntılı yaz (hangi kutuda kaç ok, hangi yönde gibi), ama cevabı söyleme.
- **Doğrula:** görseldeki her sayıyı metinle karşılaştır; elektron, kenar, ölçü sayılarını say. Görsel ile metin çelişiyorsa soruyu yayınlama.

## Soru yazma kuralları

- **Tek doğru cevap.** Çeldiriciler aynı dersten, akla yatkın ama açıkça yanlış olsun. Örneğin Thomson sorusunda "Altın levha deneyi" iyi bir çeldiricidir, çünkü Rutherford'a aittir.
- **Şıklar:** benzer uzunlukta ve aynı türde olsun (hepsi model adı, hepsi kavram gibi). `A)` gibi harf yazma; "Hepsi" ve "Hiçbiri" kullanma. Doğru şık konumları dengeli dağılsın.
- **Soru kökü** tek başına anlaşılır olmalı. "Videoda hocanın dediğine göre…" gibi videoya atıf yapma. Olumsuz kök (`hangisi yanlıştır`) en çok bir soruda olsun ve `yanlıştır` kelimesi açıkça yazılsın.
- **Seviye:** dersin sınıfına uygun olsun; terimler hocanın kullandığı terimler olsun (ör. Maarif Modeli dersinde "absorpsiyon/emisyon"). Ezber tarih ve isim sorularını sınırlı tut, kavramı soran sorulara ağırlık ver: neden, hangi gözleme dayanır, ne fark eder.
- **Doğru/yanlış soruları** yaygın bir yanılgıyı yoklasın, kelime oyunu olmasın. İki tarafı da olan cümle kurma ("X'tir ve Y'dir"); yalnızca biri yanlışsa öğrenci yanılır.
- **Açıklama** 1–2 cümle olsun: doğru cevabın neden doğru olduğunu söyle, gerekiyorsa en güçlü çeldiricinin neden yanlış olduğunu ekle. Öğrenci yanlış yaptığında bunu okuyacak.
- **Tekrar, soru çözümü ve yazılı provası dersleri** birden çok konuyu kapsar. Soruları transkriptte en çok yer kaplayan konulardan dağıt.
