'use client';

import React, { useState, useCallback, useEffect, useMemo } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { markdownComponents } from '../utils';
import type { MonthContent, IncidentLogData } from '../types';
import { formatDateTimeForDisplay } from '../utils/dateTimeUtils';
import { getAvailableOllamaModels } from '@/lib/pageGeneration';
import { getAvailableLFM2Models } from '@/lib/localModel/getAvailableLFM2Models';
import { GPT_MODELS, GEMINI_MODELS, CLAUDE_MODELS } from '@/components/AIAssistantPanel/constants';
import DeleteConfirmModal from '@/app/settings/components/DeleteConfirmModal';
import { EditIcon, DeleteIcon } from './Icons';
import AIGenerationProgressModal from './modals/AIGenerationProgressModal';
import { createIncidentLogSummaryEmbedding, loadIncidentAiMetadata, type IncidentLogSummaryMetadata } from '@/lib/incidentLogTopicEmbeddings';
import KnowledgeGraph2D from '@/components/KnowledgeGraph2D';
import type { Entity } from '@/types/entity';
import type { Relation } from '@/types/relation';

type ModelType = 'gpt' | 'local' | 'local-lfm' | 'gemini' | 'claude';

interface TableOfContentsItem {
  id: string;
  level: number;
  number: string;
  text: string;
  children: TableOfContentsItem[];
}
type HeadingMeta = { id: string; number: string };

interface RecoveryProcedureSectionProps {
  activeTab: string;
  currentTabData: MonthContent | undefined;
  monthContents: IncidentLogData;
  onSetMonthContents: (contents: IncidentLogData) => void;
  onSetHasUnsavedChanges: (hasChanges: boolean) => void;
  onSave: () => Promise<void>;
  incidentLogId?: string;
  organizationId?: string;
  showTableOfContents?: boolean;
}

