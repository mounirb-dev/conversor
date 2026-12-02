import { Music2 } from "lucide-react";
import { BRAND_ICONS } from "@/lib/brand-icons";
import { SERVICES } from "@/lib/services";

/** Icono de marca en monocromo (hereda el color del texto). Si el set abierto no lo tiene: glifo musical. */
export function ServiceIcon({ id, className = "size-6" }) {
  const icon = BRAND_ICONS[id];
  if (!icon) return <Music2 className={className} aria-hidden />;
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" role="img" aria-label={SERVICES[id]?.label}>
      <path d={icon.path} />
    </svg>
  );
}
