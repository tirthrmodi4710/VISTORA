import { Suspense } from "react";
import Checkout from "@/components/booking/CheckoutLoader";
import { Header } from "@/components/home/Header";
import { requireUser } from "@/lib/session";

export default function Page({ searchParams }: PageProps<"/checkout">) {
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
async function Gate({ searchParams }: Pick<PageProps<"/checkout">, "searchParams">) {
  await requireUser("/checkout", await searchParams);
  return <Checkout />;
}
