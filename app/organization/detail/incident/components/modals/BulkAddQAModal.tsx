'use client';

import React, { useState, useCallback, useEffect } from 'react';
import type { QAInfo } from '../../types';
import { normalizeDateTime } from '../../utils/dateTimeUtils';
import { getAvailableOllamaModels } from '@/lib/pageGeneration';
import { getAvailableLFM2Models } from '@/lib/localModel/getAvailableLFM2Models';
import { GPT_MODELS, GEMINI_MODELS, CLAUDE_MODELS } from '@/components/AIAssistantPanel/constants';
import { createAPICallFunction } from '../../utils/aiApiHelper';

type ModelType = 'gpt' | 'local' | 'local-lfm' | 'gemini' | 'claude';

interface ParsedQABlock {
  id: string;
  rawText: string;
  qaInfoText?: string; // 分割時に抽出したQA情報部分のテキスト
  qaContentText?: string; // 分割時に抽出したQA内容部分のテキスト
  qaInfo?: QAInfo;
  qaContent?: string;
  summary?: string;
  keywords?: string[];
  isSelected: boolean;
  isEditing: boolean;
}

interface BulkAddQAModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (qaBlocks: ParsedQABlock[]) => Promise<void>;
  organizationId: string;
  incidentId: string;
}

type Step = 'input' | 'splitting' | 'review' | 'extracting' | 'extract-review' | 'generating' | 'confirming';

