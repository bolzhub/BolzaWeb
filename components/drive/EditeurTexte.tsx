"use client";
import { LanguageDescription } from "@codemirror/language";
import { languages } from "@codemirror/language-data";
import { Compartment, EditorState } from "@codemirror/state";
import { EditorView, keymap } from "@codemirror/view";
import { basicSetup } from "codemirror";
import { useEffect, useRef, useState } from "react";
import { yCollab, yUndoManagerKeymap } from "y-codemirror.next";
import * as Y from "yjs";
import { genreDe } from "@/lib/drive/genres";
import { enregistreBlob } from "./client";
import { Barre, Outil, type PropsEditeur } from "./Outils";
import { ApercuTexte } from "./Vues";

export default function EditeurTexte({ salle, ecriture, nom, exporte }: PropsEditeur) {
    const ref = useRef<HTMLDivElement>(null);
    const g = genreDe(nom),
        rendu = g === "markdown" || g === "html" || /\.svg$/i.test(nom);
    const [apercu, setApercu] = useState(false);
    const [texte, setTexte] = useState("");
    useEffect(() => {
        const y = salle.doc.getText("texte"),
            langue = new Compartment(),
            undo = new Y.UndoManager(y),
            ligne = new Compartment();
        const u = salle.presence.getLocalState()?.user;
        salle.presence.setLocalStateField("user", { ...u, colorLight: `${u?.color ?? "#555555"}33` });
        const vue = new EditorView({
            parent: ref.current!,
            state: EditorState.create({
                doc: y.toString(),
                extensions: [
                    keymap.of(yUndoManagerKeymap),
                    basicSetup,
                    langue.of([]),
                    ligne.of(EditorView.lineWrapping),
                    EditorState.readOnly.of(!ecriture),
                    EditorView.editable.of(ecriture),
                    yCollab(y, salle.presence, { undoManager: undo }),
                    EditorView.theme({
                        "&": { height: "100%", fontSize: "14px", background: "#fff", color: "#1f1f1f" },
                        ".cm-scroller": { fontFamily: "ui-monospace, Menlo, Consolas, monospace", lineHeight: "1.6" },
                        ".cm-content": { caretColor: "#000", padding: "12px 0" },
                        ".cm-gutters": { background: "#f8f9fa", color: "#80868b", border: "none" },
                        "&.cm-focused": { outline: "none" },
                    }),
                ],
            }),
        });
        void LanguageDescription.matchFilename(languages, nom)
            ?.load()
            .then((l) => vue.dom.isConnected && vue.dispatch({ effects: langue.reconfigure(l) }));
        vue.focus();
        return () => {
            vue.destroy();
            undo.destroy();
        };
    }, [salle, ecriture, nom]);
    useEffect(() => {
        if (!apercu) return;
        const y = salle.doc.getText("texte");
        let t = setTimeout(() => setTexte(y.toString()));
        const f = () => {
            clearTimeout(t);
            t = setTimeout(() => setTexte(y.toString()), 300);
        };
        y.observe(f);
        return () => {
            clearTimeout(t);
            y.unobserve(f);
        };
    }, [apercu, salle]);
    useEffect(
        () =>
            exporte(() => [
                {
                    icone: "telecharge",
                    texte: "Télécharger",
                    action: () => enregistreBlob(new Blob([salle.doc.getText("texte").toString()]), nom),
                },
            ]),
        [exporte, salle, nom],
    );
    return (
        <>
            {rendu && (
                <Barre>
                    <Outil titre="Aperçu à côté" actif={apercu} action={() => setApercu(!apercu)}>
                        Aperçu
                    </Outil>
                </Barre>
            )}
            <div className={`flex min-h-0 grow ${apercu ? "max-sm:flex-col" : ""}`}>
                <div ref={ref} className="min-h-0 min-w-0 flex-1 overflow-hidden" />
                {apercu && (
                    <div className="min-h-0 flex-1 border-[#e0e3e7] max-sm:border-t sm:border-l">
                        <ApercuTexte nom={nom} texte={texte} />
                    </div>
                )}
            </div>
        </>
    );
}
