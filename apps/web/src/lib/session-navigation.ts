/**
 * "View as" changes who is signed in **and** moves to that persona's home. The two can't happen at
 * the same instant: the session changes first, and for a moment the old page is still on screen.
 * Its access guard would see the new persona, decide they may not be there, and send them to
 * `/sign-in`, racing the move to their home.
 *
 * So the toolbar announces the move first. While a move to another path is pending, the guards
 * wait (they show `LoadingState`) instead of redirecting. The demo toolbar, which stays mounted on
 * every page, ends the move as soon as the path changes.
 *
 * Plain module state is enough: it is read during the render the session change causes, and
 * only one move happens at a time.
 */
let pendingPath: string | null = null;

/** Call before changing the session; `currentPath` is where the browser is now. */
export function startSessionNavigation(destination: string, currentPath: string): void {
  // Moving to the page we are on changes no path, so nothing would ever end the move.
  pendingPath = destination === currentPath ? null : destination;
}

/** True while a session change is moving the browser away from `currentPath`. */
export function isSessionNavigationPending(currentPath: string): boolean {
  return pendingPath !== null && pendingPath !== currentPath;
}

/** The path changed: the move is over (whether it reached its destination or not). */
export function endSessionNavigation(): void {
  pendingPath = null;
}
