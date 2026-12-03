"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { GalleryCandidate } from "@/lib/BolzaBoxes/gallery";

type SaveState = "idle" | "saving" | "saved" | "error";

// Grille de cases à cocher d'un album. Chaque clic est enregistré tout seul (regroupé sur un court délai).
export default function GalleryEditor({ candidates }: { candidates: GalleryCandidate[] }) {
    const router = useRouter();
    const [selected, setSelected] = useState(() => new Set(candidates.filter((c) => c.selected).map((c) => c.key)));
    const [state, setState] = useState<SaveState>("idle");
    const pending = useRef(new Map<string, boolean>());
    const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

    const flush = useCallback(async () => {
        timer.current = null;
        const changes = [...pending.current].map(([key, sel]) => ({ key, selected: sel }));
        if (changes.length === 0) return;
        pending.current.clear();
        setState("saving");
        try {
            const res = await fetch("/api/bolzaboxes/gallery/selection", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ changes }),
            });
            if (!res.ok) throw new Error(String(res.status));
            setState(pending.current.size ? "saving" : "saved");
            router.refresh(); // met à jour les compteurs des onglets
        } catch {
            // On remet les changements en attente : le prochain clic (ou « Réessayer ») les renverra
            for (const c of changes) if (!pending.current.has(c.key)) pending.current.set(c.key, c.selected);
            setState("error");
        }
    }, [router]);

    const change = useCallback(
        (keys: string[], value: boolean) => {
            setSelected((prev) => {
                const next = new Set(prev);
                for (const k of keys) {
                    if (value) next.add(k);
                    else next.delete(k);
                }
                return next;
            });
            for (const k of keys) pending.current.set(k, value);
            setState("saving");
            if (timer.current) clearTimeout(timer.current);
            timer.current = setTimeout(flush, 500);
        },
        [flush],
    );

    // Ne pas perdre un enregistrement en attente en quittant la page
    useEffect(() => {
        const warn = (e: BeforeUnloadEvent) => {
            if (pending.current.size) e.preventDefault();
        };
        window.addEventListener("beforeunload", warn);
        return () => {
            window.removeEventListener("beforeunload", warn);
            if (timer.current) {
                clearTimeout(timer.current);
                void flush();
            }
        };
    }, [flush]);

    const groups = useMemo(() => {
        const map = new Map<string, GalleryCandidate[]>();
        for (const c of candidates) map.set(c.folder, [...(map.get(c.folder) ?? []), c]);
        return [...map];
    }, [candidates]);

    if (candidates.length === 0) {
        return (
            <p className="px-6 py-16 text-center text-ink/70">
                Aucune image dans les dossiers de cet album pour l’instant.
            </p>
        );
    }

    const allKeys = candidates.map((c) => c.key);
    const count = allKeys.filter((k) => selected.has(k)).length;

    return (
        <div className="px-3 sm:px-6">
            <div className="flex flex-wrap items-center gap-3 py-3 text-sm text-ink">
                <span>
                    <strong>{count}</strong> / {candidates.length} images affichées
                </span>
                <BulkButtons keys={allKeys} selected={selected} onChange={change} />
                <span className="ml-auto text-ink/60" aria-live="polite">
                    {state === "saving" && "Enregistrement…"}
                    {state === "saved" && "✓ Enregistré"}
                    {state === "error" && (
                        <button type="button" onClick={flush} className="text-red-700 underline">
                            Échec de l’enregistrement — réessayer
                        </button>
                    )}
                </span>
            </div>

            {groups.map(([folder, items]) => (
                <section key={folder} className="mb-8">
                    <div className="mb-2 flex flex-wrap items-center gap-3 border-b border-ink/15 pb-1.5">
                        <h2 className="text-sm font-semibold text-ink">{folder}</h2>
                        <span className="text-xs text-ink/60">
                            {items.filter((c) => selected.has(c.key)).length} / {items.length}
                        </span>
                        <BulkButtons keys={items.map((c) => c.key)} selected={selected} onChange={change} small />
                    </div>
                    {/* Rangées justifiées comme la galerie : chaque image entière, dans ses vraies proportions */}
                    <div className="flex flex-wrap gap-2 [--row-h:8rem] sm:[--row-h:11rem] after:content-[''] after:grow-[1000000]">
                        {items.map((c) => (
                            <Tile key={c.key} candidate={c} checked={selected.has(c.key)} onToggle={change} />
                        ))}
                    </div>
                </section>
            ))}
        </div>
    );
}

function BulkButtons({
    keys,
    selected,
    onChange,
    small,
}: {
    keys: string[];
    selected: Set<string>;
    onChange: (keys: string[], value: boolean) => void;
    small?: boolean;
}) {
    const cls = `rounded-full border border-ink/25 text-ink hover:bg-ink/10 disabled:opacity-40 ${
        small ? "px-2.5 py-0.5 text-xs" : "px-3 py-1 text-sm"
    }`;
    return (
        <>
            <button
                type="button"
                className={cls}
                disabled={keys.every((k) => selected.has(k))}
                onClick={() => onChange(keys, true)}
            >
                Tout cocher
            </button>
            <button
                type="button"
                className={cls}
                disabled={keys.every((k) => !selected.has(k))}
                onClick={() => onChange(keys, false)}
            >
                Tout décocher
            </button>
        </>
    );
}

