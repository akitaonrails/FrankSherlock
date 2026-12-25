import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { open } from "@tauri-apps/plugin-dialog";
import { useScanManager } from "../../hooks/useScanManager";
import * as api from "../../api";
import type { ScanJobStatus, SetupStatus } from "../../types";

vi.mock("@tauri-apps/plugin-dialog", () => ({
  open: vi.fn(),
}));

vi.mock("../../api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../api")>();
  return {
    ...actual,
    getSetupStatus: vi.fn(),
    getRuntimeStatus: vi.fn(),
    listActiveScans: vi.fn(),
    listRoots: vi.fn(),
    getScanJob: vi.fn(),
    startScan: vi.fn(),
  };
});

const readySetup: SetupStatus = {
  isReady: true,
  ollamaAvailable: true,
  requiredModels: [],
  missingModels: [],
  instructions: [],
  download: { status: "idle", model: null, progressPct: 0, message: "" },
  pythonAvailable: true,
  pythonVersion: "3.12",
  suryaVenvOk: true,
  recommendedModel: "qwen2.5vl:7b",
  modelTier: "7b",
  modelSelectionReason: "",
  systemPythonFound: true,
  venvProvision: { status: "idle", step: "", progressPct: 0, message: "" },
  ffmpegAvailable: true,
};

const mockJob: ScanJobStatus = {
  id: 42,
  rootId: 1,
  rootPath: "/Users/me/Pictures/Photos Library.photoslibrary/originals",
  status: "running",
  scanMarker: 1,
  totalFiles: 0,
  processedFiles: 0,
  progressPct: 0,
  added: 0,
  modified: 0,
  moved: 0,
  unchanged: 0,
  deleted: 0,
  startedAt: 1,
  updatedAt: 1,
  phase: "discovering",
  discoveredFiles: 0,
};

function makeCallbacks() {
  return {
    setSetup: vi.fn(),
    setRuntime: vi.fn(),
    setDbStats: vi.fn(),
    setRoots: vi.fn(),
    setReadOnly: vi.fn(),
    setShowResumeModal: vi.fn(),
    setNotice: vi.fn(),
    setError: vi.fn(),
    runSearch: vi.fn().mockResolvedValue(undefined),
    itemsLength: vi.fn().mockReturnValue(0),
  };
}

describe("useScanManager - AddFolderModal flow", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(api.getSetupStatus).mockResolvedValue(readySetup);
    vi.mocked(api.getRuntimeStatus).mockResolvedValue({
      os: "macos",
      currentModel: "qwen2.5vl:7b",
      loadedModels: [],
      vramUsedMib: null,
      vramTotalMib: null,
      gpuVendor: "apple",
      unifiedMemory: true,
      systemRamMib: 16384,
      ollamaAvailable: true,
    });
    vi.mocked(api.listActiveScans).mockResolvedValue([]);
    vi.mocked(api.listRoots).mockResolvedValue([]);
    vi.mocked(api.getScanJob).mockResolvedValue(mockJob);
    vi.mocked(api.startScan).mockResolvedValue(mockJob);
  });

  it("opens and closes AddFolderModal when setup is ready and writable", () => {
    const cb = makeCallbacks();
    const { result } = renderHook(() => useScanManager(cb));

    expect(result.current.showAddFolder).toBe(false);

    act(() => {
      result.current.onOpenAddFolder(readySetup, false);
    });
    expect(result.current.showAddFolder).toBe(true);

    act(() => {
      result.current.closeAddFolder();
    });
    expect(result.current.showAddFolder).toBe(false);
  });

  it("refuses to open AddFolderModal in readOnly mode or incomplete setup", () => {
    const cb = makeCallbacks();
    const { result } = renderHook(() => useScanManager(cb));

    act(() => {
      result.current.onOpenAddFolder(readySetup, true);
    });
    expect(result.current.showAddFolder).toBe(false);

    act(() => {
      result.current.onOpenAddFolder({ ...readySetup, isReady: false }, false);
    });
    expect(result.current.showAddFolder).toBe(false);
    expect(cb.setError).toHaveBeenCalledWith(
      "Setup is incomplete. Finish Ollama setup before starting scans.",
    );
  });

  it("onBrowseFolder returns picked directory or null", async () => {
    const cb = makeCallbacks();
    const { result } = renderHook(() => useScanManager(cb));

    vi.mocked(open).mockResolvedValueOnce("/Users/me/Pictures");
    let picked: string | null = null;
    await act(async () => {
      picked = await result.current.onBrowseFolder();
    });
    expect(picked).toBe("/Users/me/Pictures");

    vi.mocked(open).mockResolvedValueOnce(null);
    await act(async () => {
      picked = await result.current.onBrowseFolder();
    });
    expect(picked).toBeNull();
  });

  it("onScanPath starts scan, tracks job, closes modal, and returns null on success", async () => {
    const cb = makeCallbacks();
    const { result } = renderHook(() => useScanManager(cb));

    act(() => {
      result.current.onOpenAddFolder(readySetup, false);
    });
    expect(result.current.showAddFolder).toBe(true);

    let err: string | null = "unset";
    await act(async () => {
      err = await result.current.onScanPath(
        "  ~/Pictures/Photos Library.photoslibrary/originals  ",
        readySetup,
        false,
      );
    });

    expect(err).toBeNull();
    expect(api.startScan).toHaveBeenCalledWith(
      "~/Pictures/Photos Library.photoslibrary/originals",
    );
    expect(result.current.showAddFolder).toBe(false);
    expect(result.current.trackedJobIds).toContain(42);
    expect(cb.setNotice).toHaveBeenCalledWith("Scan started for originals");
  });

  it("onScanPath keeps modal open and returns error message when startScan fails", async () => {
    const cb = makeCallbacks();
    vi.mocked(api.startScan).mockRejectedValueOnce(
      new Error("invalid path: cannot resolve path '~/nope': No such file or directory"),
    );
    const { result } = renderHook(() => useScanManager(cb));

    act(() => {
      result.current.onOpenAddFolder(readySetup, false);
    });

    let err: string | null = null;
    await act(async () => {
      err = await result.current.onScanPath("~/nope", readySetup, false);
    });

    expect(err).toContain("cannot resolve path");
    expect(result.current.showAddFolder).toBe(true);
  });
});
