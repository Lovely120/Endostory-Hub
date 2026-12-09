# EndoStory Hub

Plateforme de pilotage des projets incubés par **EndoStory** (santé digitale, endométriose, empowerment féminin, tech à impact).
Les **facilitateurs** suivent tous les projets ; chaque **chef de projet** gère uniquement le sien.

- **Frontend** : React 18, TypeScript strict, Vite, Tailwind CSS, shadcn/ui (Radix), Lucide, Recharts, TanStack Query, dnd-kit.
- **Backend** : Supabase — PostgreSQL + RLS, Auth, Storage (bucket privé), Realtime, Edge Functions (Deno).
- **IA** : Edge Function `ai-assistant` → API Claude (clé uniquement côté serveur).

## Démarrage local

Prérequis : Node 20+, Docker Desktop.

```bash
npm install
npm run db:start          # Supabase local (Docker) : applique les migrations + seed
cp .env.example .env.local  # puis coller l'URL et l'ANON_KEY affichées par la commande précédente
npm run dev               # http://localhost:5173
```

Compte de développement créé par `supabase/seed.sql` (local uniquement) :
`facilitateur@endostory.local` / `EndoStory2026!`

Les emails (invitations, réinitialisation de mot de passe) arrivent dans Mailpit : http://127.0.0.1:54324.

> **Windows** : le chemin du dossier contient `&`, ce qui casse les raccourcis `.cmd` de npm ; les scripts du
> `package.json` appellent donc les outils via `node node_modules/...`. Utilisez `npm run <script>`, pas `npx vite`.

## Tests

| Commande | Ce qui est vérifié |
| --- | --- |
| `npm test` | Logique de calcul (progression hors tâches annulées, indicateurs du dashboard, courbe mensuelle, utilitaires). |
| `npm run db:test` | **42 tests pgTAP de sécurité** : isolement entre projets, anti-escalade de rôle, champs protégés, stockage, journal infalsifiable, fonctions internes non appelables. |
| `npm run e2e` | Les critères de validation du cahier des charges, via l'API réelle (Auth, REST, Storage, Edge Functions). Nécessite `SUPABASE_ANON_KEY` et `SUPABASE_SERVICE_ROLE_KEY` (stack locale). |
| `npm run typecheck` / `npm run build` | TypeScript strict, build de production. |

## Architecture

```
src/
  components/   ui/ (shadcn), layout/, common/, projects/, tasks/, events/, documents/, kpi/, dashboard/, auth/
  pages/        une page par module + auth/
  layouts/      AppLayout (sidebar + header), AuthLayout
  contexts/     AuthContext (session, profil, rôle, projet du chef), ThemeContext (clair/sombre/système)
  hooks/        requêtes TanStack Query, mutations avec toasts, temps réel des notifications
  services/     accès Supabase par domaine (aucune logique d'autorisation côté client)
  integrations/ client Supabase (URL + clé anon uniquement)
  types/, utils/
supabase/
  migrations/   schéma, sécurité (fonctions, triggers, RLS), stockage, 6 projets initiaux, RPC
  functions/    admin-users (invitation, rôles, activation), ai-assistant
  tests/        rls.test.sql (pgTAP)
```

### Modèle de sécurité

- **RLS sur toutes les tables.** Fonctions `private.is_facilitator()`, `is_project_member()`, `can_access_project()`,
  `can_manage_project()` (SECURITY DEFINER, `search_path` verrouillé). Le schéma `private` n'expose que ces fonctions ;
  `notify()`, la génération d'alertes, etc. ne sont pas appelables par les utilisateurs.
- **Rôles** : tout nouveau compte est chef de projet (le rôle des métadonnées d'inscription est ignoré). Les colonnes
  `role`, `is_active`, `email` de `profiles` ne sont pas modifiables via l'API (privilèges par colonne + trigger).
  Seule l'Edge Function `admin-users` (appelant vérifié facilitateur, clé `service_role` côté serveur) les change.
- **Chef de projet** : lecture/écriture limitées aux projets dont il est membre ; il ne peut modifier que description,
  objectifs, statut et avancement de son projet (trigger) ; un seul projet actif comme lead (trigger).
- **Inscription publique désactivée** : accès sur invitation uniquement.
- **Storage** : bucket `documents` privé, chemin `<project_id>/…`, politiques dérivées du projet, téléchargement par URL signée (60 s).
- **IA** : le contexte transmis au modèle est lu **avec le JWT de l'utilisateur** (RLS), les tâches proposées ne sont créées
  qu'après confirmation, et sans clé l'interface affiche « Assistant IA non configuré ».

## Déploiement (Supabase cloud)

```bash
npx supabase@2 login
npx supabase@2 link --project-ref <ref>
npx supabase@2 db push                      # migrations (le seed local n'est pas appliqué)
npx supabase@2 functions deploy admin-users
npx supabase@2 functions deploy ai-assistant
npx supabase@2 secrets set SITE_URL=https://votre-domaine.fr ALLOWED_ORIGIN=https://votre-domaine.fr
```

Frontend : `npm run build` puis héberger `dist/`, ou image Docker :
`docker build --build-arg VITE_SUPABASE_URL=… --build-arg VITE_SUPABASE_ANON_KEY=… -t endostory-hub .`

### Configuration restante (à faire par un administrateur)

1. **Premier facilitateur** : inviter le compte depuis *Authentication → Users*, puis exécuter
   `supabase/bootstrap_facilitator.sql` dans le SQL Editor. Les suivants sont promus depuis la page Équipe.
2. **Auth → URL Configuration** : *Site URL* = domaine du frontend ; ajouter `https://votre-domaine.fr/reset-password`
   aux *Redirect URLs* (invitations et mot de passe oublié). Désactiver « Allow new users to sign up ».
3. **SMTP** : configurer un SMTP personnalisé pour l'envoi fiable des invitations (le SMTP intégré est très limité).
4. **Assistant IA** : `npx supabase@2 secrets set ANTHROPIC_API_KEY=…` (optionnel : `AI_MODEL`, défaut `claude-opus-5-5` ;
   `AI_EFFORT`, défaut `medium`). Sans clé, l'assistant affiche son état « non configuré ».
5. **Alertes d'échéance** : la migration planifie `pg_cron` (toutes les heures) si l'extension est disponible ; sinon les
   alertes de l'utilisateur sont générées à chaque connexion. Activer *pg_cron* dans *Database → Extensions* puis
   relancer la migration de sécurité si besoin.

## Données initiales

Les six projets (EndoPulse, EndoCom, MédiaJeune, Certibloom, EndoLeague, INCA) sont créés à **0 %**, statut
**« À initialiser »**, chef de projet **non attribué**. Les KPI proposés par projet sont des suggestions ajoutables
en un clic (page KPI), **sans aucune valeur pré-remplie**. Toutes les statistiques sont calculées à partir des
données réellement saisies.
