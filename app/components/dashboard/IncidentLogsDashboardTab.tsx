'use client';

import { useState } from 'react';
import { useIncidentLogsDashboard } from '@/app/hooks/useIncidentLogsDashboard';
import { IncidentLogsStatisticsCards } from './IncidentLogsStatisticsCards';
import { IncidentLogsFilters } from './IncidentLogsFilters';
import { IncidentLogsResponsibleCountChart } from './IncidentLogsResponsibleCountChart';
import { IncidentLogsCloseDurationChart } from './IncidentLogsCloseDurationChart';

export function IncidentLogsDashboardTab() {
  const { 
    incidentLogs, 
    statistics, 
    loading, 
    error,
    filters,
    setFilters,
    availableFilters,
  } = useIncidentLogsDashboard();

  const [showFilters, setShowFilters] = useState(false);

  if (loading) {
    return (
      <div style={{ 
        padding: '40px', 
        textAlign: 'center', 
        color: '#808080',
        fontSize: '14px',
        fontFamily: 'var(--font-inter), var(--font-noto), -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
      }}>
        <p>障害ログデータを読み込み中...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div style={{ 
        padding: '20px',
        backgroundColor: '#FEF2F2',
        border: '1.5px solid #FCA5A5',
        borderRadius: '8px',
        color: '#991B1B',
        fontSize: '14px',
        fontFamily: 'var(--font-inter), var(--font-noto), -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
      }}>
        <strong>エラー:</strong> {error}
      </div>
    );
  }

  return (
    <div style={{
      fontFamily: 'var(--font-inter), var(--font-noto), -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
    }}>
      {/* ヘッダー */}
      <div style={{ marginBottom: '32px' }}>
        <h2 style={{
          fontSize: '24px',
          fontWeight: '600',
          color: '#1A1A1A',
          marginBottom: '8px',
        }}>
          障害ログ分析
        </h2>
        <p style={{
          fontSize: '14px',
          color: '#6B7280',
          margin: 0,
        }}>
          全組織の障害ログを分析・可視化します
        </p>
      </div>

      {/* フィルター */}
      <div style={{ marginBottom: '24px' }}>
        <button
          onClick={() => setShowFilters(!showFilters)}
          style={{
            width: '100%',
            padding: '12px 16px',
            backgroundColor: '#F9FAFB',
            border: '1px solid #E5E7EB',
            borderRadius: '8px',
            cursor: 'pointer',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            fontSize: '14px',
            fontWeight: '600',
            color: '#1A1A1A',
            transition: 'all 0.2s ease',
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.backgroundColor = '#F3F4F6';
            e.currentTarget.style.borderColor = '#D1D5DB';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.backgroundColor = '#F9FAFB';
            e.currentTarget.style.borderColor = '#E5E7EB';
          }}
        >
          <span>フィルター</span>
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            style={{
              transform: showFilters ? 'rotate(180deg)' : 'rotate(0deg)',
              transition: 'transform 0.2s ease',
            }}
          >
            <polyline points="6 9 12 15 18 9" />
          </svg>
        </button>
        {showFilters && (
          <div style={{ marginTop: '12px' }}>
            <IncidentLogsFilters
              dateRange={filters.dateRange}
              onDateRangeChange={(range) => setFilters({ ...filters, dateRange: range })}
              selectedStatus={filters.status}
              onStatusChange={(status) => setFilters({ ...filters, status })}
              selectedCategory1={filters.category1}
              onCategory1Change={(category) => setFilters({ ...filters, category1: category })}
              selectedCategory2={filters.category2}
              onCategory2Change={(category) => setFilters({ ...filters, category2: category })}
              selectedCategory3={filters.category3}
              onCategory3Change={(category) => setFilters({ ...filters, category3: category })}
              availableStatuses={availableFilters.statuses}
              availableCategory1s={availableFilters.category1s}
              availableCategory2s={availableFilters.category2s}
              availableCategory3s={availableFilters.category3s}
            />
          </div>
        )}
      </div>

      {/* 統計サマリーカード */}
      <IncidentLogsStatisticsCards statistics={statistics} />

      {/* 担当者別件数 + クローズまでの期間 */}
      <div style={{
        marginTop: '32px',
        display: 'flex',
        gap: '24px',
        flexWrap: 'wrap',
      }}>
        <div style={{ flex: '1 1 320px' }}>
          <IncidentLogsResponsibleCountChart incidentLogs={incidentLogs} />
        </div>
        <div style={{ flex: '1 1 320px' }}>
          <IncidentLogsCloseDurationChart incidentLogs={incidentLogs} />
        </div>
      </div>

    </div>
  );
}
