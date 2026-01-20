import { doc, getDoc, setDoc } from '../firestore';
import type { IncidentLog } from './types';
import { retryDbOperation } from './utils';
import * as path from 'path';

/**
 * 障害ログのIDを生成
 */
function generateIncidentLogId(): string {
  const timestamp = Date.now().toString(36);
  const randomPart = Math.random().toString(36).substring(2, 11);
  return `incident_${timestamp}_${randomPart}`;
}

/**
 * ユニークな障害ログIDを生成
 */
export function generateUniqueIncidentLogId(): string {
  return generateIncidentLogId();
}

/**
 * 障害ログのJSONファイルパスを取得するヘルパー関数
 */
async function getIncidentLogJsonPath(logId: string): Promise<string> {
  try {
    const { callTauriCommand } = await import('../localFirebase');
    const appDataPath = await callTauriCommand('get_path', {}) as string;
    const incidentLogsDir = path.join(appDataPath, 'incidentLogs');
    return path.join(incidentLogsDir, `${logId}.json`);
  } catch (error) {
    console.error('アプリデータディレクトリの取得に失敗しました:', error);
    throw error;
  }
}

/**
 * JSONファイルに保存
 */
async function saveIncidentLogToJson(log: IncidentLog): Promise<void> {
  try {
    const { callTauriCommand } = await import('../localFirebase');
    const filePath = await getIncidentLogJsonPath(log.id);
    const jsonString = JSON.stringify(log, null, 2);
    const result = await callTauriCommand('write_file', {
      filePath: filePath,
      data: jsonString,
    });
    
    if (!result.success) {
      throw new Error(result.error || 'JSONファイルの保存に失敗しました');
    }
    
    console.log('✅ [saveIncidentLogToJson] JSONファイルに保存成功:', filePath);
  } catch (error: any) {
    console.error('❌ [saveIncidentLogToJson] JSONファイルの保存に失敗しました:', error);
    throw error;
  }
}

function normalizeDateValue(value: any): string | undefined {
  if (!value) return undefined;
  let date: Date | null = null;
  if (value instanceof Date) {
    date = value;
  } else if (typeof value === 'number') {
    date = new Date(value);
  } else if (typeof value === 'string') {
    date = new Date(value);
  } else if (typeof value === 'object') {
    if (typeof value.toMillis === 'function') {
      date = new Date(value.toMillis());
    } else if (typeof value.seconds === 'number') {
      date = new Date(value.seconds * 1000);
    }
  }
  if (!date || Number.isNaN(date.getTime())) return undefined;
  return date.toISOString();
}

/**
 * すべての障害ログを取得（組織ID指定なし）
 */
export async function getAllIncidentLogs(): Promise<IncidentLog[]> {
  try {
    console.log('📖 [getAllIncidentLogs] 開始');
    
    const { callTauriCommand } = await import('../localFirebase');
    
    try {
      const result = await callTauriCommand('collection_get', {
        collectionName: 'incidentLogs',
      });
      
      console.log('📖 [getAllIncidentLogs] collection_get結果:', result);
      
      const allLogs = Array.isArray(result) ? result : [];
      console.log('📖 [getAllIncidentLogs] 全データ数:', allLogs.length);
      
      const incidentLogs = allLogs.map((item: any) => {
        const data = item.data || item;
        const mappedLog: IncidentLog & { companyId?: string } = {
          id: data.id || item.id,
          organizationId: data.organizationId,
          companyId: data.companyId || undefined,
          title: data.title || '',
          description: data.description || '',
          content: data.content || '',
          serviceRequestNumber: data.serviceRequestNumber || undefined,
          problemSummary: data.problemSummary || undefined,
          responsibleGroup: data.responsibleGroup || undefined,
          responsiblePerson: data.responsiblePerson || undefined,
          responsiblePersonNumber: data.responsiblePersonNumber || undefined,
          status: data.status || undefined,
          category1: data.category1 || undefined,
          category2: data.category2 || undefined,
          category3: data.category3 || undefined,
          createdAt: data.createdAt,
          updatedAt: data.updatedAt,
        };
        return mappedLog;
      });
      
      const sorted = incidentLogs.sort((a, b) => {
        const aTime = a.createdAt ? (typeof a.createdAt === 'string' ? new Date(a.createdAt).getTime() : (a.createdAt.toMillis ? a.createdAt.toMillis() : 0)) : 0;
        const bTime = b.createdAt ? (typeof b.createdAt === 'string' ? new Date(b.createdAt).getTime() : (b.createdAt.toMillis ? b.createdAt.toMillis() : 0)) : 0;
        return bTime - aTime;
      });
      
      console.log('✅ [getAllIncidentLogs] 取得成功:', sorted.length, '件');
      return sorted;
    } catch (collectionError: any) {
      console.error('📖 [getAllIncidentLogs] collection_getエラー:', collectionError);
      return [];
    }
  } catch (error) {
    console.error('❌ [getAllIncidentLogs] エラー:', error);
    return [];
  }
}

