import { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import type { TabType, MonthTab, SummaryTab, MonthContent, IncidentLogData } from '../../types';
import { MONTHS, SUMMARY_TABS } from '../../constants';
import { markdownComponents } from '../../utils';

interface AIGenerationModalProps {
  isOpen: boolean;
  activeTab: TabType;
  monthContents: IncidentLogData;
  aiModelType: 'gpt' | 'local' | 'local-lfm';
  aiSelectedModel: string;
  availableAiModels: Array<{ value: string; label: string }>;
  loadingAiLocalModels: boolean;
  loadingAiLfm2Models: boolean;
  aiGenerationInput: string;
  selectedItemIdsForAI: string[];
  selectedSummaryIdsForAI: string[];
  aiSummaryFormat: 'auto' | 'bullet' | 'paragraph' | 'custom';
  aiSummaryLength: number;
  aiCustomPrompt: string;
  isAIGenerating: boolean;
  aiGeneratedContent: string | null;
  originalContent: string | null;
  onSetAiModelType: (type: 'gpt' | 'local' | 'local-lfm') => void;
  onSetAiSelectedModel: (model: string) => void;
  onSetAIGenerationInput: (input: string) => void;
  onSetSelectedItemIdsForAI: (ids: string[]) => void;
  onSetSelectedSummaryIdsForAI: (ids: string[]) => void;
  onSetAiSummaryFormat: (format: 'auto' | 'bullet' | 'paragraph' | 'custom') => void;
  onSetAiSummaryLength: (length: number) => void;
  onSetAiCustomPrompt: (prompt: string) => void;
  onSetAiGeneratedContent: (content: string | null) => void;
  onSetOriginalContent: (content: string | null) => void;
  onGenerate: () => Promise<void>;
  onApply: () => void;
  onCancel: () => void;
}

export default function AIGenerationModal({
  isOpen,
  activeTab,
  monthContents,
  aiModelType,
  aiSelectedModel,
  availableAiModels,
  loadingAiLocalModels,
  loadingAiLfm2Models,
  aiGenerationInput,
  selectedItemIdsForAI,
  selectedSummaryIdsForAI,
  aiSummaryFormat,
  aiSummaryLength,
  aiCustomPrompt,
  isAIGenerating,
  aiGeneratedContent,
  originalContent,
  onSetAiModelType,
  onSetAiSelectedModel,
  onSetAIGenerationInput,
  onSetSelectedItemIdsForAI,
  onSetSelectedSummaryIdsForAI,
  onSetAiSummaryFormat,
  onSetAiSummaryLength,
  onSetAiCustomPrompt,
  onSetAiGeneratedContent,
  onSetOriginalContent,
  onGenerate,
  onApply,
  onCancel,
}: AIGenerationModalProps) {
  if (!isOpen) {
    return null;
  }

  // 対象のタブで作成されているアイテムを取得
  const currentTabData = monthContents[activeTab] as MonthContent | undefined;
  const isSummaryTab = SUMMARY_TABS.some(t => t.id === activeTab);
  
  let allItemsInTab: Array<{ tabId: TabType; itemId: string; title: string; content: string }> = [];
  
  if (isSummaryTab) {
    // 総括タブの場合、対応する月のアイテムを取得
    const summaryTabId = activeTab as SummaryTab;
    let targetMonths: MonthTab[] = [];
    
    switch (summaryTabId) {
      case 'q1-summary':
        targetMonths = ['april', 'may', 'june'];
        break;
      case 'q2-summary':
        targetMonths = ['july', 'august', 'september'];
        break;
      case 'first-half-summary':
        targetMonths = ['april', 'may', 'june', 'july', 'august', 'september'];
        break;
      case 'q3-summary':
        targetMonths = ['october', 'november', 'december'];
        break;
      case 'q1-q3-summary':
        targetMonths = ['april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
        break;
      case 'q4-summary':
        targetMonths = ['january', 'february', 'march'];
        break;
      case 'annual-summary':
        targetMonths = ['april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december', 'january', 'february', 'march'];
        break;
    }
    
    // 対象の月のアイテムを収集
    targetMonths.forEach(monthId => {
      const monthData = monthContents[monthId] as MonthContent | undefined;
      if (monthData?.items) {
        monthData.items.forEach(item => {
          if (item.content && item.content.trim().length > 0) {
            allItemsInTab.push({
              tabId: monthId,
              itemId: item.id,
              title: item.title,
              content: item.content,
            });
          }
        });
      }
    });
  } else {
    // 月タブの場合、その月のアイテムを取得
    if (currentTabData?.items) {
      currentTabData.items.forEach(item => {
        if (item.content && item.content.trim().length > 0) {
          allItemsInTab.push({
            tabId: activeTab,
            itemId: item.id,
            title: item.title,
            content: item.content,
          });
        }
      });
    }
  }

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
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onCancel();
        }
      }}
    >
      <div
        style={{
          backgroundColor: '#FFFFFF',
          borderRadius: '12px',
          width: '95%',
          maxWidth: '1400px',
          maxHeight: '90vh',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* ヘッダー */}
        <div
          style={{
            padding: '20px 24px',
            borderBottom: '1px solid #E5E7EB',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <h2 style={{ margin: 0, fontSize: '20px', fontWeight: '600', color: '#111827' }}>
            AIで作文 - サマリ（問題と解決方法の抽出）
          </h2>
          <button
            onClick={onCancel}
            style={{
              background: 'none',
              border: 'none',
              fontSize: '24px',
              color: '#6B7280',
              cursor: 'pointer',
              padding: '0',
              width: '32px',
              height: '32px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            ×
          </button>
        </div>
        
        {/* コンテンツ */}
        <div style={{ padding: '24px', overflowY: 'auto', flex: 1 }}>
          {/* AIモデル選択 */}
          <div style={{ marginBottom: '24px', padding: '16px', backgroundColor: '#F9FAFB', borderRadius: '8px', border: '1px solid #E5E7EB' }}>
            <label style={{ display: 'block', marginBottom: '12px', fontWeight: '600', color: '#374151', fontSize: '14px' }}>
              AIモデル選択
            </label>
            
            {/* モデルタイプ選択 */}
            <div style={{ marginBottom: '12px' }}>
              <div style={{ display: 'flex', gap: '8px', marginBottom: '8px', flexWrap: 'wrap' }}>
                {(['gpt', 'local', 'local-lfm'] as const).map((type) => (
                  <label
                    key={type}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px',
                      padding: '6px 12px',
                      border: `2px solid ${aiModelType === type ? '#3B82F6' : '#D1D5DB'}`,
                      borderRadius: '6px',
                      backgroundColor: aiModelType === type ? '#EFF6FF' : '#FFFFFF',
                      cursor: 'pointer',
                      transition: 'all 0.2s',
                      fontSize: '13px',
                      flex: 1,
                      minWidth: '80px',
                    }}
                  >
                    <input
                      type="radio"
                      name="aiModelType"
                      value={type}
                      checked={aiModelType === type}
                      onChange={(e) => onSetAiModelType(e.target.value as 'gpt' | 'local' | 'local-lfm')}
                      style={{ cursor: 'pointer' }}
                    />
                    <span>
                      {type === 'gpt' ? 'GPT' : 
                       type === 'local-lfm' ? 'ローカル（LFM）' : 
                       'ローカル'}
                    </span>
                  </label>
                ))}
              </div>
            </div>
            
            {/* モデル選択 */}
            {(aiModelType === 'local' || aiModelType === 'local-lfm') && (loadingAiLocalModels || loadingAiLfm2Models) && (
              <div style={{ padding: '8px', fontSize: '12px', color: '#6B7280' }}>
                🔄 利用可能なモデルを取得中...
              </div>
            )}
            {(aiModelType === 'local' || aiModelType === 'local-lfm') && !loadingAiLocalModels && !loadingAiLfm2Models && availableAiModels.length === 0 && (
              <div style={{ 
                padding: '12px', 
                fontSize: '12px', 
                backgroundColor: '#FEF3C7',
                border: '1px solid #FCD34D',
                borderRadius: '6px',
                color: '#92400E',
              }}>
                <div style={{ marginBottom: '8px', fontWeight: '600' }}>
                  ⚠️ 利用可能な{aiModelType === 'local-lfm' ? 'LFM2' : 'ローカル'}モデルが見つかりませんでした
                </div>
                {aiModelType === 'local-lfm' && (
                  <div style={{ marginTop: '8px' }}>
                    <div style={{ marginBottom: '8px', fontSize: '11px' }}>
                      LFM2サーバーを起動してください：
                    </div>
                    <div style={{ 
                      marginBottom: '8px', 
                      padding: '8px', 
                      backgroundColor: '#FFFFFF',
                      borderRadius: '4px',
                      fontFamily: 'monospace',
                      fontSize: '11px',
                      color: '#1F2937',
                      border: '1px solid #D1D5DB',
                    }}>
                      cd /Users/gaikondo/Desktop/test-app/app50_LFM2<br />
                      ./ai/bin/run_lfm2_server.sh ./ai/models/LFM2-8B-A1B-Q4_K_M.gguf
                    </div>
                    <button
                      onClick={async () => {
                        try {
                          const { invoke } = await import('@tauri-apps/api/core');
                          const result = await invoke('start_lfm2_server');
                          alert('LFM2サーバーを起動しました。新しいターミナルウィンドウでサーバーが実行されます。\n\n数秒待ってから、再度モデルを読み込んでください。');
                        } catch (error: any) {
                          console.error('LFM2サーバーの起動エラー:', error);
                          alert(`LFM2サーバーの起動に失敗しました: ${error.message || error}`);
                        }
                      }}
                      style={{
                        padding: '6px 12px',
                        backgroundColor: '#3B82F6',
                        color: '#FFFFFF',
                        border: 'none',
                        borderRadius: '4px',
                        cursor: 'pointer',
                        fontSize: '11px',
                        fontWeight: '500',
                        transition: 'all 0.2s',
                      }}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.backgroundColor = '#2563EB';
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.backgroundColor = '#3B82F6';
                      }}
                    >
                      🚀 LFM2サーバーを起動
                    </button>
                  </div>
                )}
              </div>
            )}
            {availableAiModels.length > 0 && (
              <select
                value={aiSelectedModel}
                onChange={(e) => onSetAiSelectedModel(e.target.value)}
                disabled={loadingAiLocalModels || loadingAiLfm2Models}
                style={{
                  width: '100%',
                  padding: '8px 12px',
                  border: '1px solid #D1D5DB',
                  borderRadius: '6px',
                  fontSize: '13px',
                  backgroundColor: '#FFFFFF',
                  color: '#374151',
                  cursor: (loadingAiLocalModels || loadingAiLfm2Models) ? 'not-allowed' : 'pointer',
                }}
              >
                {availableAiModels.map((model) => (
                  <option key={model.value} value={model.value}>
                    {model.label}
                  </option>
                ))}
              </select>
            )}
          </div>
          
          {/* 要約形式選択 */}
          <div style={{ marginBottom: '24px' }}>
            <label style={{ display: 'block', marginBottom: '12px', fontWeight: '600', color: '#374151' }}>
              要約形式
            </label>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '12px' }}>
              {[
                { value: 'auto', label: 'おまかせ（問題と解決方法）' },
                { value: 'bullet', label: '箇条書き' },
                { value: 'paragraph', label: '説明文' },
                { value: 'custom', label: 'カスタム' },
              ].map((format) => (
                <button
                  key={format.value}
                  type="button"
                  onClick={() => onSetAiSummaryFormat(format.value as 'auto' | 'bullet' | 'paragraph' | 'custom')}
                  style={{
                    padding: '8px 16px',
                    backgroundColor: aiSummaryFormat === format.value ? '#111827' : '#FFFFFF',
                    color: aiSummaryFormat === format.value ? '#FFFFFF' : '#374151',
                    border: `1px solid ${aiSummaryFormat === format.value ? '#111827' : '#D1D5DB'}`,
                    borderRadius: '6px',
                    fontSize: '14px',
                    fontWeight: 500,
                    cursor: 'pointer',
                    transition: 'all 0.2s',
                  }}
                  onMouseEnter={(e) => {
                    if (aiSummaryFormat !== format.value) {
                      e.currentTarget.style.backgroundColor = '#F9FAFB';
                    }
                  }}
                  onMouseLeave={(e) => {
                    if (aiSummaryFormat !== format.value) {
                      e.currentTarget.style.backgroundColor = '#FFFFFF';
                    }
                  }}
                >
                  {format.label}
                </button>
              ))}
            </div>
            
            {/* 文字数選択（おまかせ、箇条書き、説明文の場合） */}
            {aiSummaryFormat !== 'custom' && (
              <div style={{ marginTop: '12px' }}>
                <label style={{ display: 'block', marginBottom: '8px', fontSize: '13px', color: '#6B7280' }}>
                  文字数: {aiSummaryLength}文字
                </label>
                <input
                  type="range"
                  min="200"
                  max="2000"
                  step="100"
                  value={aiSummaryLength}
                  onChange={(e) => onSetAiSummaryLength(Number(e.target.value))}
                  style={{
                    width: '100%',
                    height: '6px',
                    borderRadius: '3px',
                    backgroundColor: '#E5E7EB',
                    outline: 'none',
                  }}
                />
                <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '4px', fontSize: '12px', color: '#9CA3AF' }}>
                  <span>200文字</span>
                  <span>2000文字</span>
                </div>
              </div>
            )}
            
            {/* カスタムプロンプト入力（カスタム選択時） */}
            {aiSummaryFormat === 'custom' && (
              <div style={{ marginTop: '12px' }}>
                <label style={{ display: 'block', marginBottom: '8px', fontSize: '13px', fontWeight: '500', color: '#374151' }}>
                  カスタム指示（プロンプト）
                </label>
                <textarea
                  value={aiCustomPrompt}
                  onChange={(e) => onSetAiCustomPrompt(e.target.value)}
                  placeholder="例: 発生した問題、対応方法、解決結果を3つのセクションに分けて説明してください。"
                  rows={4}
                  style={{
                    width: '100%',
                    padding: '12px',
                    border: '1px solid #D1D5DB',
                    borderRadius: '6px',
                    fontSize: '14px',
                    resize: 'vertical',
                  }}
                />
              </div>
            )}
          </div>
          
          {/* 概要入力 */}
          <div style={{ marginBottom: '24px' }}>
            <label style={{ display: 'block', marginBottom: '8px', fontWeight: '600', color: '#374151' }}>
              概要（任意）
            </label>
            <textarea
              value={aiGenerationInput}
              onChange={(e) => onSetAIGenerationInput(e.target.value)}
              placeholder="追加で要約したい内容を入力してください（任意）"
              rows={6}
              style={{
                width: '100%',
                padding: '12px',
                border: '1px solid #D1D5DB',
                borderRadius: '6px',
                fontSize: '14px',
                resize: 'vertical',
              }}
            />
          </div>
          
          {/* 月のサマリを選択（総括タブの場合のみ） */}
          {isSummaryTab && (() => {
            const summaryTabId = activeTab as SummaryTab;
            let targetMonths: MonthTab[] = [];
            
            switch (summaryTabId) {
              case 'q1-summary':
                targetMonths = ['april', 'may', 'june'];
                break;
              case 'q2-summary':
                targetMonths = ['july', 'august', 'september'];
                break;
              case 'first-half-summary':
                targetMonths = ['april', 'may', 'june', 'july', 'august', 'september'];
                break;
              case 'q3-summary':
                targetMonths = ['october', 'november', 'december'];
                break;
              case 'q1-q3-summary':
                targetMonths = ['april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
                break;
              case 'q4-summary':
                targetMonths = ['january', 'february', 'march'];
                break;
              case 'annual-summary':
                targetMonths = ['april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december', 'january', 'february', 'march'];
                break;
            }
            
            const availableSummaries = targetMonths
              .map(monthId => {
                const monthData = monthContents[monthId] as MonthContent | undefined;
                const monthLabel = MONTHS.find(m => m.id === monthId)?.label || monthId;
                return {
                  monthId,
                  summary: monthData?.summary || '',
                  summaryId: monthData?.summaryId || '',
                  label: monthLabel,
                };
              })
              .filter(s => s.summary && s.summary.trim().length > 0);
            
            return availableSummaries.length > 0 ? (
              <div style={{ marginBottom: '24px' }}>
                <label style={{ display: 'block', marginBottom: '8px', fontWeight: '600', color: '#374151' }}>
                  月のサマリを選択（任意）
                </label>
                <div
                  style={{
                    maxHeight: '300px',
                    overflowY: 'auto',
                    border: '1px solid #D1D5DB',
                    borderRadius: '6px',
                    padding: '12px',
                  }}
                >
                  {availableSummaries.map((summary) => (
                    <label
                      key={summary.summaryId}
                      style={{
                        display: 'flex',
                        alignItems: 'flex-start',
                        padding: '12px',
                        marginBottom: '8px',
                        border: selectedSummaryIdsForAI.includes(summary.summaryId) ? '2px solid #3B82F6' : '1px solid #E5E7EB',
                        borderRadius: '6px',
                        backgroundColor: selectedSummaryIdsForAI.includes(summary.summaryId) ? '#EFF6FF' : '#FFFFFF',
                        cursor: 'pointer',
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={selectedSummaryIdsForAI.includes(summary.summaryId)}
                        onChange={(e) => {
                          if (e.target.checked) {
                            onSetSelectedSummaryIdsForAI([...selectedSummaryIdsForAI, summary.summaryId]);
                          } else {
                            onSetSelectedSummaryIdsForAI(selectedSummaryIdsForAI.filter(id => id !== summary.summaryId));
                          }
                        }}
                        style={{ marginRight: '12px', marginTop: '2px', flexShrink: 0 }}
                      />
                      <div style={{ flex: 1 }}>
                        <div style={{ fontWeight: '500', color: '#111827', marginBottom: '4px' }}>
                          {summary.label}サマリ
                        </div>
                        <div style={{ fontSize: '13px', color: '#6B7280', lineHeight: '1.5' }}>
                          {summary.summary.substring(0, 200)}{summary.summary.length > 200 ? '...' : ''}
                        </div>
                      </div>
                    </label>
                  ))}
                </div>
              </div>
            ) : (
              <div style={{ marginBottom: '24px', padding: '16px', backgroundColor: '#F9FAFB', borderRadius: '6px', color: '#6B7280', fontSize: '14px' }}>
                対象の月にサマリがありません
              </div>
            );
          })()}
          
          {/* 障害ログアイテムを選択 */}
          {allItemsInTab.length > 0 ? (
            <div style={{ marginBottom: '24px' }}>
              <label style={{ display: 'block', marginBottom: '8px', fontWeight: '600', color: '#374151' }}>
                障害ログアイテムを選択（任意）- HTMLコンテンツを含むアイテムを推奨
              </label>
              <div
                style={{
                  maxHeight: '400px',
                  overflowY: 'auto',
                  border: '1px solid #D1D5DB',
                  borderRadius: '6px',
                  padding: '12px',
                }}
              >
                {allItemsInTab.map((item) => {
                  const itemKey = `${item.tabId}-${item.itemId}`;
                  const isSelected = selectedItemIdsForAI.includes(itemKey);
                  const hasHtmlContent = item.content.includes('##') || item.content.includes('|') || item.content.includes('```');
                  
                  return (
                    <label
                      key={itemKey}
                      style={{
                        display: 'flex',
                        alignItems: 'flex-start',
                        padding: '12px',
                        marginBottom: '8px',
                        border: isSelected ? '2px solid #3B82F6' : '1px solid #E5E7EB',
                        borderRadius: '6px',
                        backgroundColor: isSelected ? '#EFF6FF' : '#FFFFFF',
                        cursor: 'pointer',
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={(e) => {
                          if (e.target.checked) {
                            onSetSelectedItemIdsForAI([...selectedItemIdsForAI, itemKey]);
                          } else {
                            onSetSelectedItemIdsForAI(selectedItemIdsForAI.filter(id => id !== itemKey));
                          }
                        }}
                        style={{ marginRight: '12px', marginTop: '2px', flexShrink: 0 }}
                      />
                      <div style={{ flex: 1 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                          <span style={{ fontWeight: '500', color: '#111827' }}>
                            {item.title}
                          </span>
                          {hasHtmlContent && (
                            <span style={{ 
                              fontSize: '11px', 
                              padding: '2px 6px', 
                              backgroundColor: '#10B981', 
                              color: '#FFFFFF', 
                              borderRadius: '4px',
                              fontWeight: '500',
                            }}>
                              HTML
                            </span>
                          )}
                        </div>
                        <div style={{ fontSize: '13px', color: '#6B7280', lineHeight: '1.5' }}>
                          {item.content.substring(0, 200)}{item.content.length > 200 ? '...' : ''}
                        </div>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>
          ) : (
            <div style={{ marginBottom: '24px', padding: '16px', backgroundColor: '#F9FAFB', borderRadius: '6px', color: '#6B7280', fontSize: '14px' }}>
              対象のタブに障害ログアイテムがありません
            </div>
          )}
          
          {/* 生成ボタン（生成結果がない場合のみ表示） */}
          {!aiGeneratedContent && (
            <div style={{ marginBottom: '24px' }}>
              <button
                onClick={onGenerate}
                disabled={isAIGenerating || (!aiGenerationInput.trim() && selectedItemIdsForAI.length === 0 && selectedSummaryIdsForAI.length === 0)}
                style={{
                  width: '100%',
                  padding: '12px 24px',
                  backgroundColor: isAIGenerating || (!aiGenerationInput.trim() && selectedItemIdsForAI.length === 0 && selectedSummaryIdsForAI.length === 0) ? '#9CA3AF' : '#3B82F6',
                  color: '#FFFFFF',
                  border: 'none',
                  borderRadius: '6px',
                  fontSize: '16px',
                  fontWeight: '600',
                  cursor: isAIGenerating || (!aiGenerationInput.trim() && selectedItemIdsForAI.length === 0 && selectedSummaryIdsForAI.length === 0) ? 'not-allowed' : 'pointer',
                  transition: 'all 0.2s',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '8px',
                }}
                onMouseEnter={(e) => {
                  if (!isAIGenerating && (aiGenerationInput.trim() || selectedItemIdsForAI.length > 0 || selectedSummaryIdsForAI.length > 0)) {
                    e.currentTarget.style.backgroundColor = '#2563EB';
                  }
                }}
                onMouseLeave={(e) => {
                  if (!isAIGenerating && (aiGenerationInput.trim() || selectedItemIdsForAI.length > 0 || selectedSummaryIdsForAI.length > 0)) {
                    e.currentTarget.style.backgroundColor = '#3B82F6';
                  }
                }}
              >
                {isAIGenerating ? (
                  <>
                    <span>🔄</span>
                    <span>生成中...</span>
                  </>
                ) : (
                  <>
                    <span>🤖</span>
                    <span>AIでサマリを生成（問題と解決方法を抽出）</span>
                  </>
                )}
              </button>
              {!aiGenerationInput.trim() && selectedItemIdsForAI.length === 0 && selectedSummaryIdsForAI.length === 0 && (
                <p style={{ marginTop: '8px', fontSize: '13px', color: '#6B7280', textAlign: 'center' }}>
                  ※ 概要を入力するか、障害ログアイテムまたは月のサマリを選択してください
                </p>
              )}
            </div>
          )}
          
          {/* 生成結果 */}
          {aiGeneratedContent && (
            <div style={{ marginBottom: '24px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                <label style={{ fontWeight: '600', color: '#374151' }}>
                  AI生成結果
                </label>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <button
                    onClick={() => {
                      if (aiGeneratedContent) {
                        navigator.clipboard.writeText(aiGeneratedContent);
                        alert('クリップボードにコピーしました');
                      }
                    }}
                    style={{
                      padding: '6px 12px',
                      backgroundColor: '#F3F4F6',
                      color: '#374151',
                      border: 'none',
                      borderRadius: '4px',
                      fontSize: '12px',
                      cursor: 'pointer',
                    }}
                  >
                    コピー
                  </button>
                </div>
              </div>
              <div
                style={{
                  border: '1px solid #D1D5DB',
                  borderRadius: '6px',
                  padding: '16px',
                  backgroundColor: '#FFFFFF',
                  maxHeight: '400px',
                  overflowY: 'auto',
                }}
              >
                <div className="markdown-content">
                  <ReactMarkdown remarkPlugins={[remarkGfm]} components={markdownComponents}>
                    {aiGeneratedContent}
                  </ReactMarkdown>
                </div>
              </div>
            </div>
          )}
        </div>
        
        {/* フッター */}
        <div
          style={{
            padding: '20px 24px',
            borderTop: '1px solid #E5E7EB',
            display: 'flex',
            justifyContent: 'flex-end',
            gap: '12px',
          }}
        >
          <button
            onClick={onCancel}
            style={{
              padding: '8px 16px',
              backgroundColor: '#F3F4F6',
              color: '#374151',
              border: 'none',
              borderRadius: '6px',
              fontSize: '14px',
              fontWeight: '500',
              cursor: 'pointer',
            }}
          >
            キャンセル
          </button>
          <button
            onClick={onApply}
            disabled={!aiGeneratedContent}
            style={{
              padding: '8px 16px',
              backgroundColor: aiGeneratedContent ? '#10B981' : '#9CA3AF',
              color: '#FFFFFF',
              border: 'none',
              borderRadius: '6px',
              fontSize: '14px',
              fontWeight: '500',
              cursor: aiGeneratedContent ? 'pointer' : 'not-allowed',
            }}
          >
            適用
          </button>
        </div>
      </div>
    </div>
  );
}

