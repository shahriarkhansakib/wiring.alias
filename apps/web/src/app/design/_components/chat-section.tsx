import { getTranslations } from 'next-intl/server';
import { ChatSample } from './chat-sample';
import { DesignSection } from './design-section';

/** The same conversation in the client view and the staff view, side by side from `md` up. */
export async function ChatSection() {
  const t = await getTranslations('design.chat');

  return (
    <DesignSection id="chat" title={t('title')} howToUse={t('howToUse')}>
      <div className="grid gap-6 md:grid-cols-2">
        <ChatSample viewer="client" />
        <ChatSample viewer="staff" />
      </div>
    </DesignSection>
  );
}
