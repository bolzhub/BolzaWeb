"use client";
import type { Element } from "@/lib/drive/types";

export const u8 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
export function b64(u: Uint8Array) {
    let s = "";
    for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768));
    return btoa(s);
}
export const idCourt = () =>
    Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => (b % 36).toString(36)).join("");
export const idLong = () =>
    Array.from(crypto.getRandomValues(new Uint8Array(20)), (b) => (b % 36).toString(36)).join("");

type Param = Record<string, string | string[] | undefined>;
export function url(action: string, jeton: string | undefined, params: Param = {}) {
    const q = new URLSearchParams();
    if (jeton) q.set("p", jeton);
    for (const [k, v] of Object.entries(params)) if (v !== undefined) for (const x of [v].flat()) q.append(k, x);
    return `/api/drive/${action}?${q}`;
}
async function lit<T>(r: Response): Promise<T> {
    const d = await r.json().catch(() => null);
    if (!r.ok) throw new Error(d?.erreur ?? `Erreur ${r.status}`);
    return d as T;
}
const reseau = () => {
    throw new Error("Connexion impossible. Vérifiez le réseau.");
};
export const lis = async <T>(action: string, jeton?: string, params?: Param, signal?: AbortSignal) => {
    const r = await fetch(url(action, jeton, params), { signal, cache: "no-store" }).catch((e) => {
        if (signal?.aborted) throw e;
        return reseau();
    });
    return lit<T>(r);
};
export const fais = async <T = { ok: true }>(action: string, jeton: string | undefined, corps: unknown) =>
    lit<T>(
        await fetch(url(action, jeton), {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(corps),
        }).catch(reseau),
    );

export const lienFichier = (jeton: string | undefined, f: string, telecharger = false) =>
    url("fichier", jeton, { f, telecharger: telecharger ? "1" : undefined });
// dernier document ouvert par le propriétaire sur cet appareil (voir Reprise)
export const DERNIER = "drive-dernier";
export const lienEditeur = (jeton: string | undefined, f: string) =>
    `/drive/editer?${new URLSearchParams({ ...(jeton ? { p: jeton } : {}), f })}`;
export function telecharge(jeton: string | undefined, l: Pick<Element, "chemin" | "dossier">[]) {
    const a = document.createElement("a");
    a.href =
        l.length === 1 && !l[0].dossier
            ? lienFichier(jeton, l[0].chemin, true)
            : url("zip", jeton, { f: l.map((e) => e.chemin) });
    a.download = "";
    document.body.append(a);
    a.click();
    a.remove();
}
export function enregistreBlob(b: Blob, nom: string) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(b);
    a.download = nom;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
export const message = (e: unknown) => (e instanceof Error ? e.message : "Erreur.");

const dm = new Intl.DateTimeFormat("fr", { day: "numeric", month: "short", year: "numeric" });
const hm = new Intl.DateTimeFormat("fr", { hour: "2-digit", minute: "2-digit" });
export const dateCourte = (ms: number) =>
    new Date(ms).toDateString() === new Date().toDateString() ? hm.format(ms) : dm.format(ms);
export const dateLongue = (ms: number) => `${dm.format(ms)} à ${hm.format(ms)}`;
export function poids(o: number) {
    const u = ["o", "Ko", "Mo", "Go", "To"];
    let i = 0;
    while (o >= 1000 && i < 4) {
        o /= 1000;
        i++;
    }
    return `${o.toLocaleString("fr", { maximumFractionDigits: o < 10 && i ? 1 : 0 })} ${u[i]}`;
}

// Image réduite avant d'entrer dans un document : le document reste léger
export async function imageLegere(b: Blob, max = 1600): Promise<{ src: string; l: number; h: number }> {
    const bmp = await createImageBitmap(b).catch(() => {
        throw new Error("Cette image n'est pas lisible par le navigateur.");
    });
    const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(bmp.width * k));
    c.height = Math.max(1, Math.round(bmp.height * k));
    c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
    let src = c.toDataURL("image/webp", 0.85);
    if (!src.startsWith("data:image/webp"))
        src = c.toDataURL(b.type === "image/png" ? "image/png" : "image/jpeg", 0.85);
    return { src, l: c.width, h: c.height };
}
