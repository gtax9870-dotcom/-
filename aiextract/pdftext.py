#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""의존성 없는 PDF 텍스트 추출기 (표준 라이브러리만).

PDF는 텍스트를 '그리기 명령'으로 담습니다. 이 모듈은 그중 흔한 것만 읽습니다:

  - 스트림: FlateDecode(zlib) / 무압축
  - 문자열: (리터럴) · <16진수> — UTF-16BE(BOM)·PDFDocEncoding·WinAnsi
  - CID 폰트: ToUnicode CMap(bfchar·bfrange)을 읽어 글리프 코드 → 유니코드
  - 배치: Tj, TJ, ', ", Td, TD, T*, ET

읽지 못하는 것: 스캔 이미지 PDF(OCR 필요), 암호화 PDF, ToUnicode가 없는
서브셋 폰트, 여러 폰트의 코드 공간이 겹치는 문서(CMap을 합쳐 쓰므로 드물게
글자가 섞일 수 있음). 그런 파일은 pypdf·PyMuPDF가 있으면 그쪽으로 넘어갑니다.

실무 원칙: 못 읽으면 **빈 문자열을 돌려주고 그 사실을 알립니다**(stats).
조용히 절반만 읽어 '없는 항목'으로 처리하는 것이 가장 위험하기 때문입니다.
"""
from __future__ import annotations

import base64
import re
import zlib
from typing import Dict, List, Tuple


class PdfTextError(Exception):
    pass


def _decode_pdf_string(raw: bytes) -> str:
    """PDF 문자열 바이트 → 유니코드."""
    if raw.startswith(b"\xfe\xff"):
        return raw[2:].decode("utf-16-be", "replace")
    if raw.startswith(b"\xff\xfe"):
        return raw[2:].decode("utf-16-le", "replace")
    # PDFDocEncoding은 Latin-1과 거의 같고, 한글은 대개 UTF-16BE로 들어옵니다.
    return raw.decode("cp1252", "replace")


_ESCAPES = {
    b"n": b"\n", b"r": b"\r", b"t": b"\t", b"b": b"\b", b"f": b"\f",
    b"(": b"(", b")": b")", b"\\": b"\\",
}


def _unescape_literal(body: bytes) -> bytes:
    out = bytearray()
    i = 0
    while i < len(body):
        ch = body[i:i + 1]
        if ch != b"\\":
            out += ch
            i += 1
            continue
        nxt = body[i + 1:i + 2]
        if nxt in _ESCAPES:
            out += _ESCAPES[nxt]
            i += 2
        elif nxt.isdigit():
            m = re.match(rb"[0-7]{1,3}", body[i + 1:i + 4])
            out.append(int(m.group(0), 8) & 0xFF)
            i += 1 + len(m.group(0))
        elif nxt in (b"\n", b"\r"):
            i += 2
        else:
            out += nxt
            i += 2
    return bytes(out)


# ── ToUnicode CMap ───────────────────────────────────────────

def _parse_cmap(stream: bytes) -> Dict[int, str]:
    """beginbfchar / beginbfrange → {코드: 글자}"""
    mapping: Dict[int, str] = {}
    for block in re.findall(rb"beginbfchar(.*?)endbfchar", stream, re.S):
        for src, dst in re.findall(rb"<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>", block):
            mapping[int(src, 16)] = _utf16_hex(dst)
    for block in re.findall(rb"beginbfrange(.*?)endbfrange", stream, re.S):
        for m in re.finditer(rb"<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*(<([0-9A-Fa-f]+)>|\[(.*?)\])", block, re.S):
            lo, hi = int(m.group(1), 16), int(m.group(2), 16)
            if hi - lo > 65535:
                continue
            if m.group(4) is not None:
                base = bytearray(bytes.fromhex(m.group(4).decode("ascii")))
                for off in range(hi - lo + 1):
                    cur = bytearray(base)
                    # 마지막 바이트에 오프셋을 더합니다(표준 CMap 규칙)
                    val = int.from_bytes(cur[-2:], "big") + off
                    cur[-2:] = val.to_bytes(2, "big")
                    mapping[lo + off] = bytes(cur).decode("utf-16-be", "replace")
            else:
                items = re.findall(rb"<([0-9A-Fa-f]+)>", m.group(5) or b"")
                for off, item in enumerate(items[:hi - lo + 1]):
                    mapping[lo + off] = _utf16_hex(item)
    return mapping


def _utf16_hex(h: bytes) -> str:
    try:
        return bytes.fromhex(h.decode("ascii")).decode("utf-16-be", "replace")
    except ValueError:
        return ""


def _decode_hex_with_cmap(hexbody: bytes, cmap: Dict[int, str]) -> str:
    if not cmap:
        return ""
    raw = bytes.fromhex(hexbody.decode("ascii"))
    if len(raw) % 2:
        return ""
    out: List[str] = []
    for i in range(0, len(raw), 2):
        code = (raw[i] << 8) | raw[i + 1]
        if code not in cmap:
            return ""  # 한 글자라도 매핑이 없으면 이 문자열은 다른 폰트·인코딩
        out.append(cmap[code])
    return "".join(out)


_STR_TOKEN = re.compile(rb"\((?:\\.|[^\\()])*\)|<[0-9A-Fa-f\s]*>", re.S)
_TOKEN = re.compile(
    rb"/([^\s/<>\[\]()]+)\s+[-\d.]+\s+Tf"      # 글꼴 선택 (/F2+0 같은 이름 포함)
    rb"|(\((?:\\.|[^\\()])*\)|<[0-9A-Fa-f\s]*>)"  # 문자열
    rb"|(?<![A-Za-z])(T\*|Td|TD|ET|BT)(?![A-Za-z])"     # 줄바꿈·블록
)


def _decode_token(tok: bytes, font: Dict[str, object] | None) -> str:
    cmap = (font or {}).get("cmap") or {}
    width = int((font or {}).get("bytes", 2) or 2)
    if tok.startswith(b"("):
        raw = _unescape_literal(tok[1:-1])
        if cmap:
            text = _decode_bytes_with_cmap(raw, cmap, width)
            if text:
                return text
        return _decode_pdf_string(raw)
    hexbody = re.sub(rb"\s", b"", tok[1:-1])
    if not hexbody:
        return ""
    if len(hexbody) % 2:
        hexbody += b"0"
    try:
        raw = bytes.fromhex(hexbody.decode("ascii"))
    except ValueError:
        return ""
    if cmap:
        text = _decode_bytes_with_cmap(raw, cmap, width)
        if text:
            return text
    return _decode_pdf_string(raw)


def _decode_bytes_with_cmap(raw: bytes, cmap: Dict[int, str], width: int) -> str:
    """폰트의 ToUnicode로 코드 → 글자. 하나라도 매핑이 없으면 빈 문자열."""
    if not raw:
        return ""
    if width == 2 and len(raw) % 2:
        return ""
    step = width if width in (1, 2) else 2
    out: List[str] = []
    for i in range(0, len(raw) - step + 1, step):
        code = int.from_bytes(raw[i:i + step], "big")
        ch = cmap.get(code)
        if ch is None:
            return ""
        out.append(ch)
    return "".join(out)


def _split_lines(content: bytes, fonts: Dict[str, Dict[str, object]] | None = None) -> List[str]:
    """글꼴 선택(Tf)을 따라가며 문자열을 해독하고 Td/TD/T*/ET에서 줄을 끊습니다."""
    lines: List[str] = []
    buf: List[str] = []
    cur: Dict[str, object] | None = None
    for m in _TOKEN.finditer(content):
        if m.group(1) is not None:
            cur = (fonts or {}).get(m.group(1).decode("latin-1"))
            continue
        if m.group(2) is not None:
            piece = _decode_token(m.group(2), cur)
            if piece:
                buf.append(piece)
            continue
        if buf:
            lines.append(_join(buf))
            buf = []
    if buf:
        lines.append(_join(buf))
    return [ln for ln in lines if ln.strip()]


def _join(parts: List[str]) -> str:
    # 한 줄 안의 조각은 그대로 붙입니다. PDF는 띄어쓰기도 글자로 넣기 때문에,
    # 임의로 공백을 더하면 "열연 코일"이 "열연  코일"처럼 어긋납니다.
    return "".join(p for p in parts if p)


def _streams(data: bytes) -> List[bytes]:
    """모든 스트림을 풀어서 돌려줍니다(풀 수 있는 것만)."""
    out: List[bytes] = []
    for m in re.finditer(rb"stream\r?\n", data):
        start = m.end()
        end = data.find(b"endstream", start)
        if end == -1:
            continue
        raw = data[start:end]
        if raw.endswith(b"\r\n"):
            raw = raw[:-2]
        elif raw.endswith(b"\n"):
            raw = raw[:-1]
        head = data[max(0, m.start() - 400):m.start()]
        if b"/Subtype /Image" in head or b"/DCTDecode" in head or b"/JPXDecode" in head:
            continue
        if b"ASCII85Decode" in head:
            raw = _a85(raw)
            if raw is None:
                continue
        if b"FlateDecode" in head:
            try:
                out.append(zlib.decompress(raw))
                continue
            except zlib.error:
                try:
                    out.append(zlib.decompressobj().decompress(raw))
                    continue
                except zlib.error:
                    continue
        out.append(raw)
    return out


def _a85(raw: bytes) -> bytes | None:
    """ASCII85 스트림 → 원래 바이트. 실패하면 None(다른 필터로 시도)."""
    body = raw.strip()
    if not body.endswith(b"~>"):
        body = body + b"~>"
    try:
        return base64.a85decode(body, adobe=True, ignorechars=b" \t\r\n\x00")
    except Exception:
        try:
            return base64.a85decode(body.replace(b"~>", b""), adobe=False,
                                    ignorechars=b" \t\r\n\x00")
        except Exception:
            return None


def extract_text(data: bytes, backend: str = "builtin") -> Tuple[str, Dict[str, object]]:
    """PDF 바이트 → (텍스트, 통계). backend: builtin | pypdf | fitz | auto."""
    stats: Dict[str, object] = {"backend": backend, "pages_text_found": 0,
                                "text_ops": 0, "cmap_codes": 0}
    if backend in ("auto", "pypdf", "fitz"):
        text, used = _extract_external(data, backend)
        if text.strip():
            stats["backend"] = used
            stats["pages_text_found"] = 1
            stats["text_ops"] = text.count("\n") + 1
            return text, stats
        if backend != "auto":
            stats["backend"] = "builtin"
    text, info = _extract_builtin(data)
    stats.update(info)
    stats["pages_text_found"] = 1 if text.strip() else 0
    return text, stats


def _extract_external(data: bytes, backend: str) -> Tuple[str, str]:
    if backend in ("auto", "fitz"):
        try:
            import importlib

            module = None
            for name in ("pymupdf", "fitz"):
                try:
                    module = importlib.import_module(name)
                    break
                except ImportError:
                    continue
            if module is not None:
                doc = module.open(stream=data, filetype="pdf")
                return "\n".join(page.get_text() for page in doc), "pymupdf"
        except Exception:
            if backend == "fitz":
                return "", ""
    if backend in ("auto", "pypdf"):
        try:
            import io

            from pypdf import PdfReader  # type: ignore

            reader = PdfReader(io.BytesIO(data))
            return "\n".join((p.extract_text() or "") for p in reader.pages), "pypdf"
        except Exception:
            return "", ""
    return "", ""


def _objects(data: bytes) -> Dict[int, bytes]:
    """`N 0 obj ... endobj` 본문. 객체 스트림(PDF 1.5+) 안의 객체는 읽지 않습니다."""
    out: Dict[int, bytes] = {}
    for m in re.finditer(rb"(\d+)\s+0\s+obj\b(.*?)endobj", data, re.S):
        out[int(m.group(1))] = m.group(2)
    return out


def _stream_of(obj_body: bytes, data: bytes) -> bytes | None:
    """객체 본문 안의 스트림을 풀어서 돌려줍니다."""
    m = re.search(rb"stream\r?\n", obj_body)
    if not m:
        return None
    raw = obj_body[m.end():]
    end = raw.rfind(b"endstream")
    if end != -1:
        raw = raw[:end]
    head = obj_body[:m.start()]
    if b"ASCII85Decode" in head:
        raw = _a85(raw) or b""
    if b"FlateDecode" in head:
        try:
            return zlib.decompress(raw)
        except zlib.error:
            try:
                return zlib.decompressobj().decompress(raw)
            except zlib.error:
                return raw
    return raw


def _fonts(data: bytes, objects: Dict[int, bytes]) -> Dict[str, Dict[str, object]]:
    """리소스 이름(/F1, /F2+0) → {cmap, bytes}. ToUnicode가 있으면 해독에 씁니다.

    /Font 사전은 페이지 안에 직접 올 수도 있고(`/Font << ... >>`),
    간접 객체를 가리킬 수도 있습니다(`/Font 1 0 R`). 둘 다 따라갑니다.
    """
    fonts: Dict[str, Dict[str, object]] = {}
    name_num = rb"/([^\s/<>\[\]()]+)\s+(\d+)\s+0\s+R"
    for body in objects.values():
        for m in re.finditer(rb"/Font\s*(<<(.*?)>>|(\d+)\s+0\s+R)", body, re.S):
            if m.group(2) is not None:
                block = m.group(2)
            else:
                block = objects.get(int(m.group(3)), b"")
            for name, num in re.findall(name_num, block):
                fobj = objects.get(int(num), b"")
                info: Dict[str, object] = {"bytes": 2 if b"/Type0" in fobj else 1, "cmap": {}}
                tu = re.search(rb"/ToUnicode\s+(\d+)\s+0\s+R", fobj)
                if tu:
                    cm = _stream_of(objects.get(int(tu.group(1)), b""), data)
                    if cm:
                        info["cmap"] = _parse_cmap(cm)
                fonts[name.decode("latin-1")] = info
        # 폰트 사전이 객체로 따로 있는 경우도 훑습니다
    for body in objects.values():
        if b"/BaseFont" in body:
            tu = re.search(rb"/ToUnicode\s+(\d+)\s+0\s+R", body)
            nm = re.search(rb"/Name\s*/([^\s/<>\[\]()]+)", body)
            if nm and tu:
                cm = _stream_of(objects.get(int(tu.group(1)), b""), data)
                key = nm.group(1).decode("latin-1")
                if cm and key not in fonts:
                    fonts[key] = {"bytes": 2 if b"/Type0" in body else 1,
                                  "cmap": _parse_cmap(cm)}
    return fonts


def _extract_builtin(data: bytes) -> Tuple[str, Dict[str, object]]:
    if b"%PDF" not in data[:1024]:
        raise PdfTextError("PDF 헤더가 아닙니다")
    if b"/Encrypt" in data:
        raise PdfTextError("암호화된 PDF입니다 — 비밀번호를 먼저 풀어야 합니다")
    objects = _objects(data)
    fonts = _fonts(data, objects) if objects else {}
    streams = _streams(data)
    lines: List[str] = []
    text_ops = 0
    for stream in streams:
        if not re.search(rb"\b(Tj|TJ|Td|TD|T\*|BT)\b", stream):
            continue
        text_ops += len(re.findall(rb"\b(Tj|TJ)\b", stream)) or 1
        lines.extend(_split_lines(stream, fonts))
    cmap_codes = sum(len(f.get("cmap") or {}) for f in fonts.values())
    return "\n".join(lines), {"backend": "builtin", "text_ops": text_ops,
                              "cmap_codes": cmap_codes}
