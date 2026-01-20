import type { MonthTab, SummaryTab } from './types';

export const MONTHS: Array<{ id: MonthTab; label: string }> = [];

export const SUMMARY_TABS: Array<{ id: SummaryTab; label: string }> = [
  { id: 'q1-summary', label: '障害サマリ' },
  { id: 'q2-summary', label: '対応サマリ' },
  { id: 'first-half-summary', label: '詳細ログ' },
  { id: 'q1-q3-summary', label: '復旧手順' },
  { id: 'q3-summary', label: '参照先' },
  { id: 'q4-summary', label: '関連障害' },
  { id: 'annual-summary', label: '備考' },
];

export const GPT_MODELS = [
  { value: 'gpt-5.1', label: 'gpt-5.1' },
  { value: 'gpt-5', label: 'gpt-5' },
  { value: 'gpt-5-mini', label: 'gpt-5-mini' },
  { value: 'gpt-5-nano', label: 'gpt-5-nano' },
  { value: 'gpt-4.1', label: 'gpt-4.1' },
  { value: 'gpt-4.1-mini', label: 'gpt-4.1-mini' },
  { value: 'gpt-4.1-nano', label: 'gpt-4.1-nano' },
  { value: 'gpt-4o', label: 'gpt-4o' },
  { value: 'gpt-4o-mini', label: 'gpt-4o-mini' },
];

export const RELATION_TYPE_LABELS: Record<string, string> = {
  'subsidiary': '子会社',
  'uses': '使用',
  'invests': '出資',
  'employs': '雇用',
  'partners': '提携',
  'competes': '競合',
  'supplies': '供給',
  'owns': '所有',
  'located-in': '所在',
  'works-for': '勤務',
  'manages': '管理',
  'reports-to': '報告',
  'related-to': '関連',
  'other': 'その他',
};

export const ENTITY_TYPE_LABELS: Record<string, string> = {
  'person': '👤 人',
  'company': '🏢 会社',
  'product': '📦 製品',
  'project': '📋 プロジェクト',
  'organization': '🏛️ 組織',
  'location': '📍 場所',
  'technology': '💻 技術',
  'other': '📌 その他',
};

