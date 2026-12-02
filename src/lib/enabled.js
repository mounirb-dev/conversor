import "server-only";
import { enabledServices } from "./musicapi";
import { SERVICES } from "./services";

/** Ids de servicios aceptados por la cuenta, en el orden del catálogo. */
export async function getEnabled() {
  const ids = await enabledServices(Object.keys(SERVICES));
  return Object.keys(SERVICES).filter((id) => ids.includes(id));
}
