import { useState } from 'react';
import { saveIncidentLog, deleteIncidentLog, generateUniqueIncidentLogId, getIncidentLogs, tauriAlert } from '@/lib/orgApi';
import type { OrgNodeData } from '@/components/OrgChart';
import type { IncidentLog } from '@/lib/orgApi';

// 開発環境でのみログを有効化するヘルパー関数
const isDev = process.env.NODE_ENV === 'development';
const devLog = (...args: any[]) => {
  if (isDev) {
    console.log(...args);
  }
};
const devWarn = (...args: any[]) => {
  if (isDev) {
    console.warn(...args);
  }
};

const toDateInputValue = (value: any): string => {
  if (!value) return '';
  let date: Date | null = null;
  if (value instanceof Date) {
    date = value;
  } else if (typeof value === 'number') {
    date = new Date(value);
  } else if (typeof value === 'string') {
    date = new Date(value);
  } else if (typeof value === 'object') {
    if (typeof value.toMillis === 'function') {
      date = new Date(value.toMillis());
    } else if (typeof value.seconds === 'number') {
      date = new Date(value.seconds * 1000);
    }
  }
  if (!date || Number.isNaN(date.getTime())) return '';
  return date.toISOString().slice(0, 10);
};

const toIsoFromDateInput = (value: string): string | undefined => {
  if (!value) return undefined;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return undefined;
  return date.toISOString();
};

interface UseIncidentLogHandlersProps {
  organizationId: string;
  organization: OrgNodeData | null;
  incidentLogs: IncidentLog[];
  setIncidentLogs: React.Dispatch<React.SetStateAction<IncidentLog[]>>;
}

