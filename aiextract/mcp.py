#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""MCP 서버 (stdio · JSON-RPC 2.0). 표준 라이브러리만 씁니다.

지원: initialize, tools/list, tools/call, ping. 알림(notification)에는 응답하지
않습니다. 한 줄에 JSON 하나씩 읽고 한 줄에 하나씩 씁니다.

    python3 -m aiextract serve

Claude Desktop·에이전트 러너의 stdio MCP 설정에 위 명령을 넣으면,
모델은 문장을 쓰고 숫자는 이 서버가 계산합니다.
"""
from __future__ import annotations

import json
import sys
from typing import Dict, Optional

from . import catalog as _catalog
from . import emit as _emit
from . import parser as _parser
from . import validate as _validate

PROTOCOL = "2024-11-05"


class ToolError(Exception):
    pass


def _call_tool(name: str, args: Dict[str, object]) -> Dict[str, object]:
    if name == "extract_document":
        text = str(args.get("text") or "")
        hint = args.get("hint")
        rec = _parser.parse(text, hint=None)
        if hint in ("invoice", "bill"):
            rec["document"]["type"] = hint
        rec["findings"] = _validate.validate(rec)
        return {"record": rec, "counts": _validate.summarize(rec["findings"])}
    if name == "validate_document":
        rec = args.get("record")
        if not isinstance(rec, dict):
            raise ToolError("record는 extract_document의 출력 객체여야 합니다")
        findings = _validate.validate(rec, as_of=str(args.get("as_of") or "2026-12-13"))
        return {"findings": findings, "counts": _validate.summarize(findings)}
    if name == "analyze_document":
        return _emit.analyze(
            str(args.get("text") or ""),
            year=int(args.get("year") or 2026),
            price=float(args.get("price") or 82.32),
            fx=float(args.get("fx") or 1434),
            mode=str(args.get("mode") or "actual"),
            as_of=str(args.get("as_of") or "2026-12-13"),
        )
    if name == "estimate_cbam":
        key = str(args.get("goods_key") or "")
        est = _catalog.load().estimate(key, float(args.get("tons") or 0),
                                       int(args.get("year") or 2026),
                                       float(args.get("price") or 82.32),
                                       float(args.get("fx") or 1434),
                                       float(args.get("cscf") or 1.0))
        return {k: (round(v, 4) if isinstance(v, float) else v) for k, v in est.items()}
    if name == "list_cbam_goods":
        return {"goods": _catalog.load().goods}
    raise ToolError(f"알 수 없는 도구입니다: {name}")


def handle(msg: Dict[str, object]) -> Optional[Dict[str, object]]:
    """JSON-RPC 메시지 하나 → 응답(또는 None: 알림)."""
    method = msg.get("method")
    mid = msg.get("id")
    if mid is None:  # notification
        return None
    base = {"jsonrpc": "2.0", "id": mid}

    def ok(result: object) -> Dict[str, object]:
        return {**base, "result": result}

    def err(code: int, message: str) -> Dict[str, object]:
        return {**base, "error": {"code": code, "message": message}}

    if method == "initialize":
        return ok({
            "protocolVersion": PROTOCOL,
            "capabilities": {"tools": {"listChanged": False}},
            "serverInfo": {"name": _emit.SERVER_NAME, "version": _emit.VERSION},
            "instructions": "송품장·고지서 자동 추출·이상치 검증·CBAM 인증서 산정. 숫자는 결정적 규칙으로 계산합니다.",
        })
    if method == "ping":
        return ok({})
    if method == "tools/list":
        return ok({"tools": _emit.tools()})
    if method == "tools/call":
        params = msg.get("params") or {}
        name = str(params.get("name") or "")
        args = params.get("arguments") or {}
        try:
            result = _call_tool(name, args if isinstance(args, dict) else {})
        except ToolError as e:
            return ok({"content": [{"type": "text", "text": str(e)}], "isError": True})
        except Exception as e:  # 도구 하나가 죽어도 서버는 살아 있어야 합니다
            return ok({"content": [{"type": "text", "text": f"{type(e).__name__}: {e}"}],
                       "isError": True})
        return ok({"content": [{"type": "text", "text": json.dumps(result, ensure_ascii=False)}],
                   "isError": False})
    return err(-32601, f"Method not found: {method}")


def serve(stdin=None, stdout=None) -> None:
    stdin = stdin or sys.stdin
    stdout = stdout or sys.stdout
    for line in stdin:
        line = line.strip()
        if not line:
            continue
        try:
            msg = json.loads(line)
        except json.JSONDecodeError:
            stdout.write(json.dumps({"jsonrpc": "2.0", "id": None,
                                     "error": {"code": -32700, "message": "Parse error"}}) + "\n")
            stdout.flush()
            continue
        resp = handle(msg) if isinstance(msg, dict) else None
        if resp is not None:
            stdout.write(json.dumps(resp, ensure_ascii=False) + "\n")
            stdout.flush()
