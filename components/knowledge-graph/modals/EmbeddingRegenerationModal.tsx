'use client';

import React from 'react';
import { saveTopicEmbedding } from '@/lib/topicEmbeddings';
import { callTauriCommand } from '@/lib/localFirebase';
import RegenerationSettings from './components/RegenerationSettings';
import RegenerationProgress from './components/RegenerationProgress';
import { devLog } from './utils/devLog';

interface EmbeddingRegenerationModalProps {
  isOpen: boolean;
  onClose: () => void;
  regenerationProgress: {
    current: number;
    total: number;
    status: 'idle' | 'processing' | 'completed' | 'cancelled';
    logs: Array<{ type: 'info' | 'success' | 'error' | 'skip'; message: string; timestamp: Date }>;
    stats: { success: number; skipped: number; errors: number };
  };
  setRegenerationProgress: React.Dispatch<React.SetStateAction<{
    current: number;
    total: number;
    status: 'idle' | 'processing' | 'completed' | 'cancelled';
    logs: Array<{ type: 'info' | 'success' | 'error' | 'skip'; message: string; timestamp: Date }>;
    stats: { success: number; skipped: number; errors: number };
  }>>;
  regenerationType: 'missing' | 'all';
  setRegenerationType: (type: 'missing' | 'all') => void;
  missingCounts: { 
    entities: number; 
    relations: number; 
    topics: number; 
    total: number;
    totalEntities: number;
    totalRelations: number;
    totalTopics: number;
  };
  setMissingCounts: React.Dispatch<React.SetStateAction<{ 
    entities: number; 
    relations: number; 
    topics: number; 
    total: number;
    totalEntities: number;
    totalRelations: number;
    totalTopics: number;
  }>>;
  isCountingMissing: boolean;
  setIsCountingMissing: (value: boolean) => void;
  showCleanupConfirm: boolean;
  setShowCleanupConfirm: (value: boolean) => void;
  showRepairEntityConfirm: boolean;
  setShowRepairEntityConfirm: (value: boolean) => void;
  showRepairRelationConfirm: boolean;
  setShowRepairRelationConfirm: (value: boolean) => void;
  showRepairTopicConfirm: boolean;
  setShowRepairTopicConfirm: (value: boolean) => void;
  isRegeneratingEmbeddings: boolean;
  setIsRegeneratingEmbeddings: (value: boolean) => void;
  isCancelledRef: React.MutableRefObject<boolean>;
  organizations: Array<{ id: string; name: string; title?: string; type?: string }>;
  entities: Array<any>;
  relations: Array<any>;
  topics: Array<any>;
  updateMissingCountsOrganization: (selectedOrgId: string, selectedType: string) => Promise<void>;
  startRegeneration: () => void;
  completeRegeneration: () => void;
  cancelRegeneration: () => void;
}

type IncidentAiSummaryRow = {
  id?: string;
  incidentLogId?: string;
  organizationId?: string;
  sectionType?: string;
  summaryText?: string;
  summary?: string;
  keywordsJson?: unknown;
  semanticCategory?: string;
  importance?: string;
};

type IncidentAiEntityRow = {
  incidentLogId?: string;
  sectionType?: string;
  name?: string;
  type?: string;
  aliasesJson?: unknown;
  metadataJson?: unknown;
};

type IncidentAiRelationRow = {
  incidentLogId?: string;
  sectionType?: string;
  sourceName?: string;
  targetName?: string;
  relationType?: string;
  description?: string;
  confidence?: number | null;
  metadataJson?: unknown;
};

const normalizeRow = (row: any) => row?.data || row || {};

const parseJsonValue = <T,>(value: unknown, fallback: T): T => {
  if (Array.isArray(value) || typeof value === 'object') {
    return value as T;
  }
  if (typeof value === 'string') {
    try {
      return JSON.parse(value) as T;
    } catch {
      return fallback;
    }
  }
  return fallback;
};

const parseKeywordsValue = (value: unknown): string[] => {
  if (Array.isArray(value)) {
    return value.map(String).map(v => v.trim()).filter(Boolean);
  }
  if (typeof value === 'string') {
    const parsed = parseJsonValue<string[] | null>(value, null);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed.map(String).map(v => v.trim()).filter(Boolean);
    }
    return value
      .split(',')
      .map(item => item.trim())
      .filter(Boolean);
  }
  return [];
};

