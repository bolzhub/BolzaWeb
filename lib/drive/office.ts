import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { Calcul, ErreurCalcul, decale, lettre, numero, versAnglais, type Format } from "./formules";
import {
    HAUT,
    LARG,
    MAX_COLONNES,
    MAX_LIGNES,
    ident,
    type Diapo,
    type FeuilleClaire,
    type Objet,
    type Style,
} from "./modeles";

// Lecture et écriture des formats bureautiques, dans le navigateur
type Zip = Record<string, Uint8Array>;
const MAX_DEPLIE = 400e6;
export function deplie(u: Uint8Array): Zip {
    let total = 0;
    return unzipSync(u, {
        filter: (f) => {
            total += f.originalSize;
            if (total > MAX_DEPLIE) throw new Error("Ce fichier est trop volumineux pour être affiché ici.");
            return true;
        },
    });
}
const xml = (z: Zip, p: string) => (z[p] ? new DOMParser().parseFromString(strFromU8(z[p]), "application/xml") : null);
const tous = (e: Document | Element | null | undefined, n: string) => (e ? [...e.getElementsByTagNameNS("*", n)] : []);
const un = (e: Document | Element | null | undefined, n: string) => e?.getElementsByTagNameNS("*", n)[0] ?? null;
const fils = (e: Element | null | undefined, n: string) => [...(e?.children ?? [])].filter((x) => x.localName === n);
const rid = (e: Element | null, a = "id") =>
    e?.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships", a) ??
    e?.getAttribute("r:" + a) ??
    "";
function liens(z: Zip, p: string): Record<string, string> {
    const i = p.lastIndexOf("/"),
        base = p.slice(0, i + 1);
    const r: Record<string, string> = {};
    for (const e of tous(xml(z, `${base}_rels/${p.slice(i + 1)}.rels`), "Relationship")) {
        const t = e.getAttribute("Target") ?? "";
        if (e.getAttribute("TargetMode") === "External") continue;
        const l: string[] = [];
        for (const s of (t[0] === "/" ? t.slice(1) : base + t).split("/"))
            if (s === "..") l.pop();
            else if (s !== ".") l.push(s);
        r[e.getAttribute("Id") ?? ""] = l.join("/");
    }
    return r;
}
const esc = (s: string) =>
    s
        .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
const THEME = ["FFFFFF", "000000", "E7E6E6", "44546A", "4472C4", "ED7D31", "A5A5A5", "FFC000", "5B9BD5", "70AD47"];
function teinte(hex: string, t: number) {
    const c = [0, 2, 4]
        .map((i) => parseInt(hex.slice(i, i + 2), 16))
        .map((v) => Math.round(t < 0 ? v * (1 + t) : v + (255 - v) * t));
    return "#" + c.map((v) => Math.max(0, Math.min(255, v)).toString(16).padStart(2, "0")).join("");
}

