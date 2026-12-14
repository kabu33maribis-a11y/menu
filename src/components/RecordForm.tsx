"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { CandidatePicker } from "@/components/CandidatePicker";
import { HomeStatusStrip } from "@/components/HomeStatusStrip";
import { useToast } from "@/components/Toast";
import {
  createRecord,
  deleteRecord,
  getRecords,
  restoreRecord,
  updateRecord,
  type HomeContext,
  type RecordWithDetails,
} from "@/lib/actions/records";
import type { QuickPick } from "@/lib/actions/candidates";
import {
  addDays,
  formatDisplayDate,
  formatShortDate,
  MEAL_TYPE_LABELS,
  parseDate,
  todayString,
} from "@/lib/constants";
import type { CandidateSortOrder, CookMember, Eaters, MealCategory, MealType } from "@/lib/db";

type Props = {
  members: { id: string; name: string }[];
  initial?: RecordWithDetails;
  defaultDate?: string;
  defaultMealType?: MealType;
  defaultCategory?: MealCategory;
  defaultCandidateId?: string;
  defaultCandidateName?: string;
  sortOrder: CandidateSortOrder;
  returnTo?: string;
  /** 日本時間の今日（サーバーで計算）。省略時はブラウザの日付 */
  today?: string;
  /** ホーム画面のみ：記録状況と初期値 */
  home?: HomeContext;
  /** ホーム画面のみ：ワンタップ候補 */
  quickPicks?: Record<MealCategory, QuickPick[]>;
};

function memberTone(id: string) {
  if (id === "member_1") return "m1";
  return "m2";
}

function weekdayClass(dateStr: string) {
  const day = parseDate(dateStr).getDay();
  if (day === 0) return "text-danger";
  if (day === 6) return "text-[#4a7ab5]";
  return "text-ink";
}

function isPersonOn(value: string, personId: string) {
  return value === "both" || value === personId;
}

function togglePerson<T extends string>(current: T, personId: string, allIds: string[]): T {
  const selected = new Set(current === "both" ? allIds : [current]);
  if (selected.has(personId)) {
    if (selected.size <= 1) return current;
    selected.delete(personId);
  } else {
    selected.add(personId);
  }
  const remaining = allIds.filter((id) => selected.has(id));
  return (remaining.length === allIds.length ? "both" : remaining[0]) as T;
}

/** 保存したときに添えるひとこと */
const CHEERS = [
  "おつかれさま！",
  "今日もえらい！",
  "ちゃんと残せた！",
  "いい感じ！",
  "ナイス記録！",
];

function cheer() {
  return CHEERS[Math.floor(Math.random() * CHEERS.length)];
}