/**
 * 障害ログを取得
 */
export async function getIncidentLogs(organizationId: string): Promise<IncidentLog[]> {
  try {
    console.log('📖 [getIncidentLogs] 開始:', { organizationId });
    
    const { callTauriCommand } = await import('../localFirebase');
    
    try {
      console.log('📖 [getIncidentLogs] collection_get呼び出し前:', { collectionName: 'incidentLogs' });
      const result = await callTauriCommand('collection_get', {
        collectionName: 'incidentLogs',
      });
      
      console.log('📖 [getIncidentLogs] collection_get結果:', {
        resultType: typeof result,
        isArray: Array.isArray(result),
        resultLength: Array.isArray(result) ? result.length : 'N/A',
        resultPreview: Array.isArray(result) ? result.slice(0, 3) : result,
      });
      
      const allLogs = Array.isArray(result) ? result : [];
      console.log('📖 [getIncidentLogs] 全データ数:', allLogs.length);
      
      if (allLogs.length > 0) {
        console.log('📖 [getIncidentLogs] サンプルデータ:', {
          firstLog: allLogs[0],
          sampleIds: allLogs.slice(0, 5).map((item: any) => ({
            id: item.id || item.data?.id,
            organizationId: item.data?.organizationId || item.organizationId,
            title: item.data?.title || item.title,
          })),
        });
      }
      
      const filtered = allLogs
        .filter((item: any) => {
          const data = item.data || item;
          const matches = data.organizationId === organizationId;
          if (!matches && allLogs.length > 0) {
            console.log('📖 [getIncidentLogs] フィルタ除外:', {
              itemId: data.id || item.id,
              itemOrganizationId: data.organizationId,
              targetOrganizationId: organizationId,
              match: matches,
            });
          }
          return matches;
        })
        .map((item: any) => {
          const data = item.data || item;
          return {
            id: data.id || item.id,
            organizationId: data.organizationId,
            companyId: data.companyId || undefined,
            title: data.title || '',
            description: data.description || '',
            content: data.content || '',
            serviceRequestNumber: data.serviceRequestNumber || undefined,
            problemSummary: data.problemSummary || undefined,
            responsibleGroup: data.responsibleGroup || undefined,
            responsiblePerson: data.responsiblePerson || undefined,
            responsiblePersonNumber: data.responsiblePersonNumber || undefined,
            status: data.status || undefined,
            category1: data.category1 || undefined,
            category2: data.category2 || undefined,
            category3: data.category3 || undefined,
            createdAt: data.createdAt,
            updatedAt: data.updatedAt,
          } as IncidentLog & { companyId?: string };
        });
      
      console.log('📖 [getIncidentLogs] フィルタ後:', {
        filteredCount: filtered.length,
        filteredIds: filtered.map(l => l.id),
      });
      
      const sorted = filtered.sort((a, b) => {
        const aTime = a.createdAt ? (typeof a.createdAt === 'string' ? new Date(a.createdAt).getTime() : (a.createdAt.toMillis ? a.createdAt.toMillis() : 0)) : 0;
        const bTime = b.createdAt ? (typeof b.createdAt === 'string' ? new Date(b.createdAt).getTime() : (b.createdAt.toMillis ? b.createdAt.toMillis() : 0)) : 0;
        return bTime - aTime;
      });
      
      console.log('📖 [getIncidentLogs] 最終結果:', {
        count: sorted.length,
        logs: sorted.map(l => ({ id: l.id, title: l.title, organizationId: l.organizationId })),
      });
      return sorted;
    } catch (collectionError: any) {
      console.error('📖 [getIncidentLogs] collection_getエラー:', {
        error: collectionError,
        errorMessage: collectionError?.message,
        errorStack: collectionError?.stack,
        collectionName: 'incidentLogs',
      });
      return [];
    }
  } catch (error: any) {
    console.error('❌ [getIncidentLogs] エラー:', {
      error,
      errorMessage: error?.message,
      errorStack: error?.stack,
      organizationId,
    });
    return [];
  }
}

