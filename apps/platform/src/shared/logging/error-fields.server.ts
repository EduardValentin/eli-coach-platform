export function errorClassOf(error: unknown): string {
  const reported = withoutAnonymousWrapper(error);

  return reported instanceof Error ? reported.name : typeof reported;
}

export function errorCodeOf(error: unknown): { errorCode?: string } {
  const reported = withoutAnonymousWrapper(error);
  if (!(reported instanceof Error) || !("code" in reported)) return {};

  return typeof reported.code === "string" ? { errorCode: reported.code } : {};
}

// Drizzle rejects a failed query with an unnamed, codeless error whose cause is the driver's.
function withoutAnonymousWrapper(error: unknown): unknown {
  const isAnonymousWrapper =
    error instanceof Error &&
    error.name === "Error" &&
    !("code" in error) &&
    error.cause instanceof Error;

  return isAnonymousWrapper ? error.cause : error;
}
