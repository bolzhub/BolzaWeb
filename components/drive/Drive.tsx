"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import TagChip from "@/components/chant/TagChip";
import { getTagColor } from "@/lib/chant/tagColors";
import {
    LIBELLES,
    estCollab,
    estModifiable,
    genreDe as genreNom,
    nomAffiche,
    type TypeCollab,
} from "@/lib/drive/genres";
import type { Element, Liste, Role, Supprime } from "@/lib/drive/types";
import { dateCourte, dateLongue, fais, lienEditeur, lis, message, poids, telecharge, url } from "./client";
import { Icone, IconeGenre, type NomIcone } from "./icones";
import Partager from "./Partager";
import { Bouton, BoutonIcone, Demande, Fenetre, champ, useMenu, type LigneMenu } from "./ui";
import { choisis, deposes, useEnvois } from "./useEnvois";
import Visionneuse from "./Visionneuse";

type Vue = "" | "recents" | "partages" | "corbeille";
type Tri = "nom" | "modifie" | "taille" | "genre";
type Ou = { d: string; vue: Vue; q: string; tags: string[]; f: string };
const collator = new Intl.Collator("fr", { numeric: true, sensitivity: "base" });
const parentDe = (c: string) => c.slice(0, Math.max(0, c.lastIndexOf("/")));
const GLISSE = "application/x-bolza-drive";
const VUES: [Vue, string, NomIcone][] = [
    ["", "Mon Drive", "drive"],
    ["recents", "Récents", "horloge"],
    ["partages", "Partagés par lien", "partage"],
    ["corbeille", "Corbeille", "corbeille"],
];

