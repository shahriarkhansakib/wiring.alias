'use client';

import { ArrowLeftToLine, ArrowRightToLine, Maximize2, MessageCircle, X } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
  type RefObject,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react';
import { Button } from '@/components/ui/button';
import { buttonVariants } from '@/components/ui/button-variants';
import {
  clampPosition,
  EDGE_MARGIN_PX,
  isDrag,
  type Point,
  readSavedPosition,
  type Size,
  savePosition,
} from '@/lib/floating-position';
import { cn } from '@/lib/utils';

const BUTTON_SIZE = 48;
const BUTTON_DIMENSIONS: Size = { width: BUTTON_SIZE, height: BUTTON_SIZE };

type DragSession = {
  pointerId: number;
  startPointer: Point;
  startButton: Point;
  moved: boolean;
  lastPosition: Point | null;
};

/** Returns `window.localStorage`, or `undefined` if accessing it throws (blocked storage). */
function safeLocalStorage(): Storage | undefined {
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}

type FloatingChatDrawerProps = {
  /** Route where the full chat is already open (e.g. `/app/chat`). */
  hideOnPath: string;
  /** Translated dialog heading. */
  title: string;
  /** Accessible label for opening the dialog. */
  openLabel: string;
  /** Accessible label for closing the dialog. */
  closeLabel: string;
  /** Optional link to the full chat page, shown in the header. */
  expandHref?: string;
  /** Accessible / visible label for the full-chat link. */
  expandLabel?: string;
  /** Single-pointer movement labels (WCAG 2.2 SC 2.5.7). */
  moveLeftLabel: string;
  moveRightLabel: string;
  /** Optional element inside the dialog to receive focus when it opens (falls back to Close). */
  focusTargetRef?: RefObject<HTMLElement | null>;
  children: ReactNode;
};

/**
 * Movable floating trigger and non-modal dialog for the client area (`/app/*`).
 */
