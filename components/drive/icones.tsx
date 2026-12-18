import type { Genre } from "@/lib/drive/genres";

// Icônes au trait, 24 × 24
const T = {
    plus: "M12 5v14M5 12h14",
    cherche: "M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14Zm5-2 4 4",
    grille: "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z",
    liste: "M4 6h16M4 12h16M4 18h16",
    menu: "M4 7h16M4 12h16M4 17h16",
    points: "M12 5.5v.01M12 12v.01M12 18.5v.01",
    croix: "M6 6l12 12M18 6 6 18",
    coche: "M5 12.5l4.5 4.5L19 7.5",
    tag: "M3 12V4h8l9.5 9.5-7.5 7.5L3 12ZM7.5 8v.01",
    partage:
        "M16 19v-1.5a3.5 3.5 0 0 0-3.5-3.5h-5A3.5 3.5 0 0 0 4 17.5V19M10 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM19 8v6M22 11h-6",
    lien: "M10 14a4 4 0 0 0 5.7.3l3-3a4 4 0 0 0-5.7-5.7l-1.5 1.5M14 10a4 4 0 0 0-5.7-.3l-3 3a4 4 0 0 0 5.7 5.7l1.5-1.5",
    telecharge: "M12 4v11m0 0 4.5-4.5M12 15l-4.5-4.5M5 20h14",
    envoie: "M12 16V5m0 0L7.5 9.5M12 5l4.5 4.5M5 20h14",
    dossier:
        "M3 6.5A1.5 1.5 0 0 1 4.5 5H9l2 2.5h8.5A1.5 1.5 0 0 1 21 9v8.5a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5v-11Z",
    crayon: "M4 20l1-4L16.5 4.5l3 3L8 19l-4 1Z",
    copie: "M9 9h11v11H9zM5 15H4V4h11v1",
    deplace:
        "M3 6.5A1.5 1.5 0 0 1 4.5 5H9l2 2.5h8.5A1.5 1.5 0 0 1 21 9v8.5a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5v-11ZM9 13h6m0 0-2.5-2.5M15 13l-2.5 2.5",
    corbeille: "M5 7h14M10 7V4.5h4V7M7 7l1 13h8l1-13M10.5 11v5M13.5 11v5",
    horloge: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 7v5l3.5 2",
    drive: "M4 19h16M5 5h14v10H5zM16 12v.01",
    gauche: "M15 5l-7 7 7 7",
    droite: "M9 5l7 7-7 7",
    retour: "M20 12H5m0 0 6-6m-6 6 6 6",
    sortie: "M14 4h5v16h-5M4 12h11m0 0-4-4m4 4-4 4",
    info: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM12 11v5.5M12 7.8v.01",
    restaure: "M4 9h10a5.5 5.5 0 0 1 0 11H8M4 9l4-4M4 9l4 4",
    lecture: "M7 4.5v15L19.5 12 7 4.5Z",
    annule: "M4 9h10a5.5 5.5 0 0 1 0 11H8M4 9l4-4M4 9l4 4",
    refait: "M20 9H10a5.5 5.5 0 0 0 0 11h6M20 9l-4-4M20 9l-4 4",
    imprime: "M7 8V4h10v4M7 17H4V8h16v9h-3M7 14h10v6H7z",
    image: "M4 5h16v14H4zM4 16l5-5 4 4 2.5-2.5L20 17M15.5 9v.01",
    ouvre: "M14 4h6v6M20 4l-9 9M18 14v6H4V6h6",
} as const;
export type NomIcone = keyof typeof T;
export function Icone({ n, t = 20, className = "" }: { n: NomIcone; t?: number; className?: string }) {
    return (
        <svg
            width={t}
            height={t}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={n === "points" ? 3 : 1.7}
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden
            className={`block shrink-0 ${className}`}
        >
            <path d={T[n]} />
        </svg>
    );
}

const G: Record<Genre, [string, string]> = {
    dossier: ["#5f6368", ""],
    document: ["#1a73e8", "M8 9h8M8 12.5h8M8 16h5"],
    tableur: ["#188038", "M8 9h8v8H8zM8 13h8M12 9v8"],
    presentation: ["#f29900", "M7.5 10h9v6h-9z"],
    image: ["#d93025", "M7.5 17l3-4 2 2.5 1.5-2 2.5 3.5zM14.5 10v.01"],
    video: ["#d93025", "M10 9.5v6.5l5.5-3.250z"],
    audio: ["#a142f4", "M10 16.5V10l5.5-1v6.5M8.7 16.5h1.3M14.2 15.5h1.3"],
    pdf: ["#c5221f", "M8 10h3.5M8 13h8M8 16h8"],
    word: ["#2b579a", "M8 10l1.5 6L12 11l2.5 5L16 10"],
    excel: ["#217346", "M9 10l6 6.5M15 10l-6 6.5"],
    powerpoint: ["#c43e1c", "M10 17v-7h2.5a2 2 0 0 1 0 4H10"],
    bureau: ["#5f6368", "M8 9h8M8 12.5h8M8 16h5"],
    markdown: ["#455a64", "M8 16v-5.5l2.5 3 2.5-3V16M16 10.5V16"],
    html: ["#e37400", "M10 10.5 7.8 13 10 15.5M14 10.5l2.2 2.5-2.2 2.5"],
    texte: ["#455a64", "M8 9.5h8M8 13h8M8 16.5h5"],
    archive: ["#795548", "M12 4v2M12 8v2M12 12v2M10.5 16h3v2.5h-3z"],
    modele3d: ["#00838f", "M12 9l4 2.2v4.3L12 17.8l-4-2.3v-4.3zM8 11.2l4 2.3 4-2.3M12 13.5v4.3"],
    police: ["#37474f", "M8.5 17 12 9l3.5 8M9.8 14.5h4.4"],
    autre: ["#80868b", ""],
};
export function IconeGenre({ g, t = 24 }: { g: Genre; t?: number }) {
    const [c, d] = G[g];
    if (g === "dossier")
        return (
            <svg width={t} height={t} viewBox="0 0 24 24" aria-hidden className="block shrink-0" fill={c}>
                <path d={T.dossier} />
            </svg>
        );
    return (
        <svg width={t} height={t} viewBox="0 0 24 24" aria-hidden className="block shrink-0">
            <path
                d="M6.5 2h8L20 7.5v13a1.5 1.5 0 0 1-1.5 1.5h-12A1.5 1.5 0 0 1 5 20.5v-17A1.5 1.5 0 0 1 6.5 2Z"
                fill={c}
            />
            <path d="M14.5 2 20 7.5h-4a1.5 1.5 0 0 1-1.5-1.5Z" fill="#fff" opacity=".35" />
            <path d={d} fill="none" stroke="#fff" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
    );
}
