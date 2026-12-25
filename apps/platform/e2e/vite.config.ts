import { resolve } from "node:path";

import { mergeConfig } from "vite";

import appConfig from "../vite.config.ts";
import { e2eDirectory } from "./support/repo-paths.ts";
import { surviveRouteTypesFileErrors } from "./support/route-types.ts";

surviveRouteTypesFileErrors();

export default mergeConfig(appConfig, {
  resolve: {
    alias: [
      {
        find: "~/shared/clock/system-clock-adapter",
        replacement: resolve(e2eDirectory, "support/server-clock.ts"),
      },
    ],
  },
});
