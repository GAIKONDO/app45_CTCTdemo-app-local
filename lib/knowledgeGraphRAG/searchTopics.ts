/**
 * トピック検索
 */

import type { KnowledgeGraphSearchResult, SearchFilters, TopicSummary } from './types';
import { findSimilarTopicsChroma } from '../topicEmbeddingsChroma';
import { getTopicsByIds, getTopicFilesByTopicIds } from '../topicApi';
import { normalizeSimilarity, calculateTopicScore, adjustWeightsForQuery, DEFAULT_WEIGHTS, type ScoringWeights } from '../ragSearchScoring';
import { searchTopicsBM25 } from './bm25Search';
import { combineSearchResults, type HybridSearchConfig, DEFAULT_HYBRID_CONFIG } from './hybridSearch';

/**
 * トピックを検索（ハイブリッド検索対応）
 */
export async function searchTopics(
  queryText: string,
  limit: number,
  filters?: SearchFilters,
  weights: ScoringWeights = DEFAULT_WEIGHTS,
  hybridConfig?: HybridSearchConfig
): Promise<KnowledgeGraphSearchResult[]> {
  const config = hybridConfig || DEFAULT_HYBRID_CONFIG;
  
  // organizationIdが未指定の場合、Rust側で全組織横断検索が実行される
  try {
    console.log('[searchTopics] 検索開始:', { queryText, limit, filters, weights, hybridConfig: config });
    
    // 並列でベクトル検索とBM25検索を実行
    const [vectorResultsInitial, bm25ResultsInitial] = await Promise.all([
      config.useVector
        ? findSimilarTopicsChroma(
            queryText,
            limit * 2,
            filters?.organizationId,
            filters?.topicSemanticCategory
          ).catch(error => {
            console.warn('[searchTopics] ベクトル検索エラー:', error);
            return [];
          })
        : Promise.resolve([]),
      config.useBM25
        ? searchTopicsBM25(
            queryText,
            limit * 2,
            filters
          ).catch(error => {
            console.warn('[searchTopics] BM25検索エラー:', error);
            return [];
          })
        : Promise.resolve([]),
    ]);

    let vectorResults = vectorResultsInitial;
    let bm25Results = bm25ResultsInitial;
    let useBM25Fallback = false;

    if (!config.useBM25 && config.useVector && vectorResults.length === 0) {
      bm25Results = await searchTopicsBM25(
        queryText,
        limit * 2,
        filters
      ).catch(error => {
        console.warn('[searchTopics] BM25フォールバック検索エラー:', error);
        return [];
      });

      if (bm25Results.length > 0) {
        useBM25Fallback = true;
        console.warn('[searchTopics] ベクトル検索が0件のためBM25にフォールバックしました');
      }
    }

    console.log('[searchTopics] 検索結果:', {
      vectorCount: vectorResults.length,
      bm25Count: bm25Results.length,
    });

    const effectiveConfig = useBM25Fallback
      ? { ...config, useBM25: true, useVector: false }
      : config;

    if (vectorResults.length > 0) {
      console.log('[searchTopics] ベクトル検索結果のサンプル:', vectorResults.slice(0, 2).map(r => ({
        topicId: r.topicId,
        meetingNoteId: r.meetingNoteId,
        regulationId: r.regulationId,
        title: r.title,
        similarity: r.similarity,
      })));
    }

    if (bm25Results.length > 0) {
      console.log('[searchTopics] BM25検索結果のサンプル:', bm25Results.slice(0, 2).map(r => ({
        topicId: r.topicId,
        bm25Score: r.bm25Score,
        matchedTerms: r.matchedTerms,
      })));
    }

    // BM25検索結果が少ない場合の警告
    if (config.useBM25 && bm25Results.length === 0 && vectorResults.length > 0) {
      console.warn('[searchTopics] BM25検索結果が0件です。ベクトル検索結果のみを使用します。');
    }

    // 検索結果を統合
    let combinedResults: Array<{ 
      id: string; 
      score: number; 
      similarity: number; 
      bm25Score: number;
      meetingNoteId?: string;
      regulationId?: string;
      incidentLogId?: string;
      title?: string;
      contentSummary?: string;
      organizationId?: string;
    }> = [];
    
    if (effectiveConfig.useVector && effectiveConfig.useBM25) {
      // ハイブリッド検索: ベクトル検索とBM25検索を統合
      const vectorResultsForHybrid = vectorResults.map(r => ({
        id: r.topicId,
        similarity: r.similarity,
      }));
      const bm25ResultsForHybrid = bm25Results.map(r => ({
        id: r.topicId,
        bm25Score: r.bm25Score,
      }));
      
      // BM25検索結果が少ない場合は、ベクトル検索の重みを上げる
      const adjustedWeights = bm25Results.length < vectorResults.length / 2
        ? { bm25: effectiveConfig.weights.bm25 * 0.5, vector: effectiveConfig.weights.vector + effectiveConfig.weights.bm25 * 0.5 }
        : effectiveConfig.weights;
      
      console.log('[searchTopics] ハイブリッド検索の重み調整:', {
        original: effectiveConfig.weights,
        adjusted: adjustedWeights,
        bm25Count: bm25Results.length,
        vectorCount: vectorResults.length,
      });
      
      const combined = combineSearchResults(
        vectorResultsForHybrid,
        bm25ResultsForHybrid,
        adjustedWeights
      );

      // ベクトル検索結果から追加情報を取得
      const vectorMap = new Map(vectorResults.map(r => [r.topicId, r]));
      combinedResults = combined.map(r => {
        const vectorInfo = vectorMap.get(r.id);
        return {
          ...r,
          meetingNoteId: vectorInfo?.meetingNoteId,
          regulationId: vectorInfo?.regulationId,
          incidentLogId: vectorInfo?.incidentLogId,
          title: vectorInfo?.title,
          contentSummary: vectorInfo?.contentSummary,
          organizationId: vectorInfo?.organizationId,
        };
      });
    } else if (effectiveConfig.useVector) {
      // ベクトル検索のみ
      combinedResults = vectorResults.map(r => ({
        id: r.topicId,
        score: r.similarity,
        similarity: r.similarity,
        bm25Score: 0,
        meetingNoteId: r.meetingNoteId,
        regulationId: r.regulationId,
        incidentLogId: r.incidentLogId,
        title: r.title,
        contentSummary: r.contentSummary,
        organizationId: r.organizationId,
      }));
    } else if (effectiveConfig.useBM25) {
      // BM25検索のみ（ベクトル検索結果から情報を取得）
      // BM25検索結果が0件の場合は、ベクトル検索結果をフォールバックとして使用
      if (bm25Results.length === 0 && vectorResults.length > 0) {
        console.log('[searchTopics] BM25検索結果が0件のため、ベクトル検索結果をフォールバックとして使用');
        combinedResults = vectorResults.map(r => ({
          id: r.topicId,
          score: r.similarity,
          similarity: r.similarity,
          bm25Score: 0,
          meetingNoteId: r.meetingNoteId,
          regulationId: r.regulationId,
          incidentLogId: r.incidentLogId,
          title: r.title,
          contentSummary: r.contentSummary,
          organizationId: r.organizationId,
        }));
      } else {
        const vectorMap = new Map(vectorResults.map(r => [r.topicId, r]));
        combinedResults = bm25Results.map(r => {
          const vectorInfo = vectorMap.get(r.topicId);
          return {
            id: r.topicId,
            score: r.bm25Score,
            similarity: 0,
            bm25Score: r.bm25Score,
            meetingNoteId: vectorInfo?.meetingNoteId,
            regulationId: vectorInfo?.regulationId,
            incidentLogId: vectorInfo?.incidentLogId,
            title: vectorInfo?.title,
            contentSummary: vectorInfo?.contentSummary,
            organizationId: vectorInfo?.organizationId,
          };
        });
      }
    }

    if (combinedResults.length === 0) {
      console.log('[searchTopics] 検索結果が空のため、空の配列を返します');
      return [];
    }

    // トピックIDとmeetingNoteId/regulationIdのペアを抽出
    // r.idが {meetingNoteId}-topic-{topicId} 形式の場合、パースする
    const topicIdsWithParentIds = combinedResults.map(r => {
      let topicId = r.id;
      let meetingNoteId = r.meetingNoteId;
      let regulationId = r.regulationId;
      let incidentLogId = r.incidentLogId;
      
      // topicIdが {parentId}-topic-{actualTopicId} 形式の場合、パースする
      const topicIdMatch = r.id.match(/^(.+?)-topic-(.+)$/);
      if (topicIdMatch) {
        const parentId = topicIdMatch[1];
        topicId = topicIdMatch[2];
        
        // parentIdがmeetingNoteIdかregulationIdかを判定
        if (!meetingNoteId && !regulationId && !incidentLogId) {
          // Graphvizの場合は meetingNoteId
          if (parentId.startsWith('graphviz_')) {
            meetingNoteId = parentId;
          } else if (parentId.startsWith('meeting_')) {
            meetingNoteId = parentId;
          } else if (parentId.startsWith('incident_')) {
            incidentLogId = parentId;
          } else {
            // それ以外は regulationId として扱う
            regulationId = parentId;
          }
        }
      }
      
      return {
        topicId,
        meetingNoteId,
        regulationId,
        incidentLogId,
      };
    });

    // バッチでトピックの詳細情報を取得（N+1問題を回避）
    const topics = await getTopicsByIds(topicIdsWithParentIds);

    // トピックIDとparentIdの複合キーでマップを作成
    const topicMap = new Map(topics.map(t => {
      const parentId = t.meetingNoteId || t.regulationId || t.incidentLogId || '';
      return [`${t.topicId}-${parentId}`, t];
    }));

    // トピックファイル情報を一括取得
    // topicFilesテーブルのtopicIdは{meetingNoteId}-topic-{topicId}または{regulationId}-topic-{topicId}形式
    const topicIdsForFiles = topicIdsWithParentIds.map(({ topicId, meetingNoteId, regulationId, incidentLogId }) => {
      const parentId = meetingNoteId || regulationId || incidentLogId || '';
      return `${parentId}-topic-${topicId}`;
    });
    const topicFiles = await getTopicFilesByTopicIds(topicIdsForFiles);
    
      // トピックIDをキーにしたファイルマップを作成
      // キーは {parentId}-topic-{topicId} 形式
      const filesMap = new Map<string, Array<{
        id: string;
        filePath: string;
        fileName: string;
        mimeType?: string;
        description?: string;
        detailedDescription?: string;
        fileSize?: number;
      }>>();
      for (const file of topicFiles) {
        // file.topicIdは既に {parentId}-topic-{topicId} 形式
        if (!filesMap.has(file.topicId)) {
          filesMap.set(file.topicId, []);
        }
        filesMap.get(file.topicId)!.push({
          id: file.id,
          filePath: file.filePath,
          fileName: file.fileName,
          mimeType: file.mimeType,
          description: file.description,
          detailedDescription: file.detailedDescription,
          fileSize: file.fileSize,
        });
      }
    
    console.log(`[searchTopics] 取得したファイル数: ${topicFiles.length}件 (トピック数: ${topicIdsForFiles.length})`);
    console.log(`[searchTopics] filesMapの内容:`, {
      filesMapSize: filesMap.size,
      filesMapKeys: Array.from(filesMap.keys()),
      filesMapEntries: Array.from(filesMap.entries()).map(([key, files]) => ({
        key,
        fileCount: files.length,
        fileNames: files.map(f => f.fileName),
      })),
    });

    // 結果を構築
    const results: KnowledgeGraphSearchResult[] = [];

    for (const { id: topicId, similarity, bm25Score, meetingNoteId: chromaMeetingNoteId, regulationId: chromaRegulationId, incidentLogId: chromaIncidentLogId, title, contentSummary, organizationId: chromaOrgId } of combinedResults) {
      // topicIdからmeetingNoteId/regulationId/incidentLogIdを抽出
      // ChromaDBのID形式: {parentId}-topic-{topicId}
      let extractedMeetingNoteId = chromaMeetingNoteId;
      let extractedRegulationId = chromaRegulationId;
      let extractedIncidentLogId = chromaIncidentLogId;
      let actualTopicId = topicId;
      
      // topicIdが {parentId}-topic-{actualTopicId} 形式の場合、パースする
      const topicIdMatch = topicId.match(/^(.+?)-topic-(.+)$/);
      if (topicIdMatch) {
        const parentId = topicIdMatch[1];
        actualTopicId = topicIdMatch[2];
        
        // parentIdがmeetingNoteId/regulationId/incidentLogIdかを判定
        if (!extractedMeetingNoteId && !extractedRegulationId && !extractedIncidentLogId) {
          // Graphvizの場合は meetingNoteId
          if (parentId.startsWith('graphviz_')) {
            extractedMeetingNoteId = parentId;
          } else if (parentId.startsWith('meeting_')) {
            extractedMeetingNoteId = parentId;
          } else if (parentId.startsWith('incident_')) {
            extractedIncidentLogId = parentId;
          } else {
            // それ以外は regulationId として扱う
            extractedRegulationId = parentId;
          }
        }
      }
      
      const parentId = extractedMeetingNoteId || extractedRegulationId || extractedIncidentLogId || '';
      let topic = topicMap.get(`${actualTopicId}-${parentId}`);
      
      // トピックが見つからない場合、ChromaDBから取得した情報を直接使用
      if (!topic) {
        const parentType = extractedMeetingNoteId ? '会議メモ' : extractedIncidentLogId ? '障害ログ' : '制度';
        const parentIdStr = extractedMeetingNoteId || extractedIncidentLogId || extractedRegulationId || '不明';
        console.warn(`[searchTopics] トピックID ${actualTopicId} (${parentType}ID: ${parentIdStr}) の詳細情報が見つかりませんでした。ChromaDBの情報を使用します。`);
        
        // titleが空の場合、データベースから再取得を試みる
        let finalTitle = title;
        if (!finalTitle || finalTitle.trim() === '') {
          try {
            const { getTopicById } = await import('../topicApi');
            const retryTopic = await getTopicById(actualTopicId, extractedMeetingNoteId, extractedRegulationId, extractedIncidentLogId);
            if (retryTopic && retryTopic.title && retryTopic.title.trim() !== '') {
              finalTitle = retryTopic.title;
              console.log(`[searchTopics] データベースから再取得したタイトル: ${finalTitle}`);
            }
          } catch (retryError) {
            console.warn(`[searchTopics] タイトル再取得エラー:`, retryError);
          }
        }
        
        // それでもタイトルが空の場合、contentSummaryから推測するか、topicIdを使用
        if (!finalTitle || finalTitle.trim() === '') {
          if (contentSummary && contentSummary.trim() !== '') {
            // contentSummaryの最初の50文字をタイトルとして使用
            finalTitle = contentSummary.substring(0, 50).trim();
            if (contentSummary.length > 50) {
              finalTitle += '...';
            }
            console.log(`[searchTopics] contentSummaryからタイトルを生成: ${finalTitle}`);
          } else {
            // 最後の手段としてtopicIdを使用
            finalTitle = `トピック ${actualTopicId}`;
            console.log(`[searchTopics] topicIdをタイトルとして使用: ${finalTitle}`);
          }
        }
        
        // ChromaDBから取得した情報から最小限のTopicSearchInfoを作成
        topic = {
          topicId: actualTopicId,
          meetingNoteId: extractedMeetingNoteId,
          regulationId: extractedRegulationId,
          incidentLogId: extractedIncidentLogId,
          title: finalTitle,
          content: contentSummary || '',
          summary: contentSummary,
          semanticCategory: undefined,
          importance: undefined,
          organizationId: chromaOrgId || '', // ChromaDBのメタデータから取得
          keywords: [],
          createdAt: undefined,
          updatedAt: undefined,
          searchCount: 0,
        };
      } else if (!topic.organizationId && chromaOrgId) {
        // トピックが見つかったがorganizationIdが空の場合、ChromaDBから取得した値を設定
        topic.organizationId = chromaOrgId;
      }
      
      // トピックが見つかったがタイトルが空の場合、ChromaDBから取得したタイトルを使用
      if (topic && (!topic.title || topic.title.trim() === '') && title && title.trim() !== '') {
        topic.title = title;
        console.log(`[searchTopics] ChromaDBからタイトルを補完: ${title}`);
      }

      // フィルタリング
      if (filters?.topicSemanticCategory && topic.semanticCategory !== filters.topicSemanticCategory) {
        continue;
      }
      
      // 日付フィルタリング（Firestoreタイムスタンプ形式も処理）
      let createdAtForFilter: string | undefined = topic.createdAt;
      let updatedAtForFilter: string | undefined = topic.updatedAt;
      
      if (createdAtForFilter && typeof createdAtForFilter === 'object' && createdAtForFilter !== null && 'seconds' in createdAtForFilter) {
        const timestamp = createdAtForFilter as { seconds: number; nanoseconds?: number };
        createdAtForFilter = new Date(timestamp.seconds * 1000).toISOString();
      }
      if (updatedAtForFilter && typeof updatedAtForFilter === 'object' && updatedAtForFilter !== null && 'seconds' in updatedAtForFilter) {
        const timestamp = updatedAtForFilter as { seconds: number; nanoseconds?: number };
        updatedAtForFilter = new Date(timestamp.seconds * 1000).toISOString();
      }
      
      if (filters?.createdAfter && createdAtForFilter && createdAtForFilter < filters.createdAfter) {
        continue;
      }
      if (filters?.createdBefore && createdAtForFilter && createdAtForFilter > filters.createdBefore) {
        continue;
      }
      if (filters?.updatedAfter && updatedAtForFilter && updatedAtForFilter < filters.updatedAfter) {
        continue;
      }
      if (filters?.updatedBefore && updatedAtForFilter && updatedAtForFilter > filters.updatedBefore) {
        continue;
      }

      // 類似度を正規化（ベクトル検索の結果がある場合）
      const normalizedSimilarity = similarity > 0 ? normalizeSimilarity(similarity) : 0;
      
      console.log('[searchTopics] 類似度処理:', {
        topicId: actualTopicId,
        meetingNoteId: extractedMeetingNoteId,
        regulationId: extractedRegulationId,
        rawSimilarity: similarity,
        normalizedSimilarity,
        bm25Score,
        similarityType: typeof similarity,
      });

      // スコア計算（updatedAtがFirestoreタイムスタンプ形式の場合も処理）
      let updatedAtForScore: string | undefined = updatedAtForFilter || topic.updatedAt;
      if (updatedAtForScore && typeof updatedAtForScore === 'object' && updatedAtForScore !== null && 'seconds' in updatedAtForScore) {
        // FirestoreタイムスタンプをISO文字列に変換
        const timestamp = updatedAtForScore as { seconds: number; nanoseconds?: number };
        const milliseconds = timestamp.seconds * 1000;
        updatedAtForScore = new Date(milliseconds).toISOString();
      }
      
      let baseScore = calculateTopicScore(
        normalizedSimilarity,
        {
          importance: topic.importance,
          updatedAt: updatedAtForScore,
          keywords: topic.keywords,
          semanticCategory: topic.semanticCategory,
          title: topic.title,
        },
        weights,
        filters,
        topic.searchCount || 0,
        queryText
      );

      // BM25スコアがある場合は、ハイブリッドスコアを計算
      if (bm25Score > 0 && config.useBM25 && config.useVector) {
        // BM25スコアを0-1の範囲に正規化（簡易版）
        const normalizedBM25 = Math.min(1, bm25Score / 10);
        // ハイブリッドスコア: ベクトルスコアとBM25スコアの重み付き平均
        baseScore = baseScore * config.weights.vector + normalizedBM25 * config.weights.bm25;
      } else if (bm25Score > 0 && config.useBM25 && !config.useVector) {
        // BM25のみの場合
        const normalizedBM25 = Math.min(1, bm25Score / 10);
        baseScore = normalizedBM25;
      }

      const score = baseScore;

      console.log('[searchTopics] スコア計算結果:', {
        topicId: actualTopicId,
        meetingNoteId: extractedMeetingNoteId,
        regulationId: extractedRegulationId,
        incidentLogId: extractedIncidentLogId,
        normalizedSimilarity,
        score,
        scoreType: typeof score,
        isNaN: isNaN(score),
        isFinite: isFinite(score),
      });

      // このトピックに紐づくファイル情報を取得
      // topicIdForFilesは {parentId}-topic-{actualTopicId} 形式
      const topicIdForFiles = parentId ? `${parentId}-topic-${actualTopicId}` : `-topic-${actualTopicId}`;
      const files = filesMap.get(topicIdForFiles) || [];
      
      const parentType = extractedMeetingNoteId ? 'meetingNoteId' : extractedIncidentLogId ? 'incidentLogId' : 'regulationId';
      const parentIdStr = extractedMeetingNoteId || extractedIncidentLogId || extractedRegulationId || '不明';
      console.log(`[searchTopics] トピック ${actualTopicId} (${parentType}: ${parentIdStr}) のファイル情報:`, {
        topicIdForFiles,
        filesCount: files.length,
        filesMapHasKey: filesMap.has(topicIdForFiles),
        files: files.map(f => ({ fileName: f.fileName, filePath: f.filePath })),
      });

      results.push({
        type: 'topic',
        id: actualTopicId, // トピックのIDとしてactualTopicIdを使用
        score: typeof score === 'number' && !isNaN(score) ? score : 0,
        similarity: normalizedSimilarity,
        topicId: actualTopicId,
        meetingNoteId: extractedMeetingNoteId,
        incidentLogId: extractedIncidentLogId,
        topic: {
          topicId: topic.topicId,
          title: topic.title || title || '',
          contentSummary: topic.summary || contentSummary || topic.content?.substring(0, 200) || '',
          semanticCategory: topic.semanticCategory,
          keywords: topic.keywords,
          meetingNoteId: topic.meetingNoteId || extractedMeetingNoteId,
          regulationId: topic.regulationId || extractedRegulationId,
          incidentLogId: topic.incidentLogId || extractedIncidentLogId,
          organizationId: topic.organizationId,
          files: files.length > 0 ? files.map(f => ({
            id: f.id,
            filePath: f.filePath,
            fileName: f.fileName,
            mimeType: f.mimeType,
            description: f.description,
            detailedDescription: f.detailedDescription,
            fileSize: f.fileSize,
          })) : undefined,
        },
      });
    }

    // スコアでソート
    results.sort((a, b) => b.score - a.score);

    console.log(`[searchTopics] トピック検索結果 (${results.length}件):`, results);
    return results.slice(0, limit);
  } catch (error) {
    console.error('[searchTopics] トピック検索エラー:', error);
    return [];
  }
}

