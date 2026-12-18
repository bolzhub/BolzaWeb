import crypto from "node:crypto";
import { cookies } from "next/headers";
import { DriveErreur, dansDossier, disque, exclusif, feuille, ecrisJson, joint, lisJson, parent } from "./base";
import fs from "node:fs/promises";
import type { Partage, Role } from "./types";

export const COOKIE = "drive_session";
export const DUREE = 60 * 60 * 24 * 30;

// base : dossier visible ; seul : si le partage porte sur un fichier unique
export type Acces = { role: Role; base: string; seul?: string; jeton?: string };

const cle = () => {
    const mdp = process.env.DRIVE_PASSWORD;
    const secret = process.env.DRIVE_SESSION_SECRET;
    if (!mdp || !secret || secret.length < 16) throw new DriveErreur("Accès non configuré sur le serveur.", 503);
    return `${secret}|${mdp}`;
};
const signe = (s: string) =>
    crypto
        .createHmac("sha256", cle())
        .update("drive:" + s)
        .digest("base64url");
const egal = (a: string, b: string) => {
    const h = (s: string) => crypto.createHash("sha256").update(s).digest();
    return crypto.timingSafeEqual(h(a), h(b));
};

export function nouvelleSession() {
    const fin = String(Math.floor(Date.now() / 1000) + DUREE);
    return `${fin}.${signe(fin)}`;
}
export const bonMotDePasse = (s: string) =>
    !!process.env.DRIVE_PASSWORD && !!cle() && egal(s, process.env.DRIVE_PASSWORD);

export async function estAdmin(): Promise<boolean> {
    const [fin, sig] = ((await cookies()).get(COOKIE)?.value ?? "").split(".");
    if (!fin || !sig) return false;
    try {
        return egal(sig, signe(fin)) && Number(fin) > Date.now() / 1000;
    } catch {
        return false;
    }
}

export const lisPartages = () => lisJson<Partage[]>("partages.json", []);
const valable = (p: Partage) => !p.expire || p.expire > Date.now();

export async function accesParJeton(jeton: string): Promise<Acces | null> {
    const p = (await lisPartages()).find((x) => x.jeton === jeton && valable(x));
    if (!p) return null;
    const st = await fs.stat(await disque(p.chemin)).catch(() => null);
    if (!st) return null;
    return st.isDirectory()
        ? { role: p.role, base: p.chemin, jeton }
        : { role: p.role, base: parent(p.chemin), seul: feuille(p.chemin), jeton };
}

export async function acces(jeton: string | null): Promise<Acces> {
    if (jeton) {
        const a = await accesParJeton(jeton);
        if (!a) throw new DriveErreur("Ce lien de partage n'existe plus.", 404);
        return a;
    }
    if (await estAdmin()) return { role: "admin", base: "" };
    throw new DriveErreur("Non autorisé.", 401);
}

// Chemin visible -> chemin dans le drive
export function absolu(a: Acces, rel: string): string {
    if (a.seul && rel !== a.seul) throw new DriveErreur("Chemin invalide.", 404);
    if (rel && rel.split("/").some((s) => !s || s.startsWith("."))) throw new DriveErreur("Chemin invalide.");
    return joint(a.base, rel);
}
export function relatif(a: Acces, abs: string): string | null {
    if (!dansDossier(abs, a.base)) return null;
    const r = a.base ? abs.slice(a.base.length + 1) : abs;
    return a.seul && r !== a.seul ? null : r;
}
export function exigeEcriture(a: Acces) {
    if (a.role === "lecture") throw new DriveErreur("Ce partage est en lecture seule.", 403);
}
export function exigeAdmin(a: Acces) {
    if (a.role !== "admin") throw new DriveErreur("Réservé au propriétaire.", 403);
}

export const creePartage = (chemin: string, role: Partage["role"], jours: number) =>
    exclusif(async () => {
        if (!chemin) throw new DriveErreur("Le drive entier ne se partage pas : choisissez un dossier ou un fichier.");
        if (!(await fs.stat(await disque(chemin)).catch(() => null)))
            throw new DriveErreur("Élément introuvable.", 404);
        const p: Partage = { jeton: crypto.randomBytes(18).toString("base64url"), chemin, role, cree: Date.now() };
        if (jours > 0) p.expire = Date.now() + Math.min(jours, 3650) * 864e5;
        await ecrisJson("partages.json", [...(await lisPartages()).filter(valable), p]);
        return p;
    });
export const changePartages = (f: (l: Partage[]) => Partage[]) =>
    exclusif(async () => ecrisJson("partages.json", f(await lisPartages())));
