#!/usr/bin/env python3
"""manifest 검증 + 권한 최소화 + 참조 파일 + 금지 문구 점검.

사용: python3 tools/validate_manifests.py
종료 코드 0 = 모두 통과, 1 = 문제 있음
"""
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
EXTS = ["ai-chat-exporter", "hometax-expense-extractor", "creator-seo-checker"]

REQUIRED_PERMS = {"storage"}
ALLOWED_PERMS = {
    "storage", "unlimitedStorage", "activeTab", "scripting", "clipboardWrite", "downloads",
    "tabs", "contextMenus",
}
FORBIDDEN_MATCHES = ["<all_urls>", "http://*/*", "https://*/*", "*://*/*"]
ICON_SIZES = (16, 32, 48, 128)
# 공개 산출물에 절대 남으면 안 되는 문구
FORBIDDEN_TEXT = [
    "국가철도공단", "한국석유관리원", "자이에스앤디", "HS오퍼레이션", "익산자이그랜드파크",
    "세무사 준비", "세무사준비", "세무사 시험 준비",
]

errors = []
warnings = []
notes = []


def err(ext, msg):
    errors.append(f"[{ext}] {msg}")


def warn(ext, msg):
    warnings.append(f"[{ext}] {msg}")


def check_manifest(ext):
    path = os.path.join(ROOT, ext, "manifest.json")
    if not os.path.exists(path):
        return err(ext, "manifest.json 없음")
    try:
        with open(path, encoding="utf-8") as fh:
            m = json.load(fh)
    except json.JSONDecodeError as exc:
        return err(ext, f"JSON 문법 오류: {exc}")

    if m.get("manifest_version") != 3:
        err(ext, f"manifest_version 이 3이 아님: {m.get('manifest_version')}")

    name = m.get("name") or ""
    desc = m.get("description") or ""
    ver = m.get("version") or ""
    if not name:
        err(ext, "name 없음")
    elif len(name) > 45:
        err(ext, f"name 이 45자 초과({len(name)}자): 웹 스토어 한도")
    if not desc:
        err(ext, "description 없음")
    elif len(desc) > 132:
        err(ext, f"description 이 132자 초과({len(desc)}자): 목록 요약 한도")
    if not re.fullmatch(r"\d+\.\d+(\.\d+)?", ver):
        err(ext, f"version 형식 오류: {ver}")

    perms = set(m.get("permissions", []))
    if not REQUIRED_PERMS.issubset(perms):
        err(ext, f"필수 권한 누락: {REQUIRED_PERMS - perms}")
    extra = perms - ALLOWED_PERMS
    if extra:
        warn(ext, f"검토하지 않은 권한: {sorted(extra)}")

    hosts = m.get("host_permissions", [])
    for h in hosts:
        if h in FORBIDDEN_MATCHES:
            err(ext, f"광범위 호스트 권한 금지: {h}")
        if not re.match(r"^(https?|\*)://[\w*.-]+/", h):
            err(ext, f"호스트 패턴 형식 의심: {h}")

    # content_scripts
    for cs in m.get("content_scripts", []):
        for js in cs.get("js", []):
            if not os.path.exists(os.path.join(ROOT, ext, js)):
                err(ext, f"content_scripts 파일 없음: {js}")
        for mt in cs.get("matches", []):
            if mt in FORBIDDEN_MATCHES:
                err(ext, f"광범위 match 금지: {mt}")

    # action / icons
    action = m.get("action") or {}
    popup = action.get("default_popup")
    if popup and not os.path.exists(os.path.join(ROOT, ext, popup)):
        err(ext, f"default_popup 파일 없음: {popup}")
    icons = m.get("icons") or {}
    for size in ICON_SIZES:
        rel = icons.get(str(size))
        if not rel:
            err(ext, f"icons[{size}] 항목 없음")
            continue
        p = os.path.join(ROOT, ext, rel)
        if not os.path.exists(p):
            err(ext, f"아이콘 파일 없음: {rel}")
        else:
            size_bytes = os.path.getsize(p)
            if size_bytes < 200:
                err(ext, f"아이콘 파일이 비어 있음: {rel} ({size_bytes}B)")
        # 실제 PNG 크기 확인
        try:
            from PIL import Image
            with Image.open(p) as im:
                if im.size != (size, size):
                    err(ext, f"{rel} 크기가 {im.size} (기대 {size}x{size})")
        except Exception as exc:  # noqa: BLE001
            err(ext, f"아이콘 읽기 실패 {rel}: {exc}")

    bg = (m.get("background") or {}).get("service_worker")
    if bg and not os.path.exists(os.path.join(ROOT, ext, bg)):
        err(ext, f"service_worker 파일 없음: {bg}")

    # 스토어 필수 산출물
    for doc in ("README.md", "STORE_LISTING.md"):
        if not os.path.exists(os.path.join(ROOT, ext, doc)):
            err(ext, f"{doc} 없음")

    notes.append(
        f"[{ext}] name {len(name)}자 / desc {len(desc)}자 / 권한 {sorted(perms)} / 호스트 {len(hosts)}개"
    )
    return m


