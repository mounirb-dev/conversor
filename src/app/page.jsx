import { Backdrop } from "@/components/backdrop";
import { Converter } from "@/components/converter";
import { getConnection } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function Home({ searchParams }) {
  const [source, dest] = await Promise.all([getConnection("source"), getConnection("dest")]);
  const { auth } = await searchParams;

  return (
    <>
      <Backdrop />
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-8 px-5 py-12 sm:py-16">
        <Converter
          initialSource={source?.service ?? null}
          initialDest={dest?.service ?? null}
          authStatus={auth && auth !== "ok" ? auth : null}
        />
      </main>
    </>
  );
}
