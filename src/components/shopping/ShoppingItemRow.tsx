"use client";

type Props = {
  name: string;
  checked: boolean;
  purchased?: boolean;
  temporary?: boolean;
  onToggle: () => void;
  disabled?: boolean;
  mode?: "select" | "shop";
  /** ドラッグ並べ替え用 */
  sortGroup?: string;
  sortId?: string;
  onPressStart?: (e: React.PointerEvent) => void;
  dragging?: boolean;
};

export function ShoppingItemRow({
  name,
  checked,
  purchased = false,
  temporary = false,
  onToggle,
  disabled = false,
  mode = "select",
  sortGroup,
  sortId,
  onPressStart,
  dragging = false,
}: Props) {
  const isShop = mode === "shop";
  const done = isShop && purchased;

  return (
    <li data-sort-group={sortGroup} data-sort-id={sortId}>
      <button
        type="button"
        className={`shopping-row ${done ? "shopping-row-done" : ""} ${
          !isShop && checked ? "shopping-row-selected" : ""
        } ${onPressStart ? "shopping-row-sortable" : ""} ${
          dragging ? "shopping-row-dragging" : ""
        }`}
        onClick={onToggle}
        onPointerDown={onPressStart}
        onContextMenu={onPressStart ? (e) => e.preventDefault() : undefined}
        disabled={disabled}
        aria-pressed={isShop ? purchased : checked}
      >
        <span className={`shopping-check ${done || (!isShop && checked) ? "shopping-check-on" : ""}`}>
          {done || (!isShop && checked) ? "✓" : ""}
        </span>
        <span className="shopping-row-label">
          {name}
          {temporary ? <span className="shopping-temp-badge">今回だけ</span> : null}
        </span>
      </button>
    </li>
  );
}
