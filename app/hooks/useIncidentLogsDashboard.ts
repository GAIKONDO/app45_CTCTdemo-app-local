'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import { getAllIncidentLogs } from '@/lib/orgApi';
import type { IncidentLog } from '@/lib/orgApi';

interface UseIncidentLogsDashboardProps {
  // 将来的にフィルター用のpropsを追加可能
}

interface IncidentLogsStatistics {
  totalCount: number;
  statusCounts: Record<string, number>;
  recent30DaysCount: number;
  recent90DaysCount: number;
  unresolvedCount: number;
  category1Counts: Record<string, number>;
  category2Counts: Record<string, number>;
  category3Counts: Record<string, number>;
}

interface IncidentLogsFilters {
  dateRange: 'all' | '7days' | '30days' | '90days';
  status: string;
  category1: string;
  category2: string;
  category3: string;
}

export function useIncidentLogsDashboard(props?: UseIncidentLogsDashboardProps) {
  const [allIncidentLogs, setAllIncidentLogs] = useState<IncidentLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filters, setFilters] = useState<IncidentLogsFilters>({
    dateRange: 'all',
    status: 'all',
    category1: 'all',
    category2: 'all',
    category3: 'all',
  });

  // フィルター適用済みのログを計算
  const filteredLogs = useMemo(() => {
    let filtered = [...allIncidentLogs];

    // 期間フィルター
    if (filters.dateRange !== 'all') {
      const now = new Date();
      let daysAgo: Date;
      switch (filters.dateRange) {
        case '7days':
          daysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
          break;
        case '30days':
          daysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
          break;
        case '90days':
          daysAgo = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);
          break;
        default:
          daysAgo = new Date(0);
      }

      filtered = filtered.filter((log) => {
        if (!log.createdAt) return false;
        const createdAt = typeof log.createdAt === 'string' 
          ? new Date(log.createdAt) 
          : (log.createdAt.toMillis ? new Date(log.createdAt.toMillis()) : null);
        return createdAt && createdAt >= daysAgo;
      });
    }

    // ステータスフィルター
    if (filters.status !== 'all') {
      filtered = filtered.filter((log) => {
        const status = log.status || '未設定';
        return status === filters.status;
      });
    }

    // カテゴリフィルター
    if (filters.category1 !== 'all') {
      filtered = filtered.filter((log) => log.category1 === filters.category1);
    }
    if (filters.category2 !== 'all') {
      filtered = filtered.filter((log) => log.category2 === filters.category2);
    }
    if (filters.category3 !== 'all') {
      filtered = filtered.filter((log) => log.category3 === filters.category3);
    }

    return filtered;
  }, [allIncidentLogs, filters]);

  // 統計を計算する関数
  const calculateStatistics = useCallback((logs: IncidentLog[]): IncidentLogsStatistics => {
    const now = new Date();
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    const ninetyDaysAgo = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);

    const stats: IncidentLogsStatistics = {
      totalCount: logs.length,
      statusCounts: {},
      recent30DaysCount: 0,
      recent90DaysCount: 0,
      unresolvedCount: 0,
      category1Counts: {},
      category2Counts: {},
      category3Counts: {},
    };

    logs.forEach((log) => {
      // ステータス別カウント
      const status = log.status || '未設定';
      stats.statusCounts[status] = (stats.statusCounts[status] || 0) + 1;

      // 未対応カウント（statusが空、または「未対応」「対応中」などの場合）
      if (!log.status || 
          log.status === '' || 
          log.status.toLowerCase().includes('未対応') || 
          log.status.toLowerCase().includes('対応中') ||
          log.status.toLowerCase().includes('pending') ||
          log.status.toLowerCase().includes('in-progress')) {
        stats.unresolvedCount++;
      }

      // カテゴリ別カウント
      if (log.category1) {
        stats.category1Counts[log.category1] = (stats.category1Counts[log.category1] || 0) + 1;
      }
      if (log.category2) {
        stats.category2Counts[log.category2] = (stats.category2Counts[log.category2] || 0) + 1;
      }
      if (log.category3) {
        stats.category3Counts[log.category3] = (stats.category3Counts[log.category3] || 0) + 1;
      }

      // 日付チェック
      if (log.createdAt) {
        const createdAt = typeof log.createdAt === 'string' 
          ? new Date(log.createdAt) 
          : (log.createdAt.toMillis ? new Date(log.createdAt.toMillis()) : null);
        
        if (createdAt) {
          if (createdAt >= thirtyDaysAgo) {
            stats.recent30DaysCount++;
          }
          if (createdAt >= ninetyDaysAgo) {
            stats.recent90DaysCount++;
          }
        }
      }
    });

    return stats;
  }, []);

  // フィルター適用後の統計
  const statistics = useMemo(() => calculateStatistics(filteredLogs), [filteredLogs, calculateStatistics]);

  // 利用可能なフィルターオプションを計算
  const availableFilters = useMemo(() => {
    const statuses = new Set<string>();
    const category1s = new Set<string>();
    const category2s = new Set<string>();
    const category3s = new Set<string>();

    allIncidentLogs.forEach((log) => {
      if (log.status) {
        statuses.add(log.status);
      }
      if (log.category1) {
        category1s.add(log.category1);
      }
      if (log.category2) {
        category2s.add(log.category2);
      }
      if (log.category3) {
        category3s.add(log.category3);
      }
    });

    return {
      statuses: Array.from(statuses).sort(),
      category1s: Array.from(category1s).sort(),
      category2s: Array.from(category2s).sort(),
      category3s: Array.from(category3s).sort(),
    };
  }, [allIncidentLogs]);

  // データを読み込む関数
  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const logs = await getAllIncidentLogs();
      setAllIncidentLogs(logs);
    } catch (err: any) {
      console.error('❌ [useIncidentLogsDashboard] データ読み込みエラー:', err);
      setError(err?.message || '障害ログデータの取得に失敗しました');
    } finally {
      setLoading(false);
    }
  }, []);

  // 初回読み込み
  useEffect(() => {
    loadData();
  }, [loadData]);

  return {
    incidentLogs: filteredLogs,
    allIncidentLogs,
    statistics,
    loading,
    error,
    filters,
    setFilters,
    availableFilters,
    reload: loadData,
  };
}
