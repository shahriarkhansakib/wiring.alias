import { ScreenPlaceholder, screenMetadata } from '@/components/shell/screen-placeholder';

export const generateMetadata = () => screenMetadata('chat');

export default function IntakeChatPage() {
  return (
    <main className="mx-auto max-w-5xl px-4 py-12">
      <ScreenPlaceholder screen="chat" />
    </main>
  );
}