export function FloatingChatDrawer({
  hideOnPath,
  title,
  openLabel,
  closeLabel,
  expandHref,
  expandLabel,
  moveLeftLabel,
  moveRightLabel,
  focusTargetRef,
  children,
}: FloatingChatDrawerProps) {
  const pathname = usePathname();
  const dialogId = useId();
  const titleId = useId();

  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState<Point | null>(null);
  const [dragging, setDragging] = useState<Point | null>(null);
  const [viewport, setViewport] = useState<Size | null>(null);

  const buttonRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const dragRef = useRef<DragSession | null>(null);
  const suppressClickRef = useRef(false);
  // Set when the panel closes, so focus goes back to the launcher once it is rendered again.
  const returnFocusRef = useRef(false);

  // Restore saved position and track viewport size after mount (SSR renders default bottom-right).
  useEffect(() => {
    const readViewport = () =>
      setViewport({ width: window.innerWidth, height: window.innerHeight });
    readViewport();
    setSaved(readSavedPosition(safeLocalStorage()));
    window.addEventListener('resize', readViewport);
    return () => window.removeEventListener('resize', readViewport);
  }, []);

  // Close the mini panel when navigating to the full chat/inbox route.
  useEffect(() => {
    if (pathname === hideOnPath) setOpen(false);
  }, [pathname, hideOnPath]);

  // Move focus into the panel when it opens, and back to the launcher when it closes.
  useEffect(() => {
    if (!open) {
      if (returnFocusRef.current) {
        returnFocusRef.current = false;
        buttonRef.current?.focus();
      }
      return;
    }
    const frame = requestAnimationFrame(() => {
      const target = focusTargetRef?.current;
      if (target && !('disabled' in target && target.disabled)) {
        target.focus();
      } else {
        closeRef.current?.focus();
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [open, focusTargetRef]);

  if (pathname === hideOnPath) return null;

  const activePoint = dragging ?? saved;
  const clamped =
    activePoint && viewport ? clampPosition(activePoint, viewport, BUTTON_DIMENSIONS) : null;

  const onLeft = clamped && viewport ? clamped.x + BUTTON_SIZE / 2 < viewport.width / 2 : false;
  const onTop = clamped && viewport ? clamped.y + BUTTON_SIZE / 2 < viewport.height / 2 : false;

  function closePanel() {
    returnFocusRef.current = true;
    setOpen(false);
  }

  function handlePointerDown(event: PointerEvent<HTMLButtonElement>) {
    if (event.button !== 0) return;
    const rect = event.currentTarget.getBoundingClientRect();
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = {
      pointerId: event.pointerId,
      startPointer: { x: event.clientX, y: event.clientY },
      startButton: { x: rect.left, y: rect.top },
      moved: false,
      lastPosition: null,
    };
  }

  function handlePointerMove(event: PointerEvent<HTMLButtonElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const current = { x: event.clientX, y: event.clientY };
    if (!drag.moved && !isDrag(drag.startPointer, current)) return;
    drag.moved = true;
    const next: Point = {
      x: drag.startButton.x + (current.x - drag.startPointer.x),
      y: drag.startButton.y + (current.y - drag.startPointer.y),
    };
    const box = viewport ?? { width: window.innerWidth, height: window.innerHeight };
    const clampedNext = clampPosition(next, box, BUTTON_DIMENSIONS);
    drag.lastPosition = clampedNext;
    setDragging(clampedNext);
  }

  function handlePointerUp(event: PointerEvent<HTMLButtonElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    dragRef.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    if (drag.moved && drag.lastPosition) {
      suppressClickRef.current = true;
      setSaved(drag.lastPosition);
      savePosition(safeLocalStorage(), drag.lastPosition);
    }
    setDragging(null);
  }

  function handlePointerCancel() {
    dragRef.current = null;
    setDragging(null);
  }

  function handleTriggerClick() {
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      return;
    }
    setOpen(true);
  }

  function moveToCorner(side: 'left' | 'right') {
    const box = viewport ?? { width: window.innerWidth, height: window.innerHeight };
    const next = clampPosition(
      {
        x: side === 'left' ? EDGE_MARGIN_PX : box.width - BUTTON_SIZE - EDGE_MARGIN_PX,
        y: box.height - BUTTON_SIZE - EDGE_MARGIN_PX,
      },
      box,
      BUTTON_DIMENSIONS,
    );
    setSaved(next);
    savePosition(safeLocalStorage(), next);
  }

  function handleDialogKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key !== 'Escape') return;
    event.stopPropagation();
    closePanel();
  }

  return (
    <>
      {open ? (
        <div
          id={dialogId}
          role="dialog"
          aria-modal="false"
          aria-labelledby={titleId}
          onKeyDown={handleDialogKeyDown}
          className={cn(
            // The launcher hides while the panel is open, so the panel takes its corner.
            'fixed inset-x-4 z-40 flex max-h-[min(34rem,calc(100dvh-2rem))] w-auto flex-col overflow-hidden rounded-2xl border border-border bg-popover text-popover-foreground shadow-lg sm:inset-x-auto sm:w-96',
            onTop ? 'top-4 sm:top-6' : 'bottom-4 sm:bottom-6',
            onLeft ? 'sm:left-6' : 'sm:right-6',
          )}
        >
          <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
            <div className="flex min-w-0 items-center gap-2">
              <span
                aria-hidden="true"
                className="flex size-7 shrink-0 items-center justify-center rounded-full border border-border bg-muted text-foreground"
              >
                <MessageCircle className="size-3.5" />
              </span>
              <h2 id={titleId} className="truncate text-sm font-semibold">
                {title}
              </h2>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={onLeft ? moveRightLabel : moveLeftLabel}
                onClick={() => moveToCorner(onLeft ? 'right' : 'left')}
              >
                {onLeft ? (
                  <ArrowRightToLine aria-hidden="true" className="size-4" />
                ) : (
                  <ArrowLeftToLine aria-hidden="true" className="size-4" />
                )}
              </Button>
              {expandHref && expandLabel ? (
                <Link
                  href={expandHref}
                  onClick={() => setOpen(false)}
                  className={buttonVariants({ variant: 'ghost', size: 'sm' })}
                >
                  <Maximize2 aria-hidden="true" className="size-3.5" />
                  {expandLabel}
                </Link>
              ) : null}
              <Button
                ref={closeRef}
                type="button"
                variant="ghost"
                size="icon"
                aria-label={closeLabel}
                onClick={closePanel}
              >
                <X aria-hidden="true" className="size-4" />
              </Button>
            </div>
          </div>
          <div className="flex min-h-0 flex-1 flex-col px-4 pt-4 pb-3">{children}</div>
        </div>
      ) : (
        <button
          ref={buttonRef}
          type="button"
          aria-label={openLabel}
          aria-haspopup="dialog"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerCancel}
          onClick={handleTriggerClick}
          style={clamped ? { left: clamped.x, top: clamped.y } : undefined}
          className={cn(
            'fixed z-40 flex size-12 cursor-grab touch-none items-center justify-center rounded-full border border-input bg-card text-foreground shadow-lg transition-colors hover:bg-accent active:cursor-grabbing',
            !clamped && 'right-6 bottom-6',
          )}
        >
          <MessageCircle aria-hidden="true" className="size-5" />
        </button>
      )}
    </>
  );
}
