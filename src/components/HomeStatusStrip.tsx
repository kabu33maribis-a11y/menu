"use client";

import { formatShortDate, parseDate, WEEKDAY_SHORT } from "@/lib/constants";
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

/** できたことだけを数えるひとこと。未記録を責める言い方はしない */
function cheerMessage(doneDays: number, recordedToday: boolean) {
  if (doneDays >= 7) return "7日ぜんぶ残せてる。すごい！";
  if (recordedToday) return "今日もちゃんと残せた。えらい！";
  if (doneDays >= 4) return `この1週間で${doneDays}日も。いい調子`;
  if (doneDays >= 1) return `この1週間で${doneDays}日ぶん残せてる`;
  return "食べたもの、ひとつだけ残してみよう";
}

/** ホームの記録状況。タップするとその日・区分をフォームにセットする */
export function HomeStatusStrip({ home, date, mealType, onPick }: Props) {
  const doneDays = home.weekDays.filter((d) => d.done).length;
  const recordedToday = home.todayMeals.length > 0;

  return (
    <div className="home-status">
      <p className="home-status-cheer">
        <span aria-hidden="true">{recordedToday || doneDays >= 4 ? "🌷" : "🌱"}</span>
        {cheerMessage(doneDays, recordedToday)}
      </p>

      <div className="home-status-row">
        <div className="home-status-items">
          {TODAY_SLOTS.map((slot) => {
            const done = home.todayMeals.includes(slot.type);
            const active = date === home.today && mealType === slot.type;
            return (
              <button
                key={slot.type}
                type="button"
                className={`home-status-slot ${done ? "is-done" : ""} ${active ? "is-active" : ""}`}
                onClick={() => onPick(home.today, slot.type)}
                aria-pressed={active}
                aria-label={`今日の${slot.full}${done ? "（記録済み）" : ""}を入力`}
              >
                <span aria-hidden="true">{slot.icon}</span>
                {slot.label}
                {done ? (
                  <span className="home-status-mark" aria-hidden="true">
                    ✓
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>

        <ol className="home-week" aria-label="この1週間の記録">
          {home.weekDays.map((d) => {
            const isToday = d.date === home.today;
            const active = date === d.date;
            return (
              <li key={d.date}>
                <button
                  type="button"
                  className={`home-week-dot ${d.done ? "is-done" : ""} ${active ? "is-active" : ""}`}
                  onClick={() => onPick(d.date, isToday ? mealType : "dinner")}
                  aria-pressed={active}
                  aria-label={`${isToday ? "今日" : formatShortDate(d.date)}${
                    d.done ? "（記録あり）" : ""
                  }を入力`}
                >
                  <span className="home-week-day" aria-hidden="true">
                    {isToday ? "今日" : WEEKDAY_SHORT[parseDate(d.date).getDay()]}
                  </span>
                  <span className="home-week-mark" aria-hidden="true">
                    {d.done ? "✓" : ""}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}
