import Drive from "@/components/drive/Drive";
import Porte from "@/components/drive/Porte";
import { estAdmin } from "@/lib/drive/acces";

export const dynamic = "force-dynamic";

export default async function Page() {
    return (await estAdmin()) ? <Drive role="admin" titre="Mon Drive" /> : <Porte />;
}
