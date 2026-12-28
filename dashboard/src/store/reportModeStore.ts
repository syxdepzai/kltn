import { create } from 'zustand';

export type A4FrameWidth = 'compact' | 'standard' | 'wide';
export type A4FontScale = 110 | 120 | 135;
export type A4DashboardLayout = 'stacked' | 'split';
export type A4EventLimit = 5 | 8 | 'all';
export type A4ScoreSection = 'chart' | 'matrix' | 'all';

export const A4_WIDTH_PX: Record<A4FrameWidth, number> = {
  compact: 860,
  standard: 940,
  wide: 1060,
};

export const A4_ROOT_FONT_PX: Record<A4FontScale, number> = {
  110: 17.6,
  120: 19.2,
  135: 21.5,
};

const PREFS_KEY = 'aiwatf_a4_capture_prefs_v4';

interface StoredPrefs {
  a4Width?: A4FrameWidth;
  a4FontScale?: A4FontScale;
  a4DashboardLayout?: A4DashboardLayout;
  a4EventLimit?: A4EventLimit;
  a4CleanCapture?: boolean;
  a4ScoreSection?: A4ScoreSection;
  a4FitScreen?: boolean;
  a4FigurePrefix?: string;
}

function loadPrefs(): StoredPrefs {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(PREFS_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as StoredPrefs;
  } catch {
    return {};
  }
}

function savePrefs(prefs: StoredPrefs): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    /* ignore storage errors */
  }
}

interface ReportModeState {
  isA4Mode: boolean;
  a4Width: A4FrameWidth;
  a4FontScale: A4FontScale;
  a4DashboardLayout: A4DashboardLayout;
  a4EventLimit: A4EventLimit;
  a4CleanCapture: boolean;
  a4ScoreSection: A4ScoreSection;
  a4FitScreen: boolean;
  a4FigurePrefix: string;
  setA4Mode: (enabled: boolean) => void;
  toggleA4Mode: () => void;
  setA4Width: (width: A4FrameWidth) => void;
  setA4FontScale: (scale: A4FontScale) => void;
  setA4DashboardLayout: (layout: A4DashboardLayout) => void;
  setA4EventLimit: (limit: A4EventLimit) => void;
  setA4CleanCapture: (clean: boolean) => void;
  setA4ScoreSection: (section: A4ScoreSection) => void;
  setA4FitScreen: (fit: boolean) => void;
  setA4FigurePrefix: (prefix: string) => void;
}

export function isA4Url(loc: Pick<Location, 'pathname' | 'search'>): boolean {
  return /^\/a4\/?$/i.test(loc.pathname) || new URLSearchParams(loc.search).get('a4') === 'true';
}

const initialPrefs = loadPrefs();
const initialA4FromUrl = typeof window !== 'undefined' && isA4Url(window.location);

export const useReportModeStore = create<ReportModeState>((set, get) => {
  const persist = () => {
    const s = get();
    savePrefs({
      a4Width: s.a4Width,
      a4FontScale: s.a4FontScale,
      a4DashboardLayout: s.a4DashboardLayout,
      a4EventLimit: s.a4EventLimit,
      a4CleanCapture: s.a4CleanCapture,
      a4ScoreSection: s.a4ScoreSection,
      a4FitScreen: s.a4FitScreen,
      a4FigurePrefix: s.a4FigurePrefix,
    });
  };

  return {
    isA4Mode: initialA4FromUrl,
    a4Width: initialPrefs.a4Width ?? 'standard',
    a4FontScale: initialPrefs.a4FontScale ?? 120,
    a4DashboardLayout: initialPrefs.a4DashboardLayout ?? 'stacked',
    a4EventLimit: initialPrefs.a4EventLimit ?? 5,
    a4CleanCapture: initialPrefs.a4CleanCapture ?? true,
    a4ScoreSection: initialPrefs.a4ScoreSection ?? 'chart',
    a4FitScreen: initialPrefs.a4FitScreen ?? true,
    a4FigurePrefix: initialPrefs.a4FigurePrefix ?? 'kb4',

    setA4Mode: (enabled) => set({ isA4Mode: enabled }),
    toggleA4Mode: () => set((s) => ({ isA4Mode: !s.isA4Mode })),

    setA4Width: (a4Width) => {
      set({ a4Width });
      persist();
    },
    setA4FontScale: (a4FontScale) => {
      set({ a4FontScale });
      persist();
    },
    setA4DashboardLayout: (a4DashboardLayout) => {
      set({ a4DashboardLayout });
      persist();
    },
    setA4EventLimit: (a4EventLimit) => {
      set({ a4EventLimit });
      persist();
    },
    setA4CleanCapture: (a4CleanCapture) => {
      set({ a4CleanCapture });
      persist();
    },
    setA4ScoreSection: (a4ScoreSection) => {
      set({ a4ScoreSection });
      persist();
    },
    setA4FitScreen: (a4FitScreen) => {
      set({ a4FitScreen });
      persist();
    },
    setA4FigurePrefix: (a4FigurePrefix) => {
      set({ a4FigurePrefix });
      persist();
    },
  };
});