function Tile({
    candidate,
    checked,
    onToggle,
}: {
    candidate: GalleryCandidate;
    checked: boolean;
    onToggle: (keys: string[], value: boolean) => void;
}) {
    const ratio = candidate.width / candidate.height;
    return (
        <div
            className="group relative max-w-full overflow-hidden rounded-md bg-ink/10"
            style={{ flexGrow: ratio * 100, flexBasis: `calc(${ratio} * var(--row-h))` }}
        >
            <span className="block" style={{ paddingBottom: `${100 / ratio}%` }} />
            <button
                type="button"
                role="checkbox"
                aria-checked={checked}
                title={candidate.name}
                onClick={() => onToggle([candidate.key], !checked)}
                className="absolute inset-0"
            >
                <img
                    src={candidate.thumb}
                    alt={candidate.name}
                    loading="lazy"
                    decoding="async"
                    className="h-full w-full object-cover"
                />
            </button>
            {/* Photo toujours en pleines couleurs (pour bien juger) : une image cochée porte un cadre vert épais */}
            <span
                aria-hidden
                className={`pointer-events-none absolute inset-0 rounded-md transition ${
                    checked ? "ring-[5px] ring-inset ring-[#2f7d4f]" : "ring-1 ring-inset ring-black/10"
                }`}
            />
            <span
                aria-hidden
                className={`pointer-events-none absolute left-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full border-2 text-sm font-bold shadow ${
                    checked ? "border-white bg-[#2f7d4f] text-white" : "border-ink/50 bg-white/85 text-transparent"
                }`}
            >
                ✓
            </span>
            <a
                href={candidate.full}
                target="_blank"
                rel="noopener noreferrer"
                title="Voir en grand"
                className="absolute bottom-1.5 right-1.5 flex h-7 w-7 items-center justify-center rounded-full bg-cream/90 text-ink opacity-0 shadow transition group-hover:opacity-100 focus:opacity-100 max-md:opacity-80"
            >
                <svg
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                >
                    <polyline points="15 3 21 3 21 9" />
                    <polyline points="9 21 3 21 3 15" />
                    <line x1="21" y1="3" x2="14" y2="10" />
                    <line x1="3" y1="21" x2="10" y2="14" />
                </svg>
            </a>
            <span className="pointer-events-none absolute inset-x-0 bottom-0 truncate bg-gradient-to-t from-black/60 to-transparent px-1.5 pb-1 pt-4 text-[10px] text-white opacity-0 transition group-hover:opacity-100">
                {candidate.name}
            </span>
        </div>
    );
}

// Liens à droite des onglets : retour à la galerie, déconnexion
export function GalleryEditorActions({ album }: { album: string }) {
    const router = useRouter();
    return (
        <>
            <Link
                href={`/BolzaBoxes/gallery?album=${album}`}
                className="shrink-0 whitespace-nowrap rounded-full border border-ink/30 px-4 py-1.5 text-sm text-ink hover:bg-ink/10"
            >
                Voir la galerie
            </Link>
            <button
                type="button"
                onClick={async () => {
                    await fetch("/api/bolzaboxes/gallery/login", { method: "DELETE" });
                    router.refresh();
                }}
                className="shrink-0 whitespace-nowrap rounded-full px-3 py-1.5 text-sm text-ink/60 hover:text-ink"
            >
                Se déconnecter
            </button>
        </>
    );
}

export function GalleryLogin({ configured }: { configured: boolean }) {
    const router = useRouter();
    const [password, setPassword] = useState("");
    const [error, setError] = useState<string | null>(configured ? null : "Accès non configuré sur le serveur.");
    const [busy, setBusy] = useState(false);

    async function submit(e: React.FormEvent) {
        e.preventDefault();
        setBusy(true);
        setError(null);
        const res = await fetch("/api/bolzaboxes/gallery/login", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ password }),
        });
        const data = await res.json().catch(() => ({}));
        setBusy(false);
        if (!res.ok) {
            setError(data.error ?? "Erreur.");
            return;
        }
        router.refresh();
    }

    return (
        <main className="flex min-h-screen min-h-dvh items-center justify-center bg-cream p-6">
            <form onSubmit={submit} className="w-full max-w-sm space-y-4 rounded-2xl bg-white/70 p-6 shadow-sm">
                <h1 className="text-xl text-ink" style={{ fontFamily: "var(--font-playfair)", fontWeight: 700 }}>
                    Éditeur de la galerie
                </h1>
                <input
                    type="password"
                    autoComplete="current-password"
                    autoFocus
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Mot de passe"
                    className="w-full rounded-lg border border-ink/20 bg-white px-3 py-2 outline-none focus:border-ink/60"
                />
                {error && <p className="text-sm text-red-700">{error}</p>}
                <button
                    type="submit"
                    disabled={busy || !password || !configured}
                    className="w-full rounded-lg bg-ink py-2 text-cream disabled:opacity-50"
                >
                    {busy ? "Vérification…" : "Entrer"}
                </button>
            </form>
        </main>
    );
}
