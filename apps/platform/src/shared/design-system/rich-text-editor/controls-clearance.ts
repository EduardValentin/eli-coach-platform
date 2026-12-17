const CARET_CLEARANCE = 8;

export function keyboardInset(
  windowHeight: number,
  viewport: { height: number; offsetTop: number },
): number {
  return Math.max(0, windowHeight - viewport.height - viewport.offsetTop);
}

export function caretMargin(controlsHeight: number): number {
  return controlsHeight + CARET_CLEARANCE;
}

export function caretScrollDistance(
  caretBottom: number,
  controlsTop: number,
): number {
  return Math.max(0, caretBottom - (controlsTop - CARET_CLEARANCE));
}
