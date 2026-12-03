"use client";

import { useCallback, useEffect, useState } from "react";
import type { GalleryPhoto } from "@/lib/BolzaBoxes/gallery";
import { useLang } from "@/lib/i18n/LanguageContext";

// Grille « justifiée » à la Google Photos : rangées de même hauteur, chaque photo garde ses proportions
// et la rangée remplit toute la largeur. Tout en CSS (flex-wrap) : chaque photo part d'une largeur
// proportionnelle à son ratio (flex-basis) puis s'étire au prorata (flex-grow) pour combler la rangée ;
// le pseudo-élément final, très « gourmand », empêche la dernière rangée incomplète de s'étirer.
export default function GalleryGrid({ photos }: { photos: GalleryPhoto[] }) {
    const [open, setOpen] = useState<number | null>(null);

    return (
        <>
            <div className="flex flex-wrap gap-1 [--row-h:9rem] sm:[--row-h:13rem] lg:[--row-h:16rem] after:content-[''] after:grow-[1000000]">
                {photos.map((photo, i) => {
                    const ratio = photo.width / photo.height;
                    return (
                        <button
                            key={photo.thumb}
                            type="button"
                            onClick={() => setOpen(i)}
                            className="relative max-w-full overflow-hidden bg-white/5 cursor-zoom-in focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cream"
                            style={{ flexGrow: ratio * 100, flexBasis: `calc(${ratio} * var(--row-h))` }}
                        >
                            <span className="block" style={{ paddingBottom: `${100 / ratio}%` }} />
                            <img
                                src={photo.thumb}
                                alt=""
                                loading={i < 12 ? "eager" : "lazy"}
                                decoding="async"
                                width={photo.width}
                                height={photo.height}
                                className="absolute inset-0 h-full w-full object-cover transition-transform duration-300 hover:scale-[1.03]"
                            />
                        </button>
                    );
                })}
            </div>

            {open !== null && <Lightbox photos={photos} index={open} onChange={setOpen} />}
        </>
    );
}

function Lightbox({
    photos,
    index,
    onChange,
}: {
    photos: GalleryPhoto[];
    index: number;
    onChange: (i: number | null) => void;
}) {
    const fr = useLang() === "fr";
    const count = photos.length;
    const close = useCallback(() => onChange(null), [onChange]);
    const go = useCallback((step: number) => onChange((index + step + count) % count), [index, count, onChange]);
    const [touchX, setTouchX] = useState<number | null>(null);

    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (e.key === "Escape") close();
            else if (e.key === "ArrowRight") go(1);
            else if (e.key === "ArrowLeft") go(-1);
        };
        window.addEventListener("keydown", onKey);
        const overflow = document.body.style.overflow;
        document.body.style.overflow = "hidden";
        return () => {
            window.removeEventListener("keydown", onKey);
            document.body.style.overflow = overflow;
        };
    }, [close, go]);

    // Précharge les voisines : passer à la suivante est alors immédiat
    useEffect(() => {
        for (const step of [1, -1]) new Image().src = photos[(index + step + count) % count].full;
    }, [index, count, photos]);

    const photo = photos[index];
    const round =
        "absolute flex h-12 w-12 items-center justify-center rounded-full bg-cream/90 text-ink shadow-md hover:bg-cream";

    return (
        <div
            role="dialog"
            aria-modal="true"
            className="fixed inset-0 z-[100] flex items-center justify-center bg-black/90"
            onClick={close}
            onTouchStart={(e) => setTouchX(e.touches[0].clientX)}
            onTouchEnd={(e) => {
                if (touchX === null) return;
                const dx = e.changedTouches[0].clientX - touchX;
                if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1);
                setTouchX(null);
            }}
        >
            {/* Miniature déjà chargée en dessous : l'image apparaît tout de suite, puis se précise */}
            <div
                className="relative max-h-[92svh] max-w-[94vw]"
                style={{
                    aspectRatio: `${photo.width} / ${photo.height}`,
                    width: `min(94vw, calc(92svh * ${photo.width / photo.height}))`,
                }}
                onClick={(e) => e.stopPropagation()}
            >
                <img src={photo.thumb} alt="" className="absolute inset-0 h-full w-full object-contain" />
                <img
                    key={photo.full}
                    src={photo.full}
                    alt=""
                    className="absolute inset-0 h-full w-full object-contain"
                />
            </div>

            <button
                type="button"
                aria-label={fr ? "Fermer" : "Close"}
                onClick={close}
                className={`${round} right-4 top-4`}
            >
                <svg
                    width="20"
                    height="20"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                >
                    <line x1="6" y1="6" x2="18" y2="18" />
                    <line x1="18" y1="6" x2="6" y2="18" />
                </svg>
            </button>
            <button
                type="button"
                aria-label={fr ? "Photo précédente" : "Previous photo"}
                onClick={(e) => {
                    e.stopPropagation();
                    go(-1);
                }}
                className={`${round} left-4 top-1/2 -translate-y-1/2 max-sm:hidden`}
            >
                <svg
                    width="22"
                    height="22"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                >
                    <polyline points="15 6 9 12 15 18" />
                </svg>
            </button>
            <button
                type="button"
                aria-label={fr ? "Photo suivante" : "Next photo"}
                onClick={(e) => {
                    e.stopPropagation();
                    go(1);
                }}
                className={`${round} right-4 top-1/2 -translate-y-1/2 max-sm:hidden`}
            >
                <svg
                    width="22"
                    height="22"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                >
                    <polyline points="9 6 15 12 9 18" />
                </svg>
            </button>
            <p className="absolute bottom-4 left-1/2 -translate-x-1/2 text-sm text-cream/80">
                {index + 1} / {count}
            </p>
        </div>
    );
}
