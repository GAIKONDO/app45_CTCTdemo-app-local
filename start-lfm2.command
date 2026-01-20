#!/bin/bash
# LFM2サーバー起動（ワンクリック用）

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")" && pwd)"

cd "$ROOT_DIR"
bash "scripts/start-lfm2-servers.sh"
