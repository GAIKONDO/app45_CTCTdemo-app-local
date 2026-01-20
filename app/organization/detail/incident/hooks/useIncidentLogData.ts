import { useState, useEffect, useCallback } from 'react';
import { getIncidentLogById, saveIncidentLog, getOrgTreeFromDb, getAllOrganizationsFromTree, generateUniqueId } from '@/lib/orgApi';
import type { IncidentLog, OrgNodeData } from '@/lib/orgApi';
import type { TabType, MonthContent, IncidentLogData } from '../types';
import { MONTHS, SUMMARY_TABS } from '../constants';
import { marked } from 'marked';
import { devLog } from '../utils';

interface UseIncidentLogDataProps {
  organizationId: string;
  incidentId: string;
  activeTab: TabType;
  onSetActiveSection: (section: string) => void;
  tabOrder?: TabType[];
}

export function useIncidentLogData({
  organizationId,
  incidentId,
  activeTab,
  onSetActiveSection,
  tabOrder,
}: UseIncidentLogDataProps) {
  const [incidentLog, setIncidentLog] = useState<IncidentLog | null>(null);
  const [orgData, setOrgData] = useState<OrgNodeData | null>(null);
  const [allOrganizations, setAllOrganizations] = useState<Array<{ id: string; name: string; title?: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [monthContents, setMonthContents] = useState<IncidentLogData>({});
  const [customTabLabels, setCustomTabLabels] = useState<Record<TabType, string | undefined>>({} as Record<TabType, string | undefined>);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [savingStatus, setSavingStatus] = useState<'idle' | 'saving' | 'saved'>('idle');
  const [downloadingHtml, setDownloadingHtml] = useState(false);

  // データ読み込み
  useEffect(() => {
    const loadData = async () => {
      if (!organizationId || !incidentId) {
        setError('組織IDまたは障害ログIDが指定されていません');
        setLoading(false);
        return;
      }

      try {
        setLoading(true);
        
        // 障害ログデータを取得
        const logData = await getIncidentLogById(incidentId);
        if (!logData) {
          setError('障害ログが見つかりませんでした');
          setLoading(false);
          return;
        }
        
        setIncidentLog(logData);
        
        // コンテンツをパース（JSON形式で保存されている想定）
        if (logData.content) {
          try {
            const parsed = JSON.parse(logData.content) as IncidentLogData & { customTabLabels?: Record<TabType, string | undefined> };
            // 型チェックと初期化
            const initialized: IncidentLogData = {};
            
            // カスタムタブラベルを復元
            if (parsed.customTabLabels) {
              setCustomTabLabels(parsed.customTabLabels);
            }
            
            MONTHS.forEach(month => {
              if (parsed[month.id] && typeof parsed[month.id] === 'object') {
                const monthData = parsed[month.id] as MonthContent;
                // サマリにIDがない場合は付与
                const summaryId = monthData.summaryId || generateUniqueId();
                // 各アイテムにIDがない場合は付与
                const itemsWithIds = monthData.items.map(item => ({
                  ...item,
                  id: item.id || generateUniqueId(),
                }));
                initialized[month.id] = {
                  ...monthData,
                  summaryId,
                  items: itemsWithIds,
                };
              } else {
                initialized[month.id] = { 
                  summary: '', 
                  summaryId: generateUniqueId(),
                  items: [] 
                };
              }
            });
            SUMMARY_TABS.forEach(tab => {
              // 既存の文字列データはsummaryとして扱い、itemsは空配列として初期化
              if (parsed[tab.id]) {
                if (typeof parsed[tab.id] === 'string') {
                  // 既存の文字列データをMonthContent型に変換
                  initialized[tab.id] = {
                    summary: parsed[tab.id] as unknown as string,
                    summaryId: generateUniqueId(),
                    items: [],
                  };
                } else if (typeof parsed[tab.id] === 'object') {
                  // 既にMonthContent型の場合は、サマリと各アイテムにIDがない場合は付与
                  const tabData = parsed[tab.id] as MonthContent;
                  const summaryId = tabData.summaryId || generateUniqueId();
                  const itemsWithIds = tabData.items.map(item => ({
                    ...item,
                    id: item.id || generateUniqueId(),
                  }));
                  initialized[tab.id] = {
                    ...tabData,
                    summaryId,
                    items: itemsWithIds,
                  };
                } else {
                  initialized[tab.id] = { 
                    summary: '', 
                    summaryId: generateUniqueId(),
                    items: [] 
                  };
                }
              } else {
                initialized[tab.id] = { 
                  summary: '', 
                  summaryId: generateUniqueId(),
                  items: [] 
                };
              }
            });
            setMonthContents(initialized);
            
            // 初期タブのサマリIDをactiveSectionに設定（初回読み込み時のみ）
            const initialTab = activeTab;
            const initialTabData = initialized[initialTab] as MonthContent | undefined;
            if (initialTabData?.summaryId) {
              // 次のレンダリングサイクルで設定（useEffectの依存配列の問題を回避）
              setTimeout(() => {
                onSetActiveSection(initialTabData.summaryId);
              }, 0);
            }
          } catch {
            // JSONでない場合は空のオブジェクトとして扱う
            const empty: IncidentLogData = {};
            MONTHS.forEach(month => {
              empty[month.id] = { summary: '', summaryId: generateUniqueId(), items: [] };
            });
            SUMMARY_TABS.forEach(tab => {
              empty[tab.id] = { summary: '', summaryId: generateUniqueId(), items: [] };
            });
            setMonthContents(empty);
          }
        } else {
          // コンテンツがない場合も初期化
          const empty: IncidentLogData = {};
          MONTHS.forEach(month => {
            empty[month.id] = { summary: '', summaryId: generateUniqueId(), items: [] };
          });
          SUMMARY_TABS.forEach(tab => {
            empty[tab.id] = { summary: '', summaryId: generateUniqueId(), items: [] };
          });
            setMonthContents(empty);
          
          // 初期タブのサマリIDをactiveSectionに設定（初回読み込み時のみ）
          const initialTab = activeTab;
          const initialTabData = empty[initialTab] as MonthContent | undefined;
          if (initialTabData?.summaryId) {
            // 次のレンダリングサイクルで設定（useEffectの依存配列の問題を回避）
            setTimeout(() => {
              onSetActiveSection(initialTabData.summaryId);
            }, 0);
          }
        }
        
        // 組織データを取得（organizationIdが指定されている場合のみ）
        let orgTree: OrgNodeData | null = null;
        if (organizationId) {
          orgTree = await getOrgTreeFromDb();
          if (orgTree) {
            const findOrganization = (node: OrgNodeData): OrgNodeData | null => {
              if (node.id === organizationId) {
                return node;
              }
              if (node.children) {
                for (const child of node.children) {
                  const found = findOrganization(child);
                  if (found) return found;
                }
              }
              return null;
            };
            const foundOrg = findOrganization(orgTree);
            setOrgData(foundOrg);
          }
        } else {
          // 組織データを設定
          setOrgData(null);
        }
        
        // すべての組織を取得（組織選択用）
        if (orgTree) {
          const allOrgs = getAllOrganizationsFromTree(orgTree);
          setAllOrganizations(allOrgs);
        } else {
          try {
            const tree = await getOrgTreeFromDb();
            if (tree) {
              const allOrgs = getAllOrganizationsFromTree(tree);
              setAllOrganizations(allOrgs);
            } else {
              setAllOrganizations([]);
            }
          } catch (treeError) {
            console.warn('⚠️ [useIncidentLogData] 全組織取得エラー（無視します）:', treeError);
            setAllOrganizations([]);
          }
        }
        
        setError(null);
      } catch (err: any) {
        console.error('データの読み込みエラー:', err);
        setError(err.message || 'データの読み込みに失敗しました');
      } finally {
        setLoading(false);
      }
    };

    loadData();
  }, [organizationId, incidentId]); // activeTabを依存配列から削除（タブ切り替え時にデータ再取得を防ぐ）

  // 手動保存
  const handleManualSave = useCallback(async () => {
    if (!incidentId || !incidentLog) {
      alert('障害ログデータが読み込まれていません');
      return;
    }

    try {
      setSavingStatus('saving');
      
      // カスタムタブラベルとタブの順番を含めて保存
      const dataToSave: IncidentLogData & { 
        customTabLabels?: Record<TabType, string | undefined>;
        tabOrder?: TabType[];
      } = {
        ...monthContents,
        customTabLabels,
        ...(tabOrder && { tabOrder }),
      };
      
      const updatedLog: IncidentLog = {
        ...incidentLog,
        content: JSON.stringify(dataToSave),
      };
      
      await saveIncidentLog(updatedLog);
      setHasUnsavedChanges(false);
      setSavingStatus('saved');
      
      setTimeout(() => {
        setSavingStatus('idle');
      }, 2000);
    } catch (err: any) {
      console.error('保存エラー:', err);
      alert(`保存に失敗しました: ${err.message || '不明なエラー'}`);
      setSavingStatus('idle');
    }
  }, [incidentId, incidentLog, monthContents, customTabLabels, tabOrder]);

  // JSONダウンロード
  const handleDownloadJson = useCallback(async () => {
    if (!incidentLog) {
      alert('障害ログデータが読み込まれていません');
      return;
    }

    try {
      const dataToSave: IncidentLogData & { customTabLabels?: Record<TabType, string | undefined> } = {
        ...monthContents,
        customTabLabels,
      };
      
      const jsonData = JSON.stringify(dataToSave, null, 2);
      const blob = new Blob([jsonData], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${incidentLog.title || 'incident-log'}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err: any) {
      console.error('JSONダウンロードエラー:', err);
      alert(`JSONダウンロードに失敗しました: ${err.message || '不明なエラー'}`);
    }
  }, [incidentLog, monthContents, customTabLabels]);

  // HTMLダウンロード
  const handleDownloadHtml = useCallback(async () => {
    if (!incidentLog || downloadingHtml) return;
    
    try {
      setDownloadingHtml(true);
      // MarkdownをHTMLに変換する関数
      const markdownToHtml = (markdown: string): string => {
        if (!markdown) return '';
        try {
          return marked.parse(markdown, { breaks: true, gfm: true }) as string;
        } catch (error) {
          console.error('Markdown変換エラー:', error);
          return markdown.replace(/\n/g, '<br>');
        }
      };

      // タブのコンテンツペインを生成
      const generateContentPane = (tabId: TabType, tabData: MonthContent, isFirst: boolean): string => {
        const tabLabel = customTabLabels[tabId] || 
                        MONTHS.find(m => m.id === tabId)?.label || 
                        SUMMARY_TABS.find(t => t.id === tabId)?.label || 
                        tabId;
        const isMonthTab = MONTHS.some(m => m.id === tabId);
        
        // サマリタブのタイトルを決定
        let summaryTitle = '';
        if (tabId === 'q1-summary') {
          summaryTitle = '障害サマリ';
        } else if (tabId === 'q2-summary') {
          summaryTitle = '対応サマリ';
        } else if (tabId === 'q1-q3-summary') {
          summaryTitle = '復旧手順';
        } else if (isMonthTab) {
          summaryTitle = `${tabLabel}サマリ`;
        } else {
          summaryTitle = `${tabLabel}サマリ`;
        }
        
        let html = `<div id="${tabId}" class="content-pane${isFirst ? ' active' : ''}">`;
        html += `<h2>${tabLabel}${isMonthTab ? 'の障害ログ' : ''}</h2>`;
        
        // 目次を生成する関数
        const generateTableOfContents = (markdown: string): string => {
          if (!markdown) return '';
          const lines = markdown.split('\n');
          const toc: Array<{ level: number; text: string; id: string }> = [];
          
          lines.forEach((line) => {
            const match = line.match(/^(#{1,6})\s+(.+)$/);
            if (match) {
              const level = match[1].length;
              const text = match[2].trim();
              const id = text.toLowerCase()
                .replace(/\s+/g, '-')
                .replace(/[^\w-]/g, '')
                .replace(/-+/g, '-')
                .replace(/^-|-$/g, '');
              toc.push({ level, text, id });
            }
          });
          
          if (toc.length === 0) return '';
          
          let tocHtml = '<div class="table-of-contents"><h4>📑 目次</h4><ul>';
          toc.forEach((item) => {
            const indent = item.level > 1 ? ' style="padding-left: ' + (item.level - 1) * 16 + 'px;"' : '';
            tocHtml += `<li${indent}><a href="#${item.id}">${item.text}</a></li>`;
          });
          tocHtml += '</ul></div>';
          return tocHtml;
        };
        
        // 見出しにIDを付与する関数
        const addHeadingIds = (html: string): string => {
          return html.replace(/<h([1-6])>(.+?)<\/h[1-6]>/g, (match, level, content) => {
            const text = content.replace(/<[^>]+>/g, ''); // HTMLタグを除去
            const id = text.toLowerCase()
              .replace(/\s+/g, '-')
              .replace(/[^\w-]/g, '')
              .replace(/-+/g, '-')
              .replace(/^-|-$/g, '');
            return `<h${level} id="${id}">${content}</h${level}>`;
          });
        };
        
        // サマリ
        if (tabData.summary) {
          html += `<div id="${tabId}-summary" class="content-section month-summary${isFirst ? ' active' : ''}">`;
          html += `<h3>${summaryTitle}</h3>`;
          if (tabData.summaryId) {
            html += `<p style="font-size: 12px; color: #64748B; font-family: monospace; margin-bottom: 16px;">ID: ${tabData.summaryId}</p>`;
          }
          
          // 目次を追加（障害サマリ、対応サマリ、復旧手順の場合）
          if (tabId === 'q1-summary' || tabId === 'q2-summary' || tabId === 'q1-q3-summary') {
            const tocHtml = generateTableOfContents(tabData.summary);
            if (tocHtml) {
              html += tocHtml;
            }
          }
          
          // マークダウンをHTMLに変換し、見出しにIDを付与
          const markdownHtml = markdownToHtml(tabData.summary);
          const htmlWithIds = addHeadingIds(markdownHtml);
          html += `<div class="markdown-content">${htmlWithIds}</div>`;
          html += `</div>`;
        }
        
        // 障害ログアイテム
        if (tabData.items && tabData.items.length > 0) {
          tabData.items.forEach((item, index) => {
            const itemId = `${tabId}-item${index + 1}`;
            html += `<div id="${itemId}" class="content-section${isFirst && index === 0 && !tabData.summary ? ' active' : ''}">`;
            html += `<h3>${item.title || '無題'}</h3>`;
            
            // 詳細ログタブ（first-half-summary）の場合、QA情報を表示
            if (tabId === 'first-half-summary' && item.qaInfo) {
              const qa = item.qaInfo;
              html += `<div style="background: #F9FAFB; padding: 16px; border-radius: 8px; margin-bottom: 16px; border: 1px solid #E5E7EB;">`;
              html += `<h4 style="margin-top: 0; margin-bottom: 12px; font-size: 16px; font-weight: 600; color: #1E293B;">QA情報</h4>`;
              html += `<table style="width: 100%; border-collapse: collapse; margin-bottom: 12px;">`;
              
              if (qa.type) {
                html += `<tr><td style="padding: 6px 12px; font-weight: 600; color: #374151; width: 120px; border-bottom: 1px solid #E5E7EB;">タイプ:</td><td style="padding: 6px 12px; border-bottom: 1px solid #E5E7EB;">${qa.type}</td></tr>`;
              }
              if (qa.creator) {
                html += `<tr><td style="padding: 6px 12px; font-weight: 600; color: #374151; border-bottom: 1px solid #E5E7EB;">作成者:</td><td style="padding: 6px 12px; border-bottom: 1px solid #E5E7EB;">${qa.creator}</td></tr>`;
              }
              if (qa.createdDate) {
                const createdDate = qa.createdDate.replace('T', ' ').substring(0, 19);
                html += `<tr><td style="padding: 6px 12px; font-weight: 600; color: #374151; border-bottom: 1px solid #E5E7EB;">作成日:</td><td style="padding: 6px 12px; border-bottom: 1px solid #E5E7EB;">${createdDate}</td></tr>`;
              }
              if (qa.completedDate) {
                const completedDate = qa.completedDate.replace('T', ' ').substring(0, 19);
                html += `<tr><td style="padding: 6px 12px; font-weight: 600; color: #374151; border-bottom: 1px solid #E5E7EB;">完了日:</td><td style="padding: 6px 12px; border-bottom: 1px solid #E5E7EB;">${completedDate}</td></tr>`;
              }
              if (qa.lastUpdater) {
                html += `<tr><td style="padding: 6px 12px; font-weight: 600; color: #374151; border-bottom: 1px solid #E5E7EB;">最終更新者:</td><td style="padding: 6px 12px; border-bottom: 1px solid #E5E7EB;">${qa.lastUpdater}</td></tr>`;
              }
              if (qa.lastUpdatedDate) {
                const lastUpdatedDate = qa.lastUpdatedDate.replace('T', ' ').substring(0, 19);
                html += `<tr><td style="padding: 6px 12px; font-weight: 600; color: #374151; border-bottom: 1px solid #E5E7EB;">最終更新日:</td><td style="padding: 6px 12px; border-bottom: 1px solid #E5E7EB;">${lastUpdatedDate}</td></tr>`;
              }
              if (qa.status) {
                html += `<tr><td style="padding: 6px 12px; font-weight: 600; color: #374151; border-bottom: 1px solid #E5E7EB;">ステータス:</td><td style="padding: 6px 12px; border-bottom: 1px solid #E5E7EB;">${qa.status}</td></tr>`;
              }
              if (qa.attachment) {
                html += `<tr><td style="padding: 6px 12px; font-weight: 600; color: #374151; border-bottom: 1px solid #E5E7EB;">添付:</td><td style="padding: 6px 12px; border-bottom: 1px solid #E5E7EB;">${qa.attachment}</td></tr>`;
              }
              html += `</table>`;
              
              // AI生成データセクション
              const hasAIGeneratedData = qa.summary || (qa.keywords && qa.keywords.length > 0) || qa.semantic || (qa.entities && qa.entities.length > 0) || (qa.relations && qa.relations.length > 0);
              
              if (hasAIGeneratedData) {
                html += `<div style="margin-top: 20px; padding-top: 16px; border-top: 2px solid #E5E7EB;">`;
                html += `<h4 style="margin-top: 0; margin-bottom: 12px; font-size: 15px; font-weight: 600; color: #1E293B;">🤖 AI生成データ</h4>`;
                
                // 要約
                if (qa.summary) {
                  html += `<div style="margin-bottom: 16px;">`;
                  html += `<h5 style="margin-bottom: 8px; font-size: 14px; font-weight: 600; color: #374151;">要約:</h5>`;
                  html += `<div style="background: #FFFFFF; padding: 12px; border-radius: 6px; border: 1px solid #E5E7EB; color: #1F2937; line-height: 1.6;">${qa.summary}</div>`;
                  html += `</div>`;
                }
                
                // キーワード
                if (qa.keywords && qa.keywords.length > 0) {
                  html += `<div style="margin-bottom: 16px;">`;
                  html += `<h5 style="margin-bottom: 8px; font-size: 14px; font-weight: 600; color: #374151;">キーワード:</h5>`;
                  html += `<div style="display: flex; flex-wrap: wrap; gap: 6px;">`;
                  qa.keywords.forEach((keyword) => {
                    html += `<span style="background: #EFF6FF; color: #1E40AF; padding: 4px 10px; border-radius: 12px; font-size: 12px; font-weight: 500;">${keyword}</span>`;
                  });
                  html += `</div>`;
                  html += `</div>`;
                }
                
                // セマンティック情報
                if (qa.semantic) {
                  html += `<div style="margin-bottom: 16px;">`;
                  html += `<h5 style="margin-bottom: 8px; font-size: 14px; font-weight: 600; color: #374151;">セマンティック情報:</h5>`;
                  html += `<div style="background: #FFFFFF; padding: 12px; border-radius: 6px; border: 1px solid #E5E7EB;">`;
                  html += `<table style="width: 100%; border-collapse: collapse;">`;
                  if (qa.semantic.category) {
                    html += `<tr><td style="padding: 6px 12px; font-weight: 600; color: #374151; width: 120px; border-bottom: 1px solid #E5E7EB;">カテゴリ:</td><td style="padding: 6px 12px; border-bottom: 1px solid #E5E7EB;">${qa.semantic.category}</td></tr>`;
                  }
                  if (qa.semantic.importance) {
                    html += `<tr><td style="padding: 6px 12px; font-weight: 600; color: #374151; border-bottom: 1px solid #E5E7EB;">重要度:</td><td style="padding: 6px 12px; border-bottom: 1px solid #E5E7EB;">${qa.semantic.importance}</td></tr>`;
                  }
                  html += `</table>`;
                  html += `</div>`;
                  html += `</div>`;
                }
                
                // エンティティ
                if (qa.entities && qa.entities.length > 0) {
                  html += `<div style="margin-bottom: 16px;">`;
                  html += `<h5 style="margin-bottom: 8px; font-size: 14px; font-weight: 600; color: #374151;">エンティティ:</h5>`;
                  html += `<div style="background: #FFFFFF; padding: 12px; border-radius: 6px; border: 1px solid #E5E7EB;">`;
                  html += `<table style="width: 100%; border-collapse: collapse;">`;
                  html += `<thead><tr style="background: #F9FAFB;"><th style="padding: 8px 12px; text-align: left; font-weight: 600; color: #374151; border-bottom: 2px solid #E5E7EB;">名前</th><th style="padding: 8px 12px; text-align: left; font-weight: 600; color: #374151; border-bottom: 2px solid #E5E7EB;">タイプ</th><th style="padding: 8px 12px; text-align: left; font-weight: 600; color: #374151; border-bottom: 2px solid #E5E7EB;">別名</th></tr></thead>`;
                  html += `<tbody>`;
                  qa.entities.forEach((entity) => {
                    html += `<tr>`;
                    html += `<td style="padding: 8px 12px; border-bottom: 1px solid #E5E7EB;">${entity.name || '-'}</td>`;
                    html += `<td style="padding: 8px 12px; border-bottom: 1px solid #E5E7EB;">${entity.type || '-'}</td>`;
                    html += `<td style="padding: 8px 12px; border-bottom: 1px solid #E5E7EB;">${entity.aliases && entity.aliases.length > 0 ? entity.aliases.join(', ') : '-'}</td>`;
                    html += `</tr>`;
                  });
                  html += `</tbody></table>`;
                  html += `</div>`;
                  html += `</div>`;
                }
                
                // リレーション
                if (qa.relations && qa.relations.length > 0) {
                  html += `<div style="margin-bottom: 16px;">`;
                  html += `<h5 style="margin-bottom: 8px; font-size: 14px; font-weight: 600; color: #374151;">リレーション:</h5>`;
                  html += `<div style="background: #FFFFFF; padding: 12px; border-radius: 6px; border: 1px solid #E5E7EB;">`;
                  html += `<table style="width: 100%; border-collapse: collapse;">`;
                  html += `<thead><tr style="background: #F9FAFB;"><th style="padding: 8px 12px; text-align: left; font-weight: 600; color: #374151; border-bottom: 2px solid #E5E7EB;">From</th><th style="padding: 8px 12px; text-align: left; font-weight: 600; color: #374151; border-bottom: 2px solid #E5E7EB;">To</th><th style="padding: 8px 12px; text-align: left; font-weight: 600; color: #374151; border-bottom: 2px solid #E5E7EB;">タイプ</th></tr></thead>`;
                  html += `<tbody>`;
                  qa.relations.forEach((relation) => {
                    html += `<tr>`;
                    html += `<td style="padding: 8px 12px; border-bottom: 1px solid #E5E7EB;">${relation.from || '-'}</td>`;
                    html += `<td style="padding: 8px 12px; border-bottom: 1px solid #E5E7EB;">${relation.to || '-'}</td>`;
                    html += `<td style="padding: 8px 12px; border-bottom: 1px solid #E5E7EB;">${relation.type || '-'}</td>`;
                    html += `</tr>`;
                  });
                  html += `</tbody></table>`;
                  html += `</div>`;
                  html += `</div>`;
                }
                
                html += `</div>`;
              }
              
              // QA内容
              if (qa.qaContent) {
                html += `<div style="margin-top: 16px;">`;
                html += `<h5 style="margin-bottom: 8px; font-size: 14px; font-weight: 600; color: #374151;">QA内容:</h5>`;
                html += `<div style="background: #FFFFFF; padding: 12px; border-radius: 6px; border: 1px solid #E5E7EB;">${markdownToHtml(qa.qaContent)}</div>`;
                html += `</div>`;
              }
              
              html += `</div>`;
            } else {
              // 通常のアイテム情報
              if (item.date || item.location || item.author) {
                html += `<p>`;
                if (item.location) html += `<strong>場所:</strong> ${item.location}<br>`;
                if (item.date) html += `<strong>日時:</strong> ${item.date}<br>`;
                if (item.author) html += `<strong>文責:</strong> ${item.author}`;
                html += `</p>`;
              }
            }
            
            // コンテンツ（通常のcontentまたはqaContentがない場合のフォールバック）
            if (item.content) {
              html += `<div class="markdown-content">${markdownToHtml(item.content)}</div>`;
            }
            
            html += `</div>`;
          });
        }
        
        html += `</div>`;
        return html;
      };

      // サイドバーナビゲーションを生成
      const generateSidebar = (tabId: TabType, tabData: MonthContent, isFirst: boolean): string => {
        const tabLabel = customTabLabels[tabId] || 
                        MONTHS.find(m => m.id === tabId)?.label || 
                        SUMMARY_TABS.find(t => t.id === tabId)?.label || 
                        tabId;
        
        // サマリリンクのラベルを決定
        let summaryLinkLabel = 'サマリ';
        if (tabId === 'q1-summary') {
          summaryLinkLabel = '障害サマリ';
        } else if (tabId === 'q2-summary') {
          summaryLinkLabel = '対応サマリ';
        } else if (tabId === 'q1-q3-summary') {
          summaryLinkLabel = '復旧手順';
        }
        
        let html = `<div id="${tabId}-sidebar" class="sidebar-content${isFirst ? ' active' : ''}">`;
        html += `<h4>${tabLabel}</h4>`;
        html += `<ul>`;
        
        // サマリリンク
        if (tabData.summary) {
          html += `<li><a href="#${tabId}-summary" class="sidebar-link${isFirst ? ' active' : ''}">${summaryLinkLabel}</a></li>`;
        }
        
        // 障害ログアイテムリンク
        if (tabData.items && tabData.items.length > 0) {
          tabData.items.forEach((item, index) => {
            const itemId = `${tabId}-item${index + 1}`;
            html += `<li><a href="#${itemId}" class="sidebar-link">${item.title || '無題'}</a></li>`;
          });
        }
        
        html += `</ul>`;
        html += `</div>`;
        return html;
      };

      // HTML全体を生成
      const orderedTabs = tabOrder || [
        ...MONTHS.map(m => m.id),
        ...SUMMARY_TABS.map(t => t.id),
      ];
      
      let htmlContent = `<!DOCTYPE html>
<html lang="ja">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${incidentLog.title || '障害ログ'}</title>
  <style>
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
      line-height: 1.6;
      color: #333;
      max-width: 1200px;
      margin: 0 auto;
      padding: 20px;
    }
    .tabs {
      display: flex;
      border-bottom: 2px solid #0066CC;
      margin-bottom: 20px;
    }
    .tab {
      padding: 10px 20px;
      cursor: pointer;
      background: #f0f0f0;
      border: 1px solid #ddd;
      border-bottom: none;
      margin-right: 5px;
    }
    .tab.active {
      background: #0066CC;
      color: white;
    }
    .content-pane {
      display: none;
    }
    .content-pane.active {
      display: block;
    }
    .sidebar {
      float: left;
      width: 250px;
      margin-right: 20px;
    }
    .sidebar-content {
      display: none;
    }
    .sidebar-content.active {
      display: block;
    }
    .sidebar ul {
      list-style: none;
      padding: 0;
    }
    .sidebar li {
      margin: 5px 0;
    }
    .sidebar a {
      color: #0066CC;
      text-decoration: none;
    }
    .sidebar a:hover {
      text-decoration: underline;
    }
    .content-section {
      margin-bottom: 30px;
      padding: 20px;
      background: #f9f9f9;
      border-radius: 8px;
    }
    .content-section.active {
      background: #fff;
      border: 2px solid #0066CC;
    }
    .table-of-contents {
      background: #F9FAFB;
      padding: 20px;
      border-radius: 8px;
      margin-bottom: 20px;
      border: 1px solid #E5E7EB;
    }
    .table-of-contents h4 {
      margin-top: 0;
      margin-bottom: 16px;
      font-size: 16px;
      font-weight: 600;
      color: #1E293B;
      border-bottom: 2px solid #8B5CF6;
      padding-bottom: 8px;
    }
    .table-of-contents ul {
      list-style: none;
      padding: 0;
      margin: 0;
    }
    .table-of-contents li {
      margin-bottom: 4px;
    }
    .table-of-contents a {
      display: block;
      padding: 6px 12px;
      color: #3B82F6;
      text-decoration: none;
      font-size: 14px;
      border-radius: 4px;
      transition: all 0.2s;
    }
    .table-of-contents a:hover {
      background-color: #EFF6FF;
      color: #1E40AF;
    }
    .table-of-contents ul ul {
      padding-left: 16px;
    }
    .table-of-contents ul ul a {
      font-size: 13px;
      font-weight: 500;
    }
    .markdown-content h1, .markdown-content h2, .markdown-content h3,
    .markdown-content h4, .markdown-content h5, .markdown-content h6 {
      margin-top: 24px;
      margin-bottom: 16px;
      font-weight: 600;
    }
    .markdown-content h1 {
      font-size: 2em;
      border-bottom: 2px solid #E5E7EB;
      padding-bottom: 8px;
    }
    .markdown-content h2 {
      font-size: 1.5em;
      border-bottom: 1px solid #E5E7EB;
      padding-bottom: 6px;
    }
    .markdown-content h3 {
      font-size: 1.25em;
    }
    .markdown-content code {
      background: #F3F4F6;
      padding: 2px 6px;
      border-radius: 4px;
      font-family: 'Courier New', monospace;
      font-size: 0.9em;
    }
    .markdown-content pre {
      background: #1F2937;
      color: #F9FAFB;
      padding: 16px;
      border-radius: 8px;
      overflow-x: auto;
    }
    .markdown-content pre code {
      background: transparent;
      padding: 0;
      color: inherit;
    }
    .markdown-content blockquote {
      border-left: 4px solid #3B82F6;
      padding-left: 16px;
      margin-left: 0;
      color: #6B7280;
    }
    .markdown-content table {
      border-collapse: collapse;
      width: 100%;
      margin: 16px 0;
    }
    .markdown-content table th,
    .markdown-content table td {
      border: 1px solid #E5E7EB;
      padding: 8px 12px;
      text-align: left;
    }
    .markdown-content table th {
      background: #F9FAFB;
      font-weight: 600;
    }
  </style>
</head>
<body>
  <h1>${incidentLog.title || '障害ログ'}</h1>
  <div class="tabs">`;
      
      orderedTabs.forEach((tabId, index) => {
        const tabLabel = customTabLabels[tabId] || 
                        MONTHS.find(m => m.id === tabId)?.label || 
                        SUMMARY_TABS.find(t => t.id === tabId)?.label || 
                        tabId;
        htmlContent += `<button class="tab${index === 0 ? ' active' : ''}" onclick="showTab('${tabId}')">${tabLabel}</button>`;
      });
      
      htmlContent += `</div>
  <div class="main-content">`;
      
      orderedTabs.forEach((tabId, index) => {
        const tabData = monthContents[tabId];
        if (tabData) {
          htmlContent += generateContentPane(tabId, tabData, index === 0);
        }
      });
      
      htmlContent += `</div>
  <script>
    function showTab(tabId) {
      // すべてのタブとコンテンツを非表示
      document.querySelectorAll('.tab').forEach(tab => tab.classList.remove('active'));
      document.querySelectorAll('.content-pane').forEach(pane => pane.classList.remove('active'));
      
      // 選択されたタブとコンテンツを表示
      event.target.classList.add('active');
      document.getElementById(tabId).classList.add('active');
    }
  </script>
</body>
</html>`;
      
      // HTMLファイルをダウンロード
      const blob = new Blob([htmlContent], { type: 'text/html' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${incidentLog.title || 'incident-log'}.html`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      
      setDownloadingHtml(false);
    } catch (err: any) {
      console.error('HTMLダウンロードエラー:', err);
      alert(`HTMLダウンロードに失敗しました: ${err.message || '不明なエラー'}`);
      setDownloadingHtml(false);
    }
  }, [incidentLog, monthContents, customTabLabels, tabOrder, downloadingHtml]);

  return {
    incidentLog,
    orgData,
    allOrganizations,
    loading,
    error,
    monthContents,
    setMonthContents,
    customTabLabels,
    setCustomTabLabels,
    hasUnsavedChanges,
    setHasUnsavedChanges,
    savingStatus,
    setSavingStatus,
    downloadingHtml,
    handleManualSave,
    handleDownloadJson,
    handleDownloadHtml,
  };
}

