import crypto from "node:crypto";
import fs from "node:fs/promises";
import type { Dirent } from "node:fs";
import path from "node:path";
import type { Acces } from "./acces";
import { lisPartages, relatif } from "./acces";
import {
    DriveErreur,
    INTERNE,
    RACINE,
    dansDossier,
    disque,
    ecrisJson,
    exclusif,
    existe,
    feuille,
    joint,
    lisJson,
    nettoieNom,
    parent,
} from "./base";
import { genreDe } from "./genres";
import { oublieSalles, suitSalles } from "./collab";
import type { Element, Liste, Partage, Supprime } from "./types";

/* ---------- Tags ---------- */
// i : numéro du fichier sur le disque, pour retrouver ses tags s'il est déplacé hors du site
type Marque = { t: string[]; i?: number };
type Tags = { tags: string[]; ordre: string[]; elements: Record<string, Marque> };
const lisTags = async () => {
    const v = await lisJson<Tags>("tags.json", { tags: [], ordre: [], elements: {} });
    v.elements = Object.assign(Object.create(null), v.elements);
    return v;
};
const ordreDe = (s: Tags) => [...new Set([...s.ordre.filter((t) => s.tags.includes(t)), ...s.tags])];
function propreTag(brut: unknown) {
    const t =
        typeof brut === "string"
            ? brut
                  .normalize("NFC")
                  .replace(/[\u0000-\u001f\u007f]/g, "")
                  .replace(/\s+/g, " ")
                  .trim()
            : "";
    if (!t || t.length > 40) throw new DriveErreur("Nom de tag invalide (40 caractères au plus).");
    return t;
}
const memeTag = (a: string, b: string) => a.toLocaleLowerCase("fr") === b.toLocaleLowerCase("fr");

export const metTags = (chemins: string[], ajoute: unknown[], retire: unknown[]) =>
    exclusif(async () => {
        const s = await lisTags();
        const plus = ajoute.map(propreTag).map((t) => {
            const deja = s.tags.find((x) => memeTag(x, t));
            if (!deja) {
                if (s.tags.length >= 300) throw new DriveErreur("Trop de tags.");
                s.tags.push(t);
            }
            return deja ?? t;
        });
        const moins = retire.map(String);
        for (const c of chemins) {
            const st = await fs.stat(await disque(c)).catch(() => null);
            if (!st) throw new DriveErreur("Élément introuvable.", 404);
            const t = [
                ...new Set([...(s.elements[c]?.t ?? []).filter((x) => !moins.some((m) => memeTag(m, x))), ...plus]),
            ];
            if (t.length) s.elements[c] = { t, i: st.ino };
            else delete s.elements[c];
        }
        await ecrisJson("tags.json", s);
    });
export const ordonneTags = (ordre: unknown) =>
    exclusif(async () => {
        const s = await lisTags();
        s.ordre = Array.isArray(ordre) ? ordre.filter((t): t is string => s.tags.includes(t as string)) : s.ordre;
        await ecrisJson("tags.json", s);
    });
export const renommeTag = (ancien: string, nouveau: string | null) =>
    exclusif(async () => {
        const s = await lisTags();
        if (!s.tags.includes(ancien)) throw new DriveErreur("Tag introuvable.", 404);
        const n = nouveau === null ? null : propreTag(nouveau);
        if (n && s.tags.some((t) => t !== ancien && memeTag(t, n))) throw new DriveErreur("Ce tag existe déjà.", 409);
        const f = (l: string[]) => l.flatMap((t) => (t === ancien ? (n ? [n] : []) : [t]));
        s.tags = f(s.tags);
        s.ordre = f(s.ordre);
        for (const [c, m] of Object.entries(s.elements)) {
            m.t = f(m.t);
            if (!m.t.length) delete s.elements[c];
        }
        await ecrisJson("tags.json", s);
    });

/* ---------- Listes ---------- */
const tri = new Intl.Collator("fr", { numeric: true, sensitivity: "base" });
const trie = (l: Element[]) => l.sort((a, b) => Number(b.dossier) - Number(a.dossier) || tri.compare(a.nom, b.nom));

async function parLots<T, R>(l: T[], f: (x: T) => Promise<R>, n = 24): Promise<R[]> {
    const r: R[] = new Array(l.length);
    let i = 0;
    await Promise.all(
        Array.from({ length: Math.min(n, l.length) }, async () => {
            while (i < l.length) {
                const k = i++;
                r[k] = await f(l[k]);
            }
        }),
    );
    return r;
}

