import { Converter } from "@/components/converter";
import { getConnection } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function Home({ searchParams }) {
  const [source, dest] = await Promise.all([getConnection("source"), getConnection("dest")]);
  const { error } = await searchParams;

  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center gap-8 px-5 py-14">
      <header className="space-y-2">
        <h1 className="text-3xl font-semibold tracking-tight">Conversor de playlists</h1>
        <p className="text-sm text-muted-foreground">
          Conecta dos servicios, elige una playlist y cópiala en segundos.
        </p>
      </header>
      <Converter
        initialSource={source?.service ?? null}
        initialDest={dest?.service ?? null}
        error={error ?? null}
      />
    </main>
  );
}
