import {
  DEFAULT_PRETTIER_OPTIONS,
  type PrettierOptionsConfig,
} from "../types";

/**
 * Config file names checked, in priority order, within each directory —
 * this mirrors Prettier's/VS Code's own resolution order.
 */
const CONFIG_FILENAMES_JSON_LIKE = [
  ".prettierrc",
  ".prettierrc.json",
  ".prettierrc.yaml",
  ".prettierrc.yml",
];
const CONFIG_FILENAME_JS = [".prettierrc.js", ".prettierrc.cjs", "prettier.config.js", "prettier.config.cjs"];
const PACKAGE_JSON = "package.json";

/** In-memory cache: directory path -> resolved options (or null = "checked,
 *  nothing found here, keep walking up"). Cleared when a config file is
 *  saved so edits take effect without an app restart. */
const configCache = new Map<string, PrettierOptionsConfig | null>();
/** directory -> the resolved final options for a lookup that started there,
 *  so repeated formats of the same file skip the whole directory walk. */
const resolvedCache = new Map<string, PrettierOptionsConfig>();

const MAX_WALK_DEPTH = 40; // guards against pathological / circular paths

function hasElectronAPI(): boolean {
  return typeof window !== "undefined" && !!window.electronAPI;
}

/** Very small, dependency-free JS-config evaluator for `.prettierrc.js` /
 *  `prettier.config.js`. We deliberately do NOT eval the file (renderer
 *  security), so instead we support the common `module.exports = {...}`
 *  object-literal pattern by extracting and JSON5-lite-parsing it. Anything
 *  more dynamic (functions, requires) safely falls through to defaults
 *  rather than crashing the app — this matches requirement #13
 *  ("fall back safely if a language/config is unsupported"). */
function tryParseJsConfigObjectLiteral(
  source: string,
): PrettierOptionsConfig | null {
  const match = source.match(
    /module\.exports\s*=\s*({[\s\S]*})\s*;?\s*$/m,
  );
  if (!match) return null;
  try {
    // Convert a JS object literal to JSON: quote unquoted keys, drop
    // trailing commas, normalize single quotes. This intentionally only
    // handles static literals, which covers the overwhelming majority of
    // real-world prettier.config.js files.
    let objectText = match[1];
    objectText = objectText.replace(/'/g, '"');
    objectText = objectText.replace(
      /([{,]\s*)([A-Za-z_$][A-Za-z0-9_$]*)\s*:/g,
      '$1"$2":',
    );
    objectText = objectText.replace(/,(\s*[}\]])/g, "$1");
    return JSON.parse(objectText);
  } catch {
    return null;
  }
}

function parsePackageJsonPrettierField(
  source: string,
): PrettierOptionsConfig | null {
  try {
    const pkg = JSON.parse(source);
    if (pkg && typeof pkg.prettier === "object" && pkg.prettier !== null) {
      return pkg.prettier as PrettierOptionsConfig;
    }
  } catch {
    // Malformed package.json — ignore and keep walking up.
  }
  return null;
}

function joinPath(dir: string, file: string): string {
  // Renderer has no access to Node's `path` module reliably across
  // platforms, so we normalize separators ourselves. Electron's fs IPC
  // handlers accept both "/" and native separators on Windows via Node's
  // own path resolution, but to be safe we detect the platform separator
  // style from the directory string itself.
  const sep = dir.includes("\\") && !dir.includes("/") ? "\\" : "/";
  return dir.endsWith(sep) ? `${dir}${file}` : `${dir}${sep}${file}`;
}

async function readIfExists(fullPath: string): Promise<string | null> {
  if (!hasElectronAPI()) return null;
  try {
    const exists = await window.electronAPI!.prettierFileExists(fullPath);
    if (!exists) return null;
    const result = await window.electronAPI!.prettierReadFileSafe(fullPath);
    return result.success && result.content !== undefined
      ? result.content
      : null;
  } catch {
    return null;
  }
}

/** Look for a config file directly inside `dir`. Returns parsed options or
 *  null if nothing usable was found in this directory. */
async function findConfigInDirectory(
  dir: string,
): Promise<PrettierOptionsConfig | null> {
  if (configCache.has(dir)) {
    return configCache.get(dir)!;
  }

  let found: PrettierOptionsConfig | null = null;

  for (const name of CONFIG_FILENAMES_JSON_LIKE) {
    const content = await readIfExists(joinPath(dir, name));
    if (content) {
      try {
        found = JSON.parse(content);
        break;
      } catch {
        // .prettierrc with no extension may also be YAML; we don't pull in
        // a YAML parser just for config, so unparsable content here safely
        // falls through to the next candidate rather than throwing.
      }
    }
  }

  if (!found) {
    for (const name of CONFIG_FILENAME_JS) {
      const content = await readIfExists(joinPath(dir, name));
      if (content) {
        found = tryParseJsConfigObjectLiteral(content);
        if (found) break;
      }
    }
  }

  if (!found) {
    const pkgContent = await readIfExists(joinPath(dir, PACKAGE_JSON));
    if (pkgContent) {
      found = parsePackageJsonPrettierField(pkgContent);
    }
  }

  configCache.set(dir, found);
  return found;
}

/**
 * Resolves the effective Prettier options for a file by walking up from its
 * containing directory until a config is found (or the walk is exhausted),
 * merging with IDE defaults. Results are cached per starting directory.
 */
export async function loadPrettierConfigForFile(
  filePath: string,
): Promise<PrettierOptionsConfig> {
  if (!hasElectronAPI()) {
    return { ...DEFAULT_PRETTIER_OPTIONS };
  }

  const startDir = await window.electronAPI!.prettierParentDir(filePath);
  if (!startDir) {
    return { ...DEFAULT_PRETTIER_OPTIONS };
  }

  if (resolvedCache.has(startDir)) {
    return resolvedCache.get(startDir)!;
  }

  let dir: string | null = startDir;
  let depth = 0;
  let discovered: PrettierOptionsConfig | null = null;

  while (dir && depth < MAX_WALK_DEPTH) {
    discovered = await findConfigInDirectory(dir);
    if (discovered) break;
    const parent: string | null = await window.electronAPI!.prettierParentDir(
      dir,
    );
    if (!parent || parent === dir) break;
    dir = parent;
    depth += 1;
  }

  const merged: PrettierOptionsConfig = {
    ...DEFAULT_PRETTIER_OPTIONS,
    ...(discovered ?? {}),
  };

  resolvedCache.set(startDir, merged);
  return merged;
}

/** Call after saving a config file (or on user request) so subsequent
 *  formats pick up the change without restarting the app. */
export function invalidatePrettierConfigCache(): void {
  configCache.clear();
  resolvedCache.clear();
}

/** True if the given saved file path looks like a Prettier config file —
 *  used by the save pipeline to know when to invalidate the cache. */
export function isPrettierConfigFile(filePath: string): boolean {
  const name = filePath.split(/[\\/]/).pop() ?? "";
  return (
    CONFIG_FILENAMES_JSON_LIKE.includes(name) ||
    CONFIG_FILENAME_JS.includes(name) ||
    name === PACKAGE_JSON
  );
}