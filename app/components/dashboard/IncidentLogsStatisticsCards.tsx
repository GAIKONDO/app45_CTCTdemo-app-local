'use client';

interface IncidentLogsStatisticsCardsProps {
  statistics: {
    totalCount: number;
    statusCounts: Record<string, number>;
    recent30DaysCount: number;
    recent90DaysCount: number;
    unresolvedCount: number;
    category1Counts: Record<string, number>;
    category2Counts: Record<string, number>;
    category3Counts: Record<string, number>;
  };
}

export function IncidentLogsStatisticsCards({ statistics }: IncidentLogsStatisticsCardsProps) {
  // ステータス別の合計を計算（「未設定」を除く）
  const statusCount = Object.entries(statistics.statusCounts)
    .filter(([status]) => status !== '未設定' && status !== '')
    .reduce((sum, [, count]) => sum + count, 0);

  // 最も多いステータスを取得
  const topStatus = Object.entries(statistics.statusCounts)
    .filter(([status]) => status !== '未設定' && status !== '')
    .sort(([, a], [, b]) => b - a)[0];

  return (
    <div style={{
      display: 'grid',
      gridTemplateColumns: typeof window !== 'undefined' && window.innerWidth < 768 
        ? '1fr' 
        : 'repeat(4, 1fr)',
      gap: typeof window !== 'undefined' && window.innerWidth < 768 ? '16px' : '20px',
      marginBottom: '32px',
    }}>
      {/* 総件数カード */}
      <div style={{
        padding: '24px',
        backgroundColor: '#FFFFFF',
        border: '1px solid #E5E7EB',
        borderRadius: '12px',
        boxShadow: '0 2px 8px rgba(0, 0, 0, 0.04)',
        transition: 'all 0.2s ease',
        position: 'relative',
        overflow: 'hidden',
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.boxShadow = '0 4px 12px rgba(0, 0, 0, 0.08)';
        e.currentTarget.style.transform = 'translateY(-2px)';
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.boxShadow = '0 2px 8px rgba(0, 0, 0, 0.04)';
        e.currentTarget.style.transform = 'translateY(0)';
      }}
      >
        <div style={{
          position: 'absolute',
          top: 0,
          right: 0,
          width: '60px',
          height: '60px',
          background: 'linear-gradient(135deg, #F0F4FF 0%, #E0E8FF 100%)',
          borderRadius: '0 12px 0 60px',
          opacity: 0.5,
        }} />
        <div style={{
          fontSize: '13px',
          color: '#6B7280',
          marginBottom: '12px',
          fontWeight: '500',
          letterSpacing: '0.02em',
          textTransform: 'uppercase',
          position: 'relative',
          zIndex: 1,
        }}>
          総件数
        </div>
        <div style={{
          fontSize: '40px',
          fontWeight: '700',
          color: '#1A1A1A',
          lineHeight: '1',
          marginBottom: '4px',
          position: 'relative',
          zIndex: 1,
          fontFamily: 'var(--font-inter), -apple-system, BlinkMacSystemFont, sans-serif',
        }}>
          {statistics.totalCount}
        </div>
        <div style={{
          fontSize: '13px',
          color: '#9CA3AF',
          fontWeight: '400',
          position: 'relative',
          zIndex: 1,
        }}>
          件の障害ログ
        </div>
      </div>

      {/* 未対応件数カード */}
      <div style={{
        padding: '24px',
        backgroundColor: '#FFFFFF',
        border: statistics.unresolvedCount > 0 ? '1px solid #FCA5A5' : '1px solid #E5E7EB',
        borderRadius: '12px',
        boxShadow: statistics.unresolvedCount > 0 
          ? '0 2px 8px rgba(239, 68, 68, 0.1)' 
          : '0 2px 8px rgba(0, 0, 0, 0.04)',
        transition: 'all 0.2s ease',
        position: 'relative',
        overflow: 'hidden',
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.boxShadow = statistics.unresolvedCount > 0
          ? '0 4px 12px rgba(239, 68, 68, 0.15)'
          : '0 4px 12px rgba(0, 0, 0, 0.08)';
        e.currentTarget.style.transform = 'translateY(-2px)';
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.boxShadow = statistics.unresolvedCount > 0
          ? '0 2px 8px rgba(239, 68, 68, 0.1)'
          : '0 2px 8px rgba(0, 0, 0, 0.04)';
        e.currentTarget.style.transform = 'translateY(0)';
      }}
      >
        <div style={{
          position: 'absolute',
          top: 0,
          right: 0,
          width: '60px',
          height: '60px',
          background: statistics.unresolvedCount > 0
            ? 'linear-gradient(135deg, #FEF2F2 0%, #FEE2E2 100%)'
            : 'linear-gradient(135deg, #F0FDF4 0%, #DCFCE7 100%)',
          borderRadius: '0 12px 0 60px',
          opacity: 0.5,
        }} />
        <div style={{
          fontSize: '13px',
          color: '#6B7280',
          marginBottom: '12px',
          fontWeight: '500',
          letterSpacing: '0.02em',
          textTransform: 'uppercase',
          position: 'relative',
          zIndex: 1,
        }}>
          未対応件数
        </div>
        <div style={{
          fontSize: '40px',
          fontWeight: '700',
          color: statistics.unresolvedCount > 0 ? '#EF4444' : '#1A1A1A',
          lineHeight: '1',
          marginBottom: '4px',
          position: 'relative',
          zIndex: 1,
          fontFamily: 'var(--font-inter), -apple-system, BlinkMacSystemFont, sans-serif',
        }}>
          {statistics.unresolvedCount}
        </div>
        <div style={{
          fontSize: '13px',
          color: statistics.unresolvedCount > 0 ? '#DC2626' : '#9CA3AF',
          fontWeight: '400',
          position: 'relative',
          zIndex: 1,
        }}>
          {statistics.unresolvedCount > 0 ? '⚠️ 要対応' : '件（すべて対応済み）'}
        </div>
      </div>

      {/* 直近30日カード */}
      <div style={{
        padding: '24px',
        backgroundColor: '#FFFFFF',
        border: '1px solid #E5E7EB',
        borderRadius: '12px',
        boxShadow: '0 2px 8px rgba(0, 0, 0, 0.04)',
        transition: 'all 0.2s ease',
        position: 'relative',
        overflow: 'hidden',
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.boxShadow = '0 4px 12px rgba(0, 0, 0, 0.08)';
        e.currentTarget.style.transform = 'translateY(-2px)';
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.boxShadow = '0 2px 8px rgba(0, 0, 0, 0.04)';
        e.currentTarget.style.transform = 'translateY(0)';
      }}
      >
        <div style={{
          position: 'absolute',
          top: 0,
          right: 0,
          width: '60px',
          height: '60px',
          background: 'linear-gradient(135deg, #FEF3F2 0%, #FEE2E2 100%)',
          borderRadius: '0 12px 0 60px',
          opacity: 0.5,
        }} />
        <div style={{
          fontSize: '13px',
          color: '#6B7280',
          marginBottom: '12px',
          fontWeight: '500',
          letterSpacing: '0.02em',
          textTransform: 'uppercase',
          position: 'relative',
          zIndex: 1,
        }}>
          直近30日
        </div>
        <div style={{
          fontSize: '40px',
          fontWeight: '700',
          color: '#1A1A1A',
          lineHeight: '1',
          marginBottom: '4px',
          position: 'relative',
          zIndex: 1,
          fontFamily: 'var(--font-inter), -apple-system, BlinkMacSystemFont, sans-serif',
        }}>
          {statistics.recent30DaysCount}
        </div>
        <div style={{
          fontSize: '13px',
          color: '#9CA3AF',
          fontWeight: '400',
          position: 'relative',
          zIndex: 1,
        }}>
          件の発生
        </div>
      </div>

      {/* ステータス別件数カード */}
      <div style={{
        padding: '24px',
        backgroundColor: '#FFFFFF',
        border: '1px solid #E5E7EB',
        borderRadius: '12px',
        boxShadow: '0 2px 8px rgba(0, 0, 0, 0.04)',
        transition: 'all 0.2s ease',
        position: 'relative',
        overflow: 'hidden',
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.boxShadow = '0 4px 12px rgba(0, 0, 0, 0.08)';
        e.currentTarget.style.transform = 'translateY(-2px)';
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.boxShadow = '0 2px 8px rgba(0, 0, 0, 0.04)';
        e.currentTarget.style.transform = 'translateY(0)';
      }}
      >
        <div style={{
          position: 'absolute',
          top: 0,
          right: 0,
          width: '60px',
          height: '60px',
          background: 'linear-gradient(135deg, #F0FDF4 0%, #DCFCE7 100%)',
          borderRadius: '0 12px 0 60px',
          opacity: 0.5,
        }} />
        <div style={{
          fontSize: '13px',
          color: '#6B7280',
          marginBottom: '12px',
          fontWeight: '500',
          letterSpacing: '0.02em',
          textTransform: 'uppercase',
          position: 'relative',
          zIndex: 1,
        }}>
          ステータス別
        </div>
        <div style={{
          fontSize: '40px',
          fontWeight: '700',
          color: '#1A1A1A',
          lineHeight: '1',
          marginBottom: '4px',
          position: 'relative',
          zIndex: 1,
          fontFamily: 'var(--font-inter), -apple-system, BlinkMacSystemFont, sans-serif',
        }}>
          {statusCount}
        </div>
        <div style={{
          fontSize: '13px',
          color: '#9CA3AF',
          fontWeight: '400',
          position: 'relative',
          zIndex: 1,
        }}>
          {topStatus ? `${topStatus[0]}: ${topStatus[1]}件` : 'ステータス未設定'}
        </div>
      </div>
    </div>
  );
}
