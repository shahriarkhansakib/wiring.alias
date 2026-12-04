import type { ReactNode } from 'react';

/** The layout every /design section shares: a heading, a short "how to use" note, the examples. */
export function DesignSection({
  id,
  title,
  howToUse,
  children,
}: {
  id: string;
  title: string;
  howToUse: string;
  children: ReactNode;
}) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className="flex scroll-mt-4 flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 id={`${id}-title`} className="text-xl font-semibold tracking-tight">
          {title}
        </h2>
        <p className="max-w-prose text-sm text-muted-foreground">{howToUse}</p>
      </div>
      {children}
    </section>
  );
}