/** 作った人・食べた人の1行。選ばれている人は色付き＋✓、そうでない人は薄く */
function PeopleRow({
  icon,
  label,
  value,
  members,
  onToggle,
}: {
  icon: string;
  label: string;
  value: string;
  members: { id: string; name: string }[];
  onToggle: (memberId: string) => void;
}) {
  return (
    <div className="people-row" role="group" aria-label={`${label}人`}>
      <span className="people-row-label">
        <span aria-hidden="true">{icon}</span>
        {label}
      </span>
      <div className="people-row-items">
        {members.map((m) => {
          const on = isPersonOn(value, m.id);
          return (
            <button
              key={m.id}
              type="button"
              className={`person-pill person-${memberTone(m.id)} ${on ? "is-on" : ""}`}
              onClick={() => onToggle(m.id)}
              aria-pressed={on}
            >
              <span className="person-pill-check" aria-hidden="true">
                {on ? "✓" : ""}
              </span>
              <span className="min-w-0 truncate">{m.name}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function recordLabel(name: string, date: string, mealType: MealType) {
  return `${name}（${formatShortDate(date)} ${MEAL_TYPE_LABELS[mealType]}）`;
}

export function RecordForm({
  members,
  initial,
  defaultDate,
  defaultMealType,
  defaultCategory,
  defaultCandidateId,
  defaultCandidateName,
  sortOrder,
  returnTo,
  today: todayProp,
  home,
  quickPicks,
}: Props) {
  const router = useRouter();
  const toast = useToast();
  const afterSavePath = returnTo ?? "/records";
  /** ホームから新規記録したときは画面に留まって続けて入力できるようにする */
  const stayOnSave = !initial && !returnTo;
  const [pending, startTransition] = useTransition();
  const showError = (message: string) => toast({ message, tone: "error" });

  const today = todayProp ?? todayString();
  const initialCategory = initial?.category ?? defaultCategory ?? "home_cooked";
  const lastPeople = home?.lastPeople;

  const [date, setDate] = useState(initial?.date ?? defaultDate ?? today);
  const [mealType, setMealType] = useState<MealType>(
    initial?.mealType ?? defaultMealType ?? "dinner"
  );
  const [category, setCategory] = useState<MealCategory>(initialCategory);
  const [cookMemberId, setCookMemberId] = useState<CookMember>(
    initial?.cookMemberId ?? lastPeople?.home_cooked?.cookMemberId ?? "member_1"
  );
  const [eaters, setEaters] = useState<Eaters>(
    initial?.eaters ?? lastPeople?.[initialCategory]?.eaters ?? "both"
  );
  const [candidateId, setCandidateId] = useState(initial?.candidateId ?? defaultCandidateId ?? "");
  const [candidateName, setCandidateName] = useState(
    initial?.candidateName ?? (defaultCandidateId ? (defaultCandidateName ?? "") : "")
  );
  const [memo, setMemo] = useState(initial?.memo ?? "");
  const [showMemo, setShowMemo] = useState(Boolean(initial?.memo));
  /** 担当者を手で変えたら、種別切替で前回値に戻さない */
  const peopleTouched = useRef(Boolean(initial));

  /** ホームで夕食を選んでいるとき、その日の夕食の記録済み一覧 */
  const [dinnerRecords, setDinnerRecords] = useState<RecordWithDetails[]>([]);
  const [recordsVersion, setRecordsVersion] = useState(0);
  const showDinnerRecords = Boolean(home) && !initial && mealType === "dinner";

  useEffect(() => {
    if (!showDinnerRecords) return;
    let cancelled = false;
    getRecords({ date })
      .then((rows) => {
        if (!cancelled) setDinnerRecords(rows.filter((r) => r.mealType === "dinner"));
      })
      .catch(() => {
        if (!cancelled) setDinnerRecords([]);
      });
    return () => {
      cancelled = true;
    };
  }, [showDinnerRecords, date, recordsVersion]);

  const isToday = date === today;
  const memberIds = members.map((m) => m.id);
  const picks = quickPicks?.[category] ?? [];
  const leftover =
    home && category === "home_cooked" ? home.homeDinners[addDays(date, -1)] : undefined;

  const selectCandidate = (id: string, name: string) => {
    setCandidateId(id);
    setCandidateName(name);
  };

  const changeCategory = (next: MealCategory) => {
    if (category === next) return;
    setCategory(next);
    setCandidateId("");
    setCandidateName("");
    if (!peopleTouched.current) {
      const last = lastPeople?.[next];
      if (last) setEaters(last.eaters);
    }
  };

  const resetForNext = () => {
    setCandidateId("");
    setCandidateName("");
    setMemo("");
    setShowMemo(false);
  };

  const save = (continueEntering: boolean) => {
    if (!candidateId) {
      showError("なに食べたか選んでね");
      return;
    }
    const payload = {
      date,
      mealType,
      category,
      cookMemberId: category === "home_cooked" ? cookMemberId : null,
      eaters,
      candidateId,
      memo,
    };
    const label = recordLabel(candidateName || "記録", date, mealType);

    startTransition(async () => {
      try {
        if (initial) {
          const previous = initial;
          await updateRecord(previous.id, payload);
          router.push(afterSavePath);
          router.refresh();
          toast({
            message: `更新しました：${label}`,
            actionLabel: "元に戻す",
            onAction: async () => {
              await updateRecord(previous.id, {
                date: previous.date,
                mealType: previous.mealType,
                category: previous.category,
                cookMemberId: previous.cookMemberId,
                eaters: previous.eaters,
                candidateId: previous.candidateId,
                memo: previous.memo ?? "",
              });
              router.refresh();
              toast({ message: "元に戻しました" });
            },
          });
          return;
        }

        const created = await createRecord(payload);
        const undo = {
          actionLabel: "取り消す",
          onAction: async () => {
            await deleteRecord(created.id);
            setRecordsVersion((v) => v + 1);
            router.refresh();
            toast({ message: "取り消しました" });
          },
        };

        if (stayOnSave || continueEntering) {
          resetForNext();
          setRecordsVersion((v) => v + 1);
          toast({ message: `${cheer()} ${label}`, ...undo });
          window.scrollTo({ top: 0, behavior: "smooth" });
          if (stayOnSave && window.location.search) {
            // 通知・提案から開いたときのパラメータ（料理の指定など）を消して素のホームに戻す
            router.replace("/", { scroll: false });
          } else {
            router.refresh();
          }
        } else {
          router.push(afterSavePath);
          router.refresh();
          toast({ message: `保存しました：${label}`, ...undo });
        }
      } catch (err) {
        showError(err instanceof Error ? err.message : "保存に失敗しました");
      }
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    save(false);
  };

  const handleDelete = () => {
    if (!initial) return;
    const deleted = initial;
    startTransition(async () => {
      try {
        await deleteRecord(deleted.id);
        router.push(afterSavePath);
        router.refresh();
        toast({
          message: `削除しました：${recordLabel(deleted.candidateName, deleted.date, deleted.mealType)}`,
          actionLabel: "元に戻す",
          onAction: async () => {
            await restoreRecord(deleted);
            router.refresh();
            toast({ message: "元に戻しました" });
          },
        });
      } catch (err) {
        showError(err instanceof Error ? err.message : "削除に失敗しました");
      }
    });
  };

  const shiftDate = (delta: number) => {
    setDate(addDays(date, delta));
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-0">
      {home ? (
        <HomeStatusStrip
          home={home}
          date={date}
          mealType={mealType}
          onPick={(d, t) => {
            setDate(d);
            setMealType(t);
          }}
        />
      ) : null}

      <div
        className={`date-banner ${
          mealType === "lunch"
            ? "date-banner-lunch"
            : mealType === "dinner"
              ? "date-banner-dinner"
              : "date-banner-other"
        }`}
      >
        <button
          type="button"
          className="date-banner-btn"
          onClick={() => shiftDate(-1)}
          aria-label="前の日"
        >
          ←
        </button>
        <div className="flex min-w-0 flex-1 items-center justify-center gap-1.5">
          <label className="relative inline-flex min-w-0 cursor-pointer items-center gap-1">
            {initial && (
              <span className="kicker mb-0" aria-hidden="true">
                ✏️
              </span>
            )}
            <span className={`date-banner-date ${weekdayClass(date)}`}>
              {formatDisplayDate(date)}
            </span>
            <input
              type="date"
              className="date-banner-input absolute inset-0 cursor-pointer opacity-0"
              value={date}
              onClick={(e) => {
                try {
                  e.currentTarget.showPicker();
                } catch {
                  e.currentTarget.focus();
                }
              }}
              onChange={(e) => {
                if (e.target.value) setDate(e.target.value);
              }}
              aria-label="日付を選ぶ"
            />
          </label>
          {!isToday ? (
            <button
              type="button"
              className="badge bg-paper-elevated text-primary-dark"
              onClick={() => setDate(today)}
            >
              今日へ
            </button>
          ) : (
            <span className="badge badge-home">今日</span>
          )}
        </div>
        <button
          type="button"
          className="date-banner-btn"
          onClick={() => shiftDate(1)}
          aria-label="次の日"
        >
          →
        </button>
      </div>

      <div className="record-form-body">
        {showDinnerRecords && dinnerRecords.length > 0 && (
          <div className="dinner-recorded" aria-label="この日の夕食の記録">
            <p className="record-people-label mb-0">
              記録済み（{dinnerRecords.length}件）・追加もできます
            </p>
            <ul className="dinner-recorded-list">
              {dinnerRecords.map((r) => (
                <li key={r.id}>
                  <Link
                    href={`/records/${r.id}/edit?returnTo=${encodeURIComponent(
                      `/?date=${date}&mealType=dinner`
                    )}`}
                    className={`dinner-recorded-item ${
                      r.category === "home_cooked" ? "is-home" : "is-out"
                    }`}
                  >
                    <span aria-hidden="true">{r.category === "home_cooked" ? "🍳" : "🍽"}</span>
                    <span className="min-w-0 flex-1 truncate">{r.candidateName}</span>
                    <span className="text-xs text-muted">編集</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="record-when-where">
          <div className="seg" role="radiogroup" aria-label="自炊か外食か">
            {(
              [
                ["home_cooked", "🍳", "自炊", "seg-home"],
                ["dining_out", "🍽", "外食", "seg-out"],
              ] as const
            ).map(([value, emoji, label, tone]) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={category === value}
                className={`seg-btn ${tone} ${category === value ? "is-on" : ""}`}
                onClick={() => changeCategory(value)}
              >
                <span className="seg-btn-icon" aria-hidden="true">
                  {emoji}
                </span>
                {label}
              </button>
            ))}
          </div>
          <div className="seg" role="radiogroup" aria-label="食事の区分">
            {(
              [
                ["lunch", "☀️", "昼", "seg-lunch"],
                ["dinner", "🌙", "夕", "seg-dinner"],
                ["other", "🍴", "他", "seg-other"],
              ] as const
            ).map(([value, emoji, label, tone]) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={mealType === value}
                aria-label={MEAL_TYPE_LABELS[value]}
                className={`seg-btn ${tone} ${mealType === value ? "is-on" : ""}`}
                onClick={() => setMealType(value)}
              >
                <span className="seg-btn-icon" aria-hidden="true">
                  {emoji}
                </span>
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="record-people">
          {category === "home_cooked" && (
            <PeopleRow
              icon="🧑‍🍳"
              label="作った"
              value={cookMemberId}
              members={members}
              onToggle={(id) => {
                peopleTouched.current = true;
                const next = togglePerson(cookMemberId, id, memberIds);
                if (next === cookMemberId) toast({ message: "作った人を1人は選んでね" });
                setCookMemberId(next);
              }}
            />
          )}
          <PeopleRow
            icon="😋"
            label="食べた"
            value={eaters}
            members={members}
            onToggle={(id) => {
              peopleTouched.current = true;
              const next = togglePerson(eaters, id, memberIds);
              if (next === eaters) toast({ message: "食べた人を1人は選んでね" });
              setEaters(next);
            }}
          />
        </div>

        <div className="record-dish">
          {candidateName ? (
            <div
              className={`selected-dish ${
                category === "home_cooked" ? "selected-dish-home" : "selected-dish-out"
              }`}
            >
              <span aria-hidden="true">✓</span>
              <p className="min-w-0 flex-1 font-serif text-base font-semibold tracking-wide">
                {candidateName}
              </p>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => {
                  setCandidateId("");
                  setCandidateName("");
                }}
              >
                変更
              </button>
            </div>
          ) : (
            <p className="record-dish-question">なに食べた？</p>
          )}

          {leftover || picks.length > 0 ? (
            <div className="quick-picks" aria-label="よく使う候補">
              {leftover ? (
                <button
                  type="button"
                  className={`candidate-chip candidate-chip-home quick-pick quick-pick-leftover ${
                    candidateId === leftover.candidateId ? "candidate-chip-on" : ""
                  }`}
                  onClick={() => {
                    selectCandidate(leftover.candidateId, leftover.candidateName);
                    if (leftover.cookMemberId) setCookMemberId(leftover.cookMemberId);
                  }}
                  aria-pressed={candidateId === leftover.candidateId}
                >
                  <span aria-hidden="true">🔁</span>
                  {isToday ? "昨日" : "前日"}の残り：{leftover.candidateName}
                </button>
              ) : null}
              {picks
                .filter((p) => p.id !== leftover?.candidateId)
                .map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    className={`candidate-chip quick-pick ${
                      category === "home_cooked" ? "candidate-chip-home" : "candidate-chip-out"
                    } ${candidateId === p.id ? "candidate-chip-on" : ""}`}
                    onClick={() => selectCandidate(p.id, p.name)}
                    aria-pressed={candidateId === p.id}
                  >
                    {p.name}
                  </button>
                ))}
            </div>
          ) : null}

          <CandidatePicker
            key={category}
            category={category}
            selectedId={candidateId}
            initialSortOrder={sortOrder}
            onSelect={selectCandidate}
          />
        </div>

        {showMemo ? (
          <div>
            <div className="mb-1 flex items-center justify-between">
              <label className="record-people-label mb-0" htmlFor="record-memo">
                メモ
              </label>
              {!memo && (
                <button
                  type="button"
                  className="text-xs font-medium text-muted"
                  onClick={() => setShowMemo(false)}
                >
                  閉じる
                </button>
              )}
            </div>
            <textarea
              id="record-memo"
              className="input min-h-[64px]"
              placeholder="味の感想、お店のメモなど"
              value={memo}
              onChange={(e) => setMemo(e.target.value)}
            />
          </div>
        ) : (
          <button type="button" className="record-memo-toggle" onClick={() => setShowMemo(true)}>
            ＋ メモ
          </button>
        )}
      </div>

      <button type="submit" className="btn btn-primary record-save-fab" disabled={pending}>
        {initial ? "✓ 更新する" : "✓ 保存する"}
      </button>

      {!stayOnSave && (
        <div className="form-actions-bar">
          {!initial && (
            <button
              type="button"
              className="btn btn-success"
              disabled={pending}
              onClick={() => save(true)}
            >
              続けて入力
            </button>
          )}
          <button type="button" className="btn btn-ghost" onClick={() => router.back()}>
            キャンセル
          </button>
          {initial && (
            <button
              type="button"
              className="btn btn-danger ml-auto"
              onClick={handleDelete}
              disabled={pending}
            >
              削除
            </button>
          )}
        </div>
      )}
    </form>
  );
}
