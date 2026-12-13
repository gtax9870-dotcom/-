#!/bin/sh
# 계산기를 로컬에서 띄운다. 파일을 그냥 열어도 되지만, 상대 경로·모바일 화면을
# 그대로 보고 싶을 때 쓴다. 파이썬 3만 있으면 된다.
#
#   ./serve.sh          → http://localhost:8000/calc.html
#   PORT=9000 ./serve.sh
set -eu
cd "$(dirname "$0")"
PORT="${PORT:-8000}"
echo "http://localhost:${PORT}/calc.html  (Ctrl+C 로 종료)"
exec python3 -m http.server "$PORT"
