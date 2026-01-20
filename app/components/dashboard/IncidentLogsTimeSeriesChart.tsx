'use client';

import { useMemo } from 'react';
import dynamic from 'next/dynamic';
import type { IncidentLog } from '@/lib/orgApi';

const DynamicVegaChart = dynamic(() => import('@/components/VegaChart'), {
  ssr: false,
  loading: () => (
    <div style={{ padding: '40px', textAlign: 'center', color: '#666' }}>
      グラフを読み込み中...
    </div>
  ),
});

interface IncidentLogsTimeSeriesChartProps {
  incidentLogs: IncidentLog[];
  chartType: 'monthly' | 'weekly';
  viewType?: 'bar' | 'line';
}

export function IncidentLogsTimeSeriesChart({
  incidentLogs,
  chartType,
  viewType = 'line',
}: IncidentLogsTimeSeriesChartProps) {
  // 時系列データを準備
  const chartData = useMemo(() => {
    const dataMap = new Map<string, { date: string; count: number; statusCounts: Record<string, number> }>();
    let processedCount = 0;
    let skippedCount = 0;

    incidentLogs.forEach((log) => {
      if (!log.createdAt) {
        skippedCount++;
        return;
      }

      let createdAt: Date | null = null;

      // 日付変換処理を改善
      if (typeof log.createdAt === 'string') {
        createdAt = new Date(log.createdAt);
      } else if (log.createdAt && typeof log.createdAt === 'object') {
        // Firestore Timestamp形式 {seconds: number, nanoseconds?: number}
        if ('seconds' in log.createdAt && typeof log.createdAt.seconds === 'number') {
          const milliseconds = log.createdAt.seconds * 1000;
          if ('nanoseconds' in log.createdAt && typeof log.createdAt.nanoseconds === 'number') {
            createdAt = new Date(milliseconds + log.createdAt.nanoseconds / 1000000);
          } else {
            createdAt = new Date(milliseconds);
          }
        } else if ('toMillis' in log.createdAt && typeof log.createdAt.toMillis === 'function') {
          createdAt = new Date(log.createdAt.toMillis());
        } else if ('toDate' in log.createdAt && typeof log.createdAt.toDate === 'function') {
          createdAt = log.createdAt.toDate();
        }
      }
      
      if (!createdAt || isNaN(createdAt.getTime())) {
        skippedCount++;
        return;
      }

      processedCount++;

      let dateKey: string;
      if (chartType === 'monthly') {
        // 月別: YYYY-MM形式
        dateKey = `${createdAt.getFullYear()}-${String(createdAt.getMonth() + 1).padStart(2, '0')}`;
      } else {
        // 週別: YYYY-WW形式（ISO週番号）
        const year = createdAt.getFullYear();
        const week = getISOWeek(createdAt);
        dateKey = `${year}-W${String(week).padStart(2, '0')}`;
      }

      if (!dataMap.has(dateKey)) {
        dataMap.set(dateKey, {
          date: dateKey,
          count: 0,
          statusCounts: {},
        });
      }

      const entry = dataMap.get(dateKey)!;
      entry.count++;
      
      const status = log.status || '未設定';
      entry.statusCounts[status] = (entry.statusCounts[status] || 0) + 1;
    });

    // 日付順にソート
    const result = Array.from(dataMap.values())
      .sort((a, b) => a.date.localeCompare(b.date))
      .map(entry => {
        // ステータス別の件数を明示的に含める
        const resultEntry: any = {
          date: entry.date,
          count: entry.count,
        };
        // ステータス別の件数を追加
        Object.entries(entry.statusCounts).forEach(([status, count]) => {
          resultEntry[status] = count;
        });
        return resultEntry;
      });

    return result;
  }, [incidentLogs, chartType]);

  // ISO週番号を取得する関数
  function getISOWeek(date: Date): number {
    const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
    const dayNum = d.getUTCDay() || 7;
    d.setUTCDate(d.getUTCDate() + 4 - dayNum);
    const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
    return Math.ceil((((d.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
  }

  // Vega-Liteのグラフ仕様を生成
  const chartSpec = useMemo(() => {
    if (chartData.length === 0) return null;

    // ステータス一覧を取得
    const statuses = new Set<string>();
    chartData.forEach(d => {
      Object.keys(d).forEach(key => {
        if (key !== 'date' && key !== 'count') {
          statuses.add(key);
        }
      });
    });

    const isMobile = typeof window !== 'undefined' && window.innerWidth < 768;
    const chartHeight = isMobile ? 300 : 400;

    // ステータス別のグラフ
    if (statuses.size > 0) {
      // データを変換（ステータスごとに展開）
      const stackedData = chartData.flatMap(d => {
        return Array.from(statuses).map(status => {
          // ステータス別の件数を取得（明示的に数値に変換）
          const statusCount = typeof (d as any)[status] === 'number' 
            ? (d as any)[status] 
            : (typeof (d as any)[status] === 'string' 
              ? parseInt((d as any)[status], 10) || 0 
              : 0);
          return {
            date: d.date,
            status: status,
            count: statusCount,
          };
        });
      });

      if (viewType === 'line') {
        // 折れ線グラフ（ステータス別）
        return {
          $schema: 'https://vega.github.io/schema/vega-lite/v5.json',
          description: '障害ログの時系列推移（ステータス別）',
          width: 'container',
          height: chartHeight,
          padding: { top: 20, right: 20, bottom: 60, left: 60 },
          data: {
            values: stackedData,
          },
          mark: {
            type: 'line',
            tooltip: true,
            point: true,
            strokeWidth: 2,
          },
          encoding: {
            x: {
              field: 'date',
              type: 'ordinal',
              title: chartType === 'monthly' ? '月' : '週',
              axis: {
                labelAngle: isMobile ? -90 : -45,
                labelFontSize: isMobile ? 11 : 12,
                labelColor: '#4B5563',
                labelFont: 'var(--font-inter), var(--font-noto), sans-serif',
                titleFontSize: isMobile ? 12 : 14,
                titleFontWeight: '600',
                titleColor: '#1A1A1A',
                titleFont: 'var(--font-inter), var(--font-noto), sans-serif',
                titlePadding: 12,
              },
            },
            y: {
              field: 'count',
              type: 'quantitative',
              title: '件数',
              axis: {
                grid: true,
                gridColor: '#F3F4F6',
                labelFontSize: isMobile ? 11 : 13,
                labelColor: '#6B7280',
                labelFont: 'var(--font-inter), var(--font-noto), sans-serif',
                titleFontSize: isMobile ? 12 : 14,
                titleFontWeight: '600',
                titleColor: '#1A1A1A',
                titleFont: 'var(--font-inter), var(--font-noto), sans-serif',
                titlePadding: 12,
              },
            },
            color: {
              field: 'status',
              type: 'nominal',
              title: 'ステータス',
              scale: {
                scheme: 'category20',
              },
              legend: {
                orient: isMobile ? 'bottom' : 'right',
                labelFontSize: isMobile ? 11 : 13,
                labelColor: '#4B5563',
                labelFont: 'var(--font-inter), var(--font-noto), sans-serif',
                titleFontSize: isMobile ? 12 : 14,
                titleFontWeight: '600',
                titleColor: '#1A1A1A',
                titleFont: 'var(--font-inter), var(--font-noto), sans-serif',
              },
            },
          },
        };
      } else {
        // 積み上げ棒グラフ（ステータス別）
        return {
          $schema: 'https://vega.github.io/schema/vega-lite/v5.json',
          description: '障害ログの時系列推移（ステータス別）',
          width: 'container',
          height: chartHeight,
          padding: { top: 20, right: 20, bottom: 60, left: 60 },
          data: {
            values: stackedData,
          },
          mark: {
            type: 'bar',
            tooltip: true,
            cornerRadiusTopLeft: 4,
            cornerRadiusTopRight: 4,
          },
          encoding: {
            x: {
              field: 'date',
              type: 'ordinal',
              title: chartType === 'monthly' ? '月' : '週',
              axis: {
                labelAngle: isMobile ? -90 : -45,
                labelFontSize: isMobile ? 11 : 12,
                labelColor: '#4B5563',
                labelFont: 'var(--font-inter), var(--font-noto), sans-serif',
                titleFontSize: isMobile ? 12 : 14,
                titleFontWeight: '600',
                titleColor: '#1A1A1A',
                titleFont: 'var(--font-inter), var(--font-noto), sans-serif',
                titlePadding: 12,
              },
            },
            y: {
              field: 'count',
              type: 'quantitative',
              title: '件数',
              axis: {
                grid: true,
                gridColor: '#F3F4F6',
                labelFontSize: isMobile ? 11 : 13,
                labelColor: '#6B7280',
                labelFont: 'var(--font-inter), var(--font-noto), sans-serif',
                titleFontSize: isMobile ? 12 : 14,
                titleFontWeight: '600',
                titleColor: '#1A1A1A',
                titleFont: 'var(--font-inter), var(--font-noto), sans-serif',
                titlePadding: 12,
              },
              stack: 'zero',
            },
            color: {
              field: 'status',
              type: 'nominal',
              title: 'ステータス',
              scale: {
                scheme: 'category20',
              },
              legend: {
                orient: isMobile ? 'bottom' : 'right',
                labelFontSize: isMobile ? 11 : 13,
                labelColor: '#4B5563',
                labelFont: 'var(--font-inter), var(--font-noto), sans-serif',
                titleFontSize: isMobile ? 12 : 14,
                titleFontWeight: '600',
                titleColor: '#1A1A1A',
                titleFont: 'var(--font-inter), var(--font-noto), sans-serif',
              },
            },
          },
        };
      }
    } else {
      // ステータスがない場合
      if (viewType === 'line') {
        // 折れ線グラフ
        return {
          $schema: 'https://vega.github.io/schema/vega-lite/v5.json',
          description: '障害ログの時系列推移',
          width: 'container',
          height: chartHeight,
          padding: { top: 20, right: 20, bottom: 60, left: 60 },
          data: {
            values: chartData.map(d => ({ date: d.date, count: d.count })),
          },
          mark: {
            type: 'line',
            tooltip: true,
            point: true,
            color: '#3B82F6',
            strokeWidth: 3,
          },
          encoding: {
            x: {
              field: 'date',
              type: 'ordinal',
              title: chartType === 'monthly' ? '月' : '週',
              axis: {
                labelAngle: isMobile ? -90 : -45,
                labelFontSize: isMobile ? 11 : 12,
                labelColor: '#4B5563',
                labelFont: 'var(--font-inter), var(--font-noto), sans-serif',
                titleFontSize: isMobile ? 12 : 14,
                titleFontWeight: '600',
                titleColor: '#1A1A1A',
                titleFont: 'var(--font-inter), var(--font-noto), sans-serif',
                titlePadding: 12,
              },
            },
            y: {
              field: 'count',
              type: 'quantitative',
              title: '件数',
              axis: {
                grid: true,
                gridColor: '#F3F4F6',
                labelFontSize: isMobile ? 11 : 13,
                labelColor: '#6B7280',
                labelFont: 'var(--font-inter), var(--font-noto), sans-serif',
                titleFontSize: isMobile ? 12 : 14,
                titleFontWeight: '600',
                titleColor: '#1A1A1A',
                titleFont: 'var(--font-inter), var(--font-noto), sans-serif',
                titlePadding: 12,
              },
            },
          },
        };
      } else {
        // 棒グラフ
        return {
          $schema: 'https://vega.github.io/schema/vega-lite/v5.json',
          description: '障害ログの時系列推移',
          width: 'container',
          height: chartHeight,
          padding: { top: 20, right: 20, bottom: 60, left: 60 },
          data: {
            values: chartData.map(d => ({ date: d.date, count: d.count })),
          },
          mark: {
            type: 'bar',
            tooltip: true,
            color: '#3B82F6',
            cornerRadiusTopLeft: 4,
            cornerRadiusTopRight: 4,
          },
          encoding: {
            x: {
              field: 'date',
              type: 'ordinal',
              title: chartType === 'monthly' ? '月' : '週',
              axis: {
                labelAngle: isMobile ? -90 : -45,
                labelFontSize: isMobile ? 11 : 12,
                labelColor: '#4B5563',
                labelFont: 'var(--font-inter), var(--font-noto), sans-serif',
                titleFontSize: isMobile ? 12 : 14,
                titleFontWeight: '600',
                titleColor: '#1A1A1A',
                titleFont: 'var(--font-inter), var(--font-noto), sans-serif',
                titlePadding: 12,
              },
            },
            y: {
              field: 'count',
              type: 'quantitative',
              title: '件数',
              axis: {
                grid: true,
                gridColor: '#F3F4F6',
                labelFontSize: isMobile ? 11 : 13,
                labelColor: '#6B7280',
                labelFont: 'var(--font-inter), var(--font-noto), sans-serif',
                titleFontSize: isMobile ? 12 : 14,
                titleFontWeight: '600',
                titleColor: '#1A1A1A',
                titleFont: 'var(--font-inter), var(--font-noto), sans-serif',
                titlePadding: 12,
              },
            },
          },
        };
      }
    }
  }, [chartData, chartType, viewType]);

  // デバッグ情報: データの状況を確認
  const hasCreatedAt = useMemo(() => {
    return incidentLogs.filter(log => log.createdAt).length;
  }, [incidentLogs]);

  // サンプルデータを確認（デバッグ用）
  const sampleLog = useMemo(() => {
    return incidentLogs.find(log => log.createdAt);
  }, [incidentLogs]);

  if (chartData.length === 0) {
    return (
      <div style={{
        padding: '40px',
        textAlign: 'center',
        color: '#6B7280',
        fontSize: '14px',
        backgroundColor: '#F9FAFB',
        border: '1px solid #E5E7EB',
        borderRadius: '8px',
      }}>
        <p style={{ marginBottom: '8px' }}>データがありません</p>
        <div style={{
          fontSize: '12px',
          color: '#9CA3AF',
          marginTop: '12px',
          padding: '12px',
          backgroundColor: '#FFFFFF',
          borderRadius: '4px',
        }}>
          <p style={{ margin: '4px 0' }}>障害ログ総数: {incidentLogs.length}件</p>
          <p style={{ margin: '4px 0' }}>作成日時あり: {hasCreatedAt}件</p>
          <p style={{ margin: '4px 0' }}>作成日時なし: {incidentLogs.length - hasCreatedAt}件</p>
          {incidentLogs.length === 0 && (
            <p style={{ margin: '4px 0', color: '#EF4444' }}>
              ⚠️ 障害ログが取得できていません。データベースに障害ログが登録されているか確認してください。
            </p>
          )}
          {incidentLogs.length > 0 && hasCreatedAt === 0 && (
            <p style={{ margin: '4px 0', color: '#EF4444' }}>
              ⚠️ すべての障害ログに作成日時が設定されていません。時系列分析には作成日時が必要です。
            </p>
          )}
          {incidentLogs.length > 0 && hasCreatedAt > 0 && chartData.length === 0 && (
            <p style={{ margin: '4px 0', color: '#EF4444' }}>
              ⚠️ 作成日時はありますが、日付変換に失敗している可能性があります。ブラウザのコンソールを確認してください。
            </p>
          )}
        </div>
      </div>
    );
  }

  return (
    <div style={{
      padding: '24px',
      backgroundColor: '#FFFFFF',
      border: '1px solid #E5E7EB',
      borderRadius: '8px',
    }}>
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: '16px',
      }}>
        <h3 style={{
          fontSize: '18px',
          fontWeight: '600',
          color: '#1A1A1A',
          margin: 0,
        }}>
          {chartType === 'monthly' ? '月別発生件数' : '週別発生件数'}
        </h3>
      </div>
      {chartSpec && <DynamicVegaChart spec={chartSpec} language="vega-lite" />}
    </div>
  );
}
