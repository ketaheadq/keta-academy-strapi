# -*- coding: utf-8 -*-
"""
KetaLearn ders quizi aracı: dersleri listeler, video transkriptini çıkarır,
quiz.json dosyasını denetler ve quizi Strapi'de yayınlayıp derse bağlar.

Komutlar:
  dersler --course <kurs-slug>            Kursun derslerini quiz durumuyla listeler
  ders <ders-slug> [--transkript <dosya>] Ders bilgisi; istenirse YouTube altyazısından transkript
  kontrol <quiz.json>                     Dosyayı Strapi'ye dokunmadan denetler
  gonder <quiz.json> [--uzerine-yaz] [--yes]
                                          Quizi oluşturur/günceller, yayınlar ve derse bağlar

Ayarlar: STRAPI_URL ve STRAPI_TOKEN (ortam değişkeni ya da .env).
"""

import argparse
import json
import os
import re
import sys
import tempfile
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any, Dict, List, Optional

MIN_QUESTIONS, MAX_QUESTIONS = 3, 15


# ─── Ortam ────────────────────────────────────────────────────────────────────

def load_dotenv() -> None:
    here = Path(__file__).resolve()
    for d in [Path.cwd(), *Path.cwd().parents[:2], *here.parents[:6]]:
        env_file = d / ".env"
        if not env_file.is_file():
            continue
        for line in env_file.read_text(encoding="utf-8", errors="ignore").splitlines():
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            k, v = line.split("=", 1)
            os.environ.setdefault(k.strip(), v.strip().strip("\"'"))
        return


def die(msg: str) -> None:
    print(f"HATA: {msg}", file=sys.stderr)
    sys.exit(1)


class Strapi:
    def __init__(self, url: Optional[str], token: Optional[str]):
        if not url or not token:
            die("STRAPI_URL ve STRAPI_TOKEN tanımlanmalı (ortam değişkeni ya da .env).")
        self.url = url.rstrip("/")
        self.token = token
        host = urllib.parse.urlparse(self.url).hostname or ""
        self.local = host in ("localhost", "127.0.0.1", "::1") or host.endswith(".localhost")
        print(f"🌐 Strapi: {self.url}{'' if self.local else '  (UZAK SUNUCU)'}")

    def req(self, path: str, method: str = "GET", data: Any = None) -> Any:
        body = json.dumps(data).encode("utf-8") if data is not None else None
        r = urllib.request.Request(
            f"{self.url}/api/{path.lstrip('/')}",
            data=body,
            method=method,
            headers={"Authorization": f"Bearer {self.token}", "Content-Type": "application/json"},
        )
        try:
            with urllib.request.urlopen(r) as resp:
                text = resp.read().decode("utf-8")
                return json.loads(text) if text else {}
        except urllib.error.HTTPError as e:
            die(f"{method} /api/{path} → {e.code}: {e.read().decode('utf-8')[:500]}")
        except urllib.error.URLError as e:
            die(f"Strapi'ye bağlanılamadı ({self.url}): {e.reason}")

    def lesson(self, slug: str, status: str = "draft") -> Optional[Dict[str, Any]]:
        q = urllib.parse.quote(slug)
        res = self.req(
            f"lessons?filters[slug][$eq]={q}&status={status}"
            f"&populate[quiz][populate][questions][populate][options]=true"
            f"&populate[course_lessons][populate][course][fields][0]=slug"
            f"&populate[course_lessons][populate][course][fields][1]=title"
        )
        data = res.get("data") or []
        return data[0] if data else None


# ─── Blocks ve metin ──────────────────────────────────────────────────────────

def to_blocks(text: str, image: Optional[Dict[str, Any]] = None) -> List[Dict[str, Any]]:
    parts = [p.strip() for p in re.split(r"\n\s*\n", text.strip()) if p.strip()]
    blocks = [{"type": "paragraph", "children": [{"type": "text", "text": p}]} for p in parts]
    if image:
        blocks.append({"type": "image", "image": image, "children": [{"type": "text", "text": ""}]})
    return blocks


# ─── Soru görselleri ──────────────────────────────────────────────────────────

IMAGE_TYPES = {".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg",
               ".webp": "image/webp", ".svg": "image/svg+xml"}
MAX_IMAGE_BYTES = 5 * 1024 * 1024
# Strapi'nin döndürdüğü medya nesnesinden blokta tutulan alanlar
IMAGE_KEYS = ("id", "documentId", "name", "alternativeText", "caption", "width", "height",
              "formats", "hash", "ext", "mime", "size", "url", "previewUrl", "provider",
              "provider_metadata", "createdAt", "updatedAt")


