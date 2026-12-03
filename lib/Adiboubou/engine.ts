// 🍄 Moteur d'Adiboubou (jeu de Thomas Bouchet) : portage fidèle de scripts/regles.py et scripts/rewind.py du dépôt bolzhub/adiboubou.
// Mêmes règles, même ordre de traitement, mêmes particularités (pour que les niveaux se jouent à l'identique).
// Seules différences : un objet retiré du plateau (position -1, -1) n'occupe plus la case en bas à droite,
// et un accès hors du plateau renvoie « rien » au lieu de faire planter le tour.

export const COLS = 30; // largeur // taille = 1200 // 40
export const ROWS = 17; // hauteur // taille = 680 // 40

export type Pos = [number, number];
export type BlocType = "noun" | "verb" | "adj";
export type Bloc = { type: BlocType; mot: string; position: Pos }; // mot écrit (texte poussable)
export type Obstacle = { mot: string; position: Pos }; // objet du décor
export type Cell = ["bloc" | "obs", number] | null;
export type Grid = Cell[][];

export const NOUNS = ["auriane", "anne", "good champi", "bad champi", "wall", "grass", "door"];
export const ADJS = ["open", "shut", "greener", "stop", "push", "blue", "sink", "melt", "hot"];

const GONE: Pos = [-1, -1];

export const copyBlocs = (l: Bloc[]): Bloc[] => l.map((b) => ({ ...b, position: [...b.position] as Pos }));
export const copyObstacles = (l: Obstacle[]): Obstacle[] => l.map((o) => ({ ...o, position: [...o.position] as Pos }));

const inside = (x: number, y: number) => x >= 0 && x < COLS && y >= 0 && y < ROWS;
const at = (g: Grid, x: number, y: number): Cell => (inside(x, y) ? g[x][y] : null);
const starts = (r: string, mot: string | undefined) => mot !== undefined && r.startsWith(mot);

export function updateGrid(l1: Bloc[], l2: Obstacle[]): Grid {
    const g: Grid = Array.from({ length: COLS }, () => Array<Cell>(ROWS).fill(null));
    l1.forEach((b, i) => {
        if (inside(...b.position)) g[b.position[0]][b.position[1]] = ["bloc", i];
    });
    l2.forEach((o, j) => {
        if (inside(...o.position)) g[o.position[0]][o.position[1]] = ["obs", j];
    });
    return g;
}

const distance = (X: Pos, Y: Pos) => Math.abs(X[0] - Y[0]) + 2 * Math.abs(X[1] - Y[1]);
const distanceNormale = (X: Pos, Y: Pos) => Math.abs(X[0] - Y[0]) + Math.abs(X[1] - Y[1]);
const same = <T>(a: T[], b: T[]) => a.length === b.length && a.every((v, i) => v === b[i]);

