/**
 * ナレッジグラフRAG検索の型定義
 */

import type { Entity } from '@/types/entity';
import type { Relation } from '@/types/relation';

/**
 * 検索結果の種類
 */
export type SearchResultType = 'entity' | 'relation' | 'topic' | 'meetingNote' | 'incidentSummary';

/**
 * トピックファイル情報
 */
export interface TopicFileInfo {
  id: string;
  filePath: string;
  fileName: string;
  mimeType?: string;
  description?: string;
  detailedDescription?: string;
  fileSize?: number;
}

/**
 * トピックサマリー（RAG検索結果用）
 */
export interface TopicSummary {
  topicId: string;
  title: string;
  contentSummary?: string; // contentの要約（200文字程度）
  semanticCategory?: string;
  keywords?: string[];
  meetingNoteId?: string;
  regulationId?: string;
  incidentLogId?: string;
  organizationId?: string;
  files?: TopicFileInfo[]; // トピックに紐づくファイル情報
}

/**
 * 議事録サマリー（RAG検索結果用）
 */
export interface MeetingNoteSummary {
  id: string;
  title: string;
  description?: string;
  content?: string;
}

/**
 * 統合検索結果
 */
export interface KnowledgeGraphSearchResult {
  type: SearchResultType;
  id: string;
  score: number;
  similarity: number;
  // エンティティの場合
  entity?: Entity;
  // リレーションの場合
  relation?: Relation;
  // トピックの場合
  topicId?: string;
  meetingNoteId?: string;
  incidentLogId?: string;
  topic?: TopicSummary; // トピックの詳細情報（title, contentSummaryなど）
  // 障害サマリ/対応サマリ/復旧手順の場合
  incidentSummary?: {
    id: string;
    incidentLogId: string;
    organizationId: string;
    sectionType: string;
    summaryText?: string;
    summary?: string;
    keywords?: string[];
    semanticCategory?: string;
    importance?: string;
    serviceRequestNumber?: string;
    incidentTitle?: string;
    responsiblePerson?: string;
    completedAt?: string;
    createdAt?: string;
    updatedAt?: string;
  };
  // 議事録の場合
  meetingNote?: MeetingNoteSummary;
}

/**
 * 検索フィルター
 */
export interface SearchFilters {
  organizationId?: string;
  entityType?: string;
  relationType?: string;
  topicSemanticCategory?: string;
  createdAfter?: string;
  createdBefore?: string;
  updatedAfter?: string;
  updatedBefore?: string;
  filterLogic?: 'AND' | 'OR';
}

/**
 * 検索結果とコンテキスト文字列のペア
 */
export interface KnowledgeGraphContextResult {
  context: string;
  results: KnowledgeGraphSearchResult[];
  sources: Array<{
    type: 'entity' | 'relation' | 'topic' | 'meetingNote' | 'incidentSummary';
    id: string;
    name: string;
    score: number;
  }>;
}

