"use client";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import * as Y from "yjs";
import {
    HAUT,
    LARG,
    disposition,
    ident,
    lisDiapo,
    majTexte,
    yDiapo,
    yObjet,
    type Diapo,
    type Disposition,
    type Objet,
} from "@/lib/drive/modeles";
import { imageLegere, message } from "./client";
import { Icone } from "./icones";
import { Barre, Couleurs, Outil, Trait, choisisFichier, type PropsEditeur } from "./Outils";
import { useMenu, type LigneMenu } from "./ui";
import VueDiapo, { Contenu, ImpressionDiapos, Projection, boiteTexte, cadre, styleTexte } from "./VueDiapo";

type YObj = Y.Map<unknown>;
const objetsDe = (m: YObj) => m.get("objets") as Y.Map<YObj>;
let presse: Objet[] = [];
const POIGNEES = [
    [0, 0],
    [0.5, 0],
    [1, 0],
    [0, 0.5],
    [1, 0.5],
    [0, 1],
    [0.5, 1],
    [1, 1],
] as const;

export default function EditeurDiapos({ salle, ecriture, nom, exporte, erreur }: PropsEditeur) {
    const { doc, presence } = salle;
    const liste = useMemo(() => doc.getArray<YObj>("diapos"), [doc]);
    const [version, setVersion] = useState(0);
    useEffect(() => {
        let r = 0;
        const f = () => {
            clearTimeout(r);
            r = window.setTimeout(() => setVersion((v) => v + 1), 12); // marche aussi dans un onglet en arrière-plan
        };
        liste.observeDeep(f);
        return () => {
            liste.unobserveDeep(f);
            clearTimeout(r);
        };
    }, [liste]);
    const diapos = useMemo(() => liste.map(lisDiapo), [liste, version]); // eslint-disable-line react-hooks/exhaustive-deps -- relu à chaque changement du document partagé
    const undo = useMemo(
        () => new Y.UndoManager(liste, { trackedOrigins: new Set(["moi"]), captureTimeout: 500 }),
        [liste],
    );

    const [idD, setIdD] = useState("");
    const i = Math.max(
            0,
            diapos.findIndex((d) => d.id === idD),
        ),
        d: Diapo | undefined = diapos[i];
    const [sel, setSel] = useState<string[]>([]);
    const [texte, setTexte] = useState<string | null>(null);
    const [geste, setGeste] = useState<Record<string, Partial<Objet>> | null>(null);
    const [lasso, setLasso] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
    const [guides, setGuides] = useState<{ x?: number; y?: number }>({});
    const [projette, setProjette] = useState<number | null>(null);
    const [autres, setAutres] = useState<{ id: number; nom: string; couleur: string; d: string; o: string[] }[]>([]);
    const [l, setL] = useState(800);
    const zone = useRef<HTMLDivElement>(null),
        scene = useRef<HTMLDivElement>(null);
    const { ouvre, ouvreEn, menu } = useMenu();
    const choisis = d ? d.objets.filter((o) => sel.includes(o.id)) : [],
        un = choisis[0];

    useLayoutEffect(() => {
        const z = zone.current;
        if (!z) return;
        const o = new ResizeObserver(() =>
            setL(
                Math.max(
                    200,
                    Math.min(z.clientWidth - (z.clientWidth < 700 ? 16 : 64), ((z.clientHeight - 32) * LARG) / HAUT),
                ),
            ),
        );
        o.observe(z);
        return () => o.disconnect();
    }, []);
    useEffect(() => {
        const lis = () =>
            setAutres(
                [...presence.getStates()].flatMap(([id, s]) =>
                    id === doc.clientID || !s.diapo || !s.user
                        ? []
                        : [
                              {
                                  id,
                                  nom: String(s.user.name),
                                  couleur: /^#[0-9a-f]{6}$/i.test(s.user.color) ? s.user.color : "#555555",
                                  d: String(s.diapo.d),
                                  o: Array.isArray(s.diapo.o) ? s.diapo.o : [],
                              },
                          ],
                ),
            );
        presence.on("change", lis);
        return () => presence.off("change", lis);
    }, [presence, doc]);
    const cleSel = sel.join(" "),
        idActif = d?.id;
    useEffect(
        () => presence.setLocalStateField("diapo", { d: idActif, o: cleSel ? cleSel.split(" ") : [] }),
        [presence, idActif, cleSel],
    );
    useEffect(() => {
        exporte(() => [
            { icone: "lecture", texte: "Projeter", action: () => setProjette(i) },
            { icone: "imprime", texte: "Imprimer ou PDF", raccourci: "Ctrl+P", action: () => window.print() },
            {
                icone: "telecharge",
                texte: "PowerPoint (.pptx)",
                action: () =>
                    void import("./exportPptx")
                        .then((m) => m.versPptx(liste.map(lisDiapo), nom))
                        .catch((e) => erreur(message(e))),
            },
        ]);
    }, [exporte, i, liste, nom, erreur]);

    /* ---------- Modifications ---------- */
    const fait = (f: () => void) => ecriture && doc.transact(f, "moi");
    const yd = () => liste.get(i);
    const va = (id: string) => {
        setIdD(id);
        setSel([]);
        setTexte(null);
    };
    const change = (c: Partial<Objet>, ids = sel) =>
        fait(() => {
            const o = objetsDe(yd());
            for (const id of ids)
                for (const [k, v] of Object.entries(c)) {
                    const m = o.get(id);
                    if (v === undefined) m?.delete(k);
                    else m?.set(k, v);
                }
        });
    const haut = () => Math.max(0, ...(d?.objets.map((o) => o.z) ?? []));
    const ajoute = (l: Omit<Objet, "id" | "z">[]) => {
        const ids = l.map(ident),
            z = haut();
        fait(() => l.forEach((o, k) => objetsDe(yd()).set(ids[k], yObjet({ ...o, z: z + 1 + k }))));
        setSel(ids);
        return ids;
    };
    const ajouteDiapo = (x: Partial<Diapo>, pos = i + 1) => {
        const m = yDiapo(x);
        fait(() => liste.insert(pos, [m]));
        va(String(m.get("id")));
    };
    const copieDe = (x: Diapo): Partial<Diapo> => ({ ...x, objets: x.objets.map((o) => ({ ...o, id: ident() })) });
    const deplaceDiapo = (de: number, vers: number) => {
        if (vers < 0 || vers >= diapos.length || de === vers) return;
        const m = yDiapo(diapos[de]);
        fait(() => {
            liste.delete(de);
            liste.insert(vers, [m]);
        });
        va(String(m.get("id")));
    };
    const supprimeDiapo = (k: number) => {
        if (diapos.length < 2) return;
        const s = diapos[k + 1] ?? diapos[k - 1];
        fait(() => liste.delete(k));
        va(s.id);
    };
    const efface = () => {
        fait(() => sel.forEach((id) => objetsDe(yd()).delete(id)));
        setSel([]);
    };
    const range = (sens: 1 | -1) =>
        fait(() => {
            const o = objetsDe(yd()),
                zs = d!.objets.map((x) => x.z);
            choisis.forEach((x, k) =>
                o.get(x.id)?.set("z", sens > 0 ? Math.max(...zs) + 1 + k : Math.min(...zs) - choisis.length + k),
            );
        });
    const aligne = (f: (o: Objet) => Partial<Objet>) =>
        fait(() =>
            choisis.forEach((x) => Object.entries(f(x)).forEach(([k, v]) => objetsDe(yd()).get(x.id)?.set(k, v))),
        );
    async function metImages(fs: File[], x?: number, y?: number) {
        for (const f of fs) {
            try {
                const { src, l: w, h } = await imageLegere(f),
                    k = Math.min(1, 800 / w, 520 / h);
                ajoute([
                    {
                        type: "image",
                        src,
                        w: Math.round(w * k),
                        h: Math.round(h * k),
                        x: Math.round((x ?? LARG / 2) - (w * k) / 2),
                        y: Math.round((y ?? HAUT / 2) - (h * k) / 2),
                    },
                ]);
            } catch (e) {
                erreur(message(e));
            }
        }
    }
    const forme = (f: Objet["forme"]) =>
        ajoute([
            f === "ligne" || f === "fleche"
                ? { type: "forme", forme: f, x: 440, y: 350, w: 400, h: 20, trait: "#444746", epais: 4 }
                : {
                      type: "forme",
                      forme: f,
                      x: 490,
                      y: 260,
                      w: 300,
                      h: 200,
                      fond: "#c6dafc",
                      trait: "#1a73e8",
                      epais: 2,
                  },
        ]);
    const colle = (l: Objet[]) => ajoute(l.map((o) => ({ ...o, x: o.x + 24, y: o.y + 24 })));

    /* ---------- Gestes ---------- */
    const point = (e: { clientX: number; clientY: number }) => {
        const r = scene.current!.getBoundingClientRect();
        return { x: ((e.clientX - r.left) * LARG) / r.width, y: ((e.clientY - r.top) * LARG) / r.width };
    };
    function glisse(m: (e: PointerEvent) => void, fin: () => void) {
        const u = () => {
            window.removeEventListener("pointermove", m);
            window.removeEventListener("pointerup", u);
            window.removeEventListener("pointercancel", u);
            fin();
        };
        window.addEventListener("pointermove", m);
        window.addEventListener("pointerup", u);
        window.addEventListener("pointercancel", u);
    }
    // Aimantation : bords et milieux de la diapositive et des autres objets
    function aimante(cibles: number[], vals: number[], t: number): [number, number | undefined] {
        let m = t,
            g: number | undefined,
            dx = 0;
        for (const v of vals)
            for (const c of cibles)
                if (Math.abs(c - v) < m) {
                    m = Math.abs(c - v);
                    dx = c - v;
                    g = c;
                }
        return [dx, g];
    }
    const applique = (g: Record<string, Partial<Objet>>) =>
        fait(() => {
            for (const [id, c] of Object.entries(g))
                for (const [k, v] of Object.entries(c))
                    objetsDe(yd())
                        .get(id)
                        ?.set(k, typeof v === "number" ? Math.round(v) : v);
        });
    function prend(e: React.PointerEvent, o: Objet) {
        if (e.button || texte === o.id) return;
        e.stopPropagation();
        if (!ecriture) return;
        (document.activeElement as HTMLElement | null)?.blur();
        const ids = e.shiftKey
            ? sel.includes(o.id)
                ? sel.filter((x) => x !== o.id)
                : [...sel, o.id]
            : sel.includes(o.id)
              ? sel
              : [o.id];
        setSel(ids);
        setTexte(null);
        const p = point(e),
            l0 = d!.objets.filter((x) => ids.includes(x.id)),
            reste = d!.objets.filter((x) => !ids.includes(x.id));
        if (!l0.length) return;
        const cx = [0, LARG / 2, LARG, ...reste.flatMap((x) => [x.x, x.x + x.w / 2, x.x + x.w])],
            cy = [0, HAUT / 2, HAUT, ...reste.flatMap((x) => [x.y, x.y + x.h / 2, x.y + x.h])];
        const x1 = Math.min(...l0.map((x) => x.x)),
            x2 = Math.max(...l0.map((x) => x.x + x.w)),
            y1 = Math.min(...l0.map((x) => x.y)),
            y2 = Math.max(...l0.map((x) => x.y + x.h));
        let g: Record<string, Partial<Objet>> | null = null;
        glisse(
            (q) => {
                const r = point(q);
                let dx = r.x - p.x,
                    dy = r.y - p.y;
                if (!g && Math.hypot(dx, dy) * (scene.current!.clientWidth / LARG) < 4) return;
                if (q.shiftKey) {
                    if (Math.abs(dx) > Math.abs(dy)) dy = 0;
                    else dx = 0;
                }
                const t = q.altKey ? 0 : (6 * LARG) / scene.current!.clientWidth;
                const [ax, gx] = aimante(cx, [x1 + dx, (x1 + x2) / 2 + dx, x2 + dx], t),
                    [ay, gy] = aimante(cy, [y1 + dy, (y1 + y2) / 2 + dy, y2 + dy], t);
                g = Object.fromEntries(l0.map((x) => [x.id, { x: x.x + dx + ax, y: x.y + dy + ay }]));
                setGeste(g);
                setGuides({ x: gx, y: gy });
            },
            () => {
                if (g) applique(g);
                setGeste(null);
                setGuides({});
            },
        );
    }
    function retaille(e: React.PointerEvent, o: Objet, hx: number, hy: number) {
        e.preventDefault();
        e.stopPropagation();
        const p = point(e);
        let g: Partial<Objet> | null = null;
        glisse(
            (q) => {
                const r = point(q),
                    coin = hx !== 0.5 && hy !== 0.5;
                let w = o.w + (hx === 1 ? r.x - p.x : hx === 0 ? p.x - r.x : 0),
                    h = o.h + (hy === 1 ? r.y - p.y : hy === 0 ? p.y - r.y : 0);
                if (coin && (o.type === "image") !== q.shiftKey) {
                    const k = Math.max(w / o.w, h / o.h);
                    w = o.w * k;
                    h = o.h * k;
                }
                w = Math.max(12, w);
                h = Math.max(o.type === "forme" ? 4 : 12, h);
                g = { w, h, x: hx === 0 ? o.x + o.w - w : o.x, y: hy === 0 ? o.y + o.h - h : o.y };
                setGeste({ [o.id]: g });
            },
            () => {
                if (g) applique({ [o.id]: g });
                setGeste(null);
            },
        );
    }
    function tourne(e: React.PointerEvent, o: Objet) {
        e.preventDefault();
        e.stopPropagation();
        let g: number | null = null;
        glisse(
            (q) => {
                const r = point(q);
                g = (Math.atan2(r.y - o.y - o.h / 2, r.x - o.x - o.w / 2) * 180) / Math.PI + 90;
                g = q.altKey ? g : Math.round(g / 5) * 5;
                g = ((Math.round(g) % 360) + 360) % 360;
                setGeste({ [o.id]: { r: g } });
            },
            () => {
                if (g !== null) applique({ [o.id]: { r: g } });
                setGeste(null);
            },
        );
    }
    function fond(e: React.PointerEvent) {
        if (e.button) return;
        (document.activeElement as HTMLElement | null)?.blur();
        setSel([]);
        setTexte(null);
        if (!ecriture || e.pointerType === "touch") return;
        e.preventDefault();
        const p = point(e);
        let z: typeof lasso = null;
        glisse(
            (q) => {
                const r = point(q);
                z = { x: Math.min(p.x, r.x), y: Math.min(p.y, r.y), w: Math.abs(r.x - p.x), h: Math.abs(r.y - p.y) };
                setLasso(z);
                setSel(
                    d!.objets
                        .filter((o) => o.x < z!.x + z!.w && o.x + o.w > z!.x && o.y < z!.y + z!.h && o.y + o.h > z!.y)
                        .map((o) => o.id),
                );
            },
            () => setLasso(null),
        );
    }

    /* ---------- Clavier et presse-papiers ---------- */
    const clavier = (e: KeyboardEvent) => {
        const c = e.target as HTMLElement;
        if (
            projette !== null ||
            c.isContentEditable ||
            /^(INPUT|TEXTAREA|SELECT)$/.test(c.tagName) ||
            c.closest("dialog,[role=menu]")
        )
            return;
        const ctrl = e.ctrlKey || e.metaKey,
            k = e.key.toLowerCase(),
            f = (
                { arrowup: [0, -1], arrowdown: [0, 1], arrowleft: [-1, 0], arrowright: [1, 0] } as Record<
                    string,
                    number[]
                >
            )[k];
        const agit = (g: () => void) => {
            e.preventDefault();
            g();
        };
        if (k === "f5") return agit(() => setProjette(e.shiftKey ? i : 0));
        if (f && sel.length && ecriture)
            return agit(() =>
                aligne((o) => ({ x: o.x + f[0] * (e.shiftKey ? 1 : 10), y: o.y + f[1] * (e.shiftKey ? 1 : 10) })),
            );
        if (f || k === "pagedown" || k === "pageup") {
            const n = diapos[i + (f ? f[0] || f[1] : k === "pagedown" ? 1 : -1)];
            return agit(() => n && va(n.id));
        }
        if (!ecriture) return;
        if (ctrl && k === "z") agit(() => void (e.shiftKey ? undo.redo() : undo.undo()));
        else if (ctrl && k === "y") agit(() => void undo.redo());
        else if (ctrl && k === "a") agit(() => setSel(d?.objets.map((o) => o.id) ?? []));
        else if (ctrl && k === "d") agit(() => (sel.length ? colle(choisis) : d && ajouteDiapo(copieDe(d))));
        else if (ctrl && k === "m") agit(() => ajouteDiapo(disposition("contenu")));
        else if (ctrl && k === "b" && sel.length) agit(() => change({ gras: un?.gras ? undefined : true }));
        else if (ctrl && k === "i" && sel.length) agit(() => change({ ital: un?.ital ? undefined : true }));
        else if ((k === "delete" || k === "backspace") && sel.length) agit(efface);
        else if (k === "escape") setSel([]);
        else if (k === "enter" && un?.type === "texte") agit(() => setTexte(un.id));
    };
    const pressePapiers = (e: ClipboardEvent) => {
        const c = e.target as HTMLElement;
        if (c.isContentEditable || /^(INPUT|TEXTAREA)$/.test(c.tagName) || !ecriture) return;
        if (e.type !== "paste") {
            if (!sel.length) return;
            e.preventDefault();
            presse = choisis;
            e.clipboardData?.setData(
                "text/plain",
                choisis
                    .map((o) => o.texte ?? "")
                    .filter(Boolean)
                    .join("\n"),
            );
            e.clipboardData?.setData("application/x-bolza-objets", "1");
            if (e.type === "cut") efface();
            return;
        }
        const im = [...(e.clipboardData?.files ?? [])].filter((f) => f.type.startsWith("image/")),
            t = e.clipboardData?.getData("text/plain");
        e.preventDefault();
        if (e.clipboardData?.getData("application/x-bolza-objets") && presse.length) colle(presse);
        else if (im.length) void metImages(im);
        else if (t)
            ajoute([
                {
                    type: "texte",
                    texte: t.slice(0, 5000),
                    x: 240,
                    y: 260,
                    w: 800,
                    h: 200,
                    taille: 28,
                    couleur: "#202124",
                },
            ]);
    };
    const poignees = useRef({ clavier, pressePapiers });
    useEffect(() => {
        poignees.current = { clavier, pressePapiers };
    });
    useEffect(() => {
        const k = (e: KeyboardEvent) => poignees.current.clavier(e),
            p = (e: ClipboardEvent) => poignees.current.pressePapiers(e);
        window.addEventListener("keydown", k);
        for (const t of ["copy", "cut", "paste"] as const) window.addEventListener(t, p);
        return () => {
            window.removeEventListener("keydown", k);
            for (const t of ["copy", "cut", "paste"] as const) window.removeEventListener(t, p);
        };
    }, []);
    const quitte = useCallback(() => setProjette(null), []);

    const menuObjet = (): LigneMenu[] => [
        { icone: "copie", texte: "Dupliquer", raccourci: "Ctrl+D", action: () => colle(choisis) },
        { texte: "Mettre devant", action: () => range(1) },
        { texte: "Mettre derrière", action: () => range(-1) },
        "trait",
        { texte: "Centrer dans la largeur", action: () => aligne((o) => ({ x: Math.round((LARG - o.w) / 2) })) },
        { texte: "Centrer dans la hauteur", action: () => aligne((o) => ({ y: Math.round((HAUT - o.h) / 2) })) },
        "trait",
        { icone: "corbeille", texte: "Supprimer", raccourci: "Suppr", danger: true, action: efface },
    ];
    const menuRef = useRef(menuObjet);
    useEffect(() => {
        menuRef.current = menuObjet;
    });
    const DISPO: [string, Disposition][] = [
        ["Titre", "titre"],
        ["Titre et contenu", "contenu"],
        ["Deux colonnes", "colonnes"],
        ["Vide", "vide"],
    ];
    const menuDiapo = (k: number): LigneMenu[] => [
        { icone: "copie", texte: "Dupliquer", action: () => ajouteDiapo(copieDe(diapos[k]), k + 1) },
        k > 0 && { texte: "Monter", action: () => deplaceDiapo(k, k - 1) },
        k < diapos.length - 1 && { texte: "Descendre", action: () => deplaceDiapo(k, k + 1) },
        diapos.length > 1 && { icone: "corbeille", texte: "Supprimer", danger: true, action: () => supprimeDiapo(k) },
    ];
    const tx = choisis.filter((o) => o.type === "texte"),
        fo = choisis.filter((o) => o.type !== "image"),
        ids = (x: Objet[]) => x.map((o) => o.id),
        btn = "h-8 shrink-0 cursor-pointer rounded px-2 text-sm hover:bg-black/8";
    const ech = l / LARG;
    return (
        <>
            <div className="drive-ecran flex min-h-0 grow flex-col">
                {ecriture && (
                    <Barre>
                        <button
                            type="button"
                            className={`${btn} flex items-center gap-1`}
                            onClick={(e) =>
                                ouvre(
                                    e,
                                    DISPO.map(([t, x]) => ({ texte: t, action: () => ajouteDiapo(disposition(x)) })),
                                )
                            }
                        >
                            <Icone n="plus" t={18} /> Diapositive ▾
                        </button>
                        <Trait />
                        <Outil titre="Annuler (Ctrl+Z)" action={() => undo.undo()}>
                            <Icone n="annule" t={18} />
                        </Outil>
                        <Outil titre="Rétablir (Ctrl+Y)" action={() => undo.redo()}>
                            <Icone n="refait" t={18} />
                        </Outil>
                        <Trait />
                        <Outil
                            titre="Zone de texte"
                            action={() =>
                                setTexte(
                                    ajoute([
                                        {
                                            type: "texte",
                                            texte: "",
                                            x: 340,
                                            y: 300,
                                            w: 600,
                                            h: 100,
                                            taille: 32,
                                            couleur: "#202124",
                                            vert: "top",
                                        },
                                    ])[0],
                                )
                            }
                        >
                            <span className="font-serif text-base">T</span>
                        </Outil>
                        <Outil
                            titre="Image"
                            action={() => void choisisFichier("image/*", true).then((f) => metImages(f))}
                        >
                            <Icone n="image" t={18} />
                        </Outil>
                        <button
                            type="button"
                            className={btn}
                            onClick={(e) =>
                                ouvre(
                                    e,
                                    (
                                        [
                                            ["Rectangle", "rect"],
                                            ["Rectangle arrondi", "rond"],
                                            ["Ellipse", "ellipse"],
                                            ["Triangle", "triangle"],
                                            ["Trait", "ligne"],
                                            ["Flèche", "fleche"],
                                        ] as const
                                    ).map(([t, f]) => ({ texte: t, action: () => void forme(f) })),
                                )
                            }
                        >
                            Formes ▾
                        </button>
                        {d && (
                            <Couleurs
                                titre="Fond de la diapositive"
                                valeur={d.fond}
                                vide="Blanc"
                                choisit={(c) => fait(() => yd().set("fond", c ?? "#ffffff"))}
                            >
                                <svg
                                    width="16"
                                    height="16"
                                    viewBox="0 0 24 24"
                                    fill="none"
                                    stroke="currentColor"
                                    strokeWidth="1.8"
                                >
                                    <path d="M3 5h18v14H3z" />
                                    <path d="M3 15 13 5M3 19 17 5M8 19 21 6M14 19l7-7" strokeWidth="1" />
                                </svg>
                            </Couleurs>
                        )}
                        {choisis.length > 0 && <Trait />}
                        {tx.length > 0 && (
                            <>
                                <Outil
                                    titre="Plus petit"
                                    action={() =>
                                        fait(() =>
                                            tx.forEach((o) =>
                                                objetsDe(yd())
                                                    .get(o.id)
                                                    ?.set("taille", Math.max(8, Math.round((o.taille ?? 28) / 1.15))),
                                            ),
                                        )
                                    }
                                >
                                    A−
                                </Outil>
                                <input
                                    type="number"
                                    aria-label="Taille du texte"
                                    min={6}
                                    max={400}
                                    value={tx[0].taille ?? 28}
                                    onChange={(e) =>
                                        Number(e.target.value) >= 6 &&
                                        change({ taille: Math.min(400, Number(e.target.value)) }, ids(tx))
                                    }
                                    className="h-7 w-14 shrink-0 rounded border border-[#c7c7c7] bg-white text-center text-sm"
                                />
                                <Outil
                                    titre="Plus grand"
                                    action={() =>
                                        fait(() =>
                                            tx.forEach((o) =>
                                                objetsDe(yd())
                                                    .get(o.id)
                                                    ?.set("taille", Math.min(400, Math.round((o.taille ?? 28) * 1.15))),
                                            ),
                                        )
                                    }
                                >
                                    A+
                                </Outil>
                                <Outil
                                    titre="Gras (Ctrl+B)"
                                    actif={tx[0].gras}
                                    action={() => change({ gras: tx[0].gras ? undefined : true }, ids(tx))}
                                >
                                    <b>G</b>
                                </Outil>
                                <Outil
                                    titre="Italique (Ctrl+I)"
                                    actif={tx[0].ital}
                                    action={() => change({ ital: tx[0].ital ? undefined : true }, ids(tx))}
                                >
                                    <i className="font-serif">I</i>
                                </Outil>
                                <Outil
                                    titre="Puces"
                                    actif={tx[0].puces}
                                    action={() => change({ puces: tx[0].puces ? undefined : true }, ids(tx))}
                                >
                                    •≡
                                </Outil>
                                <Couleurs
                                    titre="Couleur du texte"
                                    valeur={tx[0].couleur}
                                    vide="Automatique"
                                    choisit={(c) => change({ couleur: c ?? "#202124" }, ids(tx))}
                                >
                                    <span className="text-sm leading-none font-semibold">A</span>
                                </Couleurs>
                                {(["left", "center", "right"] as const).map((al, k) => (
                                    <Outil
                                        key={al}
                                        titre={["À gauche", "Centré", "À droite"][k]}
                                        actif={(tx[0].align ?? "left") === al}
                                        action={() => change({ align: al }, ids(tx))}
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
                                                    ][k]
                                                }
                                            />
                                        </svg>
                                    </Outil>
                                ))}
                                <select
                                    aria-label="Position verticale"
                                    value={tx[0].vert ?? "top"}
                                    onChange={(e) => change({ vert: e.target.value as Objet["vert"] }, ids(tx))}
                                    className="h-8 shrink-0 cursor-pointer rounded bg-transparent text-sm hover:bg-black/8"
                                >
                                    <option value="top">En haut</option>
                                    <option value="middle">Au milieu</option>
                                    <option value="bottom">En bas</option>
                                </select>
                            </>
                        )}
                        {fo.length > 0 && (
                            <Couleurs
                                titre="Remplissage"
                                valeur={fo[0].fond}
                                choisit={(c) => change({ fond: c ?? undefined }, ids(fo))}
                            >
                                <span
                                    className="size-3.5 rounded-sm border border-current"
                                    style={{ background: fo[0].fond }}
                                />
                            </Couleurs>
                        )}
                        {un?.type === "forme" && (
                            <>
                                <Couleurs
                                    titre="Contour"
                                    valeur={un.trait}
                                    choisit={(c) => change({ trait: c ?? undefined })}
                                >
                                    <span
                                        className="size-3.5 rounded-sm border-2 border-current"
                                        style={{ borderColor: un.trait }}
                                    />
                                </Couleurs>
                                <input
                                    type="number"
                                    aria-label="Épaisseur du contour"
                                    title="Épaisseur du contour"
                                    min={1}
                                    max={60}
                                    value={Math.round(un.epais ?? 3)}
                                    onChange={(e) =>
                                        change({ epais: Math.max(1, Math.min(60, Number(e.target.value))) })
                                    }
                                    className="h-7 w-12 shrink-0 rounded border border-[#c7c7c7] bg-white text-center text-sm"
                                />
                            </>
                        )}
                        {choisis.length > 0 && (
                            <button type="button" className={btn} onClick={(e) => ouvre(e, menuObjet())}>
                                Objet ▾
                            </button>
                        )}
                    </Barre>
                )}
                <div className="flex min-h-0 grow flex-col-reverse sm:flex-row">
                    <div className="flex shrink-0 gap-3 overflow-auto border-[#e0e3e7] bg-white p-3 max-sm:border-t sm:w-52 sm:flex-col sm:border-r">
                        {diapos.map((x, k) => (
                            <div
                                key={x.id}
                                className="flex shrink-0 gap-2"
                                draggable={ecriture}
                                onDragStart={(e) => e.dataTransfer.setData("application/x-diapo", String(k))}
                                onDragOver={(e) =>
                                    e.dataTransfer.types.includes("application/x-diapo") && e.preventDefault()
                                }
                                onDrop={(e) => {
                                    const de = e.dataTransfer.getData("application/x-diapo");
                                    if (de) {
                                        e.preventDefault();
                                        deplaceDiapo(Number(de), k);
                                    }
                                }}
                            >
                                <span className="w-4 pt-1 text-right text-xs text-[#5f6368] max-sm:hidden">
                                    {k + 1}
                                </span>
                                <button
                                    type="button"
                                    aria-label={`Diapositive ${k + 1}`}
                                    aria-current={k === i}
                                    onClick={() => va(x.id)}
                                    onContextMenu={(e) => {
                                        e.preventDefault();
                                        if (ecriture) {
                                            va(x.id);
                                            ouvreEn(e.clientX, e.clientY, menuDiapo(k));
                                        }
                                    }}
                                    className={`relative cursor-pointer rounded ring-offset-2 ${k === i ? "ring-2 ring-[#1a73e8]" : "ring-1 ring-[#dadce0] hover:ring-[#9aa0a6]"}`}
                                >
                                    <VueDiapo d={x} l={144} className="rounded" />
                                    <span className="absolute -top-1 -right-1 flex">
                                        {autres
                                            .filter((a) => a.d === x.id)
                                            .map((a) => (
                                                <i
                                                    key={a.id}
                                                    title={a.nom}
                                                    style={{ background: a.couleur }}
                                                    className="size-3 rounded-full border border-white"
                                                />
                                            ))}
                                    </span>
                                </button>
                            </div>
                        ))}
                    </div>
                    <div className="flex min-h-0 min-w-0 grow flex-col">
                        <div
                            ref={zone}
                            className="flex min-h-40 grow touch-manipulation items-center justify-center overflow-hidden bg-[#f1f3f4]"
                            onPointerDown={fond}
                            onDragOver={(e) => e.dataTransfer.types.includes("Files") && e.preventDefault()}
                            onDrop={(e) => {
                                const f = [...e.dataTransfer.files].filter((x) => x.type.startsWith("image/"));
                                if (!f.length || !ecriture) return;
                                e.preventDefault();
                                const p = point(e);
                                void metImages(f, p.x, p.y);
                            }}
                        >
                            {d && (
                                <div
                                    ref={scene}
                                    className="relative shadow-[0_1px_4px_rgba(60,64,67,.35)] select-none"
                                    style={{ width: l, height: l * (HAUT / LARG) }}
                                >
                                    <div className="absolute inset-0 overflow-hidden" style={{ background: d.fond }} />
                                    <div
                                        className="absolute top-0 left-0 origin-top-left"
                                        style={{
                                            width: LARG,
                                            height: HAUT,
                                            transform: `scale(${ech})`,
                                            clipPath: "inset(0)",
                                        }}
                                    >
                                        {d.objets.map((o0) => {
                                            const o = { ...o0, ...geste?.[o0.id] };
                                            return (
                                                <div
                                                    key={o.id}
                                                    data-objet={o.id}
                                                    className={`absolute ${ecriture ? "cursor-move touch-none" : ""}`}
                                                    style={cadre(o)}
                                                    onPointerDown={(e) => prend(e, o0)}
                                                    onDoubleClick={() =>
                                                        ecriture && o.type === "texte" && setTexte(o.id)
                                                    }
                                                    onContextMenu={(e) => {
                                                        if (!ecriture || texte === o.id) return;
                                                        e.preventDefault();
                                                        if (!sel.includes(o.id)) setSel([o.id]);
                                                        const { clientX: x, clientY: y } = e;
                                                        setTimeout(() => ouvreEn(x, y, menuRef.current()));
                                                    }}
                                                >
                                                    {texte === o.id ? (
                                                        <Saisie
                                                            o={o}
                                                            y={objetsDe(liste.get(i)).get(o.id)?.get("texte") as Y.Text}
                                                            fin={() => setTexte(null)}
                                                        />
                                                    ) : (
                                                        <Contenu o={o} />
                                                    )}
                                                    {o.type === "texte" && !o.texte && texte !== o.id && ecriture && (
                                                        <div
                                                            style={{
                                                                ...boiteTexte(o),
                                                                ...styleTexte(o),
                                                                color: "#9aa0a6",
                                                                position: "absolute",
                                                                inset: 0,
                                                            }}
                                                        >
                                                            Double-cliquez pour écrire
                                                        </div>
                                                    )}
                                                </div>
                                            );
                                        })}
                                    </div>
                                    <div
                                        className="pointer-events-none absolute top-0 left-0 origin-top-left"
                                        style={{ width: LARG, height: HAUT, transform: `scale(${ech})` }}
                                    >
                                        {autres
                                            .filter((a) => a.d === d.id)
                                            .flatMap((a) =>
                                                a.o.map((id) => {
                                                    const o = d.objets.find((x) => x.id === id);
                                                    return (
                                                        o && (
                                                            <div
                                                                key={a.id + id}
                                                                className="absolute"
                                                                style={{
                                                                    ...cadre(o),
                                                                    outline: `${2 / ech}px solid ${a.couleur}`,
                                                                }}
                                                            >
                                                                <span
                                                                    style={{
                                                                        background: a.couleur,
                                                                        fontSize: 11 / ech,
                                                                        transform: "translateY(-100%)",
                                                                    }}
                                                                    className="absolute top-0 left-0 px-1 text-white"
                                                                >
                                                                    {a.nom}
                                                                </span>
                                                            </div>
                                                        )
                                                    );
                                                }),
                                            )}
                                        {choisis.map((o0) => {
                                            const o = { ...o0, ...geste?.[o0.id] },
                                                t = 10 / ech;
                                            return (
                                                <div
                                                    key={o.id}
                                                    className="absolute"
                                                    style={{ ...cadre(o), outline: `${1.5 / ech}px solid #1a73e8` }}
                                                >
                                                    {choisis.length === 1 &&
                                                        ecriture &&
                                                        POIGNEES.map(([x, y]) => (
                                                            <span
                                                                key={`${x}${y}`}
                                                                onPointerDown={(e) => retaille(e, o0, x, y)}
                                                                style={{
                                                                    left: `${x * 100}%`,
                                                                    top: `${y * 100}%`,
                                                                    width: t,
                                                                    height: t,
                                                                    margin: -t / 2,
                                                                    borderWidth: 1.5 / ech,
                                                                    cursor:
                                                                        x === 0.5
                                                                            ? "ns-resize"
                                                                            : y === 0.5
                                                                              ? "ew-resize"
                                                                              : x === y
                                                                                ? "nwse-resize"
                                                                                : "nesw-resize",
                                                                }}
                                                                className="pointer-events-auto absolute touch-none rounded-full border-[#1a73e8] bg-white"
                                                            />
                                                        ))}
                                                    {choisis.length === 1 && ecriture && (
                                                        <span
                                                            title="Tourner"
                                                            onPointerDown={(e) => tourne(e, o0)}
                                                            style={{
                                                                left: "50%",
                                                                top: -26 / ech,
                                                                width: t * 1.2,
                                                                height: t * 1.2,
                                                                marginLeft: -t * 0.6,
                                                                borderWidth: 1.5 / ech,
                                                            }}
                                                            className="pointer-events-auto absolute cursor-grab touch-none rounded-full border-[#1a73e8] bg-[#d3e3fd]"
                                                        />
                                                    )}
                                                </div>
                                            );
                                        })}
                                        {guides.x !== undefined && (
                                            <i
                                                className="absolute inset-y-0 bg-[#d01884]"
                                                style={{ left: guides.x, width: 1 / ech }}
                                            />
                                        )}
                                        {guides.y !== undefined && (
                                            <i
                                                className="absolute inset-x-0 bg-[#d01884]"
                                                style={{ top: guides.y, height: 1 / ech }}
                                            />
                                        )}
                                        {lasso && (
                                            <div
                                                className="absolute border border-[#1a73e8] bg-[#1a73e8]/10"
                                                style={{ left: lasso.x, top: lasso.y, width: lasso.w, height: lasso.h }}
                                            />
                                        )}
                                    </div>
                                </div>
                            )}
                        </div>
                        {d && (
                            <Notes key={d.id} y={liste.get(i).get("notes") as Y.Text} v={d.notes} ecriture={ecriture} />
                        )}
                    </div>
                </div>
            </div>
            <ImpressionDiapos l={diapos} />
            {projette !== null && <Projection l={diapos} debut={projette} ferme={quitte} />}
            {menu}
        </>
    );
}

