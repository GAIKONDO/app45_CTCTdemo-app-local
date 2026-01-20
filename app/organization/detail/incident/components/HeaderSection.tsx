'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { SaveIcon, DownloadIcon, BackIcon } from './Icons';

const spinnerStyle = `
  @keyframes spin {
    0% { transform: rotate(0deg); }
    100% { transform: rotate(360deg); }
  }
`;

interface HeaderSectionProps {
  title: string;
  savingStatus: 'idle' | 'saving' | 'saved';
  downloadingJson: boolean;
  downloadingHtml: boolean;
  hasUnsavedChanges: boolean;
  organizationId: string;
  allOrganizations: Array<{ id: string; name: string; title?: string }>;
  onSave: () => void;
  onDownloadJson: () => void;
  onDownloadHtml: () => void;
  onOrganizationChange: (newOrganizationId: string) => Promise<void>;
}

export default function HeaderSection({
  title,
  savingStatus,
  downloadingJson,
  downloadingHtml,
  hasUnsavedChanges,
  organizationId,
  allOrganizations,
  onSave,
  onDownloadJson,
  onDownloadHtml,
  onOrganizationChange,
}: HeaderSectionProps) {
  const router = useRouter();
  const [isChangingOrganization, setIsChangingOrganization] = React.useState(false);
  const [selectValue, setSelectValue] = React.useState(organizationId);
  const [showConfirmModal, setShowConfirmModal] = React.useState(false);
  const [pendingOrganizationId, setPendingOrganizationId] = React.useState<string | null>(null);

  React.useEffect(() => {
    setSelectValue(organizationId);
  }, [organizationId]);

  const handleOrganizationChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const newOrganizationId = e.target.value;
    if (!newOrganizationId || newOrganizationId === organizationId) {
      return;
    }
    setPendingOrganizationId(newOrganizationId);
    setShowConfirmModal(true);
  };

  const handleConfirmOrganizationChange = async () => {
    if (!pendingOrganizationId) return;
    setShowConfirmModal(false);
    const newOrganizationId = pendingOrganizationId;
    setPendingOrganizationId(null);
    setSelectValue(newOrganizationId);
    try {
      setIsChangingOrganization(true);
      await onOrganizationChange(newOrganizationId);
    } catch (error: any) {
      alert(`組織の変更に失敗しました: ${error?.message || '不明なエラー'}`);
      setSelectValue(organizationId);
    } finally {
      setIsChangingOrganization(false);
    }
  };

  const handleCancelOrganizationChange = () => {
    setShowConfirmModal(false);
    setPendingOrganizationId(null);
    setSelectValue(organizationId);
  };

  return (
    <>
      <style>{spinnerStyle}</style>
      <div style={{
        backgroundColor: '#FFFFFF',
        padding: '24px 32px',
        marginBottom: '32px',
        borderBottom: '1px solid #E5E7EB',
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ flex: 1 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '16px', marginBottom: '8px' }}>
              <div style={{
                width: '4px',
                height: '32px',
                backgroundColor: '#0066CC',
                borderRadius: '2px',
              }} />
              <h1 style={{ 
                margin: 0, 
                fontSize: '28px', 
                fontWeight: 600,
                color: '#1F2937',
                letterSpacing: '-0.01em',
                lineHeight: '1.3',
              }}>
                {title}
              </h1>
            </div>
            <p style={{ 
              margin: 0,
              marginLeft: '20px',
              fontSize: '14px', 
              color: '#6B7280',
              lineHeight: '1.5',
            }}>
              障害ログアーカイブ
            </p>
          </div>
          
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            {savingStatus !== 'idle' && (
              <div style={{
                padding: '8px 12px',
                fontSize: '12px',
                color: savingStatus === 'saving' ? '#6B7280' : '#10B981',
                backgroundColor: savingStatus === 'saving' ? '#F3F4F6' : '#D1FAE5',
                borderRadius: '4px',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
              }}>
                {savingStatus === 'saving' ? '💾 保存中...' : '✅ 保存完了'}
              </div>
            )}
            {downloadingJson && (
              <div style={{
                padding: '8px 12px',
                fontSize: '12px',
                color: '#6B7280',
                backgroundColor: '#F3F4F6',
                borderRadius: '4px',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
              }}>
                <div style={{
                  width: '12px',
                  height: '12px',
                  border: '2px solid rgba(107, 114, 128, 0.3)',
                  borderTop: '2px solid #6B7280',
                  borderRadius: '50%',
                  animation: 'spin 0.8s linear infinite',
                }} />
                JSONダウンロード中...
              </div>
            )}
            {downloadingHtml && (
              <div style={{
                padding: '8px 12px',
                fontSize: '12px',
                color: '#6B7280',
                backgroundColor: '#F3F4F6',
                borderRadius: '4px',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
              }}>
                <div style={{
                  width: '12px',
                  height: '12px',
                  border: '2px solid rgba(107, 114, 128, 0.3)',
                  borderTop: '2px solid #6B7280',
                  borderRadius: '50%',
                  animation: 'spin 0.8s linear infinite',
                }} />
                HTMLダウンロード中...
              </div>
            )}
            <button
              onClick={onSave}
              disabled={savingStatus === 'saving'}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: '40px',
                height: '40px',
                backgroundColor: savingStatus === 'saving' ? '#9CA3AF' : '#10B981',
                color: '#fff',
                border: 'none',
                borderRadius: '6px',
                cursor: savingStatus === 'saving' ? 'not-allowed' : 'pointer',
              }}
              title="編集内容を保存します"
            >
              <SaveIcon size={18} color="white" />
            </button>
            <button
              onClick={onDownloadJson}
              disabled={downloadingJson}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: '40px',
                height: '40px',
                backgroundColor: downloadingJson ? '#9CA3AF' : '#3B82F6',
                color: '#fff',
                border: 'none',
                borderRadius: '6px',
                cursor: downloadingJson ? 'not-allowed' : 'pointer',
              }}
              title="JSONファイルをダウンロード"
            >
              {downloadingJson ? (
                <div style={{
                  width: '18px',
                  height: '18px',
                  border: '2px solid rgba(255, 255, 255, 0.3)',
                  borderTop: '2px solid white',
                  borderRadius: '50%',
                  animation: 'spin 0.8s linear infinite',
                }} />
              ) : (
                <DownloadIcon size={18} color="white" />
              )}
            </button>
            <button
              onClick={onDownloadHtml}
              disabled={downloadingHtml}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: '40px',
                height: '40px',
                backgroundColor: downloadingHtml ? '#9CA3AF' : '#8B5CF6',
                color: '#fff',
                border: 'none',
                borderRadius: '6px',
                cursor: downloadingHtml ? 'not-allowed' : 'pointer',
              }}
              title="HTMLファイルをダウンロード"
            >
              {downloadingHtml ? (
                <div style={{
                  width: '18px',
                  height: '18px',
                  border: '2px solid rgba(255, 255, 255, 0.3)',
                  borderTop: '2px solid white',
                  borderRadius: '50%',
                  animation: 'spin 0.8s linear infinite',
                }} />
              ) : (
                <DownloadIcon size={18} color="white" />
              )}
            </button>
            <button
              onClick={async () => {
                try {
                  if (hasUnsavedChanges) {
                    const { tauriConfirm } = await import('@/lib/orgApi');
                    const confirmed = await tauriConfirm('保存されていない変更があります。このページを離れますか？', 'ページを離れる確認');
                    if (!confirmed) {
                      return;
                    }
                  }
                  router.push(`/organization/detail?id=${organizationId}&tab=incidentLogs`);
                } catch (error) {
                  router.push(`/organization/detail?id=${organizationId}&tab=incidentLogs`);
                }
              }}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: '40px',
                height: '40px',
                backgroundColor: '#6B7280',
                color: '#fff',
                border: 'none',
                borderRadius: '6px',
                cursor: 'pointer',
              }}
              title="戻る"
            >
              <BackIcon size={18} color="white" />
            </button>
          </div>
        </div>
      </div>
    </>
  );
}

