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

interface IncidentLogsResponsibleAnalysisProps {
  incidentLogs: IncidentLog[];
  analysisType: 'group' | 'person';
}

export function IncidentLogsResponsibleAnalysis({
  incidentLogs,
  analysisType,
}: IncidentLogsResponsibleAnalysisProps) {
  // 担当グループ/担当者別の集計データを準備
  const responsibleData = useMemo(() => {
    const dataMap = new Map<string, { 
      name: string; 
      totalCount: number; 
      resolvedCount: number;
      unresolvedCount: number;
    }>();

    incidentLogs.forEach((log) => {
      const key = analysisType === 'group' 
        ? log.responsibleGroup 
        : log.responsiblePerson;

      if (!key) return;

      if (!dataMap.has(key)) {
        dataMap.set(key, {
          name: key,
          totalCount: 0,
          resolvedCount: 0,
          unresolvedCount: 0,
        });
      }

      const entry = dataMap.get(key)!;
      entry.totalCount++;

      // 解決済みかどうかを判定
      const isResolved = log.status && 
        (log.status.toLowerCase().includes('解決') || 
         log.status.toLowerCase().includes('完了') ||
         log.status.toLowerCase().includes('closed') ||
         log.status.toLowerCase().includes('resolved'));

      if (isResolved) {
        entry.resolvedCount++;
      } else {
        entry.unresolvedCount++;
      }
    });

    // 件数順にソート
    return Array.from(dataMap.values())
      .map(entry => ({
        ...entry,
        resolutionRate: entry.totalCount > 0 
          ? (entry.resolvedCount / entry.totalCount) * 100 
          : 0,
      }))
      .sort((a, b) => b.totalCount - a.totalCount);
  }, [incidentLogs, analysisType]);

  // ランキングデータ（上位10件）
  const rankingData = useMemo(() => {
    return responsibleData.slice(0, 10);
  }, [responsibleData]);

  // 件数別棒グラフ用のVega-Lite仕様
  const countBarChartSpec = useMemo(() => {
    if (rankingData.length === 0) return null;

    const isMobile = typeof window !== 'undefined' && window.innerWidth < 768;
    const chartHeight = isMobile ? 300 : 400;

    // 積み上げデータに変換
    const stackedData = rankingData.flatMap(d => [
      { name: d.name, type: '解決済み', count: d.resolvedCount },
      { name: d.name, type: '未解決', count: d.unresolvedCount },
    ]);

    return {
      $schema: 'https://vega.github.io/schema/vega-lite/v5.json',
      description: `${analysisType === 'group' ? '担当グループ' : '担当者'}別件数`,
      width: 'container',
      height: chartHeight,
      padding: { top: 20, right: 20, bottom: 60, left: 100 },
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
        y: {
          field: 'name',
          type: 'ordinal',
          title: analysisType === 'group' ? '担当グループ' : '担当者',
          sort: '-x',
          axis: {
            labelFontSize: isMobile ? 11 : 13,
            labelColor: '#4B5563',
            labelFont: 'var(--font-inter), var(--font-noto), sans-serif',
            titleFontSize: isMobile ? 12 : 14,
            titleFontWeight: '600',
            titleColor: '#1A1A1A',
            titleFont: 'var(--font-inter), var(--font-noto), sans-serif',
            titlePadding: 12,
          },
        },
        x: {
          field: 'count',
          type: 'quantitative',
          title: '件数',
          stack: 'zero',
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
          field: 'type',
          type: 'nominal',
          title: '状態',
          scale: {
            domain: ['解決済み', '未解決'],
            range: ['#10B981', '#EF4444'],
          },
          legend: {
            orient: 'top',
            labelFontSize: isMobile ? 11 : 13,
            labelColor: '#4B5563',
            labelFont: 'var(--font-inter), var(--font-noto), sans-serif',
            titleFontSize: isMobile ? 12 : 14,
            titleFontWeight: '600',
            titleColor: '#1A1A1A',
            titleFont: 'var(--font-inter), var(--font-noto), sans-serif',
          },
        },
        tooltip: [
          { field: 'name', type: 'nominal', title: analysisType === 'group' ? '担当グループ' : '担当者' },
          { field: 'type', type: 'nominal', title: '状態' },
          { field: 'count', type: 'quantitative', title: '件数', format: ',d' },
        ],
      },
    };
  }, [rankingData, analysisType]);

  // 解決率別棒グラフ用のVega-Lite仕様
  const resolutionRateChartSpec = useMemo(() => {
    if (rankingData.length === 0) return null;

    const isMobile = typeof window !== 'undefined' && window.innerWidth < 768;
    const chartHeight = isMobile ? 300 : 400;

    return {
      $schema: 'https://vega.github.io/schema/vega-lite/v5.json',
      description: `${analysisType === 'group' ? '担当グループ' : '担当者'}別解決率`,
      width: 'container',
      height: chartHeight,
      padding: { top: 20, right: 20, bottom: 60, left: 100 },
      data: {
        values: rankingData.map(d => ({
          name: d.name,
          resolutionRate: d.resolutionRate,
        })),
      },
      mark: {
        type: 'bar',
        tooltip: true,
        color: '#3B82F6',
        cornerRadiusTopLeft: 4,
        cornerRadiusTopRight: 4,
      },
      encoding: {
        y: {
          field: 'name',
          type: 'ordinal',
          title: analysisType === 'group' ? '担当グループ' : '担当者',
          sort: '-x',
          axis: {
            labelFontSize: isMobile ? 11 : 13,
            labelColor: '#4B5563',
            labelFont: 'var(--font-inter), var(--font-noto), sans-serif',
            titleFontSize: isMobile ? 12 : 14,
            titleFontWeight: '600',
            titleColor: '#1A1A1A',
            titleFont: 'var(--font-inter), var(--font-noto), sans-serif',
            titlePadding: 12,
          },
        },
        x: {
          field: 'resolutionRate',
          type: 'quantitative',
          title: '解決率 (%)',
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
            domain: [0, 100],
          },
        },
        tooltip: [
          { field: 'name', type: 'nominal', title: analysisType === 'group' ? '担当グループ' : '担当者' },
          { field: 'resolutionRate', type: 'quantitative', title: '解決率', format: '.1f', formatType: 'number' },
        ],
      },
    };
  }, [rankingData, analysisType]);

  const typeLabel = analysisType === 'group' ? '担当グループ' : '担当者';

  if (responsibleData.length === 0) {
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
        {typeLabel}のデータがありません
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
      <h3 style={{
        fontSize: '18px',
        fontWeight: '600',
        color: '#1A1A1A',
        marginBottom: '24px',
      }}>
        {typeLabel}分析
      </h3>

      <div style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '24px',
        marginBottom: '24px',
      }}>
        {/* 件数別グラフ */}
        <div>
          <h4 style={{
            fontSize: '14px',
            fontWeight: '600',
            color: '#6B7280',
            marginBottom: '12px',
          }}>
            {typeLabel}別件数（上位10件）
          </h4>
          {countBarChartSpec && <DynamicVegaChart spec={countBarChartSpec} language="vega-lite" />}
        </div>

        {/* 解決率別グラフ */}
        <div>
          <h4 style={{
            fontSize: '14px',
            fontWeight: '600',
            color: '#6B7280',
            marginBottom: '12px',
          }}>
            {typeLabel}別解決率（上位10件）
          </h4>
          {resolutionRateChartSpec && <DynamicVegaChart spec={resolutionRateChartSpec} language="vega-lite" />}
        </div>
      </div>

      {/* 統計情報 */}
      <div style={{
        padding: '16px',
        backgroundColor: '#F9FAFB',
        borderRadius: '6px',
        fontSize: '14px',
        color: '#6B7280',
      }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '16px' }}>
          <div>
            <strong>総{typeLabel}数:</strong> {responsibleData.length}件
          </div>
          <div>
            <strong>最多{typeLabel}:</strong> {responsibleData[0]?.name} ({responsibleData[0]?.totalCount}件)
          </div>
          {responsibleData[0] && (
            <div>
              <strong>最多{typeLabel}の解決率:</strong> {responsibleData[0].resolutionRate.toFixed(1)}%
            </div>
          )}
          <div>
            <strong>平均解決率:</strong> {
              (responsibleData.reduce((sum, d) => sum + d.resolutionRate, 0) / responsibleData.length).toFixed(1)
            }%
          </div>
        </div>
      </div>
    </div>
  );
}
