/* DZ-StageTrack — page Connexion / Inscription */
(function () {
  'use strict';

  const DZ = window.DZ;
  const $ = (id) => document.getElementById(id);

  // Comptes de démonstration (mode démo uniquement).
  const DEMO_ACCOUNTS = {
    student: { email: 'y.mansouri@esi.dz', password: 'DemoEtudiant2026!' },
    company: { email: 'rh@yassir.dz', password: 'DemoEntreprise2026!' },
  };

  document.addEventListener('DOMContentLoaded', () => {
    if (DZ.session.get() && DZ.session.get().token) {
      location.replace('tableau-de-bord.html');
      return;
    }

    const tabs = Array.from(document.querySelectorAll('[role="tab"]'));
    tabs.forEach((tab, index) => {
      tab.addEventListener('click', () => switchTab(tab.dataset.tab));
      // Navigation au clavier entre onglets (motif WAI-ARIA « tabs »).
      tab.addEventListener('keydown', (e) => {
        if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
        const step = e.key === 'ArrowRight' ? 1 : tabs.length - 1;
        const next = tabs[(index + step) % tabs.length];
        next.focus();
        switchTab(next.dataset.tab);
      });
    });

    document.querySelectorAll('input[name="role"]').forEach((radio) => {
      radio.addEventListener('change', updateNameLabel);
    });
    document.querySelectorAll('[data-demo]').forEach((btn) => {
      btn.addEventListener('click', () => fillDemo(btn.dataset.demo));
    });
    document.querySelectorAll('[data-toggle-password]').forEach((btn) => {
      btn.addEventListener('click', () => togglePassword(btn));
    });

    $('form-login').addEventListener('submit', onLogin);
    $('form-register').addEventListener('submit', onRegister);

    // Les comptes de démo n'existent qu'en mode démo.
    $('demo-block').hidden = Boolean(DZ.CONFIG.API_BASE_URL);

    if (new URLSearchParams(location.search).get('mode') === 'register') switchTab('register');
  });

  function switchTab(name) {
    const isLogin = name === 'login';
    $('panel-login').hidden = !isLogin;
    $('panel-register').hidden = isLogin;
    [['tab-login', isLogin], ['tab-register', !isLogin]].forEach(([id, active]) => {
      const tab = $(id);
      tab.setAttribute('aria-selected', String(active));
      tab.tabIndex = active ? 0 : -1;
      tab.classList.toggle('is-active', active);
    });
    clearErrors();
  }

  function updateNameLabel() {
    const company = document.querySelector('input[name="role"]:checked').value === 'COMPANY';
    $('register-name-label').textContent = company ? "Nom de l'entreprise" : 'Nom complet';
    $('register-name').placeholder = company ? 'Ex. Yassir Algérie' : 'Ex. Yacine Mansouri';
  }

  function fillDemo(kind) {
    const account = DEMO_ACCOUNTS[kind];
    if (!account) return;
    $('login-email').value = account.email;
    $('login-password').value = account.password;
    clearErrors();
  }

  function togglePassword(btn) {
    const input = document.getElementById(btn.dataset.togglePassword);
    const reveal = input.type === 'password';
    input.type = reveal ? 'text' : 'password';
    btn.setAttribute('aria-pressed', String(reveal));
    btn.setAttribute('aria-label', reveal ? 'Masquer le mot de passe' : 'Afficher le mot de passe');
    btn.querySelector('.material-symbols-outlined').textContent = reveal ? 'visibility_off' : 'visibility';
  }

  function showError(id, message) {
    const el = $(id);
    el.textContent = message;
    el.hidden = false;
  }

  function clearErrors() {
    ['login-error', 'register-error'].forEach((id) => {
      const el = $(id);
      el.hidden = true;
      el.textContent = '';
    });
  }

  async function onLogin(e) {
    e.preventDefault();
    clearErrors();
    const fields = e.currentTarget.elements;
    const btn = $('login-submit');
    DZ.setBusy(btn, true, 'Connexion…');
    try {
      const { token, user } = await DZ.api.login(
        fields.namedItem('email').value.trim(),
        fields.namedItem('password').value,
      );
      DZ.session.set({ token, user });
      location.replace('tableau-de-bord.html');
    } catch (err) {
      showError('login-error', err.message);
      DZ.setBusy(btn, false);
    }
  }

  async function onRegister(e) {
    e.preventDefault();
    clearErrors();
    const fields = e.currentTarget.elements;
    const btn = $('register-submit');
    const payload = {
      role: document.querySelector('input[name="role"]:checked').value,
      name: fields.namedItem('name').value.trim(),
      email: fields.namedItem('email').value.trim(),
      password: fields.namedItem('password').value,
    };
    DZ.setBusy(btn, true, 'Création du compte…');
    try {
      const { token, user } = await DZ.api.register(payload);
      DZ.session.set({ token, user });
      location.replace('tableau-de-bord.html');
    } catch (err) {
      showError('register-error', err.message);
      DZ.setBusy(btn, false);
    }
  }
})();
