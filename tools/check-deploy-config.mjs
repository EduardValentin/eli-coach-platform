import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const APP_NAME = "eli-coach-platform";
const SHELLCHECK_IMAGE =
  "koalaman/shellcheck@sha256:2097951f02e735b613f4a34de20c40f937a6c8f18ecb170612c88c34517221fb";
const SCRIPTS = [
  "scripts/deploy/deploy.sh",
  "scripts/deploy/run_migrations.sh",
  ".github/actions/remote.sh",
  "scripts/deploy/simulation/run.sh",
  "scripts/deploy/simulation/scenarios.sh",
  "scripts/deploy/simulation/stubs/app-backup.sh",
  "scripts/deploy/simulation/stubs/run_migrations.sh",
];
const SAMPLE_EDGE_HOSTNAME = "app.example.com";
const SAMPLE_STACK_COLOR = "blue";
const SAMPLE_METRICS_BIND_IP = "100.64.0.1";
const SAMPLE_SUPERUSER_PASSWORD = "sample-superuser";
const SAMPLE_MONITORING_USER = "sample-monitoring";
const POSTGRES_EXPORTER_SERVICE = "postgres-exporter";
const METRICS_PORT = 9187;
const LOG_OPTIONS = { "max-size": "10m", "max-file": "5" };
const FORBIDDEN_SERVICE_KEYS = [
  "ports",
  "privileged",
  "pid",
  "cap_add",
  "devices",
  "security_opt",
  "network_mode",
];
const SERVICES_BY_ENV = {
  test: {
    application: ["platform"],
    infrastructure: ["postgres", "postgres-exporter", "stripe-webhook-relay"],
  },
  prod: {
    application: ["platform"],
    infrastructure: ["postgres", "postgres-exporter"],
  },
};
const RUNTIME_ENVIRONMENT_BY_ENV = { test: "test", prod: "production" };
const ANALYTICS_WEBSITE_ID_BY_ENV = {
  test: "0f968ca1-7ded-4f64-87fd-362fdd2a0d5e",
  prod: "6afff329-eed9-4b92-97fe-747dcafcc49f",
};
const ANALYTICS_UPSTREAM_URL = "http://100.121.159.108:3001";
// Umami believes these client-supplied headers over the address Traefik reports.
const SPOOFABLE_CLIENT_HEADERS = [
  "True-Client-Ip",
  "Cf-Connecting-Ip",
  "Fastly-Client-Ip",
  "X-Nf-Client-Connection-Ip",
  "Do-Connecting-Ip",
  "X-Appengine-User-Ip",
  "X-Client-Ip",
  "X-Cluster-Client-Ip",
  "Forwarded",
  "X-Forwarded",
  "X-Umami-Client-Ip",
  "X-Umami-Client-Country",
  "X-Umami-Client-Region",
  "X-Umami-Client-City",
  "Cf-Ipcountry",
  "Cf-Region-Code",
  "Cf-Ipcity",
  "X-Vercel-Ip-Country",
  "X-Vercel-Ip-Country-Region",
  "X-Vercel-Ip-City",
  "Cloudfront-Viewer-Country",
  "Cloudfront-Viewer-Country-Region",
  "Cloudfront-Viewer-City",
  "Eo-Client-Ipcountry",
  "Eo-Ipcountry",
  "Eo-Region-Code",
  "Eo-Ipcity",
];
const PRIVATE_VISITOR_HEADERS = ["Cookie", "Authorization", "Referer"];
// Compose lets the caller's shell variables override --env-file, so none are passed.
const COMPOSE_PROCESS_ENVIRONMENT = {
  PATH: process.env.PATH,
  HOME: process.env.HOME,
};

function deployEnvFilePath(deployEnv) {
  return `deploy/env/${deployEnv}.env`;
}

function readDeploySettings(deployEnv) {
  const lines = readFileSync(deployEnvFilePath(deployEnv), "utf8")
    .split("\n")
    .filter((line) => line.includes("="));

  return Object.fromEntries(
    lines.map((line) => [
      line.slice(0, line.indexOf("=")),
      line.slice(line.indexOf("=") + 1),
    ]),
  );
}

