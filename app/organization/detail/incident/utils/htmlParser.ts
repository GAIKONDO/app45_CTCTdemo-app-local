/**
 * HTMLファイルをパースしてトピックに分割するユーティリティ
 */

/**
 * HTMLからテキストを抽出（HTMLタグを除去）
 */
export function stripHtml(html: string): string {
  // サーバーサイドとクライアントサイドの両方で動作するように実装
  if (typeof document !== 'undefined') {
    const tmp = document.createElement('DIV');
    tmp.innerHTML = html;
    return tmp.textContent || tmp.innerText || '';
  } else {
    // サーバーサイド: 正規表現でHTMLタグを除去
    return html
      .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
      .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
      .replace(/<[^>]+>/g, '')
      .replace(/&nbsp;/g, ' ')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&amp;/g, '&')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/\s+/g, ' ')
      .trim();
  }
}

/**
 * HTMLエンティティをデコード
 */
function decodeHtmlEntities(text: string): string {
  const entities: Record<string, string> = {
    '&nbsp;': ' ',
    '&lt;': '<',
    '&gt;': '>',
    '&amp;': '&',
    '&quot;': '"',
    '&#39;': "'",
    '&apos;': "'",
  };
  
  return text.replace(/&[#\w]+;/g, (match) => {
    return entities[match] || match;
  });
}

/**
 * テーブルセルからテキストを抽出
 */
function extractCellText(cellHtml: string): string {
  // スクリプトとスタイルを除去
  let text = cellHtml
    .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '');
  
  // インライン要素を保持しつつ、ブロック要素を改行に変換
  text = text
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n')
    .replace(/<\/div>/gi, '\n')
    .replace(/<\/li>/gi, '\n');
  
  // HTMLタグを除去
  text = text.replace(/<[^>]+>/g, '');
  
  // HTMLエンティティをデコード
  text = decodeHtmlEntities(text);
  
  // 連続する空白や改行を整理
  text = text
    .replace(/\n\s*\n\s*\n/g, '\n\n')
    .replace(/[ \t]+/g, ' ')
    .trim();
  
  return text;
}

/**
 * HTMLテーブルをMarkdown形式に変換（ネストされたテーブルにも対応）
 */
