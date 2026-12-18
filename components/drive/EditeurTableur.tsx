"use client";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import * as Y from "yjs";
import {
    Calcul,
    ErreurCalcul,
    FONCTIONS,
    affiche,
    changeRefs,
    decale,
    formatDevine,
    lettre,
    saisie,
    type Format,
    type Valeur,
} from "@/lib/drive/formules";
import {
    MAX_COLONNES,
    MAX_LIGNES,
    ajouteFeuille,
    feuilleVide,
    ident,
    lisFeuille,
    type FeuilleClaire,
    type Style,
} from "@/lib/drive/modeles";
import { enregistreBlob } from "./client";
import { Icone } from "./icones";
import { Barre, Couleurs, Outil, Trait, type PropsEditeur } from "./Outils";
import { Demande, useMenu, type LigneMenu } from "./ui";

const H = 25,
    TETE = 46,
    LARGEUR = 104;
type Case = { l: number; c: number };
type Vue = {
    m: Y.Map<unknown>;
    id: string;
    nom: string;
    L: string[];
    C: string[];
    iL: Map<string, number>;
    iC: Map<string, number>;
    cel: Y.Map<string>;
    sty: Y.Map<Style>;
    lar: Y.Map<number>;
    fige: number;
};
type Edition = { l: number; c: number; v: string; barre: boolean; ref?: { i: number; n: number; a: Case } };

function lisVue(m: Y.Map<unknown>): Vue {
    const L = (m.get("L") as Y.Array<string>).toArray(),
        C = (m.get("C") as Y.Array<string>).toArray();
    return {
        m,
        id: String(m.get("id")),
        nom: String(m.get("nom")),
        L,
        C,
        iL: new Map(L.map((x, i) => [x, i])),
        iC: new Map(C.map((x, i) => [x, i])),
        cel: m.get("cellules") as Y.Map<string>,
        sty: m.get("styles") as Y.Map<Style>,
        lar: m.get("largeurs") as Y.Map<number>,
        fige: Math.min(10, Number(m.get("fige") ?? 0)),
    };
}
const brutDe = (v: Vue, l: number, c: number) => v.cel.get(`${v.L[l]}:${v.C[c]}`) ?? "";
const styleDe = (v: Vue, l: number, c: number) => v.sty.get(`${v.L[l]}:${v.C[c]}`) ?? {};
const citeFeuille = (n: string) =>
    (/^[\p{L}_][\p{L}\p{N}_]*$/u.test(n) && !/^[A-Za-z]{1,3}\d+$/.test(n) ? n : `'${n.replace(/'/g, "''")}'`) + "!";