function writeSampleComposeEnvironment(deployEnv, directory) {
  const appEnvFile = join(directory, "app.env");
  const postgresEnvFile = join(directory, "postgres.env");
  const exporterEnvFile = join(directory, "postgres-exporter.env");
  const composeEnvFile = join(directory, `${deployEnv}.compose.env`);
  const relayEnvFile = join(directory, "stripe-relay.env");
  writeFileSync(relayEnvFile, "STRIPE_API_KEY=relay-fixture\n");
  writeFileSync(appEnvFile, "STRIPE_SECRET_KEY=app-fixture\n");
  writeFileSync(
    postgresEnvFile,
    `POSTGRES_PASSWORD=${SAMPLE_SUPERUSER_PASSWORD}\n`,
  );
  writeFileSync(
    exporterEnvFile,
    `DATA_SOURCE_USER=${SAMPLE_MONITORING_USER}\n`,
  );
  writeFileSync(
    composeEnvFile,
    [
      readFileSync(deployEnvFilePath(deployEnv), "utf8"),
      `APP_ENV_FILE=${appEnvFile}`,
      `STRIPE_RELAY_ENV_FILE=${relayEnvFile}`,
      `POSTGRES_ENV_FILE=${postgresEnvFile}`,
      `POSTGRES_EXPORTER_ENV_FILE=${exporterEnvFile}`,
      `METRICS_BIND_IP=${SAMPLE_METRICS_BIND_IP}`,
      `STACK_COLOR=${SAMPLE_STACK_COLOR}`,
      `HOST_LABEL=${SAMPLE_EDGE_HOSTNAME}`,
      "PLATFORM_IMAGE=registry.example.com/platform@sha256:0",
      "MIGRATION_IMAGE=registry.example.com/migrations@sha256:0",
      "POSTGRES_RUNTIME_IMAGE=registry.example.com/postgres@sha256:0",
      "STORE_ASSET_ROOT_HOST=/srv/store-assets/sample",
      "CLIENT_MEDIA_ROOT_HOST=/srv/client-media/sample",
      "CLIENT_RESOURCE_ROOT_HOST=/srv/client-resources/sample",
      "EXERCISE_VIDEO_ROOT_HOST=/srv/exercise-videos/sample",
      "RECIPE_PHOTO_ROOT_HOST=/srv/recipe-photos/sample",
      "",
    ].join("\n"),
  );

  return composeEnvFile;
}

function renderComposeConfig({ deployEnv, stack, composeEnvFile }) {
  try {
    return JSON.parse(composeConfigJson({ deployEnv, stack, composeEnvFile }));
  } catch (error) {
    throw new Error(
      `${deployEnv} ${stack}: docker compose config failed: ${error.stderr ?? error.message}`,
    );
  }
}

function composeConfigJson({ deployEnv, stack, composeEnvFile }) {
  return execFileSync(
    "docker",
    [
      "compose",
      "--env-file",
      composeEnvFile,
      "--profile",
      deployEnv,
      "-p",
      "deploy-config-check",
      "-f",
      `deploy/docker-compose.${stack}.yml`,
      "config",
      "--format",
      "json",
    ],
    { encoding: "utf8", env: COMPOSE_PROCESS_ENVIRONMENT, stdio: "pipe" },
  );
}

function logCapProblems(where, logging = {}) {
  const driverProblems =
    logging.driver === "json-file"
      ? []
      : [`${where}: log driver is ${logging.driver}, expected json-file`];
  const optionProblems = Object.entries(LOG_OPTIONS)
    .filter(([option, value]) => logging.options?.[option] !== value)
    .map(
      ([option, value]) =>
        `${where}: log option ${option} is ${logging.options?.[option]}, expected ${value}`,
    );

  return [...driverProblems, ...optionProblems];
}

function forbiddenKeysFor(name) {
  return name === POSTGRES_EXPORTER_SERVICE
    ? FORBIDDEN_SERVICE_KEYS.filter((key) => key !== "ports")
    : FORBIDDEN_SERVICE_KEYS;
}

