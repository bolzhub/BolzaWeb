import type { Genre } from "./genres";
export type Role = "admin" | "edition" | "lecture";
export type Element = {
    nom: string;
    chemin: string; // relatif à la racine visible (celle du drive, ou celle du partage)
    dossier: boolean;
    genre: Genre;
    taille: number;
    modifie: number;
    tags: string[];
    nombre?: number; // éléments dans le dossier
    partage?: boolean; // un lien de partage existe
};
export type Liste = {
    elements: Element[];
    tags: string[];
    ordre: string[];
    role: Role;
    titre: string;
    seul?: boolean;
    tronque?: boolean;
};
export type Partage = { jeton: string; chemin: string; role: "edition" | "lecture"; cree: number; expire?: number };
export type Supprime = { id: string; nom: string; origine: string; date: number; dossier: boolean; taille: number };