/**
 * 障害ログを保存
 */
export async function saveIncidentLog(log: Partial<IncidentLog>): Promise<string> {
  try {
    const logId = log.id || generateUniqueIncidentLogId();
    console.log('💾 [saveIncidentLog] 開始:', { logId, organizationId: log.organizationId, title: log.title });
    
    if (log.organizationId) {
      try {
        const orgDocRef = doc(null, 'organizations', log.organizationId);
        const orgDoc = await getDoc(orgDocRef);
        if (!orgDoc.exists()) {
          throw new Error(`組織ID "${log.organizationId}" がorganizationsテーブルに存在しません`);
        }
        console.log('✅ [saveIncidentLog] 組織IDの存在確認成功:', log.organizationId);
      } catch (orgCheckError: any) {
        const errorMessage = orgCheckError?.message || String(orgCheckError || '');
        if (errorMessage.includes('存在しません')) {
          throw new Error(`組織ID "${log.organizationId}" がorganizationsテーブルに存在しません。組織一覧ページから正しい組織を選択してください。`);
        }
        console.warn('⚠️ [saveIncidentLog] 組織IDの存在確認でエラー（続行します）:', errorMessage);
      }
    } else {
      throw new Error('organizationIdが指定されていません');
    }
    
    const docRef = doc(null, 'incidentLogs', logId);
    const now = new Date().toISOString();
    const normalizedCreatedAt = normalizeDateValue(log.createdAt);
    const normalizedUpdatedAt = normalizeDateValue(log.updatedAt);
    
    const data: any = {
      id: logId,
      organizationId: log.organizationId!,
      title: log.title || '',
      description: log.description || '',
      content: log.content || '',
      serviceRequestNumber: log.serviceRequestNumber || '',
      problemSummary: log.problemSummary || '',
      responsibleGroup: log.responsibleGroup || '',
      responsiblePerson: log.responsiblePerson || '',
      responsiblePersonNumber: log.responsiblePersonNumber || '',
      status: log.status || '',
      category1: log.category1 || '',
      category2: log.category2 || '',
      category3: log.category3 || '',
      updatedAt: normalizedUpdatedAt || now,
    };
    
    try {
      const existingDoc = await getDoc(docRef);
      if (existingDoc.exists()) {
        const existingData = existingDoc.data() as IncidentLog;
        if (normalizedCreatedAt) {
          data.createdAt = normalizedCreatedAt;
        } else if (existingData?.createdAt) {
          data.createdAt = normalizeDateValue(existingData.createdAt) || now;
        } else {
          data.createdAt = now;
        }
        console.log('💾 [saveIncidentLog] 既存ドキュメントを更新:', logId);
      } else {
        data.createdAt = normalizedCreatedAt || now;
        console.log('💾 [saveIncidentLog] 新規ドキュメントを作成:', logId);
      }
    } catch (getDocError: any) {
      console.warn('⚠️ [saveIncidentLog] 既存ドキュメント確認エラー（新規作成として続行）:', getDocError?.message || getDocError);
      data.createdAt = normalizedCreatedAt || now;
    }
    
    console.log('💾 [saveIncidentLog] setDoc呼び出し前:', { 
      collectionName: 'incidentLogs', 
      docId: logId, 
      data: {
        id: data.id,
        organizationId: data.organizationId,
        title: data.title,
        description: data.description ? data.description.substring(0, 50) + '...' : '',
        content: data.content ? data.content.substring(0, 50) + '...' : '',
        createdAt: data.createdAt,
        updatedAt: data.updatedAt,
      }
    });
    
    try {
      await setDoc(docRef, data);
      console.log('✅ [saveIncidentLog] データベース保存成功:', logId);
    } catch (setDocError: any) {
      console.error('❌ [saveIncidentLog] setDoc呼び出しエラー:', {
        error: setDocError,
        errorMessage: setDocError?.message,
        errorStack: setDocError?.stack,
        collectionName: 'incidentLogs',
        docId: logId,
        dataKeys: Object.keys(data),
      });
      throw new Error(`障害ログの保存に失敗しました: ${setDocError?.message || '不明なエラー'}`);
    }
    
    try {
      const fullLog: IncidentLog = {
        id: data.id,
        organizationId: data.organizationId,
        title: data.title,
        description: data.description,
        content: data.content,
        serviceRequestNumber: data.serviceRequestNumber || undefined,
        problemSummary: data.problemSummary || undefined,
        responsibleGroup: data.responsibleGroup || undefined,
        responsiblePerson: data.responsiblePerson || undefined,
        responsiblePersonNumber: data.responsiblePersonNumber || undefined,
        status: data.status || undefined,
        category1: data.category1 || undefined,
        category2: data.category2 || undefined,
        category3: data.category3 || undefined,
        createdAt: data.createdAt,
        updatedAt: data.updatedAt,
      };
      await saveIncidentLogToJson(fullLog);
    } catch (jsonError) {
      console.warn('⚠️ [saveIncidentLog] JSONファイルの保存に失敗しましたが、データベースには保存済み:', jsonError);
    }

    try {
      const { createIncidentLogTopicEmbeddings } = await import('../incidentLogTopicEmbeddings');
      void createIncidentLogTopicEmbeddings({
        id: data.id,
        organizationId: data.organizationId,
        title: data.title,
        description: data.description,
        content: data.content,
        serviceRequestNumber: data.serviceRequestNumber || undefined,
        problemSummary: data.problemSummary || undefined,
        responsibleGroup: data.responsibleGroup || undefined,
        responsiblePerson: data.responsiblePerson || undefined,
        responsiblePersonNumber: data.responsiblePersonNumber || undefined,
        status: data.status || undefined,
        category1: data.category1 || undefined,
        category2: data.category2 || undefined,
        category3: data.category3 || undefined,
        createdAt: data.createdAt,
        updatedAt: data.updatedAt,
      });
    } catch (embeddingError) {
      console.warn('⚠️ [saveIncidentLog] 障害ログの埋め込み生成に失敗（続行）:', embeddingError);
    }
    
    return logId;
  } catch (error: any) {
    console.error('❌ [saveIncidentLog] 保存失敗:', error);
    throw error;
  }
}

