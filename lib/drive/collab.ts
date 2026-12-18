import crypto from "node:crypto";
import fs from "node:fs/promises";
import fsSync from "node:fs";
import path from "node:path";
import * as Y from "yjs";
import { Awareness, applyAwarenessUpdate, encodeAwarenessUpdate, removeAwarenessStates } from "y-protocols/awareness";
import { DriveErreur, INTERNE, RACINE, dansDossier, disque, ecritAtomique } from "./base";
import { estCollab, estTexte, genreDe } from "./genres";

// Une « salle » par fichier ouvert : l'état Yjs en mémoire, envoyé à chacun par SSE, et réécrit dans le fichier.
// - documents du drive (.bdoc, .bsheet, .bslides) : l'état Yjs est dans le fichier ;
// - fichiers texte : le fichier reste du texte ordinaire, l'état Yjs est gardé à part dans .drive/etats.
type Client = {
    id: string;
    jeton?: string;
    envoie: (ev: string, donnees: unknown) => void;
    ferme: () => void;
    curseurs: Set<number>;
    chemin: (abs: string) => Promise<string | null>;
};
type Salle = {
    abs: string;
    texte: boolean;
    fin: "\n" | "\r\n";
    epoque: string;
    doc: Y.Doc;
    presence: Awareness;
    clients: Map<string, Client>;
    mtime: number;
    sale: number; // date de la première modification pas encore écrite (0 : tout est écrit)
    minuterie?: NodeJS.Timeout;
    base: Uint8Array;
    ecriture: Promise<void>;
    morte?: boolean;
};
const MAX_TEXTE = 4 * 1024 * 1024;
const MAX_ETAT = 80 * 1024 * 1024;
const G = globalThis as unknown as { __drive?: { salles: Map<string, Promise<Salle>>; pretes: Set<Salle> } };
const etatG = (G.__drive ??= { salles: new Map(), pretes: new Set() });
const { salles, pretes } = etatG;

const b64 = (u: Uint8Array) => Buffer.from(u).toString("base64");
const fichierEtat = (abs: string) => path.join(INTERNE, "etats", crypto.createHash("sha1").update(abs).digest("hex"));
const empreinte = (s: string) => crypto.createHash("sha1").update(s).digest("hex");

export function contenuInitial(type: string, etat?: string) {
    const doc = new Y.Doc();
    if (etat) {
        try {
            Y.applyUpdate(doc, Buffer.from(etat, "base64"));
        } catch {
            throw new DriveErreur("Contenu illisible.");
        }
    }
    return enveloppe(type, crypto.randomUUID(), doc);
}
const enveloppe = (type: string, epoque: string, doc: Y.Doc) =>
    JSON.stringify({ format: "bolza-drive", version: 1, type, epoque, etat: b64(Y.encodeStateAsUpdate(doc)) });

async function lisTexte(plein: string) {
    const st = await fs.stat(plein);
    if (st.size > MAX_TEXTE)
        throw new DriveErreur("Ce fichier texte est trop gros pour être modifié en ligne (4 Mo au plus).", 413);
    const brut = await fs.readFile(plein);
    let t: string;
    try {
        t = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(brut);
    } catch {
        throw new DriveErreur("Ce fichier n'est pas du texte UTF-8 : il ne peut pas être modifié en ligne.", 415);
    }
    if (t.includes("\0")) throw new DriveErreur("Ce fichier n'est pas du texte.", 415);
    const fin: Salle["fin"] = t.includes("\r\n") ? "\r\n" : "\n";
    return { t: t.replace(/\r\n?/g, "\n"), fin, mtime: st.mtimeMs };
}

