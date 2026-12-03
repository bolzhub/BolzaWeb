// 🖼️ Photos de la page Galerie (/BolzaBoxes/gallery), dans l'ordre d'affichage.
// Chemins relatifs au dossier Workshop du projet.
//   - { dir, files } : ces fichiers-là, dans cet ordre (nom sans extension accepté)
//   - { dir, ext }   : tout le dossier (sans sous-dossiers) pour ces extensions, par ordre alphabétique
// Un fichier introuvable est simplement ignoré.
export type GallerySource =
    | { dir: string; files: string[] }
    | { dir: string; ext: string[] };

export const GALLERY: GallerySource[] = [
    {
        dir: "10-Screenshots",
        files: [
            "Capture d’écran 2025-07-15 à 20.56.37",
            "Capture d’écran 2025-02-26 à 15.05.51",
            "Capture d’écran 2025-07-15 à 20.57.14",
            "Capture d’écran 2025-09-02 à 00.59.57",
            "Capture d’écran 2025-09-02 à 17.59.55",
            "Capture d’écran 2025-09-04 à 04.22.32",
            "Capture d’écran 2025-09-22 à 15.25.45",
            "Capture d’écran 2025-09-26 à 03.43.52",
            "fixed_badgers",
            "screenshot-2026_05_16-22_19_27",
            "screenshot-2026_05_16-22_19_50",
        ],
    },
    { dir: "10-Renders/Factions/Transparent_background", ext: ["png", "jpg", "jpeg"] },
    { dir: "10-Renders/Scenes", ext: ["png"] },
    { dir: "3-Side_art/0-Sketches", ext: ["jpg", "jpeg", "png"] },
    {
        dir: "5-Filament_colors",
        files: [
            "20250319_165925",
            "20260504_123750",
            "20260504_124633",
            "20260504_125111",
            "20260504_125347",
            "PLA_set1",
            "PLA_set2",
            "Capture d’écran 2025-09-19 à 22.37.39",
        ],
    },
    {
        dir: "6-Print_tests",
        files: ["Capture d’écran 2025-11-21 à 02.34.17", "Capture d’écran 2025-11-21 à 02.36.50"],
    },
    { dir: "7-PETG_order", files: ["Piece_P3"] },
    {
        dir: "9-Photoshoot/Divers",
        files: [
            "20250417_183533",
            "20250417_183602",
            "20250417_183615",
            "20250417_183939",
            "20250417_183949",
            "20250418_001705",
            "20260430_122636",
            "20260430_122653",
            "20260430_122914",
            "20260430_122931",
            "20260430_131852",
            "20260430_132749",
            "20260502_142508",
            "20260503_080119",
            "20260528_083304",
            "20260531_093611",
            "1777724843367",
            "rn_image_picker_lib_temp_b0070ae5-0e07-4a0d-b490-21cb30aabfb1",
        ],
    },
    { dir: "11-Drawings", files: ["Illustration_sans_titre"] },
];

// Largeurs des versions WebP servies par /api/media : vignette de la grille, et photo ouverte en grand
export const GALLERY_THUMB_WIDTH = 1000;
export const GALLERY_FULL_WIDTH = 2400;

export type GalleryPhoto = {
    thumb: string;
    full: string;
    width: number;
    height: number;
};