export default function RecoveryProcedureSection({
  activeTab,
  currentTabData,
  monthContents,
  onSetMonthContents,
  onSetHasUnsavedChanges,
  onSave,
  incidentLogId,
  organizationId,
  showTableOfContents: propShowTableOfContents,
}: RecoveryProcedureSectionProps) {
  const [isGenerating, setIsGenerating] = useState(false);
  const [generationProgress, setGenerationProgress] = useState<string>('');
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [showProgressModal, setShowProgressModal] = useState(false);
  const [currentStep, setCurrentStep] = useState<'initializing' | 'preprocessing' | 'chunking' | 'extracting' | 'finalizing' | 'metadata-summary' | 'metadata-entities' | 'metadata-relations' | 'saving'>('initializing');
  const [currentChunk, setCurrentChunk] = useState<number | undefined>(undefined);
  const [totalChunks, setTotalChunks] = useState<number | undefined>(undefined);
  const [totalQACount, setTotalQACount] = useState<number | undefined>(undefined);
  const [currentChunkQACount, setCurrentChunkQACount] = useState<number | undefined>(undefined);
  const [aiModelType, setAiModelType] = useState<ModelType>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('recoveryProcedureModelType');
      return (saved as ModelType) || 'gpt';
    }
    return 'gpt';
  });
  const [aiSelectedModel, setAiSelectedModel] = useState(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('recoveryProcedureSelectedModel');
      return saved || 'gpt-5-mini';
    }
    return 'gpt-5-mini';
  });
  const [aiLocalModels, setAiLocalModels] = useState<Array<{ value: string; label: string }>>([]);
  const [aiLfm2Models, setAiLfm2Models] = useState<Array<{ value: string; label: string }>>([]);
  const [loadingAiLocalModels, setLoadingAiLocalModels] = useState(false);
  const [loadingAiLfm2Models, setLoadingAiLfm2Models] = useState(false);
  const [showModelSelector, setShowModelSelector] = useState(false);
  const [selectedQALogIds, setSelectedQALogIds] = useState<Set<string>>(new Set());
  const [showQASelector, setShowQASelector] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editingContent, setEditingContent] = useState('');
  const [showTableOfContents, setShowTableOfContents] = useState(propShowTableOfContents !== undefined ? propShowTableOfContents : true);
  const [showGeneratedData, setShowGeneratedData] = useState(false);
  const [dbSummaryMetadata, setDbSummaryMetadata] = useState<IncidentLogSummaryMetadata | undefined>(undefined);
  const [aiGraphViewMode, setAiGraphViewMode] = useState<'list' | 'graph2d'>('list');

  const parallelEnabled = aiModelType === 'local-lfm';
  const maxConcurrency = 3;
  
  // propが変更されたら状態を更新
  useEffect(() => {
    if (propShowTableOfContents !== undefined) {
      setShowTableOfContents(propShowTableOfContents);
    }
  }, [propShowTableOfContents]);

  useEffect(() => {
    let cancelled = false;
    if (!incidentLogId || !organizationId) {
      setDbSummaryMetadata(undefined);
      return () => {
        cancelled = true;
      };
    }

    loadIncidentAiMetadata({
      incidentLogId,
      organizationId,
      sectionType: 'recovery-procedure',
    }).then((metadata) => {
      if (!cancelled) {
        setDbSummaryMetadata(metadata ?? undefined);
      }
    }).catch(() => {
      if (!cancelled) {
        setDbSummaryMetadata(undefined);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [incidentLogId, organizationId, currentTabData?.summary]);

  const availableAiModels = 
    aiModelType === 'gpt' ? GPT_MODELS.map(m => ({ value: m.value, label: m.label })) :
    aiModelType === 'gemini' ? GEMINI_MODELS.map(m => ({ value: m.value, label: m.label })) :
    aiModelType === 'claude' ? CLAUDE_MODELS.map(m => ({ value: m.value, label: m.label })) :
    aiModelType === 'local-lfm' ? aiLfm2Models :
    aiLocalModels;

  // ローカルモデル（Ollama）を読み込む
  const loadAiLocalModels = useCallback(async () => {
    setLoadingAiLocalModels(true);
    try {
      const models = await getAvailableOllamaModels();
      if (models.length > 0) {
        const formattedModels = models.map(model => {
          let label = model.name;
          if (model.name.includes(':')) {
            const [name, tag] = model.name.split(':');
            const formattedName = name.charAt(0).toUpperCase() + name.slice(1);
            const spacedName = formattedName.replace(/([a-z])(\d)/g, '$1 $2');
            label = `${spacedName} (${tag})`;
          }
          return { value: model.name, label };
        });
        setAiLocalModels(formattedModels);
        if (formattedModels.length > 0 && !formattedModels.find(m => m.value === aiSelectedModel)) {
          setAiSelectedModel(formattedModels[0].value);
        }
      } else {
        setAiLocalModels([]);
      }
    } catch (error) {
      console.error('ローカルモデルの読み込みエラー:', error);
      setAiLocalModels([]);
    } finally {
      setLoadingAiLocalModels(false);
    }
  }, [aiSelectedModel]);

  // LFM2モデルを読み込む
  const loadAiLfm2Models = useCallback(async () => {
    setLoadingAiLfm2Models(true);
    try {
      const models = await getAvailableLFM2Models();
      if (models.length > 0) {
        // { name, model, size, provider } を { value, label } に変換
        const formattedModels = models.map(model => ({
          value: model.model,
          label: model.name,
        }));
        setAiLfm2Models(formattedModels);
        if (formattedModels.length > 0 && !formattedModels.find(m => m.value === aiSelectedModel)) {
          setAiSelectedModel(formattedModels[0].value);
        }
      } else {
        setAiLfm2Models([]);
      }
    } catch (error) {
      console.error('LFM2モデルの読み込みエラー:', error);
      setAiLfm2Models([]);
    } finally {
      setLoadingAiLfm2Models(false);
    }
  }, [aiSelectedModel]);

  // モデルタイプが変更されたら、利用可能なモデルを読み込む
  useEffect(() => {
    if (aiModelType === 'local') {
      loadAiLocalModels();
    } else if (aiModelType === 'local-lfm') {
      loadAiLfm2Models();
    }
  }, [aiModelType, loadAiLocalModels, loadAiLfm2Models]);

  // モデルタイプが変更されたら、デフォルトモデルを設定
  useEffect(() => {
    if (aiModelType === 'gpt') {
      setAiSelectedModel('gpt-5-mini');
    } else if (aiModelType === 'gemini') {
      setAiSelectedModel(GEMINI_MODELS[0].value);
    } else if (aiModelType === 'claude') {
      setAiSelectedModel(CLAUDE_MODELS[0].value);
    } else if (aiModelType === 'local' && aiLocalModels.length > 0) {
      setAiSelectedModel(aiLocalModels[0].value);
    } else if (aiModelType === 'local-lfm' && aiLfm2Models.length > 0) {
      setAiSelectedModel(aiLfm2Models[0].value);
    }
  }, [aiModelType, aiLocalModels, aiLfm2Models]);

  // モデルタイプとモデル選択の変更を保存
  useEffect(() => {
    if (aiModelType) {
      localStorage.setItem('recoveryProcedureModelType', aiModelType);
    }
  }, [aiModelType]);
  
  useEffect(() => {
    if (aiSelectedModel) {
      localStorage.setItem('recoveryProcedureSelectedModel', aiSelectedModel);
    }
  }, [aiSelectedModel]);

  const buildSummaryMetadata = useCallback((metadata: IncidentLogSummaryMetadata | null | undefined) => {
    if (!metadata) return undefined;
    if (!metadata.summary && !metadata.keywords?.length && !metadata.semanticCategory && !metadata.importance && !metadata.entities?.length && !metadata.relations?.length) {
      return undefined;
    }
    return {
      summary: metadata.summary,
      keywords: metadata.keywords,
      semantic: {
        category: metadata.semanticCategory,
        importance: metadata.importance,
      },
      entities: metadata.entities,
      relations: metadata.relations,
    };
  }, []);

  const saveSummaryEmbedding = useCallback(async (
    content: string,
    onMetadataStep?: (step: 'metadata-summary' | 'metadata-entities' | 'metadata-relations') => void
  ) => {
    return await createIncidentLogSummaryEmbedding({
      incidentLogId,
      organizationId,
      title: '復旧手順',
      content,
      topicId: 'recovery-procedure',
      model: aiSelectedModel,
      onMetadataStep,
    });
  }, [aiSelectedModel, incidentLogId, organizationId]);

  // 詳細ログタブからQA情報を取得
  const getQALogs = useCallback(() => {
    const detailLogTab = monthContents['first-half-summary'];
    if (!detailLogTab || typeof detailLogTab === 'string') {
      return [];
    }
    return detailLogTab.items.filter(item => item.qaInfo);
  }, [monthContents]);

  // 復旧手順の内容を削除（リセット）
  const handleResetSummary = async () => {
    if (!currentTabData?.summary) {
      return;
    }

    try {
      const updated = { ...monthContents };
      if (!updated[activeTab] || typeof updated[activeTab] === 'string') {
        updated[activeTab] = { summary: '', summaryId: '', items: [] };
      }
      const tabData = updated[activeTab] as MonthContent;
      
      // 内容のみを削除（summaryIdは保持）
      tabData.summary = '';
      updated[activeTab] = tabData;
      
      onSetMonthContents(updated);
      onSetHasUnsavedChanges(true);
      await onSave();
      
      setShowDeleteModal(false);
      alert('復旧手順の内容を削除しました');
    } catch (error: any) {
      console.error('復旧手順内容削除エラー:', error);
      alert(`復旧手順の内容の削除に失敗しました: ${error.message || '不明なエラー'}`);
    }
  };

  // AIで復旧手順書を生成（階層的抽出方式）
  const handleGenerateRecoveryProcedure = async () => {
    const qaLogs = getQALogs();
    if (qaLogs.length === 0) {
      alert('詳細ログにQA情報が登録されていません。まず詳細ログタブでQA情報を追加してください。');
      return;
    }

    // 選択されたQA情報を取得（選択されていない場合は全て使用）
    const selectedQALogs = selectedQALogIds.size > 0
      ? qaLogs.filter(item => selectedQALogIds.has(item.id))
      : qaLogs;

    if (selectedQALogs.length === 0) {
      alert('QA情報が選択されていません。QA情報を選択するか、全てのQA情報を使用してください。');
      return;
    }

    setIsGenerating(true);
    setShowProgressModal(true);
    setCurrentStep('extracting');
    setCurrentChunk(undefined);
    setTotalChunks(undefined);
    
    try {
      // 階層的抽出のユーティリティをインポート
      const {
        prepareQALogs,
        chunkByTokens,
        generateSectionedSummaryWithHierarchicalExtraction
      } = await import('../utils/hierarchicalExtraction');
      const { createAPICallFunction } = await import('../utils/aiApiHelper');

      // QAログを前処理（重要度順にソート）
      const processedLogs = prepareQALogs(selectedQALogs);
      setTotalQACount(selectedQALogs.length);
      
      // トークン数ベースでチャンク分割
      const chunks = chunkByTokens(processedLogs, 3000);
      setTotalChunks(chunks.length);
      
      // API呼び出し関数を作成
      const apiCall = await createAPICallFunction(aiModelType, aiSelectedModel);
      
      // 情報抽出用のプロンプト
      const extractionSystemPrompt = `あなたは復旧手順情報を抽出する専門家です。
提供されたQA情報から、以下の観点で重要情報を抽出してください：

1. **復旧手順に関する情報**
   - 実施した復旧作業
   - 手順の詳細
   - 確認事項やチェックポイント

2. **注意事項**
   - 実施時の注意点
   - リスクや影響範囲
   - 回避すべき事項

3. **検証方法**
   - 復旧が成功したことを確認する方法
   - 検証手順
   - 正常性確認のポイント

4. **トラブルシューティング**
   - よくある問題と対処法
   - エラー時の対応方法

抽出した情報は、簡潔に箇条書きでまとめてください。重要度の高い情報を優先的に抽出してください。
必要に応じて、表にしやすい項目は列名を意識して整理してください。`;

      const sectionPrompts = [
        {
          title: '復旧手順の概要',
          systemPrompt: `あなたは障害復旧手順書を作成する専門家です。
以下の観点で「復旧手順の概要」セクションのみを作成してください。
- 復旧の目的
- 適用範囲
- 前提条件
簡潔に箇条書きで。見出しは出力しないでください。
必要に応じてMarkdownの表やコードブロック、Mermaid図（flowchart/sequence）を使って構造化してください。`,
        },
        {
          title: '復旧手順（ステップバイステップ）',
          systemPrompt: `あなたは障害復旧手順書を作成する専門家です。
以下の観点で「復旧手順（ステップバイステップ）」セクションのみを作成してください。
- 各手順を番号付きで明確に記述
- 各手順で実施すべき具体的な作業内容
- 確認事項やチェックポイント
番号付きリストで出力。見出しは出力しないでください。
必要に応じてMarkdownの表やコードブロック、Mermaid図（flowchart/sequence）を使って構造化してください。`,
        },
        {
          title: '注意事項',
          systemPrompt: `あなたは障害復旧手順書を作成する専門家です。
以下の観点で「注意事項」セクションのみを作成してください。
- 実施時の注意点
- リスクや影響範囲
- 回避すべき事項
簡潔に箇条書きで。見出しは出力しないでください。
必要に応じてMarkdownの表やコードブロック、Mermaid図（flowchart/sequence）を使って構造化してください。`,
        },
        {
          title: '検証方法',
          systemPrompt: `あなたは障害復旧手順書を作成する専門家です。
以下の観点で「検証方法」セクションのみを作成してください。
- 復旧が成功したことを確認する方法
- 検証手順
- 正常性確認のポイント
簡潔に箇条書きで。見出しは出力しないでください。
必要に応じてMarkdownの表やコードブロック、Mermaid図（flowchart/sequence）を使って構造化してください。`,
        },
        {
          title: 'トラブルシューティング',
          systemPrompt: `あなたは障害復旧手順書を作成する専門家です。
以下の観点で「トラブルシューティング」セクションのみを作成してください。
- よくある問題と対処法
- エラー時の対応方法
簡潔に箇条書きで。見出しは出力しないでください。
必要に応じてMarkdownの表やコードブロック、Mermaid図（flowchart/sequence）を使って構造化してください。`,
        },
      ];

      // 階層的抽出によるサマリ生成
      const useParallel = parallelEnabled;
      const generatedContent = await generateSectionedSummaryWithHierarchicalExtraction(
        chunks,
        extractionSystemPrompt,
        sectionPrompts,
        apiCall,
        (step, currentChunk, totalChunks, currentChunkQACount) => {
          setCurrentStep(step);
          setCurrentChunk(currentChunk);
          setTotalChunks(totalChunks);
          setCurrentChunkQACount(currentChunkQACount);
        },
        {
          parallel: useParallel,
          maxConcurrency,
          cache: {
            enabled: false,
            prefix: `recovery-procedure:${incidentLogId || 'unknown'}:${activeTab}:${aiSelectedModel}`,
          },
        }
      );

      if (!generatedContent) {
        throw new Error('AIからの応答が空でした');
      }

      // メタデータ生成
      setCurrentStep('metadata-summary');
      const summaryMetadata = await saveSummaryEmbedding(generatedContent, (step) => setCurrentStep(step));

      // サマリを保存
      setCurrentStep('saving');
      const updated = { ...monthContents };
      if (!updated[activeTab] || typeof updated[activeTab] === 'string') {
        updated[activeTab] = { summary: '', summaryId: '', items: [] };
      }
      const tabData = updated[activeTab] as MonthContent;
      
      const { generateUniqueId } = await import('@/lib/orgApi');
      if (!tabData.summaryId) {
        tabData.summaryId = generateUniqueId();
      }
      
      tabData.summary = generatedContent;
      tabData.summaryMetadata = buildSummaryMetadata(summaryMetadata);
      updated[activeTab] = tabData;
      
      onSetMonthContents(updated);
      onSetHasUnsavedChanges(true);
      await onSave();
      
      setShowProgressModal(false);
      alert('復旧手順書を生成しました');
    } catch (error: any) {
      console.error('復旧手順書生成エラー:', error);
      setShowProgressModal(false);
      alert(`復旧手順書の生成に失敗しました: ${error.message || '不明なエラー'}`);
    } finally {
      setIsGenerating(false);
      setCurrentStep('initializing');
      setCurrentChunk(undefined);
      setTotalChunks(undefined);
      setTotalQACount(undefined);
      setCurrentChunkQACount(undefined);
    }
  };

  const qaLogs = getQALogs();
  const hasQALogs = qaLogs.length > 0;

  // 初期化時は重要度に関係なく全て選択
  useEffect(() => {
    if (qaLogs.length > 0 && selectedQALogIds.size === 0) {
      setSelectedQALogIds(new Set(qaLogs.map(item => item.id)));
    }
  }, [qaLogs.length]);

  // テキストからIDを生成する関数
  const generateHeadingId = useCallback((text: string, line?: number): string => {
    const slug = text
      .toLowerCase()
      .replace(/\s+/g, '-')
      .replace(/[^\w-]/g, '')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '');
    if (slug) return slug;
    if (line) return `section-${line}`;
    return 'section';
  }, []);

  // マークダウンから見出しを抽出して目次を生成
  const generateTableOfContents = useCallback((markdown: string): {
    items: TableOfContentsItem[];
    headingMap: Record<number, HeadingMeta>;
  } => {
    if (!markdown) return { items: [], headingMap: {} };
    
    const lines = markdown.split('\n');
    const toc: TableOfContentsItem[] = [];
    const stack: TableOfContentsItem[] = [];
    const headingMap: Record<number, HeadingMeta> = {};
    const counters = [0, 0, 0, 0, 0, 0];

    lines.forEach((line, lineIndex) => {
      const match = line.match(/^(#{1,6})\s+(.+)$/);
      if (match) {
        const level = match[1].length;
        const text = match[2].trim();
        counters[level - 1] += 1;
        for (let i = level; i < counters.length; i++) {
          counters[i] = 0;
        }
        const hasLeadingNumber = /^\d+(\.\d+)*(\s+|[.)])/.test(text);
        const number = hasLeadingNumber
          ? ''
          : `${counters.slice(0, level).filter(count => count > 0).join('.')}）`;
        const id = generateHeadingId(text, lineIndex + 1);
        
        const item: TableOfContentsItem = {
          id,
          level,
          number,
          text,
          children: [],
        };
        headingMap[lineIndex + 1] = { id, number };

        // スタックから現在のレベルより深いアイテムを削除
        while (stack.length > 0 && stack[stack.length - 1].level >= level) {
          stack.pop();
        }

        if (stack.length === 0) {
          toc.push(item);
        } else {
          stack[stack.length - 1].children.push(item);
        }
        
        stack.push(item);
      }
    });

    return { items: toc, headingMap };
  }, [generateHeadingId]);

  // 目次をレンダリング
  const renderTableOfContents = (items: TableOfContentsItem[], depth: number = 0) => {
    if (items.length === 0) return null;

    return (
      <ul style={{
        listStyle: 'none',
        padding: 0,
        margin: 0,
        paddingLeft: depth > 0 ? '16px' : '0',
      }}>
        {items.map((item, index) => (
          <li key={`${item.id}-${index}`} style={{ marginBottom: '4px' }}>
            <a
              href={`#${item.id}`}
              onClick={(e) => {
                e.preventDefault();
                const element = document.getElementById(item.id);
                if (element) {
                  element.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }
              }}
              style={{
                display: 'block',
                padding: '6px 12px',
                color: '#3B82F6',
                textDecoration: 'none',
                fontSize: depth === 0 ? '14px' : '13px',
                fontWeight: depth === 0 ? '600' : '500',
                borderRadius: '4px',
                transition: 'all 0.2s',
                cursor: 'pointer',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.backgroundColor = '#EFF6FF';
                e.currentTarget.style.color = '#1E40AF';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.backgroundColor = 'transparent';
                e.currentTarget.style.color = '#3B82F6';
              }}
            >
              {item.number ? `${item.number} ` : ''}{item.text}
            </a>
            {item.children.length > 0 && renderTableOfContents(item.children, depth + 1)}
          </li>
        ))}
      </ul>
    );
  };

  const { items: tableOfContents, headingMap } = useMemo(
    () => generateTableOfContents(currentTabData?.summary || ''),
    [currentTabData?.summary, generateTableOfContents]
  );

  const summaryMetadata = useMemo(() => {
    const dbMeta = buildSummaryMetadata(dbSummaryMetadata);
    const tabMeta = currentTabData?.summaryMetadata;
    if (!dbMeta) return tabMeta;
    if (!tabMeta) return dbMeta;
    return {
      summary: dbMeta.summary || tabMeta.summary,
      keywords: dbMeta.keywords && dbMeta.keywords.length > 0 ? dbMeta.keywords : tabMeta.keywords,
      semantic: dbMeta.semantic || tabMeta.semantic,
      entities: dbMeta.entities && dbMeta.entities.length > 0 ? dbMeta.entities : tabMeta.entities,
      relations: dbMeta.relations && dbMeta.relations.length > 0 ? dbMeta.relations : tabMeta.relations,
    };
  }, [dbSummaryMetadata, currentTabData?.summaryMetadata, buildSummaryMetadata]);
  const recoveryGraphData = useMemo(() => {
    const rawEntities = summaryMetadata?.entities || [];
    const rawRelations = summaryMetadata?.relations || [];
    const now = new Date().toISOString();
    const normalizeKey = (value: string) => value.trim().toLowerCase();
    const entityIdByName = new Map<string, string>();
    const graphEntities: Entity[] = [];

    const registerEntity = (entity: Entity) => {
      entityIdByName.set(normalizeKey(entity.name), entity.id);
      (entity.aliases || []).forEach(alias => entityIdByName.set(normalizeKey(alias), entity.id));
    };

    rawEntities.forEach((entity, index) => {
      if (!entity.name) return;
      const id = `recovery_ai_entity_${normalizeKey(entity.name)}_${index}`;
      const graphEntity: Entity = {
        id,
        name: entity.name,
        type: (entity.type || 'other') as Entity['type'],
        aliases: entity.aliases || [],
        metadata: entity.metadata || {},
        organizationId,
        createdAt: now,
        updatedAt: now,
      };
      graphEntities.push(graphEntity);
      registerEntity(graphEntity);
    });

    const ensureEntity = (name: string) => {
      const key = normalizeKey(name);
      const existingId = entityIdByName.get(key);
      if (existingId) return existingId;
      const id = `recovery_ai_entity_${key}_${graphEntities.length}`;
      const graphEntity: Entity = {
        id,
        name,
        type: 'other',
        aliases: [],
        metadata: { source: 'incident-ai' },
        organizationId,
        createdAt: now,
        updatedAt: now,
      };
      graphEntities.push(graphEntity);
      registerEntity(graphEntity);
      return id;
    };

    const graphRelations: Relation[] = rawRelations.map((relation, index) => {
      const sourceId = relation.from ? ensureEntity(relation.from) : undefined;
      const targetId = relation.to ? ensureEntity(relation.to) : undefined;
      return {
        id: `recovery_ai_relation_${index}`,
        topicId: `incident_ai:${incidentLogId || 'unknown'}:recovery-procedure`,
        sourceEntityId: sourceId,
        targetEntityId: targetId,
        relationType: (relation.type || 'related-to') as Relation['relationType'],
        description: relation.metadata?.description,
        confidence: relation.metadata?.confidence,
        metadata: relation.metadata,
        organizationId,
        createdAt: now,
        updatedAt: now,
      };
    }).filter(relation => relation.sourceEntityId && relation.targetEntityId) as Relation[];

    return { entities: graphEntities, relations: graphRelations };
  }, [summaryMetadata?.entities, summaryMetadata?.relations, organizationId, incidentLogId]);

  // マークダウンコンポーネントをカスタマイズして見出しにIDを付与
  const customMarkdownComponents = useCallback(() => {
    const getTextFromChildren = (children: any): string => {
      if (typeof children === 'string') return children;
      if (Array.isArray(children)) {
        return children.map(child => getTextFromChildren(child)).join('');
      }
      if (children?.props?.children) {
        return getTextFromChildren(children.props.children);
      }
      return '';
    };

    return {
      ...markdownComponents,
      h1: ({ children, ...props }: any) => {
        const text = getTextFromChildren(children);
        const line = props?.node?.position?.start?.line;
        const meta = line ? headingMap[line] : undefined;
        const id = meta?.id ?? generateHeadingId(text, line);
        return <h1 id={id} {...props}>{meta?.number ? `${meta.number} ` : ''}{children}</h1>;
      },
      h2: ({ children, ...props }: any) => {
        const text = getTextFromChildren(children);
        const line = props?.node?.position?.start?.line;
        const meta = line ? headingMap[line] : undefined;
        const id = meta?.id ?? generateHeadingId(text, line);
        return <h2 id={id} {...props}>{meta?.number ? `${meta.number} ` : ''}{children}</h2>;
      },
      h3: ({ children, ...props }: any) => {
        const text = getTextFromChildren(children);
        const line = props?.node?.position?.start?.line;
        const meta = line ? headingMap[line] : undefined;
        const id = meta?.id ?? generateHeadingId(text, line);
        return <h3 id={id} {...props}>{meta?.number ? `${meta.number} ` : ''}{children}</h3>;
      },
      h4: ({ children, ...props }: any) => {
        const text = getTextFromChildren(children);
        const line = props?.node?.position?.start?.line;
        const meta = line ? headingMap[line] : undefined;
        const id = meta?.id ?? generateHeadingId(text, line);
        return <h4 id={id} {...props}>{meta?.number ? `${meta.number} ` : ''}{children}</h4>;
      },
      h5: ({ children, ...props }: any) => {
        const text = getTextFromChildren(children);
        const line = props?.node?.position?.start?.line;
        const meta = line ? headingMap[line] : undefined;
        const id = meta?.id ?? generateHeadingId(text, line);
        return <h5 id={id} {...props}>{meta?.number ? `${meta.number} ` : ''}{children}</h5>;
      },
      h6: ({ children, ...props }: any) => {
        const text = getTextFromChildren(children);
        const line = props?.node?.position?.start?.line;
        const meta = line ? headingMap[line] : undefined;
        const id = meta?.id ?? generateHeadingId(text, line);
        return <h6 id={id} {...props}>{meta?.number ? `${meta.number} ` : ''}{children}</h6>;
      },
    };
  }, [generateHeadingId, headingMap]);

  return (
    <div style={{ marginBottom: '36px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
        <div>
          <h3 style={{ 
            margin: 0, 
            fontSize: '1.4em', 
            color: '#1E293B',
            fontWeight: '600',
            letterSpacing: '0.3px',
          }}>
            復旧手順
          </h3>
          {currentTabData?.summaryId && (
            <p style={{
              margin: '4px 0 0 0',
              fontSize: '12px',
              color: '#64748B',
              fontFamily: 'monospace',
              fontWeight: '500',
            }}>
              ID: {currentTabData.summaryId}
            </p>
          )}
        </div>
        <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
          {!hasQALogs && (
            <div style={{
              padding: '8px 16px',
              backgroundColor: '#FEF3C7',
              color: '#92400E',
              borderRadius: '6px',
              fontSize: '13px',
            }}>
              ⚠️ 詳細ログにQA情報がありません
            </div>
          )}
          {hasQALogs && (
            <button
              onClick={() => setShowQASelector(!showQASelector)}
              style={{
                padding: '6px 12px',
                backgroundColor: '#F3F4F6',
                color: '#374151',
                border: '1px solid #D1D5DB',
                borderRadius: '6px',
                fontSize: '12px',
                fontWeight: '400',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '4px',
                transition: 'all 0.2s',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.backgroundColor = '#E5E7EB';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.backgroundColor = '#F3F4F6';
              }}
            >
              <span style={{ fontSize: '12px' }}>📋</span>
              <span>QA情報を選択 ({selectedQALogIds.size > 0 ? selectedQALogIds.size : qaLogs.length}/{qaLogs.length})</span>
            </button>
          )}
          {currentTabData?.summary && !isEditing && (
            <>
              <button
                onClick={() => {
                  setIsEditing(true);
                  setEditingContent(currentTabData.summary || '');
                }}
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
                  cursor: 'pointer',
                  opacity: 0.3,
                  transition: 'all 0.2s ease',
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.backgroundColor = 'rgba(107, 114, 128, 0.08)';
                  e.currentTarget.style.opacity = '0.6';
                  e.currentTarget.style.color = '#6B7280';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.backgroundColor = 'transparent';
                  e.currentTarget.style.opacity = '0.3';
                  e.currentTarget.style.color = '#9CA3AF';
                }}
                title="編集"
              >
                <EditIcon size={14} color="currentColor" />
              </button>
              <button
                onClick={() => setShowDeleteModal(true)}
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
                  cursor: 'pointer',
                  opacity: 0.3,
                  transition: 'all 0.2s ease',
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.backgroundColor = 'rgba(239, 68, 68, 0.08)';
                  e.currentTarget.style.opacity = '0.6';
                  e.currentTarget.style.color = '#9CA3AF';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.backgroundColor = 'transparent';
                  e.currentTarget.style.opacity = '0.3';
                  e.currentTarget.style.color = '#9CA3AF';
                }}
                title="削除"
              >
                <DeleteIcon size={14} color="currentColor" />
              </button>
            </>
          )}
          {isEditing && (
            <>
              <button
                onClick={async () => {
                  try {
                    const updated = { ...monthContents };
                    if (!updated[activeTab] || typeof updated[activeTab] === 'string') {
                      updated[activeTab] = { summary: '', summaryId: '', items: [] };
                    }
                    const tabData = updated[activeTab] as MonthContent;
                    const summaryMetadata = await saveSummaryEmbedding(editingContent);
                    tabData.summary = editingContent;
                    tabData.summaryMetadata = buildSummaryMetadata(summaryMetadata);
                    updated[activeTab] = tabData;
                    
                    onSetMonthContents(updated);
                    onSetHasUnsavedChanges(true);
                    await onSave();
                    await saveSummaryEmbedding(editingContent);
                    
                    setIsEditing(false);
                    alert('復旧手順を保存しました');
                  } catch (error: any) {
                    console.error('復旧手順保存エラー:', error);
                    alert(`復旧手順の保存に失敗しました: ${error.message || '不明なエラー'}`);
                  }
                }}
                style={{
                  padding: '6px 12px',
                  backgroundColor: '#10B981',
                  color: '#FFFFFF',
                  border: 'none',
                  borderRadius: '6px',
                  fontSize: '12px',
                  fontWeight: '400',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px',
                  transition: 'all 0.2s',
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.backgroundColor = '#059669';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.backgroundColor = '#10B981';
                }}
              >
                <span style={{ fontSize: '12px' }}>💾</span>
                <span>保存</span>
              </button>
              <button
                onClick={() => {
                  setIsEditing(false);
                  setEditingContent('');
                }}
                style={{
                  padding: '6px 12px',
                  backgroundColor: '#6B7280',
                  color: '#FFFFFF',
                  border: 'none',
                  borderRadius: '6px',
                  fontSize: '12px',
                  fontWeight: '400',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px',
                  transition: 'all 0.2s',
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.backgroundColor = '#4B5563';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.backgroundColor = '#6B7280';
                }}
              >
                <span style={{ fontSize: '12px' }}>❌</span>
                <span>キャンセル</span>
              </button>
            </>
          )}
          <button
            onClick={() => setShowModelSelector(!showModelSelector)}
            style={{
              padding: '8px 16px',
              backgroundColor: '#F3F4F6',
              color: '#374151',
              border: '1px solid #D1D5DB',
              borderRadius: '8px',
              fontSize: '13px',
              fontWeight: '500',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
            }}
          >
            <span>⚙️</span>
            <span>モデル選択</span>
          </button>
          <button
            onClick={handleGenerateRecoveryProcedure}
            disabled={isGenerating || !hasQALogs}
            style={{
              padding: '10px 20px',
              backgroundColor: isGenerating || !hasQALogs ? '#9CA3AF' : '#8B5CF6',
              color: 'white',
              border: 'none',
              borderRadius: '8px',
              fontSize: '14px',
              fontWeight: '500',
              cursor: isGenerating || !hasQALogs ? 'not-allowed' : 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
            }}
          >
            {isGenerating ? (
              <>
                <span style={{ display: 'inline-block', animation: 'spin 1s linear infinite' }}>🔄</span>
                <span>生成中...</span>
              </>
            ) : (
              <>
                <span>📋</span>
                <span>AIで復旧手順書を生成</span>
              </>
            )}
          </button>
          {generationProgress && (
            <div style={{
              marginTop: '8px',
              padding: '8px 12px',
              backgroundColor: '#F3F4F6',
              borderRadius: '6px',
              fontSize: '13px',
              color: '#374151',
            }}>
              {generationProgress}
            </div>
          )}
        </div>
      </div>

      {/* QA情報選択UI */}
      {showQASelector && hasQALogs && (
        <div style={{
          marginBottom: '20px',
          padding: '20px',
          backgroundColor: '#F9FAFB',
          borderRadius: '12px',
          border: '1px solid #E5E7EB',
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
            <label style={{ fontWeight: '600', color: '#374151', fontSize: '15px' }}>
              QA情報を選択（サマリ生成に使用するQA情報）
            </label>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              {/* 重要度ごとの一括選択 */}
              {(() => {
                const importanceLevels = ['high', 'medium', 'low'];
                const importanceCounts = importanceLevels.map(level => ({
                  level,
                  count: qaLogs.filter(item => 
                    item.qaInfo?.semantic?.importance?.toLowerCase() === level
                  ).length
                })).filter(item => item.count > 0);

                return importanceCounts.map(({ level, count }) => (
                  <button
                    key={level}
                    onClick={() => {
                      const items = qaLogs.filter(item => 
                        item.qaInfo?.semantic?.importance?.toLowerCase() === level
                      );
                      const newSet = new Set(selectedQALogIds);
                      items.forEach(item => newSet.add(item.id));
                      setSelectedQALogIds(newSet);
                    }}
                    style={{
                      padding: '4px 8px',
                      backgroundColor: level === 'high' ? '#DC2626' : level === 'medium' ? '#F59E0B' : '#6B7280',
                      color: '#FFFFFF',
                      border: 'none',
                      borderRadius: '4px',
                      fontSize: '11px',
                      cursor: 'pointer',
                    }}
                    title={`重要度${level}のQA情報を選択 (${count}件)`}
                  >
                    {level === 'high' ? '高' : level === 'medium' ? '中' : '低'} ({count})
                  </button>
                ));
              })()}
              <button
                onClick={() => {
                  setSelectedQALogIds(new Set(qaLogs.map(item => item.id)));
                }}
                style={{
                  padding: '4px 8px',
                  backgroundColor: '#3B82F6',
                  color: '#FFFFFF',
                  border: 'none',
                  borderRadius: '4px',
                  fontSize: '11px',
                  cursor: 'pointer',
                }}
              >
                全て選択
              </button>
              <button
                onClick={() => {
                  setSelectedQALogIds(new Set());
                }}
                style={{
                  padding: '4px 8px',
                  backgroundColor: '#6B7280',
                  color: '#FFFFFF',
                  border: 'none',
                  borderRadius: '4px',
                  fontSize: '11px',
                  cursor: 'pointer',
                }}
              >
                全て解除
              </button>
            </div>
          </div>
          <div style={{
            maxHeight: '300px',
            overflowY: 'auto',
            border: '1px solid #D1D5DB',
            borderRadius: '6px',
            padding: '12px',
          }}>
            {qaLogs.map((item) => {
              const qa = item.qaInfo!;
              const isSelected = selectedQALogIds.has(item.id);
              return (
                <label
                  key={item.id}
                  style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    padding: '12px',
                    marginBottom: '8px',
                    border: isSelected ? '2px solid #3B82F6' : '1px solid #E5E7EB',
                    borderRadius: '6px',
                    backgroundColor: isSelected ? '#EFF6FF' : '#FFFFFF',
                    cursor: 'pointer',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={isSelected}
                    onChange={(e) => {
                      const newSet = new Set(selectedQALogIds);
                      if (e.target.checked) {
                        newSet.add(item.id);
                      } else {
                        newSet.delete(item.id);
                      }
                      setSelectedQALogIds(newSet);
                    }}
                    style={{ marginRight: '12px', marginTop: '2px', flexShrink: 0 }}
                  />
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: '500', color: '#111827', marginBottom: '4px' }}>
                      {item.title || '無題'}
                    </div>
                    <div style={{ fontSize: '12px', color: '#6B7280', marginBottom: '4px', display: 'flex', gap: '8px', alignItems: 'center' }}>
                      <span>タイプ: {qa.type || '-'}</span>
                      <span>|</span>
                      <span>作成者: {qa.creator || '-'}</span>
                      <span>|</span>
                      <span>ステータス: {qa.status || '-'}</span>
                      {qa.semantic?.importance && (
                        <>
                          <span>|</span>
                          <span style={{
                            padding: '2px 6px',
                            backgroundColor: qa.semantic.importance.toLowerCase() === 'high' ? '#FEE2E2' : 
                                          qa.semantic.importance.toLowerCase() === 'medium' ? '#FEF3C7' : '#F3F4F6',
                            color: qa.semantic.importance.toLowerCase() === 'high' ? '#DC2626' : 
                                  qa.semantic.importance.toLowerCase() === 'medium' ? '#D97706' : '#6B7280',
                            borderRadius: '4px',
                            fontSize: '11px',
                            fontWeight: '600',
                          }}>
                            重要度: {qa.semantic.importance === 'high' ? '高' : qa.semantic.importance === 'medium' ? '中' : qa.semantic.importance === 'low' ? '低' : qa.semantic.importance}
                          </span>
                        </>
                      )}
                    </div>
                    <div style={{ fontSize: '12px', color: '#9CA3AF', lineHeight: '1.5' }}>
                      {qa.summary ? `${qa.summary.substring(0, 100)}${qa.summary.length > 100 ? '...' : ''}` : (qa.qaContent ? `${qa.qaContent.substring(0, 100)}${qa.qaContent.length > 100 ? '...' : ''}` : '')}
                    </div>
                  </div>
                </label>
              );
            })}
          </div>
        </div>
      )}

      {/* AIモデル選択UI */}
      {showModelSelector && (
        <div style={{
          marginBottom: '20px',
          padding: '20px',
          backgroundColor: '#F9FAFB',
          borderRadius: '12px',
          border: '1px solid #E5E7EB',
        }}>
          <label style={{ display: 'block', marginBottom: '12px', fontWeight: '600', color: '#374151', fontSize: '15px' }}>
            AIモデル選択
          </label>
          
          {/* モデルタイプ選択 */}
          <div style={{ marginBottom: '12px' }}>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              {(['gpt', 'gemini', 'claude', 'local', 'local-lfm'] as const).map((type) => (
                <label
                  key={type}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '6px 12px',
                    border: `2px solid ${aiModelType === type ? '#3B82F6' : '#D1D5DB'}`,
                    borderRadius: '6px',
                    backgroundColor: aiModelType === type ? '#EFF6FF' : '#FFFFFF',
                    cursor: 'pointer',
                    transition: 'all 0.2s',
                    fontSize: '12px',
                    flex: 1,
                    minWidth: '80px',
                  }}
                >
                  <input
                    type="radio"
                    name="recoveryProcedureModelType"
                    value={type}
                    checked={aiModelType === type}
                    onChange={(e) => setAiModelType(e.target.value as ModelType)}
                    style={{ cursor: 'pointer' }}
                  />
                  <span>
                    {type === 'gpt' ? 'GPT' : 
                     type === 'gemini' ? 'Gemini' : 
                     type === 'claude' ? 'Claude' : 
                     type === 'local-lfm' ? 'ローカル（LFM）' : 
                     'ローカル'}
                  </span>
                </label>
              ))}
            </div>
          </div>
          
          {/* モデル選択 */}
          {(aiModelType === 'local' || aiModelType === 'local-lfm') && (loadingAiLocalModels || loadingAiLfm2Models) && (
            <div style={{ padding: '8px', fontSize: '12px', color: '#6B7280' }}>
              🔄 利用可能なモデルを取得中...
            </div>
          )}
          {(aiModelType === 'local' || aiModelType === 'local-lfm') && !loadingAiLocalModels && !loadingAiLfm2Models && availableAiModels.length === 0 && (
            <div style={{ padding: '8px', fontSize: '12px', color: '#DC2626' }}>
              <div style={{ 
                padding: '12px', 
                fontSize: '12px', 
                backgroundColor: '#FEF3C7',
                border: '1px solid #FCD34D',
                borderRadius: '6px',
                color: '#92400E',
              }}>
                <div style={{ marginBottom: '8px', fontWeight: '600' }}>
                  ⚠️ 利用可能な{aiModelType === 'local-lfm' ? 'LFM2' : 'ローカル'}モデルが見つかりませんでした
                </div>
                {aiModelType === 'local-lfm' && (
                  <div style={{ marginTop: '8px' }}>
                    <div style={{ marginBottom: '8px', fontSize: '11px' }}>
                      LFM2サーバーを起動してください：
                    </div>
                    <div style={{ 
                      marginBottom: '8px', 
                      padding: '8px', 
                      backgroundColor: '#FFFFFF',
                      borderRadius: '4px',
                      fontFamily: 'monospace',
                      fontSize: '11px',
                      color: '#1F2937',
                      border: '1px solid #D1D5DB',
                    }}>
                      cd /Users/gaikondo/Desktop/test-app/app50_LFM2<br />
                      ./ai/bin/run_lfm2_server.sh ./ai/models/LFM2-8B-A1B-Q4_K_M.gguf
                    </div>
                    <button
                      onClick={async () => {
                        try {
                          const { invoke } = await import('@tauri-apps/api/core');
                          const result = await invoke('start_lfm2_server');
                          alert('LFM2サーバーを起動しました。新しいターミナルウィンドウでサーバーが実行されます。\n\n数秒待ってから、再度モデルを読み込んでください。');
                          // 数秒後にモデルを再読み込み
                          setTimeout(() => {
                            if (aiModelType === 'local-lfm') {
                              loadAiLfm2Models();
                            }
                          }, 3000);
                        } catch (error: any) {
                          console.error('LFM2サーバーの起動エラー:', error);
                          alert(`LFM2サーバーの起動に失敗しました: ${error.message || error}`);
                        }
                      }}
                      style={{
                        padding: '6px 12px',
                        backgroundColor: '#3B82F6',
                        color: '#FFFFFF',
                        border: 'none',
                        borderRadius: '4px',
                        cursor: 'pointer',
                        fontSize: '11px',
                        fontWeight: '500',
                        transition: 'all 0.2s',
                      }}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.backgroundColor = '#2563EB';
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.backgroundColor = '#3B82F6';
                      }}
                    >
                      🚀 LFM2サーバーを起動
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
          {availableAiModels.length > 0 && (
            <select
              value={aiSelectedModel}
              onChange={(e) => setAiSelectedModel(e.target.value)}
              disabled={loadingAiLocalModels || loadingAiLfm2Models}
              style={{
                width: '100%',
                padding: '8px 12px',
                border: '1px solid #D1D5DB',
                borderRadius: '6px',
                fontSize: '13px',
                backgroundColor: '#FFFFFF',
                color: '#374151',
                cursor: (loadingAiLocalModels || loadingAiLfm2Models) ? 'not-allowed' : 'pointer',
              }}
            >
              {availableAiModels.map((model) => (
                <option key={model.value} value={model.value}>
                  {model.label}
                </option>
              ))}
            </select>
          )}
        </div>
      )}

      <div style={{ display: 'flex', gap: '24px', width: '100%' }}>
        {/* 目次 */}
        {tableOfContents.length > 0 && !showTableOfContents && (
          <button
            onClick={() => setShowTableOfContents(true)}
            style={{
              position: 'sticky',
              top: '20px',
              alignSelf: 'flex-start',
              padding: '8px 12px',
              backgroundColor: '#F3F4F6',
              color: '#374151',
              border: '1px solid #D1D5DB',
              borderRadius: '8px',
              fontSize: '12px',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              transition: 'all 0.2s',
              height: 'fit-content',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.backgroundColor = '#E5E7EB';
              e.currentTarget.style.borderColor = '#9CA3AF';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.backgroundColor = '#F3F4F6';
              e.currentTarget.style.borderColor = '#D1D5DB';
            }}
            title="目次を表示"
          >
            <span>📑</span>
            <span>目次</span>
          </button>
        )}
        {tableOfContents.length > 0 && showTableOfContents && (
          <aside style={{
            flexShrink: 0,
            width: '280px',
            position: 'sticky',
            top: '20px',
            alignSelf: 'flex-start',
            maxHeight: 'calc(100vh - 40px)',
            overflowY: 'auto',
            backgroundColor: '#F9FAFB',
            padding: '20px',
            borderRadius: '12px',
            border: '1px solid #E5E7EB',
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <h4 style={{
                margin: 0,
                fontSize: '16px',
                fontWeight: '600',
                color: '#1E293B',
                borderBottom: '2px solid #8B5CF6',
                paddingBottom: '8px',
                flex: 1,
              }}>
                📑 目次
              </h4>
              <button
                onClick={() => setShowTableOfContents(false)}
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
                  cursor: 'pointer',
                  opacity: 0.3,
                  transition: 'all 0.2s ease',
                  marginLeft: '8px',
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.backgroundColor = 'rgba(107, 114, 128, 0.08)';
                  e.currentTarget.style.opacity = '0.6';
                  e.currentTarget.style.color = '#6B7280';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.backgroundColor = 'transparent';
                  e.currentTarget.style.opacity = '0.3';
                  e.currentTarget.style.color = '#9CA3AF';
                }}
                title="目次を非表示"
              >
                ✕
              </button>
            </div>
            {renderTableOfContents(tableOfContents)}
          </aside>
        )}

        {/* メインコンテンツ */}
        <div style={{ flex: 1, width: '100%', overflow: 'hidden' }}>
          {currentTabData?.summary ? (
            isEditing ? (
              <textarea
                value={editingContent}
                onChange={(e) => setEditingContent(e.target.value)}
                style={{
                  width: '100%',
                  minHeight: '600px',
                  padding: '16px',
                  fontSize: '14px',
                  fontFamily: 'monospace',
                  border: '1px solid #D1D5DB',
                  borderRadius: '8px',
                  resize: 'vertical',
                  lineHeight: '1.6',
                  color: '#111827',
                  backgroundColor: '#FFFFFF',
                }}
                placeholder="マークダウン形式で入力してください..."
              />
            ) : (
              <>
                <div className="markdown-content markdown-content--numbered" style={{ width: '100%', wordBreak: 'break-word' }}>
                  <ReactMarkdown remarkPlugins={[remarkGfm]} components={customMarkdownComponents()}>
                    {currentTabData.summary}
                  </ReactMarkdown>
                </div>
                {summaryMetadata && (
                  <div style={{ marginTop: '24px', paddingTop: '20px', borderTop: '1px solid #E5E7EB' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
                      <h4 style={{ margin: 0, fontSize: '16px', fontWeight: '600', color: '#111827' }}>
                        AI生成データ
                      </h4>
                      <button
                        onClick={() => setShowGeneratedData(prev => !prev)}
                        style={{
                          padding: '6px 10px',
                          backgroundColor: '#F3F4F6',
                          color: '#374151',
                          border: '1px solid #D1D5DB',
                          borderRadius: '6px',
                          fontSize: '12px',
                          cursor: 'pointer',
                        }}
                      >
                        {showGeneratedData ? '閉じる' : '開く'}
                      </button>
                    </div>
                    {summaryMetadata.summary && (
                      <div style={{ marginBottom: '16px' }}>
                        <h5 style={{ margin: '0 0 8px 0', fontSize: '14px', fontWeight: '600', color: '#374151' }}>
                          要約
                        </h5>
                        <div style={{
                          padding: '12px',
                          backgroundColor: '#F9FAFB',
                          borderRadius: '6px',
                          border: '1px solid #E5E7EB',
                          color: '#111827',
                          lineHeight: '1.6',
                        }}>
                          {summaryMetadata.summary}
                        </div>
                      </div>
                    )}
                    {summaryMetadata.keywords && (
                      <div style={{ marginBottom: '16px' }}>
                        <h5 style={{ margin: '0 0 8px 0', fontSize: '14px', fontWeight: '600', color: '#374151' }}>
                          キーワード ({summaryMetadata.keywords.length}件)
                        </h5>
                        {showGeneratedData && summaryMetadata.keywords.length > 0 && (
                          <div style={{
                            display: 'flex',
                            flexWrap: 'wrap',
                            gap: '6px',
                          }}>
                            {summaryMetadata.keywords.map((keyword, index) => (
                              <span
                                key={index}
                                style={{
                                  padding: '4px 10px',
                                  backgroundColor: '#EFF6FF',
                                  color: '#1E40AF',
                                  borderRadius: '4px',
                                  fontSize: '12px',
                                  border: '1px solid #BFDBFE',
                                }}
                              >
                                {keyword}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                    {summaryMetadata.semantic && (
                      <div style={{ marginBottom: '16px' }}>
                        <h5 style={{ margin: '0 0 12px 0', fontSize: '14px', fontWeight: '600', color: '#374151' }}>
                          セマンティック情報
                        </h5>
                        {showGeneratedData && (summaryMetadata.semantic.category || summaryMetadata.semantic.importance) && (
                          <div style={{
                            display: 'flex',
                            flexWrap: 'wrap',
                            gap: '8px',
                          }}>
                            {summaryMetadata.semantic.category && (
                              <span
                                style={{
                                  padding: '6px 14px',
                                  backgroundColor: '#EFF6FF',
                                  color: '#1E40AF',
                                  borderRadius: '20px',
                                  fontSize: '13px',
                                  fontWeight: '500',
                                  border: '1px solid #BFDBFE',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '6px',
                                }}
                              >
                                <span style={{ fontSize: '12px' }}>📂</span>
                              <span>カテゴリ: {summaryMetadata.semantic.category}</span>
                              </span>
                            )}
                            {summaryMetadata.semantic.importance && (
                              <span
                                style={{
                                  padding: '6px 14px',
                                backgroundColor: summaryMetadata.semantic.importance.toLowerCase() === 'high' ? '#FEE2E2' : 
                                              summaryMetadata.semantic.importance.toLowerCase() === 'medium' ? '#FEF3C7' : '#F3F4F6',
                                color: summaryMetadata.semantic.importance.toLowerCase() === 'high' ? '#DC2626' : 
                                      summaryMetadata.semantic.importance.toLowerCase() === 'medium' ? '#D97706' : '#6B7280',
                                  borderRadius: '20px',
                                  fontSize: '13px',
                                  fontWeight: '500',
                                border: `1px solid ${summaryMetadata.semantic.importance.toLowerCase() === 'high' ? '#FECACA' : 
                                                      summaryMetadata.semantic.importance.toLowerCase() === 'medium' ? '#FDE68A' : '#E5E7EB'}`,
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '6px',
                                }}
                              >
                                <span style={{ fontSize: '12px' }}>⭐</span>
                              <span>重要度: {summaryMetadata.semantic.importance === 'high' ? '高' : 
                                            summaryMetadata.semantic.importance === 'medium' ? '中' : 
                                            summaryMetadata.semantic.importance === 'low' ? '低' : 
                                            summaryMetadata.semantic.importance}</span>
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                    {showGeneratedData && (summaryMetadata.entities?.length || summaryMetadata.relations?.length) && (
                      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginBottom: '12px' }}>
                        <button
                          onClick={() => setAiGraphViewMode('list')}
                          style={{
                            padding: '6px 12px',
                            borderRadius: '6px',
                            fontSize: '12px',
                            fontWeight: 600,
                            border: '1px solid #E5E7EB',
                            backgroundColor: aiGraphViewMode === 'list' ? '#3B82F6' : '#F3F4F6',
                            color: aiGraphViewMode === 'list' ? '#FFFFFF' : '#6B7280',
                            cursor: 'pointer',
                          }}
                        >
                          リスト表示
                        </button>
                        <button
                          onClick={() => setAiGraphViewMode('graph2d')}
                          style={{
                            padding: '6px 12px',
                            borderRadius: '6px',
                            fontSize: '12px',
                            fontWeight: 600,
                            border: '1px solid #E5E7EB',
                            backgroundColor: aiGraphViewMode === 'graph2d' ? '#3B82F6' : '#F3F4F6',
                            color: aiGraphViewMode === 'graph2d' ? '#FFFFFF' : '#6B7280',
                            cursor: 'pointer',
                          }}
                        >
                          2D表示
                        </button>
                      </div>
                    )}
                    {showGeneratedData && aiGraphViewMode === 'graph2d' && (summaryMetadata.entities?.length || summaryMetadata.relations?.length) && (
                      <div style={{ marginBottom: '16px' }}>
                        <h5 style={{ margin: '0 0 8px 0', fontSize: '14px', fontWeight: '600', color: '#374151' }}>
                          エンティティ/リレーション（2D表示）
                        </h5>
                        <div style={{ height: '360px', border: '1px solid #E5E7EB', borderRadius: '8px', overflow: 'hidden', backgroundColor: '#FFFFFF' }}>
                          <KnowledgeGraph2D
                            entities={recoveryGraphData.entities}
                            relations={recoveryGraphData.relations}
                            isLoading={false}
                            height={360}
                            maxNodes={600}
                            onEntityClick={() => {}}
                            highlightedEntityId={null}
                            highlightedRelationId={null}
                          />
                        </div>
                      </div>
                    )}
                    {!(showGeneratedData && aiGraphViewMode === 'graph2d') && summaryMetadata.entities && (
                      <div style={{ marginBottom: '16px' }}>
                        <h5 style={{ margin: '0 0 8px 0', fontSize: '14px', fontWeight: '600', color: '#374151' }}>
                          エンティティ ({summaryMetadata.entities.length}件)
                        </h5>
                        {showGeneratedData && summaryMetadata.entities.length > 0 && (
                          <div style={{
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '8px',
                            padding: '12px',
                            backgroundColor: '#F9FAFB',
                            borderRadius: '6px',
                            border: '1px solid #E5E7EB',
                          }}>
                            {summaryMetadata.entities.map((entity, index) => (
                              <div
                                key={index}
                                style={{
                                  display: 'flex',
                                  flexWrap: 'wrap',
                                  gap: '6px',
                                  alignItems: 'center',
                                  padding: '8px 10px',
                                  backgroundColor: '#FFFFFF',
                                  borderRadius: '8px',
                                  border: '1px solid #E5E7EB',
                                }}
                              >
                                <span
                                  style={{
                                    padding: '4px 10px',
                                    backgroundColor: '#DBEAFE',
                                    color: '#1D4ED8',
                                    borderRadius: '999px',
                                    fontSize: '12px',
                                    fontWeight: '600',
                                    border: '1px solid #BFDBFE',
                                  }}
                                >
                                  {entity.name}
                                </span>
                                <span
                                  style={{
                                    padding: '4px 10px',
                                    backgroundColor: '#F3F4F6',
                                    color: '#374151',
                                    borderRadius: '999px',
                                    fontSize: '12px',
                                    border: '1px solid #E5E7EB',
                                  }}
                                >
                                  {entity.type || 'タイプ未設定'}
                                </span>
                                {entity.aliases && entity.aliases.length > 0 && entity.aliases.map((alias, aliasIndex) => (
                                  <span
                                    key={aliasIndex}
                                    style={{
                                      padding: '4px 10px',
                                      backgroundColor: '#ECFDF3',
                                      color: '#047857',
                                      borderRadius: '999px',
                                      fontSize: '12px',
                                      border: '1px solid #A7F3D0',
                                    }}
                                  >
                                    別名: {alias}
                                  </span>
                                ))}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                    {!(showGeneratedData && aiGraphViewMode === 'graph2d') && summaryMetadata.relations && (
                      <div style={{ marginBottom: '16px' }}>
                        <h5 style={{ margin: '0 0 8px 0', fontSize: '14px', fontWeight: '600', color: '#374151' }}>
                          リレーション ({summaryMetadata.relations.length}件)
                        </h5>
                        {showGeneratedData && summaryMetadata.relations.length > 0 && (
                          <div style={{
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '8px',
                            padding: '12px',
                            backgroundColor: '#F9FAFB',
                            borderRadius: '6px',
                            border: '1px solid #E5E7EB',
                          }}>
                            {summaryMetadata.relations.map((relation, index) => (
                              <div
                                key={index}
                                style={{
                                  display: 'flex',
                                  flexWrap: 'wrap',
                                  gap: '6px',
                                  alignItems: 'center',
                                  padding: '8px 10px',
                                  backgroundColor: '#FFFFFF',
                                  borderRadius: '8px',
                                  border: '1px solid #E5E7EB',
                                }}
                              >
                                <span
                                  style={{
                                    padding: '4px 10px',
                                    backgroundColor: '#DBEAFE',
                                    color: '#1D4ED8',
                                    borderRadius: '999px',
                                    fontSize: '12px',
                                    fontWeight: '600',
                                    border: '1px solid #BFDBFE',
                                  }}
                                >
                                  {relation.from}
                                </span>
                                <span
                                  style={{
                                    padding: '4px 10px',
                                    backgroundColor: '#FEF3C7',
                                    color: '#B45309',
                                    borderRadius: '999px',
                                    fontSize: '12px',
                                    border: '1px solid #FDE68A',
                                  }}
                                >
                                  {relation.type || '関係未設定'}
                                </span>
                                <span style={{ fontSize: '12px', color: '#9CA3AF' }}>→</span>
                                <span
                                  style={{
                                    padding: '4px 10px',
                                    backgroundColor: '#ECFDF3',
                                    color: '#047857',
                                    borderRadius: '999px',
                                    fontSize: '12px',
                                    fontWeight: '600',
                                    border: '1px solid #A7F3D0',
                                  }}
                                >
                                  {relation.to}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </>
            )
          ) : (
          <div style={{
            padding: '40px',
            textAlign: 'center',
            backgroundColor: '#F9FAFB',
            borderRadius: '12px',
            border: '1px dashed #D1D5DB',
          }}>
            <p style={{ color: '#64748B', fontStyle: 'italic', fontSize: '16px', fontWeight: '500', marginBottom: '16px' }}>
              復旧手順書がありません。
            </p>
            {hasQALogs ? (
              <p style={{ color: '#6B7280', fontSize: '14px' }}>
                「AIで復旧手順書を生成」ボタンをクリックして、詳細ログのQA情報から復旧手順書を自動生成してください。
              </p>
            ) : (
              <p style={{ color: '#6B7280', fontSize: '14px' }}>
                まず詳細ログタブでQA情報を追加してください。
              </p>
            )}
          </div>
          )}
        </div>
      </div>

      <style>{`
        @keyframes spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
      `}</style>

      <DeleteConfirmModal
        isOpen={showDeleteModal}
        onClose={() => setShowDeleteModal(false)}
        onConfirm={handleResetSummary}
        title="復旧手順の内容を削除"
        message="復旧手順の内容を削除しますか？この操作は取り消せません。"
      />
      <AIGenerationProgressModal
        isOpen={showProgressModal}
        currentStep={currentStep}
        currentChunk={currentChunk}
        totalChunks={totalChunks}
        totalQACount={totalQACount}
        currentChunkQACount={currentChunkQACount}
        generationType="recovery"
        parallelEnabled={parallelEnabled}
        maxConcurrency={maxConcurrency}
      />
    </div>
  );
}

