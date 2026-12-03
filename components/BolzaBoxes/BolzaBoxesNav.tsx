"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import HomeBunny from "@/components/site/HomeBunny";
import { LOGO_SOURCES } from "@/components/site/Logo";
import LanguageSwitch from "@/components/i18n/LanguageSwitch";
import { useLang } from "@/lib/i18n/LanguageContext";
import type { Localized } from "@/lib/i18n/lang";

const NAV_LINKS: { label: Localized; href: string }[] = [
    { label: { en: "Home", fr: "Accueil" }, href: "/BolzaBoxes" },
    { label: { en: "Configurations", fr: "Configurations" }, href: "/BolzaBoxes/configurations" },
    { label: { en: "Boxes", fr: "Boîtes" }, href: "/BolzaBoxes/boxes" },
    { label: { en: "Making of", fr: "Coulisses" }, href: "/BolzaBoxes/making-of" },
    { label: { en: "Gallery", fr: "Galerie" }, href: "/BolzaBoxes/gallery" },
];

const SIDE_LINKS: { label: Localized; href: string }[] = [
    // { label: { en: "About", fr: "À propos" }, href: "/about" },
    { label: { en: "Contact", fr: "Contact" }, href: "mailto:contact@bolzanocrafts.com" },
];

const ALL_LINKS = [...NAV_LINKS, ...SIDE_LINKS];

const PILL = "shrink-0 rounded-full bg-cream/95 shadow-md";

// Mêmes couleurs que le sélecteur de version en bas des pages (VersionSwitch)
const SWITCH_THEME = {
    track: "#ece5d8",
    active: "#3a352c",
    activeText: "#ece5d8",
    text: "#3a352c",
    inactiveOpacity: 0.4,
};

function NavLink({
    href,
    label,
    active,
    onClick,
}: {
    href: string;
    label: string;
    active: boolean;
    onClick?: () => void;
}) {
    return (
        <Link
            href={href}
            onClick={onClick}
            className={`trim-cap whitespace-nowrap text-sm tracking-wide text-ink hover:opacity-60 transition-opacity ${
                active ? "underline underline-offset-4" : ""
            }`}
            style={{ fontFamily: "var(--font-playfair)" }}
        >
            {label}
        </Link>
    );
}

function BackgroundLayer({ src }: { src: string }) {
    return (
        <img
            src={src}
            alt=""
            aria-hidden
            draggable={false}
            className="fixed inset-0 w-full h-full object-cover pointer-events-none select-none"
        />
    );
}

export type NavBackground =
    | { type: "image"; src: string } // photo fixe derrière la barre, avec fondu en dessous
    | { type: "fade"; color: string } // couleur unie qui apparaît au défilement
    | { type: "solid"; color: string } // couleur unie dès le haut de la page (fond de page de la même couleur)
    | { type: "transparent" }; // laisse voir le fond de la page

