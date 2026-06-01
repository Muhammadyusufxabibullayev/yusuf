/* ===================================================================
   CareTrack Clinic MRMS - frontend application
   Vanilla JS single-page app. Handles auth, routing, RBAC-aware UI
   and CRUD for doctors, patients and diagnoses.
   =================================================================== */
(function () {
  'use strict';

  /* ----------------------------- state ----------------------------- */
  const state = {
    user: null,
    view: 'dashboard',
    doctorsCache: [],
    patientsCache: [],
  };

  const SEVERITIES = ['Mild', 'Moderate', 'Severe', 'Critical'];
  const DEPARTMENTS = ['General Practice', 'Cardiology', 'Neurology', 'Dermatology', 'Orthopedics'];

  /* --------------------------- permissions --------------------------- */
  // Mirrors the backend RBAC so the UI only shows allowed actions.
  const PERMS = {
    'doctor:create': ['admin'],
    'doctor:edit': ['admin'],
    'doctor:delete': ['admin'],
    'patient:create': ['admin', 'receptionist'],
    'patient:edit': ['admin', 'clinician'],
    'patient:delete': ['admin'],
    'patient:profile': ['admin', 'clinician'],
    'disease:view': ['admin', 'clinician'],
    'disease:create': ['admin', 'clinician'],
    'disease:edit': ['admin', 'clinician'],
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
    return date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  }
  function age(dob) {
    if (!dob) return '';
    const diff = Date.now() - new Date(dob).getTime();
    return Math.floor(diff / (365.25 * 24 * 3600 * 1000));
  }
  function severityBadge(sev) {
    const cls = { Mild: 'badge-mild', Moderate: 'badge-moderate', Severe: 'badge-severe', Critical: 'badge-critical' }[sev] || 'badge-gray';
    return `<span class="badge ${cls}">${escapeHtml(sev || '—')}</span>`;
  }
  function spinner() { return '<div class="loader"><div class="spinner"></div></div>'; }
  function emptyState(text) {
    return `<div class="empty"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg><p>${escapeHtml(text)}</p></div>`;
  }

  /* ------------------------------ toast ------------------------------ */
  function toast(message, type = 'success') {
    const root = $('#toast-root');
    const t = document.createElement('div');
    t.className = 'toast ' + type;
    t.textContent = message;
    root.appendChild(t);
    setTimeout(() => {
      t.style.transition = 'opacity .3s, transform .3s';
      t.style.opacity = '0';
      t.style.transform = 'translateX(20px)';
      setTimeout(() => t.remove(), 300);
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
    openModal('Please confirm', `
      <p style="font-size:14px;margin-bottom:20px;color:var(--text-muted)">${escapeHtml(message)}</p>
      <div class="modal-actions">
        <button class="btn btn-ghost" data-act="cancel">Cancel</button>
        <button class="btn btn-danger" data-act="ok">Delete</button>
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
    btn.disabled = true; btn.textContent = 'Signing in...';
    try {
      const { token, user } = await api.login($('#username').value.trim(), $('#password').value);
      api.setSession(token, user);
      state.user = user;
      enterApp();
    } catch (err) {
      loginError.textContent = err.message;
      loginError.hidden = false;
    } finally {
      btn.disabled = false; btn.textContent = 'Sign in';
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
    toast('Session expired, please sign in again', 'error');
    state.user = null;
    appView.hidden = true;
    loginView.hidden = false;
  });

  function applyRoleVisibility() {
    // hide nav links not permitted for this role
    document.querySelectorAll('.nav-link[data-roles]').forEach((link) => {
      const roles = link.dataset.roles.split(',');
      link.style.display = roles.includes(state.user.role) ? '' : 'none';
    });
    $('#user-name').textContent = state.user.name;
    $('#user-role').textContent = state.user.role;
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
      pageTitle.textContent = 'Patient profile';
      renderPatientProfile(id);
      return;
    }
    if (!isViewAllowed(route)) route = 'dashboard';
    state.view = route;
    location.hash = '#' + route;
    setActiveNav(route);
    const titles = { dashboard: 'Dashboard', doctors: 'Doctors', patients: 'Patients', diseases: 'Diagnoses' };
    pageTitle.textContent = titles[route] || 'Dashboard';
    ({ dashboard: renderDashboard, doctors: renderDoctors, patients: renderPatients, diseases: renderDiseases }[route])();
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
          <span class="bar-label">${escapeHtml(dept)}</span>
          <div class="bar-track"><div class="bar-fill" style="width:${(n / maxDept) * 100}%"></div></div>
          <span class="bar-val">${n}</span>
        </div>`).join('') || emptyState('No departments yet');

      const sevOrder = ['Mild', 'Moderate', 'Severe', 'Critical'];
      const sevRows = sevOrder.filter((k) => s.bySeverity[k]).map((k) => `
        <div class="bar-row">
          <span class="bar-label">${severityBadge(k)}</span>
          <div class="bar-track"><div class="bar-fill" style="width:${(s.bySeverity[k] / Math.max(1, ...Object.values(s.bySeverity))) * 100}%"></div></div>
          <span class="bar-val">${s.bySeverity[k]}</span>
        </div>`).join('') || emptyState('No diagnoses yet');

      const recent = s.recentPatients.map((p) => `
        <tr>
          <td><div class="avatar-name"><div class="avatar">${initials(p.name)}</div><div><div class="cell-main">${escapeHtml(p.name)}</div></div></div></td>
          <td>${p.doctorName ? escapeHtml(p.doctorName) : '<span class="cell-sub">Unassigned</span>'}</td>
          <td class="hide-sm">${fmtDate(p.createdAt)}</td>
        </tr>`).join('') || `<tr><td colspan="3">${emptyState('No recent patients')}</td></tr>`;

      content.innerHTML = `
        <div class="page-head"><div class="grow">
          <h3>Welcome back, ${escapeHtml(state.user.name.split(' ')[0])}</h3>
          <p>Overview of CareTrack Clinic operations</p>
        </div></div>

        <div class="cards">
          ${statCard('teal', s.totals.doctors, 'Doctors', iconDoctor)}
          ${statCard('blue', s.totals.patients, 'Patients', iconPatients)}
          ${statCard('violet', s.totals.diseases, 'Diagnoses', iconFile)}
          ${statCard('amber', s.totals.departments, 'Departments', iconGrid)}
        </div>

        <div class="grid-2">
          <div class="panel">
            <div class="panel-head">Patients by department</div>
            <div class="panel-body">${deptBars}</div>
          </div>
          <div class="panel">
            <div class="panel-head">Diagnoses by severity</div>
            <div class="panel-body">${sevRows}</div>
          </div>
        </div>

        <div class="panel" style="margin-top:20px">
          <div class="panel-head">Recently registered patients</div>
          <div class="table-wrap" style="border:none;box-shadow:none">
            <table><thead><tr><th>Patient</th><th>Assigned doctor</th><th class="hide-sm">Registered</th></tr></thead>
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
        <div class="grow"><h3>Doctors</h3><p>Manage doctor profiles and specialties</p></div>
        ${can('doctor:create') ? `<button class="btn btn-primary" id="add-doctor">${iconPlus} Add doctor</button>` : ''}
      </div>
      <div class="toolbar">
        <div class="search-box">${iconSearch}<input id="doc-search" placeholder="Search doctors, specialty, department..." /></div>
        <select id="doc-dept"><option value="">All departments</option>${DEPARTMENTS.map((d) => `<option>${d}</option>`).join('')}</select>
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
    if (!docs.length) return emptyState('No doctors found');
    const canEdit = can('doctor:edit'), canDel = can('doctor:delete');
    const rows = docs.map((d) => `
      <tr>
        <td><div class="avatar-name"><div class="avatar">${initials(d.name)}</div>
          <div><div class="cell-main">${escapeHtml(d.name)}</div><div class="cell-sub">${escapeHtml(d.email || '')}</div></div></div></td>
        <td><span class="badge badge-teal">${escapeHtml(d.specialty)}</span></td>
        <td class="hide-sm">${escapeHtml(d.department)}</td>
        <td class="hide-sm">${escapeHtml(d.phone || '—')}</td>
        <td><span class="badge badge-gray">${d.patientCount} patients</span></td>
        <td><div class="row-actions">
          ${canEdit ? `<button class="icon-btn" data-edit="${d.id}" title="Edit">${iconEdit}</button>` : ''}
          ${canDel ? `<button class="icon-btn" data-del="${d.id}" title="Delete">${iconTrash}</button>` : ''}
        </div></td>
      </tr>`).join('');
    return `<div class="table-wrap"><table>
      <thead><tr><th>Doctor</th><th>Specialty</th><th class="hide-sm">Department</th><th class="hide-sm">Phone</th><th>Patients</th><th></th></tr></thead>
      <tbody>${rows}</tbody></table></div>`;
  }

  function wireDoctorRows() {
    document.querySelectorAll('[data-edit]').forEach((b) => {
      b.onclick = () => { const d = state.doctorsCache.find((x) => x.id === b.dataset.edit); doctorForm(d); };
    });
    document.querySelectorAll('[data-del]').forEach((b) => {
      b.onclick = () => confirmDialog('Delete this doctor? Their patients will be left unassigned.', async () => {
        try { await api.del('/doctors/' + b.dataset.del); toast('Doctor deleted'); renderDoctors(); }
        catch (err) { toast(err.message, 'error'); }
      });
    });
  }

  function doctorForm(doc) {
    const isEdit = !!doc;
    doc = doc || {};
    openModal(isEdit ? 'Edit doctor' : 'Add doctor', `
      <form id="doctor-form">
        <div class="field"><label>Full name *</label><input name="name" value="${escapeHtml(doc.name || '')}" required></div>
        <div class="form-row">
          <div class="field"><label>Specialty *</label><input name="specialty" value="${escapeHtml(doc.specialty || '')}" required></div>
          <div class="field"><label>Department *</label>
            <select name="department" required>${DEPARTMENTS.map((d) => `<option ${d === doc.department ? 'selected' : ''}>${d}</option>`).join('')}</select>
          </div>
        </div>
        <div class="form-row">
          <div class="field"><label>Phone</label><input name="phone" value="${escapeHtml(doc.phone || '')}"></div>
          <div class="field"><label>Email</label><input name="email" type="email" value="${escapeHtml(doc.email || '')}"></div>
        </div>
        <div class="modal-actions">
          <button type="button" class="btn btn-ghost" data-cancel>Cancel</button>
          <button type="submit" class="btn btn-primary">${isEdit ? 'Save changes' : 'Create doctor'}</button>
        </div>
      </form>`, (body) => {
      body.querySelector('[data-cancel]').onclick = closeModal;
      body.querySelector('#doctor-form').onsubmit = async (e) => {
        e.preventDefault();
        const payload = formToObject(e.target);
        try {
          if (isEdit) { await api.put('/doctors/' + doc.id, payload); toast('Doctor updated'); }
          else { await api.post('/doctors', payload); toast('Doctor created'); }
          closeModal(); renderDoctors();
        } catch (err) { toast(err.message, 'error'); }
      };
    });
  }

  /* ============================= PATIENTS ============================= */
  async function renderPatients() {
    content.innerHTML = `
      <div class="page-head">
        <div class="grow"><h3>Patients</h3><p>Patient records and assigned doctors</p></div>
        ${can('patient:create') ? `<button class="btn btn-primary" id="add-patient">${iconPlus} Register patient</button>` : ''}
      </div>
      <div class="toolbar">
        <div class="search-box">${iconSearch}<input id="pat-search" placeholder="Search patients by name, phone, address..." /></div>
        <select id="pat-doctor"><option value="">All doctors</option></select>
      </div>
      <div id="patients-table">${spinner()}</div>`;

    // populate doctor filter
    try {
      state.doctorsCache = await api.get('/doctors');
      $('#pat-doctor').innerHTML = '<option value="">All doctors</option>' +
        state.doctorsCache.map((d) => `<option value="${d.id}">${escapeHtml(d.name)}</option>`).join('');
    } catch (_) {}

    if (can('patient:create')) $('#add-patient').onclick = () => patientForm();
    const search = $('#pat-search'), docSel = $('#pat-doctor');
    const load = debounce(async () => {
      const q = api.buildQuery({ search: search.value, doctorId: docSel.value });
      try {
        const patients = await api.get('/patients' + q);
        state.patientsCache = patients;
        $('#patients-table').innerHTML = patientsTable(patients);
        wirePatientRows();
      } catch (err) { $('#patients-table').innerHTML = emptyState(err.message); }
    }, 200);
    search.oninput = load; docSel.onchange = load;
    load();
  }

  function patientsTable(patients) {
    if (!patients.length) return emptyState('No patients found');
    const canEdit = can('patient:edit'), canDel = can('patient:delete'), canProfile = can('patient:profile');
    const rows = patients.map((p) => `
      <tr>
        <td><div class="avatar-name"><div class="avatar">${initials(p.name)}</div>
          <div><div class="cell-main">${escapeHtml(p.name)}</div><div class="cell-sub">${escapeHtml(p.gender || '')}${p.dob ? ', ' + age(p.dob) + ' yrs' : ''}</div></div></div></td>
        <td class="hide-sm">${escapeHtml(p.phone || '—')}</td>
        <td>${p.doctorName ? `<span class="badge badge-blue">${escapeHtml(p.doctorName)}</span>` : '<span class="cell-sub">Unassigned</span>'}</td>
        <td><span class="badge badge-gray">${p.diseaseCount} dx</span></td>
        <td><div class="row-actions">
          ${canProfile ? `<button class="icon-btn" data-view-p="${p.id}" title="View profile">${iconEye}</button>` : ''}
          ${canEdit ? `<button class="icon-btn" data-edit-p="${p.id}" title="Edit">${iconEdit}</button>` : ''}
          ${canDel ? `<button class="icon-btn" data-del-p="${p.id}" title="Delete">${iconTrash}</button>` : ''}
        </div></td>
      </tr>`).join('');
    return `<div class="table-wrap"><table>
      <thead><tr><th>Patient</th><th class="hide-sm">Phone</th><th>Assigned doctor</th><th>Diagnoses</th><th></th></tr></thead>
      <tbody>${rows}</tbody></table></div>`;
  }

  function wirePatientRows() {
    document.querySelectorAll('[data-view-p]').forEach((b) => { b.onclick = () => navigate('patient/' + b.dataset.viewP); });
    document.querySelectorAll('[data-edit-p]').forEach((b) => {
      b.onclick = () => { const p = state.patientsCache.find((x) => x.id === b.dataset.editP); patientForm(p); };
    });
    document.querySelectorAll('[data-del-p]').forEach((b) => {
      b.onclick = () => confirmDialog('Delete this patient and all their diagnosis records?', async () => {
        try { await api.del('/patients/' + b.dataset.delP); toast('Patient deleted'); renderPatients(); }
        catch (err) { toast(err.message, 'error'); }
      });
    });
  }

  async function patientForm(patient) {
    const isEdit = !!patient;
    patient = patient || {};
    // ensure doctors are loaded for the dropdown
    if (!state.doctorsCache.length) {
      try { state.doctorsCache = await api.get('/doctors'); } catch (_) {}
    }
    const docOptions = '<option value="">— Unassigned —</option>' +
      state.doctorsCache.map((d) => `<option value="${d.id}" ${d.id === patient.doctorId ? 'selected' : ''}>${escapeHtml(d.name)} (${escapeHtml(d.specialty)})</option>`).join('');

    openModal(isEdit ? 'Edit patient' : 'Register patient', `
      <form id="patient-form">
        <div class="field"><label>Full name *</label><input name="name" value="${escapeHtml(patient.name || '')}" required></div>
        <div class="form-row">
          <div class="field"><label>Date of birth *</label><input name="dob" type="date" value="${escapeHtml(patient.dob || '')}" required></div>
          <div class="field"><label>Gender *</label>
            <select name="gender" required>
              <option value="">Select...</option>
              ${['Male', 'Female', 'Other'].map((g) => `<option ${g === patient.gender ? 'selected' : ''}>${g}</option>`).join('')}
            </select></div>
        </div>
        <div class="field"><label>Phone</label><input name="phone" value="${escapeHtml(patient.phone || '')}"></div>
        <div class="field"><label>Address</label><input name="address" value="${escapeHtml(patient.address || '')}"></div>
        <div class="field"><label>Assigned doctor</label><select name="doctorId">${docOptions}</select></div>
        <div class="modal-actions">
          <button type="button" class="btn btn-ghost" data-cancel>Cancel</button>
          <button type="submit" class="btn btn-primary">${isEdit ? 'Save changes' : 'Register'}</button>
        </div>
      </form>`, (body) => {
      body.querySelector('[data-cancel]').onclick = closeModal;
      body.querySelector('#patient-form').onsubmit = async (e) => {
        e.preventDefault();
        const payload = formToObject(e.target);
        try {
          if (isEdit) { await api.put('/patients/' + patient.id, payload); toast('Patient updated'); }
          else { await api.post('/patients', payload); toast('Patient registered'); }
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
            ${can('disease:edit') ? `<button class="icon-btn" data-edit-dx="${d.id}" title="Edit">${iconEdit}</button>` : ''}
            ${can('disease:delete') ? `<button class="icon-btn" data-del-dx="${d.id}" title="Delete">${iconTrash}</button>` : ''}
          </div></td>
        </tr>`).join('') : `<tr><td colspan="5">${emptyState('No diagnoses recorded for this patient')}</td></tr>`;

      content.innerHTML = `
        <div class="back-link" id="back">${iconBack} Back to patients</div>
        <div class="profile-grid">
          <div>
            <div class="profile-card">
              <div class="profile-avatar">${initials(p.name)}</div>
              <h3>${escapeHtml(p.name)}</h3>
              <p style="color:var(--text-muted);font-size:13px">${escapeHtml(p.gender || '')}${p.dob ? ' · ' + age(p.dob) + ' years' : ''}</p>
              <div class="profile-meta">
                <div class="meta-item"><span class="k">Date of birth</span><span class="v">${fmtDate(p.dob)}</span></div>
                <div class="meta-item"><span class="k">Phone</span><span class="v">${escapeHtml(p.phone || '—')}</span></div>
                <div class="meta-item"><span class="k">Address</span><span class="v">${escapeHtml(p.address || '—')}</span></div>
                <div class="meta-item"><span class="k">Registered</span><span class="v">${fmtDate(p.createdAt)}</span></div>
              </div>
            </div>
            <div class="panel" style="margin-top:18px">
              <div class="panel-head">Assigned doctor</div>
              <div class="panel-body">
                ${p.doctor ? `
                  <div class="avatar-name"><div class="avatar">${initials(p.doctor.name)}</div>
                    <div><div class="cell-main">${escapeHtml(p.doctor.name)}</div>
                    <div class="cell-sub">${escapeHtml(p.doctor.specialty)} · ${escapeHtml(p.doctor.department)}</div></div></div>
                  <div class="meta-item" style="margin-top:14px"><span class="k">Phone</span><span class="v">${escapeHtml(p.doctor.phone || '—')}</span></div>
                ` : '<p class="cell-sub">No doctor assigned</p>'}
              </div>
            </div>
          </div>

          <div class="panel">
            <div class="panel-head" style="justify-content:space-between">
              <span>Diagnoses &amp; conditions (${p.diseases.length})</span>
              ${canDisease ? `<button class="btn btn-primary btn-sm" id="add-dx">${iconPlus} Add diagnosis</button>` : ''}
            </div>
            <div class="table-wrap" style="border:none;box-shadow:none">
              <table><thead><tr><th>ICD</th><th>Diagnosis</th><th>Severity</th><th class="hide-sm">Date</th><th></th></tr></thead>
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
        b.onclick = () => confirmDialog('Delete this diagnosis record?', async () => {
          try { await api.del('/diseases/' + b.dataset.delDx); toast('Diagnosis deleted'); renderPatientProfile(id); }
          catch (err) { toast(err.message, 'error'); }
        });
      });
    } catch (err) { content.innerHTML = `<div class="back-link" id="back">${iconBack} Back</div>` + emptyState(err.message); const bk = $('#back'); if (bk) bk.onclick = () => navigate('patients'); }
  }

  /* ============================= DISEASES ============================= */
  async function renderDiseases() {
    if (!can('disease:view')) { navigate('dashboard'); return; }
    content.innerHTML = `
      <div class="page-head">
        <div class="grow"><h3>Diagnoses</h3><p>All recorded conditions across patients</p></div>
        ${can('disease:create') ? `<button class="btn btn-primary" id="add-dx2">${iconPlus} Add diagnosis</button>` : ''}
      </div>
      <div class="toolbar">
        <div class="search-box">${iconSearch}<input id="dx-search" placeholder="Search by name, ICD code, description..." /></div>
        <select id="dx-sev"><option value="">All severities</option>${SEVERITIES.map((s) => `<option>${s}</option>`).join('')}</select>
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
    if (!list.length) return emptyState('No diagnoses found');
    const canEdit = can('disease:edit'), canDel = can('disease:delete');
    const rows = list.map((d) => `
      <tr>
        <td><span class="badge badge-blue">${escapeHtml(d.icdCode)}</span></td>
        <td><div class="cell-main">${escapeHtml(d.name)}</div><div class="cell-sub">${escapeHtml(d.description || '')}</div></td>
        <td>${escapeHtml(d.patientName || '—')}</td>
        <td>${severityBadge(d.severity)}</td>
        <td class="hide-sm">${fmtDate(d.diagnosisDate)}</td>
        <td><div class="row-actions">
          ${canEdit ? `<button class="icon-btn" data-edit-dx="${d.id}" title="Edit">${iconEdit}</button>` : ''}
          ${canDel ? `<button class="icon-btn" data-del-dx="${d.id}" title="Delete">${iconTrash}</button>` : ''}
        </div></td>
      </tr>`).join('');
    return `<div class="table-wrap"><table>
      <thead><tr><th>ICD</th><th>Diagnosis</th><th>Patient</th><th>Severity</th><th class="hide-sm">Date</th><th></th></tr></thead>
      <tbody>${rows}</tbody></table></div>`;
  }

  function wireDiseaseRows(list) {
    document.querySelectorAll('[data-edit-dx]').forEach((b) => {
      b.onclick = () => { const d = list.find((x) => x.id === b.dataset.editDx); diseaseForm(d, null, renderDiseases); };
    });
    document.querySelectorAll('[data-del-dx]').forEach((b) => {
      b.onclick = () => confirmDialog('Delete this diagnosis record?', async () => {
        try { await api.del('/diseases/' + b.dataset.delDx); toast('Diagnosis deleted'); renderDiseases(); }
        catch (err) { toast(err.message, 'error'); }
      });
    });
  }

  async function diseaseForm(dx, fixedPatient, onDone) {
    const isEdit = !!dx;
    dx = dx || {};
    // patient selector (unless fixed to a specific patient profile)
    let patientField;
    if (fixedPatient) {
      patientField = `<div class="field"><label>Patient</label><input value="${escapeHtml(fixedPatient.name)}" disabled>
        <input type="hidden" name="patientId" value="${fixedPatient.id}"></div>`;
    } else {
      if (!state.patientsCache.length) { try { state.patientsCache = await api.get('/patients'); } catch (_) {} }
      const opts = state.patientsCache.map((p) => `<option value="${p.id}" ${p.id === dx.patientId ? 'selected' : ''}>${escapeHtml(p.name)}</option>`).join('');
      patientField = `<div class="field"><label>Patient *</label><select name="patientId" required><option value="">Select patient...</option>${opts}</select></div>`;
    }

    openModal(isEdit ? 'Edit diagnosis' : 'Add diagnosis', `
      <form id="disease-form">
        ${patientField}
        <div class="form-row">
          <div class="field"><label>ICD code *</label><input name="icdCode" value="${escapeHtml(dx.icdCode || '')}" placeholder="e.g. I10" required></div>
          <div class="field"><label>Severity</label>
            <select name="severity">${SEVERITIES.map((s) => `<option ${s === (dx.severity || 'Mild') ? 'selected' : ''}>${s}</option>`).join('')}</select></div>
        </div>
        <div class="field"><label>Diagnosis name *</label><input name="name" value="${escapeHtml(dx.name || '')}" required></div>
        <div class="field"><label>Description</label><textarea name="description">${escapeHtml(dx.description || '')}</textarea></div>
        <div class="field"><label>Diagnosis date</label><input name="diagnosisDate" type="date" value="${escapeHtml(dx.diagnosisDate || new Date().toISOString().slice(0, 10))}"></div>
        <div class="modal-actions">
          <button type="button" class="btn btn-ghost" data-cancel>Cancel</button>
          <button type="submit" class="btn btn-primary">${isEdit ? 'Save changes' : 'Add diagnosis'}</button>
        </div>
      </form>`, (body) => {
      body.querySelector('[data-cancel]').onclick = closeModal;
      body.querySelector('#disease-form').onsubmit = async (e) => {
        e.preventDefault();
        const payload = formToObject(e.target);
        try {
          if (isEdit) { await api.put('/diseases/' + dx.id, payload); toast('Diagnosis updated'); }
          else { await api.post('/diseases', payload); toast('Diagnosis added'); }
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
    let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
  }

  /* --------------------------- mobile sidebar --------------------------- */
  const sidebar = $('#sidebar'), overlay = $('#sidebar-overlay');
  $('#menu-btn').onclick = () => { sidebar.classList.add('open'); overlay.classList.add('show'); };
  function closeSidebar() { sidebar.classList.remove('open'); overlay.classList.remove('show'); }
  overlay.onclick = closeSidebar;

  /* ------------------------------- theme ------------------------------- */
  // The saved theme is applied before paint by an inline script in index.html.
  // Here we just handle toggling and persist the choice.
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
