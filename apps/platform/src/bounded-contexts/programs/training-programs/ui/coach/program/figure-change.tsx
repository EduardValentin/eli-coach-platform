type FigureChangeProps = { from: string; to: string };

/** The arrow is for the eye; a screen reader hears "to". */
export function FigureChange({ from, to }: FigureChangeProps) {
  return (
    <>
      <span aria-hidden="true" className="whitespace-nowrap">
        {`${from} → ${to}`}
      </span>
      <span className="sr-only">{`${from} to ${to}`}</span>
    </>
  );
}
