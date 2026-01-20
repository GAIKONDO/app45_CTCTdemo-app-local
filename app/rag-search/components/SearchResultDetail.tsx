'use client';

import { useRouter } from 'next/navigation';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import type { KnowledgeGraphSearchResult } from '@/lib/knowledgeGraphRAG';
import { entityTypeLabels, relationTypeLabels } from '../constants/labels';
import { callTauriCommand } from '@/lib/localFirebase';
import { getMeetingNoteById, getIncidentLogById } from '@/lib/orgApi';
import { markdownComponents } from '@/app/organization/detail/incident/utils';

interface SearchResultDetailProps {
  result: KnowledgeGraphSearchResult;
  onClose: () => void;
}

export default function SearchResultDetail({ result, onClose }: SearchResultDetailProps) {
  const router = useRouter();
  const handleClose = (event?: React.MouseEvent) => {
    if (event) {
      event.preventDefault();
      event.stopPropagation();
    }
    onClose();
  };

  const normalizeSectionType = (value?: string) => (value || '').toLowerCase().replace(/_/g, '-');
  const getSummaryTabId = (sectionType?: string) => {
    const normalized = normalizeSectionType(sectionType);
    if (normalized === 'incident-summary') return 'q1-summary';
    if (normalized === 'response-summary') return 'q2-summary';
    if (normalized === 'recovery-procedure') return 'q1-q3-summary';
    return '';
  };

  const handleShowInMeeting = async () => {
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

  const handleShowInRegulation = async () => {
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

  const handleShowInIncident = async () => {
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
    <div style={{
      backgroundColor: '#FFFFFF',
      borderRadius: '12px',
      padding: '24px',
      boxShadow: '0 1px 3px rgba(0,0,0,0.1)',
    }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
        <h2 style={{ fontSize: '20px', fontWeight: 600, color: '#1F2937' }}>
          詳細情報
        </h2>
        <button
          type="button"
          onMouseDown={handleClose}
          onClick={handleClose}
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
          閉じる
        </button>
      </div>

      {result.entity && (
        <div>
          <h3 style={{ fontSize: '18px', fontWeight: 600, color: '#1F2937', marginBottom: '12px' }}>
            {result.entity.name}
          </h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div>
              <span style={{ fontSize: '14px', fontWeight: 500, color: '#6B7280' }}>タイプ: </span>
              <span style={{ fontSize: '14px', color: '#1F2937' }}>
                {entityTypeLabels[result.entity.type] || result.entity.type}
              </span>
            </div>
            {result.entity.aliases && result.entity.aliases.length > 0 && (
              <div>
                <span style={{ fontSize: '14px', fontWeight: 500, color: '#6B7280' }}>別名: </span>
                <span style={{ fontSize: '14px', color: '#1F2937' }}>
                  {result.entity.aliases.join(', ')}
                </span>
              </div>
            )}
            {result.entity.metadata && Object.keys(result.entity.metadata).length > 0 && (
              <div>
                <span style={{ fontSize: '14px', fontWeight: 500, color: '#6B7280' }}>メタデータ: </span>
                <pre style={{ fontSize: '12px', color: '#1F2937', margin: '8px 0', padding: '8px', backgroundColor: '#F9FAFB', borderRadius: '4px', overflow: 'auto' }}>
                  {JSON.stringify(result.entity.metadata, null, 2)}
                </pre>
              </div>
            )}
          </div>
        </div>
      )}

      {result.relation && (
        <div>
          <h3 style={{ fontSize: '18px', fontWeight: 600, color: '#1F2937', marginBottom: '12px' }}>
            {relationTypeLabels[result.relation.relationType] || result.relation.relationType}
          </h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {result.relation.description && (
              <div>
                <span style={{ fontSize: '14px', fontWeight: 500, color: '#6B7280' }}>説明: </span>
                <span style={{ fontSize: '14px', color: '#1F2937' }}>
                  {result.relation.description}
                </span>
              </div>
            )}
            {result.relation.confidence !== undefined && (
              <div>
                <span style={{ fontSize: '14px', fontWeight: 500, color: '#6B7280' }}>信頼度: </span>
                <span style={{ fontSize: '14px', color: '#1F2937' }}>
                  {(result.relation.confidence * 100).toFixed(1)}%
                </span>
              </div>
            )}
            {result.relation.metadata && Object.keys(result.relation.metadata).length > 0 && (
              <div>
                <span style={{ fontSize: '14px', fontWeight: 500, color: '#6B7280' }}>メタデータ: </span>
                <pre style={{ fontSize: '12px', color: '#1F2937', margin: '8px 0', padding: '8px', backgroundColor: '#F9FAFB', borderRadius: '4px', overflow: 'auto' }}>
                  {JSON.stringify(result.relation.metadata, null, 2)}
                </pre>
              </div>
            )}
          </div>
        </div>
      )}

      {result.type === 'incidentSummary' && result.incidentSummary && (
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', flexWrap: 'wrap', gap: '8px' }}>
            <h3 style={{ fontSize: '18px', fontWeight: 600, color: '#1F2937', margin: 0 }}>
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
                padding: '8px 16px',
                backgroundColor: 'transparent',
                color: '#10B981',
                border: '1px solid #10B981',
                borderRadius: '8px',
                fontSize: '13px',
                cursor: 'pointer',
                fontWeight: 500,
                transition: 'all 0.2s ease',
                boxShadow: 'none',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.backgroundColor = '#10B981';
                e.currentTarget.style.color = '#FFFFFF';
                e.currentTarget.style.boxShadow = '0 2px 4px rgba(16, 185, 129, 0.2)';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.backgroundColor = 'transparent';
                e.currentTarget.style.color = '#10B981';
                e.currentTarget.style.boxShadow = 'none';
              }}
              title="障害ログで表示"
            >
              障害ログで表示
            </button>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {(result.incidentSummary.summaryText || result.incidentSummary.summary) && (
              <div>
                <span style={{ fontSize: '14px', fontWeight: 500, color: '#6B7280' }}>サマリ: </span>
                <div className="markdown-content" style={{ fontSize: '14px', lineHeight: 1.7, color: '#111827', marginTop: '6px' }}>
                  <ReactMarkdown remarkPlugins={[remarkGfm]} components={markdownComponents}>
                    {result.incidentSummary.summaryText || result.incidentSummary.summary || ''}
                  </ReactMarkdown>
                </div>
              </div>
            )}
            {(result.incidentSummary.serviceRequestNumber || result.incidentSummary.incidentTitle) && (
              <div>
                {result.incidentSummary.serviceRequestNumber && (
                  <div>
                    <span style={{ fontSize: '14px', fontWeight: 500, color: '#6B7280' }}>サービス要求番号: </span>
                    <span style={{ fontSize: '14px', color: '#1F2937' }}>
                      {result.incidentSummary.serviceRequestNumber}
                    </span>
                  </div>
                )}
                {result.incidentSummary.incidentTitle && (
                  <div style={{ marginTop: '6px' }}>
                    <span style={{ fontSize: '14px', fontWeight: 500, color: '#6B7280' }}>タイトル: </span>
                    <span style={{ fontSize: '14px', color: '#1F2937' }}>
                      {result.incidentSummary.incidentTitle}
                    </span>
                  </div>
                )}
              </div>
            )}
            {result.incidentSummary.keywords && result.incidentSummary.keywords.length > 0 && (
              <div>
                <span style={{ fontSize: '14px', fontWeight: 500, color: '#6B7280' }}>キーワード: </span>
                <span style={{ fontSize: '14px', color: '#1F2937' }}>
                  {result.incidentSummary.keywords.join(', ')}
                </span>
              </div>
            )}
            {result.incidentSummary.semanticCategory && (
              <div>
                <span style={{ fontSize: '14px', fontWeight: 500, color: '#6B7280' }}>セマンティック: </span>
                <span style={{ fontSize: '14px', color: '#1F2937' }}>
                  {result.incidentSummary.semanticCategory}
                </span>
              </div>
            )}
            {result.incidentSummary.importance && (
              <div>
                <span style={{ fontSize: '14px', fontWeight: 500, color: '#6B7280' }}>重要度: </span>
                <span style={{ fontSize: '14px', color: '#1F2937' }}>
                  {result.incidentSummary.importance}
                </span>
              </div>
            )}
          </div>
        </div>
      )}

      {result.type === 'topic' && (
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', flexWrap: 'wrap', gap: '8px' }}>
            <h3 style={{ fontSize: '18px', fontWeight: 600, color: '#1F2937', margin: 0 }}>
              {result.topic?.title || 'トピック'}
            </h3>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              {result.meetingNoteId && (
                <button
                  onClick={handleShowInMeeting}
                  style={{
                    padding: '8px 16px',
                    backgroundColor: 'transparent',
                    color: '#3B82F6',
                    border: '1px solid #3B82F6',
                    borderRadius: '8px',
                    fontSize: '13px',
                    cursor: 'pointer',
                    fontWeight: 500,
                    transition: 'all 0.2s ease',
                    boxShadow: 'none',
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.backgroundColor = '#3B82F6';
                    e.currentTarget.style.color = '#FFFFFF';
                    e.currentTarget.style.boxShadow = '0 2px 4px rgba(59, 130, 246, 0.2)';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.backgroundColor = 'transparent';
                    e.currentTarget.style.color = '#3B82F6';
                    e.currentTarget.style.boxShadow = 'none';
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
                    padding: '8px 16px',
                    backgroundColor: 'transparent',
                    color: '#10B981',
                    border: '1px solid #10B981',
                    borderRadius: '8px',
                    fontSize: '13px',
                    cursor: 'pointer',
                    fontWeight: 500,
                    transition: 'all 0.2s ease',
                    boxShadow: 'none',
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.backgroundColor = '#10B981';
                    e.currentTarget.style.color = '#FFFFFF';
                    e.currentTarget.style.boxShadow = '0 2px 4px rgba(16, 185, 129, 0.2)';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.backgroundColor = 'transparent';
                    e.currentTarget.style.color = '#10B981';
                    e.currentTarget.style.boxShadow = 'none';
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
                    padding: '6px 12px',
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
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {result.topic?.contentSummary && (
              <div>
                <div style={{ fontSize: '14px', fontWeight: 500, color: '#6B7280', marginBottom: '4px' }}>
                  内容
                </div>
                <p style={{ 
                  fontSize: '14px', 
                  color: '#1F2937', 
                  lineHeight: '1.6',
                  padding: '12px',
                  backgroundColor: '#F9FAFB',
                  borderRadius: '6px',
                  whiteSpace: 'pre-wrap',
                  wordBreak: 'break-word',
                }}>
                  {result.topic.contentSummary}
                </p>
              </div>
            )}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {result.topic?.semanticCategory && (
                <div>
                  <span style={{ fontSize: '14px', fontWeight: 500, color: '#6B7280' }}>セマンティックカテゴリ: </span>
                  <span style={{ fontSize: '14px', color: '#1F2937' }}>{result.topic.semanticCategory}</span>
                </div>
              )}
              {result.topic?.keywords && result.topic.keywords.length > 0 && (
                <div>
                  <span style={{ fontSize: '14px', fontWeight: 500, color: '#6B7280' }}>キーワード: </span>
                  <span style={{ fontSize: '14px', color: '#1F2937' }}>
                    {result.topic.keywords.join(', ')}
                  </span>
                </div>
              )}
              <div>
                <span style={{ fontSize: '14px', fontWeight: 500, color: '#6B7280' }}>トピックID: </span>
                <span style={{ fontSize: '14px', color: '#1F2937' }}>{result.topicId}</span>
              </div>
              {result.meetingNoteId && (
                <div>
                  <span style={{ fontSize: '14px', fontWeight: 500, color: '#6B7280' }}>議事録ID: </span>
                  <span style={{ fontSize: '14px', color: '#1F2937' }}>{result.meetingNoteId}</span>
                </div>
              )}
              {result.topic?.organizationId && (
                <div>
                  <span style={{ fontSize: '14px', fontWeight: 500, color: '#6B7280' }}>組織ID: </span>
                  <span style={{ fontSize: '14px', color: '#1F2937' }}>{result.topic.organizationId}</span>
                </div>
              )}
              {result.topic?.files && result.topic.files.length > 0 && (
                <div>
                  <div style={{ fontSize: '14px', fontWeight: 500, color: '#6B7280', marginBottom: '8px' }}>
                    📎 関連ファイル ({result.topic.files.length}件)
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {result.topic.files.map((file, idx) => {
                      const handleFileClick = async () => {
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
                        <div key={idx} style={{
                          padding: '8px',
                          backgroundColor: '#F9FAFB',
                          borderRadius: '6px',
                          border: '1px solid #E5E7EB',
                        }}>
                          <button
                            onClick={handleFileClick}
                            style={{
                              fontSize: '14px',
                              color: '#3B82F6',
                              textDecoration: 'underline',
                              cursor: 'pointer',
                              fontWeight: 500,
                              background: 'none',
                              border: 'none',
                              padding: 0,
                              font: 'inherit',
                              textAlign: 'left',
                            }}
                          >
                            {file.fileName}
                          </button>
                          {file.description && (
                            <p style={{ fontSize: '12px', color: '#6B7280', margin: '4px 0 0 0' }}>
                              {file.description}
                            </p>
                          )}
                          {file.mimeType && (
                            <p style={{ fontSize: '11px', color: '#9CA3AF', margin: '2px 0 0 0' }}>
                              タイプ: {file.mimeType}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

