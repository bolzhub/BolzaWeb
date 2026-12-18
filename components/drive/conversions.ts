"use client";
import { getSchema, type JSONContent } from "@tiptap/core";
import { DOMParser as PM } from "@tiptap/pm/model";
import { prosemirrorJSONToYDoc } from "@tiptap/y-tiptap";
import * as Y from "yjs";
import type { TypeCollab } from "@/lib/drive/genres";
import { extension, genreDe } from "@/lib/drive/genres";
import { classeur, diaporama, disposition, feuilleVide } from "@/lib/drive/modeles";
import { b64, fais, lienFichier } from "./client";
import { extensions } from "./extensions";

const etatDe = (d: Y.Doc) => b64(Y.encodeStateAsUpdate(d));
export const CHAMP_DOC = "default";
export function htmlVersJson(html: string): JSONContent {
    return PM.fromSchema(getSchema(extensions()))
        .parse(new DOMParser().parseFromString(html, "text/html").body)
        .toJSON();
}
const jsonVersDoc = (j: JSONContent) => prosemirrorJSONToYDoc(getSchema(extensions()), j, CHAMP_DOC);

export async function cree(jeton: string | undefined, type: TypeCollab, dossier: string, nom: string) {
    const doc =
        type === "tableur"
            ? classeur([feuilleVide("Feuille 1")])
            : type === "presentation"
              ? diaporama([disposition("titre")])
              : jsonVersDoc({ type: "doc", content: [{ type: "paragraph" }] });
    return (await fais<{ chemin: string }>("nouveau", jeton, { type, dossier, nom, etat: etatDe(doc) })).chemin;
}
export function cible(nom: string): TypeCollab | null {
    const g = genreDe(nom),
        e = extension(nom);
    if (g === "word" || g === "markdown" || g === "html" || ["odt", "rtf", "txt"].includes(e)) return "document";
    if (g === "excel" && ["xlsx", "xlsm", "ods", "csv", "tsv"].includes(e)) return "tableur";
    return g === "powerpoint" ? "presentation" : null;
}
const echappe = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
export const paragraphes = (s: string) =>
    s
        .split(/\r?\n/)
        .map((l) => `<p>${echappe(l)}</p>`)
        .join("");

// Copie modifiable en ligne d'un fichier bureautique ; l'original n'est pas touché
export async function convertis(jeton: string | undefined, chemin: string): Promise<string> {
    const nom = chemin.slice(chemin.lastIndexOf("/") + 1),
        dossier = chemin.slice(0, Math.max(0, chemin.lastIndexOf("/"))),
        type = cible(nom);
    if (!type) throw new Error("Ce type de fichier ne se convertit pas.");
    const r = await fetch(lienFichier(jeton, chemin));
    if (!r.ok) throw new Error("Fichier introuvable.");
    const buf = await r.arrayBuffer(),
        e = extension(nom),
        texte = () => new TextDecoder().decode(buf),
        titre = nom.replace(/\.[^.]+$/, "");
    const office = await import("@/lib/drive/office");
    let doc: Y.Doc;
    if (type === "tableur") {
        const l =
            e === "csv" || e === "tsv"
                ? [office.csvVersFeuille(texte(), "Feuille 1", e === "tsv")]
                : office.lisXlsx(new Uint8Array(buf));
        doc = classeur(l.length ? l : [feuilleVide("Feuille 1")]);
    } else if (type === "presentation") doc = diaporama(office.lisPptx(new Uint8Array(buf)));
    else {
        let html: string;
        if (e === "docx")
            html = (
                await (
                    await import("mammoth")
                ).convertToHtml({ arrayBuffer: buf }, { styleMap: ["u => u", "strike => s"] })
            ).value;
        else if (e === "odt") html = office.odtVersHtml(new Uint8Array(buf));
        else if (e === "md" || e === "markdown") html = await (await import("marked")).parse(texte());
        else if (e === "html" || e === "htm") html = texte();
        else
            html = paragraphes(
                e === "rtf" ? office.rtfVersTexte(new TextDecoder("windows-1252").decode(buf)) : texte(),
            );
        doc = jsonVersDoc(htmlVersJson(html));
    }
    return (await fais<{ chemin: string }>("nouveau", jeton, { type, dossier, nom: titre, etat: etatDe(doc) })).chemin;
}
