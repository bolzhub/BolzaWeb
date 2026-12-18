// Moteur de calcul des feuilles : noms de fonctions français et anglais, séparateurs « ; » ou « , », dates à la façon d'Excel
export class ErreurCalcul {
    code: string;
    constructor(code: string) {
        this.code = code;
    }
}
export type Valeur = number | string | boolean | null | ErreurCalcul;
type Plage = Valeur[][];
const err = (c: string) => new ErreurCalcul(c);
const VAL = err("#VALEUR!"),
    DIV = err("#DIV/0!"),
    REF = err("#REF!"),
    NOM = err("#NOM?"),
    ND = err("#N/A"),
    CYCLE = err("#BOUCLE!");

export function lettre(c: number): string {
    let s = "";
    for (c++; c > 0; c = Math.floor((c - 1) / 26)) s = String.fromCharCode(65 + ((c - 1) % 26)) + s;
    return s;
}
export const numero = (s: string) => [...s.toUpperCase()].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1;

/* ---------- Saisie ---------- */
const JOUR = 864e5,
    EPOQUE = Date.UTC(1899, 11, 30);
export const serie = (a: number, m: number, j: number) => Math.round((Date.UTC(a, m - 1, j) - EPOQUE) / JOUR);
export const dateDe = (n: number) => new Date(EPOQUE + Math.round(n * 86400) * 1000);
export type Format = "nombre" | "euro" | "pourcent" | "date" | "dateheure" | "texte";
// Ce que l'utilisateur a tapé -> valeur, et format deviné
export function saisie(brut: string): { v: Valeur; f?: Format } {
    const s = brut.trim();
    if (!s) return { v: brut === "" ? null : brut };
    if (/^0\d+$/.test(s)) return { v: brut }; // numéros de téléphone, codes postaux
    if (s[0] === "'") return { v: brut.slice(brut.indexOf("'") + 1) };
    let m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})(?:\s+(\d{1,2})[:h](\d{2}))?$/.exec(s);
    let d = m && [Number(m[3]) + (m[3].length === 2 ? 2000 : 0), +m[2], +m[1], m[4], m[5]];
    if (!d && (m = /^(\d{4})-(\d{2})-(\d{2})(?:[T\s](\d{2}):(\d{2}))?$/.exec(s))) d = [+m[1], +m[2], +m[3], m[4], m[5]];
    if (d) {
        const [a, mo, j, h, mi] = d as [number, number, number, string?, string?];
        const t = new Date(Date.UTC(a, mo - 1, j));
        if (t.getUTCMonth() === mo - 1 && t.getUTCDate() === j)
            return { v: serie(a, mo, j) + (h ? (+h * 60 + +mi!) / 1440 : 0), f: h ? "dateheure" : "date" };
    }
    if (/^(vrai|true)$/i.test(s)) return { v: true };
    if (/^(faux|false)$/i.test(s)) return { v: false };
    m = /^([-+]?)\s*(€?)\s*((?:\d{1,3}(?:[\s\u00a0\u202f]\d{3})+|\d+)?(?:[.,]\d*)?(?:e[-+]?\d+)?)\s*([€%]?)$/i.exec(s);
    if (m && /\d/.test(m[3])) {
        const n = Number(m[3].replace(/[\s\u00a0\u202f]/g, "").replace(",", ".")) * (m[1] === "-" ? -1 : 1);
        if (Number.isFinite(n))
            return m[4] === "%" ? { v: n / 100, f: "pourcent" } : { v: n, f: m[2] || m[4] ? "euro" : undefined };
    }
    return { v: brut };
}
export function affiche(v: Valeur, f?: Format, dec?: number): string {
    if (v === null) return "";
    if (v instanceof ErreurCalcul) return v.code;
    if (typeof v === "boolean") return v ? "VRAI" : "FAUX";
    if (typeof v === "string") return v;
    const o = (n: number) => ({ minimumFractionDigits: dec ?? n, maximumFractionDigits: dec ?? n });
    if (f === "date") return dateDe(v).toLocaleDateString("fr", { timeZone: "UTC" });
    if (f === "dateheure")
        return dateDe(v).toLocaleString("fr", { timeZone: "UTC", dateStyle: "short", timeStyle: "short" });
    if (f === "euro") return v.toLocaleString("fr", { style: "currency", currency: "EUR", ...o(2) });
    if (f === "pourcent")
        return v.toLocaleString("fr", {
            style: "percent",
            minimumFractionDigits: dec ?? 0,
            maximumFractionDigits: dec ?? 2,
        });
    if (f === "nombre") return v.toLocaleString("fr", o(2));
    if (dec !== undefined) return v.toLocaleString("fr", { ...o(dec), useGrouping: false });
    if (v !== 0 && (Math.abs(v) >= 1e15 || Math.abs(v) < 1e-9)) return v.toExponential(6).replace(".", ",");
    return String(Number(v.toPrecision(12))).replace(".", ",");
}

