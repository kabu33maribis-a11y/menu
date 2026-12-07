import { getMealSuggestions } from "@/lib/actions/candidates";
import { MEAL_TYPE_LABELS } from "@/lib/constants";
import { ensureDatabase, queryAll } from "@/lib/db";
import type { PushPayload } from "./server";

/** サーバーのタイムゾーン（Vercel は UTC）に関係なく日本時間の今日を返す */
export function jstToday(now = new Date()): string {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Tokyo" }).format(now);
}

async function getRecordedMealTypes(date: string): Promise<Set<string>> {
  await ensureDatabase();
  const rows = await queryAll<{ meal_type: string }>(
    "SELECT DISTINCT meal_type FROM meal_records WHERE date = ?",
    [date]
  );
  return new Set(rows.map((r) => r.meal_type));
}

/**
 * 今日の夕食が未記録なら通知内容を返す（昼食も未記録なら文面に含める）。
 * 昼食は記録しない日も多いため、昼食だけの未記録では通知しない。
 */
export async function buildReminderPayload(date = jstToday()): Promise<PushPayload | null> {
  const recorded = await getRecordedMealTypes(date);
  if (recorded.has("dinner")) return null;

  const missing = (["lunch", "dinner"] as const).filter((t) => !recorded.has(t));
  const labels = missing.map((t) => MEAL_TYPE_LABELS[t]).join("・");
  return {
    title: "記録を忘れていませんか？",
    body: `今日の${labels}がまだ記録されていません`,
    url: `/?date=${date}&mealType=dinner`,
    tag: "meal-reminder",
  };
}

/** 今日の夕食が未記録なら献立の提案を返す。記録済み・候補なしなら null */
export async function buildSuggestionPayload(date = jstToday()): Promise<PushPayload | null> {
  const recorded = await getRecordedMealTypes(date);
  if (recorded.has("dinner")) return null;

  const suggestions = await getMealSuggestions(true);
  if (suggestions.length === 0) return null;

  const names = suggestions.map((s) => `「${s.name}」`).join("");
  return {
    title: "今日の夕食、何にする？",
    body: `${names}はどうですか？`,
    url: "/suggest",
    tag: "meal-suggest",
  };
}
