import { ABSENT_VALUE } from "~/shared/design-system/lib";

/** Stands in the place of a number that cannot be worked out. */
export function UnknownFigure() {
  return (
    <>
      <span aria-hidden="true">{ABSENT_VALUE}</span>
      <span className="sr-only">Not known</span>
    </>
  );
}
