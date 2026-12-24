export function errorClassOf(error: unknown): string {
  return error instanceof Error ? error.name : typeof error;
}

/** The error's own code, or else that of the nearest cause that has one: a failed query wraps the database's error. */
export function errorCodeOf(error: unknown): { errorCode?: string } {
  const read = new Set<Error>();

  for (
    let current = error;
    current instanceof Error && !read.has(current);
    current = current.cause
  ) {
    if ("code" in current && typeof current.code === "string") {
      return { errorCode: current.code };
    }
    read.add(current);
  }

  return {};
}