type Brut = { abs: string; dossier: boolean; taille: number; modifie: number; ino: number };
const visibles = (l: Dirent[]) => l.filter((e) => !e.name.startsWith(".") && (e.isFile() || e.isDirectory()));
async function lisDossier(abs: string): Promise<Brut[]> {
    const plein = await disque(abs);
    const l = await fs.readdir(plein, { withFileTypes: true }).catch(() => {
        throw new DriveErreur("Dossier introuvable.", 404);
    });
    const r = await parLots(visibles(l), async (e) => {
        const st = await fs.stat(path.join(plein, e.name)).catch(() => null);
        return (
            st && {
                abs: joint(abs, e.name),
                dossier: st.isDirectory(),
                taille: st.isDirectory() ? 0 : st.size,
                modifie: st.mtimeMs,
                ino: st.ino,
            }
        );
    });
    return r.filter((x): x is Brut => !!x);
}
const MAX_PARCOURS = 40000;
export async function parcours(abs: string): Promise<Brut[]> {
    const tout: Brut[] = [];
    const file = [abs];
    while (file.length && tout.length < MAX_PARCOURS) {
        const l = await lisDossier(file.shift()!).catch(() => [] as Brut[]);
        tout.push(...l);
        file.push(...l.filter((e) => e.dossier).map((e) => e.abs));
    }
    return tout;
}
// Fichiers déplacés depuis un ordinateur : leurs tags les suivent grâce au numéro de fichier
async function rattache(tout: Brut[]) {
    const ici = new Set(tout.map((e) => e.abs));
    const s = await lisTags();
    if (!Object.keys(s.elements).some((c) => !ici.has(c))) return;
    const parIno = new Map(tout.map((e) => [e.ino, e.abs]));
    await exclusif(async () => {
        const s = await lisTags();
        let change = false;
        for (const [c, m] of Object.entries(s.elements)) {
            const ou = !ici.has(c) && m.i ? parIno.get(m.i) : undefined;
            if (!ou || s.elements[ou] || (await existe(path.join(RACINE, c)))) continue;
            s.elements[ou] = m;
            delete s.elements[c];
            change = true;
        }
        if (change) await ecrisJson("tags.json", s);
    });
}

const habille =
    (a: Acces, s: Tags, p: Partage[]) =>
    (b: Brut): Element => {
        const nom = feuille(b.abs);
        const e: Element = {
            nom,
            chemin: relatif(a, b.abs) ?? nom,
            dossier: b.dossier,
            genre: b.dossier ? "dossier" : genreDe(nom),
            taille: b.taille,
            modifie: b.modifie,
            tags: s.elements[b.abs]?.t ?? [],
        };
        if (a.role === "admin" && p.some((x) => x.chemin === b.abs && (!x.expire || x.expire > Date.now())))
            e.partage = true;
        return e;
    };
// Un invité ne voit que les tags utilisés dans ce qui lui est partagé
function entete(a: Acces, s: Tags): Omit<Liste, "elements"> {
    const vus =
        a.role === "admin"
            ? null
            : new Set(
                  Object.entries(s.elements)
                      .filter(([c]) => relatif(a, c) !== null)
                      .flatMap(([, m]) => m.t),
              );
    const f = (l: string[]) => (vus ? l.filter((t) => vus.has(t)) : l);
    return {
        tags: f(s.tags),
        ordre: f(ordreDe(s)),
        role: a.role,
        titre: a.jeton ? (a.seul ?? feuille(a.base)) : "Mon Drive",
        seul: !!a.seul,
    };
}
export async function liste(a: Acces, abs: string): Promise<Liste> {
    const [s, p] = [await lisTags(), await lisPartages()];
    const bruts = a.seul ? (await lisDossier(a.base)).filter((b) => feuille(b.abs) === a.seul) : await lisDossier(abs);
    const el = bruts.map(habille(a, s, p));
    await parLots(el, async (e) => {
        if (!e.dossier) return;
        const l = await fs.readdir(path.join(RACINE, a.base, e.chemin), { withFileTypes: true }).catch(() => []);
        e.nombre = visibles(l).length;
    });
    return { ...entete(a, s), elements: trie(el) };
}
const plat = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
export async function recherche(a: Acces, q: string, tags: string[], mode: string): Promise<Liste> {
    if (a.seul) return liste(a, a.base);
    const tout = await parcours(a.base);
    if (a.role === "admin") await rattache(tout);
    const [s, p] = [await lisTags(), await lisPartages()];
    const mots = plat(q).split(/\s+/).filter(Boolean);
    let el = tout.map(habille(a, s, p));
    if (mode === "recents")
        el = el
            .filter((e) => !e.dossier)
            .sort((x, y) => y.modifie - x.modifie)
            .slice(0, 80);
    else if (mode === "partages") el = trie(el.filter((e) => e.partage));
    else
        el = trie(
            el.filter(
                (e) =>
                    tags.every((t) => e.tags.includes(t)) &&
                    mots.every((m) => plat(e.nom).includes(m) || e.tags.some((t) => plat(t).includes(m))),
            ),
        );
    return { ...entete(a, s), elements: el.slice(0, 1000), tronque: el.length > 1000 || tout.length >= MAX_PARCOURS };
}

