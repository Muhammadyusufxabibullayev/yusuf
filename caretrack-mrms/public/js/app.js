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
  const DEPARTMENTS = ['General Practice', 'Cardiology', 'Neurology', 'Dermatology', 'Orthopedics'];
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
    'patient:edit': ['admin', 'clinician', 'doctor'],
    'patient:delete': ['admin'],
    'patient:profile': ['admin', 'clinician', 'doctor'],
    'disease:view': ['admin', 'clinician', 'doctor'],
    'disease:create': ['admin', 'clinician', 'doctor'],
    'disease:edit': ['admin', 'clinician', 'doctor'],
    'disease:delete': ['admin'],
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
    try {
      return date.toLocaleDateString(window.i18n.getLocale(), { day: '2-digit', month: 'short', year: 'numeric' });
    } catch (e) {
      return date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
    }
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

  function applyRoleVisibility() {
    document.querySelectorAll('.nav-link[data-roles]').forEach((link) => {
      const roles = link.dataset.roles.split(',');
      link.style.display = roles.includes(state.user.role) ? '' : 'none';
    });
    $('#user-name').textContent = state.user.name;
    $('#user-role').textContent = t('role.' + state.user.role, null, state.user.role);
    $('#user-avatar').textContent = initials(state.user.name);
  }

  function enterApp() {
    loginView.hidden = true;
    appView.hidden = false;
    applyRoleVisibility();
    const initial = (location.hash || '#dashboard').slice(1);
    navigate(initial.startsWith('patient/') ? initial : (isViewAllowed(initial) ? initial : 'dashboard'));
  }

  function isViewAllowed(view) {
    if (view === 'diseases') return can('disease:view');
    return ['dashboard', 'doctors', 'patients'].includes(view);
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
      state.view = 'patient';
      state.titleKey = 'title.profile';
      pageTitle.textContent = t('title.profile');
      state.render = () => renderPatientProfile(id);
      state.render();
      return;
    }
    if (!isViewAllowed(route)) route = 'dashboard';
    state.view = route;
    location.hash = '#' + route;
    setActiveNav(route);
    state.titleKey = 'title.' + route;
    pageTitle.textContent = t(state.titleKey);
    const map = { dashboard: renderDashboard, doctors: renderDoctors, patients: renderPatients, diseases: renderDiseases };
    state.render = map[route];
    state.render();
  }

  window.addEventListener('hashchange', () => {
    if (!state.user) return;
    const route = location.hash.slice(1);
    if (route && route !== state.view && !route.startsWith('patient/')) {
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
  async function renderDoctors() {
    content.innerHTML = `
      <div class="page-head">
        <div class="grow"><h3>${t('title.doctors')}</h3><p>${t('doctors.subtitle')}</p></div>
        ${can('doctor:create') ? `<button class="btn btn-primary" id="add-doctor">${iconPlus} ${t('doctors.add')}</button>` : ''}
      </div>
      <div class="toolbar">
        <div class="search-box">${iconSearch}<input id="doc-search" placeholder="${t('doctors.search_ph')}" /></div>
        <select id="doc-dept"><option value="">${t('common.all_departments')}</option>${DEPARTMENTS.map((d) => `<option value="${d}">${escapeHtml(tDept(d))}</option>`).join('')}</select>
      </div>
      <div id="doctors-table">${spinner()}</div>`;

    if (can('doctor:create')) $('#add-doctor').onclick = () => doctorForm();
    const search = $('#doc-search'), dept = $('#doc-dept');
    const load = debounce(async () => {
      const q = api.buildQuery({ search: search.value, department: dept.value });
      try {
        const docs = await api.get('/doctors' + q);
        state.doctorsCache = docs;
        $('#doctors-table').innerHTML = doctorsTable(docs);
        wireDoctorRows();
      } catch (err) { $('#doctors-table').innerHTML = emptyState(err.message); }
    }, 200);
    search.oninput = load; dept.onchange = load;
    load();
  }

  function doctorsTable(docs) {
    if (!docs.length) return emptyState(t('doctors.none'));
    const canEdit = can('doctor:edit'), canDel = can('doctor:delete');
    const rows = docs.map((d) => `
      <tr>
        <td><div class="avatar-name"><div class="avatar">${initials(d.name)}</div>
          <div><div class="cell-main">${escapeHtml(d.name)}</div><div class="cell-sub">${escapeHtml(d.email || '')}</div></div></div></td>
        <td><span class="badge badge-teal">${escapeHtml(d.specialty)}</span></td>
        <td class="hide-sm">${escapeHtml(tDept(d.department))}</td>
        <td class="hide-sm">${escapeHtml(d.phone || '—')}</td>
        <td><span class="badge badge-gray">${t('doctors.count', { n: d.patientCount })}</span></td>
        <td><div class="row-actions">
          ${canEdit ? `<button class="icon-btn" data-edit="${d.id}">${iconEdit}</button>` : ''}
          ${canDel ? `<button class="icon-btn" data-del="${d.id}">${iconTrash}</button>` : ''}
        </div></td>
      </tr>`).join('');
    return `<div class="table-wrap"><table>
      <thead><tr><th>${t('doctors.col_doctor')}</th><th>${t('doctors.col_specialty')}</th><th class="hide-sm">${t('doctors.col_department')}</th><th class="hide-sm">${t('doctors.col_phone')}</th><th>${t('doctors.col_patients')}</th><th></th></tr></thead>
      <tbody>${rows}</tbody></table></div>`;
  }

  function wireDoctorRows() {
    document.querySelectorAll('[data-edit]').forEach((b) => {
      b.onclick = () => { const d = state.doctorsCache.find((x) => x.id === b.dataset.edit); doctorForm(d); };
    });
    document.querySelectorAll('[data-del]').forEach((b) => {
      b.onclick = () => confirmDialog(t('doctor.confirm_delete'), async () => {
        try { await api.del('/doctors/' + b.dataset.del); toast(t('doctor.deleted')); renderDoctors(); }
        catch (err) { toast(err.message, 'error'); }
      });
    });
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
        <div class="search-box">${iconSearch}<input id="pat-search" placeholder="${t('patients.search_ph')}" /></div>
        <select id="pat-doctor"><option value="">${t('common.all_doctors')}</option></select>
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
      $('#pat-doctor').innerHTML = `<option value="">${t('common.all_doctors')}</option>` +
        state.doctorsCache.map((d) => `<option value="${d.id}">${escapeHtml(d.name)}</option>`).join('');
    } catch (_) {}

    if (can('patient:create')) $('#add-patient').onclick = () => patientForm();
    const search = $('#pat-search'), docSel = $('#pat-doctor');
    const load = debounce(async () => {
      const q = api.buildQuery({ search: search.value, doctorId: docSel.value });
      try {
        const patients = await api.get('/patients' + q);
        state.patientsCache = patients;
        $('#patients-list').innerHTML = patientsCards(patients);
        wirePatientRows();
      } catch (err) { $('#patients-list').innerHTML = emptyState(err.message); }
    }, 200);
    search.oninput = load; docSel.onchange = load;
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
  async function renderPatientProfile(id) {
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
      if (canDisease) $('#add-dx').onclick = () => diseaseForm(null, { id: p.id, name: p.name }, () => renderPatientProfile(id));
      document.querySelectorAll('[data-edit-dx]').forEach((b) => {
        b.onclick = () => { const d = p.diseases.find((x) => x.id === b.dataset.editDx); diseaseForm(d, { id: p.id, name: p.name }, () => renderPatientProfile(id)); };
      });
      document.querySelectorAll('[data-del-dx]').forEach((b) => {
        b.onclick = () => confirmDialog(t('dx.confirm_delete'), async () => {
          try { await api.del('/diseases/' + b.dataset.delDx); toast(t('dx.deleted')); renderPatientProfile(id); }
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
    content.innerHTML = `
      <div class="page-head">
        <div class="grow"><h3>${t('title.diagnoses')}</h3><p>${t('dx.subtitle')}</p></div>
        ${can('disease:create') ? `<button class="btn btn-primary" id="add-dx2">${iconPlus} ${t('dx.add')}</button>` : ''}
      </div>
      <div class="toolbar">
        <div class="search-box">${iconSearch}<input id="dx-search" placeholder="${t('dx.search_ph')}" /></div>
        <select id="dx-sev"><option value="">${t('common.all_severities')}</option>${SEVERITIES.map((s) => `<option value="${s}">${tSeverity(s)}</option>`).join('')}</select>
      </div>
      <div id="diseases-table">${spinner()}</div>`;

    if (can('disease:create')) $('#add-dx2').onclick = async () => {
      if (!state.patientsCache.length) { try { state.patientsCache = await api.get('/patients'); } catch (_) {} }
      diseaseForm(null, null, renderDiseases);
    };
    const search = $('#dx-search'), sev = $('#dx-sev');
    const load = debounce(async () => {
      const q = api.buildQuery({ search: search.value, severity: sev.value });
      try {
        const list = await api.get('/diseases' + q);
        $('#diseases-table').innerHTML = diseasesTable(list);
        wireDiseaseRows(list);
      } catch (err) { $('#diseases-table').innerHTML = emptyState(err.message); }
    }, 200);
    search.oninput = load; sev.onchange = load;
    load();
  }

  function diseasesTable(list) {
    if (!list.length) return emptyState(t('dx.none'));
    const canEdit = can('disease:edit'), canDel = can('disease:delete');
    const rows = list.map((d) => `
      <tr>
        <td><span class="badge badge-blue">${escapeHtml(d.icdCode)}</span></td>
        <td><div class="cell-main">${escapeHtml(d.name)}</div><div class="cell-sub">${escapeHtml(d.description || '')}</div></td>
        <td>${escapeHtml(d.patientName || '—')}</td>
        <td>${severityBadge(d.severity)}</td>
        <td class="hide-sm">${fmtDate(d.diagnosisDate)}</td>
        <td><div class="row-actions">
          ${canEdit ? `<button class="icon-btn" data-edit-dx="${d.id}">${iconEdit}</button>` : ''}
          ${canDel ? `<button class="icon-btn" data-del-dx="${d.id}">${iconTrash}</button>` : ''}
        </div></td>
      </tr>`).join('');
    return `<div class="table-wrap"><table>
      <thead><tr><th>${t('dx.col_icd')}</th><th>${t('dx.col_diagnosis')}</th><th>${t('dx.col_patient')}</th><th>${t('dx.col_severity')}</th><th class="hide-sm">${t('dx.col_date')}</th><th></th></tr></thead>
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
