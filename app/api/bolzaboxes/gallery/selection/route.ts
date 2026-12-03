import { NextRequest, NextResponse } from "next/server";
import { isGalleryEditor } from "@/lib/BolzaBoxes/galleryAuth";
import { allCandidateKeys, updateSelection } from "@/lib/BolzaBoxes/galleryServer";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Coche / décoche des images de la Galerie. Corps : { changes: [{ key, selected }] }
export async function POST(req: NextRequest) {
    if (!(await isGalleryEditor())) return NextResponse.json({ error: "Non connecté." }, { status: 401 });

    const body = await req.json().catch(() => null);
    const raw: unknown[] = Array.isArray(body?.changes) ? body.changes : [];
    const changes = raw
        .filter(
            (c): c is { key: string; selected: boolean } =>
                typeof c === "object" &&
                c !== null &&
                typeof (c as { key?: unknown }).key === "string" &&
                typeof (c as { selected?: unknown }).selected === "boolean",
        )
        .slice(0, 5000);
    if (changes.length === 0) return NextResponse.json({ error: "Rien à changer." }, { status: 400 });

    // Seules les images réellement présentes dans un album peuvent être cochées ; décocher reste toujours possible
    const known = await allCandidateKeys();
    const accepted = changes.filter((c) => !c.selected || known.has(c.key));

    const total = await updateSelection(accepted);
    return NextResponse.json({ ok: true, total, ignored: changes.length - accepted.length });
}
