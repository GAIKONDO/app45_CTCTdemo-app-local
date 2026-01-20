import { useState, useEffect } from 'react';
import { getOrgTreeFromDb, findOrganizationById, getOrgMembers, getFocusInitiatives, getMeetingNotes, getIncidentLogs, getRegulations, getStartups, getOrganizationContent } from '@/lib/orgApi';
import type { OrgNodeData } from '@/components/OrgChart';
import type { FocusInitiative, MeetingNote, IncidentLog, Regulation, Startup, OrganizationContent } from '@/lib/orgApi';
import { sortMembersByPosition } from '@/lib/memberSort';

// 開発環境でのみログを有効化するヘルパー関数（パフォーマンス最適化）
const isDev = process.env.NODE_ENV === 'development';
const devLog = (...args: any[]) => {
  if (isDev) {
    console.log(...args);
  }
};
const devWarn = (...args: any[]) => {
  if (isDev) {
    console.warn(...args);
  }
};

export interface UseOrganizationDataReturn {
  organization: OrgNodeData | null;
  organizationContent: OrganizationContent | null;
  focusInitiatives: FocusInitiative[];
  initiativesByOrg: Map<string, { orgName: string; initiatives: FocusInitiative[] }>;
  meetingNotes: MeetingNote[];
  setMeetingNotes: React.Dispatch<React.SetStateAction<MeetingNote[]>>;
  meetingNotesByOrg: Map<string, { orgName: string; meetingNotes: MeetingNote[] }>;
  incidentLogs: IncidentLog[];
  setIncidentLogs: React.Dispatch<React.SetStateAction<IncidentLog[]>>;
  incidentLogsByOrg: Map<string, { orgName: string; incidentLogs: IncidentLog[] }>;
  regulations: Regulation[];
  setRegulations: React.Dispatch<React.SetStateAction<Regulation[]>>;
  regulationsByOrg: Map<string, { orgName: string; regulations: Regulation[] }>;
  startups: Startup[];
  setStartups: React.Dispatch<React.SetStateAction<Startup[]>>;
  startupsByOrg: Map<string, { orgName: string; startups: Startup[] }>;
  loading: boolean;
  error: string | null;
  reloadInitiatives: (orgId: string, orgTree: OrgNodeData | null) => Promise<void>;
}

