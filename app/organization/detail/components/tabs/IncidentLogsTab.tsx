'use client';

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { IncidentLog } from '@/lib/orgApi';
import { normalizeDateTime } from '../../incident/utils/dateTimeUtils';

const formatIncidentLogDate = (createdAt: IncidentLog['createdAt']): string => {
  const date = toValidDate(createdAt);
  return date ? date.toLocaleDateString('ja-JP') : '-';
};

const normalizeIncidentStatus = (status?: string): string => {
  if (!status) return '';
  return status.trim();
};

const getIncidentStatusStyles = (status: string) => {
  const normalized = status.toLowerCase();
  if (normalized.includes('エスカレーション') || normalized.includes('escalation')) {
    return { backgroundColor: '#FEF2F2', color: '#B91C1C', borderColor: '#FECACA' };
  }
  if (normalized.includes('クローズ連絡待ち') || normalized.includes('close waiting')) {
    return { backgroundColor: '#FFFBEB', color: '#B45309', borderColor: '#FDE68A' };
  }
  if (normalized.includes('クローズ') || normalized.includes('closed')) {
    return { backgroundColor: '#F3F4F6', color: '#374151', borderColor: '#E5E7EB' };
  }
  return { backgroundColor: '#EFF6FF', color: '#1D4ED8', borderColor: '#BFDBFE' };
};

const incidentStatusOptions = [
  '',
  'エスカレーション中',
  'クローズ連絡待ち',
  'クローズ',
  '対応中',
  '調査中',
];

const isClosedStatus = (status?: string) => {
  const normalized = normalizeIncidentStatus(status).toLowerCase();
  return normalized.includes('クローズ') || normalized.includes('closed');
};

const toValidDate = (value: any): Date | null => {
  if (!value) return null;
  let date: Date | null = null;
  if (value instanceof Date) {
    date = value;
  } else if (typeof value === 'number') {
    date = new Date(value);
  } else if (typeof value === 'string') {
    const normalized = normalizeDateTime(value);
    date = new Date(normalized || value);
  } else if (typeof value === 'object') {
    if (typeof value.toMillis === 'function') {
      date = new Date(value.toMillis());
    } else if (typeof value.seconds === 'number') {
      date = new Date(value.seconds * 1000);
    }
  }
  if (!date || Number.isNaN(date.getTime())) return null;
  return date;
};

const formatElapsedDays = (startValue: any, endValue: any): string => {
  const start = toValidDate(startValue);
  const end = toValidDate(endValue);
  if (!start || !end) return '-';
  const diffMs = end.getTime() - start.getTime();
  if (diffMs < 0) return '-';
  const days = Math.floor(diffMs / (1000 * 60 * 60 * 24));
  return `${days}日`;
};

const parseIncidentLogQAStats = (content?: IncidentLog['content']) => {
  if (!content) {
    return { count: 0, firstCreatedAt: undefined as string | undefined, lastCompletedAt: undefined as string | undefined };
  }
  let parsed: any = null;
  if (typeof content === 'string') {
    try {
      parsed = JSON.parse(content);
    } catch {
      return { count: 0, firstCreatedAt: undefined, lastCompletedAt: undefined };
    }
  } else if (typeof content === 'object') {
    parsed = content;
  }
  if (!parsed || typeof parsed !== 'object') {
    return { count: 0, firstCreatedAt: undefined, lastCompletedAt: undefined };
  }

  let count = 0;
  let earliestCreatedAt: string | undefined;
  let latestCompletedAt: string | undefined;

  Object.values(parsed).forEach((tabData: any) => {
    const items = tabData?.items;
    if (!Array.isArray(items)) return;
    items.forEach((item: any) => {
      const qaInfo = item?.qaInfo;
      if (!qaInfo) return;
      count += 1;

      const createdDate = qaInfo.createdDate;
      if (typeof createdDate === 'string') {
        const normalizedCreatedDate = normalizeDateTime(createdDate);
        const createdDateValue = toValidDate(normalizedCreatedDate);
        if (createdDateValue) {
          const currentEarliest = toValidDate(earliestCreatedAt);
          if (!currentEarliest || createdDateValue < currentEarliest) {
            earliestCreatedAt = normalizedCreatedDate;
          }
        }
      }

      const completedDate = qaInfo.completedDate || qaInfo.lastUpdatedDate;
      if (typeof completedDate === 'string') {
        const normalizedCompletedDate = normalizeDateTime(completedDate);
        const completedDateValue = toValidDate(normalizedCompletedDate);
        if (completedDateValue) {
          const currentLatest = toValidDate(latestCompletedAt);
          if (!currentLatest || completedDateValue > currentLatest) {
            latestCompletedAt = normalizedCompletedDate;
          }
        }
      }
    });
  });

  return { count, firstCreatedAt: earliestCreatedAt, lastCompletedAt: latestCompletedAt };
};

