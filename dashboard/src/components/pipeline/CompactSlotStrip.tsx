import clsx from 'clsx';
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
  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 divide-x divide-zinc-200 border-b border-zinc-200 bg-white shrink-0">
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
              'px-3.5 py-2 transition-colors relative',
              isMutated
                ? 'bg-blue-50/45 hover:bg-blue-50/75'
                : isBottleneck
                ? 'bg-red-50/35 hover:bg-red-50/60'
                : 'bg-white hover:bg-zinc-50/80'
            )}
          >
            {/* Top accent hairline for mutated / bottleneck slots */}
            {isMutated && (
              <span className="absolute inset-x-0 top-0 h-[2px] bg-blue-600" />
            )}
            {!isMutated && isBottleneck && (
              <span className="absolute inset-x-0 top-0 h-[2px] bg-red-500" />
            )}

            {/* Row 1: Slot label + Status/Diff badge */}
            <div className="flex items-center justify-between gap-1.5 text-[11px] text-zinc-500 mb-0.5 font-sans">
              <span className="truncate">
                <span className="font-mono text-zinc-400 mr-1">{slotMeta.id}</span>
                <span>• {slotMeta.label}</span>
              </span>

              <div className="flex items-center gap-1 shrink-0">
                {isBottleneck && (
                  <span className="px-1.5 py-0.2 rounded text-[10px] font-medium bg-red-50 text-red-700 border border-red-200/80">
                    Điểm nghẽn
                  </span>
                )}

                {isMutated ? (
                  <span
                    className="px-1.5 py-0.2 rounded text-[10px] font-mono font-medium bg-blue-50 text-blue-700 border border-blue-200/90"
                    title={hasDiff ? `Điều chỉnh từ ${prevTacticId} sang ${tacticId}` : `Điều chỉnh sang ${tacticId}`}
                  >
                    {hasDiff ? `${prevTacticId} → ${tacticId}` : `Điều chỉnh · ${tacticId}`}
                  </span>
                ) : (
                  <span className="text-[10.5px] text-zinc-400 font-mono">
                    {tacticId}
                  </span>
                )}
              </div>
            </div>

            {/* Row 2: Active tactic name */}
            <div className="text-[12.5px] font-semibold text-zinc-900 truncate font-sans" title={`${tacticId}: ${tacticName}`}>
              {tacticName}
            </div>
          </div>
        );
      })}
    </div>
  );
}