function serviceProblems({ deployEnv, stack, name, service }) {
  const where = `${deployEnv} ${stack} ${name}`;
  const problems = [...logCapProblems(where, service.logging)];

  for (const key of forbiddenKeysFor(name).filter((key) => key in service)) {
    problems.push(`${where}: sets ${key}`);
  }
  if (service.labels?.logging !== "promtail") {
    problems.push(`${where}: lost the logging=promtail label`);
  }
  if (service.labels?.env !== deployEnv) {
    problems.push(
      `${where}: env label is ${service.labels?.env}, expected ${deployEnv}`,
    );
  }
  if (!service.container_name?.startsWith(`${APP_NAME}-${deployEnv}-`)) {
    problems.push(
      `${where}: container name ${service.container_name} is not ${APP_NAME}-${deployEnv}-*`,
    );
  }
  if (name === "postgres" && "edge" in (service.networks ?? {})) {
    problems.push(`${where}: is attached to the edge network`);
  }

  return problems;
}

function stackProblems({ deployEnv, stack, config }) {
  const names = Object.keys(config.services).sort();
  const expectedNames = SERVICES_BY_ENV[deployEnv][stack];
  const setProblems =
    names.join() === expectedNames.join()
      ? []
      : [
          `${deployEnv} ${stack} services are [${names}], expected [${expectedNames}]`,
        ];
  const internalNetworkProblems =
    config.networks?.internal?.name === `${APP_NAME}-${deployEnv}-internal`
      ? []
      : [
          `${deployEnv} ${stack} internal network is ${config.networks?.internal?.name}`,
        ];

  return [
    ...setProblems,
    ...internalNetworkProblems,
    ...Object.entries(config.services).flatMap(([name, service]) =>
      serviceProblems({ deployEnv, stack, name, service }),
    ),
  ];
}

function platformProblems({ deployEnv, settings, application }) {
  const platform = application.services.platform;
  const problems = [];

  if (
    platform.container_name !==
    `${APP_NAME}-${deployEnv}-platform-${SAMPLE_STACK_COLOR}`
  ) {
    problems.push(
      `${deployEnv} platform container name is ${platform.container_name}`,
    );
  }
  if (
    platform.environment.ENVIRONMENT !== RUNTIME_ENVIRONMENT_BY_ENV[deployEnv]
  ) {
    problems.push(
      `${deployEnv} platform ENVIRONMENT is ${platform.environment.ENVIRONMENT}`,
    );
  }
  if (platform.environment.APP_BASE_PATH !== settings.APP_BASE_PATH) {
    problems.push(
      `${deployEnv} platform APP_BASE_PATH is ${platform.environment.APP_BASE_PATH}`,
    );
  }
  if (
    platform.environment.VISITOR_ANALYTICS_WEBSITE_ID !==
    ANALYTICS_WEBSITE_ID_BY_ENV[deployEnv]
  ) {
    problems.push(
      `${deployEnv} platform VISITOR_ANALYTICS_WEBSITE_ID is ${platform.environment.VISITOR_ANALYTICS_WEBSITE_ID}, expected ${ANALYTICS_WEBSITE_ID_BY_ENV[deployEnv]}`,
    );
  }

  return problems;
}

function stripeRelayProblems({ settings, infrastructure }) {
  const forwardTo = `--forward-to http://platform:3000${settings.APP_BASE_PATH}/api/stripe/webhooks`;
  const { command, environment } =
    infrastructure.services["stripe-webhook-relay"];
  if (
    environment?.STRIPE_API_KEY !== "relay-fixture" ||
    environment.STRIPE_SECRET_KEY
  ) {
    return ["test stripe relay must receive its dedicated key only"];
  }

  return command.join(" ").includes(forwardTo)
    ? []
    : [`test stripe relay does not ${forwardTo}`];
}

function publishesOnlyOnMetricsAddress(ports = []) {
  const [published, ...others] = ports;

  return (
    others.length === 0 &&
    published?.host_ip === SAMPLE_METRICS_BIND_IP &&
    published?.target === METRICS_PORT &&
    published?.published === String(METRICS_PORT)
  );
}

function postgresExporterProblems({ deployEnv, infrastructure }) {
  const exporter = infrastructure.services[POSTGRES_EXPORTER_SERVICE];
  const where = `${deployEnv} ${POSTGRES_EXPORTER_SERVICE}`;
  const problems = [];

  if (!publishesOnlyOnMetricsAddress(exporter.ports)) {
    problems.push(
      `${where}: must publish exactly ${SAMPLE_METRICS_BIND_IP}:${METRICS_PORT}:${METRICS_PORT}`,
    );
  }
  if (
    exporter.environment?.DATA_SOURCE_USER !== SAMPLE_MONITORING_USER ||
    "POSTGRES_PASSWORD" in (exporter.environment ?? {})
  ) {
    problems.push(
      `${where}: must read only its own env file, never the bootstrap password`,
    );
  }
  if (!/@sha256:[0-9a-f]{64}$/.test(exporter.image)) {
    problems.push(`${where}: image ${exporter.image} is not pinned by digest`);
  }
  if (Object.keys(exporter.networks ?? {}).join() !== "internal") {
    problems.push(`${where}: must sit on the internal network only`);
  }
  if (exporter.labels?.service !== POSTGRES_EXPORTER_SERVICE) {
    problems.push(`${where}: service label is ${exporter.labels?.service}`);
  }

  return problems;
}