/* ---------- Tableurs ---------- */
const CHAMP = 8; // largeur moyenne d'un caractère, en pixels
export function lisXlsx(u: Uint8Array): FeuilleClaire[] {
    const z = deplie(u);
    if (z["content.xml"]) return lisOds(z);
    const wb = xml(z, "xl/workbook.xml");
    if (!wb) throw new Error("Ce classeur n'est pas lisible.");
    const rel = liens(z, "xl/workbook.xml");
    const chaines = tous(xml(z, "xl/sharedStrings.xml"), "si").map((s) =>
        tous(s, "t")
            .filter((t) => t.parentElement?.localName !== "rPh")
            .map((t) => t.textContent)
            .join(""),
    );
    const th = un(xml(z, "xl/theme/theme1.xml"), "clrScheme");
    const theme = th
        ? [1, 0, 3, 2, 4, 5, 6, 7, 8, 9].map((i) => {
              const c = th.children[i]?.children[0];
              return c?.getAttribute("lastClr") ?? c?.getAttribute("val") ?? THEME[i];
          })
        : THEME;
    const couleur = (e: Element | null | undefined) => {
        const r = e?.getAttribute("rgb"),
            t = e?.getAttribute("theme");
        const h = r ? r.slice(-6) : t ? theme[Number(t)] : null;
        return h && /^[0-9a-f]{6}$/i.test(h) ? teinte(h, Number(e!.getAttribute("tint") ?? 0)) : undefined;
    };
    const st = xml(z, "xl/styles.xml"),
        fmts: Record<string, string> = {};
    for (const e of tous(st, "numFmt")) fmts[e.getAttribute("numFmtId")!] = e.getAttribute("formatCode") ?? "";
    const polices = fils(un(st, "fonts"), "font"),
        fonds = fils(un(st, "fills"), "fill"),
        bords = fils(un(st, "borders"), "border");
    const format = (id: number): Pick<Style, "n" | "d"> => {
        const c = (
            fmts[id] ??
            (
                {
                    1: "0",
                    2: "0.00",
                    3: "#,##0",
                    4: "#,##0.00",
                    9: "0%",
                    10: "0.00%",
                    14: "d/m/y",
                    15: "d",
                    16: "d",
                    17: "m/y",
                    22: "d/m/y h:mm",
                    49: "@",
                } as Record<number, string>
            )[id] ??
            ""
        ).replace(/"[^"]*"|\\.|\[(?!\$)[^\]]*\]/g, (x) => (x.includes("€") ? "€" : ""));
        if (!c || c === "General") return {};
        const d = /\.(0+)/.exec(c)?.[1].length ?? 0;
        if (c === "@") return { n: "texte" };
        if (c.includes("%")) return { n: "pourcent", d };
        if (c.includes("€")) return { n: "euro", d };
        if (/[dy]/i.test(c)) return { n: /h/i.test(c) ? "dateheure" : "date" };
        return c.includes(",") ? { n: "nombre", d } : /0/.test(c) ? { d } : {};
    };
    const styles = fils(un(st, "cellXfs"), "xf").map((x): Style => {
        const s: Style = { ...format(Number(x.getAttribute("numFmtId") ?? 0)) };
        const p = polices[Number(x.getAttribute("fontId"))],
            f = un(fonds[Number(x.getAttribute("fillId"))], "patternFill"),
            b = bords[Number(x.getAttribute("borderId"))],
            al = un(x, "alignment");
        if (fils(p, "b").length) s.g = 1;
        if (fils(p, "i").length) s.i = 1;
        if (fils(p, "u").length) s.s = 1;
        if (fils(p, "strike").length) s.b = 1;
        const c = couleur(fils(p, "color")[0]);
        if (c && c !== "#000000") s.c = c;
        if (f?.getAttribute("patternType") === "solid") s.f = couleur(un(f, "fgColor"));
        if (b && [...b.children].some((x) => x.getAttribute("style"))) s.r = 1;
        const h = al?.getAttribute("horizontal");
        if (h === "left" || h === "center" || h === "right") s.a = h;
        return JSON.parse(JSON.stringify(s));
    });
    return tous(wb, "sheet").flatMap((sh) => {
        const d = xml(z, rel[rid(sh)] ?? "");
        if (!un(d, "sheetData")) return [];
        const f: FeuilleClaire = {
            nom: sh.getAttribute("name") ?? "Feuille",
            cellules: {},
            styles: {},
            largeurs: {},
            lignes: 0,
            colonnes: 0,
        };
        const partage: Record<string, { f: string; l: number; c: number }> = {};
        for (const c of tous(d, "col")) {
            const a = Number(c.getAttribute("min")) - 1,
                b = Math.min(Number(c.getAttribute("max")), MAX_COLONNES);
            for (let i = a; i < b; i++)
                f.largeurs[i] = Math.round(Math.max(24, Math.min(600, Number(c.getAttribute("width") ?? 10) * CHAMP)));
        }
        let l = -1;
        for (const r of fils(un(d, "sheetData"), "row")) {
            l = r.hasAttribute("r") ? Number(r.getAttribute("r")) - 1 : l + 1;
            if (l >= MAX_LIGNES) break;
            let c = -1;
            for (const e of fils(r, "c")) {
                const m = /^([A-Z]+)/.exec(e.getAttribute("r") ?? "");
                c = m ? numero(m[1]) : c + 1;
                if (c >= MAX_COLONNES) continue;
                const s = styles[Number(e.getAttribute("s") ?? 0)] ?? {},
                    k = `${l},${c}`,
                    t = e.getAttribute("t"),
                    v = fils(e, "v")[0]?.textContent ?? "",
                    fe = fils(e, "f")[0];
                let x = v;
                if (t === "s") x = chaines[Number(v)] ?? "";
                else if (t === "inlineStr")
                    x = tous(e, "t")
                        .map((y) => y.textContent)
                        .join("");
                else if (t === "b") x = v === "1" ? "VRAI" : "FAUX";
                else if (!t || t === "n") x = v.replace(".", ",");
                if (
                    (t === "s" || t === "str" || t === "inlineStr") &&
                    x &&
                    /^\s*[=']|^\s*[-+€]?[\d.,]+|^(vrai|faux|true|false)$/i.test(x)
                )
                    x = "'" + x;
                if (fe) {
                    const si = fe.getAttribute("si"),
                        tx = fe.textContent ?? "";
                    if (fe.getAttribute("t") === "shared" && si) {
                        if (tx) partage[si] = { f: "=" + tx, l, c };
                        x = partage[si] ? decale(partage[si].f, l - partage[si].l, c - partage[si].c) : x;
                    } else if (tx) x = "=" + tx;
                }
                if (x !== "") f.cellules[k] = x;
                if (Object.keys(s).length) f.styles[k] = s;
                if (x !== "" || Object.keys(s).length) {
                    f.lignes = Math.max(f.lignes, l + 1);
                    f.colonnes = Math.max(f.colonnes, c + 1);
                }
            }
        }
        const p = un(d, "pane");
        if (p?.getAttribute("state") === "frozen") f.fige = Math.min(10, Number(p.getAttribute("ySplit") ?? 0));
        return [f];
    });
}
function lisOds(z: Zip): FeuilleClaire[] {
    return tous(xml(z, "content.xml"), "table").map((t) => {
        const f: FeuilleClaire = {
            nom: [...t.attributes].find((a) => a.localName === "name")?.value ?? "Feuille",
            cellules: {},
            styles: {},
            largeurs: {},
            lignes: 0,
            colonnes: 0,
        };
        const at = (e: Element, n: string) => [...e.attributes].find((a) => a.localName === n)?.value;
        let l = 0;
        for (const r of tous(t, "table-row")) {
            const rl = Number(at(r, "number-rows-repeated") ?? 1);
            let c = 0,
                plein = false;
            const vals: [number, string][] = [];
            for (const e of [...r.children].filter((x) => /table-cell$/.test(x.localName))) {
                const n = Number(at(e, "number-columns-repeated") ?? 1),
                    ty = at(e, "value-type"),
                    txt = tous(e, "p")
                        .map((p) => p.textContent)
                        .join("\n");
                const v =
                    ty === "float" || ty === "currency"
                        ? (at(e, "value") ?? "").replace(".", ",")
                        : ty === "percentage"
                          ? `${Number(at(e, "value")) * 100}%`.replace(".", ",")
                          : ty === "date"
                            ? (at(e, "date-value") ?? txt).slice(0, 16)
                            : txt;
                if (v) {
                    plein = true;
                    for (let i = 0; i < Math.min(n, MAX_COLONNES - c); i++) vals.push([c + i, v]);
                }
                c += n;
            }
            if (plein)
                for (let i = 0; i < Math.min(rl, MAX_LIGNES - l); i++)
                    for (const [k, v] of vals) {
                        f.cellules[`${l + i},${k}`] = v;
                        f.colonnes = Math.max(f.colonnes, k + 1);
                        f.lignes = Math.max(f.lignes, l + i + 1);
                    }
            l += rl;
            if (l >= MAX_LIGNES) break;
        }
        return f;
    });
}
export function lisCsv(t: string, tab = false): string[][] {
    t = t.replace(/^\ufeff/, "");
    const l1 = t.slice(0, t.search(/\r|\n|$/)),
        compte = (s: string) => l1.split(s).length;
    const sep = tab ? "\t" : [";", ",", "\t"].sort((a, b) => compte(b) - compte(a))[0];
    const r: string[][] = [[]];
    let v = "",
        q = false;
    for (let i = 0; i < t.length; i++) {
        const c = t[i];
        if (q) {
            if (c !== '"') v += c;
            else if (t[i + 1] === '"') {
                v += '"';
                i++;
            } else q = false;
        } else if (c === '"' && v === "") q = true;
        else if (c === sep) {
            r.at(-1)!.push(v);
            v = "";
        } else if (c === "\n" || c === "\r") {
            if (c === "\r" && t[i + 1] === "\n") i++;
            r.at(-1)!.push(v);
            v = "";
            r.push([]);
        } else v += c;
    }
    if (v !== "" || r.at(-1)!.length) r.at(-1)!.push(v);
    else r.pop();
    return r;
}
export function csvVersFeuille(t: string, nom: string, tab = false): FeuilleClaire {
    const l = lisCsv(t, tab),
        f: FeuilleClaire = {
            nom,
            cellules: {},
            styles: {},
            largeurs: {},
            lignes: l.length,
            colonnes: l.reduce((m, x) => Math.max(m, x.length), 0),
        };
    l.slice(0, MAX_LIGNES).forEach((r, i) => r.forEach((v, j) => v !== "" && (f.cellules[`${i},${j}`] = v)));
    return f;
}
export function calculDe(l: FeuilleClaire[]) {
    const p = new Map(l.map((f) => [f.nom.toLowerCase(), f]));
    return new Calcul({
        feuille: l[0]?.nom ?? "",
        lit: (f, li, c) => p.get(f.toLowerCase())?.cellules[`${li},${c}`] ?? "",
        taille: (f) => {
            const x = p.get(f.toLowerCase());
            return x ? { l: x.lignes, c: x.colonnes } : null;
        },
    });
}
export function ecrisXlsx(l: FeuilleClaire[], formatDe: (f: FeuilleClaire, k: string) => Format | undefined): Blob {
    const calc = calculDe(l),
        z: Zip = {},
        met = (p: string, s: string) =>
            (z[p] = strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' + s));
    const NS = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"',
        R = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
    const fonts = ['<font><sz val="11"/><name val="Arial"/></font>'],
        fills = ['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>'],
        fmts: string[] = [],
        xfs = ['<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'];
    const rang = (a: string[], s: string) => (a.includes(s) ? a.indexOf(s) : a.push(s) - 1);
    const argb = (c: string) => "FF" + c.slice(1).toUpperCase();
    const style = (s: Style, n?: Format) => {
        const fo = rang(
            fonts,
            `<font>${s.g ? "<b/>" : ""}${s.i ? "<i/>" : ""}${s.b ? "<strike/>" : ""}${s.s ? "<u/>" : ""}<sz val="11"/>${s.c ? `<color rgb="${argb(s.c)}"/>` : ""}<name val="Arial"/></font>`,
        );
        const fi = s.f
            ? rang(fills, `<fill><patternFill patternType="solid"><fgColor rgb="${argb(s.f)}"/></patternFill></fill>`)
            : 0;
        const z = (d: number) => "0" + (d ? "." + "0".repeat(d) : "");
        const c =
            n === "date"
                ? "dd/mm/yyyy"
                : n === "dateheure"
                  ? "dd/mm/yyyy hh:mm"
                  : n === "euro"
                    ? `#,##${z(s.d ?? 2)}\\ "€"`
                    : n === "pourcent"
                      ? z(s.d ?? 0) + "%"
                      : n === "nombre"
                        ? `#,##${z(s.d ?? 2)}`
                        : n === "texte"
                          ? "@"
                          : s.d !== undefined
                            ? z(s.d)
                            : "";
        const nf = c ? 164 + rang(fmts, c) : 0;
        return rang(
            xfs,
            `<xf numFmtId="${nf}" fontId="${fo}" fillId="${fi}" borderId="${s.r ? 1 : 0}" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"${s.a ? ` applyAlignment="1"><alignment horizontal="${s.a}"/></xf>` : "/>"}`,
        );
    };
    l.forEach((f, i) => {
        const lignes = new Map<number, [number, string][]>();
        for (const k of new Set([...Object.keys(f.cellules), ...Object.keys(f.styles)])) {
            const [a, b] = k.split(",").map(Number),
                brut = f.cellules[k] ?? "",
                s = style(f.styles[k] ?? {}, f.styles[k]?.n ?? formatDe(f, k));
            const v = brut ? (f.styles[k]?.n === "texte" && brut[0] !== "=" ? brut : calc.valeur(f.nom, a, b)) : null,
                ref = lettre(b) + (a + 1),
                fo = brut[0] === "=" && brut.length > 1 ? `<f>${esc(versAnglais(brut))}</f>` : "";
            let x: string;
            if (v === null) x = `<c r="${ref}" s="${s}"/>`;
            else if (v instanceof ErreurCalcul) x = `<c r="${ref}" s="${s}" t="e">${fo}<v>#VALUE!</v></c>`;
            else if (typeof v === "number") x = `<c r="${ref}" s="${s}">${fo}<v>${v}</v></c>`;
            else if (typeof v === "boolean") x = `<c r="${ref}" s="${s}" t="b">${fo}<v>${v ? 1 : 0}</v></c>`;
            else
                x = fo
                    ? `<c r="${ref}" s="${s}" t="str">${fo}<v>${esc(v)}</v></c>`
                    : `<c r="${ref}" s="${s}" t="inlineStr"><is><t xml:space="preserve">${esc(v)}</t></is></c>`;
            if (!lignes.has(a)) lignes.set(a, []);
            lignes.get(a)!.push([b, x]);
        }
        const cols = Object.entries(f.largeurs)
            .sort((a, b) => Number(a[0]) - Number(b[0]))
            .map(
                ([c, w]) =>
                    `<col min="${Number(c) + 1}" max="${Number(c) + 1}" width="${(w / CHAMP).toFixed(2)}" customWidth="1"/>`,
            )
            .join("");
        const vue = f.fige
            ? `<sheetViews><sheetView workbookViewId="0"><pane ySplit="${f.fige}" topLeftCell="A${f.fige + 1}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>`
            : "";
        met(
            `xl/worksheets/sheet${i + 1}.xml`,
            `<worksheet ${NS}>${vue}${cols ? `<cols>${cols}</cols>` : ""}<sheetData>${[...lignes]
                .sort((a, b) => a[0] - b[0])
                .map(
                    ([n, c]) =>
                        `<row r="${n + 1}">${c
                            .sort((a, b) => a[0] - b[0])
                            .map((x) => x[1])
                            .join("")}</row>`,
                )
                .join("")}</sheetData></worksheet>`,
        );
    });
    const vus = new Set<string>();
    const nomX = (s: string) => {
        let b = s.replace(/[\\/?*[\]:]/g, "_").slice(0, 31) || "Feuille";
        for (let i = 2; vus.has(b.toLowerCase()); i++) b = `${b.slice(0, 27)} ${i}`;
        vus.add(b.toLowerCase());
        return b;
    };
    met(
        "xl/workbook.xml",
        `<workbook ${NS} xmlns:r="${R}"><sheets>${l.map((f, i) => `<sheet name="${esc(nomX(f.nom))}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets><calcPr fullCalcOnLoad="1"/></workbook>`,
    );
    met(
        "xl/styles.xml",
        `<styleSheet ${NS}>${fmts.length ? `<numFmts count="${fmts.length}">${fmts.map((c, i) => `<numFmt numFmtId="${164 + i}" formatCode="${esc(c)}"/>`).join("")}</numFmts>` : ""}<fonts count="${fonts.length}">${fonts.join("")}</fonts><fills count="${fills.length}">${fills.join("")}</fills><borders count="2"><border/><border>${["left", "right", "top", "bottom"].map((b) => `<${b} style="thin"><color rgb="FF999999"/></${b}>`).join("")}</border></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="${xfs.length}">${xfs.join("")}</cellXfs></styleSheet>`,
    );
    const REL = 'xmlns="http://schemas.openxmlformats.org/package/2006/relationships"';
    met(
        "xl/_rels/workbook.xml.rels",
        `<Relationships ${REL}>${l.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${R}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rIdS" Type="${R}/styles" Target="styles.xml"/></Relationships>`,
    );
    met(
        "_rels/.rels",
        `<Relationships ${REL}><Relationship Id="rId1" Type="${R}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    );
    const CT = "application/vnd.openxmlformats-officedocument.spreadsheetml.";
    met(
        "[Content_Types].xml",
        `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${CT}sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${CT}styles+xml"/>${l.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${CT}worksheet+xml"/>`).join("")}</Types>`,
    );
    return new Blob([zipSync(z) as Uint8Array<ArrayBuffer>], { type: CT + "sheet" });
}

/* ---------- Présentations ---------- */
const MIME: Record<string, string> = {
    png: "image/png",
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    gif: "image/gif",
    webp: "image/webp",
    svg: "image/svg+xml",
    bmp: "image/bmp",
};
function enDonnees(u: Uint8Array, mime: string) {
    let s = "";
    for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768));
    return `data:${mime};base64,${btoa(s)}`;
}
export function lisPptx(u: Uint8Array): Diapo[] {
    const z = deplie(u),
        P = "ppt/presentation.xml",
        pr = xml(z, P),
        rel = liens(z, P);
    if (!pr) throw new Error("Cette présentation n'est pas lisible.");
    const t = un(pr, "sldSz"),
        k = LARG / Number(t?.getAttribute("cx") ?? 12192000),
        haut = Number(t?.getAttribute("cy") ?? 6858000) * k,
        ky = haut > HAUT ? HAUT / haut : 1,
        dx = (LARG - LARG * ky) / 2;
    const dernier = (p: string, n: string) => Object.values(liens(z, p)).find((x) => x.includes(n)) ?? "";
    const images = new Map<string, string>();
    return tous(pr, "sldId").flatMap((s) => {
        const chemin = rel[rid(s)],
            d = xml(z, chemin ?? "");
        if (!d) return [];
        const modele = dernier(chemin, "slideLayouts/"),
            maitre = dernier(modele, "slideMasters/"),
            themeD = xml(z, dernier(maitre, "theme/")),
            sch = un(themeD, "clrScheme");
        const dm = xml(z, modele),
            dM = xml(z, maitre),
            r = liens(z, chemin);
        const col = (e: Element | null | undefined): string | undefined => {
            const c = e && [...e.children].find((x) => /Clr$/.test(x.localName));
            if (!c) return;
            let h = c.getAttribute("lastClr") ?? c.getAttribute("val") ?? "";
            if (c.localName === "schemeClr") {
                const n = ({ bg1: "lt1", tx1: "dk1", bg2: "lt2", tx2: "dk2" } as Record<string, string>)[h] ?? h,
                    x = fils(sch, n)[0]?.children[0];
                h = x?.getAttribute("lastClr") ?? x?.getAttribute("val") ?? "000000";
            } else if (c.localName === "prstClr")
                h = ({ white: "ffffff", black: "000000", red: "ff0000" } as Record<string, string>)[h] ?? "808080";
            if (!/^[0-9a-f]{6}$/i.test(h)) return;
            const m = Number(un(c, "lumMod")?.getAttribute("val") ?? 1e5) / 1e5,
                o = Number(un(c, "lumOff")?.getAttribute("val") ?? 0) / 1e5;
            return teinte(teinte(h, m - 1).slice(1), o);
        };
        const uni = (e: Element | null | undefined) =>
            col(fils(e, "solidFill")[0]) ?? col(un(fils(e, "gradFill")[0], "gs"));
        const objets: Objet[] = [];
        let n = 1;
        type Rep = { x: number; y: number; kx: number; ky: number };
        const cadre = (x: Element | null | undefined, g: Rep) => {
            const o = fils(x, "off")[0],
                e = fils(x, "ext")[0];
            if (!o || !e) return null;
            const v = (a: Element, b: string) => Number(a.getAttribute(b) ?? 0);
            return {
                x: (g.x + v(o, "x") * g.kx) * k * ky + dx,
                y: (g.y + v(o, "y") * g.ky) * k * ky,
                w: v(e, "cx") * g.kx * k * ky,
                h: v(e, "cy") * g.ky * k * ky,
                r: Number(x!.getAttribute("rot") ?? 0) / 60000 || undefined,
            };
        };
        const place = (e: Element) => {
            const p = un(e, "ph");
            if (!p) return null;
            const ty = p.getAttribute("type") ?? "body",
                i = p.getAttribute("idx");
            const egal = (q: Element | null) =>
                !!q &&
                (i !== null && q.getAttribute("idx") === i
                    ? true
                    : (q.getAttribute("type") ?? "body").replace("ctrTitle", "title") ===
                      ty.replace("ctrTitle", "title"));
            const cherche = (doc: Document | null) => tous(doc, "sp").find((x) => egal(un(x, "ph")));
            return { ty, m: cherche(dm), M: cherche(dM) };
        };
        const va = (parent: Element | null, g: Rep, dessin: boolean) => {
            for (const e of parent?.children ?? []) {
                const sp = fils(e, "spPr")[0],
                    xf = fils(sp, "xfrm")[0];
                if (e.localName === "grpSp") {
                    const x = fils(fils(e, "grpSpPr")[0], "xfrm")[0],
                        o = fils(x, "off")[0],
                        ex = fils(x, "ext")[0],
                        co = fils(x, "chOff")[0],
                        ce = fils(x, "chExt")[0];
                    const v = (a: Element | undefined, b: string) => Number(a?.getAttribute(b) ?? 0);
                    const a = ex && ce && v(ce, "cx") ? (v(ex, "cx") / v(ce, "cx")) * g.kx : g.kx,
                        b = ex && ce && v(ce, "cy") ? (v(ex, "cy") / v(ce, "cy")) * g.ky : g.ky;
                    va(
                        e,
                        {
                            kx: a,
                            ky: b,
                            x: g.x + v(o, "x") * g.kx - v(co, "x") * a,
                            y: g.y + v(o, "y") * g.ky - v(co, "y") * b,
                        },
                        dessin,
                    );
                } else if (e.localName === "pic") {
                    const c = cadre(xf, g),
                        src = (dessin ? liens(z, dM && parent?.ownerDocument === dM ? maitre : modele) : r)[
                            rid(un(e, "blip"), "embed")
                        ];
                    const mime = MIME[src?.split(".").pop()?.toLowerCase() ?? ""];
                    if (!c || !mime || !z[src]) continue;
                    if (!images.has(src)) images.set(src, enDonnees(z[src], mime));
                    objets.push({ id: ident(), type: "image", ...c, z: n++, src: images.get(src) });
                } else if (e.localName === "sp" || e.localName === "cxnSp") {
                    const p = place(e);
                    if (dessin && p) continue;
                    if (p && ["dt", "ftr", "sldNum"].includes(p.ty)) continue;
                    const c = cadre(xf, g) ?? (p && (cadre(un(p.m, "xfrm"), g) ?? cadre(un(p.M, "xfrm"), g)));
                    if (!c) continue;
                    const geo = un(sp, "prstGeom")?.getAttribute("prst") ?? "rect",
                        fond = uni(sp),
                        ln = fils(sp, "ln")[0],
                        trait = uni(ln),
                        corps = fils(e, "txBody")[0];
                    const pars = fils(corps, "p").map((q) =>
                        [...q.children]
                            .map((x) =>
                                x.localName === "br"
                                    ? "\n"
                                    : x.localName === "r" || x.localName === "fld"
                                      ? (fils(x, "t")[0]?.textContent ?? "")
                                      : "",
                            )
                            .join(""),
                    );
                    const texte = pars.join("\n").trimEnd();
                    if (fond || trait || e.localName === "cxnSp") {
                        const ligne = e.localName === "cxnSp" || geo === "line";
                        objets.push({
                            id: ident(),
                            type: "forme",
                            ...c,
                            z: n++,
                            forme: ligne
                                ? fils(ln, "tailEnd")[0]?.getAttribute("type")
                                    ? "fleche"
                                    : "ligne"
                                : geo === "ellipse"
                                  ? "ellipse"
                                  : geo === "roundRect"
                                    ? "rond"
                                    : geo === "triangle"
                                      ? "triangle"
                                      : "rect",
                            fond: ligne ? undefined : (fond ?? "transparent"),
                            trait: trait ?? (ligne ? "#444746" : undefined),
                            epais: Math.max(1, (Number(ln?.getAttribute("w") ?? 12700) / 12700) * 1.3),
                        });
                    }
                    if (!texte) continue;
                    const titre = p && /title/i.test(p.ty),
                        rp = tous(corps, "rPr"),
                        bp = fils(corps, "bodyPr")[0],
                        pp = un(corps, "pPr");
                    const defaut = (q: Element | undefined) => un(un(q, "lstStyle"), "defRPr");
                    const herite = [
                        defaut(p?.m),
                        defaut(p?.M),
                        p ? un(un(dM, titre ? "titleStyle" : "bodyStyle"), "defRPr") : null,
                    ];
                    const at = (n: string) =>
                        [...rp, un(un(corps, "lstStyle"), "defRPr"), ...herite]
                            .map((x) => x?.getAttribute(n))
                            .find((x) => x != null);
                    const al =
                        pp?.getAttribute("algn") ??
                        un(un(p?.m, "lstStyle"), "lvl1pPr")?.getAttribute("algn") ??
                        (titre ? un(un(dM, "titleStyle"), "lvl1pPr")?.getAttribute("algn") : null);
                    const an = [bp, un(p?.m, "bodyPr"), un(p?.M, "bodyPr")]
                        .map((x) => x?.getAttribute("anchor"))
                        .find(Boolean);
                    objets.push({
                        id: ident(),
                        type: "texte",
                        ...c,
                        z: n++,
                        texte,
                        taille: Math.round(
                            (Number(at("sz") ?? 1800) / 100) *
                                12700 *
                                k *
                                ky *
                                (Number(un(bp, "normAutofit")?.getAttribute("fontScale") ?? 1e5) / 1e5),
                        ),
                        couleur: rp.map(uni).find(Boolean) ?? herite.map(uni).find(Boolean) ?? "#202124",
                        gras: at("b") === "1",
                        ital: at("i") === "1",
                        align: al === "ctr" ? "center" : al === "r" ? "right" : "left",
                        vert: an === "ctr" ? "middle" : an === "b" ? "bottom" : "top",
                        puces: !!p && !titre && p.ty !== "subTitle" && !un(corps, "buNone") && pars.length > 1,
                    });
                } else if (e.localName === "graphicFrame") {
                    const c = cadre(fils(e, "xfrm")[0], g),
                        lignes = tous(e, "tr");
                    if (!c || !lignes.length) continue;
                    const nc = Math.max(...lignes.map((l) => fils(l, "tc").length)),
                        h = c.h / lignes.length;
                    lignes.forEach((l, i) =>
                        fils(l, "tc").forEach((q, j) => {
                            const b = { x: c.x + (j * c.w) / nc, y: c.y + i * h, w: c.w / nc, h };
                            objets.push({
                                id: ident(),
                                type: "forme",
                                ...b,
                                z: n++,
                                forme: "rect",
                                fond: uni(fils(q, "tcPr")[0]) ?? "transparent",
                                trait: "#bdc1c6",
                                epais: 1,
                            });
                            const tx = tous(q, "p")
                                .map((x) =>
                                    tous(x, "t")
                                        .map((y) => y.textContent)
                                        .join(""),
                                )
                                .join("\n");
                            if (tx)
                                objets.push({
                                    id: ident(),
                                    type: "texte",
                                    ...b,
                                    z: n++,
                                    texte: tx,
                                    taille: Math.round(
                                        (Number(un(q, "rPr")?.getAttribute("sz") ?? 1400) / 100) * 12700 * k * ky,
                                    ),
                                    couleur: uni(un(q, "rPr")) ?? "#202124",
                                    gras: i === 0,
                                    align: "left",
                                    vert: "middle",
                                });
                        }),
                    );
                }
            }
        };
        const racine: Rep = { x: 0, y: 0, kx: 1, ky: 1 };
        const cache = (x: Document | null) => x?.documentElement.getAttribute("showMasterSp") === "0";
        if (!cache(d)) {
            if (!cache(dm)) va(un(dM, "spTree"), racine, true);
            va(un(dm, "spTree"), racine, true);
        }
        va(un(d, "spTree"), racine, false);
        const fond = [d, dm, dM].map((x) => uni(un(x, "bgPr")) ?? col(un(x, "bgRef"))).find(Boolean) ?? "#ffffff";
        const no = xml(z, dernier(chemin, "notesSlides/")),
            bl = tous(no, "sp").find((x) => un(x, "ph")?.getAttribute("type") === "body");
        return [
            {
                id: ident(),
                fond,
                notes: tous(bl, "p")
                    .map((p) =>
                        tous(p, "t")
                            .map((x) => x.textContent)
                            .join(""),
                    )
                    .join("\n"),
                objets,
            },
        ];
    });
}

