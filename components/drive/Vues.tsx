"use client";
import dynamic from "next/dynamic";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { affiche, formatDevine, lettre, saisie } from "@/lib/drive/formules";
import { extension, genreDe } from "@/lib/drive/genres";
import type { Diapo, FeuilleClaire } from "@/lib/drive/modeles";
import type { Element } from "@/lib/drive/types";
import { enregistreBlob, lienFichier, message, poids, url } from "./client";
import { IconeGenre } from "./icones";
import { Bouton } from "./ui";
import VueDiapo, { Projection } from "./VueDiapo";

type P = { e: Element; jeton?: string };
const Modele3D = dynamic(() => import("./Modele3D"), { ssr: false, loading: () => <Attente /> });

export const Attente = ({ t = "Chargement…" }: { t?: string }) => (
    <div className="flex size-full items-center justify-center p-8 text-center text-[#5f6368]">{t}</div>
);

function useCharge<T>(f: (s: AbortSignal) => Promise<T>, cle: string) {
    const [r, setR] = useState<{ cle: string; v?: T; e?: string }>({ cle: "" });
    const g = useRef(f);
    useEffect(() => {
        g.current = f;
    });
    useEffect(() => {
        const c = new AbortController();
        g.current(c.signal).then(
            (v) => !c.signal.aborted && setR({ cle, v }),
            (e) => !c.signal.aborted && setR({ cle, e: message(e) }),
        );
        return () => c.abort();
    }, [cle]);
    return r.cle === cle ? r : { cle };
}
async function octets(p: P, max: number, signal: AbortSignal) {
    if (p.e.taille > max)
        throw new Error(`Ce fichier est trop gros pour être affiché ici (${poids(p.e.taille)}). Téléchargez-le.`);
    const r = await fetch(lienFichier(p.jeton, p.e.chemin), { signal });
    if (!r.ok) throw new Error("Fichier introuvable.");
    return new Uint8Array(await r.arrayBuffer());
}

// Contenu venu d'un fichier : cadre isolé, sans script, sans accès au site ni au réseau
const CSS_CADRE =
    "body{font:16px/1.6 Arial,sans-serif;color:#1f1f1f;max-width:800px;margin:0 auto;padding:32px 24px;overflow-wrap:anywhere}img{max-width:100%;height:auto}table{border-collapse:collapse}td,th{border:1px solid #c7c7c7;padding:4px 8px;vertical-align:top}pre{background:#f1f3f4;padding:12px;border-radius:8px;overflow:auto}code{font-family:ui-monospace,monospace;font-size:.92em}blockquote{border-left:3px solid #c7c7c7;margin-left:0;padding-left:16px;color:#5f6368}a{color:#0b57d0}hr{border:0;border-top:1px solid #dadce0}";
export function Cadre({ html, css = CSS_CADRE }: { html: string; css?: string }) {
    const doc = `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; media-src data:; font-src data:; style-src 'unsafe-inline'"><base target="_blank"><style>${css}</style></head><body>${html}</body></html>`;
    return (
        <iframe
            title="Aperçu"
            sandbox="allow-popups allow-popups-to-escape-sandbox"
            srcDoc={doc}
            className="size-full border-0 bg-white"
        />
    );
}
export function ApercuTexte({ nom, texte }: { nom: string; texte: string }) {
    const r = useCharge(async () => {
        const g = genreDe(nom);
        if (g === "markdown") return (await import("marked")).parse(texte.replace(/^---\n[\s\S]*?\n---\n/, ""));
        if (extension(nom) === "svg")
            return `<img src="data:image/svg+xml;charset=utf-8,${encodeURIComponent(texte)}">`;
        return texte;
    }, nom + texte);
    return r.v === undefined ? <Attente /> : <Cadre html={r.v} css={genreDe(nom) === "html" ? "" : CSS_CADRE} />;
}

