// oxlint-disable-next-line effecttsgo/node-builtin-import -- scutil probe runs during primary backend env assembly without adding a spawner service dependency
import * as NodeChildProcess from "node:child_process";
import * as NodeNet from "node:net";
import * as HostProcess from "@t3tools/shared/HostProcess";
import * as Effect from "effect/Effect";

const DEFAULT_NO_PROXY_ENTRIES = [
  "localhost",
  "127.0.0.1",
  "::1",
  ".local",
  "127.0.0.0/8",
  "10.0.0.0/8",
  "172.16.0.0/12",
  "192.168.0.0/16",
  "100.64.0.0/16",
] as const;

const PROXY_ENV_KEYS = [
  "HTTP_PROXY",
  "http_proxy",
  "HTTPS_PROXY",
  "https_proxy",
  "ALL_PROXY",
  "all_proxy",
] as const;

const SCUTIL_TIMEOUT_MS = 1_000;
const PROBE_TIMEOUT_MS = 250;

export interface SystemProxyConfig {
  readonly httpProxy?: string | undefined;
  readonly httpsProxy?: string | undefined;
  readonly exceptions: ReadonlyArray<string>;
}

function formatProxyUrl(host: string, port: number): string {
  const formattedHost = host.includes(":") && !host.startsWith("[") ? `[${host}]` : host;
  return `http://${formattedHost}:${port}`;
}

export function parseScutilProxy(output: string): SystemProxyConfig | null {
  let httpEnable = false;
  let httpHost: string | undefined;
  let httpPort: number | undefined;
  let httpsEnable = false;
  let httpsHost: string | undefined;
  let httpsPort: number | undefined;
  const exceptions: string[] = [];
  let inExceptions = false;

  for (const rawLine of output.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (line.startsWith("ExceptionsList : <array>")) {
      inExceptions = true;
      continue;
    }
    if (inExceptions) {
      if (line === "}") {
        inExceptions = false;
        continue;
      }
      const match = /^\d+\s*:\s*(.+)$/.exec(line);
      if (match?.[1]) exceptions.push(match[1].trim());
      continue;
    }
    const kv = /^([A-Za-z]+)\s*:\s*(.+)$/.exec(line);
    if (!kv) continue;
    const key = kv[1];
    const value = kv[2]!.trim();
    if (key === "HTTPEnable") httpEnable = value === "1";
    else if (key === "HTTPProxy") httpHost = value;
    else if (key === "HTTPPort") httpPort = Number.parseInt(value, 10);
    else if (key === "HTTPSEnable") httpsEnable = value === "1";
    else if (key === "HTTPSProxy") httpsHost = value;
    else if (key === "HTTPSPort") httpsPort = Number.parseInt(value, 10);
  }

  const httpProxy =
    httpEnable && httpHost && httpPort && Number.isFinite(httpPort) && httpPort > 0
      ? formatProxyUrl(httpHost, httpPort)
      : undefined;
  const httpsProxy =
    httpsEnable && httpsHost && httpsPort && Number.isFinite(httpsPort) && httpsPort > 0
      ? formatProxyUrl(httpsHost, httpsPort)
      : undefined;

  if (!httpProxy && !httpsProxy) return null;
  return { httpProxy, httpsProxy, exceptions };
}

function hasExplicitProxyEnv(env: Record<string, string | undefined>): boolean {
  return PROXY_ENV_KEYS.some((key) => {
    const value = env[key];
    return typeof value === "string" && value.trim().length > 0;
  });
}

function mergeNoProxy(exceptions: ReadonlyArray<string>): string {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const entry of [...DEFAULT_NO_PROXY_ENTRIES, ...exceptions]) {
    const trimmed = entry.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(trimmed);
  }
  return result.join(",");
}

export function buildProxyEnvPatch(input: {
  readonly hostEnv: Record<string, string | undefined>;
  readonly systemProxy: SystemProxyConfig | null;
}): Record<string, string> {
  const { hostEnv, systemProxy } = input;
  const withNodeEnvProxy =
    hostEnv.NODE_USE_ENV_PROXY === undefined ? { NODE_USE_ENV_PROXY: "1" } : {};

  if (hasExplicitProxyEnv(hostEnv)) {
    return withNodeEnvProxy;
  }
  if (systemProxy === null) return {};

  const httpProxy = systemProxy.httpProxy ?? systemProxy.httpsProxy!;
  const httpsProxy = systemProxy.httpsProxy ?? systemProxy.httpProxy!;
  const noProxy = mergeNoProxy(systemProxy.exceptions);

  return {
    http_proxy: httpProxy,
    HTTP_PROXY: httpProxy,
    https_proxy: httpsProxy,
    HTTPS_PROXY: httpsProxy,
    all_proxy: httpsProxy,
    ALL_PROXY: httpsProxy,
    no_proxy: noProxy,
    NO_PROXY: noProxy,
    ...withNodeEnvProxy,
  };
}

function probeProxyReachable(proxyUrl: string): Promise<boolean> {
  let parsed: URL;
  try {
    parsed = new URL(proxyUrl);
  } catch {
    return Promise.resolve(false);
  }
  const port = Number.parseInt(parsed.port, 10);
  const host = parsed.hostname.replace(/^\[|\]$/g, "");
  if (!host || !Number.isFinite(port) || port <= 0) return Promise.resolve(false);

  return new Promise((resolve) => {
    const socket = NodeNet.createConnection({ host, port });
    const done = (reachable: boolean) => {
      socket.removeAllListeners();
      socket.destroy();
      resolve(reachable);
    };
    socket.setTimeout(PROBE_TIMEOUT_MS);
    socket.once("connect", () => done(true));
    socket.once("timeout", () => done(false));
    socket.once("error", () => done(false));
  });
}

function readMacSystemProxy(): Promise<SystemProxyConfig | null> {
  return new Promise((resolve) => {
    NodeChildProcess.execFile(
      "/usr/sbin/scutil",
      ["--proxy"],
      { timeout: SCUTIL_TIMEOUT_MS, encoding: "utf8" },
      (error, stdout) => {
        if (error || typeof stdout !== "string") {
          resolve(null);
          return;
        }
        resolve(parseScutilProxy(stdout));
      },
    );
  });
}

export const resolveSystemProxyEnv = Effect.fn("desktop.backend.resolveSystemProxyEnv")(function* (
  hostEnv: Record<string, string | undefined>,
  platformOverride?: NodeJS.Platform,
): Effect.fn.Return<Record<string, string>> {
  if (hasExplicitProxyEnv(hostEnv)) {
    return buildProxyEnvPatch({ hostEnv, systemProxy: null });
  }
  const platform = platformOverride ?? (yield* HostProcess.Platform);
  if (platform !== "darwin") return {};
  const systemProxy = yield* Effect.promise(() => readMacSystemProxy());
  if (systemProxy === null) return {};
  const probeUrl = systemProxy.httpsProxy ?? systemProxy.httpProxy;
  if (!probeUrl) return {};
  const reachable = yield* Effect.promise(() => probeProxyReachable(probeUrl));
  if (!reachable) return {};
  return buildProxyEnvPatch({ hostEnv, systemProxy });
});
