'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { getAvailableOllamaModels } from '@/lib/pageGeneration';

type EmbeddingProvider = 'openai' | 'ollama';

interface RegenerationSettingsProps {
  embeddingProvider: EmbeddingProvider;
  embeddingModel: string;
  onChangeProvider: (provider: EmbeddingProvider) => void;
  onChangeModel: (model: string) => void;
}

export default function RegenerationSettings({
  embeddingProvider,
  embeddingModel,
  onChangeProvider,
  onChangeModel,
}: RegenerationSettingsProps) {
  const [ollamaModels, setOllamaModels] = useState<Array<{ value: string; label: string }>>([]);
  const [loadingOllamaModels, setLoadingOllamaModels] = useState(false);

  const openAiModels = useMemo(() => ([
    { value: 'text-embedding-3-small', label: 'text-embedding-3-small' },
    { value: 'text-embedding-3-large', label: 'text-embedding-3-large' },
  ]), []);

  const loadOllamaModels = async () => {
    setLoadingOllamaModels(true);
    try {
      const models = await getAvailableOllamaModels();
      const formatted = models.map(model => ({ value: model.model, label: model.name }));
      setOllamaModels(formatted);
      if (formatted.length > 0 && !formatted.find(m => m.value === embeddingModel)) {
        onChangeModel(formatted[0].value);
      }
    } catch {
      setOllamaModels([]);
    } finally {
      setLoadingOllamaModels(false);
    }
  };

  useEffect(() => {
    if (embeddingProvider === 'ollama') {
      loadOllamaModels();
    }
  }, [embeddingProvider]);

  return (
    <>
      <p style={{ marginBottom: '16px', color: '#6B7280' }}>
        障害サマリ・対応サマリ・復旧手順の埋め込みを再生成します。
      </p>
      
      {/* 現在の設定表示 */}
      <div style={{
        padding: '12px',
        backgroundColor: '#F9FAFB',
        borderRadius: '6px',
        marginBottom: '16px',
        fontSize: '12px',
        color: '#6B7280',
      }}>
        <div style={{ fontWeight: 500, marginBottom: '4px' }}>現在の設定:</div>
        <div>
          プロバイダー: {embeddingProvider === 'ollama' ? 'Ollama（無料）' : 'OpenAI（有料）'}
        </div>
        <div style={{ marginTop: '4px' }}>
          モデル: {embeddingModel}
        </div>
        {embeddingProvider === 'ollama' && (
          <div style={{ marginTop: '4px', fontSize: '11px', color: '#10B981' }}>
            💡 このモーダルでのみ適用されます
          </div>
        )}
      </div>

      {/* 埋め込みモデル選択 */}
      <div style={{ marginBottom: '16px', padding: '12px', backgroundColor: '#FFFFFF', borderRadius: '8px', border: '1px solid #E5E7EB' }}>
        <label style={{ display: 'block', marginBottom: '8px', fontWeight: '600', color: '#374151', fontSize: '13px' }}>
          埋め込みモデル選択
        </label>

        <div style={{ marginBottom: '8px' }}>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            {(['openai', 'ollama'] as const).map((provider) => (
              <label
                key={provider}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '6px 12px',
                  border: `2px solid ${embeddingProvider === provider ? '#3B82F6' : '#D1D5DB'}`,
                  borderRadius: '6px',
                  backgroundColor: embeddingProvider === provider ? '#EFF6FF' : '#FFFFFF',
                  cursor: 'pointer',
                  transition: 'all 0.2s',
                  fontSize: '12px',
                  flex: 1,
                  minWidth: '120px',
                }}
              >
                <input
                  type="radio"
                  name="embeddingProvider"
                  value={provider}
                  checked={embeddingProvider === provider}
                  onChange={(e) => {
                    const nextProvider = e.target.value as EmbeddingProvider;
                    onChangeProvider(nextProvider);
                    if (nextProvider === 'openai' && !openAiModels.find(m => m.value === embeddingModel)) {
                      onChangeModel(openAiModels[0]?.value || 'text-embedding-3-small');
                    }
                  }}
                  style={{ cursor: 'pointer' }}
                />
                <span>{provider === 'openai' ? 'OpenAI' : 'Ollama（ローカル）'}</span>
              </label>
            ))}
          </div>
        </div>

        {embeddingProvider === 'openai' && (
          <div>
            <select
              value={embeddingModel}
              onChange={(e) => onChangeModel(e.target.value)}
              style={{
                width: '100%',
                padding: '8px 12px',
                border: '1px solid #D1D5DB',
                borderRadius: '6px',
                fontSize: '14px',
              }}
            >
              {openAiModels.map((model) => (
                <option key={model.value} value={model.value}>
                  {model.label}
                </option>
              ))}
            </select>
          </div>
        )}

        {embeddingProvider === 'ollama' && (
          <div>
            {loadingOllamaModels && (
              <div style={{ padding: '8px', fontSize: '12px', color: '#6B7280' }}>
                🔄 利用可能なモデルを取得中...
              </div>
            )}
            {!loadingOllamaModels && ollamaModels.length === 0 && (
              <div style={{ padding: '8px', fontSize: '12px', color: '#92400E', backgroundColor: '#FEF3C7', borderRadius: '6px', border: '1px solid #FCD34D' }}>
                ⚠️ 利用可能なOllamaモデルが見つかりませんでした
              </div>
            )}
            {!loadingOllamaModels && ollamaModels.length > 0 && (
              <div style={{ display: 'flex', gap: '8px' }}>
                <select
                  value={embeddingModel}
                  onChange={(e) => onChangeModel(e.target.value)}
                  style={{
                    flex: 1,
                    padding: '8px 12px',
                    border: '1px solid #D1D5DB',
                    borderRadius: '6px',
                    fontSize: '14px',
                  }}
                >
                  {ollamaModels.map((model) => (
                    <option key={model.value} value={model.value}>
                      {model.label}
                    </option>
                  ))}
                </select>
                <button
                  onClick={loadOllamaModels}
                  style={{
                    padding: '8px 12px',
                    borderRadius: '6px',
                    border: '1px solid #D1D5DB',
                    backgroundColor: '#F9FAFB',
                    fontSize: '12px',
                    cursor: 'pointer',
                  }}
                >
                  再読み込み
                </button>
              </div>
            )}
          </div>
        )}
      </div>

    </>
  );
}

