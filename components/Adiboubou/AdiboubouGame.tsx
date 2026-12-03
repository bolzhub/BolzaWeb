"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import HomeBunny from "@/components/site/HomeBunny";
import LanguageSwitch from "@/components/i18n/LanguageSwitch";
import { useLang } from "@/lib/i18n/LanguageContext";
import { COLS, ROWS, checkerRegles, newGame, rewind, step, type Game, type Pos } from "@/lib/Adiboubou/engine";
import { LEVELS } from "@/lib/Adiboubou/levels";

const BG = "#2b231c"; // fond de la page
const BOARD = "#3b3026"; // fond du plateau (brun de l'original, sans son image de fond)
const CREAM = "#f3ecdc";
const ASSETS = "/projects/adiboubou";
const SWITCH_THEME = { track: "#3b3026", active: CREAM, activeText: BG, text: CREAM };

const TEXT = {
    en: {
        level: "Level",
        undo: "Undo",
        restart: "Restart",
        next: "Next level",
        help: "Arrow keys to move · Z to undo · R to restart. Push the words to change the rules.",
        helpTouch:
            "Swipe on the board or use the arrows. Push the words to change the rules. Best played with your phone sideways.",
        noYou: "Nobody is YOU any more: undo (Z) or restart (R).",
        duh: "Grass is greener… DUH. Undo (Z) to carry on.",
        last: "That was the last level!",
        credit: "A game created by Thomas Bouchet and Bolzano, coded in Python with Tkinter in 2021 and brought to the browser. Inspired by Baba Is You.",
        source: "Source code",
        loading: "Loading…",
    },
    fr: {
        level: "Niveau",
        undo: "Annuler",
        restart: "Recommencer",
        next: "Niveau suivant",
        help: "Flèches pour bouger · Z pour revenir en arrière · R pour recommencer. Pousse les mots pour changer les règles.",
        helpTouch:
            "Glisse sur le plateau ou utilise les flèches. Pousse les mots pour changer les règles. Plus confortable avec le téléphone à l’horizontale.",
        noYou: "Plus personne n'est YOU : reviens en arrière (Z) ou recommence (R).",
        duh: "Grass is greener… DUH. Reviens en arrière (Z) pour continuer.",
        last: "C'était le dernier niveau !",
        credit: "Une création de Thomas Bouchet et Bolzano, codée en Python avec Tkinter en 2021 et adaptée ici pour le navigateur. Inspiré de Baba Is You.",
        source: "Code source",
        loading: "Chargement…",
    },
};

// Image de chaque mot : noms, IS et TEXT en couleur sur fond transparent, propriétés dans une pastille (comme l'original)
const WORD_IMAGES: Record<string, string> = {
    anne: "words/anne",
    auriane: "words/aurianne",
    "good champi": "words/good_champi",
    "bad champi": "words/bad_champi",
    wall: "words/wall",
    grass: "words/grass",
    door: "words/door",
    text: "words/text",
    is: "words/is",
    open: "rules/open",
    hot: "rules/hot",
    stop: "rules/stop",
    death: "rules/death",
    shut: "rules/shut",
    melt: "rules/melt",
    win: "rules/win",
    greener: "rules/greener",
    blue: "rules/blue",
    push: "rules/push",
    weak: "rules/weak",
    you: "rules/you",
};
const OBJECT_IMAGES = ["anne", "auriane", "good champi", "bad champi", "wall", "grass", "door"];
const spriteName = (mot: string, blue: boolean) => `sprites/${blue ? "blue_" : ""}${mot.replace(" ", "_")}`;

function allImagePaths() {
    const paths = new Set(Object.values(WORD_IMAGES));
    for (const mot of OBJECT_IMAGES) {
        paths.add(spriteName(mot, false));
        paths.add(spriteName(mot, true));
    }
    paths.add("victory");
    paths.add("DUH");
    return [...paths];
}

type Images = Record<string, HTMLImageElement>;

function useImages() {
    const [images, setImages] = useState<Images | null>(null);
    useEffect(() => {
        let alive = true;
        const paths = allImagePaths();
        Promise.all(
            paths.map(
                (p) =>
                    new Promise<[string, HTMLImageElement]>((resolve) => {
                        const img = new Image();
                        img.onload = img.onerror = () => resolve([p, img]);
                        img.src = `${ASSETS}/${p}.png`;
                    }),
            ),
        ).then((entries) => alive && setImages(Object.fromEntries(entries)));
        return () => {
            alive = false;
        };
    }, []);
    return images;
}

const DIRECTIONS: Record<string, Pos> = {
    ArrowLeft: [-1, 0],
    ArrowRight: [1, 0],
    ArrowUp: [0, -1],
    ArrowDown: [0, 1],
};

