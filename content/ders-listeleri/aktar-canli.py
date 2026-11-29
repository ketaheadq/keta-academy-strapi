# -*- coding: utf-8 -*-
"""
Bu klasördeki <kurs-slug>.csv ders listelerini CANLI Strapi'ye aktarır.

Gerekenler:
  - .env (ya da ortam) içinde STRAPI_TOKEN_PROD: Strapi admin → Settings → API Tokens → Full access.
    İsteğe bağlı STRAPI_URL_PROD (varsayılan https://admin.ketalearn.cloud).
  - Her kurs canlıda tanımlı olmalı (slug = CSV dosyasının adı). Kurs yoksa o kurs atlanır.

Her kurs için önce kuru çalıştırma yapılır; 0 hata görülürse gerçek aktarım yapılır.
Kursta bu listeden olmayan eski dersler varsa kurs atlanır (yeni dersler eskilerin arkasına
eklenip karışmasın diye); eski dersleri sildikten sonra tekrar çalıştırın ya da --eskilerle-birlikte verin.
Aynı komutu tekrar çalıştırmak güvenlidir: zaten aktarılmış dersler atlanır.

Kullanım (strapi klasöründen):
  py content/ders-listeleri/aktar-canli.py                 # bütün kurslar
  py content/ders-listeleri/aktar-canli.py 9-sinif-kimya   # yalnızca verilen kurslar
  py content/ders-listeleri/aktar-canli.py --sadece-kontrol  # hiçbir şey yazmadan durum raporu
"""
import csv
import json
import os
import subprocess
import sys
import urllib.parse
import urllib.request
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parent.parent
IMPORTER = REPO / "scripts" / "import-playlist.py"

# slugify'ı aktarıcının kendisinden al: slug kuralı tek yerde kalsın
import importlib.util  # noqa: E402

_spec = importlib.util.spec_from_file_location("import_playlist", IMPORTER)
ip = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(ip)


def load_env():
    for d in (Path.cwd(), REPO, REPO.parent):
        f = d / ".env"
        if f.is_file():
            for line in f.read_text(encoding="utf-8", errors="ignore").splitlines():
                line = line.strip()
                if line and not line.startswith("#") and "=" in line:
                    k, v = line.split("=", 1)
                    os.environ.setdefault(k.strip(), v.strip().strip("\"'"))


def main():
    load_env()
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    only_check = "--sadece-kontrol" in sys.argv
    with_old = "--eskilerle-birlikte" in sys.argv
    url = (os.environ.get("STRAPI_URL_PROD") or "https://admin.ketalearn.cloud").rstrip("/")
    token = os.environ.get("STRAPI_TOKEN_PROD")
    if not token:
        sys.exit("HATA: STRAPI_TOKEN_PROD yok. Strapi admin → Settings → API Tokens → Full access bir token "
                 "oluşturup .env dosyasına STRAPI_TOKEN_PROD=... olarak yazın.")
    print(f"Canlı sunucu: {url}\n")

    def get(path):
        r = urllib.request.Request(f"{url}/api/{path}", headers={"Authorization": f"Bearer {token}"})
        return json.load(urllib.request.urlopen(r, timeout=60))

    files = sorted(HERE.glob("*.csv"))
    if args:
        files = [f for f in files if f.stem in args]
    env = dict(os.environ, PYTHONIOENCODING="utf-8", STRAPI_URL=url, STRAPI_TOKEN=token)
    summary = []
    for f in files:
        slug = f.stem
        rows = list(csv.DictReader(open(f, encoding="utf-8")))
        q = urllib.parse.quote(slug)
        course = (get(f"courses?filters[slug][$eq]={q}&status=draft").get("data") or [None])[0]
        if not course:
            summary.append((slug, "KURS YOK", f"canlıda '{slug}' slug'lı kurs yok; admin panelinde oluşturun"))
            continue
        links = get(f"course-lessons?filters[course][documentId][$eq]={course['documentId']}"
                    f"&populate[lesson][fields][0]=slug&pagination[pageSize]=100").get("data", [])
        existing = {(l.get("lesson") or {}).get("slug") for l in links} - {None}
        # Bu listenin oluşturacağı slug'lar, aktarıcıyla aynı kurala göre
        ours = {ip.slugify(r.get("slug") or "") or f"{ip.slugify(slug)}-{ip.slugify(r['title'])}" for r in rows}
        foreign = sorted(existing - ours)
        if foreign and not with_old:
            summary.append((slug, "ESKİ DERSLER VAR", f"kursta bu listeden olmayan {len(foreign)} ders var; önce silin"))
            continue
        if only_check:
            summary.append((slug, "HAZIR", f"{len(rows)} ders aktarılacak, kursta şu an {len(existing)} ders var"))
            continue
        base = [sys.executable, str(IMPORTER), "--course", slug, "--csv", str(f), "--yes"]
        dry = subprocess.run(base + ["--dry-run"], capture_output=True, text=True, encoding="utf-8", env=env)
        dry_last = next((l for l in reversed(dry.stdout.splitlines()) if "Bitti" in l), "")
        if dry.returncode != 0 or " 0 hata" not in dry_last:
            summary.append((slug, "KURU ÇALIŞTIRMA HATALI", (dry_last or dry.stderr.strip().splitlines()[-1:] or [""])[0]))
            continue
        real = subprocess.run(base, capture_output=True, text=True, encoding="utf-8", env=env)
        last = next((l for l in reversed(real.stdout.splitlines()) if "Bitti" in l), real.stderr.strip()[-200:])
        summary.append((slug, "AKTARILDI" if real.returncode == 0 else "HATA", last))
        print(f"{slug}: {last}", flush=True)

    print("\nÖzet:")
    for slug, status, note in summary:
        print(f"  {slug:<30} {status:<24} {note}")


if __name__ == "__main__":
    main()
