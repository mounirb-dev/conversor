// Fondo animado: manchas de color que flotan lentamente.
export function Backdrop() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      <div
        className="absolute -top-32 -left-24 size-[34rem] rounded-full opacity-40 blur-3xl"
        style={{ background: "radial-gradient(circle, #8b5cf6, transparent 65%)", animation: "blob-a 18s ease-in-out infinite" }}
      />
      <div
        className="absolute top-1/3 -right-32 size-[30rem] rounded-full opacity-35 blur-3xl"
        style={{ background: "radial-gradient(circle, #22d3ee, transparent 65%)", animation: "blob-b 22s ease-in-out infinite" }}
      />
      <div
        className="absolute -bottom-40 left-1/4 size-[32rem] rounded-full opacity-30 blur-3xl"
        style={{ background: "radial-gradient(circle, #f43f5e, transparent 65%)", animation: "blob-a 26s ease-in-out infinite reverse" }}
      />
    </div>
  );
}
