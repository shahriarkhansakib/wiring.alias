import { ScreenPlaceholder, screenMetadata } from '@/components/shell/screen-placeholder';

export const generateMetadata = () => screenMetadata('appChat');

export default function ClientChatPage() {
  return <ScreenPlaceholder screen="appChat" />;
}