export function tableToMarkdown(tableHtml: string): string {
  const rows: string[][] = [];
  let headers: string[] = [];
  
  // ネストされたテーブルを一時的に置き換え（後で復元）
  const nestedTables: string[] = [];
  let processedHtml = tableHtml;
  const nestedTablePattern = /<table[^>]*>[\s\S]*?<\/table>/gi;
  let nestedMatch;
  let nestedIndex = 0;
  
  while ((nestedMatch = nestedTablePattern.exec(tableHtml)) !== null) {
    // 最外側のテーブルはスキップ
    if (nestedMatch.index === 0 && nestedMatch[0] === tableHtml.trim()) {
      continue;
    }
    // ネストされたテーブルをプレースホルダーに置き換え
    const placeholder = `__NESTED_TABLE_${nestedIndex}__`;
    nestedTables.push(nestedMatch[0]);
    processedHtml = processedHtml.replace(nestedMatch[0], placeholder);
    nestedIndex++;
  }
  
  // TH要素（ヘッダー）を抽出
  const headerPattern = /<th[^>]*>([\s\S]*?)<\/th>/gi;
  const headerMatches = Array.from(processedHtml.matchAll(headerPattern));
  if (headerMatches.length > 0) {
    headers = headerMatches.map(match => {
      let text = extractCellText(match[1]).trim();
      // プレースホルダーを元に戻す
      nestedTables.forEach((nestedTable, idx) => {
        const placeholder = `__NESTED_TABLE_${idx}__`;
        if (text.includes(placeholder)) {
          // ネストされたテーブルを簡潔な表現に変換
          const nestedText = stripHtml(nestedTable).substring(0, 50);
          text = text.replace(placeholder, `[テーブル: ${nestedText}...]`);
        }
      });
      return text;
    });
  }
  
  // TR要素（行）を抽出
  const rowPattern = /<tr[^>]*>([\s\S]*?)<\/tr>/gi;
  const rowMatches = Array.from(processedHtml.matchAll(rowPattern));
  
  for (const rowMatch of rowMatches) {
    const rowHtml = rowMatch[1];
    
    // THが含まれている行はスキップ（既にヘッダーとして処理済み）
    if (rowHtml.includes('<th')) {
      continue;
    }
    
    // TD要素（セル）を抽出
    const cellPattern = /<td[^>]*>([\s\S]*?)<\/td>/gi;
    const cellMatches = Array.from(rowHtml.matchAll(cellPattern));
    
    if (cellMatches.length > 0) {
      const cells = cellMatches.map(match => {
        let cellText = extractCellText(match[1]).trim();
        // プレースホルダーを元に戻す
        nestedTables.forEach((nestedTable, idx) => {
          const placeholder = `__NESTED_TABLE_${idx}__`;
          if (cellText.includes(placeholder)) {
            // ネストされたテーブルをMarkdown形式に変換
            const nestedMarkdown = tableToMarkdown(nestedTable);
            if (nestedMarkdown) {
              cellText = cellText.replace(placeholder, '\n\n' + nestedMarkdown + '\n\n');
            } else {
              const nestedText = stripHtml(nestedTable).substring(0, 100);
              cellText = cellText.replace(placeholder, `[テーブル: ${nestedText}...]`);
            }
          }
        });
        return cellText;
      });
      // 空の行はスキップ
      if (cells.some(cell => cell.length > 0)) {
        rows.push(cells);
      }
    }
  }
  
  // ヘッダーがない場合、最初の行をヘッダーとして使用
  if (headers.length === 0 && rows.length > 0) {
    headers = rows[0];
    rows.shift();
  }
  
  // Markdownテーブルを生成
  if (headers.length === 0 && rows.length === 0) {
    return '';
  }
  
  let markdown = '';
  
  // ヘッダー行
  if (headers.length > 0) {
    markdown += '| ' + headers.join(' | ') + ' |\n';
    markdown += '| ' + headers.map(() => '---').join(' | ') + ' |\n';
  }
  
  // データ行
  for (const row of rows) {
    // ヘッダーよりセル数が少ない場合は空セルで埋める
    while (row.length < headers.length) {
      row.push('');
    }
    // ヘッダーよりセル数が多い場合は切り詰める
    const cells = row.slice(0, headers.length || row.length);
    // セル内の改行を<br>に変換（Markdownテーブル内では改行が問題になるため）
    const processedCells = cells.map(cell => {
      // セル内に改行がある場合は、最初の数文字のみ表示
      if (cell.includes('\n')) {
        const lines = cell.split('\n').filter(l => l.trim());
        return lines.length > 3 ? lines.slice(0, 3).join(' | ') + '...' : lines.join(' | ');
      }
      return cell;
    });
    markdown += '| ' + processedCells.join(' | ') + ' |\n';
  }
  
  return markdown.trim();
}

/**
 * ラベル-値のペアを抽出（TR構造から）
 */
function extractLabelValuePairs(html: string): Array<{ label: string; value: string }> {
  const pairs: Array<{ label: string; value: string }> = [];
  
  // TR要素を抽出
  const trPattern = /<tr[^>]*>([\s\S]*?)<\/tr>/gi;
  const trMatches = Array.from(html.matchAll(trPattern));
  
  for (const trMatch of trMatches) {
    const trHtml = trMatch[1];
    
    // TD要素を抽出
    const tdPattern = /<td[^>]*>([\s\S]*?)<\/td>/gi;
    const tdMatches = Array.from(trHtml.matchAll(tdPattern));
    
    if (tdMatches.length >= 2) {
      const label = extractCellText(tdMatches[0][1]).trim();
      const value = extractCellText(tdMatches[1][1]).trim();
      
      // ラベルと値の両方が存在する場合のみ追加
      if (label && value) {
        pairs.push({ label, value });
      }
    }
  }
  
  return pairs;
}

/**
 * HTMLから見出しを抽出
 */
export function extractHeadings(html: string): Array<{ level: number; text: string; position: number }> {
  const headings: Array<{ level: number; text: string; position: number }> = [];
  const headingPattern = /<(h[1-6])[^>]*>([\s\S]*?)<\/h[1-6]>/gi;
  let match;
  let position = 0;

  while ((match = headingPattern.exec(html)) !== null) {
    const level = parseInt(match[1].substring(1));
    const text = stripHtml(match[2]).trim();
    if (text) {
      position = match.index;
      headings.push({
        level,
        text,
        position,
      });
    }
  }

  return headings;
}

/**
 * PREタグの内容を抽出（コードブロックとして保持）
 */
