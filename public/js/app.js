/* ===================================================================
   CareTrack Clinic MRMS - frontend application
   Vanilla JS single-page app. Handles auth, routing, RBAC-aware UI,
   internationalisation (EN/RU/UZ) and CRUD for doctors, patients and
   diagnoses.
   =================================================================== */
(function () {
  'use strict';

  /* ----------------------------- state ----------------------------- */
  const state = {
    user: null,
    view: 'dashboard',
    titleKey: 'title.dashboard',
    render: null,
    doctorsCache: [],
    patientsCache: [],
  };

  const SEVERITIES = ['Mild', 'Moderate', 'Severe', 'Critical'];
  const DEPARTMENTS = ['General Practice', 'Cardiology', 'Neurology', 'Dermatology', 'Orthopedics', 'Emergency Service'];
  const PATIENT_STATUSES = ['Under treatment', 'Under observation', 'Recovered', 'Critical'];

  /* ----------------------------- i18n shortcuts ----------------------------- */
  const t = (key, vars, fallback) => window.i18n.t(key, vars, fallback);
  const tSeverity = (s) => (s ? t('severity.' + s, null, s) : '');
  const tGender = (g) => (g ? t('gender.' + g, null, g) : '');
  const tDept = (d) => (d ? t('dept.' + d, null, d) : '');
  const tStatus = (s) => (s ? t('pstatus.' + s, null, s) : '');

  /* --------------------------- permissions --------------------------- */
  // Mirrors the backend RBAC so the UI only shows allowed actions.
  const PERMS = {
    'doctor:create': ['admin'],
    'doctor:edit': ['admin'],
    'doctor:delete': ['admin'],
    'patient:create': ['admin', 'receptionist'],
    'patient:edit': ['admin', 'clinician', 'doctor', 'patient'],
    'patient:delete': ['admin'],
    'patient:profile': ['admin', 'clinician', 'doctor', 'patient'],
    'disease:view': ['admin', 'clinician', 'doctor', 'patient'],
    'disease:create': ['admin', 'clinician', 'doctor'],
    'disease:edit': ['admin', 'clinician', 'doctor'],
    'disease:delete': ['admin'],
    'referral:view': ['admin', 'clinician', 'doctor', 'receptionist', 'patient'],
    'referral:create': ['admin', 'clinician', 'doctor'],
    'referral:edit': ['admin', 'clinician', 'doctor'],
    'referral:delete': ['admin'],
    'user:view': ['admin'],
    'user:create': ['admin'],
    'user:edit': ['admin'],
    'user:delete': ['admin'],
  };
  function can(action) {
    const roles = PERMS[action];
    return state.user && roles && roles.includes(state.user.role);
  }

  /* ------------------------------ dom -------------------------------- */
  const $ = (sel) => document.querySelector(sel);
  const loginView = $('#login-view');
  const appView = $('#app-view');
  const content = $('#content');
  const pageTitle = $('#page-title');

  /* ----------------------------- helpers ----------------------------- */
  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function initials(name) {
    return String(name || '?').trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase();
  }
  function fmtDate(d) {
    if (!d) return '—';
    const date = new Date(d);
    if (isNaN(date)) return d;
    return `${date.getMonth() + 1}/${date.getDate()}/${date.getFullYear()}`;
  }
  function fmtVisitTime(str) {
    if (!str) return '—';
    const lang = window.i18n.getLang();
    if (lang === 'en') return str;
    const maps = {
      uz: {
        'Mon': 'Dush', 'Tue': 'Sesh', 'Wed': 'Chor', 'Thu': 'Pay', 'Fri': 'Jum', 'Sat': 'Shan', 'Sun': 'Yak',
        'Daily': 'Har kuni'
      },
      ru: {
        'Mon': 'Пн', 'Tue': 'Вт', 'Wed': 'Ср', 'Thu': 'Чт', 'Fri': 'Пт', 'Sat': 'Сб', 'Sun': 'Вс',
        'Daily': 'Ежедневно'
      }
    };
    const dict = maps[lang];
    if (!dict) return str;
    let out = str;
    for (const [eng, loc] of Object.entries(dict)) {
      out = out.replace(new RegExp(eng, 'g'), loc);
    }
    return out;
  }
  function age(dob) {
    if (!dob) return '';
    const diff = Date.now() - new Date(dob).getTime();
    return Math.floor(diff / (365.25 * 24 * 3600 * 1000));
  }
  function severityBadge(sev) {
    if (!sev) return '<span class="badge badge-gray">—</span>';
    const cls = { Mild: 'badge-mild', Moderate: 'badge-moderate', Severe: 'badge-severe', Critical: 'badge-critical' }[sev] || 'badge-gray';
    return `<span class="badge ${cls}">${escapeHtml(tSeverity(sev))}</span>`;
  }
  function statusBadge(s) {
    if (!s) return '<span class="badge badge-gray">—</span>';
    const cls = {
      'Under treatment': 'badge-blue',
      'Under observation': 'badge-moderate',
      'Recovered': 'badge-mild',
      'Critical': 'badge-critical',
    }[s] || 'badge-gray';
    return `<span class="badge ${cls}">${escapeHtml(tStatus(s))}</span>`;
  }
  function spinner() { return '<div class="loader"><div class="spinner"></div></div>'; }
  function emptyState(text) {
    return `<div class="empty"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg><p>${escapeHtml(text)}</p></div>`;
  }

  /* ------------------------------ toast ------------------------------ */
  function toast(message, type = 'success') {
    const root = $('#toast-root');
    const el = document.createElement('div');
    el.className = 'toast ' + type;
    el.textContent = message;
    root.appendChild(el);
    setTimeout(() => {
      el.style.transition = 'opacity .3s, transform .3s';
      el.style.opacity = '0';
      el.style.transform = 'translateX(20px)';
      setTimeout(() => el.remove(), 300);
    }, 3000);
  }

  /* ------------------------------ modal ------------------------------ */
  function openModal(title, bodyHtml, onMount) {
    $('#modal-title').textContent = title;
    $('#modal-body').innerHTML = bodyHtml;
    $('#modal-root').hidden = false;
    if (onMount) onMount($('#modal-body'));
  }
  function closeModal() {
    $('#modal-root').hidden = true;
    $('#modal-body').innerHTML = '';
  }
  $('#modal-close').addEventListener('click', closeModal);
  $('#modal-backdrop').addEventListener('click', closeModal);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeModal(); });

  function confirmDialog(message, onConfirm) {
    openModal(t('common.confirm_title'), `
      <p style="font-size:14px;margin-bottom:20px;color:var(--text-muted)">${escapeHtml(message)}</p>
      <div class="modal-actions">
        <button class="btn btn-ghost" data-act="cancel">${t('common.cancel')}</button>
        <button class="btn btn-danger" data-act="ok">${t('common.delete')}</button>
      </div>`, (body) => {
      body.querySelector('[data-act="cancel"]').onclick = closeModal;
      body.querySelector('[data-act="ok"]').onclick = async () => { closeModal(); await onConfirm(); };
    });
  }

  /* =============================== AUTH =============================== */
  const loginForm = $('#login-form');
  const loginError = $('#login-error');

  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    loginError.hidden = true;
    const btn = loginForm.querySelector('button[type="submit"]');
    btn.disabled = true; btn.textContent = t('login.signingin');
    try {
      const { token, user } = await api.login($('#username').value.trim(), $('#password').value);
      api.setSession(token, user);
      state.user = user;
      enterApp();
    } catch (err) {
      loginError.textContent = err.status === 401 ? t('login.invalid') : err.message;
      loginError.hidden = false;
    } finally {
      btn.disabled = false; btn.textContent = t('login.signin');
    }
  });

  document.querySelectorAll('.hint-chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      $('#username').value = chip.dataset.u;
      $('#password').value = chip.dataset.p;
    });
  });

  $('#logout-btn').addEventListener('click', () => {
    api.clearSession();
    state.user = null;
    appView.hidden = true;
    loginView.hidden = false;
    loginForm.reset();
  });

  window.addEventListener('auth:expired', () => {
    toast(t('auth.expired'), 'error');
    state.user = null;
    appView.hidden = true;
    loginView.hidden = false;
  });

  async function applyRoleVisibility() {
    document.querySelectorAll('.nav-link[data-roles]').forEach((link) => {
      const roles = link.dataset.roles.split(',');
      link.style.display = roles.includes(state.user.role) ? '' : 'none';
    });
    $('#user-name').textContent = state.user.name;
    $('#user-role').textContent = t('role.' + state.user.role, null, state.user.role);
    
    const avatarEl = $('#user-avatar');
    if (state.user.role === 'doctor' && state.user.doctorId) {
      try {
        const d = await api.get('/doctors/' + state.user.doctorId);
        if (d && d.image) {
          avatarEl.innerHTML = `<img src="${d.image}" style="width: 100%; height: 100%; border-radius: 50%; object-fit: cover;" />`;
          avatarEl.textContent = '';
          return;
        }
      } catch (err) {}
    }
    avatarEl.innerHTML = '';
    avatarEl.textContent = initials(state.user.name);
  }

  async function enterApp() {
    loginView.hidden = true;
    appView.hidden = false;
    await applyRoleVisibility();
    const initial = (location.hash || '#dashboard').slice(1);
    navigate(initial.startsWith('patient/') ? initial : (isViewAllowed(initial) ? initial : 'dashboard'));
  }

  function isViewAllowed(view) {
    if (view === 'diseases') return can('disease:view');
    if (view === 'referrals') return can('referral:view');
    if (view === 'users') return can('user:view');
    if (view === 'profile') return state.user && (state.user.role === 'doctor' || state.user.role === 'patient');
    if (view === 'patients') return state.user && state.user.role !== 'patient';
    return ['dashboard', 'doctors'].includes(view);
  }

  /* ============================== ROUTER ============================== */
  document.querySelectorAll('.nav-link').forEach((link) => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      navigate(link.dataset.view);
      closeSidebar();
    });
  });

  function setActiveNav(view) {
    document.querySelectorAll('.nav-link').forEach((l) => {
      l.classList.toggle('active', l.dataset.view === view);
    });
  }

  function navigate(route) {
    // route can be "dashboard" or "patient/<id>"
    if (route.startsWith('patient/')) {
      const id = route.split('/')[1];
      location.hash = '#patient/' + id;
      setActiveNav('patients');
      state.view = route;
      state.titleKey = 'title.profile';
      pageTitle.textContent = t('title.profile');
      state.render = () => renderPatientProfileDetail(id);
      state.render();
      return;
    }
    if (!isViewAllowed(route)) route = 'dashboard';
    state.view = route;
    location.hash = '#' + route;
    setActiveNav(route);
    state.titleKey = 'title.' + (route === 'profile' ? 'my_profile' : route);
    pageTitle.textContent = t(state.titleKey);
    const map = { dashboard: renderDashboard, doctors: renderDoctors, patients: renderPatients, diseases: renderDiseases, referrals: renderReferrals, users: renderUsers, profile: state.user?.role === 'patient' ? renderPatientProfile : renderDoctorProfile };
    state.render = map[route];
    state.render();
  }

  window.addEventListener('hashchange', () => {
    if (!state.user) return;
    const route = location.hash.slice(1);
    if (route && route !== state.view) {
      navigate(route);
    }
  });

  /* ============================ DASHBOARD ============================ */
  async function renderDashboard() {
    content.innerHTML = spinner();
    try {
      const s = await api.get('/stats');
      const maxDept = Math.max(1, ...Object.values(s.byDepartment));
      const deptBars = Object.entries(s.byDepartment).map(([dept, n]) => `
        <div class="bar-row">
          <span class="bar-label">${escapeHtml(tDept(dept))}</span>
          <div class="bar-track"><div class="bar-fill" style="width:${(n / maxDept) * 100}%"></div></div>
          <span class="bar-val">${n}</span>
        </div>`).join('') || emptyState(t('dash.no_departments'));

      const sevValues = Object.values(s.bySeverity);
      const maxSev = Math.max(1, ...(sevValues.length ? sevValues : [1]));
      const sevRows = SEVERITIES.filter((k) => s.bySeverity[k]).map((k) => `
        <div class="bar-row">
          <span class="bar-label">${severityBadge(k)}</span>
          <div class="bar-track"><div class="bar-fill" style="width:${(s.bySeverity[k] / maxSev) * 100}%"></div></div>
          <span class="bar-val">${s.bySeverity[k]}</span>
        </div>`).join('') || emptyState(t('dash.no_diagnoses'));

      const recent = s.recentPatients.map((p) => `
        <tr>
          <td><div class="avatar-name"><div class="avatar">${initials(p.name)}</div><div><div class="cell-main">${escapeHtml(p.name)}</div></div></div></td>
          <td>${p.doctorName ? escapeHtml(p.doctorName) : `<span class="cell-sub">${t('common.unassigned')}</span>`}</td>
          <td class="hide-sm">${fmtDate(p.createdAt)}</td>
        </tr>`).join('') || `<tr><td colspan="3">${emptyState(t('dash.no_recent'))}</td></tr>`;

      content.innerHTML = `
        <div class="page-head"><div class="grow">
          <h3>${t('dash.welcome', { name: escapeHtml(state.user.name.split(' ')[0]) })}</h3>
          <p>${t('dash.overview')}</p>
        </div></div>

        <div class="cards">
          ${statCard('teal', s.totals.doctors, t('dash.stat_doctors'), iconDoctor)}
          ${statCard('blue', s.totals.patients, t('dash.stat_patients'), iconPatients)}
          ${statCard('violet', s.totals.diseases, t('dash.stat_diagnoses'), iconFile)}
          ${statCard('amber', s.totals.departments, t('dash.stat_departments'), iconGrid)}
        </div>

        <div class="grid-2">
          <div class="panel">
            <div class="panel-head">${t('dash.by_dept')}</div>
            <div class="panel-body">${deptBars}</div>
          </div>
          <div class="panel">
            <div class="panel-head">${t('dash.by_severity')}</div>
            <div class="panel-body">${sevRows}</div>
          </div>
        </div>

        <div class="panel" style="margin-top:20px">
          <div class="panel-head">${t('dash.recent')}</div>
          <div class="table-wrap" style="border:none;box-shadow:none">
            <table><thead><tr><th>${t('dash.col_patient')}</th><th>${t('dash.col_doctor')}</th><th class="hide-sm">${t('dash.col_registered')}</th></tr></thead>
            <tbody>${recent}</tbody></table>
          </div>
        </div>`;
    } catch (err) { content.innerHTML = emptyState(err.message); }
  }

  function statCard(color, num, label, icon) {
    return `<div class="stat-card">
      <div class="stat-icon ${color}">${icon}</div>
      <div class="stat-info"><div class="num">${num}</div><div class="label">${label}</div></div>
    </div>`;
  }

  /* ============================= DOCTORS ============================= */
  /* ============================= DOCTORS ============================= */
  async function renderDoctors() {
    content.innerHTML = `
      <div class="page-head">
        <div class="grow"><h3>${t('title.doctors')}</h3><p>${t('doctors.subtitle')}</p></div>
        ${can('doctor:create') ? `<button class="btn btn-primary" id="add-doctor">${iconPlus} ${t('doctors.add')}</button>` : ''}
      </div>
      <div class="toolbar">
        <div class="search-box">${iconSearch}<input id="doc-search" placeholder="${t('doctors.search_ph')}" /></div>
        <div class="toolbar-filter-group">
          <label class="filter-label" for="doc-specialty">${t('doctors.filter_specialty')}</label>
          <select id="doc-specialty"><option value="">${t('doctors.filter_specialty')}</option></select>
        </div>
        <div class="toolbar-filter-group">
          <label class="filter-label" for="doc-visit-time">${t('doctors.filter_visit_time')}</label>
          <select id="doc-visit-time"><option value="">${t('doctors.filter_visit_time')}</option></select>
        </div>
      </div>
      <div id="doctors-table">${spinner()}</div>`;

    if (can('doctor:create')) $('#add-doctor').onclick = () => doctorForm();

    const search = $('#doc-search');
    const specSel = $('#doc-specialty');
    const visitSel = $('#doc-visit-time');

    try {
      const allDocs = await api.get('/doctors');
      state.doctorsCache = allDocs;

      // Dynamically populate filters based on unique database specialties and visit times
      const specialties = [...new Set(allDocs.map(d => d.specialty).filter(Boolean))];
      const visitTimes = [...new Set(allDocs.map(d => d.visitTime).filter(Boolean))];

      specSel.innerHTML = `<option value="">${t('doctors.filter_all_specialties', null, 'Barchasi')}</option>` +
        specialties.map(s => `<option value="${s}">${escapeHtml(s)}</option>`).join('');

      visitSel.innerHTML = `<option value="">${t('doctors.filter_all_visit_times', null, 'Barchasi')}</option>` +
        visitTimes.map(v => `<option value="${v}">${escapeHtml(fmtVisitTime(v))}</option>`).join('');

    } catch (err) {
      $('#doctors-table').innerHTML = emptyState(err.message);
      return;
    }

    const load = debounce(async () => {
      const q = api.buildQuery({
        search: search.value,
        specialty: specSel.value,
        visitTime: visitSel.value
      });
      try {
        const docs = await api.get('/doctors' + q);
        state.doctorsCache = docs;
        $('#doctors-table').innerHTML = doctorsTable(docs);
        wireDoctorRows();
      } catch (err) { $('#doctors-table').innerHTML = emptyState(err.message); }
    }, 200);

    search.oninput = load;
    specSel.onchange = load;
    visitSel.onchange = load;
    load();
  }

  function doctorsTable(docs) {
    if (!docs.length) return emptyState(t('doctors.none'));
    const canEdit = can('doctor:edit'), canDel = can('doctor:delete');

    const headers = {
      en: `<tr><th>Doctor</th><th>Specialty</th><th>Phone</th><th>Reception Time</th><th style="text-align:right">${t('doctors.col_actions')}</th></tr>`,
      ru: `<tr><th>Врач</th><th>Специальность</th><th>Телефон</th><th>Время приема</th><th style="text-align:right">${t('doctors.col_actions')}</th></tr>`,
      uz: `<tr><th>Shifokor</th><th>Mutaxassislik</th><th>Telefon</th><th>Qabul vaqti</th><th style="text-align:right">${t('doctors.col_actions')}</th></tr>`
    }[window.i18n.getLang()] || `<tr><th>Shifokor</th><th>Mutaxassislik</th><th>Telefon</th><th>Qabul vaqti</th><th style="text-align:right">${t('doctors.col_actions')}</th></tr>`;

    const rows = docs.map((d) => {
      const avatarHtml = d.image
        ? `<img src="${d.image}" class="avatar" style="object-fit: cover; width: 34px; height: 34px; border-radius: 50%;" />`
        : `<div class="avatar">${initials(d.name)}</div>`;
      return `
      <tr>
        <td>
          <div class="avatar-name">
            ${avatarHtml}
            <div>
              <div class="cell-main">${escapeHtml(d.name)}</div>
              <div class="cell-sub" style="opacity: 0.7;">${escapeHtml(d.email || '')}</div>
            </div>
          </div>
        </td>
        <td>
          <span style="font-weight: 600; color: var(--text);">${escapeHtml(d.specialty)}</span>
        </td>
        <td>
          <span style="color: var(--text);">${escapeHtml(d.phone || '—')}</span>
        </td>
        <td>
          <span style="color: var(--text); font-weight: 500;">${escapeHtml(fmtVisitTime(d.visitTime))}</span>
        </td>
        <td>
          <div class="row-actions">
            <button class="icon-btn action-view-btn" data-view-d="${d.id}" style="border: 1px solid var(--border); border-radius: 50%; width: 34px; height: 34px; display: inline-flex; align-items: center; justify-content: center; margin-right: 4px;" title="${t('common.view', null, 'Koʻrish')}">
              ${iconEye}
            </button>
            ${canEdit ? `
              <button class="icon-btn action-edit-btn" data-edit-d="${d.id}" style="border: 1px solid var(--border); border-radius: 50%; width: 34px; height: 34px; display: inline-flex; align-items: center; justify-content: center; margin-right: 4px;" title="${t('common.edit', null, 'Tahrirlash')}">
                ${iconEdit}
              </button>
            ` : ''}
            ${canDel ? `
              <button class="icon-btn action-delete-btn" data-del-d="${d.id}" style="border: 1px solid var(--border); border-radius: 50%; width: 34px; height: 34px; display: inline-flex; align-items: center; justify-content: center;" title="${t('common.delete')}">
                ${iconTrash}
              </button>
            ` : ''}
          </div>
        </td>
      </tr>`;
    }).join('');

    return `<div class="table-wrap"><table>
      <thead>${headers}</thead>
      <tbody>${rows}</tbody></table></div>`;
  }

  function wireDoctorRows() {
    document.querySelectorAll('[data-view-d]').forEach((b) => {
      b.onclick = () => { viewDoctorDetails(b.dataset.viewD); };
    });
    document.querySelectorAll('[data-edit-d]').forEach((b) => {
      b.onclick = () => { const d = state.doctorsCache.find((x) => x.id === b.dataset.editD); doctorForm(d); };
    });
    document.querySelectorAll('[data-del-d]').forEach((b) => {
      b.onclick = () => confirmDialog(t('doctor.confirm_delete'), async () => {
        try { await api.del('/doctors/' + b.dataset.delD); toast(t('doctor.deleted')); renderDoctors(); }
        catch (err) { toast(err.message, 'error'); }
      });
    });
  }

  async function viewDoctorDetails(docId) {
    openModal(t('doctor.profile_title'), spinner());
    try {
      const doc = await api.get('/doctors/' + docId);
      const patientsHtml = doc.patients && doc.patients.length 
        ? doc.patients.map(p => `
          <tr>
            <td>
              <div class="avatar-name">
                <div class="avatar">${initials(p.name)}</div>
                <div><div class="cell-main">${escapeHtml(p.name)}</div></div>
              </div>
            </td>
            <td style="color:var(--text);">${escapeHtml(tGender(p.gender))}</td>
            <td style="color:var(--text);">${p.dob ? t('patients.years', { n: age(p.dob) }) : '—'}</td>
            <td>${statusBadge(p.status)}</td>
          </tr>
        `).join('')
        : `<tr><td colspan="4" style="text-align:center;color:var(--text-muted);padding:24px;">${t('doctor.no_patients')}</td></tr>`;

      const headers = {
        en: '<tr><th>Patient</th><th>Gender</th><th>Age</th><th>Status</th></tr>',
        ru: '<tr><th>Пациент</th><th>Пол</th><th>Возраст</th><th>Статус</th></tr>',
        uz: '<tr><th>Bemor</th><th>Jinsi</th><th>Yoshi</th><th>Holati</th></tr>'
      }[window.i18n.getLang()] || '<tr><th>Bemor</th><th>Jinsi</th><th>Yoshi</th><th>Holati</th></tr>';

      const avatarHtml = doc.image
        ? `<img class="profile-avatar" src="${doc.image}" style="object-fit: cover; width: 80px; height: 80px; border-radius: 50%; display: block; margin: 0 auto;" />`
        : `<div class="profile-avatar">${initials(doc.name)}</div>`;

      const isPatient = state.user?.role === 'patient';

      const bodyHtml = `
        <div style="display:flex;flex-direction:column;gap:20px;">
          <!-- Profile Card -->
          <div class="profile-card" style="border:none;box-shadow:none;padding:12px 0 0 0;">
            ${avatarHtml}
            <h3 style="margin-top:10px;">${escapeHtml(doc.name)}</h3>
            <p style="color:var(--primary);font-weight:600;font-size:14px;margin-top:4px;">
              ${escapeHtml(doc.specialty)} · ${escapeHtml(tDept(doc.department))}
            </p>
            <div class="profile-meta" style="margin-top:20px;">
              <div class="meta-item"><span class="k">${t('doctor.f_phone')}</span><span class="v">${escapeHtml(doc.phone || '—')}</span></div>
              <div class="meta-item"><span class="k">${t('doctor.f_email')}</span><span class="v">${escapeHtml(doc.email || '—')}</span></div>
              <div class="meta-item"><span class="k">${t('doctors.col_visit_time')}</span><span class="v" style="color:var(--primary);font-weight:700;">${escapeHtml(fmtVisitTime(doc.visitTime))}</span></div>
              ${isPatient ? '' : `<div class="meta-item"><span class="k">${t('doctor.f_username')}</span><span class="v" style="font-family:monospace;">${escapeHtml(doc.username || '—')}</span></div>`}
            </div>
          </div>
          
          ${isPatient ? '' : `
          <!-- Assigned Patients -->
          <div class="panel" style="margin-top:10px;">
            <div class="panel-head" style="font-size:14px;padding:12px 16px;">
              ${t('doctor.assigned_patients')} (${doc.patients ? doc.patients.length : 0})
            </div>
            <div class="table-wrap" style="border:none;box-shadow:none;border-radius:0;">
              <table style="width:100%;">
                <thead>
                  ${headers}
                </thead>
                <tbody>
                  ${patientsHtml}
                </tbody>
              </table>
            </div>
          </div>
          `}
        </div>
      `;
      openModal(t('doctor.profile_title'), bodyHtml);
    } catch (err) {
      openModal(t('doctor.profile_title'), emptyState(err.message));
    }
  }

  function doctorForm(doc) {
    const isEdit = !!doc;
    doc = doc || {};
    openModal(isEdit ? t('doctor.edit_title') : t('doctor.add_title'), `
      <form id="doctor-form">
        <div class="field"><label>${t('doctor.f_name')}</label><input name="name" value="${escapeHtml(doc.name || '')}" required></div>
        <div class="form-row">
          <div class="field"><label>${t('doctor.f_specialty')}</label><input name="specialty" value="${escapeHtml(doc.specialty || '')}" required></div>
          <div class="field"><label>${t('doctor.f_department')}</label>
            <select name="department" required>${DEPARTMENTS.map((d) => `<option value="${d}" ${d === doc.department ? 'selected' : ''}>${escapeHtml(tDept(d))}</option>`).join('')}</select>
          </div>
        </div>
        <div class="form-row">
          <div class="field"><label>${t('doctor.f_phone')}</label><input name="phone" value="${escapeHtml(doc.phone || '')}"></div>
          <div class="field"><label>${t('doctor.f_email')}</label><input name="email" type="email" value="${escapeHtml(doc.email || '')}"></div>
        </div>
        <div class="field">
          <label>${t('doctor.f_visit_time')}</label>
          <input name="visitTime" value="${escapeHtml(doc.visitTime || '')}" placeholder="e.g. Mon, Wed, Fri 09:00-15:00">
        </div>
        <div class="form-note">${iconLock} ${t('doctor.login_note')}</div>
        <div class="form-row">
          <div class="field"><label>${t('doctor.f_username')}</label><input name="username" value="${escapeHtml(doc.username || '')}" autocomplete="off" ${isEdit ? '' : 'required'}></div>
          <div class="field"><label>${isEdit ? t('doctor.f_password_keep') : t('doctor.f_password')}</label><input name="password" type="password" autocomplete="new-password" ${isEdit ? 'placeholder="••••••"' : 'required'}></div>
        </div>
        <div class="modal-actions">
          <button type="button" class="btn btn-ghost" data-cancel>${t('common.cancel')}</button>
          <button type="submit" class="btn btn-primary">${isEdit ? t('common.save') : t('doctor.create')}</button>
        </div>
      </form>`, (body) => {
      body.querySelector('[data-cancel]').onclick = closeModal;
      body.querySelector('#doctor-form').onsubmit = async (e) => {
        e.preventDefault();
        const payload = formToObject(e.target);
        try {
          if (isEdit) { await api.put('/doctors/' + doc.id, payload); toast(t('doctor.updated')); }
          else { await api.post('/doctors', payload); toast(t('doctor.created')); }
          closeModal(); renderDoctors();
        } catch (err) { toast(err.message, 'error'); }
      };
    });
  }

  /* ============================= PATIENTS ============================= */
  async function renderPatients() {
    content.innerHTML = `
      <div class="page-head">
        <div class="grow"><h3>${t('title.patients')}</h3><p>${t('patients.subtitle')}</p></div>
        ${can('patient:create') ? `<button class="btn btn-primary" id="add-patient">${iconPlus} ${t('patients.add')}</button>` : ''}
      </div>
      <div class="toolbar">
        <div class="search-box" style="${state.user.role === 'doctor' ? 'flex:1;' : ''}">${iconSearch}<input id="pat-search" placeholder="${t('patients.search_ph')}" /></div>
        ${state.user.role !== 'doctor' ? `<select id="pat-doctor"><option value="">${t('common.all_doctors')}</option></select>` : ''}
      </div>
      <div id="pat-stats" class="mini-stats"></div>
      <div id="patients-list">${spinner()}</div>`;

    // top mini statistics (total / female / male / doctors)
    api.get('/stats').then((s) => {
      const el = $('#pat-stats');
      if (!el) return;
      const g = s.byGender || {};
      el.innerHTML = [
        miniStat(t('patients.stat_total'), s.totals.patients, true),
        miniStat(t('patients.stat_female'), g.Female || 0),
        miniStat(t('patients.stat_male'), g.Male || 0),
        miniStat(t('patients.stat_doctors'), s.totals.doctors),
      ].join('');
    }).catch(() => {});

    try {
      state.doctorsCache = await api.get('/doctors');
      const patDoctorEl = $('#pat-doctor');
      if (patDoctorEl) {
        patDoctorEl.innerHTML = `<option value="">${t('common.all_doctors')}</option>` +
          state.doctorsCache.map((d) => `<option value="${d.id}">${escapeHtml(d.name)}</option>`).join('');
      }
    } catch (_) {}

    if (can('patient:create')) $('#add-patient').onclick = () => patientForm();
    const search = $('#pat-search'), docSel = $('#pat-doctor');
    const load = debounce(async () => {
      const q = api.buildQuery({ search: search.value, doctorId: docSel ? docSel.value : '' });
      try {
        const patients = await api.get('/patients' + q);
        state.patientsCache = patients;
        $('#patients-list').innerHTML = patientsCards(patients);
        wirePatientRows();
      } catch (err) { $('#patients-list').innerHTML = emptyState(err.message); }
    }, 200);
    search.oninput = load;
    if (docSel) docSel.onchange = load;
    load();
  }

  function miniStat(label, num, active) {
    return `<div class="mini-stat${active ? ' active' : ''}"><div class="ms-num">${num}</div><div class="ms-label">${label}</div></div>`;
  }

  function patientsCards(patients) {
    if (!patients.length) return emptyState(t('patients.none'));
    const canEdit = can('patient:edit'), canDel = can('patient:delete'), canProfile = can('patient:profile');
    const cards = patients.map((p) => `
      <div class="patient-card">
        <div class="pc-head">
          <div class="avatar lg">${initials(p.name)}</div>
          <div class="pc-id">
            <div class="pc-name">${escapeHtml(p.name)}</div>
            <div class="pc-email">${escapeHtml(p.email || '—')}</div>
          </div>
        </div>
        <div class="pc-contacts">
          <span class="pc-pill">${iconPhone}${escapeHtml(p.phone || '—')}</span>
          ${p.email ? `<a class="pc-pill" href="mailto:${escapeHtml(p.email)}">${iconMail}${t('patient.f_email')}</a>` : ''}
        </div>
        <div class="pc-meta">
          <div class="pc-row"><span class="k">${t('patient.card_gender_age')}</span><span class="v">${escapeHtml(tGender(p.gender))}${p.dob ? ', ' + t('patients.years', { n: age(p.dob) }) : ''}</span></div>
          <div class="pc-row"><span class="k">${t('patients.col_doctor')}</span><span class="v">${p.doctorName ? escapeHtml(p.doctorName) : `<span class="cell-sub">${t('common.unassigned')}</span>`}</span></div>
          <div class="pc-row"><span class="k">${t('patient.card_created')}</span><span class="v">${fmtDate(p.createdAt)}</span></div>
          <div class="pc-row"><span class="k">${t('patient.f_status')}</span><span class="v">${statusBadge(p.status)}</span></div>
        </div>
        <div class="pc-foot">
          ${canProfile ? `<span class="pc-care" data-view-p="${p.id}">${iconHeart}${t('patient.care_record')}</span>` : '<span></span>'}
          <div class="row-actions">
            ${canProfile ? `<button class="icon-btn" data-view-p="${p.id}">${iconEye}</button>` : ''}
            ${canEdit ? `<button class="icon-btn" data-edit-p="${p.id}">${iconEdit}</button>` : ''}
            ${canDel ? `<button class="icon-btn" data-del-p="${p.id}">${iconTrash}</button>` : ''}
          </div>
        </div>
      </div>`).join('');
    return `<div class="patient-grid">${cards}</div>`;
  }

  function wirePatientRows() {
    document.querySelectorAll('[data-view-p]').forEach((b) => { b.onclick = () => navigate('patient/' + b.dataset.viewP); });
    document.querySelectorAll('[data-edit-p]').forEach((b) => {
      b.onclick = () => { const p = state.patientsCache.find((x) => x.id === b.dataset.editP); patientForm(p); };
    });
    document.querySelectorAll('[data-del-p]').forEach((b) => {
      b.onclick = () => confirmDialog(t('patient.confirm_delete'), async () => {
        try { await api.del('/patients/' + b.dataset.delP); toast(t('patient.deleted')); renderPatients(); }
        catch (err) { toast(err.message, 'error'); }
      });
    });
  }

  async function patientForm(patient) {
    const isEdit = !!patient;
    patient = patient || {};
    if (!state.doctorsCache.length) {
      try { state.doctorsCache = await api.get('/doctors'); } catch (_) {}
    }
    const docOptions = `<option value="">${t('patient.opt_unassigned')}</option>` +
      state.doctorsCache.map((d) => `<option value="${d.id}" ${d.id === patient.doctorId ? 'selected' : ''}>${escapeHtml(d.name)} (${escapeHtml(d.specialty)})</option>`).join('');

    openModal(isEdit ? t('patient.edit_title') : t('patient.add_title'), `
      <form id="patient-form">
        <div class="field"><label>${t('patient.f_name')}</label><input name="name" value="${escapeHtml(patient.name || '')}" required></div>
        <div class="form-row">
          <div class="field"><label>${t('patient.f_dob')}</label><input name="dob" type="date" value="${escapeHtml(patient.dob || '')}" required></div>
          <div class="field"><label>${t('patient.f_gender')}</label>
            <select name="gender" required>
              <option value="">${t('gender.select')}</option>
              ${['Male', 'Female', 'Other'].map((g) => `<option value="${g}" ${g === patient.gender ? 'selected' : ''}>${tGender(g)}</option>`).join('')}
            </select></div>
        </div>
        <div class="form-row">
          <div class="field"><label>${t('patient.f_phone')}</label><input name="phone" value="${escapeHtml(patient.phone || '')}"></div>
          <div class="field"><label>${t('patient.f_email')}</label><input name="email" type="email" value="${escapeHtml(patient.email || '')}"></div>
        </div>
        <div class="field"><label>${t('patient.f_address')}</label><input name="address" value="${escapeHtml(patient.address || '')}"></div>
        <div class="form-row">
          <div class="field"><label>${t('patient.f_status')}</label>
            <select name="status">${PATIENT_STATUSES.map((s) => `<option value="${s}" ${s === (patient.status || 'Under observation') ? 'selected' : ''}>${tStatus(s)}</option>`).join('')}</select></div>
          <div class="field"><label>${t('patient.f_doctor')}</label><select name="doctorId">${docOptions}</select></div>
        </div>
        <div class="modal-actions">
          <button type="button" class="btn btn-ghost" data-cancel>${t('common.cancel')}</button>
          <button type="submit" class="btn btn-primary">${isEdit ? t('common.save') : t('patient.register')}</button>
        </div>
      </form>`, (body) => {
      body.querySelector('[data-cancel]').onclick = closeModal;
      body.querySelector('#patient-form').onsubmit = async (e) => {
        e.preventDefault();
        const payload = formToObject(e.target);
        try {
          if (isEdit) { await api.put('/patients/' + patient.id, payload); toast(t('patient.updated')); }
          else { await api.post('/patients', payload); toast(t('patient.created')); }
          closeModal(); renderPatients();
        } catch (err) { toast(err.message, 'error'); }
      };
    });
  }

  /* ========================= PATIENT PROFILE ========================= */
  async function renderPatientProfileDetail(id) {
    content.innerHTML = spinner();
    try {
      const p = await api.get('/patients/' + id + '/profile');
      const canDisease = can('disease:create');
      const diseaseRows = p.diseases.length ? p.diseases.map((d) => `
        <tr>
          <td><span class="badge badge-blue">${escapeHtml(d.icdCode)}</span></td>
          <td><div class="cell-main">${escapeHtml(d.name)}</div><div class="cell-sub">${escapeHtml(d.description || '')}</div></td>
          <td>${severityBadge(d.severity)}</td>
          <td class="hide-sm">${fmtDate(d.diagnosisDate)}</td>
          <td><div class="row-actions">
            ${can('disease:edit') ? `<button class="icon-btn" data-edit-dx="${d.id}">${iconEdit}</button>` : ''}
            ${can('disease:delete') ? `<button class="icon-btn" data-del-dx="${d.id}">${iconTrash}</button>` : ''}
          </div></td>
        </tr>`).join('') : `<tr><td colspan="5">${emptyState(t('profile.none'))}</td></tr>`;

      content.innerHTML = `
        <div class="back-link" id="back">${iconBack} ${t('profile.back')}</div>
        <div class="profile-grid">
          <div>
            <div class="profile-card">
              <div class="profile-avatar">${initials(p.name)}</div>
              <h3>${escapeHtml(p.name)}</h3>
              <p style="color:var(--text-muted);font-size:13px">${escapeHtml(tGender(p.gender))}${p.dob ? ' · ' + t('profile.years', { n: age(p.dob) }) : ''}</p>
              <div class="profile-meta">
                <div class="meta-item"><span class="k">${t('profile.dob')}</span><span class="v">${fmtDate(p.dob)}</span></div>
                <div class="meta-item"><span class="k">${t('profile.phone')}</span><span class="v">${escapeHtml(p.phone || '—')}</span></div>
                <div class="meta-item"><span class="k">${t('profile.address')}</span><span class="v">${escapeHtml(p.address || '—')}</span></div>
                <div class="meta-item"><span class="k">${t('profile.registered')}</span><span class="v">${fmtDate(p.createdAt)}</span></div>
              </div>
            </div>
            <div class="panel" style="margin-top:18px">
              <div class="panel-head">${t('profile.assigned_doctor')}</div>
              <div class="panel-body">
                ${p.doctor ? `
                  <div class="avatar-name"><div class="avatar">${initials(p.doctor.name)}</div>
                    <div><div class="cell-main">${escapeHtml(p.doctor.name)}</div>
                    <div class="cell-sub">${escapeHtml(p.doctor.specialty)} · ${escapeHtml(tDept(p.doctor.department))}</div></div></div>
                  <div class="meta-item" style="margin-top:14px"><span class="k">${t('profile.phone')}</span><span class="v">${escapeHtml(p.doctor.phone || '—')}</span></div>
                ` : `<p class="cell-sub">${t('common.none_doctor')}</p>`}
              </div>
            </div>
          </div>

          <div class="panel">
            <div class="panel-head" style="justify-content:space-between">
              <span>${t('profile.diagnoses', { n: p.diseases.length })}</span>
              ${canDisease ? `<button class="btn btn-primary btn-sm" id="add-dx">${iconPlus} ${t('profile.add_diagnosis')}</button>` : ''}
            </div>
            <div class="table-wrap" style="border:none;box-shadow:none">
              <table><thead><tr><th>${t('dx.col_icd')}</th><th>${t('dx.col_diagnosis')}</th><th>${t('dx.col_severity')}</th><th class="hide-sm">${t('dx.col_date')}</th><th></th></tr></thead>
              <tbody>${diseaseRows}</tbody></table>
            </div>
          </div>
        </div>`;

      $('#back').onclick = () => navigate('patients');
      if (canDisease) $('#add-dx').onclick = () => diseaseForm(null, { id: p.id, name: p.name }, () => renderPatientProfileDetail(id));
      document.querySelectorAll('[data-edit-dx]').forEach((b) => {
        b.onclick = () => { const d = p.diseases.find((x) => x.id === b.dataset.editDx); diseaseForm(d, { id: p.id, name: p.name }, () => renderPatientProfileDetail(id)); };
      });
      document.querySelectorAll('[data-del-dx]').forEach((b) => {
        b.onclick = () => confirmDialog(t('dx.confirm_delete'), async () => {
          try { await api.del('/diseases/' + b.dataset.delDx); toast(t('dx.deleted')); renderPatientProfileDetail(id); }
          catch (err) { toast(err.message, 'error'); }
        });
      });
    } catch (err) {
      content.innerHTML = `<div class="back-link" id="back">${iconBack} ${t('profile.back')}</div>` + emptyState(err.message);
      const bk = $('#back'); if (bk) bk.onclick = () => navigate('patients');
    }
  }

  /* ============================= DISEASES ============================= */
  async function renderDiseases() {
    if (!can('disease:view')) { navigate('dashboard'); return; }

    // Fetch patients cache for the filter dropdown if not already cached
    if (!state.patientsCache || !state.patientsCache.length) {
      try { state.patientsCache = await api.get('/patients'); } catch (_) {}
    }

    const patientOpts = (state.patientsCache || []).map((p) => `<option value="${p.id}">${escapeHtml(p.name)}</option>`).join('');

    content.innerHTML = `
      <div class="page-head">
        <div class="grow"><h3>${t('title.diagnoses')}</h3><p>${t('dx.subtitle')}</p></div>
        ${can('disease:create') ? `<button class="btn btn-primary" id="add-dx2">${iconPlus} ${t('dx.add')}</button>` : ''}
      </div>
      <div class="toolbar">
        <div class="search-box">${iconSearch}<input id="dx-search" placeholder="${t('dx.search_ph')}" /></div>
        <select id="dx-pat">
          <option value="">${t('title.patients', null, 'Bemorlar')}</option>
          ${patientOpts}
        </select>
        <select id="dx-sev">
          <option value="">${t('dx.filter_severity', null, 'Daraja')}</option>
          ${SEVERITIES.map((s) => `<option value="${s}">${tSeverity(s)}</option>`).join('')}
        </select>
      </div>
      <div id="diseases-table">${spinner()}</div>`;

    if (can('disease:create')) $('#add-dx2').onclick = async () => {
      diseaseForm(null, null, renderDiseases);
    };

    const search = $('#dx-search'), pat = $('#dx-pat'), sev = $('#dx-sev');
    const load = debounce(async () => {
      const q = api.buildQuery({ search: search.value, patientId: pat.value, severity: sev.value });
      try {
        const list = await api.get('/diseases' + q);
        $('#diseases-table').innerHTML = diseasesTable(list);
        wireDiseaseRows(list);
      } catch (err) { $('#diseases-table').innerHTML = emptyState(err.message); }
    }, 200);

    search.oninput = load;
    pat.onchange = load;
    sev.onchange = load;
    load();
  }

  function diseasesTable(list) {
    if (!list.length) return emptyState(t('dx.none'));
    const canEdit = can('disease:edit'), canDel = can('disease:delete');

    const headers = {
      en: '<tr><th>ICD</th><th>PATIENTS</th><th>DESCRIPTION</th><th>SEVERITY</th><th class="hide-sm">DATE</th><th style="text-align:right">ACTIONS</th></tr>',
      ru: '<tr><th>МКБ</th><th>ПАЦИЕНТЫ</th><th>ОПИСАНИЕ</th><th>ТЯЖЕСТЬ</th><th class="hide-sm">ДАТА</th><th style="text-align:right">ДЕЙСТВИЯ</th></tr>',
      uz: '<tr><th>ICD</th><th>BEMORLAR</th><th>TAVSIF</th><th>DARAJA</th><th class="hide-sm">SANA</th><th style="text-align:right">AMALLAR</th></tr>'
    }[window.i18n.getLang()] || '<tr><th>ICD</th><th>BEMORLAR</th><th>TAVSIF</th><th>DARAJA</th><th class="hide-sm">SANA</th><th style="text-align:right">AMALLAR</th></tr>';

    const rows = list.map((d) => `
      <tr>
        <td><span style="font-weight: 700; color: #3b82f6;">${escapeHtml(d.icdCode)}</span></td>
        <td><div class="cell-main" style="font-weight: 600; color: var(--text);">${escapeHtml(d.patientName || '—')}</div></td>
        <td><div class="cell-main" style="color: var(--text); font-weight: 500;">${escapeHtml(d.name)}</div></td>
        <td>${severityBadge(d.severity)}</td>
        <td class="hide-sm" style="color: var(--text-muted);">${fmtDate(d.diagnosisDate)}</td>
        <td><div class="row-actions">
          ${canEdit ? `<button class="icon-btn action-edit-btn" data-edit-dx="${d.id}" style="border: 1px solid var(--border); border-radius: 50%; width: 34px; height: 34px; display: inline-flex; align-items: center; justify-content: center; margin-right: 4px;">${iconEdit}</button>` : ''}
          ${canDel ? `<button class="icon-btn action-delete-btn" data-del-dx="${d.id}" style="border: 1px solid var(--border); border-radius: 50%; width: 34px; height: 34px; display: inline-flex; align-items: center; justify-content: center;">${iconTrash}</button>` : ''}
        </div></td>
      </tr>`).join('');

    return `<div class="table-wrap"><table>
      <thead>${headers}</thead>
      <tbody>${rows}</tbody></table></div>`;
  }

  function wireDiseaseRows(list) {
    document.querySelectorAll('[data-edit-dx]').forEach((b) => {
      b.onclick = () => { const d = list.find((x) => x.id === b.dataset.editDx); diseaseForm(d, null, renderDiseases); };
    });
    document.querySelectorAll('[data-del-dx]').forEach((b) => {
      b.onclick = () => confirmDialog(t('dx.confirm_delete'), async () => {
        try { await api.del('/diseases/' + b.dataset.delDx); toast(t('dx.deleted')); renderDiseases(); }
        catch (err) { toast(err.message, 'error'); }
      });
    });
  }

  async function diseaseForm(dx, fixedPatient, onDone) {
    const isEdit = !!dx;
    dx = dx || {};
    let patientField;
    if (fixedPatient) {
      patientField = `<div class="field"><label>${t('dx.f_patient_fixed')}</label><input value="${escapeHtml(fixedPatient.name)}" disabled>
        <input type="hidden" name="patientId" value="${fixedPatient.id}"></div>`;
    } else {
      if (!state.patientsCache.length) { try { state.patientsCache = await api.get('/patients'); } catch (_) {} }
      const opts = state.patientsCache.map((p) => `<option value="${p.id}" ${p.id === dx.patientId ? 'selected' : ''}>${escapeHtml(p.name)}</option>`).join('');
      patientField = `<div class="field"><label>${t('dx.f_patient')}</label><select name="patientId" required><option value="">${t('dx.select_patient')}</option>${opts}</select></div>`;
    }

    openModal(isEdit ? t('dx.edit_title') : t('dx.add_title'), `
      <form id="disease-form">
        ${patientField}
        <div class="form-row">
          <div class="field"><label>${t('dx.f_icd')}</label><input name="icdCode" value="${escapeHtml(dx.icdCode || '')}" placeholder="e.g. I10" required></div>
          <div class="field"><label>${t('dx.f_severity')}</label>
            <select name="severity">${SEVERITIES.map((s) => `<option value="${s}" ${s === (dx.severity || 'Mild') ? 'selected' : ''}>${tSeverity(s)}</option>`).join('')}</select></div>
        </div>
        <div class="field"><label>${t('dx.f_name')}</label><input name="name" value="${escapeHtml(dx.name || '')}" required></div>
        <div class="field"><label>${t('dx.f_desc')}</label><textarea name="description">${escapeHtml(dx.description || '')}</textarea></div>
        <div class="field"><label>${t('dx.f_date')}</label><input name="diagnosisDate" type="date" value="${escapeHtml(dx.diagnosisDate || new Date().toISOString().slice(0, 10))}"></div>
        <div class="modal-actions">
          <button type="button" class="btn btn-ghost" data-cancel>${t('common.cancel')}</button>
          <button type="submit" class="btn btn-primary">${isEdit ? t('common.save') : t('dx.add_title')}</button>
        </div>
      </form>`, (body) => {
      body.querySelector('[data-cancel]').onclick = closeModal;
      body.querySelector('#disease-form').onsubmit = async (e) => {
        e.preventDefault();
        const payload = formToObject(e.target);
        try {
          if (isEdit) { await api.put('/diseases/' + dx.id, payload); toast(t('dx.updated')); }
          else { await api.post('/diseases', payload); toast(t('dx.created')); }
          closeModal(); if (onDone) onDone();
        } catch (err) { toast(err.message, 'error'); }
      };
    });
  }

  /* ============================= REFERRALS ============================= */
  async function renderReferrals() {
    if (!can('referral:view')) { navigate('dashboard'); return; }

    content.innerHTML = `
      <div class="page-head">
        <div class="grow"><h3>${t('title.referrals')}</h3><p>${t('referrals.subtitle')}</p></div>
        ${can('referral:create') ? `<button class="btn btn-primary" id="add-ref">${iconPlus} ${t('referrals.add')}</button>` : ''}
      </div>
      <div class="toolbar">
        <div class="search-box">${iconSearch}<input id="ref-search" placeholder="${t('referrals.search_ph')}" /></div>
      </div>
      <div id="referrals-table">${spinner()}</div>`;

    if (can('referral:create')) $('#add-ref').onclick = () => referralForm();

    const search = $('#ref-search');
    const load = debounce(async () => {
      const q = api.buildQuery({ search: search.value });
      try {
        const list = await api.get('/referrals' + q);
        $('#referrals-table').innerHTML = referralsTable(list);
        wireReferralRows(list);
      } catch (err) { $('#referrals-table').innerHTML = emptyState(err.message); }
    }, 200);

    search.oninput = load;
    load();
  }

  function referralsTable(list) {
    if (!list.length) return emptyState(t('referrals.none'));
    const canEdit = can('referral:edit'), canDel = can('referral:delete');

    const headers = {
      en: '<tr><th>Patient</th><th>Doctor</th><th>Priority</th><th style="text-align:right">Actions</th></tr>',
      ru: '<tr><th>Пациент</th><th>Врач</th><th>Приоритет</th><th style="text-align:right">Действия</th></tr>',
      uz: '<tr><th>Bemor</th><th>Shifokor</th><th>Ustuvorlik</th><th style="text-align:right">Amallar</th></tr>'
    }[window.i18n.getLang()] || '<tr><th>Bemor</th><th>Shifokor</th><th>Ustuvorlik</th><th style="text-align:right">Amallar</th></tr>';

    const rows = list.map((r) => {
      const prioCls = `badge-priority-${r.priority || 'normal'}`;
      const prioText = t('priority.' + (r.priority || 'normal'), null, r.priority);

      return `
        <tr>
          <td>
            <div class="avatar-name">
              <div class="avatar">${initials(r.patientName)}</div>
              <div class="cell-main">${escapeHtml(r.patientName)}</div>
            </div>
          </td>
          <td>
            <span style="font-weight:600;color:var(--text);">${escapeHtml(r.doctorName)}</span>
            <div class="cell-sub" style="opacity:0.8;">${escapeHtml(r.doctorSpecialty || '')}</div>
          </td>
          <td>
            <span class="badge ${prioCls}">${escapeHtml(prioText)}</span>
          </td>
          <td>
            <div class="row-actions">
              <button class="icon-btn action-view-btn" data-view-ref="${r.id}" style="border: 1px solid var(--border); border-radius: 50%; width: 34px; height: 34px; display: inline-flex; align-items: center; justify-content: center; margin-right: 4px;" title="${t('common.view', null, 'Koʻrish')}">
                ${iconEye}
              </button>
              ${canEdit ? `
                <button class="icon-btn action-edit-btn" data-edit-ref="${r.id}" style="border: 1px solid var(--border); border-radius: 50%; width: 34px; height: 34px; display: inline-flex; align-items: center; justify-content: center; margin-right: 4px;" title="${t('common.edit', null, 'Tahrirlash')}">
                  ${iconEdit}
                </button>
              ` : ''}
              ${canDel ? `
                <button class="icon-btn action-delete-btn" data-del-ref="${r.id}" style="border: 1px solid var(--border); border-radius: 50%; width: 34px; height: 34px; display: inline-flex; align-items: center; justify-content: center;" title="${t('common.delete')}">
                  ${iconTrash}
                </button>
              ` : ''}
            </div>
          </td>
        </tr>`;
    }).join('');

    return `<div class="table-wrap"><table>
      <thead>${headers}</thead>
      <tbody>${rows}</tbody></table></div>`;
  }

  function wireReferralRows(list) {
    document.querySelectorAll('[data-view-ref]').forEach((b) => {
      b.onclick = () => viewReferralDetails(b.dataset.viewRef);
    });
    document.querySelectorAll('[data-edit-ref]').forEach((b) => {
      b.onclick = () => {
        const ref = list.find((x) => x.id === b.dataset.editRef);
        referralForm(ref);
      };
    });
    document.querySelectorAll('[data-del-ref]').forEach((b) => {
      b.onclick = () => confirmDialog(t('referral.confirm_delete'), async () => {
        try {
          await api.del('/referrals/' + b.dataset.delRef);
          toast(t('referral.deleted'));
          renderReferrals();
        } catch (err) { toast(err.message, 'error'); }
      });
    });
  }

  async function viewReferralDetails(refId) {
    openModal(t('referral.profile_title'), spinner());
    try {
      const ref = await api.get('/referrals/' + refId);
      const prioCls = `badge-priority-${ref.priority || 'normal'}`;
      const prioText = t('priority.' + (ref.priority || 'normal'), null, ref.priority);

      const bodyHtml = `
        <div style="display:flex;flex-direction:column;gap:18px;">
          <div class="profile-card" style="border:none;box-shadow:none;padding:12px 0 0 0;">
            <div class="profile-avatar">${initials(ref.patientName)}</div>
            <h3 style="margin-top:10px;">${escapeHtml(ref.patientName)}</h3>
            <p style="color:var(--text-muted);font-size:13px;margin-top:4px;">${t('referrals.col_patient')}</p>
            
            <div class="profile-meta" style="margin-top:20px;">
              <div class="meta-item"><span class="k">${t('referrals.col_doctor')}</span><span class="v" style="color:var(--primary);font-weight:700;">${escapeHtml(ref.doctorName)} (${escapeHtml(ref.doctorSpecialty)})</span></div>
              <div class="meta-item"><span class="k">${t('referral.f_referral_number')}</span><span class="v" style="font-weight:700;color:var(--text);">${escapeHtml(ref.referralNumber || '—')}</span></div>
              <div class="meta-item"><span class="k">${t('referral.f_institution')}</span><span class="v">${escapeHtml(ref.institution || '—')}</span></div>
              <div class="meta-item"><span class="k">${t('referral.f_term')}</span><span class="v">${escapeHtml(ref.term || '—')}</span></div>
              <div class="meta-item"><span class="k">${t('referral.f_responsible_doctor')}</span><span class="v">${escapeHtml(ref.responsibleDoctor || '—')}</span></div>
              <div class="meta-item"><span class="k">${t('referral.f_receiving_staff')}</span><span class="v">${escapeHtml(ref.receivingStaff || '—')}</span></div>
              <div class="meta-item"><span class="k">${t('referrals.col_priority')}</span><span class="v"><span class="badge ${prioCls}">${escapeHtml(prioText)}</span></span></div>
              <div class="meta-item"><span class="k">${t('dx.col_date')}</span><span class="v">${fmtDate(ref.createdAt)}</span></div>
            </div>
          </div>
          
          <div class="panel">
            <div class="panel-head" style="font-size:14px;padding:12px 16px;">
              ${t('referral.f_reason')}
            </div>
            <div class="panel-body" style="font-size:14px;line-height:1.6;color:var(--text);">
              ${escapeHtml(ref.reason || '—')}
            </div>
          </div>
        </div>
      `;
      openModal(t('referral.profile_title'), bodyHtml);
    } catch (err) {
      openModal(t('referral.profile_title'), emptyState(err.message));
    }
  }

  async function referralForm(ref) {
    const isEdit = !!ref;
    ref = ref || {};

    openModal(isEdit ? t('referral.edit_title') : t('referral.add_title'), spinner());

    try {
      // Pre-fetch patients and doctors for dropdown options
      if (!state.patientsCache || !state.patientsCache.length) state.patientsCache = await api.get('/patients');
      if (!state.doctorsCache || !state.doctorsCache.length) state.doctorsCache = await api.get('/doctors');

      const patientOptions = state.patientsCache.map(p => {
        const phoneSuffix = p.phone ? ` (${p.phone})` : '';
        return `<option value="${p.id}" ${p.id === ref.patientId ? 'selected' : ''}>${escapeHtml(p.name)}${escapeHtml(phoneSuffix)}</option>`;
      }).join('');

      const doctorOptions = state.doctorsCache.map(d => `
        <option value="${d.id}" ${d.id === ref.doctorId ? 'selected' : ''}>${escapeHtml(d.name)} (${escapeHtml(d.specialty)})</option>
      `).join('');

      const priorityOptions = ['normal', 'urgent', 'emergency'].map(p => `
        <option value="${p}" ${p === (ref.priority || 'normal') ? 'selected' : ''}>${t('priority.' + p, null, p)}</option>
      `).join('');

      const formHtml = `
        <form id="referral-form">
          <div class="field">
            <label>${t('referral.f_patient')}</label>
            <select name="patientId" required>
              <option value="">— Select Patient —</option>
              ${patientOptions}
            </select>
          </div>
          
          <div class="field">
            <label>${t('referral.f_doctor')}</label>
            <select name="doctorId" required>
              <option value="">— Select Doctor —</option>
              ${doctorOptions}
            </select>
          </div>

          <div class="form-row">
            <div class="field">
              <label>${t('referral.f_institution')}</label>
              <input name="institution" value="${escapeHtml(ref.institution || 'CareTrack Clinic')}" required />
            </div>
            <div class="field">
              <label>${t('referral.f_referral_number')}</label>
              <input name="referralNumber" value="${escapeHtml(ref.referralNumber || ('MRMS-00' + Math.floor(1 + Math.random() * 9)))}" required />
            </div>
          </div>

          <div class="form-row">
            <div class="field">
              <label>${t('referral.f_term')}</label>
              <input name="term" value="${escapeHtml(ref.term || '30 kun')}" required />
            </div>
            <div class="field">
              <label>${t('referral.f_responsible_doctor')}</label>
              <input name="responsibleDoctor" value="${escapeHtml(ref.responsibleDoctor || 'Dr. Amina Karimova')}" required />
            </div>
          </div>

          <div class="field">
            <label>${t('referral.f_receiving_staff')}</label>
            <input name="receivingStaff" value="${escapeHtml(ref.receivingStaff || '')}" placeholder="Qabul xodimi F.I.Sh." />
          </div>

          <div class="field">
            <label>${t('referral.f_reason')}</label>
            <textarea name="reason" placeholder="Write referral reasons/symptoms here..." style="min-height:100px;">${escapeHtml(ref.reason || '')}</textarea>
          </div>

          <div class="field">
            <label>${t('referral.f_priority')}</label>
            <select name="priority" required>
              ${priorityOptions}
            </select>
          </div>

          <div class="modal-actions">
            <button type="button" class="btn btn-ghost" data-cancel>${t('common.cancel')}</button>
            <button type="submit" class="btn btn-primary">${t('common.save', null, 'Saqlash')}</button>
          </div>
        </form>
      `;

      openModal(isEdit ? t('referral.edit_title') : t('referral.add_title'), formHtml, (body) => {
        body.querySelector('[data-cancel]').onclick = closeModal;
        body.querySelector('#referral-form').onsubmit = async (e) => {
          e.preventDefault();
          const payload = formToObject(e.target);
          try {
            if (isEdit) {
              await api.put('/referrals/' + ref.id, payload);
              toast(t('referral.updated'));
            } else {
              await api.post('/referrals', payload);
              toast(t('referral.created'));
            }
            closeModal();
            renderReferrals();
          } catch (err) { toast(err.message, 'error'); }
        };
      });

    } catch (err) {
      openModal(isEdit ? t('referral.edit_title') : t('referral.add_title'), emptyState(err.message));
    }
  }

  async function renderDoctorProfile() {
    if (!state.user || state.user.role !== 'doctor' || !state.user.doctorId) {
      navigate('dashboard');
      return;
    }

    content.innerHTML = `
      <style>
        .profile-banner-card {
          position: relative;
          background: linear-gradient(135deg, #005a43, #00796b);
          border-radius: 14px;
          padding: 30px;
          display: flex;
          align-items: center;
          gap: 26px;
          color: #fff;
          margin-bottom: 24px;
          box-shadow: 0 4px 16px rgba(0, 121, 107, 0.18);
        }
        .profile-banner-avatar {
          width: 90px;
          height: 90px;
          border-radius: 50%;
          border: 3px solid rgba(255, 255, 255, 0.35);
          display: flex;
          align-items: center;
          justify-content: center;
          font-weight: 800;
          font-size: 36px;
          background: rgba(255, 255, 255, 0.15);
          color: #fff;
          flex-shrink: 0;
          overflow: hidden;
        }
        .profile-banner-avatar img {
          width: 100%;
          height: 100%;
          object-fit: cover;
        }
        .profile-banner-info {
          display: flex;
          flex-direction: column;
          gap: 5px;
        }
        .profile-banner-info h3 {
          font-size: 24px;
          font-weight: 700;
          color: #fff;
          margin: 0;
        }
        .profile-banner-info p {
          margin: 0;
          font-size: 14px;
          opacity: 0.88;
        }
        .profile-banner-info span {
          font-size: 13px;
          opacity: 0.75;
        }
        .profile-detail-card {
          background: var(--surface);
          border: 1px solid var(--border);
          border-radius: 14px;
          padding: 26px 30px;
          box-shadow: var(--shadow-sm);
          flex: 1;
          min-width: 320px;
        }
        .profile-detail-card h4 {
          font-size: 16px;
          font-weight: 700;
          color: var(--primary-dark);
          border-bottom: 2px solid rgba(0, 121, 107, 0.1);
          padding-bottom: 12px;
          margin-bottom: 20px;
        }
        .profile-detail-item {
          display: flex;
          justify-content: space-between;
          align-items: center;
          border-bottom: 1px dashed var(--border);
          padding: 12px 0;
          font-size: 14px;
        }
        .profile-detail-item:last-child {
          border-bottom: none;
        }
        .profile-detail-item .item-label {
          color: var(--text-muted);
          font-weight: 500;
        }
        .profile-detail-item .item-value {
          font-weight: 600;
          color: var(--primary-dark);
          text-align: right;
        }
        .avatar-upload-container:hover .upload-overlay {
          opacity: 1 !important;
        }
      </style>
      <div class="page-head">
        <div class="grow">
          <h3>${t('nav.my_profile', null, 'Mening profilim')}</h3>
          <p>${t('profile.subtitle', null, 'Shaxsiy maʼlumotlaringiz va hisob sozlamalarini boshqaring.')}</p>
        </div>
      </div>
      <div id="profile-container">${spinner()}</div>`;

    try {
      const doc = await api.get('/doctors/' + state.user.doctorId);
      let selectedImageBase64 = doc.image || '';
      let isEditMode = false;

      const renderViewMode = () => {
        const avatarPreviewHtml = doc.image
          ? `<img src="${doc.image}" style="width:100%; height:100%; object-fit:cover;" />`
          : initials(doc.name);

        $('#profile-container').innerHTML = `
          <!-- Top Banner Card -->
          <div class="profile-banner-card">
            <div class="profile-banner-avatar">
              ${avatarPreviewHtml}
            </div>
            <div class="profile-banner-info">
              <h3>${escapeHtml(doc.name)}</h3>
              <p>${escapeHtml(doc.specialty)} · ${escapeHtml(tDept(doc.department))}</p>
              <span>${escapeHtml(doc.phone || '—')} · ${escapeHtml(doc.email || '—')}</span>
            </div>
            <button class="btn btn-ghost btn-sm" id="btn-toggle-edit" style="margin-left: auto; color: #fff; border-color: rgba(255,255,255,0.3); background: rgba(255,255,255,0.1);">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width:16px;height:16px;margin-right:6px;">
                <path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/>
              </svg> 
              ${t('profile.btn_edit', null, 'Profilni tahrirlash')}
            </button>
          </div>

          <!-- Bottom Grid Info Cards -->
          <div style="display: flex; gap: 24px; flex-wrap: wrap; margin-top: 24px;">
            <!-- Professional details card -->
            <div class="profile-detail-card">
              <h4>${t('profile.professional_info', null, 'Kasbiy maʼlumotlar')}</h4>
              
              <div class="profile-detail-item">
                <span class="item-label">${t('profile.specialty', null, 'Mutaxassislik')}</span>
                <span class="item-value">${escapeHtml(doc.specialty || '—')}</span>
              </div>
              <div class="profile-detail-item">
                <span class="item-label">${t('profile.department', null, 'Boʻlim')}</span>
                <span class="item-value">${escapeHtml(tDept(doc.department) || '—')}</span>
              </div>
              <div class="profile-detail-item">
                <span class="item-label">${t('profile.experience', null, 'Tajriba')}</span>
                <span class="item-value">${escapeHtml(doc.experience || '—')}</span>
              </div>
              <div class="profile-detail-item">
                <span class="item-label">${t('profile.license', null, 'Litsenziya')}</span>
                <span class="item-value">${escapeHtml(doc.license || '—')}</span>
              </div>
              <div class="profile-detail-item">
                <span class="item-label">${t('doctors.col_visit_time', null, 'Qabul vaqti')}</span>
                <span class="item-value">${escapeHtml(doc.visitTime || '—')}</span>
              </div>
            </div>

            <!-- Contact & Account Details Card -->
            <div class="profile-detail-card">
              <h4>${t('profile.contact_info', null, 'Aloqa')}</h4>
              
              <div class="profile-detail-item">
                <span class="item-label">${t('profile.phone', null, 'Telefon')}</span>
                <span class="item-value">${escapeHtml(doc.phone || '—')}</span>
              </div>
              <div class="profile-detail-item">
                <span class="item-label">Email</span>
                <span class="item-value">${escapeHtml(doc.email || '—')}</span>
              </div>
              <div class="profile-detail-item">
                <span class="item-label">${t('doctor.f_username', null, 'Login')}</span>
                <span class="item-value">${escapeHtml(doc.username || '—')}</span>
              </div>
            </div>
          </div>
        `;

        $('#btn-toggle-edit').onclick = () => {
          isEditMode = true;
          renderProfileForm();
        };
      };

      const renderProfileForm = () => {
        const avatarPreviewHtml = selectedImageBase64
          ? `<img src="${selectedImageBase64}" style="width:100%; height:100%; object-fit:cover;" />`
          : initials(doc.name);

        const personalSectionTitle = t('profile.section_personal', null, 'Shaxsiy maʼlumotlar');
        const loginSectionTitle = t('profile.section_login', null, 'Tizimga kirish maʼlumotlari');
        const avatarTitle = t('profile.avatar_title', null, 'Profil rasmi');
        const avatarHelp = t('profile.avatar_help', null, 'JPG, PNG yoki GIF formatlari. Maks 500KB.');

        $('#profile-container').innerHTML = `
          <div style="margin-bottom: 16px;">
            <button class="btn btn-ghost btn-sm" id="btn-back-view">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width:16px;height:16px;margin-right:6px;">
                <line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/>
              </svg>
              ${t('profile.btn_back_view', null, 'Orqaga')}
            </button>
          </div>
          
          <div class="profile-layout" style="display: flex; gap: 30px; flex-wrap: wrap;">
            <!-- Left Column: Photo Upload Card -->
            <div class="panel" style="flex: 1; min-width: 300px; max-width: 380px; display: flex; flex-direction: column; align-items: center; text-align: center; gap: 20px; padding: 30px; border-radius: 12px; border: 1px solid var(--border); box-shadow: 0 4px 12px var(--shadow);">
              <h4 style="font-weight: 700; color: var(--text);">${avatarTitle}</h4>
              <div class="avatar-upload-container" id="avatar-click-zone" style="position: relative; width: 150px; height: 150px; border-radius: 50%; overflow: hidden; border: 4px solid var(--primary); box-shadow: 0 4px 12px rgba(99, 102, 241, 0.2); cursor: pointer;">
                <div id="profile-image-preview" style="width: 100%; height: 100%; display: flex; align-items: center; justify-content: center; background: linear-gradient(135deg, var(--primary), var(--secondary)); font-size: 48px; font-weight: 800; color: #fff;">
                  ${avatarPreviewHtml}
                </div>
                <div class="upload-overlay" style="position: absolute; inset: 0; background: rgba(0,0,0,0.5); display: flex; flex-direction: column; align-items: center; justify-content: center; opacity: 0; transition: opacity 0.2s; color: #fff; font-size: 12px; font-weight: 600; text-align: center; gap: 6px; pointer-events: none;">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" style="width: 24px; height: 24px;"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
                  <span>Rasm yuklash</span>
                </div>
              </div>
              <input type="file" id="profile-file-input" accept="image/*" style="display: none;" />
              <div style="display: flex; gap: 10px; flex-direction: column; width: 100%;">
                <button class="btn btn-primary" id="btn-upload-avatar" style="width: 100%;">${t('profile.btn_upload', null, 'Yangi rasm yuklash')}</button>
                ${selectedImageBase64 ? `<button class="btn btn-danger" id="btn-remove-avatar" style="width: 100%;">${t('profile.btn_remove', null, 'Rasmni oʻchirish')}</button>` : ''}
              </div>
              <p style="font-size: 11px; color: var(--text-muted); line-height: 1.5;">${avatarHelp}</p>
            </div>

            <!-- Right Column: Settings Form -->
            <div class="panel" style="flex: 2; min-width: 400px; padding: 30px; border-radius: 12px; border: 1px solid var(--border); box-shadow: 0 4px 12px var(--shadow);">
              <form id="doctor-profile-form" style="display: flex; flex-direction: column; gap: 24px;">
                <h4 style="font-weight: 700; color: var(--text); border-bottom: 1px solid var(--border); padding-bottom: 12px; display: flex; align-items: center; gap: 8px;">
                  ${iconDoctor} ${personalSectionTitle}
                </h4>
                
                <div class="form-row" style="display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 20px;">
                  <div class="field">
                    <label>${t('doctor.f_name')}</label>
                    <input name="name" value="${escapeHtml(doc.name || '')}" required />
                  </div>
                  <div class="field">
                    <label>${t('doctor.f_phone')}</label>
                    <input name="phone" value="${escapeHtml(doc.phone || '')}" />
                  </div>
                </div>

                <div class="form-row" style="display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 20px;">
                  <div class="field">
                    <label>${t('doctor.f_email')}</label>
                    <input type="email" name="email" value="${escapeHtml(doc.email || '')}" />
                  </div>
                  <div class="field">
                    <label>${t('doctors.col_visit_time')}</label>
                    <input name="visitTime" value="${escapeHtml(doc.visitTime || '')}" placeholder="e.g. Mon-Fri 09:00-13:00" />
                  </div>
                </div>

                <div class="form-row" style="display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 20px;">
                  <div class="field">
                    <label>${t('doctor.f_specialty')}</label>
                    <input name="specialty" value="${escapeHtml(doc.specialty || '')}" required />
                  </div>
                  <div class="field">
                    <label>${t('doctor.f_department')}</label>
                    <select name="department" required>
                      ${DEPARTMENTS.map(d => `<option value="${d}" ${d === doc.department ? 'selected' : ''}>${escapeHtml(tDept(d))}</option>`).join('')}
                    </select>
                  </div>
                </div>

                <div class="form-row" style="display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 20px;">
                  <div class="field">
                    <label>${t('profile.experience', null, 'Tajriba')}</label>
                    <input name="experience" value="${escapeHtml(doc.experience || '')}" placeholder="e.g. 22 yil" />
                  </div>
                  <div class="field">
                    <label>${t('profile.license', null, 'Litsenziya')}</label>
                    <input name="license" value="${escapeHtml(doc.license || '')}" placeholder="e.g. BS-001" />
                  </div>
                </div>

                <h4 style="font-weight: 700; color: var(--text); border-bottom: 1px solid var(--border); padding-bottom: 12px; margin-top: 10px; display: flex; align-items: center; gap: 8px;">
                  ${iconLock} ${loginSectionTitle}
                </h4>

                <div class="form-row" style="display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 20px;">
                  <div class="field">
                    <label>${t('doctor.f_username')}</label>
                    <input name="username" value="${escapeHtml(doc.username || '')}" required />
                  </div>
                  <div class="field">
                    <label>${t('doctor.f_password_keep')}</label>
                    <input type="password" name="password" placeholder="••••••••" />
                  </div>
                </div>

                <div style="display: flex; justify-content: flex-end; margin-top: 10px;">
                  <button type="submit" class="btn btn-primary" style="padding: 12px 30px; font-weight: 600;">
                    ${t('common.save')}
                  </button>
                </div>
              </form>
            </div>
          </div>`;

        $('#btn-back-view').onclick = () => {
          isEditMode = false;
          renderViewMode();
        };

        // Wire upload triggers
        const fileInput = $('#profile-file-input');
        const triggerUpload = () => fileInput.click();
        $('#avatar-click-zone').onclick = triggerUpload;
        $('#btn-upload-avatar').onclick = triggerUpload;

        if (selectedImageBase64) {
          $('#btn-remove-avatar').onclick = () => {
            selectedImageBase64 = '';
            renderProfileForm();
          };
        }

        // Image file to Base64 converter
        fileInput.onchange = (e) => {
          const file = e.target.files[0];
          if (!file) return;
          if (file.size > 500 * 1024) {
            toast('Rasm hajmi 500KB dan oshmasligi kerak!', 'error');
            return;
          }
          const reader = new FileReader();
          reader.onload = (event) => {
            selectedImageBase64 = event.target.result;
            renderProfileForm();
          };
          reader.readAsDataURL(file);
        };

        // Form submission logic
        $('#doctor-profile-form').onsubmit = async (e) => {
          e.preventDefault();
          const payload = formToObject(e.target);
          payload.image = selectedImageBase64;

          if (payload.password === '') {
            delete payload.password;
          }

          try {
            const updated = await api.put('/doctors/' + state.user.doctorId, payload);
            toast(t('doctor.updated'));
            
            // Sync local session user name if it changed
            state.user.name = updated.name;
            
            // Re-render sidebar/header visuals
            await applyRoleVisibility();
            
            // Refresh local loaded doctor object
            doc.name = updated.name;
            doc.phone = updated.phone;
            doc.email = updated.email;
            doc.visitTime = updated.visitTime;
            doc.specialty = updated.specialty;
            doc.department = updated.department;
            doc.username = updated.username;
            doc.image = updated.image;
            doc.experience = updated.experience;
            doc.license = updated.license;
            
            isEditMode = false;
            renderViewMode();
          } catch (err) {
            toast(err.message, 'error');
          }
        };
      };

      renderViewMode();

    } catch (err) {
      $('#profile-container').innerHTML = emptyState(err.message);
    }
  }

  async function renderPatientProfile() {
    if (!state.user || state.user.role !== 'patient' || !state.user.patientId) {
      navigate('dashboard');
      return;
    }

    content.innerHTML = `
      <style>
        .profile-banner-card {
          position: relative;
          background: linear-gradient(135deg, #0f5c8f, #007991);
          border-radius: 14px;
          padding: 30px;
          display: flex;
          align-items: center;
          gap: 26px;
          color: #fff;
          margin-bottom: 24px;
          box-shadow: 0 4px 16px rgba(0, 121, 145, 0.18);
        }
        .profile-banner-avatar {
          width: 90px;
          height: 90px;
          border-radius: 50%;
          border: 3px solid rgba(255, 255, 255, 0.35);
          display: flex;
          align-items: center;
          justify-content: center;
          font-weight: 800;
          font-size: 36px;
          background: rgba(255, 255, 255, 0.15);
          color: #fff;
          flex-shrink: 0;
          overflow: hidden;
        }
        .profile-banner-avatar img {
          width: 100%;
          height: 100%;
          object-fit: cover;
        }
        .profile-banner-info {
          display: flex;
          flex-direction: column;
          gap: 5px;
        }
        .profile-banner-info h3 {
          font-size: 24px;
          font-weight: 700;
          color: #fff;
          margin: 0;
        }
        .profile-banner-info p {
          margin: 0;
          font-size: 14px;
          opacity: 0.88;
        }
        .profile-banner-info span {
          font-size: 13px;
          opacity: 0.75;
        }
        .profile-detail-card {
          background: var(--surface);
          border: 1px solid var(--border);
          border-radius: 14px;
          padding: 26px 30px;
          box-shadow: var(--shadow-sm);
          flex: 1;
          min-width: 320px;
        }
        .profile-detail-card h4 {
          font-size: 16px;
          font-weight: 700;
          color: var(--primary-dark);
          border-bottom: 2px solid rgba(15, 92, 143, 0.1);
          padding-bottom: 12px;
          margin-bottom: 20px;
        }
        .profile-detail-item {
          display: flex;
          justify-content: space-between;
          align-items: center;
          border-bottom: 1px dashed var(--border);
          padding: 12px 0;
          font-size: 14px;
        }
        .profile-detail-item:last-child {
          border-bottom: none;
        }
        .profile-detail-item .item-label {
          color: var(--text-muted);
          font-weight: 500;
        }
        .profile-detail-item .item-value {
          font-weight: 600;
          color: var(--primary-dark);
          text-align: right;
        }
      </style>
      <div class="page-head">
        <div class="grow">
          <h3>${t('nav.my_profile', null, 'Mening profilim')}</h3>
          <p>${t('profile.subtitle', null, 'Shaxsiy maʼlumotlaringiz va hisob sozlamalarini boshqaring.')}</p>
        </div>
      </div>
      <div id="profile-container">${spinner()}</div>`;

    try {
      const pat = await api.get('/patients/' + state.user.patientId + '/profile');
      let isEditMode = false;

      const renderViewMode = () => {
        const avatarPreviewHtml = initials(pat.name);

        $('#profile-container').innerHTML = `
          <!-- Top Banner Card -->
          <div class="profile-banner-card">
            <div class="profile-banner-avatar">
              ${avatarPreviewHtml}
            </div>
            <div class="profile-banner-info">
              <h3>${escapeHtml(pat.name)}</h3>
              <p>${t('role.patient', null, 'Bemor')} · ID: ${escapeHtml(pat.id)}</p>
              <span>${escapeHtml(pat.phone || '—')} · ${escapeHtml(pat.email || '—')}</span>
            </div>
            <button class="btn btn-ghost btn-sm" id="btn-toggle-edit" style="margin-left: auto; color: #fff; border-color: rgba(255,255,255,0.3); background: rgba(255,255,255,0.1);">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width:16px;height:16px;margin-right:6px;">
                <path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/>
              </svg> 
              ${t('profile.btn_edit', null, 'Profilni tahrirlash')}
            </button>
          </div>

          <!-- Bottom Grid Info Cards -->
          <div style="display: flex; gap: 24px; flex-wrap: wrap; margin-top: 24px;">
            <!-- Personal details card -->
            <div class="profile-detail-card">
              <h4>${t('profile.section_personal', null, 'Shaxsiy maʼlumotlar')}</h4>
              
              <div class="profile-detail-item">
                <span class="item-label">${t('patient.f_dob', null, 'Tugʻilgan sana')}</span>
                <span class="item-value">${escapeHtml(pat.dob || '—')}</span>
              </div>
              <div class="profile-detail-item">
                <span class="item-label">${t('patient.f_gender', null, 'Jinsi')}</span>
                <span class="item-value">${escapeHtml(t('gender.' + pat.gender, null, pat.gender))}</span>
              </div>
              <div class="profile-detail-item">
                <span class="item-label">${t('patient.f_status', null, 'Holat')}</span>
                <span class="item-value" style="color: var(--primary); font-weight: 700;">${escapeHtml(t('pstatus.' + pat.status, null, pat.status))}</span>
              </div>
              <div class="profile-detail-item">
                <span class="item-label">${t('profile.phone', null, 'Telefon')}</span>
                <span class="item-value">${escapeHtml(pat.phone || '—')}</span>
              </div>
              <div class="profile-detail-item">
                <span class="item-label">Email</span>
                <span class="item-value">${escapeHtml(pat.email || '—')}</span>
              </div>
              <div class="profile-detail-item">
                <span class="item-label">${t('profile.address', null, 'Manzil')}</span>
                <span class="item-value">${escapeHtml(pat.address || '—')}</span>
              </div>
            </div>

            <!-- Attending Doctor & Account details card -->
            <div style="display: flex; flex-direction: column; gap: 24px; flex: 1; min-width: 320px;">
              <div class="profile-detail-card">
                <h4>${t('profile.assigned_doctor', null, 'Biriktirilgan shifokor')}</h4>
                
                ${pat.doctor ? `
                  <div class="profile-detail-item">
                    <span class="item-label">${t('doctors.col_doctor', null, 'Shifokor')}</span>
                    <span class="item-value" style="font-weight: 700;">${escapeHtml(pat.doctor.name)}</span>
                  </div>
                  <div class="profile-detail-item">
                    <span class="item-label">${t('doctors.col_specialty', null, 'Mutaxassislik')}</span>
                    <span class="item-value">${escapeHtml(pat.doctor.specialty)}</span>
                  </div>
                  <div class="profile-detail-item">
                    <span class="item-label">${t('doctors.col_department', null, 'Boʻlim')}</span>
                    <span class="item-value">${escapeHtml(tDept(pat.doctor.department))}</span>
                  </div>
                  <div class="profile-detail-item">
                    <span class="item-label">${t('doctors.col_phone', null, 'Telefon')}</span>
                    <span class="item-value">${escapeHtml(pat.doctor.phone || '—')}</span>
                  </div>
                ` : `
                  <div style="text-align: center; padding: 20px; color: var(--text-muted); font-style: italic;">
                    ${t('common.none_doctor', null, 'Shifokor biriktirilmagan')}
                  </div>
                `}
              </div>

              <div class="profile-detail-card">
                <h4>${t('profile.section_login', null, 'Tizimga kirish maʼlumotlari')}</h4>
                
                <div class="profile-detail-item">
                  <span class="item-label">${t('doctor.f_username', null, 'Login')}</span>
                  <span class="item-value">${escapeHtml(pat.username || '—')}</span>
                </div>
              </div>
            </div>
          </div>
        `;

        $('#btn-toggle-edit').onclick = () => {
          isEditMode = true;
          renderProfileForm();
        };
      };

      const renderProfileForm = () => {
        const personalSectionTitle = t('profile.section_personal', null, 'Shaxsiy maʼlumotlar');
        const loginSectionTitle = t('profile.section_login', null, 'Tizimga kirish maʼlumotlari');

        $('#profile-container').innerHTML = `
          <div style="margin-bottom: 16px;">
            <button class="btn btn-ghost btn-sm" id="btn-back-view">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width:16px;height:16px;margin-right:6px;">
                <line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/>
              </svg>
              ${t('profile.btn_back_view', null, 'Orqaga')}
            </button>
          </div>
          
          <div class="profile-layout" style="display: flex; gap: 30px; justify-content: center;">
            <!-- Settings Form -->
            <div class="panel" style="flex: 1; max-width: 800px; padding: 30px; border-radius: 12px; border: 1px solid var(--border); box-shadow: 0 4px 12px var(--shadow);">
              <form id="patient-profile-form" style="display: flex; flex-direction: column; gap: 24px;">
                <h4 style="font-weight: 700; color: var(--text); border-bottom: 1px solid var(--border); padding-bottom: 12px; display: flex; align-items: center; gap: 8px;">
                  ${iconPatients} ${personalSectionTitle}
                </h4>
                
                <div class="form-row" style="display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 20px;">
                  <div class="field">
                    <label>${t('patient.f_name')}</label>
                    <input name="name" value="${escapeHtml(pat.name || '')}" required />
                  </div>
                  <div class="field">
                    <label>${t('patient.f_phone')}</label>
                    <input name="phone" value="${escapeHtml(pat.phone || '')}" />
                  </div>
                </div>

                <div class="form-row" style="display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 20px;">
                  <div class="field">
                    <label>${t('patient.f_email', null, 'Email')}</label>
                    <input type="email" name="email" value="${escapeHtml(pat.email || '')}" />
                  </div>
                  <div class="field">
                    <label>${t('patient.f_address')}</label>
                    <input name="address" value="${escapeHtml(pat.address || '')}" />
                  </div>
                </div>

                <h4 style="font-weight: 700; color: var(--text); border-bottom: 1px solid var(--border); padding-bottom: 12px; margin-top: 10px; display: flex; align-items: center; gap: 8px;">
                  ${iconLock} ${loginSectionTitle}
                </h4>

                <div class="form-row" style="display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 20px;">
                  <div class="field">
                    <label>${t('doctor.f_username')}</label>
                    <input name="username" value="${escapeHtml(pat.username || '')}" required />
                  </div>
                  <div class="field">
                    <label>${t('doctor.f_password_keep')}</label>
                    <input type="password" name="password" placeholder="••••••••" />
                  </div>
                </div>

                <div style="display: flex; justify-content: flex-end; margin-top: 10px;">
                  <button type="submit" class="btn btn-primary" style="padding: 12px 30px; font-weight: 600;">
                    ${t('common.save')}
                  </button>
                </div>
              </form>
            </div>
          </div>`;

        $('#btn-back-view').onclick = () => {
          isEditMode = false;
          renderViewMode();
        };

        // Form submission logic
        $('#patient-profile-form').onsubmit = async (e) => {
          e.preventDefault();
          const payload = formToObject(e.target);

          if (payload.password === '') {
            delete payload.password;
          }

          try {
            const updated = await api.put('/patients/' + state.user.patientId, payload);
            toast(t('patient.updated'));
            
            // Sync local session user name if it changed
            state.user.name = updated.name;
            
            // Re-render sidebar/header visuals
            await applyRoleVisibility();
            
            // Refresh local loaded patient object
            pat.name = updated.name;
            pat.phone = updated.phone;
            pat.email = updated.email;
            pat.address = updated.address;
            pat.username = updated.username;
            
            isEditMode = false;
            renderViewMode();
          } catch (err) {
            toast(err.message, 'error');
          }
        };
      };

      renderViewMode();

    } catch (err) {
      $('#profile-container').innerHTML = emptyState(err.message);
    }
  }

  async function renderUsers() {
    if (!can('user:view')) { navigate('dashboard'); return; }

    content.innerHTML = `
      <div class="page-head">
        <div class="grow"><h3>${t('title.users')}</h3><p>${t('users.subtitle')}</p></div>
        ${can('user:create') ? `<button class="btn btn-primary" id="add-user">${iconPlus} ${t('users.add')}</button>` : ''}
      </div>
      <div class="toolbar" style="margin-bottom:12px;">
        <div class="search-box" style="flex:1;">${iconSearch}<input id="user-search" placeholder="${t('users.search_ph')}" /></div>
      </div>
      <div id="users-stats-container"></div>
      <div id="users-list-container">${spinner()}</div>`;

    if (can('user:create')) $('#add-user').onclick = () => userForm();

    const searchInput = $('#user-search');
    let activeFilter = null; // can be 'admin', 'doctor', 'clinician', 'receptionist', 'patient'
    let usersData = [];
    let statsData = {};

    async function load() {
      try {
        const q = api.buildQuery({ search: searchInput.value });
        usersData = await api.get('/users' + q);
        statsData = await api.get('/stats');

        renderStatsBar();
        renderUsersList();
      } catch (err) {
        $('#users-list-container').innerHTML = emptyState(err.message);
      }
    }

    function renderStatsBar() {
      const adminCount = usersData.filter(u => u.role === 'admin').length;
      const doctorCount = usersData.filter(u => u.role === 'doctor').length;
      const clinicianCount = usersData.filter(u => u.role === 'clinician').length;
      const receptionistCount = usersData.filter(u => u.role === 'receptionist').length;
      const patientCount = statsData.totals ? statsData.totals.patients : 41;

      $('#users-stats-container').innerHTML = `
        <div class="role-stats-bar">
          <span class="stats-label">ROL</span>
          <div class="stats-tab ${activeFilter === 'admin' ? 'active' : ''}" data-filter="admin">
            <span>${t('role.admin')}</span>
            <span class="stats-count">${adminCount}</span>
          </div>
          <div class="stats-tab ${activeFilter === 'doctor' ? 'active' : ''}" data-filter="doctor">
            <span>${t('role.doctor')}</span>
            <span class="stats-count">${doctorCount}</span>
          </div>
          <div class="stats-tab ${activeFilter === 'clinician' ? 'active' : ''}" data-filter="clinician">
            <span>${t('role.clinician')}</span>
            <span class="stats-count">${clinicianCount}</span>
          </div>
          <div class="stats-tab ${activeFilter === 'receptionist' ? 'active' : ''}" data-filter="receptionist">
            <span>${t('role.receptionist')}</span>
            <span class="stats-count">${receptionistCount}</span>
          </div>
          <div class="stats-tab ${activeFilter === 'patient' ? 'active' : ''}" data-filter="patient">
            <span>${t('role.patient')}</span>
            <span class="stats-count">${patientCount}</span>
          </div>
          <div class="stats-total-badge" title="Total users">${usersData.length}</div>
        </div>
      `;

      document.querySelectorAll('.stats-tab').forEach(tab => {
        tab.onclick = () => {
          const filter = tab.dataset.filter;
          if (activeFilter === filter) {
            activeFilter = null;
          } else {
            activeFilter = filter;
          }
          renderStatsBar();
          renderUsersList();
        };
      });
    }

    function renderUsersList() {
      if (activeFilter === 'patient') {
        // Patients are a read-only list for the stats panel
        $('#users-list-container').innerHTML = `
          <div class="panel" style="padding:24px;text-align:center;color:var(--text-muted);">
            <h4>Bemorlar tizimga kirish huquqiga ega emas. Bemorlarni boshqarish uchun <a href="#patients" style="color:var(--primary);font-weight:700;">Bemorlar</a> bo'limiga o'ting.</h4>
          </div>
        `;
        return;
      }

      const rolesToRender = activeFilter ? [activeFilter] : ['admin', 'doctor', 'clinician', 'receptionist'];
      let renderedAny = false;

      const groupHtml = rolesToRender.map(role => {
        const groupUsers = usersData.filter(u => u.role === role);
        if (!groupUsers.length) return '';

        renderedAny = true;
        const icon = {
          admin: iconLock,
          doctor: iconDoctor,
          clinician: iconPatients,
          receptionist: iconFile
        }[role] || iconPatients;

        const subtitleText = groupUsers.length === 1 ? '1 account' : `${groupUsers.length} accounts`;

        const rows = groupUsers.map(u => {
          const initialsStr = initials(u.name);
          const formattedDate = fmtDate(u.createdAt);
          const emailStr = escapeHtml(u.email || `${u.username}@caretrack.com`);

          return `
            <div class="user-card-row">
              <div class="user-info-section">
                <div class="user-avatar-circle avatar-${role}">${initialsStr}</div>
                <div class="user-name-date">
                  <div class="user-name-text">${escapeHtml(u.name)}</div>
                  <div class="user-date-text">${formattedDate}</div>
                </div>
              </div>
              <div class="user-email-section">
                ${iconMail}
                <span>${emailStr}</span>
              </div>
              <div class="row-actions">
                <button class="icon-btn action-edit-btn" data-edit-user="${u.id}" style="border: 1px solid var(--border); border-radius: 50%; width: 34px; height: 34px; display: inline-flex; align-items: center; justify-content: center; margin-right: 4px;" title="${t('common.edit')}">
                  ${iconEdit}
                </button>
                ${u.role !== 'admin' ? `
                <button class="icon-btn action-delete-btn" data-del-user="${u.id}" style="border: 1px solid var(--border); border-radius: 50%; width: 34px; height: 34px; display: inline-flex; align-items: center; justify-content: center;" title="${t('common.delete')}">
                  ${iconTrash}
                </button>
                ` : ''}
              </div>
            </div>
          `;
        }).join('');

        return `
          <div class="user-group-card">
            <div class="user-group-header group-header-${role}">
              <div class="user-group-icon">${icon}</div>
              <span class="user-group-title">${t('role.' + role)}</span>
              <span class="user-group-subtitle">${subtitleText}</span>
            </div>
            <div class="user-group-body">
              ${rows}
            </div>
          </div>
        `;
      }).join('');

      if (!renderedAny) {
        $('#users-list-container').innerHTML = emptyState(t('users.none'));
      } else {
        $('#users-list-container').innerHTML = groupHtml;
        wireUserActions();
      }
    }

    function wireUserActions() {
      document.querySelectorAll('[data-edit-user]').forEach(b => {
        b.onclick = () => {
          const user = usersData.find(x => x.id === b.dataset.editUser);
          userForm(user);
        };
      });
      document.querySelectorAll('[data-del-user]').forEach(b => {
        b.onclick = () => {
          if (b.dataset.delUser === state.user.id) {
            toast('Siz oʻzingizning hisobingizni oʻchira olmaysiz!', 'error');
            return;
          }
          confirmDialog(t('user.confirm_delete'), async () => {
            try {
              await api.del('/users/' + b.dataset.delUser);
              toast(t('user.deleted'));
              load();
            } catch (err) { toast(err.message, 'error'); }
          });
        };
      });
    }

    searchInput.oninput = debounce(load, 200);
    load();
  }

  async function userForm(user) {
    const isEdit = !!user;
    user = user || {};

    openModal(isEdit ? t('user.edit_title') : t('user.add_title'), spinner());

    try {
      if (!state.doctorsCache || !state.doctorsCache.length) {
        state.doctorsCache = await api.get('/doctors');
      }

      const doctorOptions = state.doctorsCache.map(d => `
        <option value="${d.id}" ${d.id === user.doctorId ? 'selected' : ''}>${escapeHtml(d.name)} (${escapeHtml(d.specialty)})</option>
      `).join('');

      const formHtml = `
        <form id="user-form">
          <div class="field">
            <label>${t('user.f_name')}</label>
            <input name="name" value="${escapeHtml(user.name || '')}" placeholder="Super Admin" required />
          </div>

          <div class="field">
            <label>${t('user.f_username')}</label>
            <input name="username" value="${escapeHtml(user.username || '')}" placeholder="admin" required />
          </div>

          <div class="field">
            <label>${t('user.f_email')}</label>
            <input type="email" name="email" value="${escapeHtml(user.email || '')}" placeholder="admin@caretrack.com" required />
          </div>

          <div class="field">
            <label>${t('user.f_password')}</label>
            <input type="password" name="password" placeholder="${isEdit ? 'Ushbu maydonni toʻldirish ixtiyoriy' : '••••••••'}" ${isEdit ? '' : 'required'} />
          </div>

          <div class="field">
            <label>${t('user.f_role')}</label>
            <select name="role" id="user-form-role" required>
              <option value="admin" ${user.role === 'admin' ? 'selected' : ''}>Super Admin</option>
              <option value="doctor" ${user.role === 'doctor' ? 'selected' : ''}>Shifokor</option>
              <option value="clinician" ${user.role === 'clinician' ? 'selected' : ''}>Klinik mutaxassis</option>
              <option value="receptionist" ${user.role === 'receptionist' ? 'selected' : ''}>Qabulxona xodimi</option>
            </select>
          </div>

          <div class="field" id="user-form-doctor-field" style="display:${user.role === 'doctor' ? '' : 'none'};">
            <label>${t('user.f_doctor')}</label>
            <select name="doctorId">
              <option value="">— Select Linked Doctor —</option>
              ${doctorOptions}
            </select>
          </div>

          <div class="modal-actions">
            <button type="button" class="btn btn-ghost" data-cancel>${t('common.cancel')}</button>
            <button type="submit" class="btn btn-primary">${t('common.save', null, 'Saqlash')}</button>
          </div>
        </form>
      `;

      openModal(isEdit ? t('user.edit_title') : t('user.add_title'), formHtml, (body) => {
        body.querySelector('[data-cancel]').onclick = closeModal;

        const roleSelect = body.querySelector('#user-form-role');
        const docField = body.querySelector('#user-form-doctor-field');
        roleSelect.onchange = () => {
          docField.style.display = roleSelect.value === 'doctor' ? '' : 'none';
        };

        body.querySelector('#user-form').onsubmit = async (e) => {
          e.preventDefault();
          const payload = formToObject(e.target);
          
          if (isEdit && payload.password === '') {
            delete payload.password;
          }

          try {
            if (isEdit) {
              await api.put('/users/' + user.id, payload);
              toast(t('user.updated'));
            } else {
              await api.post('/users', payload);
              toast(t('user.created'));
            }
            closeModal();
            renderUsers();
          } catch (err) { toast(err.message, 'error'); }
        };
      });

    } catch (err) {
      openModal(isEdit ? t('user.edit_title') : t('user.add_title'), emptyState(err.message));
    }
  }

  /* ----------------------------- utilities ----------------------------- */
  function formToObject(form) {
    const obj = {};
    new FormData(form).forEach((v, k) => { obj[k] = typeof v === 'string' ? v.trim() : v; });
    return obj;
  }
  function debounce(fn, ms) {
    let timer; return (...a) => { clearTimeout(timer); timer = setTimeout(() => fn(...a), ms); };
  }

  /* --------------------------- mobile sidebar --------------------------- */
  const sidebar = $('#sidebar'), overlay = $('#sidebar-overlay');
  $('#menu-btn').onclick = () => { sidebar.classList.add('open'); overlay.classList.add('show'); };
  function closeSidebar() { sidebar.classList.remove('open'); overlay.classList.remove('show'); }
  overlay.onclick = closeSidebar;

  // clicking the brand logo returns to the dashboard
  const brandHome = $('#brand-home');
  if (brandHome) {
    const goHome = () => { navigate('dashboard'); closeSidebar(); };
    brandHome.addEventListener('click', goHome);
    brandHome.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); goHome(); }
    });
  }

  /* ------------------------------- theme ------------------------------- */
  function setTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    try { localStorage.setItem('caretrack_theme', theme); } catch (e) {}
  }
  function toggleTheme() {
    const current = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
    setTheme(current === 'dark' ? 'light' : 'dark');
  }
  ['#theme-toggle', '#login-theme-toggle'].forEach((sel) => {
    const btn = document.querySelector(sel);
    if (btn) btn.addEventListener('click', toggleTheme);
  });

  /* ----------------------------- language ----------------------------- */
  document.querySelectorAll('.js-lang').forEach((sel) => {
    sel.value = window.i18n.getLang();
    sel.addEventListener('change', (e) => window.i18n.setLang(e.target.value));
  });

  window.addEventListener('lang:changed', () => {
    document.querySelectorAll('.js-lang').forEach((s) => { s.value = window.i18n.getLang(); });
    if (!state.user) return;            // login screen is handled by applyStatic
    applyRoleVisibility();              // re-translate the role badge
    if (state.titleKey) pageTitle.textContent = t(state.titleKey);
    if (state.render) state.render();   // re-render the current view
  });

  /* ------------------------------- icons ------------------------------- */
  const iconPlus = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>';
  const iconSearch = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>';
  const iconEdit = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.12 2.12 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>';
  const iconTrash = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>';
  const iconEye = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>';
  const iconBack = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/></svg>';
  const iconDoctor = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>';
  const iconPatients = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/></svg>';
  const iconFile = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>';
  const iconGrid = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/></svg>';
  const iconLock = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>';
  const iconPhone = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92z"/></svg>';
  const iconMail = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z"/><polyline points="22,6 12,13 2,6"/></svg>';
  const iconHeart = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>';

  /* ------------------------------- boot -------------------------------- */
  async function boot() {
    if (api.getToken()) {
      try {
        const { user } = await api.me();
        state.user = user;
        enterApp();
        return;
      } catch (_) { api.clearSession(); }
    }
    loginView.hidden = false;
    appView.hidden = true;
  }
  boot();
})();
