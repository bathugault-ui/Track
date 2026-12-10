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

### 4. Mettre en ligne (Supabase + Vercel + Lemon Squeezy)

**Supabase**
1. *SQL Editor* : collez `supabase/schema.sql` puis **Run** (relançable sans risque).
2. *Authentication › URL Configuration* : **Site URL** = votre adresse Vercel, et ajoutez `https://votre-adresse/**` dans *Redirect URLs* (les e-mails de confirmation renvoient vers `/dashboard`, ceux de mot de passe oublié vers `/connexion?reinitialisation`).

**Vercel**
1. *Add New › Project*, importez le dépôt GitHub.
2. **Root Directory : `trackpin`** (le code est dans ce sous-dossier).
3. *Environment Variables* : toutes celles de `.env.example` (la clé `SUPABASE_SERVICE_ROLE_KEY` reste sans `NEXT_PUBLIC_`).
4. **Deploy**, puis renseignez `NEXT_PUBLIC_APP_URL` avec l'adresse obtenue et redéployez.

**Lemon Squeezy** (en *Test mode* d'abord)
1. Créez un produit « Master » (prix indicatif : TrackPin applique le prix de chaque projet) et notez le numéro de sa variante.
2. *Settings › API* : créez une clé ; *Settings › Stores* : notez le numéro de la boutique (devise EUR).
3. *Settings › Webhooks* : URL `https://VOTRE-DOMAINE/api/webhooks/payment`, événement `order_created`, un secret au choix.
4. Copiez clé, boutique, variante et secret dans Vercel, redéployez.

**Vérifier** : ouvrez `https://VOTRE-DOMAINE/diagnostic`. Tout doit être vert avant d'envoyer un lien à un client.
Paiement de test : carte `4242 4242 4242 4242`, date future, CVC quelconque.
