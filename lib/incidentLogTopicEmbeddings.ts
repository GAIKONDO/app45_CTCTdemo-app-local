import type { IncidentLog } from './orgApi';
import { callTauriCommand } from './localFirebase';
import { saveTopicEmbedding } from './topicEmbeddings';
import {
  extractEntities,
  extractRelations,
  generateSummaryKeywordSemanticMetadata,
} from './topicMetadataGeneration';

type IncidentLogContentItem = {
  id?: string;
  title?: string;
  content?: string;
  qaInfo?: {
    type?: string;
    createdDate?: string;
    summary?: string;
    keywords?: string[] | string;
    qaContent?: string;
  };
};

type IncidentLogContentTab = {
  items?: IncidentLogContentItem[];
};

type SummaryEntity = {
  name: string;
  type: string;
  aliases?: string[];
  metadata?: Record<string, any>;
};

type SummaryRelation = {
  from: string;
  to: string;
  type: string;
  metadata?: Record<string, any>;
};

export type IncidentLogSummaryMetadata = {
  summary?: string;
  keywords?: string[];
  semanticCategory?: string;
  importance?: string;
  entities?: SummaryEntity[];
  relations?: SummaryRelation[];
};

export type IncidentAISummarySectionType =
  | 'incident-summary'
  | 'response-summary'
  | 'recovery-procedure';

const normalizeText = (content: string): string => content.toLowerCase().trim().replace(/\s+/g, ' ');

const hashContent = (content: string): string => {
  const normalized = normalizeText(content);
  const prefix = normalized.substring(0, 120);
  const suffix = normalized.substring(Math.max(0, normalized.length - 120));
  return `${normalized.length}-${prefix}-${suffix}`;
};

const getCacheKey = (prefix: string, type: string, raw: string): string => `${prefix}:${type}:${hashContent(raw)}`;

const getCachedJson = <T>(key: string): T | null => {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
};

const setCachedJson = (key: string, value: unknown): void => {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ストレージ制限は無視
  }
};

const normalizeKeywords = (keywords?: string[] | string): string[] | undefined => {
  if (!keywords) return undefined;
  if (Array.isArray(keywords)) return keywords.filter(k => k.trim().length > 0);
  return keywords
    .split(',')
    .map(k => k.trim())
    .filter(k => k.length > 0);
};

const parseJsonField = <T>(value: unknown, fallback: T): T => {
  if (Array.isArray(value) || typeof value === 'object') {
    return value as T;
  }
  if (typeof value === 'string') {
    try {
      return JSON.parse(value) as T;
    } catch {
      return fallback;
    }
  }
  return fallback;
};