function composeProblemsForEnv(deployEnv, directory) {
  try {
    return renderedComposeProblems(deployEnv, directory);
  } catch (error) {
    return [error.message];
  }
}

function renderedComposeProblems(deployEnv, directory) {
  const composeEnvFile = writeSampleComposeEnvironment(deployEnv, directory);
  const settings = readDeploySettings(deployEnv);
  const application = renderComposeConfig({
    deployEnv,
    stack: "application",
    composeEnvFile,
  });
  const infrastructure = renderComposeConfig({
    deployEnv,
    stack: "infrastructure",
    composeEnvFile,
  });
  const relayProblems =
    deployEnv === "test"
      ? stripeRelayProblems({ settings, infrastructure })
      : [];

  return [
    ...stackProblems({ deployEnv, stack: "application", config: application }),
    ...stackProblems({
      deployEnv,
      stack: "infrastructure",
      config: infrastructure,
    }),
    ...platformProblems({ deployEnv, settings, application }),
    ...postgresExporterProblems({ deployEnv, infrastructure }),
    ...relayProblems,
  ];
}

function renderTraefikTemplate(deployEnv) {
  const { APP_BASE_PATH } = readDeploySettings(deployEnv);

  return readFileSync(`deploy/traefik/${deployEnv}.yml.template`, "utf8")
    .replaceAll("__EDGE_HOSTNAME__", SAMPLE_EDGE_HOSTNAME)
    .replaceAll("__STACK_COLOR__", SAMPLE_STACK_COLOR)
    .replaceAll("__APP_BASE_PATH__", APP_BASE_PATH);
}

function yamlBlockUnder(text, key) {
  const lines = text.split("\n");
  const start = lines.findIndex((line) => line.trim() === `${key}:`);

  if (start === -1) {
    return "";
  }

  const indent = lines[start].search(/\S/);
  const end = lines.findIndex(
    (line, index) =>
      index > start && line.trim() !== "" && line.search(/\S/) <= indent,
  );

  return lines.slice(start, end === -1 ? undefined : end).join("\n");
}

function missingFromBlock({ rendered, key, expectedLines }) {
  const block = yamlBlockUnder(rendered, key);

  if (block === "") {
    return [`traefik: missing ${key}`];
  }

  return expectedLines
    .filter((expected) => !block.includes(expected))
    .map((expected) => `traefik: ${key} lacks ${expected}`);
}

function missingText({ rendered, expected }) {
  return rendered.includes(expected) ? [] : [`traefik: missing ${expected}`];
}

function keysUnder(text, key) {
  const [, ...children] = yamlBlockUnder(text, key).split("\n");
  const indent = children.find((line) => line.trim() !== "")?.search(/\S/);

  return children
    .filter((line) => line.search(/\S/) === indent && line.trim().endsWith(":"))
    .map((line) => line.trim().slice(0, -1));
}

// Routers also have a `middlewares:` list, so a section is found by its indent.
function httpSection(rendered, section) {
  const lines = rendered.split("\n");
  const start = lines.indexOf(`  ${section}:`);

  return start === -1
    ? ""
    : yamlBlockUnder(lines.slice(start).join("\n"), section);
}

function keySetProblems({ rendered, section, expected }) {
  const found = keysUnder(httpSection(rendered, section), section).sort();

  return found.join() === [...expected].sort().join()
    ? []
    : [`traefik: ${section} are [${found}], expected [${expected}]`];
}

