'use client';

import React, { useState, useEffect, useCallback, useImperativeHandle, forwardRef } from 'react';
import type { TabType, MonthContent, IncidentLogData, QAInfo } from '../types';
import { useQAParser } from '../hooks/useQAParser';
import { formatDateTimeForDisplay } from '../utils/dateTimeUtils';
import { getAvailableOllamaModels } from '@/lib/pageGeneration';
import { getAvailableLFM2Models } from '@/lib/localModel/getAvailableLFM2Models';
import { GPT_MODELS, GEMINI_MODELS, CLAUDE_MODELS } from '@/components/AIAssistantPanel/constants';
import DeleteItemConfirmModal from './modals/DeleteItemConfirmModal';
import BulkAddQAModal from './modals/BulkAddQAModal';

type ModelType = 'gpt' | 'local' | 'local-lfm' | 'gemini' | 'claude';

interface DetailLogSectionProps {
  activeTab: TabType;
  activeSection: string;
  currentTabData: MonthContent | undefined;
  monthContents: IncidentLogData;
  onSetMonthContents: (contents: IncidentLogData) => void;
  onSetHasUnsavedChanges: (hasChanges: boolean) => void;
  organizationId: string;
  incidentId: string;
  onSave: () => Promise<void>;
  onAddItem?: () => void; // 追加ボタンが押されたときのコールバック
  onSetActiveSection?: (sectionId: string) => void; // アクティブセクションを設定
}

export interface DetailLogSectionRef {
  openAddModal: () => void;
}

