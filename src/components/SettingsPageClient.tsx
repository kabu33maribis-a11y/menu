"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { useToast } from "@/components/Toast";
import {
  archiveCandidate,
  createCandidate,
  deleteCandidate,
  updateCandidate,
} from "@/lib/actions/candidates";
import { updateMemberColor, updateMemberName } from "@/lib/actions/members";
import { isDiningOutUnknownCandidate } from "@/lib/constants";
import type { MealCategory } from "@/lib/db";
import type { CandidateWithStats } from "@/lib/utils/candidates";

type Props = {
  members: { id: string; name: string; color: string }[];
  homeCandidates: CandidateWithStats[];
  diningCandidates: CandidateWithStats[];
};

function shortDate(date: string | null): string {
  if (!date) return "—";
  const [, m, d] = date.split("-");
  return m && d ? `${Number(m)}/${Number(d)}` : date;
}

export function SettingsPageClient({
  members: initialMembers,
  homeCandidates,
  diningCandidates,
}: Props) {
  const router = useRouter();
  const toast = useToast();
  const [members, setMembers] = useState(initialMembers);
  const [tab, setTab] = useState<MealCategory>("home_cooked");
  const [pending, startTransition] = useTransition();
  const [newName, setNewName] = useState("");
  const [newReading, setNewReading] = useState("");

  const candidates = tab === "home_cooked" ? homeCandidates : diningCandidates;

  /** 操作を実行し、結果をトーストで知らせる（ページを再読み込みしないのでタブ・スクロール位置を保つ） */
  const run = (action: () => Promise<unknown>, done: string, after?: () => void) => {
    startTransition(async () => {
      try {
        await action();
        after?.();
        router.refresh();
        toast({ message: done });
      } catch (err) {
        toast({
          message: err instanceof Error ? err.message : "操作に失敗しました",
          tone: "error",
        });
      }
    });
  };

  const saveMember = (id: string, name: string, color: string) => {
    const trimmed = name.trim();
    run(
      () => Promise.all([updateMemberName(id, trimmed), updateMemberColor(id, color)]),
      `「${trimmed}」を保存しました`,
      () =>
        setMembers((prev) =>
          prev.map((m) => (m.id === id ? { ...m, name: trimmed, color } : m))
        )
    );
  };

  const addCandidate = () => {
    const name = newName.trim();
    if (!name || pending) return;
    run(
      () => createCandidate({ name, reading: newReading, category: tab }),
      `「${name}」を追加しました`,
      () => {
        setNewName("");
        setNewReading("");
      }
    );
  };

  const saveCandidate = (id: string, name: string, reading: string) => {
    run(() => updateCandidate(id, { name, reading }), `「${name.trim()}」を保存しました`);
  };

  const toggleArchive = (id: string, archived: boolean) => {
    run(
      () => archiveCandidate(id, archived),
      archived ? "非表示にしました（記録画面の候補に出なくなります）" : "再表示しました"
    );
  };

  const removeCandidate = (id: string) => {
    if (!confirm("この候補を削除しますか？")) return;
    run(() => deleteCandidate(id), "削除しました");
  };

  return (
    <div className="settings-compact space-y-4">
      <section className="card card-compact">
        <h3 className="settings-section-title">メンバー</h3>
        <div className="settings-member-grid">
          {members.map((m) => (
            <MemberEditor key={m.id} member={m} onSave={saveMember} disabled={pending} />
          ))}
        </div>
      </section>

      <section className="card card-compact">
        <div className="settings-toolbar">
          <div className="settings-toolbar-left">
            <h3 className="settings-section-title">候補</h3>
            <span className="settings-count">{candidates.length}件</span>
          </div>
          <div className="segment-group" role="group" aria-label="候補種別">
            <button
              type="button"
              className={`segment-btn ${tab === "home_cooked" ? "segment-btn-on" : ""}`}
              onClick={() => setTab("home_cooked")}
            >
              自炊
            </button>
            <button
              type="button"
              className={`segment-btn ${tab === "dining_out" ? "segment-btn-on" : ""}`}
              onClick={() => setTab("dining_out")}
            >
              外食
            </button>
          </div>
        </div>

        <div className="settings-add-row">
          <input
            className="input input-compact flex-1"
            placeholder="新規名称"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && !e.nativeEvent.isComposing && addCandidate()}
          />
          <input
            className="input input-compact settings-add-reading hidden sm:block"
            placeholder="かな"
            value={newReading}
            onChange={(e) => setNewReading(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && !e.nativeEvent.isComposing && addCandidate()}
          />
          <button
            type="button"
            className="btn btn-primary btn-xs shrink-0"
            onClick={addCandidate}
            disabled={pending || !newName.trim()}
          >
            追加
          </button>
        </div>

        <div className="data-table-wrap data-table-wrap-compact mt-3">
          <table className="data-table data-table-compact">
            <thead>
              <tr>
                <th>名称</th>
                <th className="col-hide-mobile">かな</th>
                <th className="num">回数</th>
                <th className="col-hide-mobile">最終</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {candidates.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-muted">
                    候補がありません
                  </td>
                </tr>
              )}
              {candidates.map((c) => (
                <CandidateRow
                  key={c.id}
                  candidate={c}
                  onSave={saveCandidate}
                  onArchive={toggleArchive}
                  onDelete={removeCandidate}
                  disabled={pending}
                  locked={isDiningOutUnknownCandidate(c)}
                />
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <p className="settings-backup meta">
        バックアップ: <code className="text-ink">data/meals.db</code> をコピー（ローカル） /
        Turso 利用時はダッシュボードから
      </p>
    </div>
  );
}

function MemberEditor({
  member,
  onSave,
  disabled,
}: {
  member: { id: string; name: string; color: string };
  onSave: (id: string, name: string, color: string) => void;
  disabled: boolean;
}) {
  const [name, setName] = useState(member.name);
  const [color, setColor] = useState(member.color);
  const label = member.id === "member_1" ? "1" : "2";
  const dirty = name.trim() !== member.name || color !== member.color;
  return (
    <div className="settings-member-row">
      <span className="settings-member-label">{label}人目</span>
      <input
        type="color"
        className="settings-member-color"
        value={color}
        onChange={(e) => setColor(e.target.value)}
        aria-label={`メンバー${label}の色`}
      />
      <input
        className="input input-compact min-w-0 flex-1"
        value={name}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && dirty && !e.nativeEvent.isComposing) onSave(member.id, name, color);
        }}
        aria-label={`メンバー${label}の名前`}
      />
      <button
        type="button"
        className={`btn btn-xs shrink-0 ${dirty ? "btn-primary" : "btn-secondary"}`}
        disabled={disabled || !dirty || !name.trim()}
        onClick={() => onSave(member.id, name, color)}
      >
        保存
      </button>
    </div>
  );
}

