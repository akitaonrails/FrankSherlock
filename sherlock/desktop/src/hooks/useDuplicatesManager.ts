import { useRef, useState } from "react";
import { findDuplicates } from "../api";
import type { DuplicateGroup, DuplicatesResponse, SearchItem } from "../types";
import { errorMessage } from "../utils";

type DuplicatesManagerCallbacks = {
  onNotice: (msg: string) => void;
  onError: (msg: string) => void;
};

export function useDuplicatesManager({ onError }: DuplicatesManagerCallbacks) {
  const [duplicatesMode, setDuplicatesMode] = useState(false);
  const [duplicatesData, setDuplicatesData] = useState<DuplicatesResponse | null>(null);
  const [duplicatesLoading, setDuplicatesLoading] = useState(false);
  const [duplicatesSelected, setDuplicatesSelected] = useState<Set<number>>(new Set());
  const [nearEnabled, setNearEnabled] = useState(false);
  const [nearThreshold, setNearThreshold] = useState(0.85);
  const [dupPreviewItems, setDupPreviewItems] = useState<SearchItem[]>([]);
  const activeRequest = useRef<{ foreground: boolean } | null>(null);
  const currentNearThreshold = useRef<number | null>(null);

  async function runSearch(threshold: number | null, { refresh = false } = {}) {
    // A refresh that supersedes a filter change also owns its error handling.
    const request = { foreground: !refresh || activeRequest.current?.foreground === true };
    activeRequest.current = request;
    if (!refresh) {
      setDuplicatesMode(true);
      setDuplicatesLoading(true);
    }
    setDuplicatesSelected(new Set());
    try {
      const resp = await findDuplicates([], threshold);
      if (activeRequest.current === request) setDuplicatesData(resp);
    } catch (err) {
      if (activeRequest.current === request && request.foreground) {
        onError(errorMessage(err));
        setDuplicatesMode(false);
      }
    } finally {
      if (activeRequest.current === request) {
        activeRequest.current = null;
        setDuplicatesLoading(false);
      }
    }
  }

  function onFindDuplicates(threshold?: number | null) {
    // Guard: when called as an onClick handler, the first arg is a MouseEvent
    const explicitThreshold = typeof threshold === "number" ? threshold : null;
    return runSearch(explicitThreshold ?? currentNearThreshold.current);
  }

  function onNearEnabledChange(enabled: boolean) {
    setNearEnabled(enabled);
    const threshold = enabled ? nearThreshold : null;
    currentNearThreshold.current = threshold;
    runSearch(threshold);
  }

  function onNearThresholdChange(value: number) {
    setNearThreshold(value);
    if (nearEnabled) currentNearThreshold.current = value;
    runSearch(value);
  }

  function onToggleFile(fileId: number) {
    setDuplicatesSelected((prev) => {
      const next = new Set(prev);
      if (next.has(fileId)) next.delete(fileId);
      else next.add(fileId);
      return next;
    });
  }

  function onSelectAllDuplicates() {
    if (!duplicatesData) return;
    const ids = new Set<number>();
    for (const group of duplicatesData.groups) {
      for (const file of group.files) {
        if (!file.isKeeper) ids.add(file.id);
      }
    }
    setDuplicatesSelected(ids);
  }

  function onDeselectAll() {
    setDuplicatesSelected(new Set());
  }

  function onSelectGroupDuplicates(group: DuplicateGroup) {
    setDuplicatesSelected((prev) => {
      const next = new Set(prev);
      for (const file of group.files) {
        if (!file.isKeeper) next.add(file.id);
      }
      return next;
    });
  }

  function onPreviewGroup(group: DuplicateGroup) {
    const items: SearchItem[] = group.files.slice(0, 10).map((file) => ({
      id: file.id,
      rootId: file.rootId,
      relPath: file.relPath,
      absPath: file.absPath,
      mediaType: file.mediaType,
      description: file.description,
      confidence: file.confidence,
      mtimeNs: file.mtimeNs,
      sizeBytes: file.sizeBytes,
      thumbnailPath: file.thumbnailPath,
    }));
    setDupPreviewItems(items);
  }

  function getDeleteFileIds(): number[] {
    if (!duplicatesData || duplicatesSelected.size === 0) return [];
    const ids: number[] = [];
    for (const group of duplicatesData.groups) {
      for (const file of group.files) {
        if (duplicatesSelected.has(file.id)) ids.push(file.id);
      }
    }
    return ids;
  }

  function getDeleteSearchItems(): SearchItem[] {
    if (!duplicatesData || duplicatesSelected.size === 0) return [];
    const items: SearchItem[] = [];
    for (const group of duplicatesData.groups) {
      for (const file of group.files) {
        if (duplicatesSelected.has(file.id)) {
          items.push({
            id: file.id,
            rootId: file.rootId,
            relPath: file.relPath,
            absPath: file.absPath,
            mediaType: file.mediaType,
            description: file.description,
            confidence: file.confidence,
            mtimeNs: file.mtimeNs,
            sizeBytes: file.sizeBytes,
            thumbnailPath: file.thumbnailPath,
          });
        }
      }
    }
    return items;
  }

  function onBack() {
    setDuplicatesMode(false);
    setDuplicatesData(null);
    setDuplicatesSelected(new Set());
  }

  function refreshAfterDelete() {
    // Deletion can finish after the user changes the near-search settings.
    return runSearch(currentNearThreshold.current, { refresh: true });
  }

  return {
    duplicatesMode,
    setDuplicatesMode,
    duplicatesData,
    duplicatesLoading,
    duplicatesSelected,
    nearEnabled,
    nearThreshold,
    dupPreviewItems,
    setDupPreviewItems,
    onFindDuplicates,
    onNearEnabledChange,
    onNearThresholdChange,
    onToggleFile,
    onSelectAllDuplicates,
    onDeselectAll,
    onSelectGroupDuplicates,
    onPreviewGroup,
    getDeleteFileIds,
    getDeleteSearchItems,
    onBack,
    refreshAfterDelete,
  };
}
