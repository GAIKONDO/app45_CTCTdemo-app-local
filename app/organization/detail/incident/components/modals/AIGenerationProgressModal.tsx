'use client';

import React from 'react';

export type GenerationStep = 
  | 'initializing'
  | 'preprocessing'
  | 'chunking'
  | 'extracting'
  | 'finalizing'
  | 'metadata-summary'
  | 'metadata-entities'
  | 'metadata-relations'
  | 'saving'
  | 'completed';

interface AIGenerationProgressModalProps {
  isOpen: boolean;
  currentStep: GenerationStep;
  currentChunk?: number;
  totalChunks?: number;
  totalQACount?: number;
  currentChunkQACount?: number;
  generationType: 'incident' | 'response' | 'recovery';
  parallelEnabled?: boolean;
  maxConcurrency?: number;
}

const stepLabels: Record<GenerationStep, string> = {
  initializing: '初期化中',
  preprocessing: 'QAログを前処理中',
  chunking: 'チャンクに分割中',
  extracting: '情報抽出中',
  finalizing: '最終サマリを生成中',
  'metadata-summary': '要約・キーワード・セマンティック情報を生成中',
  'metadata-entities': 'エンティティを生成中',
  'metadata-relations': 'リレーションを生成中',
  saving: '保存中',
  completed: '完了',
};

const getStepDescription = (
  step: GenerationStep,
  totalQACount?: number,
  currentChunkQACount?: number
): string => {
  const baseDescriptions: Record<GenerationStep, string> = {
    initializing: 'AI生成を開始しています...',
    preprocessing: 'QAログを重要度順にソートし、既存要約を優先使用するよう前処理しています',
    chunking: totalQACount !== undefined
      ? `トークン数に基づいてQAログをチャンクに分割しています（全${totalQACount}件のQA）`
      : 'トークン数に基づいてQAログをチャンクに分割しています',
    extracting: currentChunkQACount !== undefined
      ? `各チャンクから重要情報を抽出しています（現在のチャンク: ${currentChunkQACount}件のQA）`
      : '各チャンクから重要情報を抽出しています',
    finalizing: '抽出した情報を統合して最終サマリを生成しています',
    'metadata-summary': '要約・キーワード・セマンティック情報を生成しています',
    'metadata-entities': '要約からエンティティを抽出しています',
    'metadata-relations': 'メタデータとエンティティからリレーションを生成しています',
    saving: '生成されたサマリを保存しています',
    completed: '生成が完了しました',
  };
  return baseDescriptions[step];
};

const generationTypeLabels = {
  incident: '障害報告',
  response: '対応方法',
  recovery: '復旧手順',
};

