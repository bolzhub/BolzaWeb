// 🛠️ Sections de la page Coulisses / Making of (/BolzaBoxes/making-of), dans l'ordre d'affichage.
// Chaque section : un titre, une image (facultative), puis le texte (un paragraphe par élément du tableau ;
// un paragraphe entre *astérisques* s'affiche en italique).
// `image` : chemin relatif à Workshop/, avec ou sans le numéro des dossiers
//           (« Photoshoot/Scenes/… » trouve « 8-Photoshoot/Scenes/… ») ; null = pas d'image.
import type { Localized } from "@/lib/i18n/lang";

export type MakingOfSection = {
    title: Localized;
    image: string | null;
    imageAlt: Localized;
    text: { en: string[]; fr: string[] };
};

export const MAKING_OF_SECTIONS: MakingOfSection[] = [
    {
        title: { fr: "Trouver de l'inspiration", en: "Finding inspiration" },
        image: null,
        imageAlt: { fr: "", en: "" },
        text: {
            fr: ["Réfléchir fort à ce que l'on souhaite obtenir, parcourir Etsy, Reddit et Pinterest."],
            en: ["Thinking hard about what I wanted to achieve, browsing Etsy, Reddit and Pinterest."],
        },
    },
    {
        title: {
            fr: "Choisir à la main l'agencement des pièces dans le tiroir",
            en: "Arranging the pieces in each drawer by hand",
        },
        image: "1-Drawer_layouts/French/Root - Blaireaux/20241121_023735.jpg",
        imageAlt: {
            fr: "Pièces d'une faction disposées dans le cadre d'une carte",
            en: "A faction's pieces laid out within the outline of a card",
        },
        text: {
            fr: [
                "La pièce la plus grande, toutes factions confondues, est la carte. C'est elle qui détermine la largeur et la longueur minimales de tous les tiroirs. Reste la profondeur, qui, elle, varie. Pour trouver un agencement pour une faction donnée, je réunis donc toutes les pièces de cette faction et j'essaie de les faire tenir dans le cadre d'une carte.",
                "Pour choisir la meilleure configuration, trois critères : minimiser la profondeur occupée par les pièces, rendre l'ensemble esthétique et uniforme, et s'assurer que la manipulation soit facile.",
            ],
            en: [
                "Across all factions, the largest piece is the card. It sets the minimum width and length of every drawer. That leaves the depth, which varies. To find a layout for a given faction, I gather all of its pieces and try to fit them within the outline of a card.",
                "Three criteria decide the best arrangement: keep the depth taken up by the pieces as small as possible, make the whole thing look good and consistent, and make sure the pieces are easy to handle.",
            ],
        },
    },
    {
        title: {
            fr: "Modéliser les tiroirs et les conteneurs dans Blender",
            en: "Modelling the drawers and containers in Blender",
        },
        image: "10-Screenshots/Capture d’écran 2025-07-15 à 20.56.37.png",
        imageAlt: { fr: "Modélisation d'un tiroir dans Blender", en: "Modelling a drawer in Blender" },
        text: {
            fr: [
                "Les tiroirs ont tous la même longueur et la même largeur, et l'espace occupé en profondeur par les pièces d'une faction détermine la profondeur de son tiroir. Cela nous donne les trois dimensions de chaque tiroir, qui, elles, fixent les dimensions du conteneur : en effet, le conteneur épouse le tiroir au plus près. C'est pour ces raisons que les boîtes sont aussi compactes que possible.",
                "J'utilise ensuite des modèles 3D de toutes les pièces pour creuser les tiroirs. J'ajoute des trous sur les côtés pour que les doigts puissent tout attraper correctement. Le conteneur, lui, dispose d'un grand trou à l'arrière pour les cartes, quand la faction en a. Reste à créer de jolis motifs pour décorer les côtés des conteneurs.",
            ],
            en: [
                "All drawers share the same length and width, and the depth taken up by a faction's pieces sets the depth of its drawer. That gives the three dimensions of each drawer, which in turn set the dimensions of the container, since the container wraps the drawer as tightly as possible. That is why the boxes are as compact as they can be.",
                "I then use 3D models of every piece to carve out the drawers, with holes on the sides so fingers can grab everything easily. The container has a large opening at the back for the cards, when the faction has any. All that remains is to create nice designs to decorate the sides of the containers.",
            ],
        },
    },
    {
        title: {
            fr: "Dessiner l'art des côtés des boîtes, le numériser dans Krita et le vectoriser dans Inkscape",
            en: "Drawing the side art, digitising it in Krita and vectorising it in Inkscape",
        },
        image: "10-Screenshots/screenshot-2026_12_03-19_46_59.png",
        imageAlt: { fr: "Dessins des côtés des boîtes dans Krita", en: "Side art drawings in Krita" },
        text: {
            fr: [
                "J'ai d'abord commencé sur un carnet, avec un simple critérium. Je prends ensuite les dessins en photo et je les ouvre dans Krita. Je redessine proprement les logos et les décors avec une brosse opaque simple. J'en profite pour disposer les rectangles représentant les boîtes comme je les imagine une fois dans la boîte de jeu.",
                "Une fois finis, les dessins doivent servir à creuser les modèles 3D des conteneurs dans Blender. C'est pour cela que je les vectorise (je les convertis tous en .svg) avec Inkscape.",
            ],
            en: [
                "I started in a sketchbook with a simple mechanical pencil. I then photograph the drawings and open them in Krita, where I cleanly redraw the logos and scenery with a simple opaque brush. I also use this step to lay out the rectangles standing for the boxes, the way I picture them inside the game box.",
                "Once finished, the drawings are used to carve the 3D models of the containers in Blender. That is why I vectorise them (converting them all to .svg) with Inkscape.",
            ],
        },
    },
    {
        title: {
            fr: "Choisir comment les petites boîtes de chaque faction seront rangées dans les boîtes de jeu",
            en: "Deciding how each faction's boxes fit into the game boxes",
        },
        image: "4-Game_box_layouts/French_big/20260513_180853.jpg",
        imageAlt: {
            fr: "Agencement des boîtes dans la grande boîte de jeu française",
            en: "Box layout inside the large French game box",
        },
        text: {
            fr: [
                "Attention : toutes les boîtes diffèrent entre la version internationale et la version française, qu'il s'agisse de mes petites boîtes pour chaque faction ou des boîtes de jeu. La version française a même deux formats de boîte de jeu : la boîte de base, gigantesque, et la boîte de la première ou de la deuxième extension, plus étroite.",
                "Cette étape servait principalement pour mes rangements personnels et pour prendre des photos, car en réalité chaque utilisateur range ses inserts comme il le souhaite. Malgré tout, j'ai procédé à la fois grâce à mes objets virtuels, ou à leurs simples mesures, et grâce à de premières impressions.",
            ],
            en: [
                "Note that every box differs between the international and French editions, whether it is my faction boxes or the game boxes themselves. The French edition even has two game box formats: the huge base game box, and the narrower box of the first or second expansion.",
                "This step was mostly for my own storage and for taking photos, since in practice everyone arranges their inserts however they like. Even so, I worked both from my virtual objects, or simply their measurements, and from early prints.",
            ],
        },
    },
    {
        title: {
            fr: "Proposer mon projet à Leder Games et essuyer un cuisant refus",
            en: "Pitching my project to Leder Games and getting a crushing no",
        },
        image: "13-Website/Making_of/lapin-sous-la-pluie.svg",
        imageAlt: { fr: "Un lapin triste sous un nuage de pluie", en: "A sad bunny under a rain cloud" },
        text: {
            fr: ["*Bruits d'animaux de la forêt qui pleurent*"],
            en: ["*Sounds of woodland creatures weeping*"],
        },
    },
    {
        title: {
            fr: "Choisir de jolies couleurs de plastique pour les impressions",
            en: "Choosing nice plastic colours for the prints",
        },
        image: "5-Filament_colors/bambu_colors-V3.png",
        imageAlt: { fr: "Nuancier des filaments Bambu", en: "Bambu filament colour chart" },
        text: {
            fr: [
                "Les fichiers d'impression peuvent être récupérés en ligne et imprimés avec n'importe quel plastique. J'ai malgré tout standardisé l'association de chaque objet avec un plastique de Bambu. Je n'ai pas de partenariat avec la marque (rires). C'est simplement que j'avais une machine de la même marque, des remises du Black Friday, que le site proposait beaucoup de couleurs et que j'aimais assez les rendus.",
                "Je tenais aussi à ce que conteneurs et tiroirs puissent avoir des couleurs différentes : je souhaitais que le tiroir contraste avec les pièces et que le conteneur, au contraire, les rappelle.",
            ],
            en: [
                "The print files are available online and can be printed in any plastic. Still, I standardised which Bambu plastic goes with each object. I have no partnership with the brand (ha!). I simply had a printer from the same brand, Black Friday discounts, a site offering lots of colours, and I quite liked how they turned out.",
                "I also wanted containers and drawers to be able to have different colours: the drawer should contrast with the pieces, while the container echoes them.",
            ],
        },
    },
    {
        title: {
            fr: "Commander des pièces de PETG personnalisées auprès d'une entreprise spécialisée",
            en: "Ordering custom PETG parts from a specialist company",
        },
        image: "6-PETG_order/Piece_P3.png",
        imageAlt: { fr: "Plan d'une pièce en PETG", en: "Drawing of a PETG part" },
        text: {
            fr: ["Ce PETG transparent sert pour les vitres des boîtes et pour les séparateurs du grand rack à cartes."],
            en: ["This clear PETG is used for the box windows and for the dividers in the large card rack."],
        },
    },
    {
        title: { fr: "Imprimer tous les objets avec Bambu Studio", en: "Printing every object with Bambu Studio" },
        image: "10-Screenshots/Capture d’écran 2025-09-02 à 17.59.55.png",
        imageAlt: { fr: "Préparation d'une impression dans Bambu Studio", en: "Preparing a print in Bambu Studio" },
        text: {
            fr: [
                "J'ai pris beaucoup de temps pour comprendre le slicer en détail et choisir les bons paramètres. Avec le recul, les paramètres par défaut sont assez bons, surtout avec les mises à jour sorties depuis. Mention spéciale au mode Arachne, qui a permis d'imprimer des motifs très fins sur les tranches.",
            ],
            en: [
                "I spent a long time understanding the slicer in detail and picking the right settings. Looking back, the defaults are pretty good, especially with the updates released since. Special mention to the Arachne mode, which made it possible to print very fine designs on the edges.",
            ],
        },
    },
    {
        title: {
            fr: "Imprimer beaucoup de lots en prévision d'une première vente",
            en: "Printing lots of sets ahead of a first sale",
        },
        image: "10-Screenshots/Capture d’écran 2025-09-04 à 04.22.32.png",
        imageAlt: { fr: "Plateau d'impression rempli de pièces", en: "A print plate full of parts" },
        text: {
            fr: [
                "J'ai préparé trente lots pour une vente lors du grand tournoi national de Root en France. C'est la limite que m'imposaient mes réserves de plastique.",
            ],
            en: [
                "I prepared thirty sets for a sale at France's big national Root tournament. That was as many as my plastic supply allowed.",
            ],
        },
    },
    {
        title: { fr: "Coller toutes les vitres dans les conteneurs", en: "Gluing every window into the containers" },
        image: "8-Photoshoot/Glueing/20260528_083304.jpg",
        imageAlt: { fr: "Vitres en cours de collage", en: "Windows being glued" },
        text: {
            fr: ["C'était long et pénible : 30 lots × 15 conteneurs."],
            en: ["It was long and tedious: 30 sets × 15 containers."],
        },
    },
    {
        title: { fr: "Prendre de nombreuses photos de présentation", en: "Taking lots of showcase photos" },
        image: "8-Photoshoot/Configurations/International/20260519_173831.jpg",
        imageAlt: {
            fr: "Les boîtes rangées dans la boîte de jeu internationale",
            en: "The boxes stored in the international game box",
        },
        text: {
            fr: [
                "Il n'était pas si évident de faire comprendre, à travers de simples photos, le fonctionnement de cet organiseur.",
            ],
            en: ["It was not that easy to show how this organiser works through photos alone."],
        },
    },
    {
        title: {
            fr: "Rendre des scènes cinématiques de l'ensemble grâce à Blender",
            en: "Rendering cinematic scenes of the whole set in Blender",
        },
        image: "9-Renders/Scenes/presentation1.png",
        imageAlt: { fr: "Rendu 3D de l'ensemble des boîtes", en: "3D render of the whole set of boxes" },
        text: {
            fr: [
                "L'intérêt était purement esthétique. À titre personnel, j'ai beaucoup appris sur les rendus virtuels.",
            ],
            en: ["This was purely for looks. Personally, I learned a lot about 3D rendering."],
        },
    },
    {
        title: {
            fr: "Produire des vidéos avec DaVinci Resolve pour expliciter le fonctionnement des boîtes",
            en: "Making videos in DaVinci Resolve to show how the boxes work",
        },
        image: "10-Screenshots/screenshot-2026_12_03-20_55_39.png",
        imageAlt: { fr: "Montage vidéo dans DaVinci Resolve", en: "Video editing in DaVinci Resolve" },
        text: {
            fr: [
                "Les premiers retours m'ont fait comprendre qu'il n'était pas forcément évident, au premier abord, de savoir où ranger chaque pièce. Les musiques sont libres de droits, et ma préférée est celle des Rats !",
            ],
            en: [
                "Early feedback made me realise that it was not always obvious, at first, where each piece should go. The music is royalty-free, and my favourite is the Rats' track!",
            ],
        },
    },
    {
        title: {
            fr: "Première vente grâce à Discord et à une newsletter",
            en: "A first sale thanks to Discord and a newsletter",
        },
        image: "13-Website/Making_of/newsletter-page1.png",
        imageAlt: {
            fr: "Newsletter annonçant la première vente des boîtes",
            en: "Newsletter announcing the first sale of the boxes",
        },
        text: {
            fr: [
                "Lors de la Grande Journée Root 2025, j'ai montré des prototypes aux participants. Quelques dizaines d'entre eux se sont alors inscrits à la newsletter du projet. Grâce à cette newsletter et à quelques messages sur les serveurs Discord de la communauté francophone, j'ai réalisé ma première vente le 13 juin 2026.",
            ],
            en: [
                "At the 2025 Grande Journée Root, I showed prototypes to the attendees, and a few dozen of them signed up for the project's newsletter. With that newsletter and a few posts on the French-speaking community's Discord servers, I made my first sale on 13 June 2026.",
            ],
        },
    },
    {
        title: {
            fr: "Coder un site internet sur un Raspberry Pi avec Next et beaucoup de vibe coding",
            en: "Coding a website on a Raspberry Pi with Next and a lot of vibe coding",
        },
        image: "10-Screenshots/screenshot-2026_12_03-20_39_54.png",
        imageAlt: { fr: "Le code du site", en: "The website's code" },
        text: {
            fr: [
                "Le site des Root BolzaBoxes est un sous-site de mon domaine principal, bolzanocrafts.com. Il tourne sur mon petit serveur peu puissant, sous mon bureau. L'installation est sommaire : il faudra excuser les ralentissements que vous rencontrerez.",
                "J'utilise Cloudflare pour les tunnels et un peu de nginx, mais je dois avouer qu'au-delà du gabarit principal, la grande majorité du site est vibe codée. J'essaie de prendre toutes les décisions créatives, mais j'ai sûrement laissé les IA aux commandes sur cet aspect aussi, de temps à autre.",
            ],
            en: [
                "The Root BolzaBoxes site is a sub-site of my main domain, bolzanocrafts.com. It runs on my small, underpowered server under my desk. The setup is basic, so please forgive any slowdowns you run into.",
                "I use Cloudflare for tunnels and a bit of nginx, but I have to admit that beyond the main template, most of the site is vibe coded. I try to make all the creative decisions, but I have surely let the AIs take the wheel on that side too, now and then.",
            ],
        },
    },
    {
        title: {
            fr: "Trouver un imprimeur partenaire pour des ventes de grande envergure",
            en: "Finding a printing partner for larger-scale sales",
        },
        image: "8-Photoshoot/Scenes/French/20260510_154700.jpg",
        imageAlt: {
            fr: "Tous les tiroirs des factions disposés côte à côte",
            en: "All the faction drawers laid out side by side",
        },
        text: {
            fr: [
                "Je n'ai pas la place chez moi pour imprimer en masse : la simple impression de 30 lots m'a pris des mois. Je cherche un imprimeur, idéalement proche de Paris, qui serait intéressé par le projet.",
            ],
            en: [
                "I don't have room at home for mass printing: just printing 30 sets took me months. I'm looking for a printing company, ideally near Paris, that would be interested in the project.",
            ],
        },
    },
];

// Largeur de la version WebP servie par /api/media
export const MAKING_OF_IMAGE_WIDTH = 1600;
