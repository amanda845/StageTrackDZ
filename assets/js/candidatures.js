/* DZ-StageTrack — suivi des candidatures (étudiant : progression ; entreprise : faire avancer le cycle) */
(function () {
  'use strict';

  const { api, mountLayout, toast, esc, setBusy, formatDate, stepperHTML, statutHTML, STAGES } = window.DZ;
  const $ = (id) => document.getElementById(id);
  const state = { user: null, candidatures: [] };

  document.addEventListener('DOMContentLoaded', async () => {
    const s = mountLayout('candidatures');
    if (!s) return;
    state.user = s.user;
    const isCompany = s.user.role === 'COMPANY';

    $('page-sub').textContent = isCompany
      ? 'Candidatures reçues sur vos offres.'
      : 'Suivi de chaque étape, de la réception à la décision finale.';
    $('cycle-note').hidden = !isCompany;

    $('filter-statut').addEventListener('change', render);
    $('list').addEventListener('click', onAction);

    try {
      state.candidatures = await api.getCandidatures();
      render();
    } catch (err) {
      toast(err.message, 'error');
      $('list').innerHTML = `<div class="alert alert-error">${esc(err.message)}</div>`;
    }
  });

  function visible() {
    const filtre = $('filter-statut').value;
    return state.candidatures.filter((c) => {
      if (filtre === 'EN_COURS') return !c.decision;
      if (filtre === 'ACCEPTEE') return c.decision === 'ACCEPTEE';
      if (filtre === 'REFUSEE') return c.decision === 'REFUSEE';
      return true;
    });
  }

  function render() {
    const isCompany = state.user.role === 'COMPANY';
    const liste = visible();
    $('count').textContent = `${liste.length} candidature(s)`;

    if (liste.length) {
      $('list').innerHTML = liste.map((c) => cardHTML(c, isCompany)).join('');
      return;
    }
    let message;
    if (state.candidatures.length) {
      message = 'Aucune candidature pour ce filtre.';
    } else if (isCompany) {
      message = 'Aucune candidature reçue pour le moment.';
    } else {
      message = 'Vous n\'avez pas encore postulé. Découvrez les <a href="offres.html" class="text-light-primary underline">offres ciblées</a>.';
    }
    $('list').innerHTML = `<div class="empty">${message}</div>`;
  }

  function cardHTML(c, isCompany) {
    const offre = c.offre || { titre: 'Offre supprimée', entreprise: '', lieu: '', type: 'Stage' };
    const sousTitre = isCompany
      ? `${esc(c.etudiant ? c.etudiant.name : 'Candidat')}${c.etudiant && c.etudiant.etablissement ? ' · ' + esc(c.etudiant.etablissement) : ''}`
      : `${esc(offre.entreprise)}${offre.lieu ? ' · ' + esc(offre.lieu) : ''}`;

    return `<article class="card flex flex-col gap-5" data-id="${esc(c.id)}">
      <div class="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
        <div class="flex flex-col gap-1.5">
          <div class="flex flex-wrap items-center gap-2">
            <span class="badge${offre.type === 'PFE' ? ' badge-pfe' : ''}">${esc(offre.type)}</span>
            ${statutHTML(c)}
          </div>
          <h2 class="font-title text-title-lg text-light-on-surface">${esc(offre.titre)}</h2>
          <p class="font-body text-body-sm text-light-on-surface-variant">${sousTitre}</p>
        </div>
        <p class="font-mono text-mono-sm text-light-on-surface-variant">Postulé le ${formatDate(c.creeLe)}</p>
      </div>

      ${stepperHTML(c)}
      ${isCompany ? actionsHTML(c) : ''}
    </article>`;
  }

  function actionsHTML(c) {
    if (c.decision) return '';
    const derniere = STAGES.length - 1;
    const boutons = c.etape < derniere
      ? `<button type="button" class="btn-primary btn-sm" data-action="AVANCER" data-id="${esc(c.id)}">
           Passer à l'étape : ${esc(STAGES[c.etape + 1])}
         </button>`
      : `<button type="button" class="btn-primary btn-sm" data-action="ACCEPTER" data-id="${esc(c.id)}">Accepter</button>
         <button type="button" class="btn-danger btn-sm" data-action="REFUSER" data-id="${esc(c.id)}">Refuser</button>`;
    return `<div class="flex flex-wrap gap-2 pt-4 border-t border-light-outline-variant">${boutons}</div>`;
  }

  async function onAction(e) {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const action = btn.dataset.action;
    if (action === 'REFUSER' && !window.confirm('Confirmer le refus de cette candidature ?')) return;

    setBusy(btn, true, '…');
    try {
      const miseAJour = await api.actionCandidature(btn.dataset.id, action);
      state.candidatures = state.candidatures.map((c) => (c.id === miseAJour.id ? miseAJour : c));
      render();
      toast(messageAction(action, miseAJour), 'success');
    } catch (err) {
      toast(err.message, 'error');
      setBusy(btn, false);
    }
  }

  function messageAction(action, c) {
    if (action === 'AVANCER') return `Candidature passée à l'étape : ${STAGES[c.etape]}.`;
    if (action === 'ACCEPTER') return 'Candidature acceptée.';
    return 'Candidature refusée.';
  }
})();
