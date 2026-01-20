import { formatDateTimeForDisplay } from './dateTimeUtils';

// QAアイテムの型定義
export interface QAItem {
  id: string;
  qaInfo?: {
    type?: string;
    creator?: string;
    createdDate?: string;
    status?: string;
    summary?: string;
    qaContent?: string;
    semantic?: {
      importance?: string;
    };
  };
}

// 処理済みQAログの型定義
export interface ProcessedQALog {
  item: QAItem;
  priority: number; // 重要度に基づく優先度 (high=3, medium=2, low=1, 未設定=0)
  content: string; // 既存要約があればそれ、なければQA内容
  tokenEstimate: number; // トークン数の概算
}

// メッセージの型定義
export interface Message {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

// API呼び出し関数の型定義
export type APICallFunction = (messages: Message[]) => Promise<string>;

/**
 * QAログを重要度順にソートし、前処理を行う
 */
export function prepareQALogs(qaLogs: QAItem[]): ProcessedQALog[] {
  return qaLogs
    .map(item => {
      const importance = item.qaInfo?.semantic?.importance?.toLowerCase() || '';
      const priority = 
        importance === 'high' ? 3 :
        importance === 'medium' ? 2 :
        importance === 'low' ? 1 : 0;
      
      // 既存要約があれば優先使用、なければQA内容
      const content = item.qaInfo?.summary || item.qaInfo?.qaContent || '';
      
      // トークン数の概算（日本語は1文字≈1.5トークン、英語は1単語≈1.3トークン）
      // 簡易計算: 文字数 * 1.5（日本語中心の想定）
      const tokenEstimate = Math.ceil(content.length * 1.5);
      
      return { item, priority, content, tokenEstimate };
    })
    .sort((a, b) => b.priority - a.priority); // 重要度順にソート
}

/**
 * トークン数ベースでチャンクに分割
 * QAの件数ベースの制限も追加（1チャンクあたり最大10件）
 */
export function chunkByTokens(
  processedLogs: ProcessedQALog[],
  maxTokensPerChunk: number = 3000,
  maxQAsPerChunk: number = 10
): ProcessedQALog[][] {
  const chunks: ProcessedQALog[][] = [];
  let currentChunk: ProcessedQALog[] = [];
  let currentTokens = 0;
  
  for (const log of processedLogs) {
    // 1つのログがチャンクサイズを超える場合は単独でチャンク化
    if (log.tokenEstimate > maxTokensPerChunk) {
      if (currentChunk.length > 0) {
        chunks.push(currentChunk);
        currentChunk = [];
        currentTokens = 0;
      }
      chunks.push([log]);
      continue;
    }
    
    // チャンクに追加可能かチェック（トークン数またはQA件数の制限）
    const wouldExceedTokens = currentTokens + log.tokenEstimate > maxTokensPerChunk;
    const wouldExceedQACount = currentChunk.length >= maxQAsPerChunk;
    
    if ((wouldExceedTokens || wouldExceedQACount) && currentChunk.length > 0) {
      chunks.push(currentChunk);
      currentChunk = [];
      currentTokens = 0;
    }
    
    currentChunk.push(log);
    currentTokens += log.tokenEstimate;
  }
  
  if (currentChunk.length > 0) {
    chunks.push(currentChunk);
  }
  
  return chunks;
}

/**
 * チャンクをテキスト形式にフォーマット
 */
export function formatQAChunk(chunk: ProcessedQALog[], chunkIndex: number): string {
  return chunk.map((log, idx) => {
    const qa = log.item.qaInfo!;
    const importanceLabel = 
      log.priority === 3 ? '高' : 
      log.priority === 2 ? '中' : 
      log.priority === 1 ? '低' : '未設定';
    
    return `## QA ${idx + 1} (重要度: ${importanceLabel})\n` +
      `- タイプ: ${qa.type || '-'}\n` +
      `- 作成者: ${qa.creator || '-'}\n` +
      `- 作成日: ${qa.createdDate ? formatDateTimeForDisplay(qa.createdDate) : '-'}\n` +
      `- ステータス: ${qa.status || '-'}\n` +
      (qa.summary ? `- 既存要約: ${qa.summary}\n` : '') +
      `- QA内容:\n${log.content}\n`;
  }).join('\n---\n\n');
}

// 進捗コールバックの型定義
export interface ProgressCallback {
  (step: 'initializing' | 'preprocessing' | 'chunking' | 'extracting' | 'finalizing' | 'saving', currentChunk?: number, totalChunks?: number, currentChunkQACount?: number): void;
}

export interface SectionPrompt {
  title: string;
  systemPrompt: string;
}

type GenerationOptions = {
  parallel?: boolean;
  maxConcurrency?: number;
  cache?: {
    enabled?: boolean;
    prefix?: string;
  };
};

const normalizeText = (content: string): string => content.toLowerCase().trim().replace(/\s+/g, ' ');

const hashContent = (content: string): string => {
  const normalized = normalizeText(content);
  const prefix = normalized.substring(0, 120);
  const suffix = normalized.substring(Math.max(0, normalized.length - 120));
  return `${normalized.length}-${prefix}-${suffix}`;
};

const getCacheKey = (prefix: string | undefined, raw: string): string | null => {
  if (!prefix) return null;
  return `${prefix}:${hashContent(raw)}`;
};

const getCacheValue = (key: string | null): string | null => {
  if (!key || typeof window === 'undefined') return null;
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};

const setCacheValue = (key: string | null, value: string): void => {
  if (!key || typeof window === 'undefined') return;
  try {
    localStorage.setItem(key, value);
  } catch {
    // ストレージ制限などは無視
  }
};

const runWithConcurrency = async <T>(
  tasks: Array<() => Promise<T>>,
  maxConcurrency: number
): Promise<T[]> => {
  const results: T[] = new Array(tasks.length);
  let currentIndex = 0;
  let running = 0;
  
  return new Promise((resolve, reject) => {
    const runNext = () => {
      if (currentIndex >= tasks.length && running === 0) {
        resolve(results);
        return;
      }
      
      while (running < maxConcurrency && currentIndex < tasks.length) {
        const taskIndex = currentIndex++;
        running++;
        tasks[taskIndex]()
          .then((result) => {
            results[taskIndex] = result;
            running--;
            runNext();
          })
          .catch(reject);
      }
    };
    
    runNext();
  });
};

/**
 * 階層的抽出によるサマリ生成
 */
export async function generateSummaryWithHierarchicalExtraction(
  processedChunks: ProcessedQALog[][],
  extractionSystemPrompt: string,
  finalSystemPrompt: string,
  apiCall: APICallFunction,
  onProgress?: ProgressCallback
): Promise<string> {
  const extractedInfos: string[] = [];
  
  // 第1段階: 各チャンクから情報抽出
  onProgress?.('extracting', 0, processedChunks.length, undefined);
  for (let i = 0; i < processedChunks.length; i++) {
    const chunk = processedChunks[i];
    onProgress?.('extracting', i + 1, processedChunks.length, chunk.length);
    
    const chunkText = formatQAChunk(chunk, i);
    
    try {
      const extracted = await apiCall([
        { role: 'system', content: extractionSystemPrompt },
        { role: 'user', content: `以下のQA情報から重要情報を抽出してください：\n\n${chunkText}` }
      ]);
      
      extractedInfos.push(`## チャンク ${i + 1} の抽出結果\n${extracted}`);
    } catch (error) {
      console.error(`チャンク ${i + 1} の処理でエラー:`, error);
      // エラーが発生しても続行（部分的な結果でも有用）
      extractedInfos.push(`## チャンク ${i + 1} の抽出結果\n[エラー: このチャンクの処理に失敗しました]`);
    }
  }
  
  // 第2段階: 最終サマリ生成
  onProgress?.('finalizing', undefined, undefined, undefined);
  
  const allExtracted = extractedInfos.join('\n\n---\n\n');
  const finalSummary = await apiCall([
    { role: 'system', content: finalSystemPrompt },
    { role: 'user', content: `以下の抽出情報から最終的なサマリを作成してください：\n\n${allExtracted}` }
  ]);
  
  return finalSummary;
}

/**
 * 階層的抽出 + セクションごとのサマリ生成
 */
export async function generateSectionedSummaryWithHierarchicalExtraction(
  processedChunks: ProcessedQALog[][],
  extractionSystemPrompt: string,
  sectionPrompts: SectionPrompt[],
  apiCall: APICallFunction,
  onProgress?: ProgressCallback,
  options?: GenerationOptions
): Promise<string> {
  const extractedInfos: string[] = [];
  const cachePrefix = options?.cache?.prefix;
  const cacheEnabled = options?.cache?.enabled !== false;
  
  // 第1段階: 各チャンクから情報抽出
  onProgress?.('extracting', 0, processedChunks.length, undefined);
  for (let i = 0; i < processedChunks.length; i++) {
    const chunk = processedChunks[i];
    onProgress?.('extracting', i + 1, processedChunks.length, chunk.length);
    
    const chunkText = formatQAChunk(chunk, i);
    
    const cacheKey = cacheEnabled
      ? getCacheKey(cachePrefix, `${extractionSystemPrompt}\n${chunkText}`)
      : null;
    const cachedExtracted = getCacheValue(cacheKey);
    if (cachedExtracted) {
      extractedInfos.push(`## チャンク ${i + 1} の抽出結果\n${cachedExtracted}`);
      continue;
    }
    
    try {
      const extracted = await apiCall([
        { role: 'system', content: extractionSystemPrompt },
        { role: 'user', content: `以下のQA情報から重要情報を抽出してください：\n\n${chunkText}` }
      ]);
      
      extractedInfos.push(`## チャンク ${i + 1} の抽出結果\n${extracted}`);
      setCacheValue(cacheKey, extracted);
    } catch (error) {
      console.error(`チャンク ${i + 1} の処理でエラー:`, error);
      extractedInfos.push(`## チャンク ${i + 1} の抽出結果\n[エラー: このチャンクの処理に失敗しました]`);
    }
  }
  
  // 第2段階: セクションごとのサマリ生成
  onProgress?.('finalizing', undefined, undefined, undefined);
  
  const allExtracted = extractedInfos.join('\n\n---\n\n');
  const sectionBatches = sectionPrompts.reduce<SectionPrompt[][]>((groups, section, index) => {
    const batchIndex = Math.floor(index / 2);
    if (!groups[batchIndex]) groups[batchIndex] = [];
    groups[batchIndex].push(section);
    return groups;
  }, []);

  const sectionTasks = sectionBatches.map((sections) => async () => {
    const batchDescriptor = sections
      .map(section => `### ${section.title}\n${section.systemPrompt}`)
      .join('\n\n');
    const cacheKey = cacheEnabled
      ? getCacheKey(cachePrefix, `batch:${batchDescriptor}\n${allExtracted}`)
      : null;
    const cachedSection = getCacheValue(cacheKey);
    if (cachedSection) {
      return cachedSection;
    }

    try {
      const sectionContent = await apiCall([
        {
          role: 'system',
          content: `あなたは障害対応ドキュメントを作成する専門家です。
複数セクションを一度に作成してください。必ず各セクションを「## セクションタイトル」で始めてください。
説明文や余分な見出しは不要です。`,
        },
        {
          role: 'user',
          content: `以下はチャンクごとの抽出情報です。既存要約やQA内容が反映されています。
この情報を使って、以下の各セクション本文を作成してください（各セクションは「## タイトル」で開始）。

${batchDescriptor}

--- 抽出情報 ---
${allExtracted}`,
        },
      ]);

      const normalized = sectionContent.trim();
      setCacheValue(cacheKey, normalized);
      return normalized;
    } catch (error) {
      const titles = sections.map(section => section.title).join(', ');
      console.error(`セクション ${titles} の処理でエラー:`, error);
      return sections
        .map(section => `## ${section.title}\n[エラー: このセクションの生成に失敗しました]`)
        .join('\n\n');
    }
  });
  
  const shouldParallel = options?.parallel;
  const maxConcurrency = Math.max(1, options?.maxConcurrency ?? 3);
  const sectionOutputs = shouldParallel
    ? await runWithConcurrency(sectionTasks, maxConcurrency)
    : await runWithConcurrency(sectionTasks, 1);
  
  return sectionOutputs.join('\n\n');
}
