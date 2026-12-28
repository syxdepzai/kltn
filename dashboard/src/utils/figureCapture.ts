import { domToPng } from 'modern-screenshot';
import type { DashboardView } from '../components/layout/Sidebar';
import type { A4ScoreSection } from '../store/reportModeStore';
import { buildApiUrl } from '../store/campaignStore';

export interface CaptureTargetSpec {
  filename: string;
  scoreSection?: A4ScoreSection;
}

export interface CapturePlanInput {
  prefix: string;
  activeView: DashboardView;
  activeIteration: number;
  algorithm?: string;
}

export interface SaveFigureResult {
  filename: string;
  method: 'backend' | 'directory-handle' | 'download';
  pathLabel: string;
}

interface DirectoryHandleLike {
  name: string;
  queryPermission?: (desc?: { mode?: 'read' | 'readwrite' }) => Promise<PermissionState>;
  requestPermission?: (desc?: { mode?: 'read' | 'readwrite' }) => Promise<PermissionState>;
  getFileHandle: (
    name: string,
    options?: { create?: boolean }
  ) => Promise<{
    createWritable: () => Promise<{
      write: (data: Blob) => Promise<void>;
      close: () => Promise<void>;
    }>;
  }>;
}

interface WindowWithDirectoryPicker extends Window {
  showDirectoryPicker?: (options?: {
    id?: string;
    mode?: 'read' | 'readwrite';
    startIn?: 'desktop' | 'documents' | 'downloads' | 'music' | 'pictures' | 'videos';
  }) => Promise<DirectoryHandleLike>;
}

const VIEW_FILENAMES: Partial<Record<DashboardView, string>> = {
  skills: 'skills_catalog',
  artifacts: 'artifacts',
  architecture: 'architecture',
  health: 'health',
  history: 'history',
};

const IDB_NAME = 'aiwatf_figures_store';
const IDB_STORE = 'handles';
const IDB_KEY = 'figures_dir_handle';

function sanitizePrefix(raw: string): string {
  const cleaned = raw
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .replace(/^[_-]+|[_-]+$/g, '');
  return cleaned || 'ui';
}

/**
 * Resolve exact target filename(s) inside `figures/` matching the thesis LaTeX naming convention.
 * Clicking capture on `score` automatically splits into Chart (`*_score_progression.png`)
 * and 4-Slot Matrix (`*_genome_matrix.png`).
 */
export function resolveCaptureTargets(input: CapturePlanInput): CaptureTargetSpec[] {
  const clean = sanitizePrefix(input.prefix);
  const lower = clean.toLowerCase();
  const isUcbVariant = lower.endsWith('_ucb');
  const basePrefix = isUcbVariant ? clean.slice(0, -4) || 'kb4' : clean;

  if (input.activeView === 'score') {
    return [
      { filename: `${basePrefix}_score_progression.png`, scoreSection: 'chart' },
      { filename: `${basePrefix}_genome_matrix.png`, scoreSection: 'matrix' },
    ];
  }

  if (input.activeView === 'dashboard') {
    if (lower === 'ui') {
      return [{ filename: `${basePrefix}_dashboard.png` }];
    }
    const iter = Math.max(1, Math.round(input.activeIteration || 1));
    if (lower === 'kb1' && iter === 1) {
      return [{ filename: `${basePrefix}_dashboard.png` }];
    }
    const useUcbName = lower === 'kb4' || isUcbVariant || input.algorithm === 'ucb_only';
    if (useUcbName) {
      const dashPrefix = isUcbVariant ? clean : `${basePrefix}_ucb`;
      return [{ filename: `${dashPrefix}_iter${iter}.png` }];
    }
    return [{ filename: `${basePrefix}_dashboard_iter${iter}.png` }];
  }

  const viewSuffix = VIEW_FILENAMES[input.activeView] || input.activeView;
  return [{ filename: `${basePrefix}_${viewSuffix}.png` }];
}

export function waitForCapturePaint(delayMs = 140): Promise<void> {
  return new Promise((resolve) => {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        window.setTimeout(resolve, delayMs);
      });
    });
  });
}

