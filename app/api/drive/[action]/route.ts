import { Readable } from "node:stream";
import fs from "node:fs/promises";
import { NextRequest, NextResponse } from "next/server";
import {
    COOKIE,
    DUREE,
    absolu,
    acces,
    accesParJeton,
    bonMotDePasse,
    changePartages,
    creePartage,
    exigeAdmin,
    exigeEcriture,
    lisPartages,
    nouvelleSession,
    relatif,
    type Acces,
} from "@/lib/drive/acces";
import { apercu, fluxMedia } from "@/lib/drive/apercus";
import { DriveErreur, dansDossier, disque, feuille } from "@/lib/drive/base";
import { contenuInitial, ecrisSiOuvert, epoqueDe, fermeJeton, recoit, rejoint } from "@/lib/drive/collab";
import {
    copie,
    corbeille,
    creeDossier,
    creeFichier,
    deplace,
    efface,
    liste,
    metTags,
    ordonneTags,
    recherche,
    renomme,
    renommeTag,
    restaure,
    supprime,
} from "@/lib/drive/fichiers";
import { EXT_COLLAB, estCollab, genreDe, type TypeCollab } from "@/lib/drive/genres";
import { disposition, envoi, sertFichier } from "@/lib/drive/http";
import { zip } from "@/lib/drive/zip";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ action: string }> };
const erreur = (e: unknown) => {
    if (e instanceof DriveErreur) return NextResponse.json({ erreur: e.message }, { status: e.status });
    console.error("[drive]", e);
    return NextResponse.json({ erreur: "Erreur du serveur." }, { status: 500 });
};
const textes = (v: unknown, max = 2000): string[] => {
    if (!Array.isArray(v) || v.length > max || !v.every((x) => typeof x === "string"))
        throw new DriveErreur("Demande invalide.");
    return v as string[];
};
const nonVide = (rel: string) => {
    if (!rel) throw new DriveErreur("Demande invalide.");
    return rel;
};

export async function GET(req: NextRequest, { params }: Ctx) {
    try {
        const { action } = await params,
            q = req.nextUrl.searchParams,
            a = await acces(q.get("p"));
        const f = () => absolu(a, nonVide(q.get("f") ?? ""));
        switch (action) {
            case "liste":
                return NextResponse.json(await liste(a, absolu(a, a.seul ? a.seul : (q.get("d") ?? ""))));
            case "recherche":
                return NextResponse.json(
                    await recherche(
                        a,
                        (q.get("q") ?? "").slice(0, 200),
                        q.getAll("tag"),
                        a.role === "admin" ? (q.get("mode") ?? "") : "",
                    ),
                );
            case "fichier": {
                const c = f();
                await ecrisSiOuvert(c);
                return await sertFichier(req, await disque(c), feuille(c), q.get("telecharger") === "1");
            }
            case "apercu": {
                const c = f(),
                    t = Math.min(2400, Math.max(64, Number(q.get("t")) || 400));
                const r = await sertFichier(
                    req,
                    await apercu(await disque(c), feuille(c), t <= 480 ? 480 : 2400),
                    "apercu.webp",
                    false,
                    "image/webp",
                );
                return r;
            }
            case "flux": {
                const c = f(),
                    video = genreDe(c) === "video";
                if (!video && genreDe(c) !== "audio")
                    throw new DriveErreur("Ce fichier n'est ni un son ni une vidéo.", 415);
                const p = await disque(c);
                if (!(await fs.stat(p).catch(() => null))) throw new DriveErreur("Fichier introuvable.", 404);
                return new Response(await fluxMedia(p, video, req.signal), {
                    headers: {
                        "Content-Type": video ? "video/mp4" : "audio/mpeg",
                        "Cache-Control": "no-store",
                        "X-Content-Type-Options": "nosniff",
                    },
                });
            }
            case "zip": {
                const l = q.getAll("f").map((x) => absolu(a, x));
                if (!l.length) throw new DriveErreur("Rien à télécharger.");
                if (l.length === 1 && !l[0]) throw new DriveErreur("Choisissez un dossier.");
                for (const c of l) await ecrisSiOuvert(c);
                const flux = Readable.from(zip(l), { objectMode: false });
                req.signal.addEventListener("abort", () => flux.destroy());
                const nom = (l.length === 1 ? feuille(l[0]) : "Drive") + ".zip";
                return new Response(Readable.toWeb(flux) as ReadableStream, {
                    headers: {
                        "Content-Type": "application/zip",
                        "Content-Disposition": disposition(nom, true),
                        "Cache-Control": "no-store",
                    },
                });
            }
            case "partages": {
                exigeAdmin(a);
                return NextResponse.json(
                    (await lisPartages()).filter(
                        (x) => (!x.expire || x.expire > Date.now()) && (!q.get("f") || x.chemin === q.get("f")),
                    ),
                );
            }
            case "corbeille":
                exigeAdmin(a);
                return NextResponse.json(await corbeille());
            case "salle":
                return await ouvreSalle(req, a, f());
        }
        throw new DriveErreur("Introuvable.", 404);
    } catch (e) {
        return erreur(e);
    }
}

