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

interface IncidentLogsCategoryAnalysisProps {
  incidentLogs: IncidentLog[];
  categoryType: 'category1' | 'category2' | 'category3';
}

export function IncidentLogsCategoryAnalysis({
  incidentLogs,
  categoryType,
}: IncidentLogsCategoryAnalysisProps) {
  // カテゴリ別の集計データを準備
  const categoryData = useMemo(() => {
    const categoryMap = new Map<string, number>();

    incidentLogs.forEach((log) => {
      const category = categoryType === 'category1' 
        ? log.category1 
        : categoryType === 'category2' 
        ? log.category2 
        : log.category3;

      if (category) {
        categoryMap.set(category, (categoryMap.get(category) || 0) + 1);
      }
    });

    // 件数順にソート
    return Array.from(categoryMap.entries())
      .map(([category, count]) => ({ category, count }))
      .sort((a, b) => b.count - a.count);
  }, [incidentLogs, categoryType]);

  // ランキングデータ（上位10件）
  const rankingData = useMemo(() => {
    return categoryData.slice(0, 10);
  }, [categoryData]);

  // 円グラフ用のVega-Lite仕様
  const pieChartSpec = useMemo(() => {
    if (categoryData.length === 0) return null;

    const isMobile = typeof window !== 'undefined' && window.innerWidth < 768;
    const chartSize = isMobile ? 300 : 400;

    return {
      $schema: 'https://vega.github.io/schema/vega-lite/v5.json',
      description: 'カテゴリ別の分布',
      width: chartSize,
      height: chartSize,
      data: {
        values: categoryData,
      },
      mark: {
        type: 'arc',
        innerRadius: 60,
        tooltip: true,
      },
      encoding: {
        theta: {
          field: 'count',
          type: 'quantitative',
          stack: true,
        },
        color: {
          field: 'category',
          type: 'nominal',
          title: categoryType === 'category1' ? 'カテゴリ1' : categoryType === 'category2' ? 'カテゴリ2' : 'カテゴリ3',
          scale: {
            scheme: 'category20',
          },
          legend: {
            orient: 'right',
            labelFontSize: isMobile ? 11 : 13,
            labelColor: '#4B5563',
            labelFont: 'var(--font-inter), var(--font-noto), sans-serif',
            titleFontSize: isMobile ? 12 : 14,
            titleFontWeight: '600',
            titleColor: '#1A1A1A',
            titleFont: 'var(--font-inter), var(--font-noto), sans-serif',
            columns: 1,
            symbolLimit: 20,
          },
        },
        tooltip: [
          { field: 'category', type: 'nominal', title: 'カテゴリ' },
          { field: 'count', type: 'quantitative', title: '件数', format: ',d' },
        ],
      },
    };
  }, [categoryData, categoryType]);

  // ランキング棒グラフ用のVega-Lite仕様
  const barChartSpec = useMemo(() => {
    if (rankingData.length === 0) return null;

    const isMobile = typeof window !== 'undefined' && window.innerWidth < 768;
    const chartHeight = isMobile ? 300 : 400;

    return {
      $schema: 'https://vega.github.io/schema/vega-lite/v5.json',
      description: 'カテゴリ別発生頻度ランキング',
      width: 'container',
      height: chartHeight,
      padding: { top: 20, right: 20, bottom: 60, left: 80 },
      data: {
        values: rankingData,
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
          field: 'category',
          type: 'ordinal',
          title: categoryType === 'category1' ? 'カテゴリ1' : categoryType === 'category2' ? 'カテゴリ2' : 'カテゴリ3',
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
          { field: 'category', type: 'nominal', title: 'カテゴリ' },
          { field: 'count', type: 'quantitative', title: '件数', format: ',d' },
        ],
      },
    };
  }, [rankingData, categoryType]);

  const categoryLabel = categoryType === 'category1' ? 'カテゴリ1' : categoryType === 'category2' ? 'カテゴリ2' : 'カテゴリ3';

  if (categoryData.length === 0) {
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
        {categoryLabel}のデータがありません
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
        {categoryLabel}分析
      </h3>

      <div style={{
        display: 'grid',
        gridTemplateColumns: typeof window !== 'undefined' && window.innerWidth < 768 
          ? '1fr' 
          : '1fr 1fr',
        gap: '24px',
        marginBottom: '24px',
      }}>
        {/* 円グラフ */}
        <div>
          <h4 style={{
            fontSize: '14px',
            fontWeight: '600',
            color: '#6B7280',
            marginBottom: '12px',
          }}>
            分布
          </h4>
          {pieChartSpec && (
            <div style={{ display: 'flex', justifyContent: 'center' }}>
              <DynamicVegaChart spec={pieChartSpec} language="vega-lite" />
            </div>
          )}
        </div>

        {/* ランキング */}
        <div>
          <h4 style={{
            fontSize: '14px',
            fontWeight: '600',
            color: '#6B7280',
            marginBottom: '12px',
          }}>
            発生頻度ランキング（上位10件）
          </h4>
          {barChartSpec && <DynamicVegaChart spec={barChartSpec} language="vega-lite" />}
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
            <strong>総カテゴリ数:</strong> {categoryData.length}種類
          </div>
          <div>
            <strong>最多カテゴリ:</strong> {categoryData[0]?.category} ({categoryData[0]?.count}件)
          </div>
          <div>
            <strong>合計件数:</strong> {categoryData.reduce((sum, d) => sum + d.count, 0)}件
          </div>
        </div>
      </div>
    </div>
  );
}