function stackColorProblems({ rendered, deployEnv }) {
  const platformRouter = `${APP_NAME}-${deployEnv}-platform`;
  const middleware = `${APP_NAME}-${deployEnv}-stack-colour`;

  return [
    ...missingFromBlock({
      rendered,
      key: platformRouter,
      expectedLines: [`- ${middleware}`],
    }),
    ...missingFromBlock({
      rendered,
      key: middleware,
      expectedLines: [`X-Stack-Color: ${SAMPLE_STACK_COLOR}`],
    }),
  ];
}

function missingLines({ rendered, section, key, expectedLines }) {
  const block = yamlBlockUnder(httpSection(rendered, section), key);

  if (block === "") {
    return [`traefik: ${section} lack ${key}`];
  }

  const lines = block.split("\n").map((line) => line.trim());

  return expectedLines
    .filter((expected) => !lines.includes(expected))
    .map((expected) => `traefik: ${section} ${key} lacks ${expected}`);
}

function exactListProblems({ rendered, section, key, list, expected }) {
  const block = yamlBlockUnder(httpSection(rendered, section), key);
  const [, ...lines] = yamlBlockUnder(block, list).split("\n");
  const items = lines
    .map((line) => line.trim())
    .filter((line) => line.startsWith("- "));

  return items.join() === expected.join()
    ? []
    : [
        `traefik: ${section} ${key} ${list} are [${items}], expected [${expected}]`,
      ];
}

function analyticsMiddlewares(deployEnv) {
  const analytics = `${APP_NAME}-${deployEnv}-analytics`;

  return {
    stripPrefix: `${analytics}-strip-prefix`,
    requestHeaders: `${analytics}-request-headers`,
    rateLimit: `${analytics}-rate-limit`,
    bodyLimit: `${analytics}-body-limit`,
    recordingsRateLimit: `${analytics}-recordings-rate-limit`,
    recordingsBodyLimit: `${analytics}-recordings-body-limit`,
  };
}

function exactPathRouterProblems({ rendered, router, deployEnv, edge }) {
  const { key, rule, paths, middlewares } = router;
  const block = yamlBlockUnder(httpSection(rendered, "routers"), key);
  const pathCount = block.split("Path(").length - 1;

  return [
    ...missingLines({
      rendered,
      section: "routers",
      key,
      expectedLines: [
        `rule: Host(\`${SAMPLE_EDGE_HOSTNAME}\`) && ${rule}`,
        "priority: 100",
        `service: ${APP_NAME}-${deployEnv}-analytics`,
        edge.tlsLine,
      ],
    }),
    ...exactListProblems({
      rendered,
      section: "routers",
      key,
      list: "middlewares",
      expected: [...edge.middlewares, ...middlewares].map(
        (middleware) => `- ${middleware}`,
      ),
    }),
    ...exactListProblems({
      rendered,
      section: "routers",
      key,
      list: "entryPoints",
      expected: ["- websecure"],
    }),
    ...paths
      .filter((path) => !block.includes(`Path(\`${path}\`)`))
      .map((path) => `traefik: ${key} does not route ${path}`),
    ...(pathCount === paths.length
      ? []
      : [
          `traefik: ${key} matches ${pathCount} exact paths, expected ${paths.length}`,
        ]),
    ...(block.includes("PathPrefix")
      ? [`traefik: ${key} routes a path prefix`]
      : []),
  ];
}

function analyticsRouters({ deployEnv, prefix }) {
  const analytics = `${APP_NAME}-${deployEnv}-analytics`;
  const middlewares = analyticsMiddlewares(deployEnv);
  const { VISITOR_ANALYTICS_WEBSITE_ID } = readDeploySettings(deployEnv);
  const script = `${prefix}/script.js`;
  const recorder = `${prefix}/recorder.js`;
  const recorderSettings = `${prefix}/api/websites/${VISITOR_ANALYTICS_WEBSITE_ID}/recorder`;
  const send = `${prefix}/api/send`;
  const record = `${prefix}/api/record`;

  return [
    {
      key: analytics,
      rule: `((Method(\`GET\`) && (Path(\`${script}\`) || Path(\`${recorder}\`) || Path(\`${recorderSettings}\`))) || (Method(\`POST\`) && Path(\`${send}\`)))`,
      paths: [script, recorder, recorderSettings, send],
      middlewares: [
        middlewares.rateLimit,
        middlewares.bodyLimit,
        middlewares.requestHeaders,
        middlewares.stripPrefix,
      ],
    },
    {
      key: `${analytics}-recordings`,
      rule: `Method(\`POST\`) && Path(\`${record}\`)`,
      paths: [record],
      middlewares: [
        middlewares.recordingsRateLimit,
        middlewares.recordingsBodyLimit,
        middlewares.requestHeaders,
        middlewares.stripPrefix,
      ],
    },
  ];
}