export default function AIGenerationProgressModal({
  isOpen,
  currentStep,
  currentChunk,
  totalChunks,
  totalQACount,
  currentChunkQACount,
  generationType,
  parallelEnabled,
  maxConcurrency,
}: AIGenerationProgressModalProps) {
  if (!isOpen) return null;

  const steps: GenerationStep[] = [
    'extracting',
    'finalizing',
    'metadata-summary',
    'metadata-entities',
    'metadata-relations',
    'saving',
  ];

  const displayStep = steps.includes(currentStep) ? currentStep : steps[0];
  const currentStepIndex = Math.max(0, steps.indexOf(displayStep));
  const isExtracting = displayStep === 'extracting' && currentChunk !== undefined && totalChunks !== undefined;
  const parallelCount = parallelEnabled ? Math.max(1, maxConcurrency ?? 1) : 1;

  return (
    <div
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: 'rgba(0, 0, 0, 0.5)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 10000,
      }}
    >
      <div
        style={{
          backgroundColor: '#FFFFFF',
          borderRadius: '16px',
          padding: '32px',
          width: '90%',
          maxWidth: '800px',
          maxHeight: '90vh',
          overflowY: 'auto',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
        }}
      >
        <h2
          style={{
            fontSize: '24px',
            fontWeight: '700',
            color: '#1E293B',
            marginBottom: '8px',
          }}
        >
          AI生成中: {generationTypeLabels[generationType]}
        </h2>
        <p
          style={{
            fontSize: '14px',
            color: '#6B7280',
            marginBottom: '32px',
          }}
        >
          階層的抽出方式で高精度なサマリを生成しています
        </p>

        {/* フロー図 */}
        <div style={{ marginBottom: '32px' }}>
          <h3
            style={{
              fontSize: '16px',
              fontWeight: '600',
              color: '#374151',
              marginBottom: '16px',
            }}
          >
            処理フロー
          </h3>
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
            }}
          >
            {steps.map((step, index) => {
              const isActive = index === currentStepIndex;
              const isCompleted = index < currentStepIndex;
              const isExtractingStep = step === 'extracting' && isExtracting;
              const runningCount = isActive
                ? (step === 'extracting' && totalChunks !== undefined
                  ? Math.min(parallelCount, totalChunks)
                  : parallelCount)
                : 0;
              const idleCount = isActive ? Math.max(0, parallelCount - runningCount) : parallelCount;

              return (
                <div key={step} style={{ display: 'flex', alignItems: 'flex-start', gap: '12px' }}>
                  {/* ステップ番号と接続線 */}
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                    <div
                      style={{
                        width: '32px',
                        height: '32px',
                        borderRadius: '50%',
                        backgroundColor: isCompleted
                          ? '#10B981'
                          : isActive
                          ? '#3B82F6'
                          : '#E5E7EB',
                        color: isCompleted || isActive ? '#FFFFFF' : '#9CA3AF',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: '14px',
                        fontWeight: '600',
                        transition: 'all 0.3s ease',
                      }}
                    >
                      {isCompleted ? '✓' : index + 1}
                    </div>
                    {index < steps.length - 1 && (
                      <div
                        style={{
                          width: '2px',
                          height: '40px',
                          backgroundColor: isCompleted ? '#10B981' : '#E5E7EB',
                          marginTop: '4px',
                          transition: 'all 0.3s ease',
                        }}
                      />
                    )}
                  </div>

                  {/* ステップ内容 */}
                  <div style={{ flex: 1, paddingTop: '4px' }}>
                    <div
                      style={{
                        fontSize: '15px',
                        fontWeight: isActive ? '600' : '500',
                        color: isActive ? '#1E293B' : isCompleted ? '#6B7280' : '#9CA3AF',
                        marginBottom: '4px',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                      }}
                    >
                      <span>
                        {stepLabels[step]}
                        {isExtractingStep && (
                          <span style={{ marginLeft: '8px', color: '#3B82F6' }}>
                            (チャンク {currentChunk}/{totalChunks})
                          </span>
                        )}
                      </span>
                      {isActive && (
                        <span style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                          <span
                            style={{
                              fontSize: '12px',
                              color: '#0F766E',
                              backgroundColor: '#ECFDF3',
                              border: '1px solid #A7F3D0',
                              borderRadius: '999px',
                              padding: '2px 8px',
                            }}
                          >
                            稼働中AI: {runningCount}
                          </span>
                          <span
                            style={{
                              fontSize: '12px',
                              color: '#475569',
                              backgroundColor: '#F1F5F9',
                              border: '1px solid #E2E8F0',
                              borderRadius: '999px',
                              padding: '2px 8px',
                            }}
                          >
                            待機中AI: {idleCount}
                          </span>
                        </span>
                      )}
                    </div>
                    <div
                      style={{
                        fontSize: '13px',
                        color: isActive ? '#6B7280' : '#9CA3AF',
                      }}
                    >
                      {getStepDescription(
                        step,
                        step === 'chunking' ? totalQACount : undefined,
                        step === 'extracting' ? currentChunkQACount : undefined
                      )}
                    </div>
                    {isActive && (
                      <div
                        style={{
                          marginTop: '8px',
                          width: '100%',
                          height: '4px',
                          backgroundColor: '#E5E7EB',
                          borderRadius: '2px',
                          overflow: 'hidden',
                        }}
                      >
                        <div
                          style={{
                            height: '100%',
                            backgroundColor: '#3B82F6',
                            width: isExtractingStep && totalChunks
                              ? `${(currentChunk! / totalChunks) * 100}%`
                              : '60%',
                            animation: 'pulse 1.5s ease-in-out infinite',
                          }}
                        />
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* 現在のステップ詳細 */}
        <div
          style={{
            padding: '16px',
            backgroundColor: '#F3F4F6',
            borderRadius: '8px',
            marginTop: '24px',
          }}
        >
          <div
            style={{
              fontSize: '14px',
              fontWeight: '600',
              color: '#374151',
              marginBottom: '8px',
            }}
          >
            現在の処理
          </div>
          <div
            style={{
              fontSize: '13px',
              color: '#6B7280',
            }}
          >
            {getStepDescription(
              displayStep,
              displayStep === 'chunking' ? totalQACount : undefined,
              displayStep === 'extracting' ? currentChunkQACount : undefined
            )}
            {isExtracting && (
              <span style={{ display: 'block', marginTop: '4px', color: '#3B82F6' }}>
                チャンク {currentChunk}/{totalChunks} を処理中...
                {currentChunkQACount !== undefined && (
                  <span style={{ display: 'block', marginTop: '2px' }}>
                    （このチャンクには {currentChunkQACount} 件のQAが含まれています）
                  </span>
                )}
              </span>
            )}
            {displayStep === 'chunking' && totalQACount !== undefined && totalChunks !== undefined && (
              <span style={{ display: 'block', marginTop: '4px', color: '#3B82F6' }}>
                全{totalQACount}件のQAを{totalChunks}個のチャンクに分割しました
                {totalChunks > 0 && (
                  <span style={{ display: 'block', marginTop: '2px' }}>
                    （1チャンクあたり平均 {Math.ceil(totalQACount / totalChunks)} 件のQA）
                  </span>
                )}
              </span>
            )}
          </div>
        </div>
      </div>

      <style jsx>{`
        @keyframes pulse {
          0%, 100% {
            opacity: 1;
          }
          50% {
            opacity: 0.5;
          }
        }
      `}</style>
    </div>
  );
}
