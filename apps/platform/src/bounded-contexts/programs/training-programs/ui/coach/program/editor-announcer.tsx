import { createContext, useContext, type ReactNode } from "react";

import {
  AnnouncementRegion,
  useAnnouncement,
  type Announce,
} from "~/bounded-contexts/programs/training-programs/ui/shared/announcer";

const EditorAnnouncerContext = createContext<Announce>(() => {});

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
