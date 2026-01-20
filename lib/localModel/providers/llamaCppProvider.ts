/**
 * LlamaCpp Server Provider実装
 * llama-server (llama.cppのHTTPサーバー) を使用
 */

import type { LocalModelProvider } from '../index';
import type { ChatMessage, ChatOptions, StreamingOptions, ModelInfo, ChatResult } from '../types';
import { cleanResponse } from '../responseCleaner';
import { getLfmApiUrls } from '../lfmUrl';

export class LlamaCppServerProvider implements LocalModelProvider {
  readonly name = 'llamacpp';
  readonly supportsStreaming = true; // llama-serverはストリーミングをサポート
  readonly supportsFunctionCalling = false; // 現時点では未対応

  private apiUrls: string[];
  private useProxy: boolean; // プロキシ経由でアクセスするかどうか
  private static roundRobinIndex = 0;

  constructor(apiUrl?: string) {
    // API URLを取得: 引数 > localStorage > 環境変数 > デフォルト
    if (apiUrl) {
      this.apiUrls = [apiUrl];
    } else {
      this.apiUrls = getLfmApiUrls();
    }
    
    // Tauriアプリケーションの場合はプロキシ経由でアクセス（CORS問題を回避）
    this.useProxy = typeof window !== 'undefined' && (window as any).__TAURI__ !== undefined;
  }

  private getNextApiUrl(): string {
    if (this.apiUrls.length === 1) return this.apiUrls[0];
    const index = LlamaCppServerProvider.roundRobinIndex % this.apiUrls.length;
    LlamaCppServerProvider.roundRobinIndex += 1;
    return this.apiUrls[index];
  }

  /**
   * Ollama形式のメッセージをOpenAI互換形式に変換
   */
  private convertMessagesToOpenAIFormat(messages: ChatMessage[]): Array<{ role: string; content: string }> {
    return messages.map(msg => {
      // llama-serverは通常、system/user/assistantをサポート
      let role = msg.role;
      if (role === 'system') {
        role = 'system';
      } else if (role === 'assistant') {
        role = 'assistant';
      } else {
        role = 'user';
      }
      return { role, content: msg.content };
    });
  }

  /**
   * OpenAI互換APIを使用してチャット生成
   */
  async chat(
    messages: ChatMessage[],
    options: ChatOptions
  ): Promise<ChatResult> {
    const startTime = Date.now();
    let firstTokenTime: number | undefined;

    const selectedApiUrl = this.getNextApiUrl();
    const baseUrl = selectedApiUrl.replace(/\/v1\/.*$/, '').replace(/\/$/, '');
    // llama-serverは通常、/v1/chat/completions エンドポイントを使用
    const chatUrl = selectedApiUrl.includes('/v1/') 
      ? selectedApiUrl 
      : `${baseUrl}/v1/chat/completions`;

    // システムメッセージを分離（llama-serverの形式に合わせる）
    const systemMessages = messages.filter(m => m.role === 'system');
    const conversationMessages = messages.filter(m => m.role !== 'system');

    const openAIMessages = this.convertMessagesToOpenAIFormat(conversationMessages);

    // システムメッセージがある場合、最初のメッセージに統合
    if (systemMessages.length > 0) {
      const systemContent = systemMessages.map(m => m.content).join('\n\n');
      if (openAIMessages.length > 0 && openAIMessages[0].role === 'user') {
        openAIMessages[0].content = `${systemContent}\n\n${openAIMessages[0].content}`;
      } else {
        openAIMessages.unshift({ role: 'system', content: systemContent });
      }
    }

    const requestBody: any = {
      model: options.model,
      messages: openAIMessages,
      temperature: options.temperature ?? 0.7,
      max_tokens: options.maxTokens ?? 2000,
      stream: false,
    };

    if (options.topP !== undefined) {
      requestBody.top_p = options.topP;
    }

    try {
      // プロキシ経由でアクセスする場合
      let response: Response;
      if (this.useProxy) {
        // Rust APIサーバー経由でプロキシ（apiClient.tsと同じロジックを使用）
        const API_SERVER_PORT = process.env.NEXT_PUBLIC_API_SERVER_PORT 
          ? parseInt(process.env.NEXT_PUBLIC_API_SERVER_PORT, 10)
          : (process.env.NODE_ENV === 'development' ? 3010 : 3011);
        const proxyUrl = `http://127.0.0.1:${API_SERVER_PORT}/api/proxy/lfm2/chat`;
        
        console.log(`🔄 [LlamaCppServerProvider] プロキシ経由でアクセス: ${proxyUrl}`);
        
        response = await fetch(proxyUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(requestBody),
        }).catch((fetchError: any) => {
          // プロキシ経由でも失敗した場合
          console.error(`❌ [LlamaCppServerProvider] プロキシエラー:`, fetchError);
          throw new Error(`LFM2サーバーへの接続に失敗しました（プロキシ経由）: ${fetchError.message || 'Unknown error'}\n\nRust APIサーバーが起動しているか確認してください: http://127.0.0.1:${API_SERVER_PORT}`);
        });
      } else {
        // 直接アクセス
        console.log(`🔄 [LlamaCppServerProvider] 直接アクセス: ${chatUrl}`);
        response = await fetch(chatUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(requestBody),
        }).catch((fetchError: any) => {
          // fetch自体が失敗した場合（ネットワークエラー、CORSエラーなど）
          console.error(`❌ [LlamaCppServerProvider] 直接アクセスエラー:`, fetchError);
          throw new Error(`LlamaCpp Serverへの接続に失敗しました: ${fetchError.message || 'Unknown error'}\n\nサーバーが起動しているか確認してください: ${selectedApiUrl}`);
        });
      }

