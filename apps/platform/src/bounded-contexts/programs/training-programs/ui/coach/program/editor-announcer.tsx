import {
  createContext,
  useCallback,
  useContext,
  useRef,
  useState,
  type ReactNode,
} from "react";

export type Announce = (message: string) => void;

const EditorAnnouncerContext = createContext<Announce>(() => {});

function asSentences(messages: readonly string[]): string {
  return messages
    .map((message, index) =>
      index < messages.length - 1 && !/[.!?]$/.test(message)
        ? `${message}.`
        : message,
    )
    .join(" ");
}

export function useAnnouncement() {
  const [message, setMessage] = useState("");
  const waiting = useRef<string[]>([]);
  // Announcements made before the next frame are said together, so one change
  // that several parts of the editor speak of loses none of them.
  const announce = useCallback<Announce>((next) => {
    setMessage("");
    waiting.current.push(next);
    if (waiting.current.length > 1) return;
    requestAnimationFrame(() => {
      setMessage(asSentences(waiting.current));
      waiting.current = [];
    });
  }, []);

  return { announce, message };
}

export function AnnouncementRegion({ message }: { message: string }) {
  return (
    <p className="sr-only" role="status">
      {message}
    </p>
  );
}

export function EditorAnnouncerProvider({ children }: { children: ReactNode }) {
  const { announce, message } = useAnnouncement();

  return (
    <EditorAnnouncerContext.Provider value={announce}>
      {children}
      <AnnouncementRegion message={message} />
    </EditorAnnouncerContext.Provider>
  );
}

export function useEditorAnnouncer(): Announce {
  return useContext(EditorAnnouncerContext);
}
