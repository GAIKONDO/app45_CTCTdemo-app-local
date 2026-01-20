'use client';

import React, { useState, useRef } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import type { TabType, MonthContent, IncidentLogData } from '../types';
import { EditIcon, DeleteIcon } from './Icons';
import { markdownComponents } from '../utils';
import { generateUniqueId } from '@/lib/orgApi';
import { parseHtmlToTopics } from '../utils/htmlParser';
import DeleteItemConfirmModal from './modals/DeleteItemConfirmModal';

interface IncidentItemCardProps {
  item: {
    id: string;
    title: string;
    content: string;
    location?: string;
    date?: string;
    author?: string;
    htmlFilePath?: string;
  };
  activeTab: TabType;
  editingMonth: TabType | null;
  editingSection: string | null;
  editingItemTitle: string;
  editingContent: string;
  editingItemDate: string;
  editingItemTime: string;
  onSetEditingItemTitle: (title: string) => void;
  onSetEditingContent: (content: string) => void;
  onSetEditingItemDate: (date: string) => void;
  onSetEditingItemTime: (time: string) => void;
  onSetEditingMonth: (month: TabType | null) => void;
  onSetEditingSection: (section: string | null) => void;
  onStartEditItem: (tab: TabType, itemId: string) => void;
  onStartEditItemTitle: (tab: TabType, itemId: string) => void;
  onSaveEdit: () => void;
  onCancelEdit: () => void;
  onDeleteItem: (tab: TabType, itemId: string) => void;
  monthContents: IncidentLogData;
  onSetMonthContents: (contents: IncidentLogData) => void;
  onSetHasUnsavedChanges: (hasChanges: boolean) => void;
  organizationId: string;
  incidentId: string;
}

