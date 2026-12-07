"use server";

import { nowIso } from "@/lib/constants";
import { ensureDatabase, execute, queryOne } from "@/lib/db";
import { sendPush } from "@/lib/push/server";

export type PushPreferences = {
  reminder: boolean;
  suggest: boolean;
};

export type SubscriptionInput = {
  endpoint?: string;
  keys?: { p256dh?: string; auth?: string };
};

type SubscriptionRow = {
  endpoint: string;
  p256dh: string;
  auth: string;
  notify_reminder: number;
  notify_suggest: number;
};

function assertEndpoint(endpoint: unknown): asserts endpoint is string {
  if (typeof endpoint !== "string" || !endpoint.startsWith("https://")) {
    throw new Error("購読情報が不正です");
  }
}

export async function savePushSubscription(
  sub: SubscriptionInput,
  prefs: PushPreferences
): Promise<void> {
  assertEndpoint(sub.endpoint);
  const p256dh = sub.keys?.p256dh;
  const auth = sub.keys?.auth;
  if (!p256dh || !auth) throw new Error("購読情報が不正です");

  await ensureDatabase();
  const now = nowIso();
  await execute(
    `INSERT INTO push_subscriptions
       (endpoint, p256dh, auth, notify_reminder, notify_suggest, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(endpoint) DO UPDATE SET
       p256dh = excluded.p256dh,
       auth = excluded.auth,
       notify_reminder = excluded.notify_reminder,
       notify_suggest = excluded.notify_suggest,
       updated_at = excluded.updated_at`,
    [sub.endpoint, p256dh, auth, prefs.reminder ? 1 : 0, prefs.suggest ? 1 : 0, now, now]
  );
}

/** サーバーに登録がなければ null */
export async function getPushPreferences(endpoint: string): Promise<PushPreferences | null> {
  assertEndpoint(endpoint);
  await ensureDatabase();
  const row = await queryOne<SubscriptionRow>(
    "SELECT * FROM push_subscriptions WHERE endpoint = ?",
    [endpoint]
  );
  if (!row) return null;
  return { reminder: Boolean(row.notify_reminder), suggest: Boolean(row.notify_suggest) };
}

export async function updatePushPreferences(
  endpoint: string,
  prefs: PushPreferences
): Promise<void> {
  assertEndpoint(endpoint);
  await ensureDatabase();
  await execute(
    `UPDATE push_subscriptions
     SET notify_reminder = ?, notify_suggest = ?, updated_at = ?
     WHERE endpoint = ?`,
    [prefs.reminder ? 1 : 0, prefs.suggest ? 1 : 0, nowIso(), endpoint]
  );
}

export async function removePushSubscription(endpoint: string): Promise<void> {
  assertEndpoint(endpoint);
  await ensureDatabase();
  await execute("DELETE FROM push_subscriptions WHERE endpoint = ?", [endpoint]);
}

/** この端末だけにテスト通知を送る */
export async function sendTestPush(endpoint: string): Promise<{ ok: boolean; message: string }> {
  assertEndpoint(endpoint);
  await ensureDatabase();
  const row = await queryOne<SubscriptionRow>(
    "SELECT * FROM push_subscriptions WHERE endpoint = ?",
    [endpoint]
  );
  if (!row) return { ok: false, message: "この端末は登録されていません" };

  let detail = "";
  const result = await sendPush(
    row,
    {
      title: "献立記録",
      body: "通知は正しく設定されています",
      url: "/settings",
      tag: "meal-test",
    },
    (d) => {
      detail = d;
    }
  );
  if (result === "sent") return { ok: true, message: "テスト通知を送信しました" };
  if (result === "expired") {
    return { ok: false, message: "購読が無効になっていました。もう一度有効にしてください" };
  }
  return { ok: false, message: `送信に失敗しました${detail ? `（${detail}）` : ""}` };
}
