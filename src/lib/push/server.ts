import { sendNotification, WebPushError } from "web-push";
import { ensureDatabase, execute, queryAll } from "@/lib/db";

export type PushPayload = {
  title: string;
  body: string;
  /** 通知タップ時に開くパス */
  url?: string;
  /** 同じ tag の通知は上書きされる */
  tag?: string;
};

export type StoredSubscription = {
  endpoint: string;
  p256dh: string;
  auth: string;
};

export type NotificationKind = "reminder" | "suggest";

const KIND_COLUMN: Record<NotificationKind, string> = {
  reminder: "notify_reminder",
  suggest: "notify_suggest",
};

export function getVapidPublicKey(): string | null {
  return process.env.VAPID_PUBLIC_KEY || null;
}

function getVapidDetails() {
  const publicKey = process.env.VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!publicKey || !privateKey) return null;
  return {
    subject: process.env.VAPID_SUBJECT || "mailto:admin@example.com",
    publicKey,
    privateKey,
  };
}

export type SendResult = "sent" | "expired" | "failed";

export async function sendPush(
  sub: StoredSubscription,
  payload: PushPayload
): Promise<SendResult> {
  const vapidDetails = getVapidDetails();
  if (!vapidDetails) {
    throw new Error("VAPID 鍵が設定されていません（VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY）");
  }

  try {
    await sendNotification(
      { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
      JSON.stringify(payload),
      { vapidDetails, TTL: 60 * 60 * 3, urgency: "normal" }
    );
    return "sent";
  } catch (err) {
    // 404 / 410 は購読が無効になっている（アプリ削除・通知オフなど）
    if (err instanceof WebPushError && (err.statusCode === 404 || err.statusCode === 410)) {
      await execute("DELETE FROM push_subscriptions WHERE endpoint = ?", [sub.endpoint]);
      return "expired";
    }
    console.error("[push] send failed", err);
    return "failed";
  }
}

/** 指定種別の通知を ON にしている全端末へ送る */
export async function broadcastPush(kind: NotificationKind, payload: PushPayload) {
  await ensureDatabase();
  const subs = await queryAll<StoredSubscription>(
    `SELECT endpoint, p256dh, auth FROM push_subscriptions WHERE ${KIND_COLUMN[kind]} = 1`
  );
  const results = await Promise.all(subs.map((s) => sendPush(s, payload)));
  return {
    targets: subs.length,
    sent: results.filter((r) => r === "sent").length,
    expired: results.filter((r) => r === "expired").length,
    failed: results.filter((r) => r === "failed").length,
  };
}