def image_path(quiz_path: str, q: Dict[str, Any]) -> Optional[Path]:
    if not q.get("image"):
        return None
    p = Path(q["image"])
    return p if p.is_absolute() else Path(quiz_path).resolve().parent / p


def upload_image(s: "Strapi", path: Path, alt: str) -> Dict[str, Any]:
    import hashlib
    import uuid
    data = path.read_bytes()
    boundary = uuid.uuid4().hex
    info = json.dumps({"alternativeText": alt, "name": path.name}, ensure_ascii=False)
    body = b"".join([
        f"--{boundary}\r\nContent-Disposition: form-data; name=\"fileInfo\"\r\n\r\n".encode(),
        info.encode("utf-8"), b"\r\n",
        f"--{boundary}\r\nContent-Disposition: form-data; name=\"files\"; filename=\"{path.name}\"\r\n"
        f"Content-Type: {IMAGE_TYPES[path.suffix.lower()]}\r\n\r\n".encode(),
        data, f"\r\n--{boundary}--\r\n".encode(),
    ])
    r = urllib.request.Request(f"{s.url}/api/upload", data=body, method="POST", headers={
        "Authorization": f"Bearer {s.token}",
        "Content-Type": f"multipart/form-data; boundary={boundary}",
    })
    try:
        with urllib.request.urlopen(r) as resp:
            files = json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as e:
        die(f"Görsel yüklenemedi ({path.name}) → {e.code}: {e.read().decode('utf-8')[:300]}")
    f = files[0] if isinstance(files, list) else files
    out = {k: f.get(k) for k in IMAGE_KEYS if k in f}
    out["sha256"] = hashlib.sha256(data).hexdigest()
    print(f"🖼  Yüklendi: {path.name} → {out.get('url')}")
    return out


def resolve_images(s: "Strapi", quiz: Dict[str, Any], quiz_path: str) -> int:
    """Her soru görselini bir kez yükler; dosya değişmediyse kayıtlı medyayı kullanır."""
    import hashlib
    uploaded = 0
    for q in quiz["questions"]:
        p = image_path(quiz_path, q)
        if not p:
            q.pop("imageFile", None)
            continue
        sha = hashlib.sha256(p.read_bytes()).hexdigest()
        cached = q.get("imageFile") or {}
        if cached.get("sha256") == sha and cached.get("alternativeText") == q["imageAlt"].strip():
            continue
        q["imageFile"] = upload_image(s, p, q["imageAlt"].strip())
        uploaded += 1
    return uploaded


def from_blocks(blocks: Any) -> str:
    if not blocks:
        return ""
    out = []
    for b in blocks:
        out.append("".join(c.get("text", "") for c in b.get("children", []) if isinstance(c, dict)))
    return "\n".join(out).strip()


# ─── Transkript ───────────────────────────────────────────────────────────────

def vtt_to_text(vtt: str) -> str:
    """YouTube otomatik altyazısını (kayan satırlar) düz, tekrarsız metne çevirir."""
    lines: List[str] = []
    for raw in vtt.splitlines():
        line = raw.strip()
        if not line or line == "WEBVTT" or "-->" in line or re.match(r"^(Kind|Language):", line):
            continue
        line = re.sub(r"<[^>]+>", "", line).strip()
        if line and (not lines or line != lines[-1]):
            lines.append(line)
    # Kayan altyazıda her satır bir sonrakinin başında tekrar eder: art arda aynı satırları at
    text, prev = [], ""
    for line in lines:
        if line == prev:
            continue
        text.append(line)
        prev = line
    words = " ".join(text).split()
    # Ard arda tekrar eden 3+ kelimelik parçaları sadeleştir
    out: List[str] = []
    for w in words:
        out.append(w)
        for n in (8, 6, 4, 3):
            if len(out) >= 2 * n and out[-n:] == out[-2 * n:-n]:
                del out[-n:]
                break
    return " ".join(out)


