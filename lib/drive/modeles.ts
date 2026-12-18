import * as Y from "yjs";
import type { Format } from "./formules";

// Contenu des feuilles et présentations, en clair (import, export, visionneuse) et dans Yjs (édition à plusieurs)
export type Style = {
    g?: 1;
    i?: 1;
    s?: 1;
    b?: 1;
    c?: string;
    f?: string;
    a?: "left" | "center" | "right";
    n?: Format;
    d?: number;
    r?: 1;
};
export type FeuilleClaire = {
    nom: string;
    cellules: Record<string, string>;
    styles: Record<string, Style>;
    largeurs: Record<number, number>;
    lignes: number;
    colonnes: number;
    fige?: number;
};
export type Objet = {
    id: string;
    type: "texte" | "image" | "forme";
    x: number;
    y: number;
    w: number;
    h: number;
    z: number;
    r?: number;
    texte?: string;
    taille?: number;
    couleur?: string;
    fond?: string;
    gras?: boolean;
    ital?: boolean;
    align?: "left" | "center" | "right";
    vert?: "top" | "middle" | "bottom";
    police?: string;
    puces?: boolean;
    src?: string;
    forme?: "rect" | "rond" | "ellipse" | "triangle" | "ligne" | "fleche";
    trait?: string;
    epais?: number;
};
export type Diapo = { id: string; fond: string; notes: string; objets: Objet[] };
export const LARG = 1280,
    HAUT = 720;
export const MAX_LIGNES = 20000,
    MAX_COLONNES = 300;
let n = 0;
const graine = () => Math.random().toString(36).slice(2, 8);
export const ident = () => graine() + (n++).toString(36);

export function feuilleVide(nom: string): FeuilleClaire {
    return { nom, cellules: {}, styles: {}, largeurs: {}, lignes: 100, colonnes: 26 };
}
export function ajouteFeuille(doc: Y.Doc, f: FeuilleClaire, place?: number) {
    const m = new Y.Map<unknown>(),
        p = graine();
    const nl = Math.min(MAX_LIGNES, Math.max(100, f.lignes)),
        nc = Math.min(MAX_COLONNES, Math.max(26, f.colonnes));
    const L = Array.from({ length: nl }, (_, i) => p + i.toString(36)),
        C = Array.from({ length: nc }, (_, i) => p + i.toString(36));
    const cle = (k: string) => {
        const [l, c] = k.split(",").map(Number);
        return L[l] && C[c] ? `${L[l]}:${C[c]}` : null;
    };
    const cel = new Y.Map<string>(),
        sty = new Y.Map<Style>(),
        lar = new Y.Map<number>();
    for (const [k, v] of Object.entries(f.cellules)) if (v !== "" && cle(k)) cel.set(cle(k)!, v);
    for (const [k, v] of Object.entries(f.styles)) if (Object.keys(v).length && cle(k)) sty.set(cle(k)!, v);
    for (const [k, v] of Object.entries(f.largeurs)) if (C[Number(k)]) lar.set(C[Number(k)], v);
    m.set("id", ident());
    m.set("nom", f.nom);
    m.set("L", Y.Array.from(L));
    m.set("C", Y.Array.from(C));
    m.set("cellules", cel);
    m.set("styles", sty);
    m.set("largeurs", lar);
    m.set("fige", f.fige ?? 0);
    const a = doc.getArray<Y.Map<unknown>>("feuilles");
    a.insert(place ?? a.length, [m]);
}
export function lisFeuille(m: Y.Map<unknown>): FeuilleClaire {
    const L = (m.get("L") as Y.Array<string>).toArray(),
        C = (m.get("C") as Y.Array<string>).toArray();
    const il = new Map(L.map((x, i) => [x, i])),
        ic = new Map(C.map((x, i) => [x, i]));
    const f: FeuilleClaire = {
        nom: String(m.get("nom")),
        cellules: {},
        styles: {},
        largeurs: {},
        lignes: L.length,
        colonnes: C.length,
        fige: Number(m.get("fige") ?? 0),
    };
    const pos = (k: string) => {
        const [l, c] = k.split(":");
        return il.has(l) && ic.has(c) ? `${il.get(l)},${ic.get(c)}` : null;
    };
    (m.get("cellules") as Y.Map<string>).forEach((v, k) => pos(k) && (f.cellules[pos(k)!] = v));
    (m.get("styles") as Y.Map<Style>).forEach((v, k) => pos(k) && (f.styles[pos(k)!] = v));
    (m.get("largeurs") as Y.Map<number>).forEach((v, k) => ic.has(k) && (f.largeurs[ic.get(k)!] = v));
    return f;
}
export function classeur(l: FeuilleClaire[]) {
    const doc = new Y.Doc();
    doc.transact(() => l.forEach((f) => ajouteFeuille(doc, f)));
    return doc;
}