const summarySectionLabel: Record<string, string> = {
  'incident-summary': '障害サマリ',
  'response-summary': '対応サマリ',
  'recovery-procedure': '復旧手順',
};

export default function EmbeddingRegenerationModal({
  isOpen,
  onClose,
  regenerationProgress,
  setRegenerationProgress,
  isRegeneratingEmbeddings,
  setIsRegeneratingEmbeddings,
  isCancelledRef,
  startRegeneration,
  completeRegeneration,
  cancelRegeneration,
}: EmbeddingRegenerationModalProps) {
  const [embeddingProvider, setEmbeddingProvider] = React.useState<'openai' | 'ollama'>('ollama');
  const [embeddingModel, setEmbeddingModel] = React.useState('nomic-embed-text');
  const [summaryCounts, setSummaryCounts] = React.useState({
    incident: { total: 0, embedded: 0 },
    response: { total: 0, embedded: 0 },
    recovery: { total: 0, embedded: 0 },
    total: { total: 0, embedded: 0 },
  });
  const [countsLoading, setCountsLoading] = React.useState(false);
  const [countsError, setCountsError] = React.useState<string | null>(null);
  const [countsReloadKey, setCountsReloadKey] = React.useState(0);
  const [chromaResetAttempted, setChromaResetAttempted] = React.useState(false);
  const [chromaResetStatus, setChromaResetStatus] = React.useState<'idle' | 'processing' | 'success' | 'error'>('idle');
  const [chromaResetMessage, setChromaResetMessage] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!isOpen) return;
    let alive = true;
    setCountsLoading(true);
    setCountsError(null);
    (async () => {
      try {
        const rowsRaw = await callTauriCommand('query_get', {
          collectionName: 'incident_ai_summaries',
          conditions: {},
        });
        const rows = (Array.isArray(rowsRaw) ? rowsRaw : []).map(normalizeRow) as IncidentAiSummaryRow[];
        const totals = rows.reduce(
          (acc, row) => {
            if (row.sectionType === 'incident-summary') acc.incident.total += 1;
            if (row.sectionType === 'response-summary') acc.response.total += 1;
            if (row.sectionType === 'recovery-procedure') acc.recovery.total += 1;
            acc.total.total += 1;
            return acc;
          },
          {
            incident: { total: 0, embedded: 0 },
            response: { total: 0, embedded: 0 },
            recovery: { total: 0, embedded: 0 },
            total: { total: 0, embedded: 0 },
          }
        );

        const orgIds = Array.from(new Set(rows.map(row => row.organizationId).filter(Boolean))) as string[];
        const countForOrg = async (organizationId: string, topicId: string) => {
          try {
            const count = await callTauriCommand('chromadb_count_topics', {
              organizationId,
              topicId,
              incidentLogId: undefined,
            });
            return typeof count === 'number' ? count : 0;
          } catch {
            return null;
          }
        };

        const countRequests = orgIds.flatMap(orgId => ([
          { orgId, topicId: 'incident-summary' },
          { orgId, topicId: 'response-summary' },
          { orgId, topicId: 'recovery-procedure' },
        ]));

        let countResults = await Promise.all(
          countRequests.map(async ({ orgId, topicId }) => ({
            orgId,
            topicId,
            count: await countForOrg(orgId, topicId),
          }))
        );

        if (!chromaResetAttempted && countResults.some(item => item.count === null)) {
          try {
            await callTauriCommand('chromadb_reset_storage', {});
            setChromaResetAttempted(true);
            countResults = await Promise.all(
              countRequests.map(async ({ orgId, topicId }) => ({
                orgId,
                topicId,
                count: await countForOrg(orgId, topicId),
              }))
            );
          } catch (error) {
            setChromaResetAttempted(true);
          }
        }

        for (const item of countResults) {
          const count = item.count ?? 0;
          if (item.topicId === 'incident-summary') totals.incident.embedded += count;
          if (item.topicId === 'response-summary') totals.response.embedded += count;
          if (item.topicId === 'recovery-procedure') totals.recovery.embedded += count;
          totals.total.embedded += count;
        }
        if (alive) {
          setSummaryCounts(totals);
        }
      } catch (error) {
        if (alive) {
          setCountsError('件数の取得に失敗しました。');
        }
      } finally {
        if (alive) {
          setCountsLoading(false);
        }
      }
    })();
    return () => {
      alive = false;
    };
  }, [isOpen, countsReloadKey]);

  const handleResetChroma = async () => {
    if (!window.confirm('ChromaDBのデータを初期化します。よろしいですか？')) {
      return;
    }
    try {
      setCountsLoading(true);
      setCountsError(null);
      setChromaResetStatus('processing');
      setChromaResetMessage('初期化中です...');
      try {
        await callTauriCommand('chromadb_reset_storage', {});
      } catch (error: any) {
        await callTauriCommand('chromadb_clear_data_dir', {});
      }
      setSummaryCounts({
        incident: { total: 0, embedded: 0 },
        response: { total: 0, embedded: 0 },
        recovery: { total: 0, embedded: 0 },
        total: { total: 0, embedded: 0 },
      });
      setCountsReloadKey(prev => prev + 1);
      setChromaResetStatus('success');
      setChromaResetMessage('初期化が完了しました。必要に応じてアプリを再起動してください。');
    } catch (error: any) {
      setCountsError(error?.message || 'ChromaDBの初期化に失敗しました。');
      setChromaResetStatus('error');
      setChromaResetMessage('初期化に失敗しました。アプリを再起動して再度お試しください。');
    } finally {
      setCountsLoading(false);
    }
  };
  if (!isOpen) return null;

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
        zIndex: 1000,
      }}
      onClick={(e) => {
        // 処理中は背景クリックで閉じない
        if (isRegeneratingEmbeddings) {
          return;
        }
        onClose();
      }}
    >
      <div
        style={{
          backgroundColor: '#FFFFFF',
          borderRadius: '12px',
          padding: '24px',
          maxWidth: '600px',
          width: '90%',
          maxHeight: '80vh',
          overflow: 'auto',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
          <h2 style={{ fontSize: '20px', fontWeight: 600, margin: 0 }}>
            埋め込み再生成
          </h2>
          <button
            onClick={(e) => {
              e.stopPropagation();
              e.preventDefault();
              onClose();
            }}
            style={{
              background: 'transparent',
              border: 'none',
              fontSize: '24px',
              cursor: 'pointer',
              color: '#6B7280',
              padding: '4px 8px',
              lineHeight: 1,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: '32px',
              height: '32px',
              borderRadius: '4px',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.backgroundColor = '#F3F4F6';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.backgroundColor = 'transparent';
            }}
          >
            ×
          </button>
        </div>
        
        {regenerationProgress.status === 'idle' && (
          <div>
            <RegenerationSettings
              embeddingProvider={embeddingProvider}
              embeddingModel={embeddingModel}
              onChangeProvider={setEmbeddingProvider}
              onChangeModel={setEmbeddingModel}
            />

            <div style={{ marginBottom: '16px' }}>
              <div style={{ fontSize: '13px', fontWeight: 600, color: '#374151', marginBottom: '8px' }}>
                対象件数
              </div>
              {countsLoading && (
                <div style={{ fontSize: '12px', color: '#6B7280' }}>件数を取得中...</div>
              )}
              {countsError && (
                <div style={{ fontSize: '12px', color: '#EF4444' }}>{countsError}</div>
              )}
              {chromaResetMessage && (
                <div style={{ fontSize: '12px', color: chromaResetStatus === 'error' ? '#EF4444' : '#6B7280', marginTop: '4px' }}>
                  {chromaResetMessage}
                </div>
              )}
              {!countsLoading && !countsError && (
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
                  <thead>
                    <tr>
                      <th style={{ textAlign: 'left', padding: '8px', borderBottom: '1px solid #E5E7EB', color: '#6B7280' }}>
                        種類
                      </th>
                      <th style={{ textAlign: 'right', padding: '8px', borderBottom: '1px solid #E5E7EB', color: '#6B7280' }}>
                        対象件数
                      </th>
                      <th style={{ textAlign: 'right', padding: '8px', borderBottom: '1px solid #E5E7EB', color: '#6B7280' }}>
                        埋め込み済み
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td style={{ padding: '8px', borderBottom: '1px solid #F3F4F6' }}>障害サマリ</td>
                      <td style={{ padding: '8px', textAlign: 'right', borderBottom: '1px solid #F3F4F6' }}>
                        {summaryCounts.incident.total}件
                      </td>
                      <td style={{ padding: '8px', textAlign: 'right', borderBottom: '1px solid #F3F4F6' }}>
                        {summaryCounts.incident.embedded}件
                      </td>
                    </tr>
                    <tr>
                      <td style={{ padding: '8px', borderBottom: '1px solid #F3F4F6' }}>対応サマリ</td>
                      <td style={{ padding: '8px', textAlign: 'right', borderBottom: '1px solid #F3F4F6' }}>
                        {summaryCounts.response.total}件
                      </td>
                      <td style={{ padding: '8px', textAlign: 'right', borderBottom: '1px solid #F3F4F6' }}>
                        {summaryCounts.response.embedded}件
                      </td>
                    </tr>
                    <tr>
                      <td style={{ padding: '8px', borderBottom: '1px solid #F3F4F6' }}>復旧手順</td>
                      <td style={{ padding: '8px', textAlign: 'right', borderBottom: '1px solid #F3F4F6' }}>
                        {summaryCounts.recovery.total}件
                      </td>
                      <td style={{ padding: '8px', textAlign: 'right', borderBottom: '1px solid #F3F4F6' }}>
                        {summaryCounts.recovery.embedded}件
                      </td>
                    </tr>
                    <tr>
                      <td style={{ padding: '8px', fontWeight: 600 }}>合計</td>
                      <td style={{ padding: '8px', textAlign: 'right', fontWeight: 600 }}>
                        {summaryCounts.total.total}件
                      </td>
                      <td style={{ padding: '8px', textAlign: 'right', fontWeight: 600 }}>
                        {summaryCounts.total.embedded}件
                      </td>
                    </tr>
                  </tbody>
                </table>
              )}
              <div style={{ marginTop: '8px', display: 'flex', justifyContent: 'flex-end' }}>
                <button
                  onClick={handleResetChroma}
                  style={{
                    padding: '6px 10px',
                    borderRadius: '6px',
                    border: '1px solid #D1D5DB',
                    backgroundColor: '#F9FAFB',
                    fontSize: '12px',
                    cursor: countsLoading ? 'not-allowed' : 'pointer',
                    opacity: countsLoading ? 0.6 : 1,
                  }}
                  disabled={countsLoading}
                >
                  {countsLoading ? '初期化中...' : 'ChromaDBを初期化'}
                </button>
              </div>
            </div>
            
            <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
              <button
                onClick={onClose}
                style={{
                  padding: '8px 16px',
                  backgroundColor: '#F3F4F6',
                  color: '#6B7280',
                  border: 'none',
                  borderRadius: '6px',
                  fontSize: '14px',
                  cursor: 'pointer',
                }}
              >
                キャンセル
              </button>
              <button
                onClick={async () => {
                  devLog('🚀 [埋め込み再生成] 開始: 障害サマリ/対応サマリ/復旧手順');

                  isCancelledRef.current = false;
                  setIsRegeneratingEmbeddings(true);
                  onClose();

                  const initialProgress = {
                    current: 0,
                    total: 0,
                    status: 'processing' as const,
                    logs: [],
                    stats: { success: 0, skipped: 0, errors: 0 },
                  };
                  setRegenerationProgress(initialProgress);
                  startRegeneration();

                  try {
                    const [summaryRowsRaw, entityRowsRaw, relationRowsRaw] = await Promise.all([
                      callTauriCommand('query_get', {
                        collectionName: 'incident_ai_summaries',
                        conditions: {},
                      }),
                      callTauriCommand('query_get', {
                        collectionName: 'incident_ai_entities',
                        conditions: {},
                      }),
                      callTauriCommand('query_get', {
                        collectionName: 'incident_ai_relations',
                        conditions: {},
                      }),
                    ]);

                    const summaries = (Array.isArray(summaryRowsRaw) ? summaryRowsRaw : [])
                      .map(normalizeRow)
                      .filter((row: IncidentAiSummaryRow) => row?.incidentLogId && row?.sectionType && row?.organizationId) as IncidentAiSummaryRow[];

                    const entityMap = new Map<string, Array<{ name: string; type?: string; aliases?: string[]; metadata?: Record<string, any> }>>();
                    (Array.isArray(entityRowsRaw) ? entityRowsRaw : []).map(normalizeRow).forEach((row: IncidentAiEntityRow) => {
                      if (!row?.incidentLogId || !row?.sectionType || !row?.name) return;
                      const key = `${row.incidentLogId}::${row.sectionType}`;
                      const aliases = parseJsonValue<string[]>(row.aliasesJson, []);
                      const metadata = parseJsonValue<Record<string, any>>(row.metadataJson, {});
                      const existing = entityMap.get(key) || [];
                      existing.push({
                        name: row.name,
                        type: row.type,
                        aliases,
                        metadata,
                      });
                      entityMap.set(key, existing);
                    });

                    const relationMap = new Map<string, Array<{ from: string; to: string; type?: string; metadata?: Record<string, any> }>>();
                    (Array.isArray(relationRowsRaw) ? relationRowsRaw : []).map(normalizeRow).forEach((row: IncidentAiRelationRow) => {
                      if (!row?.incidentLogId || !row?.sectionType || !row?.sourceName || !row?.targetName) return;
                      const key = `${row.incidentLogId}::${row.sectionType}`;
                      const metadataFromJson = parseJsonValue<Record<string, any>>(row.metadataJson, {});
                      const metadata = {
                        ...metadataFromJson,
                        description: row.description || metadataFromJson.description,
                        confidence: row.confidence ?? metadataFromJson.confidence ?? null,
                      };
                      const existing = relationMap.get(key) || [];
                      existing.push({
                        from: row.sourceName,
                        to: row.targetName,
                        type: row.relationType,
                        metadata,
                      });
                      relationMap.set(key, existing);
                    });

                    const totalCount = summaries.length;
                    setRegenerationProgress(prev => ({
                      ...prev,
                      total: totalCount,
                      current: 0,
                      status: 'processing',
                      logs: [
                        ...prev.logs,
                        {
                          type: 'info',
                          message: `開始: 対象サマリ ${totalCount}件`,
                          timestamp: new Date(),
                        },
                      ],
                    }));

                    if (totalCount === 0) {
                      setRegenerationProgress(prev => ({
                        ...prev,
                        status: 'completed',
                        logs: [
                          ...prev.logs,
                          {
                            type: 'info',
                            message: '対象データがありませんでした',
                            timestamp: new Date(),
                          },
                        ],
                      }));
                      setIsRegeneratingEmbeddings(false);
                      completeRegeneration();
                      return;
                    }

                    for (const summary of summaries) {
                      if (isCancelledRef.current) {
                        setRegenerationProgress(prev => ({
                          ...prev,
                          status: 'cancelled',
                          logs: [
                            ...prev.logs,
                            {
                              type: 'info',
                              message: '処理が中止されました',
                              timestamp: new Date(),
                            },
                          ],
                        }));
                        break;
                      }

                      if (!summary.organizationId || !summary.incidentLogId || !summary.sectionType) {
                        setRegenerationProgress(prev => ({
                          ...prev,
                          current: prev.current + 1,
                          logs: [
                            ...prev.logs,
                            {
                              type: 'skip',
                              message: 'サマリ: 必須情報が不足しているためスキップしました',
                              timestamp: new Date(),
                            },
                          ],
                          stats: {
                            ...prev.stats,
                            skipped: prev.stats.skipped + 1,
                          },
                        }));
                        continue;
                      }

                      const content = summary.summaryText || summary.summary || '';
                      if (!content.trim()) {
                        setRegenerationProgress(prev => ({
                          ...prev,
                          current: prev.current + 1,
                          logs: [
                            ...prev.logs,
                            {
                              type: 'skip',
                              message: `サマリ: ${summary.sectionType}（内容なし）`,
                              timestamp: new Date(),
                            },
                          ],
                          stats: {
                            ...prev.stats,
                            skipped: prev.stats.skipped + 1,
                          },
                        }));
                        continue;
                      }

                      const key = `${summary.incidentLogId}::${summary.sectionType}`;
                      const normalizedImportance: 'high' | 'medium' | 'low' | undefined =
                        summary.importance === 'high' || summary.importance === 'medium' || summary.importance === 'low'
                          ? summary.importance
                          : undefined;
                      const metadata = {
                        summary: summary.summary || summary.summaryText || '',
                        keywords: parseKeywordsValue(summary.keywordsJson),
                        semanticCategory: summary.semanticCategory,
                        importance: normalizedImportance,
                        entities: (entityMap.get(key) || []) as any,
                        relations: (relationMap.get(key) || []) as any,
                      };

                      try {
                        const sectionTitle = summarySectionLabel[summary.sectionType] || summary.sectionType;
                        await saveTopicEmbedding(
                          summary.sectionType,
                          undefined,
                          summary.organizationId,
                          sectionTitle,
                          content,
                          metadata,
                          undefined,
                          null,
                          summary.incidentLogId,
                          {
                            provider: embeddingProvider,
                            model: embeddingModel,
                          }
                        );
                        setRegenerationProgress(prev => ({
                          ...prev,
                          current: prev.current + 1,
                          logs: [
                            ...prev.logs,
                            {
                              type: 'success',
                              message: `サマリ: ${sectionTitle}（成功）`,
                              timestamp: new Date(),
                            },
                          ],
                          stats: {
                            ...prev.stats,
                            success: prev.stats.success + 1,
                          },
                        }));
                      } catch (error) {
                        setRegenerationProgress(prev => ({
                          ...prev,
                          current: prev.current + 1,
                          logs: [
                            ...prev.logs,
                            {
                              type: 'error',
                              message: `サマリ: ${summary.sectionType}（エラー）`,
                              timestamp: new Date(),
                            },
                          ],
                          stats: {
                            ...prev.stats,
                            errors: prev.stats.errors + 1,
                          },
                        }));
                      }
                    }

                    if (!isCancelledRef.current) {
                      setRegenerationProgress(prev => ({ ...prev, status: 'completed' }));
                      completeRegeneration();
                    }
                  } catch (error: any) {
                    console.error('埋め込み再生成エラー:', error);
                    setRegenerationProgress(prev => ({
                      ...prev,
                      status: isCancelledRef.current ? 'cancelled' : 'completed',
                      logs: [
                        ...prev.logs,
                        {
                          type: 'error',
                          message: `エラー: ${error.message || '不明なエラー'}`,
                          timestamp: new Date(),
                        },
                      ],
                    }));
                    if (!isCancelledRef.current) {
                      completeRegeneration();
                    } else {
                      cancelRegeneration();
                    }
                  } finally {
                    setIsRegeneratingEmbeddings(false);
                  }
                }}
                disabled={isRegeneratingEmbeddings}
                style={{
                  padding: '8px 16px',
                  backgroundColor: isRegeneratingEmbeddings ? '#9CA3AF' : '#3B82F6',
                  color: '#FFFFFF',
                  border: 'none',
                  borderRadius: '6px',
                  fontSize: '14px',
                  cursor: isRegeneratingEmbeddings ? 'not-allowed' : 'pointer',
                  opacity: isRegeneratingEmbeddings ? 0.6 : 1,
                }}
              >
                開始
              </button>
              {isRegeneratingEmbeddings && (
                <button
                  onClick={() => {
                    isCancelledRef.current = true;
                    setRegenerationProgress(prev => ({
                      ...prev,
                      status: 'cancelled',
                      logs: [
                        ...prev.logs,
                        {
                          type: 'info',
                          message: '停止がリクエストされました。処理を完了して停止します...',
                          timestamp: new Date(),
                        },
                      ],
                    }));
                  }}
                  style={{
                    padding: '8px 16px',
                    backgroundColor: '#EF4444',
                    color: '#FFFFFF',
                    border: 'none',
                    borderRadius: '6px',
                    fontSize: '14px',
                    cursor: 'pointer',
                    marginLeft: '8px',
                  }}
                >
                  停止
                </button>
              )}
            </div>
          </div>
        )}

        <RegenerationProgress
          regenerationProgress={regenerationProgress}
          setRegenerationProgress={setRegenerationProgress}
          isCancelledRef={isCancelledRef}
          setIsRegeneratingEmbeddings={setIsRegeneratingEmbeddings}
          cancelRegeneration={cancelRegeneration}
        />
      </div>
    </div>
  );
}
