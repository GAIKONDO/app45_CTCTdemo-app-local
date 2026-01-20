'use client';

import { useState } from 'react';
import type { MonthContent, MonthTab, TabType, IncidentLogData } from '../types';
import DeleteItemConfirmModal from './modals/DeleteItemConfirmModal';

interface SidebarSectionProps {
  currentTabData: MonthContent | undefined;
  activeSection: string;
  currentSummaryId: string | undefined;
  expandedNavItems: Set<string>;
  activeTab: TabType;
  incidentId: string;
  isAddingItem: boolean;
  monthContents: IncidentLogData;
  onSetActiveSection: (section: string) => void;
  onSetExpandedNavItems: (expanded: Set<string>) => void;
  onAddItem: (tab: MonthTab, e: React.MouseEvent) => void;
  onMoveItemUp: (tab: TabType, itemId: string) => void;
  onMoveItemDown: (tab: TabType, itemId: string) => void;
  onDeleteItem: (tab: TabType, itemId: string) => void;
  onToggleSidebar: () => void;
}

export default function SidebarSection({
  currentTabData,
  activeSection,
  currentSummaryId,
  expandedNavItems,
  activeTab,
  incidentId,
  isAddingItem,
  monthContents,
  onSetActiveSection,
  onSetExpandedNavItems,
  onAddItem,
  onMoveItemUp,
  onMoveItemDown,
  onDeleteItem,
  onToggleSidebar,
}: SidebarSectionProps) {
  const [isReorderMode, setIsReorderMode] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleteTargetItemId, setDeleteTargetItemId] = useState<string | null>(null);

  return (
    <aside style={{
      position: 'sticky',
      top: '20px',
      flexBasis: '300px',
      flexShrink: 0,
      maxHeight: 'calc(100vh - 40px)',
      overflowY: 'auto',
      backgroundColor: '#FFFFFF',
      padding: '28px 24px',
      borderRadius: '14px',
      boxShadow: '0 4px 16px rgba(15, 23, 42, 0.08), 0 1px 4px rgba(0, 0, 0, 0.04)',
      border: '1px solid #E5E7EB',
    }}>
      {currentTabData && (
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px' }}>
            <button
              onClick={onToggleSidebar}
              type="button"
              style={{
                padding: '6px 12px',
                background: 'linear-gradient(135deg, #6B7280 0%, #4B5563 100%)',
                color: '#FFFFFF',
                border: 'none',
                borderRadius: '6px',
                cursor: 'pointer',
                fontSize: '12px',
                fontWeight: '600',
                whiteSpace: 'nowrap',
                boxShadow: '0 2px 4px rgba(0, 0, 0, 0.2)',
                transition: 'all 0.2s ease',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.boxShadow = '0 4px 8px rgba(0, 0, 0, 0.3)';
                e.currentTarget.style.transform = 'translateY(-1px)';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.boxShadow = '0 2px 4px rgba(0, 0, 0, 0.2)';
                e.currentTarget.style.transform = 'translateY(0)';
              }}
              title="ナビゲーションを非表示"
            >
              ✕ 非表示
            </button>
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
              <button
                onClick={() => setIsReorderMode(!isReorderMode)}
                type="button"
                style={{
                  padding: '6px 12px',
                  background: isReorderMode 
                    ? 'linear-gradient(135deg, #0066CC 0%, #0052A3 100%)'
                    : 'linear-gradient(135deg, #6B7280 0%, #4B5563 100%)',
                  color: '#FFFFFF',
                  border: 'none',
                  borderRadius: '6px',
                  cursor: 'pointer',
                  fontSize: '12px',
                  fontWeight: '600',
                  whiteSpace: 'nowrap',
                  boxShadow: '0 2px 4px rgba(0, 0, 0, 0.2)',
                  transition: 'all 0.2s ease',
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.boxShadow = '0 4px 8px rgba(0, 0, 0, 0.3)';
                  e.currentTarget.style.transform = 'translateY(-1px)';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.boxShadow = '0 2px 4px rgba(0, 0, 0, 0.2)';
                  e.currentTarget.style.transform = 'translateY(0)';
                }}
                title="順番を入れ替え"
              >
                {isReorderMode ? '✓ 完了' : '↕ 順番入れ替え'}
              </button>
              <button
                onClick={(e) => onAddItem(activeTab as MonthTab, e)}
                type="button"
                disabled={isAddingItem}
                style={{
                  padding: '8px 14px',
                  background: isAddingItem 
                    ? 'linear-gradient(135deg, #64748B 0%, #475569 50%, #334155 100%)'
                    : 'linear-gradient(135deg, #1E293B 0%, #334155 50%, #475569 100%)',
                  color: '#FFFFFF',
                  border: 'none',
                  borderRadius: '6px',
                  cursor: isAddingItem ? 'not-allowed' : 'pointer',
                  fontSize: '13px',
                  fontWeight: '600',
                  whiteSpace: 'nowrap',
                  boxShadow: '0 2px 4px rgba(15, 23, 42, 0.2)',
                  transition: 'all 0.2s ease',
                  opacity: isAddingItem ? 0.6 : 1,
                }}
                onMouseEnter={(e) => {
                  if (!isAddingItem) {
                    e.currentTarget.style.background = 'linear-gradient(135deg, #0F172A 0%, #1E293B 50%, #334155 100%)';
                    e.currentTarget.style.boxShadow = '0 4px 8px rgba(15, 23, 42, 0.3)';
                    e.currentTarget.style.transform = 'translateY(-1px)';
                  }
                }}
                onMouseLeave={(e) => {
                  if (!isAddingItem) {
                    e.currentTarget.style.background = 'linear-gradient(135deg, #1E293B 0%, #334155 50%, #475569 100%)';
                    e.currentTarget.style.boxShadow = '0 2px 4px rgba(15, 23, 42, 0.2)';
                    e.currentTarget.style.transform = 'translateY(0)';
                  }
                }}
                title="新しい障害ログアイテムを追加"
              >
                + 追加
              </button>
            </div>
          </div>
          <ul style={{ listStyleType: 'none', padding: 0, margin: 0 }}>
            <li>
                <a
                  href={`#${currentSummaryId || 'summary'}`}
                  onClick={(e) => {
                    e.preventDefault();
                    if (currentSummaryId) {
                      onSetActiveSection(currentSummaryId);
                    }
                  }}
                  style={{
                    display: 'block',
                    padding: '12px 16px 12px 32px',
                    textDecoration: 'none',
                    color: activeSection === currentSummaryId ? '#FFFFFF' : '#475569',
                    borderRadius: '8px',
                    transition: 'all 0.2s ease',
                    cursor: 'pointer',
                    fontWeight: activeSection === currentSummaryId ? '600' : '500',
                    marginBottom: '6px',
                    backgroundColor: activeSection === currentSummaryId ? '#0066CC' : 'transparent',
                    fontSize: '14px',
                    letterSpacing: '0.2px',
                  }}
                  onMouseEnter={(e) => {
                    if (activeSection !== currentSummaryId) {
                      e.currentTarget.style.backgroundColor = '#EFF6FF';
                      e.currentTarget.style.color = '#0066CC';
                      e.currentTarget.style.transform = 'translateX(4px)';
                    }
                  }}
                  onMouseLeave={(e) => {
                    if (activeSection !== currentSummaryId) {
                      e.currentTarget.style.backgroundColor = 'transparent';
                      e.currentTarget.style.color = '#475569';
                      e.currentTarget.style.transform = 'translateX(0)';
                    }
                  }}
                >
                  サマリ
                </a>
            </li>
            {currentTabData.items?.map((item, index) => (
              <li key={item.id}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                  {isReorderMode && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                      <button
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          onMoveItemUp(activeTab, item.id);
                        }}
                        disabled={index === 0}
                        style={{
                          padding: '2px 6px',
                          background: index === 0 ? '#E5E7EB' : '#FFFFFF',
                          color: index === 0 ? '#9CA3AF' : '#475569',
                          border: '1px solid #D1D5DB',
                          borderRadius: '4px',
                          cursor: index === 0 ? 'not-allowed' : 'pointer',
                          fontSize: '10px',
                          lineHeight: '1',
                          opacity: index === 0 ? 0.5 : 1,
                        }}
                        title="上に移動"
                      >
                        ↑
                      </button>
                      <button
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          onMoveItemDown(activeTab, item.id);
                        }}
                        disabled={index === (currentTabData.items?.length || 0) - 1}
                        style={{
                          padding: '2px 6px',
                          background: index === (currentTabData.items?.length || 0) - 1 ? '#E5E7EB' : '#FFFFFF',
                          color: index === (currentTabData.items?.length || 0) - 1 ? '#9CA3AF' : '#475569',
                          border: '1px solid #D1D5DB',
                          borderRadius: '4px',
                          cursor: index === (currentTabData.items?.length || 0) - 1 ? 'not-allowed' : 'pointer',
                          fontSize: '10px',
                          lineHeight: '1',
                          opacity: index === (currentTabData.items?.length || 0) - 1 ? 0.5 : 1,
                        }}
                        title="下に移動"
                      >
                        ↓
                      </button>
                    </div>
                  )}
                  <a
                    href={`#${item.id}`}
                    onClick={(e) => {
                      e.preventDefault();
                      onSetActiveSection(item.id);
                    }}
                    style={{
                      position: 'relative',
                      display: 'block',
                      flex: 1,
                      padding: '12px 16px 12px 32px',
                      textDecoration: 'none',
                      color: activeSection === item.id ? '#FFFFFF' : '#475569',
                      borderRadius: '8px',
                      transition: 'all 0.2s ease',
                      cursor: 'pointer',
                      fontWeight: activeSection === item.id ? '600' : '500',
                      marginBottom: '6px',
                      backgroundColor: activeSection === item.id ? '#0066CC' : 'transparent',
                      fontSize: '14px',
                      letterSpacing: '0.2px',
                    }}
                    onMouseEnter={(e) => {
                      if (activeSection !== item.id) {
                        e.currentTarget.style.backgroundColor = '#EFF6FF';
                        e.currentTarget.style.color = '#0066CC';
                        e.currentTarget.style.transform = 'translateX(4px)';
                      }
                    }}
                    onMouseLeave={(e) => {
                      if (activeSection !== item.id) {
                        e.currentTarget.style.backgroundColor = 'transparent';
                        e.currentTarget.style.color = '#475569';
                        e.currentTarget.style.transform = 'translateX(0)';
                      }
                    }}
                  >
                    {item.title}
                  </a>
                  <button
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setDeleteTargetItemId(item.id);
                      setShowDeleteModal(true);
                    }}
                    style={{
                      padding: '4px 8px',
                      backgroundColor: 'transparent',
                      color: '#DC2626',
                      border: '1px solid #DC2626',
                      borderRadius: '4px',
                      cursor: 'pointer',
                      fontSize: '11px',
                      fontWeight: '500',
                      transition: 'all 0.2s',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '4px',
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.backgroundColor = '#FEE2E2';
                      e.currentTarget.style.borderColor = '#B91C1C';
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.backgroundColor = 'transparent';
                      e.currentTarget.style.borderColor = '#DC2626';
                    }}
                    title="削除"
                  >
                    <span>🗑️</span>
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
      
      {/* 削除確認モーダル */}
      <DeleteItemConfirmModal
        isOpen={showDeleteModal}
        deleteTargetTab={activeTab}
        deleteTargetItemId={deleteTargetItemId}
        monthContents={monthContents}
        onConfirm={() => {
          if (deleteTargetItemId) {
            onDeleteItem(activeTab, deleteTargetItemId);
            // 削除後、サマリセクションに戻る
            if (activeSection === deleteTargetItemId && currentSummaryId) {
              onSetActiveSection(currentSummaryId);
            } else if (activeSection === deleteTargetItemId) {
              onSetActiveSection('summary');
            }
            setShowDeleteModal(false);
            setDeleteTargetItemId(null);
          }
        }}
        onCancel={() => {
          setShowDeleteModal(false);
          setDeleteTargetItemId(null);
        }}
      />
    </aside>
  );
}

