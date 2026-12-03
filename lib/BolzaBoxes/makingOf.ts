// 🛠️ Sections de la page Coulisses / Making of (/BolzaBoxes/making-of), dans l'ordre d'affichage.
// Chaque section : un titre, une image, puis le texte (un paragraphe par élément du tableau).
// `image` : chemin relatif à Workshop/, écrit avec ou sans le numéro des dossiers
//           (« Photoshoot/Scenes/French/photo2.jpg » trouve « 8-Photoshoot/… ») ; null = cadre « image à venir ».
import type { Localized } from "@/lib/i18n/lang";

export type MakingOfSection = {
    title: Localized;
    image: string | null;
    imageAlt: Localized;
    text: { en: string[]; fr: string[] };
};

const placeholder = (n: number): MakingOfSection => ({
    title: { en: `Section ${n} — title to come`, fr: `Section ${n} — titre à venir` },
    image: null,
    imageAlt: { en: "", fr: "" },
    text: {
        en: ["Text to come."],
        fr: ["Texte à venir."],
    },
});

export const MAKING_OF_SECTIONS: MakingOfSection[] = [
    placeholder(1),
    placeholder(2),
    placeholder(3),
    placeholder(4),
    placeholder(5),
    placeholder(6),
    placeholder(7),
    placeholder(8),
    placeholder(9),
    placeholder(10),
];

// Largeur de la version WebP servie par /api/media
export const MAKING_OF_IMAGE_WIDTH = 1600;
