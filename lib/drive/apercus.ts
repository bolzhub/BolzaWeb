import { execFile, spawn } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { Readable } from "node:stream";
import { promisify } from "node:util";
import sharp from "sharp";
import { DriveErreur, existe } from "./base";
import { genreDe } from "./genres";

const lance = promisify(execFile);
const CACHE = process.env.DRIVE_CACHE ?? path.join(os.homedir(), "media-cache", "drive");

// La Pi a peu de mémoire : deux fabrications d'aperçu à la fois
let libres = 2;
const attente: (() => void)[] = [];
async function place<T>(f: () => Promise<T>): Promise<T> {
    if (libres > 0) libres--;
    else await new Promise<void>((r) => attente.push(r));
    try {
        return await f();
    } finally {
        const n = attente.shift();
        if (n) n();
        else libres++;
    }
}
const enCours = new Map<string, Promise<string>>();

export async function apercu(plein: string, nom: string, cote: number): Promise<string> {
    const st = await fs.stat(plein);
    const cle = crypto.createHash("sha1").update(`${plein}|${st.mtimeMs}|${st.size}|${cote}`).digest("hex");
    const sortie = path.join(CACHE, cle.slice(0, 2), cle + ".webp");
    if (await existe(sortie)) return sortie;
    let p = enCours.get(sortie);
    if (!p) {
        p = place(() => fabrique(plein, nom, cote, sortie, st.size)).finally(() => enCours.delete(sortie));
        enCours.set(sortie, p);
    }
    return p;
}
async function fabrique(plein: string, nom: string, cote: number, sortie: string, taille: number) {
    await fs.mkdir(path.dirname(sortie), { recursive: true });
    const tmp = `${sortie}.${crypto.randomUUID().slice(0, 8)}`;
    const reduit = async (src: string) => {
        await sharp(src, { limitInputPixels: 300e6, failOn: "none" })
            .rotate()
            .resize(cote, cote, { fit: "inside", withoutEnlargement: true })
            .webp({ quality: 82 })
            .toFile(tmp);
        await fs.rename(tmp, sortie);
    };
    const o = { timeout: 60000, maxBuffer: 1e6 };
    try {
        const g = genreDe(nom);
        if (g === "image") {
            try {
                await reduit(plein);
                return sortie;
            } catch {
                await lance(
                    "ffmpeg",
                    ["-v", "error", "-protocol_whitelist", "file", "-i", plein, "-frames:v", "1", "-y", tmp + ".png"],
                    o,
                );
            }
        } else if (g === "video") {
            const f = (t: string) =>
                lance(
                    "ffmpeg",
                    [
                        "-v",
                        "error",
                        "-protocol_whitelist",
                        "file",
                        "-ss",
                        t,
                        "-i",
                        plein,
                        "-frames:v",
                        "1",
                        "-vf",
                        "scale='min(1280,iw)':-2",
                        "-y",
                        tmp + ".png",
                    ],
                    o,
                );
            await f("3").catch(() => {});
            if (!(await existe(tmp + ".png"))) await f("0");
        } else if (g === "pdf" && taille < 300e6) {
            await lance(
                "pdftoppm",
                ["-f", "1", "-l", "1", "-singlefile", "-png", "-scale-to", String(Math.min(cote, 1600)), plein, tmp],
                o,
            );
        } else throw new DriveErreur("Pas d'aperçu pour ce type.", 415);
        await reduit(tmp + ".png");
        return sortie;
    } catch (e) {
        if (e instanceof DriveErreur) throw e;
        throw new DriveErreur("Aperçu impossible.", 415);
    } finally {
        await fs.rm(tmp, { force: true });
        await fs.rm(tmp + ".png", { force: true });
    }
}

// Lecture des formats que le navigateur ne connaît pas (mkv, avi, wma…) : ré-emballage, ou conversion si nécessaire
let flux = 0;
export async function fluxMedia(plein: string, video: boolean, signal: AbortSignal): Promise<ReadableStream> {
    if (flux >= 2) throw new DriveErreur("Deux conversions sont déjà en cours. Réessayez dans un moment.", 503);
    flux++;
    let rendu = false;
    const rend = () => {
        if (!rendu) flux--;
        rendu = true;
    };
    try {
        let codec = "";
        if (video)
            codec = (
                await lance(
                    "ffprobe",
                    [
                        "-v",
                        "error",
                        "-protocol_whitelist",
                        "file",
                        "-select_streams",
                        "v:0",
                        "-show_entries",
                        "stream=codec_name,pix_fmt",
                        "-of",
                        "csv=p=0",
                        plein,
                    ],
                    { timeout: 20000 },
                )
            ).stdout.trim();
        const v = /^h264,yuvj?420p/.test(codec)
            ? ["-c:v", "copy"]
            : [
                  "-c:v",
                  "libx264",
                  "-preset",
                  "ultrafast",
                  "-crf",
                  "26",
                  "-pix_fmt",
                  "yuv420p",
                  "-vf",
                  "scale=-2:'min(540,ih)'",
              ];
        const args = video
            ? [
                  "-map",
                  "0:v:0",
                  "-map",
                  "0:a:0?",
                  ...v,
                  "-c:a",
                  "aac",
                  "-ac",
                  "2",
                  "-movflags",
                  "frag_keyframe+empty_moov+default_base_moof",
                  "-f",
                  "mp4",
              ]
            : ["-vn", "-c:a", "libmp3lame", "-q:a", "2", "-f", "mp3"];
        const p = spawn(
            "nice",
            ["ffmpeg", "-v", "error", "-protocol_whitelist", "file,pipe", "-i", plein, ...args, "pipe:1"],
            { stdio: ["ignore", "pipe", "ignore"] },
        );
        p.on("error", rend);
        p.on("close", rend);
        const stop = () => p.kill("SIGKILL");
        signal.addEventListener("abort", stop);
        p.stdout.on("close", stop);
        return Readable.toWeb(p.stdout) as ReadableStream;
    } catch {
        rend();
        throw new DriveErreur("Ce fichier ne peut pas être lu ici.", 415);
    }
}
