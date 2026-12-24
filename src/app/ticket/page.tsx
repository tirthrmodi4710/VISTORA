import { Suspense } from "react";
import Ticket from "@/components/booking/TicketLoader";
import { Header } from "@/components/home/Header";
import { requireUser } from "@/lib/session";

export default function Page({ searchParams }: PageProps<"/ticket">) {
  return (
    <>
      <div className="print:hidden">
        <Header />
      </div>
      <Suspense fallback={<p className="p-10 text-center">Loading…</p>}>
        <Gate searchParams={searchParams} />
      </Suspense>
    </>
  );
}

/** Signed-in visitors only. */
async function Gate({ searchParams }: Pick<PageProps<"/ticket">, "searchParams">) {
  await requireUser("/ticket", await searchParams);
  return <Ticket />;
}
