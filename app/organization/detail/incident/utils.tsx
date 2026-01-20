'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { renderMermaidDiagram } from '@/lib/mermaidLoader';

// 開発環境でのみログを有効化するヘルパー関数（パフォーマンス最適化）
const isDev = process.env.NODE_ENV === 'development';
export const devLog = (...args: any[]) => {
  if (isDev) {
    console.log(...args);
  }
};
export const devWarn = (...args: any[]) => {
  if (isDev) {
    console.warn(...args);
  }
};

const MermaidBlock = ({ code }: { code: string }) => {
  const [svg, setSvg] = useState<string>('');
  const [hasError, setHasError] = useState(false);
  const diagramIdRef = useRef(`mermaid-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`);
  const normalizedCode = useMemo(() => code.trim(), [code]);
  const isMermaidErrorSvg = (value: string) => {
    const lower = value.toLowerCase();
    return lower.includes('syntax error in text') || lower.includes('mermaid version');
  };

  useEffect(() => {
    let cancelled = false;
    setHasError(false);

    if (!normalizedCode) {
      setSvg('');
      return;
    }

    renderMermaidDiagram(normalizedCode, diagramIdRef.current)
      .then(result => {
        if (cancelled) return;
        if (isMermaidErrorSvg(result)) {
          setSvg('');
          setHasError(true);
          return;
        }
        setSvg(result);
      })
      .catch(() => {
        if (!cancelled) {
          setSvg('');
          setHasError(true);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [normalizedCode]);

  if (hasError) {
    return (
      <pre>
        <code>{code}</code>
      </pre>
    );
  }

  if (!svg) {
    return (
      <div style={{ color: '#6B7280', fontSize: '12px' }}>
        Mermaid図をレンダリング中...
      </div>
    );
  }

  return <div className="mermaid-rendered" dangerouslySetInnerHTML={{ __html: svg }} />;
};

// ReactMarkdown用の共通コンポーネント設定（リンクを新しいタブで開くように）
export const markdownComponents = {
  a: ({ node, ...props }: any) => (
    <a
      {...props}
      target="_blank"
      rel="noopener noreferrer"
    />
  ),
  code: ({ inline, className, children, ...props }: any) => {
    const language = (className || '').replace('language-', '');
    const codeText = String(children ?? '');

    if (!inline && language === 'mermaid') {
      return <MermaidBlock code={codeText} />;
    }

    if (inline) {
      return <code {...props} className={className}>{children}</code>;
    }

    return (
      <pre>
        <code {...props} className={className}>{children}</code>
      </pre>
    );
  },
};

