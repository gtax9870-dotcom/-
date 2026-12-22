#!/usr/bin/env python3
"""크롬 웹 스토어 업로드용 zip 생성 + 검증.

사용: python3 tools/package.py
결과: /workspace/downloads/chrome-extensions/<확장>-<버전>.zip
      (manifest.json 이 zip 루트에 오도록 만든다)
"""
import hashlib
import json
import os
import sys
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_DIR = os.path.abspath(os.path.join(ROOT, "..", "..", "downloads", "chrome-extensions"))
EXTS = ["ai-chat-exporter", "hometax-expense-extractor", "creator-seo-checker"]
SKIP_DIRS = {"node_modules", "tests", ".git", "__pycache__"}
SKIP_FILES = {".DS_Store", "Thumbs.db"}


def collect(ext_dir):
    files = []
    for base, dirs, names in os.walk(ext_dir):
        dirs[:] = sorted(d for d in dirs if d not in SKIP_DIRS)
        for n in sorted(names):
            if n in SKIP_FILES or n.endswith(".map"):
                continue
            full = os.path.join(base, n)
            files.append((full, os.path.relpath(full, ext_dir)))
    return files


def verify(zip_path, manifest):
    problems = []
    with zipfile.ZipFile(zip_path) as zf:
        bad = zf.testzip()
        if bad is not None:
            problems.append(f"손상된 항목: {bad}")
        names = set(zf.namelist())
        if "manifest.json" not in names:
            problems.append("zip 루트에 manifest.json 이 없음")
        else:
            try:
                inner = json.loads(zf.read("manifest.json").decode("utf-8"))
            except json.JSONDecodeError as exc:
                problems.append(f"zip 안 manifest.json 문법 오류: {exc}")
                inner = manifest
            # 참조 파일 존재 확인
            refs = [inner.get("action", {}).get("default_popup"),
                    (inner.get("background") or {}).get("service_worker")]
            refs += list((inner.get("icons") or {}).values())
            for cs in inner.get("content_scripts", []):
                refs += cs.get("js", []) + cs.get("css", [])
            for r in [x for x in refs if x]:
                if r not in names:
                    problems.append(f"참조 파일이 zip 에 없음: {r}")
        # 금지 폴더가 들어갔는지
        for n in names:
            if n.startswith("tests/") or "node_modules/" in n:
                problems.append(f"패키지에 포함되면 안 되는 항목: {n}")
    return problems


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    print("=" * 78)
    print("크롬 확장 3종 패키징")
    print("=" * 78)
    results = []
    failed = False
    for ext in EXTS:
        ext_dir = os.path.join(ROOT, ext)
        manifest_path = os.path.join(ext_dir, "manifest.json")
        with open(manifest_path, encoding="utf-8") as fh:
            manifest = json.load(fh)
        version = manifest["version"]
        zip_name = f"{ext}-{version}.zip"
        zip_path = os.path.join(OUT_DIR, zip_name)
        files = collect(ext_dir)
        with zipfile.ZipFile(zip_path, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as zf:
            for full, rel in files:
                zf.write(full, rel)
        problems = verify(zip_path, manifest)
        size = os.path.getsize(zip_path)
        digest = hashlib.sha256(open(zip_path, "rb").read()).hexdigest()
        with zipfile.ZipFile(zip_path) as zf:
            names = zf.namelist()
            total_uncompressed = sum(i.file_size for i in zf.infolist())
        results.append({
            "ext": ext,
            "name": manifest["name"],
            "version": version,
            "zip": zip_path,
            "entries": len(names),
            "size": size,
            "uncompressed": total_uncompressed,
            "sha256": digest,
            "problems": problems,
        })
        if problems:
            failed = True

    for r in results:
        print(f"\n■ {r['ext']}")
        print(f"  이름      : {r['name']}")
        print(f"  버전      : {r['version']}")
        print(f"  zip       : {r['zip']}")
        print(f"  항목      : {r['entries']}개 · 압축 {r['size']:,}B / 원본 {r['uncompressed']:,}B")
        print(f"  sha256    : {r['sha256']}")
        if r["problems"]:
            for p in r["problems"]:
                print("  ✗ " + p)
        else:
            print("  ✓ 무결성·manifest·참조 파일·제외 폴더 검증 통과")

    print()
    if failed:
        print("결과: 문제가 있는 zip 이 있습니다.")
        return 1
    print(f"결과: {len(results)}개 zip 생성 완료 — 모두 검증 통과")
    return 0


if __name__ == "__main__":
    sys.exit(main())
