/*
 * CRM Cabinet – application monopage sans dépendance ni serveur.
 * Les données restent dans le localStorage du navigateur.
 * Licence MIT.
 */
(() => {
  'use strict';

  // ---------------------------------------------------------------------------
  // Référentiels
  // ---------------------------------------------------------------------------
  const FORMES = ['EI', 'EURL', 'SARL', 'SAS', 'SASU', 'SCI', 'SNC', 'SELARL', 'SELAS', 'Association', 'Autre'];
  const REGIMES_FISCAUX = ['IS', 'IR'];
  const REGIMES_IMPOSITION = ['Réel normal', 'Réel simplifié', 'Micro', 'Déclaration contrôlée (BNC)', 'Revenus fonciers', 'Non concerné'];
  const REGIMES_TVA = ['Réel normal (mensuel)', 'Réel normal (trimestriel)', 'Réel simplifié', 'Franchise en base', 'Non assujetti'];
  const MISSIONS = ['Tenue comptable', 'Présentation des comptes', 'Révision', 'Social / paie', 'Juridique annuel', 'Conseil', 'Fiscal particulier'];
  const STATUTS = ['Prospect', 'Client actif', 'Ancien client'];
  const PRIORITES = ['Basse', 'Normale', 'Haute'];
  const STATUTS_TACHE = { a_faire: 'À faire', en_cours: 'En cours', fait: 'Fait' };
  const TYPES_ECHANGE = ['Appel', 'E-mail', 'Rendez-vous', 'Courrier', 'Visio'];

  const STORAGE_KEY = 'crm-cabinet-v1';
  const SCHEMA_VERSION = 1;

  // ---------------------------------------------------------------------------
  // Stockage
  // ---------------------------------------------------------------------------
  const emptyDb = () => ({ version: SCHEMA_VERSION, clients: [], taches: [], echanges: [] });

  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return emptyDb();
      return normalize(JSON.parse(raw));
    } catch (err) {
      console.error('Lecture des données impossible', err);
      return emptyDb();
    }
  }

  function normalize(data) {
    if (!data || typeof data !== 'object') throw new Error('Format invalide');
    const arr = (v) => (Array.isArray(v) ? v.filter((x) => x && typeof x === 'object' && x.id) : []);
    return {
      version: SCHEMA_VERSION,
      clients: arr(data.clients).map((c) => ({ ...c, missions: Array.isArray(c.missions) ? c.missions : [] })),
      taches: arr(data.taches),
      echanges: arr(data.echanges),
    };
  }

  let db = load();

  function save() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
  }

  const uid = () =>
    (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));

  // ---------------------------------------------------------------------------
  // Utilitaires
  // ---------------------------------------------------------------------------
  const $ = (sel, root = document) => root.querySelector(sel);
  const app = $('#app');

  function esc(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  const euro = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
  const dateFmt = new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' });

  function todayIso() {
    const d = new Date();
    return isoDate(d);
  }

  function isoDate(d) {
    const p = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  }

  function parseIso(iso) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso || '')) return null;
    const [y, m, d] = iso.split('-').map(Number);
    return new Date(y, m - 1, d);
  }

  function fmtDate(iso) {
    const d = parseIso(iso);
    return d ? dateFmt.format(d) : '';
  }

  function daysBetween(fromIso, toIso) {
    const a = parseIso(fromIso);
    const b = parseIso(toIso);
    if (!a || !b) return null;
    return Math.round((b - a) / 86400000);
  }

  /** "31/12" -> prochaine date de clôture (aujourd'hui inclus), au format ISO. */
  function nextCloture(jjmm) {
    const m = /^(\d{2})\/(\d{2})$/.exec(jjmm || '');
    if (!m) return null;
    const day = Number(m[1]);
    const month = Number(m[2]);
    const today = parseIso(todayIso());
    for (let y = today.getFullYear(); y <= today.getFullYear() + 4; y++) {
      // Le 29/02 se replie sur le 28/02 les années non bissextiles.
      const last = new Date(y, month, 0).getDate();
      const d = new Date(y, month - 1, Math.min(day, last));
      if (d >= today) return isoDate(d);
    }
    return null;
  }

  function validJjmm(jjmm) {
    const m = /^(\d{2})\/(\d{2})$/.exec(jjmm || '');
    if (!m) return false;
    const day = Number(m[1]);
    const month = Number(m[2]);
    return month >= 1 && month <= 12 && day >= 1 && day <= new Date(2024, month, 0).getDate();
  }

  const clientById = (id) => db.clients.find((c) => c.id === id);
  const clientName = (id) => (clientById(id) || {}).denomination || '—';

  function statutBadge(statut) {
    const cls = statut === 'Client actif' ? 'ok' : statut === 'Prospect' ? '' : 'neutral';
    return `<span class="badge ${cls}">${esc(statut)}</span>`;
  }

  function echeanceBadge(tache) {
    if (tache.statut === 'fait') return '<span class="badge neutral">Fait</span>';
    if (!tache.echeance) return '';
    const delta = daysBetween(todayIso(), tache.echeance);
    if (delta < 0) return `<span class="badge danger">En retard de ${-delta} j</span>`;
    if (delta === 0) return '<span class="badge warn">Aujourd\'hui</span>';
    if (delta <= 7) return `<span class="badge warn">Dans ${delta} j</span>`;
    return `<span class="badge neutral">Dans ${delta} j</span>`;
  }

  const options = (list, selected) =>
    list.map((v) => `<option${v === selected ? ' selected' : ''}>${esc(v)}</option>`).join('');

  function downloadFile(name, content, type) {
    const blob = new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  // ---------------------------------------------------------------------------
  // Fenêtre modale générique
  // ---------------------------------------------------------------------------
  const modal = $('#modal');
  const modalForm = $('#modal-form');
  let modalHandler = null;

  function openForm(title, bodyHtml, onSubmit) {
    $('#modal-title').textContent = title;
    $('#modal-body').innerHTML = bodyHtml;
    modalHandler = onSubmit;
    modal.showModal();
    const first = modalForm.querySelector('input, select, textarea');
    if (first) first.focus();
  }

  modalForm.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!modalForm.reportValidity()) return;
    const fd = new FormData(modalForm);
    const error = modalHandler ? modalHandler(fd) : null;
    if (typeof error === 'string') {
      alert(error);
      return;
    }
    modal.close();
    render();
  });
  $('#modal-cancel').addEventListener('click', () => modal.close());

  // ---------------------------------------------------------------------------
  // Formulaires
  // ---------------------------------------------------------------------------
  function clientForm(client) {
    const c = client || { statut: 'Client actif', regimeFiscal: 'IS', dateCloture: '31/12', missions: [] };
    const html = `
      <div class="form-grid">
        <label class="full">Dénomination *<input name="denomination" required maxlength="120" value="${esc(c.denomination)}"></label>
        <label>SIREN<input name="siren" inputmode="numeric" pattern="\\d{9}" title="9 chiffres" maxlength="9" value="${esc(c.siren)}"></label>
        <label>Statut<select name="statut">${options(STATUTS, c.statut)}</select></label>
        <label>Forme juridique<select name="formeJuridique">${options(FORMES, c.formeJuridique)}</select></label>
        <label>Activité<input name="activite" maxlength="120" value="${esc(c.activite)}"></label>
        <label>Imposition des bénéfices<select name="regimeFiscal">${options(REGIMES_FISCAUX, c.regimeFiscal)}</select></label>
        <label>Régime d'imposition<select name="regimeImposition">${options(REGIMES_IMPOSITION, c.regimeImposition)}</select></label>
        <label>Régime de TVA<select name="regimeTva">${options(REGIMES_TVA, c.regimeTva)}</select></label>
        <label>Date de clôture (JJ/MM)<input name="dateCloture" pattern="\\d{2}/\\d{2}" placeholder="31/12" value="${esc(c.dateCloture)}"></label>
        <label>Honoraires annuels HT (€)<input name="honoraires" type="number" min="0" step="1" value="${esc(c.honoraires)}"></label>
        <label>Collaborateur en charge<input name="collaborateur" maxlength="60" value="${esc(c.collaborateur)}"></label>
        <fieldset class="full" style="border:1px solid var(--border);border-radius:8px">
          <legend class="muted" style="font-size:.85rem">Missions</legend>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:.3rem">
            ${MISSIONS.map((m) => `<label class="check"><input type="checkbox" name="missions" value="${esc(m)}"${c.missions.includes(m) ? ' checked' : ''}>${esc(m)}</label>`).join('')}
          </div>
        </fieldset>
        <label>Contact principal<input name="contactNom" maxlength="80" value="${esc(c.contactNom)}"></label>
        <label>E-mail<input name="contactEmail" type="email" maxlength="120" value="${esc(c.contactEmail)}"></label>
        <label>Téléphone<input name="contactTel" type="tel" maxlength="30" value="${esc(c.contactTel)}"></label>
        <label class="full">Notes<textarea name="notes" maxlength="4000">${esc(c.notes)}</textarea></label>
      </div>`;

    openForm(client ? 'Modifier le dossier' : 'Nouveau dossier', html, (fd) => {
      const dateCloture = (fd.get('dateCloture') || '').trim();
      if (dateCloture && !validJjmm(dateCloture)) return 'Date de clôture invalide (format JJ/MM).';
      const data = {
        denomination: fd.get('denomination').trim(),
        siren: (fd.get('siren') || '').trim(),
        statut: fd.get('statut'),
        formeJuridique: fd.get('formeJuridique'),
        activite: (fd.get('activite') || '').trim(),
        regimeFiscal: fd.get('regimeFiscal'),
        regimeImposition: fd.get('regimeImposition'),
        regimeTva: fd.get('regimeTva'),
        dateCloture,
        honoraires: fd.get('honoraires') === '' ? '' : Number(fd.get('honoraires')),
        collaborateur: (fd.get('collaborateur') || '').trim(),
        missions: fd.getAll('missions'),
        contactNom: (fd.get('contactNom') || '').trim(),
        contactEmail: (fd.get('contactEmail') || '').trim(),
        contactTel: (fd.get('contactTel') || '').trim(),
        notes: fd.get('notes') || '',
      };
      if (client) {
        Object.assign(client, data, { modifieLe: todayIso() });
      } else {
        const nouveau = { id: uid(), creeLe: todayIso(), ...data };
        db.clients.push(nouveau);
        location.hash = `#/clients/${nouveau.id}`;
      }
      save();
      return null;
    });
  }

  function tacheForm(tache, clientIdParDefaut) {
    const t = tache || { statut: 'a_faire', priorite: 'Normale', clientId: clientIdParDefaut || '' };
    const clients = [...db.clients].sort((a, b) => a.denomination.localeCompare(b.denomination, 'fr'));
    const html = `
      <div class="form-grid">
        <label class="full">Intitulé *<input name="titre" required maxlength="160" value="${esc(t.titre)}"></label>
        <label class="full">Dossier
          <select name="clientId">
            <option value="">— Tâche interne au cabinet —</option>
            ${clients.map((c) => `<option value="${esc(c.id)}"${c.id === t.clientId ? ' selected' : ''}>${esc(c.denomination)}</option>`).join('')}
          </select>
        </label>
        <label>Échéance<input name="echeance" type="date" value="${esc(t.echeance)}"></label>
        <label>Priorité<select name="priorite">${options(PRIORITES, t.priorite)}</select></label>
        <label>Statut
          <select name="statut">
            ${Object.entries(STATUTS_TACHE).map(([k, v]) => `<option value="${k}"${k === t.statut ? ' selected' : ''}>${v}</option>`).join('')}
          </select>
        </label>
        <label>Responsable<input name="responsable" maxlength="60" value="${esc(t.responsable)}"></label>
      </div>`;

    openForm(tache ? 'Modifier la tâche' : 'Nouvelle tâche', html, (fd) => {
      const data = {
        titre: fd.get('titre').trim(),
        clientId: fd.get('clientId') || '',
        echeance: fd.get('echeance') || '',
        priorite: fd.get('priorite'),
        statut: fd.get('statut'),
        responsable: (fd.get('responsable') || '').trim(),
      };
      if (tache) Object.assign(tache, data);
      else db.taches.push({ id: uid(), creeLe: todayIso(), ...data });
      save();
      return null;
    });
  }

  function echangeForm(clientId) {
    const html = `
      <div class="form-grid">
        <label>Date<input name="date" type="date" required value="${todayIso()}"></label>
        <label>Type<select name="type">${options(TYPES_ECHANGE, 'Appel')}</select></label>
        <label class="full">Résumé *<textarea name="resume" required maxlength="4000"></textarea></label>
      </div>`;
    openForm('Nouvel échange', html, (fd) => {
      db.echanges.push({
        id: uid(),
        clientId,
        date: fd.get('date'),
        type: fd.get('type'),
        resume: fd.get('resume').trim(),
      });
      save();
      return null;
    });
  }

  // ---------------------------------------------------------------------------
  // Vues
  // ---------------------------------------------------------------------------
  function viewDashboard() {
    const actifs = db.clients.filter((c) => c.statut === 'Client actif');
    const prospects = db.clients.filter((c) => c.statut === 'Prospect');
    const honoraires = actifs.reduce((s, c) => s + (Number(c.honoraires) || 0), 0);
    const ouvertes = db.taches.filter((t) => t.statut !== 'fait');
    const enRetard = ouvertes.filter((t) => t.echeance && t.echeance < todayIso());

    const horizon = isoDate(new Date(Date.now() + 14 * 86400000));
    const aVenir = ouvertes
      .filter((t) => t.echeance && t.echeance <= horizon)
      .sort((a, b) => a.echeance.localeCompare(b.echeance));

    const clotures = actifs
      .map((c) => ({ c, date: nextCloture(c.dateCloture) }))
      .filter((x) => x.date && daysBetween(todayIso(), x.date) <= 90)
      .sort((a, b) => a.date.localeCompare(b.date));

    const parMission = MISSIONS.map((m) => ({ m, n: actifs.filter((c) => c.missions.includes(m)).length })).filter((x) => x.n);

    if (!db.clients.length && !db.taches.length) {
      return `
        <h1>Bienvenue</h1>
        <div class="panel">
          <p>Aucun dossier pour l'instant. Créez votre premier dossier, ou chargez quelques dossiers fictifs pour découvrir l'outil.</p>
          <div class="toolbar">
            <button class="btn primary" data-action="new-client">Créer un dossier</button>
            <button class="btn" data-action="demo">Charger des données de démonstration</button>
          </div>
        </div>`;
    }

    return `
      <h1>Tableau de bord</h1>
      <div class="cards">
        <div class="card"><div class="value">${actifs.length}</div><div class="label">Dossiers actifs</div></div>
        <div class="card"><div class="value">${prospects.length}</div><div class="label">Prospects</div></div>
        <div class="card"><div class="value">${euro.format(honoraires)}</div><div class="label">Honoraires annuels HT (actifs)</div></div>
        <div class="card"><div class="value" style="color:${enRetard.length ? 'var(--danger)' : 'inherit'}">${enRetard.length}</div><div class="label">Tâches en retard</div></div>
      </div>
      <div class="grid-2">
        <section class="panel">
          <h2>Tâches en retard et à 14 jours</h2>
          ${aVenir.length ? `<ul class="timeline">${aVenir.map((t) => `
            <li>
              <div>${esc(t.titre)} ${echeanceBadge(t)}</div>
              <div class="meta">${t.clientId ? `<a href="#/clients/${esc(t.clientId)}">${esc(clientName(t.clientId))}</a>` : 'Cabinet'} · ${fmtDate(t.echeance)}${t.responsable ? ' · ' + esc(t.responsable) : ''}</div>
            </li>`).join('')}</ul>` : '<p class="empty">Rien d\'urgent.</p>'}
        </section>
        <section class="panel">
          <h2>Clôtures des 90 prochains jours</h2>
          ${clotures.length ? `<ul class="timeline">${clotures.map(({ c, date }) => `
            <li>
              <div><a href="#/clients/${esc(c.id)}">${esc(c.denomination)}</a></div>
              <div class="meta">Clôture le ${fmtDate(date)} · ${esc(c.regimeFiscal || '')} ${c.collaborateur ? '· ' + esc(c.collaborateur) : ''}</div>
            </li>`).join('')}</ul>` : '<p class="empty">Aucune clôture dans les 90 jours.</p>'}
        </section>
        <section class="panel">
          <h2>Missions des dossiers actifs</h2>
          ${parMission.length ? `<table><tbody>${parMission.map(({ m, n }) => `<tr><td>${esc(m)}</td><td class="num">${n}</td></tr>`).join('')}</tbody></table>` : '<p class="empty">Aucune mission renseignée.</p>'}
        </section>
      </div>`;
  }

  const filtres = { recherche: '', statut: '', mission: '', tacheStatut: 'ouvertes' };

  function viewClients() {
    const q = filtres.recherche.trim().toLowerCase();
    const liste = db.clients
      .filter((c) => !filtres.statut || c.statut === filtres.statut)
      .filter((c) => !filtres.mission || c.missions.includes(filtres.mission))
      .filter((c) => !q || [c.denomination, c.siren, c.activite, c.contactNom, c.collaborateur].some((v) => String(v || '').toLowerCase().includes(q)))
      .sort((a, b) => a.denomination.localeCompare(b.denomination, 'fr'));

    return `
      <h1>Dossiers</h1>
      <div class="toolbar">
        <input type="search" id="f-recherche" placeholder="Rechercher (nom, SIREN, contact…)" value="${esc(filtres.recherche)}" aria-label="Rechercher">
        <select id="f-statut" aria-label="Filtrer par statut"><option value="">Tous les statuts</option>${options(STATUTS, filtres.statut)}</select>
        <select id="f-mission" aria-label="Filtrer par mission"><option value="">Toutes les missions</option>${options(MISSIONS, filtres.mission)}</select>
        <span class="spacer"></span>
        <button class="btn primary" data-action="new-client">Nouveau dossier</button>
      </div>
      ${liste.length ? `
      <div class="table-wrap"><table>
        <thead><tr><th>Dénomination</th><th>Forme</th><th>Régime</th><th>Clôture</th><th>Collaborateur</th><th>Statut</th><th class="num">Honoraires HT</th></tr></thead>
        <tbody>
          ${liste.map((c) => `
            <tr class="clickable" data-href="#/clients/${esc(c.id)}" tabindex="0">
              <td><strong>${esc(c.denomination)}</strong>${c.activite ? `<div class="muted" style="font-size:.8rem">${esc(c.activite)}</div>` : ''}</td>
              <td>${esc(c.formeJuridique)}</td>
              <td>${esc(c.regimeFiscal)}${c.regimeTva ? `<div class="muted" style="font-size:.8rem">TVA : ${esc(c.regimeTva)}</div>` : ''}</td>
              <td>${esc(c.dateCloture)}</td>
              <td>${esc(c.collaborateur)}</td>
              <td>${statutBadge(c.statut)}</td>
              <td class="num">${c.honoraires === '' || c.honoraires == null ? '' : euro.format(c.honoraires)}</td>
            </tr>`).join('')}
        </tbody>
      </table></div>
      <p class="muted">${liste.length} dossier(s)</p>` : '<p class="empty">Aucun dossier ne correspond.</p>'}`;
  }

  function viewClient(id) {
    const c = clientById(id);
    if (!c) return '<p class="empty">Dossier introuvable. <a href="#/clients">Retour à la liste</a></p>';
    const taches = db.taches
      .filter((t) => t.clientId === id)
      .sort((a, b) => (a.statut === 'fait') - (b.statut === 'fait') || (a.echeance || '9999').localeCompare(b.echeance || '9999'));
    const echanges = db.echanges.filter((e) => e.clientId === id).sort((a, b) => b.date.localeCompare(a.date));
    const prochaine = nextCloture(c.dateCloture);

    return `
      <a class="back" href="#/clients">← Tous les dossiers</a>
      <div class="toolbar">
        <h1 style="margin:0">${esc(c.denomination)}</h1> ${statutBadge(c.statut)}
        <span class="spacer"></span>
        <button class="btn" data-action="edit-client" data-id="${esc(c.id)}">Modifier</button>
        <button class="btn danger" data-action="delete-client" data-id="${esc(c.id)}">Supprimer</button>
      </div>
      <div class="grid-2">
        <section class="panel">
          <h2>Identité et régimes</h2>
          <dl class="facts">
            <dt>SIREN</dt><dd>${esc(c.siren) || '—'}</dd>
            <dt>Forme</dt><dd>${esc(c.formeJuridique) || '—'}</dd>
            <dt>Activité</dt><dd>${esc(c.activite) || '—'}</dd>
            <dt>Bénéfices</dt><dd>${esc(c.regimeFiscal) || '—'} · ${esc(c.regimeImposition) || '—'}</dd>
            <dt>TVA</dt><dd>${esc(c.regimeTva) || '—'}</dd>
            <dt>Clôture</dt><dd>${esc(c.dateCloture) || '—'}${prochaine ? ` <span class="muted">(prochaine : ${fmtDate(prochaine)})</span>` : ''}</dd>
          </dl>
        </section>
        <section class="panel">
          <h2>Mission et contact</h2>
          <dl class="facts">
            <dt>Missions</dt><dd>${c.missions.length ? c.missions.map((m) => `<span class="badge">${esc(m)}</span>`).join(' ') : '—'}</dd>
            <dt>Honoraires HT</dt><dd>${c.honoraires === '' || c.honoraires == null ? '—' : euro.format(c.honoraires)}</dd>
            <dt>Collaborateur</dt><dd>${esc(c.collaborateur) || '—'}</dd>
            <dt>Contact</dt><dd>${esc(c.contactNom) || '—'}</dd>
            <dt>E-mail</dt><dd>${c.contactEmail ? `<a href="mailto:${esc(c.contactEmail)}">${esc(c.contactEmail)}</a>` : '—'}</dd>
            <dt>Téléphone</dt><dd>${c.contactTel ? `<a href="tel:${esc(c.contactTel.replace(/\s/g, ''))}">${esc(c.contactTel)}</a>` : '—'}</dd>
          </dl>
        </section>
      </div>
      ${c.notes ? `<section class="panel"><h2>Notes</h2><p style="white-space:pre-wrap;margin:0">${esc(c.notes)}</p></section>` : ''}
      <section class="panel">
        <div class="toolbar"><h2 style="margin:0">Tâches</h2><span class="spacer"></span>
          <button class="btn small" data-action="new-tache" data-client="${esc(c.id)}">Ajouter une tâche</button></div>
        ${taches.length ? tachesTable(taches, false) : '<p class="empty">Aucune tâche.</p>'}
      </section>
      <section class="panel">
        <div class="toolbar"><h2 style="margin:0">Journal des échanges</h2><span class="spacer"></span>
          <button class="btn small" data-action="new-echange" data-client="${esc(c.id)}">Ajouter un échange</button></div>
        ${echanges.length ? `<ul class="timeline">${echanges.map((e) => `
          <li>
            <div class="meta">${fmtDate(e.date)} · ${esc(e.type)}
              <button class="btn ghost small danger" data-action="delete-echange" data-id="${esc(e.id)}" aria-label="Supprimer l'échange">Supprimer</button></div>
            <div style="white-space:pre-wrap">${esc(e.resume)}</div>
          </li>`).join('')}</ul>` : '<p class="empty">Aucun échange enregistré.</p>'}
      </section>`;
  }

  function tachesTable(taches, avecDossier) {
    return `
      <div class="table-wrap"><table>
        <thead><tr><th></th><th>Tâche</th>${avecDossier ? '<th>Dossier</th>' : ''}<th>Échéance</th><th>Priorité</th><th>Responsable</th><th>Statut</th><th></th></tr></thead>
        <tbody>
          ${taches.map((t) => `
            <tr class="${t.statut === 'fait' ? 'done' : ''}">
              <td><input type="checkbox" data-action="toggle-tache" data-id="${esc(t.id)}" aria-label="Marquer comme faite"${t.statut === 'fait' ? ' checked' : ''}></td>
              <td>${esc(t.titre)}</td>
              ${avecDossier ? `<td>${t.clientId ? `<a href="#/clients/${esc(t.clientId)}">${esc(clientName(t.clientId))}</a>` : '<span class="muted">Cabinet</span>'}</td>` : ''}
              <td>${fmtDate(t.echeance)} ${echeanceBadge(t)}</td>
              <td>${t.priorite === 'Haute' ? '<span class="badge danger">Haute</span>' : esc(t.priorite)}</td>
              <td>${esc(t.responsable)}</td>
              <td>${esc(STATUTS_TACHE[t.statut] || t.statut)}</td>
              <td style="white-space:nowrap">
                <button class="btn ghost small" data-action="edit-tache" data-id="${esc(t.id)}">Modifier</button>
                <button class="btn ghost small danger" data-action="delete-tache" data-id="${esc(t.id)}">Supprimer</button>
              </td>
            </tr>`).join('')}
        </tbody>
      </table></div>`;
  }

  function viewTaches() {
    const today = todayIso();
    const liste = db.taches
      .filter((t) => {
        if (filtres.tacheStatut === 'ouvertes') return t.statut !== 'fait';
        if (filtres.tacheStatut === 'retard') return t.statut !== 'fait' && t.echeance && t.echeance < today;
        if (filtres.tacheStatut === 'faites') return t.statut === 'fait';
        return true;
      })
      .sort((a, b) => (a.echeance || '9999').localeCompare(b.echeance || '9999'));

    return `
      <h1>Tâches</h1>
      <div class="toolbar">
        <select id="f-tache" aria-label="Filtrer les tâches">
          <option value="ouvertes"${filtres.tacheStatut === 'ouvertes' ? ' selected' : ''}>Tâches ouvertes</option>
          <option value="retard"${filtres.tacheStatut === 'retard' ? ' selected' : ''}>En retard</option>
          <option value="faites"${filtres.tacheStatut === 'faites' ? ' selected' : ''}>Terminées</option>
          <option value="toutes"${filtres.tacheStatut === 'toutes' ? ' selected' : ''}>Toutes</option>
        </select>
        <span class="spacer"></span>
        <button class="btn primary" data-action="new-tache">Nouvelle tâche</button>
      </div>
      ${liste.length ? tachesTable(liste, true) : '<p class="empty">Aucune tâche.</p>'}`;
  }

  function viewDonnees() {
    return `
      <h1>Données</h1>
      <section class="panel">
        <h2>Sauvegarde</h2>
        <p class="muted">Les données ne quittent jamais ce navigateur. Exportez une sauvegarde JSON régulièrement, et conservez-la dans un espace sécurisé : elle contient des informations sur vos clients.</p>
        <div class="toolbar">
          <button class="btn primary" data-action="export-json">Exporter la sauvegarde (JSON)</button>
          <label class="btn" style="display:inline-block">Importer une sauvegarde
            <input type="file" id="import-file" accept="application/json,.json" hidden>
          </label>
          <button class="btn" data-action="export-csv">Exporter les dossiers (CSV / Excel)</button>
        </div>
      </section>
      <section class="panel">
        <h2>Statistiques</h2>
        <p>${db.clients.length} dossier(s) · ${db.taches.length} tâche(s) · ${db.echanges.length} échange(s)</p>
      </section>
      <section class="panel">
        <h2>Zone de danger</h2>
        <div class="toolbar">
          <button class="btn" data-action="demo">Charger des données de démonstration</button>
          <button class="btn danger" data-action="reset">Effacer toutes les données</button>
        </div>
      </section>`;
  }

  // ---------------------------------------------------------------------------
  // Import / export
  // ---------------------------------------------------------------------------
  function exportJson() {
    downloadFile(`crm-cabinet-sauvegarde-${todayIso()}.json`, JSON.stringify(db, null, 2), 'application/json');
  }

  function csvCell(v) {
    const s = String(v ?? '');
    // Neutralise les formules (injection CSV) et protège les séparateurs.
    const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
    return /[";\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  }

  function exportCsv() {
    const cols = [
      ['denomination', 'Dénomination'], ['siren', 'SIREN'], ['statut', 'Statut'], ['formeJuridique', 'Forme'],
      ['activite', 'Activité'], ['regimeFiscal', 'Imposition'], ['regimeImposition', 'Régime'], ['regimeTva', 'TVA'],
      ['dateCloture', 'Clôture'], ['missions', 'Missions'], ['honoraires', 'Honoraires HT'], ['collaborateur', 'Collaborateur'],
      ['contactNom', 'Contact'], ['contactEmail', 'E-mail'], ['contactTel', 'Téléphone'],
    ];
    const lines = [cols.map(([, h]) => csvCell(h)).join(';')];
    for (const c of db.clients) {
      lines.push(cols.map(([k]) => csvCell(k === 'missions' ? c.missions.join(', ') : c[k])).join(';'));
    }
    // BOM UTF-8 pour qu'Excel affiche correctement les accents.
    downloadFile(`crm-cabinet-dossiers-${todayIso()}.csv`, '﻿' + lines.join('\r\n'), 'text/csv;charset=utf-8');
  }

  function importJson(file) {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = normalize(JSON.parse(reader.result));
        const msg = `Importer ${data.clients.length} dossier(s), ${data.taches.length} tâche(s) et ${data.echanges.length} échange(s) ?\nLes données actuelles seront remplacées.`;
        if (!confirm(msg)) return;
        db = data;
        save();
        render();
      } catch (err) {
        alert('Fichier illisible : ce n\'est pas une sauvegarde CRM Cabinet valide.');
      }
    };
    reader.readAsText(file);
  }

  function loadDemo() {
    if ((db.clients.length || db.taches.length) && !confirm('Ajouter les dossiers de démonstration aux données existantes ?')) return;
    const addDays = (n) => isoDate(new Date(Date.now() + n * 86400000));
    const mk = (c) => ({ id: uid(), creeLe: todayIso(), ...c });
    const clients = [
      mk({ denomination: 'Boulangerie Exemple (fictif)', formeJuridique: 'SARL', activite: 'Boulangerie-pâtisserie', statut: 'Client actif', regimeFiscal: 'IS', regimeImposition: 'Réel simplifié', regimeTva: 'Réel normal (mensuel)', dateCloture: '31/12', honoraires: 3600, collaborateur: 'Collaborateur A', missions: ['Tenue comptable', 'Présentation des comptes', 'Social / paie'], contactNom: 'Gérant fictif', notes: 'Dossier de démonstration.' }),
      mk({ denomination: 'Garage Démo (fictif)', formeJuridique: 'SAS', activite: 'Réparation automobile', statut: 'Client actif', regimeFiscal: 'IS', regimeImposition: 'Réel normal', regimeTva: 'Réel normal (mensuel)', dateCloture: '30/06', honoraires: 5200, collaborateur: 'Collaborateur B', missions: ['Révision', 'Social / paie', 'Juridique annuel'] }),
      mk({ denomination: 'Cabinet Infirmier Test (fictif)', formeJuridique: 'EI', activite: 'Soins infirmiers', statut: 'Client actif', regimeFiscal: 'IR', regimeImposition: 'Déclaration contrôlée (BNC)', regimeTva: 'Non assujetti', dateCloture: '31/12', honoraires: 1400, collaborateur: 'Collaborateur A', missions: ['Tenue comptable', 'Fiscal particulier'] }),
      mk({ denomination: 'SCI Modèle (fictif)', formeJuridique: 'SCI', activite: 'Location de locaux nus', statut: 'Prospect', regimeFiscal: 'IR', regimeImposition: 'Revenus fonciers', regimeTva: 'Non assujetti', dateCloture: '31/12', honoraires: 900, missions: ['Présentation des comptes'] }),
    ];
    const [boul, garage, infirmier, sci] = clients;
    db.clients.push(...clients);
    db.taches.push(
      { id: uid(), clientId: boul.id, titre: 'Déclaration de TVA mensuelle', echeance: addDays(3), priorite: 'Haute', statut: 'a_faire', responsable: 'Collaborateur A' },
      { id: uid(), clientId: garage.id, titre: 'Relancer les pièces manquantes de révision', echeance: addDays(-2), priorite: 'Normale', statut: 'en_cours', responsable: 'Collaborateur B' },
      { id: uid(), clientId: infirmier.id, titre: 'Préparer la déclaration 2035', echeance: addDays(40), priorite: 'Normale', statut: 'a_faire', responsable: 'Collaborateur A' },
      { id: uid(), clientId: sci.id, titre: 'Envoyer la lettre de mission', echeance: addDays(7), priorite: 'Haute', statut: 'a_faire', responsable: 'Associé' },
      { id: uid(), clientId: '', titre: 'Mettre à jour le calendrier fiscal du cabinet', echeance: addDays(10), priorite: 'Basse', statut: 'a_faire', responsable: 'Associé' },
    );
    db.echanges.push(
      { id: uid(), clientId: boul.id, date: addDays(-5), type: 'Appel', resume: 'Point sur l\'embauche d\'un apprenti au 1er du mois.' },
      { id: uid(), clientId: sci.id, date: addDays(-1), type: 'Rendez-vous', resume: 'Premier rendez-vous : présentation de la mission, devis à envoyer.' },
    );
    save();
    render();
  }

  // ---------------------------------------------------------------------------
  // Routage et événements
  // ---------------------------------------------------------------------------
  function route() {
    const hash = location.hash.replace(/^#/, '') || '/';
    const parts = hash.split('/').filter(Boolean);
    if (parts[0] === 'clients' && parts[1]) return { name: 'clients', html: () => viewClient(decodeURIComponent(parts[1])) };
    if (parts[0] === 'clients') return { name: 'clients', html: viewClients };
    if (parts[0] === 'taches') return { name: 'taches', html: viewTaches };
    if (parts[0] === 'donnees') return { name: 'donnees', html: viewDonnees };
    return { name: 'dashboard', html: viewDashboard };
  }

  function render() {
    const r = route();
    document.querySelectorAll('.topbar nav a').forEach((a) => a.classList.toggle('active', a.dataset.route === r.name));
    app.innerHTML = r.html();
  }

  window.addEventListener('hashchange', () => {
    render();
    app.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  });

  // Recherche et filtres : on re-rend en conservant le focus et la position du curseur.
  app.addEventListener('input', (e) => {
    const id = e.target.id;
    if (id === 'f-recherche') {
      filtres.recherche = e.target.value;
      const pos = e.target.selectionStart;
      render();
      const input = $('#f-recherche');
      input.focus();
      input.setSelectionRange(pos, pos);
    }
  });

  app.addEventListener('change', (e) => {
    const t = e.target;
    if (t.id === 'f-statut') { filtres.statut = t.value; render(); }
    else if (t.id === 'f-mission') { filtres.mission = t.value; render(); }
    else if (t.id === 'f-tache') { filtres.tacheStatut = t.value; render(); }
    else if (t.id === 'import-file' && t.files[0]) { importJson(t.files[0]); t.value = ''; }
    else if (t.dataset.action === 'toggle-tache') {
      const tache = db.taches.find((x) => x.id === t.dataset.id);
      if (tache) { tache.statut = t.checked ? 'fait' : 'a_faire'; save(); render(); }
    }
  });

  app.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-action]');
    if (btn && btn.tagName !== 'INPUT') {
      const { action, id } = btn.dataset;
      switch (action) {
        case 'new-client': clientForm(null); break;
        case 'edit-client': clientForm(clientById(id)); break;
        case 'delete-client': {
          const c = clientById(id);
          if (c && confirm(`Supprimer le dossier « ${c.denomination} », ainsi que ses tâches et ses échanges ?`)) {
            db.clients = db.clients.filter((x) => x.id !== id);
            db.taches = db.taches.filter((x) => x.clientId !== id);
            db.echanges = db.echanges.filter((x) => x.clientId !== id);
            save();
            location.hash = '#/clients';
          }
          break;
        }
        case 'new-tache': tacheForm(null, btn.dataset.client); break;
        case 'edit-tache': tacheForm(db.taches.find((x) => x.id === id)); break;
        case 'delete-tache':
          if (confirm('Supprimer cette tâche ?')) { db.taches = db.taches.filter((x) => x.id !== id); save(); render(); }
          break;
        case 'new-echange': echangeForm(btn.dataset.client); break;
        case 'delete-echange':
          if (confirm('Supprimer cet échange ?')) { db.echanges = db.echanges.filter((x) => x.id !== id); save(); render(); }
          break;
        case 'export-json': exportJson(); break;
        case 'export-csv': exportCsv(); break;
        case 'demo': loadDemo(); break;
        case 'reset':
          if (confirm('Effacer définitivement toutes les données de ce navigateur ? Exportez une sauvegarde avant.')) {
            db = emptyDb(); save(); location.hash = '#/'; render();
          }
          break;
        default: break;
      }
      return;
    }
    const row = e.target.closest('tr[data-href]');
    if (row && !e.target.closest('a, button, input')) location.hash = row.dataset.href;
  });

  app.addEventListener('keydown', (e) => {
    const row = e.target.closest && e.target.closest('tr[data-href]');
    if (row && e.key === 'Enter') location.hash = row.dataset.href;
  });

  render();
})();
