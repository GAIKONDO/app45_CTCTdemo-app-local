/**
 * LFM2モデルのみを取得する関数
 */
import { LlamaCppServerProvider } from './providers/llamaCppProvider';
import { getPrimaryLfmApiUrl } from './lfmUrl';

// LFM2モデルのデフォルトパス
const DEFAULT_LFM2_MODELS_DIR = '/Users/gaikondo/Desktop/test-app/app50_LFM2/ai/models';

// 利用可能なLFM2モデルの定義
const LFM2_MODELS = [
  {
    name: 'LFM2-8B-A1B (Q4_K_M)',
    model: 'lfm2-8b-a1b-q4-k-m',
    file: 'LFM2-8B-A1B-Q4_K_M.gguf',
    size: 5.04 * 1024 * 1024 * 1024, // 5.04GB
  },
  {
    name: 'LFM2.5-1.2B-JP (Q4_K_M)',
    model: 'lfm2.5-1.2b-jp-q4-k-m',
    file: 'LFM2.5-1.2B-JP-Q4_K_M.gguf',
    size: 0.7 * 1024 * 1024 * 1024, // 約0.7GB
  },
];

export async function getAvailableLFM2Models(): Promise<Array<{
  name: string;
  model: string;
  size: number;
  provider: 'llamacpp';
}>> {
  const models: Array<{
    name: string;
    model: string;
    size: number;
    provider: 'llamacpp';
  }> = [];

  const apiUrl = getPrimaryLfmApiUrl();

  // まず、サーバーが起動しているか確認
  let serverRunning = false;
  try {
    const healthCheck = await fetch(`${apiUrl}/health`).catch(() => null);
    serverRunning = healthCheck?.ok || healthCheck?.status === 404;
  } catch (e) {
    // サーバーが起動していない
    console.warn('LlamaCpp Serverの接続確認に失敗:', e);
  }

  // LlamaCppServerProviderモデルを取得（サーバーが起動している場合）
  if (serverRunning) {
    try {
      const llamacppProvider = new LlamaCppServerProvider(apiUrl);
      const llamacppModels = await llamacppProvider.listModels();
      
      // LFM2モデルをフィルタリング（LFM2を含むモデルのみ）
      const lfm2Models = llamacppModels.filter(m => 
        m.name.toLowerCase().includes('lfm2') || 
        m.id.toLowerCase().includes('lfm2')
      );
      
      if (lfm2Models.length > 0) {
        models.push(...lfm2Models.map(m => ({
          name: m.name,
          model: m.id,
          size: m.size || 0,
          provider: 'llamacpp' as const,
        })));
      }
    } catch (error) {
      console.warn('LlamaCppServerProviderモデルの取得に失敗:', error);
    }
  }

  // サーバーが起動している場合、またはモデルが見つからない場合、デフォルトのLFM2モデルを追加
  if (serverRunning && models.length === 0) {
    // サーバーが起動しているがモデル一覧が取得できない場合、デフォルトモデルを追加
    models.push({
      name: LFM2_MODELS[0].name,
      model: LFM2_MODELS[0].model,
      size: LFM2_MODELS[0].size,
      provider: 'llamacpp' as const,
    });
  } else if (serverRunning) {
    // サーバーが起動していて、既にモデルが見つかっている場合はそのまま返す
    return models;
  }

  // サーバーが起動していない場合でも、利用可能なモデルとして追加
  // （ユーザーがサーバーを起動する準備ができていることを示す）
  if (models.length === 0) {
    // デフォルトのLFM2モデルを追加
    models.push({
      name: LFM2_MODELS[0].name,
      model: LFM2_MODELS[0].model,
      size: LFM2_MODELS[0].size,
      provider: 'llamacpp' as const,
    });
  }

  return models;
}

