/**
 * fileIcons.tsx
 * ------------------------------------------------------------------
 * VS Code / Cursor style file icon system.
 *
 * - getFileIcon(fileName): returns a real Material Icon Theme SVG image
 *   for a file name (300+ file types via vscode-material-icons).
 * - getFolderIcon(folderName, isOpen): returns a simple lucide-react
 *   Folder / FolderOpen icon — folders are NOT themed with SVG images,
 *   only files are.
 * ------------------------------------------------------------------
 */
import React from 'react';
import { getIconForFilePath } from 'vscode-material-icons';
import { Folder, FolderOpen } from 'lucide-react';

export type IconElement = React.ReactElement;

/* ------------------------------------------------------------------ */
/* Load every icon SVG as a bundled URL at build time.                  */
/* Key: icon name (e.g. "javascript") -> asset URL                     */
/* ------------------------------------------------------------------ */
const iconUrlModules = import.meta.glob<string>('../assets/material-icons/*.svg', {
  eager: true,
  query: '?url',
  import: 'default',
});

const ICON_URL_MAP: Record<string, string> = {};
for (const path in iconUrlModules) {
  const match = path.match(/([^/]+)\.svg$/);
  if (match) {
    ICON_URL_MAP[match[1]] = iconUrlModules[path];
  }
}

const FALLBACK_FILE_ICON = ICON_URL_MAP['file'];
const ICON_SIZE = 16;

function iconImg(url: string | undefined, alt: string): IconElement {
  return (
    <img
      src={url}
      alt={alt}
      width={ICON_SIZE}
      height={ICON_SIZE}
      className="flex-shrink-0 select-none"
      draggable={false}
    />
  );
}

/* ------------------------------------------------------------------ */
/* Memoization cache (files only)                                       */
/* ------------------------------------------------------------------ */
const fileIconCache = new Map<string, IconElement>();

/**
 * getFileIcon
 * Resolves the correct Material Icon Theme SVG for a given file name.
 */
export function getFileIcon(fileName: string): IconElement {
  const cached = fileIconCache.get(fileName);
  if (cached) return cached;

  let result: IconElement;
  try {
    const iconName = getIconForFilePath(fileName);
    const url = ICON_URL_MAP[iconName] ?? FALLBACK_FILE_ICON;
    result = iconImg(url, fileName);
  } catch {
    result = iconImg(FALLBACK_FILE_ICON, fileName);
  }

  fileIconCache.set(fileName, result);
  return result;
}

/**
 * getFolderIcon
 * Folders always use the plain lucide Folder / FolderOpen icon —
 * no SVG image icons for folders, only files get those.
 */
export function getFolderIcon(_folderName: string, isOpen: boolean): IconElement {
  return isOpen ? (
    <FolderOpen size={ICON_SIZE} className="text-yellow-400 flex-shrink-0" />
  ) : (
    <Folder size={ICON_SIZE} className="text-yellow-400 flex-shrink-0" />
  );
}

export default { getFileIcon, getFolderIcon };
