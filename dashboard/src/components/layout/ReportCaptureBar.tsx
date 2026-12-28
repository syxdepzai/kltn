import { useMemo, useState, type RefObject } from 'react';
import {
  Camera,
  Printer,
  X,
  Sun,
  Moon,
  EyeOff,
  Eye,
  Columns2,
  Rows3,
  Maximize2,
  ImageDown,
  Loader2,
} from 'lucide-react';
import clsx from 'clsx';
import {
  useReportModeStore,
  A4_WIDTH_PX,
  type A4FrameWidth,
  type A4FontScale,
  type A4EventLimit,
  type A4ScoreSection,
} from '../../store/reportModeStore';
import { useThemeStore } from '../../store/themeStore';
import {
  captureElementToPngDataUrl,
  ensureFiguresDirHandle,
  persistFigurePng,
  probeFiguresSaveApi,
  resolveCaptureTargets,
  waitForCapturePaint,
  waitForScoreSectionReady,
  type SaveFigureResult,
} from '../../utils/figureCapture';
import type { DashboardView } from './Sidebar';

interface ReportCaptureBarProps {
  activeView: DashboardView;
  onSelectView: (view: DashboardView) => void;
  completedIterations: number[];
  activeIteration: number;
  selectedIteration: number | null;
  onSelectIteration: (iter: number | null) => void;
  algorithm?: string;
  captureTargetRef: RefObject<HTMLDivElement | null>;
  onNotify?: (title: string, message: string, type?: 'info' | 'success' | 'warning') => void;
}

const QUICK_VIEWS: { id: DashboardView; label: string }[] = [
  { id: 'dashboard', label: 'Bảng ĐK' },
  { id: 'score', label: 'Điểm số' },
  { id: 'skills', label: 'Kỹ thuật' },
  { id: 'history', label: 'Lịch sử' },
  { id: 'artifacts', label: 'Artifacts' },
  { id: 'architecture', label: 'Kiến trúc' },
  { id: 'health', label: 'Hạ tầng' },
];

const SCORE_SECTIONS: { id: A4ScoreSection; label: string }[] = [
  { id: 'all', label: 'Cả trang' },
  { id: 'chart', label: 'Biểu đồ' },
  { id: 'matrix', label: 'Ma trận' },
];

