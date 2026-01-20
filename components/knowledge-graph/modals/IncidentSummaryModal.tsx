'use client';

import React from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import type { IncidentAiSummaryDetail } from '@/lib/incidentAiGraph';
import { markdownComponents } from '@/app/organization/detail/incident/utils';

type Props = {
  isOpen: boolean;
  isLoading?: boolean;
  summary: IncidentAiSummaryDetail | null;
  onClose: () => void;
};

const sectionLabels: Record<string, string> = {
  'incident-summary': '障害サマリ',
  'response-summary': '対応サマリ',
  'recovery-procedure': '復旧手順',
};

const parseJsonField = <T,>(value: unknown, fallback: T): T => {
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

export default function IncidentSummaryModal({ isOpen, isLoading, summary, onClose }: Props) {
  if (!isOpen) return null;
  const title = summary?.sectionType ? (sectionLabels[summary.sectionType] || summary.sectionType) : 'サマリ';
  const content = summary?.summaryText || summary?.summary || '';
  const keywords = parseJsonField<string[]>(summary?.keywordsJson, []);
  const semanticCategory = summary?.semanticCategory;
  const importance = summary?.importance;
  const hasMetadata = keywords.length > 0 || !!semanticCategory || !!importance;

  return (
    <div
      onClick={onClose}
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
        onClick={(event) => event.stopPropagation()}
        style={{
          backgroundColor: '#FFFFFF',
          borderRadius: '12px',
          padding: '24px',
          width: '90%',
          maxWidth: '800px',
          maxHeight: '85vh',
          overflowY: 'auto',
          boxShadow: '0 20px 40px rgba(0, 0, 0, 0.2)',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
          <h3 style={{ margin: 0, fontSize: '18px', fontWeight: 700, color: '#111827' }}>
            {title}
          </h3>
          <button
            onClick={onClose}
            style={{
              border: '1px solid #E5E7EB',
              backgroundColor: '#F9FAFB',
              borderRadius: '6px',
              padding: '6px 10px',
              fontSize: '12px',
              cursor: 'pointer',
              color: '#6B7280',
            }}
          >
            閉じる
          </button>
        </div>

        {hasMetadata && (
          <div style={{ marginBottom: '16px', display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
            {semanticCategory && (
              <span
                style={{
                  padding: '6px 12px',
                  backgroundColor: '#DBEAFE',
                  color: '#1D4ED8',
                  borderRadius: '999px',
                  fontSize: '12px',
                  fontWeight: 600,
                  border: '1px solid #BFDBFE',
                }}
              >
                カテゴリ: {semanticCategory}
              </span>
            )}
            {importance && (
              <span
                style={{
                  padding: '6px 12px',
                  backgroundColor: importance === 'high' ? '#FEE2E2' : importance === 'medium' ? '#FEF3C7' : '#F3F4F6',
                  color: importance === 'high' ? '#DC2626' : importance === 'medium' ? '#D97706' : '#6B7280',
                  borderRadius: '999px',
                  fontSize: '12px',
                  fontWeight: 600,
                  border: `1px solid ${importance === 'high' ? '#FECACA' : importance === 'medium' ? '#FDE68A' : '#E5E7EB'}`,
                }}
              >
                重要度: {importance === 'high' ? '高' : importance === 'medium' ? '中' : importance === 'low' ? '低' : importance}
              </span>
            )}
            {keywords.length > 0 && keywords.map((keyword, index) => (
              <span
                key={`${keyword}-${index}`}
                style={{
                  padding: '6px 12px',
                  backgroundColor: '#ECFDF3',
                  color: '#047857',
                  borderRadius: '999px',
                  fontSize: '12px',
                  border: '1px solid #A7F3D0',
                }}
              >
                {keyword}
              </span>
            ))}
          </div>
        )}

        {isLoading && (
          <div style={{ color: '#6B7280', fontSize: '13px', padding: '8px 0' }}>
            読み込み中...
          </div>
        )}

        {!isLoading && !content && (
          <div style={{ color: '#9CA3AF', fontSize: '13px', padding: '8px 0' }}>
            表示できるサマリがありません
          </div>
        )}

        {!isLoading && content && (
          <div className="markdown-content" style={{ fontSize: '14px', lineHeight: 1.7, color: '#111827' }}>
            <ReactMarkdown remarkPlugins={[remarkGfm]} components={markdownComponents}>
              {content}
            </ReactMarkdown>
          </div>
        )}
      </div>
    </div>
  );
}
