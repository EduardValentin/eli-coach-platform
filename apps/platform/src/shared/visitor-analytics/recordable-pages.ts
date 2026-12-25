import { appBasePath, removeBasePath } from "~/shared/http/base-path";

const RECORDABLE_PATHS = new Set([
  "/",
  "/pricing",
  "/blog",
  "/privacy",
  "/terms",
  "/book",
  "/store",
]);

const BLOG_ARTICLE_PREFIX = "/blog/";
const STORE_DOWNLOAD_PATH = "/store/download";

// The router ignores case and decodes escapes, so only a plain product slug may
// match: "/store/Download" and "/store/%64ownload" open the download page.
const STORE_PRODUCT_PATTERN = /^\/store\/[a-z0-9][a-z0-9-]*$/;

export function isRecordablePath(pathname: string): boolean {
  const path = pathname === "/" ? pathname : pathname.replace(/\/$/, "");

  return (
    RECORDABLE_PATHS.has(path) ||
    path.startsWith(BLOG_ARTICLE_PREFIX) ||
    (STORE_PRODUCT_PATTERN.test(path) && path !== STORE_DOWNLOAD_PATH)
  );
}

export function isAddressRecordable(): boolean {
  return isRecordablePath(
    removeBasePath(appBasePath(), window.location.pathname),
  );
}
