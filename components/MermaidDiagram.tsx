 'use client';
 
 import React, { useEffect, useMemo, useRef, useState } from 'react';
 import { renderMermaidDiagram } from '@/lib/mermaidLoader';
 
 interface MermaidDiagramProps {
   diagramCode: string;
   diagramId: string;
 }
 
 const isMermaidErrorSvg = (value: string) => {
   const lower = value.toLowerCase();
   return lower.includes('syntax error in text') || lower.includes('mermaid version');
 };
 
 export default function MermaidDiagram({ diagramCode, diagramId }: MermaidDiagramProps) {
   const [svg, setSvg] = useState<string>('');
   const [hasError, setHasError] = useState(false);
   const diagramIdRef = useRef(diagramId || `mermaid-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`);
   const normalizedCode = useMemo(() => diagramCode.trim(), [diagramCode]);
 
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
         <code>{diagramCode}</code>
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
 }
