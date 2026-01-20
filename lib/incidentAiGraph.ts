import { callTauriCommand } from './localFirebase';
import type { Entity } from '@/types/entity';
import type { Relation } from '@/types/relation';

type IncidentAiEntityRow = {
  id: string;
  incidentLogId: string;
  organizationId: string;
  sectionType: string;
  name: string;
  type?: string;
  aliasesJson?: unknown;
  metadataJson?: unknown;
  createdAt?: string;
  updatedAt?: string;
};

type IncidentAiRelationRow = {
  id: string;
  incidentLogId: string;
  organizationId: string;
  sectionType: string;
  sourceName: string;
  targetName: string;
  relationType?: string;
  description?: string;
  confidence?: number;
  metadataJson?: unknown;
  createdAt?: string;
  updatedAt?: string;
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

const normalizeKey = (value: string): string => value
  .trim()
  .toLowerCase()
  .replace(/^[\s`"'’“”\(\)\[\]{}<>「」『』【】・:：,，。]+/g, '')
  .replace(/[\s`"'’“”\(\)\[\]{}<>「」『』【】・:：,，。]+$/g, '')
  .replace(/\s+/g, ' ');

export async function getIncidentAiGraphData(organizationId?: string): Promise<{
  entities: Entity[];
  relations: Relation[];
}> {
  if (typeof window === 'undefined') {
    return { entities: [], relations: [] };
  }

  const [entityRows, relationRows] = await Promise.all([
    callTauriCommand('query_get', {
      collectionName: 'incident_ai_entities',
      conditions: undefined,
    }),
    callTauriCommand('query_get', {
      collectionName: 'incident_ai_relations',
      conditions: undefined,
    }),
  ]);

  const rawEntities = Array.isArray(entityRows) ? entityRows : [];
  const rawRelations = Array.isArray(relationRows) ? relationRows : [];
  const filterByOrg = <T extends { organizationId?: string }>(rows: T[]) => {
    if (!organizationId) return rows;
    return rows.filter(row => !row.organizationId || row.organizationId === organizationId);
  };
  const filteredEntities = filterByOrg(rawEntities.map((row: any) => (row?.data || row) as IncidentAiEntityRow));
  const filteredRelations = filterByOrg(rawRelations.map((row: any) => (row?.data || row) as IncidentAiRelationRow));
  const now = new Date().toISOString();

  const entities: Entity[] = filteredEntities.map((data) => {
    const metadata = parseJsonField<Record<string, any>>(data.metadataJson, {});
    return {
      id: data.id,
      name: data.name,
      type: (data.type || 'other') as Entity['type'],
      aliases: parseJsonField<string[]>(data.aliasesJson, []),
      metadata: {
        ...metadata,
        incidentLogId: data.incidentLogId,
        sectionType: data.sectionType,
        source: 'incident-ai',
      },
      organizationId: data.organizationId,
      createdAt: data.createdAt || now,
      updatedAt: data.updatedAt || now,
    };
  });

  const entityIdByName = new Map<string, string>();
  const missingEntities: Entity[] = [];
  const registerEntity = (entity: Entity) => {
    entityIdByName.set(normalizeKey(entity.name), entity.id);
    (entity.aliases || []).forEach(alias => {
      entityIdByName.set(normalizeKey(alias), entity.id);
    });
  };
  entities.forEach(registerEntity);

  const ensureEntity = (name: string, row: IncidentAiRelationRow): string => {
    const key = normalizeKey(name);
    const existingId = entityIdByName.get(key);
    if (existingId) return existingId;
    const id = `incident_ai_missing_${key}_${Math.random().toString(36).slice(2, 8)}`;
    const now = new Date().toISOString();
    const entity: Entity = {
      id,
      name,
      type: 'other',
      aliases: [],
      metadata: {
        incidentLogId: row.incidentLogId,
        sectionType: row.sectionType,
        source: 'incident-ai',
        generatedFrom: 'relation',
      },
      organizationId: row.organizationId,
      createdAt: row.createdAt || now,
      updatedAt: row.updatedAt || now,
    };
    missingEntities.push(entity);
    registerEntity(entity);
    return id;
  };

  const relations: Relation[] = filteredRelations
    .map((data) => {
      const sourceId = data.sourceName ? entityIdByName.get(normalizeKey(data.sourceName)) : undefined;
      const targetId = data.targetName ? entityIdByName.get(normalizeKey(data.targetName)) : undefined;
      if (!sourceId || !targetId) {
        const resolvedSourceId = data.sourceName ? ensureEntity(data.sourceName, data) : null;
        const resolvedTargetId = data.targetName ? ensureEntity(data.targetName, data) : null;
        if (!resolvedSourceId || !resolvedTargetId) {
          return null;
        }
        return {
          id: data.id,
          topicId: `incident_ai:${data.incidentLogId}:${data.sectionType}`,
          sourceEntityId: resolvedSourceId,
          targetEntityId: resolvedTargetId,
          relationType: (data.relationType || 'related-to') as Relation['relationType'],
          description: data.description || undefined,
          confidence: data.confidence ?? undefined,
          metadata: {
            ...parseJsonField<Record<string, any>>(data.metadataJson, {}),
            incidentLogId: data.incidentLogId,
            sectionType: data.sectionType,
            source: 'incident-ai',
          },
          organizationId: data.organizationId,
          createdAt: data.createdAt || now,
          updatedAt: data.updatedAt || now,
        };
      }
      const metadata = parseJsonField<Record<string, any>>(data.metadataJson, {});
      return {
        id: data.id,
        topicId: `incident_ai:${data.incidentLogId}:${data.sectionType}`,
        sourceEntityId: sourceId,
        targetEntityId: targetId,
        relationType: (data.relationType || 'related-to') as Relation['relationType'],
        description: data.description || undefined,
        confidence: data.confidence ?? undefined,
        metadata: {
          ...metadata,
          incidentLogId: data.incidentLogId,
          sectionType: data.sectionType,
          source: 'incident-ai',
        },
        organizationId: data.organizationId,
        createdAt: data.createdAt || now,
        updatedAt: data.updatedAt || now,
      };
    })
    .filter((r): r is Relation => r !== null);

  return { entities: [...entities, ...missingEntities], relations };
}

export type IncidentAiSummaryRow = {
  id: string;
  incidentLogId: string;
  organizationId: string;
  sectionType: string;
  summaryText?: string;
  summary?: string;
  keywordsJson?: unknown;
  semanticCategory?: string;
  importance?: string;
  createdAt?: string;
  updatedAt?: string;
};

export type IncidentAiSummaryDetail = {
  id: string;
  incidentLogId: string;
  organizationId: string;
  sectionType: string;
  summaryText?: string;
  summary?: string;
  keywordsJson?: unknown;
  semanticCategory?: string;
  importance?: string;
  createdAt?: string;
  updatedAt?: string;
};

export async function getIncidentAiSummaries(organizationId?: string): Promise<IncidentAiSummaryRow[]> {
  if (typeof window === 'undefined') return [];
  const rows = await callTauriCommand('query_get', {
    collectionName: 'incident_ai_summaries',
    conditions: organizationId ? { organizationId } : undefined,
  });
  if (!Array.isArray(rows)) return [];
  return rows.map((row: any) => (row?.data || row) as IncidentAiSummaryRow);
}

export async function getIncidentAiSummaryDetail(params: {
  incidentLogId: string;
  sectionType: string;
}): Promise<IncidentAiSummaryDetail | null> {
  if (typeof window === 'undefined') return null;
  if (!params.incidentLogId || !params.sectionType) return null;
  const rows = await callTauriCommand('query_get', {
    collectionName: 'incident_ai_summaries',
    conditions: {
      incidentLogId: params.incidentLogId,
      sectionType: params.sectionType,
    },
  });
  if (Array.isArray(rows) && rows.length > 0) {
    return (rows[0]?.data || rows[0]) as IncidentAiSummaryDetail;
  }

  const fallbackRows = await callTauriCommand('query_get', {
    collectionName: 'incident_ai_summaries',
    conditions: {
      incidentLogId: params.incidentLogId,
    },
  });
  if (!Array.isArray(fallbackRows) || fallbackRows.length === 0) return null;
  const normalize = (value: string) => value.trim().toLowerCase();
  const target = normalize(params.sectionType);
  const candidates = fallbackRows.map((row: any) => (row?.data || row) as IncidentAiSummaryDetail);
  const exact = candidates.find(row => row.sectionType && normalize(row.sectionType) === target);
  if (exact) return exact;
  if (target.includes('recovery')) {
    return candidates.find(row => row.sectionType && normalize(row.sectionType).includes('recovery')) || candidates[0];
  }
  if (target.includes('response')) {
    return candidates.find(row => row.sectionType && normalize(row.sectionType).includes('response')) || candidates[0];
  }
  if (target.includes('incident')) {
    return candidates.find(row => row.sectionType && normalize(row.sectionType).includes('incident')) || candidates[0];
  }
  return candidates[0] || null;
}
