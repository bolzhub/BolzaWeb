"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { useLang } from "@/lib/i18n/LanguageContext";

export type AlbumTab = { slug: string; label: { en: string; fr: string }; count?: number };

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
// `background` : même couleur unie que la navigation (type "solid") et que le fond de la page : les deux
// barres n'en font qu'une, et rien ne transparaît dessous au début du défilement.
export default function GalleryAlbumBar({
    albums,
    active,
    hrefBase,
    background,
    theme = "light",
    trailing,
}: {
    albums: AlbumTab[];
    active: string;
    hrefBase: string;
    background: string;
    theme?: keyof typeof THEMES;
    trailing?: ReactNode;
}) {
    const lang = useLang();
    const colors = THEMES[theme];
    return (
        <div className="sticky z-40" style={{ top: "var(--bolzaboxes-nav-height)", backgroundColor: background }}>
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