// nouvelles_regles : lit les phrases « NOM IS QUELQUE-CHOSE » alignées, puis les applique au décor
export function nouvellesRegles(l: Bloc[], l2: Obstacle[]): string[] {
    const regles: string[] = [];
    const tautologies: string[] = [];
    const n = l.length;
    const add = (a: Bloc, b: Bloc, c: Bloc) => regles.push(`${a.mot} ${b.mot} ${c.mot}`);
    for (let i = 0; i < n; i++)
        for (let j = i + 1; j < n; j++)
            for (let k = j + 1; k < n; k++) {
                const [p1, p2, p3] = [l[i].position, l[j].position, l[k].position];
                const d = [distance(p1, p2), distance(p1, p3), distance(p2, p3)];
                const dn = [distanceNormale(p1, p2), distanceNormale(p1, p3), distanceNormale(p2, p3)].sort(
                    (a, b) => a - b,
                );
                if (!same(dn, [1, 1, 2])) continue;
                const [I, J, K] = [l[i], l[j], l[k]];
                // vertical
                if (same(d, [2, 2, 4]) && p2[1] < p3[1] && J.type === "noun" && I.type === "verb" && K.type !== "verb")
                    add(J, I, K);
                if (same(d, [2, 4, 2]) && p1[1] < p3[1] && I.type === "noun" && J.type === "verb" && K.type !== "verb")
                    add(I, J, K);
                if (same(d, [4, 2, 2]) && p1[1] < p2[1] && I.type === "noun" && K.type === "verb" && J.type !== "verb")
                    add(I, K, J);
                if (same(d, [2, 2, 4]) && p2[1] > p3[1] && K.type === "noun" && I.type === "verb" && J.type !== "verb")
                    add(K, I, J);
                if (same(d, [2, 4, 2]) && p1[1] > p3[1] && K.type === "noun" && J.type === "verb" && I.type !== "verb")
                    add(K, J, I);
                if (same(d, [4, 2, 2]) && p1[1] > p2[1] && J.type === "noun" && K.type === "verb" && I.type !== "verb")
                    add(J, K, I);
                // horizontal
                if (same(d, [1, 1, 2]) && p2[0] < p3[0] && J.type === "noun" && I.type === "verb" && K.type !== "verb")
                    add(J, I, K);
                if (same(d, [1, 2, 1]) && p1[0] < p3[0] && I.type === "noun" && J.type === "verb" && K.type !== "verb")
                    add(I, J, K);
                if (same(d, [2, 1, 1]) && p1[0] < p2[0] && I.type === "noun" && K.type === "verb" && J.type !== "verb")
                    add(I, K, J);
                if (same(d, [1, 1, 2]) && p2[0] > p3[0] && K.type === "noun" && I.type === "verb" && J.type !== "verb")
                    add(K, I, J);
                if (same(d, [1, 2, 1]) && p1[0] > p3[0] && K.type === "noun" && J.type === "verb" && I.type !== "verb")
                    add(K, J, I);
                if (same(d, [2, 1, 1]) && p1[0] > p2[0] && J.type === "noun" && K.type === "verb" && I.type !== "verb")
                    add(J, K, I);
            }

    // « X IS X » protège X des transformations « X IS Y »
    for (const regle of regles) {
        const x = regle.split(" ");
        for (let i = 0; i < x.length; i++)
            if (x[i] === "is" && same(x.slice(0, i), x.slice(i + 1))) tautologies.push(regle);
    }
    // parcours à la manière de Python (une suppression en cours de boucle saute l'élément suivant)
    for (let idx = 0; idx < regles.length; idx++) {
        const regle = regles[idx];
        for (const toto of tautologies) {
            if (toto === regle) continue;
            const x = regle.split(" ");
            const y = toto.split(" ");
            for (let i = 0; i < x.length; i++) {
                if (x[i] !== "is") continue;
                for (let j = 0; j < y.length; j++) {
                    if (y[i] !== "is") continue;
                    if (same(y.slice(0, i), x.slice(0, i)) && NOUNS.includes(x.slice(i + 1).join(" "))) {
                        const pos = regles.indexOf(regle);
                        if (pos !== -1) {
                            regles.splice(pos, 1);
                        }
                    }
                }
            }
        }
        // comme en Python : après une suppression, l'élément suivant prend la place et se trouve sauté
    }

    appliquer(regles, l, l2);
    return regles;
}

// appliquer_nouvelles_regles : NOM IS NOM transforme les objets, NOM IS TEXT les change en mots
function appliquer(regles: string[], l1: Bloc[], l2: Obstacle[]) {
    for (const regle of regles) {
        const x = regle.split(" ");
        for (let i = 0; i < x.length; i++) {
            if (x[i] !== "is") continue;
            const sujet = x.slice(0, i).join(" ");
            const attribut = x.slice(i + 1).join(" ");
            if (NOUNS.includes(sujet) && NOUNS.includes(attribut))
                for (const o of l2) if (o.mot === sujet) o.mot = attribut;
            if (NOUNS.includes(sujet) && attribut === "text")
                for (const o of l2)
                    if (o.mot === sujet) {
                        l1.push({ type: "noun", mot: o.mot, position: [...o.position] as Pos });
                        o.position = [...GONE];
                        o.mot = "rien";
                    }
        }
    }
}

const pushable = (ob: Obstacle | undefined, l: string[]) =>
    !!ob && l.some((r) => starts(r, ob.mot) && (r.endsWith("is push") || r.endsWith("is you")));

