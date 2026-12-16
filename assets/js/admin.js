import { DEMO, adminSession, adminLogin, adminLogout, adminList, adminCreateSlots, adminSetOpen, adminDeleteSlots, adminCancelBooking,
  buildSlotTimes, firstAndThirdSaturdays, ymd, frDate, frTime } from './store.js?v=3';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

async function start() {
  if (DEMO) $('demo-banner').hidden = false;
  const user = await adminSession();
  if (!user) { $('login-box').hidden = false; return; }
  $('login-box').hidden = true; $('app').hidden = false;
  if (!DEMO) $('logout').hidden = false;
  const now = new Date();
  $('g-date').value = ymd(now);
  $('m-month').value = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  render();
}

$('login').addEventListener('submit', async (e) => {
  e.preventDefault();
  try { await adminLogin($('l-email').value, $('l-pass').value); start(); }
  catch (ex) { $('l-error').textContent = ex.message; $('l-error').hidden = false; }
});
$('logout').addEventListener('click', async () => { await adminLogout(); location.reload(); });
$('print').addEventListener('click', () => window.print());

$('gen').addEventListener('submit', async (e) => {
  e.preventDefault();
  const times = buildSlotTimes($('g-date').value, $('g-start').value, $('g-end').value, Number($('g-step').value));
  if (!times.length) { $('g-msg').textContent = 'Vérifiez les heures de début et de fin.'; return; }
  try {
    const n = await adminCreateSlots(times, Number($('g-cap').value), Number($('g-step').value));
    $('g-msg').textContent = n ? `${n} créneau${n > 1 ? 'x' : ''} ouvert${n > 1 ? 's' : ''}.` : 'Ces créneaux existaient déjà.';
    render();
  } catch { $('g-msg').textContent = 'Erreur : les créneaux n’ont pas été créés.'; }
});

$('gen-month').addEventListener('submit', async (e) => {
  e.preventDefault();
  const [y, m] = $('m-month').value.split('-').map(Number);
  const times = firstAndThirdSaturdays(y, m - 1).flatMap((d) => buildSlotTimes(ymd(d), '10:00', '18:00', 30));
  try {
    const n = await adminCreateSlots(times, 2, 30);
    $('m-msg').textContent = n ? `${n} créneaux ouverts.` : 'Ces samedis étaient déjà ouverts.';
    render();
  } catch { $('m-msg').textContent = 'Erreur : les créneaux n’ont pas été créés.'; }
});

async function render() {
  let slots;
  try { slots = await adminList(); } catch { $('days').innerHTML = '<p class="error">Impossible de charger les données.</p>'; return; }
  const days = new Map();
  for (const s of slots) { const k = ymd(new Date(s.starts_at)); if (!days.has(k)) days.set(k, []); days.get(k).push(s); }
  $('d-empty').hidden = days.size > 0;
  const box = $('days'); box.innerHTML = '';
  for (const [k, list] of days) {
    const people = list.reduce((n, s) => n + s.bookings.reduce((a, b) => a + b.people, 0), 0);
    const cap = list.filter((s) => s.is_open).reduce((n, s) => n + s.capacity, 0);
    const allClosed = list.every((s) => !s.is_open);
    const rows = list.map((s) => {
      const t = new Date(s.starts_at);
      const who = s.bookings.length
        ? s.bookings.map((b) => `${esc(b.first_name)} ${esc(b.last_name)} — ${b.people} pers.<br><span class="note">${esc(b.email)} · ${esc(b.phone)}</span> <button class="link-btn no-print" data-cancel="${b.id}">annuler</button>`).join('<br>')
        : '<span class="note">—</span>';
      const used = s.bookings.reduce((a, b) => a + b.people, 0);
      return `<tr><td>${frTime(t)}</td><td>${s.is_open ? `${used}/${s.capacity}` : 'fermé'}</td><td>${who}</td>
        <td class="no-print"><button class="link-btn" data-toggle="${s.id}" data-open="${s.is_open ? 0 : 1}">${s.is_open ? 'fermer' : 'rouvrir'}</button></td></tr>`;
    }).join('');
    const div = document.createElement('div');
    div.className = 'day-block';
    div.innerHTML = `<h3><span>${frDate(new Date(list[0].starts_at))}</span><span class="note">${allClosed ? 'fermée' : `${people} visiteur${people > 1 ? 's' : ''} / ${cap} places`}</span></h3>
      <div class="table-box"><table class="table"><thead><tr><th>Heure</th><th>Places</th><th>Réservations</th><th class="no-print"></th></tr></thead><tbody>${rows}</tbody></table></div>
      <p class="no-print" style="margin:8px 0 0;display:flex;gap:20px;flex-wrap:wrap">
        <button class="link-btn" data-day-toggle="${k}" data-open="${allClosed ? 1 : 0}">${allClosed ? 'Rouvrir la date' : 'Fermer toute la date'}</button>
        <button class="link-btn" data-day-delete="${k}">Supprimer la date</button></p>`;
    div.dataset.ids = JSON.stringify(list.map((s) => s.id));
    div.dataset.booked = String(people);
    box.append(div);
  }
}

$('days').addEventListener('click', async (e) => {
  const t = e.target;
  try {
    if (t.dataset.cancel) {
      if (!confirm('Annuler cette réservation ? Pensez à prévenir le visiteur.')) return;
      await adminCancelBooking(t.dataset.cancel);
    } else if (t.dataset.toggle) {
      await adminSetOpen([t.dataset.toggle], t.dataset.open === '1');
    } else if (t.dataset.dayToggle) {
      await adminSetOpen(JSON.parse(t.closest('.day-block').dataset.ids), t.dataset.open === '1');
    } else if (t.dataset.dayDelete) {
      const blk = t.closest('.day-block');
      const msg = Number(blk.dataset.booked) > 0
        ? 'Cette date contient des réservations : elles seront supprimées aussi. Pensez à prévenir les visiteurs. Supprimer définitivement ?'
        : 'Supprimer définitivement cette date et ses créneaux ?';
      if (!confirm(msg)) return;
      await adminDeleteSlots(JSON.parse(blk.dataset.ids));
    } else return;
    render();
  } catch { alert('L’opération a échoué. Merci de réessayer.'); }
});

start();
