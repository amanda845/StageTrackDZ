/* DZ-StageTrack — liste des offres ciblées (étudiant : score de matching ; entreprise : gestion des offres) */
(function () {
  'use strict';

  const { api, mountLayout, toast, esc, setBusy, matching, formatDate } = window.DZ;
  const $ = (id) => document.getElementById(id);
  const state = { user: null, offres: [], candidatures: [] };

  document.addEventListener('DOMContentLoaded', async () => {
    const s = mountLayout('offres');
    if (!s) return;
    state.user = s.user;
    const isCompany = s.user.role === 'COMPANY';

    $('page-title').textContent = isCompany ? 'Mes offres' : 'Offres ciblées';
    $('page-sub').textContent = isCompany
      ? 'Publiez vos stages et PFE, ciblés par établissement.'
      : 'Classées par score de matching sur les compétences techniques de votre profil.';

    if (isCompany) {
      $('btn-new-offre').hidden = false;
      $('filter-score-wrap').hidden = true;
      $('btn-new-offre').addEventListener('click', () => openModal(true));
      if (new URLSearchParams(location.search).get('new') === '1') openModal(true);
    }

    ['filter-q', 'filter-etab', 'filter-type', 'filter-score'].forEach((id) => {
      $(id).addEventListener('input', render);
    });
    $('offres-grid').addEventListener('click', onGridClick);
    $('form-offre').addEventListener('submit', onCreateOffre);
    document.querySelectorAll('[data-close-modal]').forEach((btn) => {
      btn.addEventListener('click', () => openModal(false));
    });
    $('modal-offre').addEventListener('click', (e) => {
      if (e.target === e.currentTarget) openModal(false);
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !$('modal-offre').hidden) openModal(false);
    });

    await load();
  });

  async function load() {
    try {
      const [offres, candidatures] = await Promise.all([api.getOffres(), api.getCandidatures()]);
      state.offres = offres;
      state.candidatures = candidatures;
      fillEtablissements();
      render();
    } catch (err) {
      toast(err.message, 'error');
      $('offres-grid').innerHTML = `<div class="alert alert-error lg:col-span-2">${esc(err.message)}</div>`;
    }
  }

  // Offres visibles pour le rôle : une entreprise ne voit que les siennes.
  function scopedOffres() {
    const isCompany = state.user.role === 'COMPANY';
    return state.offres.filter((o) => !isCompany || o.entrepriseId === state.user.id);
  }

  function fillEtablissements() {
    const select = $('filter-etab');
    const courant = select.value;
    const etablissements = [...new Set(scopedOffres().flatMap((o) => o.etablissements || []))].sort();
    select.innerHTML = '<option value="">Tous les établissements</option>'
      + etablissements.map((e) => `<option value="${esc(e)}">${esc(e)}</option>`).join('');
    select.value = etablissements.includes(courant) ? courant : '';
  }

  function render() {
    const isCompany = state.user.role === 'COMPANY';
    const q = $('filter-q').value.trim().toLowerCase();
    const etab = $('filter-etab').value;
    const type = $('filter-type').value;
    const seuil = Number($('filter-score').value) || 0;
    const postules = new Set(state.candidatures.map((c) => c.offreId));

    const liste = scopedOffres()
      .map((o) => ({
        o,
        m: matching(o, state.user.competences),
        postule: postules.has(o.id),
        nbCandidatures: state.candidatures.filter((c) => c.offreId === o.id).length,
      }))
      .filter(({ o }) => !q || [o.titre, o.entreprise, o.lieu, ...(o.competences || [])].join(' ').toLowerCase().includes(q))
      .filter(({ o }) => !etab || (o.etablissements || []).includes(etab))
      .filter(({ o }) => !type || o.type === type)
      .filter(({ m }) => isCompany || m.score >= seuil)
      .sort((a, b) => (isCompany ? 0 : b.m.score - a.m.score));

    $('count').textContent = `${liste.length} offre(s)`;
    $('offres-grid').innerHTML = liste.length
      ? liste.map((item) => cardHTML(item, isCompany)).join('')
      : '<div class="empty lg:col-span-2">Aucune offre ne correspond à vos critères.</div>';
  }

  function cardHTML({ o, m, postule, nbCandidatures }, isCompany) {
    const badgeType = `<span class="badge${o.type === 'PFE' ? ' badge-pfe' : ''}">${esc(o.type)}</span>`;
    const etablissements = (o.etablissements || []).map((e) => `<span class="badge">${esc(e)}</span>`).join(' ');

    const competences = o.competences || [];
    const detail = isCompany
      ? `<div class="flex flex-wrap gap-1.5">${competences.map((c) => `<span class="chip chip-neutral">${esc(c)}</span>`).join('')}</div>`
      : `<div class="flex flex-col gap-2">
          <div class="flex items-end justify-between gap-3">
            <span class="font-label text-label-md text-light-on-surface">Score de matching</span>
            <span class="font-mono text-mono-md text-light-on-surface">${m.score} %</span>
          </div>
          <div class="meter${m.score >= 70 ? ' is-good' : m.score >= 50 ? ' is-mid' : ''}" role="meter" aria-label="Score de matching" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${m.score}">
            <span style="width: ${m.score}%"></span>
          </div>
          <div class="flex flex-wrap gap-1.5" aria-label="Détail des compétences">
            ${m.obtenues.map((c) => `<span class="chip chip-ok" title="Compétence couverte"><span class="material-symbols-outlined text-[14px]" aria-hidden="true">check</span>${esc(c)}</span>`).join('')}
            ${m.manquantes.map((c) => `<span class="chip chip-miss" title="Compétence à acquérir">${esc(c)}</span>`).join('')}
          </div>
          <p class="font-body text-body-sm text-light-on-surface-variant">
            ${m.obtenues.length}/${competences.length} compétences couvertes${m.manquantes.length ? '.' : ' — profil complet.'}
          </p>
        </div>`;

    const action = isCompany
      ? `<span class="badge">${nbCandidatures} candidature(s)</span>`
      : postule
        ? '<span class="badge badge-ok">Candidature envoyée</span>'
        : `<button type="button" class="btn-primary btn-sm" data-postuler="${esc(o.id)}">Postuler</button>`;

    return `<article class="card flex flex-col gap-4">
      <div class="flex flex-col gap-1">
        <div class="flex flex-wrap items-center gap-2">${badgeType}${etablissements}</div>
        <h2 class="font-title text-title-lg text-light-on-surface mt-1">${esc(o.titre)}</h2>
        <p class="font-body text-body-sm text-light-on-surface-variant">
          ${esc(o.entreprise)} · ${esc(o.lieu)}${o.duree ? ' · ' + esc(o.duree) : ''}
        </p>
      </div>
      <p class="font-body text-body-md text-light-on-surface-variant">${esc(o.description || '')}</p>
      ${detail}
      <div class="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-light-outline-variant">
        <span class="font-body text-body-sm text-light-on-surface-variant">Date limite : ${formatDate(o.limite)}</span>
        ${action}
      </div>
    </article>`;
  }

  async function onGridClick(e) {
    const btn = e.target.closest('[data-postuler]');
    if (!btn) return;
    setBusy(btn, true, 'Envoi…');
    try {
      const nouvelle = await api.postuler(btn.dataset.postuler);
      state.candidatures.unshift(nouvelle);
      render();
      toast('Candidature envoyée. Suivez-la dans « Mes candidatures ».', 'success');
    } catch (err) {
      toast(err.message, 'error');
      setBusy(btn, false);
    }
  }

  function openModal(open) {
    const modal = $('modal-offre');
    modal.hidden = !open;
    if (open) {
      $('form-offre').reset();
      $('form-offre').elements.namedItem('titre').focus();
    }
  }

  async function onCreateOffre(e) {
    e.preventDefault();
    const form = e.currentTarget;
    const val = (name) => form.elements.namedItem(name).value.trim();
    const liste = (name) => val(name).split(',').map((s) => s.trim()).filter(Boolean);

    const payload = {
      titre: val('titre'),
      type: val('type'),
      lieu: val('lieu'),
      duree: val('duree'),
      limite: val('limite') || null,
      etablissements: liste('etablissements'),
      competences: liste('competences'),
      description: val('description'),
    };
    if (!payload.etablissements.length || !payload.competences.length) {
      toast('Renseignez au moins un établissement et une compétence.', 'error');
      return;
    }

    const btn = $('btn-save-offre');
    setBusy(btn, true, 'Publication…');
    try {
      const offre = await api.createOffre(payload);
      state.offres.unshift(offre);
      openModal(false);
      fillEtablissements();
      render();
      toast('Offre publiée.', 'success');
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(btn, false);
    }
  }
})();
