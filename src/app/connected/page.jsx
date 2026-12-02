"use client";

import { Suspense, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";

// Pantalla final del popup OAuth: avisa a la ventana principal y se cierra.
function Done() {
  const params = useSearchParams();
  const status = params.get("status") ?? "signin";
  const role = params.get("role") ?? "";

  useEffect(() => {
    if (window.opener && window.opener !== window) {
      window.opener.postMessage({ type: "conversor:auth", status, role }, window.location.origin);
      window.close();
    } else {
      window.location.replace(`/?auth=${encodeURIComponent(status)}`);
    }
  }, [status, role]);

  return (
    <main className="flex flex-1 items-center justify-center gap-2 text-sm text-muted-foreground">
      <Loader2 className="size-4 animate-spin" /> Volviendo a la app…
    </main>
  );
}

export default function Connected() {
  return (
    <Suspense>
      <Done />
    </Suspense>
  );
}