export function yObjet(o: Omit<Objet, "id">) {
    const m = new Y.Map<unknown>();
    for (const [k, v] of Object.entries(o))
        if (v !== undefined && k !== "id") m.set(k, k === "texte" ? new Y.Text(v as string) : v);
    return m;
}
export function yDiapo(d: Partial<Diapo>) {
    const m = new Y.Map<unknown>(),
        objets = new Y.Map<Y.Map<unknown>>();
    for (const o of d.objets ?? []) objets.set(o.id, yObjet(o));
    m.set("id", ident());
    m.set("fond", d.fond ?? "#ffffff");
    m.set("notes", new Y.Text(d.notes ?? ""));
    m.set("objets", objets);
    return m;
}
export function lisDiapo(m: Y.Map<unknown>): Diapo {
    const objets: Objet[] = [];
    (m.get("objets") as Y.Map<Y.Map<unknown>>).forEach((o, id) => objets.push({ ...(o.toJSON() as Objet), id }));
    return {
        id: String(m.get("id")),
        fond: String(m.get("fond")),
        notes: String(m.get("notes") ?? ""),
        objets: objets.sort((a, b) => a.z - b.z || (a.id < b.id ? -1 : 1)),
    };
}
export function diaporama(l: Partial<Diapo>[]) {
    const doc = new Y.Doc();
    doc.getArray("diapos").insert(0, l.map(yDiapo));
    return doc;
}
export type Disposition = "titre" | "contenu" | "colonnes" | "vide";
export function disposition(d: Disposition): Partial<Diapo> {
    const t = (o: Partial<Objet>): Objet => ({
        id: ident(),
        type: "texte",
        x: 80,
        y: 60,
        w: 1120,
        h: 110,
        z: 1,
        texte: "",
        taille: 48,
        couleur: "#202124",
        align: "left",
        vert: "middle",
        ...o,
    });
    const corps = { y: 200, h: 440, taille: 28, vert: "top" as const, puces: true, couleur: "#3c4043" };
    if (d === "titre")
        return {
            objets: [
                t({ y: 210, h: 160, taille: 72, align: "center", gras: true, vert: "bottom" }),
                t({ y: 390, h: 90, taille: 32, align: "center", couleur: "#5f6368", vert: "top", z: 2 }),
            ],
        };
    if (d === "contenu") return { objets: [t({ gras: true }), t({ ...corps, z: 2 })] };
    if (d === "colonnes")
        return { objets: [t({ gras: true }), t({ ...corps, w: 540, z: 2 }), t({ ...corps, x: 660, w: 540, z: 3 })] };
    return {};
}
// Remplace le contenu d'un Y.Text en ne touchant que la partie changée : deux personnes peuvent écrire dans le même cadre
export function majTexte(t: Y.Text, v: string) {
    const a = t.toString();
    if (a === v) return;
    let i = 0,
        j = 0;
    while (i < a.length && i < v.length && a[i] === v[i]) i++;
    while (j < a.length - i && j < v.length - i && a[a.length - 1 - j] === v[v.length - 1 - j]) j++;
    t.doc?.transact(() => {
        if (a.length - i - j) t.delete(i, a.length - i - j);
        if (v.length - i - j) t.insert(i, v.slice(i, v.length - j));
    });
}