/* ---------- Modifications ---------- */
export async function nomLibre(dossier: string, nom: string): Promise<string> {
    const pt = nom.lastIndexOf(".");
    const [base, ext] = pt > 0 ? [nom.slice(0, pt), nom.slice(pt)] : [nom, ""];
    let n = nom;
    for (let i = 1; await existe(path.join(dossier, n)); i++) n = `${base} (${i})${ext}`;
    return n;
}
// Tags, partages et documents ouverts suivent l'élément déplacé
async function suit(de: string, vers: string) {
    const f = (c: string) => (dansDossier(c, de) ? vers + c.slice(de.length) : c);
    const s = await lisTags();
    if (Object.keys(s.elements).some((c) => dansDossier(c, de))) {
        s.elements = Object.fromEntries(Object.entries(s.elements).map(([c, m]) => [f(c), m]));
        await ecrisJson("tags.json", s);
    }
    const p = await lisPartages();
    if (p.some((x) => dansDossier(x.chemin, de)))
        await ecrisJson(
            "partages.json",
            p.map((x) => ({ ...x, chemin: f(x.chemin) })),
        );
    suitSalles(de, vers);
}
async function deplaceDisque(de: string, vers: string) {
    const [a, b] = [await disque(de), await disque(vers)];
    const [sa, sb] = [await fs.lstat(a).catch(() => null), await fs.lstat(b).catch(() => null)];
    if (!sa) throw new DriveErreur("Élément introuvable.", 404);
    if (sb && sb.ino !== sa.ino) throw new DriveErreur(`« ${feuille(vers)} » existe déjà à cet endroit.`, 409);
    if (sa.isDirectory() && vers !== de && dansDossier(vers, de))
        throw new DriveErreur("Un dossier ne peut pas aller dans lui-même.");
    await fs.rename(a, b);
    await suit(de, vers);
}
export const renomme = (abs: string, brut: string) =>
    exclusif(async () => {
        const vers = joint(parent(abs), nettoieNom(brut));
        if (vers !== abs) await deplaceDisque(abs, vers);
        return vers;
    });
export const deplace = (l: string[], dossier: string) =>
    exclusif(async () => {
        const st = await fs.stat(await disque(dossier)).catch(() => null);
        if (!st?.isDirectory()) throw new DriveErreur("Dossier introuvable.", 404);
        for (const de of l) if (parent(de) !== dossier) await deplaceDisque(de, joint(dossier, feuille(de)));
    });
export const copie = (l: string[]) =>
    exclusif(async () => {
        for (const de of l) {
            const src = await disque(de),
                dir = path.dirname(src),
                nom = feuille(de),
                pt = nom.lastIndexOf(".");
            const st = await fs.stat(src).catch(() => null);
            if (!st) throw new DriveErreur("Élément introuvable.", 404);
            const n = await nomLibre(
                dir,
                pt > 0 && !st.isDirectory() ? `${nom.slice(0, pt)} - copie${nom.slice(pt)}` : `${nom} - copie`,
            );
            await fs.cp(src, path.join(dir, n), {
                recursive: true,
                errorOnExist: true,
                force: false,
                filter: (p) => !path.basename(p).startsWith("."),
            });
        }
    });
export const creeDossier = (abs: string, brut: string) =>
    exclusif(async () => {
        const nom = nettoieNom(brut),
            cible = joint(abs, nom);
        await fs.mkdir(await disque(cible)).catch((e: NodeJS.ErrnoException) => {
            if (e.code === "EEXIST") throw new DriveErreur("Ce dossier existe déjà.", 409);
            if (e.code === "ENOENT") throw new DriveErreur("Dossier introuvable.", 404);
            throw e;
        });
        return cible;
    });