async function charge(abs: string): Promise<Salle> {
    const plein = await disque(abs);
    const st = await fs.stat(plein).catch(() => null);
    if (!st?.isFile()) throw new DriveErreur("Fichier introuvable.", 404);
    const texte = !estCollab(genreDe(abs));
    if (texte && !estTexte(abs)) throw new DriveErreur("Ce type de fichier ne se modifie pas en ligne.", 415);
    const doc = new Y.Doc();
    const s: Salle = {
        abs,
        texte,
        fin: "\n",
        epoque: crypto.randomUUID(),
        doc,
        presence: new Awareness(doc),
        clients: new Map(),
        mtime: st.mtimeMs,
        sale: 0,
        ecriture: Promise.resolve(),
        base: new Uint8Array(),
    };
    if (texte) {
        const l = await lisTexte(plein);
        s.fin = l.fin;
        s.mtime = l.mtime;
        const garde = await fs.readFile(fichierEtat(abs), "utf8").then(
            (x) => JSON.parse(x),
            () => null,
        );
        if (garde?.empreinte === empreinte(l.t)) {
            s.epoque = garde.epoque;
            Y.applyUpdate(doc, Buffer.from(garde.etat, "base64"));
        } else doc.getText("texte").insert(0, l.t);
    } else {
        let j;
        try {
            j = JSON.parse(await fs.readFile(plein, "utf8"));
            if (j.format !== "bolza-drive") throw 0;
            Y.applyUpdate(doc, Buffer.from(j.etat, "base64"));
        } catch {
            throw new DriveErreur("Ce document est abîmé ou d'un autre format.", 422);
        }
        s.epoque = j.epoque;
    }
    s.base = Y.encodeStateAsUpdate(doc);
    s.presence.setLocalState(null);
    doc.on("update", (u: Uint8Array, origine: unknown) => {
        diffuse(s, "maj", b64(u), origine);
        if (origine !== "disque") salit(s);
    });
    s.presence.on("update", ({ added, updated, removed }: Record<string, number[]>, origine: unknown) => {
        const c = typeof origine === "string" ? s.clients.get(origine) : undefined;
        if (c) for (const n of added) c.curseurs.add(n);
        diffuse(s, "presence", b64(encodeAwarenessUpdate(s.presence, [...added, ...updated, ...removed])), origine);
    });
    pretes.add(s);
    return s;
}
function diffuse(s: Salle, ev: string, d: unknown, sauf?: unknown) {
    for (const c of s.clients.values()) if (c.id !== sauf) c.envoie(ev, d);
}
function salit(s: Salle) {
    const t = Date.now();
    s.sale ||= t;
    clearTimeout(s.minuterie);
    s.minuterie = setTimeout(() => void ecris(s), Math.max(0, Math.min(3000, s.sale + 15000 - t)));
}
// Différences entre deux textes, ligne par ligne : [position, longueur retirée, texte ajouté]
function ecarts(a: string, b: string): [number, number, string][] {
    const A = a.match(/[^\n]*\n|[^\n]+$/g) ?? [],
        B = b.match(/[^\n]*\n|[^\n]+$/g) ?? [],
        l = (T: string[]) => T.reduce((x, y) => x + y.length, 0);
    let d = 0,
        f = 0;
    while (d < A.length && d < B.length && A[d] === B[d]) d++;
    while (f < A.length - d && f < B.length - d && A[A.length - 1 - f] === B[B.length - 1 - f]) f++;
    const x = A.slice(d, A.length - f),
        y = B.slice(d, B.length - f),
        r: [number, number, string][] = [];
    if (!x.length && !y.length) return r;
    let pos = l(A.slice(0, d));
    if (x.length * y.length > 4e6) return [[pos, l(x), y.join("")]];
    const m = y.length + 1,
        T = new Uint32Array((x.length + 1) * m);
    for (let i = x.length - 1; i >= 0; i--)
        for (let j = y.length - 1; j >= 0; j--)
            T[i * m + j] = x[i] === y[j] ? T[(i + 1) * m + j + 1] + 1 : Math.max(T[(i + 1) * m + j], T[i * m + j + 1]);
    for (let i = 0, j = 0; i < x.length || j < y.length;) {
        if (i < x.length && j < y.length && x[i] === y[j]) {
            pos += x[i++].length;
            j++;
            continue;
        }
        let n = 0,
            t = "";
        while ((i < x.length || j < y.length) && !(i < x.length && j < y.length && x[i] === y[j])) {
            if (j >= y.length || (i < x.length && T[(i + 1) * m + j] >= T[i * m + j + 1])) n += x[i++].length;
            else t += y[j++];
        }
        r.push([pos, n, t]);
        pos += n;
    }
    return r;
}
// Le fichier a changé sur le disque pendant qu'il est ouvert : on fusionne au lieu d'écraser
async function fusionne(s: Salle, plein: string) {
    const st = await fs.stat(plein).catch(() => null);
    if (!st || Math.abs(st.mtimeMs - s.mtime) < 1) return;
    if (s.texte) {
        const { t } = await lisTexte(plein);
        // le changement est rejoué sur l'état du dernier enregistrement : Yjs le marie ensuite avec ce qui a été tapé depuis
        const d = new Y.Doc();
        Y.applyUpdate(d, s.base);
        const y = d.getText("texte"),
            avant = Y.encodeStateVector(d);
        d.transact(() => {
            for (const [pos, n, ajout] of ecarts(y.toString(), t).reverse()) {
                y.delete(pos, n);
                y.insert(pos, ajout);
            }
        });
        Y.applyUpdate(s.doc, Y.encodeStateAsUpdate(d, avant), "disque");
        s.base = Y.encodeStateAsUpdate(d);
        s.mtime = st.mtimeMs;
        d.destroy();
    } else {
        const j = JSON.parse(await fs.readFile(plein, "utf8"));
        if (j.epoque === s.epoque) Y.applyUpdate(s.doc, Buffer.from(j.etat, "base64"), "disque");
        else
            await fs.copyFile(
                plein,
                plein.replace(
                    /(\.\w+)$/,
                    ` (version du disque ${new Date().toISOString().slice(0, 16).replace(":", "h")})$1`,
                ),
            );
    }
}
function corps(s: Salle): [string, string | null] {
    if (!s.texte) return [enveloppe(genreDe(s.abs), s.epoque, s.doc), null];
    const t = s.doc.getText("texte").toString();
    return [
        t.replace(/\n/g, s.fin),
        JSON.stringify({ epoque: s.epoque, empreinte: empreinte(t), etat: b64(Y.encodeStateAsUpdate(s.doc)) }),
    ];
}
function ecris(s: Salle): Promise<void> {
    clearTimeout(s.minuterie);
    return (s.ecriture = s.ecriture.then(async () => {
        if (!s.sale || s.morte) return;
        const depuis = s.sale;
        try {
            const plein = await disque(s.abs);
            await fusionne(s, plein);
            s.sale = 0;
            const [c, etat] = corps(s),
                base = Y.encodeStateAsUpdate(s.doc);
            if (c.length > MAX_ETAT) throw new Error("document trop gros");
            if (etat) {
                await fs.mkdir(path.join(INTERNE, "etats"), { recursive: true });
                await ecritAtomique(fichierEtat(s.abs), etat);
            }
            if (s.morte) return;
            await ecritAtomique(plein, c);
            s.mtime = (await fs.stat(plein)).mtimeMs;
            s.base = base;
        } catch (e) {
            console.error("[drive] écriture", s.abs, e);
            s.sale = depuis;
            s.minuterie = setTimeout(() => void ecris(s), 15000);
            diffuse(s, "souci", "Le serveur n'arrive pas à écrire le fichier sur le disque. Il réessaie.");
        }
    }));
}
async function ferme(s: Salle) {
    await ecris(s);
    if (s.clients.size || s.sale) return;
    if (salles.has(s.abs) && (await salles.get(s.abs)) === s && !s.clients.size) salles.delete(s.abs);
    pretes.delete(s);
    s.presence.destroy();
    s.doc.destroy();
}
export async function salle(abs: string): Promise<Salle> {
    let p = salles.get(abs);
    if (!p) {
        p = charge(abs);
        salles.set(abs, p);
        p.catch(() => salles.delete(abs));
    }
    return p;
}