const hasRule = (l: string[], mot: string | undefined, adj: string) =>
    l.some((r) => starts(r, mot) && r.endsWith(`is ${adj}`));

// DEATH / WIN : la case visée tue ou fait gagner
function prochainBloc(k: Cell, l: string[], l2: Obstacle[], adj: "death" | "win") {
    if (!k) return false;
    if (k[0] === "obs") return hasRule(l, l2[k[1]]?.mot, adj);
    return l.includes(`text is ${adj}`);
}

// MELT / HOT
function conditionMeltHot(g: Grid, l: string[], l2: Obstacle[], i1: number, i2: number, t: Pos) {
    const [n1, n2] = [i1 + t[0], i2 + t[1]];
    if (!inside(n1, n2)) return false;
    const a = at(g, i1, i2);
    const b = at(g, n1, n2);
    if (!a || !b) return false;
    if (a[0] === "obs" && b[0] === "obs") {
        const o1 = l2[a[1]].mot;
        const o2 = l2[b[1]].mot;
        if ((hasRule(l, o1, "hot") && hasRule(l, o2, "melt")) || (hasRule(l, o2, "hot") && hasRule(l, o1, "melt")))
            return true;
    }
    if (a[0] === "bloc" && b[0] === "obs") {
        const o2 = l2[b[1]].mot;
        if (l.includes("text is hot") && hasRule(l, o2, "melt")) return true;
        if (l.includes("text is melt") && hasRule(l, o2, "hot")) return true;
    }
    if (a[0] === "obs" && b[0] === "bloc") {
        const o1 = l2[a[1]].mot;
        if (l.includes("text is hot") && hasRule(l, o1, "melt")) return true;
        if (l.includes("text is melt") && hasRule(l, o1, "hot")) return true;
    }
    if (a[0] === "bloc" && b[0] === "bloc" && l.includes("text is melt") && l.includes("text is hot")) return true;
    return false;
}

function indiceMeltHot(g: Grid, l: string[], l2: Obstacle[], i1: number, i2: number, t: Pos): Pos {
    const a = at(g, i1, i2);
    const b = at(g, i1 + t[0], i2 + t[1]);
    if (a && b) {
        if (a[0] === "obs" && b[0] === "obs") {
            if (hasRule(l, l2[a[1]].mot, "hot") && hasRule(l, l2[b[1]].mot, "melt")) return [i1 + t[0], i2 + t[1]];
        }
        if (a[0] === "bloc" && b[0] === "obs" && l.includes("text is hot")) return [i1 + t[0], i2 + t[1]];
        if (a[0] === "obs" && b[0] === "bloc" && l.includes("text is melt")) return [i1 + t[0], i2 + t[1]];
    }
    return [i1, i2];
}

// WEAK : un objet faible poussé contre un obstacle (ou le bord) se brise
function conditionWeak(g: Grid, l: string[], l2: Obstacle[], i1: number, i2: number, t: Pos) {
    const a = at(g, i1, i2);
    if (inside(i1 + t[0], i2 + t[1])) {
        const b = at(g, i1 + t[0], i2 + t[1]);
        if (a && b && a[0] === "obs" && b[0] === "obs") {
            const o1 = l2[a[1]];
            const o2 = l2[b[1]];
            return pushable(o1, l) && hasRule(l, o1.mot, "weak") && !pushable(o2, l);
        }
        return false;
    }
    if (!a) return false;
    const o1 = l2[a[1]]; // (sic : l'original lit toujours la liste des objets, même pour un mot)
    return pushable(o1, l) && hasRule(l, o1?.mot, "weak");
}

function conditionWeakText(g: Grid, l: string[], l2: Obstacle[], i1: number, i2: number, t: Pos) {
    const a = at(g, i1, i2);
    if (inside(i1 + t[0], i2 + t[1])) {
        const b = at(g, i1 + t[0], i2 + t[1]);
        if (a && b && a[0] === "bloc" && b[0] === "obs") return l.includes("text is weak") && !pushable(l2[b[1]], l);
        return false;
    }
    return !!a && a[0] === "bloc" && l.includes("text is weak");
}

