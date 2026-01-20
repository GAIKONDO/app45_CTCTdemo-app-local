/**
 * ナレッジグラフ全体を検索
 * エンティティ、リレーション、トピックを統合して検索
 */

import type { KnowledgeGraphSearchResult, SearchFilters } from './types';
import { searchEntities } from './searchEntities';
import { searchRelations } from './searchRelations';
import { searchTopics } from './searchTopics';
import { searchMeetingNotes } from './searchMeetingNotes';
import { getIncidentAiGraphData, getIncidentAiSummaries } from '@/lib/incidentAiGraph';
import { getAllIncidentLogs, getIncidentLogs } from '@/lib/orgApi';
import { normalizeDateTime } from '@/app/organization/detail/incident/utils/dateTimeUtils';
import { adjustWeightsForQuery, DEFAULT_WEIGHTS } from '../ragSearchScoring';
import { type HybridSearchConfig, DEFAULT_HYBRID_CONFIG } from './hybridSearch';
import { analyzeQuery, getSearchStrategy, logQueryAnalysis, type QueryAnalysis } from './queryRouter';
import { getSearchConfig } from './searchConfig';

/**
 * ナレッジグラフ全体を検索
 * エンティティ、リレーション、トピックを統合して検索
 * 
 * @param queryText 検索クエリテキスト
 * @param limit 各タイプごとの最大結果数（デフォルト: 10）
 * @param filters フィルタリング条件（オプション）
 * @param useCache キャッシュを使用するか（デフォルト: true）
 * @param timeoutMs タイムアウト時間（ミリ秒、デフォルト: 10000）
 * @param hybridConfig ハイブリッド検索の設定（オプション、デフォルト: 設定ファイルから取得）
 * @param useRouter クエリルーターを使用するか（オプション、デフォルト: 設定ファイルから取得）
 * @returns 統合検索結果の配列
 */