function extractPreContent(html: string): string {
  const prePattern = /<pre[^>]*>([\s\S]*?)<\/pre>/gi;
  const matches = Array.from(html.matchAll(prePattern));
  
  if (matches.length === 0) {
    return '';
  }
  
  return matches.map(match => {
    let content = match[1];
    // HTMLエンティティをデコード
    content = decodeHtmlEntities(content);
    // コードブロック形式で返す
    return '```\n' + content.trim() + '\n```';
  }).join('\n\n');
}

/**
 * HTMLからセクションを抽出（見出しベース、フォーマットを保持）
 */
export function extractSectionsByHeadings(html: string): Array<{
  title: string;
  level: number;
  content: string;
  startPosition: number;
  endPosition: number;
}> {
  const sections: Array<{
    title: string;
    level: number;
    content: string;
    startPosition: number;
    endPosition: number;
  }> = [];

  const headings = extractHeadings(html);
  
  if (headings.length === 0) {
    // 見出しがない場合、全体を1つのセクションとして扱う
    // テーブルやPREタグを優先的に処理
    const tables = extractTables(html);
    const preContent = extractPreContent(html);
    
    let content = '';
    if (tables.length > 0) {
      content = tables.map(t => `## ${t.title}\n\n${t.markdown || t.content}`).join('\n\n');
    }
    if (preContent) {
      content += (content ? '\n\n' : '') + preContent;
    }
    if (!content) {
      content = stripHtml(html).trim();
    }
    
    if (content) {
      sections.push({
        title: 'コンテンツ',
        level: 1,
        content,
        startPosition: 0,
        endPosition: html.length,
      });
    }
    return sections;
  }

  // 各見出しの間のコンテンツを抽出
  for (let i = 0; i < headings.length; i++) {
    const heading = headings[i];
    const nextHeading = headings[i + 1];
    
    const startPosition = heading.position;
    const endPosition = nextHeading ? nextHeading.position : html.length;
    
    // 見出しから次の見出しまでのコンテンツを抽出
    const sectionHtml = html.substring(startPosition, endPosition);
    
    // セクション内のテーブルを抽出
    const sectionTables = extractTables(sectionHtml);
    const sectionPre = extractPreContent(sectionHtml);
    
    let content = '';
    
    // テーブルがある場合はMarkdown形式で追加
    if (sectionTables.length > 0) {
      content = sectionTables.map(t => t.markdown || t.content).join('\n\n');
    }
    
    // PREタグの内容を追加
    if (sectionPre) {
      content += (content ? '\n\n' : '') + sectionPre;
    }
    
    // テーブルやPREがない場合は、テキストを抽出
    if (!content) {
      // テーブルを除外してテキストを抽出
      let textHtml = sectionHtml;
      sectionTables.forEach(table => {
        const tablePattern = new RegExp(table.markdown.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
        textHtml = textHtml.replace(/<table[^>]*>[\s\S]*?<\/table>/gi, '');
      });
      content = stripHtml(textHtml).trim();
    }
    
    if (content) {
      sections.push({
        title: heading.text,
        level: heading.level,
        content,
        startPosition,
        endPosition,
      });
    }
  }

  return sections;
}

/**
 * HTMLからテーブルを抽出（Markdown形式で保持）
 */
export function extractTables(html: string): Array<{
  title: string;
  content: string;
  position: number;
  markdown: string;
  isLabelValueTable: boolean;
}> {
  const tables: Array<{
    title: string;
    content: string;
    position: number;
    markdown: string;
    isLabelValueTable: boolean;
  }> = [];
  
  const tablePattern = /<table[^>]*>([\s\S]*?)<\/table>/gi;
  let match;
  
  while ((match = tablePattern.exec(html)) !== null) {
    const tableHtml = match[0];
    const text = stripHtml(tableHtml).trim();
    
    if (!text) {
      continue;
    }
    
    // 直前の見出しをタイトルとして使用
    const beforeTable = html.substring(0, match.index);
    const headingMatch = beforeTable.match(/<h[1-6][^>]*>([\s\S]*?)<\/h[1-6]>/i);
    const title = headingMatch ? stripHtml(headingMatch[1]).trim() : `テーブル ${tables.length + 1}`;
    
    // テーブルをMarkdownに変換
    const markdown = tableToMarkdown(tableHtml);
    
    // ラベル-値のペア形式かどうかを判定
    const pairs = extractLabelValuePairs(tableHtml);
    const isLabelValueTable = pairs.length > 0 && pairs.length <= 10; // 10個以下のペアはラベル-値形式とみなす
    
    // ラベル-値形式の場合は、より読みやすい形式で表示
    let finalContent = '';
    if (isLabelValueTable && markdown) {
      // Markdownテーブル形式を使用
      finalContent = markdown;
    } else if (isLabelValueTable) {
      // Markdown変換に失敗した場合は、ラベル-値形式で表示
      finalContent = pairs.map(p => `**${p.label}**: ${p.value}`).join('\n\n');
    } else if (markdown) {
      // 通常のテーブル形式
      finalContent = markdown;
    } else {
      // フォールバック: テキストのみ
      finalContent = text;
    }
    
    tables.push({
      title,
      content: finalContent || text,
      position: match.index,
      markdown: finalContent || markdown || text,
      isLabelValueTable,
    });
  }
  
  return tables;
}

/**
 * HTMLからリストを抽出
 */
export function extractLists(html: string): Array<{
  title: string;
  items: string[];
  position: number;
}> {
  const lists: Array<{
    title: string;
    items: string[];
    position: number;
  }> = [];
  
  const listPattern = /<(ul|ol)[^>]*>([\s\S]*?)<\/(ul|ol)>/gi;
  let match;
  
  while ((match = listPattern.exec(html)) !== null) {
    const listHtml = match[0];
    const items: string[] = [];
    
    // リストアイテムを抽出
    const itemPattern = /<li[^>]*>([\s\S]*?)<\/li>/gi;
    let itemMatch;
    while ((itemMatch = itemPattern.exec(listHtml)) !== null) {
      const itemText = stripHtml(itemMatch[1]).trim();
      if (itemText) {
        items.push(itemText);
      }
    }
    
    if (items.length > 0) {
      // 直前の見出しをタイトルとして使用
      const beforeList = html.substring(0, match.index);
      const headingMatch = beforeList.match(/<h[1-6][^>]*>([\s\S]*?)<\/h[1-6]>/i);
      const title = headingMatch ? stripHtml(headingMatch[1]).trim() : `リスト ${lists.length + 1}`;
      
      lists.push({
        title,
        items,
        position: match.index,
      });
    }
  }
  
  return lists;
}

/**
 * QAエントリを抽出（タイプ、メタデータ、内容を含む）
 */
function extractQAEntries(html: string): Array<{
  type: string;
  metadata: Record<string, string>;
  content: string;
  position: number;
}> {
  const entries: Array<{
    type: string;
    metadata: Record<string, string>;
    content: string;
    position: number;
  }> = [];

  // QA情報のメインテーブルを検出（class="x1h"でQA情報と内容の2列）
  const mainTablePattern = /<table[^>]*class=["']?x1h["']?[^>]*>([\s\S]*?)<\/table>/gi;
  const mainTableMatch = html.match(mainTablePattern);
  
  if (!mainTableMatch) {
    return entries;
  }

  // メインテーブル内の各行（TR）を抽出
  const mainTableHtml = mainTableMatch[0];
  const trPattern = /<tr[^>]*>([\s\S]*?)<\/tr>/gi;
  const trMatches = Array.from(mainTableHtml.matchAll(trPattern));

  // ヘッダー行をスキップ
  for (let i = 1; i < trMatches.length; i++) {
    const trHtml = trMatches[i][1];
    
    // 左側の列（QA情報）からタイプとメタデータを抽出
    const leftColumnPattern = /<td[^>]*class=["']?x1l x50["']?[^>]*>([\s\S]*?)<\/td>/i;
    const leftColumnMatch = trHtml.match(leftColumnPattern);
    
    if (!leftColumnMatch) {
      continue;
    }

    const leftColumnHtml = leftColumnMatch[1];
    const metadata: Record<string, string> = {};
    let type = '';

    // タイプを抽出（ResultsTableRN:Type:数字）
    const typePattern = /<span[^>]*id=["']?ResultsTableRN:Type:(\d+)["']?[^>]*title=["']?タイプ["']?[^>]*>([\s\S]*?)<\/span>/i;
    const typeMatch = leftColumnHtml.match(typePattern);
    if (typeMatch) {
      type = extractCellText(typeMatch[2]).trim();
      const entryIndex = typeMatch[1];
      
      // 同じエントリのメタデータを抽出
      const metadataPatterns = [
        { key: '作成者', pattern: new RegExp(`<span[^>]*id=["']?ResultsTableRN:CreatedBy:${entryIndex}["']?[^>]*>([\\s\\S]*?)<\\/span>`, 'i') },
        { key: '作成日', pattern: new RegExp(`<span[^>]*id=["']?ResultsTableRN:CreationDate:${entryIndex}["']?[^>]*>([\\s\\S]*?)<\\/span>`, 'i') },
        { key: '最終更新者', pattern: new RegExp(`<span[^>]*id=["']?ResultsTableRN:LastUpdatedBy:${entryIndex}["']?[^>]*>([\\s\\S]*?)<\\/span>`, 'i') },
        { key: '最終更新日', pattern: new RegExp(`<span[^>]*id=["']?ResultsTableRN:LastUpdateDate:${entryIndex}["']?[^>]*>([\\s\\S]*?)<\\/span>`, 'i') },
        { key: 'ステータス', pattern: new RegExp(`<span[^>]*id=["']?ResultsTableRN:Status:${entryIndex}["']?[^>]*>([\\s\\S]*?)<\\/span>`, 'i') },
      ];

      for (const { key, pattern } of metadataPatterns) {
        const match = leftColumnHtml.match(pattern);
        if (match) {
          metadata[key] = extractCellText(match[1]).trim();
        }
      }
    }

    // 右側の列（内容）を抽出
    const rightColumnPattern = /<td[^>]*class=["']?x1l x50["']?[^>]*noWrap[^>]*>([\s\S]*?)<\/td>/i;
    const rightColumnMatch = trHtml.match(rightColumnPattern);
    let content = '';
    
    if (rightColumnMatch) {
      const rightColumnHtml = rightColumnMatch[1];
      // ContentsFormattedTxtを抽出
      const contentPattern = new RegExp(`<span[^>]*id=["']?ResultsTableRN:ContentsFormattedTxt:${typeMatch ? typeMatch[1] : '\\d+'}["']?[^>]*>([\\s\\S]*?)<\\/span>`, 'i');
      const contentMatch = rightColumnHtml.match(contentPattern);
      
      if (contentMatch) {
        const contentHtml = contentMatch[1];
        // PREタグの内容を抽出
        const preMatch = contentHtml.match(/<pre[^>]*>([\s\S]*?)<\/pre>/i);
        if (preMatch) {
          content = decodeHtmlEntities(preMatch[1]).trim();
        } else {
          content = extractCellText(contentHtml).trim();
        }
      }
    }

    if (type || content) {
      entries.push({
        type: type || '不明',
        metadata,
        content,
        position: trMatches[i].index || 0,
      });
    }
  }

  return entries;
}

/**
 * QAエントリをタイプごとにグループ化してセクションを作成
 */
function groupQAEntriesByType(entries: Array<{
  type: string;
  metadata: Record<string, string>;
  content: string;
  position: number;
}>): Array<{
  title: string;
  content: string;
  type: 'qa-section';
}> {
  const sections: Array<{
    title: string;
    content: string;
    type: 'qa-section';
  }> = [];

  // タイプごとにグループ化
  const groupedByType: Record<string, typeof entries> = {};
  
  entries.forEach(entry => {
    const typeKey = entry.type || 'その他';
    if (!groupedByType[typeKey]) {
      groupedByType[typeKey] = [];
    }
    groupedByType[typeKey].push(entry);
  });

  // 各タイプごとにセクションを作成
  Object.entries(groupedByType).forEach(([type, typeEntries]) => {
    let sectionContent = '';
    
    typeEntries.forEach((entry, index) => {
      // メタデータをMarkdown形式で追加
      const metadataLines: string[] = [];
      if (entry.metadata['作成者']) {
        metadataLines.push(`**作成者**: ${entry.metadata['作成者']}`);
      }
      if (entry.metadata['作成日']) {
        metadataLines.push(`**作成日**: ${entry.metadata['作成日']}`);
      }
      if (entry.metadata['最終更新者']) {
        metadataLines.push(`**最終更新者**: ${entry.metadata['最終更新者']}`);
      }
      if (entry.metadata['最終更新日']) {
        metadataLines.push(`**最終更新日**: ${entry.metadata['最終更新日']}`);
      }
      if (entry.metadata['ステータス']) {
        metadataLines.push(`**ステータス**: ${entry.metadata['ステータス']}`);
      }

      if (metadataLines.length > 0) {
        sectionContent += `### ${type} #${index + 1}\n\n${metadataLines.join(' | ')}\n\n`;
      } else {
        sectionContent += `### ${type} #${index + 1}\n\n`;
      }

      // 内容を追加
      if (entry.content) {
        // PREタグの内容の場合はコードブロックとして表示
        if (entry.content.includes('\n') && entry.content.length > 100) {
          sectionContent += '```\n' + entry.content + '\n```\n\n';
        } else {
          sectionContent += entry.content + '\n\n';
        }
      }
      
      sectionContent += '---\n\n';
    });

    sections.push({
      title: type,
      content: sectionContent.trim(),
      type: 'qa-section',
    });
  });

  return sections;
}

/**
 * HTMLファイルをトピックに分割（フォーマットを保持、QAエントリをタイプごとにグループ化）
 */
export function parseHtmlToTopics(html: string): Array<{
  title: string;
  content: string;
  type: 'heading' | 'table' | 'list' | 'pre' | 'qa-section';
  level?: number;
}> {
  const topics: Array<{
    title: string;
    content: string;
    type: 'heading' | 'table' | 'list' | 'pre' | 'qa-section';
    level?: number;
  }> = [];

  // スクリプトとスタイルを除去
  let cleanHtml = html
    .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '');

  // QAエントリを抽出
  const qaEntries = extractQAEntries(cleanHtml);
  
  if (qaEntries.length > 0) {
    // QAエントリをタイプごとにグループ化
    const qaSections = groupQAEntriesByType(qaEntries);
    qaSections.forEach(section => {
      topics.push({
        title: section.title,
        content: section.content,
        type: 'qa-section',
      });
    });
    
    // QAエントリを含むテーブル部分を除外してから、他のセクションを抽出
    // QAテーブルの範囲を特定して除外
    const qaTablePattern = /<table[^>]*class=["']?x1h["']?[^>]*>[\s\S]*?<\/table>/gi;
    cleanHtml = cleanHtml.replace(qaTablePattern, '');
  }

  // 見出しベースのセクションを抽出
  const sections = extractSectionsByHeadings(cleanHtml);
  
  // 見出しがある場合
  if (sections.length > 0) {
    sections.forEach(section => {
      // QAセクションと重複しない場合のみ追加
      const isQASection = section.title.includes('QA情報') || section.title.includes('サービス要求');
      if (!isQASection) {
        // セクション内にテーブルやPREが含まれている場合は、そのまま使用
        if (section.content.includes('|') || section.content.includes('```')) {
          topics.push({
            title: section.title,
            content: section.content,
            type: 'heading',
            level: section.level,
          });
        } else {
          // テキストのみの場合は、見出しレベルに応じてMarkdown形式に変換
          const headingPrefix = '#'.repeat(section.level);
          topics.push({
            title: section.title,
            content: `${headingPrefix} ${section.title}\n\n${section.content}`,
            type: 'heading',
            level: section.level,
          });
        }
      }
    });
  } else if (qaEntries.length === 0) {
    // 見出しがなく、QAエントリもない場合、テーブルやPREを直接抽出
    const tables = extractTables(cleanHtml);
    const preContent = extractPreContent(cleanHtml);
    
    if (tables.length > 0) {
      tables.forEach((table, index) => {
        topics.push({
          title: table.title,
          content: table.markdown || table.content,
          type: 'table',
        });
      });
    }
    
    if (preContent) {
      topics.push({
        title: 'コードブロック',
        content: preContent,
        type: 'pre',
      });
    }
    
    // テーブルもPREもない場合のみ、テキストを抽出
    if (topics.length === 0) {
      const text = stripHtml(cleanHtml).trim();
      if (text) {
        topics.push({
          title: 'コンテンツ',
          content: text,
          type: 'heading',
          level: 1,
        });
      }
    }
  }

  // リストを抽出（重複を避けるため、既存のセクションに含まれていないもののみ）
  const lists = extractLists(cleanHtml);
  lists.forEach(list => {
    const listContent = list.items.map(item => `- ${item}`).join('\n');
    // 既存のトピックに含まれていない場合のみ追加
    const isDuplicate = topics.some(topic => 
      topic.content.includes(list.items[0]?.substring(0, 50) || '')
    );
    if (!isDuplicate && list.items.length > 0) {
      topics.push({
        title: list.title,
        content: listContent,
        type: 'list',
      });
    }
  });

  return topics;
}

