"use server";

import { revalidatePath } from "next/cache";
import { ensureDatabase, execute, queryAll } from "@/lib/db";
import type { Member } from "@/lib/db";
import { DEFAULT_MEMBER_COLORS, nowIso } from "@/lib/constants";

const COLOR_KEY_PREFIX = "member_color_";
const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;

async function loadMemberColors(): Promise<Record<string, string>> {
  const rows = await queryAll("SELECT key, value FROM app_settings WHERE key LIKE ?", [
    `${COLOR_KEY_PREFIX}%`,
  ]);
  const colors = { ...DEFAULT_MEMBER_COLORS };
  for (const r of rows) {
    const value = r.value as string;
    if (HEX_COLOR.test(value)) colors[(r.key as string).slice(COLOR_KEY_PREFIX.length)] = value;
  }
  return colors;
}

export async function getMembers(): Promise<Member[]> {
  await ensureDatabase();
  const [rows, colors] = await Promise.all([
    queryAll("SELECT * FROM members ORDER BY id"),
    loadMemberColors(),
  ]);
  return rows.map((row) => {
    const id = row.id as string;
    return {
      id,
      name: row.name as string,
      color: colors[id] ?? "#8a8279",
      createdAt: row.created_at as string,
      updatedAt: row.updated_at as string,
    };
  });
}

/** レイアウトでCSS変数に注入するためのメンバー色 */
export async function getMemberColors(): Promise<Record<string, string>> {
  await ensureDatabase();
  return loadMemberColors();
}

export async function updateMemberName(id: string, name: string) {
  if (!name.trim()) throw new Error("名前を入力してください");
  await ensureDatabase();
  await execute("UPDATE members SET name = ?, updated_at = ? WHERE id = ?", [
    name.trim(),
    nowIso(),
    id,
  ]);
  revalidatePath("/", "layout");
}

export async function updateMemberColor(id: string, color: string) {
  if (!(id in DEFAULT_MEMBER_COLORS)) throw new Error("不明なメンバーです");
  if (!HEX_COLOR.test(color)) throw new Error("色の形式が不正です");
  await ensureDatabase();
  await execute("INSERT OR REPLACE INTO app_settings (key, value) VALUES (?, ?)", [
    `${COLOR_KEY_PREFIX}${id}`,
    color.toLowerCase(),
  ]);
  revalidatePath("/", "layout");
}

export async function getMemberMap(): Promise<Record<string, string>> {
  const list = await getMembers();
  return Object.fromEntries(list.map((m) => [m.id, m.name]));
}