/**
 * 障害ログを取得（ID指定）
 */
export async function getIncidentLogById(logId: string): Promise<IncidentLog | null> {
  try {
    console.log('📖 [getIncidentLogById] 開始:', { logId });
    
    if (!logId || logId.trim() === '') {
      console.warn('📖 [getIncidentLogById] 障害ログIDが空です');
      return null;
    }
    
    const { callTauriCommand } = await import('../localFirebase');
    
    try {
      const result = await callTauriCommand('doc_get', {
        collectionName: 'incidentLogs',
        docId: logId.trim(),
      });
      
      console.log('📖 [getIncidentLogById] doc_get結果:', {
        hasResult: !!result,
        hasData: !!(result && result.data),
        resultKeys: result ? Object.keys(result) : [],
      });
      
      const data = (result && result.data) ? result.data : result;
      
      if (data && (data.id || data.title || data.organizationId)) {
        const log: IncidentLog = {
          id: data.id || logId,
          organizationId: data.organizationId || '',
          companyId: data.companyId || undefined,
          title: data.title || '',
          description: data.description || '',
          content: data.content || '',
          serviceRequestNumber: data.serviceRequestNumber || undefined,
          problemSummary: data.problemSummary || undefined,
          responsibleGroup: data.responsibleGroup || undefined,
          responsiblePerson: data.responsiblePerson || undefined,
          responsiblePersonNumber: data.responsiblePersonNumber || undefined,
          status: data.status || undefined,
          category1: data.category1 || undefined,
          category2: data.category2 || undefined,
          category3: data.category3 || undefined,
          createdAt: data.createdAt,
          updatedAt: data.updatedAt,
        };
        
        console.log('📖 [getIncidentLogById] 変換後:', {
          id: log.id,
          title: log.title,
          description: log.description,
          contentLength: log.content?.length || 0,
          companyId: log.companyId,
        });
        return log;
      }
      
      console.warn('📖 [getIncidentLogById] データが見つかりませんでした。result:', result);
      return null;
    } catch (docError: any) {
      console.error('📖 [getIncidentLogById] doc_getエラー:', docError);
      return null;
    }
  } catch (error: any) {
    console.error('❌ [getIncidentLogById] エラー:', error);
    return null;
  }
}

