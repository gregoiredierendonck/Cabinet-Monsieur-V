// Connexion à la base de données Supabase.
// Tant que ces deux valeurs sont vides, le site fonctionne en MODE DÉMONSTRATION :
// les dates et réservations sont enregistrées uniquement dans le navigateur.
// Après création du projet Supabase : Project Settings › API › « Project URL » et « anon public key ».
// (La clé « anon » est publique par conception : la sécurité repose sur les règles de la base, voir supabase/schema.sql.)
export const SUPABASE_URL = '';
export const SUPABASE_ANON_KEY = '';

export const PRICE_PER_PERSON = 5;
export const MAX_PEOPLE = 2;
