import { getTranslations } from 'next-intl/server';
import { ChatComposerDemo } from './chat-composer-demo';
import { DesignSection } from './design-section';

/** ChatComposer: the message box under a conversation, ready and disabled with a reason. */
export async function ChatComposerSection() {
  const t = await getTranslations('design.chatComposer');

  return (
    <DesignSection id="chat-composer" title={t('title')} howToUse={t('howToUse')}>
      <ChatComposerDemo />
    </DesignSection>
  );
}
