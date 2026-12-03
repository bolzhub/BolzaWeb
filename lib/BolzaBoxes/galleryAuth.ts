import crypto from "node:crypto";
import { cookies } from "next/headers";

// Accès à l'éditeur de la Galerie : même principe que /chant (lib/chant/auth.ts), avec son propre
// mot de passe (GALLERY_EDIT_PASSWORD) et son propre secret de session (GALLERY_SESSION_SECRET, 16+ caractères).
export const GALLERY_SESSION_COOKIE = "gallery_session";
export const GALLERY_SESSION_MAX_AGE = 60 * 60 * 24 * 30; // 30 jours

export function galleryAuthConfigured(): boolean {
    const secret = process.env.GALLERY_SESSION_SECRET;
    return Boolean(process.env.GALLERY_EDIT_PASSWORD && secret && secret.length >= 16);
}

function sign(payload: string): string {
    if (!galleryAuthConfigured())
        throw new Error("GALLERY_EDIT_PASSWORD et GALLERY_SESSION_SECRET doivent être définis.");
    const key = `${process.env.GALLERY_SESSION_SECRET}|${process.env.GALLERY_EDIT_PASSWORD}`;
    return crypto.createHmac("sha256", key).update(payload).digest("base64url");
}

export function createGallerySessionToken(): string {
    const expires = String(Math.floor(Date.now() / 1000) + GALLERY_SESSION_MAX_AGE);
    return `${expires}.${sign(expires)}`;
}

function verify(token: string | undefined): boolean {
    if (!token) return false;
    const [expires, signature] = token.split(".");
    if (!expires || !signature) return false;
    try {
        const expected = Buffer.from(sign(expires));
        const given = Buffer.from(signature);
        if (expected.length !== given.length || !crypto.timingSafeEqual(expected, given)) return false;
    } catch {
        return false;
    }
    return Number(expires) > Date.now() / 1000;
}

export async function isGalleryEditor(): Promise<boolean> {
    const store = await cookies();
    return verify(store.get(GALLERY_SESSION_COOKIE)?.value);
}

export function galleryPasswordMatches(input: string): boolean {
    const expected = process.env.GALLERY_EDIT_PASSWORD;
    if (!expected) return false;
    const hash = (s: string) => crypto.createHash("sha256").update(s).digest();
    return crypto.timingSafeEqual(hash(input), hash(expected));
}
