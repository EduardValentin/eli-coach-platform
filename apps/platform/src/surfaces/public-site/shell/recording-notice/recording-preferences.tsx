import {
  createContext,
  type PropsWithChildren,
  type RefObject,
  useContext,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";

import {
  readRecordingAnswer,
  type RecordingAnswer,
  storeRecordingAnswer,
} from "~/shared/visitor-analytics/recording-answer";

type RecordingPreferences = {
  answer: RecordingAnswer | null;
  answerWith: (answer: RecordingAnswer) => void;
  close: () => void;
  control: RefObject<HTMLButtonElement | null>;
  isOpen: boolean;
  open: () => void;
};

const RecordingPreferencesContext = createContext<RecordingPreferences | null>(
  null,
);

export function RecordingPreferencesProvider({ children }: PropsWithChildren) {
  const storedAnswer = useSyncExternalStore(
    subscribeToAnswersFromOtherTabs,
    readStoredAnswer,
    readNoAnswerOnTheServer,
  );
  // A browser that cannot store the answer still has to honour it on this page.
  const [answerGivenHere, setAnswerGivenHere] =
    useState<RecordingAnswer | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const control = useRef<HTMLButtonElement>(null);

  const preferences = useMemo<RecordingPreferences>(
    () => ({
      answer: storedAnswer ?? answerGivenHere,
      answerWith: (answer) => {
        storeRecordingAnswer(answer, new Date());
        setAnswerGivenHere(answer);
        setIsOpen(false);
      },
      close: () => setIsOpen(false),
      control,
      isOpen,
      open: () => setIsOpen(true),
    }),
    [answerGivenHere, isOpen, storedAnswer],
  );

  return (
    <RecordingPreferencesContext value={preferences}>
      {children}
    </RecordingPreferencesContext>
  );
}

export function useRecordingPreferences(): RecordingPreferences | null {
  return useContext(RecordingPreferencesContext);
}

function subscribeToAnswersFromOtherTabs(onAnswer: () => void) {
  window.addEventListener("storage", onAnswer);

  return () => window.removeEventListener("storage", onAnswer);
}

function readStoredAnswer() {
  return readRecordingAnswer(new Date());
}

function readNoAnswerOnTheServer() {
  return null;
}
