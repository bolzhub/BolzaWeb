// 🖼️ Albums de la page Galerie (/BolzaBoxes/gallery), dans l'ordre des onglets.
// Chaque album montre les images cochées dans l'éditeur (/BolzaBoxes/gallery/edit) parmi celles
// de ses dossiers (sous-dossiers compris). Dossiers relatifs à Workshop/, écrits SANS leur numéro :
// « Photoshoot/Scenes » trouve « 8-Photoshoot/Scenes » quelle que soit la numérotation du moment.
// L'onglet « Tout » réunit, mélangées, les images cochées de tous les albums (sauf ceux marqués inAll: false).
export type GalleryAlbum = {
    slug: string;
    label: { en: string; fr: string };
    dirs: string[];
    inAll?: boolean; // false : album absent de l'onglet « Tout » (il garde son propre onglet)
};

export const GALLERY_ALBUMS: GalleryAlbum[] = [
    {
        slug: "drawer-layouts",
        label: { en: "Drawer layouts", fr: "Agencement des tiroirs" },
        dirs: ["Drawer_layouts"],
        inAll: false, // pour l'instant
    },
    { slug: "sketches", label: { en: "Sketches", fr: "Croquis" }, dirs: ["Side_art/Sketches"] },
    {
        slug: "game-box-layouts",
        label: { en: "Game box layouts", fr: "Agencement des boîtes" },
        dirs: ["Game_box_layouts"],
    },
    {
        slug: "filament-colors",
        label: { en: "Filament colors", fr: "Couleurs de filament" },
        dirs: ["Filament_colors"],
    },
    {
        slug: "homeland-unboxing",
        label: { en: "Homeland unboxing", fr: "Déballage de Homeland" },
        dirs: ["Photoshoot/Homeland_unboxing"],
    },
    { slug: "scenes", label: { en: "Scenes", fr: "Scènes" }, dirs: ["Photoshoot/Scenes"] },
    { slug: "stickers", label: { en: "Stickers", fr: "Stickers" }, dirs: ["Photoshoot/Stickers"] },
    { slug: "renders", label: { en: "Renders", fr: "Rendus" }, dirs: ["Renders"] },
    {
        slug: "old-version",
        label: { en: "Old version", fr: "Ancienne version" },
        dirs: ["Archive/V1/Presentation"],
    },
    {
        slug: "other",
        label: { en: "Other", fr: "Autres" },
        dirs: ["Screenshots", "Printing", "PETG_order", "Drawings", "Photoshoot/Divers"],
    },
];

export const ALL_ALBUM = { slug: "all", label: { en: "All", fr: "Tout" } };

// Choix de l'éditeur, enregistré sur le disque (relatif à Workshop/, sans numéros de dossiers lui aussi)
export const GALLERY_SELECTION_FILE = "Website/gallery-selection.json";

// Largeurs des versions WebP servies par /api/media : vignette de la grille, photo ouverte en grand,
// vignette carrée de l'éditeur
export const GALLERY_THUMB_WIDTH = 1000;
export const GALLERY_FULL_WIDTH = 2400;
export const GALLERY_EDITOR_WIDTH = 400;

export type GalleryPhoto = {
    thumb: string;
    full: string;
    width: number;
    height: number;
};

// Image proposée dans l'éditeur : `key` est son chemin sans numéros de dossiers (ce qui est enregistré)
export type GalleryCandidate = {
    key: string;
    name: string;
    folder: string;
    thumb: string;
    full: string;
    selected: boolean;
    width: number;
    height: number;
};
