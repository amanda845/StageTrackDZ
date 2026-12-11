/* DZ-StageTrack — tableau de bord (étudiant ou entreprise selon le rôle) */
(function () {
  'use strict';

  const { api, mountLayout, toast, esc, matching, stepperHTML, statutHTML, kpiHTML } = window.DZ;
  const $ = (id) => document.getElementById(id);

  document.addEventListener('DOMContentLoaded', async () => {
    const s = mountLayout('tableau');
    if (!s) return;
    const { user } = s;
    const isCompany = user.role === 'COMPANY';

    $('greeting').textContent = `Bonjour, ${user.name}`;
    $('sub').textContent = isCompany
      ? 'Suivez vos offres et les candidatures reçues.'
      : 'Suivez vos candidatures et les offres qui correspondent à votre profil.';
    $('cta').textContent = isCompany ? 'Publier une offre' : 'Parcourir les offres';
    $('cta').href = isCompany ? 'offres.html?new=1' : 'offres.html';

    try {
      const [offres, candidatures] = await Promise.all([api.getOffres(), api.getCandidatures()]);
      const enCours = candidatures.filter((c) => !c.decision).length;
      const acceptees = candidatures.filter((c) => c.decision === 'ACCEPTEE').length;

      let kpis;
      if (isCompany) {
        const mesOffres = offres.filter((o) => o.entrepriseId === user.id);
        kpis = [
          { label: 'Offres publiées', value: mesOffres.length, icon: 'work' },
          { label: 'Candidatures reçues', value: candidatures.length, icon: 'groups' },
          { label: 'À traiter', value: enCours, icon: 'pending_actions' },
          { label: 'Acceptées', value: acceptees, icon: 'verified' },
        ];
      } else {
        const compatibles = offres.filter((o) => matching(o, user.competences).score >= 70).length;
        kpis = [
          { label: 'Candidatures', value: candidatures.length, icon: 'assignment' },
          { label: 'En cours', value: enCours, icon: 'hourglass_top' },
          { label: 'Acceptées', value: acceptees, icon: 'verified' },
          { label: 'Offres compatibles (≥ 70 %)', value: compatibles, icon: 'analytics' },
        ];
      }
      $('kpis').innerHTML = kpis.map(kpiHTML).join('');

      const recentes = candidatures.slice(0, 3);
      $('recent').innerHTML = recentes.length
        ? recentes.map((c) => recentHTML(c, isCompany)).join('')
        : '<div class="empty lg:col-span-3">Aucune activité pour le moment.</div>';
    } catch (err) {
      toast(err.message, 'error');
      $('recent').innerHTML = `<div class="alert alert-error lg:col-span-3">${esc(err.message)}</div>`;
    }
  });

  function recentHTML(c, isCompany) {
    const titre = c.offre ? c.offre.titre : 'Offre supprimée';
    const qui = isCompany
      ? (c.etudiant ? c.etudiant.name : 'Candidat')
      : (c.offre ? c.offre.entreprise : '');
    return `<article class="card flex flex-col gap-4">
      <div class="flex flex-col gap-1">
        <h3 class="font-title text-title-md text-light-on-surface">${esc(titre)}</h3>
        <p class="font-body text-body-sm text-light-on-surface-variant">${esc(qui)}</p>
      </div>
      ${stepperHTML(c)}
      <div>${statutHTML(c)}</div>
    </article>`;
  }
})();
