import { offlineHelper, type Partner } from "./partner.ts";
import { simulatedPartner } from "./simulated/partner.ts";
/** Partners that run on this computer. Paid models live in ./text and are off unless the creator turns them on. */
export const localPartners: Partner[] = [simulatedPartner, offlineHelper];
export const localPartner = (id: string) => localPartners.find(p => p.info.id === id) ?? null;
