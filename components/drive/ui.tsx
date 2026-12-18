"use client";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Icone, type NomIcone } from "./icones";

export function Bouton({
    icone,
    children,
    plein,
    danger,
    ...p
}: { icone?: NomIcone; plein?: boolean; danger?: boolean } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
    const c = danger
        ? "bg-[#c5221f] text-white hover:bg-[#a50e0e]"
        : plein
          ? "bg-[#0b57d0] text-white hover:bg-[#0842a0]"
          : "text-[#0b57d0] hover:bg-[#0b57d0]/8";
    return (
        <button
            type="button"
            {...p}
            className={`inline-flex h-9 cursor-pointer items-center justify-center gap-2 rounded-full px-4 text-sm font-medium transition-colors disabled:cursor-default disabled:opacity-45 ${c} ${p.className ?? ""}`}
        >
            {icone && <Icone n={icone} t={18} />}
            {children}
        </button>
    );
}
export function BoutonIcone({
    icone,
    titre,
    actif,
    t = 20,
    ...p
}: { icone: NomIcone; titre: string; actif?: boolean; t?: number } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
    return (
        <button
            type="button"
            title={titre}
            aria-label={titre}
            {...p}
            className={`flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-full transition-colors hover:bg-black/8 disabled:cursor-default disabled:opacity-35 ${actif ? "bg-[#c2e7ff] text-[#001d35]" : "text-[#444746]"} ${p.className ?? ""}`}
        >
            <Icone n={icone} t={t} />
        </button>
    );
}

export function Fenetre({
    titre,
    ferme,
    children,
    large,
}: {
    titre: string;
    ferme: () => void;
    children: ReactNode;
    large?: boolean;
}) {
    const ref = useRef<HTMLDialogElement>(null);
    useEffect(() => {
        const d = ref.current!;
        if (!d.open) d.showModal();
        // le navigateur vise sinon la croix de fermeture
        const c = d.querySelector<HTMLElement>(
            "input:not([type=checkbox]):not([type=radio]):not([readonly]), textarea",
        );
        if (c && document.activeElement !== c && !(document.activeElement instanceof HTMLInputElement)) c.focus();
    }, []);
    return createPortal(
        <dialog
            ref={ref}
            onCancel={(e) => {
                e.preventDefault();
                ferme();
            }}
            onKeyDown={(e) => e.stopPropagation()}
            onPointerDown={(e) => e.target === ref.current && ferme()}
            className={`drive-clair m-auto w-[calc(100vw-2rem)] rounded-3xl bg-white p-0 text-[#1f1f1f] shadow-2xl backdrop:bg-black/40 ${large ? "max-w-xl" : "max-w-md"}`}
        >
            <div className="flex max-h-[85dvh] flex-col p-6">
                <div className="mb-4 flex items-start justify-between gap-3">
                    <h2 className="text-xl break-words">{titre}</h2>
                    <BoutonIcone icone="croix" titre="Fermer" onClick={ferme} className="-mt-1 -mr-2" />
                </div>
                <div className="min-h-0 overflow-y-auto">{children}</div>
            </div>
        </dialog>,
        document.body,
    );
}
export const champ =
    "w-full rounded-lg border border-[#747775] bg-white px-3 py-2 text-base outline-none focus:border-[#0b57d0] focus:ring-1 focus:ring-[#0b57d0]";

export function Demande({
    titre,
    valeur = "",
    ok,
    valider,
    ferme,
    selection,
    indice,
}: {
    titre: string;
    valeur?: string;
    ok: string;
    valider: (v: string) => Promise<unknown>;
    ferme: () => void;
    selection?: number;
    indice?: string;
}) {
    const [v, setV] = useState(valeur);
    const [err, setErr] = useState("");
    const [occupe, setOccupe] = useState(false);
    const ref = useRef<HTMLInputElement>(null);
    useEffect(() => {
        const t = setTimeout(() => {
            ref.current?.focus();
            ref.current?.setSelectionRange(0, selection ?? valeur.length);
        });
        return () => clearTimeout(t);
    }, [selection, valeur.length]);
    return (
        <Fenetre titre={titre} ferme={ferme}>
            <form
                className="space-y-4 p-0.5"
                onSubmit={async (e) => {
                    e.preventDefault();
                    if (!v.trim() || occupe) return;
                    setOccupe(true);
                    try {
                        await valider(v.trim());
                        ferme();
                    } catch (x) {
                        setErr(x instanceof Error ? x.message : "Erreur.");
                        setOccupe(false);
                    }
                }}
            >
                <input
                    ref={ref}
                    value={v}
                    onChange={(e) => setV(e.target.value)}
                    className={champ}
                    aria-label={titre}
                />
                {indice && <p className="text-sm text-[#444746]">{indice}</p>}
                {err && <p className="text-sm text-[#b3261e]">{err}</p>}
                <div className="flex justify-end gap-1">
                    <Bouton onClick={ferme}>Annuler</Bouton>
                    <Bouton type="submit" plein disabled={!v.trim() || occupe}>
                        {ok}
                    </Bouton>
                </div>
            </form>
        </Fenetre>
    );
}