export default function BulkAddQAModal({
  isOpen,
  onClose,
  onSave,
  organizationId,
  incidentId,
}: BulkAddQAModalProps) {
  const [currentStep, setCurrentStep] = useState<Step>('input');
  const [inputText, setInputText] = useState('');
  const [parsedBlocks, setParsedBlocks] = useState<ParsedQABlock[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [processingMessage, setProcessingMessage] = useState('');
  
  // AIモデル選択関連
  const [aiModelType, setAiModelType] = useState<ModelType>(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('bulkQAModelType');
      return (saved as ModelType) || 'gpt';
    }
    return 'gpt';
  });
  const [aiSelectedModel, setAiSelectedModel] = useState(() => {
    if (typeof window !== 'undefined') {
      const saved = localStorage.getItem('bulkQASelectedModel');
      return saved || 'gpt-5-mini';
    }
    return 'gpt-5-mini';
  });
  const [aiLocalModels, setAiLocalModels] = useState<Array<{ value: string; label: string }>>([]);
  const [aiLfm2Models, setAiLfm2Models] = useState<Array<{ value: string; label: string }>>([]);
  const [loadingAiLocalModels, setLoadingAiLocalModels] = useState(false);
  const [loadingAiLfm2Models, setLoadingAiLfm2Models] = useState(false);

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
            label = `${spacedName} (${tag})`;
          }
          return { value: model.name, label };
        });
        setAiLocalModels(formattedModels);
      } else {
        setAiLocalModels([]);
      }
    } catch (error) {
      console.error('ローカルモデルの取得エラー:', error);
      setAiLocalModels([]);
    } finally {
      setLoadingAiLocalModels(false);
    }
  }, []);

  // LFM2モデルを読み込む
  const loadAiLfm2Models = useCallback(async () => {
    setLoadingAiLfm2Models(true);
    try {
      const models = await getAvailableLFM2Models();
      if (models.length > 0) {
        const formattedModels = models.map(model => ({
          value: model.model,
          label: model.name,
        }));
        setAiLfm2Models(formattedModels);
      } else {
        setAiLfm2Models([]);
      }
    } catch (error) {
      console.error('LFM2モデルの取得エラー:', error);
      setAiLfm2Models([]);
    } finally {
      setLoadingAiLfm2Models(false);
    }
  }, []);

  // モデルタイプが変更されたら、利用可能なモデルを読み込む
  useEffect(() => {
    if (aiModelType === 'local') {
      loadAiLocalModels();
    } else if (aiModelType === 'local-lfm') {
      loadAiLfm2Models();
    }
  }, [aiModelType, loadAiLocalModels, loadAiLfm2Models]);

  // モデルタイプが変更されたら、選択されたモデルを適切なデフォルトにリセット
  useEffect(() => {
    if (aiModelType === 'gpt') {
      if (!aiSelectedModel.startsWith('gpt')) {
        setAiSelectedModel('gpt-5-mini');
        localStorage.setItem('bulkQASelectedModel', 'gpt-5-mini');
      }
    } else if (aiModelType === 'gemini') {
      if (!aiSelectedModel.startsWith('gemini')) {
        const defaultModel = GEMINI_MODELS[0]?.value || 'gemini-1.5-flash';
        setAiSelectedModel(defaultModel);
        localStorage.setItem('bulkQASelectedModel', defaultModel);
      }
    } else if (aiModelType === 'claude') {
      if (!aiSelectedModel.startsWith('claude')) {
        const defaultModel = CLAUDE_MODELS[0]?.value || 'claude-3-5-sonnet-20241022';
        setAiSelectedModel(defaultModel);
        localStorage.setItem('bulkQASelectedModel', defaultModel);
      }
    } else if (aiModelType === 'local') {
      // ローカルモデルが読み込まれたら、最初のモデルを選択
      if (aiLocalModels.length > 0 && (aiSelectedModel.startsWith('gpt') || aiSelectedModel.startsWith('gemini') || aiSelectedModel.startsWith('claude'))) {
        setAiSelectedModel(aiLocalModels[0].value);
        localStorage.setItem('bulkQASelectedModel', aiLocalModels[0].value);
      }
    } else if (aiModelType === 'local-lfm') {
      // LFM2モデルが読み込まれたら、最初のモデルを選択
      if (aiLfm2Models.length > 0 && (aiSelectedModel.startsWith('gpt') || aiSelectedModel.startsWith('gemini') || aiSelectedModel.startsWith('claude'))) {
        setAiSelectedModel(aiLfm2Models[0].value);
        localStorage.setItem('bulkQASelectedModel', aiLfm2Models[0].value);
      }
    }
  }, [aiModelType, aiLocalModels, aiLfm2Models, aiSelectedModel]);

  // モーダルが閉じたときにリセット
  useEffect(() => {
    if (!isOpen) {
      setCurrentStep('input');
      setInputText('');
      setParsedBlocks([]);
      setIsProcessing(false);
      setProcessingMessage('');
    }
  }, [isOpen]);

  // JSONを安全に抽出・パース
  const extractAndParseJSON = (text: string): any => {
    // まず、マークダウンコードブロック内のJSONを探す
    let jsonText = '';
    
    // ```json または ``` で囲まれたJSONを探す
    const codeBlockMatch = text.match(/```(?:json)?\s*([\s\S]*?)```/);
    if (codeBlockMatch) {
      jsonText = codeBlockMatch[1].trim();
    } else {
      // JSON配列を探す（より柔軟に）
      // 最初の [ から最後の ] までを探す（ネストを考慮）
      let bracketCount = 0;
      let startIndex = -1;
      let endIndex = -1;
      
      for (let i = 0; i < text.length; i++) {
        if (text[i] === '[') {
          if (startIndex === -1) startIndex = i;
          bracketCount++;
        } else if (text[i] === ']') {
          bracketCount--;
          if (bracketCount === 0 && startIndex !== -1) {
            endIndex = i;
            break;
          }
        }
      }
      
      if (startIndex !== -1 && endIndex !== -1) {
        jsonText = text.substring(startIndex, endIndex + 1);
      } else {
        // JSON配列が見つからない場合、JSONオブジェクトを探す
        let braceCount = 0;
        startIndex = -1;
        endIndex = -1;
        
        for (let i = 0; i < text.length; i++) {
          if (text[i] === '{') {
            if (startIndex === -1) startIndex = i;
            braceCount++;
          } else if (text[i] === '}') {
            braceCount--;
            if (braceCount === 0 && startIndex !== -1) {
              endIndex = i;
              break;
            }
          }
        }
        
        if (startIndex !== -1 && endIndex !== -1) {
          jsonText = text.substring(startIndex, endIndex + 1);
        }
      }
    }
    
    if (!jsonText) {
      throw new Error('JSON形式の応答が見つかりませんでした');
    }
    
    // エスケープ文字の処理を改善
    // 文字列内のエスケープシーケンスを正しく処理
    try {
      // まず、そのままパースを試みる
      return JSON.parse(jsonText);
    } catch (parseError: any) {
      // パースエラーの場合、エスケープ文字を修正して再試行
      try {
        // 文字列内の改行やタブをエスケープ
        // ただし、既にエスケープされているものはそのまま
        let fixedJson = jsonText;
        
        // 不完全な文字列を修正（途中で切れている場合）
        // 最後の " が閉じられていない場合、閉じる
        const openQuotes = (fixedJson.match(/"/g) || []).length;
        if (openQuotes % 2 !== 0) {
          // 最後に " を追加
          fixedJson = fixedJson + '"';
        }
        
        // 末尾の不完全な文字列を削除
        // 最後の "text": "..." が不完全な場合、そのオブジェクトを削除
        const lastTextMatch = fixedJson.match(/"text"\s*:\s*"([^"]*)$/);
        if (lastTextMatch) {
          // 最後の不完全なオブジェクトを削除
          const lastCommaIndex = fixedJson.lastIndexOf(',');
          if (lastCommaIndex > 0) {
            fixedJson = fixedJson.substring(0, lastCommaIndex) + '\n]';
          }
        }
        
        // コメントを削除
        fixedJson = fixedJson.replace(/\/\*[\s\S]*?\*\//g, '');
        fixedJson = fixedJson.replace(/\/\/.*$/gm, '');
        
        // 末尾のカンマを削除
        fixedJson = fixedJson.replace(/,(\s*[}\]])/g, '$1');
        
        return JSON.parse(fixedJson);
      } catch (secondError: any) {
        // それでもダメな場合、より積極的な修正を試みる
        try {
          // 各オブジェクトを個別に抽出して再構築
          const objects: any[] = [];
          const objectPattern = /\{\s*"blockNumber"\s*:\s*(\d+)\s*,\s*"text"\s*:\s*"([^"]*(?:\\.[^"]*)*)"\s*\}/g;
          let match;
          
          while ((match = objectPattern.exec(jsonText)) !== null) {
            try {
              const blockNumber = parseInt(match[1]);
              let text = match[2];
              // エスケープシーケンスをデコード
              text = text.replace(/\\n/g, '\n')
                        .replace(/\\t/g, '\t')
                        .replace(/\\r/g, '\r')
                        .replace(/\\\\/g, '\\')
                        .replace(/\\"/g, '"');
              
              objects.push({ blockNumber, text });
            } catch (e) {
              // このオブジェクトはスキップ
              console.warn('オブジェクトのパースに失敗:', match[0].substring(0, 100));
            }
          }
          
          if (objects.length > 0) {
            return objects;
          }
          
          throw secondError;
        } catch (thirdError) {
          console.error('JSONパースエラー:', parseError, secondError, thirdError);
          console.error('パースしようとしたJSON:', jsonText.substring(0, 1000));
          throw new Error(`JSONのパースに失敗しました。AIの応答が不完全な可能性があります: ${parseError.message || '不明なエラー'}`);
        }
      }
    }
  };

  // QA情報とQA内容を分離
  const splitQAInfoAndContent = (blockText: string): { qaInfoText: string; qaContentText: string } => {
    const lines = blockText.split('\n');
    const qaInfoLines: string[] = [];
    const qaContentLines: string[] = [];
    
    // QA情報のメタデータフィールド
    const metaFields = ['タイプ', '作成者', '作成日', '作成完了日', '最終更新者', '最終更新日', 'ステータス', '添付'];
    const metaFieldPattern = new RegExp(`^(${metaFields.join('|')})\\s+`);
    
    // QA内容の開始パターン
    const contentStartPatterns = [
      /^【お問い合わせ内容】/,
      /^【回答内容】/,
      /^\[memo\]/i,
      /^\[summary\]/i,
      /^【/,
      /^\[/,
    ];
    
    let isInQAInfo = true;
    let foundFirstContentMarker = false;
    
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      
      // QA内容の開始マーカーを探す
      if (!foundFirstContentMarker) {
        const isContentStart = contentStartPatterns.some(pattern => pattern.test(line));
        if (isContentStart) {
          foundFirstContentMarker = true;
          isInQAInfo = false;
          qaContentLines.push(line);
          continue;
        }
      }
      
      // メタデータフィールドかどうかチェック
      if (isInQAInfo && metaFieldPattern.test(line)) {
        qaInfoLines.push(line);
      } else if (isInQAInfo && line.trim() === '') {
        // 空行はQA情報に含める
        qaInfoLines.push(line);
      } else if (isInQAInfo && !foundFirstContentMarker) {
        // メタデータフィールドではないが、まだQA内容の開始マーカーが見つかっていない場合
        // 空行が2つ連続したら、その後の行はQA内容とみなす
        if (i > 0 && lines[i - 1].trim() === '' && line.trim() !== '') {
          foundFirstContentMarker = true;
          isInQAInfo = false;
          qaContentLines.push(line);
        } else {
          qaInfoLines.push(line);
        }
      } else {
        // QA内容部分
        qaContentLines.push(line);
      }
    }
    
    return {
      qaInfoText: qaInfoLines.join('\n').trim(),
      qaContentText: qaContentLines.join('\n').trim(),
    };
  };

  // ルールベースでQAやり取りを分割
  const splitQAByRules = (text: string): Array<{ rawText: string; qaInfoText: string; qaContentText: string }> => {
    const blocks: Array<{ rawText: string; qaInfoText: string; qaContentText: string }> = [];
    const lines = text.split('\n');
    
    // 「タイプ」で始まる行を探す
    const typePattern = /^タイプ\s+/;
    let currentBlock: string[] = [];
    let blockStartIndex = -1;
    
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      
      // 「タイプ」で始まる行を見つけたら
      if (typePattern.test(line)) {
        // 前のブロックがあれば保存
        if (currentBlock.length > 0 && blockStartIndex !== -1) {
          const blockText = currentBlock.join('\n');
          const { qaInfoText, qaContentText } = splitQAInfoAndContent(blockText);
          blocks.push({
            rawText: blockText.trim(),
            qaInfoText,
            qaContentText,
          });
          currentBlock = [];
        }
        
        // 新しいブロックを開始
        blockStartIndex = i;
        currentBlock.push(line);
      } else if (blockStartIndex !== -1) {
        // 現在のブロックに追加
        currentBlock.push(line);
      } else {
        // ブロックが開始される前の行は無視（または最初のブロックとして扱う）
        // 最初の行が「タイプ」で始まらない場合も考慮
        if (i === 0) {
          currentBlock.push(line);
          blockStartIndex = 0;
        }
      }
    }
    
    // 最後のブロックを保存
    if (currentBlock.length > 0) {
      const blockText = currentBlock.join('\n');
      const { qaInfoText, qaContentText } = splitQAInfoAndContent(blockText);
      blocks.push({
        rawText: blockText.trim(),
        qaInfoText,
        qaContentText,
      });
    }
    
    return blocks.filter(block => block.rawText.trim().length > 0);
  };

  // ステップ1: QAやり取りを分割（ルールベース）
  const handleSplitQA = async () => {
    if (!inputText.trim()) {
      alert('テキストを入力してください');
      return;
    }

    setIsProcessing(true);
    setCurrentStep('splitting');
    setProcessingMessage('QAやり取りを分割中...');

    try {
      // ルールベースで分割
      const blocks = splitQAByRules(inputText);
      
      if (blocks.length === 0) {
        throw new Error('「タイプ」で始まるQAやり取りが見つかりませんでした。テキストの形式を確認してください。');
      }

      setProcessingMessage(`QAやり取りを ${blocks.length} 件見つけました`);
      
      const { generateUniqueId } = await import('@/lib/orgApi');
      const parsedBlocks: ParsedQABlock[] = blocks.map((block) => ({
        id: generateUniqueId(),
        rawText: block.rawText,
        qaInfoText: block.qaInfoText,
        qaContentText: block.qaContentText,
        isSelected: true,
        isEditing: false,
      }));

      setParsedBlocks(parsedBlocks);
      setCurrentStep('review');
      setProcessingMessage('');
    } catch (error: any) {
      console.error('QA分割エラー:', error);
      alert(`QAやり取りの分割に失敗しました: ${error.message || '不明なエラー'}`);
      setCurrentStep('input');
    } finally {
      setIsProcessing(false);
    }
  };

  // テキストの類似度を計算（簡易版）
  const calculateTextSimilarity = (text1: string, text2: string): number => {
    const shorter = text1.length < text2.length ? text1 : text2;
    const longer = text1.length >= text2.length ? text1 : text2;
    
    if (longer.length === 0) return 1.0;
    
    // 完全一致チェック
    if (text1 === text2) return 1.0;
    
    // 部分一致チェック（80%以上が一致するか）
    const matchLength = shorter.length * 0.8;
    for (let i = 0; i <= longer.length - matchLength; i++) {
      const substring = longer.substring(i, i + matchLength);
      if (shorter.includes(substring) || substring.includes(shorter)) {
        return 0.9; // 高い類似度
      }
    }
    
    // 文字列の共通部分を計算
    let commonChars = 0;
    const minLength = Math.min(text1.length, text2.length);
    for (let i = 0; i < minLength; i++) {
      if (text1[i] === text2[i]) {
        commonChars++;
      }
    }
    
    return commonChars / longer.length;
  };

  // ステップ2: QA情報を抽出（QA情報部分のみを使用）
  const handleExtractQAInfo = async () => {
    const selectedBlocks = parsedBlocks.filter(b => b.isSelected && b.qaInfoText);
    if (selectedBlocks.length === 0) {
      alert('登録するQAやり取りを選択してください');
      return;
    }

    setIsProcessing(true);
    setCurrentStep('extracting');
    const totalBlocks = parsedBlocks.length;
    const extractTargetCount = selectedBlocks.length;
    setProcessingMessage(`QA情報を抽出中... (0/${extractTargetCount}件 / 全${totalBlocks}件)`);

    try {
      const apiCall = await createAPICallFunction(aiModelType, aiSelectedModel);

      const updatedBlocks = [...parsedBlocks];

      for (let i = 0; i < selectedBlocks.length; i++) {
        const block = selectedBlocks[i];
        if (!block.qaInfoText) continue;

        setProcessingMessage(`QA情報を抽出中... (${i + 1}/${extractTargetCount}件 / 全${totalBlocks}件)`);

        // QA情報部分だけを抽出
        const qaInfoSystemPrompt = `あなたはQA情報を解析するアシスタントです。提供された情報から以下の8つのフィールドを**必ず全て**抽出して、必ずJSON形式のみで返してください。

**重要**: 以下の8つのフィールドを全て抽出してください。見つからない場合は空文字列("")を返してください。

抽出するフィールド（必須8項目）：
1. type: タイプ（例: "質問(顧客)", "回答(顧客)"）
2. creator: 作成者（例: "Z3191310", "ZZBAT11"）
3. createdDate: 作成日（例: "2014/01/09 17:51:47" または "2014-01-09 17:51:47"）
4. completedDate: 作成完了日（例: "2014/01/09 17:51:51"）
5. lastUpdater: 最終更新者（例: "Z3191310"）
6. lastUpdatedDate: 最終更新日（例: "2014/01/09 17:54:56"）
7. status: ステータス（例: "作成完了", "メール送信済"）
8. attachment: 添付（例: "無", "有"）

返す形式（JSONのみ、8つのフィールドを全て含める）：
{
  "type": "回答(顧客)",
  "creator": "Z3191310",
  "createdDate": "2014/01/09 17:51:47",
  "completedDate": "2014/01/09 17:51:51",
  "lastUpdater": "Z3191310",
  "lastUpdatedDate": "2014/01/09 17:54:56",
  "status": "メール送信済",
  "attachment": "無"
}

注意：
- 日付時刻は元の形式のまま返してください（YYYY/MM/DD HH:mm:ss または YYYY-MM-DD HH:mm:ss）
- 全てのフィールドを抽出してください。見つからない場合は空文字列("")を返してください
- 他のテキストは一切含めないでください。JSONのみを返してください`;

        const qaInfoResponse = await apiCall([
          { role: 'system', content: qaInfoSystemPrompt },
          { role: 'user', content: `以下のQA情報を解析してください。8つのフィールドを全て抽出してください：\n\n${block.qaInfoText}` }
        ]);

        console.log(`QAやり取り #${i + 1} のAI応答:`, qaInfoResponse.substring(0, 500));

        // JSONを抽出（より堅牢に）
        let qaInfo: QAInfo | undefined;
        
        try {
          // まず、マークダウンコードブロック内のJSONを探す
          let jsonText = '';
          const codeBlockMatch = qaInfoResponse.match(/```(?:json)?\s*([\s\S]*?)```/);
          if (codeBlockMatch) {
            jsonText = codeBlockMatch[1].trim();
          } else {
            // JSONオブジェクトを探す（ネストされた括弧を考慮）
            let braceCount = 0;
            let startIndex = -1;
            let endIndex = -1;
            
            for (let j = 0; j < qaInfoResponse.length; j++) {
              if (qaInfoResponse[j] === '{') {
                if (startIndex === -1) startIndex = j;
                braceCount++;
              } else if (qaInfoResponse[j] === '}') {
                braceCount--;
                if (braceCount === 0 && startIndex !== -1) {
                  endIndex = j;
                  break;
                }
              }
            }
            
            if (startIndex !== -1 && endIndex !== -1) {
              jsonText = qaInfoResponse.substring(startIndex, endIndex + 1);
            }
          }
          
          if (jsonText) {
            qaInfo = JSON.parse(jsonText) as QAInfo;
            console.log(`QAやり取り #${i + 1} の抽出結果:`, qaInfo);
          } else {
            console.warn(`QAやり取り #${i + 1} のAI応答からJSONが見つかりませんでした`);
            console.warn('応答内容:', qaInfoResponse.substring(0, 500));
          }
        } catch (parseError: any) {
          console.error(`QAやり取り #${i + 1} のJSONパースエラー:`, parseError);
          console.error('応答内容:', qaInfoResponse.substring(0, 500));
        }

        if (qaInfo) {
          // 日付時刻を正規化
          if (qaInfo.createdDate) {
            qaInfo.createdDate = normalizeDateTime(qaInfo.createdDate);
          }
          if (qaInfo.completedDate) {
            qaInfo.completedDate = normalizeDateTime(qaInfo.completedDate);
          }
          if (qaInfo.lastUpdatedDate) {
            qaInfo.lastUpdatedDate = normalizeDateTime(qaInfo.lastUpdatedDate);
          }

          // 全てのフィールドが存在することを確認
          const requiredFields = ['type', 'creator', 'createdDate', 'completedDate', 'lastUpdater', 'lastUpdatedDate', 'status', 'attachment'];
          const missingFields = requiredFields.filter(field => !qaInfo![field as keyof QAInfo]);
          if (missingFields.length > 0) {
            console.warn(`QAやり取り #${i + 1} で以下のフィールドが見つかりませんでした:`, missingFields);
          }

          const blockIndex = updatedBlocks.findIndex(b => b.id === block.id);
          if (blockIndex !== -1) {
            updatedBlocks[blockIndex] = {
              ...updatedBlocks[blockIndex],
              qaInfo,
              qaContent: block.qaContentText || '', // 分割時に抽出したQA内容テキストを使用
            };
          }
        } else {
          console.error(`QAやり取り #${i + 1} のQA情報抽出に失敗しました`);
        }
      }

      setParsedBlocks(updatedBlocks);
      setCurrentStep('extract-review');
      setProcessingMessage('');
    } catch (error: any) {
      console.error('QA情報抽出エラー:', error);
      alert(`QA情報の抽出に失敗しました: ${error.message || '不明なエラー'}`);
      setCurrentStep('review');
    } finally {
      setIsProcessing(false);
    }
  };

  // ステップ3: 要約とメタデータを生成（QA内容のみを使用）
  const handleGenerateMetadata = async () => {
    console.log('handleGenerateMetadata 開始');
    console.log('parsedBlocks:', parsedBlocks);
    
    const selectedBlocks = parsedBlocks.filter(b => b.isSelected && b.qaInfo);
    console.log('selectedBlocks:', selectedBlocks);
    console.log('selectedBlocks.length:', selectedBlocks.length);
    
    if (selectedBlocks.length === 0) {
      alert('登録するQAやり取りを選択してください。QA情報が抽出されていることを確認してください。');
      return;
    }

    setIsProcessing(true);
    setCurrentStep('generating');
    const totalBlocks = parsedBlocks.length;
    const generateTargetCount = selectedBlocks.length;
    console.log(`生成対象: ${generateTargetCount}件 / 全${totalBlocks}件`);
    
    setProcessingMessage(`要約とメタデータを生成中... (0/${generateTargetCount}件 / 全${totalBlocks}件)`);

    try {
      console.log('API関数を作成中...', { aiModelType, aiSelectedModel });
      const apiCall = await createAPICallFunction(aiModelType, aiSelectedModel);
      console.log('API関数作成完了');

      const updatedBlocks = [...parsedBlocks];

      for (let i = 0; i < selectedBlocks.length; i++) {
        const block = selectedBlocks[i];
        console.log(`処理開始: QAやり取り #${i + 1}`, { id: block.id, hasQaContent: !!block.qaContent, hasQaContentText: !!block.qaContentText });
        
        const qaContentToUse = block.qaContent || block.qaContentText || '';
        
        if (!qaContentToUse) {
          console.warn(`QAやり取り #${i + 1} にはQA内容がありません。スキップします。`);
          continue;
        }

        console.log(`進捗更新: ${i + 1}/${generateTargetCount}件`);
        setProcessingMessage(`要約とメタデータを生成中... (${i + 1}/${generateTargetCount}件 / 全${totalBlocks}件)`);

        try {
          const metadataSystemPrompt = `あなたはQA情報の要約とメタデータを生成する専門家です。提供されたQA内容から、以下の情報を生成してください。

1. **要約（summary）**: QA内容を簡潔に要約してください（100-200文字程度）
2. **キーワード（keywords）**: 重要なキーワードを5-10個抽出してください
3. **セマンティックカテゴリ（semanticCategory）**: QA内容の主題やカテゴリを表す文字列（例: "技術サポート", "バグ報告", "機能要望", "使用方法", "エラー対応"など）
4. **重要度（importance）**: QA内容の重要度を "high", "medium", "low" のいずれかで判定してください
   - high: 緊急対応が必要、重大な問題、顧客への影響が大きい
   - medium: 通常の対応が必要、中程度の重要性
   - low: 軽微な問題、参考情報程度

以下のJSON形式で返してください。他のテキストは一切含めないでください：
{
  "summary": "要約テキスト",
  "keywords": ["キーワード1", "キーワード2", ...],
  "semanticCategory": "カテゴリ名",
  "importance": "high"
}`;

          console.log(`AI API呼び出し開始: QAやり取り #${i + 1}`);
          const metadataResponse = await apiCall([
            { role: 'system', content: metadataSystemPrompt },
            { role: 'user', content: `以下のQA内容から要約とメタデータを生成してください：\n\n${qaContentToUse}` }
          ]);
          console.log(`AI API呼び出し完了: QAやり取り #${i + 1}`, metadataResponse.substring(0, 200));

          // JSONを抽出
          const metadataJsonMatch = metadataResponse.match(/\{[\s\S]*\}/);
          if (metadataJsonMatch) {
            try {
              const metadata = JSON.parse(metadataJsonMatch[0]) as { 
                summary?: string; 
                keywords?: string[];
                semanticCategory?: string;
                importance?: string;
              };
              console.log(`JSONパース成功: QAやり取り #${i + 1}`, metadata);

              const blockIndex = updatedBlocks.findIndex(b => b.id === block.id);
              if (blockIndex !== -1) {
                // 重要度を検証（high, medium, low のいずれか）
                const validImportance = metadata.importance && 
                  ['high', 'medium', 'low'].includes(metadata.importance.toLowerCase()) 
                  ? metadata.importance.toLowerCase() 
                  : undefined;

                updatedBlocks[blockIndex] = {
                  ...updatedBlocks[blockIndex],
                  summary: metadata.summary || '',
                  keywords: metadata.keywords || [],
                };

                // qaInfoにセマンティック情報を追加
                if (updatedBlocks[blockIndex].qaInfo) {
                  updatedBlocks[blockIndex].qaInfo = {
                    ...updatedBlocks[blockIndex].qaInfo,
                    semantic: {
                      category: metadata.semanticCategory || undefined,
                      importance: validImportance || undefined,
                    },
                  };
                }

                console.log(`QAやり取り #${i + 1} のメタデータ生成完了`, {
                  summary: metadata.summary ? 'あり' : 'なし',
                  keywords: metadata.keywords?.length || 0,
                  semanticCategory: metadata.semanticCategory || 'なし',
                  importance: validImportance || 'なし',
                });
              } else {
                console.warn(`QAやり取り #${i + 1} のブロックが見つかりませんでした`);
              }
            } catch (parseError: any) {
              console.error(`QAやり取り #${i + 1} のJSONパースエラー:`, parseError);
              console.error('パースしようとしたJSON:', metadataJsonMatch[0].substring(0, 500));
              // パースエラーが発生しても続行
            }
          } else {
            console.warn(`QAやり取り #${i + 1} のAI応答からJSONが見つかりませんでした`);
            console.warn('応答内容:', metadataResponse.substring(0, 500));
          }
        } catch (blockError: any) {
          console.error(`QAやり取り #${i + 1} の処理でエラー:`, blockError);
          console.error('エラー詳細:', blockError.stack);
          // 個別のブロックでエラーが発生しても続行
        }
      }

      console.log('全ブロックの処理完了');
      setParsedBlocks(updatedBlocks);
      setCurrentStep('confirming');
      setProcessingMessage('');
    } catch (error: any) {
      console.error('メタデータ生成エラー:', error);
      console.error('エラー詳細:', error.stack);
      alert(`要約とメタデータの生成に失敗しました: ${error.message || '不明なエラー'}`);
      setCurrentStep('extract-review');
    } finally {
      console.log('handleGenerateMetadata 終了');
      setIsProcessing(false);
    }
  };

  // 一括登録
  const handleBulkSave = async () => {
    const selectedBlocks = parsedBlocks.filter(b => b.isSelected && b.qaInfo && b.qaContent);
    if (selectedBlocks.length === 0) {
      alert('登録するQAやり取りを選択してください');
      return;
    }

    try {
      await onSave(selectedBlocks);
      alert(`${selectedBlocks.length}件のQAやり取りを登録しました`);
      onClose();
    } catch (error: any) {
      console.error('一括登録エラー:', error);
      alert(`一括登録に失敗しました: ${error.message || '不明なエラー'}`);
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
      onClick={(e) => {
        if (e.target === e.currentTarget && !isProcessing) {
          onClose();
        }
      }}
    >
      <div
        style={{
          backgroundColor: '#FFFFFF',
          borderRadius: '16px',
          padding: '32px',
          width: '95%',
          maxWidth: '1200px',
          maxHeight: '90vh',
          overflowY: 'auto',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
          position: 'relative',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <h2 style={{ margin: '0 0 24px 0', fontSize: '24px', fontWeight: '700', color: '#111827' }}>
          QAやり取りを一括登録
        </h2>

        {/* ステップインジケーター */}
        <div style={{ marginBottom: '24px', display: 'flex', gap: '8px', alignItems: 'center' }}>
          {(['input', 'splitting', 'review', 'extracting', 'extract-review', 'generating', 'confirming'] as Step[]).map((step, index) => {
            const stepLabels: Record<Step, string> = {
              input: '1. テキスト入力',
              splitting: '2. 分割',
              review: '3. 確認',
              extracting: '4. 抽出',
              'extract-review': '5. 抽出結果確認',
              generating: '6. 生成',
              confirming: '7. 登録',
            };
            const stepIndex = ['input', 'splitting', 'review', 'extracting', 'extract-review', 'generating', 'confirming'].indexOf(currentStep);
            const isActive = index === stepIndex;
            const isCompleted = index < stepIndex;

            return (
              <div
                key={step}
                style={{
                  flex: 1,
                  padding: '8px 12px',
                  backgroundColor: isActive ? '#3B82F6' : isCompleted ? '#10B981' : '#E5E7EB',
                  color: isActive || isCompleted ? '#FFFFFF' : '#6B7280',
                  borderRadius: '6px',
                  fontSize: '12px',
                  fontWeight: isActive ? '600' : '500',
                  textAlign: 'center',
                  transition: 'all 0.3s ease',
                }}
              >
                {stepLabels[step]}
              </div>
            );
          })}
        </div>

        {/* ステップ1: テキスト入力 */}
        {currentStep === 'input' && (
          <div>
            <label style={{ display: 'block', marginBottom: '12px', fontWeight: '600', color: '#374151', fontSize: '14px' }}>
              複数のQAやり取りを貼り付けてください
            </label>
            <textarea
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder="QA情報と内容を貼り付けてください..."
              style={{
                width: '100%',
                minHeight: '400px',
                padding: '12px',
                border: '1px solid #D1D5DB',
                borderRadius: '8px',
                fontSize: '14px',
                fontFamily: 'monospace',
                resize: 'vertical',
              }}
            />
            
            {/* AIモデル選択 */}
            <div style={{ marginTop: '16px', padding: '16px', backgroundColor: '#F9FAFB', borderRadius: '8px' }}>
              <label style={{ display: 'block', marginBottom: '8px', fontWeight: '600', color: '#374151', fontSize: '13px' }}>
                AIモデル選択
              </label>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '12px' }}>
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
                      fontSize: '12px',
                    }}
                  >
                    <input
                      type="radio"
                      name="bulkQAModelType"
                      value={type}
                      checked={aiModelType === type}
                      onChange={(e) => {
                        const newType = e.target.value as ModelType;
                        setAiModelType(newType);
                        localStorage.setItem('bulkQAModelType', e.target.value);
                        
                        // モデルタイプに応じてデフォルトモデルを設定
                        if (newType === 'gpt') {
                          setAiSelectedModel('gpt-5-mini');
                          localStorage.setItem('bulkQASelectedModel', 'gpt-5-mini');
                        } else if (newType === 'gemini') {
                          const defaultModel = GEMINI_MODELS[0]?.value || 'gemini-1.5-flash';
                          setAiSelectedModel(defaultModel);
                          localStorage.setItem('bulkQASelectedModel', defaultModel);
                        } else if (newType === 'claude') {
                          const defaultModel = CLAUDE_MODELS[0]?.value || 'claude-3-5-sonnet-20241022';
                          setAiSelectedModel(defaultModel);
                          localStorage.setItem('bulkQASelectedModel', defaultModel);
                        } else if (newType === 'local') {
                          // ローカルモデルが読み込まれるまで待つ（useEffectで処理）
                          loadAiLocalModels();
                        } else if (newType === 'local-lfm') {
                          // LFM2モデルが読み込まれるまで待つ（useEffectで処理）
                          loadAiLfm2Models();
                        }
                      }}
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
              
              {availableAiModels.length > 0 && (
                <select
                  value={aiSelectedModel}
                  onChange={(e) => {
                    setAiSelectedModel(e.target.value);
                    localStorage.setItem('bulkQASelectedModel', e.target.value);
                  }}
                  style={{
                    width: '100%',
                    padding: '8px',
                    border: '1px solid #D1D5DB',
                    borderRadius: '6px',
                    fontSize: '13px',
                  }}
                >
                  {availableAiModels.map(model => (
                    <option key={model.value} value={model.value}>{model.label}</option>
                  ))}
                </select>
              )}
            </div>

            <div style={{ marginTop: '24px', display: 'flex', gap: '12px', justifyContent: 'flex-end' }}>
              <button
                onClick={onClose}
                style={{
                  padding: '10px 20px',
                  backgroundColor: '#F3F4F6',
                  color: '#374151',
                  border: 'none',
                  borderRadius: '8px',
                  fontSize: '14px',
                  fontWeight: '500',
                  cursor: 'pointer',
                }}
              >
                キャンセル
              </button>
              <button
                onClick={handleSplitQA}
                disabled={!inputText.trim() || isProcessing}
                style={{
                  padding: '10px 20px',
                  backgroundColor: '#3B82F6',
                  color: '#FFFFFF',
                  border: 'none',
                  borderRadius: '8px',
                  fontSize: '14px',
                  fontWeight: '500',
                  cursor: isProcessing ? 'not-allowed' : 'pointer',
                  opacity: isProcessing ? 0.5 : 1,
                }}
              >
                {isProcessing ? '処理中...' : '次へ: QAやり取りを分割'}
              </button>
            </div>
          </div>
        )}

        {/* ステップ2: 分割結果の確認 */}
        {currentStep === 'review' && (
          <div>
            <div style={{ marginBottom: '16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0, fontSize: '18px', fontWeight: '600', color: '#111827' }}>
                分割結果の確認 ({parsedBlocks.length}件)
              </h3>
              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  onClick={() => {
                    setParsedBlocks(parsedBlocks.map(b => ({ ...b, isSelected: true })));
                  }}
                  style={{
                    padding: '6px 12px',
                    backgroundColor: '#F3F4F6',
                    color: '#374151',
                    border: 'none',
                    borderRadius: '6px',
                    fontSize: '12px',
                    cursor: 'pointer',
                  }}
                >
                  全て選択
                </button>
                <button
                  onClick={() => {
                    setParsedBlocks(parsedBlocks.map(b => ({ ...b, isSelected: false })));
                  }}
                  style={{
                    padding: '6px 12px',
                    backgroundColor: '#F3F4F6',
                    color: '#374151',
                    border: 'none',
                    borderRadius: '6px',
                    fontSize: '12px',
                    cursor: 'pointer',
                  }}
                >
                  全て解除
                </button>
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', maxHeight: '500px', overflowY: 'auto' }}>
              {parsedBlocks.map((block, index) => (
                <div
                  key={block.id}
                  style={{
                    padding: '16px',
                    border: `2px solid ${block.isSelected ? '#3B82F6' : '#E5E7EB'}`,
                    borderRadius: '8px',
                    backgroundColor: block.isSelected ? '#EFF6FF' : '#FFFFFF',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '12px' }}>
                    <input
                      type="checkbox"
                      checked={block.isSelected}
                      onChange={(e) => {
                        const updated = [...parsedBlocks];
                        const blockIndex = updated.findIndex(b => b.id === block.id);
                        if (blockIndex !== -1) {
                          updated[blockIndex].isSelected = e.target.checked;
                        }
                        setParsedBlocks(updated);
                      }}
                      style={{ cursor: 'pointer' }}
                    />
                    <span style={{ fontWeight: '600', color: '#111827' }}>
                      QAやり取り #{index + 1}
                    </span>
                  </div>
                  
                  {block.isEditing ? (
                    <textarea
                      value={block.rawText}
                      onChange={(e) => {
                        const updated = [...parsedBlocks];
                        const blockIndex = updated.findIndex(b => b.id === block.id);
                        if (blockIndex !== -1) {
                          updated[blockIndex].rawText = e.target.value;
                        }
                        setParsedBlocks(updated);
                      }}
                      style={{
                        width: '100%',
                        minHeight: '200px',
                        padding: '12px',
                        border: '1px solid #D1D5DB',
                        borderRadius: '6px',
                        fontSize: '13px',
                        fontFamily: 'monospace',
                      }}
                    />
                  ) : (
                    <div
                      style={{
                        padding: '12px',
                        backgroundColor: '#F9FAFB',
                        borderRadius: '6px',
                        fontSize: '13px',
                        color: '#374151',
                        whiteSpace: 'pre-wrap',
                        maxHeight: '200px',
                        overflowY: 'auto',
                      }}
                    >
                      {block.rawText.substring(0, 500)}
                      {block.rawText.length > 500 && '...'}
                    </div>
                  )}
                  
                  <div style={{ marginTop: '8px', display: 'flex', gap: '8px' }}>
                    <button
                      onClick={() => {
                        const updated = [...parsedBlocks];
                        const blockIndex = updated.findIndex(b => b.id === block.id);
                        if (blockIndex !== -1) {
                          updated[blockIndex].isEditing = !updated[blockIndex].isEditing;
                        }
                        setParsedBlocks(updated);
                      }}
                      style={{
                        padding: '4px 8px',
                        backgroundColor: '#F3F4F6',
                        color: '#374151',
                        border: 'none',
                        borderRadius: '4px',
                        fontSize: '12px',
                        cursor: 'pointer',
                      }}
                    >
                      {block.isEditing ? '編集完了' : '編集'}
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div style={{ marginTop: '24px', display: 'flex', gap: '12px', justifyContent: 'flex-end' }}>
              <button
                onClick={() => setCurrentStep('input')}
                style={{
                  padding: '10px 20px',
                  backgroundColor: '#F3F4F6',
                  color: '#374151',
                  border: 'none',
                  borderRadius: '8px',
                  fontSize: '14px',
                  fontWeight: '500',
                  cursor: 'pointer',
                }}
              >
                戻る
              </button>
              <button
                onClick={handleExtractQAInfo}
                disabled={parsedBlocks.filter(b => b.isSelected).length === 0 || isProcessing}
                style={{
                  padding: '10px 20px',
                  backgroundColor: '#3B82F6',
                  color: '#FFFFFF',
                  border: 'none',
                  borderRadius: '8px',
                  fontSize: '14px',
                  fontWeight: '500',
                  cursor: isProcessing ? 'not-allowed' : 'pointer',
                  opacity: isProcessing ? 0.5 : 1,
                }}
              >
                {isProcessing ? processingMessage : '次へ: QA情報とQA内容を抽出'}
              </button>
            </div>
          </div>
        )}

        {/* ステップ5: 抽出結果の確認 */}
        {currentStep === 'extract-review' && (
          <div>
            <div style={{ marginBottom: '16px' }}>
              <h3 style={{ margin: '0 0 8px 0', fontSize: '18px', fontWeight: '600', color: '#111827' }}>
                抽出結果の確認
              </h3>
            </div>

            <div style={{ marginBottom: '24px', overflowX: 'auto' }}>
              <div style={{
                border: '1px solid #E5E7EB',
                borderRadius: '12px',
                overflow: 'hidden',
                backgroundColor: '#FFFFFF',
                minWidth: '1200px',
              }}>
                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr style={{ backgroundColor: '#F9FAFB' }}>
                      <th style={{ padding: '12px', textAlign: 'left', fontWeight: '600', color: '#374151', fontSize: '13px', borderBottom: '2px solid #E5E7EB', whiteSpace: 'nowrap' }}>#</th>
                      <th style={{ padding: '12px', textAlign: 'left', fontWeight: '600', color: '#374151', fontSize: '13px', borderBottom: '2px solid #E5E7EB', whiteSpace: 'nowrap' }}>タイプ</th>
                      <th style={{ padding: '12px', textAlign: 'left', fontWeight: '600', color: '#374151', fontSize: '13px', borderBottom: '2px solid #E5E7EB', whiteSpace: 'nowrap' }}>作成者</th>
                      <th style={{ padding: '12px', textAlign: 'left', fontWeight: '600', color: '#374151', fontSize: '13px', borderBottom: '2px solid #E5E7EB', whiteSpace: 'nowrap' }}>作成日</th>
                      <th style={{ padding: '12px', textAlign: 'left', fontWeight: '600', color: '#374151', fontSize: '13px', borderBottom: '2px solid #E5E7EB', whiteSpace: 'nowrap' }}>作成完了日</th>
                      <th style={{ padding: '12px', textAlign: 'left', fontWeight: '600', color: '#374151', fontSize: '13px', borderBottom: '2px solid #E5E7EB', whiteSpace: 'nowrap' }}>最終更新者</th>
                      <th style={{ padding: '12px', textAlign: 'left', fontWeight: '600', color: '#374151', fontSize: '13px', borderBottom: '2px solid #E5E7EB', whiteSpace: 'nowrap' }}>最終更新日</th>
                      <th style={{ padding: '12px', textAlign: 'left', fontWeight: '600', color: '#374151', fontSize: '13px', borderBottom: '2px solid #E5E7EB', whiteSpace: 'nowrap' }}>ステータス</th>
                      <th style={{ padding: '12px', textAlign: 'left', fontWeight: '600', color: '#374151', fontSize: '13px', borderBottom: '2px solid #E5E7EB', whiteSpace: 'nowrap' }}>添付</th>
                      <th style={{ padding: '12px', textAlign: 'left', fontWeight: '600', color: '#374151', fontSize: '13px', borderBottom: '2px solid #E5E7EB', whiteSpace: 'nowrap' }}>QA内容</th>
                    </tr>
                  </thead>
                  <tbody>
                    {parsedBlocks.filter(b => b.isSelected).map((block, index) => (
                      <tr key={block.id} style={{ borderBottom: '1px solid #E5E7EB' }}>
                        <td style={{ padding: '12px', fontSize: '13px', color: '#6B7280', whiteSpace: 'nowrap' }}>{index + 1}</td>
                        <td style={{ padding: '12px', fontSize: '13px', color: '#111827', whiteSpace: 'nowrap' }}>{block.qaInfo?.type || '-'}</td>
                        <td style={{ padding: '12px', fontSize: '13px', color: '#111827', whiteSpace: 'nowrap' }}>{block.qaInfo?.creator || '-'}</td>
                        <td style={{ padding: '12px', fontSize: '13px', color: '#111827', whiteSpace: 'nowrap' }}>{block.qaInfo?.createdDate || '-'}</td>
                        <td style={{ padding: '12px', fontSize: '13px', color: '#111827', whiteSpace: 'nowrap' }}>{block.qaInfo?.completedDate || '-'}</td>
                        <td style={{ padding: '12px', fontSize: '13px', color: '#111827', whiteSpace: 'nowrap' }}>{block.qaInfo?.lastUpdater || '-'}</td>
                        <td style={{ padding: '12px', fontSize: '13px', color: '#111827', whiteSpace: 'nowrap' }}>{block.qaInfo?.lastUpdatedDate || '-'}</td>
                        <td style={{ padding: '12px', fontSize: '13px', color: '#111827', whiteSpace: 'nowrap' }}>{block.qaInfo?.status || '-'}</td>
                        <td style={{ padding: '12px', fontSize: '13px', color: '#111827', whiteSpace: 'nowrap' }}>{block.qaInfo?.attachment || '-'}</td>
                        <td style={{ padding: '12px', fontSize: '12px', color: '#374151', maxWidth: '400px' }}>
                          {block.qaContent ? (
                            <div style={{
                              whiteSpace: 'pre-wrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              display: '-webkit-box',
                              WebkitLineClamp: 3,
                              WebkitBoxOrient: 'vertical',
                            }}>
                              {block.qaContent}
                            </div>
                          ) : (
                            <span style={{ color: '#9CA3AF' }}>-</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* 詳細表示（展開可能） */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', maxHeight: '400px', overflowY: 'auto', marginBottom: '24px' }}>
              {parsedBlocks.filter(b => b.isSelected).map((block, index) => (
                <div
                  key={block.id}
                  style={{
                    padding: '16px',
                    border: '1px solid #E5E7EB',
                    borderRadius: '8px',
                    backgroundColor: '#FFFFFF',
                  }}
                >
                  <h4 style={{ margin: '0 0 12px 0', fontSize: '16px', fontWeight: '600', color: '#111827' }}>
                    QAやり取り #{index + 1}
                  </h4>
                  
                  {block.qaInfo && (
                    <div style={{ marginBottom: '12px', padding: '12px', backgroundColor: '#F9FAFB', borderRadius: '6px' }}>
                      <div style={{ fontSize: '13px', fontWeight: '600', color: '#374151', marginBottom: '8px' }}>QA情報（詳細）</div>
                      <div style={{ fontSize: '12px', color: '#6B7280', display: 'grid', gridTemplateColumns: '150px 1fr', gap: '4px' }}>
                        <div>タイプ:</div>
                        <div>{block.qaInfo.type || '-'}</div>
                        <div>作成者:</div>
                        <div>{block.qaInfo.creator || '-'}</div>
                        <div>作成日:</div>
                        <div>{block.qaInfo.createdDate || '-'}</div>
                        <div>作成完了日:</div>
                        <div>{block.qaInfo.completedDate || '-'}</div>
                        <div>最終更新者:</div>
                        <div>{block.qaInfo.lastUpdater || '-'}</div>
                        <div>最終更新日:</div>
                        <div>{block.qaInfo.lastUpdatedDate || '-'}</div>
                        <div>ステータス:</div>
                        <div>{block.qaInfo.status || '-'}</div>
                        <div>添付:</div>
                        <div>{block.qaInfo.attachment || '-'}</div>
                      </div>
                    </div>
                  )}
                  
                  {block.qaContent && (
                    <div style={{ marginBottom: '12px' }}>
                      <div style={{ fontSize: '13px', fontWeight: '600', color: '#374151', marginBottom: '8px' }}>QA内容</div>
                      <div style={{ padding: '12px', backgroundColor: '#F9FAFB', borderRadius: '6px', fontSize: '12px', color: '#374151', whiteSpace: 'pre-wrap', maxHeight: '200px', overflowY: 'auto' }}>
                        {block.qaContent}
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>

            <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end' }}>
              <button
                onClick={() => setCurrentStep('review')}
                style={{
                  padding: '10px 20px',
                  backgroundColor: '#F3F4F6',
                  color: '#374151',
                  border: 'none',
                  borderRadius: '8px',
                  fontSize: '14px',
                  fontWeight: '500',
                  cursor: 'pointer',
                }}
              >
                戻る
              </button>
              <button
                onClick={handleGenerateMetadata}
                disabled={isProcessing}
                style={{
                  padding: '10px 20px',
                  backgroundColor: isProcessing ? '#9CA3AF' : '#3B82F6',
                  color: '#FFFFFF',
                  border: 'none',
                  borderRadius: '8px',
                  fontSize: '14px',
                  fontWeight: '500',
                  cursor: isProcessing ? 'not-allowed' : 'pointer',
                  opacity: isProcessing ? 0.5 : 1,
                }}
              >
                次へ: 要約とメタデータを生成
              </button>
            </div>
          </div>
        )}

        {/* ステップ4: 抽出中、ステップ6: 生成中、ステップ7: 登録確認 */}
        {(currentStep === 'extracting' || currentStep === 'generating' || currentStep === 'confirming') && (
          <div>
            <div style={{ marginBottom: '16px' }}>
              <h3 style={{ margin: '0 0 8px 0', fontSize: '18px', fontWeight: '600', color: '#111827' }}>
                {currentStep === 'extracting' && 'QA情報とQA内容を抽出中...'}
                {currentStep === 'generating' && '要約とメタデータを生成中...'}
                {currentStep === 'confirming' && '登録内容の確認'}
              </h3>
              {processingMessage && (
                <p style={{ margin: 0, fontSize: '14px', color: '#6B7280' }}>
                  {processingMessage}
                </p>
              )}
            </div>

            {currentStep === 'confirming' && (
              <>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', maxHeight: '400px', overflowY: 'auto', marginBottom: '24px' }}>
                  {parsedBlocks.filter(b => b.isSelected).map((block, index) => (
                    <div
                      key={block.id}
                      style={{
                        padding: '16px',
                        border: '1px solid #E5E7EB',
                        borderRadius: '8px',
                        backgroundColor: '#FFFFFF',
                      }}
                    >
                      <h4 style={{ margin: '0 0 12px 0', fontSize: '16px', fontWeight: '600', color: '#111827' }}>
                        QAやり取り #{index + 1}
                      </h4>
                      
                      {block.qaInfo && (
                        <div style={{ marginBottom: '12px', padding: '12px', backgroundColor: '#F9FAFB', borderRadius: '6px' }}>
                          <div style={{ fontSize: '13px', fontWeight: '600', color: '#374151', marginBottom: '8px' }}>QA情報</div>
                          <div style={{ fontSize: '12px', color: '#6B7280', display: 'grid', gridTemplateColumns: '150px 1fr', gap: '4px' }}>
                            <div>タイプ:</div>
                            <div>{block.qaInfo.type || '-'}</div>
                            <div>作成者:</div>
                            <div>{block.qaInfo.creator || '-'}</div>
                            <div>作成日:</div>
                            <div>{block.qaInfo.createdDate || '-'}</div>
                            <div>作成完了日:</div>
                            <div>{block.qaInfo.completedDate || '-'}</div>
                            <div>最終更新者:</div>
                            <div>{block.qaInfo.lastUpdater || '-'}</div>
                            <div>最終更新日:</div>
                            <div>{block.qaInfo.lastUpdatedDate || '-'}</div>
                            <div>ステータス:</div>
                            <div>{block.qaInfo.status || '-'}</div>
                            <div>添付:</div>
                            <div>{block.qaInfo.attachment || '-'}</div>
                          </div>
                        </div>
                      )}
                      
                      {block.qaContent && (
                        <div style={{ marginBottom: '12px' }}>
                          <div style={{ fontSize: '13px', fontWeight: '600', color: '#374151', marginBottom: '8px' }}>QA内容</div>
                          <div style={{ padding: '12px', backgroundColor: '#F9FAFB', borderRadius: '6px', fontSize: '12px', color: '#374151', whiteSpace: 'pre-wrap', maxHeight: '150px', overflowY: 'auto' }}>
                            {block.qaContent.substring(0, 300)}
                            {block.qaContent.length > 300 && '...'}
                          </div>
                        </div>
                      )}
                      
                      {block.summary && (
                        <div style={{ marginBottom: '12px' }}>
                          <div style={{ fontSize: '13px', fontWeight: '600', color: '#374151', marginBottom: '8px' }}>要約</div>
                          <div style={{ padding: '12px', backgroundColor: '#F0F9FF', borderRadius: '6px', fontSize: '12px', color: '#374151' }}>
                            {block.summary}
                          </div>
                        </div>
                      )}
                      
                      {block.keywords && block.keywords.length > 0 && (
                        <div>
                          <div style={{ fontSize: '13px', fontWeight: '600', color: '#374151', marginBottom: '8px' }}>キーワード</div>
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                            {block.keywords.map((keyword, idx) => (
                              <span
                                key={idx}
                                style={{
                                  padding: '4px 8px',
                                  backgroundColor: '#DBEAFE',
                                  color: '#1E40AF',
                                  borderRadius: '4px',
                                  fontSize: '11px',
                                }}
                              >
                                {keyword}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end' }}>
                  <button
                    onClick={() => setCurrentStep('review')}
                    style={{
                      padding: '10px 20px',
                      backgroundColor: '#F3F4F6',
                      color: '#374151',
                      border: 'none',
                      borderRadius: '8px',
                      fontSize: '14px',
                      fontWeight: '500',
                      cursor: 'pointer',
                    }}
                  >
                    戻る
                  </button>
                  <button
                    onClick={handleBulkSave}
                    style={{
                      padding: '10px 20px',
                      backgroundColor: '#10B981',
                      color: '#FFFFFF',
                      border: 'none',
                      borderRadius: '8px',
                      fontSize: '14px',
                      fontWeight: '500',
                      cursor: 'pointer',
                    }}
                  >
                    一括登録
                  </button>
                </div>
              </>
            )}

            {currentStep === 'extracting' && (
              <div style={{ marginTop: '24px', textAlign: 'center', padding: '20px', backgroundColor: '#F3F4F6', borderRadius: '8px' }}>
                <div style={{ fontSize: '14px', color: '#6B7280' }}>
                  {processingMessage}
                </div>
              </div>
            )}

            {currentStep === 'generating' && (
              <div style={{ marginTop: '24px' }}>
                <div style={{ textAlign: 'center', padding: '20px', backgroundColor: '#F3F4F6', borderRadius: '8px', marginBottom: '16px' }}>
                  <div style={{ fontSize: '14px', color: '#6B7280', fontWeight: '600', marginBottom: '8px' }}>
                    要約とメタデータを生成中...
                  </div>
                  {processingMessage && (
                    <div style={{ fontSize: '13px', color: '#6B7280' }}>
                      {processingMessage}
                    </div>
                  )}
                </div>
                {!processingMessage && (
                  <div style={{ textAlign: 'center', padding: '20px', backgroundColor: '#FEF3C7', borderRadius: '8px', marginBottom: '16px' }}>
                    <div style={{ fontSize: '13px', color: '#92400E' }}>
                      処理を開始しています。しばらくお待ちください...
                    </div>
                  </div>
                )}

                {/* 抽出で取得したQA情報を表示 */}
                <div style={{ marginTop: '24px', overflowX: 'auto' }}>
                  <div style={{
                    border: '1px solid #E5E7EB',
                    borderRadius: '12px',
                    overflow: 'hidden',
                    backgroundColor: '#FFFFFF',
                    minWidth: '1200px',
                  }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                      <thead>
                        <tr style={{ backgroundColor: '#F9FAFB' }}>
                          <th style={{ padding: '12px', textAlign: 'left', fontWeight: '600', color: '#374151', fontSize: '13px', borderBottom: '2px solid #E5E7EB', whiteSpace: 'nowrap' }}>#</th>
                          <th style={{ padding: '12px', textAlign: 'left', fontWeight: '600', color: '#374151', fontSize: '13px', borderBottom: '2px solid #E5E7EB', whiteSpace: 'nowrap' }}>タイプ</th>
                          <th style={{ padding: '12px', textAlign: 'left', fontWeight: '600', color: '#374151', fontSize: '13px', borderBottom: '2px solid #E5E7EB', whiteSpace: 'nowrap' }}>作成者</th>
                          <th style={{ padding: '12px', textAlign: 'left', fontWeight: '600', color: '#374151', fontSize: '13px', borderBottom: '2px solid #E5E7EB', whiteSpace: 'nowrap' }}>作成日</th>
                          <th style={{ padding: '12px', textAlign: 'left', fontWeight: '600', color: '#374151', fontSize: '13px', borderBottom: '2px solid #E5E7EB', whiteSpace: 'nowrap' }}>作成完了日</th>
                          <th style={{ padding: '12px', textAlign: 'left', fontWeight: '600', color: '#374151', fontSize: '13px', borderBottom: '2px solid #E5E7EB', whiteSpace: 'nowrap' }}>最終更新者</th>
                          <th style={{ padding: '12px', textAlign: 'left', fontWeight: '600', color: '#374151', fontSize: '13px', borderBottom: '2px solid #E5E7EB', whiteSpace: 'nowrap' }}>最終更新日</th>
                          <th style={{ padding: '12px', textAlign: 'left', fontWeight: '600', color: '#374151', fontSize: '13px', borderBottom: '2px solid #E5E7EB', whiteSpace: 'nowrap' }}>ステータス</th>
                          <th style={{ padding: '12px', textAlign: 'left', fontWeight: '600', color: '#374151', fontSize: '13px', borderBottom: '2px solid #E5E7EB', whiteSpace: 'nowrap' }}>添付</th>
                          <th style={{ padding: '12px', textAlign: 'left', fontWeight: '600', color: '#374151', fontSize: '13px', borderBottom: '2px solid #E5E7EB', whiteSpace: 'nowrap' }}>生成状況</th>
                        </tr>
                      </thead>
                      <tbody>
                        {parsedBlocks.filter(b => b.isSelected && b.qaInfo).map((block, index) => (
                          <tr key={block.id} style={{ borderBottom: '1px solid #E5E7EB' }}>
                            <td style={{ padding: '12px', fontSize: '13px', color: '#6B7280', whiteSpace: 'nowrap' }}>{index + 1}</td>
                            <td style={{ padding: '12px', fontSize: '13px', color: '#111827', whiteSpace: 'nowrap' }}>{block.qaInfo?.type || '-'}</td>
                            <td style={{ padding: '12px', fontSize: '13px', color: '#111827', whiteSpace: 'nowrap' }}>{block.qaInfo?.creator || '-'}</td>
                            <td style={{ padding: '12px', fontSize: '13px', color: '#111827', whiteSpace: 'nowrap' }}>{block.qaInfo?.createdDate || '-'}</td>
                            <td style={{ padding: '12px', fontSize: '13px', color: '#111827', whiteSpace: 'nowrap' }}>{block.qaInfo?.completedDate || '-'}</td>
                            <td style={{ padding: '12px', fontSize: '13px', color: '#111827', whiteSpace: 'nowrap' }}>{block.qaInfo?.lastUpdater || '-'}</td>
                            <td style={{ padding: '12px', fontSize: '13px', color: '#111827', whiteSpace: 'nowrap' }}>{block.qaInfo?.lastUpdatedDate || '-'}</td>
                            <td style={{ padding: '12px', fontSize: '13px', color: '#111827', whiteSpace: 'nowrap' }}>{block.qaInfo?.status || '-'}</td>
                            <td style={{ padding: '12px', fontSize: '13px', color: '#111827', whiteSpace: 'nowrap' }}>{block.qaInfo?.attachment || '-'}</td>
                            <td style={{ padding: '12px', fontSize: '12px', color: '#374151', whiteSpace: 'nowrap' }}>
                              {block.summary ? (
                                <span style={{ color: '#10B981', fontWeight: '600' }}>✓ 生成完了</span>
                              ) : (
                                <span style={{ color: '#6B7280' }}>生成中...</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
