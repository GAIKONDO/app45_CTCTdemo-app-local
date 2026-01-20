'use client';

import { useMemo } from 'react';
import dynamic from 'next/dynamic';
import type { IncidentLog } from '@/lib/orgApi';
import { normalizeDateTime } from '@/app/organization/detail/incident/utils/dateTimeUtils';

const DynamicVegaChart = dynamic(() => import('@/components/VegaChart'), {
  ssr: false,
  loading: () => (
    <div style={{ padding: '40px', textAlign: 'center', color: '#666' }}>
      グラフを読み込み中...
    </div>
  ),
});

interface IncidentLogsCloseDurationChartProps {
  incidentLogs: IncidentLog[];
}

type TimestampLike = IncidentLog['createdAt'] | string | Date | null | undefined;

function toValidDate(value: any): Date | null {
  if (!value) return null;
  let date: Date | null = null;
  if (value instanceof Date) {
    date = value;
  } else if (typeof value === 'number') {
    date = new Date(value);
  } else if (typeof value === 'string') {
    const normalized = normalizeDateTime(value);
    date = new Date(normalized || value);
  } else if (typeof value === 'object') {
    if (typeof value.toMillis === 'function') {
      date = new Date(value.toMillis());
    } else if (typeof value.seconds === 'number') {
      date = new Date(value.seconds * 1000);
    }
  }
  if (!date || Number.isNaN(date.getTime())) return null;
  return date;
}

function normalizeIncidentStatus(status?: string): string {
  if (!status) return '';
  return status.trim();
}

function isClosedStatus(status?: string): boolean {
  const normalized = normalizeIncidentStatus(status).toLowerCase();
  return normalized.includes('クローズ') || normalized.includes('closed');
}

function parseIncidentLogQAStats(content?: IncidentLog['content']) {
  if (!content) {
    return { firstCreatedAt: undefined as string | undefined, lastCompletedAt: undefined as string | undefined };
  }
  let parsed: any = null;
  if (typeof content === 'string') {
    try {
      parsed = JSON.parse(content);
    } catch {
      return { firstCreatedAt: undefined, lastCompletedAt: undefined };
    }
  } else if (typeof content === 'object') {
    parsed = content;
  }
  if (!parsed || typeof parsed !== 'object') {
    return { firstCreatedAt: undefined, lastCompletedAt: undefined };
  }

  let earliestCreatedAt: string | undefined;
  let latestCompletedAt: string | undefined;

  Object.values(parsed).forEach((tabData: any) => {
    const items = tabData?.items;
    if (!Array.isArray(items)) return;
    items.forEach((item: any) => {
      const qaInfo = item?.qaInfo;
      if (!qaInfo) return;

      const createdDate = qaInfo.createdDate;
      if (typeof createdDate === 'string') {
        const normalizedCreatedDate = normalizeDateTime(createdDate);
        const createdDateValue = toValidDate(normalizedCreatedDate);
        if (createdDateValue) {
          const currentEarliest = toValidDate(earliestCreatedAt);
          if (!currentEarliest || createdDateValue < currentEarliest) {
            earliestCreatedAt = normalizedCreatedDate;
          }
        }
      }

      const completedDate = qaInfo.completedDate || qaInfo.lastUpdatedDate;
      if (typeof completedDate === 'string') {
        const normalizedCompletedDate = normalizeDateTime(completedDate);
        const completedDateValue = toValidDate(normalizedCompletedDate);
        if (completedDateValue) {
          const currentLatest = toValidDate(latestCompletedAt);
          if (!currentLatest || completedDateValue > currentLatest) {
            latestCompletedAt = normalizedCompletedDate;
          }
        }
      }
    });
  });

  return { firstCreatedAt: earliestCreatedAt, lastCompletedAt: latestCompletedAt };
}

export function IncidentLogsCloseDurationChart({
  incidentLogs,
}: IncidentLogsCloseDurationChartProps) {
  const chartData = useMemo(() => {
    const counts = new Map<number, number>();

    incidentLogs.forEach((log) => {
      if (!isClosedStatus(log.status)) return;

      const stats = parseIncidentLogQAStats(log.content);
      const createdAt = stats.firstCreatedAt || log.createdAt;
      const completedAt = stats.lastCompletedAt || log.updatedAt;

      const start = toValidDate(createdAt);
      const end = toValidDate(completedAt);
      if (!start || !end) return;

      const diffMs = end.getTime() - start.getTime();
      if (diffMs < 0) return;

      const days = Math.floor(diffMs / (1000 * 60 * 60 * 24));
      const bucket = days >= 30 ? 30 : Math.max(days, 0);
      counts.set(bucket, (counts.get(bucket) || 0) + 1);
    });

    const buckets: { days: number; count: number }[] = [];
    for (let day = 0; day <= 30; day += 1) {
      buckets.push({ days: day, count: counts.get(day) || 0 });
    }
    return buckets;
  }, [incidentLogs]);

  const chartSpec = useMemo(() => {
    if (chartData.length === 0) return null;

    const isMobile = typeof window !== 'undefined' && window.innerWidth < 768;
    const chartHeight = isMobile ? 300 : 380;

    return {
      $schema: 'https://vega.github.io/schema/vega-lite/v5.json',
      description: 'クローズまでの日数分布',
      width: 'container',
      height: chartHeight,
      padding: { top: 20, right: 20, bottom: 80, left: 60 },
      data: {
        values: chartData,
      },
      mark: {
        type: 'bar',
        tooltip: true,
        color: '#10B981',
        cornerRadiusTopLeft: 4,
        cornerRadiusTopRight: 4,
      },
      encoding: {
        x: {
          field: 'days',
          type: 'ordinal',
          title: 'クローズまでの日数',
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
            labelExpr: "datum.value == 30 ? '30日以上' : datum.value + '日'",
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
        tooltip: [
          { field: 'days', type: 'ordinal', title: '日数' },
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
        経過日数データがありません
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
          クローズまでの期間分布
        </h3>
      </div>
      {chartSpec && <DynamicVegaChart spec={chartSpec} language="vega-lite" />}
    </div>
  );
}
