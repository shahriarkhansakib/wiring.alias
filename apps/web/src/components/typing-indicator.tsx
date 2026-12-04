import { useTranslations } from 'next-intl';

/**
 * "Alias is typing…" with three bouncing dots. The text sits in a polite live region
 * (`role="status"`); the dots are decorative and stop under prefers-reduced-motion
 * (`motion-safe:`). Render it while a reply is being "written" and remove it when the reply
 * arrives.
 */
export function TypingIndicator() {
  const t = useTranslations('typingIndicator');

  return (
    <div role="status" className="inline-flex items-center gap-2 text-sm text-muted-foreground">
      <span aria-hidden="true" className="flex gap-1">
        <span className="size-1.5 rounded-full bg-muted-foreground motion-safe:animate-bounce" />
        <span className="size-1.5 rounded-full bg-muted-foreground [animation-delay:var(--duration-fast)] motion-safe:animate-bounce" />
        <span className="size-1.5 rounded-full bg-muted-foreground [animation-delay:calc(var(--duration-fast)*2)] motion-safe:animate-bounce" />
      </span>
      {t('label')}
    </div>
  );
}
