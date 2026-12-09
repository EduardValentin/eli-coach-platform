import { useEffect, useState } from "react";

export type TypedSearchText = {
  text: string;
  type: (text: string) => void;
};

type TypedAhead = {
  text: string;
  passedThrough: ReadonlySet<string>;
};

/**
 * The text a search box shows while what was typed is still on its way into
 * the URL.
 *
 * The URL changes only once a navigation's loaders answer, so a box whose value
 * comes straight from the URL is redrawn with the last committed text after
 * each keystroke until then, and a character typed meanwhile is lost. The box
 * shows what was typed while the URL holds a text the typing passed through,
 * and follows the URL once it holds the typed text or anything else.
 *
 * The typed text is let go in an effect rather than during render: the router
 * renders navigations in transitions, and a transition render that a keystroke
 * interrupts would otherwise hand that keystroke a state that never committed.
 */
export function useTypedSearchText(
  committedText: string,
  writeText: (text: string) => void,
): TypedSearchText {
  const [typedAhead, setTypedAhead] = useState<TypedAhead | null>(null);
  const isAhead =
    typedAhead !== null &&
    typedAhead.text !== committedText &&
    typedAhead.passedThrough.has(committedText);

  useEffect(() => {
    if (typedAhead !== null && !isAhead) {
      setTypedAhead(null);
    }
  }, [isAhead, typedAhead]);

  const type = (text: string) => {
    setTypedAhead((current) => ({
      passedThrough: new Set([
        ...(current?.passedThrough ?? []),
        ...(current ? [current.text] : []),
        committedText,
      ]),
      text,
    }));
    writeText(text);
  };

  return { text: isAhead ? typedAhead.text : committedText, type };
}