export function ReportCaptureBar({
  activeView,
  onSelectView,
  completedIterations,
  activeIteration,
  selectedIteration,
  onSelectIteration,
  algorithm,
  captureTargetRef,
  onNotify,
}: ReportCaptureBarProps) {
  const {
    a4Width,
    a4FontScale,
    a4DashboardLayout,
    a4EventLimit,
    a4CleanCapture,
    a4ScoreSection,
    a4FitScreen,
    a4FigurePrefix,
    setA4Mode,
    setA4Width,
    setA4FontScale,
    setA4DashboardLayout,
    setA4EventLimit,
    setA4CleanCapture,
    setA4ScoreSection,
    setA4FitScreen,
    setA4FigurePrefix,
  } = useReportModeStore();

  const theme = useThemeStore((s) => s.theme);
  const toggleTheme = useThemeStore((s) => s.toggleTheme);
  const [isCapturing, setIsCapturing] = useState(false);

  const targetSpecs = useMemo(
    () =>
      resolveCaptureTargets({
        prefix: a4FigurePrefix,
        activeView,
        activeIteration,
        algorithm,
      }),
    [a4FigurePrefix, activeView, activeIteration, algorithm]
  );

  const previewFilenames = useMemo(
    () => targetSpecs.map((t) => t.filename).join(' + '),
    [targetSpecs]
  );

  const handleCapturePng = async () => {
    if (isCapturing || !captureTargetRef.current) return;

    setIsCapturing(true);
    const store = useReportModeStore.getState();
    const prevScoreSection = store.a4ScoreSection;

    try {
      const apiProbe = await probeFiguresSaveApi();
      const dirHandle = apiProbe.available ? null : await ensureFiguresDirHandle(false);
      const isDark = theme === 'dark';
      const savedResults: SaveFigureResult[] = [];

      for (const spec of targetSpecs) {
        if (activeView === 'score' && spec.scoreSection) {
          useReportModeStore.getState().setA4ScoreSection(spec.scoreSection);
          await waitForScoreSectionReady(captureTargetRef.current, spec.scoreSection);
        } else {
          await waitForCapturePaint(90);
        }

        const frameEl = captureTargetRef.current;
        if (!frameEl) break;
        const dataUrl = await captureElementToPngDataUrl(frameEl, isDark, 2);
        const saved = await persistFigurePng(spec.filename, dataUrl, dirHandle);
        savedResults.push(saved);
      }

      if (savedResults.length === 0) return;

      const namesText = savedResults.map((r) => r.filename).join(' + ');
      const methodNote =
        savedResults[0].method === 'backend'
          ? 'Đã lưu đè vào thư mục figures/'
          : savedResults[0].method === 'directory-handle'
          ? `Đã lưu đè vào thư mục ${savedResults[0].pathLabel.split('/')[0]}/`
          : 'Đã tải qua trình duyệt (cấp quyền thư mục figures/ hoặc bật API :8000 để ghi đè trực tiếp)';

      onNotify?.(
        savedResults.length > 1 ? `Đã tách & lưu ${savedResults.length} ảnh PNG` : 'Đã lưu ảnh PNG',
        `${namesText} — ${methodNote}`,
        savedResults[0].method === 'download' ? 'warning' : 'success'
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      onNotify?.('Chụp ảnh PNG thất bại', msg, 'warning');
    } finally {
      if (activeView === 'score' && useReportModeStore.getState().a4ScoreSection !== prevScoreSection) {
        useReportModeStore.getState().setA4ScoreSection(prevScoreSection);
      }
      setIsCapturing(false);
    }
  };

  return (
    <div
      className="a4-no-print sticky top-0 z-40 w-full border-b border-zinc-700 bg-zinc-900 text-zinc-100 px-[10px] py-[4px] shadow-md select-none"
      style={{ fontSize: '11.5px', lineHeight: '1.2' }}
    >
      <div className="mx-auto max-w-[1540px] flex flex-wrap items-center justify-between gap-x-[6px] gap-y-[4px]">
        {/* Left: Mode badge + Views + Iterations */}
        <div className="flex flex-wrap items-center gap-[4px]">
          <div className="inline-flex items-center gap-[4px] px-[6px] py-[3px] rounded-[5px] bg-blue-600/20 border border-blue-500/40 text-blue-300 font-semibold text-[11px] whitespace-nowrap">
            <Camera className="w-[11px] h-[11px] shrink-0" aria-hidden="true" />
            <span>Chụp A4</span>
          </div>

          <div
            className="flex items-center gap-[1px] bg-zinc-800 p-[2px] rounded-[5px] border border-zinc-700"
            role="tablist"
            aria-label="Chọn màn hình chụp"
          >
            {QUICK_VIEWS.map((v) => (
              <button
                key={v.id}
                type="button"
                role="tab"
                aria-selected={activeView === v.id}
                onClick={() => onSelectView(v.id)}
                className={clsx(
                  'px-[5px] py-[3px] rounded-[4px] text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap',
                  activeView === v.id
                    ? 'bg-white text-zinc-950 font-semibold'
                    : 'text-zinc-300 hover:text-white hover:bg-zinc-700/70'
                )}
              >
                {v.label}
              </button>
            ))}
          </div>

          {completedIterations.length > 0 && (
            <div
              className="flex items-center gap-[1px] bg-zinc-800 p-[2px] rounded-[5px] border border-zinc-700"
              role="group"
              aria-label="Chọn vòng lặp chụp"
            >
              <button
                type="button"
                onClick={() => onSelectIteration(null)}
                aria-pressed={selectedIteration === null}
                className={clsx(
                  'px-[5px] py-[3px] rounded-[4px] text-[11px] font-mono transition-colors cursor-pointer whitespace-nowrap',
                  selectedIteration === null
                    ? 'bg-emerald-600 text-white font-semibold'
                    : 'text-zinc-300 hover:text-white hover:bg-zinc-700/70'
                )}
              >
                Live
              </button>
              {completedIterations.map((it) => (
                <button
                  key={it}
                  type="button"
                  onClick={() => onSelectIteration(it)}
                  aria-pressed={selectedIteration === it}
                  className={clsx(
                    'px-[5px] py-[3px] rounded-[4px] text-[11px] font-mono transition-colors cursor-pointer whitespace-nowrap',
                    selectedIteration === it
                      ? 'bg-blue-600 text-white font-semibold'
                      : 'text-zinc-300 hover:text-white hover:bg-zinc-700/70'
                  )}
                >
                  #{it}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Right: Controls */}
        <div className="flex flex-wrap items-center gap-[4px]">
          <select
            aria-label="Khổ khung A4"
            value={a4Width}
            onChange={(e) => setA4Width(e.target.value as A4FrameWidth)}
            className="bg-zinc-800 border border-zinc-700 rounded-[5px] px-[5px] py-[3px] text-zinc-100 font-medium text-[11px] focus:outline-none cursor-pointer"
          >
            <option value="compact" className="bg-zinc-900">Gọn {A4_WIDTH_PX.compact}px</option>
            <option value="standard" className="bg-zinc-900">Dọc {A4_WIDTH_PX.standard}px</option>
            <option value="wide" className="bg-zinc-900">Rộng {A4_WIDTH_PX.wide}px</option>
          </select>

          <select
            aria-label="Mức phóng cỡ chữ"
            title="Mức phóng cỡ chữ trong khung A4"
            value={a4FontScale}
            onChange={(e) => setA4FontScale(Number(e.target.value) as A4FontScale)}
            className="bg-zinc-800 border border-zinc-700 rounded-[5px] px-[5px] py-[3px] text-zinc-100 font-mono font-medium text-[11px] focus:outline-none cursor-pointer"
          >
            <option value={110} className="bg-zinc-900">110%</option>
            <option value={120} className="bg-zinc-900">120%</option>
            <option value={135} className="bg-zinc-900">135%</option>
          </select>

          {activeView === 'dashboard' && (
            <>
              <div className="flex items-center gap-[1px] bg-zinc-800 p-[2px] rounded-[5px] border border-zinc-700">
                <button
                  type="button"
                  onClick={() => setA4DashboardLayout('stacked')}
                  aria-pressed={a4DashboardLayout === 'stacked'}
                  title="Khung dọc 1 trang A4: Slot 2x2 và Nhật ký + Bảng sự kiện đủ chiều rộng"
                  className={clsx(
                    'inline-flex items-center gap-[3px] px-[5px] py-[2px] rounded-[4px] text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap',
                    a4DashboardLayout === 'stacked'
                      ? 'bg-blue-600 text-white font-semibold'
                      : 'text-zinc-300 hover:text-white hover:bg-zinc-700/70'
                  )}
                >
                  <Rows3 className="w-[11px] h-[11px]" aria-hidden="true" />
                  <span>Khung dọc</span>
                </button>
                <button
                  type="button"
                  onClick={() => setA4DashboardLayout('split')}
                  aria-pressed={a4DashboardLayout === 'split'}
                  title="Khung ngang 2 cột song song"
                  className={clsx(
                    'inline-flex items-center gap-[3px] px-[5px] py-[2px] rounded-[4px] text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap',
                    a4DashboardLayout === 'split'
                      ? 'bg-blue-600 text-white font-semibold'
                      : 'text-zinc-300 hover:text-white hover:bg-zinc-700/70'
                  )}
                >
                  <Columns2 className="w-[11px] h-[11px]" aria-hidden="true" />
                  <span>2 cột</span>
                </button>
              </div>

              <select
                aria-label="Số dòng bảng sự kiện"
                title="Giới hạn số dòng bảng sự kiện"
                value={String(a4EventLimit)}
                onChange={(e) => {
                  const v = e.target.value;
                  setA4EventLimit(v === 'all' ? 'all' : (Number(v) as A4EventLimit));
                }}
                className="bg-zinc-800 border border-zinc-700 rounded-[5px] px-[5px] py-[3px] text-zinc-100 font-medium text-[11px] focus:outline-none cursor-pointer"
              >
                <option value="5" className="bg-zinc-900">5 dòng</option>
                <option value="8" className="bg-zinc-900">8 dòng</option>
                <option value="all" className="bg-zinc-900">Tất cả</option>
              </select>
            </>
          )}

          {activeView === 'score' && (
            <div className="flex items-center gap-[2px] bg-zinc-800 p-[2px] rounded-[5px] border border-zinc-700">
              {SCORE_SECTIONS.map((sec) => (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => setA4ScoreSection(sec.id)}
                  aria-pressed={a4ScoreSection === sec.id}
                  className={clsx(
                    'px-[6px] py-[2px] rounded-[4px] text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap',
                    a4ScoreSection === sec.id
                      ? 'bg-blue-600 text-white font-semibold'
                      : 'text-zinc-300 hover:text-white hover:bg-zinc-700/70'
                  )}
                >
                  {sec.label}
                </button>
              ))}
            </div>
          )}

          <button
            type="button"
            onClick={() => setA4FitScreen(!a4FitScreen)}
            aria-pressed={a4FitScreen}
            title="Co vừa khung hình vào đúng 1 màn hình để chụp không cần cuộn trang"
            className={clsx(
              'inline-flex items-center gap-[3px] px-[6px] py-[3px] rounded-[5px] border text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap',
              a4FitScreen
                ? 'bg-blue-600/25 border-blue-500/50 text-blue-200'
                : 'bg-zinc-800 border-zinc-700 text-zinc-300 hover:text-white'
            )}
          >
            <Maximize2 className="w-[11px] h-[11px]" aria-hidden="true" />
            <span>Vừa 1 trang</span>
          </button>

          <button
            type="button"
            onClick={() => setA4CleanCapture(!a4CleanCapture)}
            aria-pressed={a4CleanCapture}
            title="Ẩn ô tìm kiếm và nút thao tác thừa để ảnh báo cáo sạch đẹp"
            className={clsx(
              'inline-flex items-center gap-[3px] px-[6px] py-[3px] rounded-[5px] border text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap',
              a4CleanCapture
                ? 'bg-emerald-600/25 border-emerald-500/50 text-emerald-200'
                : 'bg-zinc-800 border-zinc-700 text-zinc-300 hover:text-white'
            )}
          >
            {a4CleanCapture ? (
              <EyeOff className="w-[11px] h-[11px]" aria-hidden="true" />
            ) : (
              <Eye className="w-[11px] h-[11px]" aria-hidden="true" />
            )}
            <span>Ảnh sạch</span>
          </button>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Chuyển sang nền sáng để in A4' : 'Chuyển sang nền tối'}
            className="p-[4px] rounded-[5px] bg-zinc-800 border border-zinc-700 text-zinc-200 hover:bg-zinc-700 transition-colors cursor-pointer"
          >
            {theme === 'dark' ? (
              <Sun className="w-[12px] h-[12px]" aria-hidden="true" />
            ) : (
              <Moon className="w-[12px] h-[12px]" aria-hidden="true" />
            )}
          </button>

          <div
            className="inline-flex items-center rounded-[5px] border border-emerald-500/60 bg-zinc-800 overflow-hidden"
            title={`Tên tệp đích: ${previewFilenames}`}
          >
            <input
              type="text"
              list="a4-figure-prefix-list"
              aria-label="Tiền tố tên ảnh (kb1..kb4 hoặc ui)"
              placeholder="kb?/ui"
              value={a4FigurePrefix}
              onChange={(e) => setA4FigurePrefix(e.target.value)}
              className="w-[50px] px-[5px] py-[3px] bg-transparent text-emerald-200 font-mono font-semibold text-[11px] focus:outline-none border-r border-zinc-700"
            />
            <datalist id="a4-figure-prefix-list">
              <option value="ui" />
              <option value="kb1" />
              <option value="kb2" />
              <option value="kb3" />
              <option value="kb4" />
              <option value="kb5" />
            </datalist>
            <button
              type="button"
              disabled={isCapturing}
              onClick={handleCapturePng}
              title={`Chụp & lưu đè: ${previewFilenames}`}
              className={clsx(
                'inline-flex items-center gap-[3px] px-[7px] py-[3px] text-[11px] font-semibold transition-colors whitespace-nowrap',
                isCapturing
                  ? 'bg-emerald-700/70 text-emerald-100 cursor-wait'
                  : 'bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer'
              )}
            >
              {isCapturing ? (
                <Loader2 className="w-[11px] h-[11px] animate-spin" aria-hidden="true" />
              ) : (
                <ImageDown className="w-[11px] h-[11px]" aria-hidden="true" />
              )}
              <span>{isCapturing ? 'Đang lưu...' : activeView === 'score' ? 'Chụp 2 PNG' : 'Chụp PNG'}</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => window.print()}
            title="Xuất PDF vector 1 trang A4 cho LaTeX"
            className="inline-flex items-center gap-[3px] px-[6px] py-[3px] rounded-[5px] bg-zinc-100 hover:bg-white text-zinc-950 font-semibold text-[11px] transition-colors cursor-pointer whitespace-nowrap"
          >
            <Printer className="w-[11px] h-[11px]" aria-hidden="true" />
            <span>PDF</span>
          </button>

          <button
            type="button"
            onClick={() => setA4Mode(false)}
            className="inline-flex items-center gap-[3px] px-[6px] py-[3px] rounded-[5px] bg-red-600 hover:bg-red-500 text-white font-semibold text-[11px] transition-colors cursor-pointer whitespace-nowrap"
          >
            <X className="w-[11px] h-[11px]" aria-hidden="true" />
            <span>Thoát</span>
          </button>
        </div>
      </div>
    </div>
  );
}