export async function searchKnowledgeGraph(
  queryText: string,
  limit: number = 10,
  filters?: SearchFilters,
  useCache: boolean = true,
  timeoutMs: number = 10000,
  hybridConfig?: HybridSearchConfig,
  useRouter?: boolean // 未指定の場合は設定から取得
): Promise<KnowledgeGraphSearchResult[]> {
  // 設定を取得（useRouterが未指定の場合）
  const searchConfig = typeof window !== 'undefined' ? getSearchConfig() : {
    enableBM25: false,
    enableRouter: false,
    useHybridSearchByDefault: false,
  };
  
  // useRouterが未指定の場合は設定から取得
  const finalUseRouter = useRouter !== undefined ? useRouter : searchConfig.enableRouter;
  
  // hybridConfigが未指定で、ハイブリッド検索がデフォルトで有効な場合は使用
  const finalHybridConfig = hybridConfig || (searchConfig.useHybridSearchByDefault && searchConfig.enableBM25
    ? DEFAULT_HYBRID_CONFIG
    : undefined);

  console.log('[searchKnowledgeGraph] 検索開始:', { 
    queryText, 
    limit, 
    filters,
    useRouter: finalUseRouter,
    useHybridSearch: !!finalHybridConfig,
  });
  
  if (!queryText || !queryText.trim()) {
    console.warn('[searchKnowledgeGraph] クエリテキストが空です');
    return [];
  }
  
  // クエリテキストを正規化（前後の空白を削除）
  const normalizedQuery = queryText.trim();

  try {
    // organizationIdが未指定の場合、Rust側で全組織横断検索が実行される
    // そのため、organizationIdが未指定でも検索を続行する

    // クエリに基づいて重みを調整
    const weights = adjustWeightsForQuery(normalizedQuery, DEFAULT_WEIGHTS);

    // 各タイプごとの検索数を計算（limitを4等分：entities, relations, topics, meetingNotes）
    const perTypeLimit = Math.max(1, Math.ceil(limit / 4));

    // クエリルーターを使用する場合、クエリを分析して検索戦略を決定
    let entityHybridConfig: HybridSearchConfig | undefined;
    let relationHybridConfig: HybridSearchConfig | undefined;
    let topicHybridConfig: HybridSearchConfig | undefined;
    let queryAnalysis: QueryAnalysis | undefined;

    if (finalUseRouter) {
      // クエリを分析
      queryAnalysis = analyzeQuery(normalizedQuery);
      logQueryAnalysis(queryAnalysis, normalizedQuery);

      // クエリタイプに応じた検索戦略を取得
      const strategy = getSearchStrategy(queryAnalysis.type);
      entityHybridConfig = strategy.entity;
      relationHybridConfig = strategy.relation;
      topicHybridConfig = strategy.topic;

      console.log('[searchKnowledgeGraph] クエリルーター適用:', {
        queryType: queryAnalysis.type,
        confidence: queryAnalysis.confidence,
        strategy: {
          entity: entityHybridConfig,
          relation: relationHybridConfig,
          topic: topicHybridConfig,
        },
      });
    }

    // ハイブリッド検索の設定（ルーターが使用されていない場合は指定された設定またはデフォルト）
    const defaultConfig = {
      useBM25: searchConfig.enableBM25 && searchConfig.useHybridSearchByDefault,
      useVector: true,
      weights: DEFAULT_HYBRID_CONFIG.weights,
    };
    
    const finalEntityHybridConfig = entityHybridConfig || finalHybridConfig || defaultConfig;
    const finalRelationHybridConfig = relationHybridConfig || finalHybridConfig || defaultConfig;
    const finalTopicHybridConfig = topicHybridConfig || finalHybridConfig || defaultConfig;

    // 並列で各タイプを検索
    console.log('[searchKnowledgeGraph] 並列検索を開始:', { 
      perTypeLimit, 
      filters, 
      useRouter: finalUseRouter,
      entityHybridConfig: finalEntityHybridConfig,
      relationHybridConfig: finalRelationHybridConfig,
      topicHybridConfig: finalTopicHybridConfig,
    });
    
    const [entityResults, relationResults, topicResults, meetingNoteResults] = await Promise.all([
      // エンティティ検索
      searchEntities(normalizedQuery, perTypeLimit, filters, weights, finalEntityHybridConfig).catch(error => {
        console.error('[searchKnowledgeGraph] エンティティ検索エラー:', error);
        return [] as KnowledgeGraphSearchResult[];
      }),
      
      // リレーション検索
      searchRelations(normalizedQuery, perTypeLimit, filters, weights, finalRelationHybridConfig).catch(error => {
        console.error('[searchKnowledgeGraph] リレーション検索エラー:', error);
        return [] as KnowledgeGraphSearchResult[];
      }),
      
      // トピック検索
      searchTopics(normalizedQuery, perTypeLimit, filters, weights, finalTopicHybridConfig).catch(error => {
        console.error('[searchKnowledgeGraph] トピック検索エラー:', error);
        return [] as KnowledgeGraphSearchResult[];
      }),
      
      // 議事録検索
      searchMeetingNotes(normalizedQuery, perTypeLimit, filters, weights).catch(error => {
        console.error('[searchKnowledgeGraph] 議事録検索エラー:', error);
        return [] as KnowledgeGraphSearchResult[];
      })
    ]);

    const incidentAiResults = await (async () => {
      try {
        const incidentGraph = await getIncidentAiGraphData(filters?.organizationId);
        if (incidentGraph.entities.length === 0 && incidentGraph.relations.length === 0) {
          return [] as KnowledgeGraphSearchResult[];
        }
        const normalize = (value: string) => value.toLowerCase();
        const tokens = normalize(normalizedQuery).split(/\s+/).filter(Boolean);
        const scoreMatch = (text: string) => {
          const normalizedText = normalize(text);
          if (normalizedText.includes(normalize(normalizedQuery))) return 0.9;
          const hits = tokens.filter(token => normalizedText.includes(token)).length;
          if (hits > 0) return 0.4 + Math.min(0.3, hits * 0.1);
          return 0;
        };

        const entityResultsLocal: KnowledgeGraphSearchResult[] = incidentGraph.entities
          .map(entity => {
            const aliasText = (entity.aliases || []).join(' ');
            const score = Math.max(
              scoreMatch(entity.name),
              aliasText ? scoreMatch(aliasText) : 0
            );
            if (score <= 0) return null;
            if (filters?.entityType && entity.type !== filters.entityType) return null;
            if (filters?.createdAfter && entity.createdAt && entity.createdAt < filters.createdAfter) return null;
            if (filters?.createdBefore && entity.createdAt && entity.createdAt > filters.createdBefore) return null;
            if (filters?.updatedAfter && entity.updatedAt && entity.updatedAt < filters.updatedAfter) return null;
            if (filters?.updatedBefore && entity.updatedAt && entity.updatedAt > filters.updatedBefore) return null;
            return {
              type: 'entity',
              id: entity.id,
              score,
              similarity: 0,
              entity,
            } as KnowledgeGraphSearchResult;
          })
          .filter((item): item is KnowledgeGraphSearchResult => item !== null);

        const entityMap = new Map(incidentGraph.entities.map(e => [e.id, e]));
        const relationResultsLocal: KnowledgeGraphSearchResult[] = incidentGraph.relations
          .map(relation => {
            if (filters?.relationType && relation.relationType !== filters.relationType) return null;
            if (filters?.createdAfter && relation.createdAt && relation.createdAt < filters.createdAfter) return null;
            if (filters?.createdBefore && relation.createdAt && relation.createdAt > filters.createdBefore) return null;
            if (filters?.updatedAfter && relation.updatedAt && relation.updatedAt < filters.updatedAfter) return null;
            if (filters?.updatedBefore && relation.updatedAt && relation.updatedAt > filters.updatedBefore) return null;
            const sourceName = relation.sourceEntityId ? entityMap.get(relation.sourceEntityId)?.name || '' : '';
            const targetName = relation.targetEntityId ? entityMap.get(relation.targetEntityId)?.name || '' : '';
            const relationText = `${sourceName} ${relation.relationType} ${targetName} ${relation.description || ''}`;
            const score = scoreMatch(relationText);
            if (score <= 0) return null;
            return {
              type: 'relation',
              id: relation.id,
              score,
              similarity: 0,
              relation,
            } as KnowledgeGraphSearchResult;
          })
          .filter((item): item is KnowledgeGraphSearchResult => item !== null);

        return [...entityResultsLocal, ...relationResultsLocal];
      } catch (error) {
        console.warn('[searchKnowledgeGraph] incident-ai検索エラー:', error);
        return [] as KnowledgeGraphSearchResult[];
      }
    })();

    const incidentSummaryResults = await (async () => {
      try {
        const summaries = await getIncidentAiSummaries(filters?.organizationId);
        if (summaries.length === 0) {
          return [] as KnowledgeGraphSearchResult[];
        }
        const incidentLogs = filters?.organizationId
          ? await getIncidentLogs(filters.organizationId)
          : await getAllIncidentLogs();
        const incidentLogMap = new Map(incidentLogs.map(log => [log.id, log]));
        const normalize = (value: string) => value.toLowerCase();
        const tokens = normalize(normalizedQuery).split(/\s+/).filter(Boolean);
        const scoreMatch = (text: string) => {
          const normalizedText = normalize(text);
          if (normalizedText.includes(normalize(normalizedQuery))) return 0.9;
          const hits = tokens.filter(token => normalizedText.includes(token)).length;
          if (hits > 0) return 0.4 + Math.min(0.3, hits * 0.1);
          return 0;
        };

        const parseKeywords = (value: unknown): string[] => {
          if (Array.isArray(value)) return value.map(String);
          if (typeof value === 'string') {
            try {
              const parsed = JSON.parse(value);
              if (Array.isArray(parsed)) return parsed.map(String);
            } catch {
              return value.split(',').map(v => v.trim()).filter(Boolean);
            }
          }
          return [];
        };

        const parseLatestCompletedAt = (content?: string, fallback?: string): string | undefined => {
          if (!content) return fallback;
          let parsed: any = null;
          if (typeof content === 'string') {
            try {
              parsed = JSON.parse(content);
            } catch {
              return fallback;
            }
          } else if (typeof content === 'object') {
            parsed = content;
          }
          if (!parsed || typeof parsed !== 'object') return fallback;

          let latest: Date | null = null;
          Object.values(parsed).forEach((tabData: any) => {
            const items = tabData?.items;
            if (!Array.isArray(items)) return;
            items.forEach((item: any) => {
              const qaInfo = item?.qaInfo;
              if (!qaInfo) return;
              const completedDate = qaInfo.completedDate || qaInfo.lastUpdatedDate;
              if (typeof completedDate !== 'string') return;
              const normalized = normalizeDateTime(completedDate);
              const date = new Date(normalized || completedDate);
              if (Number.isNaN(date.getTime())) return;
              if (!latest || date > latest) {
                latest = date;
              }
            });
          });
          return latest ? latest.toISOString() : fallback;
        };

        return summaries.map(summary => {
          const summaryText = summary.summaryText || summary.summary || '';
          const keywords = parseKeywords(summary.keywordsJson);
          const semanticCategory = summary.semanticCategory || '';
          const importance = summary.importance || '';
          const incidentLog = incidentLogMap.get(summary.incidentLogId);
          const completedAt = parseLatestCompletedAt(incidentLog?.content, incidentLog?.updatedAt as string | undefined);
          const textParts = [
            summaryText,
            keywords.join(' '),
            semanticCategory,
            importance,
            incidentLog?.serviceRequestNumber || '',
            incidentLog?.title || '',
            incidentLog?.responsiblePerson || '',
            completedAt || '',
            summary.sectionType || '',
          ].filter(Boolean);
          const score = scoreMatch(textParts.join(' '));
          if (score <= 0) return null;
          return {
            type: 'incidentSummary',
            id: summary.id,
            score,
            similarity: 0,
            incidentLogId: summary.incidentLogId,
            incidentSummary: {
              id: summary.id,
              incidentLogId: summary.incidentLogId,
              organizationId: summary.organizationId,
              sectionType: summary.sectionType,
              summaryText: summaryText,
              summary: summary.summary,
              keywords,
              semanticCategory: summary.semanticCategory,
              importance: summary.importance,
              serviceRequestNumber: incidentLog?.serviceRequestNumber,
              incidentTitle: incidentLog?.title,
              responsiblePerson: incidentLog?.responsiblePerson,
              completedAt,
              createdAt: summary.createdAt,
              updatedAt: summary.updatedAt,
            },
          } as KnowledgeGraphSearchResult;
        }).filter((item): item is KnowledgeGraphSearchResult => item !== null);
      } catch (error) {
        console.warn('[searchKnowledgeGraph] incident-summary検索エラー:', error);
        return [] as KnowledgeGraphSearchResult[];
      }
    })();
    
    console.log('[searchKnowledgeGraph] 並列検索完了:', {
      entityCount: entityResults.length,
      relationCount: relationResults.length,
      topicCount: topicResults.length,
      meetingNoteCount: meetingNoteResults.length,
    });

    // 結果を統合
    const allResults = [
      ...entityResults,
      ...relationResults,
      ...topicResults,
      ...meetingNoteResults,
      ...incidentAiResults,
      ...incidentSummaryResults,
    ];

    console.log('[searchKnowledgeGraph] 検索結果:', {
      entityCount: entityResults.length,
      relationCount: relationResults.length,
      topicCount: topicResults.length,
      meetingNoteCount: meetingNoteResults.length,
      incidentAiCount: incidentAiResults.length,
      incidentSummaryCount: incidentSummaryResults.length,
      totalCount: allResults.length,
    });

    // スコアでソート
    allResults.sort((a, b) => b.score - a.score);

    // 上位N件を返す
    const finalResults = allResults.slice(0, limit);
    console.log('[searchKnowledgeGraph] 最終結果数:', finalResults.length);
    return finalResults;
  } catch (error) {
    console.error('[searchKnowledgeGraph] 検索エラー:', error);
    return [];
  }
}

