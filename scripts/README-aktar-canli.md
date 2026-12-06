# Ders listeleri (YouTube → canlı kurslar)

Her `<kurs-slug>.csv` dosyası bir kursun aktarıma hazır ders listesidir: video adresi, sitede görünecek başlık, açıklama ve SEO alanları. Satır sırası kurstaki ders sırasıdır. Bütün videoların sitede oynatılabildiği (YouTube gömme izni açık, gizli ya da silinmiş video yok) aktarım anında yeniden kontrol edilir.

Canlıya aktarmak için `aktar-canli.py` kullanılır (talimatlar dosyanın başında).

**Konular:** `konu` sütunu her dersin MEB konusudur (birden çoksa `;` ile ayrılır, yazılıya hazırlık gibi karma derslerde boştur). Aktarım sırasında o adla bir konu varsa seçilir, yoksa kursun dersi ve sınıfıyla oluşturulur; ders konuya bağlanır. Daha önce aktarılmış derslerin konuları için: `py scripts/import-playlist.py --konu-ata --course <kurs-slug> --csv content/ders-listeleri` (önce `--dry-run`). 16 listede 495 dersin 447'sinin konusu var.

## Hazırlık: 30 Kasım 2026

Her kurs için verilen listeler sırayla tarandı; **ilk temiz listede durulup** diğerlerine bakılmadı. Bir liste, tek bir video bile sitede oynamıyorsa ya da gizli/silinmişse reddedildi.

| Kurs                   | Seçilen liste                                            | Ders | Reddedilen listeler                                          |
| ---------------------- | -------------------------------------------------------- | ---- | ------------------------------------------------------------ |
| 8. Sınıf Matematik     | CAN MATEMATİK: MEB ders kitabı çözümleri (2024-25)       | 46   | —                                                            |
| 7. Sınıf Matematik     | tonguç 7. Sınıf: tonguçCUP 2025-26                       | 32   | —                                                            |
| 6. Sınıf Matematik     | tonguç 6. Sınıf: Konu Anlatımı 2026-27 (seri sürüyor)    | 10   | —                                                            |
| 5. Sınıf Matematik     | Hız Yayınları: 5. Sınıf Matematik, Yeni Müfredat 2024-25 | 33   | (ilk liste temizdi ama 9 videoyla çok eksikti; bkz. not)     |
| 5. Sınıf Fen Bilimleri | Hız Yayınları: Konu Anlatımı, Soru Çözümü                | 12   | —                                                            |
| 6. Sınıf Fen Bilimleri | Derslike                                                 | 18   | Benim Hocam (10 video oynamıyor), tonguç (2 gizli video)     |
| 7. Sınıf Fen Bilimleri | Hız Yayınları: Lightboard ile Ders                       | 44   | Hız Yayınları kısa liste (3 gizli video)                     |
| 8. Sınıf Fen Bilimleri | Derslike                                                 | 22   | Benim Hocam (19 video oynamıyor), tonguç LGS (3 gizli video) |
| 9. Sınıf Kimya         | Celal Hoca ile Kimya: Maarif Model 2025-26               | 44   | —                                                            |
| 10. Sınıf Kimya        | Sinan İhtiyaroğlu: Maarif Model 2026-27                  | 26   | —                                                            |
| 11. Sınıf Kimya        | Celal Hoca ile Kimya: 2025                               | 59   | Celal Hoca 2027 (2 gizli video)                              |
| 12. Sınıf Kimya        | Kimya Adası: 2026-27 (AYT kampı)                         | 36   | —                                                            |
| 9. Sınıf Biyoloji      | Selin Hoca: Maarif Modeli                                | 20   | —                                                            |
| 10. Sınıf Biyoloji     | Selin Hoca: Maarif Modeli                                | 20   | Seda Hoca (1 gizli video)                                    |
| 11. Sınıf Biyoloji     | Selin Hoca: Detaylı Konu Anlatımı                        | 41   | Dr.Biyoloji (35 video oynamıyor)                             |
| 12. Sınıf Biyoloji     | Selin Hoca: Detaylı Konu Anlatımı                        | 32   | —                                                            |

Toplam **495 ders**. Yerel Strapi'ye bütünüyle aktarılarak denendi: 0 hata.

### Notlar

