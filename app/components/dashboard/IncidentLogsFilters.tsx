'use client';

interface IncidentLogsFiltersProps {
  dateRange: 'all' | '7days' | '30days' | '90days';
  onDateRangeChange: (range: 'all' | '7days' | '30days' | '90days') => void;
  selectedStatus: string;
  onStatusChange: (status: string) => void;
  selectedCategory1: string;
  onCategory1Change: (category: string) => void;
  selectedCategory2: string;
  onCategory2Change: (category: string) => void;
  selectedCategory3: string;
  onCategory3Change: (category: string) => void;
  availableStatuses: string[];
  availableCategory1s: string[];
  availableCategory2s: string[];
  availableCategory3s: string[];
}

export function IncidentLogsFilters({
  dateRange,
  onDateRangeChange,
  selectedStatus,
  onStatusChange,
  selectedCategory1,
  onCategory1Change,
  selectedCategory2,
  onCategory2Change,
  selectedCategory3,
  onCategory3Change,
  availableStatuses,
  availableCategory1s,
  availableCategory2s,
  availableCategory3s,
}: IncidentLogsFiltersProps) {
  return (
    <div style={{
      padding: '20px',
      backgroundColor: '#F9FAFB',
      border: '1px solid #E5E7EB',
      borderRadius: '8px',
      marginBottom: '24px',
    }}>
      <div style={{
        fontSize: '14px',
        fontWeight: '600',
        color: '#1A1A1A',
        marginBottom: '16px',
      }}>
        フィルター
      </div>
      
      <div style={{
        display: 'grid',
        gridTemplateColumns: typeof window !== 'undefined' && window.innerWidth < 768 
          ? '1fr' 
          : 'repeat(auto-fit, minmax(200px, 1fr))',
        gap: '16px',
      }}>
        {/* 期間フィルター */}
        <div>
          <label style={{
            display: 'block',
            fontSize: '12px',
            fontWeight: '500',
            color: '#6B7280',
            marginBottom: '6px',
          }}>
            期間
          </label>
          <select
            value={dateRange}
            onChange={(e) => onDateRangeChange(e.target.value as 'all' | '7days' | '30days' | '90days')}
            style={{
              width: '100%',
              padding: '8px 12px',
              border: '1px solid #D1D5DB',
              borderRadius: '6px',
              fontSize: '14px',
              backgroundColor: '#FFFFFF',
              color: '#1F2937',
              cursor: 'pointer',
            }}
          >
            <option value="all">全期間</option>
            <option value="7days">直近7日</option>
            <option value="30days">直近30日</option>
            <option value="90days">直近90日</option>
          </select>
        </div>

        {/* ステータスフィルター */}
        <div>
          <label style={{
            display: 'block',
            fontSize: '12px',
            fontWeight: '500',
            color: '#6B7280',
            marginBottom: '6px',
          }}>
            ステータス
          </label>
          <select
            value={selectedStatus}
            onChange={(e) => onStatusChange(e.target.value)}
            style={{
              width: '100%',
              padding: '8px 12px',
              border: '1px solid #D1D5DB',
              borderRadius: '6px',
              fontSize: '14px',
              backgroundColor: '#FFFFFF',
              color: '#1F2937',
              cursor: 'pointer',
            }}
          >
            <option value="all">すべて</option>
            {availableStatuses.map(status => (
              <option key={status} value={status}>{status}</option>
            ))}
          </select>
        </div>

        {/* カテゴリ1フィルター */}
        {availableCategory1s.length > 0 && (
          <div>
            <label style={{
              display: 'block',
              fontSize: '12px',
              fontWeight: '500',
              color: '#6B7280',
              marginBottom: '6px',
            }}>
              カテゴリ1
            </label>
            <select
              value={selectedCategory1}
              onChange={(e) => onCategory1Change(e.target.value)}
              style={{
                width: '100%',
                padding: '8px 12px',
                border: '1px solid #D1D5DB',
                borderRadius: '6px',
                fontSize: '14px',
                backgroundColor: '#FFFFFF',
                color: '#1F2937',
                cursor: 'pointer',
              }}
            >
              <option value="all">すべて</option>
              {availableCategory1s.map(category => (
                <option key={category} value={category}>{category}</option>
              ))}
            </select>
          </div>
        )}

        {/* カテゴリ2フィルター */}
        {availableCategory2s.length > 0 && (
          <div>
            <label style={{
              display: 'block',
              fontSize: '12px',
              fontWeight: '500',
              color: '#6B7280',
              marginBottom: '6px',
            }}>
              カテゴリ2
            </label>
            <select
              value={selectedCategory2}
              onChange={(e) => onCategory2Change(e.target.value)}
              style={{
                width: '100%',
                padding: '8px 12px',
                border: '1px solid #D1D5DB',
                borderRadius: '6px',
                fontSize: '14px',
                backgroundColor: '#FFFFFF',
                color: '#1F2937',
                cursor: 'pointer',
              }}
            >
              <option value="all">すべて</option>
              {availableCategory2s.map(category => (
                <option key={category} value={category}>{category}</option>
              ))}
            </select>
          </div>
        )}

        {/* カテゴリ3フィルター */}
        {availableCategory3s.length > 0 && (
          <div>
            <label style={{
              display: 'block',
              fontSize: '12px',
              fontWeight: '500',
              color: '#6B7280',
              marginBottom: '6px',
            }}>
              カテゴリ3
            </label>
            <select
              value={selectedCategory3}
              onChange={(e) => onCategory3Change(e.target.value)}
              style={{
                width: '100%',
                padding: '8px 12px',
                border: '1px solid #D1D5DB',
                borderRadius: '6px',
                fontSize: '14px',
                backgroundColor: '#FFFFFF',
                color: '#1F2937',
                cursor: 'pointer',
              }}
            >
              <option value="all">すべて</option>
              {availableCategory3s.map(category => (
                <option key={category} value={category}>{category}</option>
              ))}
            </select>
          </div>
        )}
      </div>
    </div>
  );
}
