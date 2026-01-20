#!/bin/bash
# LFM2 複数サーバー起動スクリプト（雛形）

set -euo pipefail

LFM2_DIR="/Users/gaikondo/Desktop/test-app/app50_LFM2"
MODEL_FILE="$LFM2_DIR/ai/models/LFM2-8B-A1B-Q4_K_M.gguf"
LOG_DIR="$(pwd)/tmp/lfm2-logs"

# 起動するポートを指定（必要に応じて変更）
PORTS=(8080 8081 8082)

# GPUを使うポート（それ以外はCPU運用にする）
GPU_PORTS=(8080)

if [ ! -d "$LFM2_DIR" ]; then
  echo "❌ LFM2ディレクトリが見つかりません: $LFM2_DIR"
  exit 1
fi

if [ ! -f "$MODEL_FILE" ]; then
  echo "❌ モデルファイルが見つかりません: $MODEL_FILE"
  exit 1
fi

echo "🚀 LFM2サーバーを複数起動します..."
echo "   モデル: $MODEL_FILE"
echo "   ポート: ${PORTS[*]}"
echo ""

cd "$LFM2_DIR"
mkdir -p "$LOG_DIR"

for port in "${PORTS[@]}"; do
  logFile="$LOG_DIR/lfm2_server_${port}.log"
  echo "▶ 起動: port=$port (log: $logFile)"
  if [[ " ${GPU_PORTS[*]} " == *" ${port} "* ]]; then
    PORT="$port" CTX=8192 NGL=999 ./ai/bin/run_lfm2_server.sh "$MODEL_FILE" > "$logFile" 2>&1 &
  else
    # CPU運用: Metalを無効化して起動（GPUメモリ競合を避ける）
    PORT="$port" CTX=4096 NGL=0 LLAMA_METAL=0 GGML_METAL=0 ./ai/bin/run_lfm2_server.sh "$MODEL_FILE" > "$logFile" 2>&1 &
  fi
done

echo ""
echo "✅ 起動しました。停止するには以下を実行してください:"
echo "   pkill -f run_lfm2_server.sh"
