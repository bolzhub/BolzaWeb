import { createReadStream, createWriteStream } from "node:fs";
import fs from "node:fs/promises";
import path from "node:path";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { ReadableStream as FluxWeb } from "node:stream/web";
import type { NextRequest } from "next/server";
import { absolu, type Acces } from "./acces";
import { DriveErreur, INTERNE, disque, exclusif, joint, nettoieNom } from "./base";
import { nomLibre } from "./fichiers";
import { genreDe, mimeDe } from "./genres";

const ascii = (n: string) => n.replace(/[^\x20-\x7E]/g, "_").replace(/["\\]/g, "_");
const utf8 = (n: string) =>
    encodeURIComponent(n).replace(/['()*]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase());
export const disposition = (nom: string, joint: boolean) =>
    `${joint ? "attachment" : "inline"}; filename="${ascii(nom)}"; filename*=UTF-8''${utf8(nom)}`;

export async function sertFichier(
    req: NextRequest,
    plein: string,
    nom: string,
    telecharge: boolean,
    mime?: string,
): Promise<Response> {
    const st = await fs.stat(plein).catch(() => null);
    if (!st?.isFile()) throw new DriveErreur("Fichier introuvable.", 404);
    const g = genreDe(nom),
        taille = st.size;
    // Rien de ce qui est déposé ne peut s'exécuter avec les droits du site : seuls les médias s'affichent, le reste part en texte brut
    const direct = !!mime || ["image", "video", "audio", "pdf", "police"].includes(g);
    const etag = `"${st.mtimeMs.toString(36)}-${taille.toString(36)}"`;
    const h = new Headers({
        "Content-Type": mime ?? (telecharge || direct ? mimeDe(nom) : "application/octet-stream"),
        "Content-Disposition": disposition(nom, telecharge || !direct),
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-cache",
        "Accept-Ranges": "bytes",
        ETag: etag,
        "Last-Modified": st.mtime.toUTCString(),
        "Cross-Origin-Resource-Policy": "same-origin",
    });
    if (g !== "pdf")
        h.set(
            "Content-Security-Policy",
            "sandbox; default-src 'none'; style-src 'unsafe-inline'; img-src data:; media-src 'self'",
        );
    if (req.headers.get("if-none-match") === etag) return new Response(null, { status: 304, headers: h });
    let debut = 0,
        fin = taille - 1,
        statut = 200;
    const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.get("range") ?? "");
    if (m && (m[1] || m[2]) && taille) {
        debut = m[1] ? Number(m[1]) : Math.max(0, taille - Number(m[2]));
        if (m[1] && m[2]) fin = Math.min(fin, Number(m[2]));
        if (debut > fin) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${taille}` } });
        statut = 206;
        h.set("Content-Range", `bytes ${debut}-${fin}/${taille}`);
    }
    h.set("Content-Length", String(taille ? fin - debut + 1 : 0));
    if (!taille || req.method === "HEAD") return new Response(null, { status: statut, headers: h });
    const flux = createReadStream(plein, { start: debut, end: fin });
    req.signal.addEventListener("abort", () => flux.destroy());
    return new Response(Readable.toWeb(flux) as ReadableStream, { status: statut, headers: h });
}

const MORCEAU = 32 * 1024 * 1024;
const MAX = 50 * 1024 ** 3;
export async function envoi(req: NextRequest, a: Acces): Promise<Response> {
    const q = req.nextUrl.searchParams,
        id = q.get("id") ?? "",
        pos = Number(q.get("pos")),
        total = Number(q.get("total"));
    if (a.seul) throw new DriveErreur("Ce partage ne contient qu'un fichier.", 403);
    const nom = nettoieNom(q.get("nom") ?? ""),
        sous = (q.get("sous") ?? "").split("/").filter(Boolean).map(nettoieNom);
    if (!/^[\w-]{16,64}$/.test(id)) throw new DriveErreur("Identifiant d'envoi invalide.");
    if (![pos, total].every((x) => Number.isSafeInteger(x) && x >= 0) || pos > total || (pos === total && total > 0))
        throw new DriveErreur("Paramètres invalides.");
    if (total > MAX) throw new DriveErreur("Fichier trop volumineux (50 Go au plus).", 413);
    const base = absolu(a, q.get("d") ?? ""),
        dir = await disque(base);
    if (!(await fs.stat(dir).catch(() => null))?.isDirectory()) throw new DriveErreur("Dossier introuvable.", 404);
    const envois = path.join(INTERNE, "envois"),
        tmp = path.join(envois, id);
    if (pos === 0) {
        await fs.mkdir(envois, { recursive: true });
        const v = await fs.statfs(envois);
        // une partie du disque reste toujours libre (2 %, au plus 10 Go)
        if ((v.bavail - Math.min(v.blocks * 0.02, (10 * 1024 ** 3) / v.bsize)) * v.bsize < total)
            throw new DriveErreur("Plus assez de place sur le disque.", 507);
        for (const n of await fs.readdir(envois)) {
            const st = await fs.stat(path.join(envois, n)).catch(() => null);
            if (st && st.mtimeMs < Date.now() - 864e5) await fs.rm(path.join(envois, n), { force: true });
        }
    } else {
        const deja = (await fs.stat(tmp).catch(() => null))?.size ?? 0;
        if (deja !== pos) return Response.json({ erreur: "Reprise nécessaire.", recu: deja }, { status: 409 });
    }
    let recu = 0;
    const borne = new Transform({
        transform(m: Buffer, _e, cb) {
            recu += m.length;
            cb(recu > Math.min(MORCEAU, total - pos) ? new Error("trop") : null, m);
        },
    });
    try {
        if (req.body)
            await pipeline(
                Readable.fromWeb(req.body as unknown as FluxWeb),
                borne,
                createWriteStream(tmp, { flags: pos ? "a" : "w" }),
            );
        else await fs.writeFile(tmp, "");
    } catch {
        const s = (await fs.stat(tmp).catch(() => null))?.size ?? 0;
        if (s > total) await fs.rm(tmp, { force: true });
        throw new DriveErreur("Envoi interrompu.", 400);
    }
    const taille = (await fs.stat(tmp)).size;
    if (taille < total) return Response.json({ recu: taille });
    return exclusif(async () => {
        const cible = await disque(joint(base, ...sous));
        await fs.mkdir(cible, { recursive: true }).catch(() => {
            throw new DriveErreur("Un fichier porte déjà le nom de ce dossier.", 409);
        });
        const n = await nomLibre(cible, nom);
        await fs.rename(tmp, path.join(cible, n));
        return Response.json({ fini: true, nom: n });
    });
}
