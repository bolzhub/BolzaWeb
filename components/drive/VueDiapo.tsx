"use client";
import { useEffect, useState, type CSSProperties } from "react";
import { HAUT, LARG, type Diapo, type Objet } from "@/lib/drive/modeles";

const VERT = { top: "flex-start", middle: "center", bottom: "flex-end" } as const;
export const cadre = (o: Objet): CSSProperties => ({
    left: o.x,
    top: o.y,
    width: o.w,
    height: o.h,
    transform: o.r ? `rotate(${o.r}deg)` : undefined,
});
export const styleTexte = (o: Objet): CSSProperties => ({
    fontSize: o.taille ?? 28,
    color: o.couleur ?? "#202124",
    fontWeight: o.gras ? 700 : 400,
    fontStyle: o.ital ? "italic" : undefined,
    textAlign: o.align,
    lineHeight: 1.2,
    fontFamily: o.police ?? "Arial, sans-serif",
    whiteSpace: "pre-wrap",
    overflowWrap: "anywhere",
});
export const boiteTexte = (o: Objet): CSSProperties => ({
    display: "flex",
    flexDirection: "column",
    justifyContent: VERT[o.vert ?? "top"],
    background: o.fond,
    padding: "6px 10px",
    width: "100%",
    height: "100%",
});

export function Forme({ o }: { o: Objet }) {
    const e = o.trait ? (o.epais ?? 3) : 0,
        p = { fill: o.fond ?? "none", stroke: o.trait ?? "none", strokeWidth: e },
        w = Math.max(o.w - e, 1),
        h = Math.max(o.h - e, 1),
        m = e / 2;
    const ligne = o.forme === "ligne" || o.forme === "fleche",
        plat = o.h < o.w / 12 || o.h < 8;
    const y = plat ? o.h / 2 : 0,
        y2 = plat ? o.h / 2 : o.h,
        n = Math.hypot(o.w, y2 - y) || 1,
        ux = o.w / n,
        uy = (y2 - y) / n,
        t = Math.max(12, e * 4);
    return (
        <svg width={o.w} height={o.h} className="block overflow-visible">
            {ligne ? (
                <>
                    <line
                        x1={0}
                        y1={y}
                        x2={o.forme === "fleche" ? o.w - ux * t * 0.7 : o.w}
                        y2={o.forme === "fleche" ? y2 - uy * t * 0.7 : y2}
                        stroke={o.trait ?? "#444746"}
                        strokeWidth={e || 3}
                    />
                    {o.forme === "fleche" && (
                        <path
                            d={`M${o.w} ${y2}L${o.w - ux * t - uy * t * 0.5} ${y2 - uy * t + ux * t * 0.5}L${o.w - ux * t + uy * t * 0.5} ${y2 - uy * t - ux * t * 0.5}Z`}
                            fill={o.trait ?? "#444746"}
                        />
                    )}
                </>
            ) : o.forme === "ellipse" ? (
                <ellipse cx={o.w / 2} cy={o.h / 2} rx={w / 2} ry={h / 2} {...p} />
            ) : o.forme === "triangle" ? (
                <path d={`M${o.w / 2} ${m}L${o.w - m} ${o.h - m}H${m}Z`} strokeLinejoin="round" {...p} />
            ) : (
                <rect x={m} y={m} width={w} height={h} rx={o.forme === "rond" ? Math.min(w, h) * 0.16 : 0} {...p} />
            )}
        </svg>
    );
}
export function Contenu({ o }: { o: Objet }) {
    if (o.type === "forme") return <Forme o={o} />;
    if (o.type === "image")
        return (
            // eslint-disable-next-line @next/next/no-img-element
            <img
                src={o.src?.startsWith("data:image/") ? o.src : undefined}
                alt=""
                draggable={false}
                className="block size-full object-fill"
            />
        );
    return (
        <div style={{ ...boiteTexte(o), ...styleTexte(o) }}>
            {o.puces ? (
                (o.texte ?? "").split("\n").map((l, i) => {
                    const n = /^\t*/.exec(l)![0].length;
                    return (
                        <div
                            key={i}
                            style={{ paddingLeft: `${1.1 + n * 1.1}em`, textIndent: "-0.8em", marginBottom: "0.25em" }}
                        >
                            {l.trim() ? "• " + l.trimStart() : "\u00a0"}
                        </div>
                    );
                })
            ) : (
                <div>
                    {o.texte}
                    {o.texte?.endsWith("\n") && "\u00a0"}
                </div>
            )}
        </div>
    );
}
// Diapositive entière, mise à l'échelle de la largeur demandée
export default function VueDiapo({ d, l, className = "" }: { d: Diapo; l: number; className?: string }) {
    return (
        <div className={`relative overflow-hidden ${className}`} style={{ width: l, height: (l * HAUT) / LARG }}>
            <div
                className="absolute top-0 left-0 origin-top-left overflow-hidden"
                style={{ width: LARG, height: HAUT, background: d.fond, transform: `scale(${l / LARG})` }}
            >
                {d.objets.map((o) => (
                    <div key={o.id} className="absolute" style={cadre(o)}>
                        <Contenu o={o} />
                    </div>
                ))}
            </div>
        </div>
    );
}