      if (!response.ok) {
        const errorText = await response.text().catch(() => 'Unknown error');
        throw new Error(`LlamaCpp Server APIエラー: ${response.status} ${response.statusText}\n\n${errorText}`);
      }

      const data = await response.json().catch((jsonError: any) => {
        throw new Error(`LlamaCpp Serverからの応答の解析に失敗しました: ${jsonError.message || 'Unknown error'}`);
      });
      
      // OpenAI互換形式のレスポンスを処理
      // 形式: { choices: [{ message: { content: "..." } }] }
      let text = '';
      if (data.choices && data.choices[0]?.message?.content) {
        text = data.choices[0].message.content.trim();
      } else if (data.content) {
        // 直接contentが返される場合
        text = typeof data.content === 'string' ? data.content.trim() : '';
      } else if (data.message?.content) {
        // Ollama形式のレスポンス（互換性のため）
        text = data.message.content.trim();
      }

      // 思考プロセスを除去
      const cleanedText = cleanResponse(text);
      
      firstTokenTime = Date.now() - startTime; // 非ストリーミングのため、全体的な時間をTTFTとして扱う
      const totalTime = Date.now() - startTime;
      const tokensPerSecond = cleanedText.length > 0 ? (cleanedText.length / 4) / (totalTime / 1000) : 0; // 概算