function lisAdresse(): Ou {
    const q = new URLSearchParams(location.search);
    return {
        d: q.get("d") ?? "",
        vue: (q.get("vue") ?? "") as Vue,
        q: q.get("q") ?? "",
        tags: q.getAll("tag"),
        f: q.get("f") ?? "",
    };
}
export default function Drive({
    jeton,
    role,
    titre,
    seul,
}: {
    jeton?: string;
    role: Role;
    titre: string;
    seul?: boolean;
}) {
    const admin = role === "admin",
        ecrit = role !== "lecture" && !seul;
    const [ou, setOu] = useState<Ou | null>(null);
    const [r, setR] = useState<{ cle: string; l: Liste } | null>(null);
    const [poubelle, setPoubelle] = useState<Supprime[]>([]);
    const [err, setErr] = useState("");
    const [sel, setSel] = useState<Set<string>>(new Set());
    const [ancre, setAncre] = useState("");
    const [grille, setGrille] = useState(true);
    const [tri, setTri] = useState<{ c: Tri; s: 1 | -1 }>({ c: "nom", s: 1 });
    const [menuOuvert, setMenuOuvert] = useState(false);
    const [f, setF] = useState<
        | { t: "dossier" | TypeCollab | "texte" }
        | { t: "renommer" | "partager"; e: Element }
        | { t: "tags" | "deplacer"; l: Element[] }
        | { t: "tag"; nom: string }
        | { t: "vider" }
        | null
    >(null);
    const [note, setNote] = useState<{ m: string; annule?: () => void } | null>(null);
    const [survol, setSurvol] = useState<string | null>(null);
    const [depot, setDepot] = useState(false);
    const { ouvre, ouvreEn, menu } = useMenu();
    const cFichiers = useRef<HTMLInputElement>(null),
        cDossier = useRef<HTMLInputElement>(null);

    useEffect(() => {
        const g = () => setOu(lisAdresse());
        g();
        setGrille(localStorage.getItem("drive-vue") !== "liste");
        window.addEventListener("popstate", g);
        return () => window.removeEventListener("popstate", g);
    }, []);
    const va = useCallback((c: Partial<Ou>, remplace = false) => {
        setOu((o) => {
            const n = { ...(o ?? { d: "", vue: "" as Vue, q: "", tags: [], f: "" }), f: "", ...c },
                q = new URLSearchParams();
            if (n.vue) q.set("vue", n.vue);
            if (n.d) q.set("d", n.d);
            if (n.q) q.set("q", n.q);
            for (const t of n.tags) q.append("tag", t);
            if (n.f) q.set("f", n.f);
            const a = location.pathname + (q.size ? `?${q}` : "");
            queueMicrotask(() => {
                if (a !== location.pathname + location.search)
                    history[remplace ? "replaceState" : "pushState"](null, "", a);
            });
            return n;
        });
    }, []);
    const filtre = !!ou && (!!ou.q || ou.tags.length > 0 || ou.vue === "recents" || ou.vue === "partages");
    const cle = ou ? JSON.stringify([ou.d, ou.vue, ou.q, ou.tags]) : "";
    const recharge = useCallback(
        async (signal?: AbortSignal) => {
            if (!cle) return;
            const [d, vue, q, tag] = JSON.parse(cle) as [string, Vue, string, string[]];
            try {
                if (vue === "corbeille") setPoubelle(await lis<Supprime[]>("corbeille", jeton, {}, signal));
                const l =
                    q || tag.length || vue === "recents" || vue === "partages"
                        ? await lis<Liste>("recherche", jeton, { q, tag, mode: vue }, signal)
                        : await lis<Liste>("liste", jeton, { d: vue ? "" : d }, signal);
                if (signal?.aborted) return;
                setR({ cle, l });
                setErr("");
            } catch (e) {
                if (!signal?.aborted) setErr(message(e));
            }
        },
        [cle, jeton],
    );
    useEffect(() => {
        const c = new AbortController();
        const t = setTimeout(() => void recharge(c.signal), cle.includes('"q') ? 150 : 0);
        return () => {
            clearTimeout(t);
            c.abort();
        };
    }, [recharge, cle]);
    useEffect(() => {
        const g = () => document.visibilityState === "visible" && void recharge();
        const t = setInterval(g, 30000);
        document.addEventListener("visibilitychange", g);
        return () => {
            clearInterval(t);
            document.removeEventListener("visibilitychange", g);
        };
    }, [recharge]);
    const [cleSel, setCleSel] = useState("");
    if (cleSel !== cle) {
        setCleSel(cle);
        setSel(new Set());
    }
    useEffect(() => {
        if (!note) return;
        const t = setTimeout(() => setNote(null), note.annule ? 9000 : 5000);
        return () => clearTimeout(t);
    }, [note]);
    const envois = useEnvois(jeton, () => void recharge());

    const frais = r?.cle === cle,
        l = r?.l;
    const elements = useMemo(() => {
        const x = [...(frais ? (l?.elements ?? []) : [])];
        if (ou?.vue === "recents" && tri.c === "nom") return x;
        return x.sort(
            (a, b) =>
                Number(b.dossier) - Number(a.dossier) ||
                tri.s *
                    (tri.c === "nom"
                        ? collator.compare(a.nom, b.nom)
                        : tri.c === "genre"
                          ? collator.compare(LIBELLES[a.genre], LIBELLES[b.genre])
                          : b[tri.c] - a[tri.c]) ||
                collator.compare(a.nom, b.nom),
        );
    }, [l, frais, tri, ou?.vue]);
    const choix = elements.filter((e) => sel.has(e.chemin));
    const ici = ou?.vue ? "" : (ou?.d ?? "");
    const visionne = ou?.f ? elements.find((e) => e.chemin === ou.f) : undefined;

    const agit = async (p: () => Promise<unknown>, m?: string) => {
        try {
            await p();
            if (m) setNote({ m });
        } catch (e) {
            setNote({ m: message(e) });
        }
        await recharge();
    };
    const ouvreElement = (e: Element) => {
        if (e.dossier) va({ d: e.chemin, vue: "", q: "", tags: [] });
        else if (estCollab(e.genre)) location.assign(lienEditeur(jeton, e.chemin));
        else va({ f: e.chemin });
    };
    const supprime = (x: Element[]) =>
        agit(async () => {
            const { ids } = await fais<{ ids: string[] }>("supprimer", jeton, { chemins: x.map((e) => e.chemin) });
            setSel(new Set());
            setNote({
                m:
                    x.length > 1
                        ? `${x.length} éléments mis à la corbeille`
                        : `« ${nomAffiche(x[0].nom)} » mis à la corbeille`,
                annule: admin ? () => void agit(() => fais("restaurer", jeton, { ids }), "Restauré") : undefined,
            });
        });
    const deplace = (c: string[], dossier: string) =>
        agit(async () => {
            await fais("deplacer", jeton, { chemins: c, dossier });
            setSel(new Set());
            // retour en arrière : chaque élément repart dans son dossier d'origine
            const retour = () =>
                agit(async () => {
                    for (const x of c) {
                        const i = x.lastIndexOf("/"),
                            nom = x.slice(i + 1);
                        await fais("deplacer", jeton, {
                            chemins: [dossier ? `${dossier}/${nom}` : nom],
                            dossier: x.slice(0, Math.max(0, i)),
                        });
                    }
                }, "Remis à sa place");
            setNote({
                m: c.length > 1 ? `${c.length} éléments déplacés` : "Élément déplacé",
                annule: () => void retour(),
            });
        });
    const convertit = (e: Element) =>
        agit(async () => {
            setNote({ m: "Conversion…" });
            location.assign(lienEditeur(jeton, await (await import("./conversions")).convertis(jeton, e.chemin)));
        });

    const menuDe = (x: Element[]): LigneMenu[] => {
        const e = x[0],
            un = x.length === 1,
            conv = { word: "document", markdown: "document", excel: "feuille", powerpoint: "présentation" } as Partial<
                Record<string, string>
            >;
        const c = un && ecrit ? (conv[e.genre] ?? (/\.(odt|rtf)$/i.test(e.nom) ? "document" : undefined)) : undefined;
        return [
            un && { icone: e.dossier ? "dossier" : "ouvre", texte: "Ouvrir", action: () => ouvreElement(e) },
            un &&
                !e.dossier &&
                role !== "lecture" &&
                estModifiable(e.nom) &&
                !estCollab(e.genre) && {
                    icone: "crayon",
                    texte: "Modifier en ligne",
                    action: () => location.assign(lienEditeur(jeton, e.chemin)),
                },
            c &&
                !/\.xlsb?$/i.test(e.nom) && {
                    icone: "crayon",
                    texte: `Créer une copie modifiable (${c})`,
                    action: () => void convertit(e),
                },
            filtre &&
                un && {
                    icone: "dossier",
                    texte: "Voir dans son dossier",
                    action: () => {
                        va({ d: parentDe(e.chemin), vue: "", q: "", tags: [] });
                    },
                },
            {
                icone: "telecharge",
                texte: un && !e.dossier ? "Télécharger" : "Télécharger (.zip)",
                action: () => telecharge(jeton, x),
            },
            un && admin && { icone: "partage", texte: "Partager", action: () => setF({ t: "partager", e }) },
            role !== "lecture" && {
                icone: "tag",
                texte: "Tags",
                raccourci: "T",
                action: () => setF({ t: "tags", l: x }),
            },
            ecrit && "trait",
            un &&
                ecrit && {
                    icone: "crayon",
                    texte: "Renommer",
                    raccourci: "F2",
                    action: () => setF({ t: "renommer", e }),
                },
            ecrit && { icone: "deplace", texte: "Déplacer vers…", action: () => setF({ t: "deplacer", l: x }) },
            ecrit && {
                icone: "copie",
                texte: "Faire une copie",
                action: () => void agit(() => fais("copier", jeton, { chemins: x.map((y) => y.chemin) })),
            },
            ecrit && "trait",
            ecrit && {
                icone: "corbeille",
                texte: "Mettre à la corbeille",
                raccourci: "Suppr",
                danger: true,
                action: () => void supprime(x),
            },
        ];
    };
    const menuNouveau = (): LigneMenu[] => [
        { icone: <IconeGenre g="document" t={20} />, texte: "Document", action: () => setF({ t: "document" }) },
        { icone: <IconeGenre g="tableur" t={20} />, texte: "Feuille de calcul", action: () => setF({ t: "tableur" }) },
        {
            icone: <IconeGenre g="presentation" t={20} />,
            texte: "Présentation",
            action: () => setF({ t: "presentation" }),
        },
        { icone: <IconeGenre g="texte" t={20} />, texte: "Fichier texte", action: () => setF({ t: "texte" }) },
        "trait",
        { icone: <IconeGenre g="dossier" t={20} />, texte: "Dossier", action: () => setF({ t: "dossier" }) },
        "trait",
        { icone: "envoie", texte: "Importer des fichiers", action: () => cFichiers.current?.click() },
        { icone: "envoie", texte: "Importer un dossier", action: () => cDossier.current?.click() },
    ];

    /* ---------- Sélection, clavier, glisser-déposer ---------- */
    function clique(ev: React.MouseEvent, e: Element) {
        ev.stopPropagation();
        const doigt = (ev.nativeEvent as PointerEvent).pointerType === "touch";
        if (doigt) {
            if (!sel.size) return ouvreElement(e);
            const n = new Set(sel);
            if (!n.delete(e.chemin)) n.add(e.chemin);
            return setSel(n);
        }
        if (ev.shiftKey && ancre) {
            const i = elements.findIndex((x) => x.chemin === ancre),
                j = elements.findIndex((x) => x.chemin === e.chemin);
            if (i >= 0) return setSel(new Set(elements.slice(Math.min(i, j), Math.max(i, j) + 1).map((x) => x.chemin)));
        }
        setAncre(e.chemin);
        if (ev.ctrlKey || ev.metaKey) {
            const n = new Set(sel);
            if (!n.delete(e.chemin)) n.add(e.chemin);
            return setSel(n);
        }
        setSel(new Set([e.chemin]));
    }
    const clavier = (ev: KeyboardEvent) => {
        const c = ev.target as HTMLElement;
        if (
            f ||
            visionne ||
            /^(INPUT|TEXTAREA|SELECT)$/.test(c.tagName) ||
            c.closest("dialog,[role=menu]") ||
            ou?.vue === "corbeille"
        )
            return;
        const k = ev.key,
            fait = (g: () => void) => {
                ev.preventDefault();
                g();
            };
        if ((ev.ctrlKey || ev.metaKey) && k.toLowerCase() === "a")
            fait(() => setSel(new Set(elements.map((e) => e.chemin))));
        else if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
        else if (k === "/") fait(() => document.querySelector<HTMLInputElement>("#drive-recherche")?.focus());
        else if (k === "Escape") setSel(new Set());
        else if (/^Arrow/.test(k) && elements.length)
            fait(() => {
                const i = elements.findIndex((e) => e.chemin === ancre),
                    noeuds = [...document.querySelectorAll<HTMLElement>("[data-element]")],
                    n0 = noeuds[i];
                let j = i + (k === "ArrowRight" ? 1 : k === "ArrowLeft" ? -1 : 0);
                if (k === "ArrowDown" || k === "ArrowUp") {
                    // élément le plus proche dans la rangée voisine
                    const a = n0?.getBoundingClientRect(),
                        s = k === "ArrowDown" ? 1 : -1;
                    let m = Infinity;
                    noeuds.forEach((n, x) => {
                        const b = n.getBoundingClientRect();
                        if (!a || s * (b.top - a.top) < 4) return;
                        const p = Math.abs(b.top - a.top) * 10 + Math.abs(b.left - a.left);
                        if (p < m) [m, j] = [p, x];
                    });
                }
                const e = elements[Math.max(0, Math.min(elements.length - 1, i < 0 ? 0 : j))];
                setAncre(e.chemin);
                setSel(new Set([e.chemin]));
                noeuds[elements.indexOf(e)]?.scrollIntoView({ block: "nearest" });
            });
        else if (!choix.length) return;
        else if (k === "Enter" && c.tagName !== "BUTTON" && c.tagName !== "A")
            fait(() => choix.length === 1 && ouvreElement(choix[0]));
        else if (k === "Delete" && ecrit) fait(() => void supprime(choix));
        else if (k === "F2" && ecrit && choix.length === 1) fait(() => setF({ t: "renommer", e: choix[0] }));
        else if (k.toLowerCase() === "t" && role !== "lecture") fait(() => setF({ t: "tags", l: choix }));
    };
    const gk = useRef(clavier);
    useEffect(() => {
        gk.current = clavier;
    });
    useEffect(() => {
        const g = (e: KeyboardEvent) => gk.current(e);
        window.addEventListener("keydown", g);
        return () => window.removeEventListener("keydown", g);
    }, []);
    // Dossiers et fil d'Ariane : on peut y déposer des éléments du drive ou des fichiers de l'ordinateur
    const cibleDe = (dossier: string) =>
        !ecrit
            ? {}
            : {
                  onDragOver: (e: React.DragEvent) => {
                      if (!e.dataTransfer.types.some((t) => t === GLISSE || t === "Files")) return;
                      e.preventDefault();
                      e.stopPropagation();
                      setSurvol(dossier);
                      setDepot(false);
                  },
                  onDragLeave: () => setSurvol(null),
                  onDrop: (e: React.DragEvent) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setSurvol(null);
                      const x = e.dataTransfer.getData(GLISSE);
                      if (x) {
                          const c = (JSON.parse(x) as string[]).filter((y) => y !== dossier && parentDe(y) !== dossier);
                          if (c.length) void deplace(c, dossier);
                      } else void deposes(e.dataTransfer).then((y) => envois.ajoute(y, dossier));
                  },
              };
    const glisse = (e: Element) =>
        !ecrit
            ? {}
            : {
                  draggable: true,
                  onDragStart: (ev: React.DragEvent) => {
                      const c = sel.has(e.chemin) ? [...sel] : [e.chemin];
                      if (!sel.has(e.chemin)) setSel(new Set([e.chemin]));
                      ev.dataTransfer.setData(GLISSE, JSON.stringify(c));
                      ev.dataTransfer.effectAllowed = "move";
                  },
              };
    const contexte = (ev: React.MouseEvent, e: Element) => {
        ev.preventDefault();
        ev.stopPropagation();
        const x = sel.has(e.chemin) ? choix : [e];
        if (!sel.has(e.chemin)) setSel(new Set([e.chemin]));
        setAncre(e.chemin);
        ouvreEn(ev.clientX, ev.clientY, menuDe(x));
    };
    const tagsDe = (e: Element, max: number) =>
        e.tags.length > 0 && (
            <span className="flex min-w-0 flex-wrap gap-1 overflow-hidden">
                {e.tags.slice(0, max).map((t) => (
                    <TagChip key={t} tag={t} allTags={l?.tags ?? []} />
                ))}
                {e.tags.length > max && <span className="text-xs text-[#5f6368]">+{e.tags.length - max}</span>}
            </span>
        );

    if (!ou) return <div className="min-h-dvh bg-white" />;
    const dossiers = elements.filter((e) => e.dossier),
        fichiers = elements.filter((e) => !e.dossier);
    const fil = ici ? ici.split("/").map((n, i, a) => ({ n, c: a.slice(0, i + 1).join("/") })) : [];
    const props = (e: Element) => ({
        "data-element": e.chemin,
        role: "option",
        "aria-selected": sel.has(e.chemin),
        "aria-label": nomAffiche(e.nom),
        onClick: (ev: React.MouseEvent) => clique(ev, e),
        onDoubleClick: () => ouvreElement(e),
        onContextMenu: (ev: React.MouseEvent) => contexte(ev, e),
        ...glisse(e),
        ...(e.dossier ? cibleDe(e.chemin) : {}),
    });
    const fond = (e: Element) =>
        survol === e.chemin && e.dossier
            ? "bg-[#d3e3fd] ring-2 ring-[#0b57d0]"
            : sel.has(e.chemin)
              ? "bg-[#c2e7ff]"
              : "";
    const badge = (e: Element) =>
        e.partage && (
            <span title="Partagé par lien" className="shrink-0 text-[#5f6368]">
                <Icone n="lien" t={15} />
            </span>
        );
    const points = (e: Element) => (
        <BoutonIcone
            icone="points"
            t={18}
            titre="Actions"
            className="-mr-1 !size-8"
            onDoubleClick={(ev) => ev.stopPropagation()}
            onClick={(ev) => {
                ev.stopPropagation();
                const x = sel.has(e.chemin) ? choix : [e];
                if (!sel.has(e.chemin)) setSel(new Set([e.chemin]));
                ouvre(ev, menuDe(x));
            }}
        />
    );
    const barreTags = l && l.ordre.length > 0 && ou.vue !== "corbeille";

    return (
        <div className="flex h-dvh flex-col overflow-hidden bg-white text-[#1f1f1f]">
            <header data-nav-row="drive" className="flex h-16 shrink-0 items-center gap-2 px-3 sm:px-4">
                {admin && (
                    <BoutonIcone icone="menu" titre="Menu" onClick={() => setMenuOuvert(true)} className="md:hidden" />
                )}
                <button
                    type="button"
                    onClick={() => va({ d: "", vue: "", q: "", tags: [] })}
                    className="flex shrink-0 cursor-pointer items-center gap-2 max-md:hidden md:w-56"
                >
                    <Logo />
                    <span className="trim-cap truncate py-1.5 text-[22px] text-[#444746]">
                        {admin ? "Drive" : titre}
                    </span>
                </button>
                {!seul && (
                    <label className="flex h-11 min-w-0 grow items-center gap-3 rounded-full bg-[#e9eef6] px-4 focus-within:bg-white focus-within:shadow-[0_1px_3px_rgba(0,0,0,.35)] md:max-w-2xl">
                        <Icone n="cherche" className="text-[#444746]" />
                        <input
                            id="drive-recherche"
                            type="search"
                            placeholder={admin ? "Rechercher dans Drive" : `Rechercher dans ${titre}`}
                            value={ou.q}
                            onChange={(e) => va({ q: e.target.value, vue: "" }, !!ou.q)}
                            onKeyDown={(e) => e.key === "Escape" && (va({ q: "" }), e.currentTarget.blur())}
                            className="trim-cap h-full min-w-0 grow bg-transparent outline-none"
                        />
                    </label>
                )}
                <div className="ml-auto flex shrink-0 items-center">
                    {role === "lecture" && (
                        <span className="trim-cap px-2 text-sm text-[#5f6368] max-sm:hidden">Lecture seule</span>
                    )}
                    {admin && (
                        <BoutonIcone
                            icone="sortie"
                            titre="Se déconnecter"
                            onClick={() => void fais("deconnexion", undefined, {}).then(() => location.reload())}
                            className="max-md:hidden"
                        />
                    )}
                </div>
            </header>
            <div className="flex min-h-0 grow">
                {admin && menuOuvert && (
                    <div className="fixed inset-0 z-40 bg-black/40 md:hidden" onClick={() => setMenuOuvert(false)} />
                )}
                {admin && (
                    <nav
                        className={`z-50 flex w-64 shrink-0 flex-col gap-1 overflow-y-auto bg-white px-3 pb-4 max-md:fixed max-md:inset-y-0 max-md:left-0 max-md:pt-4 max-md:shadow-2xl max-md:transition-transform md:w-60 ${menuOuvert ? "" : "max-md:invisible max-md:-translate-x-full"}`}
                    >
                        <button
                            type="button"
                            onClick={(e) => ouvre(e, menuNouveau())}
                            className="mt-1 mb-4 flex h-14 w-fit cursor-pointer items-center gap-3 rounded-2xl bg-white pr-6 pl-4 font-medium shadow-[0_1px_2px_rgba(0,0,0,.3),0_1px_3px_1px_rgba(0,0,0,.15)] transition-shadow hover:bg-[#f0f4f9] hover:shadow-lg"
                        >
                            <Icone n="plus" t={24} />
                            Nouveau
                        </button>
                        {VUES.map(([v, t, i]) => (
                            <button
                                key={v}
                                type="button"
                                onClick={() => {
                                    va({ vue: v, d: "", q: "", tags: [] });
                                    setMenuOuvert(false);
                                }}
                                className={`flex h-9 shrink-0 cursor-pointer items-center gap-3 rounded-full px-4 text-sm ${ou.vue === v && !ou.q && !ou.tags.length ? "bg-[#c2e7ff] font-medium text-[#001d35]" : "hover:bg-black/6"}`}
                            >
                                <Icone n={i} />
                                {t}
                            </button>
                        ))}
                        <button
                            type="button"
                            onClick={() => void fais("deconnexion", undefined, {}).then(() => location.reload())}
                            className="mt-auto flex h-9 cursor-pointer items-center gap-3 rounded-full px-4 text-sm hover:bg-black/6 md:hidden"
                        >
                            <Icone n="sortie" />
                            Se déconnecter
                        </button>
                    </nav>
                )}
                <main
                    className="relative flex min-w-0 grow flex-col"
                    onDragOver={(e) => {
                        if (!ecrit || ou.vue || filtre || !e.dataTransfer.types.includes("Files")) return;
                        e.preventDefault();
                        setDepot(true);
                    }}
                    onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && setDepot(false)}
                    onDrop={(e) => {
                        setDepot(false);
                        if (!ecrit || ou.vue || filtre || !e.dataTransfer.types.includes("Files")) return;
                        e.preventDefault();
                        void deposes(e.dataTransfer).then((x) => envois.ajoute(x, ici));
                    }}
                >
                    <div className="flex min-h-12 shrink-0 items-center gap-1 px-3 sm:px-5">
                        {choix.length > 0 ? (
                            <div className="flex h-11 min-w-0 grow items-center gap-0.5 overflow-x-auto rounded-full bg-[#f0f4f9] px-1 [scrollbar-width:none]">
                                <BoutonIcone
                                    icone="croix"
                                    titre="Annuler la sélection"
                                    onClick={() => setSel(new Set())}
                                />
                                <span className="mr-2 text-sm whitespace-nowrap">
                                    {choix.length} sélectionné{choix.length > 1 ? "s" : ""}
                                </span>
                                {choix.length === 1 && admin && (
                                    <BoutonIcone
                                        icone="partage"
                                        titre="Partager"
                                        onClick={() => setF({ t: "partager", e: choix[0] })}
                                    />
                                )}
                                <BoutonIcone
                                    icone="telecharge"
                                    titre="Télécharger"
                                    onClick={() => telecharge(jeton, choix)}
                                />
                                {role !== "lecture" && (
                                    <BoutonIcone
                                        icone="tag"
                                        titre="Tags"
                                        onClick={() => setF({ t: "tags", l: choix })}
                                    />
                                )}
                                {ecrit && (
                                    <BoutonIcone
                                        icone="deplace"
                                        titre="Déplacer"
                                        onClick={() => setF({ t: "deplacer", l: choix })}
                                    />
                                )}
                                {ecrit && (
                                    <BoutonIcone
                                        icone="corbeille"
                                        titre="Mettre à la corbeille"
                                        onClick={() => void supprime(choix)}
                                    />
                                )}
                                <BoutonIcone
                                    icone="points"
                                    titre="Autres actions"
                                    onClick={(e) => ouvre(e, menuDe(choix))}
                                />
                            </div>
                        ) : (
                            <div className="flex min-w-0 grow items-center overflow-x-auto text-xl whitespace-nowrap [scrollbar-width:none] sm:text-2xl">
                                {ou.vue || filtre ? (
                                    <span className="px-2">
                                        {filtre && !ou.vue ? "Résultats" : VUES.find((x) => x[0] === ou.vue)?.[1]}
                                    </span>
                                ) : (
                                    <>
                                        <button
                                            type="button"
                                            onClick={() => va({ d: "" })}
                                            {...cibleDe("")}
                                            className={`cursor-pointer rounded-full px-3 py-1 hover:bg-black/6 ${survol === "" ? "bg-[#d3e3fd]" : ""}`}
                                        >
                                            {admin ? "Mon Drive" : titre}
                                        </button>
                                        {fil.map((x) => (
                                            <span key={x.c} className="flex items-center">
                                                <Icone n="droite" t={18} className="text-[#5f6368]" />
                                                <button
                                                    type="button"
                                                    onClick={() => va({ d: x.c })}
                                                    {...cibleDe(x.c)}
                                                    className={`cursor-pointer rounded-full px-3 py-1 hover:bg-black/6 ${survol === x.c ? "bg-[#d3e3fd]" : ""}`}
                                                >
                                                    {x.n}
                                                </button>
                                            </span>
                                        ))}
                                    </>
                                )}
                            </div>
                        )}
                        {ou.vue === "corbeille" ? (
                            poubelle.length > 0 && (
                                <Bouton onClick={() => setF({ t: "vider" })}>Vider la corbeille</Bouton>
                            )
                        ) : (
                            <>
                                <BoutonIcone
                                    icone={grille ? "liste" : "grille"}
                                    titre={grille ? "Afficher en liste" : "Afficher en grille"}
                                    onClick={() => {
                                        localStorage.setItem("drive-vue", grille ? "liste" : "grille");
                                        setGrille(!grille);
                                    }}
                                />
                                {grille && (
                                    <button
                                        type="button"
                                        onClick={(e) =>
                                            ouvre(
                                                e,
                                                (
                                                    [
                                                        ["nom", "Nom"],
                                                        ["modifie", "Date de modification"],
                                                        ["taille", "Taille"],
                                                        ["genre", "Type"],
                                                    ] as const
                                                ).map(([c, t]) => ({
                                                    texte: t,
                                                    actif: tri.c === c,
                                                    raccourci: tri.c === c ? (tri.s > 0 ? "↓" : "↑") : "",
                                                    action: () =>
                                                        setTri({ c, s: tri.c === c ? (-tri.s as 1 | -1) : 1 }),
                                                })),
                                            )
                                        }
                                        className="h-9 shrink-0 cursor-pointer rounded-full px-3 text-sm text-[#444746] hover:bg-black/6 max-sm:hidden"
                                    >
                                        Trier ▾
                                    </button>
                                )}
                            </>
                        )}
                    </div>
                    {barreTags && (
                        <div className="flex shrink-0 items-center gap-1.5 overflow-x-auto px-4 pt-1 pb-3 [scrollbar-width:none] sm:px-7">
                            {l.ordre.map((t) => (
                                <span
                                    key={t}
                                    className="shrink-0 *:cursor-pointer"
                                    draggable={admin}
                                    onDragStart={(e) => e.dataTransfer.setData("application/x-bolza-tag", t)}
                                    onDragOver={(e) =>
                                        e.dataTransfer.types.includes("application/x-bolza-tag") && e.preventDefault()
                                    }
                                    onDrop={(e) => {
                                        const x = e.dataTransfer.getData("application/x-bolza-tag");
                                        if (!x || x === t) return;
                                        const o = l.ordre.filter((y) => y !== x);
                                        o.splice(l.ordre.indexOf(t), 0, x);
                                        void agit(() => fais("ordre-tags", jeton, { ordre: o }));
                                    }}
                                    onContextMenu={(e) => {
                                        if (!admin) return;
                                        e.preventDefault();
                                        ouvreEn(e.clientX, e.clientY, [
                                            {
                                                icone: "crayon",
                                                texte: "Renommer le tag",
                                                action: () => setF({ t: "tag", nom: t }),
                                            },
                                            {
                                                icone: "corbeille",
                                                texte: "Supprimer le tag partout",
                                                danger: true,
                                                action: () =>
                                                    void agit(
                                                        () => fais("renommer-tag", jeton, { tag: t, nom: null }),
                                                        `Tag « ${t} » supprimé`,
                                                    ),
                                            },
                                        ]);
                                    }}
                                >
                                    <TagChip
                                        tag={t}
                                        allTags={l.tags}
                                        size="md"
                                        active={ou.tags.includes(t)}
                                        onClick={() =>
                                            va({
                                                tags: ou.tags.includes(t)
                                                    ? ou.tags.filter((x) => x !== t)
                                                    : [...ou.tags, t],
                                                vue: "",
                                            })
                                        }
                                    />
                                </span>
                            ))}
                            {ou.tags.length > 0 && (
                                <button
                                    type="button"
                                    onClick={() => va({ tags: [] })}
                                    className="shrink-0 cursor-pointer px-2 text-sm text-[#0b57d0]"
                                >
                                    Effacer
                                </button>
                            )}
                        </div>
                    )}
                    <div
                        role="listbox"
                        aria-multiselectable
                        aria-label="Fichiers"
                        className="min-h-0 grow overflow-y-auto px-3 pb-28 select-none sm:px-5"
                        onClick={() => setSel(new Set())}
                        onContextMenu={(e) => {
                            if (!ecrit || ou.vue || filtre) return;
                            e.preventDefault();
                            ouvreEn(e.clientX, e.clientY, menuNouveau());
                        }}
                    >
                        {err && (
                            <p className="m-4 rounded-xl bg-[#fce8e6] px-4 py-3 text-sm text-[#b3261e]">
                                {err}{" "}
                                <button
                                    type="button"
                                    className="cursor-pointer underline"
                                    onClick={() => void recharge()}
                                >
                                    Réessayer
                                </button>
                            </p>
                        )}
                        {!frais && !err && <p className="p-6 text-sm text-[#5f6368]">Chargement…</p>}
                        {frais && ou.vue === "corbeille" ? (
                            poubelle.length ? (
                                <>
                                    <p className="px-2 pb-3 text-sm text-[#5f6368]">
                                        Les éléments disparaissent pour de bon après 30 jours.
                                    </p>
                                    {poubelle.map((x) => (
                                        <div
                                            key={x.id}
                                            className="flex items-center gap-3 border-b border-[#e0e3e7] px-2 py-2"
                                        >
                                            <IconeGenre g={x.dossier ? "dossier" : genreNom(x.nom)} />
                                            <span className="min-w-0 grow">
                                                <span className="block truncate text-sm">{nomAffiche(x.nom)}</span>
                                                <span className="block truncate text-xs text-[#5f6368]">
                                                    {x.origine || "Mon Drive"}, supprimé le {dateLongue(x.date)}
                                                </span>
                                            </span>
                                            <Bouton
                                                icone="restaure"
                                                onClick={() =>
                                                    void agit(
                                                        () => fais("restaurer", jeton, { ids: [x.id] }),
                                                        "Restauré",
                                                    )
                                                }
                                            >
                                                <span className="max-sm:hidden">Restaurer</span>
                                            </Bouton>
                                        </div>
                                    ))}
                                </>
                            ) : (
                                <Vide t="La corbeille est vide." />
                            )
                        ) : frais && !elements.length ? (
                            <Vide
                                t={
                                    filtre
                                        ? "Rien ne correspond."
                                        : ecrit
                                          ? "Déposez des fichiers ici, ou utilisez le bouton Nouveau."
                                          : "Ce dossier est vide."
                                }
                            />
                        ) : grille ? (
                            <>
                                {dossiers.length > 0 && (
                                    <div className="mb-5 grid grid-cols-[repeat(auto-fill,minmax(min(100%,210px),1fr))] gap-3">
                                        {dossiers.map((e) => (
                                            <div
                                                key={e.chemin}
                                                {...props(e)}
                                                className={`flex min-h-12 cursor-default items-center gap-3 rounded-xl py-1.5 pr-1 pl-4 ${fond(e) || "bg-[#f0f4f9] hover:bg-[#dfe5ec]"}`}
                                            >
                                                <IconeGenre g="dossier" />
                                                <span className="min-w-0 grow space-y-1">
                                                    <span title={e.nom} className="block truncate text-sm font-medium">
                                                        {e.nom}
                                                    </span>
                                                    {filtre && <Lieu e={e} />}
                                                    {tagsDe(e, 2)}
                                                </span>
                                                {badge(e)}
                                                {points(e)}
                                            </div>
                                        ))}
                                    </div>
                                )}
                                <div className="grid grid-cols-[repeat(auto-fill,minmax(min(46%,210px),1fr))] gap-3">
                                    {fichiers.map((e) => (
                                        <div
                                            key={e.chemin}
                                            {...props(e)}
                                            className={`flex min-w-0 cursor-default flex-col overflow-hidden rounded-xl p-2 ${fond(e) || "bg-[#f0f4f9] hover:bg-[#dfe5ec]"}`}
                                        >
                                            <div className="flex items-center gap-2 pb-2 pl-1.5">
                                                <IconeGenre g={e.genre} t={20} />
                                                <span
                                                    title={e.nom}
                                                    className="min-w-0 grow truncate text-sm font-medium"
                                                >
                                                    {nomAffiche(e.nom)}
                                                </span>
                                                {badge(e)}
                                                {points(e)}
                                            </div>
                                            <Vignette e={e} jeton={jeton} />
                                            {(e.tags.length > 0 || filtre) && (
                                                <div className="space-y-1 px-1 pt-2">
                                                    {filtre && <Lieu e={e} />}
                                                    {tagsDe(e, 3)}
                                                </div>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            </>
                        ) : (
                            elements.length > 0 && (
                                <div>
                                    <div className="sticky top-0 z-10 flex h-9 items-center gap-3 border-b border-[#c7c7c7] bg-white px-2 text-sm font-medium">
                                        {(
                                            [
                                                ["nom", "Nom", "grow min-w-0"],
                                                ["modifie", "Modifié", "w-32 max-sm:hidden"],
                                                ["taille", "Taille", "w-20 max-sm:hidden"],
                                            ] as const
                                        ).map(([c, t, k]) => (
                                            <button
                                                key={c}
                                                type="button"
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    setTri({ c, s: tri.c === c ? (-tri.s as 1 | -1) : 1 });
                                                }}
                                                className={`cursor-pointer text-left ${k}`}
                                            >
                                                {t} {tri.c === c && (tri.s > 0 ? "↓" : "↑")}
                                            </button>
                                        ))}
                                        <span className="w-8" />
                                    </div>
                                    {elements.map((e) => (
                                        <div
                                            key={e.chemin}
                                            {...props(e)}
                                            className={`flex min-h-12 cursor-default items-center gap-3 border-b border-[#e0e3e7] px-2 ${fond(e) || "hover:bg-[#f0f4f9]"}`}
                                        >
                                            <IconeGenre g={e.genre} />
                                            <span className="flex min-w-0 grow flex-wrap items-center gap-x-3 gap-y-1 py-1.5">
                                                <span title={e.nom} className="max-w-full truncate text-sm">
                                                    {nomAffiche(e.nom)}
                                                </span>
                                                {badge(e)}
                                                {tagsDe(e, 4)}
                                                {filtre && <Lieu e={e} />}
                                            </span>
                                            <span
                                                title={dateLongue(e.modifie)}
                                                className="w-32 shrink-0 text-sm text-[#5f6368] max-sm:hidden"
                                            >
                                                {dateCourte(e.modifie)}
                                            </span>
                                            <span className="w-20 shrink-0 text-sm text-[#5f6368] max-sm:hidden">
                                                {e.dossier ? `${e.nombre ?? 0} élém.` : poids(e.taille)}
                                            </span>
                                            {points(e)}
                                        </div>
                                    ))}
                                </div>
                            )
                        )}
                        {l?.tronque && filtre && (
                            <p className="p-4 text-sm text-[#5f6368]">
                                Seuls les premiers résultats sont affichés : précisez la recherche.
                            </p>
                        )}
                    </div>
                    {depot && (
                        <div className="pointer-events-none absolute inset-2 z-20 flex items-end justify-center rounded-2xl border-2 border-[#0b57d0] bg-[#d3e3fd]/60 pb-10">
                            <span className="rounded-full bg-[#0b57d0] px-6 py-3 text-white shadow-lg">
                                Déposer dans « {fil.at(-1)?.n ?? (admin ? "Mon Drive" : titre)} »
                            </span>
                        </div>
                    )}
                    {ecrit && !ou.vue && (
                        <button
                            type="button"
                            aria-label="Nouveau"
                            onClick={(e) => ouvre(e, menuNouveau())}
                            className={`absolute right-4 bottom-5 z-20 flex size-14 cursor-pointer items-center justify-center rounded-2xl bg-[#c2e7ff] text-[#001d35] shadow-lg ${admin ? "md:hidden" : ""}`}
                        >
                            <Icone n="plus" t={26} />
                        </button>
                    )}
                </main>
            </div>
            <input
                ref={cFichiers}
                type="file"
                multiple
                hidden
                onChange={(e) => {
                    if (e.target.files) envois.ajoute(choisis(e.target.files), ici);
                    e.target.value = "";
                }}
            />
            <input
                ref={cDossier}
                type="file"
                multiple
                hidden
                {...{ webkitdirectory: "" }}
                onChange={(e) => {
                    if (e.target.files) envois.ajoute(choisis(e.target.files), ici);
                    e.target.value = "";
                }}
            />
            {envois.envois.length > 0 && <Envois {...envois} />}
            {note && (
                <div
                    role="status"
                    className="fixed bottom-5 left-5 z-[60] flex max-w-[calc(100vw-2.5rem)] items-center gap-4 rounded-lg bg-[#303030] px-5 py-3 text-sm text-white shadow-xl"
                >
                    {note.m}
                    {note.annule && (
                        <button
                            type="button"
                            className="cursor-pointer font-medium text-[#a8c7fa]"
                            onClick={() => {
                                note.annule?.();
                                setNote(null);
                            }}
                        >
                            Annuler
                        </button>
                    )}
                </div>
            )}
            {visionne && (
                <Visionneuse
                    e={visionne}
                    l={fichiers.filter((x) => !estCollab(x.genre))}
                    jeton={jeton}
                    role={role}
                    tags={l?.tags ?? []}
                    va={(e) => va({ f: e?.chemin ?? "" }, !!e)}
                    menu={() => menuDe([visionne])}
                    taguer={() => setF({ t: "tags", l: [visionne] })}
                    partager={() => setF({ t: "partager", e: visionne })}
                />
            )}
            {menu}
            {f?.t === "dossier" && (
                <Demande
                    titre="Nouveau dossier"
                    valeur=""
                    ok="Créer"
                    ferme={() => setF(null)}
                    valider={async (nom) => {
                        await fais("dossier", jeton, { dossier: ici, nom });
                        await recharge();
                    }}
                />
            )}
            {(f?.t === "document" || f?.t === "tableur" || f?.t === "presentation") && (
                <Demande
                    titre={
                        {
                            document: "Nouveau document",
                            tableur: "Nouvelle feuille de calcul",
                            presentation: "Nouvelle présentation",
                        }[f.t]
                    }
                    valeur="Sans titre"
                    ok="Créer"
                    ferme={() => setF(null)}
                    valider={async (nom) =>
                        location.assign(
                            lienEditeur(
                                jeton,
                                await (await import("./conversions")).cree(jeton, f.t as TypeCollab, ici, nom),
                            ),
                        )
                    }
                />
            )}
            {f?.t === "texte" && (
                <Demande
                    titre="Nouveau fichier texte"
                    valeur="notes.txt"
                    selection={5}
                    ok="Créer"
                    ferme={() => setF(null)}
                    valider={async (nom) =>
                        location.assign(
                            lienEditeur(
                                jeton,
                                (await fais<{ chemin: string }>("nouveau", jeton, { type: "texte", dossier: ici, nom }))
                                    .chemin,
                            ),
                        )
                    }
                />
            )}
            {f?.t === "renommer" && <Renommer e={f.e} jeton={jeton} ferme={() => setF(null)} apres={recharge} />}
            {f?.t === "tag" && (
                <Demande
                    titre="Renommer le tag"
                    valeur={f.nom}
                    ok="Renommer"
                    ferme={() => setF(null)}
                    valider={async (nom) => {
                        await fais("renommer-tag", jeton, { tag: f.nom, nom });
                        va({ tags: ou.tags.map((t) => (t === f.nom ? nom : t)) }, true);
                        await recharge();
                    }}
                />
            )}
            {f?.t === "partager" && (
                <Partager
                    chemin={f.e.chemin}
                    nom={nomAffiche(f.e.nom)}
                    dossier={f.e.dossier}
                    ferme={(c) => {
                        setF(null);
                        if (c) void recharge();
                    }}
                />
            )}
            {f?.t === "tags" && (
                <ChoixTags
                    l={f.l}
                    liste={l!}
                    jeton={jeton}
                    ferme={() => {
                        setF(null);
                        void recharge();
                    }}
                />
            )}
            {f?.t === "deplacer" && (
                <ChoixDossier
                    l={f.l}
                    jeton={jeton}
                    racine={admin ? "Mon Drive" : titre}
                    debut={ici}
                    ferme={() => setF(null)}
                    va={(d) =>
                        void deplace(
                            f.l.map((e) => e.chemin),
                            d,
                        )
                    }
                />
            )}
            {f?.t === "vider" && (
                <Fenetre titre="Vider la corbeille ?" ferme={() => setF(null)}>
                    <p className="text-sm">Ses {poubelle.length} éléments seront supprimés définitivement.</p>
                    <div className="mt-5 flex justify-end gap-1">
                        <Bouton onClick={() => setF(null)}>Annuler</Bouton>
                        <Bouton
                            danger
                            onClick={() => {
                                setF(null);
                                void agit(
                                    () => fais("effacer", jeton, { ids: poubelle.map((x) => x.id) }),
                                    "Corbeille vidée",
                                );
                            }}
                        >
                            Supprimer définitivement
                        </Bouton>
                    </div>
                </Fenetre>
            )}
        </div>
    );
}

const Logo = () => (
    <span className="flex size-9 items-center justify-center rounded-xl bg-[#0b57d0] text-white">
        <Icone n="dossier" t={22} />
    </span>
);
const Vide = ({ t }: { t: string }) => (
    <div className="flex flex-col items-center gap-4 px-6 py-24 text-center text-[#5f6368]">
        <IconeGenre g="dossier" t={72} />
        <p>{t}</p>
    </div>
);
const Lieu = ({ e }: { e: Element }) => (
    <span className="block truncate text-xs text-[#5f6368]">{parentDe(e.chemin) || "À la racine"}</span>
);

function Vignette({ e, jeton }: { e: Element; jeton?: string }) {
    const [rate, setRate] = useState(false);
    const image = ["image", "video", "pdf"].includes(e.genre) && !rate;
    return (
        <div className="relative flex aspect-[4/3] items-center justify-center overflow-hidden rounded-lg bg-white">
            {image ? (
                // eslint-disable-next-line @next/next/no-img-element -- aperçu privé servi par l'API
                <img
                    src={url("apercu", jeton, { f: e.chemin, t: "480", v: String(Math.round(e.modifie)) })}
                    alt=""
                    loading="lazy"
                    decoding="async"
                    draggable={false}
                    onError={() => setRate(true)}
                    className={`size-full ${e.genre === "pdf" ? "object-cover object-top" : "object-cover"}`}
                />
            ) : (
                <IconeGenre g={e.genre} t={64} />
            )}
            {image && e.genre === "video" && (
                <span className="absolute flex size-10 items-center justify-center rounded-full bg-black/55 text-white">
                    <Icone n="lecture" t={20} />
                </span>
            )}
        </div>
    );
}
function Renommer({
    e,
    jeton,
    ferme,
    apres,
}: {
    e: Element;
    jeton?: string;
    ferme: () => void;
    apres: () => Promise<void>;
}) {
    const a = nomAffiche(e.nom),
        cache = e.nom.slice(a.length),
        pt = a.lastIndexOf(".");
    return (
        <Demande
            titre="Renommer"
            valeur={a}
            selection={!e.dossier && !cache && pt > 0 ? pt : a.length}
            ok="Renommer"
            ferme={ferme}
            valider={async (n) => {
                await fais("renommer", jeton, { chemin: e.chemin, nom: n + cache });
                await apres();
            }}
        />
    );
}
function ChoixTags({ l, liste, jeton, ferme }: { l: Element[]; liste: Liste; jeton?: string; ferme: () => void }) {
    const [tags, setTags] = useState(liste.tags);
    const [n, setN] = useState(() => new Map(liste.tags.map((t) => [t, l.filter((e) => e.tags.includes(t)).length])));
    const [q, setQ] = useState("");
    const [err, setErr] = useState("");
    const nouveau = q.trim().replace(/\s+/g, " "),
        existe = tags.some((t) => t.toLowerCase() === nouveau.toLowerCase());
    const met = async (t: string, oui: boolean) => {
        try {
            await fais("tags", jeton, { chemins: l.map((e) => e.chemin), [oui ? "ajoute" : "retire"]: [t] });
            if (!tags.includes(t)) setTags([...tags, t]);
            setN((m) => new Map(m).set(t, oui ? l.length : 0));
            setErr("");
            return true;
        } catch (e) {
            setErr(message(e));
            return false;
        }
    };
    return (
        <Fenetre
            titre={l.length > 1 ? `Tags de ${l.length} éléments` : `Tags de « ${nomAffiche(l[0].nom)} »`}
            ferme={ferme}
        >
            <form
                className="p-0.5"
                onSubmit={async (e) => {
                    e.preventDefault();
                    const t = tags.find((x) => x.toLowerCase() === nouveau.toLowerCase()) ?? nouveau;
                    if (t && (await met(t, n.get(t) !== l.length))) setQ("");
                }}
            >
                <input
                    autoFocus
                    value={q}
                    maxLength={40}
                    onChange={(e) => setQ(e.target.value)}
                    placeholder="Chercher ou créer un tag"
                    className={champ}
                    aria-label="Tag"
                />
            </form>
            {err && <p className="mt-2 text-sm text-[#b3261e]">{err}</p>}
            <div className="mt-3 max-h-72 overflow-y-auto">
                {nouveau && !existe && (
                    <button
                        type="button"
                        onClick={() => void met(nouveau, true).then((ok) => ok && setQ(""))}
                        className="flex w-full cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-left text-sm text-[#0b57d0] hover:bg-black/5"
                    >
                        <Icone n="plus" t={18} />
                        Créer « {nouveau} »
                    </button>
                )}
                {[...new Set([...liste.ordre, ...tags])]
                    .filter((t) => t.toLowerCase().includes(nouveau.toLowerCase()))
                    .map((t) => {
                        const k = n.get(t) ?? 0,
                            c = getTagColor(t, tags).solid;
                        return (
                            <button
                                key={t}
                                type="button"
                                role="checkbox"
                                aria-checked={k === l.length ? true : k ? "mixed" : false}
                                onClick={() => void met(t, k !== l.length)}
                                className="flex w-full cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-left text-sm hover:bg-black/5"
                            >
                                <span
                                    style={{ borderColor: c, background: k === l.length ? c : undefined }}
                                    className="flex size-5 items-center justify-center rounded border-2 text-white"
                                >
                                    {k === l.length ? (
                                        <Icone n="coche" t={14} />
                                    ) : k ? (
                                        <span style={{ background: c }} className="h-0.5 w-2.5" />
                                    ) : null}
                                </span>
                                {t}
                            </button>
                        );
                    })}
                {!tags.length && !nouveau && (
                    <p className="px-3 py-2 text-sm text-[#5f6368]">Aucun tag pour l’instant : écrivez-en un.</p>
                )}
            </div>
            <div className="mt-4 flex justify-end">
                <Bouton plein onClick={ferme}>
                    Terminé
                </Bouton>
            </div>
        </Fenetre>
    );
}
function ChoixDossier({
    l,
    jeton,
    racine,
    debut,
    ferme,
    va,
}: {
    l: Element[];
    jeton?: string;
    racine: string;
    debut: string;
    ferme: () => void;
    va: (d: string) => void;
}) {
    const [d, setD] = useState(debut);
    const [x, setX] = useState<{ d: string; l: Element[] } | null>(null);
    const [err, setErr] = useState("");
    useEffect(() => {
        const c = new AbortController();
        lis<Liste>("liste", jeton, { d }, c.signal).then(
            (r) => setX({ d, l: r.elements.filter((e) => e.dossier) }),
            (e) => !c.signal.aborted && setErr(message(e)),
        );
        return () => c.abort();
    }, [d, jeton]);
    const pris = new Set(l.map((e) => e.chemin)),
        inutile = l.every((e) => parentDe(e.chemin) === d);
    return (
        <Fenetre
            titre={l.length > 1 ? `Déplacer ${l.length} éléments` : `Déplacer « ${nomAffiche(l[0].nom)} »`}
            ferme={ferme}
        >
            <div className="mb-2 flex min-h-9 items-center gap-1 text-sm font-medium">
                {d && <BoutonIcone icone="retour" titre="Dossier parent" onClick={() => setD(parentDe(d))} />}
                <span className="truncate">{d ? d.split("/").at(-1) : racine}</span>
            </div>
            <div className="h-64 overflow-y-auto rounded-xl border border-[#dadce0] p-1">
                {err ? (
                    <p className="p-3 text-sm text-[#b3261e]">{err}</p>
                ) : x?.d !== d ? (
                    <p className="p-3 text-sm text-[#5f6368]">Chargement…</p>
                ) : x.l.length ? (
                    x.l.map((e) => (
                        <button
                            key={e.chemin}
                            type="button"
                            disabled={pris.has(e.chemin)}
                            onClick={() => setD(e.chemin)}
                            className="flex w-full cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-left text-sm hover:bg-black/5 disabled:cursor-default disabled:opacity-40"
                        >
                            <IconeGenre g="dossier" t={20} />
                            <span className="min-w-0 grow truncate">{e.nom}</span>
                            <Icone n="droite" t={16} />
                        </button>
                    ))
                ) : (
                    <p className="p-3 text-sm text-[#5f6368]">Aucun dossier à l’intérieur.</p>
                )}
            </div>
            <div className="mt-4 flex justify-end gap-1">
                <Bouton onClick={ferme}>Annuler</Bouton>
                <Bouton
                    plein
                    disabled={inutile || !!err}
                    onClick={() => {
                        ferme();
                        va(d);
                    }}
                >
                    Déplacer ici
                </Bouton>
            </div>
        </Fenetre>
    );
}
function Envois({ envois: l, actif, vide }: ReturnType<typeof useEnvois>) {
    const [plie, setPlie] = useState(false);
    const finis = l.filter((e) => e.etat === "fini").length,
        rates = l.filter((e) => e.etat === "erreur").length;
    return (
        <div className="fixed right-4 bottom-4 z-50 w-[min(22rem,calc(100vw-2rem))] overflow-hidden rounded-2xl bg-white shadow-[0_4px_16px_rgba(0,0,0,.3)]">
            <div className="flex items-center justify-between bg-[#f0f4f9] py-1.5 pr-2 pl-4 text-sm font-medium">
                <span>
                    {actif
                        ? `Envoi : ${finis} sur ${l.length}`
                        : rates
                          ? `${rates} échec${rates > 1 ? "s" : ""} sur ${l.length}`
                          : `${finis} envoi${finis > 1 ? "s" : ""} terminé${finis > 1 ? "s" : ""}`}
                </span>
                <span className="flex">
                    <button type="button" className="cursor-pointer px-2" onClick={() => setPlie(!plie)}>
                        {plie ? "Voir" : "Réduire"}
                    </button>
                    {!actif && <BoutonIcone icone="croix" t={18} titre="Fermer" onClick={vide} />}
                </span>
            </div>
            {!plie && (
                <div className="max-h-60 overflow-y-auto">
                    {l.slice(-200).map((e) => (
                        <div key={e.id} className="relative flex items-center gap-3 px-4 py-2.5 text-sm">
                            <IconeGenre g={genreNom(e.nom)} t={20} />
                            <span className="min-w-0 grow truncate">
                                {e.nom}
                                {e.erreur && (
                                    <span className="block text-xs whitespace-normal text-[#b3261e]">{e.erreur}</span>
                                )}
                            </span>
                            <span className="shrink-0 text-xs text-[#5f6368]">
                                {e.etat === "fini" ? (
                                    <Icone n="coche" t={18} className="text-[#188038]" />
                                ) : e.etat === "cours" ? (
                                    `${Math.round(e.avance * 100)} %`
                                ) : (
                                    ""
                                )}
                            </span>
                            {e.etat === "cours" && (
                                <i
                                    className="absolute bottom-0 left-0 h-0.5 bg-[#0b57d0]"
                                    style={{ width: `${e.avance * 100}%` }}
                                />
                            )}
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}
