import { Converter } from "@/components/converter";
import { getEnabled } from "@/lib/enabled";
import { getConnection } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function Home({ searchParams }) {
  const [source, dest, services] = await Promise.all([
    getConnection("source"),
    getConnection("dest"),
    getEnabled().catch(() => null),
  ]);
  const { auth } = await searchParams;

  return (
    <>
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-8 px-5 py-12 sm:py-16">
        <Converter
          services={services}
          initialSource={source?.service ?? null}
          initialDest={dest?.service ?? null}
          authStatus={auth && auth !== "ok" ? auth : null}
        />
      </main>
    </>
  );
}
