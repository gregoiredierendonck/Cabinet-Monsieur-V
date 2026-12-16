// Couche d'accès aux données : Supabase si configuré, sinon démonstration locale.
import { SUPABASE_URL, SUPABASE_ANON_KEY, MAX_PEOPLE } from './config.js?v=4';

export const DEMO = !(SUPABASE_URL && SUPABASE_ANON_KEY);

// ------------------------------------------------------------------ utilitaires
export const pad = (n) => String(n).padStart(2, '0');
export const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const hm = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
export const frDate = (d) => d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
export const frTime = (d) => `${d.getHours()} h ${d.getMinutes() ? pad(d.getMinutes()) : ''}`.trim();

/** Premiers et troisièmes samedis d'un mois (year, month 0-11). */
export function firstAndThirdSaturdays(year, month) {
  const d = new Date(year, month, 1);
  while (d.getDay() !== 6) d.setDate(d.getDate() + 1);
  const first = new Date(d);
  const third = new Date(d); third.setDate(third.getDate() + 14);
  return [first, third];
}

/** Liste des débuts de créneaux pour une date. */
export function buildSlotTimes(dateStr, start, end, stepMin) {
  const [y, m, dd] = dateStr.split('-').map(Number);
  const [sh, sm] = start.split(':').map(Number);
  const [eh, em] = end.split(':').map(Number);
  const out = [];
  let t = new Date(y, m - 1, dd, sh, sm);
  const stop = new Date(y, m - 1, dd, eh, em);
  while (t.getTime() + stepMin * 60000 <= stop.getTime()) {
    out.push(new Date(t));
    t = new Date(t.getTime() + stepMin * 60000);
  }
  return out;
}

// ------------------------------------------------------------------ démonstration (localStorage)
const KEY = 'cabinet-v-demo-v1';
function safeGet() { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } }
function safeSet(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* stockage indisponible */ } }
let memory = null;
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random()));

function demoDb() {
  if (memory) return memory;
  let db = safeGet();
  if (!db) {
    db = { slots: [], bookings: [] };
    const now = new Date();
    for (let i = 0; i < 6; i++) {
      const y = now.getFullYear(), m = now.getMonth() + i;
      const ref = new Date(y, m, 1);
      if (ref.getMonth() === 6 || ref.getMonth() === 7) continue; // juillet, août
      for (const sat of firstAndThirdSaturdays(ref.getFullYear(), ref.getMonth())) {
        if (sat < new Date(now.getFullYear(), now.getMonth(), now.getDate())) continue;
        for (const t of buildSlotTimes(ymd(sat), '10:00', '18:00', 30)) {
          db.slots.push({ id: uid(), starts_at: t.toISOString(), duration_min: 30, capacity: MAX_PEOPLE, is_open: true });
        }
      }
    }
    safeSet(db);
  }
  memory = db;
  return db;
}
const save = () => safeSet(memory);
const used = (db, slotId) => db.bookings.filter((b) => b.slot_id === slotId && b.status === 'confirmed').reduce((s, b) => s + b.people, 0);

// ------------------------------------------------------------------ Supabase
let sb = null;
async function client() {
  if (sb) return sb;
  const { createClient } = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm');
  sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  return sb;
}

// ------------------------------------------------------------------ API publique
/** Créneaux ouverts entre deux dates, avec places restantes. */
export async function getSlots(from, to) {
  if (DEMO) {
    const db = demoDb();
    return db.slots
      .filter((s) => s.is_open && new Date(s.starts_at) >= from && new Date(s.starts_at) < to)
      .map((s) => ({ id: s.id, starts_at: s.starts_at, capacity: s.capacity, remaining: Math.max(0, s.capacity - used(db, s.id)) }))
      .sort((a, b) => a.starts_at.localeCompare(b.starts_at));
  }
  const c = await client();
  const { data, error } = await c.rpc('get_available_slots', { p_from: from.toISOString(), p_to: to.toISOString() });
  if (error) throw error;
  return data;
}