      return {
        text: cleanedText,
        usage: data.usage || {
          promptTokens: data.prompt_tokens,
          completionTokens: data.completion_tokens,
          totalTokens: data.total_tokens,
        },
        timings: {
          ttft: firstTokenTime,
          totalTime,
          tokensPerSecond,
        },
      };
    } catch (error: any) {
      // エラーメッセージを改善
      if (error.message?.includes('fetch')) {
        throw new Error(`LlamaCpp Serverに接続できませんでした。サーバーが起動しているか確認してください: ${selectedApiUrl}`);
      }
      throw error;
    }
  }

  /**
   * ストリーミングチャット生成
   */
  async chatStreaming(
    messages: ChatMessage[],
    options: ChatOptions,
    streaming: StreamingOptions
  ): Promise<ChatResult> {
    const startTime = Date.now();
    let firstTokenTime: number | undefined;
    let fullText = '';

    if (streaming.onStart) {
      streaming.onStart();
    }

    const chatUrl = this.apiUrl.includes('/v1/') 
      ? this.apiUrl 
      : `${this.baseUrl}/v1/chat/completions`;

    const systemMessages = messages.filter(m => m.role === 'system');
    const conversationMessages = messages.filter(m => m.role !== 'system');
    const openAIMessages = this.convertMessagesToOpenAIFormat(conversationMessages);

    if (systemMessages.length > 0) {
      const systemContent = systemMessages.map(m => m.content).join('\n\n');
      if (openAIMessages.length > 0 && openAIMessages[0].role === 'user') {
        openAIMessages[0].content = `${systemContent}\n\n${openAIMessages[0].content}`;
      } else {
        openAIMessages.unshift({ role: 'system', content: systemContent });
      }
    }

    const requestBody: any = {
      model: options.model,
      messages: openAIMessages,
      temperature: options.temperature ?? 0.7,
      max_tokens: options.maxTokens ?? 2000,
      stream: true,
    };

    if (options.topP !== undefined) {
      requestBody.top_p = options.topP;
    }

    try {
      const response = await fetch(chatUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(requestBody),
        signal: streaming.abortController?.signal,
      });

      if (!response.ok) {
        const errorText = await response.text().catch(() => 'Unknown error');
        throw new Error(`LlamaCpp Server APIエラー: ${response.status} ${errorText}`);
      }

      const reader = response.body?.getReader();
      const decoder = new TextDecoder();

      if (!reader) {
        throw new Error('ストリーミングレスポンスの取得に失敗しました');
      }

      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          if (!line.trim()) continue;
          
          // OpenAI互換ストリーミング形式: data: {...}
          if (line.startsWith('data: ')) {
            const jsonStr = line.slice(6);
            if (jsonStr === '[DONE]') {
              continue;
            }
            
            try {
              const data = JSON.parse(jsonStr);
              let chunk = data.choices?.[0]?.delta?.content || data.content || '';
              
              // 思考プロセスのタグが含まれている場合はスキップ
              if (chunk && (chunk.includes('<redacted_reasoning') || chunk.includes('<think') || chunk.includes('<reasoning'))) {
                // 思考プロセスのチャンクはスキップ
                continue;
              }
              
              if (chunk) {
                if (firstTokenTime === undefined) {
                  firstTokenTime = Date.now() - startTime;
                }
                
                fullText += chunk;
                streaming.onToken(chunk);
              }
            } catch (e) {
              // JSONパースエラーは無視
            }
          }
        }
      }

      // 残りのバッファを処理
      if (buffer.trim()) {
        if (buffer.startsWith('data: ')) {
          const jsonStr = buffer.slice(6);
          if (jsonStr !== '[DONE]') {
            try {
              const data = JSON.parse(jsonStr);
              let chunk = data.choices?.[0]?.delta?.content || data.content || '';
              
              // 思考プロセスのタグが含まれている場合はスキップ
              if (chunk && (chunk.includes('<redacted_reasoning') || chunk.includes('<think') || chunk.includes('<reasoning'))) {
                // 思考プロセスのチャンクはスキップ
              } else if (chunk) {
                if (firstTokenTime === undefined) {
                  firstTokenTime = Date.now() - startTime;
                }
                fullText += chunk;
                streaming.onToken(chunk);
              }
            } catch (e) {
              // 無視
            }
          }
        }
      }

      const totalTime = Date.now() - startTime;
      
      // 最終的なテキストから思考プロセスを除去
      const cleanedFullText = cleanResponse(fullText);
      const tokensPerSecond = cleanedFullText.length > 0 ? (cleanedFullText.length / 4) / (totalTime / 1000) : 0;

      if (streaming.onEnd) {
        streaming.onEnd();
      }

      return {
        text: cleanedFullText,
        timings: {
          ttft: firstTokenTime,
          totalTime,
          tokensPerSecond,
        },
      };
    } catch (error: any) {
      if (streaming.onError) {
        streaming.onError(error);
      }
      throw error;
    }
  }

  /**
   * モデル一覧取得
   * 注意: llama-serverには標準的なモデル一覧APIがないため、
   * 設定に登録されたモデル一覧を返す（Phase 4で実装予定）
   */
  async listModels(): Promise<ModelInfo[]> {
    // Phase 4で設定画面から取得できるようにする
    // 現時点では、環境変数やlocalStorageから取得を試みる
    const registeredModels: string[] = [];
    
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('llamacpp_registered_models');
      if (saved) {
        try {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed)) {
            registeredModels.push(...parsed);
          }
        } catch (e) {
          // パースエラーは無視
        }
      }
    }

    // デフォルトのモデルパスを環境変数から取得
    const defaultModelPath = process.env.NEXT_PUBLIC_LLAMA_CPP_MODEL_PATH;
    if (defaultModelPath && !registeredModels.includes(defaultModelPath)) {
      registeredModels.push(defaultModelPath);
    }

    return registeredModels.map(modelPath => ({
      id: modelPath,
      name: modelPath.split('/').pop() || modelPath, // ファイル名を抽出
      provider: 'llamacpp' as const,
      format: 'gguf' as const,
    }));
  }
}

