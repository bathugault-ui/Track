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

### 3. Lancer en local
```bash
npm run dev
```
Ouvrez [http://localhost:3000](http://localhost:3000).

### 4. Mettre en ligne sur Vercel
1. Poussez ce dossier sur un dépôt **GitHub**.
2. Importez le dépôt sur [vercel.com](https://vercel.com), ajoutez vos variables `.env.local` et cliquez sur **Deploy**.