/** Réserve un créneau. Lève une erreur si le créneau n'a plus assez de places. */
export async function book({ slotId, people, first, last, email, phone }) {
  if (DEMO) {
    const db = demoDb();
    const s = db.slots.find((x) => x.id === slotId);
    if (!s || !s.is_open) throw new Error('Ce créneau n’est plus disponible.');
    if (new Date(s.starts_at) < new Date()) throw new Error('Ce créneau est déjà passé.');
    if (s.capacity - used(db, slotId) < people) throw new Error('Il ne reste plus assez de places sur ce créneau.');
    const b = { id: uid(), slot_id: slotId, people, first_name: first, last_name: last, email, phone, status: 'confirmed', created_at: new Date().toISOString() };
    db.bookings.push(b); save();
    return b.id;
  }
  const c = await client();
  const { data, error } = await c.rpc('book_slot', { p_slot: slotId, p_people: people, p_first: first, p_last: last, p_email: email, p_phone: phone });
  if (error) throw new Error(error.message.includes('places') || error.message.includes('disponible') ? error.message : 'La réservation n’a pas pu être enregistrée. Merci de réessayer.');
  return data;
}

// ------------------------------------------------------------------ administration
export async function adminSession() {
  if (DEMO) return { email: 'démo' };
  const c = await client();
  const { data } = await c.auth.getSession();
  return data.session ? data.session.user : null;
}
export async function adminLogin(email, password) {
  const c = await client();
  const { error } = await c.auth.signInWithPassword({ email, password });
  if (error) throw new Error('Identifiants incorrects.');
}
export async function adminLogout() { if (!DEMO) { const c = await client(); await c.auth.signOut(); } }

/** Tous les créneaux à venir, avec leurs réservations. */
export async function adminList() {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  if (DEMO) {
    const db = demoDb();
    return db.slots.filter((s) => new Date(s.starts_at) >= today)
      .sort((a, b) => a.starts_at.localeCompare(b.starts_at))
      .map((s) => ({ ...s, bookings: db.bookings.filter((b) => b.slot_id === s.id && b.status === 'confirmed') }));
  }
  const c = await client();
  const { data, error } = await c.from('slots').select('*, bookings(*)').gte('starts_at', today.toISOString()).order('starts_at');
  if (error) throw error;
  return data.map((s) => ({ ...s, bookings: (s.bookings || []).filter((b) => b.status === 'confirmed') }));
}
export async function adminCreateSlots(times, capacity, durationMin) {
  const rows = times.map((t) => ({ starts_at: t.toISOString(), duration_min: durationMin, capacity, is_open: true }));
  if (DEMO) {
    const db = demoDb();
    let n = 0;
    for (const r of rows) if (!db.slots.some((s) => s.starts_at === r.starts_at)) { db.slots.push({ id: uid(), ...r }); n++; }
    save(); return n;
  }
  const c = await client();
  const { data, error } = await c.from('slots').upsert(rows, { onConflict: 'starts_at', ignoreDuplicates: true }).select('id');
  if (error) throw error;
  return data.length;
}
export async function adminSetOpen(slotIds, isOpen) {
  if (DEMO) { const db = demoDb(); db.slots.forEach((s) => { if (slotIds.includes(s.id)) s.is_open = isOpen; }); save(); return; }
  const c = await client();
  const { error } = await c.from('slots').update({ is_open: isOpen }).in('id', slotIds);
  if (error) throw error;
}
export async function adminDeleteSlots(slotIds) {
  if (DEMO) { const db = demoDb(); db.slots = db.slots.filter((s) => !slotIds.includes(s.id)); db.bookings = db.bookings.filter((b) => !slotIds.includes(b.slot_id)); save(); return; }
  const c = await client();
  const { error } = await c.from('slots').delete().in('id', slotIds);
  if (error) throw error;
}
export async function adminCancelBooking(id) {
  if (DEMO) { const db = demoDb(); const b = db.bookings.find((x) => x.id === id); if (b) b.status = 'cancelled'; save(); return; }
  const c = await client();
  const { error } = await c.from('bookings').update({ status: 'cancelled' }).eq('id', id);
  if (error) throw error;
}
