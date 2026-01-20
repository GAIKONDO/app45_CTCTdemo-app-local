'use client';

export type OrganizationTab = 'introduction' | 'focusAreas' | 'startups' | 'focusInitiatives' | 'meetingNotes' | 'statistics' | 'incidentLogs' | 'regulations' | 'graphviz' | 'knowledgeGraph' | 'ragSearch' | 'aiAssistant';

interface OrganizationTabBarProps {
  activeTab: OrganizationTab;
  onTabChange: (tab: OrganizationTab) => void;
  incidentLogsCount?: number;
}

export function OrganizationTabBar({ 
  activeTab, 
  onTabChange, 
  incidentLogsCount = 0
}: OrganizationTabBarProps) {
  const tabs = [
    { id: 'statistics' as const, label: '統計情報' },
    { id: 'incidentLogs' as const, label: `障害ログ (${incidentLogsCount})` },
    { id: 'knowledgeGraph' as const, label: 'ナレッジグラフ' },
    { id: 'ragSearch' as const, label: 'RAG検索' },
    { id: 'aiAssistant' as const, label: 'AIアシスタント' },
  ];

  return (
    <div style={{ display: 'flex', gap: '8px', borderBottom: '1px solid var(--color-border-color)', marginBottom: '24px' }}>
      {tabs.map(tab => (
        <button
          key={tab.id}
          onClick={() => onTabChange(tab.id)}
          style={{
            padding: '8px 16px',
            border: 'none',
            backgroundColor: 'transparent',
            color: activeTab === tab.id ? 'var(--color-primary)' : 'var(--color-text-light)',
            borderBottom: activeTab === tab.id ? '2px solid var(--color-primary)' : '2px solid transparent',
            cursor: 'pointer',
            fontSize: '14px',
            fontWeight: activeTab === tab.id ? '600' : '400',
          }}
        >
          {tab.label}
        </button>
      ))}
    </div>
  );
}

