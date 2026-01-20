import { useState, useCallback } from 'react';
import { saveIncidentLog } from '@/lib/orgApi';
import type { IncidentLog } from '@/lib/orgApi';
import type { TabType, MonthTab, SummaryTab, MonthContent, IncidentLogData } from '../types';
import { SUMMARY_TABS, MONTHS } from '../constants';
import { devLog } from '../utils';

interface UseEditModeProps {
  monthContents: IncidentLogData;
  setMonthContents: (contents: IncidentLogData) => void;
  incidentLog: IncidentLog | null;
  setHasUnsavedChanges: (hasChanges: boolean) => void;
  setSavingStatus: (status: 'idle' | 'saving' | 'saved') => void;
}

export function useEditMode({
  monthContents,
  setMonthContents,
  incidentLog,
  setHasUnsavedChanges,
  setSavingStatus,
}: UseEditModeProps) {
  // 編集モード
  const [editingMonth, setEditingMonth] = useState<MonthTab | SummaryTab | null>(null);
  const [editingSection, setEditingSection] = useState<string | null>(null);
  const [editingContent, setEditingContent] = useState('');
  const [editingItemTitle, setEditingItemTitle] = useState('');
  const [editingItemDate, setEditingItemDate] = useState('');
  const [editingItemTime, setEditingItemTime] = useState('');

  // サマリの編集開始
  const handleStartEditSummary = useCallback((tab: TabType) => {
    setEditingMonth(tab);
    const tabData = monthContents[tab] as MonthContent | undefined;
    const summaryId = tabData?.summaryId;
    if (summaryId) {
      setEditingSection(summaryId);
      setEditingContent(tabData?.summary || '');
    }
  }, [monthContents]);

  // アイテムの編集開始
  const handleStartEditItem = useCallback((tab: TabType, itemId: string) => {
    setEditingMonth(tab);
    setEditingSection(itemId);
    const tabData = monthContents[tab] as MonthContent | undefined;
    const item = tabData?.items?.find(i => i.id === itemId);
    setEditingContent(item?.content || '');
    setEditingItemTitle(item?.title || '');
    
    const dateStr = item?.date || '';
    if (dateStr) {
      const dateMatch = dateStr.match(/^(\d{4}-\d{2}-\d{2})/);
      if (dateMatch) {
        setEditingItemDate(dateMatch[1]);
        const timePart = dateStr.substring(10).trim();
        setEditingItemTime(timePart);
      } else {
        setEditingItemDate('');
        setEditingItemTime(dateStr);
      }
    } else {
      setEditingItemDate('');
      setEditingItemTime('');
    }
  }, [monthContents]);
  
  // アイテムのタイトル編集開始
  const handleStartEditItemTitle = useCallback((tab: TabType, itemId: string) => {
    setEditingMonth(tab);
    setEditingSection(`${itemId}-title`);
    const tabData = monthContents[tab] as MonthContent | undefined;
    const item = tabData?.items?.find(i => i.id === itemId);
    setEditingItemTitle(item?.title || '');
  }, [monthContents]);

  // 編集キャンセル
  const handleCancelEdit = useCallback(() => {
    setEditingMonth(null);
    setEditingSection(null);
    setEditingContent('');
    setEditingItemTitle('');
    setEditingItemDate('');
    setEditingItemTime('');
  }, []);

  // 編集保存
  const handleSaveEdit = useCallback(async () => {
    if (!editingMonth || !editingSection) return;
    
    setSavingStatus('saving');
    
    let updatedContents: typeof monthContents = monthContents;
    setMonthContents(prev => {
      const updated = { ...prev };
      const tabData = updated[editingMonth] as MonthContent | undefined;
      
      if (!tabData) {
        return prev;
      }

      if (editingSection === tabData.summaryId) {
        // サマリの編集
        updated[editingMonth] = {
          ...tabData,
          summary: editingContent,
        };
      } else if (editingSection.endsWith('-title')) {
        // タイトルの編集
        const itemId = editingSection.replace('-title', '');
        const updatedItems = tabData.items.map(item => 
          item.id === itemId 
            ? { ...item, title: editingItemTitle }
            : item
        );
        updated[editingMonth] = {
          ...tabData,
          items: updatedItems,
        };
      } else {
        // アイテムのコンテンツ編集
        const itemId = editingSection;
        const dateStr = editingItemDate 
          ? `${editingItemDate}${editingItemTime ? ' ' + editingItemTime : ''}`.trim()
          : editingItemTime;
        
        const updatedItems = tabData.items.map(item => 
          item.id === itemId 
            ? { 
                ...item, 
                content: editingContent,
                date: dateStr || item.date,
              }
            : item
        );
        updated[editingMonth] = {
          ...tabData,
          items: updatedItems,
        };
      }
      
      updatedContents = updated;
      return updated;
    });

    // データベースに保存
    if (incidentLog) {
      try {
        const dataToSave = {
          ...updatedContents,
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
        return;
      }
    }

    // 編集モードを終了
    handleCancelEdit();
  }, [editingMonth, editingSection, editingContent, editingItemTitle, editingItemDate, editingItemTime, monthContents, setMonthContents, incidentLog, setHasUnsavedChanges, setSavingStatus, handleCancelEdit]);

  // アイテム削除
  const handleDeleteItem = useCallback(async (tab: TabType, itemId: string) => {
    let updatedContents: typeof monthContents;
    
    setMonthContents(prev => {
      const updated = { ...prev };
      const tabData = updated[tab] as MonthContent | undefined;
      if (tabData) {
        updated[tab] = {
          ...tabData,
          items: tabData.items.filter(item => item.id !== itemId),
        };
      }
      updatedContents = updated;
      return updated;
    });
    setHasUnsavedChanges(true);
    
    // 自動保存
    if (incidentLog && updatedContents) {
      try {
        const contentJson = JSON.stringify(updatedContents, null, 2);
        await saveIncidentLog({
          ...incidentLog,
          content: contentJson,
        });
        setHasUnsavedChanges(false);
      } catch (error: any) {
        console.error('❌ [handleDeleteItem] 自動保存に失敗しました:', error);
      }
    }
  }, [setMonthContents, setHasUnsavedChanges, monthContents, incidentLog]);

  return {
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
  };
}

