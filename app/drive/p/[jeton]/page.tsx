import { redirect } from "next/navigation";
import Drive from "@/components/drive/Drive";
import FichierSeul from "@/components/drive/FichierSeul";
import LienMort from "@/components/drive/LienMort";
import { accesParJeton } from "@/lib/drive/acces";
import { feuille } from "@/lib/drive/base";
import { liste } from "@/lib/drive/fichiers";
import { estCollab, genreDe } from "@/lib/drive/genres";

export const dynamic = "force-dynamic";

export default async function Page({ params }: PageProps<"/drive/p/[jeton]">) {
    const { jeton } = await params,
        a = await accesParJeton(jeton);
    if (!a) return <LienMort />;
    if (!a.seul) return <Drive jeton={jeton} role={a.role} titre={feuille(a.base)} />;
    if (estCollab(genreDe(a.seul))) redirect(`/drive/editer?${new URLSearchParams({ p: jeton, f: a.seul })}`);
    const e = (await liste(a, a.base)).elements[0];
    return e ? <FichierSeul e={e} jeton={jeton} role={a.role} /> : <LienMort />;
}