def fetch_transcript(video_url: str) -> Optional[str]:
    try:
        import yt_dlp
    except ImportError:
        die("'yt-dlp' yüklü değil: pip install yt-dlp")
    with tempfile.TemporaryDirectory() as tmp:
        opts = {
            "skip_download": True,
            "writesubtitles": True,
            "writeautomaticsub": True,
            "subtitleslangs": ["tr", "tr-orig"],
            "subtitlesformat": "vtt",
            "outtmpl": str(Path(tmp) / "v.%(ext)s"),
            "quiet": True,
            "no_warnings": True,
            "noprogress": True,
        }
        with yt_dlp.YoutubeDL(opts) as ydl:
            ydl.download([video_url])
        files = sorted(Path(tmp).glob("*.vtt"), key=lambda p: ("orig" in p.name, p.name))
        if not files:
            return None
        return vtt_to_text(files[0].read_text(encoding="utf-8", errors="ignore"))


# ─── quiz.json denetimi ───────────────────────────────────────────────────────

def validate(quiz: Dict[str, Any], quiz_path: str = ".") -> List[str]:
    errs: List[str] = []
    for i, q in enumerate(quiz.get("questions") or [], 1):
        if not isinstance(q, dict) or not q.get("image"):
            continue
        p = image_path(quiz_path, q)
        if p.suffix.lower() not in IMAGE_TYPES:
            errs.append(f"Soru {i}: görsel png, jpg, webp ya da svg olmalı")
        elif not p.is_file():
            errs.append(f"Soru {i}: görsel bulunamadı: {p}")
        elif p.stat().st_size > MAX_IMAGE_BYTES:
            errs.append(f"Soru {i}: görsel en fazla 5 MB olabilir")
        if not str(q.get("imageAlt") or "").strip():
            errs.append(f"Soru {i}: görseli olan soruda 'imageAlt' (görselin yazılı açıklaması) zorunlu")
    if not str(quiz.get("lesson") or "").strip():
        errs.append("'lesson' (ders slug'ı) zorunlu")
    if not str(quiz.get("title") or "").strip():
        errs.append("'title' zorunlu")
    qs = quiz.get("questions")
    if not isinstance(qs, list) or not (MIN_QUESTIONS <= len(qs) <= MAX_QUESTIONS):
        errs.append(f"'questions' {MIN_QUESTIONS}–{MAX_QUESTIONS} soru içermeli")
        return errs
    seen = set()
    for i, q in enumerate(qs, 1):
        p = f"Soru {i}"
        text = str(q.get("text") or "").strip()
        if not text:
            errs.append(f"{p}: 'text' boş")
        if text in seen:
            errs.append(f"{p}: aynı soru metni tekrar ediyor")
        seen.add(text)
        if not str(q.get("explanation") or "").strip():
            errs.append(f"{p}: 'explanation' (çözüm) zorunlu")
        t = q.get("type")
        if t == "trueFalse":
            if not isinstance(q.get("correct"), bool):
                errs.append(f"{p}: doğru/yanlış sorusunda 'correct' true ya da false olmalı")
        elif t == "multipleChoice":
            opts = q.get("options")
            if not isinstance(opts, list) or not (3 <= len(opts) <= 5):
                errs.append(f"{p}: 3–5 şık olmalı")
                continue
            clean = [str(o).strip() for o in opts]
            if any(not o for o in clean):
                errs.append(f"{p}: boş şık var")
            if len(set(c.lower() for c in clean)) != len(clean):
                errs.append(f"{p}: aynı şık iki kez yazılmış")
            c = q.get("correct")
            if not isinstance(c, int) or isinstance(c, bool) or not (0 <= c < len(opts)):
                errs.append(f"{p}: 'correct' 0 ile {len(opts) - 1} arasında şık sırası olmalı")
            if any(re.match(r"^\s*[A-Ea-e][\)\.]\s", o) for o in clean):
                errs.append(f"{p}: şıklara 'A)' gibi harf yazma; site kendisi gösterir")
            if any(o.lower() in ("hepsi", "hiçbiri", "yukarıdakilerin hepsi", "hiçbiri doğru değildir") for o in clean):
                errs.append(f"{p}: 'hepsi/hiçbiri' şıkları kullanma")
        else:
            errs.append(f"{p}: 'type' multipleChoice ya da trueFalse olmalı")
    return errs


def to_strapi_questions(quiz: Dict[str, Any]) -> List[Dict[str, Any]]:
    out = []
    for i, q in enumerate(quiz["questions"], 1):
        if q["type"] == "trueFalse":
            options = [
                {"text": "Doğru", "isCorrect": q["correct"] is True, "order": 1},
                {"text": "Yanlış", "isCorrect": q["correct"] is False, "order": 2},
            ]
        else:
            options = [
                {"text": str(o).strip(), "isCorrect": j == q["correct"], "order": j + 1}
                for j, o in enumerate(q["options"])
            ]
        image = None
        if q.get("imageFile"):
            image = {k: v for k, v in q["imageFile"].items() if k != "sha256"}
        out.append({
            "type": q["type"],
            "order": i,
            "text": to_blocks(q["text"], image),
            "explanation": to_blocks(q["explanation"]),
            "options": options,
        })
    return out


