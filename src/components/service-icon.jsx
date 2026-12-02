import { Music2 } from "lucide-react";
import { BRAND_ICONS } from "@/lib/brand-icons";
import { SERVICES } from "@/lib/services";

/** Icono de marca real cuando existe en el set abierto; si no, un glifo musical con el color de la marca. */
export function ServiceIcon({ id, className = "size-6", color }) {
  const icon = BRAND_ICONS[id];
  const fill = color ?? SERVICES[id]?.color ?? "currentColor";
  if (!icon) return <Music2 className={className} style={{ color: fill }} aria-hidden />;
  return (
    <svg viewBox="0 0 24 24" className={className} fill={fill} role="img" aria-label={SERVICES[id].label}>
      <path d={icon.path} />
    </svg>
  );
}
