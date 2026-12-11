/**
 * Nouveautés montrées aux studios (bandeau du tableau de bord).
 * Pour annoncer une mise à jour : ajoutez une entrée EN HAUT, avec un id nouveau.
 */
export interface ChangelogEntry {
  id: string;
  date: string; // AAAA-MM-JJ
  title: string;
  items: string[];
}

export const CHANGELOG: ChangelogEntry[] = [
  {
    id: "2026-12-11-mot-du-studio",
    date: "2026-12-11",
    title: "Le mot du studio et « je suis dessus »",
    items: [
      "En envoyant une version, ajoutez un mot pour votre client (« J’ai surtout travaillé le refrain »). Il s’affiche en haut de sa page avant qu’il écoute, et dans l’e-mail de la nouvelle version.",
      "Quand vous ouvrez un projet, votre client voit « Votre studio travaille sur votre V3 en ce moment », puis « a travaillé dessus il y a 2 h ». Moins de « alors, ça avance ? ».",
    ],
  },
  {
    id: "2026-12-11-cloche-email",
    date: "2026-12-11",
    title: "Votre client peut laisser son e-mail",
    items: [
      "Dans la cloche « Me prévenir » de sa page d’écoute, votre client peut maintenant laisser son adresse e-mail s’il ne veut pas des notifications sur son téléphone.",
      "Si vous avez déjà renseigné son adresse, il ne la voit que masquée et ne peut pas la remplacer.",
    ],
  },
  {
    id: "2026-12-11-epingles-malignes",
    date: "2026-12-11",
    title: "Épingles plus malignes et mode session",
    items: [
      "Glissez une épingle sur l’onde pour la recaler au bon moment (une zone garde sa longueur). Vos clients peuvent aussi déplacer leurs propres notes.",
      "Le sujet est deviné pendant que vous écrivez : « la voix est trop basse » passe en Voix, « super refrain » en Validé. Touchez un autre sujet pour changer.",
      "Votre client n’a plus à retaper son nom : la page d’écoute s’en souvient.",
      "« Mode session » dans « À corriger » : la liste en plein écran, dans l’ordre du morceau, avec de grandes cases à cocher. La note qu’on entend est mise en avant et l’écran reste allumé.",
    ],
  },
  {
    id: "2026-12-11-epingle-rapide",
    date: "2026-12-11",
    title: "Épingler en un geste",
    items: [
      "Un bouton « Épingler » reste à portée de pouce pendant l’écoute. Un toucher : 👍 J’aime, 🔥 Génial, ❓ Pas clair, 🔊 Plus fort, 🔉 Moins fort, sans rien écrire.",
      "Maintenez le bouton pour parler, relâchez : la note vocale est épinglée (glissez loin du bouton pour annuler).",
      "On réagit toujours un peu en retard : pendant la lecture, l’épingle se place 1,5 s avant votre toucher, au moment entendu (« Pile à… » pour revenir à l’instant exact).",
      "Votre client a le même bouton sur sa page d’écoute.",
    ],
  },
  {
    id: "2026-12-11-epingles-mediator",
    date: "2026-12-11",
    title: "Des épingles en forme de médiator",
    items: [
      "Les notes sont maintenant des médiators plantés sur l’onde, à la couleur de leur sujet ; une coche blanche quand elles sont corrigées.",
      "Une nouvelle note tombe et se plante, avec une petite onde autour (et une légère vibration sur Android).",
    ],
  },
  {
    id: "2026-12-11-lecteur-plein-ecran",
    date: "2026-12-11",
    title: "Lecteur plein écran et épingles à la volée",
    items: [
      "Bouton « Plein écran » à côté du temps (ou touchez le mini-lecteur) : grande forme d’onde, barre de lecture à faire glisser, ±10 s, version précédente ou suivante. Glissez vers le bas pour le réduire.",
      "« Épingler une note » fige l’instant sans couper la musique ; « Fin du passage ici » transforme la note en passage. Suggestions en un toucher, ou dictée avec le micro du clavier.",
      "Votre client a le même lecteur sur sa page d’écoute.",
      "Sur l’écran verrouillé du téléphone : titre, version, lecture/pause et ±10 s.",
    ],
  },
  {
    id: "2026-12-11-barre-du-bas",
    date: "2026-12-11",
    title: "Une barre d’onglets en bas, à portée de pouce",
    items: [
      "Sur téléphone, Accueil, Projets, Artistes et Messages sont en bas de l’écran ; le bouton + au centre crée un projet, une version ou un artiste.",
      "Pendant l’écoute, une fine ligne sur le haut de la barre suit la progression du morceau. Quand vous faites défiler, la barre se réduit pour laisser la place ; elle revient dès que vous remontez.",
      "Quittez un projet pendant l’écoute : un mini-lecteur garde la musique et vous ramène au même instant.",
    ],
  },
  {
    id: "2026-12-11-animations",
    date: "2026-12-11",
    title: "Une interface plus vivante",
    items: [
      "La forme d’onde se dessine à l’ouverture d’un morceau, un reflet suit la tête de lecture, et le bouton lecture « respire » avec un petit égaliseur à côté du titre.",
      "Les nouvelles notes tombent sur l’onde ; une note corrigée passe au vert avec une coche.",
      "Confettis quand un mix est validé ou payé, petit avion en papier quand vous envoyez une nouvelle version.",
      "Si « Réduire les animations » est activé sur votre téléphone, tout reste immobile.",
    ],
  },
  {
    id: "2026-12-11-ecoute-ab",
    date: "2026-12-11",
    title: "Carte d’écoute du client et comparaison A/B",
    items: [
      "Sur l’onde, une bande orange montre les passages que votre client a le plus réécoutés. Le résumé indique « Réécouté 6× : Refrain 1 » et ce qu’il n’a pas écouté ; touchez-le pour le mettre en boucle.",
      "Bouton « A/B » à côté des versions : basculez entre deux versions au même instant, volume égalisé. L’autre version est préchargée pour une bascule quasi immédiate.",
    ],
  },
  {
    id: "2026-12-11-flac",
    date: "2026-12-11",
    title: "Fichiers lourds : compression automatique sans perte",
    items: [
      "Un WAV de plus de 50 Mo (mix, version, master ou stem) est compressé en FLAC dans votre navigateur avant l’envoi : le son reste identique, le fichier pèse environ moitié moins.",
      "Un morceau de 5 à 6 minutes en 24 bits passe désormais, et l’envoi est plus rapide sur téléphone.",
      "Un WAV en 32 bits (flottants) trop lourd est passé en 24 bits, la norme des masters : la différence est inaudible.",
    ],
  },
  {
    id: "2026-12-11-corrections",
    date: "2026-12-11",
    title: "Tableau des corrections et « ce qui a changé »",
    items: [
      "Onglet Notes : « À corriger pour la V3 » regroupe les notes ouvertes par partie du morceau. Cochez-les au fur et à mesure dans votre session.",
      "En envoyant la version suivante, les notes cochées passent en « Corrigé » toutes seules.",
      "Le client reçoit la liste de ce qui a changé dans l’e-mail, et la retrouve en haut de sa page avec « Avant / Après » pour chaque correction.",
    ],
  },
  {
    id: "2026-12-11-structure-reponses",
    date: "2026-12-11",
    title: "Structure du morceau et réponses rapides",
    items: [
      "Bouton « Structure » sous l’onde : posez Intro, Couplet, Refrain… en un geste. Le client les voit sur l’onde, et chaque note indique sa partie (« Refrain 2 · 1:12 »).",
      "Sous chaque note du client : « Corrigé dans la prochaine version », « Je regarde ça » ou « On en parle en session », envoyés d’un seul geste.",
    ],
  },
  {
    id: "2026-12-11-boucle-sous-titres",
    date: "2026-12-11",
    title: "Boucler un passage et sous-titres des notes",
    items: [
      "Appui long sur l’onde puis glisser : le passage tourne en boucle, et « Noter ce passage » attache la note à toute la zone (« de 1:12 à 1:28 »).",
      "Dans la liste, une note sur une zone se réécoute directement en boucle.",
      "Pendant l’écoute, les notes s’affichent sur l’onde au bon moment, comme des sous-titres (désactivable dans « Outils d’écoute »).",
    ],
  },
  {
    id: "2026-12-11-glisser-onde",
    date: "2026-12-11",
    title: "Forme d’onde : glisser au doigt",
    items: [
      "Glissez sur l’onde pour vous déplacer, sur téléphone comme à la souris : le temps exact s’affiche au-dessus du doigt.",
      "Mode précis : en glissant, éloignez le doigt de l’onde (vers le haut ou le bas) et le déplacement devient 4 puis 10 fois plus fin.",
      "Un geste vertical sur l’onde fait toujours défiler la page.",
    ],
  },
  {
    id: "2026-12-11-epure",
    date: "2026-12-11",
    title: "Un tableau de bord plus épuré",
    items: [
      "Page client, alertes, paiements et mode d’emploi sont réunis dans « Réglages » (⚙).",
      "Vos chiffres tiennent sur une ligne, et chaque carte projet n’affiche plus que l’info la plus urgente.",
      "Côté client, « Ajouter à l’écran d’accueil » n’apparaît qu’après la première écoute, sous le lecteur.",
      "Lecteur plus compact : les tours de révision s’affichent à côté du BPM et se règlent dans « Modifier le projet ».",
    ],
  },
  {
    id: "2026-12-11-annuler",
    date: "2026-12-11",
    title: "« Annuler » partout",
    items: [
      "Après une suppression ou une note corrigée, un bouton « Annuler » reste quelques secondes, au lieu des fenêtres de confirmation.",
      "Références repliées en une ligne : vos notes et celles du client restent juste sous le lecteur.",
    ],
  },
  {
    id: "2026-12-11-prochaine-etape",
    date: "2026-12-11",
    title: "Plus clair au quotidien",
    items: [
      "Chaque projet affiche sa « Prochaine étape » en haut : une phrase, un bouton (lire, répondre, relancer…).",
      "Le morceau passe en premier ; la session MAO se trouve sous le lecteur.",
      "Tableau de bord : vos tâches et projets d’abord, les nouveautés ensuite.",
    ],
  },
  {
    id: "2026-12-11-pour-qui",
    date: "2026-12-11",
    title: "Créer un projet en 10 secondes",
    items: [
      "« Pour qui ? » : choisissez l’artiste d’un tap, ou tapez juste son nom. Prix et tours sont repris de son dernier projet.",
      "Le mix devient facultatif : créez le projet, envoyez le lien tout de suite, déposez le mix plus tard.",
      "Onglet « Artistes » : « Nouvel artiste » crée son espace à partager, et « Nouveau projet pour… » sur chaque fiche.",
    ],
  },
  {
    id: "2026-12-11-espace-artiste",
    date: "2026-12-11",
    title: "Espace artiste",
    items: [
      "Chaque artiste a son espace : un seul lien où il retrouve tous ses projets avec vous, ce qui est à écouter et à régler.",
      "Les projets sont regroupés tout seuls d’après l’e-mail du client. Retrouvez vos artistes dans l’onglet « Artistes ».",
    ],
  },
  {
    id: "2026-12-11-references-stems",
    date: "2026-12-11",
    title: "Références et stems",
    items: [
      "Références : votre client ajoute « le son qu’il vise » (fichier ou lien Spotify, YouTube…), à écouter au même volume que votre mix.",
      "Stems : déposez instru, voix, a cappella… dans « Livraison ». Ils se débloquent avec le master, au règlement.",
      "Nouveaux comptes : « Bien démarrer » guide pas à pas, avec un projet d’exemple à explorer.",
    ],
  },
  {
    id: "2026-12-11-avis",
    date: "2026-12-11",
    title: "Donnez votre avis en 2 clics",
    items: [
      "Nouveau bouton « Mon avis » en haut de l’écran : un bug, une idée, un coup de cœur ?",
      "Une capture de l’écran est jointe pour nous aider (vous pouvez la retirer).",
    ],
  },
  {
    id: "2026-12-11-session-mao",
    date: "2026-12-11",
    title: "Session MAO",
    items: [
      "Liez chaque projet à sa session Logic, Ableton, FL Studio, Pro Tools… avec le chemin du fichier et vos notes.",
      "« Copier le chemin » : collez-le dans le Finder (⌘ ⇧ G) ou Windows + R pour rouvrir la session en 2 secondes.",
      "« Parcourir… » : choisissez votre fichier de session, le logiciel est reconnu tout seul.",
      "Sur Chrome ou Edge (ordinateur) : liez le dossier du projet pour voir vos derniers bounces et les envoyer au client en un clic.",
      "Visible par vous seul, jamais par le client.",
    ],
  },
  {
    id: "2026-12-11-beta",
    date: "2026-12-11",
    title: "Bienvenue dans la bêta",
    items: [
      "Modifiez ou supprimez vos projets avec le crayon, et gérez vos propres tâches dans « À faire ».",
      "Paiement direct : indiquez vos coordonnées dans « Ma page client », puis « Marquer comme payé » pour débloquer le master.",
      "En direct : voyez quand votre client écoute, où il en est et quand il vous écrit.",
      "Nouveau logo .wave.",
    ],
  },
];

export const LATEST_CHANGE = CHANGELOG[0];