/* ---------- OpenDocument (texte, présentation) et RTF : contenu mis en forme simplement ---------- */
export function odtVersHtml(u: Uint8Array): string {
    const z = deplie(u),
        d = xml(z, "content.xml");
    if (!d) throw new Error("Pas d'aperçu pour ce document.");
    const at = (e: Element, n: string) => [...e.attributes].find((a) => a.localName === n)?.value ?? "";
    const st: Record<string, string> = {};
    for (const s of tous(d, "style")) {
        const p = un(s, "text-properties");
        st[at(s, "name")] =
            (at(p ?? s, "font-weight") === "bold" ? "font-weight:bold;" : "") +
            (at(p ?? s, "font-style") === "italic" ? "font-style:italic;" : "");
    }
    const va = (e: Node): string => {
        if (e.nodeType === 3) return esc(e.textContent ?? "");
        if (!(e instanceof Element)) return "";
        const c = () => [...e.childNodes].map(va).join("");
        switch (e.localName) {
            case "h":
                return `<h${Math.min(6, Number(at(e, "outline-level")) || 1)}>${c()}</h${Math.min(6, Number(at(e, "outline-level")) || 1)}>`;
            case "p":
                return `<p style="${st[at(e, "style-name")] ?? ""}">${c() || "&nbsp;"}</p>`;
            case "span":
                return `<span style="${st[at(e, "style-name")] ?? ""}">${c()}</span>`;
            case "list":
                return `<ul>${c()}</ul>`;
            case "list-item":
                return `<li>${c()}</li>`;
            case "table":
                return `<table>${c()}</table>`;
            case "table-row":
                return `<tr>${c()}</tr>`;
            case "table-cell":
                return `<td>${c()}</td>`;
            case "page":
                return `<section>${c()}</section><hr>`;
            case "line-break":
                return "<br>";
            case "tab":
                return "&emsp;";
            case "s":
                return "&nbsp;".repeat(Number(at(e, "c")) || 1);
            case "image": {
                const h = at(e, "href"),
                    m = MIME[h.split(".").pop()?.toLowerCase() ?? ""];
                return z[h] && m ? `<img src="${enDonnees(z[h], m)}">` : "";
            }
            case "notes":
            case "tracked-changes":
            case "annotation":
            case "sequence-decls":
            case "forms":
                return "";
            default:
                return c();
        }
    };
    return va(un(d, "body") ?? d.documentElement);
}
export function rtfVersTexte(s: string): string {
    const cp = new TextDecoder("windows-1252"),
        pile: boolean[] = [];
    let r = "",
        muet = false,
        saute = 0;
    for (let i = 0; i < s.length; i++) {
        const c = s[i];
        if (c === "{") {
            pile.push(muet);
            if (
                /^\{\\(\*|fonttbl|colortbl|stylesheet|info|pict|header|footer|themedata|listtable)/.test(
                    s.slice(i, i + 16),
                )
            )
                muet = true;
        } else if (c === "}") muet = pile.pop() ?? false;
        else if (c === "\\") {
            const x = /^\\'([0-9a-f]{2})/i.exec(s.slice(i, i + 4));
            if (x) {
                if (saute) saute--;
                else if (!muet) r += cp.decode(new Uint8Array([parseInt(x[1], 16)]));
                i += 3;
                continue;
            }
            const m = /^\\([a-z]+)(-?\d+)? ?/i.exec(s.slice(i, i + 40));
            if (!m) {
                if (!muet && /[\\{}~]/.test(s[i + 1] ?? "")) r += s[i + 1] === "~" ? " " : s[i + 1];
                i++;
                continue;
            }
            i += m[0].length - 1;
            if (muet) continue;
            if (m[1] === "par" || m[1] === "line" || m[1] === "row") r += "\n";
            else if (m[1] === "tab" || m[1] === "cell") r += "\t";
            else if (m[1] === "u") {
                r += String.fromCharCode((Number(m[2]) + 65536) % 65536);
                saute = 1;
            }
        } else if (c !== "\r" && c !== "\n") {
            if (saute) saute--;
            else if (!muet) r += c;
        }
    }
    return r.trim();
}
// Dernier recours (vieux .doc, .ppt, fichiers inconnus) : les morceaux de texte lisibles
export function chainesLisibles(u: Uint8Array): string {
    const l: string[] = [];
    const l16 =
        new TextDecoder("utf-16le")
            .decode(u.subarray(0, u.length & ~1))
            .match(/[\t\r\n\x20-\x7e\u00a0-\u017f\u2010-\u2026\u20ac]{8,}/g) ?? [];
    const l8 =
        new TextDecoder("windows-1252").decode(u).match(/[\t\r\n\x20-\x7e\u00c0-\u00ff\u2019\u2026]{12,}/g) ?? [];
    const taille = (x: string[]) => x.reduce((n, s) => n + s.length, 0);
    for (const s of taille(l16) > taille(l8) / 2 ? l16 : l8) if (/\p{L}{3}/u.test(s)) l.push(s.trim());
    return l.join("\n").replace(/\r/g, "\n").slice(0, 400000);
}