def check_html_assets(ext):
    """팝업·인쇄 페이지가 참조하는 로컬 파일이 모두 있는지 확인한다."""
    ext_dir = os.path.join(ROOT, ext)
    for base, dirs, files in os.walk(ext_dir):
        dirs[:] = [d for d in dirs if d not in {"node_modules", "tests"}]
        for fn in files:
            if not fn.endswith(".html"):
                continue
            path = os.path.join(base, fn)
            html = open(path, encoding="utf-8").read()
            refs = re.findall(r'(?:src|href)="([^"]+)"', html)
            for ref in refs:
                if ref.startswith(("http://", "https://", "#", "data:", "mailto:")):
                    continue
                target = os.path.normpath(os.path.join(os.path.dirname(path), ref.split("?")[0]))
                if not os.path.exists(target):
                    err(ext, f"{os.path.relpath(path, ext_dir)} 가 참조하는 파일 없음: {ref}")


def scan_sources(ext):
    bad_js, forbidden_hits = [], []
    for base, dirs, files in os.walk(os.path.join(ROOT, ext)):
        dirs[:] = [d for d in dirs if d not in {"node_modules", "tests"}]
        for fn in files:
            p = os.path.join(base, fn)
            rel = os.path.relpath(p, os.path.join(ROOT, ext))
            try:
                text = open(p, encoding="utf-8").read()
            except (UnicodeDecodeError, OSError):
                continue
            for token in FORBIDDEN_TEXT:
                if token in text:
                    forbidden_hits.append(f"{rel}: '{token}'")
            if fn.endswith(".js"):
                if re.search(r"\beval\s*\(", text):
                    bad_js.append(f"{rel}: eval(")
                if re.search(r"new\s+Function\s*\(", text):
                    bad_js.append(f"{rel}: new Function(")
                if re.search(r"document\.write\s*\(", text):
                    bad_js.append(f"{rel}: document.write(")
    if bad_js:
        err(ext, "원격/동적 코드 패턴: " + "; ".join(bad_js))
    if forbidden_hits:
        err(ext, "금지 문구 발견: " + "; ".join(forbidden_hits))


def main():
    print("=" * 78)
    print("크롬 확장 3종 manifest · 권한 · 파일 검증")
    print("=" * 78)
    for ext in EXTS:
        check_manifest(ext)
        check_html_assets(ext)
        scan_sources(ext)

    for n in notes:
        print("  · " + n)
    print()
    if warnings:
        print("주의:")
        for w in warnings:
            print("  ! " + w)
        print()
    if errors:
        print("문제:")
        for e in errors:
            print("  ✗ " + e)
        print(f"\n결과: 문제 {len(errors)}건")
        return 1
    print("결과: 문제 0건 — 3종 모두 MV3 형식·권한 최소화·파일 참조·아이콘 크기·금지 문구 통과")
    return 0


if __name__ == "__main__":
    sys.exit(main())