// OPEN / SHUT : la porte et la clé disparaissent ensemble
function conditionOpenShut(g: Grid, l: string[], l2: Obstacle[], i1: number, i2: number, t: Pos) {
    if (!inside(i1 + t[0], i2 + t[1])) return false;
    const a = at(g, i1, i2);
    const b = at(g, i1 + t[0], i2 + t[1]);
    if (!a || !b || a[0] !== "obs" || b[0] !== "obs") return false;
    const o1 = l2[a[1]].mot;
    const o2 = l2[b[1]].mot;
    return (hasRule(l, o1, "shut") && hasRule(l, o2, "open")) || (hasRule(l, o2, "shut") && hasRule(l, o1, "open"));
}

// SINK : les deux sombrent
function conditionSink(g: Grid, l: string[], l2: Obstacle[], i1: number, i2: number, t: Pos) {
    if (!inside(i1 + t[0], i2 + t[1])) return false;
    const a = at(g, i1, i2);
    const b = at(g, i1 + t[0], i2 + t[1]);
    if (!a || !b) return false;
    if (a[0] === "obs" && b[0] === "obs") return hasRule(l, l2[a[1]].mot, "sink") || hasRule(l, l2[b[1]].mot, "sink");
    if (a[0] === "bloc" && b[0] === "obs") return hasRule(l, l2[b[1]].mot, "sink");
    if (a[0] === "obs" && b[0] === "bloc") return l.includes("text is sink") || hasRule(l, l2[a[1]].mot, "sink");
    return false;
}

export type MoveResult = { moved: boolean; won: boolean };

// check_deplacement : déplace tout ce qui est YOU d'une case dans la direction t, en poussant les rangées
export function checkDeplacement(t: Pos, l: string[], l1: Bloc[], l2: Obstacle[], g: Grid): MoveResult {
    let actu = false;
    let won = false;
    const you = l.filter((r) => r.endsWith("is you")).map((r) => r.slice(0, -7));
    const dejaBloc = l1.map(() => false);
    const dejaObs = l2.map(() => false);
    const special = (x: number, y: number) =>
        conditionOpenShut(g, l, l2, x, y, t) ||
        conditionWeak(g, l, l2, x, y, t) ||
        conditionMeltHot(g, l, l2, x, y, t) ||
        conditionWeakText(g, l, l2, x, y, t) ||
        conditionSink(g, l, l2, x, y, t);
    const remove = (c: Cell) => {
        if (!c) return;
        if (c[0] === "obs") l2[c[1]].position = [...GONE];
        else l1[c[1]].position = [...GONE];
    };

    for (let o = 0; o < l2.length; o++) {
        const ob = l2[o];
        const [nx, ny] = [ob.position[0] + t[0], ob.position[1] + t[1]];
        if (!you.includes(ob.mot) || !inside(nx, ny)) continue;
        const cible = g[nx][ny];
        if (cible === null && !dejaObs[o]) {
            dejaObs[o] = true;
            ob.position = [nx, ny];
            actu = true;
        } else if (prochainBloc(cible, l, l2, "death")) {
            ob.position = [...GONE];
            actu = true;
        } else if (prochainBloc(cible, l, l2, "win")) {
            ob.position = [...GONE];
            actu = true;
            won = true;
        } else {
            let [x, y] = ob.position;
            const apres: Pos[] = [];
            while (inside(x, y) && g[x][y] !== null && !special(x, y)) {
                apres.push([x, y]);
                x += t[0];
                y += t[1];
            }
            if (inside(x, y) && special(x, y)) apres.push([x, y]);
            if (!inside(x, y)) continue;
            const poussable = apres.every(([px, py]) => {
                const e = g[px][py];
                return !e || e[0] !== "obs" || pushable(l2[e[1]], l);
            });
            if (!poussable) continue;
            for (const [px, py] of [...apres].reverse()) {
                const e = g[px][py];
                if (!e) continue;
                const suivante = at(g, px + t[0], py + t[1]);
                if (e[0] === "obs" && !dejaObs[e[1]]) {
                    if (conditionOpenShut(g, l, l2, px, py, t)) {
                        remove(suivante);
                        remove(e);
                    } else if (conditionWeak(g, l, l2, px, py, t)) {
                        remove(e);
                    } else if (conditionMeltHot(g, l, l2, px, py, t)) {
                        const [a1, a2] = indiceMeltHot(g, l, l2, px, py, t);
                        remove(g[a1][a2]);
                        if (a1 !== px || a2 !== py) {
                            const p = l2[e[1]].position;
                            l2[e[1]].position = [p[0] + t[0], p[1] + t[1]];
                        }
                    } else if (conditionSink(g, l, l2, px, py, t)) {
                        remove(e);
                        remove(suivante);
                    } else {
                        const p = l2[e[1]].position;
                        l2[e[1]].position = [p[0] + t[0], p[1] + t[1]];
                        dejaObs[e[1]] = true;
                    }
                }
                if (e[0] === "bloc" && !dejaBloc[e[1]]) {
                    if (conditionWeakText(g, l, l2, px, py, t)) {
                        remove(e);
                    } else if (conditionMeltHot(g, l, l2, px, py, t)) {
                        const [a1, a2] = indiceMeltHot(g, l, l2, px, py, t);
                        remove(g[a1][a2]);
                        if (a1 !== px || a2 !== py) {
                            const p = l1[e[1]].position;
                            l1[e[1]].position = [p[0] + t[0], p[1] + t[1]];
                        }
                    } else if (conditionSink(g, l, l2, px, py, t)) {
                        remove(e);
                        remove(suivante);
                    } else {
                        const p = l1[e[1]].position;
                        l1[e[1]].position = [p[0] + t[0], p[1] + t[1]];
                        dejaBloc[e[1]] = true;
                    }
                }
            }
            actu = true;
        }
    }
    return { moved: actu, won };
}