const DetailLogSection = forwardRef<DetailLogSectionRef, DetailLogSectionProps>(({
  activeTab,
  activeSection,
  currentTabData,
  monthContents,
  onSetMonthContents,
  onSetHasUnsavedChanges,
  organizationId,
  incidentId,
  onSave,
  onAddItem,
  onSetActiveSection,
}, ref) => {
  const { isParsing, parseQAInfo } = useQAParser();
  const [isGeneratingMetadata, setIsGeneratingMetadata] = useState(false);
  const [showQAParseModal, setShowQAParseModal] = useState(false);
  const [qaInputText, setQaInputText] = useState('');
  const [qaContentText, setQaContentText] = useState('');
  const [isAddingNewItem, setIsAddingNewItem] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [showBulkAddModal, setShowBulkAddModal] = useState(false);
  const [isNewItemMode, setIsNewItemMode] = useState(false); // 新規作成モードかどうか
  const [isManualEditMode, setIsManualEditMode] = useState(false);
  const [isGeneratingEntitiesRelations, setIsGeneratingEntitiesRelations] = useState(false);
  const [isEditingEntities, setIsEditingEntities] = useState(false);
  const [isEditingRelations, setIsEditingRelations] = useState(false);
  const [entityDrafts, setEntityDrafts] = useState<QAInfo['entities']>([]);
  const [relationDrafts, setRelationDrafts] = useState<QAInfo['relations']>([]);
  const [previewData, setPreviewData] = useState<{
    qaInfo: any;
    title: string;
    originalText: string;
    metadata: any;
  } | null>(null);
  
  // AIモデル選択関連
  const [aiModelType, setAiModelType] = useState<ModelType>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('qaParseModelType');
      return (saved as ModelType) || 'gpt';
    }
    return 'gpt';
  });
  const [aiSelectedModel, setAiSelectedModel] = useState(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('qaParseSelectedModel');
      return saved || 'gpt-5-mini';
    }
    return 'gpt-5-mini';
  });
  const [aiLocalModels, setAiLocalModels] = useState<Array<{ value: string; label: string }>>([]);
  const [aiLfm2Models, setAiLfm2Models] = useState<Array<{ value: string; label: string }>>([]);
  const [loadingAiLocalModels, setLoadingAiLocalModels] = useState(false);
  const [loadingAiLfm2Models, setLoadingAiLfm2Models] = useState(false);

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
            if (tag === 'latest') {
              label = `${spacedName} (Latest)`;
            } else {
              const formattedTag = tag.replace(/(\d)([a-z])/g, (match, num, letter) => `${num}${letter.toUpperCase()}`);
              label = `${spacedName} ${formattedTag}`;
            }
          } else {
            label = model.name.charAt(0).toUpperCase() + model.name.slice(1);
          }
          return { value: model.name, label };
        });
        setAiLocalModels(formattedModels);
        if (formattedModels.length > 0 && !aiSelectedModel.startsWith('gpt') && !aiSelectedModel.startsWith('gemini') && !aiSelectedModel.startsWith('claude')) {
          setAiSelectedModel(formattedModels[0].value);
        }
      } else {
        setAiLocalModels([]);
      }
    } catch (error) {
      console.error('ローカルモデルの取得エラー:', error);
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
        const formattedModels = models.map(model => ({
          value: model.model,
          label: model.name,
        }));
        setAiLfm2Models(formattedModels);
        if (formattedModels.length > 0 && !aiSelectedModel.startsWith('gpt') && !aiSelectedModel.startsWith('gemini') && !aiSelectedModel.startsWith('claude')) {
          setAiSelectedModel(formattedModels[0].value);
        }
      } else {
        setAiLfm2Models([]);
      }
    } catch (error) {
      console.error('LFM2モデルの取得エラー:', error);
      setAiLfm2Models([]);
    } finally {
      setLoadingAiLfm2Models(false);
    }
  }, [aiSelectedModel]);

  // モデルタイプに応じてモデルを読み込む
  useEffect(() => {
    if (aiModelType === 'local' && showQAParseModal) {
      loadAiLocalModels();
    } else if (aiModelType === 'local-lfm' && showQAParseModal) {
      loadAiLfm2Models();
    }
  }, [aiModelType, showQAParseModal, loadAiLocalModels, loadAiLfm2Models]);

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
      localStorage.setItem('qaParseModelType', aiModelType);
    }
  }, [aiModelType]);
  
  useEffect(() => {
    if (aiSelectedModel) {
      localStorage.setItem('qaParseSelectedModel', aiSelectedModel);
    }
  }, [aiSelectedModel]);

  // 親コンポーネントから呼び出せるようにする
  useImperativeHandle(ref, () => ({
    openAddModal: () => {
      setIsNewItemMode(true); // 新規作成モードに設定
      setIsManualEditMode(false);
      setShowQAParseModal(true);
      setQaInputText('');
      setQaContentText('');
      setPreviewData(null);
    },
  }));

  const buildQaInfoText = (qaInfo?: QAInfo) => {
    if (!qaInfo) return '';
    const lines = [
      qaInfo.type && `タイプ\t\t${qaInfo.type}`,
      qaInfo.creator && `作成者\t\t${qaInfo.creator}`,
      qaInfo.createdDate && `作成日\t\t${qaInfo.createdDate}`,
      qaInfo.completedDate && `作成完了日\t\t${qaInfo.completedDate}`,
      qaInfo.lastUpdater && `最終更新者\t\t${qaInfo.lastUpdater}`,
      qaInfo.lastUpdatedDate && `最終更新日\t\t${qaInfo.lastUpdatedDate}`,
      qaInfo.status && `ステータス\t\t${qaInfo.status}`,
      qaInfo.attachment && `添付\t\t${qaInfo.attachment}`,
    ].filter(Boolean);
    return lines.join('\n');
  };

  const parseQaInfoText = (text: string, base: QAInfo): QAInfo => {
    const updated: QAInfo = { ...base };
    const lines = text.split('\n').map(line => line.trim()).filter(Boolean);
    const mappings: Array<{ label: string; key: keyof QAInfo }> = [
      { label: 'タイプ', key: 'type' },
      { label: '作成者', key: 'creator' },
      { label: '作成日', key: 'createdDate' },
      { label: '作成完了日', key: 'completedDate' },
      { label: '最終更新者', key: 'lastUpdater' },
      { label: '最終更新日', key: 'lastUpdatedDate' },
      { label: 'ステータス', key: 'status' },
      { label: '添付', key: 'attachment' },
    ];
    lines.forEach((line) => {
      const match = mappings.find(({ label }) => line.startsWith(label));
      if (!match) return;
      const value = line
        .replace(`${match.label}`, '')
        .replace(/[:：\t]/g, ' ')
        .trim();
      if (value) {
        updated[match.key] = value;
      }
    });
    return updated;
  };

  // QA情報を解析してプレビュー表示
  const handleParseQA = async () => {
    if (!qaInputText.trim()) {
      alert('QA情報を入力してください');
      return;
    }

    if (!qaContentText.trim()) {
      alert('QA内容は必須です。入力してください。');
      return;
    }

    try {
      setIsGeneratingMetadata(true);
      setPreviewData(null); // プレビューをクリア
      
      const qaInfo = await parseQAInfo(qaInputText, aiModelType, aiSelectedModel);
      
      // 原文を結合（QA情報 + QA内容）
      const originalText = `${qaInputText}\n\n${qaContentText}`;
      
      // タイトルを作成（QA情報のタイプまたはQA内容の最初の部分）
      const title = qaInfo.type || qaContentText.substring(0, 50) || '新しいQA';
      
      // AIで要約とキーワードのみを生成
      const {
        generateTopicMetadata,
      } = await import('@/lib/topicMetadataGeneration');
      
      const metadata = await generateTopicMetadata(title, qaContentText, aiSelectedModel);
      
      // プレビューデータを設定
      setPreviewData({
        qaInfo,
        title,
        originalText,
        metadata,
      });
    } catch (error: any) {
      console.error('QA情報解析エラー:', error);
      alert(`QA情報の解析に失敗しました: ${error.message || '不明なエラー'}`);
    } finally {
      setIsGeneratingMetadata(false);
    }
  };

  // 一括登録処理
  const handleBulkSave = async (qaBlocks: Array<{
    id: string;
    rawText: string;
    qaInfo?: QAInfo;
    qaContent?: string;
    summary?: string;
    keywords?: string[];
    isSelected: boolean;
    isEditing: boolean;
  }>) => {
    try {
      const updated = { ...monthContents };
      if (!updated[activeTab] || typeof updated[activeTab] === 'string') {
        updated[activeTab] = { summary: '', summaryId: '', items: [] };
      }
      const tabData = updated[activeTab] as MonthContent;
      
      const { generateUniqueId } = await import('@/lib/orgApi');
      
      for (const block of qaBlocks) {
        if (!block.qaInfo || !block.qaContent) continue;
        
        const qaInfoWithGenerated: QAInfo = {
          ...block.qaInfo,
          qaContent: block.qaContent,
          originalText: block.rawText,
          summary: block.summary,
          keywords: block.keywords,
          semantic: block.qaInfo?.semantic || {
            category: undefined,
            importance: undefined,
          },
        };
        
        // タイトルを作成（QA情報のタイプまたはQA内容の最初の部分）
        const title = block.qaInfo.type || block.qaContent.substring(0, 50) || '新しいQA';
        
        // 新しいアイテムを作成
        const newItemId = generateUniqueId();
        tabData.items.push({
          id: newItemId,
          title,
          content: '',
          qaInfo: qaInfoWithGenerated,
        });
      }
      
      updated[activeTab] = tabData;
      onSetMonthContents(updated);
      onSetHasUnsavedChanges(true);
      
      // 自動保存
      await onSave();
      
      // サマリビューを表示
      if (onSetActiveSection) {
        onSetActiveSection('summary');
      }
    } catch (error: any) {
      console.error('一括登録エラー:', error);
      throw error;
    }
  };

  // プレビューを確認して保存
  const handleSavePreview = async () => {
    if (!previewData) {
      return;
    }

    try {
      const semanticCategory =
        previewData.metadata?.semanticCategory ??
        previewData.qaInfo?.semantic?.category ??
        previewData.qaInfo?.metadata?.semanticCategory;
      const importance =
        previewData.metadata?.importance ??
        previewData.qaInfo?.semantic?.importance ??
        previewData.qaInfo?.metadata?.importance;
      const summary =
        previewData.metadata?.summary ?? previewData.qaInfo?.summary;
      const keywords =
        previewData.metadata?.keywords ?? previewData.qaInfo?.keywords;
      const originalText = qaInputText.trim()
        ? `${qaInputText}\n\n${qaContentText}`.trim()
        : (previewData.qaInfo?.originalText || qaContentText.trim());

      const baseQaInfo = isManualEditMode
        ? parseQaInfoText(qaInputText, previewData.qaInfo || {})
        : previewData.qaInfo;
      const qaInfoWithGenerated: QAInfo = {
        ...baseQaInfo,
        qaContent: qaContentText.trim(),
        originalText,
        summary,
        keywords,
        metadata: {
          semanticCategory,
          importance,
        },
        semantic: {
          category: semanticCategory,
          importance,
        },
        // エンティティとリレーションは後で生成
        entities: isManualEditMode ? baseQaInfo?.entities : undefined,
        relations: isManualEditMode ? baseQaInfo?.relations : undefined,
      };
      
      // 現在のアイテムを取得
      const updated = { ...monthContents };
      if (!updated[activeTab] || typeof updated[activeTab] === 'string') {
        updated[activeTab] = { summary: '', summaryId: '', items: [] };
      }
      const tabData = updated[activeTab] as MonthContent;
      
      // 新しいアイテムIDを生成
      const { generateUniqueId } = await import('@/lib/orgApi');
      const newItemId = generateUniqueId();
      
      // 新規作成モードの場合は常に新規作成、そうでない場合は既存アイテムを更新
      let itemIndex = -1;
      if (!isNewItemMode && activeSection && activeSection !== 'summary') {
        itemIndex = tabData.items.findIndex(item => item.id === activeSection);
      }
      
      if (itemIndex >= 0 && !isNewItemMode) {
        // 既存アイテムを更新（新規作成モードでない場合のみ）
        tabData.items[itemIndex] = {
          ...tabData.items[itemIndex],
          qaInfo: qaInfoWithGenerated,
        };
      } else {
        // 新規アイテムを作成
        tabData.items.push({
          id: newItemId,
          title: previewData.title,
          content: '',
          qaInfo: qaInfoWithGenerated,
        });
      }
      
      updated[activeTab] = tabData;
      onSetMonthContents(updated);
      onSetHasUnsavedChanges(true);
      
      // 自動保存
      await onSave();
      
      setQaInputText('');
      setQaContentText('');
      setPreviewData(null);
      setIsNewItemMode(false); // 新規作成モードをリセット
      setIsManualEditMode(false);
      setShowQAParseModal(false);
      alert('QA情報を保存しました');
      
      // 新規作成の場合は、そのアイテムを選択状態にする
      if (itemIndex < 0 && onSetActiveSection) {
        onSetActiveSection(newItemId);
      }
    } catch (error: any) {
      console.error('QA情報保存エラー:', error);
      alert(`QA情報の保存に失敗しました: ${error.message || '不明なエラー'}`);
    }
  };

  // 現在のアイテムのQA情報を取得
  const currentItem = currentTabData?.items.find(item => item.id === activeSection);
  const currentQAInfo = currentItem?.qaInfo;

  useEffect(() => {
    setIsEditingEntities(false);
    setIsEditingRelations(false);
  }, [activeSection, activeTab]);

  useEffect(() => {
    if (!isEditingEntities) {
      setEntityDrafts(
        (currentQAInfo?.entities || []).map(entity => ({
          ...entity,
          aliases: entity.aliases ? [...entity.aliases] : undefined,
        }))
      );
    }
  }, [currentQAInfo?.entities, isEditingEntities]);

  useEffect(() => {
    if (!isEditingRelations) {
      setRelationDrafts(
        (currentQAInfo?.relations || []).map(relation => ({ ...relation }))
      );
    }
  }, [currentQAInfo?.relations, isEditingRelations]);

  const updateCurrentQAInfo = useCallback(async (partial: Partial<QAInfo>) => {
    if (!currentItem || !activeSection) return;
    const updated = { ...monthContents };
    if (!updated[activeTab] || typeof updated[activeTab] === 'string') {
      return;
    }
    const tabData = updated[activeTab] as MonthContent;
    const itemIndex = tabData.items.findIndex(item => item.id === activeSection);
    if (itemIndex === -1) return;

    const updatedItem = { ...tabData.items[itemIndex] };
    updatedItem.qaInfo = { ...updatedItem.qaInfo, ...partial };
    tabData.items[itemIndex] = updatedItem;
    updated[activeTab] = tabData;

    onSetMonthContents(updated);
    onSetHasUnsavedChanges(true);
    await onSave();
  }, [activeSection, activeTab, currentItem, monthContents, onSave, onSetHasUnsavedChanges, onSetMonthContents]);

  const handleSaveEntities = async () => {
    if (!currentQAInfo) return;
    const cleanedEntities = (entityDrafts || [])
      .map(entity => ({
        name: (entity?.name || '').trim(),
        type: (entity?.type || '').trim(),
        aliases: (entity?.aliases || []).map(alias => alias.trim()).filter(Boolean),
        metadata: entity?.metadata,
      }))
      .filter(entity => entity.name && entity.type);

    await updateCurrentQAInfo({
      entities: cleanedEntities.length > 0 ? cleanedEntities : undefined,
    });
    setIsEditingEntities(false);
  };

  const handleSaveRelations = async () => {
    if (!currentQAInfo) return;
    const cleanedRelations = (relationDrafts || [])
      .map(relation => ({
        from: (relation?.from || '').trim(),
        to: (relation?.to || '').trim(),
        type: (relation?.type || '').trim(),
        metadata: relation?.metadata,
      }))
      .filter(relation => relation.from && relation.to && relation.type);

    await updateCurrentQAInfo({
      relations: cleanedRelations.length > 0 ? cleanedRelations : undefined,
    });
    setIsEditingRelations(false);
  };
  const handleOpenManualEdit = () => {
    if (!currentItem?.qaInfo) {
      alert('編集するQA情報が見つかりません。');
      return;
    }
    setIsNewItemMode(false);
    setIsManualEditMode(true);
    setShowQAParseModal(true);
    const qaInfoText = buildQaInfoText(currentItem.qaInfo);
    const qaContent = currentItem.qaInfo.qaContent || '';
    setQaInputText(qaInfoText);
    setQaContentText(qaContent);
    setPreviewData({
      qaInfo: currentItem.qaInfo,
      title: currentItem.title || currentItem.qaInfo.type || qaContent.substring(0, 50) || 'QA',
      originalText: currentItem.qaInfo.originalText || `${qaInfoText}\n\n${qaContent}`.trim(),
      metadata: {
        summary: currentItem.qaInfo.summary,
        keywords: currentItem.qaInfo.keywords,
        semanticCategory: currentItem.qaInfo.semantic?.category ?? currentItem.qaInfo.metadata?.semanticCategory,
        importance: currentItem.qaInfo.semantic?.importance ?? currentItem.qaInfo.metadata?.importance,
      },
    });
  };

  // アイテムを削除
  const handleDeleteItem = useCallback(async () => {
    if (!activeSection || activeSection === 'summary' || !currentItem) {
      return;
    }

    const updated = { ...monthContents };
    if (!updated[activeTab] || typeof updated[activeTab] === 'string') {
      return;
    }
    const tabData = updated[activeTab] as MonthContent;
    
    // アイテムを削除
    tabData.items = tabData.items.filter(item => item.id !== activeSection);
    updated[activeTab] = tabData;
    
    onSetMonthContents(updated);
    onSetHasUnsavedChanges(true);
    
    // 自動保存
    await onSave();
    
    // サマリセクションに戻る
    if (onSetActiveSection) {
      onSetActiveSection('summary');
    }
    
    setShowDeleteModal(false);
    alert('QA情報を削除しました');
  }, [activeSection, currentItem, activeTab, monthContents, onSetMonthContents, onSetHasUnsavedChanges, onSave, onSetActiveSection]);

  // サマリ表示（全QA情報の一覧）
  const isSummaryView = activeSection === 'summary' || activeSection === currentTabData?.summaryId;
  const allQAItems = currentTabData?.items?.filter(item => item.qaInfo) || [];
  const [expandedQAItems, setExpandedQAItems] = useState<Set<string>>(new Set());
  const [selectedQAItems, setSelectedQAItems] = useState<Set<string>>(new Set());
  const [showBulkDeleteModal, setShowBulkDeleteModal] = useState(false);
  
  // QAアイテムの開閉を切り替え
  const toggleQAItem = (itemId: string) => {
    setExpandedQAItems(prev => {
      const newSet = new Set(prev);
      if (newSet.has(itemId)) {
        newSet.delete(itemId);
      } else {
        newSet.add(itemId);
      }
      return newSet;
    });
  };

  // QAアイテムの選択を切り替え
  const toggleQAItemSelection = (itemId: string, event?: React.MouseEvent) => {
    if (event) {
      event.stopPropagation();
    }
    setSelectedQAItems(prev => {
      const newSet = new Set(prev);
      if (newSet.has(itemId)) {
        newSet.delete(itemId);
      } else {
        newSet.add(itemId);
      }
      return newSet;
    });
  };

  // 全選択/全解除
  const toggleSelectAll = () => {
    if (selectedQAItems.size === allQAItems.length) {
      setSelectedQAItems(new Set());
    } else {
      setSelectedQAItems(new Set(allQAItems.map(item => item.id)));
    }
  };

  // 一括削除
  const handleBulkDelete = useCallback(async () => {
    if (selectedQAItems.size === 0) {
      alert('削除するQA情報が選択されていません');
      return;
    }

    const updated = { ...monthContents };
    if (!updated[activeTab] || typeof updated[activeTab] === 'string') {
      return;
    }
    const tabData = updated[activeTab] as MonthContent;
    
    // 選択されたアイテムを削除
    const beforeCount = tabData.items.length;
    tabData.items = tabData.items.filter(item => !selectedQAItems.has(item.id));
    const deletedCount = beforeCount - tabData.items.length;
    
    updated[activeTab] = tabData;
    
    onSetMonthContents(updated);
    onSetHasUnsavedChanges(true);
    
    // 自動保存
    await onSave();
    
    // 選択状態をクリア
    setSelectedQAItems(new Set());
    setShowBulkDeleteModal(false);
    
    alert(`${deletedCount}件のQA情報を削除しました`);
  }, [selectedQAItems, activeTab, monthContents, onSetMonthContents, onSetHasUnsavedChanges, onSave]);

  return (
    <div>
      {/* サマリ表示（全QA情報の一覧） */}
      {isSummaryView && (
        <div style={{ marginBottom: '32px' }}>
          <div style={{ 
            display: 'flex', 
            justifyContent: 'space-between', 
            alignItems: 'center',
            marginBottom: '24px',
          }}>
            <h3 style={{ margin: 0, fontSize: '20px', fontWeight: '600', color: '#111827' }}>
              やり取り履歴
            </h3>
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
              <button
                onClick={() => setShowBulkAddModal(true)}
                style={{
                  padding: '8px 16px',
                  backgroundColor: '#10B981',
                  color: '#FFFFFF',
                  border: 'none',
                  borderRadius: '8px',
                  fontSize: '13px',
                  fontWeight: '500',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                }}
              >
                <span>📋</span>
                <span>一括登録</span>
              </button>
              <button
                onClick={() => {
                  if (selectedQAItems.size === 0) {
                    alert('削除するQA情報を選択してください');
                    return;
                  }
                  setShowBulkDeleteModal(true);
                }}
                disabled={selectedQAItems.size === 0}
                style={{
                  padding: '8px 16px',
                  backgroundColor: selectedQAItems.size === 0 ? '#D1D5DB' : '#EF4444',
                  color: '#FFFFFF',
                  border: 'none',
                  borderRadius: '8px',
                  fontSize: '13px',
                  fontWeight: '500',
                  cursor: selectedQAItems.size === 0 ? 'not-allowed' : 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  opacity: selectedQAItems.size === 0 ? 0.6 : 1,
                }}
              >
                <span>🗑️</span>
                <span>一括削除 {selectedQAItems.size > 0 && `(${selectedQAItems.size})`}</span>
              </button>
            </div>
          </div>
          
          {allQAItems.length === 0 ? (
            <div style={{
              padding: '40px',
              textAlign: 'center',
              backgroundColor: '#F9FAFB',
              borderRadius: '12px',
              border: '1px dashed #D1D5DB',
              color: '#6B7280',
            }}>
              QA情報が登録されていません。「AIでQA情報を解析」ボタンから追加してください。
            </div>
          ) : (
            <div style={{
              border: '1px solid #E5E7EB',
              borderRadius: '12px',
              overflow: 'hidden',
              backgroundColor: '#FFFFFF',
            }}>
              <table style={{
                width: '100%',
                borderCollapse: 'collapse',
              }}>
                <thead>
                  <tr style={{ backgroundColor: '#F9FAFB' }}>
                    <th style={{
                      padding: '16px',
                      textAlign: 'center',
                      fontWeight: '600',
                      color: '#374151',
                      fontSize: '14px',
                      borderBottom: '2px solid #E5E7EB',
                      borderRight: '1px solid #E5E7EB',
                      width: '50px',
                    }}>
                      <input
                        type="checkbox"
                        checked={allQAItems.length > 0 && selectedQAItems.size === allQAItems.length}
                        onChange={toggleSelectAll}
                        onClick={(e) => e.stopPropagation()}
                        style={{
                          cursor: 'pointer',
                          width: '18px',
                          height: '18px',
                        }}
                      />
                    </th>
                    <th style={{
                      padding: '16px',
                      textAlign: 'left',
                      fontWeight: '600',
                      color: '#374151',
                      fontSize: '14px',
                      borderBottom: '2px solid #E5E7EB',
                      borderRight: '1px solid #E5E7EB',
                      width: '35%',
                    }}>
                      QA情報
                    </th>
                    <th style={{
                      padding: '16px',
                      textAlign: 'left',
                      fontWeight: '600',
                      color: '#374151',
                      fontSize: '14px',
                      borderBottom: '2px solid #E5E7EB',
                      width: '65%',
                    }}>
                      QA内容
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {allQAItems.map((item, index) => {
                    const isExpanded = expandedQAItems.has(item.id);
                    return (
                      <React.Fragment key={item.id}>
                        {/* ヘッダー行（クリック可能） */}
                        <tr 
                          style={{
                            borderBottom: '1px solid #E5E7EB',
                            cursor: 'pointer',
                            backgroundColor: isExpanded ? '#F0F9FF' : selectedQAItems.has(item.id) ? '#FEF3C7' : '#FFFFFF',
                            transition: 'background-color 0.2s ease',
                          }}
                          onClick={() => toggleQAItem(item.id)}
                          onMouseEnter={(e) => {
                            if (!isExpanded) {
                              e.currentTarget.style.backgroundColor = selectedQAItems.has(item.id) ? '#FDE68A' : '#F9FAFB';
                            }
                          }}
                          onMouseLeave={(e) => {
                            if (!isExpanded) {
                              e.currentTarget.style.backgroundColor = selectedQAItems.has(item.id) ? '#FEF3C7' : '#FFFFFF';
                            }
                          }}
                        >
                          {/* チェックボックス列 */}
                          <td 
                            style={{
                              padding: '16px',
                              textAlign: 'center',
                              backgroundColor: 'transparent',
                              borderRight: '1px solid #E5E7EB',
                              verticalAlign: 'middle',
                            }}
                            onClick={(e) => toggleQAItemSelection(item.id, e)}
                          >
                            <input
                              type="checkbox"
                              checked={selectedQAItems.has(item.id)}
                              onChange={() => {}}
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleQAItemSelection(item.id, e);
                              }}
                              style={{
                                cursor: 'pointer',
                                width: '18px',
                                height: '18px',
                              }}
                            />
                          </td>
                          {/* 左側：QA情報（簡易表示） */}
                          <td style={{
                            padding: '16px 20px',
                            backgroundColor: 'transparent',
                            borderRight: '1px solid #E5E7EB',
                            verticalAlign: 'middle',
                          }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                              <span style={{
                                fontSize: '16px',
                                transition: 'transform 0.2s ease',
                                transform: isExpanded ? 'rotate(90deg)' : 'rotate(0deg)',
                                display: 'inline-block',
                              }}>
                                ▶
                              </span>
                              <div style={{ flex: 1 }}>
                                <div style={{ fontSize: '14px', fontWeight: '600', color: '#111827', marginBottom: '4px' }}>
                                  {item.qaInfo?.type || item.title || 'QA情報'}
                                </div>
                                <div style={{ fontSize: '12px', color: '#6B7280' }}>
                                  {item.qaInfo?.createdDate && `作成日: ${formatDateTimeForDisplay(item.qaInfo.createdDate)}`}
                                  {item.qaInfo?.status && ` | ステータス: ${item.qaInfo.status}`}
                                </div>
                              </div>
                            </div>
                          </td>
                          
                          {/* 右側：要約（簡易表示） */}
                          <td style={{
                            padding: '16px 20px',
                            verticalAlign: 'middle',
                          }}>
                            {item.qaInfo?.summary ? (
                              <div style={{
                                fontSize: '14px',
                                color: '#111827',
                                lineHeight: '1.6',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                display: '-webkit-box',
                                WebkitLineClamp: isExpanded ? 'none' : 2,
                                WebkitBoxOrient: 'vertical',
                              }}>
                                {item.qaInfo.summary}
                              </div>
                            ) : (
                              <div style={{ fontSize: '14px', color: '#9CA3AF', fontStyle: 'italic' }}>
                                要約なし
                              </div>
                            )}
                          </td>
                        </tr>
                        
                        {/* 詳細行（展開時のみ表示） */}
                        {isExpanded && (
                          <tr style={{
                            borderBottom: index < allQAItems.length - 1 ? '1px solid #E5E7EB' : 'none',
                            backgroundColor: '#FAFBFC',
                          }}>
                            {/* チェックボックス列（空） */}
                            <td style={{
                              padding: '20px',
                              backgroundColor: '#F9FAFB',
                              borderRight: '1px solid #E5E7EB',
                              verticalAlign: 'top',
                              width: '50px',
                            }}>
                            </td>
                            {/* 左側：QA情報（詳細） */}
                            <td style={{
                              padding: '20px',
                              backgroundColor: '#F9FAFB',
                              borderRight: '1px solid #E5E7EB',
                              verticalAlign: 'top',
                            }}>
                              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                                {item.qaInfo?.type && (
                                  <div>
                                    <div style={{ fontSize: '12px', fontWeight: '600', color: '#6B7280', marginBottom: '4px' }}>
                                      タイプ
                                    </div>
                                    <div style={{ fontSize: '14px', color: '#111827' }}>
                                      {item.qaInfo.type}
                                    </div>
                                  </div>
                                )}
                                {item.qaInfo?.creator && (
                                  <div>
                                    <div style={{ fontSize: '12px', fontWeight: '600', color: '#6B7280', marginBottom: '4px' }}>
                                      作成者
                                    </div>
                                    <div style={{ fontSize: '14px', color: '#111827' }}>
                                      {item.qaInfo.creator}
                                    </div>
                                  </div>
                                )}
                                {item.qaInfo?.createdDate && (
                                  <div>
                                    <div style={{ fontSize: '12px', fontWeight: '600', color: '#6B7280', marginBottom: '4px' }}>
                                      作成日
                                    </div>
                                    <div style={{ fontSize: '14px', color: '#111827' }}>
                                      {formatDateTimeForDisplay(item.qaInfo.createdDate)}
                                    </div>
                                  </div>
                                )}
                                {item.qaInfo?.completedDate && (
                                  <div>
                                    <div style={{ fontSize: '12px', fontWeight: '600', color: '#6B7280', marginBottom: '4px' }}>
                                      作成完了日
                                    </div>
                                    <div style={{ fontSize: '14px', color: '#111827' }}>
                                      {formatDateTimeForDisplay(item.qaInfo.completedDate)}
                                    </div>
                                  </div>
                                )}
                                {item.qaInfo?.lastUpdater && (
                                  <div>
                                    <div style={{ fontSize: '12px', fontWeight: '600', color: '#6B7280', marginBottom: '4px' }}>
                                      最終更新者
                                    </div>
                                    <div style={{ fontSize: '14px', color: '#111827' }}>
                                      {item.qaInfo.lastUpdater}
                                    </div>
                                  </div>
                                )}
                                {item.qaInfo?.lastUpdatedDate && (
                                  <div>
                                    <div style={{ fontSize: '12px', fontWeight: '600', color: '#6B7280', marginBottom: '4px' }}>
                                      最終更新日
                                    </div>
                                    <div style={{ fontSize: '14px', color: '#111827' }}>
                                      {formatDateTimeForDisplay(item.qaInfo.lastUpdatedDate)}
                                    </div>
                                  </div>
                                )}
                                {item.qaInfo?.status && (
                                  <div>
                                    <div style={{ fontSize: '12px', fontWeight: '600', color: '#6B7280', marginBottom: '4px' }}>
                                      ステータス
                                    </div>
                                    <div style={{ fontSize: '14px', color: '#111827' }}>
                                      {item.qaInfo.status}
                                    </div>
                                  </div>
                                )}
                                {item.qaInfo?.attachment && (
                                  <div>
                                    <div style={{ fontSize: '12px', fontWeight: '600', color: '#6B7280', marginBottom: '4px' }}>
                                      添付
                                    </div>
                                    <div style={{ fontSize: '14px', color: '#111827' }}>
                                      {item.qaInfo.attachment}
                                    </div>
                                  </div>
                                )}
                                {/* 重要度編集 */}
                                <div>
                                  <div style={{ fontSize: '12px', fontWeight: '600', color: '#6B7280', marginBottom: '4px' }}>
                                    重要度
                                  </div>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                    {item.qaInfo?.semantic?.importance ? (
                                      <span
                                        style={{
                                          padding: '4px 10px',
                                          backgroundColor: item.qaInfo.semantic.importance.toLowerCase() === 'high' ? '#FEE2E2' : 
                                                        item.qaInfo.semantic.importance.toLowerCase() === 'medium' ? '#FEF3C7' : '#F3F4F6',
                                          color: item.qaInfo.semantic.importance.toLowerCase() === 'high' ? '#DC2626' : 
                                                item.qaInfo.semantic.importance.toLowerCase() === 'medium' ? '#D97706' : '#6B7280',
                                          borderRadius: '12px',
                                          fontSize: '12px',
                                          fontWeight: '500',
                                          border: `1px solid ${item.qaInfo.semantic.importance.toLowerCase() === 'high' ? '#FECACA' : 
                                                              item.qaInfo.semantic.importance.toLowerCase() === 'medium' ? '#FDE68A' : '#E5E7EB'}`,
                                        }}
                                      >
                                        {item.qaInfo.semantic.importance === 'high' ? '高' : 
                                         item.qaInfo.semantic.importance === 'medium' ? '中' : 
                                         item.qaInfo.semantic.importance === 'low' ? '低' : 
                                         item.qaInfo.semantic.importance}
                                      </span>
                                    ) : (
                                      <span style={{ fontSize: '12px', color: '#9CA3AF' }}>未設定</span>
                                    )}
                                    <select
                                      value={item.qaInfo?.semantic?.importance || ''}
                                      onChange={async (e) => {
                                        if (!e.target.value) return;
                                        
                                        const newImportance = e.target.value;
                                        const updated = { ...monthContents };
                                        if (!updated[activeTab] || typeof updated[activeTab] === 'string') {
                                          return;
                                        }
                                        const tabData = updated[activeTab] as MonthContent;
                                        const itemIndex = tabData.items.findIndex(i => i.id === item.id);
                                        
                                        if (itemIndex === -1) return;
                                        
                                        const updatedItem = { ...tabData.items[itemIndex] };
                                        updatedItem.qaInfo = {
                                          ...updatedItem.qaInfo!,
                                          semantic: {
                                            ...updatedItem.qaInfo!.semantic,
                                            importance: newImportance,
                                          },
                                        };
                                        
                                        tabData.items[itemIndex] = updatedItem;
                                        updated[activeTab] = tabData;
                                        
                                        onSetMonthContents(updated);
                                        onSetHasUnsavedChanges(true);
                                        await onSave();
                                      }}
                                      style={{
                                        padding: '4px 8px',
                                        fontSize: '12px',
                                        border: '1px solid #D1D5DB',
                                        borderRadius: '6px',
                                        backgroundColor: '#FFFFFF',
                                        color: '#374151',
                                        cursor: 'pointer',
                                      }}
                                    >
                                      <option value="">選択してください</option>
                                      <option value="high">高</option>
                                      <option value="medium">中</option>
                                      <option value="low">低</option>
                                    </select>
                                  </div>
                                </div>
                              </div>
                            </td>
                            
                            {/* 右側：QA内容の要約とQA内容 */}
                            <td style={{
                              padding: '20px',
                              verticalAlign: 'top',
                            }}>
                              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                                {/* 要約 */}
                                {item.qaInfo?.summary && (
                                  <div>
                                    <div style={{ fontSize: '12px', fontWeight: '600', color: '#6B7280', marginBottom: '8px' }}>
                                      要約
                                    </div>
                                    <div style={{
                                      padding: '12px',
                                      backgroundColor: '#F0F9FF',
                                      borderRadius: '8px',
                                      border: '1px solid #BAE6FD',
                                      fontSize: '14px',
                                      color: '#111827',
                                      lineHeight: '1.6',
                                    }}>
                                      {item.qaInfo.summary}
                                    </div>
                                  </div>
                                )}
                                
                                {/* QA内容 */}
                                {item.qaInfo?.qaContent && (
                                  <div>
                                    <div style={{ fontSize: '12px', fontWeight: '600', color: '#6B7280', marginBottom: '8px' }}>
                                      QA内容
                                    </div>
                                    <div style={{
                                      padding: '12px',
                                      backgroundColor: '#FFFFFF',
                                      borderRadius: '8px',
                                      border: '1px solid #E5E7EB',
                                      fontSize: '14px',
                                      color: '#111827',
                                      lineHeight: '1.6',
                                      whiteSpace: 'pre-wrap',
                                    }}>
                                      {item.qaInfo.qaContent}
                                    </div>
                                  </div>
                                )}
                              </div>
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* QA情報表示・編集セクション */}
      {currentItem && !isSummaryView && (
        <div style={{ marginBottom: '32px' }}>
          <div style={{ 
            display: 'flex', 
            justifyContent: 'space-between', 
            alignItems: 'center',
            marginBottom: '16px',
          }}>
            <h3 style={{ margin: 0, fontSize: '18px', fontWeight: '600', color: '#111827' }}>
              QA情報
            </h3>
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
              <button
                onClick={() => {
                  setIsManualEditMode(false);
                  setIsNewItemMode(false);
                  setShowQAParseModal(true);
                  setQaInputText('');
                  setQaContentText('');
                  setPreviewData(null);
                }}
                style={{
                  padding: '8px 16px',
                  backgroundColor: '#3B82F6',
                  color: '#FFFFFF',
                  border: 'none',
                  borderRadius: '8px',
                  fontSize: '13px',
                  fontWeight: '500',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                }}
              >
                <span>🤖</span>
                <span>AIでQA情報を解析</span>
              </button>
              <button
                onClick={handleOpenManualEdit}
                style={{
                  padding: '8px 16px',
                  backgroundColor: '#F3F4F6',
                  color: '#374151',
                  border: '1px solid #D1D5DB',
                  borderRadius: '8px',
                  fontSize: '13px',
                  fontWeight: '500',
                  cursor: currentItem?.qaInfo ? 'pointer' : 'not-allowed',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  opacity: currentItem?.qaInfo ? 1 : 0.6,
                }}
                disabled={!currentItem?.qaInfo}
                title="QA情報を編集"
              >
                <span>✏️</span>
                <span>編集</span>
              </button>
              {currentItem && currentItem.qaInfo && (
                <button
                  onClick={async () => {
                    if (!currentItem.qaInfo?.qaContent) {
                      alert('QA内容がありません。エンティティとリレーションを生成するにはQA内容が必要です。');
                      return;
                    }
                    if (isGeneratingEntitiesRelations) {
                      return;
                    }
                    try {
                      setIsGeneratingEntitiesRelations(true);
                      const title = currentItem.title || currentItem.qaInfo.type || 'QA';
                      const {
                        extractEntities,
                        extractRelations,
                      } = await import('@/lib/topicMetadataGeneration');
                      
                      const entities = await extractEntities(title, currentItem.qaInfo.qaContent, aiSelectedModel);
                      const relations = entities.length > 0
                        ? await extractRelations(title, currentItem.qaInfo.qaContent, entities, aiSelectedModel)
                        : [];
                      const entityNameById = new Map(entities.map(entity => [entity.id, entity.name]));
                      
                      // アイテムを更新
                      const updated = { ...monthContents };
                      if (!updated[activeTab] || typeof updated[activeTab] === 'string') {
                        return;
                      }
                      const tabData = updated[activeTab] as MonthContent;
                      const itemIndex = tabData.items.findIndex(item => item.id === activeSection);
                      
                      if (itemIndex >= 0) {
                        tabData.items[itemIndex] = {
                          ...tabData.items[itemIndex],
                          qaInfo: {
                            ...tabData.items[itemIndex].qaInfo,
                            entities: entities.map(e => ({
                              name: e.name,
                              type: e.type,
                              aliases: e.aliases,
                              metadata: e.metadata,
                            })),
                            relations: relations.map(r => ({
                              from: entityNameById.get(r.sourceEntityId) || r.sourceEntityId,
                              to: entityNameById.get(r.targetEntityId) || r.targetEntityId,
                              type: r.relationType,
                              metadata: {
                                description: r.description,
                                confidence: r.confidence,
                                sourceEntityId: r.sourceEntityId,
                                targetEntityId: r.targetEntityId,
                              },
                            })),
                          },
                        };
                        updated[activeTab] = tabData;
                        onSetMonthContents(updated);
                        onSetHasUnsavedChanges(true);
                        await onSave();
                        alert(`エンティティ ${entities.length}件、リレーション ${relations.length}件を生成しました`);
                      }
                    } catch (error: any) {
                      console.error('エンティティ・リレーション生成エラー:', error);
                      alert(`エンティティ・リレーションの生成に失敗しました: ${error.message || '不明なエラー'}`);
                    } finally {
                      setIsGeneratingEntitiesRelations(false);
                    }
                  }}
                  style={{
                    padding: '8px 16px',
                    backgroundColor: isGeneratingEntitiesRelations ? '#9CA3AF' : '#10B981',
                    color: '#FFFFFF',
                    border: 'none',
                    borderRadius: '8px',
                    fontSize: '13px',
                    fontWeight: '500',
                    cursor: isGeneratingEntitiesRelations ? 'not-allowed' : 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    opacity: isGeneratingEntitiesRelations ? 0.8 : 1,
                  }}
                  disabled={isGeneratingEntitiesRelations}
                >
                  <span>{isGeneratingEntitiesRelations ? '⏳' : '🔗'}</span>
                  <span>{isGeneratingEntitiesRelations ? '生成中...' : 'エンティティ・リレーション生成'}</span>
                </button>
              )}
              <button
                onClick={() => setShowDeleteModal(true)}
                style={{
                  padding: '6px 12px',
                  backgroundColor: 'transparent',
                  color: '#6B7280',
                  border: '1px solid #D1D5DB',
                  borderRadius: '6px',
                  fontSize: '12px',
                  fontWeight: '400',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px',
                  transition: 'all 0.2s ease',
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.backgroundColor = '#FEF2F2';
                  e.currentTarget.style.borderColor = '#FCA5A5';
                  e.currentTarget.style.color = '#DC2626';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.backgroundColor = 'transparent';
                  e.currentTarget.style.borderColor = '#D1D5DB';
                  e.currentTarget.style.color = '#6B7280';
                }}
              >
                <span style={{ fontSize: '14px' }}>🗑️</span>
                <span>削除</span>
              </button>
            </div>
          </div>

          {currentQAInfo ? (
            <div style={{
              padding: '0',
              backgroundColor: 'transparent',
              overflow: 'hidden',
            }}>
              <table style={{ 
                width: '100%', 
                borderCollapse: 'collapse',
                border: '1px solid #E5E7EB',
              }}>
                <thead>
                  <tr style={{ backgroundColor: '#F9FAFB' }}>
                    <th style={{ 
                      padding: '12px 16px', 
                      textAlign: 'left', 
                      fontWeight: '600', 
                      color: '#374151',
                      fontSize: '14px',
                      borderBottom: '2px solid #E5E7EB',
                      borderRight: '1px solid #E5E7EB',
                      width: '200px',
                    }}>
                      項目
                    </th>
                    <th style={{ 
                      padding: '12px 16px', 
                      textAlign: 'left', 
                      fontWeight: '600', 
                      color: '#374151',
                      fontSize: '14px',
                      borderBottom: '2px solid #E5E7EB',
                    }}>
                      内容
                    </th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td style={{ 
                      padding: '12px 16px', 
                      fontWeight: '600', 
                      color: '#374151',
                      backgroundColor: '#F9FAFB',
                      borderRight: '1px solid #E5E7EB',
                      borderBottom: '1px solid #E5E7EB',
                    }}>
                      タイプ
                    </td>
                    <td style={{ 
                      padding: '12px 16px', 
                      color: '#111827',
                      borderBottom: '1px solid #E5E7EB',
                    }}>
                      {currentQAInfo.type || '-'}
                    </td>
                  </tr>
                  <tr>
                    <td style={{ 
                      padding: '12px 16px', 
                      fontWeight: '600', 
                      color: '#374151',
                      backgroundColor: '#F9FAFB',
                      borderRight: '1px solid #E5E7EB',
                      borderBottom: '1px solid #E5E7EB',
                    }}>
                      作成者
                    </td>
                    <td style={{ 
                      padding: '12px 16px', 
                      color: '#111827',
                      borderBottom: '1px solid #E5E7EB',
                    }}>
                      {currentQAInfo.creator || '-'}
                    </td>
                  </tr>
                  <tr>
                    <td style={{ 
                      padding: '12px 16px', 
                      fontWeight: '600', 
                      color: '#374151',
                      backgroundColor: '#F9FAFB',
                      borderRight: '1px solid #E5E7EB',
                      borderBottom: '1px solid #E5E7EB',
                    }}>
                      作成日
                    </td>
                    <td style={{ 
                      padding: '12px 16px', 
                      color: '#111827',
                      borderBottom: '1px solid #E5E7EB',
                    }}>
                      {currentQAInfo.createdDate ? formatDateTimeForDisplay(currentQAInfo.createdDate) : '-'}
                    </td>
                  </tr>
                  <tr>
                    <td style={{ 
                      padding: '12px 16px', 
                      fontWeight: '600', 
                      color: '#374151',
                      backgroundColor: '#F9FAFB',
                      borderRight: '1px solid #E5E7EB',
                      borderBottom: '1px solid #E5E7EB',
                    }}>
                      作成完了日
                    </td>
                    <td style={{ 
                      padding: '12px 16px', 
                      color: '#111827',
                      borderBottom: '1px solid #E5E7EB',
                    }}>
                      {currentQAInfo.completedDate ? formatDateTimeForDisplay(currentQAInfo.completedDate) : '-'}
                    </td>
                  </tr>
                  <tr>
                    <td style={{ 
                      padding: '12px 16px', 
                      fontWeight: '600', 
                      color: '#374151',
                      backgroundColor: '#F9FAFB',
                      borderRight: '1px solid #E5E7EB',
                      borderBottom: '1px solid #E5E7EB',
                    }}>
                      最終更新者
                    </td>
                    <td style={{ 
                      padding: '12px 16px', 
                      color: '#111827',
                      borderBottom: '1px solid #E5E7EB',
                    }}>
                      {currentQAInfo.lastUpdater || '-'}
                    </td>
                  </tr>
                  <tr>
                    <td style={{ 
                      padding: '12px 16px', 
                      fontWeight: '600', 
                      color: '#374151',
                      backgroundColor: '#F9FAFB',
                      borderRight: '1px solid #E5E7EB',
                      borderBottom: '1px solid #E5E7EB',
                    }}>
                      最終更新日
                    </td>
                    <td style={{ 
                      padding: '12px 16px', 
                      color: '#111827',
                      borderBottom: '1px solid #E5E7EB',
                    }}>
                      {currentQAInfo.lastUpdatedDate ? formatDateTimeForDisplay(currentQAInfo.lastUpdatedDate) : '-'}
                    </td>
                  </tr>
                  <tr>
                    <td style={{ 
                      padding: '12px 16px', 
                      fontWeight: '600', 
                      color: '#374151',
                      backgroundColor: '#F9FAFB',
                      borderRight: '1px solid #E5E7EB',
                      borderBottom: '1px solid #E5E7EB',
                    }}>
                      ステータス
                    </td>
                    <td style={{ 
                      padding: '12px 16px', 
                      color: '#111827',
                      borderBottom: '1px solid #E5E7EB',
                    }}>
                      {currentQAInfo.status || '-'}
                    </td>
                  </tr>
                  <tr>
                    <td style={{ 
                      padding: '12px 16px', 
                      fontWeight: '600', 
                      color: '#374151',
                      backgroundColor: '#F9FAFB',
                      borderRight: '1px solid #E5E7EB',
                    }}>
                      添付
                    </td>
                    <td style={{ 
                      padding: '12px 16px', 
                      color: '#111827',
                    }}>
                      {currentQAInfo.attachment || '-'}
                    </td>
                  </tr>
                </tbody>
              </table>

              {currentQAInfo.qaContent && (
                <div style={{ marginTop: '20px', paddingTop: '20px', borderTop: '1px solid #E5E7EB' }}>
                  <h4 style={{ margin: '0 0 12px 0', fontSize: '16px', fontWeight: '600', color: '#111827' }}>
                    QA内容
                  </h4>
                  <div style={{
                    padding: '16px',
                    backgroundColor: '#FFFFFF',
                    borderRadius: '8px',
                    border: '1px solid #E5E7EB',
                    whiteSpace: 'pre-wrap',
                    color: '#111827',
                    lineHeight: '1.6',
                  }}>
                    {currentQAInfo.qaContent}
                  </div>
                </div>
              )}

              {/* 生成されたデータの表示 */}
              {(currentQAInfo.summary || currentQAInfo.keywords || currentQAInfo.semantic || currentQAInfo.entities || currentQAInfo.relations) && (
                <div style={{ marginTop: '20px', paddingTop: '20px', borderTop: '1px solid #E5E7EB' }}>
                  <h4 style={{ margin: '0 0 16px 0', fontSize: '16px', fontWeight: '600', color: '#111827' }}>
                    AI生成データ
                  </h4>
                  
                  {currentQAInfo.summary && (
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
                        {currentQAInfo.summary}
                      </div>
                    </div>
                  )}

                  {currentQAInfo.keywords && currentQAInfo.keywords.length > 0 && (
                    <div style={{ marginBottom: '16px' }}>
                      <h5 style={{ margin: '0 0 8px 0', fontSize: '14px', fontWeight: '600', color: '#374151' }}>
                        キーワード
                      </h5>
                      <div style={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        gap: '6px',
                      }}>
                        {currentQAInfo.keywords.map((keyword, index) => (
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
                    </div>
                  )}

                  {currentQAInfo.semantic && (currentQAInfo.semantic.category || currentQAInfo.semantic.importance) && (
                    <div style={{ marginBottom: '16px' }}>
                      <h5 style={{ margin: '0 0 12px 0', fontSize: '14px', fontWeight: '600', color: '#374151' }}>
                        セマンティック情報
                      </h5>
                      <div style={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        gap: '8px',
                      }}>
                        {currentQAInfo.semantic.category && (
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
                            <span>カテゴリ: {currentQAInfo.semantic.category}</span>
                          </span>
                        )}
                        {currentQAInfo.semantic.importance && (
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                            <span
                              style={{
                                padding: '6px 14px',
                                backgroundColor: currentQAInfo.semantic.importance.toLowerCase() === 'high' ? '#FEE2E2' : 
                                              currentQAInfo.semantic.importance.toLowerCase() === 'medium' ? '#FEF3C7' : '#F3F4F6',
                                color: currentQAInfo.semantic.importance.toLowerCase() === 'high' ? '#DC2626' : 
                                      currentQAInfo.semantic.importance.toLowerCase() === 'medium' ? '#D97706' : '#6B7280',
                                borderRadius: '20px',
                                fontSize: '13px',
                                fontWeight: '500',
                                border: `1px solid ${currentQAInfo.semantic.importance.toLowerCase() === 'high' ? '#FECACA' : 
                                                      currentQAInfo.semantic.importance.toLowerCase() === 'medium' ? '#FDE68A' : '#E5E7EB'}`,
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '6px',
                              }}
                            >
                              <span style={{ fontSize: '12px' }}>⭐</span>
                              <span>重要度: {currentQAInfo.semantic.importance === 'high' ? '高' : 
                                            currentQAInfo.semantic.importance === 'medium' ? '中' : 
                                            currentQAInfo.semantic.importance === 'low' ? '低' : 
                                            currentQAInfo.semantic.importance}</span>
                            </span>
                            <select
                              value={currentQAInfo.semantic.importance}
                              onChange={async (e) => {
                                if (!currentItem || !activeSection) return;
                                
                                const newImportance = e.target.value;
                                const updated = { ...monthContents };
                                if (!updated[activeTab] || typeof updated[activeTab] === 'string') {
                                  return;
                                }
                                const tabData = updated[activeTab] as MonthContent;
                                const itemIndex = tabData.items.findIndex(item => item.id === activeSection);
                                
                                if (itemIndex === -1) return;
                                
                                const updatedItem = { ...tabData.items[itemIndex] };
                                updatedItem.qaInfo = {
                                  ...updatedItem.qaInfo!,
                                  semantic: {
                                    ...updatedItem.qaInfo!.semantic,
                                    importance: newImportance,
                                  },
                                };
                                
                                tabData.items[itemIndex] = updatedItem;
                                updated[activeTab] = tabData;
                                
                                onSetMonthContents(updated);
                                onSetHasUnsavedChanges(true);
                                await onSave();
                              }}
                              style={{
                                padding: '4px 8px',
                                fontSize: '12px',
                                border: '1px solid #D1D5DB',
                                borderRadius: '6px',
                                backgroundColor: '#FFFFFF',
                                color: '#374151',
                                cursor: 'pointer',
                              }}
                            >
                              <option value="high">高</option>
                              <option value="medium">中</option>
                              <option value="low">低</option>
                            </select>
                          </div>
                        )}
                        {!currentQAInfo.semantic?.importance && (
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                            <span style={{ fontSize: '12px', color: '#6B7280' }}>重要度未設定</span>
                            <select
                              value=""
                              onChange={async (e) => {
                                if (!currentItem || !activeSection || !e.target.value) return;
                                
                                const newImportance = e.target.value;
                                const updated = { ...monthContents };
                                if (!updated[activeTab] || typeof updated[activeTab] === 'string') {
                                  return;
                                }
                                const tabData = updated[activeTab] as MonthContent;
                                const itemIndex = tabData.items.findIndex(item => item.id === activeSection);
                                
                                if (itemIndex === -1) return;
                                
                                const updatedItem = { ...tabData.items[itemIndex] };
                                updatedItem.qaInfo = {
                                  ...updatedItem.qaInfo!,
                                  semantic: {
                                    ...updatedItem.qaInfo!.semantic,
                                    importance: newImportance,
                                  },
                                };
                                
                                tabData.items[itemIndex] = updatedItem;
                                updated[activeTab] = tabData;
                                
                                onSetMonthContents(updated);
                                onSetHasUnsavedChanges(true);
                                await onSave();
                              }}
                              style={{
                                padding: '4px 8px',
                                fontSize: '12px',
                                border: '1px solid #D1D5DB',
                                borderRadius: '6px',
                                backgroundColor: '#FFFFFF',
                                color: '#374151',
                                cursor: 'pointer',
                              }}
                            >
                              <option value="">選択してください</option>
                              <option value="high">高</option>
                              <option value="medium">中</option>
                              <option value="low">低</option>
                            </select>
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {currentQAInfo.entities && currentQAInfo.entities.length > 0 && (
                    <div style={{ marginBottom: '16px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', marginBottom: '8px' }}>
                        <h5 style={{ margin: 0, fontSize: '14px', fontWeight: '600', color: '#374151' }}>
                          エンティティ ({currentQAInfo.entities.length}件)
                        </h5>
                        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                          {isEditingEntities ? (
                            <>
                              <button
                                onClick={() => setEntityDrafts(prev => ([...prev, { name: '', type: '', aliases: [] }]))}
                                style={{
                                  padding: '4px 10px',
                                  borderRadius: '6px',
                                  border: '1px solid #D1D5DB',
                                  backgroundColor: '#FFFFFF',
                                  fontSize: '12px',
                                  color: '#374151',
                                  cursor: 'pointer',
                                }}
                              >
                                追加
                              </button>
                              <button
                                onClick={handleSaveEntities}
                                style={{
                                  padding: '4px 10px',
                                  borderRadius: '6px',
                                  border: '1px solid #3B82F6',
                                  backgroundColor: '#3B82F6',
                                  fontSize: '12px',
                                  color: '#FFFFFF',
                                  cursor: 'pointer',
                                }}
                              >
                                保存
                              </button>
                              <button
                                onClick={() => {
                                  setIsEditingEntities(false);
                                  setEntityDrafts((currentQAInfo.entities || []).map(entity => ({
                                    ...entity,
                                    aliases: entity.aliases ? [...entity.aliases] : undefined,
                                  })));
                                }}
                                style={{
                                  padding: '4px 10px',
                                  borderRadius: '6px',
                                  border: '1px solid #D1D5DB',
                                  backgroundColor: '#F9FAFB',
                                  fontSize: '12px',
                                  color: '#6B7280',
                                  cursor: 'pointer',
                                }}
                              >
                                キャンセル
                              </button>
                            </>
                          ) : (
                            <button
                              onClick={() => setIsEditingEntities(true)}
                              style={{
                                padding: '4px 10px',
                                borderRadius: '6px',
                                border: '1px solid #D1D5DB',
                                backgroundColor: '#FFFFFF',
                                fontSize: '12px',
                                color: '#374151',
                                cursor: 'pointer',
                              }}
                            >
                              編集
                            </button>
                          )}
                        </div>
                      </div>
                      <div style={{
                        padding: '12px',
                        backgroundColor: '#F9FAFB',
                        borderRadius: '6px',
                        border: '1px solid #E5E7EB',
                        maxHeight: '240px',
                        overflowY: 'auto',
                      }}>
                        {isEditingEntities ? (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                            {entityDrafts.length === 0 && (
                              <div style={{ fontSize: '12px', color: '#6B7280' }}>
                                エンティティがありません。追加してください。
                              </div>
                            )}
                            {entityDrafts.map((entity, index) => (
                              <div
                                key={index}
                                style={{
                                  display: 'grid',
                                  gridTemplateColumns: '2fr 1.2fr 2fr auto',
                                  gap: '8px',
                                  alignItems: 'center',
                                }}
                              >
                                <input
                                  value={entity?.name || ''}
                                  onChange={(e) => {
                                    const value = e.target.value;
                                    setEntityDrafts(prev => prev.map((item, idx) => idx === index ? { ...item, name: value } : item));
                                  }}
                                  placeholder="エンティティ名"
                                  style={{
                                    padding: '6px 8px',
                                    borderRadius: '6px',
                                    border: '1px solid #D1D5DB',
                                    fontSize: '12px',
                                  }}
                                />
                                <input
                                  value={entity?.type || ''}
                                  onChange={(e) => {
                                    const value = e.target.value;
                                    setEntityDrafts(prev => prev.map((item, idx) => idx === index ? { ...item, type: value } : item));
                                  }}
                                  placeholder="タイプ"
                                  style={{
                                    padding: '6px 8px',
                                    borderRadius: '6px',
                                    border: '1px solid #D1D5DB',
                                    fontSize: '12px',
                                  }}
                                />
                                <input
                                  value={(entity?.aliases || []).join(', ')}
                                  onChange={(e) => {
                                    const value = e.target.value;
                                    const aliases = value.split(',').map(alias => alias.trim()).filter(Boolean);
                                    setEntityDrafts(prev => prev.map((item, idx) => idx === index ? { ...item, aliases } : item));
                                  }}
                                  placeholder="別名 (カンマ区切り)"
                                  style={{
                                    padding: '6px 8px',
                                    borderRadius: '6px',
                                    border: '1px solid #D1D5DB',
                                    fontSize: '12px',
                                  }}
                                />
                                <button
                                  onClick={() => setEntityDrafts(prev => prev.filter((_, idx) => idx !== index))}
                                  style={{
                                    padding: '6px 8px',
                                    borderRadius: '6px',
                                    border: '1px solid #FCA5A5',
                                    backgroundColor: '#FEE2E2',
                                    color: '#B91C1C',
                                    fontSize: '12px',
                                    cursor: 'pointer',
                                  }}
                                >
                                  削除
                                </button>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                            {currentQAInfo.entities.map((entity, index) => (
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
                    </div>
                  )}

                  {currentQAInfo.relations && currentQAInfo.relations.length > 0 && (
                    <div style={{ marginBottom: '16px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', marginBottom: '8px' }}>
                        <h5 style={{ margin: 0, fontSize: '14px', fontWeight: '600', color: '#374151' }}>
                          リレーション ({currentQAInfo.relations.length}件)
                        </h5>
                        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                          {isEditingRelations ? (
                            <>
                              <button
                                onClick={() => setRelationDrafts(prev => ([...prev, { from: '', to: '', type: '' }]))}
                                style={{
                                  padding: '4px 10px',
                                  borderRadius: '6px',
                                  border: '1px solid #D1D5DB',
                                  backgroundColor: '#FFFFFF',
                                  fontSize: '12px',
                                  color: '#374151',
                                  cursor: 'pointer',
                                }}
                              >
                                追加
                              </button>
                              <button
                                onClick={handleSaveRelations}
                                style={{
                                  padding: '4px 10px',
                                  borderRadius: '6px',
                                  border: '1px solid #3B82F6',
                                  backgroundColor: '#3B82F6',
                                  fontSize: '12px',
                                  color: '#FFFFFF',
                                  cursor: 'pointer',
                                }}
                              >
                                保存
                              </button>
                              <button
                                onClick={() => {
                                  setIsEditingRelations(false);
                                  setRelationDrafts((currentQAInfo.relations || []).map(relation => ({ ...relation })));
                                }}
                                style={{
                                  padding: '4px 10px',
                                  borderRadius: '6px',
                                  border: '1px solid #D1D5DB',
                                  backgroundColor: '#F9FAFB',
                                  fontSize: '12px',
                                  color: '#6B7280',
                                  cursor: 'pointer',
                                }}
                              >
                                キャンセル
                              </button>
                            </>
                          ) : (
                            <button
                              onClick={() => setIsEditingRelations(true)}
                              style={{
                                padding: '4px 10px',
                                borderRadius: '6px',
                                border: '1px solid #D1D5DB',
                                backgroundColor: '#FFFFFF',
                                fontSize: '12px',
                                color: '#374151',
                                cursor: 'pointer',
                              }}
                            >
                              編集
                            </button>
                          )}
                        </div>
                      </div>
                      <div style={{
                        padding: '12px',
                        backgroundColor: '#F9FAFB',
                        borderRadius: '6px',
                        border: '1px solid #E5E7EB',
                        maxHeight: '240px',
                        overflowY: 'auto',
                      }}>
                        {isEditingRelations ? (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                            {relationDrafts.length === 0 && (
                              <div style={{ fontSize: '12px', color: '#6B7280' }}>
                                リレーションがありません。追加してください。
                              </div>
                            )}
                            {relationDrafts.map((relation, index) => (
                              <div
                                key={index}
                                style={{
                                  display: 'grid',
                                  gridTemplateColumns: '1.6fr 1.4fr 1.6fr auto',
                                  gap: '8px',
                                  alignItems: 'center',
                                }}
                              >
                                <input
                                  value={relation?.from || ''}
                                  onChange={(e) => {
                                    const value = e.target.value;
                                    setRelationDrafts(prev => prev.map((item, idx) => idx === index ? { ...item, from: value } : item));
                                  }}
                                  placeholder="from"
                                  style={{
                                    padding: '6px 8px',
                                    borderRadius: '6px',
                                    border: '1px solid #D1D5DB',
                                    fontSize: '12px',
                                  }}
                                />
                                <input
                                  value={relation?.type || ''}
                                  onChange={(e) => {
                                    const value = e.target.value;
                                    setRelationDrafts(prev => prev.map((item, idx) => idx === index ? { ...item, type: value } : item));
                                  }}
                                  placeholder="関係タイプ"
                                  style={{
                                    padding: '6px 8px',
                                    borderRadius: '6px',
                                    border: '1px solid #D1D5DB',
                                    fontSize: '12px',
                                  }}
                                />
                                <input
                                  value={relation?.to || ''}
                                  onChange={(e) => {
                                    const value = e.target.value;
                                    setRelationDrafts(prev => prev.map((item, idx) => idx === index ? { ...item, to: value } : item));
                                  }}
                                  placeholder="to"
                                  style={{
                                    padding: '6px 8px',
                                    borderRadius: '6px',
                                    border: '1px solid #D1D5DB',
                                    fontSize: '12px',
                                  }}
                                />
                                <button
                                  onClick={() => setRelationDrafts(prev => prev.filter((_, idx) => idx !== index))}
                                  style={{
                                    padding: '6px 8px',
                                    borderRadius: '6px',
                                    border: '1px solid #FCA5A5',
                                    backgroundColor: '#FEE2E2',
                                    color: '#B91C1C',
                                    fontSize: '12px',
                                    cursor: 'pointer',
                                  }}
                                >
                                  削除
                                </button>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                            {currentQAInfo.relations.map((relation, index) => (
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
                    </div>
                  )}
                </div>
              )}

            </div>
          ) : (
            <div style={{
              padding: '20px',
              backgroundColor: '#F9FAFB',
              borderRadius: '12px',
              border: '1px dashed #D1D5DB',
              textAlign: 'center',
              color: '#6B7280',
            }}>
              QA情報が登録されていません。「AIでQA情報を解析」ボタンから追加してください。
            </div>
          )}
        </div>
      )}

      {/* QA情報解析モーダル */}
      {showQAParseModal && (
        <div
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: 'rgba(0, 0, 0, 0.6)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
          }}
          onClick={() => {
            if (!isParsing && !isGeneratingMetadata) {
              setShowQAParseModal(false);
              setQaInputText('');
              setQaContentText('');
              setPreviewData(null);
              setIsNewItemMode(false);
              setIsManualEditMode(false);
            }
          }}
        >
          <div
            style={{
              backgroundColor: '#FFFFFF',
              borderRadius: '16px',
              padding: '40px',
              width: '95%',
              maxWidth: '1400px',
              maxHeight: '90vh',
              overflowY: 'auto',
              boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
              position: 'relative',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <style>{`
              @keyframes spin {
                from { transform: rotate(0deg); }
                to { transform: rotate(360deg); }
              }
            `}</style>
            <h3 style={{ margin: '0 0 32px 0', fontSize: '24px', fontWeight: '700', color: '#111827' }}>
              {isManualEditMode ? 'QA情報を編集' : 'QA情報をAIで解析'}
            </h3>

            {/* AIモデル選択 */}
            <div style={{ marginBottom: '24px', padding: '20px', backgroundColor: '#F9FAFB', borderRadius: '12px', border: '1px solid #E5E7EB' }}>
              <label style={{ display: 'block', marginBottom: '12px', fontWeight: '600', color: '#374151', fontSize: '15px' }}>
                AIモデル選択
              </label>
              
              {/* モデルタイプ選択 */}
              <div style={{ marginBottom: '8px' }}>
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
                        name="aiModelType"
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

            {/* QA情報入力 */}
            <div style={{ marginBottom: '24px' }}>
              <label style={{ display: 'block', marginBottom: '12px', fontWeight: '600', color: '#374151', fontSize: '16px' }}>
                QA情報（貼り付けてください）
              </label>
              <textarea
                value={qaInputText}
                onChange={(e) => setQaInputText(e.target.value)}
                placeholder={`例：
タイプ		質問(顧客)
作成者		Z3131339
作成日		2013/12/27 10:50:17
作成完了日		2013/12/27 13:25:05
最終更新者		Z3191310
最終更新日		2013/12/27 13:25:05
ステータス		作成完了
添付		無`}
                disabled={isParsing}
                style={{
                  width: '100%',
                  padding: '16px 20px',
                  border: '2px solid #E5E7EB',
                  borderRadius: '12px',
                  fontSize: '15px',
                  color: '#111827',
                  backgroundColor: isParsing ? '#F3F4F6' : '#FFFFFF',
                  minHeight: '200px',
                  resize: 'vertical',
                  transition: 'all 0.2s ease',
                  outline: 'none',
                  boxSizing: 'border-box',
                  fontFamily: 'monospace',
                  lineHeight: '1.6',
                }}
              />
            </div>

            {/* QA内容入力 */}
            <div style={{ marginBottom: '32px' }}>
              <label style={{ 
                display: 'flex',
                alignItems: 'center',
                marginBottom: '12px', 
                fontWeight: '600', 
                color: '#374151', 
                fontSize: '16px' 
              }}>
                <span>QA内容</span>
                <span style={{ 
                  marginLeft: '8px',
                  color: '#EF4444',
                  fontSize: '18px',
                }}>*</span>
              </label>
              <textarea
                value={qaContentText}
                onChange={(e) => setQaContentText(e.target.value)}
                placeholder="QAの詳細内容を入力してください（必須）"
                disabled={isParsing}
                required
                style={{
                  width: '100%',
                  padding: '16px 20px',
                  border: '2px solid #E5E7EB',
                  borderRadius: '12px',
                  fontSize: '15px',
                  color: '#111827',
                  backgroundColor: isParsing ? '#F3F4F6' : '#FFFFFF',
                  minHeight: '250px',
                  resize: 'vertical',
                  transition: 'all 0.2s ease',
                  outline: 'none',
                  boxSizing: 'border-box',
                  lineHeight: '1.6',
                }}
              />
            </div>

            {/* 解析中表示 */}
            {(isParsing || isGeneratingMetadata) && !previewData && (
              <div style={{
                marginTop: '32px',
                padding: '40px',
                backgroundColor: '#F0F9FF',
                borderRadius: '12px',
                border: '2px solid #3B82F6',
                textAlign: 'center',
              }}>
                <div style={{
                  display: 'inline-block',
                  fontSize: '32px',
                  marginBottom: '16px',
                  animation: 'spin 1s linear infinite',
                }}>
                  🔄
                </div>
                <div style={{
                  fontSize: '16px',
                  fontWeight: '600',
                  color: '#1E40AF',
                  marginBottom: '8px',
                }}>
                  {isParsing ? 'QA情報を解析中...' : '要約・キーワードを生成中...'}
                </div>
                <div style={{
                  fontSize: '14px',
                  color: '#6B7280',
                }}>
                  しばらくお待ちください
                </div>
              </div>
            )}

            {/* プレビューセクション */}
            {previewData && (
              <div style={{
                marginTop: '32px',
                padding: '24px',
                backgroundColor: '#F9FAFB',
                borderRadius: '12px',
                border: '2px solid #3B82F6',
              }}>
                <h4 style={{ margin: '0 0 20px 0', fontSize: '18px', fontWeight: '600', color: '#111827' }}>
                  📋 プレビュー
                </h4>
                
                {/* QA情報のプレビュー */}
                <div style={{ marginBottom: '20px' }}>
                  <h5 style={{ margin: '0 0 12px 0', fontSize: '14px', fontWeight: '600', color: '#374151' }}>
                    QA情報
                  </h5>
                  <div style={{
                    padding: '0',
                    backgroundColor: '#FFFFFF',
                    borderRadius: '8px',
                    border: '1px solid #E5E7EB',
                    overflow: 'hidden',
                  }}>
                    <table style={{ 
                      width: '100%', 
                      borderCollapse: 'collapse',
                      border: '1px solid #E5E7EB',
                    }}>
                      <thead>
                        <tr style={{ backgroundColor: '#F9FAFB' }}>
                          <th style={{ 
                            padding: '12px 16px', 
                            textAlign: 'left', 
                            fontWeight: '600', 
                            color: '#374151',
                            fontSize: '14px',
                            borderBottom: '2px solid #E5E7EB',
                            borderRight: '1px solid #E5E7EB',
                            width: '200px',
                          }}>
                            項目
                          </th>
                          <th style={{ 
                            padding: '12px 16px', 
                            textAlign: 'left', 
                            fontWeight: '600', 
                            color: '#374151',
                            fontSize: '14px',
                            borderBottom: '2px solid #E5E7EB',
                          }}>
                            内容
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr>
                          <td style={{ 
                            padding: '12px 16px', 
                            fontWeight: '600', 
                            color: '#374151',
                            backgroundColor: '#F9FAFB',
                            borderRight: '1px solid #E5E7EB',
                            borderBottom: '1px solid #E5E7EB',
                          }}>
                            タイプ
                          </td>
                          <td style={{ 
                            padding: '12px 16px', 
                            color: '#111827',
                            borderBottom: '1px solid #E5E7EB',
                          }}>
                            {previewData.qaInfo.type || '-'}
                          </td>
                        </tr>
                        <tr>
                          <td style={{ 
                            padding: '12px 16px', 
                            fontWeight: '600', 
                            color: '#374151',
                            backgroundColor: '#F9FAFB',
                            borderRight: '1px solid #E5E7EB',
                            borderBottom: '1px solid #E5E7EB',
                          }}>
                            作成者
                          </td>
                          <td style={{ 
                            padding: '12px 16px', 
                            color: '#111827',
                            borderBottom: '1px solid #E5E7EB',
                          }}>
                            {previewData.qaInfo.creator || '-'}
                          </td>
                        </tr>
                        <tr>
                          <td style={{ 
                            padding: '12px 16px', 
                            fontWeight: '600', 
                            color: '#374151',
                            backgroundColor: '#F9FAFB',
                            borderRight: '1px solid #E5E7EB',
                            borderBottom: '1px solid #E5E7EB',
                          }}>
                            作成日
                          </td>
                          <td style={{ 
                            padding: '12px 16px', 
                            color: '#111827',
                            borderBottom: '1px solid #E5E7EB',
                          }}>
                            {previewData.qaInfo.createdDate ? formatDateTimeForDisplay(previewData.qaInfo.createdDate) : '-'}
                          </td>
                        </tr>
                        <tr>
                          <td style={{ 
                            padding: '12px 16px', 
                            fontWeight: '600', 
                            color: '#374151',
                            backgroundColor: '#F9FAFB',
                            borderRight: '1px solid #E5E7EB',
                            borderBottom: '1px solid #E5E7EB',
                          }}>
                            作成完了日
                          </td>
                          <td style={{ 
                            padding: '12px 16px', 
                            color: '#111827',
                            borderBottom: '1px solid #E5E7EB',
                          }}>
                            {previewData.qaInfo.completedDate ? formatDateTimeForDisplay(previewData.qaInfo.completedDate) : '-'}
                          </td>
                        </tr>
                        <tr>
                          <td style={{ 
                            padding: '12px 16px', 
                            fontWeight: '600', 
                            color: '#374151',
                            backgroundColor: '#F9FAFB',
                            borderRight: '1px solid #E5E7EB',
                            borderBottom: '1px solid #E5E7EB',
                          }}>
                            最終更新者
                          </td>
                          <td style={{ 
                            padding: '12px 16px', 
                            color: '#111827',
                            borderBottom: '1px solid #E5E7EB',
                          }}>
                            {previewData.qaInfo.lastUpdater || '-'}
                          </td>
                        </tr>
                        <tr>
                          <td style={{ 
                            padding: '12px 16px', 
                            fontWeight: '600', 
                            color: '#374151',
                            backgroundColor: '#F9FAFB',
                            borderRight: '1px solid #E5E7EB',
                            borderBottom: '1px solid #E5E7EB',
                          }}>
                            最終更新日
                          </td>
                          <td style={{ 
                            padding: '12px 16px', 
                            color: '#111827',
                            borderBottom: '1px solid #E5E7EB',
                          }}>
                            {previewData.qaInfo.lastUpdatedDate ? formatDateTimeForDisplay(previewData.qaInfo.lastUpdatedDate) : '-'}
                          </td>
                        </tr>
                        <tr>
                          <td style={{ 
                            padding: '12px 16px', 
                            fontWeight: '600', 
                            color: '#374151',
                            backgroundColor: '#F9FAFB',
                            borderRight: '1px solid #E5E7EB',
                            borderBottom: '1px solid #E5E7EB',
                          }}>
                            ステータス
                          </td>
                          <td style={{ 
                            padding: '12px 16px', 
                            color: '#111827',
                            borderBottom: '1px solid #E5E7EB',
                          }}>
                            {previewData.qaInfo.status || '-'}
                          </td>
                        </tr>
                        <tr>
                          <td style={{ 
                            padding: '12px 16px', 
                            fontWeight: '600', 
                            color: '#374151',
                            backgroundColor: '#F9FAFB',
                            borderRight: '1px solid #E5E7EB',
                          }}>
                            添付
                          </td>
                          <td style={{ 
                            padding: '12px 16px', 
                            color: '#111827',
                          }}>
                            {previewData.qaInfo.attachment || '-'}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* 生成されたデータのプレビュー */}
                {previewData.metadata.summary && (
                  <div style={{ marginBottom: '16px' }}>
                    <h5 style={{ margin: '0 0 8px 0', fontSize: '14px', fontWeight: '600', color: '#374151' }}>
                      要約
                    </h5>
                    <div style={{
                      padding: '12px',
                      backgroundColor: '#FFFFFF',
                      borderRadius: '6px',
                      border: '1px solid #E5E7EB',
                      color: '#111827',
                      lineHeight: '1.6',
                    }}>
                      {previewData.metadata.summary}
                    </div>
                  </div>
                )}

                {previewData.metadata.keywords && previewData.metadata.keywords.length > 0 && (
                  <div style={{ marginBottom: '16px' }}>
                    <h5 style={{ margin: '0 0 8px 0', fontSize: '14px', fontWeight: '600', color: '#374151' }}>
                      キーワード
                    </h5>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                      {previewData.metadata.keywords.map((keyword: string, index: number) => (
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
                  </div>
                )}

              </div>
            )}

            {/* フッター */}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '16px', paddingTop: '24px', borderTop: '1px solid #E5E7EB' }}>
              <button
                onClick={() => {
                  setShowQAParseModal(false);
                  setQaInputText('');
                  setQaContentText('');
                  setPreviewData(null);
                  setIsNewItemMode(false); // キャンセル時もリセット
                  setIsManualEditMode(false);
                }}
                disabled={isParsing || isGeneratingMetadata}
                style={{
                  padding: '12px 24px',
                  backgroundColor: '#6B7280',
                  color: 'white',
                  border: 'none',
                  borderRadius: '8px',
                  cursor: isParsing || isGeneratingMetadata ? 'not-allowed' : 'pointer',
                  fontSize: '15px',
                  fontWeight: '500',
                  opacity: isParsing || isGeneratingMetadata ? 0.5 : 1,
                }}
              >
                キャンセル
              </button>
              {!previewData && (
                <button
                  onClick={handleParseQA}
                  disabled={isParsing || isGeneratingMetadata || !qaInputText.trim() || !qaContentText.trim()}
                  style={{
                    padding: '12px 24px',
                    backgroundColor: isParsing || isGeneratingMetadata || !qaInputText.trim() || !qaContentText.trim() ? '#9CA3AF' : '#3B82F6',
                    color: 'white',
                    border: 'none',
                    borderRadius: '8px',
                    cursor: isParsing || isGeneratingMetadata || !qaInputText.trim() || !qaContentText.trim() ? 'not-allowed' : 'pointer',
                    fontSize: '15px',
                    fontWeight: '500',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    position: 'relative',
                  }}
                >
                  {(isParsing || isGeneratingMetadata) ? (
                    <>
                      <span style={{
                        display: 'inline-block',
                        animation: 'spin 1s linear infinite',
                      }}>🔄</span>
                      <span>{isParsing ? 'QA情報を解析中...' : '要約・キーワードを生成中...'}</span>
                    </>
                  ) : (
                    <>
                      <span>✨</span>
                      <span>解析・生成</span>
                    </>
                  )}
                </button>
              )}
              {previewData && (
                <>
                  <button
                    onClick={() => {
                      setPreviewData(null);
                      setIsNewItemMode(false); // プレビューをキャンセルする際もリセット
                    }}
                    style={{
                      padding: '12px 24px',
                      backgroundColor: '#F3F4F6',
                      color: '#374151',
                      border: '1px solid #D1D5DB',
                      borderRadius: '8px',
                      cursor: 'pointer',
                      fontSize: '15px',
                      fontWeight: '500',
                    }}
                  >
                    編集に戻る
                  </button>
                  <button
                    onClick={handleSavePreview}
                    style={{
                      padding: '12px 24px',
                      backgroundColor: '#10B981',
                      color: 'white',
                      border: 'none',
                      borderRadius: '8px',
                      cursor: 'pointer',
                      fontSize: '15px',
                      fontWeight: '500',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                    }}
                  >
                    <span>💾</span>
                    <span>保存</span>
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 削除確認モーダル */}
      <DeleteItemConfirmModal
        isOpen={showDeleteModal}
        deleteTargetTab={activeTab}
        deleteTargetItemId={activeSection && activeSection !== 'summary' ? activeSection : null}
        monthContents={monthContents}
        onConfirm={handleDeleteItem}
        onCancel={() => setShowDeleteModal(false)}
      />
      <BulkAddQAModal
        isOpen={showBulkAddModal}
        onClose={() => setShowBulkAddModal(false)}
        onSave={handleBulkSave}
        organizationId={organizationId}
        incidentId={incidentId}
      />

      {/* 一括削除確認モーダル */}
      {showBulkDeleteModal && (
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
            zIndex: 2000,
            padding: '20px',
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setShowBulkDeleteModal(false);
            }
          }}
        >
          <div
            style={{
              backgroundColor: '#FFFFFF',
              borderRadius: '8px',
              padding: '24px',
              width: '90%',
              maxWidth: '500px',
              maxHeight: '80vh',
              overflowY: 'auto',
              boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <h3 style={{ marginTop: 0, marginBottom: '16px', fontSize: '20px', fontWeight: '600', color: '#DC2626' }}>
              ⚠️ QA情報の一括削除
            </h3>
            <p style={{ marginBottom: '16px', fontSize: '14px', color: '#374151', lineHeight: '1.6' }}>
              削除操作は取り消せません
            </p>
            <p style={{ marginBottom: '16px', fontSize: '16px', fontWeight: '600', color: '#1F2937' }}>
              {selectedQAItems.size}件のQA情報を削除しますか？
            </p>
            <div style={{ marginBottom: '24px', padding: '12px', backgroundColor: '#FEF2F2', borderRadius: '6px', border: '1px solid #FECACA' }}>
              <p style={{ margin: '0 0 8px 0', fontSize: '13px', fontWeight: '500', color: '#991B1B' }}>
                この操作により、以下のデータが完全に削除されます：
              </p>
              <ul style={{ margin: 0, paddingLeft: '20px', fontSize: '13px', color: '#7F1D1D' }}>
                <li>選択されたQA情報: {selectedQAItems.size}件</li>
                {allQAItems
                  .filter(item => selectedQAItems.has(item.id))
                  .slice(0, 5)
                  .map(item => (
                    <li key={item.id} style={{ marginTop: '4px' }}>
                      {item.qaInfo?.type || item.title || 'QA情報'}
                    </li>
                  ))}
                {selectedQAItems.size > 5 && (
                  <li style={{ marginTop: '4px', fontStyle: 'italic' }}>
                    他 {selectedQAItems.size - 5}件...
                  </li>
                )}
              </ul>
            </div>
            <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end' }}>
              <button
                onClick={() => setShowBulkDeleteModal(false)}
                style={{
                  padding: '8px 16px',
                  backgroundColor: '#F3F4F6',
                  color: '#374151',
                  border: 'none',
                  borderRadius: '4px',
                  cursor: 'pointer',
                  fontSize: '14px',
                  fontWeight: '500',
                }}
              >
                キャンセル
              </button>
              <button
                onClick={handleBulkDelete}
                style={{
                  padding: '8px 16px',
                  backgroundColor: '#DC2626',
                  color: '#fff',
                  border: 'none',
                  borderRadius: '4px',
                  cursor: 'pointer',
                  fontSize: '14px',
                  fontWeight: '500',
                }}
              >
                削除する
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
});

DetailLogSection.displayName = 'DetailLogSection';

export default DetailLogSection;

