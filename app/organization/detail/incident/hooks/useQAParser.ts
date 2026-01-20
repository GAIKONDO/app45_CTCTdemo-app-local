'use client';

import { useState } from 'react';
import type { QAInfo } from '../types';
import { normalizeDateTime } from '../utils/dateTimeUtils';

export function useQAParser() {
  const [isParsing, setIsParsing] = useState(false);

  const parseQAInfo = async (
    text: string,
    aiModelType: 'gpt' | 'local' | 'local-lfm' | 'gemini' | 'claude',
    aiSelectedModel: string
  ): Promise<QAInfo> => {
    setIsParsing(true);
    try {
      const systemPrompt = `あなたはQA情報を解析するアシスタントです。提供された情報から以下のフィールドを抽出して、必ずJSON形式のみで返してください。他のテキストは一切含めないでください。

抽出するフィールド：
- type: タイプ（例: "質問(顧客)"）
- creator: 作成者（例: "Z3131339"）
- createdDate: 作成日（例: "2013/12/27 10:50:17" または "2013-12-27 10:50:17"）
- completedDate: 作成完了日（例: "2013/12/27 13:25:05" または "2013-12-27 13:25:05"）
- lastUpdater: 最終更新者（例: "Z3191310"）
- lastUpdatedDate: 最終更新日（例: "2013/12/27 13:25:05" または "2013-12-27 13:25:05"）
- status: ステータス（例: "作成完了"）
- attachment: 添付（例: "無"）

返す形式（JSONのみ）：
{
  "type": "質問(顧客)",
  "creator": "Z3131339",
  "createdDate": "2013/12/27 10:50:17",
  "completedDate": "2013/12/27 13:25:05",
  "lastUpdater": "Z3191310",
  "lastUpdatedDate": "2013/12/27 13:25:05",
  "status": "作成完了",
  "attachment": "無"
}

注意: 日付時刻は元の形式のまま返してください。システム側でISO 8601形式（YYYY-MM-DDTHH:mm:ss）に正規化されます。`;

      const userPrompt = `以下の情報を解析してください：\n\n${text}`;

      // モデルタイプに応じてAPIを呼び出し
      const isGeminiModel = aiSelectedModel.startsWith('gemini');
      const isClaudeModel = aiSelectedModel.startsWith('claude');
      const isLFM2Model = aiSelectedModel === 'lfm2-8b-a1b-q4-k-m' || 
                          aiSelectedModel.includes('LFM2') || 
                          aiSelectedModel.includes('lfm2') ||
                          aiSelectedModel.endsWith('.gguf');
      const isOllamaModel = !aiSelectedModel.startsWith('gpt') && 
                           !isGeminiModel && 
                           !isClaudeModel && 
                           !isLFM2Model;

      let parsed: QAInfo = {};

      if (isGeminiModel || aiModelType === 'gemini') {
        const { callGeminiAPI } = await import('@/components/AIAssistantPanel/hooks/useAIChat');
        const result = await callGeminiAPI(aiSelectedModel, [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt }
        ]);
        
        const content = result.text?.trim() || '';
        const jsonMatch = content.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          parsed = JSON.parse(jsonMatch[0]);
        } else {
          throw new Error('JSON形式の応答が見つかりませんでした');
        }
      } else if (isClaudeModel || aiModelType === 'claude') {
        const { callClaudeAPI } = await import('@/components/AIAssistantPanel/hooks/useAIChat');
        const result = await callClaudeAPI(aiSelectedModel, [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt }
        ]);
        
        const content = result.text?.trim() || '';
        const jsonMatch = content.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          parsed = JSON.parse(jsonMatch[0]);
        } else {
          throw new Error('JSON形式の応答が見つかりませんでした');
        }
      } else if (isLFM2Model || aiModelType === 'local-lfm') {
        const { getModelConfig, getProviderForModel } = await import('@/lib/localModel/router');
        const modelConfig = getModelConfig(aiSelectedModel);
        const provider = getProviderForModel(modelConfig);
        
        const chatMessages = [
          { role: 'system' as const, content: systemPrompt },
          { role: 'user' as const, content: userPrompt }
        ];
        
        const result = await provider.chat(chatMessages, {
          model: modelConfig.id,
          temperature: 0.3,
          maxTokens: 2000,
        });
        
        const content = result.text?.trim() || '';
        const jsonMatch = content.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          parsed = JSON.parse(jsonMatch[0]);
        } else {
          throw new Error('JSON形式の応答が見つかりませんでした');
        }
      } else if (isOllamaModel || aiModelType === 'local') {
        const apiUrl = process.env.NEXT_PUBLIC_OLLAMA_API_URL || 'http://localhost:11434/api/chat';
        const response = await fetch(apiUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            model: aiSelectedModel,
            messages: [
              { role: 'system', content: systemPrompt },
              { role: 'user', content: userPrompt }
            ],
            stream: false,
            options: {
              temperature: 0.3,
            },
          }),
        });

        if (!response.ok) {
          const errorText = await response.text().catch(() => 'Unknown error');
          throw new Error(`Ollama APIエラー: ${response.status} ${response.statusText}. ${errorText}`);
        }

        const data = await response.json();
        const content = data.message?.content?.trim() || '';
        const jsonMatch = content.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          parsed = JSON.parse(jsonMatch[0]);
        } else {
          throw new Error('JSON形式の応答が見つかりませんでした');
        }
      } else {
        // OpenAI APIを使用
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

        // 一部のモデル（例：gpt-4o-mini、gpt-5-mini）はtemperatureをサポートしていないため、
        // モデル名に基づいて条件分岐
        const supportsTemperature = !aiSelectedModel.includes('gpt-4o-mini') && 
                                   !aiSelectedModel.includes('gpt-5-mini') &&
                                   !aiSelectedModel.includes('o1');
        
        const requestBody: any = {
          model: aiSelectedModel,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt }
          ],
          response_format: { type: 'json_object' },
        };
        
        // temperatureをサポートするモデルのみに追加
        if (supportsTemperature) {
          requestBody.temperature = 0.3;
        }

        const response = await fetch('https://api.openai.com/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${apiKey}`,
          },
          body: JSON.stringify(requestBody),
        });

        if (!response.ok) {
          const errorData = await response.json().catch(() => ({ error: { message: 'Unknown error' } }));
          throw new Error(`OpenAI APIエラー: ${response.status} ${response.statusText}. ${errorData.error?.message || 'Unknown error'}`);
        }

        const data = await response.json();
        const content = data.choices?.[0]?.message?.content?.trim() || '';
        
        if (content) {
          parsed = JSON.parse(content);
        } else {
          throw new Error('AIからの応答が空でした');
        }
      }

      // 日付時刻フィールドをISO 8601形式に正規化
      if (parsed.createdDate) {
        parsed.createdDate = normalizeDateTime(parsed.createdDate);
      }
      if (parsed.completedDate) {
        parsed.completedDate = normalizeDateTime(parsed.completedDate);
      }
      if (parsed.lastUpdatedDate) {
        parsed.lastUpdatedDate = normalizeDateTime(parsed.lastUpdatedDate);
      }

      return parsed;
    } catch (error: any) {
      console.error('QA情報解析エラー:', error);
      throw error;
    } finally {
      setIsParsing(false);
    }
  };

  return {
    isParsing,
    parseQAInfo,
  };
}

