#!/usr/bin/env bash
# 크롬 확장 3종 전체 검증 실행기
#  1) 모든 .js 문법 검사 (node --check)
#  2) 단위·팝업 테스트 6종
#  3) manifest·권한·파일 검증
#  4) 스토어 업로드용 zip 생성 및 무결성 검증
#
# 사용: bash tools/run-tests.sh
set -uo pipefail

NODE="${NODE:-/workspace/tmp/node-v22.14.0-linux-x64/bin/node}"
export NODE_PATH="${NODE_PATH:-/workspace/tmp/ext-test/node_modules}"
cd "$(dirname "$0")/.." || exit 1

fail=0
pass_files=0
fail_files=0

echo "=============================================================="
echo "1) JavaScript 문법 검사"
echo "=============================================================="
for f in */manifest.json; do :; done
for f in $(ls */*.js | sort); do
  if "$NODE" --check "$f" 2>/tmp/jscheck.err; then
    echo "  ✓ $f"
  else
    echo "  ✗ $f"
    sed 's/^/      /' /tmp/jscheck.err | head -5
    fail=1
  fi
done

echo
echo "=============================================================="
echo "2) 테스트"
echo "=============================================================="
for t in $(ls tests/*.test.js | sort); do
  out=$("$NODE" "$t" 2>&1)
  code=$?
  last=$(echo "$out" | grep -E "^결과: " | tail -1)
  if [ $code -eq 0 ]; then
    echo "  ✓ $t — ${last:-통과}"
    pass_files=$((pass_files + 1))
  else
    echo "  ✗ $t — ${last:-실패}"
    echo "$out" | grep -A4 "실패:" | head -20 | sed 's/^/      /'
    fail_files=$((fail_files + 1))
    fail=1
  fi
done
echo "  → 테스트 파일 $pass_files개 통과 / $fail_files개 실패"

echo
echo "=============================================================="
echo "3) manifest · 권한 · 파일 검증"
echo "=============================================================="
python3 tools/validate_manifests.py || fail=1

echo
echo "=============================================================="
echo "4) zip 패키징 · 무결성 검증"
echo "=============================================================="
python3 tools/package.py || fail=1

echo
if [ $fail -ne 0 ]; then
  echo "전체 결과: 문제가 있습니다."
  exit 1
fi
echo "전체 결과: 모두 통과"
