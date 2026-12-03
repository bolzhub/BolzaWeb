"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { useLang } from "@/lib/i18n/LanguageContext";

export type AlbumTab = { slug: string; label: { en: string; fr: string }; count?: number };

// Onglets des albums, collés sous la barre de navigation pendant le défilement
export default function GalleryAlbumBar({
    albums,
    active,
    hrefBase,
    trailing,
}: {
    albums: AlbumTab[];
    active: string;
    hrefBase: string;
    trailing?: ReactNode;
}) {
    const lang = useLang();
    return (
        <div className="sticky z-40 bg-cream/95 backdrop-blur-sm" style={{ top: "var(--bolzaboxes-nav-height)" }}>
            {/* w-max + mx-auto : centré quand tout tient, défilable depuis le premier onglet sinon */}
            <div className="overflow-x-auto px-3 py-2.5 [scrollbar-width:none] sm:px-4">
                <div className="mx-auto flex w-max items-center gap-2">
                    {albums.map((album) => {
                        const isActive = album.slug === active;
                        return (
                            <Link
                                key={album.slug}
                                href={album.slug === "all" ? hrefBase : `${hrefBase}?album=${album.slug}`}
                                aria-current={isActive ? "page" : undefined}
                                className={`shrink-0 whitespace-nowrap rounded-full px-4 py-1.5 text-sm transition-colors ${
                                    isActive ? "bg-ink text-cream" : "bg-ink/5 text-ink hover:bg-ink/15"
                                }`}
                                style={{ fontFamily: "var(--font-playfair)" }}
                            >
                                {album.label[lang]}
                                {album.count !== undefined && (
                                    <span className={`ml-1.5 text-xs ${isActive ? "text-cream/70" : "text-ink/50"}`}>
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