export async function saveIncidentAiMetadata(params: {
  incidentLogId: string;
  organizationId: string;
  sectionType: IncidentAISummarySectionType;
  summaryText: string;
  metadata?: IncidentLogSummaryMetadata | null;
}): Promise<void> {
  if (!params.incidentLogId || !params.organizationId) return;
  if (typeof window === 'undefined') return;

  const summaryId = `${params.incidentLogId}_${params.sectionType}`;
  const metadata = params.metadata || {};
  const now = new Date().toISOString();
  const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
  const isDbLocked = (error: any) =>
    typeof error?.message === 'string' && error.message.includes('database is locked');
  const runWithRetry = async <T>(fn: () => Promise<T>, label: string): Promise<T | null> => {
    let lastError: any = null;
    for (let attempt = 1; attempt <= 3; attempt += 1) {
      try {
        return await fn();
      } catch (error: any) {
        lastError = error;
        if (!isDbLocked(error) || attempt === 3) {
          console.warn(`[saveIncidentAiMetadata] ${label}エラー:`, error);
          break;
        }
        await delay(120 * attempt);
      }
    }
    return null;
  };

  await runWithRetry(() => callTauriCommand('doc_set', {
    collectionName: 'incident_ai_summaries',
    docId: summaryId,
    data: {
      id: summaryId,
      incidentLogId: params.incidentLogId,
      organizationId: params.organizationId,
      sectionType: params.sectionType,
      summaryText: params.summaryText,
      summary: metadata.summary || '',
      keywordsJson: metadata.keywords || [],
      semanticCategory: metadata.semanticCategory || '',
      importance: metadata.importance || '',
      createdAt: now,
      updatedAt: now,
    },
  }), 'サマリ保存');

  const deleteExisting = async (collectionName: string) => {
    try {
      const existingRows = await callTauriCommand('query_get', {
        collectionName,
        conditions: {
          incidentLogId: params.incidentLogId,
          sectionType: params.sectionType,
        },
      });
      if (Array.isArray(existingRows)) {
        for (const row of existingRows) {
          const id = row?.id || row?.data?.id;
          if (!id) continue;
          await runWithRetry(
            () => callTauriCommand('doc_delete', { collectionName, docId: id }),
            `既存データ削除(${collectionName})`
          );
        }
      }
    } catch (error) {
      console.warn('[saveIncidentAiMetadata] 既存データ削除エラー:', { collectionName, error });
    }
  };

  await deleteExisting('incident_ai_entities');
  await deleteExisting('incident_ai_relations');

  if (metadata.entities && metadata.entities.length > 0) {
    for (const [index, entity] of metadata.entities.entries()) {
      const id = `incident_ai_entity_${Date.now()}_${index}_${Math.random().toString(36).substr(2, 9)}`;
      await runWithRetry(() => callTauriCommand('doc_set', {
        collectionName: 'incident_ai_entities',
        docId: id,
        data: {
          id,
          incidentLogId: params.incidentLogId,
          organizationId: params.organizationId,
          sectionType: params.sectionType,
          name: entity.name,
          type: entity.type || '',
          aliasesJson: entity.aliases || [],
          metadataJson: entity.metadata || {},
          createdAt: now,
          updatedAt: now,
        },
      }), 'エンティティ保存');
    }
  }

  if (metadata.relations && metadata.relations.length > 0) {
    for (const [index, relation] of metadata.relations.entries()) {
      const id = `incident_ai_relation_${Date.now()}_${index}_${Math.random().toString(36).substr(2, 9)}`;
      await runWithRetry(() => callTauriCommand('doc_set', {
        collectionName: 'incident_ai_relations',
        docId: id,
        data: {
          id,
          incidentLogId: params.incidentLogId,
          organizationId: params.organizationId,
          sectionType: params.sectionType,
          sourceName: relation.from,
          targetName: relation.to,
          relationType: relation.type || '',
          description: relation.metadata?.description || '',
          confidence: relation.metadata?.confidence ?? null,
          metadataJson: relation.metadata || {},
          createdAt: now,
          updatedAt: now,
        },
      }), 'リレーション保存');
    }
  }
}

export async function loadIncidentAiMetadata(params: {
  incidentLogId: string;
  organizationId: string;
  sectionType: IncidentAISummarySectionType;
}): Promise<IncidentLogSummaryMetadata | null> {
  if (!params.incidentLogId || !params.organizationId) return null;
  if (typeof window === 'undefined') return null;

  try {
    const [summaryRows, entityRows, relationRows] = await Promise.all([
      callTauriCommand('query_get', {
        collectionName: 'incident_ai_summaries',
        conditions: {
          incidentLogId: params.incidentLogId,
          sectionType: params.sectionType,
        },
      }),
      callTauriCommand('query_get', {
        collectionName: 'incident_ai_entities',
        conditions: {
          incidentLogId: params.incidentLogId,
          sectionType: params.sectionType,
        },
      }),
      callTauriCommand('query_get', {
        collectionName: 'incident_ai_relations',
        conditions: {
          incidentLogId: params.incidentLogId,
          sectionType: params.sectionType,
        },
      }),
    ]);

    const summaryRow = Array.isArray(summaryRows) ? (summaryRows[0]?.data || summaryRows[0]) : null;
    if (!summaryRow) return null;

    const summary = summaryRow.summary || undefined;
    const keywords = parseJsonField<string[]>(summaryRow.keywordsJson, []);
    const semanticCategory = summaryRow.semanticCategory || undefined;
    const importance = summaryRow.importance || undefined;
    const entities = Array.isArray(entityRows)
      ? entityRows.map((row: any) => {
          const data = row?.data || row;
          return {
            name: data.name,
            type: data.type,
            aliases: parseJsonField<string[]>(data.aliasesJson, []),
            metadata: parseJsonField<Record<string, any>>(data.metadataJson, {}),
          } as SummaryEntity;
        })
      : [];
    const relations = Array.isArray(relationRows)
      ? relationRows.map((row: any) => {
          const data = row?.data || row;
          return {
            from: data.sourceName,
            to: data.targetName,
            type: data.relationType,
            metadata: {
              description: data.description || undefined,
              confidence: data.confidence ?? undefined,
              ...(parseJsonField<Record<string, any>>(data.metadataJson, {})),
            },
          } as SummaryRelation;
        })
      : [];

    return {
      summary,
      keywords: keywords.length > 0 ? keywords : undefined,
      semanticCategory,
      importance,
      entities: entities.length > 0 ? entities : undefined,
      relations: relations.length > 0 ? relations : undefined,
    };
  } catch (error) {
    console.warn('[loadIncidentAiMetadata] 読み込みエラー:', error);
    return null;
  }
}

