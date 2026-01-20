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

interface IncidentLogsResponsibleCountChartProps {
  incidentLogs: IncidentLog[];
  topLimit?: number;
}

export function IncidentLogsResponsibleCountChart({
  incidentLogs,
  topLimit = 10,
}: IncidentLogsResponsibleCountChartProps) {
  const chartData = useMemo(() => {
    const dataMap = new Map<string, number>();

    incidentLogs.forEach((log) => {
      const key = log.responsiblePerson;
      if (!key) return;

      dataMap.set(key, (dataMap.get(key) || 0) + 1);
    });

    return Array.from(dataMap.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, topLimit);
  }, [incidentLogs, topLimit]);

  const chartSpec = useMemo(() => {
    if (chartData.length === 0) return null;

    const isMobile = typeof window !== 'undefined' && window.innerWidth < 768;
    const chartHeight = isMobile ? 300 : 380;

    return {
      $schema: 'https://vega.github.io/schema/vega-lite/v5.json',
      description: '担当者別障害ログ件数',
      width: 'container',
      height: chartHeight,
      padding: { top: 20, right: 20, bottom: 80, left: 60 },
      data: {
        values: chartData,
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
          field: 'name',
          type: 'ordinal',
          title: '担当者',
          sort: { field: 'count', op: 'sum', order: 'descending' },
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
          title: '障害ログ件数',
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
        tooltip: [
          { field: 'name', type: 'nominal', title: '担当者' },
          { field: 'count', type: 'quantitative', title: '件数', format: ',d' },
        ],
      },
    };
  }, [chartData]);

  if (chartData.length === 0) {
    return (
      <div style={{
        padding: '24px',
        backgroundColor: '#F9FAFB',
        border: '1px solid #E5E7EB',
        borderRadius: '8px',
        textAlign: 'center',
        color: '#6B7280',
        fontSize: '14px',
      }}>
        担当者のデータがありません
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
          担当者別件数（上位{topLimit}件）
        </h3>
      </div>
      {chartSpec && <DynamicVegaChart spec={chartSpec} language="vega-lite" />}
    </div>
  );
}
