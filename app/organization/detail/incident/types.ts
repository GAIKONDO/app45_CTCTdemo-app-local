export type MonthTab = 'april' | 'may' | 'june' | 'july' | 'august' | 'september' | 'october' | 'november' | 'december' | 'january' | 'february' | 'march';
export type SummaryTab = 'q1-summary' | 'q2-summary' | 'first-half-summary' | 'q3-summary' | 'q1-q3-summary' | 'q4-summary' | 'annual-summary';
export type TabType = MonthTab | SummaryTab;

import type { Topic } from '@/types/topicMetadata';

// QA情報の型定義
export interface QAInfo {
  type?: string; // タイプ（例: "質問(顧客)"）
  creator?: string; // 作成者（例: "Z3131339"）
  // 日付時刻は ISO 8601形式（YYYY-MM-DDTHH:mm:ss）で保存
  // 例: "2013-12-27T10:50:17"
  // 日付部分: 最初の10文字（YYYY-MM-DD）、時刻部分: T以降の8文字（HH:mm:ss）
  // 区切り文字: T（日付と時刻の境界）
  createdDate?: string; // 作成日（ISO 8601形式: "2013-12-27T10:50:17"）
  completedDate?: string; // 作成完了日（ISO 8601形式: "2013-12-27T13:25:05"）
  lastUpdater?: string; // 最終更新者（例: "Z3191310"）
  lastUpdatedDate?: string; // 最終更新日（ISO 8601形式: "2013-12-27T13:25:05"）
  status?: string; // ステータス（例: "作成完了"）
  attachment?: string; // 添付（例: "無"）
  qaContent?: string; // QAの詳細内容（必須）
  originalText?: string; // 原文（入力したまま）
  summary?: string; // 要約
  keywords?: string[]; // キーワード配列
  metadata?: Record<string, any>; // メタデータ
  semantic?: {
    category?: string;
    importance?: string;
  }; // セマンティック情報
  entities?: Array<{
    name: string;
    type: string;
    aliases?: string[];
    metadata?: Record<string, any>;
  }>; // エンティティ配列
  relations?: Array<{
    from: string;
    to: string;
    type: string;
    metadata?: Record<string, any>;
  }>; // リレーション配列
}

export interface MonthContent {
  summary: string; // 月サマリのMDコンテンツ
  summaryId?: string; // サマリのユニークID
  summaryMetadata?: {
    summary?: string;
    keywords?: string[];
    semantic?: {
      category?: string;
      importance?: string;
    };
    entities?: Array<{
      name: string;
      type: string;
      aliases?: string[];
      metadata?: Record<string, any>;
    }>;
    relations?: Array<{
      from: string;
      to: string;
      type: string;
      metadata?: Record<string, any>;
    }>;
  };
  items: Array<{
    id: string;
    title: string;
    content: string; // MDコンテンツ
    location?: string;
    date?: string;
    author?: string;
    htmlFilePath?: string; // HTMLファイルのパス（data/HTMLフォルダからの相対パス）
    topics?: Array<Topic>; // Topic型に拡張（メタデータを含む）
    qaInfo?: QAInfo; // QA情報（詳細ログタブ用）
  }>;
}

export interface IncidentLogData {
  [key: string]: MonthContent; // 月も総括タブもMonthContent型
}

