/**
 * トピック埋め込みのChromaDB管理
 * ChromaDBを使用した高速ベクトル検索
 */

import { callTauriCommand } from './localFirebase';
import { 
  generateCombinedEmbedding, 
  generateSeparatedEmbeddings,
  generateEnhancedEmbedding,
  generateMetadataEmbedding,
} from './embeddings';
import type { EmbeddingConfig, EmbeddingProvider } from './embeddings';
import { getMeetingNoteById, getRegulationById, getIncidentLogById } from './orgApi';
import type { TopicEmbedding, TopicMetadata } from '@/types/topicMetadata';

/**
 * トピック埋め込みをChromaDBに保存
 */
export async function saveTopicEmbeddingToChroma(
  topicId: string,
  meetingNoteId: string | undefined,
  organizationId: string,
  title: string,
  content: string,
  metadata?: Partial<Pick<TopicMetadata, 'keywords' | 'semanticCategory' | 'tags' | 'summary' | 'importance' | 'entities' | 'relations'>>,
  regulationId?: string,
  incidentLogId?: string,
  embeddingConfig?: EmbeddingConfig
): Promise<void> {
  if (typeof window === 'undefined') {
    throw new Error('トピック埋め込みの保存はクライアント側でのみ実行可能です');
  }

  // タイトルが空の場合の警告とフォールバック処理
  if (!title || title.trim() === '') {
    console.warn(`[saveTopicEmbeddingToChroma] ⚠️ タイトルが空です: topicId=${topicId}, meetingNoteId=${meetingNoteId}, regulationId=${regulationId}`);
    console.warn(`[saveTopicEmbeddingToChroma] contentの最初の50文字: ${content?.substring(0, 50) || 'なし'}`);
    
    // contentからタイトルを推測（最初の50文字）
    if (content && content.trim() !== '') {
      title = content.substring(0, 50).trim();
      if (content.length > 50) {
        title += '...';
      }
      console.log(`[saveTopicEmbeddingToChroma] contentからタイトルを生成: ${title}`);
    } else {
      // 最後の手段としてtopicIdを使用
      title = `トピック ${topicId}`;
      console.log(`[saveTopicEmbeddingToChroma] topicIdをタイトルとして使用: ${title}`);
    }
  }

  try {
    const now = new Date().toISOString();
    const embeddingVersion = metadata ? '2.0' : '1.0';

    // 埋め込みを生成
    let combinedEmbedding: number[] | undefined;
    let titleEmbedding: number[] | undefined;
    let contentEmbedding: number[] | undefined;
    let metadataEmbedding: number[] | undefined;

    if (
      metadata &&
      (metadata.keywords ||
        metadata.semanticCategory ||
        metadata.tags ||
        metadata.summary ||
        (metadata.entities && metadata.entities.length > 0) ||
        (metadata.relations && metadata.relations.length > 0))
    ) {
      // メタデータがある場合: 分離埋め込み + メタデータ埋め込みを生成
      try {
        const separated = await generateSeparatedEmbeddings(title, content, embeddingConfig);
        titleEmbedding = separated.titleEmbedding;
        contentEmbedding = separated.contentEmbedding;
        
        // メタデータの埋め込みを生成
        try {
          metadataEmbedding = await generateMetadataEmbedding({
            keywords: metadata.keywords,
            semanticCategory: metadata.semanticCategory,
            tags: metadata.tags,
            summary: metadata.summary,
            entities: metadata.entities,
            relations: metadata.relations,
          }, embeddingConfig);
        } catch (error) {
          console.warn('メタデータ埋め込みの生成に失敗しました:', error);
        }
        
        // 後方互換性のため、combinedEmbeddingも生成
        combinedEmbedding = await generateEnhancedEmbedding(
          title,
          content,
          {
            keywords: metadata.keywords,
            semanticCategory: metadata.semanticCategory,
            tags: metadata.tags,
            summary: metadata.summary,
            entities: metadata.entities,
            relations: metadata.relations,
          },
          embeddingConfig
        );
      } catch (error) {
        console.warn('分離埋め込みの生成に失敗しました。従来の方法を使用します:', error);
        combinedEmbedding = await generateCombinedEmbedding(title, content, embeddingConfig);
      }
    } else {
      // メタデータがない場合: 従来の方法
      combinedEmbedding = await generateCombinedEmbedding(title, content, embeddingConfig);
    }

    // 埋め込みベクトルの次元数をチェック（OpenAIのみ厳密にチェック）
    const shouldValidateDim = (embeddingConfig?.provider || 'openai') === 'openai';
    if (shouldValidateDim && combinedEmbedding && combinedEmbedding.length !== 1536) {
      throw new Error(`埋め込みベクトルの次元数が一致しません。期待値: 1536, 実際: ${combinedEmbedding.length}`);
    }

    // 議事録または制度のタイトルを取得
    let parentTitle = '';
    const parentId = meetingNoteId || regulationId || incidentLogId;
    
    if (meetingNoteId) {
      try {
        const meetingNote = await getMeetingNoteById(meetingNoteId);
        if (meetingNote && meetingNote.title) {
          parentTitle = meetingNote.title;
        }
      } catch (error) {
        console.warn('議事録タイトルの取得に失敗しました:', error);
      }
    } else if (regulationId) {
      try {
        const regulation = await getRegulationById(regulationId);
        if (regulation && regulation.title) {
          parentTitle = regulation.title;
        }
      } catch (error) {
        console.warn('制度タイトルの取得に失敗しました:', error);
      }
    } else if (incidentLogId) {
      try {
        const incidentLog = await getIncidentLogById(incidentLogId);
        if (incidentLog && incidentLog.title) {
          parentTitle = incidentLog.title;
        }
      } catch (error) {
        console.warn('障害ログタイトルの取得に失敗しました:', error);
      }
    }

    // contentSummaryを生成
    const contentSummary = content && content.length > 0 
      ? content.substring(0, 200)
      : '';

    // メタデータを準備
    const embeddingMetadata: Record<string, any> = {
      topicId,
      organizationId,
      title,
      contentSummary,
      semanticCategory: metadata?.semanticCategory || '',
      keywords: metadata?.keywords ? JSON.stringify(metadata.keywords) : '',
      tags: metadata?.tags ? JSON.stringify(metadata.tags) : '',
      summary: metadata?.summary || '',
      importance: metadata?.importance || '',
      parentTitle,
      createdAt: now,
      updatedAt: now,
    };
    
    // meetingNoteIdまたはregulationIdを設定
    if (meetingNoteId) {
      embeddingMetadata.meetingNoteId = meetingNoteId;
    }
    if (regulationId) {
      embeddingMetadata.regulationId = regulationId;
    }
    if (incidentLogId) {
      embeddingMetadata.incidentLogId = incidentLogId;
    }

    // Rust側のTauriコマンドを呼び出し
    try {
      await callTauriCommand('chromadb_save_topic_embedding', {
        topicId,
        meetingNoteId: meetingNoteId || undefined,
        regulationId: regulationId || undefined,
        organizationId,
        combinedEmbedding: combinedEmbedding || [],
        metadata: embeddingMetadata,
      });
    } catch (error: any) {
      const message = error?.message || String(error || '');
      if (message.includes('acquire_write') || message.includes('no such table')) {
        try {
          await callTauriCommand('chromadb_reset_storage', {});
          await callTauriCommand('chromadb_save_topic_embedding', {
            topicId,
            meetingNoteId: meetingNoteId || undefined,
            regulationId: regulationId || undefined,
            organizationId,
            combinedEmbedding: combinedEmbedding || [],
            metadata: embeddingMetadata,
          });
        } catch (retryError) {
          throw retryError;
        }
      } else {
        throw error;
      }
    }
  } catch (error) {
    console.error('ChromaDBへのトピック埋め込み保存エラー:', error);
    throw error;
  }
}