/* ---------- Analyse ---------- */
export type Jeton = {
    t: "nb" | "txt" | "ref" | "feuille" | "fn" | "nom" | "op" | "(" | ")" | "sep" | "esp" | "err";
    s: string;
};
export function jetons(f: string): Jeton[] {
    const pv = f.replace(/"[^"]*"/g, "").includes(";");
    const l: Jeton[] = [];
    let i = 0,
        prof = 0;
    while (i < f.length) {
        const r = f.slice(i);
        const virg = pv || prof === 0;
        let m: RegExpExecArray | null, t: Jeton["t"];
        if ((m = /^\s+/.exec(r))) t = "esp";
        else if ((m = /^"(?:[^"]|"")*"/.exec(r))) t = "txt";
        else if ((m = /^(?:'(?:[^']|'')+'|[\p{L}_][\p{L}\p{N}_.]*)!/u.exec(r))) t = "feuille";
        else if ((m = /^#[\p{L}/0!?]+/u.exec(r))) t = "err";
        else if ((m = /^\$?[A-Za-z]{1,3}\$?\d{1,6}(?![\p{L}\p{N}_(.])/u.exec(r))) t = "ref";
        else if ((m = /^[\p{L}_][\p{L}\p{N}_.]*(?=\s*\()/u.exec(r))) t = "fn";
        else if ((m = /^[\p{L}_][\p{L}\p{N}_.]*/u.exec(r))) t = "nom";
        else if (
            (m = (
                virg ? /^(?:\d+(?:[.,]\d*)?|[.,]\d+)(?:e[-+]?\d+)?/i : /^(?:\d+(?:\.\d*)?|\.\d+)(?:e[-+]?\d+)?/i
            ).exec(r))
        )
            t = "nb";
        else if ((m = /^(?:<=|>=|<>|[-+*/^&=<>%:])/.exec(r))) t = "op";
        else if (r[0] === "(") [m, t] = [/^\(/.exec(r), "("];
        else if (r[0] === ")") [m, t] = [/^\)/.exec(r), ")"];
        else if (r[0] === ";" || r[0] === ",") [m, t] = [/^./.exec(r), "sep"];
        else throw NOM;
        if (t === "(") prof++;
        if (t === ")") prof--;
        l.push({ t, s: m![0] });
        i += m![0].length;
    }
    return l;
}
const partRef = (s: string) => {
    const m = /^(\$?)([A-Za-z]+)(\$?)(\d+)$/.exec(s)!;
    return { ac: !!m[1], c: numero(m[2]), al: !!m[3], l: Number(m[4]) - 1 };
};
// Réécrit les références d'une formule (recopie, insertion, suppression). null = référence perdue
export function changeRefs(
    f: string,
    g: (r: {
        c: number;
        l: number;
        ac: boolean;
        al: boolean;
        feuille: string | null;
        fin: boolean;
    }) => { c: number; l: number } | null,
): string {
    let feuille: string | null = null,
        j: Jeton[];
    try {
        j = jetons(f.slice(1));
    } catch {
        return f;
    }
    return (
        "=" +
        j
            .map((x, i) => {
                if (x.t === "feuille") {
                    feuille = nomFeuille(x.s);
                    return x.s;
                }
                if (x.t !== "ref") {
                    if (x.s !== ":") feuille = null;
                    return x.s;
                }
                const r = partRef(x.s),
                    n = g({ ...r, feuille, fin: j[i - 1]?.s === ":" });
                if (j[i + 1]?.s !== ":") feuille = null;
                return n && n.c >= 0 && n.l >= 0
                    ? `${r.ac ? "$" : ""}${lettre(n.c)}${r.al ? "$" : ""}${n.l + 1}`
                    : "#REF!";
            })
            .join("")
    );
}
export const decale = (f: string, dl: number, dc: number) =>
    changeRefs(f, (r) => ({ c: r.ac ? r.c : r.c + dc, l: r.al ? r.l : r.l + dl }));
const nomFeuille = (s: string) => (s[0] === "'" ? s.slice(1, -2).replace(/''/g, "'") : s.slice(0, -1));

type Noeud =
    | { k: "v"; v: Valeur }
    | { k: "ref"; f: string | null; l: number; c: number }
    | { k: "plage"; f: string | null; l1: number; c1: number; l2: number; c2: number }
    | { k: "fn"; n: string; a: Noeud[] }
    | { k: "bin"; o: string; a: Noeud; b: Noeud }
    | { k: "un"; o: string; a: Noeud };

const FR: Record<string, string> = {
    SOMME: "SUM",
    MOYENNE: "AVERAGE",
    NB: "COUNT",
    NBVAL: "COUNTA",
    "NB.VIDE": "COUNTBLANK",
    SI: "IF",
    ARRONDI: "ROUND",
    "ARRONDI.SUP": "ROUNDUP",
    "ARRONDI.INF": "ROUNDDOWN",
    ET: "AND",
    OU: "OR",
    NON: "NOT",
    "SOMME.SI": "SUMIF",
    "NB.SI": "COUNTIF",
    "MOYENNE.SI": "AVERAGEIF",
    "SOMME.SI.ENS": "SUMIFS",
    "NB.SI.ENS": "COUNTIFS",
    RECHERCHEV: "VLOOKUP",
    EQUIV: "MATCH",
    CONCAT: "CONCATENATE",
    CONCATENER: "CONCATENATE",
    "JOINDRE.TEXTE": "TEXTJOIN",
    GAUCHE: "LEFT",
    DROITE: "RIGHT",
    STXT: "MID",
    NBCAR: "LEN",
    MAJUSCULE: "UPPER",
    MINUSCULE: "LOWER",
    SUPPRESPACE: "TRIM",
    TEXTE: "TEXT",
    SUBSTITUE: "SUBSTITUTE",
    CHERCHE: "SEARCH",
    AUJOURDHUI: "TODAY",
    MAINTENANT: "NOW",
    ANNEE: "YEAR",
    MOIS: "MONTH",
    JOUR: "DAY",
    JOURSEM: "WEEKDAY",
    ENT: "INT",
    RACINE: "SQRT",
    PUISSANCE: "POWER",
    SIERREUR: "IFERROR",
    ESTVIDE: "ISBLANK",
    ESTNUM: "ISNUMBER",
    ESTTEXTE: "ISTEXT",
    PRODUIT: "PRODUCT",
    MEDIANE: "MEDIAN",
    ECARTYPE: "STDEV",
    SOMMEPROD: "SUMPRODUCT",
    ALEA: "RAND",
    "ALEA.ENTRE.BORNES": "RANDBETWEEN",
    "GRANDE.VALEUR": "LARGE",
    "PETITE.VALEUR": "SMALL",
    RANG: "RANK",
    VRAI: "TRUE",
    FAUX: "FALSE",
    CNUM: "VALUE",
    "MOIS.DECALER": "EDATE",
    VPM: "PMT",
};
export const canon = (n: string) => {
    const s = n
        .toUpperCase()
        .normalize("NFD")
        .replace(/\p{M}/gu, "")
        .replace(/^_XLFN\./, "");
    return FR[s] ?? s;
};
function analyse(f: string): Noeud {
    const l = jetons(f).filter((x) => x.t !== "esp");
    let i = 0;
    const vu = (s: string) => l[i]?.t === "op" && l[i].s === s;
    const PRIO = [["=", "<>", "<", ">", "<=", ">="], ["&"], ["+", "-"], ["*", "/"], ["^"]];
    const niveau = (n: number): Noeud => {
        if (n === PRIO.length) return unaire();
        let a = niveau(n + 1);
        while (l[i]?.t === "op" && PRIO[n].includes(l[i].s)) a = { k: "bin", o: l[i++].s, a, b: niveau(n + 1) };
        return a;
    };
    const unaire = (): Noeud => {
        if (vu("-") || vu("+")) return { k: "un", o: l[i++].s, a: unaire() };
        let a = atome();
        while (vu("%")) {
            i++;
            a = { k: "un", o: "%", a };
        }
        return a;
    };
    const atome = (): Noeud => {
        const x = l[i++];
        if (!x) throw VAL;
        if (x.t === "nb") return { k: "v", v: Number(x.s.replace(",", ".")) };
        if (x.t === "txt") return { k: "v", v: x.s.slice(1, -1).replace(/""/g, '"') };
        if (x.t === "err") return { k: "v", v: err(x.s) };
        if (x.t === "(") {
            const a = niveau(0);
            if (l[i++]?.t !== ")") throw VAL;
            return a;
        }
        if (x.t === "nom" && /^(vrai|true|faux|false)$/i.test(x.s)) return { k: "v", v: /^[vt]/i.test(x.s) };
        if (x.t === "fn") {
            i++;
            const a: Noeud[] = [];
            if (l[i]?.t === ")") i++;
            else
                for (;;) {
                    a.push(l[i]?.t === "sep" || l[i]?.t === ")" ? { k: "v", v: null } : niveau(0));
                    const s = l[i++];
                    if (s?.t === ")") break;
                    if (s?.t !== "sep") throw VAL;
                }
            return { k: "fn", n: canon(x.s), a };
        }
        let fe: string | null = null,
            r = x;
        if (x.t === "feuille") {
            fe = nomFeuille(x.s);
            r = l[i++];
        }
        if (r?.t !== "ref") throw r?.t === "err" ? REF : NOM;
        const a = partRef(r.s);
        if (vu(":")) {
            i++;
            if (l[i]?.t !== "ref") throw REF;
            const b = partRef(l[i++].s);
            return {
                k: "plage",
                f: fe,
                l1: Math.min(a.l, b.l),
                l2: Math.max(a.l, b.l),
                c1: Math.min(a.c, b.c),
                c2: Math.max(a.c, b.c),
            };
        }
        return { k: "ref", f: fe, l: a.l, c: a.c };
    };
    const n = niveau(0);
    if (i < l.length) throw VAL;
    return n;
}

/* ---------- Calcul ---------- */
export type Source = {
    feuille: string;
    lit: (feuille: string, l: number, c: number) => string;
    taille: (feuille: string) => { l: number; c: number } | null;
};
const nb = (v: Valeur): number => {
    if (v instanceof ErreurCalcul) throw v;
    if (v === null) return 0;
    if (typeof v === "boolean") return v ? 1 : 0;
    if (typeof v === "number") return v;
    const s = saisie(v).v;
    if (typeof s === "number") return s;
    throw VAL;
};
const tx = (v: Valeur): string => {
    if (v instanceof ErreurCalcul) throw v;
    return affiche(v);
};
const vrai = (v: Valeur) =>
    typeof v === "string"
        ? /^(vrai|true)$/i.test(v)
            ? true
            : /^(faux|false)$/i.test(v)
              ? false
              : nb(v) !== 0
        : nb(v) !== 0;
const plat = (p: Plage) => p.flat();
const cmp = (a: Valeur, b: Valeur): number => {
    if (a instanceof ErreurCalcul) throw a;
    if (b instanceof ErreurCalcul) throw b;
    if (a === null) a = typeof b === "string" ? "" : typeof b === "boolean" ? false : 0;
    if (b === null) b = typeof a === "string" ? "" : typeof a === "boolean" ? false : 0;
    const r = (v: Valeur) => (typeof v === "number" ? 0 : typeof v === "string" ? 1 : 2);
    if (r(a) !== r(b)) return r(a) - r(b);
    if (typeof a === "string") return a.localeCompare(b as string, "fr", { sensitivity: "base" });
    return Number(a) - Number(b);
};
function critere(c: Valeur): (v: Valeur) => boolean {
    if (typeof c !== "string") return (v) => v !== null && !(v instanceof ErreurCalcul) && cmp(v, c) === 0;
    const m = /^(<=|>=|<>|<|>|=)?([\s\S]*)$/.exec(c)!,
        o = m[1] ?? "=",
        x = saisie(m[2]).v;
    if (typeof x === "string" && /[*?]/.test(x) && (o === "=" || o === "<>")) {
        const r = new RegExp(
            "^" +
                x
                    .replace(/[.+^${}()|[\]\\]/g, "\\$&")
                    .replace(/\*/g, ".*")
                    .replace(/\?/g, ".") +
                "$",
            "is",
        );
        return (v) => (typeof v === "string" && r.test(v)) === (o === "=");
    }
    return (v) => {
        if (v instanceof ErreurCalcul) return false;
        if (x === null) return (v === null || v === "") === (o === "=");
        if (o === "<>") return v === null || typeof v !== typeof x || cmp(v, x) !== 0;
        if (v === null || typeof v !== typeof x) return false;
        const d = cmp(v, x);
        return o === "=" ? d === 0 : o === "<" ? d < 0 : o === ">" ? d > 0 : o === "<=" ? d <= 0 : d >= 0;
    };
}

export class Calcul {
    private memo = new Map<string, Valeur>();
    private cours = new Set<string>();
    private s: Source;
    constructor(s: Source) {
        this.s = s;
    }
    valeur(f: string, l: number, c: number): Valeur {
        const k = `${f}\u0000${l},${c}`,
            d = this.memo.get(k);
        if (d !== undefined) return d;
        const brut = this.s.lit(f, l, c);
        let v: Valeur;
        if (brut[0] !== "=" || brut.length === 1) v = saisie(brut).v;
        else {
            if (this.cours.has(k)) return CYCLE;
            if (this.cours.size > 1500) return VAL;
            this.cours.add(k);
            v = this.formule(brut, f);
            this.cours.delete(k);
        }
        this.memo.set(k, v);
        return v;
    }
    formule(brut: string, f: string): Valeur {
        try {
            const p = this.ev(analyse(brut.slice(1)), f),
                v = Array.isArray(p) ? (p[0]?.[0] ?? null) : p;
            return typeof v === "number" && !Number.isFinite(v) ? err("#NOMBRE!") : v === null ? 0 : v;
        } catch (e) {
            return e instanceof ErreurCalcul ? e : VAL;
        }
    }
    private ev(n: Noeud, f: string): Valeur | Plage {
        if (n.k === "v") return n.v;
        if (n.k === "ref") {
            const g = n.f ?? f;
            return this.s.taille(g) ? this.valeur(g, n.l, n.c) : REF;
        }
        if (n.k === "plage") {
            const g = n.f ?? f,
                t = this.s.taille(g);
            if (!t) throw REF;
            const r: Plage = [];
            for (let l = n.l1; l <= Math.min(n.l2, t.l - 1); l++) {
                const x: Valeur[] = [];
                for (let c = n.c1; c <= Math.min(n.c2, t.c - 1); c++) x.push(this.valeur(g, l, c));
                r.push(x);
            }
            return r;
        }
        const un = (x: Noeud): Valeur => {
            const v = this.ev(x, f);
            return Array.isArray(v) ? (v[0]?.[0] ?? null) : v;
        };
        if (n.k === "un") return n.o === "-" ? -nb(un(n.a)) : n.o === "%" ? nb(un(n.a)) / 100 : nb(un(n.a));
        if (n.k === "bin") {
            const a = un(n.a),
                b = un(n.b);
            switch (n.o) {
                case "+":
                    return nb(a) + nb(b);
                case "-":
                    return nb(a) - nb(b);
                case "*":
                    return nb(a) * nb(b);
                case "/":
                    if (nb(b) === 0) throw DIV;
                    return nb(a) / nb(b);
                case "^":
                    return nb(a) ** nb(b);
                case "&":
                    return tx(a) + tx(b);
                case "=":
                    return cmp(a, b) === 0;
                case "<>":
                    return cmp(a, b) !== 0;
                case "<":
                    return cmp(a, b) < 0;
                case ">":
                    return cmp(a, b) > 0;
                case "<=":
                    return cmp(a, b) <= 0;
                default:
                    return cmp(a, b) >= 0;
            }
        }
        return this.fn(n.n, n.a, f, un);
    }
    private fn(n: string, a: Noeud[], f: string, un: (x: Noeud) => Valeur): Valeur | Plage {
        const pl = (i: number): Plage => {
            if (!a[i]) throw VAL;
            const v = this.ev(a[i], f);
            return Array.isArray(v) ? v : [[v]];
        };
        const tous = () => a.flatMap((_, i) => plat(pl(i)));
        // dans une plage, textes et cases vides sont ignorés ; une erreur se propage
        const nombres = (de = 0) =>
            a.slice(de).flatMap((x) => {
                const v = this.ev(x, f);
                if (!Array.isArray(v) && x.k !== "ref") return v === null ? [] : [nb(v)];
                return (Array.isArray(v) ? plat(v) : [v]).filter((y): y is number => {
                    if (y instanceof ErreurCalcul) throw y;
                    return typeof y === "number";
                });
            });
        const N = (i: number, d?: number) => (a[i] ? nb(un(a[i])) : d !== undefined ? d : nb(VAL));
        const S = (i: number, d?: string) => (a[i] ? tx(un(a[i])) : (d ?? ""));
        const arr = (g: (x: number) => number) => {
            const k = 10 ** N(1, 0),
                x = N(0);
            return (Math.sign(x) * g(Number((Math.abs(x) * k).toPrecision(14)))) / k;
        };
        const ens = (de: number) => {
            const c: [Valeur[], (v: Valeur) => boolean][] = [];
            for (let i = de; i + 1 < a.length; i += 2) c.push([plat(pl(i)), critere(un(a[i + 1]))]);
            return (k: number) => c.every(([p, g]) => g(p[k] ?? null));
        };
        const D = () => dateDe(N(0));
        const moy = (l: number[]) => {
            if (!l.length) throw DIV;
            return l.reduce((x, y) => x + y, 0) / l.length;
        };
        const somme = (l: number[]) => Number(l.reduce((x, y) => x + y, 0).toPrecision(15));
        switch (n) {
            case "SUM":
                return somme(nombres());
            case "AVERAGE":
                return moy(nombres());
            case "MIN":
                return nombres().reduce((x, y) => Math.min(x, y), nombres()[0] ?? 0);
            case "MAX":
                return nombres().reduce((x, y) => Math.max(x, y), nombres()[0] ?? 0);
            case "COUNT":
                return tous().filter((v) => typeof v === "number").length;
            case "COUNTA":
                return tous().filter((v) => v !== null).length;
            case "COUNTBLANK":
                return tous().filter((v) => v === null || v === "").length;
            case "PRODUCT":
                return nombres().reduce((x, y) => x * y, 1);
            case "MEDIAN": {
                const l = nombres().sort((x, y) => x - y),
                    m = l.length >> 1;
                if (!l.length) throw ND;
                return l.length % 2 ? l[m] : (l[m - 1] + l[m]) / 2;
            }
            case "STDEV": {
                const l = nombres(),
                    m = moy(l);
                if (l.length < 2) throw DIV;
                return Math.sqrt(l.reduce((x, y) => x + (y - m) ** 2, 0) / (l.length - 1));
            }
            case "LARGE":
            case "SMALL": {
                const l = plat(pl(0))
                    .filter((v) => typeof v === "number")
                    .sort((x, y) => (n === "LARGE" ? y - x : x - y));
                return l[N(1) - 1] ?? ND;
            }
            case "RANK": {
                const x = N(0),
                    l = plat(pl(1)).filter((v) => typeof v === "number");
                return l.includes(x) ? 1 + l.filter((v) => (N(2, 0) ? v < x : v > x)).length : ND;
            }
            case "SUMPRODUCT": {
                const l = a.map((_, i) => plat(pl(i)));
                return somme(l[0].map((_, k) => l.reduce((x, p) => x * (typeof p[k] === "number" ? p[k] : 0), 1)));
            }
            case "IF":
                return vrai(un(a[0])) ? (a[1] ? un(a[1]) : true) : a[2] ? un(a[2]) : false;
            case "IFERROR": {
                let v: Valeur;
                try {
                    v = un(a[0]);
                } catch (e) {
                    v = e instanceof ErreurCalcul ? e : VAL;
                }
                return v instanceof ErreurCalcul ? (a[1] ? un(a[1]) : "") : v;
            }
            case "AND":
                return tous()
                    .filter((v) => v !== null)
                    .every(vrai);
            case "OR":
                return tous()
                    .filter((v) => v !== null)
                    .some(vrai);
            case "NOT":
                return !vrai(un(a[0]));
            case "TRUE":
                return true;
            case "FALSE":
                return false;
            case "ROUND":
                return arr(Math.round);
            case "ROUNDUP":
                return arr(Math.ceil);
            case "ROUNDDOWN":
                return arr(Math.floor);
            case "INT":
                return Math.floor(N(0));
            case "ABS":
                return Math.abs(N(0));
            case "MOD": {
                const d = N(1);
                if (!d) throw DIV;
                return N(0) - d * Math.floor(N(0) / d);
            }
            case "SQRT":
                return N(0) < 0 ? err("#NOMBRE!") : Math.sqrt(N(0));
            case "POWER":
                return N(0) ** N(1);
            case "EXP":
                return Math.exp(N(0));
            case "LN":
                return Math.log(N(0));
            case "LOG":
                return Math.log(N(0)) / Math.log(N(1, 10));
            case "SIN":
                return Math.sin(N(0));
            case "COS":
                return Math.cos(N(0));
            case "TAN":
                return Math.tan(N(0));
            case "PI":
                return Math.PI;
            case "RAND":
                return Math.random();
            case "RANDBETWEEN":
                return Math.floor(N(0) + Math.random() * (N(1) - N(0) + 1));
            case "COUNTIF":
                return plat(pl(0)).filter(critere(un(a[1]))).length;
            case "COUNTIFS": {
                const g = ens(0);
                return plat(pl(0)).filter((_, k) => g(k)).length;
            }
            case "SUMIF":
            case "AVERAGEIF": {
                const g = critere(un(a[1])),
                    src = plat(pl(0)),
                    s = a[2] ? plat(pl(2)) : src;
                const l = src.flatMap((v, k) => (g(v) && typeof s[k] === "number" ? [s[k]] : []));
                return n === "SUMIF" ? somme(l) : moy(l);
            }
            case "SUMIFS": {
                const g = ens(1);
                return somme(plat(pl(0)).flatMap((v, k) => (g(k) && typeof v === "number" ? [v] : [])));
            }
            case "VLOOKUP": {
                const x = un(a[0]),
                    t = pl(1),
                    c = N(2) - 1,
                    approche = a[3] ? vrai(un(a[3])) : true;
                if (c < 0 || c >= (t[0]?.length ?? 0)) throw REF;
                let r = -1;
                if (approche) for (let k = 0; k < t.length && t[k][0] !== null && cmp(t[k][0], x) <= 0; k++) r = k;
                else r = t.findIndex((z) => z[0] !== null && cmp(z[0], x) === 0);
                return r < 0 ? ND : t[r][c];
            }
            case "MATCH": {
                const x = un(a[0]),
                    l = plat(pl(1)),
                    m = N(2, 1);
                let r = -1;
                if (m === 0) r = l.findIndex((v) => v !== null && cmp(v, x) === 0);
                else for (let k = 0; k < l.length && (m > 0 ? cmp(l[k], x) <= 0 : cmp(l[k], x) >= 0); k++) r = k;
                return r < 0 ? ND : r + 1;
            }
            case "INDEX": {
                const t = pl(0),
                    l = N(1, 1),
                    c = N(2, 1);
                return (t.length === 1 && !a[2] ? t[0][l - 1] : t[Math.max(l, 1) - 1]?.[Math.max(c, 1) - 1]) ?? null;
            }
            case "CONCATENATE":
                return tous().map(tx).join("");
            case "TEXTJOIN": {
                const vide = vrai(un(a[1]));
                return a
                    .slice(2)
                    .flatMap((_, i) => plat(pl(i + 2)))
                    .map(tx)
                    .filter((s) => !vide || s)
                    .join(S(0));
            }
            case "LEFT":
                return S(0).slice(0, N(1, 1));
            case "RIGHT":
                return N(1, 1) ? S(0).slice(-N(1, 1)) : "";
            case "MID":
                return S(0).substr(N(1) - 1, N(2));
            case "LEN":
                return S(0).length;
            case "UPPER":
                return S(0).toLocaleUpperCase("fr");
            case "LOWER":
                return S(0).toLocaleLowerCase("fr");
            case "TRIM":
                return S(0).trim().replace(/\s+/g, " ");
            case "SUBSTITUTE":
                return S(0).split(S(1)).join(S(2));
            case "SEARCH": {
                const i = S(1)
                    .toLowerCase()
                    .indexOf(S(0).toLowerCase(), N(2, 1) - 1);
                return i < 0 ? VAL : i + 1;
            }
            case "VALUE":
                return N(0);
            case "TEXT": {
                const g = S(1),
                    v = N(0);
                if (/[jdma]/i.test(g)) {
                    const d = dateDe(v),
                        z = (x: number, k: number) => String(x).padStart(k, "0");
                    return g.replace(/([jd]{1,4}|m{1,4}|[ay]{2,4})/gi, (x) => {
                        const o = x[0].toLowerCase();
                        if (o === "m")
                            return x.length > 2
                                ? d.toLocaleDateString("fr", {
                                      month: x.length > 3 ? "long" : "short",
                                      timeZone: "UTC",
                                  })
                                : z(d.getUTCMonth() + 1, x.length);
                        if (o === "j" || o === "d")
                            return x.length > 2
                                ? d.toLocaleDateString("fr", {
                                      weekday: x.length > 3 ? "long" : "short",
                                      timeZone: "UTC",
                                  })
                                : z(d.getUTCDate(), x.length);
                        return x.length > 2 ? String(d.getUTCFullYear()) : z(d.getUTCFullYear() % 100, 2);
                    });
                }
                const dec = /[.,](0+)/.exec(g)?.[1].length ?? 0;
                return g.includes("%")
                    ? affiche(v, "pourcent", dec)
                    : v.toLocaleString("fr", {
                          minimumFractionDigits: dec,
                          maximumFractionDigits: dec,
                          useGrouping: /[# ]/.test(g),
                      });
            }
            case "TODAY":
            case "NOW": {
                const d = new Date(),
                    s = serie(d.getFullYear(), d.getMonth() + 1, d.getDate());
                return n === "TODAY" ? s : s + (d.getHours() * 60 + d.getMinutes()) / 1440;
            }
            case "DATE":
                return serie(N(0), N(1), N(2));
            case "EDATE": {
                const d = D(),
                    m = d.getUTCMonth() + N(1),
                    der = new Date(Date.UTC(d.getUTCFullYear(), m + 1, 0)).getUTCDate();
                return serie(d.getUTCFullYear(), m + 1, Math.min(d.getUTCDate(), der));
            }
            case "YEAR":
                return D().getUTCFullYear();
            case "MONTH":
                return D().getUTCMonth() + 1;
            case "DAY":
                return D().getUTCDate();
            case "WEEKDAY":
                return N(1, 1) === 2 ? ((D().getUTCDay() + 6) % 7) + 1 : D().getUTCDay() + 1;
            case "PMT": {
                const t = N(0),
                    k = N(1),
                    p = N(2);
                return t ? (-p * t) / (1 - (1 + t) ** -k) : -p / k;
            }
            case "ISBLANK":
                return un(a[0]) === null;
            case "ISNUMBER":
                return typeof un(a[0]) === "number";
            case "ISTEXT":
                return typeof un(a[0]) === "string";
        }
        throw NOM;
    }
}
// Une formule qui ne fait que reprendre ou additionner des dates/euros s'affiche comme eux
export function formatDevine(f: string): Format | undefined {
    const m = /^=\s*([\p{L}.]+)\s*\(/u.exec(f);
    const n = m && canon(m[1]);
    return n === "TODAY" || n === "DATE" || n === "EDATE" ? "date" : n === "NOW" ? "dateheure" : undefined;
}
// Pour l'export : noms anglais, virgules, point décimal
export function versAnglais(f: string): string {
    try {
        return jetons(f.slice(1))
            .map((x) =>
                x.t === "fn"
                    ? canon(x.s)
                    : x.t === "sep"
                      ? ","
                      : x.t === "nb"
                        ? x.s.replace(",", ".")
                        : x.t === "nom"
                          ? x.s.replace(/^vrai$/i, "TRUE").replace(/^faux$/i, "FALSE")
                          : x.s,
            )
            .join("");
    } catch {
        return f.slice(1);
    }
}
export const FONCTIONS = [
    "SOMME",
    "MOYENNE",
    "MIN",
    "MAX",
    "NB",
    "NBVAL",
    "SI",
    "SOMME.SI",
    "NB.SI",
    "RECHERCHEV",
    "ARRONDI",
    "SIERREUR",
    "AUJOURDHUI",
    "CONCAT",
];
