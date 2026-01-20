/**
 * 組織専用AIアシスタントタブ
 */

'use client';

import AIAssistantPanel from '@/components/AIAssistantPanel';

export function OrganizationAIAssistantTab() {
  return (
    <div style={{ padding: '16px' }}>
      <AIAssistantPanel isOpen onClose={() => undefined} inline />
    </div>
  );
}