export async function createIncidentLogTopicEmbeddings(incidentLog: IncidentLog): Promise<void> {
  if (typeof window === 'undefined') return;
  if (!incidentLog.organizationId) return;
  if (!incidentLog.content) return;

  let parsed: Record<string, IncidentLogContentTab> | null = null;
  if (typeof incidentLog.content === 'string') {
    try {
      parsed = JSON.parse(incidentLog.content);
    } catch (error) {
      console.warn('[createIncidentLogTopicEmbeddings] contentのJSON解析に失敗:', error);
      return;
    }
  } else if (typeof incidentLog.content === 'object') {
    parsed = incidentLog.content as Record<string, IncidentLogContentTab>;
  }

  if (!parsed) return;

  const topics: Array<{
    topicId: string;
    title: string;
    content: string;
    metadata?: { keywords?: string[]; summary?: string };
    topicDate?: string | null;
  }> = [];

  Object.values(parsed).forEach((tab) => {
    const items = tab.items;
    if (!Array.isArray(items)) return;

    items.forEach((item, index) => {
      const qaInfo = item.qaInfo;
      const qaContent = qaInfo?.qaContent || item.content;
      if (!qaInfo || !qaContent || qaContent.trim().length === 0) return;

      const topicId = item.id ? `qa-${item.id}` : `qa-${index}`;
      const title = qaInfo.type || item.title || incidentLog.title || '障害QA';
      const metadata = {
        keywords: normalizeKeywords(qaInfo.keywords),
        summary: qaInfo.summary,
      };
      const topicDate = qaInfo.createdDate || null;

      topics.push({
        topicId,
        title,
        content: qaContent,
        metadata,
        topicDate,
      });
    });
  });

  if (topics.length === 0) return;

  for (const topic of topics) {
    try {
      await saveTopicEmbedding(
        topic.topicId,
        undefined,
        incidentLog.organizationId,
        topic.title,
        topic.content,
        topic.metadata,
        undefined,
        topic.topicDate,
        incidentLog.id
      );
    } catch (error) {
      console.warn('[createIncidentLogTopicEmbeddings] 埋め込み保存エラー:', {
        incidentLogId: incidentLog.id,
        topicId: topic.topicId,
        error,
      });
    }
  }
}