export default function BolzaBoxesNav({ background = { type: "transparent" } }: { background?: NavBackground }) {
    const imageSrc = background.type === "image" ? background.src : null;
    const fadeColor = background.type === "fade" ? background.color : null;
    const solidColor = background.type === "solid" ? background.color : null;
    const pathname = usePathname();
    const lang = useLang();
    const [open, setOpen] = useState(false);
    const headerRef = useRef<HTMLElement>(null);
    const [scrollOpacity, setScrollOpacity] = useState(0);

    const isActive = (href: string) =>
        href === "/BolzaBoxes/boxes" ? pathname === href || pathname.startsWith(href + "/") : pathname === href;

    useEffect(() => {
        if (!fadeColor) return;
        const THRESHOLD = 60;
        const update = () => {
            const ratio = Math.min(window.scrollY / THRESHOLD, 1);
            setScrollOpacity(ratio);
        };
        update();
        window.addEventListener("scroll", update, { passive: true });
        return () => window.removeEventListener("scroll", update);
    }, [fadeColor]);

    useEffect(() => {
        const el = headerRef.current;
        if (!el) return;
        const update = () => {
            document.documentElement.style.setProperty("--bolzaboxes-nav-height", `${el.offsetHeight}px`);
        };
        update();
        const observer = new ResizeObserver(update);
        observer.observe(el);
        return () => observer.disconnect();
    }, [open]);

    return (
        <header ref={headerRef} className="fixed top-0 left-0 right-0 z-50">
            <div className="relative" style={{ clipPath: "inset(0)" }}>
                {fadeColor && (
                    <div
                        aria-hidden="true"
                        className="absolute inset-0 pointer-events-none"
                        style={{
                            backgroundColor: fadeColor,
                            opacity: scrollOpacity,
                            transition: "opacity 0.15s ease-out",
                        }}
                    />
                )}
                {solidColor && (
                    <div
                        aria-hidden="true"
                        className="absolute inset-0 pointer-events-none"
                        style={{ backgroundColor: solidColor }}
                    />
                )}
                {imageSrc && <BackgroundLayer src={imageSrc} />}

                {/* Grille 1fr / auto / 1fr : les liens sont au centre exact de l'écran (à partir de lg : en dessous, la place manque et c'est le menu ☰), quelle que soit
                    la largeur du lapin à gauche et du sélecteur de langue à droite */}
                <div
                    data-nav-row="bolzaboxes"
                    className="relative grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 px-4 py-3 md:gap-4 md:px-10 md:py-4"
                >
                    <div className="flex min-w-0 justify-start">
                        {/* Chaque élément porte sa propre bulle crème : lisible sur toutes les photos et couleurs de faction */}
                        {/* Accueil BolzaBoxes : lapin seul, sur la photo. Ailleurs : dans une bulle crème */}
                        {pathname === "/BolzaBoxes" ? (
                            <Link href="/" className="flex shrink-0">
                                <img src={LOGO_SOURCES.small} alt="Bolzano Crafts" className="h-10 md:h-12" />
                            </Link>
                        ) : (
                            <div className={`${PILL} px-2.5 py-1.5`}>
                                <HomeBunny body="#2b2200" tail="#e9ddaf" className="[&_svg]:h-7 md:[&_svg]:h-8" />
                            </div>
                        )}
                    </div>

                    <nav data-nav-center className={`${PILL} hidden lg:flex items-center gap-5 px-5 py-2.5`}>
                        {ALL_LINKS.map((link) => (
                            <NavLink
                                key={link.href}
                                href={link.href}
                                label={link.label[lang]}
                                active={isActive(link.href)}
                            />
                        ))}
                    </nav>

                    <div className="col-start-3 flex min-w-0 items-center justify-end gap-3 md:gap-4">
                        {/* « Langue » : distingue la langue du site du choix de version du jeu (sélecteur du bas) */}
                        <LanguageSwitch theme={SWITCH_THEME} showLabel />

                        <button
                            className={`${PILL} lg:hidden flex h-10 w-10 items-center justify-center text-ink`}
                            aria-label="Menu"
                            aria-expanded={open}
                            onClick={() => setOpen((v) => !v)}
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
                                {open ? (
                                    <>
                                        <line x1="6" y1="6" x2="18" y2="18" />
                                        <line x1="18" y1="6" x2="6" y2="18" />
                                    </>
                                ) : (
                                    <>
                                        <line x1="3" y1="6" x2="21" y2="6" />
                                        <line x1="3" y1="12" x2="21" y2="12" />
                                        <line x1="3" y1="18" x2="21" y2="18" />
                                    </>
                                )}
                            </svg>
                        </button>
                    </div>
                </div>
            </div>

            {/* Menu portable : posé sous la barre, sans changer sa hauteur */}
            {open && (
                <nav className="absolute right-4 top-full z-10 lg:hidden flex flex-col items-end gap-4 rounded-2xl bg-cream/95 px-5 py-4 shadow-lg">
                    {ALL_LINKS.map((link) => (
                        <NavLink
                            key={link.href}
                            href={link.href}
                            label={link.label[lang]}
                            active={isActive(link.href)}
                            onClick={() => setOpen(false)}
                        />
                    ))}
                </nav>
            )}

            {imageSrc && (
                <div
                    className="absolute left-0 right-0 top-full h-24 pointer-events-none"
                    style={{
                        clipPath: "inset(0)",
                        WebkitMaskImage: "linear-gradient(to bottom, black, transparent)",
                        maskImage: "linear-gradient(to bottom, black, transparent)",
                    }}
                >
                    <BackgroundLayer src={imageSrc} />
                </div>
            )}
        </header>
    );
}
