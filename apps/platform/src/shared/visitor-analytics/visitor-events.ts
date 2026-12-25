export type VisitorEvent = {
  name: string;
  data?: Record<string, string | number>;
};

export type UmamiPayload = {
  referrer: string;
  title: string;
  url: string;
  name?: string;
  data?: Record<string, string | number>;
};

export type UmamiTracker = {
  track: (build: (props: UmamiPayload) => UmamiPayload) => Promise<unknown>;
};

type RaisedEvent = VisitorEvent & {
  title: string;
  url: string;
};

declare global {
  interface Window {
    umami?: UmamiTracker;
  }
}

const MAX_WAITING_EVENTS = 20;

let openPage: { title: string; url: string } | null = null;
let waitingEvents: RaisedEvent[] = [];

export function openVisitorPage(address: string): void {
  // The next page's title is in the document before this page's last signals.
  openPage = { title: document.title, url: address };
}

export function closeVisitorPage(): void {
  openPage = null;
  waitingEvents = [];
}

export function sendVisitorEvent(event: VisitorEvent): void {
  if (openPage === null) {
    return;
  }

  const raisedEvent = { ...event, ...openPage };

  if (window.umami !== undefined) {
    void trackEvent(window.umami, raisedEvent);
    return;
  }

  if (waitingEvents.length < MAX_WAITING_EVENTS) {
    waitingEvents.push(raisedEvent);
  }
}

export function flushVisitorEvents(): void {
  if (window.umami === undefined) {
    return;
  }

  for (const event of waitingEvents.splice(0)) {
    void trackEvent(window.umami, event);
  }
}

async function trackEvent(umami: UmamiTracker, event: RaisedEvent) {
  try {
    await umami.track((props) => ({ ...props, ...event, referrer: "" }));
  } catch {
    // A lost signal must never reach the visitor or the error log.
  }
}