export async function createIncidentLogSummaryEmbedding(params: {
  incidentLogId?: string;
  organizationId?: string;
  title: string;
  content: string;
  topicId: string;
  model?: string;
  onMetadataStep?: (step: 'metadata-summary' | 'metadata-entities' | 'metadata-relations') => void;
}): Promise<IncidentLogSummaryMetadata | null> {
  if (typeof window === 'undefined') return null;
  if (!params.organizationId || !params.incidentLogId) return null;
  if (!params.content || params.content.trim().length === 0) return null;

  const cacheEnabled = false;

  const cachePrefix = `incident-summary-metadata:${params.incidentLogId}:${params.topicId}:${params.model || 'unknown'}`;
  const contentKey = `${params.title}\n${params.content}`;
  let metadata: IncidentLogSummaryMetadata | undefined;
  if (params.model) {
    const metadataResult = await (async () => {
      try {
        params.onMetadataStep?.('metadata-summary');
        const metadataKey = getCacheKey(cachePrefix, 'metadata-bundle', contentKey);
        const cachedMetadata = cacheEnabled ? getCachedJson<IncidentLogSummaryMetadata>(metadataKey) : null;
        if (cachedMetadata && cacheEnabled) return cachedMetadata;

        const generated = await generateSummaryKeywordSemanticMetadata(
          params.title,
          params.content,
          params.model,
          { maxSummaryLength: 200, maxKeywords: 8 }
        );
        const normalized = {
          summary: generated.summary,
          keywords: normalizeKeywords(generated.keywords),
          semanticCategory: generated.semanticCategory,
          importance: generated.importance,
        };
        if (cacheEnabled) setCachedJson(metadataKey, normalized);
        return normalized;
      } catch (error) {
        console.warn('[createIncidentLogSummaryEmbedding] メタデータ生成に失敗:', error);
        return {};
      }
    })();

    const summaryForExtraction = metadataResult.summary?.trim() || params.content;
    const relationContext = [
      metadataResult.summary ? `要約:\n${metadataResult.summary}` : '',
      metadataResult.keywords && metadataResult.keywords.length > 0
        ? `キーワード: ${metadataResult.keywords.join(', ')}`
        : '',
      metadataResult.semanticCategory ? `セマンティックカテゴリ: ${metadataResult.semanticCategory}` : '',
      metadataResult.importance ? `重要度: ${metadataResult.importance}` : '',
    ].filter(Boolean).join('\n');

    const entityRelationResult = await (async () => {
      try {
        const entitiesKey = getCacheKey(cachePrefix, 'entities', contentKey);
        const relationsKey = getCacheKey(cachePrefix, 'relations', contentKey);
        const cachedEntities = cacheEnabled ? getCachedJson<SummaryEntity[]>(entitiesKey) : null;
        const cachedRelations = cacheEnabled ? getCachedJson<SummaryRelation[]>(relationsKey) : null;

        if (cacheEnabled && cachedEntities && cachedRelations) {
          return { entities: cachedEntities, relations: cachedRelations };
        }

        params.onMetadataStep?.('metadata-entities');
        const entities = cachedEntities ?? await extractEntities(params.title, summaryForExtraction, params.model);
        params.onMetadataStep?.('metadata-relations');
        const relationSource = relationContext || summaryForExtraction;
        const primaryRelations = cachedRelations ?? (entities.length > 0
          ? await extractRelations(params.title, relationSource, entities, params.model)
          : []);
        const relations = primaryRelations.length === 0 && entities.length > 0
          ? await extractRelations(params.title, relationSource.slice(0, 1200), entities, params.model)
          : primaryRelations;
        const entityNameById = new Map(entities.map(entity => [entity.id, entity.name]));

        const normalizedEntities = entities.map(entity => ({
          name: entity.name,
          type: entity.type,
          aliases: entity.aliases,
          metadata: entity.metadata,
        }));
        const normalizedRelations = relations.map(relation => ({
          from: entityNameById.get(relation.sourceEntityId) || relation.sourceEntityId,
          to: entityNameById.get(relation.targetEntityId) || relation.targetEntityId,
          type: relation.relationType,
          metadata: {
            description: relation.description,
            confidence: relation.confidence,
            sourceEntityId: relation.sourceEntityId,
            targetEntityId: relation.targetEntityId,
          },
        }));

        if (cacheEnabled && !cachedEntities) setCachedJson(entitiesKey, normalizedEntities);
        if (cacheEnabled && !cachedRelations) setCachedJson(relationsKey, normalizedRelations);

        return { entities: normalizedEntities, relations: normalizedRelations };
      } catch (error) {
        console.warn('[createIncidentLogSummaryEmbedding] エンティティ/リレーション生成に失敗:', error);
        return {};
      }
    })();

    metadata = {
      ...metadataResult,
      ...entityRelationResult,
    };
  }

  if (metadata) {
    try {
      await saveIncidentAiMetadata({
        incidentLogId: params.incidentLogId,
        organizationId: params.organizationId,
        sectionType: params.topicId as IncidentAISummarySectionType,
        summaryText: params.content,
        metadata,
      });
    } catch (error) {
      console.warn('[createIncidentLogSummaryEmbedding] AI生成データ保存エラー:', error);
    }
  }

  try {
    await saveTopicEmbedding(
      params.topicId,
      undefined,
      params.organizationId,
      params.title,
      params.content,
      metadata,
      undefined,
      null,
      params.incidentLogId
    );
  } catch (error) {
    console.warn('[createIncidentLogSummaryEmbedding] 埋め込み保存エラー:', {
      incidentLogId: params.incidentLogId,
      topicId: params.topicId,
      error,
    });
  }

  return metadata || null;
}