export default function AdiboubouGame() {
    const lang = useLang();
    const t = TEXT[lang];
    const images = useImages();
    const [level, setLevel] = useState(0);
    const [game, setGame] = useState<Game>(() => newGame(LEVELS[0]));
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const touchStart = useRef<{ x: number; y: number } | null>(null);

    const verdict = checkerRegles(game.regles);
    const victory = game.won || verdict === "victory";

    const startLevel = useCallback((n: number) => {
        setLevel(n);
        setGame(newGame(LEVELS[n]));
    }, []);
    const move = useCallback((d: Pos) => setGame((g) => step(g, d)), []);
    const undo = useCallback(() => setGame((g) => rewind(g)), []);
    const restart = useCallback(() => setGame(newGame(LEVELS[level])), [level]);

    // Clavier : flèches, Z (ou Retour arrière) pour annuler, R pour recommencer, Entrée pour le niveau suivant
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (e.metaKey || e.ctrlKey || e.altKey) return;
            const d = DIRECTIONS[e.key];
            if (d) {
                e.preventDefault();
                move(d);
            } else if (e.key === "z" || e.key === "Z" || e.key === "Backspace") {
                e.preventDefault();
                undo();
            } else if (e.key === "r" || e.key === "R") {
                restart();
            } else if (e.key === "Enter" && victory && level < LEVELS.length - 1) {
                startLevel(level + 1);
            }
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [move, undo, restart, startLevel, victory, level]);

    // Dessin du plateau
    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas || !images) return;
        const cell = 48;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = COLS * cell * dpr;
        canvas.height = ROWS * cell * dpr;
        const ctx = canvas.getContext("2d")!;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.imageSmoothingQuality = "high";

        ctx.fillStyle = BOARD;
        ctx.fillRect(0, 0, COLS * cell, ROWS * cell);
        // quadrillage discret
        ctx.fillStyle = "rgba(243, 236, 220, 0.05)";
        for (let x = 1; x < COLS; x++)
            for (let y = 1; y < ROWS; y++) ctx.fillRect(x * cell - 1.5, y * cell - 1.5, 3, 3);

        const draw = (key: string, [x, y]: Pos) => {
            const img = images[key];
            if (img?.naturalWidth) ctx.drawImage(img, x * cell + 1, y * cell + 1, cell - 2, cell - 2);
        };
        // mots d'abord, objets par-dessus (même ordre que l'original)
        for (const b of game.blocs) {
            if (b.position[0] < 0) continue;
            const key = WORD_IMAGES[b.mot];
            if (key) draw(key, b.position);
            else {
                ctx.fillStyle = CREAM;
                ctx.font = `700 ${cell * 0.24}px sans-serif`;
                ctx.textAlign = "center";
                ctx.textBaseline = "middle";
                ctx.fillText(b.mot.toUpperCase(), (b.position[0] + 0.5) * cell, (b.position[1] + 0.5) * cell);
            }
        }
        for (const o of game.obstacles) {
            if (o.position[0] < 0 || !OBJECT_IMAGES.includes(o.mot)) continue;
            draw(spriteName(o.mot, game.regles.includes(`${o.mot} is blue`)), o.position);
        }

        const overlay = victory ? images.victory : verdict === "duh" ? images.DUH : null;
        if (overlay?.naturalWidth) {
            ctx.fillStyle = "rgba(43, 35, 28, 0.72)";
            ctx.fillRect(0, 0, COLS * cell, ROWS * cell);
            ctx.drawImage(overlay, 0, 0, COLS * cell, ROWS * cell);
        }
    }, [images, game, victory, verdict]);

    // Glisser sur le plateau (portable)
    const onTouchStart = (e: React.TouchEvent) => {
        const p = e.touches[0];
        touchStart.current = { x: p.clientX, y: p.clientY };
    };
    const onTouchEnd = (e: React.TouchEvent) => {
        const s = touchStart.current;
        touchStart.current = null;
        if (!s) return;
        const p = e.changedTouches[0];
        const dx = p.clientX - s.x;
        const dy = p.clientY - s.y;
        if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
        move(Math.abs(dx) > Math.abs(dy) ? [Math.sign(dx), 0] : [0, Math.sign(dy)]);
    };

    const message = victory
        ? level === LEVELS.length - 1
            ? t.last
            : null
        : verdict === "no-you"
          ? t.noYou
          : verdict === "duh"
            ? t.duh
            : null;

    const button =
        "rounded-full px-4 py-1.5 text-sm transition-colors bg-cream/10 text-cream hover:bg-cream/20 disabled:opacity-40";

    return (
        <main
            className="flex min-h-screen min-h-dvh flex-col text-cream"
            style={{ backgroundColor: BG, fontFamily: "var(--font-manrope)" }}
        >
            <header
                data-nav-row="adiboubou"
                className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center px-6 py-5 md:px-10"
            >
                <HomeBunny body={CREAM} tail={BG} />
                <h1
                    data-nav-center
                    className="trim-cap text-2xl md:text-3xl"
                    style={{ fontFamily: "var(--font-playfair)", fontWeight: 700 }}
                >
                    Adiboubou
                </h1>
                <div className="flex justify-end">
                    <LanguageSwitch theme={SWITCH_THEME} />
                </div>
            </header>

            <div className="mx-auto flex w-full flex-1 flex-col items-center gap-4 px-3 pb-8 sm:px-6">
                {/* Niveaux */}
                <div className="flex flex-wrap items-center justify-center gap-2">
                    {LEVELS.map((_, n) => (
                        <button
                            key={n}
                            onClick={() => startLevel(n)}
                            aria-current={n === level ? "true" : undefined}
                            className={`rounded-full px-4 py-1.5 text-sm transition-colors ${
                                n === level ? "bg-cream text-[#2b231c]" : "bg-cream/10 text-cream hover:bg-cream/20"
                            }`}
                            style={{ fontFamily: "var(--font-playfair)" }}
                        >
                            {t.level} {n + 1}
                        </button>
                    ))}
                </div>

                {/* Plateau : 30 × 17 cases, aussi grand que l'écran le permet */}
                <div
                    className="relative w-full overflow-hidden rounded-xl shadow-2xl"
                    style={{
                        maxWidth: `min(100%, calc((100dvh - 15rem) * ${COLS / ROWS}))`,
                        aspectRatio: `${COLS} / ${ROWS}`,
                        backgroundColor: BOARD,
                    }}
                >
                    <canvas
                        ref={canvasRef}
                        className="block h-full w-full touch-none select-none"
                        onTouchStart={onTouchStart}
                        onTouchEnd={onTouchEnd}
                        aria-label="Adiboubou"
                    />
                    {!images && (
                        <div className="absolute inset-0 flex items-center justify-center text-cream/60">
                            {t.loading}
                        </div>
                    )}
                    {victory && level < LEVELS.length - 1 && (
                        <button
                            onClick={() => startLevel(level + 1)}
                            className="absolute bottom-[8%] left-1/2 -translate-x-1/2 rounded-full bg-cream px-6 py-2 text-[#2b231c] shadow-lg hover:bg-white"
                            style={{ fontFamily: "var(--font-playfair)", fontWeight: 700 }}
                        >
                            {t.next} →
                        </button>
                    )}
                </div>

                {message && <p className="text-center text-sm text-cream/80">{message}</p>}

                {/* Boutons */}
                <div className="flex flex-wrap items-center justify-center gap-2">
                    <button onClick={undo} disabled={game.historique.length <= 1} className={button}>
                        ↶ {t.undo} <span className="opacity-50">(Z)</span>
                    </button>
                    <button onClick={restart} className={button}>
                        ⟲ {t.restart} <span className="opacity-50">(R)</span>
                    </button>
                </div>

                {/* Flèches à l'écran pour les écrans tactiles */}
                <div className="hidden grid-cols-3 gap-2 [@media(pointer:coarse)]:grid">
                    {(
                        [
                            [null, "↑", [0, -1]],
                            ["←", null, [-1, 0]],
                            [null, "↓", [0, 1]],
                            ["→", null, [1, 0]],
                        ] as const
                    ).map(([side, vertical, d]) => (
                        <button
                            key={`${d[0]},${d[1]}`}
                            onClick={() => move([d[0], d[1]])}
                            className={`h-14 w-14 rounded-2xl bg-cream/10 text-2xl active:bg-cream/25 ${
                                d[1] === -1
                                    ? "col-start-2 row-start-1"
                                    : d[1] === 1
                                      ? "col-start-2 row-start-2"
                                      : d[0] === -1
                                        ? "col-start-1 row-start-2"
                                        : "col-start-3 row-start-2"
                            }`}
                        >
                            {side ?? vertical}
                        </button>
                    ))}
                </div>

                <p className="max-w-2xl text-center text-sm text-cream/60">
                    <span className="[@media(pointer:coarse)]:hidden">{t.help}</span>
                    <span className="hidden [@media(pointer:coarse)]:inline">{t.helpTouch}</span>
                </p>
                <p className="mt-auto max-w-2xl pt-4 text-center text-xs text-cream/40">
                    {t.credit}{" "}
                    <a
                        href="https://github.com/bolzhub/adiboubou"
                        target="_blank"
                        rel="noreferrer"
                        className="underline underline-offset-2 hover:text-cream/70"
                    >
                        {t.source}
                    </a>
                </p>
            </div>
        </main>
    );
}
