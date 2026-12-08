# 🎓 Keta Academy - Strapi Backend

A high-performance Strapi 5 backend for Keta Academy, managing courses, interactive quizzes, and student learning progress.

---

## 🚀 Deployment (Docker & Ubuntu)

This project is optimized for deployment on Ubuntu servers using Docker Compose with a Supabase PostgreSQL backend.

### Standard Production Workflow

To deploy updates or perform a first-time setup:

1. **Build and start:** Run `docker compose up -d --build`.
2. **Fresh build without cache:** Run `docker compose build --no-cache`, then `docker compose up -d`.

### Advanced Operations

- **View Logs**: `docker compose logs -f`
- **Stop Services**: `docker compose down`
- **Shell Access**: `docker exec -it strapi sh`

---

## �️ Local Development

If you prefer to run Strapi natively for development:

1. **Install Dependencies**: Run `yarn install`.
2. **Environment Setup**:
   Copy `.env.example` to `.env` and fill in your Supabase and Cloudinary credentials.
3. **Run Dev Server**: Run `yarn run develop`.

---

## ️ Security & Performance

We prioritize security through several layers:

- **Non-Root Execution**: The Docker container runs under a dedicated `strapi` user rather than `root`.
- **Privilege Limitation**: `no-new-privileges:true` is set to prevent escalation attacks.
- **Resource Guarding**: CPU and Memory limits are enforced via Docker Compose to prevent server lockups.
- **Dependency Isolation**: Production builds are pruned of development tools and compilers.
- **Health Monitoring**: Integrated Docker healthchecks monitor service availability.

### 🔒 Vulnerability Management

_Current Status: Maintenance ongoing._
As with all large Node.js projects, dependencies are regularly audited.

- **Internal Audit**: Run `yarn audit` locally to see details.
- **Automated Fixes**: We use `yarn audit fix` during the build pipeline where safe.

---

## ️ Roadmap & TODOs

### 🎯 High Priority

- [ ] **Automated Backups**: Implement daily scripts to back up the Supabase DB and local uploads.
- [ ] **Sentry Integration**: Add error tracking for the production environment.
- [ ] **Cache Layer**: Implement Redis for faster API responses on heavy course endpoints.

### ⚙️ Improvements

- [ ] **Unit Tests**: Add Jest suites for custom controllers and services.
- [ ] **Media Optimization**: Configure automated WebP conversion for all uploads via Cloudinary.
- [ ] **CI/CD Pipeline**: Set up GitHub Actions to auto-deploy to Ubuntu server on push to `main`.

### 🛠️ Maintenance

- [ ] **Dependency Update**: Keep Strapi 5 and its plugins on the latest stable versions. Versions, the last update and the procedure: [docs/VERSIONS.md](docs/VERSIONS.md).
- [ ] **Log Analytics**: Integrate with a logging service (like ELK or BetterStack) for better Ubuntu server monitoring.

---

<sub>🎓 Built for Keta Academy | Managed by Docker</sub>

---

## 📝 Deneme sınavları

Free mock exams that open a detailed report in exchange for a phone number. The PDF report opens on the site as soon as it is ready (usually within a minute), the request lands in the teacher's call list, and the teacher calls to discuss it. Plan: "KetaLearn – Deneme Sınavları Geliştirme Notu".

### Content types (admin panel)

