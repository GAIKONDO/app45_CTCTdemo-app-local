'use client';

import { useState } from 'react';
import type { KnowledgeGraphSearchResult } from '@/lib/knowledgeGraphRAG';
import SearchResultItem from './SearchResultItem';
import SearchResultDetail from './SearchResultDetail';

interface SearchResultsListProps {
  results: KnowledgeGraphSearchResult[];
  selectedResult: KnowledgeGraphSearchResult | null;
  onSelectResult: (result: KnowledgeGraphSearchResult) => void;
  onClearSelection: () => void;
  onFeedback: (resultId: string, resultType: 'entity' | 'relation' | 'topic' | 'incidentSummary', relevant: boolean) => void;
  feedbackRatings: Record<string, boolean>;
  entityTypeLabels: Record<string, string>;
  relationTypeLabels: Record<string, string>;
}

export default function SearchResultsList({
  results,
  selectedResult,
  onSelectResult,
  onClearSelection,
  onFeedback,
  feedbackRatings,
  entityTypeLabels,
  relationTypeLabels,
}: SearchResultsListProps) {
  const [expandedGroups, setExpandedGroups] = useState<{ entities: boolean; relations: boolean; incident: boolean; response: boolean; recovery: boolean }>({
    entities: false,
    relations: false,
    incident: false,
    response: false,
    recovery: false,
  });

  // 結果をタイプ別にグループ化
  const entities = results.filter(r => r.type === 'entity');
  const relations = results.filter(r => r.type === 'relation');
  const topics = results.filter(r => r.type === 'topic');
  const normalizeSectionType = (value?: string) => (value || '').toLowerCase().replace(/_/g, '-');
  const incidentSummaries = results.filter(
    r => r.type === 'incidentSummary' && normalizeSectionType(r.incidentSummary?.sectionType) === 'incident-summary'
  );
  const responseSummaries = results.filter(
    r => r.type === 'incidentSummary' && normalizeSectionType(r.incidentSummary?.sectionType) === 'response-summary'
  );
  const recoverySummaries = results.filter(
    r => r.type === 'incidentSummary' && normalizeSectionType(r.incidentSummary?.sectionType) === 'recovery-procedure'
  );

  const toggleGroup = (groupType: 'entities' | 'relations' | 'incident' | 'response' | 'recovery') => {
    setExpandedGroups(prev => ({
      ...prev,
      [groupType]: !prev[groupType],
    }));
  };

  const renderResultItem = (result: KnowledgeGraphSearchResult, index: number) => {
    const isSelected = selectedResult?.id === result.id && selectedResult?.type === result.type;
    return (
      <div key={`${result.type}-${result.id}-${index}`} style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
        <SearchResultItem
          result={result}
          index={index}
          isSelected={isSelected}
          onSelect={(item) => {
            if (isSelected) {
              onClearSelection();
              return;
            }
            onSelectResult(item);
          }}
          onFeedback={onFeedback}
          feedbackRating={feedbackRatings[result.id]}
          entityTypeLabels={entityTypeLabels}
          relationTypeLabels={relationTypeLabels}
          searchResults={results}
        />
        {isSelected && (
          <div style={{ marginLeft: '12px' }} onClick={(event) => event.stopPropagation()}>
            <SearchResultDetail result={result} onClose={onClearSelection} />
          </div>
        )}
      </div>
    );
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      {/* エンティティグループ */}
      {entities.length > 0 && (
        <div style={{
          backgroundColor: '#FFFFFF',
          borderRadius: '8px',
          border: '1px solid #E5E7EB',
          overflow: 'hidden',
        }}>
          <div
            onClick={() => toggleGroup('entities')}
            style={{
              padding: '16px',
              cursor: 'pointer',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              backgroundColor: expandedGroups.entities ? '#F3F4F6' : '#FFFFFF',
              transition: 'background-color 0.2s',
            }}
            onMouseEnter={(e) => {
              if (!expandedGroups.entities) {
                e.currentTarget.style.backgroundColor = '#F9FAFB';
              }
            }}
            onMouseLeave={(e) => {
              if (!expandedGroups.entities) {
                e.currentTarget.style.backgroundColor = '#FFFFFF';
              }
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <span style={{
                padding: '4px 8px',
                borderRadius: '4px',
                fontSize: '12px',
                fontWeight: 500,
                backgroundColor: '#DBEAFE',
                color: '#1E40AF',
              }}>
                エンティティ
              </span>
              <span style={{ fontSize: '14px', fontWeight: 600, color: '#1F2937' }}>
                {entities.length}件
              </span>
            </div>
            <span style={{ fontSize: '18px', color: '#6B7280' }}>
              {expandedGroups.entities ? '▼' : '▶'}
            </span>
          </div>
          {expandedGroups.entities && (
            <div style={{ borderTop: '1px solid #E5E7EB', padding: '12px' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {entities.map((result, index) => renderResultItem(result, index))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* リレーショングループ */}
      {relations.length > 0 && (
        <div style={{
          backgroundColor: '#FFFFFF',
          borderRadius: '8px',
          border: '1px solid #E5E7EB',
          overflow: 'hidden',
        }}>
          <div
            onClick={() => toggleGroup('relations')}
            style={{
              padding: '16px',
              cursor: 'pointer',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              backgroundColor: expandedGroups.relations ? '#F3F4F6' : '#FFFFFF',
              transition: 'background-color 0.2s',
            }}
            onMouseEnter={(e) => {
              if (!expandedGroups.relations) {
                e.currentTarget.style.backgroundColor = '#F9FAFB';
              }
            }}
            onMouseLeave={(e) => {
              if (!expandedGroups.relations) {
                e.currentTarget.style.backgroundColor = '#FFFFFF';
              }
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <span style={{
                padding: '4px 8px',
                borderRadius: '4px',
                fontSize: '12px',
                fontWeight: 500,
                backgroundColor: '#E9D5FF',
                color: '#6B21A8',
              }}>
                リレーション
              </span>
              <span style={{ fontSize: '14px', fontWeight: 600, color: '#1F2937' }}>
                {relations.length}件
              </span>
            </div>
            <span style={{ fontSize: '18px', color: '#6B7280' }}>
              {expandedGroups.relations ? '▼' : '▶'}
            </span>
          </div>
          {expandedGroups.relations && (
            <div style={{ borderTop: '1px solid #E5E7EB', padding: '12px' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {relations.map((result, index) => renderResultItem(result, index))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* 障害サマリグループ */}
      {incidentSummaries.length > 0 && (
        <div style={{
          backgroundColor: '#FFFFFF',
          borderRadius: '8px',
          border: '1px solid #E5E7EB',
          overflow: 'hidden',
        }}>
          <div
            onClick={() => toggleGroup('incident')}
            style={{
              padding: '16px',
              cursor: 'pointer',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              backgroundColor: expandedGroups.incident ? '#F3F4F6' : '#FFFFFF',
              transition: 'background-color 0.2s',
            }}
            onMouseEnter={(e) => {
              if (!expandedGroups.incident) {
                e.currentTarget.style.backgroundColor = '#F9FAFB';
              }
            }}
            onMouseLeave={(e) => {
              if (!expandedGroups.incident) {
                e.currentTarget.style.backgroundColor = '#FFFFFF';
              }
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <span style={{
                padding: '4px 8px',
                borderRadius: '4px',
                fontSize: '12px',
                fontWeight: 500,
                backgroundColor: '#D1FAE5',
                color: '#065F46',
              }}>
                障害サマリ
              </span>
              <span style={{ fontSize: '14px', fontWeight: 600, color: '#1F2937' }}>
                {incidentSummaries.length}件
              </span>
            </div>
            <span style={{ fontSize: '18px', color: '#6B7280' }}>
              {expandedGroups.incident ? '▼' : '▶'}
            </span>
          </div>
          {expandedGroups.incident && (
            <div style={{ borderTop: '1px solid #E5E7EB', padding: '12px' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {incidentSummaries.map((result, index) => renderResultItem(result, index))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* 対応サマリグループ */}
      {responseSummaries.length > 0 && (
        <div style={{
          backgroundColor: '#FFFFFF',
          borderRadius: '8px',
          border: '1px solid #E5E7EB',
          overflow: 'hidden',
        }}>
          <div
            onClick={() => toggleGroup('response')}
            style={{
              padding: '16px',
              cursor: 'pointer',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              backgroundColor: expandedGroups.response ? '#F3F4F6' : '#FFFFFF',
              transition: 'background-color 0.2s',
            }}
            onMouseEnter={(e) => {
              if (!expandedGroups.response) {
                e.currentTarget.style.backgroundColor = '#F9FAFB';
              }
            }}
            onMouseLeave={(e) => {
              if (!expandedGroups.response) {
                e.currentTarget.style.backgroundColor = '#FFFFFF';
              }
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <span style={{
                padding: '4px 8px',
                borderRadius: '4px',
                fontSize: '12px',
                fontWeight: 500,
                backgroundColor: '#D1FAE5',
                color: '#065F46',
              }}>
                対応サマリ
              </span>
              <span style={{ fontSize: '14px', fontWeight: 600, color: '#1F2937' }}>
                {responseSummaries.length}件
              </span>
            </div>
            <span style={{ fontSize: '18px', color: '#6B7280' }}>
              {expandedGroups.response ? '▼' : '▶'}
            </span>
          </div>
          {expandedGroups.response && (
            <div style={{ borderTop: '1px solid #E5E7EB', padding: '12px' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {responseSummaries.map((result, index) => renderResultItem(result, index))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* 復旧手順グループ */}
      {recoverySummaries.length > 0 && (
        <div style={{
          backgroundColor: '#FFFFFF',
          borderRadius: '8px',
          border: '1px solid #E5E7EB',
          overflow: 'hidden',
        }}>
          <div
            onClick={() => toggleGroup('recovery')}
            style={{
              padding: '16px',
              cursor: 'pointer',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              backgroundColor: expandedGroups.recovery ? '#F3F4F6' : '#FFFFFF',
              transition: 'background-color 0.2s',
            }}
            onMouseEnter={(e) => {
              if (!expandedGroups.recovery) {
                e.currentTarget.style.backgroundColor = '#F9FAFB';
              }
            }}
            onMouseLeave={(e) => {
              if (!expandedGroups.recovery) {
                e.currentTarget.style.backgroundColor = '#FFFFFF';
              }
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <span style={{
                padding: '4px 8px',
                borderRadius: '4px',
                fontSize: '12px',
                fontWeight: 500,
                backgroundColor: '#D1FAE5',
                color: '#065F46',
              }}>
                復旧手順
              </span>
              <span style={{ fontSize: '14px', fontWeight: 600, color: '#1F2937' }}>
                {recoverySummaries.length}件
              </span>
            </div>
            <span style={{ fontSize: '18px', color: '#6B7280' }}>
              {expandedGroups.recovery ? '▼' : '▶'}
            </span>
          </div>
          {expandedGroups.recovery && (
            <div style={{ borderTop: '1px solid #E5E7EB', padding: '12px' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {recoverySummaries.map((result, index) => renderResultItem(result, index))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* トピック（個別表示） */}
      {topics.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {topics
            .filter(result => {
              if (selectedResult && selectedResult.type === 'topic') {
                return result.id === selectedResult.id;
              }
              return true;
            })
            .map((result, index) => renderResultItem(result, index))}
        </div>
      )}
    </div>
  );
}

