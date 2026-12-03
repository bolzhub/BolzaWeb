"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { useLang } from "@/lib/i18n/LanguageContext";

export type AlbumTab = { slug: string; label: { en: string; fr: string }; count?: number };

// Même seuil que le fondu de BolzaBoxesNav : la barre des albums s'opacifie en même temps qu'elle
const FADE_THRESHOLD = 60;

const THEMES = {
    light: {
        active: "bg-ink text-cream",
        idle: "bg-ink/5 text-ink hover:bg-ink/15",
        activeCount: "text-cream/70",
        idleCount: "text-ink/50",
    },
    dark: {
        active: "bg-cream text-ink",
        idle: "bg-cream/10 text-cream hover:bg-cream/20",
        activeCount: "text-ink/60",
        idleCount: "text-cream/50",
    },
};

// Onglets des albums, collés sous la barre de navigation pendant le défilement.
// `fadeColor` : même couleur que le fondu de la navigation, pour que les deux barres n'en fassent qu'une.
export default function GalleryAlbumBar({
    albums,
    active,
    hrefBase,
    fadeColor,
    theme = "light",
    trailing,
}: {
    albums: AlbumTab[];
    active: string;
    hrefBase: string;
    fadeColor: string;
    theme?: keyof typeof THEMES;
    trailing?: ReactNode;
}) {
    const lang = useLang();
    const colors = THEMES[theme];
    const [opacity, setOpacity] = useState(0);

    useEffect(() => {
        const update = () => setOpacity(Math.min(window.scrollY / FADE_THRESHOLD, 1));
        update();
        window.addEventListener("scroll", update, { passive: true });
        return () => window.removeEventListener("scroll", update);
    }, []);

    return (
        <div className="sticky z-40" style={{ top: "var(--bolzaboxes-nav-height)" }}>
            <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0"
                style={{ backgroundColor: fadeColor, opacity, transition: "opacity 0.15s ease-out" }}
            />
            {/* w-max + mx-auto : centré quand tout tient, défilable depuis le premier onglet sinon */}
            <div className="relative overflow-x-auto px-3 py-2.5 [scrollbar-width:none] sm:px-4">
                <div className="mx-auto flex w-max items-center gap-2">
                    {albums.map((album) => {
                        const isActive = album.slug === active;
                        return (
                            <Link
                                key={album.slug}
                                href={album.slug === "all" ? hrefBase : `${hrefBase}?album=${album.slug}`}
                                aria-current={isActive ? "page" : undefined}
                                className={`shrink-0 whitespace-nowrap rounded-full px-4 py-1.5 text-sm transition-colors ${
                                    isActive ? colors.active : colors.idle
                                }`}
                                style={{ fontFamily: "var(--font-playfair)" }}
                            >
                                {album.label[lang]}
                                {album.count !== undefined && (
                                    <span
                                        className={`ml-1.5 text-xs ${isActive ? colors.activeCount : colors.idleCount}`}
                                    >
                                        {album.count}
                                    </span>
                                )}
                            </Link>
                        );
                    })}
                    {trailing}
                </div>
            </div>
        </div>
    );
}
