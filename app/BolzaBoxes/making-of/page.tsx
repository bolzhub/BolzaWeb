import BolzaBoxesNav from "@/components/BolzaBoxes/BolzaBoxesNav";
import BolzaBoxesCredits from "@/components/BolzaBoxes/BolzaBoxesCredits";
import { MAKING_OF_IMAGE_WIDTH, MAKING_OF_SECTIONS } from "@/lib/BolzaBoxes/makingOf";
import { projectMediaUrl } from "@/lib/BolzaBoxes/media";
import { getLang } from "@/lib/i18n/server";

const BACKGROUND = "#ece5d8"; // crème

// Coulisses : sections centrées les unes sous les autres (titre, image, texte).
// Contenu dans lib/BolzaBoxes/makingOf.ts. Pas de sélecteur de version : on défile librement.
export default async function MakingOfPage() {
    const lang = await getLang();
    return (
        <main className="min-h-screen" style={{ backgroundColor: BACKGROUND }}>
            <BolzaBoxesNav background={{ type: "solid", color: BACKGROUND }} />
            <div className="px-5 pb-16 sm:px-8" style={{ paddingTop: "var(--bolzaboxes-nav-height)" }}>
                <div className="mx-auto flex max-w-3xl flex-col gap-20 pt-10 md:gap-28 md:pt-16">
                    {MAKING_OF_SECTIONS.map((section, i) => (
                        <section key={i} className="flex flex-col items-center text-center">
                            <h2
                                className="mb-6 text-ink md:mb-8"
                                style={{
                                    fontFamily: "var(--font-playfair)",
                                    fontWeight: 700,
                                    fontSize: "clamp(1.6rem, 3.4vw, 2.6rem)",
                                    lineHeight: 1.2,
                                }}
                            >
                                {section.title[lang]}
                            </h2>

                            {section.image && (
                                // Image entière, dans ses proportions d'origine
                                <img
                                    src={projectMediaUrl(`Workshop/${section.image}`, MAKING_OF_IMAGE_WIDTH)}
                                    alt={section.imageAlt[lang]}
                                    loading={i < 2 ? "eager" : "lazy"}
                                    decoding="async"
                                    className="h-auto w-full rounded-2xl shadow-md"
                                />
                            )}

                            <div
                                className="mt-6 flex max-w-2xl flex-col gap-4 text-ink leading-relaxed md:mt-8"
                                style={{ fontSize: "clamp(1rem, 1.4vw, 1.15rem)" }}
                            >
                                {section.text[lang].map((paragraph, j) => {
                                    // *texte* : paragraphe en italique
                                    const italic = /^\*.+\*$/.test(paragraph);
                                    return (
                                        <p key={j} className={italic ? "italic" : undefined}>
                                            {italic ? paragraph.slice(1, -1) : paragraph}
                                        </p>
                                    );
                                })}
                            </div>
                        </section>
                    ))}
                </div>
            </div>
            <BolzaBoxesCredits withSwitch={false} />
        </main>
    );
}
