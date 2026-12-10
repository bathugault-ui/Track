# TrackPin — Studio de Review Audio & Coffret de Livraison Pay-to-Unlock

Application SaaS complète construite avec **Next.js (App Router)**, **TypeScript**, **Tailwind CSS** et **Supabase** dans l'esthétique **Daylight Hardware**.

## Fonctionnalités incluses
- **Lecteur Waveform haute précision** avec annotations horodatées au clic
- **Comparateur Multi-Versions (`V1` / `V2` / `V3`)** sans coupure avec égalisation de volume (`LUFS Match`)
- **Outils Studio intégrés** : Isolation fréquentielle (`Full`, `Sub/Bass`, `Mids`, `Highs`), boucle `A-B`, grille `Temps` ou `Mesure.Temps (BPM)`
- **Coffret Pay-to-Unlock & Watermark Audio** : Bip anti-rip configurable tant que la facture n'est pas réglée, puis déblocage automatique du **Master WAV 24-bit** via URL signée Supabase
- **Export universel `.MID`** (Pro Tools, Logic Pro, Ableton Live, Reaper) + script **Reaper (`daw-integrations/TrackPin_Sync.lua`)**

---

## Démarrage rapide (5 minutes)

### 1. Installer les dépendances
```bash
npm install
```

### 2. Configurer Supabase
1. Créez un projet gratuit sur [supabase.com](https://supabase.com).
2. Ouvrez **SQL Editor**, collez tout le contenu de `supabase/schema.sql` et cliquez sur **Run**.
3. Copiez `.env.example` vers `.env.local` et renseignez vos clés (`Settings > API`).

*(Note : Sans `.env.local`, l'application démarre automatiquement en **Mode Démo Studio** pour vous permettre de tester toutes les fonctionnalités immédiatement.)*

### 2 bis. Écoute protégée (bip incrusté côté serveur)
- Le schéma crée 3 buckets : `audio-originals` (privé, fichiers d'origine), `audio-previews` (public, copies MP3 avec bip, écrites uniquement par le serveur) et `locked-masters` (privé).
- À chaque nouveau projet payant, `/api/previews` décode le WAV ou le MP3, mixe un bip toutes les `watermark_interval_sec` secondes et enregistre un MP3 192 kbps. Formats acceptés : WAV (16/24/32 bits, float) et MP3.
- Le client n'écoute que cette copie tant que le coffret n'est pas réglé ; ensuite `/api/stream/<token>` lui donne l'original par un lien signé d'une heure.
- Limite d'upload Supabase : 50 Mo par fichier sur le plan gratuit (*Storage > Settings*). Un WAV 24 bits stéréo de 5 min pèse environ 85 Mo.

### 2 bis bis. Messagerie studio ↔ client

Chaque projet a sa conversation : bouton « Messages » en bas à droite côté studio, « Écrire à <studio> » côté client (sans compte).

- Table `project_messages` (schéma à jour dans `supabase/schema.sql`, à relancer dans l'éditeur SQL de Supabase).
- Le client lit et écrit uniquement via `get_shared_messages` / `post_shared_message` (lien exigé, 30 messages par heure au plus). Le studio écrit directement, protégé par RLS ; il ne peut modifier que l'état « lu » des messages du client.
- « Vu » s'affiche sous votre dernier message lu. Les non-lus apparaissent dans le tableau de bord (« À faire » et liste des projets).
- Les nouveaux messages arrivent toutes les 8 s conversation ouverte, toutes les 30 s sinon.

### 2 quater. Alertes au studio (« Te prévenir toi aussi »)

Le studio reçoit un e-mail (expéditeur « TrackPin ») quand un client :

| Alerte | Quand |
| --- | --- |
| Nouvelle note | Le client épingle une note ou répond à une note du studio |
| Nouveau message | Le client écrit dans la messagerie |
| Mix validé | Le client clique « Je valide ce mix » |
| Paiement reçu | Le webhook Stripe confirme le paiement |

- Réglages : bouton « Alertes » du tableau de bord (types d'alertes + adresse de réception ; vide = adresse du compte, jamais montrée au client).
- La page client appelle `/api/studio-alerts` après chaque action ; le serveur vérifie que la note / le message vient bien du client, appartient au projet du lien et date de moins de 10 minutes.
- Notes et messages rapprochés (moins de 15 min) sont regroupés en un seul e-mail ; 30 alertes au plus par projet et par jour. Journal : table `studio_notifications`.
- Chaque e-mail mène directement au projet : `/dashboard?projet=<id>&ouvrir=notes|messages|approval`.

### 2 quinquies. « Vu par le client »

- La page client signale l'ouverture du lien et chaque version écoutée au moins 10 secondes (`track_shared_activity`, table `client_activity`) : aucune adresse IP ni appareil, et les visites du studio lui-même sont ignorées.
- Une ouverture (ou une écoute de la même version) au plus toutes les 30 min ; 200 événements au plus par projet et par jour.
- Côté studio : bloc « Vu par le client » dans le projet (dernière visite, versions écoutées), mention « vu il y a … » dans la liste, et tâche « Relancer » quand le client n'est pas revenu 12 h après une nouvelle version ou une réponse.
- Mentionné dans la politique de confidentialité (`/confidentialite`).

### 2 ter. E-mails au client (facultatif)

Le client est prévenu par e-mail, aux couleurs du studio :

| E-mail | Quand |
| --- | --- |
| Invitation à écouter | Bouton « Envoyer le lien par e-mail », ou à la création du projet |
| Nouvelle version | Dès qu'une version est ajoutée (et que son écoute protégée est prête) |
| Réponse du studio | Quand le studio répond à une note du client |
| Nouveau message | Quand le studio écrit dans la messagerie (un seul e-mail par salve de 15 min) |
| Master prêt | Quand le master est déposé (avec le montant à régler) |
| Paiement reçu | Envoyé par le webhook Stripe, avec le lien de téléchargement |

- Envoi via [Resend](https://resend.com) : vérifiez votre domaine, puis ajoutez `RESEND_API_KEY` et `EMAIL_FROM` (voir `.env.example`). Sans elles, tout fonctionne mais aucun e-mail ne part (visible dans `/diagnostic`).
- Le serveur (`/api/notifications`) vérifie que le projet appartient au créateur et que la version, la réponse ou le master vient bien d'être ajouté. Chaque e-mail est noté dans `client_notifications` : jamais deux fois le même, 20 au plus par projet et par jour.
- Chaque e-mail contient « Ne plus recevoir d'e-mails » (`/share/<lien>?emails=stop`, avec confirmation). Après un désabonnement, seul le client peut réactiver les e-mails ; une nouvelle adresse repart de zéro.
- L'adresse du client n'est jamais renvoyée à la page client. Les réponses du client partent vers le contact du studio (s'il s'agit d'un e-mail), jamais vers l'adresse du compte.

### 3. Lancer en local
```bash
npm run dev
```
Ouvrez [http://localhost:3000](http://localhost:3000). Les adresses :

| Adresse | Rôle |
| --- | --- |
| `/` | Vitrine publique (page d'accueil) |
| `/inscription` | Création du studio |
| `/connexion` | Connexion (et nouveau mot de passe via `?reinitialisation`) |
| `/dashboard` | Tableau de bord du créateur, réservé aux comptes connectés : sans session, redirection vers `/connexion?suite=…`, puis retour automatique après connexion |
| `/share/<lien>` | Page d'écoute du client (`/share/demo` pour la démo) |

L'ancienne adresse `/studio` redirige vers `/dashboard`. Sans Supabase configuré (Mode Démo), `/dashboard` s'ouvre directement sur des projets d'exemple.

### 4. Mettre en ligne (Supabase + Vercel + Stripe)

**Supabase**
1. *SQL Editor* : collez `supabase/schema.sql` puis **Run** (relançable sans risque).
2. *Authentication › URL Configuration* : **Site URL** = votre adresse Vercel, et ajoutez `https://votre-adresse/**` dans *Redirect URLs* (les e-mails de confirmation renvoient vers `/dashboard`, ceux de mot de passe oublié vers `/connexion?reinitialisation`).

**Vercel**
1. *Add New › Project*, importez le dépôt GitHub.
2. **Root Directory : `trackpin`** (le code est dans ce sous-dossier).
3. *Environment Variables* : toutes celles de `.env.example` (la clé `SUPABASE_SERVICE_ROLE_KEY` reste sans `NEXT_PUBLIC_`).
4. **Deploy**, puis renseignez `NEXT_PUBLIC_APP_URL` avec l'adresse obtenue et redéployez.

**Stripe Connect** (en *mode test* d'abord) : chaque studio est payé sur son propre compte
1. *Connect › Commencer* : activez Connect avec des comptes **Express**, remplissez le profil de la plateforme.
2. *Développeurs › Clés API* : copiez la clé secrète dans `STRIPE_SECRET_KEY` et la clé publiable dans `STRIPE_PUBLISHABLE_KEY` (obligatoire en mode réel : une plateforme basée en France transmet l'identité du studio par un jeton de compte).
3. *Développeurs › Webhooks* : URL `https://VOTRE-DOMAINE/api/webhooks/payment`, événements `checkout.session.completed` et `checkout.session.async_payment_succeeded` → secret dans `STRIPE_WEBHOOK_SECRET`.
4. Facultatif : 2e webhook sur les **comptes connectés**, même URL, événements `v2.core.account[configuration.merchant].capability_status_updated` et `v2.core.account[requirements].updated` → `STRIPE_CONNECT_WEBHOOK_SECRET`.
5. `PLATFORM_FEE_PERCENT` : votre commission (0 par défaut). Redéployez.

Côté studio : bouton **Paiements** du tableau de bord → pays → inscription Stripe (identité, IBAN, ~5 min) → retour sur TrackPin. Tant que ce n'est pas fait, la page client affiche « paiement pas encore ouvert » au lieu du bouton Régler.

**Vérifier** : ouvrez `https://VOTRE-DOMAINE/diagnostic`. Tout doit être vert avant d'envoyer un lien à un client.
Paiement de test : carte `4242 4242 4242 4242`, date future, CVC quelconque.