async function ouvreSalle(req: NextRequest, a: Acces, abs: string) {
    const id = req.nextUrl.searchParams.get("id") ?? "";
    if (!/^[\w-]{8,64}$/.test(id)) throw new DriveErreur("Demande invalide.");
    await epoqueDe(abs); // erreurs de lecture signalées avant d'ouvrir le flux
    const enc = new TextEncoder();
    let quitte: (() => void) | undefined,
        fini = false,
        coeur: NodeJS.Timeout | undefined;
    const stop = () => {
        if (fini) return;
        fini = true;
        clearInterval(coeur);
        quitte?.();
    };
    const flux = new ReadableStream<Uint8Array>({
        async start(ctl) {
            const ecris = (t: string) => {
                if (fini) return;
                try {
                    ctl.enqueue(enc.encode(t));
                } catch {
                    stop();
                }
            };
            const ferme = () => {
                stop();
                try {
                    ctl.close();
                } catch {}
            };
            coeur = setInterval(() => {
                ecris("event: coeur\ndata: 1\n\n");
                // lien expiré ou supprimé, session terminée
                if (a.jeton)
                    void accesParJeton(a.jeton).then(
                        (x) => {
                            if (x || fini) return;
                            ecris(`event: parti\ndata: ${JSON.stringify("Ce lien de partage n'existe plus.")}\n\n`);
                            ferme();
                        },
                        () => {},
                    );
            }, 20000);
            // après un renommage, le partage a pu suivre le fichier : on relit l'accès
            const chemin = async (c: string) => {
                const x = a.jeton ? await accesParJeton(a.jeton) : a;
                return x && relatif(x, c);
            };
            quitte = await rejoint(abs, {
                id,
                jeton: a.jeton,
                ferme,
                chemin,
                envoie: (ev, d) => ecris(`event: ${ev}\ndata: ${JSON.stringify(d)}\n\n`),
            });
            if (fini) quitte();
        },
        cancel: stop,
    });
    req.signal.addEventListener("abort", stop);
    return new Response(flux, {
        headers: {
            "Content-Type": "text/event-stream; charset=utf-8",
            "Cache-Control": "no-cache, no-transform",
            "X-Accel-Buffering": "no",
        },
    });
}

/* ---------- Connexion ---------- */
const essais = new Map<string, { n: number; fin: number }>();
async function connexion(req: NextRequest, mdp: unknown) {
    const ip = req.headers.get("cf-connecting-ip") ?? "local",
        t = Date.now();
    if (essais.size > 500) for (const [k, e] of essais) if (e.fin < t) essais.delete(k);
    const e = essais.get(ip);
    const v = e && e.fin > t ? e : { n: 0, fin: t + 15 * 60e3 };
    if (v.n >= 8) throw new DriveErreur("Trop de tentatives. Réessayez dans quelques minutes.", 429);
    if (!process.env.DRIVE_PASSWORD) throw new DriveErreur("Accès non configuré sur le serveur.", 503);
    if (typeof mdp !== "string" || !bonMotDePasse(mdp)) {
        v.n++;
        essais.set(ip, v);
        await new Promise((r) => setTimeout(r, 500));
        throw new DriveErreur("Mot de passe incorrect.", 401);
    }
    essais.delete(ip);
    const r = NextResponse.json({ ok: true });
    r.cookies.set({
        name: COOKIE,
        value: nouvelleSession(),
        httpOnly: true,
        sameSite: "lax",
        secure: req.headers.get("x-forwarded-proto") === "https",
        path: "/",
        maxAge: DUREE,
    });
    return r;
}
function memeSite(req: NextRequest) {
    const o = req.headers.get("origin");
    if (o && new URL(o).host !== (req.headers.get("x-forwarded-host") ?? req.headers.get("host")))
        throw new DriveErreur("Origine refusée.", 403);
}