function analyticsProblems({ rendered, deployEnv, prefix, edge }) {
  const analytics = `${APP_NAME}-${deployEnv}-analytics`;
  const middlewares = analyticsMiddlewares(deployEnv);
  const middlewareLines = {
    [middlewares.stripPrefix]: [`- ${prefix}`],
    [middlewares.requestHeaders]: [
      "customRequestHeaders:",
      ...[...SPOOFABLE_CLIENT_HEADERS, ...PRIVATE_VISITOR_HEADERS].map(
        (header) => `${header}: ""`,
      ),
    ],
    [middlewares.rateLimit]: ["average: 20", "burst: 40"],
    [middlewares.bodyLimit]: ["maxRequestBodyBytes: 16384"],
    [middlewares.recordingsRateLimit]: ["average: 5", "burst: 20"],
    [middlewares.recordingsBodyLimit]: ["maxRequestBodyBytes: 1000000"],
  };

  return [
    ...analyticsRouters({ deployEnv, prefix }).flatMap((router) =>
      exactPathRouterProblems({ rendered, router, deployEnv, edge }),
    ),
    ...Object.entries(middlewareLines).flatMap(([key, expectedLines]) =>
      missingLines({ rendered, section: "middlewares", key, expectedLines }),
    ),
    ...missingLines({
      rendered,
      section: "services",
      key: analytics,
      expectedLines: [`serversTransport: ${analytics}`],
    }),
    ...exactListProblems({
      rendered,
      section: "services",
      key: analytics,
      list: "servers",
      expected: [`- url: ${ANALYTICS_UPSTREAM_URL}`],
    }),
    ...keySetProblems({
      rendered,
      section: "serversTransports",
      expected: [analytics],
    }),
    ...missingLines({
      rendered,
      section: "serversTransports",
      key: analytics,
      expectedLines: ["dialTimeout: 2s", "responseHeaderTimeout: 5s"],
    }),
  ];
}

function testTraefikProblems(rendered) {
  const host = `Host(\`${SAMPLE_EDGE_HOSTNAME}\`)`;
  const platformRouter = `${APP_NAME}-test-platform`;
  const analytics = `${APP_NAME}-test-analytics`;

  return [
    ...stackColorProblems({ rendered, deployEnv: "test" }),
    ...keySetProblems({
      rendered,
      section: "routers",
      expected: [platformRouter, analytics, `${analytics}-recordings`],
    }),
    ...keySetProblems({
      rendered,
      section: "services",
      expected: [platformRouter, analytics],
    }),
    ...keySetProblems({
      rendered,
      section: "middlewares",
      expected: [
        `${APP_NAME}-test-stack-colour`,
        ...Object.values(analyticsMiddlewares("test")),
      ],
    }),
    ...analyticsProblems({
      rendered,
      deployEnv: "test",
      prefix: `/${APP_NAME}/_va`,
      edge: { tlsLine: "tls: {}", middlewares: [] },
    }),
    ...missingFromBlock({
      rendered,
      key: platformRouter,
      expectedLines: [`${host} && PathPrefix(\`/${APP_NAME}\`)`],
    }),
    ...missingText({
      rendered,
      expected: `url: http://${platformRouter}-${SAMPLE_STACK_COLOR}:3000`,
    }),
  ];
}

