/**
 * 日付時刻のユーティリティ関数
 * 
 * 日付時刻は ISO 8601形式（YYYY-MM-DDTHH:mm:ss）で保存されます。
 * 例: "2013-12-27T10:50:17"
 * 
 * 日付部分: 最初の10文字（YYYY-MM-DD）
 * 時刻部分: T以降の8文字（HH:mm:ss）
 * 区切り文字: T（日付と時刻の境界）
 */

/**
 * 日付時刻文字列を正規化（ISO 8601形式に変換）
 * @param dateTimeStr - 様々な形式の日付時刻文字列
 * @returns ISO 8601形式の日付時刻文字列（YYYY-MM-DDTHH:mm:ss）
 * 
 * 対応形式:
 * - "2013/12/27 10:50:17" → "2013-12-27T10:50:17"
 * - "2013-12-27 10:50:17" → "2013-12-27T10:50:17"
 * - "2013-12-27T10:50:17" → "2013-12-27T10:50:17" (そのまま)
 */
export function normalizeDateTime(dateTimeStr: string): string {
  if (!dateTimeStr || !dateTimeStr.trim()) {
    return '';
  }

  // 既にISO 8601形式の場合はそのまま返す
  if (dateTimeStr.includes('T')) {
    return dateTimeStr;
  }

  // スラッシュやハイフンで区切られた形式を処理
  // "2013/12/27 10:50:17" または "2013-12-27 10:50:17"
  const parts = dateTimeStr.trim().split(/\s+/);
  if (parts.length < 2) {
    // 時刻がない場合は日付のみ
    const datePart = parts[0].replace(/\//g, '-');
    return datePart;
  }

  const datePart = parts[0].replace(/\//g, '-');
  const timePart = parts[1];

  // 日付部分を YYYY-MM-DD 形式に正規化
  const dateMatch = datePart.match(/(\d{4})[-\/](\d{1,2})[-\/](\d{1,2})/);
  if (!dateMatch) {
    return dateTimeStr; // パースできない場合は元の文字列を返す
  }

  const year = dateMatch[1];
  const month = dateMatch[2].padStart(2, '0');
  const day = dateMatch[3].padStart(2, '0');

  // 時刻部分を HH:mm:ss 形式に正規化
  const timeMatch = timePart.match(/(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?/);
  if (!timeMatch) {
    return `${year}-${month}-${day}`; // 時刻が無効な場合は日付のみ
  }

  const hour = timeMatch[1].padStart(2, '0');
  const minute = timeMatch[2].padStart(2, '0');
  const second = timeMatch[3] ? timeMatch[3].padStart(2, '0') : '00';

  return `${year}-${month}-${day}T${hour}:${minute}:${second}`;
}

/**
 * ISO 8601形式の日付時刻文字列から日付部分を抽出
 * @param dateTimeStr - ISO 8601形式の日付時刻文字列（例: "2013-12-27T10:50:17"）
 * @returns 日付部分（YYYY-MM-DD形式、例: "2013-12-27"）
 */
export function extractDate(dateTimeStr: string): string {
  if (!dateTimeStr) {
    return '';
  }

  // Tで区切られた場合
  if (dateTimeStr.includes('T')) {
    return dateTimeStr.split('T')[0];
  }

  // スペースで区切られた場合
  if (dateTimeStr.includes(' ')) {
    return dateTimeStr.split(' ')[0].replace(/\//g, '-');
  }

  // 日付のみの場合
  return dateTimeStr.replace(/\//g, '-');
}

/**
 * ISO 8601形式の日付時刻文字列から時刻部分を抽出
 * @param dateTimeStr - ISO 8601形式の日付時刻文字列（例: "2013-12-27T10:50:17"）
 * @returns 時刻部分（HH:mm:ss形式、例: "10:50:17"）
 */
export function extractTime(dateTimeStr: string): string {
  if (!dateTimeStr) {
    return '';
  }

  // Tで区切られた場合
  if (dateTimeStr.includes('T')) {
    return dateTimeStr.split('T')[1] || '';
  }

  // スペースで区切られた場合
  if (dateTimeStr.includes(' ')) {
    return dateTimeStr.split(' ')[1] || '';
  }

  return '';
}

/**
 * ISO 8601形式の日付時刻文字列を表示用の形式に変換
 * @param dateTimeStr - ISO 8601形式の日付時刻文字列（例: "2013-12-27T10:50:17"）
 * @returns 表示用の文字列（例: "2013/12/27 10:50:17"）
 */
export function formatDateTimeForDisplay(dateTimeStr: string): string {
  if (!dateTimeStr) {
    return '';
  }

  const date = extractDate(dateTimeStr);
  const time = extractTime(dateTimeStr);

  if (!time) {
    return date.replace(/-/g, '/');
  }

  return `${date.replace(/-/g, '/')} ${time}`;
}

/**
 * 日付時刻文字列の境界情報を取得
 * @param dateTimeStr - ISO 8601形式の日付時刻文字列
 * @returns 境界情報オブジェクト
 */
export function getDateTimeBoundaries(dateTimeStr: string): {
  datePart: string;
  timePart: string;
  dateStart: number;
  dateEnd: number;
  timeStart: number;
  timeEnd: number;
} {
  if (!dateTimeStr) {
    return {
      datePart: '',
      timePart: '',
      dateStart: 0,
      dateEnd: 0,
      timeStart: 0,
      timeEnd: 0,
    };
  }

  const tIndex = dateTimeStr.indexOf('T');
  
  if (tIndex >= 0) {
    // ISO 8601形式
    return {
      datePart: dateTimeStr.substring(0, tIndex),
      timePart: dateTimeStr.substring(tIndex + 1),
      dateStart: 0,
      dateEnd: tIndex,
      timeStart: tIndex + 1,
      timeEnd: dateTimeStr.length,
    };
  }

  // フォールバック: スペースで区切られている場合
  const spaceIndex = dateTimeStr.indexOf(' ');
  if (spaceIndex >= 0) {
    return {
      datePart: dateTimeStr.substring(0, spaceIndex),
      timePart: dateTimeStr.substring(spaceIndex + 1),
      dateStart: 0,
      dateEnd: spaceIndex,
      timeStart: spaceIndex + 1,
      timeEnd: dateTimeStr.length,
    };
  }

  // 日付のみ
  return {
    datePart: dateTimeStr,
    timePart: '',
    dateStart: 0,
    dateEnd: dateTimeStr.length,
    timeStart: dateTimeStr.length,
    timeEnd: dateTimeStr.length,
  };
}

