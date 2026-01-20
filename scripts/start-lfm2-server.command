#!/bin/bash
# LFM2サーバー起動スクリプト（複数ポート）

cd "$(dirname "$0")/.."
echo "🚀 LFM2サーバーを複数ポートで起動します..."
echo "   詳細は scripts/start-lfm2-servers.sh を参照してください"
echo ""
bash "scripts/start-lfm2-servers.sh"
