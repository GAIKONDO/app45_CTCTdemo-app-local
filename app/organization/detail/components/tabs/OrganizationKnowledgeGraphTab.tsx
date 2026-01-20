/**
 * 組織専用ナレッジグラフタブコンテンツ
 */

'use client';

import { useState, useEffect } from 'react';
// import KnowledgeGraph2D from '@/components/KnowledgeGraph2D';
import KnowledgeGraph3D from '@/components/KnowledgeGraph3D';
import { useEmbeddingRegeneration } from '@/components/EmbeddingRegenerationContext';
import VersionCheckModal from '@/components/knowledge-graph/modals/VersionCheckModal';
import EntityDetailModal from '@/components/knowledge-graph/modals/EntityDetailModal';
import RelationDetailModal from '@/components/knowledge-graph/modals/RelationDetailModal';
import IncidentSummaryModal from '@/components/knowledge-graph/modals/IncidentSummaryModal';
import DeleteEntityModal from '@/components/knowledge-graph/modals/DeleteEntityModal';
import BulkDeleteModal from '@/components/knowledge-graph/modals/BulkDeleteModal';
import EmbeddingRegenerationModal from '@/components/knowledge-graph/modals/EmbeddingRegenerationModal';
import KnowledgeGraphFilters from '@/components/knowledge-graph/filters/KnowledgeGraphFilters';
import EntityRelationList from '@/components/knowledge-graph/EntityRelationList';
import ViewModeSwitcher from '@/components/knowledge-graph/ViewModeSwitcher';
import { useKnowledgeGraphData } from '@/components/knowledge-graph/hooks/useKnowledgeGraphData';
import { useKnowledgeGraphFilters } from '@/components/knowledge-graph/hooks/useKnowledgeGraphFilters';
import { useEntityDeletion } from '@/components/knowledge-graph/hooks/useEntityDeletion';
import { useEmbeddingRegenerationState } from '@/components/knowledge-graph/hooks/useEmbeddingRegenerationState';
import { useVersionCheck } from '@/components/knowledge-graph/hooks/useVersionCheck';
import { useDevConsoleCommands } from '@/components/knowledge-graph/hooks/useDevConsoleCommands';
import { entityTypeLabels, relationTypeLabels } from '@/components/knowledge-graph/constants/typeLabels';
import type { Entity } from '@/types/entity';
import { getIncidentAiSummaries, getIncidentAiSummaryDetail, type IncidentAiSummaryRow, type IncidentAiSummaryDetail } from '@/lib/incidentAiGraph';
import type { IncidentAISummarySectionType } from '@/lib/incidentLogTopicEmbeddings';