export function useOrganizationData(organizationId: string | null): UseOrganizationDataReturn {
  const [organization, setOrganization] = useState<OrgNodeData | null>(null);
  const [organizationContent, setOrganizationContent] = useState<OrganizationContent | null>(null);
  const [focusInitiatives, setFocusInitiatives] = useState<FocusInitiative[]>([]);
  const [initiativesByOrg, setInitiativesByOrg] = useState<Map<string, { orgName: string; initiatives: FocusInitiative[] }>>(new Map());
  const [meetingNotes, setMeetingNotes] = useState<MeetingNote[]>([]);
  const [meetingNotesByOrg, setMeetingNotesByOrg] = useState<Map<string, { orgName: string; meetingNotes: MeetingNote[] }>>(new Map());
  const [incidentLogs, setIncidentLogs] = useState<IncidentLog[]>([]);
  const [incidentLogsByOrg, setIncidentLogsByOrg] = useState<Map<string, { orgName: string; incidentLogs: IncidentLog[] }>>(new Map());
  const [regulations, setRegulations] = useState<Regulation[]>([]);
  const [regulationsByOrg, setRegulationsByOrg] = useState<Map<string, { orgName: string; regulations: Regulation[] }>>(new Map());
  const [startups, setStartups] = useState<Startup[]>([]);
  const [startupsByOrg, setStartupsByOrg] = useState<Map<string, { orgName: string; startups: Startup[] }>>(new Map());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // 注力施策を再取得して状態を更新する共通関数
  const reloadInitiatives = async (orgId: string, orgTree: OrgNodeData | null) => {
    try {
      // 現在の組織の注力施策を取得
      const currentInitiatives = await getFocusInitiatives(orgId);
      
      // 子組織のIDを収集
      const childOrgIds: string[] = [];
      const collectChildOrgIds = (org: OrgNodeData) => {
        if (org.children) {
          for (const child of org.children) {
            if (child.id) {
              childOrgIds.push(child.id);
            }
            collectChildOrgIds(child); // 再帰的に子組織を収集
          }
        }
      };
      
      if (orgTree) {
        const findOrg = (node: OrgNodeData): OrgNodeData | null => {
          if (node.id === orgId) return node;
          if (node.children) {
            for (const child of node.children) {
              const found = findOrg(child);
              if (found) return found;
            }
          }
          return null;
        };
        const foundOrg = findOrg(orgTree);
        if (foundOrg) {
          collectChildOrgIds(foundOrg);
        }
      }
      
      // 子組織の注力施策を取得
      const childInitiatives: FocusInitiative[] = [];
      for (const childOrgId of childOrgIds) {
        try {
          const childInitiativesData = await getFocusInitiatives(childOrgId);
          childInitiatives.push(...childInitiativesData);
        } catch (error) {
          devWarn(`⚠️ [reloadInitiatives] 子組織 ${childOrgId} の注力施策取得に失敗:`, error);
        }
      }
      
      // すべての注力施策を設定
      const allInitiatives = [...currentInitiatives, ...childInitiatives];
      setFocusInitiatives(allInitiatives);
      
      // 組織ごとにグループ化
      const initiativesByOrgMap = new Map<string, { orgName: string; initiatives: FocusInitiative[] }>();
      
      // 現在の組織の注力施策
      if (currentInitiatives.length > 0 || orgId === organizationId) {
        const findOrgName = (org: OrgNodeData, targetId: string): string | null => {
          if (org.id === targetId) {
            return org.name || org.title || targetId;
          }
          if (org.children) {
            for (const child of org.children) {
              const found = findOrgName(child, targetId);
              if (found) return found;
            }
          }
          return null;
        };
        
        const orgName = orgTree ? findOrgName(orgTree, orgId) : null;
        initiativesByOrgMap.set(orgId, {
          orgName: orgName || orgId,
          initiatives: currentInitiatives,
        });
      }
      
      // 子組織の注力施策
      for (const childOrgId of childOrgIds) {
        const childInitiativesForOrg = childInitiatives.filter(init => init.organizationId === childOrgId);
        if (childInitiativesForOrg.length > 0) {
          // 組織名を取得
          const findOrgName = (org: OrgNodeData, targetId: string): string | null => {
            if (org.id === targetId) {
              return org.name || org.title || targetId;
            }
            if (org.children) {
              for (const child of org.children) {
                const found = findOrgName(child, targetId);
                if (found) return found;
              }
            }
            return null;
          };
          
          const orgName = orgTree ? findOrgName(orgTree, childOrgId) : null;
          initiativesByOrgMap.set(childOrgId, {
            orgName: orgName || childOrgId,
            initiatives: childInitiativesForOrg,
          });
        }
      }
      
      setInitiativesByOrg(initiativesByOrgMap);
      
      devLog('📋 [reloadInitiatives] 注力施策を再取得しました:', {
        currentOrg: orgId,
        currentCount: currentInitiatives.length,
        childOrgsCount: childOrgIds.length,
        childCount: childInitiatives.length,
        totalCount: allInitiatives.length,
      });
    } catch (error: any) {
      console.error('❌ [reloadInitiatives] 注力施策の再取得に失敗しました:', error);
    }
  };

  useEffect(() => {
    devLog('🚀 [useEffect] loadOrganizationData開始:', { organizationId });
    const loadOrganizationData = async () => {
      if (!organizationId) {
        devWarn('⚠️ [loadOrganizationData] 組織IDが指定されていません');
        setError('組織IDが指定されていません');
        setLoading(false);
        return;
      }

      devLog('📋 [loadOrganizationData] 関数実行開始:', { organizationId });
      try {
        setLoading(true);
        setError(null);
        
        // 組織ツリーを取得してから、指定されたIDの組織を検索
        const orgTree = await getOrgTreeFromDb();
        if (!orgTree) {
          setError('組織データが見つかりません');
          setLoading(false);
          return;
        }
        
        // デバッグ: 組織ツリーのルートノードのIDを確認
        devLog('🔍 [loadOrganizationData] デバッグ情報:', {
          organizationIdFromURL: organizationId,
          rootOrgId: orgTree.id,
          rootOrgName: orgTree.name,
        });
        
        const foundOrg = findOrganizationById(orgTree, organizationId);
        
        // デバッグ: 見つかった組織の情報を確認
        if (foundOrg) {
          devLog('✅ [loadOrganizationData] 組織が見つかりました:', {
            foundOrgId: foundOrg.id,
            foundOrgName: foundOrg.name,
          });
        } else {
          devWarn('⚠️ [loadOrganizationData] 組織が見つかりませんでした:', {
            searchId: organizationId,
            rootOrgId: orgTree.id,
          });
        }
        if (!foundOrg) {
          setError('指定された組織が見つかりません');
          setLoading(false);
          return;
        }
        
        // foundOrg.idがorganizationsテーブルに存在するか確認
        // 存在しない場合は、foundOrg.nameで組織を検索して正しいidを取得
        let validOrganizationId = foundOrg.id;
        
        // デバッグ: まず、organizationsテーブルに実際にどのようなIDが存在するか確認
        try {
          const { callTauriCommand } = await import('@/lib/localFirebase');
          
          // すべての組織を取得して、IDのリストを確認
          const allOrgsResult = await callTauriCommand('collection_get', {
            collectionName: 'organizations',
          });
          
          // 大きなデータ構造のログを簡略化（パフォーマンス最適化）
          devLog('🔍 [loadOrganizationData] organizationsテーブル:', {
            count: allOrgsResult?.length || 0,
            searchId: validOrganizationId,
            foundOrgName: foundOrg.name,
          });
          
          // 特定のIDで検索
          try {
            const orgCheckResult = await callTauriCommand('doc_get', {
              collectionName: 'organizations',
              docId: validOrganizationId,
            });
            
            if (!orgCheckResult || !orgCheckResult.exists) {
              devWarn('⚠️ [loadOrganizationData] foundOrg.idがorganizationsテーブルに存在しません:', {
                foundOrgId: validOrganizationId,
                foundOrgName: foundOrg.name,
              });
              
              // 名前で組織を検索
              const { searchOrgsByName } = await import('@/lib/orgApi');
              const searchResults = await searchOrgsByName(foundOrg.name || '');
              devLog('🔍 [loadOrganizationData] 名前で検索した結果数:', searchResults?.length || 0);
              
              if (searchResults && searchResults.length > 0) {
                // 完全一致する組織を探す
                const exactMatch = searchResults.find((org: any) => org.name === foundOrg.name);
                if (exactMatch && exactMatch.id) {
                  validOrganizationId = exactMatch.id;
                  devLog('✅ [loadOrganizationData] 名前で検索して正しいIDを取得:', validOrganizationId);
                } else if (searchResults[0] && searchResults[0].id) {
                  // 完全一致がない場合は最初の結果を使用
                  validOrganizationId = searchResults[0].id;
                  devWarn('⚠️ [loadOrganizationData] 完全一致が見つかりませんでした。最初の結果を使用:', validOrganizationId);
                }
              }
            } else {
              devLog('✅ [loadOrganizationData] foundOrg.idがorganizationsテーブルに存在します:', validOrganizationId);
            }
          } catch (docGetError: any) {
            // doc_getがエラーを返す場合（「Query returned no rows」）は、組織が存在しないことを意味する
            if (docGetError?.message?.includes('Query returned no rows') || 
                docGetError?.message?.includes('ドキュメント取得エラー')) {
              devWarn('⚠️ [loadOrganizationData] foundOrg.idがorganizationsテーブルに存在しません（doc_getが行を返さない）:', {
                foundOrgId: validOrganizationId,
                foundOrgName: foundOrg.name,
              });
              
              // 名前で組織を検索
              try {
                const { searchOrgsByName } = await import('@/lib/orgApi');
                const searchResults = await searchOrgsByName(foundOrg.name || '');
                devLog('🔍 [loadOrganizationData] 名前で検索した結果数:', searchResults?.length || 0);
                
                if (searchResults && searchResults.length > 0) {
                  // 完全一致する組織を探す
                  const exactMatch = searchResults.find((org: any) => org.name === foundOrg.name);
                  if (exactMatch && exactMatch.id) {
                    validOrganizationId = exactMatch.id;
                    devLog('✅ [loadOrganizationData] 名前で検索して正しいIDを取得:', validOrganizationId);
                  } else if (searchResults[0] && searchResults[0].id) {
                    // 完全一致がない場合は最初の結果を使用
                    validOrganizationId = searchResults[0].id;
                    devWarn('⚠️ [loadOrganizationData] 完全一致が見つかりませんでした。最初の結果を使用:', validOrganizationId);
                  }
                }
              } catch (searchError: any) {
                devWarn('⚠️ [loadOrganizationData] 名前での検索に失敗しました:', searchError);
              }
            } else {
              // その他のエラーの場合は警告のみ
              devWarn('⚠️ [loadOrganizationData] 組織IDの確認でエラーが発生しました（続行します）:', docGetError);
            }
          }
        } catch (orgCheckError: any) {
          devWarn('⚠️ [loadOrganizationData] 組織IDの確認でエラーが発生しました（続行します）:', orgCheckError);
          // エラーが発生しても続行（foundOrg.idを使用）
        }
        
        // メンバー情報を取得
        if (validOrganizationId) {
          try {
            const members = await getOrgMembers(validOrganizationId);
            devLog('✅ [loadOrganizationData] メンバーを取得:', {
              count: members?.length || 0,
            });
            const sortedMembers = sortMembersByPosition(members, foundOrg.name);
            // 正しいIDを確実に設定
            // foundOrgからmembersを削除してから新しいmembersを設定
            const { members: _, ...foundOrgWithoutMembers } = foundOrg;
            const updatedOrg: OrgNodeData = {
              ...foundOrgWithoutMembers,
              id: validOrganizationId, // 正しいIDを設定
              members: sortedMembers, // 新しく取得したメンバーを設定
            };
            setOrganization(updatedOrg);
            devLog('✅ [loadOrganizationData] organizationオブジェクトを設定:', {
              id: updatedOrg.id,
              name: updatedOrg.name,
              membersCount: updatedOrg.members?.length || 0,
            });
            
            // 組織コンテンツ、注力施策、議事録を取得
            try {
              const content = await getOrganizationContent(validOrganizationId);
              setOrganizationContent(content);
            } catch (contentError: any) {
              devWarn('組織コンテンツの取得に失敗しました:', contentError);
            }
            
            try {
              // 現在の組織の注力施策を取得
              const currentInitiatives = await getFocusInitiatives(validOrganizationId);
              
              // 子組織のIDを収集
              const childOrgIds: string[] = [];
              const collectChildOrgIds = (org: OrgNodeData) => {
                if (org.children) {
                  for (const child of org.children) {
                    if (child.id) {
                      childOrgIds.push(child.id);
                    }
                    collectChildOrgIds(child); // 再帰的に子組織を収集
                  }
                }
              };
              
              if (updatedOrg) {
                collectChildOrgIds(updatedOrg);
              }
              
              devLog('📋 [loadOrganizationData] 子組織ID数:', childOrgIds.length);
              
              // 子組織の注力施策を取得
              const childInitiatives: FocusInitiative[] = [];
              for (const childOrgId of childOrgIds) {
                try {
                  const childInitiativesData = await getFocusInitiatives(childOrgId);
                  childInitiatives.push(...childInitiativesData);
                } catch (error) {
                  devWarn(`⚠️ [loadOrganizationData] 子組織 ${childOrgId} の注力施策取得に失敗:`, error);
                }
              }
              
              // すべての注力施策を設定
              const allInitiatives = [...currentInitiatives, ...childInitiatives];
              setFocusInitiatives(allInitiatives);
              
              // 組織ごとにグループ化
              const initiativesByOrgMap = new Map<string, { orgName: string; initiatives: FocusInitiative[] }>();
              
              // 現在の組織の注力施策
              if (currentInitiatives.length > 0) {
                initiativesByOrgMap.set(validOrganizationId, {
                  orgName: updatedOrg?.name || updatedOrg?.title || validOrganizationId,
                  initiatives: currentInitiatives,
                });
              }
              
              // 子組織の注力施策
              for (const childOrgId of childOrgIds) {
                const childInitiativesForOrg = childInitiatives.filter(init => init.organizationId === childOrgId);
                if (childInitiativesForOrg.length > 0) {
                  // 組織名を取得
                  const findOrgName = (org: OrgNodeData, targetId: string): string | null => {
                    if (org.id === targetId) {
                      return org.name || org.title || targetId;
                    }
                    if (org.children) {
                      for (const child of org.children) {
                        const found = findOrgName(child, targetId);
                        if (found) return found;
                      }
                    }
                    return null;
                  };
                  
                  const orgName = updatedOrg ? findOrgName(updatedOrg, childOrgId) : null;
                  initiativesByOrgMap.set(childOrgId, {
                    orgName: orgName || childOrgId,
                    initiatives: childInitiativesForOrg,
                  });
                }
              }
              
              setInitiativesByOrg(initiativesByOrgMap);
              
              devLog('📋 [loadOrganizationData] 組織ごとの注力施策:', {
                currentOrg: validOrganizationId,
                currentCount: currentInitiatives.length,
                childOrgsCount: childOrgIds.length,
                childCount: childInitiatives.length,
                totalCount: allInitiatives.length,
                byOrgCount: initiativesByOrgMap.size,
              });
            } catch (initError: any) {
              devWarn('注力施策の取得に失敗しました:', initError);
            }
            
            try {
              const currentNotes = await getMeetingNotes(validOrganizationId);
              
              // 子組織のIDを収集（注力施策と同じロジック）
              const childOrgIdsForNotes: string[] = [];
              const collectChildOrgIdsForNotes = (org: OrgNodeData) => {
                if (org.children) {
                  for (const child of org.children) {
                    if (child.id) {
                      childOrgIdsForNotes.push(child.id);
                    }
                    collectChildOrgIdsForNotes(child); // 再帰的に子組織を収集
                  }
                }
              };
              
              if (updatedOrg) {
                collectChildOrgIdsForNotes(updatedOrg);
              }
              
              // 子組織の議事録を取得
              const childNotes: MeetingNote[] = [];
              for (const childOrgId of childOrgIdsForNotes) {
                try {
                  const childNotesData = await getMeetingNotes(childOrgId);
                  childNotes.push(...childNotesData);
                } catch (error) {
                  devWarn(`⚠️ [loadOrganizationData] 子組織 ${childOrgId} の議事録取得に失敗:`, error);
                }
              }
              
              // すべての議事録を設定
              const allNotes = [...currentNotes, ...childNotes];
              setMeetingNotes(allNotes);
              
              // 組織ごとにグループ化
              const meetingNotesByOrgMap = new Map<string, { orgName: string; meetingNotes: MeetingNote[] }>();
              
              // 現在の組織の議事録
              if (currentNotes.length > 0) {
                const findOrgName = (org: OrgNodeData, orgId: string): string | null => {
                  if (org.id === orgId) return org.name || org.title || orgId;
                  if (org.children) {
                    for (const child of org.children) {
                      const found = findOrgName(child, orgId);
                      if (found) return found;
                    }
                  }
                  return null;
                };
                
                const orgName = updatedOrg ? findOrgName(updatedOrg, validOrganizationId) : null;
                meetingNotesByOrgMap.set(validOrganizationId, {
                  orgName: orgName || validOrganizationId,
                  meetingNotes: currentNotes,
                });
              }
              
              // 子組織の議事録
              for (const childOrgId of childOrgIdsForNotes) {
                const childNotesForOrg = childNotes.filter(n => n.organizationId === childOrgId);
                if (childNotesForOrg.length > 0) {
                  const findOrgName = (org: OrgNodeData, orgId: string): string | null => {
                    if (org.id === orgId) return org.name || org.title || orgId;
                    if (org.children) {
                      for (const child of org.children) {
                        const found = findOrgName(child, orgId);
                        if (found) return found;
                      }
                    }
                    return null;
                  };
                  
                  const orgName = updatedOrg ? findOrgName(updatedOrg, childOrgId) : null;
                  meetingNotesByOrgMap.set(childOrgId, {
                    orgName: orgName || childOrgId,
                    meetingNotes: childNotesForOrg,
                  });
                }
              }
              
              setMeetingNotesByOrg(meetingNotesByOrgMap);
              
              devLog('📋 [loadOrganizationData] 組織ごとの議事録:', {
                currentOrg: validOrganizationId,
                currentCount: currentNotes.length,
                childOrgsCount: childOrgIdsForNotes.length,
                childCount: childNotes.length,
                totalCount: allNotes.length,
                byOrgCount: meetingNotesByOrgMap.size,
              });
            } catch (noteError: any) {
              devWarn('議事録の取得に失敗しました:', noteError);
            }
            
            try {
              const currentIncidentLogs = await getIncidentLogs(validOrganizationId);
              
              // 子組織のIDを収集（議事録と同じロジック）
              const childOrgIdsForIncidentLogs: string[] = [];
              const collectChildOrgIdsForIncidentLogs = (org: OrgNodeData) => {
                if (org.children) {
                  for (const child of org.children) {
                    if (child.id) {
                      childOrgIdsForIncidentLogs.push(child.id);
                    }
                    collectChildOrgIdsForIncidentLogs(child); // 再帰的に子組織を収集
                  }
                }
              };
              
              if (updatedOrg) {
                collectChildOrgIdsForIncidentLogs(updatedOrg);
              }
              
              // 子組織の障害ログを取得
              const childIncidentLogs: IncidentLog[] = [];
              for (const childOrgId of childOrgIdsForIncidentLogs) {
                try {
                  const childIncidentLogsData = await getIncidentLogs(childOrgId);
                  childIncidentLogs.push(...childIncidentLogsData);
                } catch (error) {
                  devWarn(`⚠️ [loadOrganizationData] 子組織 ${childOrgId} の障害ログ取得に失敗:`, error);
                }
              }
              
              // すべての障害ログを設定
              const allIncidentLogs = [...currentIncidentLogs, ...childIncidentLogs];
              setIncidentLogs(allIncidentLogs);
              
              // 組織ごとにグループ化
              const incidentLogsByOrgMap = new Map<string, { orgName: string; incidentLogs: IncidentLog[] }>();
              
              // 現在の組織の障害ログ
              if (currentIncidentLogs.length > 0) {
                const findOrgName = (org: OrgNodeData, orgId: string): string | null => {
                  if (org.id === orgId) return org.name || org.title || orgId;
                  if (org.children) {
                    for (const child of org.children) {
                      const found = findOrgName(child, orgId);
                      if (found) return found;
                    }
                  }
                  return null;
                };
                
                const orgName = updatedOrg ? findOrgName(updatedOrg, validOrganizationId) : null;
                incidentLogsByOrgMap.set(validOrganizationId, {
                  orgName: orgName || validOrganizationId,
                  incidentLogs: currentIncidentLogs,
                });
              }
              
              // 子組織の障害ログ
              for (const childOrgId of childOrgIdsForIncidentLogs) {
                const childIncidentLogsForOrg = childIncidentLogs.filter(l => l.organizationId === childOrgId);
                if (childIncidentLogsForOrg.length > 0) {
                  const findOrgName = (org: OrgNodeData, orgId: string): string | null => {
                    if (org.id === orgId) return org.name || org.title || orgId;
                    if (org.children) {
                      for (const child of org.children) {
                        const found = findOrgName(child, orgId);
                        if (found) return found;
                      }
                    }
                    return null;
                  };
                  
                  const orgName = updatedOrg ? findOrgName(updatedOrg, childOrgId) : null;
                  incidentLogsByOrgMap.set(childOrgId, {
                    orgName: orgName || childOrgId,
                    incidentLogs: childIncidentLogsForOrg,
                  });
                }
              }
              
              setIncidentLogsByOrg(incidentLogsByOrgMap);
              
              devLog('📋 [loadOrganizationData] 組織ごとの障害ログ:', {
                currentOrg: validOrganizationId,
                currentCount: currentIncidentLogs.length,
                childOrgsCount: childOrgIdsForIncidentLogs.length,
                childCount: childIncidentLogs.length,
                totalCount: allIncidentLogs.length,
                byOrgCount: incidentLogsByOrgMap.size,
              });
            } catch (incidentLogError: any) {
              devWarn('障害ログの取得に失敗しました:', incidentLogError);
            }
            
            try {
              const currentRegulations = await getRegulations(validOrganizationId);
              
              // 子組織のIDを収集（注力施策と同じロジック）
              const childOrgIdsForRegulations: string[] = [];
              const collectChildOrgIdsForRegulations = (org: OrgNodeData) => {
                if (org.children) {
                  for (const child of org.children) {
                    if (child.id) {
                      childOrgIdsForRegulations.push(child.id);
                    }
                    collectChildOrgIdsForRegulations(child); // 再帰的に子組織を収集
                  }
                }
              };
              
              if (updatedOrg) {
                collectChildOrgIdsForRegulations(updatedOrg);
              }
              
              // 子組織の制度を取得
              const childRegulations: Regulation[] = [];
              for (const childOrgId of childOrgIdsForRegulations) {
                try {
                  const childRegulationsData = await getRegulations(childOrgId);
                  childRegulations.push(...childRegulationsData);
                } catch (error) {
                  devWarn(`⚠️ [loadOrganizationData] 子組織 ${childOrgId} の制度取得に失敗:`, error);
                }
              }
              
              // すべての制度を設定
              const allRegulations = [...currentRegulations, ...childRegulations];
              setRegulations(allRegulations);
              
              // 組織ごとにグループ化
              const regulationsByOrgMap = new Map<string, { orgName: string; regulations: Regulation[] }>();
              
              // 現在の組織の制度
              if (currentRegulations.length > 0) {
                const findOrgName = (org: OrgNodeData, orgId: string): string | null => {
                  if (org.id === orgId) return org.name || org.title || orgId;
                  if (org.children) {
                    for (const child of org.children) {
                      const found = findOrgName(child, orgId);
                      if (found) return found;
                    }
                  }
                  return null;
                };
                
                const orgName = updatedOrg ? findOrgName(updatedOrg, validOrganizationId) : null;
                regulationsByOrgMap.set(validOrganizationId, {
                  orgName: orgName || validOrganizationId,
                  regulations: currentRegulations,
                });
              }
              
              // 子組織の制度
              for (const childOrgId of childOrgIdsForRegulations) {
                const childRegulationsForOrg = childRegulations.filter(r => r.organizationId === childOrgId);
                if (childRegulationsForOrg.length > 0) {
                  const findOrgName = (org: OrgNodeData, orgId: string): string | null => {
                    if (org.id === orgId) return org.name || org.title || orgId;
                    if (org.children) {
                      for (const child of org.children) {
                        const found = findOrgName(child, orgId);
                        if (found) return found;
                      }
                    }
                    return null;
                  };
                  
                  const orgName = updatedOrg ? findOrgName(updatedOrg, childOrgId) : null;
                  regulationsByOrgMap.set(childOrgId, {
                    orgName: orgName || childOrgId,
                    regulations: childRegulationsForOrg,
                  });
                }
              }
              
              setRegulationsByOrg(regulationsByOrgMap);
              
              devLog('📋 [loadOrganizationData] 組織ごとの制度:', {
                currentOrg: validOrganizationId,
                currentCount: currentRegulations.length,
                childOrgsCount: childOrgIdsForRegulations.length,
                childCount: childRegulations.length,
                totalCount: allRegulations.length,
                byOrgCount: regulationsByOrgMap.size,
              });
            } catch (regulationError: any) {
              devWarn('制度の取得に失敗しました:', regulationError);
            }
            
            // スタートアップを取得
            try {
              const currentStartups = await getStartups(validOrganizationId);
              
              // 子組織のIDを収集（注力施策と同じロジック）
              const childOrgIdsForStartups: string[] = [];
              const collectChildOrgIdsForStartups = (org: OrgNodeData) => {
                if (org.children) {
                  for (const child of org.children) {
                    if (child.id) {
                      childOrgIdsForStartups.push(child.id);
                    }
                    collectChildOrgIdsForStartups(child); // 再帰的に子組織を収集
                  }
                }
              };
              
              if (updatedOrg) {
                collectChildOrgIdsForStartups(updatedOrg);
              }
              
              // 子組織のスタートアップを取得
              const childStartups: Startup[] = [];
              for (const childOrgId of childOrgIdsForStartups) {
                try {
                  const childStartupsData = await getStartups(childOrgId);
                  childStartups.push(...childStartupsData);
                } catch (error) {
                  devWarn(`⚠️ [loadOrganizationData] 子組織 ${childOrgId} のスタートアップ取得に失敗:`, error);
                }
              }
              
              // すべてのスタートアップを設定
              const allStartups = [...currentStartups, ...childStartups];
              setStartups(allStartups);
              
              // 組織ごとにグループ化
              const startupsByOrgMap = new Map<string, { orgName: string; startups: Startup[] }>();
              
              // 現在の組織のスタートアップ
              if (currentStartups.length > 0) {
                const findOrgName = (org: OrgNodeData, orgId: string): string | null => {
                  if (org.id === orgId) return org.name || org.title || orgId;
                  if (org.children) {
                    for (const child of org.children) {
                      const found = findOrgName(child, orgId);
                      if (found) return found;
                    }
                  }
                  return null;
                };
                
                const orgName = updatedOrg ? findOrgName(updatedOrg, validOrganizationId) : null;
                startupsByOrgMap.set(validOrganizationId, {
                  orgName: orgName || validOrganizationId,
                  startups: currentStartups,
                });
              }
              
              // 子組織のスタートアップ
              for (const childOrgId of childOrgIdsForStartups) {
                const childStartupsForOrg = childStartups.filter(s => s.organizationId === childOrgId);
                if (childStartupsForOrg.length > 0) {
                  const findOrgName = (org: OrgNodeData, orgId: string): string | null => {
                    if (org.id === orgId) return org.name || org.title || orgId;
                    if (org.children) {
                      for (const child of org.children) {
                        const found = findOrgName(child, orgId);
                        if (found) return found;
                      }
                    }
                    return null;
                  };
                  
                  const orgName = updatedOrg ? findOrgName(updatedOrg, childOrgId) : null;
                  startupsByOrgMap.set(childOrgId, {
                    orgName: orgName || childOrgId,
                    startups: childStartupsForOrg,
                  });
                }
              }
              
              setStartupsByOrg(startupsByOrgMap);
              
              devLog('📋 [loadOrganizationData] 組織ごとのスタートアップ:', {
                currentOrg: validOrganizationId,
                currentCount: currentStartups.length,
                childOrgsCount: childOrgIdsForStartups.length,
                childCount: childStartups.length,
                totalCount: allStartups.length,
                byOrgCount: startupsByOrgMap.size,
              });
            } catch (startupError: any) {
              devWarn('スタートアップの取得に失敗しました:', startupError);
            }
          } catch (memberError: any) {
            devWarn('メンバー情報の取得に失敗しました:', memberError);
            // 正しいIDを確実に設定
            const updatedOrg: OrgNodeData = {
              ...foundOrg,
              id: validOrganizationId || foundOrg.id, // 正しいIDを設定
            };
            setOrganization(updatedOrg);
            devLog('✅ [loadOrganizationData] organizationオブジェクトを設定（メンバー取得失敗時）:', {
              id: updatedOrg.id,
              name: updatedOrg.name,
            });
          }
        } else {
          // validOrganizationIdが取得できなかった場合でも、foundOrgを設定
          const updatedOrg: OrgNodeData = {
            ...foundOrg,
            id: validOrganizationId || foundOrg.id, // 可能な限り正しいIDを設定
          };
          setOrganization(updatedOrg);
          devLog('⚠️ [loadOrganizationData] validOrganizationIdが取得できませんでした。foundOrgを設定:', {
            id: updatedOrg.id,
            name: updatedOrg.name,
          });
        }
      } catch (err: any) {
        console.error('組織データの取得に失敗しました:', err);
        setError(err.message || '組織データの取得に失敗しました');
      } finally {
        setLoading(false);
      }
    };

    loadOrganizationData();
    
    // 組織作成イベントをリッスンして、組織データを自動更新
    const handleOrganizationCreated = async (event: Event) => {
      const customEvent = event as CustomEvent<{ organizationId: string; organizationName: string; parentId: string | null }>;
      console.log('[useOrganizationData] 組織作成イベントを受信:', customEvent.detail);
      
      // 少し待ってからデータを再取得（データベースの更新を待つ）
      await new Promise(resolve => setTimeout(resolve, 500));
      
      // 組織データを再取得
      try {
        const orgTree = await getOrgTreeFromDb();
        if (orgTree && organizationId) {
          const foundOrg = findOrganizationById(orgTree, organizationId);
          if (foundOrg) {
            setOrganization(foundOrg);
            console.log('[useOrganizationData] 組織データを更新しました');
          }
        }
      } catch (error) {
        console.error('[useOrganizationData] 組織データの更新に失敗:', error);
      }
    };
    
    if (typeof window !== 'undefined') {
      window.addEventListener('organizationCreated', handleOrganizationCreated);
    }
    
    return () => {
      if (typeof window !== 'undefined') {
        window.removeEventListener('organizationCreated', handleOrganizationCreated);
      }
    };
  }, [organizationId]);

  // meetingNotesが変更されたときにmeetingNotesByOrgを再計算
  useEffect(() => {
    if (!organization || (meetingNotes.length === 0 && meetingNotesByOrg.size === 0)) {
      return; // 初期化前またはデータがない場合はスキップ
    }

    devLog('🔄 [useEffect] meetingNotesが変更されたため、meetingNotesByOrgを再計算します:', {
      meetingNotesCount: meetingNotes.length,
      organizationId: organization.id,
    });

    // 組織ごとにグループ化
    const meetingNotesByOrgMap = new Map<string, { orgName: string; meetingNotes: MeetingNote[] }>();
    
    // 現在の組織とその子組織のIDを収集
    const allOrgIds: string[] = [];
    const collectOrgIds = (org: OrgNodeData) => {
      if (org.id) {
        allOrgIds.push(org.id);
      }
      if (org.children) {
        for (const child of org.children) {
          collectOrgIds(child);
        }
      }
    };
    
    if (organization) {
      collectOrgIds(organization);
    }
    
    // 各組織の議事録をグループ化
    for (const orgId of allOrgIds) {
      const orgMeetingNotes = meetingNotes.filter(n => n.organizationId === orgId);
      if (orgMeetingNotes.length > 0) {
        const findOrgName = (org: OrgNodeData, targetId: string): string | null => {
          if (org.id === targetId) {
            return org.name || org.title || targetId;
          }
          if (org.children) {
            for (const child of org.children) {
              const found = findOrgName(child, targetId);
              if (found) return found;
            }
          }
          return null;
        };
        
        const orgName = organization ? findOrgName(organization, orgId) : null;
        meetingNotesByOrgMap.set(orgId, {
          orgName: orgName || orgId,
          meetingNotes: orgMeetingNotes,
        });
      }
    }
    
    setMeetingNotesByOrg(meetingNotesByOrgMap);
    
    devLog('✅ [useEffect] meetingNotesByOrgを更新しました:', {
      byOrgCount: meetingNotesByOrgMap.size,
      totalMeetingNotes: meetingNotes.length,
    });
  }, [meetingNotes, organization]);
  
  // incidentLogsが変更されたときにincidentLogsByOrgを再計算
  useEffect(() => {
    if (!organization || (incidentLogs.length === 0 && incidentLogsByOrg.size === 0)) {
      return;
    }
    
    devLog('🔄 [useEffect] incidentLogsが変更されたため、incidentLogsByOrgを再計算します:', {
      incidentLogsCount: incidentLogs.length,
      currentByOrgCount: incidentLogsByOrg.size,
    });
    
    const incidentLogsByOrgMap = new Map<string, { orgName: string; incidentLogs: IncidentLog[] }>();
    
    // 現在の組織とその子組織のIDを収集
    const allOrgIds: string[] = [];
    const collectOrgIds = (org: OrgNodeData) => {
      if (org.id) {
        allOrgIds.push(org.id);
      }
      if (org.children) {
        for (const child of org.children) {
          collectOrgIds(child);
        }
      }
    };
    
    if (organization) {
      collectOrgIds(organization);
    }
    
    // 各組織の障害ログをグループ化
    for (const orgId of allOrgIds) {
      const orgIncidentLogs = incidentLogs.filter(l => l.organizationId === orgId);
      if (orgIncidentLogs.length > 0) {
        const findOrgName = (org: OrgNodeData, targetId: string): string | null => {
          if (org.id === targetId) {
            return org.name || org.title || targetId;
          }
          if (org.children) {
            for (const child of org.children) {
              const found = findOrgName(child, targetId);
              if (found) return found;
            }
          }
          return null;
        };
        
        const orgName = organization ? findOrgName(organization, orgId) : null;
        incidentLogsByOrgMap.set(orgId, {
          orgName: orgName || orgId,
          incidentLogs: orgIncidentLogs,
        });
      }
    }
    
    setIncidentLogsByOrg(incidentLogsByOrgMap);
    
    devLog('✅ [useEffect] incidentLogsByOrgを更新しました:', {
      byOrgCount: incidentLogsByOrgMap.size,
      totalIncidentLogs: incidentLogs.length,
    });
  }, [incidentLogs, organization]);

  // startupsが変更されたときにstartupsByOrgを再計算
  useEffect(() => {
    if (!organization || (startups.length === 0 && startupsByOrg.size === 0)) {
      return; // 初期化前またはデータがない場合はスキップ
    }

    devLog('🔄 [useEffect] startupsが変更されたため、startupsByOrgを再計算します:', {
      startupsCount: startups.length,
      organizationId: organization.id,
    });

    // 組織ごとにグループ化
    const startupsByOrgMap = new Map<string, { orgName: string; startups: Startup[] }>();
    
    // 現在の組織とその子組織のIDを収集
    const allOrgIds: string[] = [];
    const collectOrgIds = (org: OrgNodeData) => {
      if (org.id) {
        allOrgIds.push(org.id);
      }
      if (org.children) {
        for (const child of org.children) {
          collectOrgIds(child);
        }
      }
    };
    
    if (organization) {
      collectOrgIds(organization);
    }
    
    // 各組織のスタートアップをグループ化
    for (const orgId of allOrgIds) {
      const orgStartups = startups.filter(s => s.organizationId === orgId);
      if (orgStartups.length > 0) {
        const findOrgName = (org: OrgNodeData, targetId: string): string | null => {
          if (org.id === targetId) {
            return org.name || org.title || targetId;
          }
          if (org.children) {
            for (const child of org.children) {
              const found = findOrgName(child, targetId);
              if (found) return found;
            }
          }
          return null;
        };
        
        const orgName = organization ? findOrgName(organization, orgId) : null;
        startupsByOrgMap.set(orgId, {
          orgName: orgName || orgId,
          startups: orgStartups,
        });
      }
    }
    
    setStartupsByOrg(startupsByOrgMap);
    
    devLog('✅ [useEffect] startupsByOrgを更新しました:', {
      byOrgCount: startupsByOrgMap.size,
      totalStartups: startups.length,
    });
  }, [startups, organization]);

  return {
    organization,
    organizationContent,
    focusInitiatives,
    initiativesByOrg,
    meetingNotes,
    setMeetingNotes,
    meetingNotesByOrg,
    incidentLogs,
    setIncidentLogs,
    incidentLogsByOrg,
    regulations,
    setRegulations,
    regulationsByOrg,
    startups,
    setStartups,
    startupsByOrg,
    loading,
    error,
    reloadInitiatives,
  };
}