- **5. sınıf matematik:** sıradaki ilk liste (Partikül, 2026-27) temizdi ama yalnızca 9 video içeriyordu; serinin başı. Yeni müfredatın tamamını kapsayan ikinci temiz liste (Hız Yayınları, 33 video) seçildi.
- **6. sınıf matematik:** ilk liste (tonguç) güncel müfredatta ama şimdilik 10 video; kanal ekledikçe güncellemek gerekecek. Daha uzun temiz alternatif (Çopur Hoca, 31 video) 2023 tarihli, yani eski müfredat.
- **Ters sıralı listeler:** 5, 6 ve 7. sınıf matematik listeleri YouTube'da en yeni video başta gelecek şekilde sıralı. Müfredat sırasına çevrildi.
- **9. sınıf kimya:** "İyonik Bağ" dersi kanalın sırasına uygun olarak "Metalik Bağ"ın arkasına alındı.
- **12. sınıf kimya:** 2 video ders olmadığı için çıkarıldı: müfredat tanıtımı ve motivasyon videosu.
- **Tekrarlanan başlıklar:** birden çok kursta geçen 20 başlığa kurs adı eklendi, ör. "Fotosentez (10. Sınıf Biyoloji)". Ders başlıkları sitede tekil olmak zorunda.

## Canlıya aktarmadan önce yapılacaklar

1. **API token:** Strapi admin → Settings → API Tokens → _Full access_ bir token oluşturun ve `.env` dosyasına `STRAPI_TOKEN_PROD=...` olarak yazın.
2. **Dersler (subject):** canlıda yalnızca Matematik, Fizik, İngilizce ve Kimya var. **Fen Bilimleri** ve **Biyoloji** derslerini ekleyin.
3. **Kurslar:** aşağıdakileri admin panelinde oluşturun (başlık, slug, açıklama, kapak görseli, ders ve sınıf). Slug tam olarak tablodaki gibi olmalı.

   | Slug                          | Başlık                 | Ders          | Sınıf | Durum                           |
   | ----------------------------- | ---------------------- | ------------- | ----- | ------------------------------- |
   | `8-sinif-matematik-tum-donem` | 8. Sınıf Matematik     | Matematik     | 8     | silinmiş, yeniden oluşturulmalı |
   | `7-sinif-matematik-tum-donem` | 7. Sınıf Matematik     | Matematik     | 7     | var, eski dersleri silinmeli    |
   | `6-sinif-matematik`           | 6. Sınıf Matematik     | Matematik     | 6     | var, eski dersleri silinmeli    |
   | `5-sinif-matematik`           | 5. Sınıf Matematik     | Matematik     | 5     | var, eski dersleri silinmeli    |
   | `5-sinif-fen-bilimleri`       | 5. Sınıf Fen Bilimleri | Fen Bilimleri | 5     | yeni                            |
   | `6-sinif-fen-bilimleri`       | 6. Sınıf Fen Bilimleri | Fen Bilimleri | 6     | yeni                            |
   | `7-sinif-fen-bilimleri`       | 7. Sınıf Fen Bilimleri | Fen Bilimleri | 7     | yeni                            |
   | `8-sinif-fen-bilimleri`       | 8. Sınıf Fen Bilimleri | Fen Bilimleri | 8     | yeni                            |
   | `9-sinif-kimya`               | 9. Sınıf Kimya         | Kimya         | 9     | yeni                            |
   | `10-sinif-kimya`              | 10. Sınıf Kimya        | Kimya         | 10    | yeni                            |
   | `11-sinif-kimya`              | 11. Sınıf Kimya        | Kimya         | 11    | yeni                            |
   | `12-sinif-kimya`              | 12. Sınıf Kimya        | Kimya         | 12    | yeni                            |
   | `9-sinif-biyoloji`            | 9. Sınıf Biyoloji      | Biyoloji      | 9     | yeni                            |
   | `10-sinif-biyoloji`           | 10. Sınıf Biyoloji     | Biyoloji      | 10    | yeni                            |
   | `11-sinif-biyoloji`           | 11. Sınıf Biyoloji     | Biyoloji      | 11    | yeni                            |
   | `12-sinif-biyoloji`           | 12. Sınıf Biyoloji     | Biyoloji      | 12    | yeni                            |

4. **5, 6 ve 7. sınıf matematiğin eski dersleri:** Content Manager → Lesson → Filters → slug _starts with_ `<kurs-slug>-` ile süzüp silin. Betik, kursta listede olmayan ders görürse o kursu atlar.
5. **Durumu kontrol edin:** `py content/ders-listeleri/aktar-canli.py --sadece-kontrol`, sonra aktarın: `py content/ders-listeleri/aktar-canli.py`.

Dersler yayında oluşturulur. Kurs taslaksa sitede görünmez; kapak görselini ekleyip kursu yayınladığınızda dersleriyle birlikte görünür.
