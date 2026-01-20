import type { Message, APICallFunction } from './hierarchicalExtraction';

type ModelType = 'gpt' | 'local' | 'local-lfm' | 'gemini' | 'claude';

/**
 * モデルタイプとモデル名からAPI呼び出し関数を生成
 */
export async function createAPICallFunction(
  modelType: ModelType,
  selectedModel: string
): Promise<APICallFunction> {
  // modelTypeを優先的にチェック（modelTypeが明示的に指定されている場合はそれを優先）
  if (modelType === 'gpt') {
    // GPTモデルの場合は常にOpenAI APIを使用（selectedModelがgpt-で始まらない場合でも）
  } else if (modelType === 'gemini') {
    // Geminiモデルの場合
  } else if (modelType === 'claude') {
    // Claudeモデルの場合
  } else if (modelType === 'local-lfm') {
    // LFM2モデルの場合
  } else if (modelType === 'local') {
    // ローカル（Ollama）モデルの場合（selectedModelがgpt-で始まる場合はエラー）
    if (selectedModel.startsWith('gpt')) {
      throw new Error(`モデルタイプが「ローカル」に設定されていますが、選択されたモデル「${selectedModel}」はOpenAIのモデルです。モデルタイプを「GPT」に変更するか、ローカルモデルを選択してください。`);
    }
  }

  const isGeminiModel = modelType === 'gemini' || (modelType !== 'local' && modelType !== 'local-lfm' && selectedModel.startsWith('gemini'));
  const isClaudeModel = modelType === 'claude' || (modelType !== 'local' && modelType !== 'local-lfm' && selectedModel.startsWith('claude'));
  const isLFM2Model = modelType === 'local-lfm' ||
                      selectedModel === 'lfm2-8b-a1b-q4-k-m' || 
                      selectedModel.includes('LFM2') || 
                      selectedModel.includes('lfm2') ||
                      selectedModel.endsWith('.gguf');
  const isOllamaModel = modelType === 'local' && 
                        !selectedModel.startsWith('gpt') && 
                        !isGeminiModel && 
                        !isClaudeModel && 
                        !isLFM2Model;
  const isGPTModel = modelType === 'gpt' || 
                     (modelType !== 'local' && 
                      modelType !== 'local-lfm' && 
                      selectedModel.startsWith('gpt'));

  if (isGeminiModel) {
    return async (messages: Message[]) => {
      const { callGeminiAPI } = await import('@/components/AIAssistantPanel/hooks/useAIChat');
      const result = await callGeminiAPI(selectedModel, messages);
      return result.text?.trim() || '';
    };
  } else if (isClaudeModel) {
    return async (messages: Message[]) => {
      const { callClaudeAPI } = await import('@/components/AIAssistantPanel/hooks/useAIChat');
      const result = await callClaudeAPI(selectedModel, messages);
      return result.text?.trim() || '';
    };
  } else if (isLFM2Model) {
    return async (messages: Message[]) => {
      const { getModelConfig, getProviderForModel } = await import('@/lib/localModel/router');
      const modelConfig = getModelConfig(selectedModel);
      const provider = getProviderForModel(modelConfig);
      
      const chatMessages = messages.map(msg => ({
        role: msg.role as 'system' | 'user' | 'assistant',
        content: msg.content
      }));
      
      const result = await provider.chat(chatMessages, {
        model: modelConfig.id,
        temperature: 0.7,
        maxTokens: 4000,
      });
      
      return result.text?.trim() || '';
    };
  } else if (isOllamaModel) {
    return async (messages: Message[]) => {
      const apiUrl = process.env.NEXT_PUBLIC_OLLAMA_API_URL || 'http://localhost:11434/api/chat';
      const response = await fetch(apiUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: selectedModel,
          messages: messages.map(msg => ({
            role: msg.role,
            content: msg.content
          })),
          stream: false,
          options: {
            temperature: 0.7,
            num_predict: 4000,
          },
        }),
      });

      if (!response.ok) {
        const errorText = await response.text().catch(() => 'Unknown error');
        throw new Error(`Ollama APIエラー: ${response.status} ${response.statusText}. ${errorText}`);
      }

      const data = await response.json();
      return data.message?.content?.trim() || '';
    };
  } else if (isGPTModel) {
    // OpenAI APIを使用
    return async (messages: Message[]) => {
      let apiKey: string | undefined;
      if (typeof window !== 'undefined') {
        try {
          const { getAPIKey } = await import('@/lib/security');
          apiKey = getAPIKey('openai') || undefined;
        } catch (error) {
          apiKey = localStorage.getItem('NEXT_PUBLIC_OPENAI_API_KEY') || undefined;
        }
      }
      if (!apiKey) {
        apiKey = process.env.NEXT_PUBLIC_OPENAI_API_KEY;
      }

      if (!apiKey) {
        throw new Error('OpenAI APIキーが設定されていません。設定ページ（/settings）でAPIキーを設定してください。');
      }

      const supportsTemperature = !selectedModel.includes('gpt-4o-mini') && 
                                 !selectedModel.includes('gpt-5-mini') &&
                                 !selectedModel.includes('o1');
      
      const requestBody: any = {
        model: selectedModel,
        messages: messages.map(msg => ({
          role: msg.role,
          content: msg.content
        })),
      };
      
      if (supportsTemperature) {
        requestBody.temperature = 0.7;
      }

      const response = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${apiKey}`,
        },
        body: JSON.stringify(requestBody),
      }).catch((fetchError: any) => {
        // ネットワークエラーの場合
        if (fetchError.message?.includes('Failed to fetch') || 
            fetchError.message?.includes('Load failed') || 
            fetchError.message?.includes('offline')) {
          throw new Error('インターネット接続を確認してください。ネットワークエラーが発生しました。');
        }
        throw fetchError;
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({ error: { message: 'Unknown error' } }));
        throw new Error(`OpenAI APIエラー: ${response.status} ${response.statusText}. ${errorData.error?.message || 'Unknown error'}`);
      }

      const data = await response.json();
      return data.choices?.[0]?.message?.content?.trim() || '';
    };
  } else {
    // デフォルトはOpenAI APIを使用
    return async (messages: Message[]) => {
      let apiKey: string | undefined;
      if (typeof window !== 'undefined') {
        try {
          const { getAPIKey } = await import('@/lib/security');
          apiKey = getAPIKey('openai') || undefined;
        } catch (error) {
          apiKey = localStorage.getItem('NEXT_PUBLIC_OPENAI_API_KEY') || undefined;
        }
      }
      if (!apiKey) {
        apiKey = process.env.NEXT_PUBLIC_OPENAI_API_KEY;
      }

      if (!apiKey) {
        throw new Error('OpenAI APIキーが設定されていません。設定ページ（/settings）でAPIキーを設定してください。');
      }

      const supportsTemperature = !selectedModel.includes('gpt-4o-mini') && 
                                 !selectedModel.includes('gpt-5-mini') &&
                                 !selectedModel.includes('o1');
      
      const requestBody: any = {
        model: selectedModel,
        messages: messages.map(msg => ({
          role: msg.role,
          content: msg.content
        })),
      };
      
      if (supportsTemperature) {
        requestBody.temperature = 0.7;
      }

      const response = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${apiKey}`,
        },
        body: JSON.stringify(requestBody),
      }).catch((fetchError: any) => {
        // ネットワークエラーの場合
        if (fetchError.message?.includes('Failed to fetch') || 
            fetchError.message?.includes('Load failed') || 
            fetchError.message?.includes('offline')) {
          throw new Error('インターネット接続を確認してください。ネットワークエラーが発生しました。');
        }
        throw fetchError;
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({ error: { message: 'Unknown error' } }));
        throw new Error(`OpenAI APIエラー: ${response.status} ${response.statusText}. ${errorData.error?.message || 'Unknown error'}`);
      }

      const data = await response.json();
      return data.choices?.[0]?.message?.content?.trim() || '';
    };
  }
}