export default function EditeurTableur({ salle, ecriture, nom, exporte }: PropsEditeur) {
    const feuilles = useMemo(() => salle.doc.getArray<Y.Map<unknown>>("feuilles"), [salle]);
    const [version, setVersion] = useState(0);
    useEffect(() => {
        let r = 0;
        const f = () => {
            clearTimeout(r);
            r = window.setTimeout(() => setVersion((v) => v + 1), 12); // marche aussi dans un onglet en arrière-plan
        };
        feuilles.observeDeep(f);
        return () => {
            feuilles.unobserveDeep(f);
            clearTimeout(r);
        };
    }, [feuilles]);
    const vues = useMemo(() => feuilles.map(lisVue), [feuilles, version]); // eslint-disable-line react-hooks/exhaustive-deps -- relu à chaque changement du document partagé
    const calc = useMemo(() => {
        const p = new Map(vues.map((v) => [v.nom.toLowerCase(), v]));
        return new Calcul({
            feuille: "",
            lit: (f, l, c) => {
                const v = p.get(f.toLowerCase());
                return v ? brutDe(v, l, c) : "";
            },
            taille: (f) => {
                const v = p.get(f.toLowerCase());
                return v ? { l: v.L.length, c: v.C.length } : null;
            },
        });
    }, [vues]);
    const [idF, setIdF] = useState("");
    const v = vues.find((x) => x.id === idF) ?? vues[0];
    const undo = useMemo(
        () => new Y.UndoManager(feuilles, { trackedOrigins: new Set(["moi"]), captureTimeout: 0 }),
        [feuilles],
    );

    const texteDe = useCallback(
        (x: Vue, l: number, c: number): { t: string; v: Valeur; s: Style } => {
            const s = styleDe(x, l, c),
                b = brutDe(x, l, c);
            if (!b) return { t: "", v: null, s };
            if (s.n === "texte" && b[0] !== "=") return { t: b, v: b, s };
            const val = calc.valeur(x.nom, l, c);
            return { t: affiche(val, s.n ?? (b[0] === "=" ? formatDevine(b) : saisie(b).f), s.d), v: val, s };
        },
        [calc],
    );

    useEffect(() => {
        const claires = () => feuilles.map(lisFeuille);
        exporte(() => [
            { icone: "imprime", texte: "Imprimer ou PDF", raccourci: "Ctrl+P", action: () => window.print() },
            {
                icone: "telecharge",
                texte: "Excel (.xlsx)",
                action: () =>
                    void import("@/lib/drive/office").then((o) =>
                        enregistreBlob(
                            o.ecrisXlsx(claires(), (f: FeuilleClaire, k: string) => {
                                const b = f.cellules[k] ?? "";
                                return b[0] === "=" ? formatDevine(b) : saisie(b).f;
                            }),
                            nom + ".xlsx",
                        ),
                    ),
            },
            v && {
                icone: "telecharge",
                texte: "CSV de cette feuille",
                action: () => {
                    const f = lisFeuille(v.m);
                    let nl = 0,
                        nc = 0;
                    for (const k of Object.keys(f.cellules)) {
                        const [l, c] = k.split(",").map(Number);
                        nl = Math.max(nl, l + 1);
                        nc = Math.max(nc, c + 1);
                    }
                    const q = (t: string) => (/[;"\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t);
                    enregistreBlob(
                        new Blob(
                            [
                                "\ufeff" +
                                    Array.from({ length: nl }, (_, l) =>
                                        Array.from({ length: nc }, (_, c) => q(texteDe(v, l, c).t)).join(";"),
                                    ).join("\r\n"),
                            ],
                            { type: "text/csv" },
                        ),
                        `${nom} - ${v.nom}.csv`,
                    );
                },
            },
        ]);
    }, [exporte, feuilles, nom, v, texteDe]);

    if (!v)
        return (
            <div className="grow p-8 text-[#5f6368]">
                Ce classeur est vide.
                {ecriture && (
                    <button
                        type="button"
                        className="ml-2 cursor-pointer text-[#0b57d0]"
                        onClick={() => ajouteFeuille(salle.doc, feuilleVide("Feuille 1"))}
                    >
                        Ajouter une feuille
                    </button>
                )}
            </div>
        );
    return (
        <>
            <Grille key={v.id} {...{ v, vues, salle, ecriture, undo, texteDe, calc }} />
            <Onglets {...{ vues, v, ecriture, feuilles, choisit: setIdF }} />
            <Impression v={v} texteDe={texteDe} />
        </>
    );
}

function Onglets({
    vues,
    v,
    ecriture,
    feuilles,
    choisit,
}: {
    vues: Vue[];
    v: Vue;
    ecriture: boolean;
    feuilles: Y.Array<Y.Map<unknown>>;
    choisit: (id: string) => void;
}) {
    const { ouvre, menu } = useMenu();
    const [nomme, setNomme] = useState<Vue | null>(null);
    const doc = feuilles.doc!;
    const libre = (b: string) => {
        let n = b;
        for (let i = 2; vues.some((x) => x.nom.toLowerCase() === n.toLowerCase()); i++)
            n = `${b.replace(/ \d+$/, "")} ${i}`;
        return n;
    };
    const ajoute = (f: FeuilleClaire, i?: number) => {
        doc.transact(() => ajouteFeuille(doc, f, i), "moi");
        choisit(String(feuilles.get(i ?? feuilles.length - 1).get("id")));
    };
    const lignes = (x: Vue, i: number): LigneMenu[] => [
        { icone: "crayon", texte: "Renommer", action: () => setNomme(x) },
        {
            icone: "copie",
            texte: "Dupliquer",
            action: () => ajoute({ ...lisFeuille(x.m), nom: libre(x.nom + " 2") }, i + 1),
        },
        vues.length > 1 && {
            icone: "corbeille",
            texte: "Supprimer",
            danger: true,
            action: () => doc.transact(() => feuilles.delete(i), "moi"),
        },
    ];
    return (
        <div className="drive-ecran flex h-10 shrink-0 items-stretch overflow-x-auto border-t border-[#e0e3e7] bg-[#f8fafd] pl-2 text-sm [scrollbar-width:none]">
            {ecriture && (
                <Outil titre="Ajouter une feuille" action={() => ajoute(feuilleVide(libre("Feuille 1")))}>
                    <Icone n="plus" t={18} />
                </Outil>
            )}
            {vues.map((x, i) => (
                <button
                    key={x.id}
                    type="button"
                    onClick={(e) => (x === v && ecriture ? ouvre(e, lignes(x, i)) : choisit(x.id))}
                    onContextMenu={(e) => {
                        e.preventDefault();
                        if (ecriture) ouvre(e, lignes(x, i));
                    }}
                    onDoubleClick={() => ecriture && setNomme(x)}
                    className={`shrink-0 cursor-pointer px-4 whitespace-nowrap ${x === v ? "border-b-2 border-[#188038] bg-[#e6f4ea] font-medium text-[#137333]" : "text-[#444746] hover:bg-black/5"}`}
                >
                    {x.nom}
                    {x === v && ecriture && <span className="ml-1 text-xs"> ▾</span>}
                </button>
            ))}
            {menu}
            {nomme && (
                <Demande
                    titre="Renommer la feuille"
                    valeur={nomme.nom}
                    ok="Renommer"
                    ferme={() => setNomme(null)}
                    valider={async (n) => {
                        if (n.length > 60 || n.includes("!")) throw new Error("Ce nom n'est pas utilisable.");
                        if (vues.some((x) => x.id !== nomme.id && x.nom.toLowerCase() === n.toLowerCase()))
                            throw new Error("Une feuille porte déjà ce nom.");
                        const simple = new RegExp(
                                `(?<![\\p{L}\\p{N}_.'])${nomme.nom.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}!`,
                                "giu",
                            ),
                            cite = `'${nomme.nom.replace(/'/g, "''")}'!`;
                        doc.transact(() => {
                            nomme.m.set("nom", n);
                            for (const x of vues)
                                x.cel.forEach((b, k) => {
                                    if (b[0] !== "=" || !b.includes("!")) return;
                                    const r = b
                                        .split(cite)
                                        .join(citeFeuille(n))
                                        .replace(simple, () => citeFeuille(n));
                                    if (r !== b) x.cel.set(k, r);
                                });
                        }, "moi");
                    }}
                />
            )}
        </div>
    );
}

// Version imprimable : tableau ordinaire limité à la zone remplie
function Impression({
    v,
    texteDe,
}: {
    v: Vue;
    texteDe: (x: Vue, l: number, c: number) => { t: string; v: Valeur; s: Style };
}) {
    const [actif, setActif] = useState(false);
    useEffect(() => {
        const a = () => setActif(true),
            b = () => setActif(false),
            m = matchMedia("print");
        const c = (e: MediaQueryListEvent) => setActif(e.matches);
        window.addEventListener("beforeprint", a);
        window.addEventListener("afterprint", b);
        m.addEventListener("change", c);
        return () => {
            window.removeEventListener("beforeprint", a);
            window.removeEventListener("afterprint", b);
            m.removeEventListener("change", c);
        };
    }, []);
    if (!actif) return null;
    const { l, c } = limites(v);
    return (
        <table className="drive-impression border-collapse text-[10pt]">
            <tbody>
                {Array.from({ length: Math.min(l, 3000) }, (_, i) => (
                    <tr key={i}>
                        {Array.from({ length: c }, (_, j) => {
                            const x = texteDe(v, i, j);
                            return (
                                <td
                                    key={j}
                                    style={{ ...css(x.s, x.v), width: v.lar.get(v.C[j]) ?? LARGEUR }}
                                    className="border border-[#ccc] px-1.5 py-0.5"
                                >
                                    {x.t}
                                </td>
                            );
                        })}
                    </tr>
                ))}
            </tbody>
        </table>
    );
}
function limites(v: Vue) {
    let l = 0,
        c = 0;
    v.cel.forEach((_, k) => {
        const [a, b] = k.split(":"),
            i = v.iL.get(a),
            j = v.iC.get(b);
        if (i === undefined || j === undefined) return;
        l = Math.max(l, i + 1);
        c = Math.max(c, j + 1);
    });
    return { l, c };
}
const css = (s: Style, v: Valeur): CSSProperties => ({
    fontWeight: s.g ? 700 : undefined,
    fontStyle: s.i ? "italic" : undefined,
    textDecoration: [s.s && "underline", s.b && "line-through"].filter(Boolean).join(" ") || undefined,
    color: v instanceof ErreurCalcul ? "#c5221f" : s.c,
    background: s.f,
    textAlign:
        s.a ??
        (typeof v === "number" ? "right" : typeof v === "boolean" || v instanceof ErreurCalcul ? "center" : undefined),
});

type PropsGrille = {
    v: Vue;
    vues: Vue[];
    salle: PropsEditeur["salle"];
    ecriture: boolean;
    undo: Y.UndoManager;
    texteDe: (x: Vue, l: number, c: number) => { t: string; v: Valeur; s: Style };
    calc: Calcul;
};
function Grille({ v, vues, salle, ecriture, undo, texteDe, calc }: PropsGrille) {
    const doc = salle.doc,
        NL = v.L.length,
        NC = v.C.length;
    const defile = useRef<HTMLDivElement>(null),
        teteC = useRef<HTMLDivElement>(null),
        teteL = useRef<HTMLDivElement>(null),
        fige = useRef<HTMLDivElement>(null),
        champ = useRef<HTMLTextAreaElement>(null),
        barre = useRef<HTMLInputElement>(null);
    const [fen, setFen] = useState({ x: 0, y: 0, w: 1200, h: 700 });
    const [a, setA] = useState<Case>({ l: 0, c: 0 });
    const [b, setB] = useState<Case>({ l: 0, c: 0 });
    const [ed, setEd] = useState<Edition | null>(null);
    const [recopie, setRecopie] = useState<Case | null>(null);
    const [etire, setEtire] = useState<{ c: number; w: number } | null>(null);
    const [coupe, setCoupe] = useState(false);
    const { ouvre, ouvreEn, menu } = useMenu();
    const [autres, setAutres] = useState<{ id: number; nom: string; couleur: string; l: number; c: number }[]>([]);

    const X = useMemo(() => {
        const r = [0];
        for (let c = 0; c < NC; c++) r.push(r[c] + (etire?.c === c ? etire.w : (v.lar.get(v.C[c]) ?? LARGEUR)));
        return r;
    }, [v, NC, etire]);
    const colA = useCallback(
        (x: number) => {
            let i = 0,
                j = NC - 1;
            while (i < j) {
                const m = (i + j + 1) >> 1;
                if (X[m] <= x) i = m;
                else j = m - 1;
            }
            return i;
        },
        [X, NC],
    );
    const S = {
        l1: Math.min(a.l, b.l),
        l2: Math.min(NL - 1, Math.max(a.l, b.l)),
        c1: Math.min(a.c, b.c),
        c2: Math.min(NC - 1, Math.max(a.c, b.c)),
    };
    const act = { l: Math.min(a.l, NL - 1), c: Math.min(a.c, NC - 1) };
    const brut = brutDe(v, act.l, act.c),
        st = styleDe(v, act.l, act.c);

    useLayoutEffect(() => {
        const d = defile.current!;
        const o = new ResizeObserver(() => setFen((f) => ({ ...f, w: d.clientWidth, h: d.clientHeight })));
        o.observe(d);
        champ.current?.focus({ preventScroll: true });
        return () => o.disconnect();
    }, []);
    function surDefile() {
        const d = defile.current!;
        teteC.current!.style.transform = `translateX(${-d.scrollLeft}px)`;
        teteL.current!.style.transform = `translateY(${-d.scrollTop}px)`;
        if (fige.current) fige.current.style.transform = `translateX(${-d.scrollLeft}px)`;
        setFen((f) =>
            Math.abs(f.x - d.scrollLeft) < 60 && Math.abs(f.y - d.scrollTop) < 60
                ? f
                : { ...f, x: d.scrollLeft, y: d.scrollTop },
        );
    }
    const montre = useCallback(
        (p: Case) => {
            const d = defile.current!,
                x = X[p.c],
                w = X[p.c + 1] - x;
            if (x < d.scrollLeft) d.scrollLeft = x;
            else if (x + w > d.scrollLeft + d.clientWidth) d.scrollLeft = Math.min(x, x + w - d.clientWidth);
            if (p.l < v.fige) return;
            const y = (p.l - v.fige) * H;
            if (y < d.scrollTop) d.scrollTop = y;
            else if (y + H > d.scrollTop + d.clientHeight) d.scrollTop = y + H - d.clientHeight;
        },
        [X, v.fige],
    );

    // Curseurs des autres
    useEffect(() => {
        const p = salle.presence,
            lis = () =>
                setAutres(
                    [...p.getStates()].flatMap(([id, s]) => {
                        const z = s.case;
                        if (id === doc.clientID || !z || z.f !== v.id || !s.user) return [];
                        const l = v.iL.get(z.l),
                            c = v.iC.get(z.c);
                        return l === undefined || c === undefined
                            ? []
                            : [
                                  {
                                      id,
                                      nom: String(s.user.name),
                                      couleur: /^#[0-9a-f]{6}$/i.test(s.user.color) ? s.user.color : "#555555",
                                      l,
                                      c,
                                  },
                              ];
                    }),
                );
        lis();
        p.on("change", lis);
        return () => p.off("change", lis);
    }, [salle, doc, v]);
    const idL = v.L[act.l],
        idC = v.C[act.c];
    useEffect(() => salle.presence.setLocalStateField("case", { f: v.id, l: idL, c: idC }), [salle, v.id, idL, idC]);

    /* ---------- Modifications ---------- */
    const fait = (f: () => void) => ecriture && doc.transact(f, "moi");
    const met = (l: number, c: number, x: string, ids: Pick<Vue, "L" | "C"> = v) => {
        const k = `${ids.L[l]}:${ids.C[c]}`;
        if (x === "") v.cel.delete(k);
        else if (v.cel.get(k) !== x) v.cel.set(k, x);
    };
    const metStyle = (l: number, c: number, s: Style, ids: Pick<Vue, "L" | "C"> = v) => {
        const k = `${ids.L[l]}:${ids.C[c]}`,
            n = Object.fromEntries(Object.entries(s).filter(([, y]) => y !== undefined)) as Style;
        if (Object.keys(n).length) v.sty.set(k, n);
        else v.sty.delete(k);
    };
    function* zone(z = S) {
        for (let l = z.l1; l <= z.l2; l++) for (let c = z.c1; c <= z.c2; c++) yield [l, c] as const;
    }
    const style = (s: Style) => {
        const n = (S.l2 - S.l1 + 1) * (S.c2 - S.c1 + 1);
        // colonne ou feuille entière : on s'arrête un peu après la dernière ligne remplie
        const z = n > 5000 ? { ...S, l2: Math.min(S.l2, Math.max(S.l1, limites(v).l + 100)) } : S;
        fait(() => {
            for (const [l, c] of zone(z)) metStyle(l, c, { ...styleDe(v, l, c), ...s });
        });
        champ.current?.focus({ preventScroll: true });
    };
    const bascule = (k: "g" | "i" | "s" | "b" | "r") => style({ [k]: st[k] ? undefined : 1 });
    const aggrandit = (l: number, c: number) => {
        const L = v.m.get("L") as Y.Array<string>,
            C = v.m.get("C") as Y.Array<string>;
        if (l > L.length) L.push(Array.from({ length: Math.min(l, MAX_LIGNES) - L.length }, ident));
        if (c > C.length) C.push(Array.from({ length: Math.min(c, MAX_COLONNES) - C.length }, ident));
        return { L: L.toArray(), C: C.toArray() };
    };
    const insere = (ax: "L" | "C", i: number, n: number) =>
        fait(() => {
            const t = v.m.get(ax) as Y.Array<string>;
            if (t.length + n > (ax === "L" ? MAX_LIGNES : MAX_COLONNES)) return;
            t.insert(i, Array.from({ length: n }, ident));
            refs(ax, (p) => (p >= i ? p + n : p));
            if (ax === "L" && i < v.fige) v.m.set("fige", v.fige + n);
        });
    const retire = (ax: "L" | "C", i: number, n: number) =>
        fait(() => {
            const t = v.m.get(ax) as Y.Array<string>,
                ids = new Set(t.toArray().slice(i, i + n));
            if (n >= t.length) return;
            for (const m of [v.cel, v.sty] as Y.Map<unknown>[])
                for (const k of [...m.keys()]) if (ids.has(k.split(":")[ax === "L" ? 0 : 1])) m.delete(k);
            t.delete(i, n);
            refs(ax, (p, fin, plage) => (p >= i + n ? p - n : p < i ? p : plage ? (fin ? i - 1 : i) : null));
            if (ax === "L" && i < v.fige) v.m.set("fige", Math.max(0, v.fige - Math.min(n, v.fige - i)));
        });
    // Les formules de toutes les feuilles suivent les lignes et colonnes déplacées
    function refs(ax: "L" | "C", g: (p: number, fin: boolean, plage: boolean) => number | null) {
        for (const x of vues)
            x.cel.forEach((f, k) => {
                if (f[0] !== "=") return;
                const n = changeRefs(f, (r) => {
                    if ((r.feuille ?? x.nom).toLowerCase() !== v.nom.toLowerCase()) return r;
                    const p = g(ax === "L" ? r.l : r.c, r.fin, f.includes(":"));
                    return p === null ? null : ax === "L" ? { l: p, c: r.c } : { l: r.l, c: p };
                });
                if (n !== f) x.cel.set(k, n);
            });
    }
    const va = (p: Case, etend = false) => {
        const q = { l: Math.max(0, Math.min(NL - 1, p.l)), c: Math.max(0, Math.min(NC - 1, p.c)) };
        if (!etend) setA(q);
        setB(q);
        montre(q);
    };
    const commence = (x: string, barreActive = false) => ecriture && setEd({ ...act, v: x, barre: barreActive });
    function valide(suite?: Case) {
        if (ed) {
            let x = ed.v;
            if (x[0] === "=" && x.length > 1) {
                // parenthèses oubliées
                const t = x.replace(/"[^"]*"/g, ""),
                    m = t.split("(").length - t.split(")").length;
                if (m > 0) x += ")".repeat(m);
            }
            if (x !== brutDe(v, ed.l, ed.c)) fait(() => met(ed.l, ed.c, x));
        }
        setEd(null);
        if (suite) va(suite);
        champ.current?.focus({ preventScroll: true });
    }
    const efface = () =>
        fait(() => {
            for (const [l, c] of S.l2 - S.l1 > 2000 ? zone({ ...S, l2: Math.min(S.l2, limites(v).l) }) : zone())
                met(l, c, "");
        });
    function trie(sens: 1 | -1) {
        const lim = limites(v),
            seul = S.l1 === S.l2 && S.c1 === S.c2;
        const z = seul ? { l1: v.fige, l2: lim.l - 1, c1: 0, c2: lim.c - 1 } : { ...S, l2: Math.min(S.l2, lim.l - 1) };
        if (z.l2 <= z.l1) return;
        const lignes = Array.from({ length: z.l2 - z.l1 + 1 }, (_, i) => {
            const l = z.l1 + i;
            return {
                l,
                k: calc.valeur(v.nom, l, act.c),
                x: Array.from(
                    { length: z.c2 - z.c1 + 1 },
                    (_, j) => [brutDe(v, l, z.c1 + j), styleDe(v, l, z.c1 + j)] as const,
                ),
            };
        });
        const r = (x: Valeur) =>
            x === null || x === "" ? 9 : typeof x === "number" ? 0 : typeof x === "string" ? 1 : 2;
        lignes.sort((p, q) => {
            if (r(p.k) === 9 || r(q.k) === 9) return r(p.k) - r(q.k);
            return (
                sens *
                (r(p.k) - r(q.k) ||
                    (typeof p.k === "string"
                        ? p.k.localeCompare(q.k as string, "fr", { numeric: true })
                        : Number(p.k) - Number(q.k)))
            );
        });
        fait(() =>
            lignes.forEach((li, i) =>
                li.x.forEach(([x, s], j) => {
                    met(
                        z.l1 + i,
                        z.c1 + j,
                        x[0] === "="
                            ? changeRefs(x, (q) => (q.feuille || q.al || q.l !== li.l ? q : { l: z.l1 + i, c: q.c }))
                            : x,
                    );
                    metStyle(z.l1 + i, z.c1 + j, s);
                }),
            ),
        );
    }

    /* ---------- Copier, coller, recopier ---------- */
    function copie(e: React.ClipboardEvent, couper: boolean) {
        if (ed) return;
        e.preventDefault();
        const z = { ...S, l2: Math.min(S.l2, Math.max(S.l1, limites(v).l - 1)) };
        const l = Array.from({ length: z.l2 - z.l1 + 1 }, (_, i) =>
            Array.from({ length: z.c2 - z.c1 + 1 }, (_, j) => [z.l1 + i, z.c1 + j] as const),
        );
        const q = (t: string) => (/[\t\n"]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t);
        e.clipboardData.setData(
            "text/plain",
            l.map((r) => r.map(([i, j]) => q(texteDe(v, i, j).t)).join("\t")).join("\n"),
        );
        e.clipboardData.setData(
            "application/x-bolza-cases",
            JSON.stringify({
                l: z.l1,
                c: z.c1,
                coupe: couper,
                x: l.map((r) => r.map(([i, j]) => [brutDe(v, i, j), styleDe(v, i, j)])),
            }),
        );
        if (couper) efface();
        setCoupe(!couper);
    }
    async function colle(e: React.ClipboardEvent) {
        if (ed || !ecriture) return;
        e.preventDefault();
        const i = e.clipboardData.getData("application/x-bolza-cases"),
            t = e.clipboardData.getData("text/plain");
        let x: [string, Style | null][][],
            de: Case | null = null,
            deplace = false;
        if (i) {
            const d = JSON.parse(i);
            x = d.x;
            de = { l: d.l, c: d.c };
            deplace = d.coupe;
        } else {
            const { lisCsv } = await import("@/lib/drive/office");
            x = lisCsv(t, true).map((r) => r.map((y) => [y, null]));
        }
        if (!x.length) return;
        const hl = x.length,
            hc = Math.max(...x.map((r) => r.length));
        // une petite copie remplit toute la sélection si elle tombe juste
        const nl = (S.l2 - S.l1 + 1) % hl === 0 && S.l2 - S.l1 + 1 <= 5000 ? S.l2 - S.l1 + 1 : hl,
            nc = (S.c2 - S.c1 + 1) % hc === 0 ? S.c2 - S.c1 + 1 : hc;
        fait(() => {
            const ids = aggrandit(S.l1 + nl, S.c1 + nc);
            for (let l = 0; l < nl && S.l1 + l < MAX_LIGNES; l++)
                for (let c = 0; c < nc && S.c1 + c < MAX_COLONNES; c++) {
                    const y = x[l % hl][c % hc];
                    if (!y) continue;
                    met(
                        S.l1 + l,
                        S.c1 + c,
                        de && !deplace && y[0][0] === "="
                            ? decale(y[0], S.l1 + l - de.l - (l % hl), S.c1 + c - de.c - (c % hc))
                            : y[0],
                        ids,
                    );
                    if (y[1]) metStyle(S.l1 + l, S.c1 + c, y[1], ids);
                }
        });
        setA({ l: S.l1, c: S.c1 });
        setB({ l: S.l1 + nl - 1, c: S.c1 + nc - 1 });
        setCoupe(false);
    }
    const zoneRecopie =
        recopie &&
        (() => {
            const dl = recopie.l > S.l2 ? recopie.l - S.l2 : recopie.l < S.l1 ? recopie.l - S.l1 : 0,
                dc = recopie.c > S.c2 ? recopie.c - S.c2 : recopie.c < S.c1 ? recopie.c - S.c1 : 0;
            return Math.abs(dl) >= Math.abs(dc)
                ? { ...S, l1: Math.min(S.l1, S.l1 + dl), l2: Math.max(S.l2, S.l2 + dl), vert: true }
                : { ...S, c1: Math.min(S.c1, S.c1 + dc), c2: Math.max(S.c2, S.c2 + dc), vert: false };
        })();
    function faitRecopie() {
        const z = zoneRecopie;
        setRecopie(null);
        if (!z) return;
        const n = z.vert ? S.l2 - S.l1 + 1 : S.c2 - S.c1 + 1;
        fait(() => {
            for (let k = z.vert ? S.c1 : S.l1; k <= (z.vert ? S.c2 : S.l2); k++) {
                const src = Array.from(
                    { length: n },
                    (_, i) => (z.vert ? [S.l1 + i, k] : [k, S.c1 + i]) as [number, number],
                );
                const bruts = src.map(([l, c]) => brutDe(v, l, c)),
                    sais = bruts.map((x) => (x[0] === "=" ? { v: null, f: undefined } : saisie(x)));
                // suite : 1, 2, 3… ou dates ; un nombre seul est simplement répété
                const nums = sais.map((x) => x.v),
                    date = sais.every((x) => x.f === "date");
                const pas =
                    nums.every((x) => typeof x === "number") && (n > 1 || date)
                        ? n > 1
                            ? (nums[1] as number) - (nums[0] as number)
                            : 1
                        : null;
                const serieOk =
                    pas !== null &&
                    nums.every((x, i) => i === 0 || Math.abs((x as number) - (nums[i - 1] as number) - pas) < 1e-9);
                const [d, f] = z.vert ? [z.l1, z.l2] : [z.c1, z.c2],
                    o = z.vert ? S.l1 : S.c1;
                for (let p = d; p <= f; p++) {
                    const i = p - o;
                    if (i >= 0 && i < n) continue;
                    const j = ((i % n) + n) % n,
                        [sl, sc] = src[j],
                        [l, c] = z.vert ? [p, k] : [k, p];
                    met(
                        l,
                        c,
                        serieOk
                            ? affiche((nums[0] as number) + pas! * i, sais[0].f)
                            : bruts[j][0] === "="
                              ? decale(bruts[j], l - sl, c - sc)
                              : bruts[j],
                    );
                    metStyle(l, c, styleDe(v, sl, sc));
                }
            }
        });
        setA({ l: z.l1, c: z.c1 });
        setB({ l: z.l2, c: z.c2 });
    }

    /* ---------- Souris et doigt ---------- */
    const caseA = (x: number, y: number): Case => {
        const d = defile.current!,
            r = d.getBoundingClientRect(),
            yy = y - r.top;
        return {
            l: Math.max(
                0,
                Math.min(
                    NL - 1,
                    yy < 0 && v.fige
                        ? Math.max(0, Math.floor(yy / H) + v.fige)
                        : Math.floor((yy + d.scrollTop) / H) + v.fige,
                ),
            ),
            c: colA(x - r.left + d.scrollLeft),
        };
    };
    const enFormule = () => {
        if (!ed || ed.v[0] !== "=") return null;
        const el = ed.barre ? barre.current : champ.current,
            i = ed.ref ? ed.ref.i : (el?.selectionStart ?? ed.v.length);
        return ed.ref || /[=(;,+\-*/^&<>:]\s*$/.test(ed.v.slice(0, i)) ? i : null;
    };
    const metRef = (i: number, n: number, p: Case, q: Case) =>
        setEd((e) => {
            if (!e) return e;
            const t =
                p.l === q.l && p.c === q.c
                    ? lettre(p.c) + (p.l + 1)
                    : `${lettre(Math.min(p.c, q.c))}${Math.min(p.l, q.l) + 1}:${lettre(Math.max(p.c, q.c))}${Math.max(p.l, q.l) + 1}`;
            return { ...e, v: e.v.slice(0, i) + t + e.v.slice(i + n), ref: { i, n: t.length, a: p } };
        });
    function glisse(bouge: (p: Case) => void, fin?: () => void) {
        let x = 0,
            y = 0,
            t = 0;
        const d = defile.current!;
        const pas = () => {
            const r = d.getBoundingClientRect(),
                dx = x > r.right - 16 ? 14 : x < r.left + 4 ? -14 : 0,
                dy = y > r.bottom - 12 ? 14 : y < r.top + 4 && d.scrollTop ? -14 : 0;
            if (dx || dy) {
                d.scrollBy(dx, dy);
                bouge(caseA(x, y));
            }
            t = requestAnimationFrame(pas);
        };
        const m = (e: PointerEvent) => {
            if (!t) t = requestAnimationFrame(pas);
            x = e.clientX;
            y = e.clientY;
            bouge(caseA(x, y));
        };
        const u = () => {
            cancelAnimationFrame(t);
            window.removeEventListener("pointermove", m);
            window.removeEventListener("pointerup", u);
            window.removeEventListener("pointercancel", u);
            fin?.();
        };
        window.addEventListener("pointermove", m);
        window.addEventListener("pointerup", u);
        window.addEventListener("pointercancel", u);
    }
    function appuie(e: React.PointerEvent) {
        if (e.button === 2 || (e.target as HTMLElement).closest("textarea,[data-poignee]")) return;
        const p = caseA(e.clientX, e.clientY),
            i = enFormule();
        if (i !== null) {
            e.preventDefault();
            metRef(i, ed?.ref?.n ?? 0, p, p);
            let n = -1;
            glisse((q) =>
                setEd((z) => {
                    if (!z?.ref) return z;
                    n = z.ref.n;
                    const t =
                        p.l === q.l && p.c === q.c
                            ? lettre(p.c) + (p.l + 1)
                            : `${lettre(Math.min(p.c, q.c))}${Math.min(p.l, q.l) + 1}:${lettre(Math.max(p.c, q.c))}${Math.max(p.l, q.l) + 1}`;
                    return { ...z, v: z.v.slice(0, i) + t + z.v.slice(i + n), ref: { i, n: t.length, a: p } };
                }),
            );
            return;
        }
        if (ed) valide();
        if (e.pointerType === "touch") return; // le doigt fait défiler ; le choix se fait au toucher simple
        e.preventDefault();
        champ.current?.focus({ preventScroll: true });
        va(p, e.shiftKey);
        glisse((q) => {
            setB(q);
        });
    }
    const touche = (e: React.MouseEvent) => {
        if ((e.nativeEvent as PointerEvent).pointerType !== "touch" || ed) return;
        const p = caseA(e.clientX, e.clientY);
        if (p.l === act.l && p.c === act.c && ecriture) commence(brut, false);
        else va(p);
    };
    const choisitAxe = (ax: "L" | "C", i: number, e: React.PointerEvent) => {
        if (
            e.button === 2 &&
            (ax === "L"
                ? i >= S.l1 && i <= S.l2 && S.c1 === 0 && S.c2 === NC - 1
                : i >= S.c1 && i <= S.c2 && S.l1 === 0 && S.l2 === NL - 1)
        )
            return;
        e.preventDefault();
        if (ed) valide();
        champ.current?.focus({ preventScroll: true });
        const d = e.shiftKey ? (ax === "L" ? a.l : a.c) : i,
            f = (x: number) => {
                setA(ax === "L" ? { l: d, c: 0 } : { l: 0, c: d });
                setB(ax === "L" ? { l: x, c: NC - 1 } : { l: NL - 1, c: x });
            };
        f(i);
        if (e.button === 0) glisse((q) => f(ax === "L" ? q.l : q.c));
    };
    const menuCase = (): LigneMenu[] => {
        const nl = S.l2 - S.l1 + 1,
            nc = S.c2 - S.c1 + 1,
            pl = (n: number, m: string) => (n > 1 ? `${n} ${m}s` : `une ${m}`),
            tl = nl < NL,
            tc = nc < NC;
        return [
            tl && { icone: "plus", texte: `Insérer ${pl(nl, "ligne")} au-dessus`, action: () => insere("L", S.l1, nl) },
            tl && {
                icone: "plus",
                texte: `Insérer ${pl(nl, "ligne")} en dessous`,
                action: () => insere("L", S.l2 + 1, nl),
            },
            tc && {
                icone: "plus",
                texte: `Insérer ${pl(nc, "colonne")} à gauche`,
                action: () => insere("C", S.c1, nc),
            },
            tc && {
                icone: "plus",
                texte: `Insérer ${pl(nc, "colonne")} à droite`,
                action: () => insere("C", S.c2 + 1, nc),
            },
            "trait",
            tl && {
                icone: "corbeille",
                texte: `Supprimer ${nl > 1 ? `les ${nl} lignes` : `la ligne ${S.l1 + 1}`}`,
                action: () => retire("L", S.l1, nl),
            },
            tc && {
                icone: "corbeille",
                texte: `Supprimer ${nc > 1 ? `les ${nc} colonnes` : `la colonne ${lettre(S.c1)}`}`,
                action: () => retire("C", S.c1, nc),
            },
            { icone: "croix", texte: "Vider les cases", raccourci: "Suppr", action: efface },
            "trait",
            { texte: "Trier de A à Z", action: () => trie(1) },
            { texte: "Trier de Z à A", action: () => trie(-1) },
            "trait",
            {
                texte: v.fige
                    ? "Libérer les lignes du haut"
                    : `Figer ${act.l > 0 && act.l < 10 ? `les ${act.l + 1} premières lignes` : "la première ligne"}`,
                action: () => fait(() => v.m.set("fige", v.fige ? 0 : act.l < 10 ? act.l + 1 : 1)),
            },
        ];
    };

    /* ---------- Clavier ---------- */
    function saute(p: Case, dl: number, dc: number): Case {
        const plein = (l: number, c: number) => l >= 0 && c >= 0 && l < NL && c < NC && brutDe(v, l, c) !== "";
        let { l, c } = p;
        const suit = plein(l, c) && plein(l + dl, c + dc);
        do {
            l += dl;
            c += dc;
        } while (l > 0 && c > 0 && l < NL - 1 && c < NC - 1 && (suit ? plein(l + dl, c + dc) : !plein(l, c)));
        return { l, c };
    }
    const propose =
        ed && !ed.ref ? /(?:^=|[(;,+\-*/^&<>=])\s*([\p{L}.]{1,})$/u.exec(ed.v)?.[1]?.toUpperCase() : undefined;
    const idees =
        propose && ed?.v[0] === "=" ? FONCTIONS.filter((f) => f.startsWith(propose) && f !== propose).slice(0, 6) : [];
    const prend = (f: string) => setEd((e) => e && { ...e, v: e.v.slice(0, e.v.length - propose!.length) + f + "(" });
    function clavier(e: React.KeyboardEvent<HTMLElement>) {
        if (e.nativeEvent.isComposing) return;
        const ctrl = e.ctrlKey || e.metaKey,
            k = e.key,
            maj = e.shiftKey;
        if (ed) {
            if (k === "Escape") {
                e.preventDefault();
                setEd(null);
                champ.current?.focus({ preventScroll: true });
            } else if (k === "Tab" && idees.length) {
                e.preventDefault();
                prend(idees[0]);
            } else if (k === "Enter" && e.altKey) {
                e.preventDefault();
                setEd({ ...ed, v: ed.v + "\n" });
            } else if (k === "Enter") {
                e.preventDefault();
                valide({ l: ed.l + (maj ? -1 : 1), c: ed.c });
            } else if (k === "Tab") {
                e.preventDefault();
                valide({ l: ed.l, c: ed.c + (maj ? -1 : 1) });
            }
            return;
        }
        const fl = (
                { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] } as Record<
                    string,
                    [number, number]
                >
            )[k],
            o = maj ? b : act;
        const agit = (f: () => void) => {
            e.preventDefault();
            f();
        };
        if (fl) agit(() => va(ctrl ? saute(o, ...fl) : { l: o.l + fl[0], c: o.c + fl[1] }, maj));
        else if (k === "Enter") agit(() => (maj ? va({ l: act.l - 1, c: act.c }) : va({ l: act.l + 1, c: act.c })));
        else if (k === "Tab") agit(() => va({ l: act.l, c: act.c + (maj ? -1 : 1) }));
        else if (k === "F2") agit(() => commence(brut));
        else if (k === "Delete" || k === "Backspace") agit(efface);
        else if (k === "Escape") setCoupe(false);
        else if (k === "Home") agit(() => va(ctrl ? { l: 0, c: 0 } : { l: o.l, c: 0 }, maj));
        else if (k === "End")
            agit(() => {
                const x = limites(v);
                va(ctrl ? { l: x.l - 1, c: x.c - 1 } : { l: o.l, c: x.c - 1 }, maj);
            });
        else if (k === "PageDown" || k === "PageUp")
            agit(() =>
                va({ l: o.l + (k === "PageDown" ? 1 : -1) * Math.max(1, Math.floor(fen.h / H) - 1), c: o.c }, maj),
            );
        else if (ctrl) {
            const t = k.toLowerCase();
            if (t === "a")
                agit(() => {
                    setA({ l: 0, c: 0 });
                    setB({ l: NL - 1, c: NC - 1 });
                });
            else if (t === "z") agit(() => void (maj ? undo.redo() : undo.undo()));
            else if (t === "y") agit(() => void undo.redo());
            else if (t === "b") agit(() => bascule("g"));
            else if (t === "i") agit(() => bascule("i"));
            else if (t === "u") agit(() => bascule("s"));
            else if (t === ";") agit(() => fait(() => met(act.l, act.c, new Date().toLocaleDateString("fr"))));
        }
    }

    // Dernières versions de ces fonctions, pour les gestes commencés avant un nouveau rendu
    const finRecopie = useRef(() => {});
    const menuRef = useRef<() => LigneMenu[]>(() => []);
    useEffect(() => {
        finRecopie.current = faitRecopie;
        menuRef.current = menuCase;
    });

    /* ---------- Rendu ---------- */
    const c1 = Math.max(0, colA(fen.x) - 2),
        c2 = Math.min(NC - 1, colA(fen.x + fen.w) + 2);
    const l1 = Math.max(v.fige, v.fige + Math.floor(fen.y / H) - 4),
        l2 = Math.min(NL - 1, v.fige + Math.ceil((fen.y + fen.h) / H) + 4);
    const boite = (z: { l1: number; l2: number; c1: number; c2: number }, o: number): CSSProperties => ({
        left: X[z.c1],
        top: (z.l1 - o) * H,
        width: X[z.c2 + 1] - X[z.c1],
        height: (z.l2 - z.l1 + 1) * H,
    });
    const cellules = (de: number, a2: number, o: number) => {
        const r = [];
        for (let l = de; l <= a2; l++)
            for (let c = c1; c <= c2; c++) {
                const x = texteDe(v, l, c);
                if (!x.t && !x.s.f && !x.s.r) continue;
                // un texte trop long déborde sur les cases vides suivantes
                let fin = c + 1;
                if (typeof x.v === "string" && !x.s.a && x.t.length * 6 > X[c + 1] - X[c])
                    while (fin < Math.min(NC, c + 12) && !brutDe(v, l, fin)) fin++;
                r.push(
                    <div
                        key={`${v.L[l]}:${v.C[c]}`}
                        style={{
                            ...css(x.s, x.v),
                            background: undefined,
                            left: X[c],
                            top: (l - o) * H,
                            width: X[fin] - X[c],
                            height: H,
                        }}
                        className="pointer-events-none absolute overflow-hidden px-[5px] leading-[24px] whitespace-pre"
                    >
                        {(x.s.f || x.s.r) && (
                            <span
                                className="absolute inset-y-0 left-0 -z-10"
                                style={{
                                    width: X[c + 1] - X[c],
                                    background: x.s.f,
                                    boxShadow: x.s.r ? "inset 0 0 0 1px #80868b" : undefined,
                                }}
                            />
                        )}
                        {typeof x.v === "number" && x.t.length * 7 > X[c + 1] - X[c] + 6
                            ? "#".repeat(Math.max(1, Math.floor((X[c + 1] - X[c] - 10) / 8)))
                            : x.t}
                    </div>,
                );
            }
        return r;
    };
    const quadrille = (de: number, a2: number, o: number) => (
        <>
            {Array.from({ length: a2 - de + 1 }, (_, i) => (
                <i
                    key={"l" + i}
                    className="pointer-events-none absolute left-0 h-px bg-[#e1e3e6]"
                    style={{ top: (de + i + 1 - o) * H - 1, width: X[NC] }}
                />
            ))}
            {Array.from({ length: c2 - c1 + 1 }, (_, i) => (
                <i
                    key={"c" + i}
                    className="pointer-events-none absolute w-px bg-[#e1e3e6]"
                    style={{ left: X[c1 + i + 1] - 1, top: (de - o) * H, height: (a2 - de + 1) * H }}
                />
            ))}
        </>
    );
    const grand = S.l1 !== S.l2 || S.c1 !== S.c2;
    const dessus = (o: number) => (
        <>
            {autres.map((x) => (
                <div
                    key={x.id}
                    style={{ ...boite({ l1: x.l, l2: x.l, c1: x.c, c2: x.c }, o), borderColor: x.couleur }}
                    className="pointer-events-none absolute border-2"
                >
                    <span
                        style={{ background: x.couleur }}
                        className="absolute -top-4 -left-0.5 rounded-t px-1 text-[10px] leading-4 whitespace-nowrap text-white"
                    >
                        {x.nom}
                    </span>
                </div>
            ))}
            {grand && (
                <div
                    style={boite(S, o)}
                    className={`pointer-events-none absolute border border-[#1a73e8] bg-[#1a73e8]/12 ${coupe ? "border-dashed" : ""}`}
                />
            )}
            <div
                style={boite({ l1: act.l, l2: act.l, c1: act.c, c2: act.c }, o)}
                className="pointer-events-none absolute border-2 border-[#1a73e8]"
            />
            {zoneRecopie && (
                <div
                    style={boite(zoneRecopie, o)}
                    className="pointer-events-none absolute border border-dashed border-[#444746]"
                />
            )}
            {ecriture && !ed && S.l2 < NL - 1 && (
                <div
                    data-poignee
                    style={{ left: X[S.c2 + 1] - 5, top: (S.l2 + 1 - o) * H - 5 }}
                    title="Recopier"
                    className="absolute size-2.5 cursor-crosshair touch-none border border-white bg-[#1a73e8]"
                    onPointerDown={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        let q: Case | null = null;
                        glisse(
                            (p) => setRecopie((q = p)),
                            () => q && finRecopie.current(),
                        );
                    }}
                />
            )}
        </>
    );
    const editeur = (o: number) => {
        const l = ed?.l ?? act.l,
            c = ed?.c ?? act.c,
            visible = ed && !ed.barre;
        return (
            <>
                <textarea
                    ref={champ}
                    aria-label={`Case ${lettre(c)}${l + 1}`}
                    value={visible ? ed.v : ""}
                    readOnly={!ecriture}
                    inputMode={visible ? "text" : "none"}
                    autoComplete="off"
                    autoCapitalize="off"
                    spellCheck={false}
                    rows={1}
                    onChange={(e) => setEd({ l, c, v: e.target.value, barre: false })}
                    onKeyDown={clavier}
                    onCopy={(e) => copie(e, false)}
                    onCut={(e) => copie(e, ecriture)}
                    onPaste={(e) => void colle(e)}
                    style={{
                        left: X[c],
                        top: (l - o) * H,
                        width: visible
                            ? Math.max(
                                  X[c + 1] - X[c],
                                  Math.min(600, Math.max(...ed.v.split("\n").map((x) => x.length)) * 8 + 24),
                              )
                            : X[c + 1] - X[c],
                        height: visible ? ed.v.split("\n").length * 20 + 5 : H,
                    }}
                    className={`absolute z-20 resize-none overflow-hidden border-2 border-[#1a73e8] bg-white px-[3px] py-px leading-5 whitespace-pre outline-none ${visible ? "shadow-lg" : "pointer-events-none opacity-0"}`}
                />
                {visible && idees.length > 0 && (
                    <div
                        style={{ left: X[c], top: (l + 1 - o) * H + 6 }}
                        className="absolute z-30 rounded-lg bg-white py-1 shadow-lg ring-1 ring-black/10"
                    >
                        {idees.map((f, i) => (
                            <button
                                key={f}
                                type="button"
                                onPointerDown={(e) => {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    prend(f);
                                }}
                                className={`block w-full cursor-pointer px-3 py-1 text-left text-sm hover:bg-black/6 ${i ? "" : "bg-[#e8f0fe]"}`}
                            >
                                {f}
                            </button>
                        ))}
                    </div>
                )}
            </>
        );
    };
    const nums: number[] = [];
    let pleines = 0;
    if (grand && (S.l2 - S.l1 + 1) * (S.c2 - S.c1 + 1) <= 60000)
        for (const [l, c] of zone({ ...S, l2: Math.min(S.l2, limites(v).l) })) {
            const x = brutDe(v, l, c) ? calc.valeur(v.nom, l, c) : null;
            if (x !== null) pleines++;
            if (typeof x === "number") nums.push(x);
        }
    const somme = nums.reduce((x, y) => x + y, 0);
    const FORMATS: [string, Format | undefined, string][] = [
        ["Automatique", undefined, ""],
        ["Nombre", "nombre", "1 234,50"],
        ["Euro", "euro", "1 234,50 €"],
        ["Pourcentage", "pourcent", "12 %"],
        ["Date", "date", "25/12/2026"],
        ["Texte brut", "texte", ""],
    ];
    const decimales = () => st.d ?? /,(\d+)/.exec(texteDe(v, act.l, act.c).t)?.[1].length ?? 0;

    return (
        <div className="drive-ecran flex min-h-0 grow flex-col text-[13px] text-[#1f1f1f]">
            {ecriture && (
                <Barre>
                    <Outil titre="Annuler (Ctrl+Z)" action={() => undo.undo()}>
                        <Icone n="annule" t={18} />
                    </Outil>
                    <Outil titre="Rétablir (Ctrl+Y)" action={() => undo.redo()}>
                        <Icone n="refait" t={18} />
                    </Outil>
                    <Trait />
                    <Outil
                        titre="Format en euros"
                        actif={st.n === "euro"}
                        action={() => style({ n: st.n === "euro" ? undefined : "euro" })}
                    >
                        €
                    </Outil>
                    <Outil
                        titre="Format en pourcentage"
                        actif={st.n === "pourcent"}
                        action={() => style({ n: st.n === "pourcent" ? undefined : "pourcent" })}
                    >
                        %
                    </Outil>
                    <Outil titre="Une décimale de moins" action={() => style({ d: Math.max(0, decimales() - 1) })}>
                        <span className="text-xs">,0←</span>
                    </Outil>
                    <Outil titre="Une décimale de plus" action={() => style({ d: Math.min(10, decimales() + 1) })}>
                        <span className="text-xs">,00→</span>
                    </Outil>
                    <button
                        type="button"
                        className="h-8 shrink-0 cursor-pointer rounded px-2 text-sm hover:bg-black/8"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={(e) =>
                            ouvre(
                                e,
                                FORMATS.map(([t, n, r]) => ({
                                    texte: t,
                                    raccourci: r,
                                    actif: st.n === n,
                                    action: () => style({ n, d: undefined }),
                                })),
                            )
                        }
                    >
                        123 ▾
                    </button>
                    <Trait />
                    <Outil titre="Gras (Ctrl+B)" actif={!!st.g} action={() => bascule("g")}>
                        <b>G</b>
                    </Outil>
                    <Outil titre="Italique (Ctrl+I)" actif={!!st.i} action={() => bascule("i")}>
                        <i className="font-serif">I</i>
                    </Outil>
                    <Outil titre="Souligné (Ctrl+U)" actif={!!st.s} action={() => bascule("s")}>
                        <u>S</u>
                    </Outil>
                    <Outil titre="Barré" actif={!!st.b} action={() => bascule("b")}>
                        <s>ab</s>
                    </Outil>
                    <Couleurs
                        titre="Couleur du texte"
                        valeur={st.c}
                        vide="Automatique"
                        choisit={(c) => style({ c: c ?? undefined })}
                    >
                        <span className="text-sm leading-none font-semibold">A</span>
                    </Couleurs>
                    <Couleurs titre="Couleur de fond" valeur={st.f} choisit={(f) => style({ f: f ?? undefined })}>
                        <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor">
                            <path d="M9 3l9 9-7.5 7.5a1.5 1.5 0 0 1-2 0L3 14a1.5 1.5 0 0 1 0-2l6.5-6.5L7.5 3.5 9 3Zm11 12s2 2.3 2 3.7a2 2 0 1 1-4 0c0-1.4 2-3.7 2-3.7Z" />
                        </svg>
                    </Couleurs>
                    <Outil titre="Bordures" actif={!!st.r} action={() => bascule("r")}>
                        <svg
                            width="16"
                            height="16"
                            viewBox="0 0 16 16"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.5"
                        >
                            <path d="M1.5 1.5h13v13h-13zM8 1.5v13M1.5 8h13" />
                        </svg>
                    </Outil>
                    <Trait />
                    {(["left", "center", "right"] as const).map((al, i) => (
                        <Outil
                            key={al}
                            titre={["À gauche", "Centré", "À droite"][i]}
                            actif={st.a === al}
                            action={() => style({ a: st.a === al ? undefined : al })}
                        >
                            <svg
                                width="18"
                                height="18"
                                viewBox="0 0 24 24"
                                stroke="currentColor"
                                strokeWidth="1.8"
                                strokeLinecap="round"
                            >
                                <path
                                    d={
                                        [
                                            "M4 6h16M4 10h10M4 14h16M4 18h10",
                                            "M4 6h16M7 10h10M4 14h16M7 18h10",
                                            "M4 6h16M10 10h10M4 14h16M10 18h10",
                                        ][i]
                                    }
                                />
                            </svg>
                        </Outil>
                    ))}
                    <Trait />
                    <button
                        type="button"
                        title="Fonctions"
                        className="h-8 shrink-0 cursor-pointer rounded px-2 text-base hover:bg-black/8"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={(e) =>
                            ouvre(
                                e,
                                FONCTIONS.map((f) => ({
                                    texte: f,
                                    action: () => {
                                        // sous une colonne de nombres, la plage est proposée d'office
                                        let d = act.l;
                                        while (d > 0 && typeof calc.valeur(v.nom, d - 1, act.c) === "number") d--;
                                        commence(
                                            `=${f}(${d < act.l && FONCTIONS.indexOf(f) < 6 ? `${lettre(act.c)}${d + 1}:${lettre(act.c)}${act.l})` : ""}`,
                                        );
                                        setTimeout(() => champ.current?.focus(), 0);
                                    },
                                })),
                            )
                        }
                    >
                        Σ ▾
                    </button>
                    <button
                        type="button"
                        className="h-8 shrink-0 cursor-pointer rounded px-2 text-sm hover:bg-black/8"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={(e) => ouvre(e, menuCase())}
                    >
                        Lignes et colonnes ▾
                    </button>
                </Barre>
            )}
            <div className="flex h-8 shrink-0 items-stretch border-b border-[#c7c7c7] bg-white">
                <div className="flex w-20 shrink-0 items-center justify-center border-r border-[#c7c7c7] text-sm">
                    {lettre(S.c1)}
                    {S.l1 + 1}
                    {grand && `:${lettre(S.c2)}${S.l2 + 1}`}
                </div>
                <input
                    ref={barre}
                    aria-label="Contenu de la case"
                    readOnly={!ecriture}
                    value={ed ? ed.v : brut}
                    onFocus={() => !ed && commence(brut, true)}
                    onPointerDown={() => ed && setEd({ ...ed, barre: true })}
                    onChange={(e) => setEd({ l: ed?.l ?? act.l, c: ed?.c ?? act.c, v: e.target.value, barre: true })}
                    onKeyDown={clavier}
                    className="w-full grow px-3 font-mono text-sm outline-none"
                />
            </div>
            <div
                className="relative grow overflow-hidden bg-white select-none"
                onContextMenu={(e) => {
                    if (!ecriture || (e.target as HTMLElement).tagName === "TEXTAREA") return;
                    e.preventDefault();
                    const p = caseA(e.clientX, e.clientY),
                        r = defile.current!.getBoundingClientRect();
                    if (
                        e.clientX > r.left &&
                        e.clientY > r.top - v.fige * H &&
                        !(p.l >= S.l1 && p.l <= S.l2 && p.c >= S.c1 && p.c <= S.c2)
                    )
                        va(p);
                    setTimeout(() => ouvreEn(e.clientX, e.clientY, menuRef.current()));
                }}
            >
                <button
                    type="button"
                    aria-label="Tout sélectionner"
                    onClick={() => {
                        setA({ l: 0, c: 0 });
                        setB({ l: NL - 1, c: NC - 1 });
                        champ.current?.focus({ preventScroll: true });
                    }}
                    className="absolute top-0 left-0 z-40 border-r border-b border-[#c0c3c7] bg-[#f8f9fa]"
                    style={{ width: TETE, height: H }}
                />
                <div
                    className="absolute top-0 right-0 z-30 overflow-hidden border-b border-[#c0c3c7] bg-[#f8f9fa]"
                    style={{ left: TETE, height: H }}
                >
                    <div ref={teteC} className="relative h-full">
                        {Array.from({ length: c2 - c1 + 1 }, (_, i) => c1 + i).map((c) => (
                            <div
                                key={v.C[c]}
                                onPointerDown={(e) => choisitAxe("C", c, e)}
                                style={{ left: X[c], width: X[c + 1] - X[c] }}
                                className={`absolute inset-y-0 cursor-pointer border-r border-[#c0c3c7] text-center text-xs leading-[24px] ${c >= S.c1 && c <= S.c2 ? "bg-[#d3e3fd] text-[#041e49]" : "text-[#444746]"}`}
                            >
                                {lettre(c)}
                                {ecriture && (
                                    <span
                                        data-poignee
                                        title="Largeur"
                                        className="absolute inset-y-0 -right-1 z-10 w-2 cursor-col-resize touch-none hover:bg-[#1a73e8]/50"
                                        onDoubleClick={(e) => {
                                            e.stopPropagation();
                                            let w = 40;
                                            for (let l = 0; l < Math.min(NL, limites(v).l); l++)
                                                w = Math.max(w, texteDe(v, l, c).t.length * 7.4 + 16);
                                            fait(() => v.lar.set(v.C[c], Math.round(Math.min(500, w))));
                                        }}
                                        onPointerDown={(e) => {
                                            e.preventDefault();
                                            e.stopPropagation();
                                            const x0 = e.clientX,
                                                w0 = X[c + 1] - X[c];
                                            let w = w0;
                                            const m = (q: PointerEvent) =>
                                                setEtire({
                                                    c,
                                                    w: (w = Math.max(24, Math.min(900, w0 + q.clientX - x0))),
                                                });
                                            const u = () => {
                                                window.removeEventListener("pointermove", m);
                                                window.removeEventListener("pointerup", u);
                                                setEtire(null);
                                                if (w !== w0) fait(() => v.lar.set(v.C[c], Math.round(w)));
                                            };
                                            window.addEventListener("pointermove", m);
                                            window.addEventListener("pointerup", u);
                                        }}
                                    />
                                )}
                            </div>
                        ))}
                    </div>
                </div>
                <div
                    className="absolute bottom-0 left-0 z-30 overflow-hidden border-r border-[#c0c3c7] bg-[#f8f9fa]"
                    style={{ top: H, width: TETE }}
                >
                    {v.fige > 0 && (
                        <div
                            className="absolute inset-x-0 top-0 z-10 border-b-2 border-[#9aa0a6] bg-[#f8f9fa]"
                            style={{ height: v.fige * H }}
                        >
                            {Array.from({ length: v.fige }, (_, l) => (
                                <Num key={l} l={l} o={0} S={S} p={(e) => choisitAxe("L", l, e)} />
                            ))}
                        </div>
                    )}
                    <div className="absolute inset-x-0 bottom-0 overflow-hidden" style={{ top: v.fige * H }}>
                        <div ref={teteL} className="relative">
                            {Array.from({ length: Math.max(0, l2 - l1 + 1) }, (_, i) => l1 + i).map((l) => (
                                <Num key={v.L[l]} l={l} o={v.fige} S={S} p={(e) => choisitAxe("L", l, e)} />
                            ))}
                        </div>
                    </div>
                </div>
                {v.fige > 0 && (
                    <div
                        className="absolute right-0 z-20 overflow-hidden border-b-2 border-[#9aa0a6] bg-white"
                        style={{ left: TETE, top: H, height: v.fige * H }}
                        onPointerDown={appuie}
                        onClick={touche}
                        onDoubleClick={() => !ed && commence(brut)}
                    >
                        <div ref={fige} className="relative isolate h-full" style={{ width: X[NC] }}>
                            {quadrille(0, v.fige - 1, 0)}
                            {cellules(0, v.fige - 1, 0)}
                            {dessus(0)}
                            {act.l < v.fige && editeur(0)}
                        </div>
                    </div>
                )}
                <div
                    ref={defile}
                    onScroll={surDefile}
                    className="absolute right-0 bottom-0 overflow-auto"
                    style={{ left: TETE, top: H * (1 + v.fige) }}
                    onPointerDown={(e) => {
                        const r = defile.current!;
                        if (
                            e.clientX < r.getBoundingClientRect().left + r.clientWidth &&
                            e.clientY < r.getBoundingClientRect().top + r.clientHeight
                        )
                            appuie(e);
                    }}
                    onClick={touche}
                    onDoubleClick={() => !ed && commence(brut)}
                >
                    <div
                        className="relative isolate overflow-hidden"
                        style={{ width: X[NC] + 60, height: (NL - v.fige) * H + 60 }}
                    >
                        {quadrille(l1, l2, v.fige)}
                        {cellules(l1, l2, v.fige)}
                        {dessus(v.fige)}
                        {act.l >= v.fige && editeur(v.fige)}
                        {ecriture && NL < MAX_LIGNES && (
                            <button
                                type="button"
                                onPointerDown={(e) => e.stopPropagation()}
                                onClick={() => fait(() => void aggrandit(NL + 500, NC))}
                                style={{ top: (NL - v.fige) * H + 16, left: 16 }}
                                className="absolute cursor-pointer text-sm text-[#0b57d0]"
                            >
                                Ajouter 500 lignes
                            </button>
                        )}
                    </div>
                </div>
            </div>
            {pleines > 1 && (
                <div className="flex h-7 shrink-0 items-center justify-end gap-5 border-t border-[#e0e3e7] px-4 text-xs text-[#444746]">
                    {nums.length > 0 && (
                        <>
                            <span>
                                Somme : <b>{affiche(somme, st.n === "euro" ? "euro" : undefined)}</b>
                            </span>
                            <span>
                                Moyenne :{" "}
                                <b>
                                    {affiche(
                                        Number((somme / nums.length).toPrecision(8)),
                                        st.n === "euro" ? "euro" : undefined,
                                    )}
                                </b>
                            </span>
                        </>
                    )}
                    <span>
                        Cases remplies : <b>{pleines}</b>
                    </span>
                </div>
            )}
            {menu}
        </div>
    );
}

function Num({
    l,
    o,
    S,
    p,
}: {
    l: number;
    o: number;
    S: { l1: number; l2: number };
    p: (e: React.PointerEvent) => void;
}) {
    return (
        <div
            onPointerDown={p}
            style={{ top: (l - o) * H, height: H }}
            className={`absolute inset-x-0 cursor-pointer border-b border-[#e1e3e6] text-center text-xs leading-[24px] ${l >= S.l1 && l <= S.l2 ? "bg-[#d3e3fd] text-[#041e49]" : "text-[#444746]"}`}
        >
            {l + 1}
        </div>
    );
}
