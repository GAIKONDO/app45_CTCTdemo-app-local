'use client';

import { useState, useEffect, useCallback, useRef, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Layout from '@/components/Layout';
import { getIncidentLogById, saveIncidentLog, getOrgTreeFromDb, generateUniqueId } from '@/lib/orgApi';
import type { IncidentLog, OrgNodeData } from '@/lib/orgApi';
import type { TabType, MonthTab, SummaryTab, MonthContent, IncidentLogData } from './types';
import { MONTHS, SUMMARY_TABS } from './constants';
import { devLog, devWarn } from './utils';
import HeaderSection from './components/HeaderSection';
import TabNavigation from './components/TabNavigation';
import SidebarSection from './components/SidebarSection';
import SummaryContentSection from './components/SummaryContentSection';
import MonthSummarySection from './components/MonthSummarySection';
import IncidentItemCard from './components/IncidentItemCard';
import DetailLogSection, { type DetailLogSectionRef } from './components/DetailLogSection';
import IncidentSummarySection from './components/IncidentSummarySection';
import ResponseSummarySection from './components/ResponseSummarySection';
import RecoveryProcedureSection from './components/RecoveryProcedureSection';
import AIGenerationModal from './components/modals/AIGenerationModal';
import { useIncidentLogData } from './hooks/useIncidentLogData';
import { useEditMode } from './hooks/useEditMode';
import { useAIGeneration } from './hooks/useAIGeneration';

function IncidentLogDetailPageContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const organizationId = (searchParams?.get('organizationId') || searchParams?.get('id')) as string;
  const incidentId = searchParams?.get('incidentId') as string;
  const summaryTabParam = searchParams?.get('summaryTab') as TabType | null;
  
  const [activeTab, setActiveTab] = useState<TabType>('q1-summary');
  const [activeSection, setActiveSection] = useState<string>('summary');
  const [downloadingJson, setDownloadingJson] = useState(false);
  const detailLogSectionRef = useRef<DetailLogSectionRef>(null);
  const [showTableOfContents, setShowTableOfContents] = useState(true);
  const [showSidebar, setShowSidebar] = useState(false);
  
  // タブの順番管理
  const [tabOrder, setTabOrder] = useState<TabType[]>(() => {
    return [
      ...MONTHS.map(m => m.id),
      ...SUMMARY_TABS.map(t => t.id),
    ];
  });
  
  // カスタムフックでデータ管理
  const {
    incidentLog,
    orgData,
    allOrganizations,
    loading,
    error,
    monthContents,
    setMonthContents,
    customTabLabels,
    setCustomTabLabels,
    hasUnsavedChanges,
    setHasUnsavedChanges,
    savingStatus,
    setSavingStatus,
    downloadingHtml,
    handleManualSave,
    handleDownloadJson: handleDownloadJsonFromHook,
    handleDownloadHtml: handleDownloadHtmlFromHook,
  } = useIncidentLogData({
    organizationId,
    incidentId,
    activeTab,
    onSetActiveSection: setActiveSection,
    tabOrder,
  });

  // 組織変更ハンドラー
  const handleOrganizationChange = async (newOrganizationId: string) => {
    if (!incidentLog || !incidentId) {
      console.error('❌ [ページ] 障害ログデータがありません');
      return;
    }

    try {
      await saveIncidentLog({
        ...incidentLog,
        organizationId: newOrganizationId,
      });
      router.push(`/organization/detail/incident?organizationId=${newOrganizationId}&incidentId=${incidentId}`);
    } catch (error: any) {
      console.error('❌ [ページ] 組織変更エラー:', error);
      throw error;
    }
  };
  
  // タブ名編集モード
  const [editingTabLabel, setEditingTabLabel] = useState<TabType | null>(null);
  const [editingTabLabelValue, setEditingTabLabelValue] = useState<string>('');
  
  // タブの順番を初期化
  useEffect(() => {
    if (incidentLog?.content) {
      try {
        const parsed = JSON.parse(incidentLog.content) as IncidentLogData & { 
          customTabLabels?: Record<TabType, string | undefined>;
          tabOrder?: TabType[];
        };
        if (parsed.tabOrder && Array.isArray(parsed.tabOrder)) {
          const allTabs = new Set([...MONTHS.map(m => m.id), ...SUMMARY_TABS.map(t => t.id)]);
          const validOrder = parsed.tabOrder.filter(tab => allTabs.has(tab));
          const missingTabs = [...allTabs].filter(tab => !validOrder.includes(tab));
          setTabOrder([...validOrder, ...missingTabs]);
        }
      } catch (e) {
        // パースエラーは無視
      }
    }
  }, [incidentLog?.content]);

  // データ読み込み後にデフォルトタブを設定
  useEffect(() => {
    if (!loading && incidentLog && activeTab === 'april') {
      // デフォルトで障害サマリタブを表示
      setActiveTab('q1-summary');
    }
  }, [loading, incidentLog, activeTab]);

  // summaryTabが指定されている場合は該当タブに移動
  useEffect(() => {
    if (!summaryTabParam) return;
    const validTabs = new Set<TabType>([...MONTHS.map(m => m.id), ...SUMMARY_TABS.map(t => t.id)]);
    if (validTabs.has(summaryTabParam)) {
      setActiveTab(summaryTabParam);
      setActiveSection('summary');
    }
  }, [summaryTabParam]);
  
  // 編集モード管理（カスタムフック）
  const {
    editingMonth,
    editingSection,
    editingContent,
    editingItemTitle,
    editingItemDate,
    editingItemTime,
    setEditingMonth,
    setEditingSection,
    setEditingContent,
    setEditingItemTitle,
    setEditingItemDate,
    setEditingItemTime,
    handleStartEditSummary,
    handleStartEditItem,
    handleStartEditItemTitle,
    handleCancelEdit,
    handleSaveEdit,
    handleDeleteItem,
  } = useEditMode({
    monthContents,
    setMonthContents,
    incidentLog,
    setHasUnsavedChanges,
    setSavingStatus,
  });

  // AI生成機能
  const {
    isAIGenerationModalOpen,
    setIsAIGenerationModalOpen,
    aiGenerationInput,
    setAIGenerationInput,
    selectedItemIdsForAI,
    setSelectedItemIdsForAI,
    selectedSummaryIdsForAI,
    setSelectedSummaryIdsForAI,
    isAIGenerating,
    aiSummaryFormat,
    setAiSummaryFormat,
    aiSummaryLength,
    setAiSummaryLength,
    aiCustomPrompt,
    setAiCustomPrompt,
    aiGeneratedContent,
    setAiGeneratedContent,
    originalContent,
    setOriginalContent,
    aiModelType,
    setAiModelType,
    aiSelectedModel,
    setAiSelectedModel,
    aiLocalModels,
    aiLfm2Models,
    loadingAiLocalModels,
    loadingAiLfm2Models,
    availableAiModels,
    loadAiLocalModels,
    loadAiLfm2Models,
    generateAISummary,
  } = useAIGeneration();
  
  // ナビゲーションで展開されているアイテムを管理
  const [expandedNavItems, setExpandedNavItems] = useState<Set<string>>(new Set());
  
  // アイテム追加処理中のフラグ
  const isAddingItemRef = useRef(false);
  const [isAddingItem, setIsAddingItem] = useState(false);

  // アイテムの順番を上に移動
  const handleMoveItemUp = (tab: TabType, itemId: string) => {
    const tabData = monthContents[tab] as MonthContent | undefined;
    if (!tabData) return;

    const itemIndex = tabData.items.findIndex(i => i.id === itemId);
    if (itemIndex <= 0) return;

    setMonthContents(prev => {
      const updated = { ...prev };
      const currentTabData = updated[tab] as MonthContent | undefined;
      if (currentTabData) {
        const newItems = [...currentTabData.items];
        [newItems[itemIndex - 1], newItems[itemIndex]] = [newItems[itemIndex], newItems[itemIndex - 1]];
        updated[tab] = {
          ...currentTabData,
          items: newItems,
        };
      }
      return updated;
    });
    setHasUnsavedChanges(true);
  };

  // アイテムの順番を下に移動
  const handleMoveItemDown = (tab: TabType, itemId: string) => {
    const tabData = monthContents[tab] as MonthContent | undefined;
    if (!tabData) return;

    const itemIndex = tabData.items.findIndex(i => i.id === itemId);
    if (itemIndex < 0 || itemIndex >= tabData.items.length - 1) return;

    setMonthContents(prev => {
      const updated = { ...prev };
      const currentTabData = updated[tab] as MonthContent | undefined;
      if (currentTabData) {
        const newItems = [...currentTabData.items];
        [newItems[itemIndex], newItems[itemIndex + 1]] = [newItems[itemIndex + 1], newItems[itemIndex]];
        updated[tab] = {
          ...currentTabData,
          items: newItems,
        };
      }
      return updated;
    });
    setHasUnsavedChanges(true);
  };

  // 新しいアイテムを追加
  const handleAddItem = useCallback(async (tab: TabType, e?: React.MouseEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    
    // 詳細ログタブの場合は、モーダルを開く
    if (tab === 'first-half-summary' && detailLogSectionRef.current) {
      detailLogSectionRef.current.openAddModal();
      return;
    }
    
    if (isAddingItemRef.current) {
      return;
    }
    
    isAddingItemRef.current = true;
    setIsAddingItem(true);
    
    const newItemId = generateUniqueId();
    
    const updated = { ...monthContents };
    if (!updated[tab] || typeof updated[tab] === 'string') {
      updated[tab] = { summary: '', summaryId: generateUniqueId(), items: [] };
    }
    const tabData = updated[tab] as MonthContent;
    updated[tab] = {
      ...tabData,
      items: [...tabData.items, {
        id: newItemId,
        title: '新しい障害ログ',
        content: '',
      }],
    };
    
    setMonthContents(updated);
    setHasUnsavedChanges(true);
    
    setActiveSection(newItemId);
    setEditingMonth(tab);
    setEditingSection(newItemId);
    setEditingContent('');
    setEditingItemTitle('新しい障害ログ');
    
    if (incidentLog) {
      try {
        await new Promise(resolve => setTimeout(resolve, 50));
        const contentJson = JSON.stringify(updated, null, 2);
        await saveIncidentLog({
          ...incidentLog,
          content: contentJson,
        });
        setHasUnsavedChanges(false);
      } catch (error: any) {
        console.error('❌ [handleAddItem] 自動保存に失敗しました:', error);
      }
    }
    
    setTimeout(() => {
      isAddingItemRef.current = false;
      setIsAddingItem(false);
    }, 300);
  }, [incidentLog, monthContents, setMonthContents, setActiveSection, setEditingMonth, setEditingSection, setEditingContent, setEditingItemTitle, setHasUnsavedChanges]);

  // JSONダウンロード
  const handleDownloadJson = useCallback(async () => {
    if (downloadingJson) return;
    setDownloadingJson(true);
    try {
      await handleDownloadJsonFromHook();
    } finally {
      setTimeout(() => setDownloadingJson(false), 500);
    }
  }, [handleDownloadJsonFromHook, downloadingJson]);

  // タブが切り替わったときに、activeSectionをcurrentSummaryIdにリセット
  useEffect(() => {
    const currentTabData = monthContents[activeTab] as MonthContent | undefined;
    const currentSummaryId = currentTabData?.summaryId;
    if (currentSummaryId) {
      const isCurrentSectionAnItem = currentTabData?.items?.some(item => item.id === activeSection);
      // 現在のセクションがアイテムでない、または'summary'の場合はサマリIDにリセット
      // ただし、現在のセクションが既に正しいサマリIDの場合は更新しない（ちらつき防止）
      if ((!isCurrentSectionAnItem || activeSection === 'summary') && activeSection !== currentSummaryId) {
        setActiveSection(currentSummaryId);
      }
    }
  }, [activeTab]); // monthContentsとactiveSectionを依存配列から削除（不要な再実行を防ぐ）

  // AI生成モーダルを開く
  const handleOpenAIGenerationModal = useCallback(() => {
    const currentTabData = monthContents[activeTab] as MonthContent | undefined;
    if (currentTabData?.summaryId) {
      setOriginalContent(currentTabData.summary || null);
    }
    setIsAIGenerationModalOpen(true);
  }, [activeTab, monthContents, setOriginalContent, setIsAIGenerationModalOpen]);

  // AI生成を実行
  const handleAIGenerate = useCallback(async () => {
    try {
      // 選択されたアイテムを取得
      const selectedItems = selectedItemIdsForAI.map(itemKey => {
        const [tabId, itemId] = itemKey.split('-');
        const tabData = monthContents[tabId as TabType] as MonthContent | undefined;
        const item = tabData?.items?.find(i => i.id === itemId);
        return {
          tabId: tabId as TabType,
          itemId,
          title: item?.title || '',
          content: item?.content || '',
        };
      }).filter(item => item.content);

      // 選択されたサマリを取得
      const selectedSummaries = selectedSummaryIdsForAI.map(summaryId => {
        // summaryIdからタブIDを特定
        for (const [tabId, tabData] of Object.entries(monthContents)) {
          const monthData = tabData as MonthContent | undefined;
          if (monthData?.summaryId === summaryId) {
            const tabLabel = MONTHS.find(m => m.id === tabId)?.label || 
                           SUMMARY_TABS.find(t => t.id === tabId)?.label || 
                           tabId;
            return {
              monthId: tabId as TabType,
              summary: monthData.summary || '',
              label: tabLabel,
            };
          }
        }
        return null;
      }).filter((s): s is { monthId: TabType; summary: string; label: string } => s !== null);

      const generated = await generateAISummary(
        aiGenerationInput,
        selectedItems,
        selectedSummaries,
        monthContents
      );
      
      setAiGeneratedContent(generated);
    } catch (error: any) {
      console.error('AI生成エラー:', error);
      alert(`AI生成に失敗しました: ${error.message || '不明なエラー'}`);
    }
  }, [selectedItemIdsForAI, selectedSummaryIdsForAI, aiGenerationInput, monthContents, generateAISummary, setAiGeneratedContent]);

  // AI生成結果を適用
  const handleAIApply = useCallback(async () => {
    if (!aiGeneratedContent) {
      console.warn('❌ [handleAIApply] AI生成結果がありません');
      return;
    }

    const currentTabData = monthContents[activeTab] as MonthContent | undefined;
    if (!currentTabData) {
      console.warn('❌ [handleAIApply] タブデータが見つかりません:', activeTab);
      return;
    }

    const summaryId = currentTabData.summaryId;
    if (!summaryId) {
      console.warn('❌ [handleAIApply] サマリIDが見つかりません');
      return;
    }

    // 編集モードに入る
    setEditingMonth(activeTab);
    setEditingSection(summaryId);
    setEditingContent(aiGeneratedContent);

    // データを更新して保存
    let updatedContents: IncidentLogData = { ...monthContents };
    setMonthContents(prev => {
      const updated = { ...prev };
      const tabData = updated[activeTab] as MonthContent | undefined;
      if (tabData && tabData.summaryId) {
        updated[activeTab] = {
          ...tabData,
          summary: aiGeneratedContent,
        };
      }
      updatedContents = updated; // 更新された内容をキャプチャ
      return updated;
    });

    setHasUnsavedChanges(true);
    
    // データベースに保存
    if (incidentLog) {
      try {
        setSavingStatus('saving');
        
        const dataToSave: IncidentLogData & { 
          customTabLabels?: Record<TabType, string | undefined>;
          tabOrder?: TabType[];
        } = {
          ...updatedContents,
          customTabLabels,
          tabOrder,
        };
        
        const updatedLog: IncidentLog = {
          ...incidentLog,
          content: JSON.stringify(dataToSave),
        };
        
        await saveIncidentLog(updatedLog);
        setHasUnsavedChanges(false);
        setSavingStatus('saved');
        setTimeout(() => {
          setSavingStatus('idle');
        }, 2000);
      } catch (error: any) {
        console.error('❌ [handleAIApply] 保存エラー:', error);
        alert(`保存に失敗しました: ${error.message || '不明なエラー'}`);
        setSavingStatus('idle');
      }
    }

    // モーダルを閉じる
    setAiGeneratedContent(null);
    setOriginalContent(null);
    setIsAIGenerationModalOpen(false);
  }, [
    aiGeneratedContent, 
    activeTab, 
    monthContents, 
    setMonthContents, 
    setEditingContent, 
    setEditingMonth,
    setEditingSection,
    setHasUnsavedChanges, 
    setAiGeneratedContent, 
    setOriginalContent, 
    setIsAIGenerationModalOpen,
    incidentLog,
    customTabLabels,
    tabOrder,
    setSavingStatus,
  ]);

  // AI生成モーダルを閉じる
  const handleAICancel = useCallback(() => {
    setIsAIGenerationModalOpen(false);
    setAiGeneratedContent(null);
    setOriginalContent(null);
    setAIGenerationInput('');
    setSelectedItemIdsForAI([]);
    setSelectedSummaryIdsForAI([]);
  }, [setIsAIGenerationModalOpen, setAiGeneratedContent, setOriginalContent, setAIGenerationInput, setSelectedItemIdsForAI, setSelectedSummaryIdsForAI]);

  if (loading) {
    return (
      <Layout>
        <div style={{ padding: '40px', textAlign: 'center' }}>
          <p>読み込み中...</p>
        </div>
      </Layout>
    );
  }

  if (error || !incidentLog) {
    return (
      <Layout>
        <div style={{ padding: '40px' }}>
          <h2 style={{ marginBottom: '8px' }}>障害ログ詳細</h2>
          <p style={{ color: 'var(--color-error)' }}>
            {error || 'データが見つかりませんでした。'}
          </p>
          <button
            onClick={async () => {
              if (hasUnsavedChanges) {
                const { tauriConfirm } = await import('@/lib/orgApi');
                const confirmed = await tauriConfirm('保存されていない変更があります。このページを離れますか？', 'ページを離れる確認');
                if (!confirmed) {
                  return;
                }
              }
              router.push(`/organization/detail?id=${organizationId}&tab=incidentLogs`);
            }}
            style={{
              marginTop: '16px',
              padding: '8px 16px',
              backgroundColor: 'var(--color-primary)',
              color: '#fff',
              border: 'none',
              borderRadius: '4px',
              cursor: 'pointer',
              fontSize: '14px',
            }}
          >
            組織ページに戻る
          </button>
        </div>
      </Layout>
    );
  }

  const currentTabData = monthContents[activeTab] as MonthContent | undefined;
  const isSummaryTab = SUMMARY_TABS.some(t => t.id === activeTab);
  const isDetailLogTab = activeTab === 'first-half-summary';
  const currentSummaryId = currentTabData?.summaryId;

  return (
    <Layout>
      <div style={{ padding: '24px', maxWidth: '1400px', margin: '0 auto', backgroundColor: '#F9FAFB', minHeight: '100vh' }}>
        {/* ヘッダー */}
        <HeaderSection
          title={incidentLog.title}
          savingStatus={savingStatus}
          downloadingJson={downloadingJson}
          downloadingHtml={downloadingHtml}
          hasUnsavedChanges={hasUnsavedChanges}
          organizationId={organizationId}
          allOrganizations={allOrganizations}
          onSave={async () => {
            if (incidentLog) {
              try {
                setSavingStatus('saving');
                const dataToSave: IncidentLogData & { 
                  customTabLabels?: Record<TabType, string | undefined>;
                  tabOrder?: TabType[];
                } = {
                  ...monthContents,
                  customTabLabels,
                  tabOrder,
                };
                const updatedLog: IncidentLog = {
                  ...incidentLog,
                  content: JSON.stringify(dataToSave),
                };
                await saveIncidentLog(updatedLog);
                setHasUnsavedChanges(false);
                setSavingStatus('saved');
                setTimeout(() => {
                  setSavingStatus('idle');
                }, 2000);
              } catch (err: any) {
                console.error('保存エラー:', err);
                alert(`保存に失敗しました: ${err.message || '不明なエラー'}`);
                setSavingStatus('idle');
              }
            } else {
              await handleManualSave();
            }
          }}
          onDownloadJson={handleDownloadJson}
          onDownloadHtml={handleDownloadHtmlFromHook}
          onOrganizationChange={handleOrganizationChange}
        />

        {/* タブナビゲーション */}
        <TabNavigation
          activeTab={activeTab}
          customTabLabels={customTabLabels}
          monthContents={monthContents}
          tabOrder={tabOrder}
          onSetActiveTab={setActiveTab}
          onSetActiveSection={setActiveSection}
          onShowTableOfContents={() => {}}
        />

        {/* コンテンツレイアウト */}
        <div style={{ display: 'flex', gap: '28px', marginTop: '24px' }}>
          {/* メインコンテンツ */}
          <main style={{
            flex: '1 1 0',
            minWidth: 0,
            maxWidth: showSidebar ? 'calc(100% - 328px)' : '100%',
            backgroundColor: '#FFFFFF',
            padding: '40px 36px 36px 36px',
            borderRadius: '14px',
            minHeight: '350px',
            boxShadow: '0 4px 16px rgba(15, 23, 42, 0.08), 0 1px 4px rgba(0, 0, 0, 0.04)',
            border: '1px solid #E5E7EB',
            overflow: 'hidden',
          }}>
            {isDetailLogTab ? (
              <div>
                <h2 style={{
                  marginTop: 0,
                  fontSize: '2.1em',
                  borderBottom: '4px solid #0066CC',
                  paddingBottom: '18px',
                  marginBottom: '36px',
                  color: '#0F172A',
                  letterSpacing: '0.8px',
                  fontWeight: '800',
                  lineHeight: '1.3',
                }}>
                  {SUMMARY_TABS.find(t => t.id === activeTab)?.label}
                </h2>
                
                {/* 詳細ログセクション */}
                <DetailLogSection
                  ref={detailLogSectionRef}
                  activeTab={activeTab}
                  activeSection={activeSection}
                  currentTabData={currentTabData}
                  monthContents={monthContents}
                  onSetMonthContents={setMonthContents}
                  onSetHasUnsavedChanges={setHasUnsavedChanges}
                  organizationId={organizationId}
                  incidentId={incidentId || ''}
                  onSetActiveSection={setActiveSection}
                  onSave={async () => {
                    if (incidentLog) {
                      try {
                        setSavingStatus('saving');
                        const dataToSave: IncidentLogData & { 
                          customTabLabels?: Record<TabType, string | undefined>;
                          tabOrder?: TabType[];
                        } = {
                          ...monthContents,
                          customTabLabels,
                          tabOrder,
                        };
                        const updatedLog: IncidentLog = {
                          ...incidentLog,
                          content: JSON.stringify(dataToSave),
                        };
                        await saveIncidentLog(updatedLog);
                        setHasUnsavedChanges(false);
                        setSavingStatus('saved');
                        setTimeout(() => {
                          setSavingStatus('idle');
                        }, 2000);
                      } catch (err: any) {
                        console.error('保存エラー:', err);
                        alert(`保存に失敗しました: ${err.message || '不明なエラー'}`);
                        setSavingStatus('idle');
                      }
                    } else {
                      await handleManualSave();
                    }
                  }}
                />
              </div>
            ) : isSummaryTab ? (
              <div>
                <h2 style={{
                  marginTop: 0,
                  fontSize: '2.1em',
                  borderBottom: '4px solid #0066CC',
                  paddingBottom: '18px',
                  marginBottom: '36px',
                  color: '#0F172A',
                  letterSpacing: '0.8px',
                  fontWeight: '800',
                  lineHeight: '1.3',
                }}>
                  {SUMMARY_TABS.find(t => t.id === activeTab)?.label}
                </h2>
                
                {/* 障害サマリタブ */}
                {activeTab === 'q1-summary' ? (
                  <IncidentSummarySection
                    activeTab={activeTab}
                    currentTabData={currentTabData}
                    monthContents={monthContents}
                    onSetMonthContents={setMonthContents}
                    onSetHasUnsavedChanges={setHasUnsavedChanges}
                    incidentLogId={incidentLog?.id}
                    organizationId={incidentLog?.organizationId}
                    showTableOfContents={showTableOfContents}
                    onSave={async () => {
                      if (incidentLog) {
                        try {
                          setSavingStatus('saving');
                          const dataToSave: IncidentLogData & { 
                            customTabLabels?: Record<TabType, string | undefined>;
                            tabOrder?: TabType[];
                          } = {
                            ...monthContents,
                            customTabLabels,
                            tabOrder,
                          };
                          const updatedLog: IncidentLog = {
                            ...incidentLog,
                            content: JSON.stringify(dataToSave),
                          };
                          await saveIncidentLog(updatedLog);
                          setHasUnsavedChanges(false);
                          setSavingStatus('saved');
                          setTimeout(() => {
                            setSavingStatus('idle');
                          }, 2000);
                        } catch (err: any) {
                          console.error('保存エラー:', err);
                          alert(`保存に失敗しました: ${err.message || '不明なエラー'}`);
                          setSavingStatus('idle');
                        }
                      } else {
                        await handleManualSave();
                      }
                    }}
                  />
                ) : activeTab === 'q2-summary' ? (
                  <ResponseSummarySection
                    activeTab={activeTab}
                    currentTabData={currentTabData}
                    monthContents={monthContents}
                    onSetMonthContents={setMonthContents}
                    onSetHasUnsavedChanges={setHasUnsavedChanges}
                    incidentLogId={incidentLog?.id}
                    organizationId={incidentLog?.organizationId}
                    showTableOfContents={showTableOfContents}
                    onSave={async () => {
                      if (incidentLog) {
                        try {
                          setSavingStatus('saving');
                          const dataToSave: IncidentLogData & { 
                            customTabLabels?: Record<TabType, string | undefined>;
                            tabOrder?: TabType[];
                          } = {
                            ...monthContents,
                            customTabLabels,
                            tabOrder,
                          };
                          const updatedLog: IncidentLog = {
                            ...incidentLog,
                            content: JSON.stringify(dataToSave),
                          };
                          await saveIncidentLog(updatedLog);
                          setHasUnsavedChanges(false);
                          setSavingStatus('saved');
                          setTimeout(() => {
                            setSavingStatus('idle');
                          }, 2000);
                        } catch (err: any) {
                          console.error('保存エラー:', err);
                          alert(`保存に失敗しました: ${err.message || '不明なエラー'}`);
                          setSavingStatus('idle');
                        }
                      } else {
                        await handleManualSave();
                      }
                    }}
                  />
                ) : activeTab === 'q1-q3-summary' ? (
                  <RecoveryProcedureSection
                    activeTab={activeTab}
                    currentTabData={currentTabData}
                    monthContents={monthContents}
                    onSetMonthContents={setMonthContents}
                    onSetHasUnsavedChanges={setHasUnsavedChanges}
                    incidentLogId={incidentLog?.id}
                    organizationId={incidentLog?.organizationId}
                    showTableOfContents={showTableOfContents}
                    onSave={async () => {
                      if (incidentLog) {
                        try {
                          setSavingStatus('saving');
                          const dataToSave: IncidentLogData & { 
                            customTabLabels?: Record<TabType, string | undefined>;
                            tabOrder?: TabType[];
                          } = {
                            ...monthContents,
                            customTabLabels,
                            tabOrder,
                          };
                          const updatedLog: IncidentLog = {
                            ...incidentLog,
                            content: JSON.stringify(dataToSave),
                          };
                          await saveIncidentLog(updatedLog);
                          setHasUnsavedChanges(false);
                          setSavingStatus('saved');
                          setTimeout(() => {
                            setSavingStatus('idle');
                          }, 2000);
                        } catch (err: any) {
                          console.error('保存エラー:', err);
                          alert(`保存に失敗しました: ${err.message || '不明なエラー'}`);
                          setSavingStatus('idle');
                        }
                      } else {
                        await handleManualSave();
                      }
                    }}
                  />
                ) : (
                  /* その他の総括サマリ */
                  <SummaryContentSection
                    activeTab={activeTab}
                    activeSection={activeSection}
                    currentSummaryId={currentSummaryId}
                    currentTabData={currentTabData}
                    customTabLabels={customTabLabels}
                    editingMonth={editingMonth}
                    editingSection={editingSection}
                    editingContent={editingContent}
                    onSetEditingContent={setEditingContent}
                    onSaveEdit={handleSaveEdit}
                    onCancelEdit={handleCancelEdit}
                    onStartEditSummary={handleStartEditSummary}
                    onOpenAIGenerationModal={handleOpenAIGenerationModal}
                  />
                )}
                
                {/* アイテム */}
                <div style={{ marginBottom: '32px' }}>
                  {currentTabData?.items && currentTabData.items.length > 0 && activeSection !== currentSummaryId ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
                      {currentTabData.items
                        .filter((item) => activeSection === item.id)
                        .map((item) => (
                          <IncidentItemCard
                            key={item.id}
                            item={item}
                            activeTab={activeTab}
                            editingMonth={editingMonth}
                            editingSection={editingSection}
                            editingItemTitle={editingItemTitle}
                            editingContent={editingContent}
                            editingItemDate={editingItemDate}
                            editingItemTime={editingItemTime}
                            onSetEditingItemTitle={setEditingItemTitle}
                            onSetEditingContent={setEditingContent}
                            onSetEditingItemDate={setEditingItemDate}
                            onSetEditingItemTime={setEditingItemTime}
                            onSetEditingMonth={setEditingMonth}
                            onSetEditingSection={setEditingSection}
                            onStartEditItem={handleStartEditItem}
                            onStartEditItemTitle={handleStartEditItemTitle}
                            onSaveEdit={handleSaveEdit}
                            onCancelEdit={handleCancelEdit}
                            onDeleteItem={handleDeleteItem}
                            monthContents={monthContents}
                            onSetMonthContents={setMonthContents}
                            onSetHasUnsavedChanges={setHasUnsavedChanges}
                            organizationId={organizationId}
                            incidentId={incidentId}
                          />
                        ))}
                    </div>
                  ) : activeSection !== 'summary' && (!currentTabData?.items || currentTabData.items.length === 0) ? (
                    (() => {
                      // 詳細ログタブにQA情報が登録されているかチェック
                      const detailLogTab = monthContents['first-half-summary'];
                      const hasQALogs = detailLogTab && typeof detailLogTab !== 'string' && detailLogTab.items.some(item => item.qaInfo);
                      
                      // QA情報が登録されていない場合のみ表示
                      if (!hasQALogs) {
                        return (
                          <div style={{
                            padding: '48px 40px',
                            textAlign: 'center',
                            background: 'linear-gradient(135deg, #F8FAFC 0%, #F1F5F9 100%)',
                            borderRadius: '12px',
                            border: '2px dashed #CBD5E1',
                          }}>
                            <p style={{ margin: 0, color: '#64748B', fontSize: '15px', lineHeight: '1.6' }}>
                              障害ログがありません。「+ 追加」ボタンから追加してください。
                            </p>
                          </div>
                        );
                      }
                      return null;
                    })()
                  ) : null}
                </div>
              </div>
            ) : (
              <div>
                <h2 style={{
                  marginTop: 0,
                  fontSize: '2.1em',
                  borderBottom: '4px solid #0066CC',
                  paddingBottom: '18px',
                  marginBottom: '36px',
                  color: '#0F172A',
                  letterSpacing: '0.8px',
                  fontWeight: '800',
                  lineHeight: '1.3',
                }}>
                  {customTabLabels[activeTab] || MONTHS.find(m => m.id === activeTab)?.label}
                </h2>
                
                {/* 月サマリ */}
                <MonthSummarySection
                  activeTab={activeTab}
                  activeSection={activeSection}
                  currentSummaryId={currentSummaryId}
                  currentTabData={currentTabData}
                  customTabLabels={customTabLabels}
                  editingMonth={editingMonth}
                  editingSection={editingSection}
                  editingContent={editingContent}
                  onSetEditingContent={setEditingContent}
                  onSaveEdit={handleSaveEdit}
                  onCancelEdit={handleCancelEdit}
                  onStartEditSummary={handleStartEditSummary}
                  onOpenAIGenerationModal={handleOpenAIGenerationModal}
                />
                
                {/* アイテム */}
                <div style={{ marginBottom: '32px' }}>
                  {currentTabData?.items && currentTabData.items.length > 0 && activeSection !== currentSummaryId ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
                      {currentTabData.items
                        .filter((item) => activeSection === item.id)
                        .map((item) => (
                          <IncidentItemCard
                            key={item.id}
                            item={item}
                            activeTab={activeTab}
                            editingMonth={editingMonth}
                            editingSection={editingSection}
                            editingItemTitle={editingItemTitle}
                            editingContent={editingContent}
                            editingItemDate={editingItemDate}
                            editingItemTime={editingItemTime}
                            onSetEditingItemTitle={setEditingItemTitle}
                            onSetEditingContent={setEditingContent}
                            onSetEditingItemDate={setEditingItemDate}
                            onSetEditingItemTime={setEditingItemTime}
                            onSetEditingMonth={setEditingMonth}
                            onSetEditingSection={setEditingSection}
                            onStartEditItem={handleStartEditItem}
                            onStartEditItemTitle={handleStartEditItemTitle}
                            onSaveEdit={handleSaveEdit}
                            onCancelEdit={handleCancelEdit}
                            onDeleteItem={handleDeleteItem}
                            monthContents={monthContents}
                            onSetMonthContents={setMonthContents}
                            onSetHasUnsavedChanges={setHasUnsavedChanges}
                            organizationId={organizationId}
                            incidentId={incidentId}
                          />
                        ))}
                    </div>
                  ) : activeSection !== 'summary' && (!currentTabData?.items || currentTabData.items.length === 0) ? (
                    (() => {
                      // 詳細ログタブにQA情報が登録されているかチェック
                      const detailLogTab = monthContents['first-half-summary'];
                      const hasQALogs = detailLogTab && typeof detailLogTab !== 'string' && detailLogTab.items.some(item => item.qaInfo);
                      
                      // QA情報が登録されていない場合のみ表示
                      if (!hasQALogs) {
                        return (
                          <div style={{
                            padding: '48px 40px',
                            textAlign: 'center',
                            background: 'linear-gradient(135deg, #F8FAFC 0%, #F1F5F9 100%)',
                            borderRadius: '12px',
                            border: '2px dashed #CBD5E1',
                          }}>
                            <p style={{ margin: 0, color: '#64748B', fontSize: '15px', lineHeight: '1.6' }}>
                              障害ログがありません。「+ 追加」ボタンから追加してください。
                            </p>
                          </div>
                        );
                      }
                      return null;
                    })()
                  ) : null}
                </div>
              </div>
            )}
          </main>

          {/* サイドバー */}
          {showSidebar ? (
            <SidebarSection
              currentTabData={currentTabData}
              activeSection={activeSection}
              currentSummaryId={currentSummaryId}
              expandedNavItems={expandedNavItems}
              activeTab={activeTab}
              incidentId={incidentId}
              isAddingItem={isAddingItem}
              monthContents={monthContents}
              onSetActiveSection={setActiveSection}
              onSetExpandedNavItems={setExpandedNavItems}
              onAddItem={handleAddItem}
              onMoveItemUp={handleMoveItemUp}
              onMoveItemDown={handleMoveItemDown}
              onDeleteItem={handleDeleteItem}
              onToggleSidebar={() => setShowSidebar(false)}
            />
          ) : (
            <button
              onClick={() => setShowSidebar(true)}
              style={{
                position: 'sticky',
                top: '20px',
                alignSelf: 'flex-start',
                padding: '12px 16px',
                backgroundColor: '#F3F4F6',
                color: '#374151',
                border: '1px solid #D1D5DB',
                borderRadius: '8px',
                fontSize: '13px',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                transition: 'all 0.2s',
                height: 'fit-content',
                boxShadow: '0 2px 4px rgba(0, 0, 0, 0.1)',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.backgroundColor = '#E5E7EB';
                e.currentTarget.style.borderColor = '#9CA3AF';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.backgroundColor = '#F3F4F6';
                e.currentTarget.style.borderColor = '#D1D5DB';
              }}
              title="ナビゲーションを表示"
            >
              <span>📋</span>
              <span>ナビ</span>
            </button>
          )}
        </div>
      </div>

      {/* AI生成モーダル */}
      <AIGenerationModal
        isOpen={isAIGenerationModalOpen}
        activeTab={activeTab}
        monthContents={monthContents}
        aiModelType={aiModelType}
        aiSelectedModel={aiSelectedModel}
        availableAiModels={availableAiModels}
        loadingAiLocalModels={loadingAiLocalModels}
        loadingAiLfm2Models={loadingAiLfm2Models}
        aiGenerationInput={aiGenerationInput}
        selectedItemIdsForAI={selectedItemIdsForAI}
        selectedSummaryIdsForAI={selectedSummaryIdsForAI}
        aiSummaryFormat={aiSummaryFormat}
        aiSummaryLength={aiSummaryLength}
        aiCustomPrompt={aiCustomPrompt}
        isAIGenerating={isAIGenerating}
        aiGeneratedContent={aiGeneratedContent}
        originalContent={originalContent}
        onSetAiModelType={setAiModelType}
        onSetAiSelectedModel={setAiSelectedModel}
        onSetAIGenerationInput={setAIGenerationInput}
        onSetSelectedItemIdsForAI={setSelectedItemIdsForAI}
        onSetSelectedSummaryIdsForAI={setSelectedSummaryIdsForAI}
        onSetAiSummaryFormat={setAiSummaryFormat}
        onSetAiSummaryLength={setAiSummaryLength}
        onSetAiCustomPrompt={setAiCustomPrompt}
        onSetAiGeneratedContent={setAiGeneratedContent}
        onSetOriginalContent={setOriginalContent}
        onGenerate={handleAIGenerate}
        onApply={handleAIApply}
        onCancel={handleAICancel}
      />
    </Layout>
  );
}

export default function IncidentLogDetailPage() {
  return (
    <Suspense fallback={
      <Layout>
        <div className="card" style={{ padding: '40px', textAlign: 'center' }}>
          <p>読み込み中...</p>
        </div>
      </Layout>
    }>
      <IncidentLogDetailPageContent />
    </Suspense>
  );
}