export async function rejoint(abs: string, c: Omit<Client, "curseurs">): Promise<() => void> {
    const s = await salle(abs);
    await fusionne(s, await disque(abs)).catch(() => {});
    const client: Client = { ...c, curseurs: new Set() };
    s.clients.get(c.id)?.ferme();
    s.clients.set(c.id, client);
    c.envoie("debut", {
        epoque: s.epoque,
        etat: b64(Y.encodeStateAsUpdate(s.doc)),
        presence: s.presence.getStates().size
            ? b64(encodeAwarenessUpdate(s.presence, [...s.presence.getStates().keys()]))
            : null,
    });
    return () => {
        if (s.clients.get(c.id) !== client) return;
        s.clients.delete(c.id);
        removeAwarenessStates(s.presence, [...client.curseurs], "depart");
        if (!s.clients.size)
            setTimeout(() => {
                if (!s.clients.size) void ferme(s);
            }, 5000);
    };
}
export async function recoit(abs: string, id: string, quoi: string, u: Uint8Array, ecriture: boolean) {
    const s = await salle(abs);
    try {
        if (quoi === "presence") applyAwarenessUpdate(s.presence, u, id);
        else if (!ecriture) throw new DriveErreur("Ce partage est en lecture seule.", 403);
        else {
            if (!s.clients.has(id)) salit(s);
            Y.applyUpdate(s.doc, u, id);
        }
    } catch (e) {
        if (e instanceof DriveErreur) throw e;
        throw new DriveErreur("Modification illisible.");
    }
    if (!s.clients.size)
        setTimeout(() => {
            if (!s.clients.size) void ferme(s);
        }, 5000);
}
export const epoqueDe = async (abs: string) => (await salle(abs)).epoque;

