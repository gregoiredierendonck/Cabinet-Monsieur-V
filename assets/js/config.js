// Connexion à la base de données Supabase.
// Tant que ces deux valeurs sont vides, le site fonctionne en MODE DÉMONSTRATION :
// les dates et réservations sont enregistrées uniquement dans le navigateur.
// Après création du projet Supabase : Project Settings › API › « Project URL » et « anon public key ».
// (La clé « anon » est publique par conception : la sécurité repose sur les règles de la base, voir supabase/schema.sql.)
export const SUPABASE_URL = '';
export const SUPABASE_ANON_KEY = '';

export const PRICE_PER_PERSON = 5;
export const MAX_PEOPLE = 2;

// Formulaire de contact : clé d'accès Web3Forms (web3forms.com), liée à l'adresse qui reçoit les messages.
// Vide : le bouton « Envoyer » ouvre la messagerie du visiteur. Renseignée : le message part directement depuis le site.
// Cette clé est publique par conception (elle ne permet que d'envoyer des messages vers l'adresse choisie).
export const WEB3FORMS_KEY = '';