interface IncidentLogsTabProps {
  organizationId: string;
  incidentLogs: IncidentLog[];
  incidentLogsByOrg: Map<string, { orgName: string; incidentLogs: IncidentLog[] }>;
  expandedOrgIds: Set<string>;
  setExpandedOrgIds: (ids: Set<string>) => void;
  editingIncidentLogId: string | null;
  editingIncidentLogTitle: string;
  setEditingIncidentLogTitle: (title: string) => void;
  editingIncidentLogStatus: string;
  setEditingIncidentLogStatus: (status: string) => void;
  editingIncidentLogResponsibleGroup: string;
  setEditingIncidentLogResponsibleGroup: (value: string) => void;
  editingIncidentLogResponsiblePerson: string;
  setEditingIncidentLogResponsiblePerson: (value: string) => void;
  editingIncidentLogCategory1: string;
  setEditingIncidentLogCategory1: (value: string) => void;
  editingIncidentLogCategory2: string;
  setEditingIncidentLogCategory2: (value: string) => void;
  editingIncidentLogCategory3: string;
  setEditingIncidentLogCategory3: (value: string) => void;
  editingIncidentLogCreatedAt: string;
  setEditingIncidentLogCreatedAt: (value: string) => void;
  editingIncidentLogCompletedAt: string;
  setEditingIncidentLogCompletedAt: (value: string) => void;
  savingIncidentLog: boolean;
  tabRef: React.RefObject<HTMLDivElement>;
  onDownloadImage: (tabType: 'introduction' | 'focusAreas' | 'focusInitiatives' | 'meetingNotes' | 'incidentLogs') => void;
  onOpenAddModal: () => void;
  onStartEdit: (log: IncidentLog) => void;
  onCancelEdit: () => void;
  onSaveEdit: (logId: string) => void;
  onDelete: (logId: string) => void;
}

