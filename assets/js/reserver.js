import { DEMO, getSlots, book, ymd, frDate, frTime } from './store.js?v=5';
import { PRICE_PER_PERSON } from './config.js?v=5';

const $ = (id) => document.getElementById(id);
const DOW = ['lun', 'mar', 'mer', 'jeu', 'ven', 'sam', 'dim'];
const MONTHS_AHEAD = 6;

const today = new Date(); today.setHours(0, 0, 0, 0);
const minMonth = new Date(today.getFullYear(), today.getMonth(), 1);
const maxMonth = new Date(today.getFullYear(), today.getMonth() + MONTHS_AHEAD, 1);
let view = new Date(minMonth);
let byDay = new Map();   // 'YYYY-MM-DD' -> créneaux
let selDay = null, selSlot = null;

if (DEMO) $('demo-banner').hidden = false;

async function load() {
  const from = new Date(view), to = new Date(view.getFullYear(), view.getMonth() + 1, 1);
  $('load-error').hidden = true;
  try {
    const now = new Date();
    const slots = (await getSlots(from, to)).filter((s) => new Date(s.starts_at) > now);
    byDay = new Map();
    for (const s of slots) {
      const k = ymd(new Date(s.starts_at));
      if (!byDay.has(k)) byDay.set(k, []);
      byDay.get(k).push(s);
    }
  } catch (e) {
    byDay = new Map();
    $('load-error').textContent = 'Les créneaux n’ont pas pu être chargés. Merci de réessayer dans un instant.';
    $('load-error').hidden = false;
  }
  renderCal();
}

function renderCal() {
  $('month').textContent = view.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
  $('prev').disabled = view <= minMonth;
  $('next').disabled = view >= maxMonth;
  const cal = $('cal');
  cal.innerHTML = '';
  DOW.forEach((d) => { const e = document.createElement('div'); e.className = 'dow'; e.textContent = d; cal.append(e); });
  const first = new Date(view);
  const offset = (first.getDay() + 6) % 7;
  for (let i = 0; i < offset; i++) { const e = document.createElement('div'); e.className = 'empty'; cal.append(e); }
  const days = new Date(view.getFullYear(), view.getMonth() + 1, 0).getDate();
  for (let d = 1; d <= days; d++) {
    const date = new Date(view.getFullYear(), view.getMonth(), d);
    const k = ymd(date);
    const slots = byDay.get(k);
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = d;
    const label = date.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
    if (slots && slots.some((s) => s.remaining > 0)) {
      b.className = 'open' + (k === selDay ? ' selected' : '');
      b.setAttribute('aria-label', `${label} — ouvert`);
      b.setAttribute('aria-pressed', k === selDay ? 'true' : 'false');
      b.addEventListener('click', () => selectDay(k));
    } else if (slots) {
      b.className = 'full'; b.disabled = true; b.setAttribute('aria-label', `${label} — complet`);
    } else {
      b.disabled = true; b.setAttribute('aria-label', `${label} — fermé`);
    }
    cal.append(b);
  }
  $('cal-note').textContent = byDay.size ? '' : 'Aucune date ouverte ce mois-ci. Consultez le mois suivant.';
}

const dlg = $('dlg');
function openDialog() {
  $('step-book').hidden = false; $('confirm').hidden = true;
  if (!dlg.open) dlg.showModal();
  dlg.scrollTop = 0;
}
function closeDialog() { if (dlg.open) dlg.close(); }
let booked = false;
dlg.addEventListener('close', async () => {
  selSlot = null; $('form').hidden = true;
  if (booked) { booked = false; selDay = null; $('form').reset(); await load(); }
  else { selDay = null; renderCal(); }
});
$('dlg-close').addEventListener('click', closeDialog);
// clic sur le fond assombri : ferme la fenêtre
dlg.addEventListener('click', (e) => { if (e.target === dlg) closeDialog(); });

