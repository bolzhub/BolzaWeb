import type { JSONContent } from "@tiptap/core";
import {
    AlignmentType,
    BorderStyle,
    Document,
    ExternalHyperlink,
    HeadingLevel,
    ImageRun,
    LevelFormat,
    Packer,
    Paragraph,
    ShadingType,
    Table,
    TableCell,
    TableRow,
    TextRun,
    WidthType,
    type IRunOptions,
    type ParagraphChild,
} from "docx";

const AL = {
    left: AlignmentType.LEFT,
    center: AlignmentType.CENTER,
    right: AlignmentType.RIGHT,
    justify: AlignmentType.JUSTIFIED,
} as const;
const TI = [
    HeadingLevel.HEADING_1,
    HeadingLevel.HEADING_2,
    HeadingLevel.HEADING_3,
    HeadingLevel.HEADING_4,
    HeadingLevel.HEADING_5,
    HeadingLevel.HEADING_6,
];
const hexa = (c?: string) => {
    if (!c) return;
    const m = /^#([0-9a-f]{6})$/i.exec(c) ?? /^#([0-9a-f]{3})$/i.exec(c);
    if (m) return m[1].length === 3 ? [...m[1]].map((x) => x + x).join("") : m[1];
    const r = /^rgb\((\d+), ?(\d+), ?(\d+)\)/.exec(c);
    return r
        ? r
              .slice(1, 4)
              .map((x) => Number(x).toString(16).padStart(2, "0"))
              .join("")
        : undefined;
};
// docx n'accepte pas le webp : les images sont réécrites en png
async function png(src: string, voulue?: number) {
    const i = new Image();
    i.src = src;
    await i.decode();
    const c = document.createElement("canvas");
    c.width = i.naturalWidth;
    c.height = i.naturalHeight;
    c.getContext("2d")!.drawImage(i, 0, 0);
    const b = await new Promise<Blob>((ok, non) => c.toBlob((x) => (x ? ok(x) : non(new Error("image"))), "image/png"));
    const l = Math.min(600, voulue ?? i.naturalWidth);
    return new ImageRun({
        type: "png",
        data: await b.arrayBuffer(),
        transformation: { width: l, height: Math.round((l * i.naturalHeight) / i.naturalWidth) },
    });
}
export async function versDocx(j: JSONContent, titre: string): Promise<Blob> {
    let listes = 0;
    type P = { liste?: { ref: string; n: number }; citation?: boolean; code?: boolean; avant?: string };
    async function ligne(l: JSONContent[] = [], p: P = {}): Promise<ParagraphChild[]> {
        const r: ParagraphChild[] = p.avant ? [new TextRun(p.avant)] : [];
        for (const n of l) {
            if (n.type === "hardBreak") r.push(new TextRun({ break: 1 }));
            else if (n.type === "image")
                r.push(await png(n.attrs?.src, n.attrs?.width).catch(() => new TextRun("[image]")));
            else if (n.type === "text") {
                const m = (t: string) => n.marks?.find((x) => x.type === t),
                    st = m("textStyle")?.attrs,
                    sur = m("highlight"),
                    lien = m("link")?.attrs?.href as string | undefined;
                const o: IRunOptions = {
                    text: n.text,
                    bold: !!m("bold"),
                    italics: !!m("italic") || p.citation,
                    strike: !!m("strike"),
                    underline: m("underline") || lien ? {} : undefined,
                    color: lien ? "0b57d0" : hexa(st?.color),
                    size: st?.fontSize ? Math.round(parseFloat(st.fontSize) * 1.5) : undefined,
                    font: m("code") || p.code ? "Courier New" : st?.fontFamily?.split(",")[0].replace(/["']/g, ""),
                    shading: sur ? { type: ShadingType.CLEAR, fill: hexa(sur.attrs?.color) ?? "fff475" } : undefined,
                };
                r.push(lien ? new ExternalHyperlink({ link: lien, children: [new TextRun(o)] }) : new TextRun(o));
            }
        }
        return r;
    }
    async function blocs(l: JSONContent[] = [], p: P = {}): Promise<(Paragraph | Table)[]> {
        const r: (Paragraph | Table)[] = [];
        for (const n of l) {
            const alignment = AL[n.attrs?.textAlign as keyof typeof AL];
            const commun = {
                alignment,
                numbering: p.liste && { reference: p.liste.ref, level: Math.min(8, p.liste.n), instance: listes },
                indent: p.citation ? { left: 480 } : undefined,
            };
            if (n.type === "paragraph")
                r.push(new Paragraph({ children: await ligne(n.content, p), spacing: { after: 120 }, ...commun }));
            else if (n.type === "heading")
                r.push(
                    new Paragraph({
                        children: await ligne(n.content, p),
                        heading: TI[(n.attrs?.level ?? 1) - 1],
                        ...commun,
                    }),
                );
            else if (n.type === "image") r.push(new Paragraph({ children: await ligne([n]), ...commun }));
            else if (n.type === "codeBlock")
                for (const t of (n.content?.[0]?.text ?? "").split("\n"))
                    r.push(
                        new Paragraph({
                            children: await ligne([{ type: "text", text: t }], { code: true }),
                            shading: { type: ShadingType.CLEAR, fill: "f1f3f4" },
                        }),
                    );
            else if (n.type === "blockquote") r.push(...(await blocs(n.content, { ...p, citation: true })));
            else if (n.type === "horizontalRule")
                r.push(
                    new Paragraph({
                        border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: "bdc1c6", space: 1 } },
                    }),
                );
            else if (n.type === "bulletList" || n.type === "orderedList" || n.type === "taskList") {
                const niveau = p.liste ? p.liste.n + 1 : 0;
                if (!niveau) listes++;
                for (const it of n.content ?? []) {
                    const [tete, ...suite] = it.content ?? [];
                    if (n.type === "taskList")
                        r.push(...(await blocs(tete ? [tete] : [], { avant: it.attrs?.checked ? "☑ " : "☐ " })));
                    else
                        r.push(
                            ...(await blocs(tete ? [tete] : [], {
                                ...p,
                                liste: { ref: n.type === "orderedList" ? "nombres" : "puces", n: niveau },
                            })),
                        );
                    r.push(
                        ...(await blocs(suite, {
                            ...p,
                            liste: undefined,
                            ...(suite.some((s) => /List$/.test(s.type ?? ""))
                                ? { liste: { ref: "puces", n: niveau } }
                                : {}),
                        })),
                    );
                }
            } else if (n.type === "table") {
                const rows: TableRow[] = [];
                for (const t of n.content ?? []) {
                    const children: TableCell[] = [];
                    for (const c of t.content ?? [])
                        children.push(
                            new TableCell({
                                children: await blocs(c.content),
                                columnSpan: c.attrs?.colspan,
                                rowSpan: c.attrs?.rowspan,
                                shading:
                                    c.type === "tableHeader" ? { type: ShadingType.CLEAR, fill: "f1f3f4" } : undefined,
                            }),
                        );
                    rows.push(new TableRow({ children }));
                }
                if (rows.length)
                    r.push(new Table({ rows, width: { size: 100, type: WidthType.PERCENTAGE } }), new Paragraph({}));
            }
        }
        return r;
    }
    const niveaux = (f: (n: number) => { format: (typeof LevelFormat)[keyof typeof LevelFormat]; text: string }) =>
        Array.from({ length: 9 }, (_, n) => ({
            level: n,
            ...f(n),
            alignment: AlignmentType.LEFT,
            style: { paragraph: { indent: { left: 480 * (n + 1), hanging: 280 } } },
        }));
    const children = await blocs(j.content);
    return Packer.toBlob(
        new Document({
            title: titre,
            styles: { default: { document: { run: { font: "Arial", size: 22 } } } },
            numbering: {
                config: [
                    {
                        reference: "puces",
                        levels: niveaux((n) => ({ format: LevelFormat.BULLET, text: "•◦▪"[n % 3] })),
                    },
                    {
                        reference: "nombres",
                        levels: niveaux((n) => ({ format: LevelFormat.DECIMAL, text: `%${n + 1}.` })),
                    },
                ],
            },
            sections: [{ children }],
        }),
    );
}
