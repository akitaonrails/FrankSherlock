import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useDuplicatesManager } from "../../hooks/useDuplicatesManager";
import { findDuplicates } from "../../api";
import { mockDuplicatesResponse, mockDuplicateGroup, mockDuplicateFileKeeper, mockDuplicateFileCopy } from "../fixtures";

vi.mock("../../api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../api")>();
  return {
    ...actual,
    findDuplicates: vi.fn(),
  };
});

describe("useDuplicatesManager", () => {
  const callbacks = {
    onNotice: vi.fn(),
    onError: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(findDuplicates).mockResolvedValue(mockDuplicatesResponse);
  });

  it("starts with default state", () => {
    const { result } = renderHook(() => useDuplicatesManager(callbacks));
    expect(result.current.duplicatesMode).toBe(false);
    expect(result.current.duplicatesData).toBeNull();
    expect(result.current.duplicatesLoading).toBe(false);
    expect(result.current.duplicatesSelected.size).toBe(0);
    expect(result.current.nearEnabled).toBe(false);
    expect(result.current.nearThreshold).toBe(0.85);
    expect(result.current.dupPreviewItems).toEqual([]);
  });

  it("onFindDuplicates enters mode and loads data", async () => {
    const { result } = renderHook(() => useDuplicatesManager(callbacks));
    await act(async () => {
      await result.current.onFindDuplicates();
    });
    expect(result.current.duplicatesMode).toBe(true);
    expect(result.current.duplicatesData).toEqual(mockDuplicatesResponse);
    expect(result.current.duplicatesLoading).toBe(false);
  });

  it("onFindDuplicates shows error and exits mode on failure", async () => {
    vi.mocked(findDuplicates).mockRejectedValue(new Error("fail"));
    const { result } = renderHook(() => useDuplicatesManager(callbacks));
    await act(async () => {
      await result.current.onFindDuplicates();
    });
    expect(result.current.duplicatesMode).toBe(false);
    expect(callbacks.onError).toHaveBeenCalledWith("fail");
  });

  it("onToggleFile toggles selection", async () => {
    const { result } = renderHook(() => useDuplicatesManager(callbacks));
    act(() => result.current.onToggleFile(11));
    expect(result.current.duplicatesSelected.has(11)).toBe(true);
    act(() => result.current.onToggleFile(11));
    expect(result.current.duplicatesSelected.has(11)).toBe(false);
  });

  it("onSelectAllDuplicates selects non-keepers", async () => {
    const { result } = renderHook(() => useDuplicatesManager(callbacks));
    await act(async () => {
      await result.current.onFindDuplicates();
    });
    act(() => result.current.onSelectAllDuplicates());
    // mockDuplicateFileCopy is non-keeper (id: 11), keeper (id: 10) should not be selected
    expect(result.current.duplicatesSelected.has(11)).toBe(true);
    expect(result.current.duplicatesSelected.has(10)).toBe(false);
  });

  it("onDeselectAll clears selection", () => {
    const { result } = renderHook(() => useDuplicatesManager(callbacks));
    act(() => result.current.onToggleFile(11));
    expect(result.current.duplicatesSelected.size).toBe(1);
    act(() => result.current.onDeselectAll());
    expect(result.current.duplicatesSelected.size).toBe(0);
  });

  it("onSelectGroupDuplicates adds non-keepers from group", async () => {
    const { result } = renderHook(() => useDuplicatesManager(callbacks));
    act(() => result.current.onSelectGroupDuplicates(mockDuplicateGroup));
    expect(result.current.duplicatesSelected.has(11)).toBe(true);
    expect(result.current.duplicatesSelected.has(10)).toBe(false);
  });

  it("onPreviewGroup converts files to SearchItems", () => {
    const { result } = renderHook(() => useDuplicatesManager(callbacks));
    act(() => result.current.onPreviewGroup(mockDuplicateGroup));
    expect(result.current.dupPreviewItems).toHaveLength(2);
    expect(result.current.dupPreviewItems[0].id).toBe(mockDuplicateFileKeeper.id);
    expect(result.current.dupPreviewItems[1].id).toBe(mockDuplicateFileCopy.id);
  });

  it("getDeleteSearchItems returns selected items", async () => {
    const { result } = renderHook(() => useDuplicatesManager(callbacks));
    await act(async () => {
      await result.current.onFindDuplicates();
    });
    act(() => result.current.onToggleFile(11));
    const items = result.current.getDeleteSearchItems();
    expect(items).toHaveLength(1);
    expect(items[0].id).toBe(11);
  });

  it("getDeleteFileIds returns selected ids", async () => {
    const { result } = renderHook(() => useDuplicatesManager(callbacks));
    await act(async () => {
      await result.current.onFindDuplicates();
    });
    act(() => result.current.onToggleFile(11));
    expect(result.current.getDeleteFileIds()).toEqual([11]);
  });

  it("onBack resets state", async () => {
    const { result } = renderHook(() => useDuplicatesManager(callbacks));
    await act(async () => {
      await result.current.onFindDuplicates();
    });
    act(() => result.current.onBack());
    expect(result.current.duplicatesMode).toBe(false);
    expect(result.current.duplicatesData).toBeNull();
    expect(result.current.duplicatesSelected.size).toBe(0);
  });

  it("refreshAfterDelete reloads data and clears selection", async () => {
    const { result } = renderHook(() => useDuplicatesManager(callbacks));
    await act(async () => {
      await result.current.onFindDuplicates();
    });
    act(() => result.current.onToggleFile(11));

    await act(async () => {
      await result.current.refreshAfterDelete();
    });
    expect(result.current.duplicatesSelected.size).toBe(0);
    expect(findDuplicates).toHaveBeenCalledTimes(2);
  });

  it("onNearEnabledChange triggers re-search", async () => {
    const { result } = renderHook(() => useDuplicatesManager(callbacks));
    await act(async () => {
      result.current.onNearEnabledChange(true);
    });
    expect(findDuplicates).toHaveBeenCalledWith([], 0.85);
  });

  it("onNearEnabledChange(false) re-searches without a near threshold", async () => {
    const { result } = renderHook(() => useDuplicatesManager(callbacks));
    await act(async () => {
      result.current.onNearEnabledChange(true);
    });
    expect(result.current.nearEnabled).toBe(true);
    expect(findDuplicates).toHaveBeenLastCalledWith([], 0.85);

    await act(async () => {
      result.current.onNearEnabledChange(false);
    });
    expect(result.current.nearEnabled).toBe(false);
    expect(findDuplicates).toHaveBeenLastCalledWith([], null);
  });

  it.each(["slider", "delete refresh"] as const)(
    "keeps exact results when an earlier near %s finishes last",
    async (source) => {
      const { result } = renderHook(() => useDuplicatesManager(callbacks));
      await act(async () => {
        result.current.onNearEnabledChange(true);
      });

      let resolveNear!: (response: typeof mockDuplicatesResponse) => void;
      vi.mocked(findDuplicates).mockReturnValueOnce(new Promise((resolve) => {
        resolveNear = resolve;
      }));
      act(() => {
        if (source === "slider") result.current.onNearThresholdChange(0.9);
        else void result.current.refreshAfterDelete();
      });
      await act(async () => {
        result.current.onNearEnabledChange(false);
      });

      const nearGroup = { ...mockDuplicateGroup, groupType: "near" as const, avgSimilarity: 0.95 };
      await act(async () => {
        resolveNear({ ...mockDuplicatesResponse, groups: [nearGroup] });
      });
      expect(result.current.duplicatesData?.groups).toEqual([mockDuplicateGroup]);
    },
  );

  it("ignores an earlier near search error while the exact search is pending", async () => {
    const { result } = renderHook(() => useDuplicatesManager(callbacks));
    let rejectNear!: (error: Error) => void;
    let resolveExact!: (response: typeof mockDuplicatesResponse) => void;
    vi.mocked(findDuplicates)
      .mockReturnValueOnce(new Promise((_, reject) => { rejectNear = reject; }))
      .mockReturnValueOnce(new Promise((resolve) => { resolveExact = resolve; }));

    act(() => result.current.onNearEnabledChange(true));
    act(() => result.current.onNearEnabledChange(false));
    await act(async () => { rejectNear(new Error("near search failed")); });

    expect(callbacks.onError).not.toHaveBeenCalled();
    expect(result.current.duplicatesMode).toBe(true);
    expect(result.current.duplicatesLoading).toBe(true);

    await act(async () => { resolveExact(mockDuplicatesResponse); });
    expect(result.current.duplicatesData).toEqual(mockDuplicatesResponse);
    expect(result.current.duplicatesLoading).toBe(false);
  });

  it("refreshes with the current threshold when deletion began before disabling near search", async () => {
    const { result } = renderHook(() => useDuplicatesManager(callbacks));
    await act(async () => {
      result.current.onNearEnabledChange(true);
    });
    const { refreshAfterDelete } = result.current;
    await act(async () => {
      result.current.onNearEnabledChange(false);
    });

    await act(async () => { await refreshAfterDelete(); });
    expect(findDuplicates).toHaveBeenLastCalledWith([], null);
  });

  it("reports a refresh failure when it supersedes a pending filter change", async () => {
    const { result } = renderHook(() => useDuplicatesManager(callbacks));
    await act(async () => {
      result.current.onNearEnabledChange(true);
    });

    let resolveExact!: (response: typeof mockDuplicatesResponse) => void;
    vi.mocked(findDuplicates)
      .mockReturnValueOnce(new Promise((resolve) => { resolveExact = resolve; }))
      .mockRejectedValueOnce(new Error("exact refresh failed"));

    act(() => result.current.onNearEnabledChange(false));
    await act(async () => { await result.current.refreshAfterDelete(); });

    expect(callbacks.onError).toHaveBeenCalledWith("exact refresh failed");
    expect(result.current.duplicatesMode).toBe(false);
    expect(result.current.duplicatesLoading).toBe(false);
    await act(async () => { resolveExact(mockDuplicatesResponse); });
  });

  it("onNearThresholdChange triggers re-search", async () => {
    const { result } = renderHook(() => useDuplicatesManager(callbacks));
    await act(async () => {
      result.current.onNearThresholdChange(0.9);
    });
    expect(findDuplicates).toHaveBeenCalledWith([], 0.9);
  });

  it("keeps previous data while re-fetching on threshold change", async () => {
    // Simulate a slow API call so we can inspect intermediate state
    let resolveApi!: (value: typeof mockDuplicatesResponse) => void;
    vi.mocked(findDuplicates).mockImplementation(
      () => new Promise((resolve) => { resolveApi = resolve; })
    );

    const { result } = renderHook(() => useDuplicatesManager(callbacks));

    // First load
    let findPromise: Promise<void>;
    await act(async () => { findPromise = result.current.onFindDuplicates(); });
    await act(async () => { resolveApi(mockDuplicatesResponse); });
    await act(async () => { await findPromise!; });
    expect(result.current.duplicatesData).toEqual(mockDuplicatesResponse);

    // Change threshold — should NOT clear data to null while loading
    act(() => { result.current.onNearThresholdChange(0.9); });
    // Data should still be present (previous results) while loading
    expect(result.current.duplicatesData).not.toBeNull();
    expect(result.current.duplicatesLoading).toBe(true);

    // Resolve the second API call
    await act(async () => { resolveApi(mockDuplicatesResponse); });
    expect(result.current.duplicatesLoading).toBe(false);
    expect(result.current.duplicatesData).toEqual(mockDuplicatesResponse);
  });
});
