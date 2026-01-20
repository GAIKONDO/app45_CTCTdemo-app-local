'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { getAvailableOllamaModels } from '@/lib/pageGeneration';
import { getAvailableLFM2Models } from '@/lib/localModel/getAvailableLFM2Models';
import { GPT_MODELS, GEMINI_MODELS, CLAUDE_MODELS } from '@/components/AIAssistantPanel/constants';

type ModelType = 'gpt' | 'local' | 'local-lfm' | 'gemini' | 'claude';

interface AddIncidentLogModalProps {
  isOpen: boolean;
  newIncidentLogId: string;
  newIncidentLogTitle: string;
  newIncidentLogDescription: string;
  newIncidentLogServiceRequestNumber: string;
  newIncidentLogProblemSummary: string;
  newIncidentLogResponsibleGroup: string;
  newIncidentLogResponsiblePerson: string;
  newIncidentLogResponsiblePersonNumber: string;
  newIncidentLogStatus: string;
  newIncidentLogCategory1: string;
  newIncidentLogCategory2: string;
  newIncidentLogCategory3: string;
  savingIncidentLog: boolean;
  onClose: () => void;
  onSave: () => void;
  onTitleChange: (title: string) => void;
  onDescriptionChange: (description: string) => void;
  onServiceRequestNumberChange: (value: string) => void;
  onProblemSummaryChange: (value: string) => void;
  onResponsibleGroupChange: (value: string) => void;
  onResponsiblePersonChange: (value: string) => void;
  onResponsiblePersonNumberChange: (value: string) => void;
  onStatusChange: (value: string) => void;
  onCategory1Change: (value: string) => void;
  onCategory2Change: (value: string) => void;
  onCategory3Change: (value: string) => void;
}

