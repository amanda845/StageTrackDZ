/* DZ-StageTrack — socle commun : configuration, API, session, mise en page.
 * Script classique (pas de module ES) : fonctionne aussi en ouvrant les fichiers directement.
 */
(function (global) {
  'use strict';

  /* ---------- Configuration ---------- */
  const CONFIG = {
    // URL de base de l'API backend, ex. 'https://dz-stagetrack-api.onrender.com/api'.
    // Laisser vide pour le mode démo : données locales dans le navigateur, aucun serveur requis.
    API_BASE_URL: '',
    // Au-delà de ce délai, on prévient que le serveur gratuit (Render) est en train de se réveiller.
    SLOW_REQUEST_MS: 4000,
    DEMO_LATENCY_MS: 250,
  };

  // Cycle de candidature strict : une étape à la fois, la décision se prend à la dernière.
  const STAGES = ['Reçue', 'Présélection', 'Entretien', 'Décision finale'];
  const SESSION_KEY = 'dz.session';
  const DEMO_DB_KEY = 'dz.demo.db';

  /* ---------- Stockage local tolérant aux erreurs (navigation privée, stockage bloqué) ---------- */
  const storage = {
    get(key) {
      try {
        const raw = localStorage.getItem(key);
        return raw ? JSON.parse(raw) : null;
      } catch (e) {
        return null;
      }
    },
    set(key, value) {
      try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* stockage indisponible */ }
    },
    remove(key) {
      try { localStorage.removeItem(key); } catch (e) { /* ignoré */ }
    },
  };

  const session = {
    get: () => storage.get(SESSION_KEY),
    set: (value) => storage.set(SESSION_KEY, value),
    clear: () => storage.remove(SESSION_KEY),
  };

  /* ---------- Utilitaires ---------- */
  function esc(value) {
    return String(value ?? '').replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    }[c]));
  }

  function formatDate(iso) {
    if (!iso) return '—';
    return new Date(iso).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' });
  }

  function delay(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  function setBusy(button, busy, text) {
    if (!button) return;
    if (busy) {
      button.dataset.label = button.textContent;
      button.textContent = text || '…';
      button.disabled = true;
      button.setAttribute('aria-busy', 'true');
    } else {
      button.textContent = button.dataset.label || button.textContent;
      button.disabled = false;
      button.removeAttribute('aria-busy');
    }
  }

  function toast(message, type) {
    let zone = document.getElementById('toast-zone');
    if (!zone) {
      zone = document.createElement('div');
      zone.id = 'toast-zone';
      zone.className = 'toast-zone';
      zone.setAttribute('role', 'status');
      zone.setAttribute('aria-live', 'polite');
      document.body.appendChild(zone);
    }
    const el = document.createElement('div');
    el.className = 'toast' + (type === 'error' ? ' toast-error' : type === 'success' ? ' toast-success' : '');
    el.textContent = message;
    zone.appendChild(el);
    setTimeout(() => el.remove(), 4500);
  }

  /* ---------- Métier : score de matching, cycle de candidature, composants ---------- */

  // Score = part des compétences requises par l'offre que l'étudiant possède. Le détail est affiché.
  function matching(offre, competencesEtudiant) {
    const requises = offre.competences || [];
    const possedees = new Set((competencesEtudiant || []).map((c) => c.toLowerCase()));
    const obtenues = requises.filter((c) => possedees.has(c.toLowerCase()));
    const manquantes = requises.filter((c) => !possedees.has(c.toLowerCase()));
    const score = requises.length ? Math.round((obtenues.length / requises.length) * 100) : 0;
    return { score, obtenues, manquantes };
  }

  function stepperHTML(c) {
    const derniere = STAGES.length - 1;
    const items = STAGES.map((label, i) => {
      let etat = i < c.etape ? 'done' : i === c.etape ? 'current' : 'todo';
      let libelle = label;
      let icone = etat === 'done' ? 'check' : etat === 'current' ? 'radio_button_checked' : 'radio_button_unchecked';
      let cercle = etat === 'done'
        ? 'bg-light-primary text-light-on-primary'
        : etat === 'current'
          ? 'bg-light-primary-container text-light-on-primary-container ring-2 ring-light-primary'
          : 'bg-light-surface-container text-light-on-surface-variant';
      if (i === derniere && c.decision) {
        const ok = c.decision === 'ACCEPTEE';
        libelle = ok ? 'Acceptée' : 'Refusée';
        icone = ok ? 'check_circle' : 'cancel';
        cercle = ok ? 'bg-success text-on-success' : 'bg-light-error text-light-on-error';
        etat = 'done';
      }
      return `<li class="flex flex-col items-center gap-1.5 text-center"${etat === 'current' ? ' aria-current="step"' : ''}>
        <span class="w-8 h-8 rounded-full flex items-center justify-center ${cercle}">
          <span class="material-symbols-outlined text-[18px]" aria-hidden="true">${icone}</span>
        </span>
        <span class="font-label text-label-md leading-tight ${etat === 'todo' ? 'text-light-on-surface-variant' : 'text-light-on-surface'}">${esc(libelle)}</span>
      </li>`;
    }).join('');
    return `<ol class="grid grid-cols-4 gap-2" aria-label="Progression de la candidature">${items}</ol>`;
  }

  function statutHTML(c) {
    if (c.decision === 'ACCEPTEE') return '<span class="badge badge-ok">Acceptée</span>';
    if (c.decision === 'REFUSEE') return '<span class="badge badge-ko">Refusée</span>';
    if (c.etape >= STAGES.length - 1) return '<span class="badge badge-wait">Décision en attente</span>';
    return `<span class="badge">Étape : ${esc(STAGES[c.etape])}</span>`;
  }

  function kpiHTML(k) {
    return `<div class="card flex flex-col gap-2">
      <div class="flex items-center gap-2 text-light-on-surface-variant">
        <span class="material-symbols-outlined text-[20px] text-light-primary" aria-hidden="true">${esc(k.icon)}</span>
        <span class="font-label text-label-md">${esc(k.label)}</span>
      </div>
      <span class="font-headline text-headline-lg text-light-on-surface">${esc(k.value)}</span>
    </div>`;
  }

  /* ---------- Mise en page (en-tête + garde de session) ---------- */
  const NAV = {
    STUDENT: [
      { key: 'tableau', label: 'Tableau de bord', href: 'tableau-de-bord.html', icon: 'dashboard' },
      { key: 'offres', label: 'Offres', href: 'offres.html', icon: 'work' },
      { key: 'candidatures', label: 'Mes candidatures', href: 'candidatures.html', icon: 'assignment' },
    ],
    COMPANY: [
      { key: 'tableau', label: 'Tableau de bord', href: 'tableau-de-bord.html', icon: 'dashboard' },
      { key: 'offres', label: 'Mes offres', href: 'offres.html', icon: 'work' },
      { key: 'candidatures', label: 'Candidatures reçues', href: 'candidatures.html', icon: 'groups' },
    ],
  };

  function mountLayout(activeKey) {
    const current = session.get();
    if (!current || !current.token || !current.user) {
      location.replace('index.html');
      return null;
    }
    const { user } = current;
    const host = document.getElementById('app-header');
    if (host) {
      const links = (NAV[user.role] || NAV.STUDENT).map((item) => {
        const active = item.key === activeKey;
        return `<a href="${item.href}" class="nav-link${active ? ' is-active' : ''}"${active ? ' aria-current="page"' : ''}>
          <span class="material-symbols-outlined text-[18px]" aria-hidden="true">${item.icon}</span>
          <span>${esc(item.label)}</span>
        </a>`;
      }).join('');

      host.innerHTML = `<header class="sticky top-0 z-30 bg-light-surface-container-lowest border-b border-light-outline-variant">
        <div class="max-w-6xl mx-auto px-4 lg:px-6 h-16 flex items-center gap-4">
          <a href="tableau-de-bord.html" class="flex items-center gap-2 shrink-0">
            <span class="w-8 h-8 rounded bg-light-primary text-light-on-primary flex items-center justify-center">
              <span class="material-symbols-outlined text-[20px]" aria-hidden="true">school</span>
            </span>
            <span class="font-headline font-semibold text-light-on-surface hidden sm:block">DZ-StageTrack</span>
          </a>
          <nav class="flex items-center gap-1 overflow-x-auto" aria-label="Navigation principale">${links}</nav>
          <div class="ml-auto flex items-center gap-3 shrink-0">
            <div class="hidden md:block text-right">
              <div class="font-label text-label-md text-light-on-surface">${esc(user.name)}</div>
              <div class="font-body text-body-sm text-light-on-surface-variant">${user.role === 'COMPANY' ? 'Entreprise' : 'Étudiant'}</div>
            </div>
            <button id="logout-btn" type="button" class="btn-ghost" title="Se déconnecter">
              <span class="material-symbols-outlined text-[20px]" aria-hidden="true">logout</span>
              <span class="hidden sm:inline">Déconnexion</span>
            </button>
          </div>
        </div>
      </header>`;

      document.getElementById('logout-btn').addEventListener('click', () => {
        session.clear();
        location.replace('index.html');
      });
    }
    return current;
  }

  /* ---------- Mode démo : base locale qui reproduit le contrat de l'API ---------- */
  const clone = (value) => JSON.parse(JSON.stringify(value));

  // Données de démonstration. Les mots de passe sont en clair : uniquement pour la démo locale.
  const SEED = {
    users: [
      {
        id: 'u-etudiant', role: 'STUDENT', name: 'Yacine Mansouri', email: 'y.mansouri@esi.dz',
        password: 'DemoEtudiant2026!', etablissement: 'ESI Alger',
        competences: ['Python', 'SQL', 'React', 'Docker', 'Git'],
      },
      {
        id: 'u-entreprise', role: 'COMPANY', name: 'Yassir Algérie', email: 'rh@yassir.dz',
        password: 'DemoEntreprise2026!', etablissement: null, competences: [],
      },
    ],
    offres: [
      {
        id: 'o1', entrepriseId: 'u-entreprise', entreprise: 'Yassir Algérie', titre: 'Stage développeur full-stack',
        lieu: 'Alger', type: 'Stage', duree: '6 mois', etablissements: ['ESI Alger', 'USTHB'],
        competences: ['React', 'Node.js', 'SQL', 'Docker'], limite: '2027-01-31',
        description: 'Participez au développement de nos interfaces web et de nos services internes.',
      },
      {
        id: 'o2', entrepriseId: 'u-entreprise', entreprise: 'Yassir Algérie', titre: 'PFE data engineering',
        lieu: 'Alger', type: 'PFE', duree: '5 mois', etablissements: ['ESI Alger', 'ENSIA'],
        competences: ['Python', 'SQL', 'Airflow', 'Docker'], limite: '2027-02-15',
        description: 'Conception de pipelines de données pour le suivi des courses et des paiements.',
      },
      {
        id: 'o3', entrepriseId: 'u-externe', entreprise: 'Condor Electronics', titre: 'PFE ingénieur logiciel mobile',
        lieu: 'Sétif', type: 'PFE', duree: '5 mois', etablissements: ['ESI Alger', 'ENP'],
        competences: ['Flutter', 'Dart', 'Git'], limite: '2027-03-01',
        description: 'Développement d\'applications mobiles embarquées pour la gestion industrielle.',
      },
      {
        id: 'o4', entrepriseId: 'u-externe', entreprise: 'Condor Electronics', titre: 'Stage analyste BI',
        lieu: 'Oran', type: 'Stage', duree: '3 mois', etablissements: ['Université d\'Oran 1'],
        competences: ['SQL', 'Power BI', 'Python'], limite: '2027-01-15',
        description: 'Construction de tableaux de bord pour les équipes commerciales.',
      },
    ],
    candidatures: [
      { id: 'c1', offreId: 'o1', etudiantId: 'u-etudiant', etape: 2, decision: null, creeLe: '2026-11-18T09:00:00Z' },
      { id: 'c2', offreId: 'o4', etudiantId: 'u-etudiant', etape: 0, decision: null, creeLe: '2026-12-03T10:30:00Z' },
    ],
  };

  let demoDb = null;

  function loadDemoDb() {
    if (demoDb) return demoDb;
    const stored = storage.get(DEMO_DB_KEY);
    demoDb = stored && stored.users && stored.offres && stored.candidatures ? stored : clone(SEED);
    return demoDb;
  }

  function saveDemoDb() {
    storage.set(DEMO_DB_KEY, demoDb);
  }

  function fail(message, status) {
    const err = new Error(message);
    err.status = status;
    throw err;
  }

  function newId(prefix) {
    return prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }

  function publicUser(u) {
    return {
      id: u.id, role: u.role, name: u.name, email: u.email,
      etablissement: u.etablissement, competences: u.competences,
    };
  }

  function enrichCandidature(db, c) {
    const offre = db.offres.find((o) => o.id === c.offreId) || null;
    const etudiant = db.users.find((u) => u.id === c.etudiantId);
    return { ...c, offre, etudiant: etudiant ? publicUser(etudiant) : null };
  }

  function appliquerCycle(c, action) {
    const derniere = STAGES.length - 1;
    if (c.decision) fail('Cette candidature est déjà clôturée.', 409);
    if (action === 'AVANCER') {
      if (c.etape >= derniere) fail('La décision finale doit être prise (acceptation ou refus).', 409);
      c.etape += 1;
    } else if (action === 'ACCEPTER' || action === 'REFUSER') {
      if (c.etape !== derniere) fail('La décision ne peut être prise qu\'à l\'étape finale.', 409);
      c.decision = action === 'ACCEPTER' ? 'ACCEPTEE' : 'REFUSEE';
    } else {
      fail('Action inconnue.', 400);
    }
  }

  function demoCall(method, path, body, token) {
    const db = loadDemoDb();
    const u = token ? db.users.find((x) => 'demo-' + x.id === token) : null;
    let m;

    if (method === 'POST' && path === '/auth/login') {
      const found = db.users.find((x) => x.email === body.email && x.password === body.password);
      if (!found) fail('E-mail ou mot de passe incorrect.', 401);
      return { token: 'demo-' + found.id, user: publicUser(found) };
    }

    if (method === 'POST' && path === '/auth/register') {
      if (db.users.some((x) => x.email === body.email)) fail('Un compte existe déjà avec cette adresse e-mail.', 409);
      const created = {
        id: newId('u'), role: body.role === 'COMPANY' ? 'COMPANY' : 'STUDENT',
        name: body.name, email: body.email, password: body.password, etablissement: null, competences: [],
      };
      db.users.push(created);
      saveDemoDb();
      return { token: 'demo-' + created.id, user: publicUser(created) };
    }

    if (!u) fail('Session expirée, veuillez vous reconnecter.', 401);

    if (method === 'GET' && path === '/offres') return db.offres;

    if (method === 'POST' && path === '/offres') {
      if (u.role !== 'COMPANY') fail('Action réservée aux entreprises.', 403);
      const offre = {
        id: newId('o'), entrepriseId: u.id, entreprise: u.name, titre: body.titre, lieu: body.lieu,
        type: body.type, duree: body.duree, etablissements: body.etablissements,
        competences: body.competences, limite: body.limite, description: body.description,
      };
      db.offres.unshift(offre);
      saveDemoDb();
      return offre;
    }

    if (method === 'GET' && path === '/candidatures') {
      const mesOffres = new Set(db.offres.filter((o) => o.entrepriseId === u.id).map((o) => o.id));
      const visibles = u.role === 'STUDENT'
        ? db.candidatures.filter((c) => c.etudiantId === u.id)
        : db.candidatures.filter((c) => mesOffres.has(c.offreId));
      return visibles.map((c) => enrichCandidature(db, c));
    }

    if (method === 'POST' && (m = path.match(/^\/offres\/([^/]+)\/candidatures$/))) {
      if (u.role !== 'STUDENT') fail('Action réservée aux étudiants.', 403);
      const offre = db.offres.find((o) => o.id === m[1]);
      if (!offre) fail('Offre introuvable.', 404);
      if (db.candidatures.some((c) => c.offreId === offre.id && c.etudiantId === u.id)) {
        fail('Vous avez déjà postulé à cette offre.', 409);
      }
      const created = { id: newId('c'), offreId: offre.id, etudiantId: u.id, etape: 0, decision: null, creeLe: new Date().toISOString() };
      db.candidatures.unshift(created);
      saveDemoDb();
      return enrichCandidature(db, created);
    }

    if (method === 'PATCH' && (m = path.match(/^\/candidatures\/([^/]+)$/))) {
      const c = db.candidatures.find((x) => x.id === m[1]);
      if (!c) fail('Candidature introuvable.', 404);
      const offre = db.offres.find((o) => o.id === c.offreId);
      if (u.role !== 'COMPANY' || !offre || offre.entrepriseId !== u.id) fail('Action non autorisée.', 403);
      appliquerCycle(c, body.action);
      saveDemoDb();
      return enrichCandidature(db, c);
    }

    fail('Route inconnue en mode démo : ' + method + ' ' + path, 404);
  }

  /* ---------- Appels API (réels si API_BASE_URL est renseignée, sinon démo) ---------- */
  async function request(method, path, body) {
    const current = session.get();
    const token = current && current.token ? current.token : null;

    if (!CONFIG.API_BASE_URL) {
      await delay(CONFIG.DEMO_LATENCY_MS);
      return clone(demoCall(method, path, body, token));
    }

    const slow = setTimeout(
      () => toast('Le serveur se réveille (environ 30 s), merci de patienter…', 'info'),
      CONFIG.SLOW_REQUEST_MS,
    );
    let res;
    try {
      res = await fetch(CONFIG.API_BASE_URL + path, {
        method,
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: 'Bearer ' + token } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
      });
    } catch (e) {
      throw new Error('Impossible de joindre le serveur. Vérifiez votre connexion.');
    } finally {
      clearTimeout(slow);
    }

    const data = await res.json().catch(() => ({}));
    if (res.status === 401 && token && path !== '/auth/login') {
      session.clear();
      location.replace('index.html');
    }
    if (!res.ok) throw new Error(data.message || `Une erreur est survenue (HTTP ${res.status}).`);
    return data;
  }

  const api = {
    login: (email, password) => request('POST', '/auth/login', { email, password }),
    register: (payload) => request('POST', '/auth/register', payload),
    getOffres: () => request('GET', '/offres'),
    createOffre: (payload) => request('POST', '/offres', payload),
    getCandidatures: () => request('GET', '/candidatures'),
    postuler: (offreId) => request('POST', `/offres/${encodeURIComponent(offreId)}/candidatures`),
    actionCandidature: (id, action) => request('PATCH', `/candidatures/${encodeURIComponent(id)}`, { action }),
  };

  global.DZ = {
    CONFIG,
    STAGES,
    api,
    session,
    mountLayout,
    toast,
    setBusy,
    esc,
    formatDate,
    matching,
    stepperHTML,
    statutHTML,
    kpiHTML,
  };
})(window);
