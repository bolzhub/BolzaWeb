import Pptx from "pptxgenjs";
import { HAUT, LARG, type Diapo } from "@/lib/drive/modeles";
import { enregistreBlob } from "./client";

const hexa = (c?: string) => (c && /^#[0-9a-f]{6}$/i.test(c) ? c.slice(1) : undefined);
async function png(src: string) {
    if (!src.startsWith("data:image/webp")) return src;
    const i = new Image();
    i.src = src;
    await i.decode();
    const c = document.createElement("canvas");
    c.width = i.naturalWidth;
    c.height = i.naturalHeight;
    c.getContext("2d")!.drawImage(i, 0, 0);
    return c.toDataURL("image/png");
}
export async function versPptx(l: Diapo[], nom: string) {
    const p = new Pptx(),
        k = 10 / LARG;
    p.defineLayout({ name: "BOLZA", width: 10, height: HAUT * k });
    p.layout = "BOLZA";
    p.title = nom;
    const F = {
        rect: "rect",
        rond: "roundRect",
        ellipse: "ellipse",
        triangle: "triangle",
        ligne: "line",
        fleche: "line",
    } as const;
    for (const d of l) {
        const s = p.addSlide();
        s.background = { color: hexa(d.fond) ?? "FFFFFF" };
        if (d.notes) s.addNotes(d.notes);
        for (const o of d.objets) {
            const c = { x: o.x * k, y: o.y * k, w: o.w * k, h: o.h * k, rotate: o.r ?? 0 };
            if (o.type === "image" && o.src) s.addImage({ data: await png(o.src), ...c });
            else if (o.type === "forme")
                s.addShape(F[o.forme ?? "rect"] as Parameters<typeof s.addShape>[0], {
                    ...c,
                    fill: hexa(o.fond) ? { color: hexa(o.fond) } : undefined,
                    line:
                        o.trait || o.forme === "ligne" || o.forme === "fleche"
                            ? {
                                  color: hexa(o.trait) ?? "444746",
                                  width: (o.epais ?? 3) * 0.75,
                                  endArrowType: o.forme === "fleche" ? "triangle" : undefined,
                              }
                            : undefined,
                });
            else if (o.type === "texte" && o.texte)
                s.addText(
                    o.texte
                        .split("\n")
                        .map((t) => ({
                            text: t.trimStart(),
                            options: {
                                breakLine: true,
                                bullet: o.puces && t.trim() ? true : undefined,
                                indentLevel: /^\t*/.exec(t)![0].length,
                            },
                        })),
                    {
                        ...c,
                        fontSize: Math.round((o.taille ?? 28) * k * 72),
                        color: hexa(o.couleur) ?? "202124",
                        bold: o.gras,
                        italic: o.ital,
                        align: o.align ?? "left",
                        valign: o.vert ?? "top",
                        fontFace: o.police?.split(",")[0] ?? "Arial",
                        fill: hexa(o.fond) ? { color: hexa(o.fond) } : undefined,
                        margin: 4,
                    },
                );
        }
    }
    enregistreBlob((await p.write({ outputType: "blob" })) as Blob, nom + ".pptx");
}
