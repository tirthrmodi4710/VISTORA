import { Suspense } from "react";
import SeatExperience from "@/components/seats/SeatExperienceLoader";
import { requireUser } from "@/lib/session";

export default function Page({ searchParams }: PageProps<"/seats">) {
  return (
    <>
      <Suspense fallback={<p className="p-10 text-center">Loading…</p>}>
        <Gate searchParams={searchParams} />
      </Suspense>
    </>
  );
}

/** Signed-in visitors only. */
async function Gate({ searchParams }: Pick<PageProps<"/seats">, "searchParams">) {
  await requireUser("/seats", await searchParams);
  return <SeatExperience />;
}
