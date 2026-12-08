import React from "react";
import {
  File,
  FileArchive,
  FileAudio,
  FileCode2,
  FileImage,
  FileJson,
  FileText,
  FileVideo,
  Database,
  Folder,
  FolderOpen,
  Package,
  Settings,
} from "lucide-react";
import { getIconForFilePath } from "vscode-material-icons";
import type { IconThemeId } from "../modules/theme-manager/types";

export type IconElement = React.ReactElement;

const iconUrlModules = import.meta.glob<string>(
  "../assets/material-icons/*.svg",
  { eager: true, query: "?url", import: "default" },
);

const ICON_URL_MAP: Record<string, string> = {};
for (const path in iconUrlModules) {
  const match = path.match(/([^/]+)\.svg$/);
  if (match) ICON_URL_MAP[match[1]] = iconUrlModules[path];
}

const ICON_SIZE = 16;
const FILE_ICON_CACHE = new Map<string, IconElement>();
const FOLDER_ICON_CACHE = new Map<string, IconElement>();

const FILE_EXTENSIONS: Record<string, "code" | "web" | "json" | "text" | "image" | "archive" | "config" | "video" | "audio" | "database"> = {
  c: "code",
  cc: "code",
  cpp: "code",
  cs: "code",
  cxx: "code",
  class: "code",
  go: "code",
  h: "code",
  hpp: "code",
  java: "code",
  jar: "code",
  js: "code",
  jsx: "code",
  kt: "code",
  kts: "code",
  mjs: "code",
  cjs: "code",
  py: "code",
  pyw: "code",
  pyx: "code",
  rb: "code",
  php: "code",
  rs: "code",
  ts: "code",
  tsx: "code",
  swift: "code",
  mod: "code",
  html: "web",
  htm: "web",
  xhtml: "web",
  css: "web",
  scss: "web",
  sass: "web",
  less: "web",
  styl: "web",
  json: "json",
  xml: "json",
  yaml: "json",
  yml: "json",
  toml: "json",
  md: "text",
  markdown: "text",
  txt: "text",
  text: "text",
  sql: "database",
  db: "database",
  sqlite: "database",
  png: "image",
  jpg: "image",
  jpeg: "image",
  gif: "image",
  bmp: "image",
  svg: "image",
  webp: "image",
  ico: "image",
  pdf: "text",
  mp4: "video",
  webm: "video",
  avi: "video",
  mov: "video",
  wmv: "video",
  flv: "video",
  mkv: "video",
  mp3: "audio",
  wav: "audio",
  ogg: "audio",
  zip: "archive",
  rar: "archive",
  "7z": "archive",
  tar: "archive",
  gz: "archive",
  bz2: "archive",
  env: "config",
  ini: "config",
  cfg: "config",
  conf: "config",
  lock: "config",
};

const SPECIAL_FILE_CATEGORIES: Record<string, "code" | "json" | "text" | "archive" | "config" | "package"> = {
  "package.json": "package",
  "tsconfig.json": "json",
  dockerfile: "config",
  "readme.md": "text",
  readme: "text",
  ".gitignore": "config",
  ".env": "config",
  ".env.local": "config",
};

const MATERIAL_SPECIAL_FILE_ASSETS: Record<string, string> = {
  "package.json": "npm",
  "tsconfig.json": "tsconfig",
  dockerfile: "docker",
  "readme.md": "readme",
  readme: "readme",
  ".gitignore": "git",
};

const MATERIAL_EXTENSION_ASSETS: Record<string, string> = {
  js: "javascript",
  jsx: "javascript",
  ts: "typescript",
  tsx: "typescript",
  html: "html",
  htm: "html",
  css: "css",
  scss: "css",
  json: "json",
  md: "markdown",
  markdown: "markdown",
  py: "python",
  java: "java",
  cpp: "cpp",
  c: "c",
  png: "image",
  jpg: "image",
  jpeg: "image",
  svg: "image",
  pdf: "pdf",
  zip: "zip",
  env: "settings",
};

const FALLBACK_ASSETS_BY_CATEGORY: Record<string, string> = {
  web: "css",
  json: "json",
  text: "document",
  image: "image",
  archive: "zip",
  config: "settings",
  package: "npm",
};

const SETI_COLORS: Record<string, string> = {
  code: "text-sky-400",
  web: "text-orange-400",
  json: "text-amber-400",
  text: "text-slate-400",
  image: "text-purple-400",
  archive: "text-rose-400",
  config: "text-emerald-400",
  package: "text-green-500",
  video: "text-purple-400",
  audio: "text-violet-400",
  database: "text-cyan-400",
  file: "text-secondary/70",
};

function iconImage(url: string | undefined, alt: string, size = ICON_SIZE): IconElement {
  if (!url) return <File size={size} aria-label={alt} className="flex-shrink-0" />;
  return (
    <img
      src={url}
      alt={alt}
      width={size}
      height={size}
      className="flex-shrink-0 select-none"
      draggable={false}
    />
  );
}

function getCategory(fileName: string): string {
  const basename = fileName.replace(/\\/g, "/").split("/").pop()?.toLowerCase() ?? "";
  if (SPECIAL_FILE_CATEGORIES[basename]) return SPECIAL_FILE_CATEGORIES[basename];
  if (basename.endsWith(".env") || basename.startsWith(".env.")) return "config";
  const extension = basename.includes(".") ? basename.split(".").pop() ?? "" : "";
  return FILE_EXTENSIONS[extension] ?? "file";
}

