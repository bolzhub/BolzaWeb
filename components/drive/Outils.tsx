"use client";
import { useState, type ReactNode } from "react";
import type { LigneMenu } from "./ui";
import type { Salle } from "./useSalle";

export type PropsEditeur = {
    salle: Salle;
    ecriture: boolean;
    nom: string;
    jeton?: string;
    exporte: (f: () => LigneMenu[]) => void;
    erreur: (m: string) => void;
};

export function Outil({
    titre,
    actif,
    children,
    action,
    inactif,
}: {
    titre: string;
    actif?: boolean;
    children: ReactNode;
    action: () => void;
    inactif?: boolean;
}) {
    return (
        <button
            type="button"
            title={titre}
            aria-label={titre}
            aria-pressed={actif}
            disabled={inactif}
            onMouseDown={(e) => e.preventDefault()}
            onClick={action}
            className={`flex h-8 min-w-8 shrink-0 cursor-pointer items-center justify-center rounded px-1.5 text-sm transition-colors disabled:cursor-default disabled:opacity-30 ${actif ? "bg-[#d3e3fd] text-[#041e49]" : "text-[#444746] hover:bg-black/8"}`}
        >
            {children}
        </button>
    );
}
export const Trait = () => <span className="mx-1 h-5 w-px shrink-0 bg-[#c7c7c7]" />;
export function Barre({ children }: { children: ReactNode }) {
    return (
        <div className="drive-ecran flex h-11 shrink-0 items-center gap-0.5 overflow-x-auto border-b border-[#e0e3e7] bg-[#f8fafd] px-3 [scrollbar-width:none]">
            {children}
        </div>
    );
}

const PALETTE = [
    "#000000",
    "#5f6368",
    "#bdc1c6",
    "#ffffff",
    "#c5221f",
    "#e8710a",
    "#f9ab00",
    "#188038",
    "#129eaf",
    "#1a73e8",
    "#9334e6",
    "#d01884",
    "#f4c7c3",
    "#fce8b2",
    "#b7e1cd",
    "#c6dafc",
    "#e1d5f5",
    "#fad2e4",
];
export function Couleurs({
    titre,
    valeur,
    choisit,
    children,
    vide = "Aucune",
}: {
    titre: string;
    valeur?: string;
    choisit: (c: string | null) => void;
    children: ReactNode;
    vide?: string;
}) {
    const [p, setP] = useState<DOMRect | null>(null);
    return (
        <>
            <button
                type="button"
                title={titre}
                aria-label={titre}
                onMouseDown={(e) => e.preventDefault()}
                onClick={(e) => setP(p ? null : e.currentTarget.getBoundingClientRect())}
                className="flex h-8 w-8 shrink-0 cursor-pointer flex-col items-center justify-center gap-0.5 rounded text-[#444746] hover:bg-black/8"
            >
                {children}
                <span
                    className="h-1 w-4 rounded-sm border border-black/10"
                    style={{ background: valeur ?? "transparent" }}
                />
            </button>
            {p && (
                <>
                    <div className="fixed inset-0 z-40" onPointerDown={() => setP(null)} />
                    <div
                        style={{ top: p.bottom + 6, left: Math.min(p.left, innerWidth - 216) }}
                        className="fixed z-50 w-52 rounded-xl bg-white p-3 shadow-xl ring-1 ring-black/10"
                        onMouseDown={(e) => (e.target as HTMLElement).tagName !== "INPUT" && e.preventDefault()}
                    >
                        <div className="grid grid-cols-6 gap-1.5">
                            {PALETTE.map((c) => (
                                <button
                                    key={c}
                                    type="button"
                                    title={c}
                                    aria-label={c}
                                    style={{ background: c }}
                                    className={`size-6 cursor-pointer rounded-full border border-black/15 ${valeur === c ? "ring-2 ring-[#0b57d0] ring-offset-1" : ""}`}
                                    onClick={() => {
                                        choisit(c);
                                        setP(null);
                                    }}
                                />
                            ))}
                        </div>
                        <div className="mt-3 flex items-center justify-between text-sm">
                            <button
                                type="button"
                                className="cursor-pointer rounded px-2 py-1 hover:bg-black/6"
                                onClick={() => {
                                    choisit(null);
                                    setP(null);
                                }}
                            >
                                {vide}
                            </button>
                            <label className="flex cursor-pointer items-center gap-2">
                                Autre
                                <input
                                    type="color"
                                    defaultValue={/^#[0-9a-f]{6}$/i.test(valeur ?? "") ? valeur : "#1a73e8"}
                                    onChange={(e) => choisit(e.target.value)}
                                    className="h-6 w-8 cursor-pointer"
                                />
                            </label>
                        </div>
                    </div>
                </>
            )}
        </>
    );
}
export function choisisFichier(accept: string, multiple = false): Promise<File[]> {
    return new Promise((ok) => {
        const i = document.createElement("input");
        i.type = "file";
        i.accept = accept;
        i.multiple = multiple;
        i.onchange = () => ok([...(i.files ?? [])]);
        i.oncancel = () => ok([]);
        i.click();
    });
}