/**
 * ChromaDBからトピック埋め込みを取得
 */
export async function getTopicEmbeddingFromChroma(
  topicId: string,
  organizationId: string
): Promise<TopicEmbedding | null> {
  if (typeof window === 'undefined') {
    return null;
  }

  try {
    const result = await callTauriCommand('chromadb_get_topic_embedding', {
      topicId,
      organizationId,
    }) as Record<string, any> | null;

    if (!result) {
      return null;
    }

    const combinedEmbedding = result.combinedEmbedding as number[] | undefined;
    if (!combinedEmbedding || !Array.isArray(combinedEmbedding) || combinedEmbedding.length === 0) {
      return null;
    }

    const meetingNoteId = result.meetingNoteId as string | undefined || '';
    const regulationId = result.regulationId as string | undefined || (result.metadata?.regulationId as string | undefined);
    const incidentLogId = (result.incidentLogId as string | undefined) || (result.metadata?.incidentLogId as string | undefined);
    const title = result.title as string | undefined || '';
    const content = result.content as string | undefined || '';
    
    const parentId = meetingNoteId || regulationId || incidentLogId || '';
    const embedding: TopicEmbedding = {
      id: `${parentId}-topic-${topicId}`,
      topicId,
      meetingNoteId,
      regulationId: regulationId || undefined,
      incidentLogId: incidentLogId || undefined,
      organizationId,
      title,
      content,
      combinedEmbedding,
      embeddingModel: (result.embeddingModel as string) || 'text-embedding-3-small',
      embeddingVersion: (result.embeddingVersion as string) || '1.0',
      createdAt: (result.createdAt as string) || new Date().toISOString(),
      updatedAt: (result.updatedAt as string) || new Date().toISOString(),
      metadata: result.metadata || {},
    };

    return embedding;
  } catch (error) {
    console.error('ChromaDBからのトピック埋め込み取得エラー:', error);
    return null;
  }
}