function getMaterialAssetName(fileName: string): string {
  const basename = fileName.replace(/\\/g, "/").split("/").pop()?.toLowerCase() ?? "";
  if (MATERIAL_SPECIAL_FILE_ASSETS[basename]) return MATERIAL_SPECIAL_FILE_ASSETS[basename];
  if (basename.startsWith(".env")) return "settings";

  const extension = basename.includes(".") ? basename.split(".").pop() ?? "" : "";
  const knownAsset = MATERIAL_EXTENSION_ASSETS[extension];
  if (knownAsset && ICON_URL_MAP[knownAsset]) {
    return knownAsset;
  }
  try {
    return getIconForFilePath(fileName);
  } catch {
    return "file";
  }
}

function getFallbackAssetName(fileName: string): string {
  const category = getCategory(fileName);
  return FALLBACK_ASSETS_BY_CATEGORY[category] ?? "file";
}

function getLucideFileIcon(fileName: string, themeId: IconThemeId, size: number): IconElement {
  const category = getCategory(fileName);
  const Icon =
    themeId === "minimal"
      ? File
      : category === "code"
        ? FileCode2
        : category === "json"
          ? FileJson
          : category === "text"
            ? FileText
            : category === "image"
              ? FileImage
              : category === "archive"
                ? FileArchive
                : category === "video"
                  ? FileVideo
                  : category === "audio"
                    ? FileAudio
                    : category === "database"
                      ? Database
                      : category === "config"
                        ? Settings
                        : category === "package"
                          ? Package
                          : File;
  const color =
    themeId === "minimal"
      ? "text-secondary/70"
      : themeId === "seti"
        ? SETI_COLORS[category] ?? SETI_COLORS.file
        : "text-primary/80";

  return <Icon size={size} className={`flex-shrink-0 ${color}`} />;
}

/**
 * Resolves a file icon from the active icon theme. The material asset
 * collection includes extension, special-file, and fallback SVGs.
 */
export function getFileIconDefinition(
  fileName: string,
  themeId: IconThemeId = "vscode-icons",
  size = ICON_SIZE,
): IconElement {
  const cacheKey = `${themeId}\0${size}\0${fileName}`;
  const cached = FILE_ICON_CACHE.get(cacheKey);
  if (cached) return cached;

  let icon: IconElement;
  if (themeId === "none") {
    icon = <span className="inline-block flex-shrink-0" style={{ width: size, height: size }} aria-hidden="true" />;
  } else if (themeId === "vscode-icons") {
    let assetName = "file";
    try {
      const basename = fileName.replace(/\\/g, "/").split("/").pop()?.toLowerCase() ?? "";
      assetName =
        basename === "readme.md" || basename === "readme"
          ? "markdown"
          : basename === "package-lock.json"
            ? "json"
            : getIconForFilePath(fileName);
    } catch {
      // Unknown file names use the bundled generic file icon.
    }
    const url =
      ICON_URL_MAP[assetName] ??
      ICON_URL_MAP[getFallbackAssetName(fileName)] ??
      ICON_URL_MAP.file;
    icon = iconImage(url, fileName, size);
  } else if (themeId === "material-icons") {
    const assetName = getMaterialAssetName(fileName);
    const url =
      ICON_URL_MAP[assetName] ??
      ICON_URL_MAP[getFallbackAssetName(fileName)] ??
      ICON_URL_MAP.file;
    icon = iconImage(url, fileName, size);
  } else {
    icon = getLucideFileIcon(fileName, themeId, size);
  }

  FILE_ICON_CACHE.set(cacheKey, icon);
  return icon;
}

export function getFileIcon(
  fileName: string,
  themeId?: IconThemeId,
  size = ICON_SIZE,
): IconElement {
  return getFileIconDefinition(fileName, themeId, size);
}

export function getFolderIcon(
  folderName: string,
  isOpen: boolean,
  themeId: IconThemeId = "vscode-icons",
  size = ICON_SIZE,
): IconElement {
  const cacheKey = `${themeId}\0${size}\0${folderName}\0${isOpen}`;
  const cached = FOLDER_ICON_CACHE.get(cacheKey);
  if (cached) return cached;

  let icon: IconElement;
  if (themeId === "none") {
    icon = <span className="inline-block flex-shrink-0" style={{ width: size, height: size }} aria-hidden="true" />;
  } else if (themeId === "material-icons") {
    const normalizedName = folderName
      .toLowerCase()
      .replace(/^\.+/, "")
      .replace(/[^a-z0-9]+/g, "-");
    const themedAsset = `folder-${normalizedName}${isOpen ? "-open" : ""}`;
    const fallbackAsset = isOpen ? "folder-open" : "folder";
    icon = iconImage(ICON_URL_MAP[themedAsset] ?? ICON_URL_MAP[fallbackAsset], folderName, size);
  } else {
    const Icon = isOpen ? FolderOpen : Folder;
    const color =
      themeId === "minimal"
        ? "text-secondary/70"
        : themeId === "seti"
          ? "text-amber-400"
          : "text-yellow-400";
    icon = <Icon size={size} className={`flex-shrink-0 ${color}`} />;
  }

  FOLDER_ICON_CACHE.set(cacheKey, icon);
  return icon;
}

export default { getFileIcon, getFileIconDefinition, getFolderIcon };
