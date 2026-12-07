import { NextResponse, type NextRequest } from "next/server";
import { buildReminderPayload, buildSuggestionPayload, jstToday } from "@/lib/push/messages";
import { broadcastPush, type NotificationKind } from "@/lib/push/server";

export const dynamic = "force-dynamic";

const BUILDERS = {
  reminder: buildReminderPayload,
  suggest: buildSuggestionPayload,
} satisfies Record<NotificationKind, unknown>;

function isAuthorized(request: NextRequest): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    // ローカル開発では手動で叩けるようにする。本番は CRON_SECRET 必須
    return process.env.NODE_ENV !== "production";
  }
  return request.headers.get("authorization") === `Bearer ${secret}`;
}

/**
 * Vercel Cron から呼ばれる通知送信エンドポイント。
 * GET /api/cron/notify?type=reminder | suggest
 */
export async function GET(request: NextRequest) {
  if (!isAuthorized(request)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const type = request.nextUrl.searchParams.get("type");
  if (type !== "reminder" && type !== "suggest") {
    return NextResponse.json({ error: "type must be reminder or suggest" }, { status: 400 });
  }

  const date = jstToday();
  const payload = await BUILDERS[type](date);
  if (!payload) {
    return NextResponse.json({ type, date, skipped: true });
  }

  const result = await broadcastPush(type, payload);
  return NextResponse.json({ type, date, ...result });
}