| Type                   | What it holds                                                                                                                                                                                                                                                |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Konu**               | Topic names from the MEB curriculum (pick from this list, don't type free text). Linked to a Subject, Grades and the lesson videos that teach it (`Ders videoları`).                                                                                         |
| **Deneme Sınavı**      | Title, slug, description, exam type (LGS/TYT/AYT/Okul), grade, subject, topics, duration, featured flag, questions, SEO. Draft & publish.                                                                                                                    |
| ↳ **Soru** (component) | Text, image, options (A, B, C, D, E in order), correct option, difficulty, topic, solution.                                                                                                                                                                  |
| **Sınav Sonucu**       | Answers, correct/wrong/blank, net, per-topic rates, source (UTM), anonymous session id.                                                                                                                                                                      |
| **Rapor Talebi**       | The call list: name, phone, relation, status, report link, net, weakest topics, source, consents, call notes, AI comment JSON (`Yapay zeka yorumu`, editable), optional teacher's note (`Hoca notu`), AI and e-mail errors, how often the report was opened. |
| **Anasayfa Slaytı**    | Home page slides: image, title, text, button text, link, order, active.                                                                                                                                                                                      |

Existing content types are unchanged; the new types point to them (one-way relations).

### Flow

1. `GET /api/denemeler`, `GET /api/denemeler/:slug` — list and exam page. Questions are sent **without** the answer key, solutions or topics.
2. `POST /api/denemeler/:slug/sonuc` — scores the exam on the server. Returns correct/wrong/blank/net and a result key; per-topic results stay locked.
3. `POST /api/denemeler/rapor-talebi` — name + phone + relation + report consent (+ optional call consent) unlock the report. Max 3 requests per number per day.
4. In the background: wrong and blank questions (text, options, the student's answer, correct answer, solution) + weakest 2–3 topics → videos (lessons linked to the topic; else lessons whose title contains the topic name) → AI comment as JSON → teacher e-mail.
5. `GET /api/raporlar/:key/pdf` — the report PDF (unguessable key, no login). The site's `/rapor/<key>` link opens it; the request response returns the key, and the result screen waits for the report and shows the link. `?onizleme=1` doesn't count as an open. `GET /api/raporlar/:key` returns only what the parent-number page needs.
6. `POST /api/raporlar/:key/veli` — a student who left their own number adds a parent's number.
7. `GET /api/denemeler/ders-eslesme?dersler=…` — lesson → exam covering one of its topics (the "mini deneme" link on lesson pages).
8. `GET /api/denemeler/benim` — members only: their own results with report links. A signed-in member's result (and its report requests) is linked to their account (`kullanici`, private relation), so their reports show on every device. Anonymous results stay unlinked; a member who asks for the report of an unowned result becomes its owner, an owned result never changes owner.

### Teacher's panel

- **Admin home → "Arama listesi: ön kayıtlar ve deneme raporları"** widget: program pre-registrations first (see "Programlar ve ön kayıt" below), then counts, latest report requests with "Raporu aç" / "Kaydı aç", and lessons that have no topic yet.
- **Rapor Talebi** entries: set `Durum`, add `Arama notları` (date + note), edit `Yapay zeka yorumu` (JSON) or add a `Hoca notu` (shown as a separate box in the PDF). "Raporu aç" in the widget opens the PDF preview.
- Edits to `Yapay zeka yorumu` or `Hoca notu` show up the next time the PDF is opened (it is built on each open).

### Setup

1. Copy the new variables from `.env.example` and fill them in (`GEMINI_API_KEY`, SMTP, WhatsApp number, `PUBLIC_SITE_URL`).
2. Rebuild: `docker compose up -d --build --force-recreate strapi`. Permissions are granted on start.
3. Add topics (Konu), link lesson videos to them, then create exams.

A missing key never crashes the app: the error is logged and stored on the request (`Yapay zeka hatası`, `Bildirim hatası`) so it shows in the panel.

### Alınan kararlar

Decisions the plan left open, taken as the simplest option:

- **Net:** correct − wrong ÷ (options − 1) per question (4 options → 3 wrong cancel 1 correct, 5 options → 4). Unanswered = blank.
- **Report delivery:** no SMS. After the form, the result screen waits for the PDF and shows "PDF raporunu aç" and "WhatsApp'ta paylaş" (to send the link to oneself or a parent). The phone number is for the teacher's call. Sales calls/messages need İYS consent. WhatsApp to the teacher is the `wa.me` link in the PDF.
- **PDF:** generated on request with `pdfkit` and the DejaVu Sans font (`dejavu-fonts-ttf`: Turkish letters and √, ², ⁻). Not stored; built from the saved report data each time. Includes question and option images (PNG/JPEG; others get a note). Lesson links carry `utm_source=rapor&utm_medium=pdf`, so visits from the PDF show up in Analytics.
- **AI's part:** it returns JSON only (general assessment, per-topic comments, a tip per wrong/blank question, a one-week plan, closing). Numbers, answers, solutions and links are placed by the template, never by the AI; links in its text are stripped, and topics/questions it invents are dropped. JSON mode: `response_format: json_object`; the reply is still validated against the expected shape.
- **No approval step:** the report opens right away with the AI comment. If the AI fails, it opens without the comment (scores, topics, question analysis and videos are still there); the teacher gets the error in the e-mail and the widget counts these, so a `Hoca notu` can be added.
- **Answers in the PDF:** the PDF shows the question text, correct answer and solution of every wrong/blank question (full analysis). If a PDF is shared, those answers are visible.
- **AI:** straight to the [Gemini API](https://ai.google.dev) with one key (`GEMINI_API_KEY`, from Google AI Studio). Default model `gemini-3.8-flash` with thinking off (a data-bound note needs no strong model); switch with `GEMINI_MODEL` to any Gemini model id that supports JSON output (e.g. `gemini-3.1-pro-preview`; older ids such as `gemini-2.5-flash` are closed to new accounts). Only exam data is sent (scores, topic rates, the text of wrong/blank questions with the answers); never name, phone or session id.
- **Video fallback:** a lesson matches a topic by title when it contains a 6-letter stem of a topic word of 4+ letters (e.g. "Denklem" → "denkle"). Max 2 videos per topic; only lessons that belong to a published course (the link opens the course page).
- **Students' numbers:** a request with relation "Öğrenci" is set to `Uygun değil` with a system note (minors aren't called for sales); the report asks for a parent's number. No call consent → also `Uygun değil`.
- **Thresholds:** "X öğrenci çözdü" from 50 results; rank among participants from 30 results.
- **Abuse limit:** max 3 report requests per phone number in 24 hours.
- **Retention:** a nightly job (03:30 Istanbul) deletes report requests and results older than `DENEME_RETENTION_DAYS` (default 365, minimum 90 so report links stay open at least 90 days). Have a lawyer confirm the period and the KVKK texts before launch.
- **Topics in the panel:** topics are linked to lessons from the Konu side (lessons themselves are unchanged), so "videos without a topic" are listed in the admin widget.

## 📚 Programlar ve ön kayıt

Paid small-group programs (4–6 students) shown on the site's `/programlar` pages. A parent fills in a short pre-registration form on a program's page; nothing is paid on the site. The record lands in the teacher's call list, the teacher phones the parent, agrees the details and takes the payment. Terms are in the frontend repo's `GLOSSARY.md` (Program, Kamp, Grup, Ön kayıt, Kesin kayıt).

### Content types (admin panel)

| Type                   | What it holds                                                                                                                                                                                                                                                                    |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Program**            | One tek ders, paket or kamp: name, slug, level (`kademe`), exam (`sinav`), type (`tur`), grades it is open to (`minSinif`–`maxSinif`), weekly lessons, price, old price, group size, features (one per line), label, order, active. Public (`GET /api/programlar`).              |
| ↳ camp fields          | `sureHafta` (length; also makes the price one-off instead of monthly), `baslangicTarihi`, `sonKayitTarihi`. A camp without dates shows "tarih yakında" and stays open.                                                                                                           |
| **Programlar Sayfası** | Texts of the `/programlar` page: headings, deneme box, private-lesson box, WhatsApp number, FAQ. Empty fields fall back to the site's default text.                                                                                                                              |
| **Ön Kayıt**           | The call list: student name and grade, parent name and phone, note, status, call notes, program (plus its name and price at the time), consents and the version of the consent text, the student's exam result if one was found (title, net, report link), source, e-mail error. |

**Ön Kayıt** is private: no REST read access (it is in `PRIVATE_CONTENT_TYPES`); it is written only through the endpoint below and read only in the admin panel.

### Flow

1. `GET /api/programlar?filters[aktif][$eq]=true&populate[dersler]=true` and `GET /api/programlar-sayfasi?populate[sss]=true` — the site's program list, program pages and page texts (ordinary public content).
2. `POST /api/programlar/:slug/on-kayit` — the pre-registration form. Plain JSON body: `ogrenciAdSoyad`, `sinif`, `veliAdSoyad`, `telefon` (the parent's mobile), optional `mesaj`, `kvkkOnayi` (must be `true`: the notice was read; the call needs no consent box), `onaySurumu`, optional `raporAnahtari` (a report key saved on the device), optional `kaynak`. No sign-up needed; with a member's JWT the record is linked to the account. Returns `{ data: { telefon: "0555 *** ** 67", denemeEklendi } }`.
3. Checks: the program exists and is active (404 otherwise); a camp past its `sonKayitTarihi` (Istanbul date) is closed; both names are 3–100 characters with a surname; the phone is a Turkish mobile; the grade is inside the program's range (empty `minSinif`/`maxSinif` fall back to 5–8 for ortaokul and 9–12 for lise); the note is at most 500 characters. Errors are `400` (or `429` for the limit) with a Turkish `error.message` the site shows as is.
4. The student's level: a member's latest exam result, otherwise the result behind `raporAnahtari`, is attached with its title, net and report link, so the teacher sees it before calling.
5. In the background: an e-mail to the teacher (same SMTP settings and `NOTIFY_EMAIL` as the report requests). A failure is stored in `Bildirim hatası`.

### Teacher's panel

- **Admin home → "Arama listesi: ön kayıtlar ve deneme raporları"** widget: how many pre-registrations wait for a call and the latest ten (parent, phone, program and price, student and grade, exam net, note), each with "Kaydı aç" and, when there is one, "Raporu aç".
- **Ön Kayıt** entries: set `Durum` (`Aranacak` → `Arandı` / `Ulaşılamadı` → `Kesinleşti` / `Vazgeçti`) and add `Arama notları` (date + note). Set `Kesinleşti` once the payment is taken and the student is placed in a group.
- **Program** entries: change prices, lessons, grades and camp dates here; `Aktif` off hides a program from the site and closes its form.

### Alınan kararlar

- **Default programs:** when the Program list is empty, the ten agreed programs are written once on start (`src/program/defaults.ts`); after that the panel is the only source of prices. Deleting every program brings the defaults back on the next start, so switch `Aktif` off instead of deleting them all.
- **Grades:** a program is open to a range of grades (`minSinif`–`maxSinif`), not to a list; every program so far covers consecutive grades. A range typed the wrong way round still works.
- **Same form twice:** the same phone, program and student name (case and spaces ignored) updates the existing record instead of creating a second one. `Kesinleşti` records are left alone. One the teacher already worked on goes back to `Aranacak` with a system note and a new e-mail; one still waiting only gets the new details (no extra note or e-mail, so repeated submits can't flood the inbox).
- **Abuse limit:** max 3 new pre-registrations per phone number in 24 hours, plus a hidden honeypot field (`website`): a bot that fills it gets the usual answer and nothing is stored. No captcha.
- **Consents:** both boxes are required (privacy notice, and being phoned about this pre-registration). The call is the service the parent asked for; promotional calls or messages still need İYS consent. `onaySurumu` records which consent text was shown. Have a lawyer confirm the texts before launch.
- **No payment, no seats:** the site takes no payment and counts no seats. A camp closes by date, other programs by switching `Aktif` off.
- **Retention:** the nightly job also deletes pre-registrations older than `DENEME_RETENTION_DAYS`, except `Kesinleşti` ones (the record of who is enrolled).

## 👤 Hesap metinleri (account consent)

Before an account is created (e-mail sign-up, or Google sign-in, which creates it on first use) the web and the app ask for two statements: "Hizmet Şartları'nı okudum ve kabul ediyorum" and "aydınlatma metnini okudum ve anladım" (KVKK decision 2026/347: no açık rıza).

- **Stored on the user:** `onaySurumu` (the text version the client showed, `HESAP_METNI_SURUMU` in the web and app) and `onayTarihi`. Both are private, so the API never returns them; read them in the admin panel.
- **How it arrives:** `onaySurumu` in the `POST /api/auth/local/register` body (allowed in `config/plugins.ts`), or `onay` on `GET /api/auth/google`, carried through the OAuth `state`. A Google sign-in with a newer version updates an existing user.
- **The time is the server's:** a lifecycle (`src/legal/hesap-onayi.ts`) sets `onayTarihi` whenever `onaySurumu` changes, so a client cannot backdate it. Saving a user in the admin panel without changing the version keeps the original time.
- **Not enforced:** a sign-in without a version still works (older app builds send none); the fields just stay empty.

## 🔔 Yeni üye bildirimi

Every new member (e-mail/password or Google) is e-mailed to `NOTIFY_EMAIL` over the same SMTP settings as the report requests: e-mail, username, sign-up method, account-text version, total members and a link to the user in the admin panel (when `STRAPI_PUBLIC_URL` is set). A lifecycle in `src/legal/yeni-uye-bildirimi.ts` sends it in the background, so a mail failure only logs an error and never blocks the sign-up. Without SMTP settings (local development, demo seed) nothing is sent.

The other e-mails to `NOTIFY_EMAIL`: new and re-sent pre-registrations (ön kayıt), report requests after an exam, and contact-form messages.

## 📮 İletişim formu

The contact form on the site's `/iletisim` page. Messages are kept for the admin panel and e-mailed to the team.

- **Content type:** **İletişim Mesajı** — category (`genel`, `teknik_destek`, `ozel_ders`, `is_birligi`, `geri_bildirim`), name, e-mail, optional phone, subject, message, status (`Yeni` → `Yanıtlandı` / `Kapatıldı`), KVKK notice acknowledged, source, e-mail error. Private like Ön Kayıt (`PRIVATE_CONTENT_TYPES`): no REST read access, read only in the admin panel.
- **Endpoint:** `POST /api/iletisim-mesajlari`, public, plain JSON body: `kategori`, `adSoyad`, `eposta`, optional `telefon`, `konu`, `mesaj`, `kvkkOnayi` (must be `true`), optional `kaynak`, honeypot `website`. With a member's JWT the message is linked to the account. Returns `{ data: { gonderildi: true } }`; errors are `400` / `429` with a Turkish `error.message` the site shows as is.
- **Checks:** name 3–100 characters, a valid e-mail, phone (if given) 7–20 digits and separators, subject up to 150 characters, message 10–5000 characters; at most 5 messages per e-mail address in 24 hours; a filled honeypot gets the usual answer and nothing is stored.
- **E-mail:** in the background to `NOTIFY_EMAIL` over the same SMTP settings as the report requests, with the sender as `Reply-To`, so the team answers straight from the inbox. A failure is stored in `Bildirim hatası`.
- **Retention:** the nightly job deletes messages older than `DENEME_RETENTION_DAYS` (default 365).

## 🤖 Soru yazarı API'si (deneme-yazari skill)

Lets Claude write mock exams: it reads the catalogue, draws question figures, uploads them and saves the exam as a **draft**. The teacher reviews and publishes it in the admin panel; the API can't publish.

- **Skill:** `.claude/skills/deneme-yazari/` (`SKILL.md` + the dependency-free CLI `scripts/keta.mjs`). Claude Code picks it up in this repo; for claude.ai, zip the folder and upload it as a skill.
- **Auth:** every route needs `x-soru-yazari-token: <SORU_YAZARI_TOKEN>`. Without the variable (or with fewer than 32 characters) the API answers 403. The token isn't a Strapi user, so keep it like an admin password.
- **CLI settings:** `KETA_API_URL` (Strapi root address, no `/api`) and `SORU_YAZARI_TOKEN`. Read from the shell, else from `--env <file>`, `KETA_ENV_FILE`, `ENV_PATH` or `./.env`. `node .claude/skills/deneme-yazari/scripts/keta.mjs ayarlar` shows which values are used and tests the connection.

| Route                                                            | What it does                                                                                                              |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `GET /api/soru-yazari/katalog`                                   | Exam types, difficulties, subjects, grades, topics with their linked lessons and how many questions use each              |
| `GET /api/soru-yazari/dersler?q=&konu=&kurs=&konusuz=1&icerik=1` | Lessons with courses and topics (`icerik=1`: lesson text)                                                                 |
| `GET /api/soru-yazari/dersler/:documentId`                       | One lesson's full text                                                                                                    |
| `GET /api/soru-yazari/denemeler?q=`                              | All exams, drafts included                                                                                                |
| `GET /api/soru-yazari/denemeler/:documentId`                     | One exam's draft with answers and solutions, in the format PUT accepts                                                    |
| `POST /api/soru-yazari/denemeler[?kontrol=1]`                    | Creates a draft exam (`kontrol=1`: validate only)                                                                         |
| `PUT /api/soru-yazari/denemeler/:documentId[?kontrol=1]`         | Replaces the exam's draft; the published version stays until the teacher publishes                                        |
| `POST /api/soru-yazari/gorseller`                                | multipart `file` + `alt` → media id. SVG/WebP become PNG (the PDF can only draw PNG/JPEG); max 5 MB, longest side 1600 px |

The exam format uses slugs for grade/subject/topics, media ids for images and plain text for question and solution (one paragraph per line, `- ` for list items). Validation returns every problem at once as `{ hatalar: [{ yol, hata }] }`. Code: `src/api/soru-yazari/`, `src/soru-yazari/`.
