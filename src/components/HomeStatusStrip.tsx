"use client";

import { formatShortDate } from "@/lib/constants";
import type { MealType } from "@/lib/db";
import type { HomeContext } from "@/lib/actions/records";

type Props = {
  home: HomeContext;
  date: string;
  mealType: MealType;
  onPick: (date: string, mealType: MealType) => void;
};

const TODAY_SLOTS = [
  { type: "lunch", icon: "☀️", label: "昼", full: "昼食" },
  { type: "dinner", icon: "🌙", label: "夕", full: "夕食" },
] as const;

/** ホームの記録状況。タップするとその日・区分をフォームにセットする */
export function HomeStatusStrip({ home, date, mealType, onPick }: Props) {
  return (
    <div className="home-status">
      <div className="home-status-row">
        <span className="home-status-label">今日</span>
        <div className="home-status-items">
          {TODAY_SLOTS.map((slot) => {
            const done = home.todayMeals.includes(slot.type);
            const active = date === home.today && mealType === slot.type;
            return (
              <button
                key={slot.type}
                type="button"
                className={`home-status-slot ${done ? "is-done" : "is-todo"} ${active ? "is-active" : ""}`}
                onClick={() => onPick(home.today, slot.type)}
                aria-pressed={active}
                aria-label={`今日の${slot.full}（${done ? "記録済み" : "未記録"}）を入力`}
              >
                <span aria-hidden="true">{slot.icon}</span>
                {slot.label}
                <span className="home-status-mark" aria-hidden="true">
                  {done ? "✓" : "未"}
                </span>
              </button>
            );
          })}
        </div>
      </div>
      <div className="home-status-row">
        <span className="home-status-label">記録なし</span>
        {home.missingDays.length > 0 ? (
          <div className="home-status-items home-status-days">
            {home.missingDays.map((d) => {
              const active = date === d;
              return (
                <button
                  key={d}
                  type="button"
                  className={`home-status-day ${active ? "is-active" : ""}`}
                  onClick={() => onPick(d, "dinner")}
                  aria-pressed={active}
                  aria-label={`${formatShortDate(d)}の夕食を入力`}
                >
                  {formatShortDate(d)}
                </button>
              );
            })}
          </div>
        ) : (
          <span className="home-status-ok">直近7日の記録もれなし ✓</span>
        )}
      </div>
    </div>
  );
}
