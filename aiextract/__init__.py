#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""opencore-extract — 송품장·고지서 자동 추출·이상치 검증 (오픈코어 프로토타입).

계산기(cbam.html)의 상수와 같은 값을 쓰고, 숫자는 결정적 규칙으로만 만듭니다.
LLM은 이 모듈을 도구로 부릅니다 — 문장은 모델이, 숫자는 코드가.
"""
from . import catalog, emit, parser, pdftext, validate  # noqa: F401

__all__ = ["catalog", "emit", "parser", "pdftext", "validate"]
__version__ = "0.1.0"