export type LigneMenu =
    | {
          icone?: NomIcone | ReactNode;
          texte: string;
          raccourci?: string;
          action: () => void;
          danger?: boolean;
          actif?: boolean;
      }
    | "trait"
    | ""
    | false
    | null
    | undefined;
export function Menu({ x, y, lignes, ferme }: { x: number; y: number; lignes: LigneMenu[]; ferme: () => void }) {
    const ref = useRef<HTMLDivElement>(null);
    const [pos, setPos] = useState({ left: x, top: y, visible: false });
    useLayoutEffect(() => {
        const r = ref.current!.getBoundingClientRect();
        setPos({
            left: Math.max(8, Math.min(x, innerWidth - r.width - 8)),
            top: Math.max(8, Math.min(y, innerHeight - r.height - 8)),
            visible: true,
        });
        ref.current!.querySelector<HTMLElement>("button")?.focus();
    }, [x, y]);
    useEffect(() => {
        const f = (e: Event) => {
            if (!ref.current?.contains(e.target as Node)) ferme();
        };
        window.addEventListener("pointerdown", f, true);
        window.addEventListener("blur", ferme);
        return () => {
            window.removeEventListener("pointerdown", f, true);
            window.removeEventListener("blur", ferme);
        };
    }, [ferme]);
    return createPortal(
        <div
            ref={ref}
            role="menu"
            onContextMenu={(e) => e.preventDefault()}
            onKeyDown={(e) => {
                e.stopPropagation();
                if (e.key === "Escape") ferme();
                if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
                e.preventDefault();
                const l = [...ref.current!.querySelectorAll<HTMLElement>("button")];
                l[
                    (l.indexOf(document.activeElement as HTMLElement) + (e.key === "ArrowDown" ? 1 : -1) + l.length) %
                        l.length
                ]?.focus();
            }}
            style={{ left: pos.left, top: pos.top, visibility: pos.visible ? "visible" : "hidden" }}
            className="drive-clair fixed z-[70] max-h-[80dvh] min-w-56 overflow-y-auto rounded-xl bg-white py-2 text-sm text-[#1f1f1f] shadow-[0_2px_6px_2px_rgba(0,0,0,.15),0_1px_2px_rgba(0,0,0,.3)]"
        >
            {lignes.map((l, i) =>
                !l ? null : l === "trait" ? (
                    <hr key={i} className="my-2 border-black/10" />
                ) : (
                    <button
                        key={i}
                        role="menuitem"
                        type="button"
                        onClick={() => {
                            ferme();
                            l.action();
                        }}
                        className={`flex h-9 w-full cursor-pointer items-center gap-3 px-4 text-left whitespace-nowrap outline-none hover:bg-black/6 focus-visible:bg-black/6 ${l.danger ? "text-[#b3261e]" : ""} ${l.actif ? "bg-[#e8f0fe]" : ""}`}
                    >
                        {typeof l.icone === "string" ? <Icone n={l.icone as NomIcone} t={18} /> : l.icone}
                        <span className="grow">{l.texte}</span>
                        {l.raccourci && <span className="text-xs text-[#5f6368]">{l.raccourci}</span>}
                    </button>
                ),
            )}
        </div>,
        document.body,
    );
}
// Menu accroché sous un bouton
export function useMenu() {
    const [m, setM] = useState<{ x: number; y: number; lignes: LigneMenu[] } | null>(null);
    const ferme = useCallback(() => setM(null), []);
    return {
        ouvre: (e: { currentTarget: Element }, lignes: LigneMenu[]) => {
            const r = e.currentTarget.getBoundingClientRect();
            setM({ x: r.left, y: r.bottom + 4, lignes });
        },
        ouvreEn: (x: number, y: number, lignes: LigneMenu[]) => setM({ x, y, lignes }),
        menu: m && <Menu {...m} ferme={ferme} />,
    };
}