export function OrganizationKnowledgeGraphTab({ organizationId }: { organizationId?: string }) {
  // データ読み込みロジックをカスタムフックに抽出
  const {
    entities,
    setEntities,
    relations,
    setRelations,
    topics,
    setTopics,
    organizations,
    setOrganizations,
    members,
    setMembers,
    isLoading,
    isLoadingFilters,
    searchResultEntityIds,
    setSearchResultEntityIds,
    searchResultRelationIds,
    setSearchResultRelationIds,
    highlightedEntityId,
    setHighlightedEntityId,
    highlightedRelationId,
    setHighlightedRelationId,
    selectedEntity,
    setSelectedEntity,
    selectedRelation,
    setSelectedRelation,
    viewMode,
    setViewMode,
  } = useKnowledgeGraphData(organizationId);

  const [entitySearchQuery, setEntitySearchQuery] = useState('');
  const [entityTypeFilter, setEntityTypeFilter] = useState<string>('all');
  const [relationSearchQuery, setRelationSearchQuery] = useState('');
  const [relationTypeFilter, setRelationTypeFilter] = useState<string>('all');
  const [topicSearchQuery, setTopicSearchQuery] = useState('');
  const [incidentAiSummaries, setIncidentAiSummaries] = useState<IncidentAiSummaryRow[]>([]);
  const [summaryModalState, setSummaryModalState] = useState<{ incidentLogId: string; sectionType: IncidentAISummarySectionType } | null>(null);
  const [summaryModalData, setSummaryModalData] = useState<IncidentAiSummaryDetail | null>(null);
  const [summaryModalLoading, setSummaryModalLoading] = useState(false);
  
  // ページネーション状態
  const [entityPage, setEntityPage] = useState(1);
  const [relationPage, setRelationPage] = useState(1);
  const [topicPage, setTopicPage] = useState(1);
  const ITEMS_PER_PAGE = 50;
  
  // フィルター状態
  const [selectedOrganizationIdsState, setSelectedOrganizationIdsState] = useState<Set<string>>(
    organizationId ? new Set([organizationId]) : new Set()
  );
  const setSelectedOrganizationIds = (ids: Set<string>) => {
    if (organizationId) {
      setSelectedOrganizationIdsState(new Set([organizationId]));
      return;
    }
    setSelectedOrganizationIdsState(ids);
  };
  const [selectedMemberIds, setSelectedMemberIds] = useState<Set<string>>(new Set());
  const [dateFilterType, setDateFilterType] = useState<'none' | 'created' | 'updated' | 'registered'>('none');
  const [dateRangeStart, setDateRangeStart] = useState<string>('');
  const [dateRangeEnd, setDateRangeEnd] = useState<string>('');
  const [selectedImportance, setSelectedImportance] = useState<Set<'high' | 'medium' | 'low'>>(new Set());
  const [showOrganizationFilter, setShowOrganizationFilter] = useState(false);
  const [showMemberFilter, setShowMemberFilter] = useState(false);
  const [showImportanceFilter, setShowImportanceFilter] = useState(false);

  // 組織IDが指定されている場合はフィルターを固定
  useEffect(() => {
    if (organizationId) {
      setSelectedOrganizationIdsState(new Set([organizationId]));
    }
  }, [organizationId]);

  useEffect(() => {
    let cancelled = false;
    const loadIncidentSummaries = async () => {
      try {
        const rows = await getIncidentAiSummaries(organizationId);
        if (!cancelled) {
          setIncidentAiSummaries(rows);
        }
      } catch (error) {
        console.error('❌ 障害ログAIサマリの読み込みエラー:', error);
        if (!cancelled) {
          setIncidentAiSummaries([]);
        }
      }
    };
    loadIncidentSummaries();
    return () => {
      cancelled = true;
    };
  }, [organizationId]);

  useEffect(() => {
    let cancelled = false;
    const loadSummary = async () => {
      if (!summaryModalState) {
        setSummaryModalData(null);
        return;
      }
      setSummaryModalLoading(true);
      try {
        const data = await getIncidentAiSummaryDetail({
          incidentLogId: summaryModalState.incidentLogId,
          sectionType: summaryModalState.sectionType,
        });
        if (!cancelled) {
          setSummaryModalData(data);
        }
      } catch (error) {
        console.error('❌ 障害サマリの取得エラー:', error);
        if (!cancelled) {
          setSummaryModalData(null);
        }
      } finally {
        if (!cancelled) {
          setSummaryModalLoading(false);
        }
      }
    };
    loadSummary();
    return () => {
      cancelled = true;
    };
  }, [summaryModalState]);
  
  // バージョンチェック関連のロジックをカスタムフックに抽出
  const {
    showVersionCheck,
    setShowVersionCheck,
    outdatedEntities,
    outdatedRelations,
    isCheckingVersion,
    handleCheckVersion,
  } = useVersionCheck();
  
  // 一括削除の状態
  const [selectedEntityIds, setSelectedEntityIds] = useState<Set<string>>(new Set());
  
  // エンティティ削除処理をカスタムフックに抽出
  const {
    deleteTargetEntityId,
    setDeleteTargetEntityId,
    showDeleteEntityModal,
    setShowDeleteEntityModal,
    isDeletingEntity,
    showBulkDeleteModal,
    setShowBulkDeleteModal,
    isBulkDeleting,
    handleDeleteEntity,
    handleBulkDeleteEntities,
  } = useEntityDeletion({
    entities,
    setEntities,
    setRelations,
    selectedEntityIds,
    setSelectedEntityIds,
  });
  
  // 開発用コンソールコマンドを登録
  useDevConsoleCommands(setEntities, setRelations);

  // フィルタリングロジックをカスタムフックに抽出
  const {
    filteredEntities,
    filteredRelations,
    filteredTopics,
    paginatedEntities,
    paginatedRelations,
    totalEntityPages,
    totalRelationPages,
    filteredRelationIds,
  } = useKnowledgeGraphFilters({
    entities,
    relations,
    topics,
    members,
    entitySearchQuery,
    entityTypeFilter,
    relationSearchQuery,
    relationTypeFilter,
    topicSearchQuery,
    selectedOrganizationIds: selectedOrganizationIdsState,
    selectedMemberIds,
    dateFilterType,
    dateRangeStart,
    dateRangeEnd,
    selectedImportance,
    searchResultEntityIds,
    searchResultRelationIds,
    relationTypeLabels,
    entityPage,
    relationPage,
    topicPage,
    ITEMS_PER_PAGE,
    setEntityPage,
    setRelationPage,
    setTopicPage,
  });

  // 埋め込み再生成のグローバル状態管理
  const { startRegeneration, completeRegeneration, cancelRegeneration } = useEmbeddingRegeneration();
  
  // 埋め込み再生成関連の状態をカスタムフックに抽出（リスト表示の対象に合わせる）
  const {
    showRegenerationModal,
    setShowRegenerationModal,
    selectedTypeFilter,
    setSelectedTypeFilter,
    regenerationType,
    setRegenerationType,
    missingCounts,
    setMissingCounts,
    isCountingMissing,
    setIsCountingMissing,
    showCleanupConfirm,
    setShowCleanupConfirm,
    showRepairEntityConfirm,
    setShowRepairEntityConfirm,
    showRepairRelationConfirm,
    setShowRepairRelationConfirm,
    showRepairTopicConfirm,
    setShowRepairTopicConfirm,
    isRegeneratingEmbeddings,
    setIsRegeneratingEmbeddings,
    regenerationProgress,
    setRegenerationProgress,
    isCancelledRef,
    updateMissingCountsOrganization,
  } = useEmbeddingRegenerationState({
    entities: filteredEntities,
    relations: filteredRelations,
    topics: filteredTopics,
  });

  const filteredIncidentSummaries = incidentAiSummaries.filter(summary => {
    if (selectedOrganizationIdsState.size === 0) return true;
    return summary.organizationId && selectedOrganizationIdsState.has(summary.organizationId);
  });

  const handleEntityClick = (entity: Entity) => {
    const metadata = entity.metadata as any;
    if (metadata?.source === 'incident-ai' && metadata?.incidentLogId && metadata?.sectionType) {
      setSummaryModalState({
        incidentLogId: metadata.incidentLogId,
        sectionType: metadata.sectionType as IncidentAISummarySectionType,
      });
      return;
    }
    setSelectedEntity(entity);
  };

  return (
    <>
      <div style={{ padding: '24px' }}>
        <div style={{ marginBottom: '24px' }}>
          <h1 style={{ fontSize: '24px', fontWeight: 600, color: '#1a1a1a', marginBottom: '8px' }}>
            ナレッジグラフ（組織内）
          </h1>
          <p style={{ fontSize: '14px', color: '#6B7280' }}>
            対象組織のデータのみを表示します
            <br />
            <span style={{ fontSize: '12px', color: '#9CA3AF' }}>
              参照テーブル: <code style={{ backgroundColor: '#F3F4F6', padding: '2px 6px', borderRadius: '4px' }}>entities</code>, <code style={{ backgroundColor: '#F3F4F6', padding: '2px 6px', borderRadius: '4px' }}>topicRelations</code>
            </span>
          </p>
        </div>

        {/* フィルターセクション */}
        <KnowledgeGraphFilters
          organizations={organizationId ? organizations.filter(org => org.id === organizationId) : organizations}
          members={members}
          selectedOrganizationIds={selectedOrganizationIdsState}
          setSelectedOrganizationIds={setSelectedOrganizationIds}
          selectedMemberIds={selectedMemberIds}
          setSelectedMemberIds={setSelectedMemberIds}
          dateFilterType={dateFilterType}
          setDateFilterType={setDateFilterType}
          dateRangeStart={dateRangeStart}
          setDateRangeStart={setDateRangeStart}
          dateRangeEnd={dateRangeEnd}
          setDateRangeEnd={setDateRangeEnd}
          selectedImportance={selectedImportance}
          setSelectedImportance={setSelectedImportance}
          isLoadingFilters={isLoadingFilters}
          showOrganizationFilter={showOrganizationFilter}
          setShowOrganizationFilter={setShowOrganizationFilter}
          showMemberFilter={showMemberFilter}
          setShowMemberFilter={setShowMemberFilter}
          showImportanceFilter={showImportanceFilter}
          setShowImportanceFilter={setShowImportanceFilter}
        />

        {/* ビューモード切り替えと埋め込み再生成 */}
        <ViewModeSwitcher
          viewMode={viewMode}
          setViewMode={setViewMode}
          isCheckingVersion={isCheckingVersion}
          onCheckVersion={handleCheckVersion}
          isRegeneratingEmbeddings={isRegeneratingEmbeddings}
          regenerationProgress={regenerationProgress}
          onOpenRegenerationModal={() => {
            setRegenerationType('missing');
            setShowRegenerationModal(true);
          }}
        />

        {isLoading ? (
          <div style={{ padding: '40px', textAlign: 'center', color: '#6B7280' }}>
            ナレッジグラフデータを読み込み中...
          </div>
        ) : (
          <>
            {/* リスト表示 */}
            {viewMode === 'list' && (
              <EntityRelationList
                entities={entities}
                relations={relations}
                incidentSummaries={filteredIncidentSummaries}
                filteredEntities={filteredEntities}
                filteredRelations={filteredRelations}
                paginatedEntities={paginatedEntities}
                paginatedRelations={paginatedRelations}
                entityPage={entityPage}
                setEntityPage={setEntityPage}
                totalEntityPages={totalEntityPages}
                relationPage={relationPage}
                setRelationPage={setRelationPage}
                totalRelationPages={totalRelationPages}
                entitySearchQuery={entitySearchQuery}
                setEntitySearchQuery={setEntitySearchQuery}
                relationSearchQuery={relationSearchQuery}
                setRelationSearchQuery={setRelationSearchQuery}
                entityTypeFilter={entityTypeFilter}
                setEntityTypeFilter={setEntityTypeFilter}
                relationTypeFilter={relationTypeFilter}
                setRelationTypeFilter={setRelationTypeFilter}
                selectedEntityIds={selectedEntityIds}
                setSelectedEntityIds={setSelectedEntityIds}
                entityTypeLabels={entityTypeLabels}
                relationTypeLabels={relationTypeLabels}
                isDeletingEntity={isDeletingEntity}
                isBulkDeleting={isBulkDeleting}
                setDeleteTargetEntityId={setDeleteTargetEntityId}
                setShowDeleteEntityModal={setShowDeleteEntityModal}
                setShowBulkDeleteModal={setShowBulkDeleteModal}
              />
            )}

            {/* 3Dグラフ表示 */}
            {viewMode === 'graph3d' && (
              <div style={{ height: '600px', border: '1px solid #E5E7EB', borderRadius: '8px', overflow: 'hidden' }}>
                <KnowledgeGraph3D
                  entities={filteredEntities}
                  relations={filteredRelations}
                  isLoading={false}
                  maxNodes={1000}
                  onEntityClick={handleEntityClick}
                  highlightedEntityId={highlightedEntityId}
                  highlightedRelationId={highlightedRelationId}
                />
              </div>
            )}
          </>
        )}
      </div>

      {/* 埋め込み再生成モーダル（処理中でも表示可能） */}
      <EmbeddingRegenerationModal
        isOpen={showRegenerationModal}
        onClose={() => setShowRegenerationModal(false)}
        regenerationProgress={regenerationProgress}
        setRegenerationProgress={setRegenerationProgress}
        regenerationType={regenerationType}
        setRegenerationType={setRegenerationType}
        missingCounts={missingCounts}
        setMissingCounts={setMissingCounts}
        isCountingMissing={isCountingMissing}
        setIsCountingMissing={setIsCountingMissing}
        showCleanupConfirm={showCleanupConfirm}
        setShowCleanupConfirm={setShowCleanupConfirm}
        showRepairEntityConfirm={showRepairEntityConfirm}
        setShowRepairEntityConfirm={setShowRepairEntityConfirm}
        showRepairRelationConfirm={showRepairRelationConfirm}
        setShowRepairRelationConfirm={setShowRepairRelationConfirm}
        showRepairTopicConfirm={showRepairTopicConfirm}
        setShowRepairTopicConfirm={setShowRepairTopicConfirm}
        isRegeneratingEmbeddings={isRegeneratingEmbeddings}
        setIsRegeneratingEmbeddings={setIsRegeneratingEmbeddings}
        isCancelledRef={isCancelledRef}
        organizations={organizations}
        entities={entities}
        relations={relations}
        topics={topics}
        updateMissingCountsOrganization={updateMissingCountsOrganization}
        startRegeneration={startRegeneration}
        completeRegeneration={completeRegeneration}
        cancelRegeneration={cancelRegeneration}
      />

      {/* バージョンチェックモーダル */}
      <VersionCheckModal
        isOpen={showVersionCheck}
        onClose={() => setShowVersionCheck(false)}
        outdatedEntities={outdatedEntities}
        outdatedRelations={outdatedRelations}
        onOpenRegenerationModal={() => setShowRegenerationModal(true)}
      />

      {/* エンティティ/リレーション詳細表示モーダル */}
      <EntityDetailModal
        entity={selectedEntity}
        entityTypeLabels={entityTypeLabels}
        onClose={() => setSelectedEntity(null)}
      />
      <RelationDetailModal
        relation={selectedRelation}
        relationTypeLabels={relationTypeLabels}
        onClose={() => setSelectedRelation(null)}
      />

      <IncidentSummaryModal
        isOpen={!!summaryModalState}
        isLoading={summaryModalLoading}
        summary={summaryModalData}
        onClose={() => setSummaryModalState(null)}
      />

      {/* エンティティ削除確認モーダル */}
      <DeleteEntityModal
        isOpen={showDeleteEntityModal}
        entityId={deleteTargetEntityId}
        entities={entities}
        relations={relations}
        isDeleting={isDeletingEntity}
        onClose={() => {
          setShowDeleteEntityModal(false);
          setDeleteTargetEntityId(null);
        }}
        onConfirm={handleDeleteEntity}
      />

      {/* 一括削除確認モーダル */}
      <BulkDeleteModal
        isOpen={showBulkDeleteModal}
        selectedEntityIds={selectedEntityIds}
        entities={entities}
        relations={relations}
        entityTypeLabels={entityTypeLabels}
        isDeleting={isBulkDeleting}
        onClose={() => setShowBulkDeleteModal(false)}
        onConfirm={handleBulkDeleteEntities}
      />
    </>
  );
}

