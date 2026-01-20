'use client';

import { useState, useEffect } from 'react';
import { callTauriCommand } from '@/lib/localFirebase';

interface SelectHtmlFileModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelect: (filePath: string) => void;
  htmlFolderPath?: string;
}

export default function SelectHtmlFileModal({
  isOpen,
  onClose,
  onSelect,
  htmlFolderPath = 'data/HTML',
}: SelectHtmlFileModalProps) {
  const [htmlFiles, setHtmlFiles] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedFile, setSelectedFile] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      loadHtmlFiles();
    } else {
      setHtmlFiles([]);
      setSelectedFile(null);
      setError(null);
    }
  }, [isOpen, htmlFolderPath]);

  const loadHtmlFiles = async () => {
    setLoading(true);
    setError(null);
    try {
      // プロジェクトルートを取得
      const projectRoot = await callTauriCommand('get_project_root', {});
      if (!projectRoot || typeof projectRoot !== 'string') {
        throw new Error('プロジェクトルートの取得に失敗しました');
      }
      
      // プロジェクトルートからの相対パスを絶対パスに変換
      const fullPath = `${projectRoot}/${htmlFolderPath}`;
      
      const result = await callTauriCommand('list_html_files', { dir_path: fullPath });
      
      if (result && result.success && Array.isArray(result.files)) {
        setHtmlFiles(result.files);
      } else {
        setError(result?.error || 'HTMLファイルの取得に失敗しました');
        setHtmlFiles([]);
      }
    } catch (err: any) {
      console.error('HTMLファイル読み込みエラー:', err);
      setError(err?.message || 'HTMLファイルの読み込みに失敗しました');
      setHtmlFiles([]);
    } finally {
      setLoading(false);
    }
  };

  const handleSelect = () => {
    if (selectedFile) {
      const filePath = `${htmlFolderPath}/${selectedFile}`;
      onSelect(filePath);
      onClose();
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
        backgroundColor: 'rgba(0, 0, 0, 0.5)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 1000,
      }}
      onClick={onClose}
    >
      <div
        style={{
          backgroundColor: '#FFFFFF',
          borderRadius: '8px',
          padding: '24px',
          maxWidth: '600px',
          width: '90%',
          maxHeight: '80vh',
          overflow: 'auto',
          boxShadow: '0 4px 6px rgba(0, 0, 0, 0.1)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <h2 style={{ marginTop: 0, marginBottom: '20px', fontSize: '20px', fontWeight: 600 }}>
          HTMLファイルを選択
        </h2>

        {loading ? (
          <div style={{ padding: '40px', textAlign: 'center', color: '#6B7280' }}>
            <div style={{
              width: '24px',
              height: '24px',
              border: '3px solid rgba(107, 114, 128, 0.3)',
              borderTop: '3px solid #6B7280',
              borderRadius: '50%',
              animation: 'spin 0.8s linear infinite',
              margin: '0 auto 12px',
            }} />
            HTMLファイルを読み込み中...
          </div>
        ) : error ? (
          <div style={{ padding: '20px', backgroundColor: '#FEF2F2', borderRadius: '6px', color: '#DC2626', marginBottom: '20px' }}>
            <p style={{ margin: 0 }}>{error}</p>
            <button
              onClick={loadHtmlFiles}
              style={{
                marginTop: '12px',
                padding: '8px 16px',
                backgroundColor: '#DC2626',
                color: '#FFFFFF',
                border: 'none',
                borderRadius: '6px',
                cursor: 'pointer',
                fontSize: '14px',
              }}
            >
              再試行
            </button>
          </div>
        ) : htmlFiles.length === 0 ? (
          <div style={{ padding: '40px', textAlign: 'center', color: '#6B7280' }}>
            <p>HTMLファイルが見つかりませんでした。</p>
            <p style={{ fontSize: '14px', marginTop: '8px' }}>
              フォルダ: {htmlFolderPath}
            </p>
          </div>
        ) : (
          <>
            <div style={{ marginBottom: '20px' }}>
              <p style={{ fontSize: '14px', color: '#6B7280', marginBottom: '12px' }}>
                フォルダ: {htmlFolderPath}
              </p>
              <div style={{
                border: '1px solid #E5E7EB',
                borderRadius: '6px',
                maxHeight: '400px',
                overflow: 'auto',
              }}>
                {htmlFiles.map((file) => (
                  <div
                    key={file}
                    onClick={() => setSelectedFile(file)}
                    style={{
                      padding: '12px 16px',
                      cursor: 'pointer',
                      backgroundColor: selectedFile === file ? '#EFF6FF' : '#FFFFFF',
                      borderBottom: '1px solid #E5E7EB',
                      transition: 'background-color 0.2s',
                    }}
                    onMouseEnter={(e) => {
                      if (selectedFile !== file) {
                        e.currentTarget.style.backgroundColor = '#F9FAFB';
                      }
                    }}
                    onMouseLeave={(e) => {
                      if (selectedFile !== file) {
                        e.currentTarget.style.backgroundColor = '#FFFFFF';
                      }
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span style={{ fontSize: '18px' }}>📄</span>
                      <span style={{ fontSize: '14px', fontWeight: selectedFile === file ? 600 : 400 }}>
                        {file}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end' }}>
              <button
                onClick={onClose}
                style={{
                  padding: '10px 20px',
                  backgroundColor: '#F3F4F6',
                  color: '#374151',
                  border: 'none',
                  borderRadius: '6px',
                  cursor: 'pointer',
                  fontSize: '14px',
                  fontWeight: 500,
                }}
              >
                キャンセル
              </button>
              <button
                onClick={handleSelect}
                disabled={!selectedFile}
                style={{
                  padding: '10px 20px',
                  backgroundColor: selectedFile ? '#3B82F6' : '#94A3B8',
                  color: '#FFFFFF',
                  border: 'none',
                  borderRadius: '6px',
                  cursor: selectedFile ? 'pointer' : 'not-allowed',
                  fontSize: '14px',
                  fontWeight: 500,
                }}
              >
                選択
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