export async function POST(req: NextRequest, { params }: Ctx) {
    try {
        memeSite(req);
        const { action } = await params,
            q = req.nextUrl.searchParams;
        if (action === "connexion") return await connexion(req, (await req.json().catch(() => null))?.motdepasse);
        if (action === "deconnexion") {
            const r = NextResponse.json({ ok: true });
            r.cookies.delete(COOKIE);
            return r;
        }
        const a = await acces(q.get("p"));
        if (action === "envoi") {
            exigeEcriture(a);
            return await envoi(req, a);
        }
        if (action === "salle") {
            if (Number(req.headers.get("content-length")) > 40e6)
                throw new DriveErreur("Modification trop grosse.", 413);
            const corps = new Uint8Array(await req.arrayBuffer());
            if (corps.length > 40e6) throw new DriveErreur("Modification trop grosse.", 413);
            const abs = absolu(a, nonVide(q.get("f") ?? "")),
                ep = q.get("epoque");
            if (ep && ep !== (await epoqueDe(abs)))
                throw new DriveErreur("Le fichier a été remplacé entre-temps.", 410);
            await recoit(abs, q.get("id") ?? "", q.get("quoi") ?? "", corps, a.role !== "lecture");
            return NextResponse.json({ ok: true });
        }
        const c = (await req.json().catch(() => null)) as Record<string, unknown> | null;
        if (!c || typeof c !== "object") throw new DriveErreur("Demande invalide.");
        const l = () => {
            const brut = textes(c.chemins).map((x) => absolu(a, nonVide(x)));
            return brut.filter((x, i) => !brut.some((y, k) => k !== i && (y === x ? k < i : dansDossier(x, y))));
        };
        const d = () => absolu(a, String(c.dossier ?? ""));
        const pasSeul = () => {
            if (a.seul) throw new DriveErreur("Ce partage ne contient qu'un fichier.", 403);
        };
        exigeEcriture(a);
        switch (action) {
            case "dossier":
                pasSeul();
                return NextResponse.json({ chemin: relatif(a, await creeDossier(d(), String(c.nom ?? ""))) });
            case "nouveau": {
                pasSeul();
                const type = String(c.type),
                    nom = String(c.nom ?? "").trim() || "Sans titre";
                if (type in EXT_COLLAB) {
                    const t = type as TypeCollab;
                    return NextResponse.json({
                        chemin: relatif(
                            a,
                            await creeFichier(
                                d(),
                                `${nom}.${EXT_COLLAB[t]}`,
                                contenuInitial(t, typeof c.etat === "string" ? c.etat : undefined),
                            ),
                        ),
                    });
                }
                const n = /\.\w+$/.test(nom) ? nom : nom + ".txt";
                if (estCollab(genreDe(n))) throw new DriveErreur("Nom invalide.");
                return NextResponse.json({
                    chemin: relatif(
                        a,
                        await creeFichier(d(), n, typeof c.texte === "string" ? c.texte.slice(0, 4e6) : ""),
                    ),
                });
            }
            case "renommer":
                pasSeul();
                return NextResponse.json({
                    chemin: relatif(a, await renomme(absolu(a, nonVide(String(c.chemin ?? ""))), String(c.nom ?? ""))),
                });
            case "deplacer":
                pasSeul();
                await deplace(l(), d());
                break;
            case "copier":
                pasSeul();
                for (const x of l()) await ecrisSiOuvert(x);
                await copie(l());
                break;
            case "supprimer":
                pasSeul();
                return NextResponse.json({ ids: await supprime(l()) });
            case "tags":
                await metTags(
                    textes(c.chemins).map((x) => absolu(a, nonVide(x))),
                    textes(c.ajoute ?? [], 50),
                    textes(c.retire ?? [], 50),
                );
                break;
            case "ordre-tags":
                exigeAdmin(a);
                await ordonneTags(c.ordre);
                break;
            case "renommer-tag":
                exigeAdmin(a);
                await renommeTag(String(c.tag), c.nom === null ? null : String(c.nom));
                break;
            case "restaurer":
                exigeAdmin(a);
                await restaure(textes(c.ids));
                break;
            case "effacer":
                exigeAdmin(a);
                await efface(textes(c.ids));
                break;
            case "partager":
                exigeAdmin(a);
                return NextResponse.json(
                    await creePartage(
                        absolu(a, nonVide(String(c.chemin ?? ""))),
                        c.role === "edition" ? "edition" : "lecture",
                        Number(c.jours) || 0,
                    ),
                );
            case "departager": {
                exigeAdmin(a);
                const j = String(c.jeton);
                await changePartages((p) => p.filter((x) => x.jeton !== j));
                fermeJeton(j);
                break;
            }
            default:
                throw new DriveErreur("Introuvable.", 404);
        }
        return NextResponse.json({ ok: true });
    } catch (e) {
        return erreur(e);
    }
}
