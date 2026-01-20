'use client';

import type { FilterPreset } from '../types';

interface SearchFiltersProps {
  showFilters: boolean;
  organizations: Array<{ id: string; name: string; title?: string; type?: string }>;
  selectedOrganizationId: string;
  onSelectedOrganizationIdChange: (id: string) => void;
  entityTypeFilter: string;
  onEntityTypeFilterChange: (type: string) => void;
  relationTypeFilter: string;
  onRelationTypeFilterChange: (type: string) => void;
  topicSemanticCategory: string;
  onTopicSemanticCategoryChange: (value: string) => void;
  resultTypeFilter: string;
  onResultTypeFilterChange: (value: string) => void;
  summaryTypeFilter: string;
  onSummaryTypeFilterChange: (value: string) => void;
  dateFilterType: 'none' | 'created' | 'updated';
  onDateFilterTypeChange: (type: 'none' | 'created' | 'updated') => void;
  dateRangeStart: string;
  onDateRangeStartChange: (date: string) => void;
  dateRangeEnd: string;
  onDateRangeEndChange: (date: string) => void;
  filterLogic: 'AND' | 'OR';
  onFilterLogicChange: (logic: 'AND' | 'OR') => void;
  savedFilterPresets: FilterPreset[];
  onSavedFilterPresetsChange: (presets: FilterPreset[]) => void;
  showPresetMenu: boolean;
  onShowPresetMenuChange: (show: boolean) => void;
  entityTypeLabels: Record<string, string>;
  relationTypeLabels: Record<string, string>;
}