/**
 * ChromaDBを使用した類似トピック検索
 */
export async function findSimilarTopicsChroma(
  queryText: string,
  limit: number = 5,
  organizationId?: string,
  semanticCategory?: string
): Promise<Array<{ topicId: string; meetingNoteId?: string; regulationId?: string; incidentLogId?: string; similarity: number; title?: string; contentSummary?: string; organizationId?: string }>> {
  if (typeof window === 'undefined') {
    return [];
  }

  try {
    // クエリの埋め込みを生成
    const { generateEmbedding } = await import('./embeddings');
    const queryEmbedding = await generateEmbedding(queryText);

    // 埋め込みベクトルの次元数はOpenAIのみ厳密にチェック
    let provider: EmbeddingProvider = 'openai';
    if (typeof window !== 'undefined') {
      const savedProvider = localStorage.getItem('embeddingProvider') as EmbeddingProvider | null;
      if (savedProvider === 'openai' || savedProvider === 'ollama') {
        provider = savedProvider;
      }
    }
    const envProvider = process.env.NEXT_PUBLIC_EMBEDDING_PROVIDER as EmbeddingProvider | undefined;
    if (envProvider === 'openai' || envProvider === 'ollama') {
      provider = envProvider;
    }
    if (provider === 'openai' && queryEmbedding.length !== 1536) {
      throw new Error(`埋め込みベクトルの次元数が一致しません。期待値: 1536, 実際: ${queryEmbedding.length}`);
    }

    // Rust側のTauriコマンドを呼び出し
    const results = await callTauriCommand('chromadb_find_similar_topics', {
      queryEmbedding,
      limit,
      organizationId: organizationId || undefined,
    }) as Array<{
      topic_id: string;
      meeting_note_id?: string | null;
      regulation_id?: string | null;
      incident_log_id?: string | null;
      similarity: number;
      title: string;
      content_summary: string;
      organization_id?: string | null;
    }>;

    // 結果を変換
    let similarities = results.map((result) => {
      if (typeof result.similarity !== 'number' || isNaN(result.similarity)) {
        console.warn(`トピック ${result.topic_id} のsimilarityが無効です:`, result.similarity);
        return {
          topicId: result.topic_id,
          meetingNoteId: result.meeting_note_id || undefined,
          regulationId: result.regulation_id || undefined,
          incidentLogId: result.incident_log_id || undefined,
          similarity: 0,
          title: result.title,
          contentSummary: result.content_summary,
          organizationId: result.organization_id || undefined,
        };
      }
      return {
        topicId: result.topic_id,
        meetingNoteId: result.meeting_note_id || undefined,
        regulationId: result.regulation_id || undefined,
        incidentLogId: result.incident_log_id || undefined,
        similarity: result.similarity,
        title: result.title,
        contentSummary: result.content_summary,
        organizationId: result.organization_id || undefined,
      };
    });

    // semanticCategoryでフィルタリング（Rust側で未対応のため、JavaScript側でフィルタリング）
    if (semanticCategory) {
      console.warn('semanticCategoryでのフィルタリングはRust側で未対応のため、全ての結果を返します');
    }

    return similarities.slice(0, limit);
  } catch (error) {
    console.error('ChromaDBでの類似トピック検索エラー:', error);
    throw error;
  }
}

/**
 * ChromaDBからトピック埋め込みを削除
 */
export async function deleteTopicEmbeddingFromChroma(
  topicId: string,
  organizationId: string
): Promise<void> {
  if (typeof window === 'undefined') {
    return;
  }

  try {
    await callTauriCommand('chromadb_delete_topic_embedding', {
      topicId,
      organizationId,
    });
  } catch (error) {
    console.error('ChromaDBからのトピック埋め込み削除エラー:', error);
    throw error;
  }
}