export async function waitForScoreSectionReady(
  container: HTMLElement | null,
  section: A4ScoreSection,
  maxWaitMs = 700
): Promise<void> {
  const start = performance.now();
  await waitForCapturePaint(120);
  if (!container) return;

  while (performance.now() - start < maxWaitMs) {
    if (section === 'chart') {
      const svg = container.querySelector('.recharts-surface');
      const rect = svg?.getBoundingClientRect();
      if (rect && rect.width > 50 && rect.height > 50) {
        await waitForCapturePaint(60);
        return;
      }
    } else if (section === 'matrix') {
      const table = container.querySelector('table');
      if (table && table.getBoundingClientRect().height > 40) {
        await waitForCapturePaint(40);
        return;
      }
    } else {
      return;
    }
    await new Promise((r) => window.setTimeout(r, 40));
  }
}

export async function captureElementToPngDataUrl(
  element: HTMLElement,
  isDark: boolean,
  scale = 2
): Promise<string> {
  const width = element.offsetWidth || 940;
  const height = element.scrollHeight || element.offsetHeight || 720;

  return domToPng(element, {
    scale,
    width,
    height,
    backgroundColor: isDark ? '#09090B' : '#FFFFFF',
    style: {
      transform: 'none',
      transformOrigin: 'top left',
      margin: '0',
    },
  });
}

export async function probeFiguresSaveApi(): Promise<{ available: boolean; figuresDir?: string }> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 900);
  try {
    const res = await fetch(buildApiUrl('api/figures/status'), { signal: controller.signal });
    if (!res.ok) return { available: false };
    const data = (await res.json()) as { figures_dir?: string };
    return { available: true, figuresDir: data.figures_dir };
  } catch {
    return { available: false };
  } finally {
    window.clearTimeout(timer);
  }
}

async function openHandlesDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return null;
  return new Promise((resolve) => {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => resolve(null);
  });
}

async function getStoredDirHandle(): Promise<DirectoryHandleLike | null> {
  const db = await openHandlesDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const req = store.get(IDB_KEY);
      req.onsuccess = () => resolve((req.result as DirectoryHandleLike | undefined) || null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function storeDirHandle(handle: DirectoryHandleLike): Promise<void> {
  const db = await openHandlesDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(handle, IDB_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function clearStoredFiguresDirHandle(): Promise<void> {
  const db = await openHandlesDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).delete(IDB_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function ensureFiguresDirHandle(forcePick = false): Promise<DirectoryHandleLike | null> {
  const win = window as WindowWithDirectoryPicker;
  if (!forcePick) {
    const cached = await getStoredDirHandle();
    if (cached) {
      try {
        const perm = cached.queryPermission ? await cached.queryPermission({ mode: 'readwrite' }) : 'granted';
        if (perm === 'granted') return cached;
        if (cached.requestPermission) {
          const requested = await cached.requestPermission({ mode: 'readwrite' });
          if (requested === 'granted') return cached;
        }
      } catch {
        // Ignore stale handle and prompt anew below
      }
    }
  }

  if (typeof win.showDirectoryPicker !== 'function') {
    return null;
  }

  try {
    const picked = await win.showDirectoryPicker({
      id: 'aiwatf-figures',
      mode: 'readwrite',
      startIn: 'downloads',
    });
    await storeDirHandle(picked);
    return picked;
  } catch {
    return null;
  }
}

async function dataUrlToPngBlob(dataUrl: string): Promise<Blob> {
  const res = await fetch(dataUrl);
  return res.blob();
}

export function triggerBrowserDownload(filename: string, dataUrl: string): void {
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
}

export async function persistFigurePng(
  filename: string,
  dataUrl: string,
  dirHandle: DirectoryHandleLike | null
): Promise<SaveFigureResult> {
  // 1. Prefer FastAPI backend direct write to D:\Downloads\figures
  try {
    const res = await fetch(buildApiUrl('api/figures/save'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ filename, data_url: dataUrl }),
    });
    if (res.ok) {
      const body = (await res.json()) as { path?: string };
      return {
        filename,
        method: 'backend',
        pathLabel: body.path || `figures/${filename}`,
      };
    }
  } catch {
    // Fallback to DirectoryHandle or browser download when backend is offline
  }

  // 2. Fallback: overwrite directly inside user-granted figures/ folder
  if (dirHandle) {
    const fileHandle = await dirHandle.getFileHandle(filename, { create: true });
    const writable = await fileHandle.createWritable();
    const blob = await dataUrlToPngBlob(dataUrl);
    await writable.write(blob);
    await writable.close();
    return {
      filename,
      method: 'directory-handle',
      pathLabel: `${dirHandle.name}/${filename}`,
    };
  }

  // 3. Last resort: regular browser download
  triggerBrowserDownload(filename, dataUrl);
  return {
    filename,
    method: 'download',
    pathLabel: filename,
  };
}
