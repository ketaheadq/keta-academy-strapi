# Keta – ürün notları

## Yapılacaklar listesi

_Güncelleme: 29 Kasım 2026._

1. **Gelişim grafiği:** öğrencinin denemelerini zaman içinde gösteren grafik. Ayrıntılar aşağıda.
2. **Reklam:** siteyi duyurmak için reklam (Instagram, Google). Reklam içeriği ekipten gelecek.
   - Reklamın götüreceği bir sayfa gerekiyor; en uygunu ücretsiz deneme ve rapor.
   - Hangi adımda kaç kişi kaldığı ölçülmeli: siteye gelen → deneme çözen → rapor alan → WhatsApp'tan yazan.
3. **OpenRouter yerine Gemini:** Gemini'ye bakiye yüklendi; OpenRouter kalkacak.
   - Deneme raporu yorumları bugün OpenRouter'dan geliyor (`src/deneme/ai.ts`, `OPENROUTER_API_KEY`, `AI_MODEL`). Bu Gemini API'sine taşınacak.
   - Blog kapak görselleri: `create-blog.py`'nin yapay zekâ görsel seçeneği bugün OpenAI istiyor. Gemini'nin görsel modeline geçirilebilir; Openverse stok fotoğrafları genel ve kalitesi değişken.
   - Anahtar `.env` dosyasına `GEMINI_API_KEY` olarak yazılacak; sohbete yazılmayacak. Canlı sunucunun ortam değişkenlerine de eklenmeli.
4. **30 blog yazısını yayınla.** Markdown dosyaları depodan silindi (5 Aralık 2026); son hâlleri git geçmişinde `a186826` commit'inde, `content/blogs/` ve `content/images/`.
   - Canlıda hangi sayfa slug'ının kullanılacağını kontrol et. Hepsinde `demo-yazilar` yazıyor; bu yerel demo sayfası.
   - Tarih içeren yazıları (YKS 2027, Erasmus 2027, Türkiye Bursları, LGS 2027) resmî kaynaklarla doğrula.
   - Kapak görselleri: Gemini ile üret ya da stok görsel için kısa arama sorguları yaz. Uzun `imageQuery` sonuç vermiyor.
   - Kaç yazının "popüler" (`isPopular`) olacağına karar ver; şu an 9 tane.
   - Bunun için bir blog skill'i yazılabilir.
   - Yerel deneme yapıldı: "Sınav Kaygısıyla Başa Çıkma" yerel sitede düzgün görünüyor.
5. **Frontend PR'ını merge et** (`quiz-images-and-optional-subject`). Görselli quizler ve konusu olmayan kurs düzeltmesi bunda.
6. **Canlıda ilk içerik:** playlist-aktar ve quiz-yazari'yı canlı Strapi'de çalıştır. Admin panelinden bir API token gerekiyor.

## Ayrıntılar

### Gelişim grafiği

_Karar: 29 Kasım 2026. Şimdi değil, sıradaki iş._

Öğrencinin denemelerini zaman içinde yan yana gösteren grafik. Tek rapor bir fotoğraf; birkaç deneme yan yana bir hikâye anlatır.

- Toplam net ve puanın denemeden denemeye değişimi (ör. 48 → 55 → 61 net).
- Konu bazında değişim: en çok gelişen ve geride kalan konular.
- Hem öğrenci ve veli raporunda hem de okul sunumunda kullanılacak.
- Başlamadan önce: deneme sonuçlarının ve rapor verisinin bugün nasıl tutulduğuna bak (öğrenciye bağlı sonuçlar, konu bazlı analiz).

## Konuşulan fikirler (karar verilmedi)

- **Eksik kapatma döngüsü:** rapor → kişisel telafi planı (videolar + mini quiz) → 1–2 hafta sonra kontrol testi → "konu kapandı".
- **Haftalık veli özeti:** WhatsApp ya da e-posta ile kısa haftalık ilerleme mesajı.
- **Sınıf ısı haritası:** okul sunumu için; öğrenciler × konular, renkli tablo.
- **Paylaşılabilir sonuç kartları:** Instagram için ("+13 net" gibi).
- **Aylık ücretsiz Keta denemesi:** Instagram'dan deneme → rapor → özel ders hunisi.