export default function IncidentItemCard({
  item,
  activeTab,
  editingMonth,
  editingSection,
  editingItemTitle,
  editingContent,
  editingItemDate,
  editingItemTime,
  onSetEditingItemTitle,
  onSetEditingContent,
  onSetEditingItemDate,
  onSetEditingItemTime,
  onSetEditingMonth,
  onSetEditingSection,
  onStartEditItem,
  onStartEditItemTitle,
  onSaveEdit,
  onCancelEdit,
  onDeleteItem,
  monthContents,
  onSetMonthContents,
  onSetHasUnsavedChanges,
  organizationId,
  incidentId,
}: IncidentItemCardProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [loadingHtml, setLoadingHtml] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);

  // HTMLファイルを選択したときの処理
  const handleFileSelect = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) {
      return;
    }

    // HTMLファイルのみ受け付ける
    if (!file.name.toLowerCase().endsWith('.html') && !file.name.toLowerCase().endsWith('.htm')) {
      alert('HTMLファイルを選択してください。');
      return;
    }

    setLoadingHtml(true);
    try {
      // FileReader APIを使用してファイルを読み込む
      const reader = new FileReader();
      
      reader.onload = (e) => {
        try {
          const htmlContent = e.target?.result as string;
          if (!htmlContent) {
            throw new Error('ファイルの内容が空です');
          }

          console.log('✅ [handleFileSelect] HTMLコンテンツの長さ:', htmlContent.length);
          
          // HTMLをパースしてトピックに分割
          const topics = parseHtmlToTopics(htmlContent);
          console.log('📝 [handleFileSelect] 抽出されたトピック数:', topics.length);
          
          // 現在のアイテムを更新
          const currentTabData = monthContents[activeTab];
          if (currentTabData) {
            const updatedItems = currentTabData.items.map(i => {
              if (i.id === item.id) {
                // HTMLファイル名を保存
                // トピックをコンテンツに追加（必要に応じて）
                const topicsMarkdown = topics.map(topic => 
                  `## ${topic.title}\n\n${topic.content}`
                ).join('\n\n');
                
                return {
                  ...i,
                  htmlFilePath: file.name,
                  content: i.content ? `${i.content}\n\n${topicsMarkdown}` : topicsMarkdown,
                };
              }
              return i;
            });

            const updatedTabData: MonthContent = {
              ...currentTabData,
              items: updatedItems,
            };

            const updatedContents: IncidentLogData = {
              ...monthContents,
              [activeTab]: updatedTabData,
            };

            onSetMonthContents(updatedContents);
            onSetHasUnsavedChanges(true);
            
            alert(`HTMLファイルを読み込みました。${topics.length}個のトピックを抽出しました。`);
          } else {
            throw new Error('タブデータが見つかりません');
          }
        } catch (err: any) {
          console.error('HTMLファイル処理エラー:', err);
          alert(`HTMLファイルの処理に失敗しました: ${err.message || '不明なエラー'}`);
        } finally {
          setLoadingHtml(false);
          // ファイル入力をリセット（同じファイルを再度選択できるように）
          if (fileInputRef.current) {
            fileInputRef.current.value = '';
          }
        }
      };

      reader.onerror = () => {
        console.error('❌ [handleFileSelect] ファイル読み込みエラー');
        alert('ファイルの読み込みに失敗しました。');
        setLoadingHtml(false);
        if (fileInputRef.current) {
          fileInputRef.current.value = '';
        }
      };

      // ファイルをテキストとして読み込む
      reader.readAsText(file, 'UTF-8');
    } catch (err: any) {
      console.error('HTMLファイル選択エラー:', err);
      alert(`HTMLファイルの選択に失敗しました: ${err.message || '不明なエラー'}`);
      setLoadingHtml(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  // ファイル選択ボタンをクリックしたときの処理
  const handleFileButtonClick = () => {
    fileInputRef.current?.click();
  };

  return (
    <>
      <div
        key={item.id}
        style={{
          marginBottom: '32px',
          padding: '20px',
          backgroundColor: '#FFFFFF',
          border: '1px solid #E5E7EB',
          borderRadius: '8px',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '16px' }}>
          {editingMonth === activeTab && editingSection === `${item.id}-title` ? (
            <div style={{ flex: 1, marginRight: '8px' }}>
              <input
                type="text"
                value={editingItemTitle}
                onChange={(e) => onSetEditingItemTitle(e.target.value)}
                style={{
                  width: '100%',
                  padding: '8px 12px',
                  border: '1px solid #0066CC',
                  borderRadius: '4px',
                  fontSize: '1.35em',
                  fontWeight: '700',
                  color: '#0F172A',
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    onSaveEdit();
                  } else if (e.key === 'Escape') {
                    onCancelEdit();
                  }
                }}
                autoFocus
              />
            </div>
          ) : (
            <div style={{ flex: 1 }}>
              <h3 
                style={{
                  marginTop: 0,
                  fontSize: '1.3em',
                  color: '#0F172A',
                  borderLeft: '5px solid #0066CC',
                  paddingLeft: '20px',
                  background: 'linear-gradient(90deg, #EFF6FF 0%, #F0F9FF 60%, transparent 100%)',
                  cursor: 'pointer',
                  fontWeight: '700',
                  letterSpacing: '0.3px',
                  lineHeight: '1.5',
                  paddingTop: '6px',
                  paddingBottom: '6px',
                  borderRadius: '6px',
                }}
                onClick={() => onStartEditItemTitle(activeTab, item.id)}
                title="クリックしてタイトルを編集"
              >
                {item.title}
              </h3>
            </div>
          )}
          <div style={{ display: 'flex', gap: '4px', marginLeft: '8px' }}>
            {editingMonth === activeTab && editingSection === item.id ? (
              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  onClick={onSaveEdit}
                  style={{
                    padding: '4px 12px',
                    backgroundColor: '#10B981',
                    color: '#fff',
                    border: 'none',
                    borderRadius: '4px',
                    cursor: 'pointer',
                    fontSize: '12px',
                  }}
                >
                  保存
                </button>
                <button
                  onClick={onCancelEdit}
                  style={{
                    padding: '4px 12px',
                    backgroundColor: '#F3F4F6',
                    color: '#374151',
                    border: 'none',
                    borderRadius: '4px',
                    cursor: 'pointer',
                    fontSize: '12px',
                  }}
                >
                  キャンセル
                </button>
              </div>
            ) : (
              <>
                <button
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    onStartEditItem(activeTab, item.id);
                  }}
                  type="button"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    width: '40px',
                    height: '40px',
                    backgroundColor: 'transparent',
                    color: '#475569',
                    border: 'none',
                    borderRadius: '6px',
                    cursor: 'pointer',
                    opacity: 0.7,
                  }}
                  title="コンテンツを編集"
                >
                  <EditIcon size={18} color="currentColor" />
                </button>
                <button
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setShowDeleteModal(true);
                  }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    width: '40px',
                    height: '40px',
                    backgroundColor: 'transparent',
                    color: '#DC2626',
                    border: 'none',
                    borderRadius: '6px',
                    cursor: 'pointer',
                    opacity: 0.7,
                    transition: 'all 0.2s ease',
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.backgroundColor = '#FEE2E2';
                    e.currentTarget.style.opacity = '1';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.backgroundColor = 'transparent';
                    e.currentTarget.style.opacity = '0.7';
                  }}
                  title="削除"
                >
                  <DeleteIcon size={18} color="currentColor" />
                </button>
              </>
            )}
          </div>
        </div>

        {/* HTMLファイルアップロードボタン */}
        <div style={{ marginBottom: '16px' }}>
          <input
            ref={fileInputRef}
            type="file"
            accept=".html,.htm"
            onChange={handleFileSelect}
            style={{ display: 'none' }}
          />
          <button
            onClick={handleFileButtonClick}
            disabled={loadingHtml}
            style={{
              padding: '8px 16px',
              backgroundColor: loadingHtml ? '#94A3B8' : '#3B82F6',
              color: '#FFFFFF',
              border: 'none',
              borderRadius: '6px',
              fontSize: '14px',
              fontWeight: 500,
              cursor: loadingHtml ? 'not-allowed' : 'pointer',
              transition: 'background-color 0.2s',
            }}
            onMouseEnter={(e) => {
              if (!loadingHtml) {
                e.currentTarget.style.backgroundColor = '#2563EB';
              }
            }}
            onMouseLeave={(e) => {
              if (!loadingHtml) {
                e.currentTarget.style.backgroundColor = '#3B82F6';
              }
            }}
          >
            {loadingHtml ? '📄 読み込み中...' : '📄 HTMLファイルをアップロード'}
          </button>
          {item.htmlFilePath && (
            <span style={{ marginLeft: '12px', fontSize: '14px', color: '#6B7280' }}>
              アップロード済み: {item.htmlFilePath}
            </span>
          )}
        </div>

        {editingMonth === activeTab && editingSection === item.id ? (
          <div>
            <textarea
              value={editingContent}
              onChange={(e) => onSetEditingContent(e.target.value)}
              style={{
                width: '100%',
                minHeight: '300px',
                padding: '12px',
                border: '1px solid #D1D5DB',
                borderRadius: '6px',
                fontSize: '14px',
                fontFamily: 'monospace',
                resize: 'vertical',
                lineHeight: '1.6',
              }}
            />
          </div>
        ) : (
          <div>
            {item.content ? (
              <div className="markdown-content">
                <ReactMarkdown remarkPlugins={[remarkGfm]} components={markdownComponents}>
                  {item.content}
                </ReactMarkdown>
              </div>
            ) : (
              <p style={{ color: '#64748B', fontStyle: 'italic', fontSize: '16px', fontWeight: '500' }}>
                コンテンツがありません。編集ボタンから追加するか、HTMLファイルを選択してください。
              </p>
            )}
          </div>
        )}
      </div>

      {/* 削除確認モーダル */}
      <DeleteItemConfirmModal
        isOpen={showDeleteModal}
        deleteTargetTab={activeTab}
        deleteTargetItemId={item.id}
        monthContents={monthContents}
        onConfirm={() => {
          setShowDeleteModal(false);
          onDeleteItem(activeTab, item.id);
        }}
        onCancel={() => setShowDeleteModal(false)}
      />
    </>
  );
}

