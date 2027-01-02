import { useCallback, useState } from "react";

export type Announce = (message: string) => void;

export function useAnnouncement() {
  const [message, setMessage] = useState("");
  const announce = useCallback<Announce>((next) => {
    setMessage("");
    requestAnimationFrame(() => setMessage(next));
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
