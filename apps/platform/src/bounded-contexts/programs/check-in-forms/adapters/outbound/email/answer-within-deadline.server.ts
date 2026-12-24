const ANSWER_WITHIN_MS = 10_000;

/**
 * The send's own answer, or "timed-out" when it has given none after 10
 * seconds. An answer or an error that comes later is dropped.
 */
export async function answerWithinDeadline<Delivery>(
  send: () => Promise<Delivery>,
): Promise<Delivery | "timed-out"> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<"timed-out">((resolve) => {
    timer = setTimeout(() => resolve("timed-out"), ANSWER_WITHIN_MS);
  });

  try {
    return await Promise.race([send(), deadline]);
  } finally {
    clearTimeout(timer);
  }
}
