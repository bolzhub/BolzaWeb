// Dossiers entiers rendus publics : tout fichier à l'intérieur (et dans
// leurs sous-dossiers) devient accessible.
export const PUBLIC_FOLDERS: string[] = [
    "Crafts/Easel/Life_Drawing",
    "Crafts/Attic/Life_Drawing", // dessins archivés (hors synchronisation)
    "Crafts/Workshop/Root_BolzaBoxes",
    "Crafts/Attic/Root_Brain_Teasers", // puzzles (hors synchronisation)
    // "Crafts/Easel/La_Chouette_Herodote",
    // Ajoute ici chaque nouveau dossier que tu veux rendre public
];

// Fichiers isolés rendus publics, un par un, même s'ils se trouvent
// dans un dossier par ailleurs privé. Chemin exact, pas de préfixe.
export const PUBLIC_FILES: string[] = [
    // "Crafts/Workshop/Root_BolzaBoxes/Workshop/8-Photoshoot/Scenes/French/photo2.jpg",
    // Ajoute ici chaque nouveau fichier isolé que tu veux rendre public
];