function selectDay(k) {
  selDay = k; selSlot = null;
  $('form').hidden = true;
  $('form-error').hidden = true;
  renderCal();
  const slots = byDay.get(k) || [];
  $('slot-title').textContent = frDate(new Date(slots[0].starts_at));
  const box = $('slots');
  box.innerHTML = '';
  for (const s of slots) {
    const t = new Date(s.starts_at);
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'slot';
    b.innerHTML = `<span class="h">${frTime(t)}</span><span class="r">${s.remaining === 0 ? 'Complet' : s.remaining === 1 ? '1 place' : s.remaining + ' places'}</span>`;
    b.disabled = s.remaining === 0;
    b.setAttribute('aria-pressed', 'false');
    b.addEventListener('click', () => selectSlot(s, b));
    box.append(b);
  }
  openDialog();
}

function selectSlot(s, btn) {
  selSlot = s;
  document.querySelectorAll('.slot').forEach((x) => { x.classList.remove('selected'); x.setAttribute('aria-pressed', 'false'); });
  btn.classList.add('selected'); btn.setAttribute('aria-pressed', 'true');
  const t = new Date(s.starts_at);
  $('summary').textContent = `${frDate(t)}, ${frTime(t)}`;
  const two = $('people-2');
  two.disabled = s.remaining < 2;
  if (two.disabled) $('form').people.value = '1';
  updatePrice();
  $('form-error').hidden = true;
  $('form').hidden = false;
  dlg.scrollTo({ top: $('form').offsetTop - 24, behavior: 'smooth' });
}

const totalHtml = (n) => `<span class="lbl">Total à régler sur place</span><span class="amt">${n * PRICE_PER_PERSON} €</span>
  <span class="how">${n} × ${PRICE_PER_PERSON} €, en espèces, le jour de la visite. Rien n’est payé en ligne.</span>`;
function updatePrice() {
  $('price').innerHTML = totalHtml(Number($('form').people.value));
}
$('form').addEventListener('change', (e) => { if (e.target.name === 'people') updatePrice(); });

$('form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.target, err = $('form-error');
  if (f.website.value) return; // robot
  const vals = { first: f.first.value.trim(), last: f.last.value.trim(), email: f.email.value.trim(), phone: f.phone.value.trim() };
  if (!vals.first || !vals.last || !vals.email || !f.email.checkValidity() || vals.phone.replace(/\D/g, '').length < 8) {
    err.textContent = 'Merci de renseigner votre prénom, votre nom, une adresse e-mail valide et un numéro de téléphone.'; err.hidden = false; return;
  }
  if (!f.consent.checked) { err.textContent = 'Merci d’accepter l’utilisation de vos coordonnées pour gérer la réservation.'; err.hidden = false; return; }
  const people = Number(f.people.value);
  const btn = $('submit'); btn.disabled = true; btn.textContent = 'Réservation en cours…';
  try {
    await book({ slotId: selSlot.id, people, ...vals });
    const t = new Date(selSlot.starts_at);
    $('confirm-text').textContent = `${vals.first}, nous vous attendons le ${frDate(t)} à ${frTime(t)}, pour ${people === 1 ? 'une personne' : 'deux personnes'}.`;
    $('confirm-total').innerHTML = totalHtml(people);
    booked = true;
    $('step-book').hidden = true;
    $('confirm').hidden = false; dlg.scrollTop = 0; $('confirm').focus();
  } catch (ex) {
    const msg = ex.message || 'La réservation n’a pas pu être enregistrée.';
    await load(); if (selDay && byDay.has(selDay)) selectDay(selDay);
    err.textContent = msg; err.hidden = false;
  } finally {
    btn.disabled = false; btn.textContent = 'Confirmer la réservation';
  }
});

$('again').addEventListener('click', closeDialog);
$('prev').addEventListener('click', () => { view = new Date(view.getFullYear(), view.getMonth() - 1, 1); selDay = null; load(); });
$('next').addEventListener('click', () => { view = new Date(view.getFullYear(), view.getMonth() + 1, 1); selDay = null; load(); });

// Ouvre directement le premier mois qui a des dates disponibles.
(async function init() {
  try {
    const slots = (await getSlots(today, maxMonth)).filter((s) => s.remaining > 0 && new Date(s.starts_at) > new Date());
    if (slots.length) { const d = new Date(slots[0].starts_at); view = new Date(d.getFullYear(), d.getMonth(), 1); }
  } catch { /* affichera l'erreur au chargement */ }
  load();
})();
