 'use client';
 
 import React, { useEffect, useMemo, useState } from 'react';
 import { callTauriCommand } from '@/lib/localFirebase';
 
 interface PlantUMLDiagramProps {
   diagramCode: string;
   diagramId: string;
 }
 
 const toBase64 = (data: ArrayBuffer | Uint8Array | number[]): string => {
   const bytes = data instanceof Uint8Array
     ? data
     : data instanceof ArrayBuffer
       ? new Uint8Array(data)
       : new Uint8Array(data);
   let binary = '';
   bytes.forEach((b) => {
     binary += String.fromCharCode(b);
   });
   return typeof window !== 'undefined' ? window.btoa(binary) : '';
 };
 
 export default function PlantUMLDiagram({ diagramCode }: PlantUMLDiagramProps) {
   const [svgData, setSvgData] = useState<string>('');
   const [hasError, setHasError] = useState(false);
   const normalizedCode = useMemo(() => diagramCode.trim(), [diagramCode]);
 
   useEffect(() => {
     let cancelled = false;
     setHasError(false);
 
     if (!normalizedCode) {
       setSvgData('');
       return;
     }
 
     (async () => {
       try {
         const result = await callTauriCommand('render_plantuml', {
           code: normalizedCode,
           format: 'svg',
         });
         if (cancelled) return;
         if (!result) {
           setSvgData('');
           setHasError(true);
           return;
         }
         const base64 = toBase64(result);
         setSvgData(`data:image/svg+xml;base64,${base64}`);
       } catch {
         if (!cancelled) {
           setSvgData('');
           setHasError(true);
         }
       }
     })();
 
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
 
   if (!svgData) {
     return (
       <div style={{ color: '#6B7280', fontSize: '12px' }}>
         PlantUML図をレンダリング中...
       </div>
     );
   }
 
   return (
     <img
       src={svgData}
       alt="PlantUML Diagram"
       style={{ maxWidth: '100%', height: 'auto' }}
     />
   );
 }