// checker_regles : sans YOU on ne bouge plus ; deux phrases-pièges figent la partie
export type Verdict = "play" | "no-you" | "victory" | "duh";
export function checkerRegles(l: string[]): Verdict {
    if (!l.some((r) => r.endsWith("is you"))) return "no-you";
    if (l.includes("bad champi is stop")) return "victory";
    if (l.includes("grass is greener")) return "duh";
    return "play";
}

// ——— Partie complète : état, coups et retour en arrière (rewind.py) ———

export type Level = { blocs: Bloc[]; obstacles: Obstacle[] };

export type Game = {
    blocs: Bloc[];
    obstacles: Obstacle[];
    regles: string[];
    grille: Grid;
    historique: { blocs: Bloc[]; obstacles: Obstacle[] }[];
    won: boolean; // une case WIN a été atteinte
};

export function newGame(level: Level): Game {
    const blocs = copyBlocs(level.blocs);
    const obstacles = copyObstacles(level.obstacles);
    const historique = [{ blocs: copyBlocs(blocs), obstacles: copyObstacles(obstacles) }];
    const regles = nouvellesRegles(blocs, obstacles);
    return { blocs, obstacles, regles, grille: updateGrid(blocs, obstacles), historique, won: false };
}

export function step(game: Game, t: Pos): Game {
    if (game.won || checkerRegles(game.regles) !== "play") return game;
    const blocs = copyBlocs(game.blocs);
    const obstacles = copyObstacles(game.obstacles);
    const { moved, won } = checkDeplacement(t, game.regles, blocs, obstacles, game.grille);
    const regles = nouvellesRegles(blocs, obstacles);
    const historique = moved
        ? [...game.historique, { blocs: copyBlocs(blocs), obstacles: copyObstacles(obstacles) }]
        : game.historique;
    return { blocs, obstacles, regles, grille: updateGrid(blocs, obstacles), historique, won };
}

export function rewind(game: Game): Game {
    const historique = game.historique.length > 1 ? game.historique.slice(0, -1) : game.historique;
    const last = historique[historique.length - 1];
    const blocs = copyBlocs(last.blocs);
    const obstacles = copyObstacles(last.obstacles);
    const regles = nouvellesRegles(blocs, obstacles);
    return { blocs, obstacles, regles, grille: updateGrid(blocs, obstacles), historique, won: false };
}