def load_quiz(path: str) -> Dict[str, Any]:
    try:
        return json.loads(Path(path).read_text(encoding="utf-8"))
    except FileNotFoundError:
        die(f"{path} bulunamadı")
    except json.JSONDecodeError as e:
        die(f"{path} geçerli JSON değil: {e}")


# ─── Komutlar ─────────────────────────────────────────────────────────────────

def cmd_dersler(s: Strapi, course_slug: str) -> None:
    q = urllib.parse.quote(course_slug)
    course = (s.req(f"courses?filters[slug][$eq]={q}&status=draft&fields[0]=title").get("data") or [None])[0]
    if not course:
        die(f'"{course_slug}" kursu bulunamadı')
    print(f"📚 {course['title']}\n")
    page = 1
    while True:
        res = s.req(
            f"course-lessons?filters[course][documentId][$eq]={course['documentId']}"
            f"&populate[lesson][fields][0]=slug&populate[lesson][fields][1]=title"
            f"&populate[lesson][populate][quiz][fields][0]=title"
            f"&populate[lesson][populate][quiz][populate][questions][fields][0]=type"
            f"&sort=order:asc&pagination[page]={page}&pagination[pageSize]=100"
        )
        for link in res.get("data", []):
            les = link.get("lesson")
            if not les:
                print(f"  {link.get('order'):>4}  (taslak ya da silinmiş ders)")
                continue
            quiz = les.get("quiz")
            mark = f"✅ quiz: {quiz['title']} ({len(quiz.get('questions') or [])} soru)" if quiz else "— quiz yok"
            print(f"  {link.get('order'):>4}  {les['slug']}\n        {les['title']}  {mark}")
        if page >= res.get("meta", {}).get("pagination", {}).get("pageCount", 1):
            break
        page += 1


def cmd_ders(s: Strapi, slug: str, transcript_path: Optional[str]) -> None:
    les = s.lesson(slug)
    if not les:
        die(f'"{slug}" dersi bulunamadı')
    courses = [cl["course"]["title"] for cl in les.get("course_lessons") or [] if cl.get("course")]
    print(f"📖 {les['title']}  ({les['documentId']})")
    print(f"   Kurs: {', '.join(courses) or '-'}")
    print(f"   Video: {les.get('videoURL') or '-'}")
    print(f"   Açıklama: {les.get('description') or '-'}")
    quiz = les.get("quiz")
    if quiz:
        print(f"   Mevcut quiz: {quiz['title']} ({quiz['documentId']}), {len(quiz.get('questions') or [])} soru")
        for q in quiz.get("questions") or []:
            print(f"     - {from_blocks(q.get('text'))[:100]}")
    else:
        print("   Mevcut quiz: yok")
    if transcript_path:
        if not les.get("videoURL"):
            die("Dersin video adresi yok; transkript çıkarılamaz")
        text = fetch_transcript(les["videoURL"])
        if not text:
            print("⚠️  Bu video için Türkçe altyazı bulunamadı; quizi başlık ve açıklamaya göre yaz.")
            return
        Path(transcript_path).parent.mkdir(parents=True, exist_ok=True)
        Path(transcript_path).write_text(text, encoding="utf-8")
        print(f"📝 Transkript: {transcript_path} ({len(text.split())} kelime, otomatik altyazı)")


def cmd_kontrol(path: str) -> Dict[str, Any]:
    quiz = load_quiz(path)
    errs = validate(quiz, path)
    if errs:
        for e in errs:
            print(f"❌ {e}", file=sys.stderr)
        sys.exit(1)
    qs = quiz["questions"]
    mc = sum(q["type"] == "multipleChoice" for q in qs)
    imgs = sum(bool(q.get("image")) for q in qs)
    print(f"✅ {path}: {len(qs)} soru ({mc} çoktan seçmeli, {len(qs) - mc} doğru/yanlış"
          f"{f', {imgs} görselli' if imgs else ''})")
    if mc:
        dist = {}
        for q in qs:
            if q["type"] == "multipleChoice":
                dist[q["correct"]] = dist.get(q["correct"], 0) + 1
        print(f"   Doğru şık dağılımı: " + ", ".join(f"{'ABCDE'[k]}={v}" for k, v in sorted(dist.items())))
    return quiz


