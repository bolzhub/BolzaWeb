import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";

// Fichiers du drive : dossier ordinaire, synchronisé avec les ordinateurs par Syncthing
export const RACINE = path.resolve(
    /* turbopackIgnore: true */ process.env.DRIVE_ROOT ?? "/mnt/Bolzananas/Crafts/Workshop/Drive",
);
// Tags, partages, corbeille, envois en cours : même disque que les fichiers, mais de préférence hors du dossier synchronisé
export const INTERNE = path.resolve(
    /* turbopackIgnore: true */ process.env.DRIVE_INTERNE ?? path.join(RACINE, ".drive"),
);

export class DriveErreur extends Error {
    constructor(
        message: string,
        public status = 400,
    ) {
        super(message);
    }
}

export const segmentValide = (s: string) =>
    s.length > 0 && Buffer.byteLength(s) <= 240 && !s.startsWith(".") && !/[\u0000-\u001f\u007f/\\]/.test(s);

export function nettoieNom(brut: string): string {
    const nom = brut
        .normalize("NFC")
        .replace(/[\u0000-\u001f\u007f/\\<>:"|?*]/g, "_")
        .replace(/^[.\s]+/, "")
        .trim();
    if (!segmentValide(nom)) throw new DriveErreur("Ce nom n'est pas utilisable.");
    return nom;
}

export const parent = (rel: string) => (rel.includes("/") ? rel.slice(0, rel.lastIndexOf("/")) : "");
export const feuille = (rel: string) => rel.slice(rel.lastIndexOf("/") + 1);
export const joint = (...p: string[]) => p.filter(Boolean).join("/");
export const dansDossier = (rel: string, dossier: string) =>
    dossier === "" || rel === dossier || rel.startsWith(dossier + "/");

let racineReelle: string | null = null;
export async function prepareRacine() {
    if (racineReelle) return racineReelle;
    await fs.mkdir(RACINE, { recursive: true });
    await fs.mkdir(INTERNE, { recursive: true });
    return (racineReelle = await fs.realpath(RACINE));
}

// Chemin disque sûr : segments contrôlés, puis liens symboliques résolus (aucune sortie du drive possible)
export async function disque(rel: string): Promise<string> {
    const reelle = await prepareRacine();
    if (rel && !rel.split("/").every(segmentValide)) throw new DriveErreur("Chemin invalide.");
    const plein = path.join(RACINE, rel);
    let p = plein;
    for (;;) {
        const r = await fs.realpath(p).catch(() => null);
        if (r) {
            if (r !== reelle && !r.startsWith(reelle + path.sep)) throw new DriveErreur("Chemin invalide.");
            return plein;
        }
        const haut = path.dirname(p);
        if (haut === p) throw new DriveErreur("Chemin invalide.");
        p = haut;
    }
}

export const existe = (p: string) =>
    fs.access(p).then(
        () => true,
        () => false,
    );

let verrou: Promise<unknown> = Promise.resolve();
export function exclusif<T>(f: () => Promise<T>): Promise<T> {
    const r = verrou.then(f, f);
    verrou = r.catch(() => {});
    return r;
}

export async function ecritAtomique(cible: string, contenu: string | Buffer) {
    await prepareRacine();
    const tmp = path.join(INTERNE, `tmp-${crypto.randomUUID()}`);
    await fs.writeFile(tmp, contenu);
    await fs.rename(tmp, cible);
}

export async function lisJson<T>(nom: string, defaut: T): Promise<T> {
    try {
        return JSON.parse(await fs.readFile(path.join(INTERNE, nom), "utf8")) as T;
    } catch (e) {
        if ((e as NodeJS.ErrnoException).code === "ENOENT") return defaut;
        throw e; // fichier illisible : surtout ne pas repartir de zéro et l'écraser
    }
}
export const ecrisJson = (nom: string, v: unknown) =>
    ecritAtomique(path.join(INTERNE, nom), JSON.stringify(v, null, 1));
