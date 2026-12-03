import { readdir } from "node:fs/promises";
import path from "node:path";

// Les dossiers du disque sont souvent renumérotés (« 9-Photoshoot » → « 8-Photoshoot ») et les noms
// venus du Mac peuvent être en Unicode décomposé. On compare donc les noms sans leur numéro « N- »
// de tête, en NFC et sans tenir compte de la casse.
export function looseSegment(name: string): string {
    return name.normalize("NFC").replace(/^\d+-/, "").toLowerCase();
}

// Clé stable d'un chemin relatif : survit aux renumérotations de dossiers
export function looseKey(relative: string): string {
    return relative.split("/").filter(Boolean).map(looseSegment).join("/");
}

// Contenu des dossiers déjà lus, gardé quelques secondes (une page lit souvent le même dossier)
const listings = new Map<string, { at: number; names: Promise<string[]> }>();
const LISTING_TTL_MS = 10_000;

function listDir(dir: string): Promise<string[]> {
    const now = Date.now();
    const hit = listings.get(dir);
    if (hit && now - hit.at < LISTING_TTL_MS) return hit.names;
    const names = readdir(dir).catch(() => [] as string[]);
    listings.set(dir, { at: now, names });
    if (listings.size > 500) {
        for (const [k, v] of listings) if (now - v.at >= LISTING_TTL_MS) listings.delete(k);
    }
    return names;
}

// Retrouve sur le disque le chemin réel correspondant à `relative` (relatif à `root`), segment par segment,
// en acceptant un numéro de dossier différent. Renvoie le chemin absolu, ou null si rien ne correspond.
export async function resolveLoose(root: string, relative: string): Promise<string | null> {
    let current = root;
    for (const segment of relative.split("/").filter(Boolean)) {
        if (segment === "." || segment === "..") return null;
        const names = await listDir(current);
        const exact = names.find((n) => n === segment);
        if (exact) {
            current = path.join(current, exact);
            continue;
        }
        const wanted = looseSegment(segment);
        const match = names.find((n) => looseSegment(n) === wanted);
        if (!match) return null;
        current = path.join(current, match);
    }
    return current;
}