// Contenu à jour d'un fichier, même si la dernière frappe n'est pas encore écrite
export async function ecrisSiOuvert(abs: string) {
    for (const s of pretes) if (dansDossier(s.abs, abs)) await ecris(s);
}
export function suitSalles(de: string, vers: string) {
    for (const s of [...pretes]) {
        if (!dansDossier(s.abs, de)) continue;
        const p = salles.get(s.abs);
        salles.delete(s.abs);
        s.abs = vers + s.abs.slice(de.length);
        if (p) salles.set(s.abs, p);
        for (const c of s.clients.values()) {
            void c
                .chemin(s.abs)
                .catch(() => null)
                .then((r) => {
                    c.envoie(r === null ? "parti" : "chemin", r ?? "Ce fichier n'est plus dans le partage.");
                    if (r === null) c.ferme();
                });
        }
    }
}
export async function oublieSalles(abs: string) {
    for (const s of [...pretes]) {
        if (!dansDossier(s.abs, abs)) continue;
        await ecris(s);
        s.morte = true;
        salles.delete(s.abs);
        pretes.delete(s);
        for (const c of s.clients.values()) {
            c.envoie("parti", "Ce fichier a été mis à la corbeille.");
            c.ferme();
        }
    }
}
export function fermeJeton(jeton: string) {
    for (const s of pretes)
        for (const c of s.clients.values())
            if (c.jeton === jeton) {
                c.envoie("parti", "Le lien de partage a été supprimé.");
                c.ferme();
            }
}

// Arrêt du serveur : écriture immédiate de ce qui est encore en mémoire
const P = process as unknown as { __driveSortie?: boolean };
if (!P.__driveSortie) {
    P.__driveSortie = true;
    const vide = () => {
        for (const s of pretes) {
            if (!s.sale || s.morte) continue;
            try {
                const [c, etat] = corps(s),
                    tmp = path.join(INTERNE, `tmp-${crypto.randomUUID()}`);
                if (etat) fsSync.writeFileSync(fichierEtat(s.abs), etat);
                fsSync.writeFileSync(tmp, c);
                fsSync.renameSync(tmp, path.join(RACINE, s.abs));
                s.sale = 0;
            } catch (e) {
                console.error("[drive] arrêt", e);
            }
        }
    };
    process.on("SIGINT", vide);
    process.on("SIGTERM", vide);
    process.on("exit", vide);
}
