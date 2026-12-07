import { RecordForm } from "@/components/RecordForm";
import { getCandidateName, getQuickPicks } from "@/lib/actions/candidates";
import { getMembers } from "@/lib/actions/members";
import { getHomeContext } from "@/lib/actions/records";
import { getCandidateSortOrder } from "@/lib/actions/settings";
import { defaultMealTypeFor, jstNow } from "@/lib/constants";
import type { MealCategory, MealType } from "@/lib/db";

type Props = {
  searchParams: Promise<{
    date?: string;
    mealType?: string;
    category?: string;
    candidateId?: string;
    returnTo?: string;
  }>;
};

export default async function HomePage({ searchParams }: Props) {
  const params = await searchParams;
  const { date: today, hour } = jstNow();
  const [members, sortOrder, home, homePicks, outPicks, candidateName] = await Promise.all([
    getMembers(),
    getCandidateSortOrder(),
    getHomeContext(today),
    getQuickPicks("home_cooked", today),
    getQuickPicks("dining_out", today),
    params.candidateId ? getCandidateName(params.candidateId) : Promise.resolve(null),
  ]);

  // 日付の指定がない（＝今日の記録）ときだけ、時刻と今日の記録状況から区分を決める
  const defaultMealType =
    (params.mealType as MealType | undefined) ??
    (!params.date || params.date === today
      ? defaultMealTypeFor(hour, home.todayMeals)
      : undefined);

  return (
    <div className="card card-flush">
      <RecordForm
        members={members}
        defaultDate={params.date}
        defaultMealType={defaultMealType}
        defaultCategory={params.category as MealCategory | undefined}
        defaultCandidateId={candidateName ? params.candidateId : undefined}
        defaultCandidateName={candidateName ?? undefined}
        sortOrder={sortOrder}
        returnTo={params.returnTo}
        today={today}
        home={home}
        quickPicks={{ home_cooked: homePicks, dining_out: outPicks }}
      />
    </div>
  );
}
