/// <reference lib="webworker" />

/**
 * Formatting Web Worker.
 *
 * Runs the official `prettier/standalone` engine entirely off the main
 * thread so large-file formatting never freezes the editor (requirement:
 * "Do not freeze the editor while formatting"). Plugins are loaded lazily
 * per-request and cached in-worker, so the first format of a given
 * language pays a one-time import cost and subsequent formats are fast.
 */

import type {
  FormatWorkerRequest,
  FormatWorkerResponse,
} from "../types";
import type { PrettierPluginKey } from "../utils/languageParserMap";

// Prettier's standalone core (no Node dependencies — safe in a worker).
let prettierCorePromise: Promise<typeof import("prettier/standalone")> | null =
  null;

function loadCore() {
  if (!prettierCorePromise) {
    prettierCorePromise = import("prettier/standalone");
  }
  return prettierCorePromise;
}

// Lazily-imported, cached plugin modules keyed by plugin id.
const pluginCache = new Map<PrettierPluginKey, Promise<any>>();

function loadPlugin(key: PrettierPluginKey): Promise<any> {
  if (pluginCache.has(key)) return pluginCache.get(key)!;

  let mod: Promise<any>;
  switch (key) {
    case "babel":
      mod = import("prettier/plugins/babel");
      break;
    case "estree":
      mod = import("prettier/plugins/estree");
      break;
    case "typescript":
      mod = import("prettier/plugins/typescript");
      break;
    case "postcss":
      mod = import("prettier/plugins/postcss");
      break;
    case "html":
      mod = import("prettier/plugins/html");
      break;
    case "markdown":
      mod = import("prettier/plugins/markdown");
      break;
    case "yaml":
      mod = import("prettier/plugins/yaml");
      break;
    case "graphql":
      mod = import("prettier/plugins/graphql");
      break;
    default:
      mod = Promise.reject(new Error(`Unknown plugin: ${key}`));
  }
  pluginCache.set(key, mod);
  return mod;
}

/** Parser -> plugin keys, duplicated (deliberately, to avoid a circular
 *  worker/main-thread import) from utils/languageParserMap.ts. */
const PARSER_PLUGINS: Record<string, PrettierPluginKey[]> = {
  babel: ["babel", "estree"],
  json: ["babel", "estree"],
  typescript: ["typescript", "estree"],
  css: ["postcss"],
  scss: ["postcss"],
  less: ["postcss"],
  html: ["html"],
  markdown: ["markdown"],
  yaml: ["yaml"],
  graphql: ["graphql"],
};

async function formatInWorker(
  req: FormatWorkerRequest,
): Promise<FormatWorkerResponse> {
  const { requestId, code, parser, options, range, cursorOffset } = req;

  const pluginKeys = PARSER_PLUGINS[parser];
  if (!pluginKeys) {
    return {
      requestId,
      success: false,
      error: `No Prettier plugin mapped for parser "${parser}".`,
    };
  }

  try {
    const [core, ...loadedPlugins] = await Promise.all([
      loadCore(),
      ...pluginKeys.map(loadPlugin),
    ]);

    const plugins = loadedPlugins.map((p) => p.default ?? p);

    const formatOptions: Record<string, unknown> = {
      ...options,
      parser,
      plugins,
    };

    if (range) {
      formatOptions.rangeStart = range.rangeStart;
      formatOptions.rangeEnd = range.rangeEnd;
    }
    if (typeof cursorOffset === "number") {
      formatOptions.cursorOffset = cursorOffset;
    }

    // formatWithCursor returns { formatted, cursorOffset } when cursorOffset
    // is supplied; format() otherwise returns a plain string.
    if (typeof cursorOffset === "number") {
      const result = await core.formatWithCursor(code, formatOptions as any);
      return {
        requestId,
        success: true,
        formatted: result.formatted,
        cursorOffset: result.cursorOffset,
      };
    }

    const formatted = await core.format(code, formatOptions as any);
    return { requestId, success: true, formatted };
  } catch (err: any) {
    // Never let a parse/format error crash the worker or the editor —
    // surface a clean message and keep the original error for logging.
    const message =
      err && typeof err === "object" && "message" in err
        ? String(err.message).split("\n")[0]
        : "Formatting failed.";
    return {
      requestId,
      success: false,
      error: message,
      errorDetail: err instanceof Error ? err.stack ?? err.message : String(err),
    };
  }
}

self.onmessage = async (event: MessageEvent<FormatWorkerRequest>) => {
  const response = await formatInWorker(event.data);
  (self as unknown as Worker).postMessage(response);
};