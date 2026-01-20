'use client';

import { useRouter } from 'next/navigation';
import type { KnowledgeGraphSearchResult } from '@/lib/knowledgeGraphRAG';
import { getMeetingNoteById, getIncidentLogById } from '@/lib/orgApi';
import { callTauriCommand } from '@/lib/localFirebase';

interface SearchResultItemProps {
  result: KnowledgeGraphSearchResult;
  index: number;
  isSelected: boolean;
  onSelect: (result: KnowledgeGraphSearchResult) => void;
  onFeedback: (resultId: string, resultType: 'entity' | 'relation' | 'topic' | 'incidentSummary', relevant: boolean) => void;
  feedbackRating?: boolean;
  entityTypeLabels: Record<string, string>;
  relationTypeLabels: Record<string, string>;
  searchResults: KnowledgeGraphSearchResult[];
}

export default function SearchResultItem({
  result,
  index,
  isSelected,
  onSelect,
  onFeedback,
  feedbackRating,
  entityTypeLabels,
  relationTypeLabels,
  searchResults,
}: SearchResultItemProps) {
  const router = useRouter();

  const normalizeSectionType = (value?: string) => (value || '').toLowerCase().replace(/_/g, '-');
  const getSummaryTabId = (sectionType?: string) => {
    const normalized = normalizeSectionType(sectionType);
    if (normalized === 'incident-summary') return 'q1-summary';
    if (normalized === 'response-summary') return 'q2-summary';
    if (normalized === 'recovery-procedure') return 'q1-q3-summary';
    return '';
  };

  const handleShowInGraph = (e: React.MouseEvent) => {
    e.stopPropagation();
    // 検索結果のすべてのエンティティIDとリレーションIDを取得
    const entityIds = searchResults
      .filter((r: KnowledgeGraphSearchResult) => r.type === 'entity' && r.entity)
      .map((r: KnowledgeGraphSearchResult) => r.entity!.id);
    const relationIds = searchResults
      .filter((r: KnowledgeGraphSearchResult) => r.type === 'relation' && r.relation)
      .map((r: KnowledgeGraphSearchResult) => r.relation!.id);
    const topicIds = searchResults
      .filter((r: KnowledgeGraphSearchResult) => r.type === 'topic' && r.topicId)
      .map((r: KnowledgeGraphSearchResult) => r.topicId!);
    
    // クエリパラメータを構築
    const params = new URLSearchParams();
    if (entityIds.length > 0) {
      params.append('entityIds', entityIds.join(','));
    }
    if (relationIds.length > 0) {
      params.append('relationIds', relationIds.join(','));
    }
    if (topicIds.length > 0) {
      params.append('topicIds', topicIds.join(','));
    }
    params.append('fromSearch', 'true');
    
    router.push(`/knowledge-graph?${params.toString()}`);
  };

  const handleShowInMeeting = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (result.meetingNoteId) {
      // Graphvizトピックの場合はGraphvizページへ
      if (result.meetingNoteId.startsWith('graphviz_')) {
        const yamlFileId = result.meetingNoteId.replace('graphviz_', '');
        if (result.topic?.organizationId) {
          router.push(`/graphviz?fileId=${yamlFileId}&organizationId=${result.topic.organizationId}&tab=tab0`);
        } else {
          alert('組織IDが取得できませんでした');
        }
        return;
      }

      // 通常の議事録トピックの場合
      try {
        // 議事録から組織IDを取得
        const meetingNote = await getMeetingNoteById(result.meetingNoteId);
        if (meetingNote && meetingNote.organizationId) {
          // topicIdがある場合はURLパラメータに追加
          const params = new URLSearchParams();
          params.append('organizationId', meetingNote.organizationId);
          params.append('meetingId', result.meetingNoteId);
          if (result.topicId) {
            params.append('topicId', result.topicId);
          }
          router.push(`/organization/meeting?${params.toString()}`);
        } else {
          alert('議事録の組織IDが取得できませんでした');
        }
      } catch (error) {
        console.error('議事録の取得エラー:', error);
        alert('議事録の取得に失敗しました');
      }
    }
  };

  const handleShowInRegulation = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (result.topic?.regulationId) {
      try {
        // 制度から組織IDを取得
        const { getRegulationById } = await import('@/lib/orgApi');
        const regulation = await getRegulationById(result.topic.regulationId);
        if (regulation && regulation.organizationId) {
          // topicIdがある場合はURLパラメータに追加
          const params = new URLSearchParams();
          params.append('id', regulation.organizationId); // 組織IDは'id'パラメータとして使用
          params.append('regulationId', result.topic.regulationId);
          if (result.topicId) {
            params.append('topicId', result.topicId);
          }
          router.push(`/organization/detail/regulation?${params.toString()}`);
        } else {
          alert('制度の組織IDが取得できませんでした');
        }
      } catch (error) {
        console.error('制度の取得エラー:', error);
        alert('制度の取得に失敗しました');
      }
    }
  };

  const handleShowInIncident = async (e: React.MouseEvent) => {
    e.stopPropagation();
    const incidentLogId = result.topic?.incidentLogId || result.incidentLogId || result.incidentSummary?.incidentLogId;
    if (!incidentLogId) return;
    const summaryTab = getSummaryTabId(result.incidentSummary?.sectionType);
    try {
      const orgId = result.topic?.organizationId || result.incidentSummary?.organizationId;
      if (orgId) {
        const params = new URLSearchParams();
        params.append('incidentId', incidentLogId);
        params.append('id', orgId);
        if (summaryTab) {
          params.append('summaryTab', summaryTab);
        }
        router.push(`/organization/detail/incident?${params.toString()}`);
        return;
      }
      const incidentLog = await getIncidentLogById(incidentLogId);
      if (incidentLog && incidentLog.organizationId) {
        const params = new URLSearchParams();
        params.append('incidentId', incidentLogId);
        params.append('id', incidentLog.organizationId);
        if (summaryTab) {
          params.append('summaryTab', summaryTab);
        }
        router.push(`/organization/detail/incident?${params.toString()}`);
      } else {
        alert('障害ログの組織IDが取得できませんでした');
      }
    } catch (error) {
      console.error('障害ログの取得エラー:', error);
      alert('障害ログの取得に失敗しました');
    }
  };

  return (
    <div
      key={`${result.type}-${result.id}-${index}`}
      onClick={() => onSelect(result)}
      style={{
        backgroundColor: '#FFFFFF',
        borderRadius: '8px',
        padding: '16px',
        border: isSelected ? '2px solid #3B82F6' : '1px solid #E5E7EB',
        cursor: 'pointer',
        transition: 'all 0.2s',
      }}
      onMouseEnter={(e) => {
        if (!isSelected) {
          e.currentTarget.style.borderColor = '#9CA3AF';
          e.currentTarget.style.boxShadow = '0 2px 4px rgba(0,0,0,0.05)';
        }
      }}
      onMouseLeave={(e) => {
        if (!isSelected) {
          e.currentTarget.style.borderColor = '#E5E7EB';
          e.currentTarget.style.boxShadow = 'none';
        }
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div style={{ flex: 1 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
            <span style={{
              padding: '4px 8px',
              borderRadius: '4px',
              fontSize: '12px',
              fontWeight: 500,
              backgroundColor: result.type === 'entity'
                ? '#DBEAFE'
                : result.type === 'relation'
                  ? '#E9D5FF'
                  : '#D1FAE5',
              color: result.type === 'entity'
                ? '#1E40AF'
                : result.type === 'relation'
                  ? '#6B21A8'
                  : '#065F46',
            }}>
              {result.type === 'entity'
                ? 'エンティティ'
                : result.type === 'relation'
                  ? 'リレーション'
                  : result.type === 'incidentSummary'
                    ? ((result.incidentSummary?.sectionType || '').toLowerCase().replace(/_/g, '-') === 'incident-summary'
                      ? '障害サマリ'
                      : (result.incidentSummary?.sectionType || '').toLowerCase().replace(/_/g, '-') === 'response-summary'
                        ? '対応サマリ'
                        : (result.incidentSummary?.sectionType || '').toLowerCase().replace(/_/g, '-') === 'recovery-procedure'
                          ? '復旧手順'
                          : '障害サマリ')
                    : 'トピック'}
            </span>
            <span style={{ fontSize: '12px', color: '#6B7280' }}>
              スコア: {typeof result.score === 'number' && !isNaN(result.score) 
                ? (result.score * 100).toFixed(1) + '%'
                : '計算中...'}
            </span>
          </div>
          {result.entity && (
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                <h3 style={{ fontSize: '16px', fontWeight: 600, color: '#1F2937', margin: 0 }}>
                  {result.entity.name}
                </h3>
                <button
                  onClick={handleShowInGraph}
                  style={{
                    padding: '4px 8px',
                    backgroundColor: '#3B82F6',
                    color: '#FFFFFF',
                    border: 'none',
                    borderRadius: '4px',
                    fontSize: '12px',
                    cursor: 'pointer',
                  }}
                  title="ナレッジグラフで表示"
                >
                  グラフで表示
                </button>
              </div>
              <p style={{ fontSize: '14px', color: '#6B7280', margin: 0 }}>
                {entityTypeLabels[result.entity.type] || result.entity.type}
              </p>
            </div>
          )}
          {result.relation && (
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                <h3 style={{ fontSize: '16px', fontWeight: 600, color: '#1F2937', margin: 0 }}>
                  {relationTypeLabels[result.relation.relationType] || result.relation.relationType}
                </h3>
                <button
                  onClick={handleShowInGraph}
                  style={{
                    padding: '4px 8px',
                    backgroundColor: '#3B82F6',
                    color: '#FFFFFF',
                    border: 'none',
                    borderRadius: '4px',
                    fontSize: '12px',
                    cursor: 'pointer',
                  }}
                  title="ナレッジグラフで表示"
                >
                  グラフで表示
                </button>
              </div>
              {result.relation.description && (
                <p style={{ fontSize: '14px', color: '#6B7280', margin: 0 }}>
                  {result.relation.description}
                </p>
              )}
            </div>
          )}
          {result.type === 'incidentSummary' && result.incidentSummary && (
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px', flexWrap: 'wrap' }}>
                <h3 style={{ fontSize: '16px', fontWeight: 600, color: '#1F2937', margin: 0 }}>
                  {(result.incidentSummary.sectionType || '').toLowerCase().replace(/_/g, '-') === 'incident-summary'
                    ? '障害サマリ'
                    : (result.incidentSummary.sectionType || '').toLowerCase().replace(/_/g, '-') === 'response-summary'
                      ? '対応サマリ'
                      : (result.incidentSummary.sectionType || '').toLowerCase().replace(/_/g, '-') === 'recovery-procedure'
                        ? '復旧手順'
                        : '障害サマリ'}
                </h3>
                <button
                  onClick={handleShowInIncident}
                  style={{
                    padding: '4px 8px',
                    backgroundColor: 'transparent',
                    color: '#10B981',
                    border: '1px solid #10B981',
                    borderRadius: '6px',
                    fontSize: '12px',
                    cursor: 'pointer',
                    fontWeight: 500,
                    transition: 'all 0.2s ease',
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.backgroundColor = '#10B981';
                    e.currentTarget.style.color = '#FFFFFF';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.backgroundColor = 'transparent';
                    e.currentTarget.style.color = '#10B981';
                  }}
                  title="障害ログで表示"
                >
                  障害ログで表示
                </button>
              </div>
              <div style={{ border: '1px solid #E5E7EB', borderRadius: '8px', overflow: 'hidden' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
                  <tbody>
                    <tr>
                      <td style={{ width: '120px', backgroundColor: '#F9FAFB', padding: '8px 10px', color: '#6B7280', borderBottom: '1px solid #E5E7EB' }}>
                        サービス要求番号
                      </td>
                      <td style={{ padding: '8px 10px', color: '#1F2937', borderBottom: '1px solid #E5E7EB' }}>
                        {result.incidentSummary.serviceRequestNumber || '—'}
                      </td>
                    </tr>
                    <tr>
                      <td style={{ width: '120px', backgroundColor: '#F9FAFB', padding: '8px 10px', color: '#6B7280', borderBottom: '1px solid #E5E7EB' }}>
                        タイトル
                      </td>
                      <td style={{ padding: '8px 10px', color: '#1F2937', borderBottom: '1px solid #E5E7EB' }}>
                        {result.incidentSummary.incidentTitle || '—'}
                      </td>
                    </tr>
                    <tr>
                      <td style={{ width: '120px', backgroundColor: '#F9FAFB', padding: '8px 10px', color: '#6B7280', borderBottom: '1px solid #E5E7EB' }}>
                        担当者
                      </td>
                      <td style={{ padding: '8px 10px', color: '#1F2937', borderBottom: '1px solid #E5E7EB' }}>
                        {result.incidentSummary.responsiblePerson || '—'}
                      </td>
                    </tr>
                    <tr>
                      <td style={{ width: '120px', backgroundColor: '#F9FAFB', padding: '8px 10px', color: '#6B7280', borderBottom: '1px solid #E5E7EB' }}>
                        完了日
                      </td>
                      <td style={{ padding: '8px 10px', color: '#1F2937', borderBottom: '1px solid #E5E7EB' }}>
                        {result.incidentSummary.completedAt
                          ? new Date(result.incidentSummary.completedAt).toLocaleDateString('ja-JP')
                          : '—'}
                      </td>
                    </tr>
                    <tr>
                      <td style={{ width: '120px', backgroundColor: '#F9FAFB', padding: '8px 10px', color: '#6B7280', borderBottom: '1px solid #E5E7EB' }}>
                        サマリ
                      </td>
                      <td style={{ padding: '8px 10px', color: '#1F2937', borderBottom: '1px solid #E5E7EB' }}>
                        {result.incidentSummary.summary || result.incidentSummary.summaryText || ''}
                      </td>
                    </tr>
                    <tr>
                      <td style={{ width: '120px', backgroundColor: '#F9FAFB', padding: '8px 10px', color: '#6B7280', borderBottom: '1px solid #E5E7EB' }}>
                        キーワード
                      </td>
                      <td style={{ padding: '8px 10px', color: '#1F2937', borderBottom: '1px solid #E5E7EB' }}>
                        {result.incidentSummary.keywords && result.incidentSummary.keywords.length > 0
                          ? result.incidentSummary.keywords.join(', ')
                          : '—'}
                      </td>
                    </tr>
                    <tr>
                      <td style={{ width: '120px', backgroundColor: '#F9FAFB', padding: '8px 10px', color: '#6B7280', borderBottom: '1px solid #E5E7EB' }}>
                        セマンティック
                      </td>
                      <td style={{ padding: '8px 10px', color: '#1F2937', borderBottom: '1px solid #E5E7EB' }}>
                        {result.incidentSummary.semanticCategory || '—'}
                      </td>
                    </tr>
                    <tr>
                      <td style={{ width: '120px', backgroundColor: '#F9FAFB', padding: '8px 10px', color: '#6B7280' }}>
                        重要度
                      </td>
                      <td style={{ padding: '8px 10px', color: '#1F2937' }}>
                        {result.incidentSummary.importance || '—'}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {result.type === 'topic' && (
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px', flexWrap: 'wrap' }}>
                <h3 style={{ fontSize: '16px', fontWeight: 600, color: '#1F2937', margin: 0 }}>
                  {result.topic?.title || 'トピック'}
                </h3>
                {result.meetingNoteId && (
                  <button
                    onClick={handleShowInMeeting}
                    style={{
                      padding: '4px 8px',
                      backgroundColor: 'transparent',
                      color: '#3B82F6',
                      border: '1px solid #3B82F6',
                      borderRadius: '6px',
                      fontSize: '12px',
                      cursor: 'pointer',
                      fontWeight: 500,
                      transition: 'all 0.2s ease',
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.backgroundColor = '#3B82F6';
                      e.currentTarget.style.color = '#FFFFFF';
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.backgroundColor = 'transparent';
                      e.currentTarget.style.color = '#3B82F6';
                    }}
                    title={result.meetingNoteId.startsWith('graphviz_') ? 'Graphvizページで表示' : '議事録ページで表示'}
                  >
                    {result.meetingNoteId.startsWith('graphviz_') ? 'Graphvizで表示' : '議事録で表示'}
                  </button>
                )}
                {result.topic?.regulationId && (
                  <button
                    onClick={handleShowInRegulation}
                    style={{
                      padding: '4px 8px',
                      backgroundColor: 'transparent',
                      color: '#10B981',
                      border: '1px solid #10B981',
                      borderRadius: '6px',
                      fontSize: '12px',
                      cursor: 'pointer',
                      fontWeight: 500,
                      transition: 'all 0.2s ease',
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.backgroundColor = '#10B981';
                      e.currentTarget.style.color = '#FFFFFF';
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.backgroundColor = 'transparent';
                      e.currentTarget.style.color = '#10B981';
                    }}
                    title="制度ページで表示"
                  >
                    制度で表示
                  </button>
                )}
                {(result.topic?.incidentLogId || result.incidentLogId) && (
                  <button
                    onClick={handleShowInIncident}
                    style={{
                      padding: '4px 8px',
                      backgroundColor: 'transparent',
                      color: '#F59E0B',
                      border: '1px solid #F59E0B',
                      borderRadius: '6px',
                      fontSize: '12px',
                      cursor: 'pointer',
                      fontWeight: 500,
                      transition: 'all 0.2s ease',
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.backgroundColor = '#F59E0B';
                      e.currentTarget.style.color = '#FFFFFF';
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.backgroundColor = 'transparent';
                      e.currentTarget.style.color = '#F59E0B';
                    }}
                    title="障害ログページで表示"
                  >
                    障害ログで表示
                  </button>
                )}
              </div>
              {result.topic?.contentSummary && (
                <p style={{ fontSize: '14px', color: '#6B7280', margin: '4px 0 0 0', lineHeight: '1.5' }}>
                  {result.topic.contentSummary}
                </p>
              )}
              {result.topic?.semanticCategory && (
                <p style={{ fontSize: '12px', color: '#9CA3AF', margin: '4px 0 0 0' }}>
                  カテゴリ: {result.topic.semanticCategory}
                </p>
              )}
              {result.topic?.files && result.topic.files.length > 0 && (
                <div style={{ marginTop: '8px' }}>
                  <p style={{ fontSize: '12px', color: '#9CA3AF', margin: '4px 0 0 0', fontWeight: 500 }}>
                    📎 関連ファイル ({result.topic.files.length}件):
                  </p>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', marginTop: '4px' }}>
                    {result.topic.files.map((file, idx) => {
                      const handleFileClick = async (e: React.MouseEvent) => {
                        e.stopPropagation();
                        try {
                          // URLの場合はそのまま開く
                          if (file.filePath.startsWith('http://') || file.filePath.startsWith('https://')) {
                            window.open(file.filePath, '_blank', 'noopener,noreferrer');
                            return;
                          }
                          
                          // ローカルファイルの場合はTauriコマンドを使用
                          const isTauri = typeof window !== 'undefined' && '__TAURI__' in window;
                          if (isTauri) {
                            // file://プロトコルを除去
                            const cleanPath = file.filePath.replace(/^file:\/\//, '');
                            const result = await callTauriCommand('open_file', { filePath: cleanPath });
                            if (!result || !result.success) {
                              alert(`ファイルを開くことができませんでした: ${result?.error || '不明なエラー'}`);
                            }
                          } else {
                            // ブラウザ環境の場合はfile://リンクを試す
                            const url = file.filePath.startsWith('file://') ? file.filePath : `file://${file.filePath}`;
                            window.open(url, '_blank', 'noopener,noreferrer');
                          }
                        } catch (error: any) {
                          console.error('ファイルを開くエラー:', error);
                          alert(`ファイルを開くことができませんでした: ${error?.message || '不明なエラー'}`);
                        }
                      };
                      
                      return (
                        <button
                          key={idx}
                          onClick={handleFileClick}
                          style={{
                            fontSize: '11px',
                            color: '#3B82F6',
                            textDecoration: 'underline',
                            cursor: 'pointer',
                            background: 'none',
                            border: 'none',
                            padding: 0,
                            font: 'inherit',
                          }}
                        >
                          {file.fileName}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
          
          {/* フィードバックボタン */}
          <div
            style={{
              display: 'flex',
              gap: '8px',
              marginTop: '12px',
              paddingTop: '12px',
              borderTop: '1px solid #E5E7EB',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={() => onFeedback(result.id, result.type as 'entity' | 'relation' | 'topic' | 'incidentSummary', true)}
              style={{
                background: feedbackRating === true 
                  ? '#D1FAE5' 
                  : '#F3F4F6',
                border: `1px solid ${feedbackRating === true 
                  ? '#10B981' 
                  : '#D1D5DB'}`,
                borderRadius: '6px',
                padding: '6px 12px',
                cursor: 'pointer',
                color: feedbackRating === true 
                  ? '#065F46' 
                  : '#6B7280',
                fontSize: '12px',
                transition: 'all 0.2s ease',
              }}
              onMouseEnter={(e) => {
                if (feedbackRating !== true) {
                  e.currentTarget.style.background = '#E5F7F0';
                  e.currentTarget.style.borderColor = '#10B981';
                }
              }}
              onMouseLeave={(e) => {
                if (feedbackRating !== true) {
                  e.currentTarget.style.background = '#F3F4F6';
                  e.currentTarget.style.borderColor = '#D1D5DB';
                }
              }}
              title="関連性が高い"
            >
              ✓ 関連
            </button>
            <button
              onClick={() => onFeedback(result.id, result.type as 'entity' | 'relation' | 'topic' | 'incidentSummary', false)}
              style={{
                background: feedbackRating === false 
                  ? '#FEE2E2' 
                  : '#F3F4F6',
                border: `1px solid ${feedbackRating === false 
                  ? '#EF4444' 
                  : '#D1D5DB'}`,
                borderRadius: '6px',
                padding: '6px 12px',
                cursor: 'pointer',
                color: feedbackRating === false 
                  ? '#991B1B' 
                  : '#6B7280',
                fontSize: '12px',
                transition: 'all 0.2s ease',
              }}
              onMouseEnter={(e) => {
                if (feedbackRating !== false) {
                  e.currentTarget.style.background = '#FEE2E2';
                  e.currentTarget.style.borderColor = '#EF4444';
                }
              }}
              onMouseLeave={(e) => {
                if (feedbackRating !== false) {
                  e.currentTarget.style.background = '#F3F4F6';
                  e.currentTarget.style.borderColor = '#D1D5DB';
                }
              }}
              title="関連性が低い"
            >
              ✗ 無関係
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