/**
 * 障害ログを削除
 * 関連するtopics、relationsも削除する
 * バッチ削除を使用して1つのトランザクションで実行（データベースロックを最小化）
 */
export async function deleteIncidentLog(logId: string): Promise<void> {
  console.log('🗑️ [deleteIncidentLog] 開始（バッチ削除）:', logId);
  
  const { callTauriCommand } = await import('../localFirebase');
  
  let topicEmbeddings: any[] = [];
  try {
    const result = await callTauriCommand('query_get', {
      collectionName: 'topics',
      conditions: {
        incidentLogId: logId,
      },
    });
    topicEmbeddings = Array.isArray(result) ? result : (result?.data ? [result.data] : []);
    console.log(`📊 [deleteIncidentLog] 関連するtopics: ${topicEmbeddings.length}件（ChromaDB削除用）`);
  } catch (error: any) {
    console.warn('⚠️ [deleteIncidentLog] topicsの取得エラー（ChromaDB削除用、続行します）:', error);
  }
  
  let incidentLog: IncidentLog | null = null;
  try {
    incidentLog = await getIncidentLogById(logId);
  } catch (error: any) {
    console.warn('⚠️ [deleteIncidentLog] 障害ログ情報の取得エラー（ChromaDB削除用、続行します）:', error);
  }
  
  try {
    console.log('🗑️ [deleteIncidentLog] バッチ削除コマンドを呼び出します:', logId);
    await retryDbOperation(async () => {
      const result = await callTauriCommand('delete_incident_log_with_relations', {
        logId: logId,
      });
      console.log('✅ [deleteIncidentLog] バッチ削除成功:', logId, result);
      return result;
    }, 5, 300);
    
    console.log(`✅ [deleteIncidentLog] 削除成功: ${logId}`);
  } catch (error: any) {
    const errorMessage = error?.message || 
                        error?.error || 
                        error?.errorString || 
                        (typeof error === 'string' ? error : String(error || ''));
    
    console.error('❌ [deleteIncidentLog] バッチ削除失敗:', {
      error,
      errorMessage,
      errorType: typeof error,
      errorKeys: error ? Object.keys(error) : [],
      logId,
    });
    
    if (errorMessage.includes('database is locked') || errorMessage.includes('locked')) {
      console.log('🔄 [deleteIncidentLog] データベースロック検出、1秒待機後に再試行...');
      await new Promise(resolve => setTimeout(resolve, 1000));
      try {
        await retryDbOperation(async () => {
          const result = await callTauriCommand('delete_incident_log_with_relations', {
            logId: logId,
          });
          console.log('✅ [deleteIncidentLog] バッチ削除成功（再試行）:', logId, result);
          return result;
        }, 5, 300);
        console.log('✅ [deleteIncidentLog] 削除成功（再試行後）:', logId);
      } catch (retryError: any) {
        const retryErrorMessage = retryError?.message || 
                                 retryError?.error || 
                                 String(retryError || '');
        console.error('❌ [deleteIncidentLog] 再試行も失敗:', {
          retryError,
          retryErrorMessage,
          logId,
        });
        throw new Error(`障害ログの削除に失敗しました（データベースロック）: ${retryErrorMessage || '不明なエラー'}`);
      }
    } else {
      throw new Error(`障害ログの削除に失敗しました: ${errorMessage || '不明なエラー'}`);
    }
  }
  
  if (incidentLog && topicEmbeddings.length > 0) {
    (async () => {
      try {
        const { callTauriCommand: chromaCallTauriCommand } = await import('../localFirebase');
        
        for (const topicEmbedding of topicEmbeddings) {
          const topicEmbeddingData = topicEmbedding.data || topicEmbedding;
          const topicId = topicEmbeddingData.topicId;
          if (!topicId) continue;
          
          try {
            await chromaCallTauriCommand('chromadb_delete_topic_embedding', {
              topicId: topicId,
              organizationId: incidentLog.organizationId,
            });
            console.log(`✅ [deleteIncidentLog] ChromaDBトピック埋め込み削除: ${topicId}`);
          } catch (error: any) {
            console.warn(`⚠️ [deleteIncidentLog] ChromaDBトピック埋め込み削除エラー（続行します）: ${topicId}`, error);
          }
        }
      } catch (error: any) {
        console.warn('⚠️ [deleteIncidentLog] ChromaDB削除エラー（続行します）:', error);
      }
    })();
  }
}

