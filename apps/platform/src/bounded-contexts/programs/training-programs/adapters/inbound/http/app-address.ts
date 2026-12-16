import { joinBasePath } from "~/shared/http/base-path";

/** The app's public address with its base path and no trailing slash. */
export function appAddressOf({
  publicAppUrl,
  appBasePath,
}: {
  publicAppUrl: string;
  appBasePath: string;
}): string {
  return new URL(joinBasePath(appBasePath, "/"), publicAppUrl).href.replace(
    /\/$/,
    "",
  );
}