// Texte d'un objet en cours d'écriture ; les frappes des autres arrivent sans déplacer le curseur
function Saisie({ o, y, fin }: { o: Objet; y: Y.Text; fin: () => void }) {
    const ref = useRef<HTMLDivElement>(null);
    useLayoutEffect(() => {
        const el = ref.current!;
        el.textContent = y.toString();
        el.focus();
        getSelection()?.selectAllChildren(el);
        if (el.textContent) getSelection()?.collapseToEnd();
        const f = (e: Y.YTextEvent) => {
            if (el.textContent === y.toString()) return;
            const s = getSelection(),
                n = s?.rangeCount && el.contains(s.anchorNode) ? s.getRangeAt(0) : null;
            let pos = 0;
            if (n) {
                const r = document.createRange();
                r.setStart(el, 0);
                r.setEnd(n.startContainer, n.startOffset);
                pos = r.toString().length;
            }
            let k = 0;
            for (const x of e.delta) {
                if (x.retain) k += x.retain;
                else if (typeof x.insert === "string") {
                    if (k < pos) pos += x.insert.length;
                    k += x.insert.length;
                } else if (x.delete && k < pos) pos -= Math.min(x.delete, pos - k);
            }
            el.textContent = y.toString();
            if (el.firstChild) s?.collapse(el.firstChild, Math.min(pos, el.textContent.length));
        };
        y.observe(f);
        return () => y.unobserve(f);
    }, [y]);
    return (
        <div style={{ ...boiteTexte(o), ...styleTexte(o) }} className="cursor-text">
            <div
                ref={ref}
                contentEditable="plaintext-only"
                suppressContentEditableWarning
                className="min-h-[1.2em] outline-none select-text"
                style={{ paddingLeft: o.puces ? "1.1em" : undefined }}
                onInput={(e) => {
                    let t = e.currentTarget.innerText.replace(/\r/g, "");
                    if (t === "\n") t = "";
                    y.doc?.transact(() => majTexte(y, t), "moi");
                }}
                onBlur={fin}
                onKeyDown={(e) => {
                    e.stopPropagation();
                    if (e.key === "Escape") fin();
                    if (e.key === "Tab") {
                        e.preventDefault();
                        document.execCommand("insertText", false, "\t");
                    }
                }}
            />
        </div>
    );
}
function Notes({ y, v, ecriture }: { y: Y.Text; v: string; ecriture: boolean }) {
    return (
        <textarea
            aria-label="Notes"
            value={v}
            readOnly={!ecriture}
            placeholder={ecriture ? "Notes pour la présentation" : ""}
            onChange={(e) => {
                const t = e.target.value;
                y.doc?.transact(() => majTexte(y, t), "moi");
            }}
            className="h-16 shrink-0 resize-none border-t border-[#e0e3e7] bg-white px-4 py-2 text-sm outline-none max-sm:hidden"
        />
    );
}