// Projection plein écran : flèches, espace, clic ou glissement du doigt
export function Projection({ l, debut = 0, ferme }: { l: Diapo[]; debut?: number; ferme: () => void }) {
    const [i, setI] = useState(debut);
    const [t, setT] = useState({ w: innerWidth, h: innerHeight });
    useEffect(() => {
        let plein = false;
        document.documentElement.requestFullscreen?.().then(
            () => (plein = true),
            () => {},
        );
        const n = (d: number) => setI((x) => Math.max(0, Math.min(l.length - 1, x + d)));
        const k = (e: KeyboardEvent) => {
            e.stopPropagation();
            if (["ArrowRight", "ArrowDown", "PageDown", " ", "Enter"].includes(e.key)) n(1);
            else if (["ArrowLeft", "ArrowUp", "PageUp", "Backspace"].includes(e.key)) n(-1);
            else if (e.key === "Home") setI(0);
            else if (e.key === "End") setI(l.length - 1);
            else if (e.key === "Escape") ferme();
            else return;
            e.preventDefault();
        };
        const r = () => setT({ w: innerWidth, h: innerHeight }),
            f = () => plein && !document.fullscreenElement && ferme();
        window.addEventListener("keydown", k, true);
        window.addEventListener("resize", r);
        document.addEventListener("fullscreenchange", f);
        return () => {
            window.removeEventListener("keydown", k, true);
            window.removeEventListener("resize", r);
            document.removeEventListener("fullscreenchange", f);
            if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
        };
    }, [l.length, ferme]);
    const d = l[Math.min(i, l.length - 1)],
        w = Math.min(t.w, (t.h * LARG) / HAUT);
    return (
        <div
            className="fixed inset-0 z-[80] flex items-center justify-center bg-black"
            onClick={(e) => setI((x) => Math.max(0, Math.min(l.length - 1, x + (e.clientX < innerWidth / 4 ? -1 : 1))))}
        >
            {d && <VueDiapo d={d} l={w} />}
            <div className="absolute right-3 bottom-3 flex items-center gap-3 rounded-full bg-black/60 px-4 py-1.5 text-sm text-white opacity-60 hover:opacity-100">
                {i + 1} / {l.length}
                <button
                    type="button"
                    className="cursor-pointer"
                    onClick={(e) => {
                        e.stopPropagation();
                        ferme();
                    }}
                >
                    Quitter
                </button>
            </div>
        </div>
    );
}
// Une diapositive par page à l'impression (et dans le PDF)
export function ImpressionDiapos({ l }: { l: Diapo[] }) {
    return (
        <div className="drive-impression">
            <style>{"@page { size: 1280px 720px; margin: 0 }"}</style>
            {l.map((d, i) => (
                <div key={d.id} style={{ breakAfter: i < l.length - 1 ? "page" : "auto", breakInside: "avoid" }}>
                    <VueDiapo d={d} l={LARG} />
                </div>
            ))}
        </div>
    );
}