export default function AddIncidentLogModal({
  isOpen,
  newIncidentLogId,
  newIncidentLogTitle,
  newIncidentLogDescription,
  newIncidentLogServiceRequestNumber,
  newIncidentLogProblemSummary,
  newIncidentLogResponsibleGroup,
  newIncidentLogResponsiblePerson,
  newIncidentLogResponsiblePersonNumber,
  newIncidentLogStatus,
  newIncidentLogCategory1,
  newIncidentLogCategory2,
  newIncidentLogCategory3,
  savingIncidentLog,
  onClose,
  onSave,
  onTitleChange,
  onDescriptionChange,
  onServiceRequestNumberChange,
  onProblemSummaryChange,
  onResponsibleGroupChange,
  onResponsiblePersonChange,
  onResponsiblePersonNumberChange,
  onStatusChange,
  onCategory1Change,
  onCategory2Change,
  onCategory3Change,
}: AddIncidentLogModalProps) {
  const [aiInputText, setAiInputText] = useState('');
  const [isAIParsing, setIsAIParsing] = useState(false);
  const [showAIParseSection, setShowAIParseSection] = useState(false);
  const [lfm2ServerError, setLfm2ServerError] = useState<string | null>(null);
  
  // AIモデル選択関連
  const [aiModelType, setAiModelType] = useState<ModelType>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('aiParseModelType');
      return (saved as ModelType) || 'gpt';
    }
    return 'gpt';
  });
  const [aiSelectedModel, setAiSelectedModel] = useState(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('aiParseSelectedModel');
      return saved || 'gpt-5-mini';
    }
    return 'gpt-5-mini';
  });
  const [aiLocalModels, setAiLocalModels] = useState<Array<{ value: string; label: string }>>([]);
  const [aiLfm2Models, setAiLfm2Models] = useState<Array<{ value: string; label: string }>>([]);
  const [loadingAiLocalModels, setLoadingAiLocalModels] = useState(false);
  const [loadingAiLfm2Models, setLoadingAiLfm2Models] = useState(false);
  const lfm2ModelsLoadedRef = useRef(false); // LFM2モデルの読み込み済みフラグ

  const availableAiModels = 
    aiModelType === 'gpt' ? GPT_MODELS.map(m => ({ value: m.value, label: m.label })) :
    aiModelType === 'gemini' ? GEMINI_MODELS.map(m => ({ value: m.value, label: m.label })) :
    aiModelType === 'claude' ? CLAUDE_MODELS.map(m => ({ value: m.value, label: m.label })) :
    aiModelType === 'local-lfm' ? aiLfm2Models :
    aiLocalModels;

  // ローカルモデル（Ollama）を読み込む
  const loadAiLocalModels = useCallback(async () => {
    setLoadingAiLocalModels(true);
    try {
      const models = await getAvailableOllamaModels();
      if (models.length > 0) {
        const formattedModels = models.map(model => {
          let label = model.name;
          if (model.name.includes(':')) {
            const [name, tag] = model.name.split(':');
            const formattedName = name.charAt(0).toUpperCase() + name.slice(1);
            const spacedName = formattedName.replace(/([a-z])(\d)/g, '$1 $2');
            if (tag === 'latest') {
              label = `${spacedName} (Latest)`;
            } else {
              const formattedTag = tag.replace(/(\d)([a-z])/g, (match, num, letter) => `${num}${letter.toUpperCase()}`);
              label = `${spacedName} ${formattedTag}`;
            }
          } else {
            label = model.name.charAt(0).toUpperCase() + model.name.slice(1);
          }
          return { value: model.name, label };
        });
        setAiLocalModels(formattedModels);
        if (formattedModels.length > 0 && !aiSelectedModel.startsWith('gpt') && !aiSelectedModel.startsWith('gemini') && !aiSelectedModel.startsWith('claude')) {
          setAiSelectedModel(formattedModels[0].value);
        }
      } else {
        setAiLocalModels([]);
      }
    } catch (error) {
      console.error('ローカルモデルの取得エラー:', error);
      setAiLocalModels([]);
    } finally {
      setLoadingAiLocalModels(false);
    }
  }, [aiSelectedModel]);

  // LFM2モデルを読み込む
  const loadAiLfm2Models = useCallback(async () => {
    if (lfm2ModelsLoadedRef.current || loadingAiLfm2Models) {
      return; // 既に読み込み済みまたは読み込み中の場合はスキップ
    }
    setLoadingAiLfm2Models(true);
    try {
      const models = await getAvailableLFM2Models();
      if (models.length > 0) {
        const formattedModels = models.map(model => ({
          value: model.model,
          label: model.name,
        }));
        setAiLfm2Models(formattedModels);
        lfm2ModelsLoadedRef.current = true; // 読み込み済みフラグを設定
        if (formattedModels.length > 0 && !aiSelectedModel.startsWith('gpt') && !aiSelectedModel.startsWith('gemini') && !aiSelectedModel.startsWith('claude')) {
          setAiSelectedModel(formattedModels[0].value);
        }
      } else {
        setAiLfm2Models([]);
        lfm2ModelsLoadedRef.current = true; // エラーでも読み込み済みとしてマーク（無限ループを防ぐ）
      }
    } catch (error) {
      console.error('LFM2モデルの取得エラー:', error);
      setAiLfm2Models([]);
      lfm2ModelsLoadedRef.current = true; // エラーでも読み込み済みとしてマーク（無限ループを防ぐ）
    } finally {
      setLoadingAiLfm2Models(false);
    }
  }, [aiSelectedModel, loadingAiLfm2Models]);

  // モデルタイプに応じてモデルを読み込む
  useEffect(() => {
    if (aiModelType === 'local' && showAIParseSection) {
      loadAiLocalModels();
    } else if (aiModelType === 'local-lfm') {
      // local-lfmの場合は、showAIParseSectionに関係なくモデルを読み込む
      // （モーダルが開かれた時点で既にlocal-lfmが選択されている場合や、ユーザーがlocal-lfmに変更した場合に対応）
      if (!lfm2ModelsLoadedRef.current) {
        loadAiLfm2Models();
      }
    }
  }, [aiModelType, showAIParseSection, loadAiLocalModels, loadAiLfm2Models]);
  
  // モーダルが開かれた時点で、aiModelTypeがlocal-lfmの場合はモデルを読み込む
  useEffect(() => {
    if (isOpen && aiModelType === 'local-lfm' && !lfm2ModelsLoadedRef.current) {
      loadAiLfm2Models();
    }
  }, [isOpen, aiModelType, loadAiLfm2Models]);
  
  // モーダルが閉じられた時にフラグをリセット（次回開いた時に再読み込みできるように）
  useEffect(() => {
    if (!isOpen) {
      lfm2ModelsLoadedRef.current = false;
      setShowAIParseSection(false); // モーダルを閉じたときにAIセクションも閉じる
    } else {
      // モーダルが開いたときにAI自動入力セクションを開いた状態にする
      setShowAIParseSection(true);
    }
  }, [isOpen]);

  // モデルタイプが変更されたら、デフォルトモデルを設定
  useEffect(() => {
    if (aiModelType === 'gpt') {
      setAiSelectedModel('gpt-5-mini');
    } else if (aiModelType === 'gemini') {
      setAiSelectedModel(GEMINI_MODELS[0].value);
    } else if (aiModelType === 'claude') {
      setAiSelectedModel(CLAUDE_MODELS[0].value);
    } else if (aiModelType === 'local' && aiLocalModels.length > 0) {
      setAiSelectedModel(aiLocalModels[0].value);
    } else if (aiModelType === 'local-lfm' && aiLfm2Models.length > 0) {
      setAiSelectedModel(aiLfm2Models[0].value);
    }
  }, [aiModelType, aiLocalModels, aiLfm2Models]);

  // モデルタイプとモデル選択の変更を保存
  useEffect(() => {
    if (aiModelType) {
      localStorage.setItem('aiParseModelType', aiModelType);
    }
  }, [aiModelType]);
  
  useEffect(() => {
    if (aiSelectedModel) {
      localStorage.setItem('aiParseSelectedModel', aiSelectedModel);
    }
  }, [aiSelectedModel]);

  // AIで情報を解析して自動入力
  const handleAIParse = async () => {
    if (!aiInputText.trim()) {
      alert('情報を入力してください');
      return;
    }

    setIsAIParsing(true);
    try {
      const systemPrompt = `あなたは障害ログ情報を解析するアシスタントです。提供された情報から以下のフィールドを抽出して、必ずJSON形式のみで返してください。他のテキストは一切含めないでください。

抽出するフィールド：
- serviceRequestNumber: サービス要求番号
- problemSummary: 問題要約
- responsibleGroup: 担当グループ
- responsiblePerson: 担当者名（番号を除く）
- responsiblePersonNumber: 担当者番号（括弧内の数字）
- status: ステータス
- category1: 製品情報のカテゴリ１
- category2: 製品情報のカテゴリ２
- category3: 製品情報のカテゴリ３

返す形式（JSONのみ）：
{
  "serviceRequestNumber": "2242316778",
  "problemSummary": "Java heap space エラー",
  "responsibleGroup": "Tableauグループ",
  "responsiblePerson": "四井　五郎",
  "responsiblePersonNumber": "3191310",
  "status": "クローズ",
  "category1": "Tableau",
  "category2": "DeskTop",
  "category3": ""
}`;

      const userPrompt = `以下の情報を解析してください：\n\n${aiInputText}`;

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

      if (isGeminiModel || aiModelType === 'gemini') {
        // Gemini APIを使用
        const { callGeminiAPI } = await import('@/components/AIAssistantPanel/hooks/useAIChat');
        const result = await callGeminiAPI(aiSelectedModel, [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt }
        ]);
        
        const content = result.text?.trim() || '';
        
        // JSONを抽出
        const jsonMatch = content.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          const parsed = JSON.parse(jsonMatch[0]);
          onServiceRequestNumberChange(parsed.serviceRequestNumber || '');
          onProblemSummaryChange(parsed.problemSummary || '');
          // 問題要約があればタイトルにも設定
          if (parsed.problemSummary) {
            onTitleChange(parsed.problemSummary);
          }
          onResponsibleGroupChange(parsed.responsibleGroup || '');
          onResponsiblePersonChange(parsed.responsiblePerson || '');
          onResponsiblePersonNumberChange(parsed.responsiblePersonNumber || '');
          onStatusChange(parsed.status || '');
          onCategory1Change(parsed.category1 || '');
          onCategory2Change(parsed.category2 || '');
          onCategory3Change(parsed.category3 || '');
          setAiInputText('');
          setShowAIParseSection(false);
          alert('AIで自動入力しました');
        } else {
          throw new Error('JSON形式の応答が見つかりませんでした');
        }
      } else if (isClaudeModel || aiModelType === 'claude') {
        // Claude APIを使用
        const { callClaudeAPI } = await import('@/components/AIAssistantPanel/hooks/useAIChat');
        const result = await callClaudeAPI(aiSelectedModel, [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt }
        ]);
        
        const content = result.text?.trim() || '';
        
        // JSONを抽出
        const jsonMatch = content.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          const parsed = JSON.parse(jsonMatch[0]);
          onServiceRequestNumberChange(parsed.serviceRequestNumber || '');
          onProblemSummaryChange(parsed.problemSummary || '');
          // 問題要約があればタイトルにも設定
          if (parsed.problemSummary) {
            onTitleChange(parsed.problemSummary);
          }
          onResponsibleGroupChange(parsed.responsibleGroup || '');
          onResponsiblePersonChange(parsed.responsiblePerson || '');
          onResponsiblePersonNumberChange(parsed.responsiblePersonNumber || '');
          onStatusChange(parsed.status || '');
          onCategory1Change(parsed.category1 || '');
          onCategory2Change(parsed.category2 || '');
          onCategory3Change(parsed.category3 || '');
          setAiInputText('');
          setShowAIParseSection(false);
          alert('AIで自動入力しました');
        } else {
          throw new Error('JSON形式の応答が見つかりませんでした');
        }
      } else if (isLFM2Model || aiModelType === 'local-lfm') {
        // LFM2モデル（LlamaCpp Server）を使用
        try {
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
          
          if (!content) {
            throw new Error('LFM2サーバーからの応答が空でした。サーバーが正しく起動しているか確認してください。');
          }
          
          // JSONを抽出
          const jsonMatch = content.match(/\{[\s\S]*\}/);
          if (jsonMatch) {
            try {
              const parsed = JSON.parse(jsonMatch[0]);
              onServiceRequestNumberChange(parsed.serviceRequestNumber || '');
              onProblemSummaryChange(parsed.problemSummary || '');
              // 問題要約があればタイトルにも設定
              if (parsed.problemSummary) {
                onTitleChange(parsed.problemSummary);
              }
              onResponsibleGroupChange(parsed.responsibleGroup || '');
              onResponsiblePersonChange(parsed.responsiblePerson || '');
              onResponsiblePersonNumberChange(parsed.responsiblePersonNumber || '');
              onStatusChange(parsed.status || '');
              onCategory1Change(parsed.category1 || '');
              onCategory2Change(parsed.category2 || '');
              onCategory3Change(parsed.category3 || '');
              setAiInputText('');
              setShowAIParseSection(false);
              alert('AIで自動入力しました');
            } catch (parseError: any) {
              console.error('JSON解析エラー:', parseError, 'Content:', content);
              throw new Error(`JSON形式の解析に失敗しました: ${parseError.message || '不明なエラー'}\n\n応答内容: ${content.substring(0, 200)}`);
            }
          } else {
            throw new Error(`JSON形式の応答が見つかりませんでした。\n\n応答内容: ${content.substring(0, 200)}`);
          }
        } catch (lfmError: any) {
          // LFM2固有のエラーメッセージを改善
          if (lfmError.message?.includes('接続できませんでした') || lfmError.message?.includes('fetch')) {
            throw new Error(`LFM2サーバーに接続できませんでした。\n\nサーバーが起動しているか確認してください。\n\nエラー詳細: ${lfmError.message}`);
          }
          throw lfmError;
        }
      } else if (isOllamaModel || aiModelType === 'local') {
        // Ollama APIを呼び出し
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
        
        // JSONを抽出
        const jsonMatch = content.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          const parsed = JSON.parse(jsonMatch[0]);
          onServiceRequestNumberChange(parsed.serviceRequestNumber || '');
          onProblemSummaryChange(parsed.problemSummary || '');
          // 問題要約があればタイトルにも設定
          if (parsed.problemSummary) {
            onTitleChange(parsed.problemSummary);
          }
          onResponsibleGroupChange(parsed.responsibleGroup || '');
          onResponsiblePersonChange(parsed.responsiblePerson || '');
          onResponsiblePersonNumberChange(parsed.responsiblePersonNumber || '');
          onStatusChange(parsed.status || '');
          onCategory1Change(parsed.category1 || '');
          onCategory2Change(parsed.category2 || '');
          onCategory3Change(parsed.category3 || '');
          setAiInputText('');
          setShowAIParseSection(false);
          alert('AIで自動入力しました');
        } else {
          throw new Error('JSON形式の応答が見つかりませんでした');
        }
      } else {
        // OpenAI APIを使用
        // APIキーを取得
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

        // 一部のモデル（例：gpt-4o-mini、gpt-5-mini、o1）はtemperatureをサポートしていないため、
        // モデル名に基づいて条件分岐
        const supportsTemperature = !aiSelectedModel.includes('gpt-4o-mini') && 
                                   !aiSelectedModel.includes('gpt-5-mini') &&
                                   !aiSelectedModel.includes('gpt-5-nano') &&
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
          const parsed = JSON.parse(content);
          onServiceRequestNumberChange(parsed.serviceRequestNumber || '');
          onProblemSummaryChange(parsed.problemSummary || '');
          // 問題要約があればタイトルにも設定
          if (parsed.problemSummary) {
            onTitleChange(parsed.problemSummary);
          }
          onResponsibleGroupChange(parsed.responsibleGroup || '');
          onResponsiblePersonChange(parsed.responsiblePerson || '');
          onResponsiblePersonNumberChange(parsed.responsiblePersonNumber || '');
          onStatusChange(parsed.status || '');
          onCategory1Change(parsed.category1 || '');
          onCategory2Change(parsed.category2 || '');
          onCategory3Change(parsed.category3 || '');
          setAiInputText('');
          setShowAIParseSection(false);
          alert('AIで自動入力しました');
        } else {
          throw new Error('AIからの応答が空でした');
        }
      }
    } catch (error: any) {
      console.error('AI解析エラー:', error);
      
      // LFM2サーバー接続エラーの場合、詳細なメッセージと対処法を表示
      if (error.message?.includes('LlamaCpp Server') || error.message?.includes('接続に失敗') || error.message?.includes('Load failed')) {
        const { getLfmApiUrls } = await import('@/lib/localModel/lfmUrl');
        const apiUrls = getLfmApiUrls();
        
        const errorMessage = `LFM2サーバーに接続できませんでした。

サーバーURL: ${apiUrls.join(', ')}

考えられる原因:
1. LFM2サーバーが起動していない
2. サーバーが別のポートで起動している
3. ネットワーク接続の問題

対処法:
1. 「🚀 LFM2サーバーを起動」ボタンをクリックしてサーバーを起動してください
2. または、ターミナルで以下を実行してください:
   cd /Users/gaikondo/Desktop/test-app/app50_LFM2
   ./ai/bin/run_lfm2_server.sh ./ai/models/LFM2-8B-A1B-Q4_K_M.gguf

3. サーバーが起動したら、数秒待ってから再度お試しください。`;

        // サーバー起動ボタン付きの確認ダイアログを表示
        const shouldStartServer = confirm(errorMessage + '\n\nサーバーを起動しますか？');
        if (shouldStartServer) {
          try {
            const { invoke } = await import('@tauri-apps/api/core');
            await invoke('start_lfm2_server');
            alert('LFM2サーバーを起動しました。新しいターミナルウィンドウでサーバーが実行されます。\n\n数秒待ってから、再度AI解析をお試しください。');
          } catch (startError: any) {
            console.error('LFM2サーバーの起動エラー:', startError);
            alert(`サーバーの起動に失敗しました: ${startError.message || startError}\n\n手動でターミナルから起動してください。`);
          }
        }
      } else {
        alert(`AI解析に失敗しました: ${error.message || '不明なエラー'}`);
      }
    } finally {
      setIsAIParsing(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: 'rgba(0, 0, 0, 0.6)',
        backdropFilter: 'blur(4px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 1000,
      }}
      onClick={() => {
        if (!savingIncidentLog) {
          onClose();
        }
      }}
    >
      <div
        style={{
          backgroundColor: '#FFFFFF',
          borderRadius: '16px',
          padding: '32px',
          width: '90%',
          maxWidth: '1120px',
          maxHeight: '85vh',
          overflowY: 'auto',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25), 0 0 0 1px rgba(0, 0, 0, 0.05)',
          position: 'relative',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* ヘッダー */}
        <div style={{ marginBottom: '28px', paddingBottom: '20px', borderBottom: '2px solid #F3F4F6' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div>
              <h3 style={{ 
                margin: 0, 
                fontSize: '24px', 
                fontWeight: '700', 
                color: '#111827',
              }}>
                新しい障害ログを追加
              </h3>
              <p style={{ 
                margin: '8px 0 0 0', 
                fontSize: '14px', 
                color: '#6B7280',
              }}>
                障害ログの情報を入力してください
              </p>
            </div>
            <button
              onClick={() => setShowAIParseSection(!showAIParseSection)}
              disabled={savingIncidentLog}
              style={{
                padding: '8px 16px',
                backgroundColor: showAIParseSection ? '#3B82F6' : '#F3F4F6',
                color: showAIParseSection ? '#FFFFFF' : '#374151',
                border: 'none',
                borderRadius: '8px',
                fontSize: '13px',
                fontWeight: '500',
                cursor: savingIncidentLog ? 'not-allowed' : 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                opacity: savingIncidentLog ? 0.5 : 1,
              }}
            >
              <span>🤖</span>
              <span>AIで自動入力</span>
            </button>
          </div>
        </div>

        {/* AI自動入力セクション */}
        {showAIParseSection && (
          <div style={{ 
            marginBottom: '24px', 
            padding: '16px', 
            backgroundColor: '#F0F9FF', 
            borderRadius: '12px', 
            border: '1px solid #BAE6FD',
          }}>
            <label style={{ 
              display: 'block', 
              marginBottom: '12px', 
              fontSize: '14px', 
              fontWeight: '600', 
              color: '#1E40AF',
            }}>
              AIで自動入力（情報を貼り付けてください）
            </label>

            {/* AIモデル選択 */}
            <div style={{ marginBottom: '16px', padding: '12px', backgroundColor: '#FFFFFF', borderRadius: '8px', border: '1px solid #BAE6FD' }}>
              <label style={{ display: 'block', marginBottom: '8px', fontWeight: '600', color: '#374151', fontSize: '13px' }}>
                AIモデル選択
              </label>
              
              {/* モデルタイプ選択 */}
              <div style={{ marginBottom: '8px' }}>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  {(['gpt', 'gemini', 'claude', 'local', 'local-lfm'] as const).map((type) => (
                    <label
                      key={type}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '6px',
                        padding: '6px 12px',
                        border: `2px solid ${aiModelType === type ? '#3B82F6' : '#D1D5DB'}`,
                        borderRadius: '6px',
                        backgroundColor: aiModelType === type ? '#EFF6FF' : '#FFFFFF',
                        cursor: 'pointer',
                        transition: 'all 0.2s',
                        fontSize: '12px',
                        flex: 1,
                        minWidth: '80px',
                      }}
                    >
                      <input
                        type="radio"
                        name="aiModelType"
                        value={type}
                        checked={aiModelType === type}
                        onChange={(e) => setAiModelType(e.target.value as ModelType)}
                        style={{ cursor: 'pointer' }}
                      />
                      <span>
                        {type === 'gpt' ? 'GPT' : 
                         type === 'gemini' ? 'Gemini' : 
                         type === 'claude' ? 'Claude' : 
                         type === 'local-lfm' ? 'ローカル（LFM）' : 
                         'ローカル'}
                      </span>
                    </label>
                  ))}
                </div>
              </div>
              
              {/* モデル選択 */}
              {(aiModelType === 'local' || aiModelType === 'local-lfm') && (loadingAiLocalModels || loadingAiLfm2Models) && (
                <div style={{ padding: '8px', fontSize: '12px', color: '#6B7280' }}>
                  🔄 利用可能なモデルを取得中...
                </div>
              )}
              {(aiModelType === 'local' || aiModelType === 'local-lfm') && !loadingAiLocalModels && !loadingAiLfm2Models && availableAiModels.length === 0 && (
                <div style={{ 
                  padding: '12px', 
                  fontSize: '12px', 
                  backgroundColor: '#FEF3C7',
                  border: '1px solid #FCD34D',
                  borderRadius: '6px',
                  color: '#92400E',
                }}>
                  <div style={{ marginBottom: '8px', fontWeight: '600' }}>
                    ⚠️ 利用可能な{aiModelType === 'local-lfm' ? 'LFM2' : 'ローカル'}モデルが見つかりませんでした
                  </div>
                  {aiModelType === 'local-lfm' && (
                    <div style={{ marginTop: '8px' }}>
                      <div style={{ marginBottom: '8px', fontSize: '12px', color: '#1F2937' }}>
                        💡 注意: llama-serverが起動していない可能性があります
                      </div>
                      <div style={{ marginBottom: '8px', fontSize: '11px' }}>
                        起動方法:
                      </div>
                      <div style={{ 
                        marginBottom: '8px', 
                        padding: '8px', 
                        backgroundColor: '#FFFFFF',
                        borderRadius: '4px',
                        fontFamily: 'monospace',
                        fontSize: '11px',
                        color: '#1F2937',
                        border: '1px solid #D1D5DB',
                      }}>
                        cd /Users/gaikondo/Desktop/test-app/app50_LFM2<br />
                        ./ai/bin/run_lfm2_server.sh ./ai/models/LFM2-8B-A1B-Q4_K_M.gguf
                      </div>
                      <button
                        onClick={async () => {
                          try {
                            const { invoke } = await import('@tauri-apps/api/core');
                            const result = await invoke('start_lfm2_server');
                            alert('LFM2サーバーを起動しました。新しいターミナルウィンドウでサーバーが実行されます。\n\n数秒待ってから、再度モデルを読み込んでください。');
                            // 数秒後にモデルを再読み込み
                            setTimeout(() => {
                              if (aiModelType === 'local-lfm') {
                                loadAiLfm2Models();
                              }
                            }, 3000);
                          } catch (error: any) {
                            console.error('LFM2サーバーの起動エラー:', error);
                            alert(`LFM2サーバーの起動に失敗しました: ${error.message || error}`);
                          }
                        }}
                        style={{
                          padding: '6px 12px',
                          backgroundColor: '#3B82F6',
                          color: '#FFFFFF',
                          border: 'none',
                          borderRadius: '4px',
                          cursor: 'pointer',
                          fontSize: '11px',
                          fontWeight: '500',
                          transition: 'all 0.2s',
                        }}
                        onMouseEnter={(e) => {
                          e.currentTarget.style.backgroundColor = '#2563EB';
                        }}
                        onMouseLeave={(e) => {
                          e.currentTarget.style.backgroundColor = '#3B82F6';
                        }}
                      >
                        🚀 LFM2サーバーを起動
                      </button>
                    </div>
                  )}
                </div>
              )}
              {availableAiModels.length > 0 && (
                <select
                  value={aiSelectedModel}
                  onChange={(e) => setAiSelectedModel(e.target.value)}
                  disabled={loadingAiLocalModels || loadingAiLfm2Models}
                  style={{
                    width: '100%',
                    padding: '8px 12px',
                    border: '1px solid #D1D5DB',
                    borderRadius: '6px',
                    fontSize: '13px',
                    backgroundColor: '#FFFFFF',
                    color: '#374151',
                    cursor: (loadingAiLocalModels || loadingAiLfm2Models) ? 'not-allowed' : 'pointer',
                  }}
                >
                  {availableAiModels.map((model) => (
                    <option key={model.value} value={model.value}>
                      {model.label}
                    </option>
                  ))}
                </select>
              )}
            </div>
            <textarea
              value={aiInputText}
              onChange={(e) => setAiInputText(e.target.value)}
              placeholder={`例：
サービス要求番号		2242316778
担当グループ		Tableauグループ
ステータス		クローズ
問題要約		Java heap space エラー
担当者		四井　五郎 (3191310)
製品情報
カテゴリ１		Tableau
カテゴリ２		DeskTop
カテゴリ３		`}
              disabled={savingIncidentLog || isAIParsing}
              style={{
                width: '100%',
                padding: '12px 16px',
                border: '2px solid #BAE6FD',
                borderRadius: '10px',
                fontSize: '14px',
                color: '#111827',
                backgroundColor: savingIncidentLog || isAIParsing ? '#F3F4F6' : '#FFFFFF',
                minHeight: '120px',
                resize: 'vertical',
                transition: 'all 0.2s ease',
                outline: 'none',
                boxSizing: 'border-box',
                fontFamily: 'monospace',
              }}
            />
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '12px' }}>
              <button
                onClick={() => {
                  setShowAIParseSection(false);
                  setAiInputText('');
                }}
                disabled={savingIncidentLog || isAIParsing}
                style={{
                  padding: '8px 16px',
                  backgroundColor: '#F3F4F6',
                  color: '#374151',
                  border: 'none',
                  borderRadius: '6px',
                  fontSize: '13px',
                  fontWeight: '500',
                  cursor: savingIncidentLog || isAIParsing ? 'not-allowed' : 'pointer',
                  opacity: savingIncidentLog || isAIParsing ? 0.5 : 1,
                }}
              >
                キャンセル
              </button>
              <button
                onClick={handleAIParse}
                disabled={savingIncidentLog || isAIParsing || !aiInputText.trim()}
                style={{
                  padding: '8px 16px',
                  backgroundColor: isAIParsing || !aiInputText.trim() ? '#9CA3AF' : '#3B82F6',
                  color: '#FFFFFF',
                  border: 'none',
                  borderRadius: '6px',
                  fontSize: '13px',
                  fontWeight: '500',
                  cursor: savingIncidentLog || isAIParsing || !aiInputText.trim() ? 'not-allowed' : 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                }}
              >
                {isAIParsing ? (
                  <>
                    <span>🔄</span>
                    <span>解析中...</span>
                  </>
                ) : (
                  <>
                    <span>✨</span>
                    <span>解析して自動入力</span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}

        {/* ユニークIDセクション */}
        <div style={{ 
          marginBottom: '24px', 
          padding: '16px', 
          backgroundColor: '#F9FAFB',
          borderRadius: '12px', 
          border: '1px solid #E5E7EB',
        }}>
          <label style={{ 
            display: 'block', 
            marginBottom: '8px', 
            fontSize: '12px', 
            fontWeight: '600', 
            color: '#6B7280',
          }}>
            ユニークID
          </label>
          <div style={{ 
            fontSize: '14px', 
            fontFamily: 'ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, "Liberation Mono", monospace', 
            color: '#111827', 
            fontWeight: '600',
            wordBreak: 'break-all',
          }}>
            {newIncidentLogId || '生成中...'}
          </div>
        </div>

        {/* 情報入力テーブル */}
        <div style={{ marginBottom: '32px' }}>
          <table
            style={{
              width: '100%',
              borderCollapse: 'collapse',
              border: '1px solid #E5E7EB',
              borderRadius: '10px',
              overflow: 'hidden',
              backgroundColor: '#FFFFFF',
            }}
          >
            <tbody>
              {/* タイトル */}
              <tr style={{ borderBottom: '1px solid #E5E7EB' }}>
                <td
                  style={{
                    padding: '16px',
                    width: '200px',
                    backgroundColor: '#F9FAFB',
                    borderRight: '1px solid #E5E7EB',
                    fontSize: '14px',
                    fontWeight: '600',
                    color: '#374151',
                    verticalAlign: 'top',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center' }}>
                    <span>タイトル（問題要約）</span>
                    <span style={{ marginLeft: '6px', color: '#EF4444', fontSize: '16px' }}>*</span>
                  </div>
                </td>
                <td style={{ padding: '16px' }}>
                  <input
                    type="text"
                    value={newIncidentLogTitle}
                    onChange={(e) => onTitleChange(e.target.value)}
                    placeholder="障害ログのタイトルを入力"
                    autoFocus
                    disabled={savingIncidentLog}
                    style={{
                      width: '100%',
                      padding: '12px 16px',
                      border: '2px solid #E5E7EB',
                      borderRadius: '8px',
                      fontSize: '15px',
                      color: '#111827',
                      backgroundColor: savingIncidentLog ? '#F3F4F6' : '#FFFFFF',
                      transition: 'all 0.2s ease',
                      outline: 'none',
                      boxSizing: 'border-box',
                    }}
                    onFocus={(e) => {
                      if (!savingIncidentLog) {
                        e.target.style.borderColor = 'var(--color-primary)';
                        e.target.style.boxShadow = '0 0 0 3px rgba(59, 130, 246, 0.1)';
                      }
                    }}
                    onBlur={(e) => {
                      e.target.style.borderColor = '#E5E7EB';
                      e.target.style.boxShadow = 'none';
                    }}
                  />
                </td>
              </tr>

              {/* サービス要求 */}
              <tr style={{ borderBottom: '1px solid #E5E7EB' }}>
                <td
                  style={{
                    padding: '16px',
                    width: '200px',
                    backgroundColor: '#F9FAFB',
                    borderRight: '1px solid #E5E7EB',
                    fontSize: '14px',
                    fontWeight: '600',
                    color: '#374151',
                    verticalAlign: 'top',
                  }}
                >
                  サービス要求
                </td>
                <td style={{ padding: '16px' }}>
                  <input
                    type="text"
                    value={newIncidentLogServiceRequestNumber}
                    onChange={(e) => onServiceRequestNumberChange(e.target.value)}
                    placeholder="サービス要求番号を入力（任意）"
                    disabled={savingIncidentLog}
                    style={{
                      width: '100%',
                      padding: '12px 16px',
                      border: '2px solid #E5E7EB',
                      borderRadius: '8px',
                      fontSize: '15px',
                      color: '#111827',
                      backgroundColor: savingIncidentLog ? '#F3F4F6' : '#FFFFFF',
                      transition: 'all 0.2s ease',
                      outline: 'none',
                      boxSizing: 'border-box',
                    }}
                    onFocus={(e) => {
                      if (!savingIncidentLog) {
                        e.target.style.borderColor = 'var(--color-primary)';
                        e.target.style.boxShadow = '0 0 0 3px rgba(59, 130, 246, 0.1)';
                      }
                    }}
                    onBlur={(e) => {
                      e.target.style.borderColor = '#E5E7EB';
                      e.target.style.boxShadow = 'none';
                    }}
                  />
                </td>
              </tr>

              {/* 担当者グループ */}
              <tr style={{ borderBottom: '1px solid #E5E7EB' }}>
                <td
                  style={{
                    padding: '16px',
                    width: '200px',
                    backgroundColor: '#F9FAFB',
                    borderRight: '1px solid #E5E7EB',
                    fontSize: '14px',
                    fontWeight: '600',
                    color: '#374151',
                    verticalAlign: 'top',
                  }}
                >
                  担当者グループ
                </td>
                <td style={{ padding: '16px' }}>
                  <input
                    type="text"
                    value={newIncidentLogResponsibleGroup}
                    onChange={(e) => onResponsibleGroupChange(e.target.value)}
                    placeholder="担当者グループを入力（任意）"
                    disabled={savingIncidentLog}
                    style={{
                      width: '100%',
                      padding: '12px 16px',
                      border: '2px solid #E5E7EB',
                      borderRadius: '8px',
                      fontSize: '15px',
                      color: '#111827',
                      backgroundColor: savingIncidentLog ? '#F3F4F6' : '#FFFFFF',
                      transition: 'all 0.2s ease',
                      outline: 'none',
                      boxSizing: 'border-box',
                    }}
                    onFocus={(e) => {
                      if (!savingIncidentLog) {
                        e.target.style.borderColor = 'var(--color-primary)';
                        e.target.style.boxShadow = '0 0 0 3px rgba(59, 130, 246, 0.1)';
                      }
                    }}
                    onBlur={(e) => {
                      e.target.style.borderColor = '#E5E7EB';
                      e.target.style.boxShadow = 'none';
                    }}
                  />
                </td>
              </tr>

              {/* 担当者 */}
              <tr style={{ borderBottom: '1px solid #E5E7EB' }}>
                <td
                  style={{
                    padding: '16px',
                    width: '200px',
                    backgroundColor: '#F9FAFB',
                    borderRight: '1px solid #E5E7EB',
                    fontSize: '14px',
                    fontWeight: '600',
                    color: '#374151',
                    verticalAlign: 'top',
                  }}
                >
                  担当者
                </td>
                <td style={{ padding: '16px' }}>
                  <input
                    type="text"
                    value={newIncidentLogResponsiblePerson}
                    onChange={(e) => onResponsiblePersonChange(e.target.value)}
                    placeholder="担当者を入力（任意）"
                    disabled={savingIncidentLog}
                    style={{
                      width: '100%',
                      padding: '12px 16px',
                      border: '2px solid #E5E7EB',
                      borderRadius: '8px',
                      fontSize: '15px',
                      color: '#111827',
                      backgroundColor: savingIncidentLog ? '#F3F4F6' : '#FFFFFF',
                      transition: 'all 0.2s ease',
                      outline: 'none',
                      boxSizing: 'border-box',
                    }}
                    onFocus={(e) => {
                      if (!savingIncidentLog) {
                        e.target.style.borderColor = 'var(--color-primary)';
                        e.target.style.boxShadow = '0 0 0 3px rgba(59, 130, 246, 0.1)';
                      }
                    }}
                    onBlur={(e) => {
                      e.target.style.borderColor = '#E5E7EB';
                      e.target.style.boxShadow = 'none';
                    }}
                  />
                </td>
              </tr>

              {/* 担当者番号 */}
              <tr style={{ borderBottom: '1px solid #E5E7EB' }}>
                <td
                  style={{
                    padding: '16px',
                    width: '200px',
                    backgroundColor: '#F9FAFB',
                    borderRight: '1px solid #E5E7EB',
                    fontSize: '14px',
                    fontWeight: '600',
                    color: '#374151',
                    verticalAlign: 'top',
                  }}
                >
                  担当者番号
                </td>
                <td style={{ padding: '16px' }}>
                  <input
                    type="text"
                    value={newIncidentLogResponsiblePersonNumber}
                    onChange={(e) => onResponsiblePersonNumberChange(e.target.value)}
                    placeholder="担当者番号を入力（任意）"
                    disabled={savingIncidentLog}
                    style={{
                      width: '100%',
                      padding: '12px 16px',
                      border: '2px solid #E5E7EB',
                      borderRadius: '8px',
                      fontSize: '15px',
                      color: '#111827',
                      backgroundColor: savingIncidentLog ? '#F3F4F6' : '#FFFFFF',
                      transition: 'all 0.2s ease',
                      outline: 'none',
                      boxSizing: 'border-box',
                    }}
                    onFocus={(e) => {
                      if (!savingIncidentLog) {
                        e.target.style.borderColor = 'var(--color-primary)';
                        e.target.style.boxShadow = '0 0 0 3px rgba(59, 130, 246, 0.1)';
                      }
                    }}
                    onBlur={(e) => {
                      e.target.style.borderColor = '#E5E7EB';
                      e.target.style.boxShadow = 'none';
                    }}
                  />
                </td>
              </tr>

              {/* ステータス */}
              <tr style={{ borderBottom: '1px solid #E5E7EB' }}>
                <td
                  style={{
                    padding: '16px',
                    width: '200px',
                    backgroundColor: '#F9FAFB',
                    borderRight: '1px solid #E5E7EB',
                    fontSize: '14px',
                    fontWeight: '600',
                    color: '#374151',
                    verticalAlign: 'top',
                  }}
                >
                  ステータス
                </td>
                <td style={{ padding: '16px' }}>
                  <input
                    type="text"
                    value={newIncidentLogStatus}
                    onChange={(e) => onStatusChange(e.target.value)}
                    placeholder="ステータスを入力（任意）"
                    disabled={savingIncidentLog}
                    style={{
                      width: '100%',
                      padding: '12px 16px',
                      border: '2px solid #E5E7EB',
                      borderRadius: '8px',
                      fontSize: '15px',
                      color: '#111827',
                      backgroundColor: savingIncidentLog ? '#F3F4F6' : '#FFFFFF',
                      transition: 'all 0.2s ease',
                      outline: 'none',
                      boxSizing: 'border-box',
                    }}
                    onFocus={(e) => {
                      if (!savingIncidentLog) {
                        e.target.style.borderColor = 'var(--color-primary)';
                        e.target.style.boxShadow = '0 0 0 3px rgba(59, 130, 246, 0.1)';
                      }
                    }}
                    onBlur={(e) => {
                      e.target.style.borderColor = '#E5E7EB';
                      e.target.style.boxShadow = 'none';
                    }}
                  />
                </td>
              </tr>

              {/* 製品情報：カテゴリ１ */}
              <tr style={{ borderBottom: '1px solid #E5E7EB' }}>
                <td
                  style={{
                    padding: '16px',
                    width: '200px',
                    backgroundColor: '#F9FAFB',
                    borderRight: '1px solid #E5E7EB',
                    fontSize: '14px',
                    fontWeight: '600',
                    color: '#374151',
                    verticalAlign: 'top',
                  }}
                >
                  製品情報：カテゴリ１
                </td>
                <td style={{ padding: '16px' }}>
                  <input
                    type="text"
                    value={newIncidentLogCategory1}
                    onChange={(e) => onCategory1Change(e.target.value)}
                    placeholder="カテゴリ１を入力（任意）"
                    disabled={savingIncidentLog}
                    style={{
                      width: '100%',
                      padding: '12px 16px',
                      border: '2px solid #E5E7EB',
                      borderRadius: '8px',
                      fontSize: '15px',
                      color: '#111827',
                      backgroundColor: savingIncidentLog ? '#F3F4F6' : '#FFFFFF',
                      transition: 'all 0.2s ease',
                      outline: 'none',
                      boxSizing: 'border-box',
                    }}
                    onFocus={(e) => {
                      if (!savingIncidentLog) {
                        e.target.style.borderColor = 'var(--color-primary)';
                        e.target.style.boxShadow = '0 0 0 3px rgba(59, 130, 246, 0.1)';
                      }
                    }}
                    onBlur={(e) => {
                      e.target.style.borderColor = '#E5E7EB';
                      e.target.style.boxShadow = 'none';
                    }}
                  />
                </td>
              </tr>

              {/* 製品情報：カテゴリ２ */}
              <tr style={{ borderBottom: '1px solid #E5E7EB' }}>
                <td
                  style={{
                    padding: '16px',
                    width: '200px',
                    backgroundColor: '#F9FAFB',
                    borderRight: '1px solid #E5E7EB',
                    fontSize: '14px',
                    fontWeight: '600',
                    color: '#374151',
                    verticalAlign: 'top',
                  }}
                >
                  製品情報：カテゴリ２
                </td>
                <td style={{ padding: '16px' }}>
                  <input
                    type="text"
                    value={newIncidentLogCategory2}
                    onChange={(e) => onCategory2Change(e.target.value)}
                    placeholder="カテゴリ２を入力（任意）"
                    disabled={savingIncidentLog}
                    style={{
                      width: '100%',
                      padding: '12px 16px',
                      border: '2px solid #E5E7EB',
                      borderRadius: '8px',
                      fontSize: '15px',
                      color: '#111827',
                      backgroundColor: savingIncidentLog ? '#F3F4F6' : '#FFFFFF',
                      transition: 'all 0.2s ease',
                      outline: 'none',
                      boxSizing: 'border-box',
                    }}
                    onFocus={(e) => {
                      if (!savingIncidentLog) {
                        e.target.style.borderColor = 'var(--color-primary)';
                        e.target.style.boxShadow = '0 0 0 3px rgba(59, 130, 246, 0.1)';
                      }
                    }}
                    onBlur={(e) => {
                      e.target.style.borderColor = '#E5E7EB';
                      e.target.style.boxShadow = 'none';
                    }}
                  />
                </td>
              </tr>

              {/* 製品情報：カテゴリ３ */}
              <tr>
                <td
                  style={{
                    padding: '16px',
                    width: '200px',
                    backgroundColor: '#F9FAFB',
                    borderRight: '1px solid #E5E7EB',
                    fontSize: '14px',
                    fontWeight: '600',
                    color: '#374151',
                    verticalAlign: 'top',
                  }}
                >
                  製品情報：カテゴリ３
                </td>
                <td style={{ padding: '16px' }}>
                  <input
                    type="text"
                    value={newIncidentLogCategory3}
                    onChange={(e) => onCategory3Change(e.target.value)}
                    placeholder="カテゴリ３を入力（任意）"
                    disabled={savingIncidentLog}
                    style={{
                      width: '100%',
                      padding: '12px 16px',
                      border: '2px solid #E5E7EB',
                      borderRadius: '8px',
                      fontSize: '15px',
                      color: '#111827',
                      backgroundColor: savingIncidentLog ? '#F3F4F6' : '#FFFFFF',
                      transition: 'all 0.2s ease',
                      outline: 'none',
                      boxSizing: 'border-box',
                    }}
                    onFocus={(e) => {
                      if (!savingIncidentLog) {
                        e.target.style.borderColor = 'var(--color-primary)';
                        e.target.style.boxShadow = '0 0 0 3px rgba(59, 130, 246, 0.1)';
                      }
                    }}
                    onBlur={(e) => {
                      e.target.style.borderColor = '#E5E7EB';
                      e.target.style.boxShadow = 'none';
                    }}
                  />
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* フッター */}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px' }}>
          <button
            onClick={onClose}
            disabled={savingIncidentLog}
            style={{
              padding: '10px 20px',
              backgroundColor: '#6B7280',
              color: 'white',
              border: 'none',
              borderRadius: '8px',
              cursor: savingIncidentLog ? 'not-allowed' : 'pointer',
              fontSize: '14px',
              fontWeight: '500',
              opacity: savingIncidentLog ? 0.5 : 1,
            }}
          >
            キャンセル
          </button>
          <button
            onClick={onSave}
            disabled={savingIncidentLog || !newIncidentLogTitle.trim()}
            style={{
              padding: '10px 20px',
              backgroundColor: savingIncidentLog || !newIncidentLogTitle.trim() ? '#9CA3AF' : '#10B981',
              color: 'white',
              border: 'none',
              borderRadius: '8px',
              cursor: savingIncidentLog || !newIncidentLogTitle.trim() ? 'not-allowed' : 'pointer',
              fontSize: '14px',
              fontWeight: '500',
            }}
          >
            {savingIncidentLog ? '保存中...' : '追加'}
          </button>
        </div>
      </div>
    </div>
  );
}