export function useIncidentLogHandlers({
  organizationId,
  organization,
  incidentLogs,
  setIncidentLogs,
}: UseIncidentLogHandlersProps) {
  // 障害ログ追加モーダルの状態
  const [showAddIncidentLogModal, setShowAddIncidentLogModal] = useState(false);
  const [newIncidentLogTitle, setNewIncidentLogTitle] = useState('');
  const [newIncidentLogDescription, setNewIncidentLogDescription] = useState('');
  const [newIncidentLogId, setNewIncidentLogId] = useState<string>('');
  const [newIncidentLogServiceRequestNumber, setNewIncidentLogServiceRequestNumber] = useState('');
  const [newIncidentLogProblemSummary, setNewIncidentLogProblemSummary] = useState('');
  const [newIncidentLogResponsibleGroup, setNewIncidentLogResponsibleGroup] = useState('');
  const [newIncidentLogResponsiblePerson, setNewIncidentLogResponsiblePerson] = useState('');
  const [newIncidentLogResponsiblePersonNumber, setNewIncidentLogResponsiblePersonNumber] = useState('');
  const [newIncidentLogStatus, setNewIncidentLogStatus] = useState('');
  const [newIncidentLogCategory1, setNewIncidentLogCategory1] = useState('');
  const [newIncidentLogCategory2, setNewIncidentLogCategory2] = useState('');
  const [newIncidentLogCategory3, setNewIncidentLogCategory3] = useState('');
  const [savingIncidentLog, setSavingIncidentLog] = useState(false);
  
  // 障害ログ編集・削除の状態
  const [editingIncidentLogId, setEditingIncidentLogId] = useState<string | null>(null);
  const [editingIncidentLogTitle, setEditingIncidentLogTitle] = useState('');
  const [editingIncidentLogStatus, setEditingIncidentLogStatus] = useState('');
  const [editingIncidentLogResponsibleGroup, setEditingIncidentLogResponsibleGroup] = useState('');
  const [editingIncidentLogResponsiblePerson, setEditingIncidentLogResponsiblePerson] = useState('');
  const [editingIncidentLogCategory1, setEditingIncidentLogCategory1] = useState('');
  const [editingIncidentLogCategory2, setEditingIncidentLogCategory2] = useState('');
  const [editingIncidentLogCategory3, setEditingIncidentLogCategory3] = useState('');
  const [editingIncidentLogCreatedAt, setEditingIncidentLogCreatedAt] = useState('');
  const [editingIncidentLogCompletedAt, setEditingIncidentLogCompletedAt] = useState('');
  const [showDeleteIncidentLogConfirmModal, setShowDeleteIncidentLogConfirmModal] = useState(false);
  const [deleteTargetIncidentLogId, setDeleteTargetIncidentLogId] = useState<string | null>(null);

  // 障害ログ追加モーダルを開く
  const handleOpenAddIncidentLogModal = () => {
    const newId = generateUniqueIncidentLogId();
    setNewIncidentLogId(newId);
    setNewIncidentLogTitle('');
    setNewIncidentLogDescription('');
    setNewIncidentLogServiceRequestNumber('');
    setNewIncidentLogProblemSummary('');
    setNewIncidentLogResponsibleGroup('');
    setNewIncidentLogResponsiblePerson('');
    setNewIncidentLogResponsiblePersonNumber('');
    setNewIncidentLogStatus('');
    setNewIncidentLogCategory1('');
    setNewIncidentLogCategory2('');
    setNewIncidentLogCategory3('');
    setShowAddIncidentLogModal(true);
  };

  // 障害ログを追加
  const handleAddIncidentLog = async () => {
    if (!newIncidentLogTitle.trim()) {
      await tauriAlert('タイトルを入力してください');
      return;
    }

    // organizationオブジェクトから正しいIDを取得
    let validOrgId = organization?.id || organizationId;
    
    // organizationIdがorganizationsテーブルに存在するか確認
    if (validOrgId) {
      try {
        const { callTauriCommand } = await import('@/lib/localFirebase');
        const orgCheckResult = await callTauriCommand('doc_get', {
          collectionName: 'organizations',
          docId: validOrgId,
        });
        if (!orgCheckResult || !orgCheckResult.exists) {
          devWarn('⚠️ [handleAddIncidentLog] organizationIdがorganizationsテーブルに存在しません。名前で検索します:', {
            organizationId: validOrgId,
            organizationName: organization?.name,
          });
          // 名前で組織を検索
          if (organization?.name) {
            const { searchOrgsByName } = await import('@/lib/orgApi');
            const searchResults = await searchOrgsByName(organization.name);
            if (searchResults && searchResults.length > 0) {
              const exactMatch = searchResults.find((org: any) => org.name === organization.name);
              if (exactMatch && exactMatch.id) {
                validOrgId = exactMatch.id;
                devLog('✅ [handleAddIncidentLog] 名前で検索して正しいIDを取得:', validOrgId);
              } else if (searchResults[0] && searchResults[0].id) {
                validOrgId = searchResults[0].id;
                devWarn('⚠️ [handleAddIncidentLog] 完全一致が見つかりませんでした。最初の結果を使用:', validOrgId);
              }
            }
          }
        } else {
          devLog('✅ [handleAddIncidentLog] organizationIdがorganizationsテーブルに存在します:', validOrgId);
        }
      } catch (orgCheckError: any) {
        devWarn('⚠️ [handleAddIncidentLog] 組織IDの確認でエラー（続行します）:', orgCheckError);
      }
    }
    
    if (!validOrgId) {
      await tauriAlert('組織IDが取得できませんでした');
      return;
    }

    try {
      setSavingIncidentLog(true);
      devLog('📝 障害ログを追加します:', { 
        id: newIncidentLogId,
        organizationId: validOrgId, 
        title: newIncidentLogTitle.trim(),
      });
      
      const logId = await saveIncidentLog({
        id: newIncidentLogId,
        organizationId: validOrgId,
        title: newIncidentLogTitle.trim(),
        description: newIncidentLogDescription.trim() || undefined,
        serviceRequestNumber: newIncidentLogServiceRequestNumber.trim() || undefined,
        problemSummary: newIncidentLogProblemSummary.trim() || undefined,
        responsibleGroup: newIncidentLogResponsibleGroup.trim() || undefined,
        responsiblePerson: newIncidentLogResponsiblePerson.trim() || undefined,
        responsiblePersonNumber: newIncidentLogResponsiblePersonNumber.trim() || undefined,
        status: newIncidentLogStatus.trim() || undefined,
        category1: newIncidentLogCategory1.trim() || undefined,
        category2: newIncidentLogCategory2.trim() || undefined,
        category3: newIncidentLogCategory3.trim() || undefined,
      });
      
      devLog('✅ 障害ログを追加しました。ID:', logId);
      
      // 現在の組織の障害ログを再取得
      const newLogs = await getIncidentLogs(validOrgId);
      devLog('📋 再取得した障害ログリスト数:', newLogs.length);
      
      // 既存の障害ログから、現在の組織の障害ログを除外し、新しい障害ログを追加
      const otherOrgLogs = incidentLogs.filter(l => l.organizationId !== validOrgId);
      const updatedLogs = [...otherOrgLogs, ...newLogs];
      setIncidentLogs(updatedLogs);
      
      // モーダルを閉じてフォームをリセット
      setShowAddIncidentLogModal(false);
      setNewIncidentLogTitle('');
      setNewIncidentLogDescription('');
      setNewIncidentLogId('');
      setNewIncidentLogServiceRequestNumber('');
      setNewIncidentLogProblemSummary('');
      setNewIncidentLogResponsibleGroup('');
      setNewIncidentLogResponsiblePerson('');
      setNewIncidentLogResponsiblePersonNumber('');
      setNewIncidentLogStatus('');
      setNewIncidentLogCategory1('');
      setNewIncidentLogCategory2('');
      setNewIncidentLogCategory3('');
      
      await tauriAlert('障害ログを追加しました');
    } catch (error: any) {
      console.error('❌ 障害ログの追加に失敗しました:', error);
      await tauriAlert(`追加に失敗しました: ${error?.message || '不明なエラー'}`);
    } finally {
      setSavingIncidentLog(false);
    }
  };

  // 障害ログの編集を開始
  const handleStartEditIncidentLog = (log: IncidentLog) => {
    setEditingIncidentLogId(log.id);
    setEditingIncidentLogTitle(log.title);
    setEditingIncidentLogStatus(log.status || '');
    setEditingIncidentLogResponsibleGroup(log.responsibleGroup || '');
    setEditingIncidentLogResponsiblePerson(log.responsiblePerson || '');
    setEditingIncidentLogCategory1(log.category1 || '');
    setEditingIncidentLogCategory2(log.category2 || '');
    setEditingIncidentLogCategory3(log.category3 || '');
    setEditingIncidentLogCreatedAt(toDateInputValue(log.createdAt));
    setEditingIncidentLogCompletedAt(toDateInputValue(log.updatedAt));
  };

  // 障害ログの編集をキャンセル
  const handleCancelEditIncidentLog = () => {
    setEditingIncidentLogId(null);
    setEditingIncidentLogTitle('');
    setEditingIncidentLogStatus('');
    setEditingIncidentLogResponsibleGroup('');
    setEditingIncidentLogResponsiblePerson('');
    setEditingIncidentLogCategory1('');
    setEditingIncidentLogCategory2('');
    setEditingIncidentLogCategory3('');
    setEditingIncidentLogCreatedAt('');
    setEditingIncidentLogCompletedAt('');
  };

  // 障害ログの編集を保存
  const handleSaveEditIncidentLog = async (logId: string) => {
    if (!editingIncidentLogTitle.trim()) {
      await tauriAlert('タイトルを入力してください');
      return;
    }

    try {
      setSavingIncidentLog(true);
      const log = incidentLogs.find(l => l.id === logId);
      if (!log) {
        throw new Error('障害ログが見つかりません');
      }

      await saveIncidentLog({
        ...log,
        title: editingIncidentLogTitle.trim(),
        status: editingIncidentLogStatus.trim() || undefined,
        responsibleGroup: editingIncidentLogResponsibleGroup.trim() || undefined,
        responsiblePerson: editingIncidentLogResponsiblePerson.trim() || undefined,
        category1: editingIncidentLogCategory1.trim() || undefined,
        category2: editingIncidentLogCategory2.trim() || undefined,
        category3: editingIncidentLogCategory3.trim() || undefined,
        createdAt: toIsoFromDateInput(editingIncidentLogCreatedAt),
        updatedAt: toIsoFromDateInput(editingIncidentLogCompletedAt),
      });

      const validOrgId = organization?.id || organizationId;
      const newLogs = await getIncidentLogs(validOrgId);
      
      // 既存の障害ログから、現在の組織の障害ログを除外し、新しい障害ログを追加
      const otherOrgLogs = incidentLogs.filter(l => l.organizationId !== validOrgId);
      const updatedLogs = [...otherOrgLogs, ...newLogs];
      setIncidentLogs(updatedLogs);
      
      setEditingIncidentLogId(null);
      setEditingIncidentLogTitle('');
      setEditingIncidentLogStatus('');
      setEditingIncidentLogResponsibleGroup('');
      setEditingIncidentLogResponsiblePerson('');
      setEditingIncidentLogCategory1('');
      setEditingIncidentLogCategory2('');
      setEditingIncidentLogCategory3('');
      setEditingIncidentLogCreatedAt('');
      setEditingIncidentLogCompletedAt('');
      
      await tauriAlert('障害ログを更新しました');
    } catch (error: any) {
      console.error('❌ 障害ログの更新に失敗しました:', error);
      await tauriAlert(`更新に失敗しました: ${error?.message || '不明なエラー'}`);
    } finally {
      setSavingIncidentLog(false);
    }
  };

  // 障害ログの削除をリクエスト
  const handleDeleteIncidentLog = (logId: string) => {
    setDeleteTargetIncidentLogId(logId);
    setShowDeleteIncidentLogConfirmModal(true);
  };

  // 障害ログの削除を確認
  const confirmDeleteIncidentLog = async () => {
    if (!deleteTargetIncidentLogId) {
      return;
    }

    const logId = deleteTargetIncidentLogId;
    const log = incidentLogs.find(l => l.id === logId);
    const logTitle = log?.title || 'この障害ログ';
    
    setShowDeleteIncidentLogConfirmModal(false);
    setDeleteTargetIncidentLogId(null);
    
    try {
      setSavingIncidentLog(true);
      await deleteIncidentLog(logId);
      
      const validOrgId = organization?.id || organizationId;
      const newLogs = await getIncidentLogs(validOrgId);
      
      // 既存の障害ログから、現在の組織の障害ログを除外し、新しい障害ログを追加
      const otherOrgLogs = incidentLogs.filter(l => l.organizationId !== validOrgId);
      const updatedLogs = [...otherOrgLogs, ...newLogs];
      setIncidentLogs(updatedLogs);
      
      await tauriAlert('障害ログを削除しました');
    } catch (error: any) {
      console.error('❌ 障害ログの削除に失敗しました:', error);
      await tauriAlert(`削除に失敗しました: ${error?.message || '不明なエラー'}`);
    } finally {
      setSavingIncidentLog(false);
    }
  };

  // 障害ログの削除をキャンセル
  const cancelDeleteIncidentLog = () => {
    setShowDeleteIncidentLogConfirmModal(false);
    setDeleteTargetIncidentLogId(null);
  };

  return {
    // 状態
    showAddIncidentLogModal,
    newIncidentLogId,
    newIncidentLogTitle,
    newIncidentLogDescription,
    newIncidentLogServiceRequestNumber,
    newIncidentLogProblemSummary,
    newIncidentLogResponsibleGroup,
    newIncidentLogResponsiblePerson,
    newIncidentLogResponsiblePersonNumber,
    newIncidentLogStatus,
    newIncidentLogCategory1,
    newIncidentLogCategory2,
    newIncidentLogCategory3,
    savingIncidentLog,
    editingIncidentLogId,
    editingIncidentLogTitle,
    editingIncidentLogStatus,
    editingIncidentLogResponsibleGroup,
    editingIncidentLogResponsiblePerson,
    editingIncidentLogCategory1,
    editingIncidentLogCategory2,
    editingIncidentLogCategory3,
    editingIncidentLogCreatedAt,
    editingIncidentLogCompletedAt,
    showDeleteIncidentLogConfirmModal,
    deleteTargetIncidentLogId,
    // セッター
    setShowAddIncidentLogModal,
    setNewIncidentLogTitle,
    setNewIncidentLogDescription,
    setNewIncidentLogId,
    setNewIncidentLogServiceRequestNumber,
    setNewIncidentLogProblemSummary,
    setNewIncidentLogResponsibleGroup,
    setNewIncidentLogResponsiblePerson,
    setNewIncidentLogResponsiblePersonNumber,
    setNewIncidentLogStatus,
    setNewIncidentLogCategory1,
    setNewIncidentLogCategory2,
    setNewIncidentLogCategory3,
    setEditingIncidentLogTitle,
    setEditingIncidentLogStatus,
    setEditingIncidentLogResponsibleGroup,
    setEditingIncidentLogResponsiblePerson,
    setEditingIncidentLogCategory1,
    setEditingIncidentLogCategory2,
    setEditingIncidentLogCategory3,
    setEditingIncidentLogCreatedAt,
    setEditingIncidentLogCompletedAt,
    // ハンドラー
    handleOpenAddIncidentLogModal,
    handleAddIncidentLog,
    handleStartEditIncidentLog,
    handleCancelEditIncidentLog,
    handleSaveEditIncidentLog,
    handleDeleteIncidentLog,
    confirmDeleteIncidentLog,
    cancelDeleteIncidentLog,
  };
}