export const creeFichier = (abs: string, brut: string, contenu: string) =>
    exclusif(async () => {
        const dir = await disque(abs);
        if (!(await fs.stat(dir).catch(() => null))?.isDirectory()) throw new DriveErreur("Dossier introuvable.", 404);
        const nom = await nomLibre(dir, nettoieNom(brut));
        await fs.writeFile(path.join(dir, nom), contenu, { flag: "wx" });
        return joint(abs, nom);
    });

/* ---------- Corbeille ---------- */
const CORBEILLE = path.join(INTERNE, "corbeille");
const JOURS = 30;
type Fiche = Omit<Supprime, "id"> & { marques: Record<string, Marque> };
const idValide = (id: string) => /^[\w-]{10,80}$/.test(id);

export const supprime = (l: string[]) =>
    exclusif(async () => {
        await purge(JOURS).catch((e) => console.error("[drive] purge", e));
        const ids: string[] = [];
        for (const abs of l) {
            const src = await disque(abs),
                st = await fs.stat(src).catch(() => null);
            if (!st) throw new DriveErreur("Élément introuvable.", 404);
            await oublieSalles(abs);
            const s = await lisTags(),
                id = `${Date.now()}-${crypto.randomUUID().slice(0, 8)}`,
                dir = path.join(CORBEILLE, id);
            const marques = Object.fromEntries(
                Object.entries(s.elements)
                    .filter(([c]) => dansDossier(c, abs))
                    .map(([c, m]) => [c.slice(abs.length), m]),
            );
            const fiche: Fiche = {
                nom: feuille(abs),
                origine: parent(abs),
                date: Date.now(),
                dossier: st.isDirectory(),
                taille: st.isDirectory() ? 0 : st.size,
                marques,
            };
            await fs.mkdir(dir, { recursive: true });
            await fs.writeFile(path.join(dir, "fiche.json"), JSON.stringify(fiche));
            await fs.rename(src, path.join(dir, "contenu"));
            ids.push(id);
            for (const c of Object.keys(s.elements)) if (dansDossier(c, abs)) delete s.elements[c];
            await ecrisJson("tags.json", s);
            const p = await lisPartages();
            if (p.some((x) => dansDossier(x.chemin, abs)))
                await ecrisJson(
                    "partages.json",
                    p.filter((x) => !dansDossier(x.chemin, abs)),
                );
        }
        return ids;
    });
async function purge(jours: number) {
    for (const id of await fs.readdir(CORBEILLE).catch(() => [] as string[]))
        if (idValide(id) && Number(id.split("-")[0]) < Date.now() - jours * 864e5)
            await fs.rm(path.join(CORBEILLE, id), { recursive: true, force: true });
}
const fiche = async (id: string) =>
    JSON.parse(await fs.readFile(path.join(CORBEILLE, id, "fiche.json"), "utf8")) as Fiche;
export async function corbeille(): Promise<Supprime[]> {
    const l = await Promise.all(
        (await fs.readdir(CORBEILLE).catch(() => [] as string[])).filter(idValide).map(async (id) => {
            const f = await fiche(id).catch(() => null);
            return f && { id, nom: f.nom, origine: f.origine, date: f.date, dossier: f.dossier, taille: f.taille };
        }),
    );
    return l.filter((x): x is Supprime => !!x).sort((a, b) => b.date - a.date);
}
export const restaure = (ids: string[]) =>
    exclusif(async () => {
        for (const id of ids) {
            if (!idValide(id)) throw new DriveErreur("Élément introuvable.", 404);
            const f = await fiche(id).catch(() => {
                throw new DriveErreur("Élément introuvable.", 404);
            });
            const la = (await fs.stat(await disque(f.origine)).catch(() => null))?.isDirectory() ? f.origine : "";
            const dir = await disque(la),
                abs = joint(la, await nomLibre(dir, f.nom));
            await fs.rename(path.join(CORBEILLE, id, "contenu"), await disque(abs));
            await fs.rm(path.join(CORBEILLE, id), { recursive: true, force: true });
            const s = await lisTags();
            for (const [c, m] of Object.entries(f.marques)) {
                m.t = m.t.filter((t) => s.tags.includes(t));
                if (m.t.length) s.elements[abs + c] = m;
            }
            await ecrisJson("tags.json", s);
        }
    });
export const efface = (ids: string[]) =>
    exclusif(async () => {
        for (const id of ids) if (idValide(id)) await fs.rm(path.join(CORBEILLE, id), { recursive: true, force: true });
    });
