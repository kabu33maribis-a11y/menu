"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ShoppingBoard } from "@/lib/actions/shopping";
import type { ShoppingItem } from "@/lib/db";

const LONG_PRESS_MS = 350;
const MOVE_TOLERANCE_PX = 8;

type DragState = {
  group: string;
  activeId: string;
  ids: string[];
  initialIds: string[];
};

type Pending = {
  group: string;
  id: string;
  ids: string[];
  x: number;
  y: number;
  timer: ReturnType<typeof setTimeout>;
};

/**
 * 長押しで開始するドラッグ並べ替え（グリッド対応）。
 * 各行に data-sort-group / data-sort-id を付け、onPointerDown を渡す。
 */
export function useDragReorder(onCommit: (group: string, orderedIds: string[]) => void) {
  const [drag, setDrag] = useState<DragState | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const pendingRef = useRef<Pending | null>(null);
  const suppressClickRef = useRef(false);
  const onCommitRef = useRef(onCommit);
  onCommitRef.current = onCommit;

  const updateDrag = (next: DragState | null) => {
    dragRef.current = next;
    setDrag(next);
  };

  const clearPending = () => {
    if (pendingRef.current) {
      clearTimeout(pendingRef.current.timer);
      pendingRef.current = null;
    }
  };

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const pending = pendingRef.current;
      if (pending) {
        if (
          Math.abs(e.clientX - pending.x) > MOVE_TOLERANCE_PX ||
          Math.abs(e.clientY - pending.y) > MOVE_TOLERANCE_PX
        ) {
          clearPending();
        }
        return;
      }
      const current = dragRef.current;
      if (!current) return;
      const el = document
        .elementFromPoint(e.clientX, e.clientY)
        ?.closest<HTMLElement>("[data-sort-id]");
      if (!el || el.dataset.sortGroup !== current.group) return;
      const overId = el.dataset.sortId;
      if (!overId || overId === current.activeId) return;
      const from = current.ids.indexOf(current.activeId);
      const to = current.ids.indexOf(overId);
      if (from < 0 || to < 0) return;
      const ids = [...current.ids];
      ids.splice(from, 1);
      ids.splice(to, 0, current.activeId);
      updateDrag({ ...current, ids });
    };

    const onEnd = () => {
      clearPending();
      const current = dragRef.current;
      if (!current) return;
      updateDrag(null);
      // 指を離した直後の click でチェックが切り替わらないようにする
      suppressClickRef.current = true;
      setTimeout(() => {
        suppressClickRef.current = false;
      }, 400);
      if (current.ids.join("\n") !== current.initialIds.join("\n")) {
        onCommitRef.current(current.group, current.ids);
      }
    };

    // ドラッグ中はスクロールさせない
    const onTouchMove = (e: TouchEvent) => {
      if (dragRef.current) e.preventDefault();
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onEnd);
    window.addEventListener("pointercancel", onEnd);
    document.addEventListener("touchmove", onTouchMove, { passive: false });
    return () => {
      clearPending();
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onEnd);
      window.removeEventListener("pointercancel", onEnd);
      document.removeEventListener("touchmove", onTouchMove);
    };
  }, []);

  const startPress = useCallback(
    (group: string, id: string, ids: string[]) => (e: React.PointerEvent) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      clearPending();
      const timer = setTimeout(() => {
        pendingRef.current = null;
        updateDrag({ group, activeId: id, ids: [...ids], initialIds: [...ids] });
        navigator.vibrate?.(15);
      }, LONG_PRESS_MS);
      pendingRef.current = { group, id, ids, x: e.clientX, y: e.clientY, timer };
    },
    []
  );

  /** ドラッグ中のグループは並べ替え途中の順序を返す */
  const orderOf = useCallback(
    <T extends { id: string }>(group: string, items: T[]): T[] => {
      if (!drag || drag.group !== group) return items;
      const map = new Map(items.map((item) => [item.id, item]));
      return drag.ids.map((id) => map.get(id)).filter((v): v is T => Boolean(v));
    },
    [drag]
  );

  const shouldSuppressClick = () => suppressClickRef.current;

  return {
    activeId: drag?.activeId ?? null,
    startPress,
    orderOf,
    shouldSuppressClick,
  };
}

/** 表示中の一部の並びを全体の並びに反映する（非表示の要素の位置は維持） */
export function mergeSubsetOrder(fullIds: string[], subsetIds: string[]): string[] {
  const subset = new Set(subsetIds);
  let i = 0;
  return fullIds.map((id) => (subset.has(id) ? subsetIds[i++] : id));
}

/** カテゴリ内の定番食材の並びを、表示中の並び（subsetIds）で更新した board を返す */
export function reorderBoardIngredients(
  board: ShoppingBoard,
  categoryId: string,
  subsetIds: string[]
): { board: ShoppingBoard; fullIds: string[] } | null {
  const cat = board.categories.find((c) => c.id === categoryId);
  if (!cat) return null;
  const fullIds = mergeSubsetOrder(
    cat.ingredients.map((ing) => ing.id),
    subsetIds
  );
  const byId = new Map(cat.ingredients.map((ing) => [ing.id, ing]));
  const ingredients = fullIds
    .map((id, i) => {
      const ing = byId.get(id);
      return ing ? { ...ing, sortOrder: i } : undefined;
    })
    .filter((v): v is NonNullable<typeof v> => Boolean(v));
  return {
    board: {
      ...board,
      categories: board.categories.map((c) => (c.id === categoryId ? { ...c, ingredients } : c)),
    },
    fullIds,
  };
}

const kanaCollator = new Intl.Collator("ja");

/** 一時追加アイテムを五十音順で挿入する */
export function insertTemporaryItem(items: ShoppingItem[], item: ShoppingItem): ShoppingItem[] {
  return [...items, item].sort((a, b) => kanaCollator.compare(a.tempName ?? "", b.tempName ?? ""));
}