function prodTraefikProblems(rendered) {
  const platformRouter = `${APP_NAME}-prod-platform`;
  const analytics = `${APP_NAME}-prod-analytics`;

  return [
    ...stackColorProblems({ rendered, deployEnv: "prod" }),
    ...keySetProblems({
      rendered,
      section: "routers",
      expected: [
        platformRouter,
        `${platformRouter}-www`,
        `${platformRouter}-http`,
        analytics,
        `${analytics}-recordings`,
      ],
    }),
    ...keySetProblems({
      rendered,
      section: "services",
      expected: [platformRouter, analytics],
    }),
    ...keySetProblems({
      rendered,
      section: "middlewares",
      expected: [
        `${APP_NAME}-prod-stack-colour`,
        `${APP_NAME}-prod-www-to-apex`,
        ...Object.values(analyticsMiddlewares("prod")),
      ],
    }),
    ...analyticsProblems({
      rendered,
      deployEnv: "prod",
      prefix: "/_va",
      edge: {
        tlsLine: "certResolver: letsencrypt",
        middlewares: ["secure-headers@file"],
      },
    }),
    ...missingFromBlock({
      rendered,
      key: platformRouter,
      expectedLines: [
        `rule: Host(\`${SAMPLE_EDGE_HOSTNAME}\`)`,
        "- websecure",
        "certResolver: letsencrypt",
        "- secure-headers@file",
        `service: ${platformRouter}`,
      ],
    }),
    ...missingFromBlock({
      rendered,
      key: `${platformRouter}-www`,
      expectedLines: [
        `rule: Host(\`www.${SAMPLE_EDGE_HOSTNAME}\`)`,
        "- websecure",
        "certResolver: letsencrypt",
        `- ${APP_NAME}-prod-www-to-apex`,
      ],
    }),
    ...missingFromBlock({
      rendered,
      key: `${APP_NAME}-prod-www-to-apex`,
      expectedLines: [
        "regex: ^https://www\\.([^/]+)(.*)",
        "replacement: https://${1}${2}",
        "permanent: true",
      ],
    }),
    ...missingFromBlock({
      rendered,
      key: `${platformRouter}-http`,
      expectedLines: ["- web", "- redirect-to-https@file"],
    }),
    ...missingText({
      rendered,
      expected: `url: http://${platformRouter}-${SAMPLE_STACK_COLOR}:3000`,
    }),
    ...(yamlBlockUnder(rendered, `${platformRouter}-http`).includes("tls")
      ? [`traefik: ${platformRouter}-http must not terminate TLS`]
      : []),
    ...(rendered.includes("PathPrefix")
      ? [
          "traefik: PROD routes a path prefix; only the host and the exact analytics paths may be routed",
        ]
      : []),
  ];
}

function traefikProblemsForEnv(deployEnv) {
  const rendered = renderTraefikTemplate(deployEnv);
  const placeholderProblems = rendered.includes("__")
    ? [`traefik: ${deployEnv} template keeps an unfilled placeholder`]
    : [];
  const findEnvTraefikProblems =
    deployEnv === "test" ? testTraefikProblems : prodTraefikProblems;

  return [...placeholderProblems, ...findEnvTraefikProblems(rendered)];
}

function sharedWebsiteIdProblems() {
  const [testId, prodId] = ["test", "prod"].map(
    (deployEnv) => readDeploySettings(deployEnv).VISITOR_ANALYTICS_WEBSITE_ID,
  );

  return testId === prodId
    ? [`TEST and PROD share the visitor analytics website id ${testId}`]
    : [];
}

function scriptProblems() {
  const problems = [];

  for (const script of SCRIPTS) {
    try {
      execFileSync("bash", ["-n", script], { stdio: "pipe" });
    } catch (error) {
      problems.push(`${script}: bash -n failed: ${error.stderr}`);
    }
  }

  try {
    execFileSync(
      "docker",
      [
        "run",
        "--rm",
        "--network",
        "none",
        "-v",
        `${process.cwd()}:/mnt:ro`,
        "-w",
        "/mnt",
        SHELLCHECK_IMAGE,
        ...SCRIPTS,
      ],
      { stdio: "pipe", encoding: "utf8" },
    );
  } catch (error) {
    problems.push(`shellcheck failed:\n${error.stdout}${error.stderr}`);
  }

  return problems;
}

function main() {
  const directory = mkdtempSync(join(tmpdir(), "deploy-config-"));

  try {
    const problems = [
      ...["test", "prod"].flatMap((deployEnv) => [
        ...composeProblemsForEnv(deployEnv, directory),
        ...traefikProblemsForEnv(deployEnv),
      ]),
      ...sharedWebsiteIdProblems(),
      ...scriptProblems(),
    ];

    if (problems.length > 0) {
      console.error(
        `The deploy files are inconsistent:\n  ${problems.join("\n  ")}`,
      );
      process.exitCode = 1;
      return;
    }

    console.log(
      "The TEST and PROD deploy files render, name containers consistently, cap logs, route only the app and the five visitor analytics paths, and pass shellcheck.",
    );
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

main();