function VueTexte({ e, jeton }: P) {
    const r = useCharge(async (s) => {
        const u = await octets({ e, jeton }, 8e6, s);
        try {
            return new TextDecoder("utf-8", { fatal: true }).decode(u);
        } catch {
            return new TextDecoder("windows-1252").decode(u);
        }
    }, e.chemin + e.modifie);
    const riche = e.genre === "markdown" || e.genre === "html";
    const [source, setSource] = useState(false);
    if (r.e) return <Souci e={e} jeton={jeton} t={r.e} />;
    if (r.v === undefined) return <Attente />;
    return (
        <div className="flex size-full flex-col bg-white">
            {riche && (
                <div className="flex shrink-0 justify-end border-b border-[#e0e3e7] p-1">
                    <Bouton onClick={() => setSource(!source)}>{source ? "Voir la page" : "Voir le code"}</Bouton>
                </div>
            )}
            {riche && !source ? (
                <ApercuTexte nom={e.nom} texte={r.v} />
            ) : (
                <pre className="grow overflow-auto p-5 font-mono text-[13px] leading-relaxed break-words whitespace-pre-wrap">
                    {r.v.slice(0, 2e6)}
                </pre>
            )}
        </div>
    );
}
const NATIFS = ["jpg", "jpeg", "png", "gif", "webp", "avif", "svg", "bmp", "ico"];
function VueImage({ e, jeton }: P) {
    const x = extension(e.nom),
        natif = NATIFS.includes(x),
        direct = natif && (e.taille < 6e6 || x === "gif" || x === "svg");
    const [src, setSrc] = useState(
        direct ? lienFichier(jeton, e.chemin) : url("apercu", jeton, { f: e.chemin, t: "2400" }),
    );
    const [rate, setRate] = useState(0);
    const [zoom, setZoom] = useState(1);
    const ref = useRef<HTMLDivElement>(null);
    useEffect(() => {
        const d = ref.current;
        const f = (w: WheelEvent) => {
            if (!w.ctrlKey && !w.metaKey) return;
            w.preventDefault();
            setZoom((z) => Math.max(1, Math.min(12, z * (w.deltaY < 0 ? 1.15 : 1 / 1.15))));
        };
        d?.addEventListener("wheel", f, { passive: false });
        return () => d?.removeEventListener("wheel", f);
    }, []);
    if (rate > 1) return <Souci e={e} jeton={jeton} t="Cette image ne peut pas être affichée." />;
    return (
        <div
            ref={ref}
            className="flex size-full overflow-auto p-2 sm:p-6"
            onDoubleClick={() => setZoom(zoom > 1 ? 1 : 2.5)}
        >
            {/* eslint-disable-next-line @next/next/no-img-element -- fichier privé servi par l'API */}
            <img
                src={src}
                alt={e.nom}
                style={zoom > 1 ? { width: `${zoom * 100}%`, maxWidth: "none" } : undefined}
                className={`m-auto shrink-0 object-contain ${zoom > 1 ? "" : "max-h-full max-w-full"}`}
                onError={() => {
                    setRate(natif ? rate + 1 : 2);
                    setSrc(direct ? url("apercu", jeton, { f: e.chemin, t: "2400" }) : lienFichier(jeton, e.chemin));
                }}
            />
        </div>
    );
}
function VueMedia({ e, jeton }: P) {
    const [mode, setMode] = useState<"direct" | "flux" | "rate">("direct");
    const src = mode === "direct" ? lienFichier(jeton, e.chemin) : url("flux", jeton, { f: e.chemin });
    const suite = () => setMode(mode === "direct" ? "flux" : "rate");
    if (mode === "rate") return <Souci e={e} jeton={jeton} t="Ce fichier ne peut pas être lu dans le navigateur." />;
    return (
        <div className="flex size-full flex-col items-center justify-center gap-4 p-2 sm:p-6">
            {e.genre === "video" ? (
                <video
                    key={src}
                    src={src}
                    controls
                    autoPlay
                    playsInline
                    poster={url("apercu", jeton, { f: e.chemin, t: "1200" })}
                    onError={suite}
                    onLoadedMetadata={(x) => mode === "direct" && !x.currentTarget.videoWidth && suite()}
                    className="max-h-full max-w-full rounded-lg bg-black"
                />
            ) : (
                <>
                    <IconeGenre g="audio" t={96} />
                    <p className="text-center text-lg break-words">{e.nom}</p>
                    <audio key={src} src={src} controls autoPlay onError={suite} className="w-full max-w-xl" />
                </>
            )}
            {mode === "flux" && (
                <p className="text-sm text-[#5f6368]">
                    Format converti pendant la lecture : on ne peut pas avancer dans le fichier.
                </p>
            )}
        </div>
    );
}
function VuePdf({ e, jeton }: P) {
    const [natif] = useState(() => navigator.pdfViewerEnabled && matchMedia("(hover: hover)").matches);
    return natif ? (
        <iframe title={e.nom} src={lienFichier(jeton, e.chemin)} className="size-full border-0 bg-white" />
    ) : (
        <PdfPages e={e} jeton={jeton} />
    );
}
// Téléphones et tablettes : pages dessinées au fur et à mesure du défilement
function PdfPages({ e, jeton }: P) {
    const ref = useRef<HTMLDivElement>(null);
    const [err, setErr] = useState("");
    useEffect(() => {
        const d = ref.current!;
        let fini = false,
            ferme = () => {};
        (async () => {
            const lib = await import("pdfjs-dist");
            lib.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
            const tache = lib.getDocument({ url: lienFichier(jeton, e.chemin) }),
                pdf = await tache.promise;
            ferme = () => void tache.destroy();
            if (fini) return ferme();
            const p1 = (await pdf.getPage(1)).getViewport({ scale: 1 }),
                o = new IntersectionObserver(
                    (l) =>
                        l.forEach(async (x) => {
                            const c = x.target as HTMLCanvasElement;
                            if (!x.isIntersecting || c.dataset.fait) return;
                            c.dataset.fait = "1";
                            const page = await pdf.getPage(Number(c.dataset.page)),
                                v1 = page.getViewport({ scale: 1 }),
                                v = page.getViewport({
                                    scale: (c.clientWidth / v1.width) * Math.min(2, devicePixelRatio),
                                });
                            c.width = v.width;
                            c.height = v.height;
                            c.style.aspectRatio = `${v.width} / ${v.height}`;
                            await page.render({ canvas: c, viewport: v }).promise;
                        }),
                    { root: d, rootMargin: "800px" },
                );
            for (let i = 1; i <= pdf.numPages; i++) {
                const c = document.createElement("canvas");
                c.dataset.page = String(i);
                c.className = "mx-auto mb-3 block w-full max-w-[900px] bg-white shadow";
                c.style.aspectRatio = `${p1.width} / ${p1.height}`;
                d.append(c);
                o.observe(c);
            }
            const f = ferme;
            ferme = () => {
                o.disconnect();
                f();
            };
        })().catch((x) => !fini && setErr(message(x)));
        return () => {
            fini = true;
            ferme();
            d.replaceChildren();
        };
    }, [e.chemin, jeton]);
    return err ? (
        <Souci e={e} jeton={jeton} t="Ce PDF ne peut pas être affiché." />
    ) : (
        <div ref={ref} className="size-full overflow-y-auto p-2" />
    );
}
function VueWord({ e, jeton }: P) {
    const r = useCharge(async (s) => {
        const u = await octets({ e, jeton }, 60e6, s),
            d = document.createElement("div"),
            st = document.createElement("div");
        const { renderAsync } = await import("docx-preview");
        await renderAsync(u, d, st, {
            useBase64URL: true,
            inWrapper: true,
            ignoreLastRenderedPageBreak: false,
            breakPages: true,
        });
        return st.innerHTML + d.innerHTML;
    }, e.chemin + e.modifie);
    if (r.e) return <Souci e={e} jeton={jeton} t={r.e} />;
    return r.v === undefined ? (
        <Attente />
    ) : (
        <Cadre
            html={r.v}
            css="body{margin:0;background:#f8f9fa}.docx-wrapper{background:#f8f9fa!important;padding:16px!important}.docx-wrapper>section.docx{box-shadow:0 1px 3px rgba(60,64,67,.3)!important;max-width:100%;margin-bottom:16px!important}"
        />
    );
}
function VueTableau({ e, jeton }: P) {
    const r = useCharge(async (s) => {
        const o = await import("@/lib/drive/office"),
            x = extension(e.nom),
            u = await octets({ e, jeton }, 40e6, s);
        if (x === "xls" || x === "xlsb") throw new Error("vieux");
        let l: FeuilleClaire[];
        if (x === "csv" || x === "tsv") {
            let t;
            try {
                t = new TextDecoder("utf-8", { fatal: true }).decode(u);
            } catch {
                t = new TextDecoder("windows-1252").decode(u);
            }
            l = [o.csvVersFeuille(t, e.nom, x === "tsv")];
        } else l = o.lisXlsx(u);
        return { l, calc: o.calculDe(l) };
    }, e.chemin + e.modifie);
    const [i, setI] = useState(0);
    const [max, setMax] = useState(300);
    if (r.e) return <VueBrute e={e} jeton={jeton} texte />;
    if (!r.v) return <Attente />;
    const f = r.v.l[Math.min(i, r.v.l.length - 1)];
    if (!f) return <Attente t="Ce classeur est vide." />;
    const nc = Math.min(f.colonnes, 100);
    return (
        <div className="flex size-full flex-col bg-white">
            <div
                className="grow overflow-auto"
                onScroll={(x) =>
                    x.currentTarget.scrollTop + x.currentTarget.clientHeight > x.currentTarget.scrollHeight - 800 &&
                    max < f.lignes &&
                    setMax(max + 300)
                }
            >
                <table className="border-separate border-spacing-0 text-[13px]">
                    <thead>
                        <tr>
                            <th className="sticky top-0 left-0 z-20 min-w-11 border-r border-b border-[#c0c3c7] bg-[#f8f9fa]" />
                            {Array.from({ length: nc }, (_, c) => (
                                <th
                                    key={c}
                                    style={{ minWidth: f.largeurs[c] ?? 90 }}
                                    className="sticky top-0 z-10 border-r border-b border-[#c0c3c7] bg-[#f8f9fa] px-2 py-0.5 text-xs font-normal text-[#444746]"
                                >
                                    {lettre(c)}
                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody>
                        {Array.from({ length: Math.min(f.lignes, max) }, (_, l) => (
                            <tr key={l}>
                                <th className="sticky left-0 border-r border-b border-[#e1e3e6] bg-[#f8f9fa] px-1 text-xs font-normal text-[#444746]">
                                    {l + 1}
                                </th>
                                {Array.from({ length: nc }, (_, c) => {
                                    const k = `${l},${c}`,
                                        b = f.cellules[k] ?? "",
                                        s = f.styles[k] ?? {},
                                        v = b ? r.v!.calc.valeur(f.nom, l, c) : null;
                                    return (
                                        <td
                                            key={c}
                                            style={{
                                                fontWeight: s.g && 700,
                                                fontStyle: s.i && "italic",
                                                textDecoration: s.s ? "underline" : s.b ? "line-through" : undefined,
                                                color: s.c,
                                                background: s.f,
                                                textAlign: s.a ?? (typeof v === "number" ? "right" : undefined),
                                                maxWidth: Math.max(360, f.largeurs[c] ?? 0),
                                            }}
                                            className="h-6 border-r border-b border-[#e1e3e6] px-1.5 align-top whitespace-pre-wrap"
                                        >
                                            {affiche(v, s.n ?? (b[0] === "=" ? formatDevine(b) : saisie(b).f), s.d)}
                                        </td>
                                    );
                                })}
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
            {r.v.l.length > 1 && (
                <div className="flex h-10 shrink-0 overflow-x-auto border-t border-[#e0e3e7] bg-[#f8fafd] text-sm">
                    {r.v.l.map((x, k) => (
                        <button
                            key={k}
                            type="button"
                            onClick={() => {
                                setI(k);
                                setMax(300);
                            }}
                            className={`shrink-0 cursor-pointer px-4 ${x === f ? "border-b-2 border-[#188038] font-medium text-[#137333]" : "text-[#444746]"}`}
                        >
                            {x.nom}
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
}
function VuePptx({ e, jeton }: P) {
    const r = useCharge(
        async (s) => (await import("@/lib/drive/office")).lisPptx(await octets({ e, jeton }, 150e6, s)),
        e.chemin + e.modifie,
    );
    if (r.e) return <Souci e={e} jeton={jeton} t={r.e} />;
    return r.v ? <Diapos l={r.v} /> : <Attente />;
}
export function Diapos({ l }: { l: Diapo[] }) {
    const ref = useRef<HTMLDivElement>(null);
    const [w, setW] = useState(0);
    const [proj, setProj] = useState<number | null>(null);
    useEffect(() => {
        const o = new ResizeObserver(([x]) => setW(Math.min(960, x.contentRect.width - 24)));
        o.observe(ref.current!);
        return () => o.disconnect();
    }, []);
    const ferme = useMemo(() => () => setProj(null), []);
    return (
        <div ref={ref} className="size-full overflow-y-auto py-4">
            {w > 0 &&
                l.map((d, i) => (
                    <button
                        key={d.id}
                        type="button"
                        title="Projeter"
                        onClick={() => setProj(i)}
                        className="mx-auto mb-4 block cursor-pointer shadow-[0_1px_4px_rgba(60,64,67,.35)] [content-visibility:auto]"
                    >
                        <VueDiapo d={d} l={w} />
                    </button>
                ))}
            {proj !== null && <Projection l={l} debut={proj} ferme={ferme} />}
        </div>
    );
}
function VueBureau({ e, jeton }: P) {
    const r = useCharge(async (s) => {
        const o = await import("@/lib/drive/office"),
            x = extension(e.nom),
            u = await octets({ e, jeton }, 60e6, s);
        if (x === "rtf")
            return `<div style="white-space:pre-wrap">${o.rtfVersTexte(new TextDecoder("windows-1252").decode(u)).replace(/&/g, "&amp;").replace(/</g, "&lt;")}</div>`;
        if (["pages", "key", "numbers"].includes(x)) {
            const z = o.deplie(u),
                p = z["preview.jpg"] ?? z["QuickLook/Thumbnail.jpg"];
            if (!p) throw new Error("vide");
            return `<img src="${await new Promise((ok) => {
                const f = new FileReader();
                f.onload = () => ok(f.result);
                f.readAsDataURL(new Blob([p as Uint8Array<ArrayBuffer>], { type: "image/jpeg" }));
            })}">`;
        }
        return o.odtVersHtml(u);
    }, e.chemin + e.modifie);
    if (r.e) return <VueBrute e={e} jeton={jeton} texte />;
    return r.v === undefined ? <Attente /> : <Cadre html={r.v} />;
}
function VuePolice({ e, jeton }: P) {
    const f = "apercu-" + e.modifie.toString(36).replace(".", "");
    const r = useCharge(async () => {
        const p = await new FontFace(f, `url("${lienFichier(jeton, e.chemin)}")`).load();
        document.fonts.add(p);
        return true;
    }, e.chemin + e.modifie);
    if (r.e) return <Souci e={e} jeton={jeton} t="Cette police ne peut pas être affichée." />;
    return (
        <div className="size-full overflow-auto bg-white p-6 sm:p-12" style={{ fontFamily: `"${f}"` }}>
            {r.v &&
                [72, 40, 26, 18].map((t) => (
                    <p key={t} style={{ fontSize: t }} className="mb-6 leading-tight break-words">
                        Portez ce vieux whisky au juge blond qui fume. ÀÉÈÇŒ 0123456789 &amp;?!
                    </p>
                ))}
        </div>
    );
}

type Entree = { nom: string; taille: number; compresse: number; methode: number; pos: number };
async function bout(p: P, a: number, b: number, s?: AbortSignal) {
    const r = await fetch(lienFichier(p.jeton, p.e.chemin), { headers: { Range: `bytes=${a}-${b}` }, signal: s });
    if (!r.ok) throw new Error("Fichier introuvable.");
    return new Uint8Array(await r.arrayBuffer());
}
// Sommaire d'un zip : seule la fin du fichier est téléchargée
function VueZip({ e, jeton }: P) {
    const [err, setErr] = useState("");
    const r = useCharge(async (s) => {
        const t = e.taille,
            de = Math.max(0, t - 66000),
            q = await bout({ e, jeton }, de, t - 1, s),
            v = new DataView(q.buffer);
        let i = q.length - 22;
        while (i >= 0 && v.getUint32(i, true) !== 0x06054b50) i--;
        if (i < 0) throw new Error("sommaire");
        let n = v.getUint32(i + 12, true),
            o = v.getUint32(i + 16, true);
        if (o === 0xffffffff || n === 0xffffffff) {
            const j = Number(v.getBigUint64(i - 20 + 8, true)) - de;
            n = Number(v.getBigUint64(j + 40, true));
            o = Number(v.getBigUint64(j + 48, true));
        }
        if (n > 30e6) throw new Error("sommaire");
        const c = await bout({ e, jeton }, o, o + n - 1, s),
            w = new DataView(c.buffer),
            l: Entree[] = [];
        for (let k = 0; k + 46 <= c.length && w.getUint32(k, true) === 0x02014b50;) {
            const ln = w.getUint16(k + 28, true),
                lx = w.getUint16(k + 30, true),
                lc = w.getUint16(k + 32, true),
                b = c.subarray(k + 46, k + 46 + ln),
                x = {
                    nom: new TextDecoder(w.getUint16(k + 8, true) & 0x800 ? "utf-8" : "windows-1252").decode(b),
                    methode: w.getUint16(k + 10, true),
                    compresse: w.getUint32(k + 20, true),
                    taille: w.getUint32(k + 24, true),
                    pos: w.getUint32(k + 42, true),
                };
            for (let z = k + 46 + ln; z < k + 46 + ln + lx; z += 4 + w.getUint16(z + 2, true))
                if (w.getUint16(z, true) === 1) {
                    let y = z + 4;
                    for (const f of ["taille", "compresse", "pos"] as const)
                        if (x[f] === 0xffffffff) {
                            x[f] = Number(w.getBigUint64(y, true));
                            y += 8;
                        }
                }
            l.push(x);
            k += 46 + ln + lx + lc;
        }
        return l
            .filter((x) => !x.nom.startsWith("__MACOSX/"))
            .sort((a, b) => a.nom.localeCompare(b.nom, "fr", { numeric: true }));
    }, e.chemin + e.modifie);
    if (r.e) return <VueBrute e={e} jeton={jeton} />;
    if (!r.v) return <Attente />;
    async function sort(x: Entree) {
        try {
            if (x.compresse > 300e6)
                throw new Error("Ce fichier est trop gros pour être extrait ici : téléchargez l'archive.");
            const t = await bout({ e, jeton }, x.pos, x.pos + 29),
                v = new DataView(t.buffer),
                d = x.pos + 30 + v.getUint16(26, true) + v.getUint16(28, true);
            const u = x.compresse ? await bout({ e, jeton }, d, d + x.compresse - 1) : new Uint8Array();
            if (x.methode !== 0 && x.methode !== 8) throw new Error("Compression non prise en charge.");
            enregistreBlob(
                new Blob([
                    (x.methode
                        ? (await import("fflate")).inflateSync(u, { out: new Uint8Array(x.taille) })
                        : u) as Uint8Array<ArrayBuffer>,
                ]),
                x.nom.split("/").pop()!,
            );
        } catch (z) {
            setErr(message(z));
        }
    }
    const fichiers = r.v.filter((x) => !x.nom.endsWith("/"));
    return (
        <div className="size-full overflow-auto bg-white p-4 sm:p-8">
            <p className="mb-3 text-sm text-[#5f6368]">
                {fichiers.length.toLocaleString("fr")} fichiers, {poids(fichiers.reduce((n, x) => n + x.taille, 0))} une
                fois extraits. Cliquez sur un fichier pour le télécharger seul.
            </p>
            {err && <p className="mb-3 text-sm text-[#b3261e]">{err}</p>}
            {fichiers.slice(0, 3000).map((x) => (
                <button
                    key={x.nom + x.pos}
                    type="button"
                    onClick={() => void sort(x)}
                    className="flex w-full cursor-pointer items-center gap-3 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-black/5"
                >
                    <IconeGenre g={genreDe(x.nom)} t={20} />
                    <span className="min-w-0 grow break-all">{x.nom}</span>
                    <span className="shrink-0 text-[#5f6368]">{poids(x.taille)}</span>
                </button>
            ))}
        </div>
    );
}
// Tout le reste : texte lisible s'il y en a, sinon les premiers octets
function VueBrute({ e, jeton, texte = false }: P & { texte?: boolean }) {
    const r = useCharge(async (s) => {
        if (!e.taille) return { t: "", u: new Uint8Array(), clair: true };
        const u = await bout({ e, jeton }, 0, Math.min(e.taille, texte ? 20e6 : 262144) - 1, s);
        let clair = !u.subarray(0, 65536).includes(0),
            t = "";
        if (clair)
            try {
                t = new TextDecoder("utf-8", { fatal: true }).decode(u, { stream: true });
            } catch {
                clair = false;
            }
        return { t: clair ? t : texte ? (await import("@/lib/drive/office")).chainesLisibles(u) : "", u, clair };
    }, e.chemin + e.modifie);
    if (r.e) return <Souci e={e} jeton={jeton} t={r.e} />;
    if (!r.v) return <Attente />;
    const { t, u, clair } = r.v;
    const hexa = () =>
        Array.from({ length: Math.ceil(Math.min(u.length, 4096) / 16) }, (_, i) => {
            const b = [...u.subarray(i * 16, i * 16 + 16)];
            return `${(i * 16).toString(16).padStart(6, "0")}  ${b
                .map((x) => x.toString(16).padStart(2, "0"))
                .join(" ")
                .padEnd(47)}  ${b.map((x) => (x > 31 && x < 127 ? String.fromCharCode(x) : "·")).join("")}`;
        }).join("\n");
    return (
        <div className="flex size-full flex-col bg-white">
            {!clair && (
                <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[#e0e3e7] px-5 py-3 text-sm text-[#444746]">
                    <span>
                        {t
                            ? "Ancien format : voici son texte, sans la mise en page."
                            : "Ce format n'a pas d'aperçu : voici le début de son contenu."}
                    </span>
                    <a href={lienFichier(jeton, e.chemin, true)} className="text-[#0b57d0]">
                        Télécharger
                    </a>
                </div>
            )}
            <pre
                className={`grow overflow-auto p-5 text-[13px] leading-relaxed ${t && !clair ? "font-sans whitespace-pre-wrap" : "font-mono"} ${clair ? "whitespace-pre-wrap" : ""}`}
            >
                {t || (u.length ? hexa() : "Fichier vide.")}
            </pre>
        </div>
    );
}
function Souci({ e, jeton, t }: P & { t: string }) {
    return (
        <div className="flex size-full flex-col items-center justify-center gap-4 p-8 text-center">
            <IconeGenre g={e.genre} t={72} />
            <p className="max-w-md">{t}</p>
            <a
                href={lienFichier(jeton, e.chemin, true)}
                className="rounded-full bg-[#0b57d0] px-5 py-2 text-sm font-medium text-white"
            >
                Télécharger ({poids(e.taille)})
            </a>
        </div>
    );
}
export default function Vue({ e, jeton }: P): ReactNode {
    const p = { e, jeton };
    switch (e.genre) {
        case "image":
            return <VueImage {...p} />;
        case "video":
        case "audio":
            return <VueMedia {...p} />;
        case "pdf":
            return <VuePdf {...p} />;
        case "texte":
        case "markdown":
        case "html":
            return <VueTexte {...p} />;
        case "word":
            return <VueWord {...p} />;
        case "excel":
            return <VueTableau {...p} />;
        case "powerpoint":
            return <VuePptx {...p} />;
        case "bureau":
            return <VueBureau {...p} />;
        case "modele3d":
            return (
                <Modele3D
                    src={lienFichier(jeton, e.chemin)}
                    ext={extension(e.nom)}
                    taille={e.taille}
                    secours={<Souci {...p} t="Ce modèle ne peut pas être affiché." />}
                />
            );
        case "police":
            return <VuePolice {...p} />;
        case "archive":
            return ["zip", "cbz", "epub", "jar", "apk"].includes(extension(e.nom)) ? (
                <VueZip {...p} />
            ) : (
                <VueBrute {...p} />
            );
        default:
            return <VueBrute {...p} />;
    }
}
