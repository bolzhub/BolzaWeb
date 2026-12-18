import { createReadStream } from "node:fs";
import fs from "node:fs/promises";
import { crc32 } from "node:zlib";
import { disque, parent } from "./base";
import { parcours } from "./fichiers";

// Archive zip écrite au fil de l'eau, sans compression (la Pi lit et envoie, rien de plus), avec zip64 pour les gros volumes
const u = (o: number, v: number | bigint): Buffer => {
    const b = Buffer.alloc(o);
    if (o === 8) b.writeBigUInt64LE(BigInt(v));
    else b.writeUIntLE(Number(v), 0, o);
    return b;
};
const quand = (ms: number) => {
    const d = new Date(Math.max(ms, 315619200000));
    return u(
        4,
        (((d.getFullYear() - 1980) << 25) |
            ((d.getMonth() + 1) << 21) |
            (d.getDate() << 16) |
            (d.getHours() << 11) |
            (d.getMinutes() << 5) |
            (d.getSeconds() >> 1)) >>>
            0,
    );
};
export async function* zip(chemins: string[]): AsyncGenerator<Buffer> {
    const centre: Buffer[] = [];
    let pos = 0,
        n = 0;
    const FF = 0xffffffff;
    async function* un(abs: string, nom: string): AsyncGenerator<Buffer> {
        const plein = await disque(abs),
            st = await fs.stat(plein).catch(() => null);
        if (!st) return;
        const dossier = st.isDirectory(),
            nm = Buffer.from(dossier ? nom + "/" : nom),
            date = quand(st.mtimeMs),
            debut = pos;
        // bit 3 : somme et tailles après les données ; bit 11 : noms en UTF-8
        const commun = Buffer.concat([u(2, 45), u(2, dossier ? 0x800 : 0x808), u(2, 0), date]);
        const tete = Buffer.concat([
            u(4, 0x04034b50),
            commun,
            u(4, 0),
            u(4, dossier ? 0 : FF),
            u(4, dossier ? 0 : FF),
            u(2, nm.length),
            u(2, dossier ? 0 : 20),
            nm,
            dossier ? Buffer.alloc(0) : Buffer.concat([u(2, 1), u(2, 16), u(8, 0), u(8, 0)]),
        ]);
        pos += tete.length;
        yield tete;
        let crc = 0,
            taille = 0;
        if (!dossier) {
            for await (const m of createReadStream(plein, { highWaterMark: 1 << 18 })) {
                crc = crc32(m as Buffer, crc);
                taille += (m as Buffer).length;
                yield m as Buffer;
            }
            const fin = Buffer.concat([u(4, 0x08074b50), u(4, crc), u(8, taille), u(8, taille)]);
            pos += taille + fin.length;
            yield fin;
        }
        const extra = Buffer.concat([u(2, 1), u(2, 24), u(8, taille), u(8, taille), u(8, debut)]);
        centre.push(
            Buffer.concat([
                u(4, 0x02014b50),
                u(2, 0x032d),
                commun,
                u(4, crc),
                u(4, FF),
                u(4, FF),
                u(2, nm.length),
                u(2, extra.length),
                u(2, 0),
                u(2, 0),
                u(2, 0),
                u(4, dossier ? 0x41ed0010 : 0x81a40000),
                u(4, FF),
                nm,
                extra,
            ]),
        );
        n++;
    }
    for (const c of chemins) {
        const base = parent(c),
            nom = (a: string) => (base ? a.slice(base.length + 1) : a);
        yield* un(c, nom(c));
        if ((await fs.stat(await disque(c)).catch(() => null))?.isDirectory())
            for (const e of await parcours(c)) yield* un(e.abs, nom(e.abs));
    }
    const debut = pos,
        c = Buffer.concat(centre);
    yield c;
    yield Buffer.concat([
        u(4, 0x06064b50),
        u(8, 44),
        u(2, 45),
        u(2, 45),
        u(4, 0),
        u(4, 0),
        u(8, n),
        u(8, n),
        u(8, c.length),
        u(8, debut),
        u(4, 0x07064b50),
        u(4, 0),
        u(8, debut + c.length),
        u(4, 1),
        u(4, 0x06054b50),
        u(2, 0),
        u(2, 0),
        u(2, Math.min(n, 0xffff)),
        u(2, Math.min(n, 0xffff)),
        u(4, FF),
        u(4, FF),
        u(2, 0),
    ]);
}