export default function IncidentLogsTab({
  organizationId,
  incidentLogs,
  incidentLogsByOrg,
  expandedOrgIds,
  setExpandedOrgIds,
  editingIncidentLogId,
  editingIncidentLogTitle,
  setEditingIncidentLogTitle,
  editingIncidentLogStatus,
  setEditingIncidentLogStatus,
  editingIncidentLogResponsibleGroup,
  setEditingIncidentLogResponsibleGroup,
  editingIncidentLogResponsiblePerson,
  setEditingIncidentLogResponsiblePerson,
  editingIncidentLogCategory1,
  setEditingIncidentLogCategory1,
  editingIncidentLogCategory2,
  setEditingIncidentLogCategory2,
  editingIncidentLogCategory3,
  setEditingIncidentLogCategory3,
  editingIncidentLogCreatedAt,
  setEditingIncidentLogCreatedAt,
  editingIncidentLogCompletedAt,
  setEditingIncidentLogCompletedAt,
  savingIncidentLog,
  tabRef,
  onDownloadImage,
  onOpenAddModal,
  onStartEdit,
  onCancelEdit,
  onSaveEdit,
  onDelete,
}: IncidentLogsTabProps) {
  const router = useRouter();
  const [viewMode, setViewMode] = useState<'cards' | 'table'>('table');
  const [showCategories, setShowCategories] = useState(false);

  return (
    <div ref={tabRef}>
      <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '12px' }}>
        <button
          type="button"
          onClick={() => onDownloadImage('incidentLogs')}
          title="障害ログを画像としてダウンロード"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: '32px',
            height: '32px',
            padding: 0,
            fontSize: '14px',
            color: '#6B7280',
            backgroundColor: 'transparent',
            border: '1px solid #E5E7EB',
            borderRadius: '6px',
            cursor: 'pointer',
            transition: 'all 150ms',
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.backgroundColor = '#F3F4F6';
            e.currentTarget.style.borderColor = '#D1D5DB';
            e.currentTarget.style.color = '#374151';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.backgroundColor = 'transparent';
            e.currentTarget.style.borderColor = '#E5E7EB';
            e.currentTarget.style.color = '#6B7280';
          }}
        >
          <svg width="18" height="18" viewBox="0 0 20 20" fill="none">
            <path
              d="M10 2.5V12.5M10 12.5L6.25 8.75M10 12.5L13.75 8.75M2.5 15V16.25C2.5 16.913 3.037 17.5 3.75 17.5H16.25C16.963 17.5 17.5 16.913 17.5 16.25V15"
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
      </div>
      <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
        <h3 style={{ fontSize: '16px', fontWeight: 600, color: 'var(--color-text)', margin: 0 }}>
          障害ログ ({incidentLogs.length}件)
        </h3>
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            <div style={{ display: 'flex', gap: '6px' }}>
              <button
                type="button"
                onClick={() => setViewMode('cards')}
                style={{
                  padding: '6px 10px',
                  borderRadius: '6px',
                  border: '1px solid',
                  borderColor: viewMode === 'cards' ? '#3B82F6' : '#E5E7EB',
                  backgroundColor: viewMode === 'cards' ? '#EFF6FF' : '#FFFFFF',
                  color: viewMode === 'cards' ? '#1D4ED8' : '#6B7280',
                  cursor: 'pointer',
                  fontSize: '12px',
                  fontWeight: 600,
                }}
              >
                カード
              </button>
              <button
                type="button"
                onClick={() => setViewMode('table')}
                style={{
                  padding: '6px 10px',
                  borderRadius: '6px',
                  border: '1px solid',
                  borderColor: viewMode === 'table' ? '#3B82F6' : '#E5E7EB',
                  backgroundColor: viewMode === 'table' ? '#EFF6FF' : '#FFFFFF',
                  color: viewMode === 'table' ? '#1D4ED8' : '#6B7280',
                  cursor: 'pointer',
                  fontSize: '12px',
                  fontWeight: 600,
                }}
              >
                表
              </button>
            </div>
            {incidentLogsByOrg.size > 1 && (
              <button
                onClick={() => {
                  const childOrgIds = Array.from(incidentLogsByOrg.keys()).filter(id => id !== organizationId);
                  const allExpanded = childOrgIds.length > 0 && childOrgIds.every(id => expandedOrgIds.has(id));
                  
                  if (allExpanded) {
                    setExpandedOrgIds(new Set());
                  } else {
                    setExpandedOrgIds(new Set(childOrgIds));
                  }
                }}
                style={{
                  padding: '8px 16px',
                  backgroundColor: '#6B7280',
                  color: 'white',
                  border: 'none',
                  borderRadius: '6px',
                  cursor: 'pointer',
                  fontSize: '14px',
                  fontWeight: 500,
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.backgroundColor = '#4B5563';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.backgroundColor = '#6B7280';
                }}
              >
                {(() => {
                  const childOrgIds = Array.from(incidentLogsByOrg.keys()).filter(id => id !== organizationId);
                  const allExpanded = childOrgIds.length > 0 && childOrgIds.every(id => expandedOrgIds.has(id));
                  return allExpanded ? (
                    <>
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <polyline points="18 15 12 9 6 15" />
                      </svg>
                      すべて閉じる
                    </>
                  ) : (
                    <>
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <polyline points="6 9 12 15 18 9" />
                      </svg>
                      すべて開く
                    </>
                  );
                })()}
              </button>
            )}
        <button
          onClick={onOpenAddModal}
          style={{
            padding: '8px 16px',
            backgroundColor: '#10B981',
            color: 'white',
            border: 'none',
            borderRadius: '6px',
            cursor: 'pointer',
            fontSize: '14px',
            fontWeight: '500',
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.backgroundColor = '#059669';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.backgroundColor = '#10B981';
          }}
        >
          + 追加
        </button>
          </div>
      </div>
      {incidentLogs.length === 0 ? (
        <p style={{ color: 'var(--color-text-light)', padding: '20px', textAlign: 'center' }}>
          障害ログが登録されていません
        </p>
      ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
            {Array.from(incidentLogsByOrg.entries()).map(([orgId, orgData]) => {
              const isCurrentOrg = orgId === organizationId;
              const isExpanded = isCurrentOrg || expandedOrgIds.has(orgId);
              
              return (
                <div key={orgId} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  <div style={{ 
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    marginBottom: '8px',
                    paddingBottom: '8px',
                    borderBottom: '1px solid #E5E7EB',
                  }}>
                    <h4 style={{ 
                      fontSize: '14px', 
                      fontWeight: 600, 
                      color: '#6B7280',
                      margin: 0,
                    }}>
                      {orgData.orgName} ({orgData.incidentLogs.length}件)
                    </h4>
                    {!isCurrentOrg && (
                      <button
                        onClick={() => {
                          const newExpanded = new Set(expandedOrgIds);
                          if (isExpanded) {
                            newExpanded.delete(orgId);
                          } else {
                            newExpanded.add(orgId);
                          }
                          setExpandedOrgIds(newExpanded);
                        }}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          width: '24px',
                          height: '24px',
                          padding: 0,
                          backgroundColor: 'transparent',
                          border: 'none',
                          cursor: 'pointer',
                          color: '#6B7280',
                          transition: 'transform 0.2s ease',
                          transform: isExpanded ? 'rotate(90deg)' : 'rotate(0deg)',
                        }}
                        onMouseEnter={(e) => {
                          e.currentTarget.style.color = '#374151';
                        }}
                        onMouseLeave={(e) => {
                          e.currentTarget.style.color = '#6B7280';
                        }}
                      >
                        <svg
                          width="16"
                          height="16"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        >
                          <polyline points="9 18 15 12 9 6" />
                        </svg>
                      </button>
                    )}
                  </div>
                  {isExpanded && (
                    viewMode === 'cards' ? (
                      <div
                        style={{
                          display: 'grid',
                          gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))',
                          gap: '16px',
                        }}
                      >
                        {orgData.incidentLogs.map((log) => (
                          <div
                            key={log.id}
                            onClick={() => {
                              if (editingIncidentLogId !== log.id && log.organizationId && log.id) {
                                router.push(`/organization/detail/incident?incidentId=${log.id}&id=${log.organizationId}`);
                              }
                            }}
                            style={{
                              padding: '16px',
                              backgroundColor: '#ffffff',
                              border: '1px solid #E5E7EB',
                              borderRadius: '8px',
                              transition: 'all 0.2s ease',
                              cursor: editingIncidentLogId !== log.id ? 'pointer' : 'default',
                              boxShadow: '0 1px 3px rgba(0,0,0,0.1)',
                            }}
                            onMouseEnter={(e) => {
                              if (editingIncidentLogId !== log.id) {
                                e.currentTarget.style.backgroundColor = '#F9FAFB';
                                e.currentTarget.style.borderColor = '#3B82F6';
                                e.currentTarget.style.boxShadow = '0 4px 6px rgba(0,0,0,0.1)';
                                e.currentTarget.style.transform = 'translateY(-2px)';
                              }
                            }}
                            onMouseLeave={(e) => {
                              if (editingIncidentLogId !== log.id) {
                                e.currentTarget.style.backgroundColor = '#ffffff';
                                e.currentTarget.style.borderColor = '#E5E7EB';
                                e.currentTarget.style.boxShadow = '0 1px 3px rgba(0,0,0,0.1)';
                                e.currentTarget.style.transform = 'translateY(0)';
                              }
                            }}
                          >
                            {editingIncidentLogId === log.id ? (
                              <div>
                                <input
                                  type="text"
                                  value={editingIncidentLogTitle}
                                  onChange={(e) => setEditingIncidentLogTitle(e.target.value)}
                                  autoFocus
                                  disabled={savingIncidentLog}
                                  style={{
                                    width: '100%',
                                    padding: '8px 12px',
                                    border: '2px solid #3B82F6',
                                    borderRadius: '6px',
                                    fontSize: '16px',
                                    fontWeight: 600,
                                    marginBottom: '8px',
                                    backgroundColor: savingIncidentLog ? '#F3F4F6' : '#FFFFFF',
                                  }}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      onSaveEdit(log.id);
                                    } else if (e.key === 'Escape') {
                                      onCancelEdit();
                                    }
                                  }}
                                />
                                <select
                                  value={editingIncidentLogStatus}
                                  onChange={(e) => setEditingIncidentLogStatus(e.target.value)}
                                  disabled={savingIncidentLog}
                                  style={{
                                    width: '100%',
                                    padding: '8px 12px',
                                    border: '1px solid #E5E7EB',
                                    borderRadius: '6px',
                                    fontSize: '13px',
                                    marginBottom: '8px',
                                    backgroundColor: savingIncidentLog ? '#F3F4F6' : '#FFFFFF',
                                  }}
                                >
                                  {incidentStatusOptions.map((status) => (
                                    <option key={status || 'empty'} value={status}>
                                      {status ? status : 'ステータスを選択'}
                                    </option>
                                  ))}
                                </select>
                                <div style={{ display: 'flex', gap: '8px', marginBottom: '8px' }}>
                                  <div style={{ flex: 1 }}>
                                    <div style={{ fontSize: '11px', color: '#6B7280', marginBottom: '4px' }}>作成日</div>
                                    <input
                                      type="date"
                                      value={editingIncidentLogCreatedAt}
                                      onChange={(e) => setEditingIncidentLogCreatedAt(e.target.value)}
                                      disabled={savingIncidentLog}
                                      style={{
                                        width: '100%',
                                        padding: '6px 10px',
                                        border: '1px solid #E5E7EB',
                                        borderRadius: '6px',
                                        fontSize: '13px',
                                        backgroundColor: savingIncidentLog ? '#F3F4F6' : '#FFFFFF',
                                      }}
                                    />
                                  </div>
                                  <div style={{ flex: 1 }}>
                                    <div style={{ fontSize: '11px', color: '#6B7280', marginBottom: '4px' }}>完了日</div>
                                    <input
                                      type="date"
                                      value={editingIncidentLogCompletedAt}
                                      onChange={(e) => setEditingIncidentLogCompletedAt(e.target.value)}
                                      disabled={savingIncidentLog}
                                      style={{
                                        width: '100%',
                                        padding: '6px 10px',
                                        border: '1px solid #E5E7EB',
                                        borderRadius: '6px',
                                        fontSize: '13px',
                                        backgroundColor: savingIncidentLog ? '#F3F4F6' : '#FFFFFF',
                                      }}
                                    />
                                  </div>
                                </div>
                                <input
                                  type="text"
                                  value={editingIncidentLogResponsibleGroup}
                                  onChange={(e) => setEditingIncidentLogResponsibleGroup(e.target.value)}
                                  placeholder="担当者グループ"
                                  disabled={savingIncidentLog}
                                  style={{
                                    width: '100%',
                                    padding: '8px 12px',
                                    border: '1px solid #E5E7EB',
                                    borderRadius: '6px',
                                    fontSize: '13px',
                                    marginBottom: '8px',
                                    backgroundColor: savingIncidentLog ? '#F3F4F6' : '#FFFFFF',
                                  }}
                                />
                                <input
                                  type="text"
                                  value={editingIncidentLogResponsiblePerson}
                                  onChange={(e) => setEditingIncidentLogResponsiblePerson(e.target.value)}
                                  placeholder="担当者"
                                  disabled={savingIncidentLog}
                                  style={{
                                    width: '100%',
                                    padding: '8px 12px',
                                    border: '1px solid #E5E7EB',
                                    borderRadius: '6px',
                                    fontSize: '13px',
                                    marginBottom: '8px',
                                    backgroundColor: savingIncidentLog ? '#F3F4F6' : '#FFFFFF',
                                  }}
                                />
                                <input
                                  type="text"
                                  value={editingIncidentLogCategory1}
                                  onChange={(e) => setEditingIncidentLogCategory1(e.target.value)}
                                  placeholder="カテゴリ1"
                                  disabled={savingIncidentLog}
                                  style={{
                                    width: '100%',
                                    padding: '8px 12px',
                                    border: '1px solid #E5E7EB',
                                    borderRadius: '6px',
                                    fontSize: '13px',
                                    marginBottom: '8px',
                                    backgroundColor: savingIncidentLog ? '#F3F4F6' : '#FFFFFF',
                                  }}
                                />
                                <input
                                  type="text"
                                  value={editingIncidentLogCategory2}
                                  onChange={(e) => setEditingIncidentLogCategory2(e.target.value)}
                                  placeholder="カテゴリ2"
                                  disabled={savingIncidentLog}
                                  style={{
                                    width: '100%',
                                    padding: '8px 12px',
                                    border: '1px solid #E5E7EB',
                                    borderRadius: '6px',
                                    fontSize: '13px',
                                    marginBottom: '8px',
                                    backgroundColor: savingIncidentLog ? '#F3F4F6' : '#FFFFFF',
                                  }}
                                />
                                <input
                                  type="text"
                                  value={editingIncidentLogCategory3}
                                  onChange={(e) => setEditingIncidentLogCategory3(e.target.value)}
                                  placeholder="カテゴリ3"
                                  disabled={savingIncidentLog}
                                  style={{
                                    width: '100%',
                                    padding: '8px 12px',
                                    border: '1px solid #E5E7EB',
                                    borderRadius: '6px',
                                    fontSize: '13px',
                                    marginBottom: '8px',
                                    backgroundColor: savingIncidentLog ? '#F3F4F6' : '#FFFFFF',
                                  }}
                                />
                                <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
                                  <button
                                    onClick={onCancelEdit}
                                    disabled={savingIncidentLog}
                                    style={{
                                      padding: '6px 12px',
                                      backgroundColor: '#6B7280',
                                      color: 'white',
                                      border: 'none',
                                      borderRadius: '4px',
                                      cursor: savingIncidentLog ? 'not-allowed' : 'pointer',
                                      fontSize: '12px',
                                    }}
                                  >
                                    キャンセル
                                  </button>
                                  <button
                                    onClick={() => onSaveEdit(log.id)}
                                    disabled={savingIncidentLog || !editingIncidentLogTitle.trim()}
                                    style={{
                                      padding: '6px 12px',
                                      backgroundColor: savingIncidentLog || !editingIncidentLogTitle.trim() ? '#9CA3AF' : '#10B981',
                                      color: 'white',
                                      border: 'none',
                                      borderRadius: '4px',
                                      cursor: savingIncidentLog || !editingIncidentLogTitle.trim() ? 'not-allowed' : 'pointer',
                                      fontSize: '12px',
                                    }}
                                  >
                                    {savingIncidentLog ? '保存中...' : '保存'}
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '8px' }}>
                                  <h4 
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      if (log.organizationId && log.id) {
                                        router.push(`/organization/detail/incident?incidentId=${log.id}&id=${log.organizationId}`);
                                      }
                                    }}
                                    style={{ 
                                      fontSize: '16px', 
                                      fontWeight: 600, 
                                      color: 'var(--color-text)',
                                      cursor: 'pointer',
                                      flex: 1,
                                    }}
                                  >
                                    {log.title}
                                  </h4>
                                  <div style={{ display: 'flex', gap: '2px', marginLeft: '8px', alignItems: 'center' }} onClick={(e) => e.stopPropagation()}>
                                    <button
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        onStartEdit(log);
                                      }}
                                      disabled={savingIncidentLog}
                                      style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        width: '24px',
                                        height: '24px',
                                        padding: 0,
                                        backgroundColor: 'transparent',
                                        color: '#9CA3AF',
                                        border: 'none',
                                        borderRadius: '4px',
                                        cursor: savingIncidentLog ? 'not-allowed' : 'pointer',
                                        opacity: 0.3,
                                        transition: 'all 0.2s ease',
                                      }}
                                      onMouseEnter={(e) => {
                                        if (!savingIncidentLog) {
                                          e.currentTarget.style.backgroundColor = 'rgba(107, 114, 128, 0.08)';
                                          e.currentTarget.style.opacity = '0.6';
                                          e.currentTarget.style.color = '#6B7280';
                                        }
                                      }}
                                      onMouseLeave={(e) => {
                                        if (!savingIncidentLog) {
                                          e.currentTarget.style.backgroundColor = 'transparent';
                                          e.currentTarget.style.opacity = '0.3';
                                          e.currentTarget.style.color = '#9CA3AF';
                                        }
                                      }}
                                      title="編集"
                                    >
                                      <svg width="14" height="14" viewBox="0 0 20 20" fill="currentColor" style={{ display: 'block' }}>
                                        <path d="M13.586 3.586a2 2 0 112.828 2.828l-.793.793-2.828-2.828.793-.793zM11.379 5.793L3 14.172V17h2.828l8.38-8.379-2.83-2.828z" />
                                      </svg>
                                    </button>
                                    <button
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        onDelete(log.id);
                                      }}
                                      disabled={savingIncidentLog}
                                      style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        width: '24px',
                                        height: '24px',
                                        padding: 0,
                                        backgroundColor: 'transparent',
                                        color: '#9CA3AF',
                                        border: 'none',
                                        borderRadius: '4px',
                                        cursor: savingIncidentLog ? 'not-allowed' : 'pointer',
                                        opacity: 0.3,
                                        transition: 'all 0.2s ease',
                                      }}
                                      onMouseEnter={(e) => {
                                        if (!savingIncidentLog) {
                                          e.currentTarget.style.backgroundColor = 'rgba(239, 68, 68, 0.08)';
                                          e.currentTarget.style.opacity = '0.6';
                                          e.currentTarget.style.color = '#9CA3AF';
                                        }
                                      }}
                                      onMouseLeave={(e) => {
                                        if (!savingIncidentLog) {
                                          e.currentTarget.style.backgroundColor = 'transparent';
                                          e.currentTarget.style.opacity = '0.3';
                                          e.currentTarget.style.color = '#9CA3AF';
                                        }
                                      }}
                                      title="削除"
                                    >
                                      <svg width="14" height="14" viewBox="0 0 20 20" fill="currentColor" style={{ display: 'block' }}>
                                        <path fillRule="evenodd" d="M9 2a1 1 0 00-.894.553L7.382 4H4a1 1 0 000 2v10a2 2 0 002 2h8a2 2 0 002-2V6a1 1 0 100-2h-3.382l-.724-1.447A1 1 0 0011 2H9zM7 8a1 1 0 012 0v6a1 1 0 11-2 0V8zm5-1a1 1 0 00-1 1v6a1 1 0 102 0V8a1 1 0 00-1-1z" clipRule="evenodd" />
                                      </svg>
                                    </button>
                                  </div>
                                </div>
                                {log.description && (
                                  <p style={{ fontSize: '14px', color: 'var(--color-text-light)', marginBottom: '8px', lineHeight: '1.5' }}>
                                    {log.description}
                                  </p>
                                )}
                                <div style={{ fontSize: '12px', color: '#6B7280', marginTop: '8px' }}>
                                  {(() => {
                                    const stats = parseIncidentLogQAStats(log.content);
                                    const createdAt = stats.firstCreatedAt || log.createdAt;
                                    return <>作成日: {formatIncidentLogDate(createdAt)}</>;
                                  })()}
                                </div>
                                {normalizeIncidentStatus(log.status) && (
                                  <div style={{ marginTop: '6px' }}>
                                    <span
                                      style={{
                                        padding: '2px 8px',
                                        borderRadius: '999px',
                                        border: '1px solid',
                                        fontSize: '11px',
                                        fontWeight: 600,
                                        whiteSpace: 'nowrap',
                                        ...getIncidentStatusStyles(normalizeIncidentStatus(log.status)),
                                      }}
                                    >
                                      {normalizeIncidentStatus(log.status)}
                                    </span>
                                  </div>
                                )}
                                <div style={{ fontSize: '12px', color: '#6B7280', marginTop: '6px' }}>
                                  やり取り履歴: {parseIncidentLogQAStats(log.content).count}件
                                </div>
                              </>
                            )}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div style={{ overflowX: 'auto', border: '1px solid #E5E7EB', borderRadius: '8px' }}>
                        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
                          <thead>
                            <tr style={{ backgroundColor: '#F9FAFB', textAlign: 'left' }}>
                              <th style={{ padding: '10px 12px', borderBottom: '1px solid #E5E7EB' }}>サービス要求番号</th>
                              <th style={{ padding: '10px 12px', borderBottom: '1px solid #E5E7EB' }}>タイトル</th>
                              <th style={{ padding: '10px 12px', borderBottom: '1px solid #E5E7EB' }}>ステータス</th>
                              <th style={{ padding: '10px 12px', borderBottom: '1px solid #E5E7EB' }}>作成日</th>
                              <th style={{ padding: '10px 12px', borderBottom: '1px solid #E5E7EB' }}>経過日数</th>
                              <th style={{ padding: '10px 12px', borderBottom: '1px solid #E5E7EB' }}>完了日</th>
                              <th style={{ padding: '10px 12px', borderBottom: '1px solid #E5E7EB' }}>履歴</th>
                              <th style={{ padding: '10px 12px', borderBottom: '1px solid #E5E7EB' }}>担当者</th>
                              <th style={{ padding: '10px 12px', borderBottom: '1px solid #E5E7EB' }}>
                                <button
                                  type="button"
                                  onClick={() => setShowCategories((prev) => !prev)}
                                  style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '6px',
                                    padding: 0,
                                    border: 'none',
                                    background: 'transparent',
                                    color: '#374151',
                                    cursor: 'pointer',
                                    fontSize: '12px',
                                    fontWeight: 600,
                                  }}
                                >
                                  カテゴリ
                                  <span style={{ fontSize: '10px', color: '#6B7280' }}>
                                    {showCategories ? '閉じる' : '開く'}
                                  </span>
                                </button>
                              </th>
                              <th style={{ padding: '10px 12px', borderBottom: '1px solid #E5E7EB' }}>操作</th>
                            </tr>
                          </thead>
                          <tbody>
                            {orgData.incidentLogs.map((log) => {
                              const isEditing = editingIncidentLogId === log.id;
                              return (
                                <tr
                                  key={log.id}
                                  onClick={() => {
                                    if (!isEditing && log.organizationId && log.id) {
                                      router.push(`/organization/detail/incident?incidentId=${log.id}&id=${log.organizationId}`);
                                    }
                                  }}
                                  style={{
                                    cursor: isEditing ? 'default' : 'pointer',
                                    backgroundColor: isEditing ? '#F9FAFB' : '#FFFFFF',
                                  }}
                                >
                                  <td style={{ padding: '10px 12px', borderBottom: '1px solid #E5E7EB' }}>
                                    {log.serviceRequestNumber || '-'}
                                  </td>
                                  <td style={{ padding: '10px 12px', borderBottom: '1px solid #E5E7EB' }}>
                                    {isEditing ? (
                                      <input
                                        type="text"
                                        value={editingIncidentLogTitle}
                                        onChange={(e) => setEditingIncidentLogTitle(e.target.value)}
                                        autoFocus
                                        disabled={savingIncidentLog}
                                        style={{
                                          width: '100%',
                                          padding: '6px 10px',
                                          border: '2px solid #3B82F6',
                                          borderRadius: '6px',
                                          fontSize: '13px',
                                          backgroundColor: savingIncidentLog ? '#F3F4F6' : '#FFFFFF',
                                        }}
                                        onKeyDown={(e) => {
                                          if (e.key === 'Enter') {
                                            onSaveEdit(log.id);
                                          } else if (e.key === 'Escape') {
                                            onCancelEdit();
                                          }
                                        }}
                                      />
                                    ) : (
                                      log.title
                                    )}
                                  </td>
                                  <td style={{ padding: '10px 12px', borderBottom: '1px solid #E5E7EB' }}>
                                    {isEditing ? (
                                      <select
                                        value={editingIncidentLogStatus}
                                        onChange={(e) => setEditingIncidentLogStatus(e.target.value)}
                                        disabled={savingIncidentLog}
                                        style={{
                                          width: '100%',
                                          padding: '6px 10px',
                                          border: '1px solid #E5E7EB',
                                          borderRadius: '6px',
                                          fontSize: '12px',
                                          backgroundColor: savingIncidentLog ? '#F3F4F6' : '#FFFFFF',
                                        }}
                                      >
                                        {incidentStatusOptions.map((status) => (
                                          <option key={status || 'empty'} value={status}>
                                            {status ? status : 'ステータスを選択'}
                                          </option>
                                        ))}
                                      </select>
                                    ) : normalizeIncidentStatus(log.status) ? (
                                      <span
                                        style={{
                                          padding: '2px 8px',
                                          borderRadius: '999px',
                                          border: '1px solid',
                                          fontSize: '11px',
                                          fontWeight: 600,
                                          whiteSpace: 'nowrap',
                                          ...getIncidentStatusStyles(normalizeIncidentStatus(log.status)),
                                        }}
                                      >
                                        {normalizeIncidentStatus(log.status)}
                                      </span>
                                    ) : (
                                      '-'
                                    )}
                                  </td>
                                  {(() => {
                                    const stats = parseIncidentLogQAStats(log.content);
                                    const createdAt = stats.firstCreatedAt || log.createdAt;
                                    const completedAt = stats.lastCompletedAt || log.updatedAt;
                                    const elapsedEndDate = isClosedStatus(log.status)
                                      ? completedAt
                                      : new Date().toISOString();
                                    return (
                                      <>
                                        <td style={{ padding: '10px 12px', borderBottom: '1px solid #E5E7EB', whiteSpace: 'nowrap' }}>
                                          {isEditing ? (
                                            <input
                                              type="date"
                                              value={editingIncidentLogCreatedAt}
                                              onChange={(e) => setEditingIncidentLogCreatedAt(e.target.value)}
                                              disabled={savingIncidentLog}
                                              style={{
                                                width: '100%',
                                                padding: '6px 10px',
                                                border: '1px solid #E5E7EB',
                                                borderRadius: '6px',
                                                fontSize: '12px',
                                                backgroundColor: savingIncidentLog ? '#F3F4F6' : '#FFFFFF',
                                              }}
                                            />
                                          ) : (
                                            formatIncidentLogDate(createdAt)
                                          )}
                                        </td>
                                        <td style={{ padding: '10px 12px', borderBottom: '1px solid #E5E7EB', whiteSpace: 'nowrap' }}>
                                          {formatElapsedDays(createdAt, elapsedEndDate)}
                                        </td>
                                        <td style={{ padding: '10px 12px', borderBottom: '1px solid #E5E7EB', whiteSpace: 'nowrap' }}>
                                          {isEditing ? (
                                            <input
                                              type="date"
                                              value={editingIncidentLogCompletedAt}
                                              onChange={(e) => setEditingIncidentLogCompletedAt(e.target.value)}
                                              disabled={savingIncidentLog}
                                              style={{
                                                width: '100%',
                                                padding: '6px 10px',
                                                border: '1px solid #E5E7EB',
                                                borderRadius: '6px',
                                                fontSize: '12px',
                                                backgroundColor: savingIncidentLog ? '#F3F4F6' : '#FFFFFF',
                                              }}
                                            />
                                          ) : (
                                            formatIncidentLogDate(completedAt)
                                          )}
                                        </td>
                                      </>
                                    );
                                  })()}
                                  <td style={{ padding: '10px 12px', borderBottom: '1px solid #E5E7EB', whiteSpace: 'nowrap' }}>
                                    {parseIncidentLogQAStats(log.content).count}件
                                  </td>
                                  <td style={{ padding: '10px 12px', borderBottom: '1px solid #E5E7EB' }}>
                                    {isEditing ? (
                                      <input
                                        type="text"
                                        value={editingIncidentLogResponsiblePerson}
                                        onChange={(e) => setEditingIncidentLogResponsiblePerson(e.target.value)}
                                        placeholder="担当者"
                                        disabled={savingIncidentLog}
                                        style={{
                                          width: '100%',
                                          padding: '6px 10px',
                                          border: '1px solid #E5E7EB',
                                          borderRadius: '6px',
                                          fontSize: '12px',
                                          backgroundColor: savingIncidentLog ? '#F3F4F6' : '#FFFFFF',
                                        }}
                                      />
                                    ) : (
                                      log.responsiblePerson || '-'
                                    )}
                                  </td>
                                  <td style={{ padding: '10px 12px', borderBottom: '1px solid #E5E7EB' }}>
                                    {showCategories ? (
                                      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                                        {isEditing ? (
                                          <>
                                            <input
                                              type="text"
                                              value={editingIncidentLogCategory1}
                                              onChange={(e) => setEditingIncidentLogCategory1(e.target.value)}
                                              placeholder="カテゴリ1"
                                              disabled={savingIncidentLog}
                                              style={{
                                                width: '100%',
                                                padding: '6px 10px',
                                                border: '1px solid #E5E7EB',
                                                borderRadius: '6px',
                                                fontSize: '12px',
                                                backgroundColor: savingIncidentLog ? '#F3F4F6' : '#FFFFFF',
                                              }}
                                            />
                                            <input
                                              type="text"
                                              value={editingIncidentLogCategory2}
                                              onChange={(e) => setEditingIncidentLogCategory2(e.target.value)}
                                              placeholder="カテゴリ2"
                                              disabled={savingIncidentLog}
                                              style={{
                                                width: '100%',
                                                padding: '6px 10px',
                                                border: '1px solid #E5E7EB',
                                                borderRadius: '6px',
                                                fontSize: '12px',
                                                backgroundColor: savingIncidentLog ? '#F3F4F6' : '#FFFFFF',
                                              }}
                                            />
                                            <input
                                              type="text"
                                              value={editingIncidentLogCategory3}
                                              onChange={(e) => setEditingIncidentLogCategory3(e.target.value)}
                                              placeholder="カテゴリ3"
                                              disabled={savingIncidentLog}
                                              style={{
                                                width: '100%',
                                                padding: '6px 10px',
                                                border: '1px solid #E5E7EB',
                                                borderRadius: '6px',
                                                fontSize: '12px',
                                                backgroundColor: savingIncidentLog ? '#F3F4F6' : '#FFFFFF',
                                              }}
                                            />
                                          </>
                                        ) : (
                                          <>
                                            <span>{log.category1 || '-'}</span>
                                            <span>{log.category2 || '-'}</span>
                                            <span>{log.category3 || '-'}</span>
                                          </>
                                        )}
                                      </div>
                                    ) : (
                                      <span style={{ color: '#6B7280' }}>
                                        {log.category1 || '-'}
                                      </span>
                                    )}
                                  </td>
                                  <td style={{ padding: '10px 12px', borderBottom: '1px solid #E5E7EB' }} onClick={(e) => e.stopPropagation()}>
                                    {isEditing ? (
                                      <div style={{ display: 'flex', gap: '6px' }}>
                                        <button
                                          onClick={onCancelEdit}
                                          disabled={savingIncidentLog}
                                          style={{
                                            padding: '4px 8px',
                                            backgroundColor: '#6B7280',
                                            color: 'white',
                                            border: 'none',
                                            borderRadius: '4px',
                                            cursor: savingIncidentLog ? 'not-allowed' : 'pointer',
                                            fontSize: '11px',
                                          }}
                                        >
                                          キャンセル
                                        </button>
                                        <button
                                          onClick={() => onSaveEdit(log.id)}
                                          disabled={savingIncidentLog || !editingIncidentLogTitle.trim()}
                                          style={{
                                            padding: '4px 8px',
                                            backgroundColor: savingIncidentLog || !editingIncidentLogTitle.trim() ? '#9CA3AF' : '#10B981',
                                            color: 'white',
                                            border: 'none',
                                            borderRadius: '4px',
                                            cursor: savingIncidentLog || !editingIncidentLogTitle.trim() ? 'not-allowed' : 'pointer',
                                            fontSize: '11px',
                                          }}
                                        >
                                          {savingIncidentLog ? '保存中...' : '保存'}
                                        </button>
                                      </div>
                                    ) : (
                                      <div style={{ display: 'flex', gap: '6px' }}>
                                        <button
                                          onClick={() => onStartEdit(log)}
                                          disabled={savingIncidentLog}
                                          style={{
                                            padding: '4px 8px',
                                            backgroundColor: '#E5E7EB',
                                            color: '#374151',
                                            border: 'none',
                                            borderRadius: '4px',
                                            cursor: savingIncidentLog ? 'not-allowed' : 'pointer',
                                            fontSize: '11px',
                                          }}
                                        >
                                          編集
                                        </button>
                                      </div>
                                    )}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

