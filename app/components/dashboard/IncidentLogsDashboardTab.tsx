'use client';

import { useState } from 'react';
import { useIncidentLogsDashboard } from '@/app/hooks/useIncidentLogsDashboard';
import { IncidentLogsStatisticsCards } from './IncidentLogsStatisticsCards';
import { IncidentLogsFilters } from './IncidentLogsFilters';
import { IncidentLogsTimeSeriesChart } from './IncidentLogsTimeSeriesChart';
import { IncidentLogsCategoryAnalysis } from './IncidentLogsCategoryAnalysis';
import { IncidentLogsResponsibleAnalysis } from './IncidentLogsResponsibleAnalysis';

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

  const [chartType, setChartType] = useState<'monthly' | 'weekly'>('monthly');
  const [viewType, setViewType] = useState<'bar' | 'line'>('line');
  const [selectedCategoryType, setSelectedCategoryType] = useState<'category1' | 'category2' | 'category3'>('category1');
  const [selectedResponsibleType, setSelectedResponsibleType] = useState<'group' | 'person'>('group');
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

      {/* 時系列チャート */}
      <div style={{ marginTop: '32px' }}>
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
            時系列分析
          </h3>
          <div style={{
            display: 'flex',
            gap: '8px',
            alignItems: 'center',
          }}>
            <div style={{
              display: 'flex',
              gap: '8px',
              backgroundColor: '#F3F4F6',
              padding: '4px',
              borderRadius: '6px',
            }}>
              <button
                onClick={() => setChartType('monthly')}
                style={{
                  padding: '6px 12px',
                  border: 'none',
                  borderRadius: '4px',
                  fontSize: '14px',
                  fontWeight: chartType === 'monthly' ? '600' : '400',
                  backgroundColor: chartType === 'monthly' ? '#FFFFFF' : 'transparent',
                  color: chartType === 'monthly' ? '#1A1A1A' : '#6B7280',
                  cursor: 'pointer',
                  boxShadow: chartType === 'monthly' ? '0 1px 2px rgba(0,0,0,0.1)' : 'none',
                  transition: 'all 0.2s ease',
                }}
              >
                月別
              </button>
              <button
                onClick={() => setChartType('weekly')}
                style={{
                  padding: '6px 12px',
                  border: 'none',
                  borderRadius: '4px',
                  fontSize: '14px',
                  fontWeight: chartType === 'weekly' ? '600' : '400',
                  backgroundColor: chartType === 'weekly' ? '#FFFFFF' : 'transparent',
                  color: chartType === 'weekly' ? '#1A1A1A' : '#6B7280',
                  cursor: 'pointer',
                  boxShadow: chartType === 'weekly' ? '0 1px 2px rgba(0,0,0,0.1)' : 'none',
                  transition: 'all 0.2s ease',
                }}
              >
                週別
              </button>
            </div>
            <div style={{
              display: 'flex',
              gap: '8px',
              backgroundColor: '#F3F4F6',
              padding: '4px',
              borderRadius: '6px',
            }}>
              <button
                onClick={() => setViewType('line')}
                style={{
                  padding: '6px 12px',
                  border: 'none',
                  borderRadius: '4px',
                  fontSize: '14px',
                  fontWeight: viewType === 'line' ? '600' : '400',
                  backgroundColor: viewType === 'line' ? '#FFFFFF' : 'transparent',
                  color: viewType === 'line' ? '#1A1A1A' : '#6B7280',
                  cursor: 'pointer',
                  boxShadow: viewType === 'line' ? '0 1px 2px rgba(0,0,0,0.1)' : 'none',
                  transition: 'all 0.2s ease',
                }}
                title="折れ線グラフ"
              >
                📈
              </button>
              <button
                onClick={() => setViewType('bar')}
                style={{
                  padding: '6px 12px',
                  border: 'none',
                  borderRadius: '4px',
                  fontSize: '14px',
                  fontWeight: viewType === 'bar' ? '600' : '400',
                  backgroundColor: viewType === 'bar' ? '#FFFFFF' : 'transparent',
                  color: viewType === 'bar' ? '#1A1A1A' : '#6B7280',
                  cursor: 'pointer',
                  boxShadow: viewType === 'bar' ? '0 1px 2px rgba(0,0,0,0.1)' : 'none',
                  transition: 'all 0.2s ease',
                }}
                title="棒グラフ"
              >
                📊
              </button>
            </div>
          </div>
        </div>
        <IncidentLogsTimeSeriesChart
          incidentLogs={incidentLogs}
          chartType={chartType}
          viewType={viewType}
        />
      </div>

      {/* カテゴリ分析 */}
      <div style={{ marginTop: '32px' }}>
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
            カテゴリ分析
          </h3>
          <div style={{
            display: 'flex',
            gap: '8px',
            backgroundColor: '#F3F4F6',
            padding: '4px',
            borderRadius: '6px',
          }}>
            <button
              onClick={() => setSelectedCategoryType('category1')}
              style={{
                padding: '6px 12px',
                border: 'none',
                borderRadius: '4px',
                fontSize: '14px',
                fontWeight: selectedCategoryType === 'category1' ? '600' : '400',
                backgroundColor: selectedCategoryType === 'category1' ? '#FFFFFF' : 'transparent',
                color: selectedCategoryType === 'category1' ? '#1A1A1A' : '#6B7280',
                cursor: 'pointer',
                boxShadow: selectedCategoryType === 'category1' ? '0 1px 2px rgba(0,0,0,0.1)' : 'none',
                transition: 'all 0.2s ease',
              }}
            >
              カテゴリ1
            </button>
            <button
              onClick={() => setSelectedCategoryType('category2')}
              style={{
                padding: '6px 12px',
                border: 'none',
                borderRadius: '4px',
                fontSize: '14px',
                fontWeight: selectedCategoryType === 'category2' ? '600' : '400',
                backgroundColor: selectedCategoryType === 'category2' ? '#FFFFFF' : 'transparent',
                color: selectedCategoryType === 'category2' ? '#1A1A1A' : '#6B7280',
                cursor: 'pointer',
                boxShadow: selectedCategoryType === 'category2' ? '0 1px 2px rgba(0,0,0,0.1)' : 'none',
                transition: 'all 0.2s ease',
              }}
            >
              カテゴリ2
            </button>
            <button
              onClick={() => setSelectedCategoryType('category3')}
              style={{
                padding: '6px 12px',
                border: 'none',
                borderRadius: '4px',
                fontSize: '14px',
                fontWeight: selectedCategoryType === 'category3' ? '600' : '400',
                backgroundColor: selectedCategoryType === 'category3' ? '#FFFFFF' : 'transparent',
                color: selectedCategoryType === 'category3' ? '#1A1A1A' : '#6B7280',
                cursor: 'pointer',
                boxShadow: selectedCategoryType === 'category3' ? '0 1px 2px rgba(0,0,0,0.1)' : 'none',
                transition: 'all 0.2s ease',
              }}
            >
              カテゴリ3
            </button>
          </div>
        </div>
        <IncidentLogsCategoryAnalysis
          incidentLogs={incidentLogs}
          categoryType={selectedCategoryType}
        />
      </div>

      {/* 担当者/グループ分析 */}
      <div style={{ marginTop: '32px' }}>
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
            担当者/グループ分析
          </h3>
          <div style={{
            display: 'flex',
            gap: '8px',
            backgroundColor: '#F3F4F6',
            padding: '4px',
            borderRadius: '6px',
          }}>
            <button
              onClick={() => setSelectedResponsibleType('group')}
              style={{
                padding: '6px 12px',
                border: 'none',
                borderRadius: '4px',
                fontSize: '14px',
                fontWeight: selectedResponsibleType === 'group' ? '600' : '400',
                backgroundColor: selectedResponsibleType === 'group' ? '#FFFFFF' : 'transparent',
                color: selectedResponsibleType === 'group' ? '#1A1A1A' : '#6B7280',
                cursor: 'pointer',
                boxShadow: selectedResponsibleType === 'group' ? '0 1px 2px rgba(0,0,0,0.1)' : 'none',
                transition: 'all 0.2s ease',
              }}
            >
              担当グループ
            </button>
            <button
              onClick={() => setSelectedResponsibleType('person')}
              style={{
                padding: '6px 12px',
                border: 'none',
                borderRadius: '4px',
                fontSize: '14px',
                fontWeight: selectedResponsibleType === 'person' ? '600' : '400',
                backgroundColor: selectedResponsibleType === 'person' ? '#FFFFFF' : 'transparent',
                color: selectedResponsibleType === 'person' ? '#1A1A1A' : '#6B7280',
                cursor: 'pointer',
                boxShadow: selectedResponsibleType === 'person' ? '0 1px 2px rgba(0,0,0,0.1)' : 'none',
                transition: 'all 0.2s ease',
              }}
            >
              担当者
            </button>
          </div>
        </div>
        <IncidentLogsResponsibleAnalysis
          incidentLogs={incidentLogs}
          analysisType={selectedResponsibleType}
        />
      </div>
    </div>
  );
}
