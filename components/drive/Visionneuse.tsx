"use client";
import { useEffect, useRef } from "react";
import TagChip from "@/components/chant/TagChip";
import { estModifiable } from "@/lib/drive/genres";
import type { Element, Role } from "@/lib/drive/types";
import { lienEditeur, lienFichier } from "./client";
import { Icone, IconeGenre } from "./icones";
import { BoutonIcone, useMenu, type LigneMenu } from "./ui";
import Vue from "./Vues";

type Props = {
    e: Element;
    l: Element[];
    jeton?: string;
    role: Role;
    tags: string[];
    va: (e: Element | null) => void;
    menu: () => LigneMenu[];
    taguer: () => void;
    partager: () => void;
    seul?: boolean;
};
export default function Visionneuse({ e, l, jeton, role, tags, va, menu: lignes, taguer, partager, seul }: Props) {
    const i = l.findIndex((x) => x.chemin === e.chemin),
        avant = l[i - 1],
        apres = l[i + 1];
    const { ouvre, menu } = useMenu();
    const doigt = useRef<{ x: number; y: number } | null>(null);
    useEffect(() => {
        const f = (k: KeyboardEvent) => {
            const c = k.target as HTMLElement;
            if (c.closest("dialog,[role=menu],video,audio,input,textarea") || document.querySelector("dialog[open]"))
                return;
            if (k.key === "Escape" && !seul) va(null);
            else if (k.key === "ArrowLeft" && avant) va(avant);
            else if (k.key === "ArrowRight" && apres) va(apres);
        };
        window.addEventListener("keydown", f);
        return () => window.removeEventListener("keydown", f);
    }, [avant, apres, va, seul]);
    return (
        <div className="fixed inset-0 z-50 flex flex-col bg-[#f8f9fa] text-[#1f1f1f]">
            <header
                data-nav-row="drive-visionneuse"
                className="flex h-14 shrink-0 items-center gap-2 border-b border-[#e0e3e7] bg-white px-2 sm:px-3"
            >
                {!seul && <BoutonIcone icone="retour" titre="Fermer" onClick={() => va(null)} />}
                <IconeGenre g={e.genre} />
                <span title={e.nom} className="trim-cap min-w-0 truncate py-1.5">
                    {e.nom}
                </span>
                <span className="flex min-w-0 shrink items-center gap-1 overflow-hidden max-sm:hidden">
                    {e.tags.slice(0, 4).map((t) => (
                        <TagChip key={t} tag={t} allTags={tags} />
                    ))}
                </span>
                <div className="ml-auto flex shrink-0 items-center">
                    {role !== "lecture" && estModifiable(e.nom) && (
                        <a
                            href={lienEditeur(jeton, e.chemin)}
                            className="mr-1 flex h-9 items-center rounded-full bg-[#0b57d0] px-4 text-sm font-medium text-white hover:bg-[#0842a0]"
                        >
                            <span className="trim-cap">Modifier</span>
                        </a>
                    )}
                    {role !== "lecture" && !seul && (
                        <BoutonIcone icone="tag" titre="Tags" onClick={taguer} className="max-sm:hidden" />
                    )}
                    {role === "admin" && (
                        <BoutonIcone icone="partage" titre="Partager" onClick={partager} className="max-sm:hidden" />
                    )}
                    <a
                        href={lienFichier(jeton, e.chemin, true)}
                        title="Télécharger"
                        aria-label="Télécharger"
                        className="flex size-9 items-center justify-center rounded-full text-[#444746] hover:bg-black/8"
                    >
                        <Icone n="telecharge" />
                    </a>
                    {!seul && <BoutonIcone icone="points" titre="Autres actions" onClick={(x) => ouvre(x, lignes())} />}
                </div>
            </header>
            <div
                className="relative min-h-0 grow"
                onTouchStart={(x) =>
                    (doigt.current =
                        x.touches.length === 1 && e.genre === "image"
                            ? { x: x.touches[0].clientX, y: x.touches[0].clientY }
                            : null)
                }
                onTouchEnd={(x) => {
                    const d = doigt.current,
                        t = x.changedTouches[0];
                    if (!d || (window.visualViewport?.scale ?? 1) > 1.05) return;
                    const dx = t.clientX - d.x;
                    if (Math.abs(dx) < 70 || Math.abs(t.clientY - d.y) > 60) return;
                    const n = dx < 0 ? apres : avant;
                    if (n) va(n);
                }}
            >
                <Vue key={e.chemin + e.modifie} e={e} jeton={jeton} />
                {avant && (
                    <BoutonIcone
                        icone="gauche"
                        titre="Précédent"
                        onClick={() => va(avant)}
                        className="!absolute top-1/2 left-2 -translate-y-1/2 bg-white/90 shadow max-sm:hidden"
                    />
                )}
                {apres && (
                    <BoutonIcone
                        icone="droite"
                        titre="Suivant"
                        onClick={() => va(apres)}
                        className="!absolute top-1/2 right-4 -translate-y-1/2 bg-white/90 shadow max-sm:hidden"
                    />
                )}
            </div>
            {menu}
        </div>
    );
}
