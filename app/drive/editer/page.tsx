import Editeur from "@/components/drive/Editeur";
import LienMort from "@/components/drive/LienMort";
import Porte from "@/components/drive/Porte";
import { accesParJeton, estAdmin } from "@/lib/drive/acces";

export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: PageProps<"/drive/editer">) {
    const { f, p } = await searchParams;
    if (typeof f !== "string") return <LienMort />;
    if (typeof p === "string") {
        const a = await accesParJeton(p);
        return a ? <Editeur chemin={f} jeton={p} role={a.role} seul={!!a.seul} /> : <LienMort />;
    }
    return (await estAdmin()) ? <Editeur chemin={f} role="admin" /> : <Porte />;
}
