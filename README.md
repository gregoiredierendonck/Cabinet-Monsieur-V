# Le Cabinet de Monsieur Vanderkoeken

Site du Cabinet de curiosités de Monsieur Vanderkoeken (15 rue de Lannoy, Lille) : présentation, réservation de créneaux de visite (2 personnes maximum, paiement sur place en espèces) et espace d'administration.

Site statique (HTML, CSS, JavaScript sans dépendance à installer), publié avec GitHub Pages. Les réservations sont stockées dans Supabase.

## Pages

| Adresse | Contenu |
|---|---|
| `/` | Accueil |
| `/reserver/` | Calendrier des dates ouvertes, choix du créneau et formulaire de réservation |
| `/contact/` | Horaires, adresse, formulaire de contact (ouvre la messagerie du visiteur) |
| `/confidentialite/`, `/cookies/` | Pages légales |
| `/admin/` | Espace d'administration (non référencé) |

Les anciennes adresses du site WordPress (`/appointment/`, `/contacts/`, `/privacy-policy/`, `/politique-de-cookies-ue/`) redirigent vers les nouvelles pages.

## Mode démonstration

Tant que `assets/js/config.js` ne contient pas les identifiants Supabase, le site fonctionne en **mode démonstration** : un bandeau le signale, et les dates (1ers et 3es samedis, 10 h – 18 h, hors juillet-août) et réservations sont enregistrées uniquement dans le navigateur. Pratique pour tester le parcours, mais aucune réservation n'est transmise.

## Mise en service de la réservation (Supabase)

1. Créer un compte et un projet sur [supabase.com](https://supabase.com) (offre gratuite), région **Europe**.
2. Dans *SQL Editor*, exécuter le fichier `supabase/schema.sql`.
3. Dans *Authentication › Users*, créer le compte de chaque administrateur (e-mail + mot de passe), puis l'ajouter à la table `admins` :
   ```sql
   insert into public.admins(email) values ('contact@lecabinetdemonsieurv.com');
   ```
4. Dans *Project Settings › API*, copier l'URL du projet et la clé `anon public` dans `assets/js/config.js`.
5. Se connecter sur `/admin/` et ouvrir les premières dates.

La règle « 2 personnes maximum par créneau » est garantie par la base (fonction `book_slot`, qui verrouille le créneau). Les visiteurs ne peuvent lire aucune donnée personnelle : ils voient seulement les places restantes.

Sur l'offre gratuite, Supabase met un projet en pause après une semaine sans activité : le workflow `.github/workflows/keepalive.yml` l'interroge chaque jour une fois `config.js` renseigné.

## Mise en ligne sur lecabinetdemonsieurv.com — liste de contrôle

1. **Formulaire de contact (envoi direct)**
   - Aller sur https://web3forms.com, saisir `contact@lecabinetdemonsieurv.com` et demander une clé d'accès (« Create Access Key »).
   - La clé arrive par e-mail sur cette adresse : la copier dans `assets/js/config.js`, ligne `WEB3FORMS_KEY = '…'`.
   - Pousser la modification : le bouton « Envoyer » envoie alors le message directement, sans ouvrir la messagerie du visiteur.
   - Ajouter Web3Forms comme prestataire dans la politique de confidentialité (transmission des messages).
   - Faire un essai depuis la page Contact et vérifier la réception (penser aux courriers indésirables).
2. **Réservations** : renseigner `SUPABASE_URL` et `SUPABASE_ANON_KEY` (voir plus haut) et créer les comptes administrateurs.
3. **Nom de domaine** : dans GitHub › Settings › Pages, saisir `lecabinetdemonsieurv.com` comme domaine personnalisé, puis, chez le registraire du domaine, faire pointer les enregistrements DNS vers GitHub Pages (4 enregistrements A et un CNAME `www`, valeurs indiquées dans la documentation GitHub Pages). Cocher « Enforce HTTPS » une fois le certificat émis.
4. **Politique de confidentialité** : compléter les mentions entre crochets (durée de conservation, région d'hébergement, date de mise en ligne).

## À venir

- E-mails de confirmation et lien d'annulation (Supabase Edge Function + Resend).
- Remplacement des photos par leurs versions haute définition.

## Modifier le site

Les pages sont de simples fichiers HTML ; le style commun est dans `assets/css/site.css`. Toute modification poussée sur la branche `main` est publiée automatiquement par GitHub Pages.