def cmd_gonder(s: Strapi, path: str, overwrite: bool, yes: bool) -> None:
    quiz = cmd_kontrol(path)
    if not s.local and not yes:
        die(f"{s.url} yerel değil. Yazmak için --yes ekleyin (yalnızca kullanıcı onayladıysa).")

    les = s.lesson(quiz["lesson"])
    if not les:
        die(f'"{quiz["lesson"]}" dersi bulunamadı')
    existing_check = les.get("quiz")
    if existing_check and existing_check["documentId"] != quiz.get("quizDocumentId") and not overwrite:
        die(f'Bu dersin zaten bir quizi var: "{existing_check["title"]}" ({existing_check["documentId"]}). '
            f"Üzerine yazmak için --uzerine-yaz ekleyin.")
    if resolve_images(s, quiz, path):
        # Yüklenen medyayı hemen kaydet: sonraki adım başarısız olsa da tekrar yüklenmez
        Path(path).write_text(json.dumps(quiz, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    payload = {
        "title": quiz["title"].strip(),
        "description": str(quiz.get("description") or "").strip() or None,
        "questions": to_strapi_questions(quiz),
    }

    existing = les.get("quiz")
    quiz_id = quiz.get("quizDocumentId")
    if existing and existing["documentId"] != quiz_id:
        if not overwrite:
            die(f'Bu dersin zaten bir quizi var: "{existing["title"]}" ({existing["documentId"]}). '
                f"Üzerine yazmak için --uzerine-yaz ekleyin.")
        quiz_id = existing["documentId"]

    if quiz_id:
        res = s.req(f"quizzes/{quiz_id}?status=published", "PUT", {"data": payload})
        action = "güncellendi"
    else:
        res = s.req("quizzes?status=published", "POST", {"data": payload})
        action = "oluşturuldu"
    quiz_id = res["data"]["documentId"]

    # Derse bağla: yayındaki ders yayında kalır, taslak ders taslak kalır
    if not existing or existing["documentId"] != quiz_id:
        published = s.lesson(quiz["lesson"], status="published")
        status = "published" if published else "draft"
        s.req(f"lessons/{les['documentId']}?status={status}", "PUT", {"data": {"quiz": quiz_id}})

    quiz["quizDocumentId"] = quiz_id
    Path(path).write_text(json.dumps(quiz, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    check = s.lesson(quiz["lesson"], status="published") or s.lesson(quiz["lesson"])
    linked = (check or {}).get("quiz") or {}
    if linked.get("documentId") != quiz_id:
        die("Quiz kaydedildi ama derse bağlanamadı; admin panelinden kontrol edin.")
    print(f"🚀 Quiz {action} ve yayınlandı: {payload['title']} ({quiz_id}), {len(payload['questions'])} soru")
    print(f"   Ders: {les['title']}")
    print(f"   Admin: {s.url}/admin/content-manager/collection-types/api::quiz.quiz/{quiz_id}")


def main() -> None:
    load_dotenv()
    ap = argparse.ArgumentParser(description="KetaLearn ders quizi aracı")
    ap.add_argument("--strapi-url", default=os.environ.get("STRAPI_URL"))
    ap.add_argument("--strapi-token", default=os.environ.get("STRAPI_TOKEN"))
    sub = ap.add_subparsers(dest="cmd", required=True)
    p = sub.add_parser("dersler"); p.add_argument("--course", required=True)
    p = sub.add_parser("ders"); p.add_argument("slug"); p.add_argument("--transkript")
    p = sub.add_parser("kontrol"); p.add_argument("dosya")
    p = sub.add_parser("gonder"); p.add_argument("dosya")
    p.add_argument("--uzerine-yaz", action="store_true"); p.add_argument("--yes", action="store_true")
    a = ap.parse_args()

    if a.cmd == "kontrol":
        cmd_kontrol(a.dosya)
        return
    s = Strapi(a.strapi_url, a.strapi_token)
    if a.cmd == "dersler":
        cmd_dersler(s, a.course)
    elif a.cmd == "ders":
        cmd_ders(s, a.slug, a.transkript)
    elif a.cmd == "gonder":
        cmd_gonder(s, a.dosya, a.uzerine_yaz, a.yes)


if __name__ == "__main__":
    main()
