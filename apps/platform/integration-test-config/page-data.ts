import { UNSAFE_decodeViaTurboStream } from "react-router";

/** What a page's loader answers, read as the browser reads it. */
export async function pageDataIn<T>(
  response: Response,
  pageRoute: string,
): Promise<T> {
  if (response.status !== 200 || response.body === null) {
    throw new Error(`Opening the page's data answered ${response.status}.`);
  }

  const decoded = await UNSAFE_decodeViaTurboStream(response.body, globalThis);
  await decoded.done;
  const routes = decoded.value as Record<string, { data?: unknown }>;
  const page = Object.entries(routes).find(([routeId]) =>
    routeId.endsWith(pageRoute),
  )?.[1];
  if (page?.data === undefined) {
    throw new Error(`No data for ${pageRoute}: ${JSON.stringify(routes)}`);
  }

  return page.data as T;
}
