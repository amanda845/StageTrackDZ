# DZ-StageTrack — Frontend

Frontend statique (HTML, CSS, JavaScript sans étape de build) du portail algérien des stages et PFE.
Il reprend le design system de la maquette Stitch « Connexion et Inscription » (tokens de couleur,
typographie Outfit / Geist, icônes Material Symbols) et ajoute les écrans métier.

## Contenu

| Fichier | Rôle |
|---|---|
| `index.html` | Connexion / inscription (étudiant ou entreprise) — maquette Stitch, améliorée |
| `tableau-de-bord.html` | Indicateurs clés et activité récente, selon le rôle |
| `offres.html` | Offres ciblées par établissement, score de matching transparent (étudiant) ou gestion des offres (entreprise) |
| `candidatures.html` | Suivi des candidatures en 4 étapes, cycle strict (étudiant) ou progression des candidatures reçues (entreprise) |
| `assets/css/app.css` | Composants complémentaires à Tailwind (boutons, champs, badges, jauge, modale, notifications) |
| `assets/js/tailwind-config.js` | Tokens Tailwind extraits de la maquette (couleurs, typographie, espacements, rayons) |
| `assets/js/common.js` | Configuration, client API, mode démo, session, en-tête, logique de score et de cycle |
| `assets/js/auth.js`, `tableau.js`, `offres.js`, `candidatures.js` | Logique de chaque page |

## Lancer le projet

Aucune installation n'est nécessaire. Deux possibilités :

- ouvrir `index.html` directement dans le navigateur, ou
- lancer un serveur local : `python3 -m http.server 8080` puis ouvrir `http://localhost:8080`.

Une connexion internet est nécessaire pour Tailwind (CDN) et Google Fonts.

## Mode démo

Par défaut, `API_BASE_URL` est vide (`assets/js/common.js`) : l'application fonctionne avec une base de données locale
dans le navigateur. Les comptes de démonstration sont affichés sur la page de connexion :

| Rôle | E-mail | Mot de passe |
|---|---|---|
| Étudiant | `y.mansouri@esi.dz` | `DemoEtudiant2026!` |
| Entreprise | `rh@yassir.dz` | `DemoEntreprise2026!` |

Les données de démo (candidatures, offres créées) sont conservées dans `localStorage` du navigateur.

## Brancher le backend

1. Renseigner l'URL de l'API dans `assets/js/common.js` :

   ```js
   API_BASE_URL: 'https://dz-stagetrack-api.onrender.com/api',
   ```

   Le bloc « comptes de démonstration » de la page de connexion est alors masqué automatiquement.

2. Le backend doit exposer les routes suivantes (JSON, authentification par `Authorization: Bearer <token>`) :

   | Méthode | Route | Corps | Réponse |
   |---|---|---|---|
   | POST | `/auth/login` | `{ email, password }` | `{ token, user }` |
   | POST | `/auth/register` | `{ role: "STUDENT" \| "COMPANY", name, email, password }` | `{ token, user }` (201) |
   | GET | `/offres` | — | liste des offres |
   | POST | `/offres` | `{ titre, type, lieu, duree, limite, etablissements[], competences[], description }` | offre créée (entreprise) |
   | GET | `/candidatures` | — | candidatures de l'étudiant, ou reçues sur les offres de l'entreprise |
   | POST | `/offres/:id/candidatures` | — | candidature créée (étudiant) |
   | PATCH | `/candidatures/:id` | `{ action: "AVANCER" \| "ACCEPTER" \| "REFUSER" }` | candidature mise à jour |

   `user` contient `{ id, role, name, email, etablissement, competences[] }` : `competences` sert au score de matching.
   Les erreurs renvoient `{ message }` avec un code HTTP adapté ; le message est affiché tel quel à l'utilisateur.

3. Les règles métier doivent aussi être appliquées côté serveur : le cycle de candidature (une étape à la fois,
   décision uniquement à l'étape finale) et le contrôle des rôles. L'interface les fait respecter mais ne suffit pas à les garantir.

Si les routes ou les noms de champs diffèrent, les adapter dans `assets/js/common.js` (objet `api` et `demoCall`).

## Règles métier implémentées

- **Score de matching** : part des compétences requises par l'offre que possède l'étudiant. Le détail (compétences couvertes et manquantes) est affiché sur chaque offre.
- **Cycle de candidature** : Reçue → Présélection → Entretien → Décision finale (acceptée ou refusée). Une seule étape à la fois, pas de saut.
- **Rôles** : un étudiant postule et suit ses candidatures ; une entreprise publie des offres et fait progresser les candidatures reçues sur ses seules offres.

## Améliorations par rapport à la maquette Stitch

- La soumission des formulaires appelle réellement l'API (ou la démo) au lieu d'afficher un succès simulé ; messages d'erreur accessibles (`role="alert"`).
- Champs associés à leurs libellés, nom du champ `name` renseigné, auto-complétion et `minlength` conservés.
- Onglets accessibles au clavier (flèches gauche/droite) avec `aria-controls` et `aria-selected` mis à jour.
- Affichage / masquage du mot de passe.
- Hauteur minimale `min-h-screen` à la place d'une hauteur fixe de 1024 px, pour les petits écrans.
- Attributs parasites de l'export Stitch (`data-stitch-vh`, `data-component-*`) retirés.
- Pages du tableau de bord, des offres et des candidatures, avec mise en page responsive.
- Préavis pendant le réveil du serveur gratuit Render (requête lente).
- Respect de `prefers-reduced-motion`.

## Limites connues

- Le mode démo stocke les mots de passe en clair dans le navigateur : il ne doit servir qu'à la démonstration.
- Les tokens de thème sombre de la maquette sont présents dans la configuration, mais le mode sombre n'est pas encore activé dans les pages.
- Pas d'écran de réinitialisation du mot de passe ni de vérification d'adresse e-mail.
- Pas de tests automatisés à ce stade.
