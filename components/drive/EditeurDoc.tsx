"use client";
import Collaboration from "@tiptap/extension-collaboration";
import CollaborationCaret from "@tiptap/extension-collaboration-caret";
import { CharacterCount, Placeholder } from "@tiptap/extensions";
import { EditorContent, useEditor, useEditorState, type Editor } from "@tiptap/react";
import { useEffect, useState } from "react";
import { enregistreBlob, imageLegere, message } from "./client";
import { CHAMP_DOC } from "./conversions";
import { extensions } from "./extensions";
import { Icone } from "./icones";
import { Barre, Couleurs, Outil, Trait, choisisFichier, type PropsEditeur } from "./Outils";
import { Demande, useMenu } from "./ui";

const POLICES = ["Arial", "Georgia", "Times New Roman", "Verdana", "Courier New", "Comic Sans MS"];
const TAILLES = [8, 9, 10, 11, 12, 14, 16, 18, 24, 30, 36, 48, 60];
const BLOCS = ["Texte normal", "Titre 1", "Titre 2", "Titre 3", "Titre 4"];

async function metImages(ed: Editor, l: File[], erreur: (m: string) => void, pos?: number) {
    for (const f of l) {
        try {
            const { src, l: w } = await imageLegere(f);
            const n = { type: "image", attrs: { src, alt: f.name, width: Math.min(w, 640) } };
            if (pos === undefined) ed.chain().focus().insertContent(n).run();
            else ed.chain().insertContentAt(pos, n).run();
        } catch (e) {
            erreur(message(e));
        }
    }
}
export default function EditeurDoc(p: PropsEditeur) {
    const { salle, ecriture } = p;
    const ed = useEditor(
        {
            immediatelyRender: false,
            editable: ecriture,
            extensions: [
                ...extensions(),
                Placeholder.configure({ placeholder: "Écrivez ici…" }),
                CharacterCount,
                Collaboration.configure({ document: salle.doc, field: CHAMP_DOC }),
                CollaborationCaret.configure({
                    provider: { awareness: salle.presence },
                    user: salle.presence.getLocalState()?.user,
                }),
            ],
            editorProps: {
                attributes: { class: "drive-doc outline-none", spellcheck: "true", "aria-label": "Document" },
            },
        },
        [salle],
    );
    // l'état de la barre d'outils ne suit l'éditeur que s'il existe dès le premier rendu
    return ed && <Corps key={salle.doc.guid} {...p} ed={ed} />;
}
function Corps({ ed, ecriture, nom, exporte, erreur }: PropsEditeur & { ed: Editor }) {
    const [lien, setLien] = useState<string | null>(null);
    const { ouvre, menu } = useMenu();
    // collage et dépôt d'images
    useEffect(() => {
        if (!ecriture) return;
        ed.setOptions({
            editorProps: {
                ...ed.options.editorProps,
                handlePaste: (_v, e) => {
                    const l = [...(e.clipboardData?.files ?? [])].filter((f) => f.type.startsWith("image/"));
                    if (!l.length || e.clipboardData?.getData("text/html").includes("<p")) return false;
                    void metImages(ed, l, erreur);
                    return true;
                },
                handleDrop: (v, e) => {
                    const l = [...(e.dataTransfer?.files ?? [])].filter((f) => f.type.startsWith("image/"));
                    if (!l.length) return false;
                    e.preventDefault();
                    void metImages(ed, l, erreur, v.posAtCoords({ left: e.clientX, top: e.clientY })?.pos);
                    return true;
                },
            },
        });
    }, [ed, ecriture, erreur]);
    useEffect(() => {
        exporte(() => [
            { icone: "imprime", texte: "Imprimer ou PDF", raccourci: "Ctrl+P", action: () => window.print() },
            {
                icone: "telecharge",
                texte: "Word (.docx)",
                action: () =>
                    void import("./exportDocx")
                        .then(async (m) => enregistreBlob(await m.versDocx(ed.getJSON(), nom), nom + ".docx"))
                        .catch((e) => erreur(message(e))),
            },
            {
                icone: "telecharge",
                texte: "Page web (.html)",
                action: () =>
                    enregistreBlob(
                        new Blob(
                            [
                                `<!doctype html><html lang="fr"><meta charset="utf-8"><title>${nom.replace(/</g, "&lt;")}</title><body style="max-width:800px;margin:2rem auto;font-family:Arial">${ed.getHTML()}`,
                            ],
                            { type: "text/html" },
                        ),
                        nom + ".html",
                    ),
            },
            {
                icone: "telecharge",
                texte: "Texte (.txt)",
                action: () =>
                    enregistreBlob(
                        new Blob([ed.getText({ blockSeparator: "\n" })], { type: "text/plain" }),
                        nom + ".txt",
                    ),
            },
        ]);
    }, [ed, nom, exporte, erreur]);
    const s = useEditorState({
        editor: ed,
        selector: ({ editor: e }) => ({
            g: e.isActive("bold"),
            i: e.isActive("italic"),
            u: e.isActive("underline"),
            b: e.isActive("strike"),
            code: e.isActive("code"),
            puces: e.isActive("bulletList"),
            nums: e.isActive("orderedList"),
            taches: e.isActive("taskList"),
            cite: e.isActive("blockquote"),
            lien: e.getAttributes("link").href as string | undefined,
            estLien: e.isActive("link"),
            titre: e.isActive("heading") ? (e.getAttributes("heading").level as number) : 0,
            table: e.isActive("table"),
            al: (["center", "right", "justify"] as const).find((a) => e.isActive({ textAlign: a })) ?? "left",
            c: e.getAttributes("textStyle").color as string | undefined,
            f: e.getAttributes("highlight").color as string | undefined,
            taille: parseInt(e.getAttributes("textStyle").fontSize) || 11,
            police:
                (e.getAttributes("textStyle").fontFamily as string | undefined)?.split(",")[0].replace(/["']/g, "") ??
                "Arial",
            annule: e.can().undo(),
            refait: e.can().redo(),
            mots: e.storage.characterCount.words() as number,
        }),
    });
    const c = () => ed.chain().focus();
    const choix = "h-8 shrink-0 cursor-pointer rounded bg-transparent px-1 text-sm outline-none hover:bg-black/8";
    return (
        <>
            {ecriture && (
                <Barre>
                    <Outil titre="Annuler (Ctrl+Z)" inactif={!s.annule} action={() => c().undo().run()}>
                        <Icone n="annule" t={18} />
                    </Outil>
                    <Outil titre="Rétablir (Ctrl+Y)" inactif={!s.refait} action={() => c().redo().run()}>
                        <Icone n="refait" t={18} />
                    </Outil>
                    <Trait />
                    <select
                        aria-label="Style"
                        className={choix}
                        value={Math.min(4, s.titre)}
                        onChange={(e) =>
                            Number(e.target.value)
                                ? c()
                                      .setHeading({ level: Number(e.target.value) as 1 })
                                      .run()
                                : c().setParagraph().run()
                        }
                    >
                        {BLOCS.map((b, i) => (
                            <option key={b} value={i}>
                                {b}
                            </option>
                        ))}
                    </select>
                    <select
                        aria-label="Police"
                        className={choix}
                        value={s.police}
                        onChange={(e) => c().setFontFamily(e.target.value).run()}
                    >
                        {[...new Set([s.police, ...POLICES])].map((p) => (
                            <option key={p}>{p}</option>
                        ))}
                    </select>
                    <select
                        aria-label="Taille"
                        className={choix}
                        value={s.taille}
                        onChange={(e) =>
                            c()
                                .setFontSize(e.target.value + "pt")
                                .run()
                        }
                    >
                        {[...new Set([s.taille, ...TAILLES])]
                            .sort((a, b) => a - b)
                            .map((t) => (
                                <option key={t}>{t}</option>
                            ))}
                    </select>
                    <Trait />
                    <Outil titre="Gras (Ctrl+B)" actif={s.g} action={() => c().toggleBold().run()}>
                        <b>G</b>
                    </Outil>
                    <Outil titre="Italique (Ctrl+I)" actif={s.i} action={() => c().toggleItalic().run()}>
                        <i className="font-serif">I</i>
                    </Outil>
                    <Outil titre="Souligné (Ctrl+U)" actif={s.u} action={() => c().toggleUnderline().run()}>
                        <u>S</u>
                    </Outil>
                    <Outil titre="Barré" actif={s.b} action={() => c().toggleStrike().run()}>
                        <s>ab</s>
                    </Outil>
                    <Couleurs
                        titre="Couleur du texte"
                        valeur={s.c}
                        vide="Automatique"
                        choisit={(x) => (x ? c().setColor(x).run() : c().unsetColor().run())}
                    >
                        <span className="text-sm leading-none font-semibold">A</span>
                    </Couleurs>
                    <Couleurs
                        titre="Surlignage"
                        valeur={s.f}
                        choisit={(x) => (x ? c().setHighlight({ color: x }).run() : c().unsetHighlight().run())}
                    >
                        <Icone n="crayon" t={15} />
                    </Couleurs>
                    <Trait />
                    <Outil titre="Lien (Ctrl+K)" actif={s.estLien} action={() => setLien(s.lien ?? "")}>
                        <Icone n="lien" t={18} />
                    </Outil>
                    <Outil
                        titre="Image"
                        action={() => void choisisFichier("image/*", true).then((l) => metImages(ed, l, erreur))}
                    >
                        <Icone n="image" t={18} />
                    </Outil>
                    <button
                        type="button"
                        className={`${choix} ${s.table ? "bg-[#d3e3fd]" : ""}`}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={(e) =>
                            ouvre(
                                e,
                                s.table
                                    ? [
                                          { texte: "Ligne au-dessus", action: () => c().addRowBefore().run() },
                                          { texte: "Ligne en dessous", action: () => c().addRowAfter().run() },
                                          { texte: "Colonne à gauche", action: () => c().addColumnBefore().run() },
                                          { texte: "Colonne à droite", action: () => c().addColumnAfter().run() },
                                          "trait",
                                          {
                                              texte: "Fusionner ou séparer les cases",
                                              action: () => c().mergeOrSplit().run(),
                                          },
                                          { texte: "Ligne d'en-tête", action: () => c().toggleHeaderRow().run() },
                                          "trait",
                                          { texte: "Supprimer la ligne", action: () => c().deleteRow().run() },
                                          { texte: "Supprimer la colonne", action: () => c().deleteColumn().run() },
                                          {
                                              texte: "Supprimer le tableau",
                                              danger: true,
                                              action: () => c().deleteTable().run(),
                                          },
                                      ]
                                    : [2, 3, 4, 5, 6].map((n) => ({
                                          texte: `${n} colonnes`,
                                          action: () =>
                                              void c().insertTable({ rows: 3, cols: n, withHeaderRow: true }).run(),
                                      })),
                            )
                        }
                    >
                        Tableau ▾
                    </button>
                    <Trait />
                    {(["left", "center", "right", "justify"] as const).map((a, i) => (
                        <Outil
                            key={a}
                            titre={["À gauche", "Centré", "À droite", "Justifié"][i]}
                            actif={s.al === a}
                            action={() => c().setTextAlign(a).run()}
                        >
                            <svg
                                width="18"
                                height="18"
                                viewBox="0 0 24 24"
                                stroke="currentColor"
                                strokeWidth="1.8"
                                strokeLinecap="round"
                                fill="none"
                            >
                                <path
                                    d={
                                        [
                                            "M4 6h16M4 10h10M4 14h16M4 18h10",
                                            "M4 6h16M7 10h10M4 14h16M7 18h10",
                                            "M4 6h16M10 10h10M4 14h16M10 18h10",
                                            "M4 6h16M4 10h16M4 14h16M4 18h16",
                                        ][i]
                                    }
                                />
                            </svg>
                        </Outil>
                    ))}
                    <Trait />
                    <Outil titre="Liste à puces" actif={s.puces} action={() => c().toggleBulletList().run()}>
                        <svg
                            width="18"
                            height="18"
                            viewBox="0 0 24 24"
                            stroke="currentColor"
                            strokeWidth="1.8"
                            strokeLinecap="round"
                        >
                            <path d="M9 6h11M9 12h11M9 18h11M4.5 6v.01M4.5 12v.01M4.5 18v.01" />
                        </svg>
                    </Outil>
                    <Outil titre="Liste numérotée" actif={s.nums} action={() => c().toggleOrderedList().run()}>
                        <span className="text-xs font-semibold">1.2.</span>
                    </Outil>
                    <Outil titre="Liste de tâches" actif={s.taches} action={() => c().toggleTaskList().run()}>
                        <svg
                            width="18"
                            height="18"
                            viewBox="0 0 24 24"
                            stroke="currentColor"
                            strokeWidth="1.8"
                            strokeLinecap="round"
                            fill="none"
                        >
                            <path d="M4 5h6v6H4zM5.5 8l1.2 1.2L9 6.8M14 8h6M4 14h6v6H4zM14 17h6" />
                        </svg>
                    </Outil>
                    <Outil titre="Citation" actif={s.cite} action={() => c().toggleBlockquote().run()}>
                        <span className="text-lg leading-none font-bold">”</span>
                    </Outil>
                    <Outil titre="Code" actif={s.code} action={() => c().toggleCode().run()}>
                        <span className="font-mono text-xs">{"<>"}</span>
                    </Outil>
                    <Outil titre="Trait de séparation" action={() => c().setHorizontalRule().run()}>
                        —
                    </Outil>
                    <Outil titre="Effacer la mise en forme" action={() => c().unsetAllMarks().clearNodes().run()}>
                        <span className="line-through decoration-2">T</span>
                    </Outil>
                </Barre>
            )}
            <div
                className="drive-feuille grow overflow-y-auto bg-[#f8f9fa] sm:p-6"
                onKeyDown={(e) => {
                    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k" && ecriture) {
                        e.preventDefault();
                        setLien(s.lien ?? "");
                    }
                }}
                onClick={(e) => e.target === e.currentTarget && ed.commands.focus("end")}
            >
                <EditorContent
                    editor={ed}
                    className="drive-papier mx-auto min-h-full max-w-[816px] bg-white px-5 py-6 sm:min-h-[1056px] sm:px-20 sm:py-18 sm:shadow-[0_1px_3px_rgba(60,64,67,.3)]"
                />
            </div>
            <div className="drive-ecran flex h-7 shrink-0 items-center justify-end border-t border-[#e0e3e7] bg-white px-4 text-xs text-[#5f6368]">
                {s.mots.toLocaleString("fr")} mot{s.mots > 1 ? "s" : ""}
            </div>
            {lien !== null && (
                <Demande
                    titre="Lien"
                    valeur={lien}
                    ok="Appliquer"
                    ferme={() => setLien(null)}
                    indice="Écrivez « - » pour retirer le lien."
                    valider={async (v) => {
                        if (v === "-") return void c().extendMarkRange("link").unsetLink().run();
                        const href = /^(https?:|mailto:|tel:)/i.test(v)
                            ? v
                            : v.includes("@") && !v.includes("/")
                              ? "mailto:" + v
                              : "https://" + v;
                        if (ed.state.selection.empty && !s.estLien)
                            c()
                                .insertContent({ type: "text", text: v, marks: [{ type: "link", attrs: { href } }] })
                                .run();
                        else c().extendMarkRange("link").setLink({ href }).run();
                    }}
                />
            )}
            {menu}
        </>
    );
}
