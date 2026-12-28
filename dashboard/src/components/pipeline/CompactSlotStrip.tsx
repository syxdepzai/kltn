import clsx from 'clsx';
import { useReportModeStore } from '../../store/reportModeStore';
import type { SlotConfiguration } from '../../types/workflow';

interface CompactSlotStripProps {
  slotConfig?: SlotConfiguration;
  previousSlotConfig?: SlotConfiguration;
  mutatedSlot?: string;
  bottleneckSlot?: string;
}

const DEFAULT_SLOTS = [
  { key: 'slot_1', id: 'SLOT 1', label: 'CHỮ KÝ TĨNH', fallbackName: 'Resource Obfuscation (RCDATA)', fallbackId: 'SLOT_1_01' },
  { key: 'slot_2', id: 'SLOT 2', label: 'AMSI & ETW', fallbackName: 'Combined ETW + AMSI Patch', fallbackId: 'SLOT_2_01' },
  { key: 'slot_3', id: 'SLOT 3', label: 'SYSCALL & HOOK', fallbackName: 'Indirect Syscall Bypass', fallbackId: 'SLOT_3_01' },
  { key: 'slot_4', id: 'SLOT 4', label: 'TIÊM TIẾN TRÌNH', fallbackName: 'Module Stomping (RuntimeBroker.exe)', fallbackId: 'SLOT_4_03' },
];

export function CompactSlotStrip({
  slotConfig,
  previousSlotConfig,
  mutatedSlot,
  bottleneckSlot,
}: CompactSlotStripProps) {
  const { isA4Mode, a4Width, a4DashboardLayout } = useReportModeStore();
  const useTwoByTwo = isA4Mode && (a4Width !== 'wide' || a4DashboardLayout === 'stacked');

  return (
    <div
      className={clsx(
        'grid border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] shrink-0',
        useTwoByTwo
          ? 'grid-cols-2 [&>*:nth-child(odd)]:border-r [&>*:nth-child(n+3)]:border-t [&>*]:border-zinc-200 dark:[&>*]:border-zinc-800'
          : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 sm:divide-x divide-zinc-200 dark:divide-zinc-800'
      )}
    >
      {DEFAULT_SLOTS.map((slotMeta) => {
        const item = slotConfig?.[slotMeta.key];
        const prevItem = previousSlotConfig?.[slotMeta.key];

        const isMutated =
          mutatedSlot === slotMeta.key ||
          item?.status === 'MUTATED' ||
          Boolean(mutatedSlot && mutatedSlot.toLowerCase().includes(slotMeta.key));

        const isBottleneck =
          bottleneckSlot === slotMeta.key ||
          Boolean(bottleneckSlot && bottleneckSlot.toLowerCase().includes(slotMeta.key));

        const tacticName = item?.name || slotMeta.fallbackName;
        const tacticId = item?.tactic_id || slotMeta.fallbackId;
        const prevTacticId = prevItem?.tactic_id;
        const hasDiff = Boolean(isMutated && prevTacticId && prevTacticId !== tacticId);

        return (
          <div
            key={slotMeta.key}
            className={clsx(
              'transition-colors relative',
              isA4Mode ? 'px-3 py-1.5' : 'px-3.5 py-2',
              isMutated
                ? 'bg-blue-50/55 dark:bg-blue-950/35 hover:bg-blue-50/80 dark:hover:bg-blue-950/50'
                : isBottleneck
                ? 'bg-red-50/45 dark:bg-red-950/30 hover:bg-red-50/70 dark:hover:bg-red-950/45'
                : 'bg-white dark:bg-[#111114] hover:bg-zinc-50/80 dark:hover:bg-zinc-900/70'
            )}
          >
            {isMutated && (
              <span className="absolute inset-x-0 top-0 h-[2px] bg-blue-600 dark:bg-blue-400" aria-hidden="true" />
            )}
            {!isMutated && isBottleneck && (
              <span className="absolute inset-x-0 top-0 h-[2px] bg-red-600 dark:bg-red-400" aria-hidden="true" />
            )}

            <div className="flex flex-wrap items-center justify-between gap-1.5 text-xs text-zinc-600 dark:text-zinc-400 mb-0.5 font-sans">
              <span className={isA4Mode ? '' : 'truncate'}>
                <span className="font-mono font-medium text-zinc-700 dark:text-zinc-300 mr-1">{slotMeta.id}</span>
                <span>• {slotMeta.label}</span>
              </span>

              <div className="flex items-center gap-1 shrink-0">
                {isBottleneck && (
                  <span className="px-1.5 py-0.5 rounded text-xs font-medium bg-red-50 dark:bg-red-950/70 text-red-700 dark:text-red-300 border border-red-200/80 dark:border-red-800">
                    Điểm nghẽn
                  </span>
                )}

                {isMutated ? (
                  <span
                    className="px-1.5 py-0.5 rounded text-xs font-mono font-medium bg-blue-50 dark:bg-blue-950/70 text-blue-700 dark:text-blue-300 border border-blue-200/90 dark:border-blue-800"
                    title={hasDiff ? `Điều chỉnh từ ${prevTacticId} sang ${tacticId}` : `Điều chỉnh sang ${tacticId}`}
                  >
                    {hasDiff ? `${prevTacticId} → ${tacticId}` : `Điều chỉnh · ${tacticId}`}
                  </span>
                ) : (
                  <span className="text-xs text-zinc-600 dark:text-zinc-400 font-mono">
                    {tacticId}
                  </span>
                )}
              </div>
            </div>

            <div
              className={clsx(
                'text-[0.875rem] font-semibold text-zinc-950 dark:text-zinc-50 font-sans',
                isA4Mode ? 'whitespace-normal leading-snug' : 'truncate'
              )}
              title={`${tacticId}: ${tacticName}`}
            >
              {tacticName}
            </div>
          </div>
        );
      })}
    </div>
  );
}