function CandidateRow({
  candidate,
  onSave,
  onArchive,
  onDelete,
  disabled,
  locked,
}: {
  candidate: CandidateWithStats;
  onSave: (id: string, name: string, reading: string) => void;
  onArchive: (id: string, archived: boolean) => void;
  onDelete: (id: string) => void;
  disabled: boolean;
  locked?: boolean;
}) {
  const [name, setName] = useState(candidate.name);
  const [reading, setReading] = useState(candidate.reading ?? "");
  const dirty = name.trim() !== candidate.name || reading.trim() !== (candidate.reading ?? "");
  const saveOnEnter = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" && dirty && name.trim() && !e.nativeEvent.isComposing) {
      onSave(candidate.id, name, reading);
    }
  };

  return (
    <tr className={candidate.isArchived ? "data-table-row-archived" : undefined}>
      <td>
        <input
          className="input input-compact"
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={saveOnEnter}
          disabled={locked}
          aria-label="名称"
        />
      </td>
      <td className="col-hide-mobile">
        <input
          className="input input-compact"
          placeholder="—"
          value={reading}
          onChange={(e) => setReading(e.target.value)}
          onKeyDown={saveOnEnter}
          disabled={locked}
          aria-label="よみ"
        />
      </td>
      <td className="data-table-cell-num">{candidate.usageCount}</td>
      <td className="data-table-cell-date col-hide-mobile">
        {shortDate(candidate.lastUsedDate)}
      </td>
      <td>
        {locked ? (
          <span className="badge badge-out badge-xs">固定</span>
        ) : (
          <div className="data-table-actions-compact">
            {candidate.isArchived ? (
              <span className="badge badge-other badge-xs">非表示中</span>
            ) : null}
            {dirty ? (
              <button
                type="button"
                className="btn btn-primary btn-xs"
                disabled={disabled || !name.trim()}
                onClick={() => onSave(candidate.id, name, reading)}
              >
                保存
              </button>
            ) : null}
            <button
              type="button"
              className="btn btn-ghost btn-xs"
              disabled={disabled}
              onClick={() => onArchive(candidate.id, !candidate.isArchived)}
            >
              {candidate.isArchived ? "再表示" : "非表示"}
            </button>
            {candidate.usageCount === 0 && (
              <button
                type="button"
                className="btn btn-ghost btn-xs text-danger"
                disabled={disabled}
                onClick={() => onDelete(candidate.id)}
              >
                削除
              </button>
            )}
          </div>
        )}
      </td>
    </tr>
  );
}