export default function SearchFilters({
  showFilters,
  organizations,
  selectedOrganizationId,
  onSelectedOrganizationIdChange,
  entityTypeFilter,
  onEntityTypeFilterChange,
  relationTypeFilter,
  onRelationTypeFilterChange,
  topicSemanticCategory,
  onTopicSemanticCategoryChange,
  resultTypeFilter,
  onResultTypeFilterChange,
  summaryTypeFilter,
  onSummaryTypeFilterChange,
  dateFilterType,
  onDateFilterTypeChange,
  dateRangeStart,
  onDateRangeStartChange,
  dateRangeEnd,
  onDateRangeEndChange,
  filterLogic,
  onFilterLogicChange,
  savedFilterPresets,
  onSavedFilterPresetsChange,
  showPresetMenu,
  onShowPresetMenuChange,
  entityTypeLabels,
  relationTypeLabels,
}: SearchFiltersProps) {
  if (!showFilters) return null;

  const handleSavePreset = () => {
    const presetName = prompt('プリセット名を入力してください:');
    if (presetName) {
      const preset: FilterPreset = {
        name: presetName,
        filters: {
          organizationId: selectedOrganizationId || undefined,
          entityType: entityTypeFilter !== 'all' ? entityTypeFilter : undefined,
          relationType: relationTypeFilter !== 'all' ? relationTypeFilter : undefined,
          topicSemanticCategory: topicSemanticCategory || undefined,
          resultType: resultTypeFilter !== 'all' ? resultTypeFilter : undefined,
          summaryType: summaryTypeFilter !== 'all' ? summaryTypeFilter : undefined,
          dateFilterType,
          dateRangeStart: dateRangeStart || undefined,
          dateRangeEnd: dateRangeEnd || undefined,
          filterLogic,
        },
      };
      const updated = [...savedFilterPresets, preset].slice(0, 10);
      onSavedFilterPresetsChange(updated);
      localStorage.setItem('rag_search_filter_presets', JSON.stringify(updated));
      alert('プリセットを保存しました');
    }
  };

  const handleLoadPreset = (preset: FilterPreset) => {
    onSelectedOrganizationIdChange(preset.filters.organizationId || '');
    onEntityTypeFilterChange(preset.filters.entityType || 'all');
    onRelationTypeFilterChange(preset.filters.relationType || 'all');
    onTopicSemanticCategoryChange(preset.filters.topicSemanticCategory || '');
    onResultTypeFilterChange(preset.filters.resultType || 'all');
    onSummaryTypeFilterChange(preset.filters.summaryType || 'all');
    onDateFilterTypeChange(preset.filters.dateFilterType || 'none');
    onDateRangeStartChange(preset.filters.dateRangeStart || '');
    onDateRangeEndChange(preset.filters.dateRangeEnd || '');
    onFilterLogicChange(preset.filters.filterLogic || 'AND');
    onShowPresetMenuChange(false);
  };

  const handleDeletePreset = (index: number) => {
    if (confirm(`「${savedFilterPresets[index].name}」を削除しますか？`)) {
      const updated = savedFilterPresets.filter((_, i) => i !== index);
      onSavedFilterPresetsChange(updated);
      localStorage.setItem('rag_search_filter_presets', JSON.stringify(updated));
      onShowPresetMenuChange(false);
    }
  };

  const topicSemanticCategoryOptions = [
    { value: 'action-item', label: 'アクションアイテム' },
    { value: 'decision', label: '決定事項' },
    { value: 'discussion', label: '議論・討議' },
    { value: 'issue', label: '課題・問題' },
    { value: 'risk', label: 'リスク' },
    { value: 'opportunity', label: '機会' },
    { value: 'question', label: '質問・疑問' },
    { value: 'summary', label: 'サマリー' },
    { value: 'follow-up', label: 'フォローアップ' },
    { value: 'reference', label: '参照情報' },
    { value: 'other', label: 'その他' },
  ];

  const selectBaseStyle = {
    width: '100%',
    padding: '10px 36px 10px 12px',
    border: '1px solid #E5E7EB',
    borderRadius: '10px',
    fontSize: '14px',
    color: '#111827',
    backgroundColor: '#FFFFFF',
    boxShadow: '0 1px 2px rgba(0,0,0,0.05)',
    appearance: 'none',
    backgroundImage:
      "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='14' height='14' viewBox='0 0 20 20' fill='none'><path d='M5 7l5 6 5-6' stroke='%239CA3AF' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'/></svg>\")",
    backgroundRepeat: 'no-repeat',
    backgroundPosition: 'right 12px center',
    backgroundSize: '14px',
    transition: 'border-color 0.15s ease, box-shadow 0.15s ease',
  } as const;

  return (
    <div style={{
      padding: '20px',
      backgroundColor: '#F8FAFC',
      borderRadius: '12px',
      border: '1px solid #E5E7EB',
      boxShadow: '0 1px 2px rgba(0,0,0,0.04)',
      display: 'flex',
      flexDirection: 'column',
      gap: '16px',
    }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ fontSize: '14px', fontWeight: 600, color: '#1F2937' }}>
          フィルター
        </div>
        <div style={{ fontSize: '12px', color: '#6B7280' }}>
          目的に合わせて結果を絞り込み
        </div>
      </div>

      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
        gap: '12px',
      }}>
        <div>
        <label style={{ display: 'block', fontSize: '12px', fontWeight: 500, color: '#6B7280', marginBottom: '4px' }}>
          組織
        </label>
        <select
          value={selectedOrganizationId}
          onChange={(e) => onSelectedOrganizationIdChange(e.target.value)}
          style={selectBaseStyle}
        >
          <option value="">すべての組織</option>
          {organizations.map(org => (
            <option key={org.id} value={org.id}>
              {org.name} {org.type === 'company' ? '(事業会社)' : org.type === 'person' ? '(個人)' : ''}
            </option>
          ))}
        </select>
        </div>
        <div>
        <label style={{ display: 'block', fontSize: '12px', fontWeight: 500, color: '#6B7280', marginBottom: '4px' }}>
          エンティティタイプ
        </label>
        <select
          value={entityTypeFilter}
          onChange={(e) => onEntityTypeFilterChange(e.target.value)}
          style={selectBaseStyle}
        >
          <option value="all">すべて</option>
          {Object.entries(entityTypeLabels).map(([value, label]) => (
            <option key={value} value={value}>{label}</option>
          ))}
        </select>
        </div>
        <div>
        <label style={{ display: 'block', fontSize: '12px', fontWeight: 500, color: '#6B7280', marginBottom: '4px' }}>
          リレーションタイプ
        </label>
        <select
          value={relationTypeFilter}
          onChange={(e) => onRelationTypeFilterChange(e.target.value)}
          style={selectBaseStyle}
        >
          <option value="all">すべて</option>
          {Object.entries(relationTypeLabels).map(([value, label]) => (
            <option key={value} value={value}>{label}</option>
          ))}
        </select>
        </div>
        <div>
        <label style={{ display: 'block', fontSize: '12px', fontWeight: 500, color: '#6B7280', marginBottom: '4px' }}>
          検索対象
        </label>
        <select
          value={resultTypeFilter}
          onChange={(e) => onResultTypeFilterChange(e.target.value)}
          style={selectBaseStyle}
        >
          <option value="all">すべて</option>
          <option value="entity">エンティティ</option>
          <option value="relation">リレーション</option>
          <option value="topic">トピック</option>
          <option value="incidentSummary">障害サマリ</option>
        </select>
        </div>
        <div>
        <label style={{ display: 'block', fontSize: '12px', fontWeight: 500, color: '#6B7280', marginBottom: '4px' }}>
          サマリ種別
        </label>
        <select
          value={summaryTypeFilter}
          onChange={(e) => onSummaryTypeFilterChange(e.target.value)}
          disabled={resultTypeFilter !== 'all' && resultTypeFilter !== 'incidentSummary'}
          style={{
            ...selectBaseStyle,
            backgroundColor: resultTypeFilter !== 'all' && resultTypeFilter !== 'incidentSummary' ? '#F3F4F6' : '#FFFFFF',
            color: resultTypeFilter !== 'all' && resultTypeFilter !== 'incidentSummary' ? '#9CA3AF' : '#111827',
          }}
        >
          <option value="all">すべて</option>
          <option value="incident-summary">障害サマリ</option>
          <option value="response-summary">対応サマリ</option>
          <option value="recovery-procedure">復旧手順</option>
        </select>
        <div style={{ fontSize: '11px', color: '#9CA3AF', marginTop: '4px' }}>
          サマリのみ表示対象
        </div>
        </div>
        <div>
        <label style={{ display: 'block', fontSize: '12px', fontWeight: 500, color: '#6B7280', marginBottom: '4px' }}>
          トピックカテゴリ
        </label>
        <input
          type="text"
          list="rag-topic-semantic-options"
          value={topicSemanticCategory}
          onChange={(e) => onTopicSemanticCategoryChange(e.target.value)}
          placeholder="例: decision"
          style={{
            width: '100%',
            padding: '8px 12px',
            border: '1px solid #D1D5DB',
            borderRadius: '6px',
            fontSize: '14px',
            backgroundColor: '#FFFFFF',
          }}
        />
        <datalist id="rag-topic-semantic-options">
          {topicSemanticCategoryOptions.map(option => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </datalist>
        <div style={{ fontSize: '11px', color: '#9CA3AF', marginTop: '4px' }}>
          セマンティックカテゴリで絞り込み
        </div>
        </div>
      </div>
      
      {/* 高度なフィルター */}
      <div style={{
        marginTop: '4px',
        paddingTop: '12px',
        borderTop: '1px dashed #E5E7EB',
        display: 'flex',
        flexDirection: 'column',
        gap: '12px',
        width: '100%',
      }}>
        {/* 日付範囲フィルター */}
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(140px, 180px) repeat(auto-fit, minmax(160px, 1fr))', gap: '12px', alignItems: 'end' }}>
          <div>
            <label style={{ display: 'block', fontSize: '12px', fontWeight: 500, color: '#6B7280', marginBottom: '4px' }}>
              日付フィルター
            </label>
            <select
              value={dateFilterType}
              onChange={(e) => {
                const value = e.target.value as 'none' | 'created' | 'updated';
                onDateFilterTypeChange(value);
                if (value === 'none') {
                  onDateRangeStartChange('');
                  onDateRangeEndChange('');
                }
              }}
            style={selectBaseStyle}
            >
              <option value="none">なし</option>
              <option value="created">作成日</option>
              <option value="updated">更新日</option>
            </select>
          </div>
          
          {dateFilterType !== 'none' && (
            <>
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 500, color: '#6B7280', marginBottom: '4px' }}>
                  開始日
                </label>
                <input
                  type="date"
                  value={dateRangeStart}
                  onChange={(e) => onDateRangeStartChange(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '8px 12px',
                    border: '1px solid #D1D5DB',
                    borderRadius: '6px',
                    fontSize: '14px',
                  }}
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 500, color: '#6B7280', marginBottom: '4px' }}>
                  終了日
                </label>
                <input
                  type="date"
                  value={dateRangeEnd}
                  onChange={(e) => onDateRangeEndChange(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '8px 12px',
                    border: '1px solid #D1D5DB',
                    borderRadius: '6px',
                    fontSize: '14px',
                  }}
                />
              </div>
            </>
          )}
        </div>
        
        {/* フィルターロジックとプリセット */}
        <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-end', flexWrap: 'wrap', justifyContent: 'space-between' }}>
          <div style={{ minWidth: '160px' }}>
            <label style={{ display: 'block', fontSize: '12px', fontWeight: 500, color: '#6B7280', marginBottom: '4px' }}>
              条件の組み合わせ
            </label>
            <select
              value={filterLogic}
              onChange={(e) => onFilterLogicChange(e.target.value as 'AND' | 'OR')}
            style={selectBaseStyle}
            >
              <option value="AND">AND（すべて一致）</option>
              <option value="OR">OR（いずれか一致）</option>
            </select>
          </div>
          
          {/* プリセット保存・読み込み */}
          <div style={{ display: 'flex', gap: '8px', alignItems: 'flex-end', flexWrap: 'wrap' }}>
            <button
              onClick={handleSavePreset}
              style={{
                padding: '8px 16px',
                backgroundColor: '#2563EB',
                color: '#FFFFFF',
                border: 'none',
                borderRadius: '6px',
                fontSize: '14px',
                cursor: 'pointer',
                boxShadow: '0 1px 2px rgba(0,0,0,0.08)',
              }}
            >
              プリセット保存
            </button>
            
            {savedFilterPresets.length > 0 && (
              <div style={{ position: 'relative' }}>
                <button
                  onClick={() => onShowPresetMenuChange(!showPresetMenu)}
                  style={{
                    padding: '8px 16px',
                    backgroundColor: '#F3F4F6',
                    color: '#6B7280',
                    border: '1px solid #D1D5DB',
                    borderRadius: '6px',
                    fontSize: '14px',
                    cursor: 'pointer',
                  }}
                >
                  プリセット読み込み ▼
                </button>
                
                {showPresetMenu && (
                  <div style={{
                    position: 'absolute',
                    top: '100%',
                    left: 0,
                    marginTop: '4px',
                    backgroundColor: '#FFFFFF',
                    border: '1px solid #D1D5DB',
                    borderRadius: '6px',
                    boxShadow: '0 4px 6px rgba(0,0,0,0.1)',
                    zIndex: 100,
                    minWidth: '200px',
                  }}>
                    {savedFilterPresets.map((preset, index) => (
                      <div key={index}>
                        <button
                          onClick={() => handleLoadPreset(preset)}
                          style={{
                            width: '100%',
                            padding: '8px 12px',
                            textAlign: 'left',
                            backgroundColor: 'transparent',
                            border: 'none',
                            fontSize: '14px',
                            cursor: 'pointer',
                          }}
                          onMouseEnter={(e) => {
                            e.currentTarget.style.backgroundColor = '#F3F4F6';
                          }}
                          onMouseLeave={(e) => {
                            e.currentTarget.style.backgroundColor = 'transparent';
                          }}
                        >
                          {preset.name}
                        </button>
                        <button
                          onClick={() => handleDeletePreset(index)}
                          style={{
                            padding: '4px 8px',
                            backgroundColor: '#FEF2F2',
                            color: '#991B1B',
                            border: 'none',
                            borderRadius: '4px',
                            fontSize: '12px',
                            cursor: 'pointer',
                            marginLeft: '8px',
                            marginBottom: '4px',
                          }}
                        >
                          削除
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

