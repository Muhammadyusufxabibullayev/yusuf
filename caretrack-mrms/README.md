# CareTrack Clinic — Medical Records Management System (MRMS)

A full‑stack **Medical Records Management System** built for the *CareTrack Clinic*
scenario (Pearson BTEC Level 3 — Unit 25: Full Stack Development).

The system lets clinic staff manage **Doctors**, **Patients** and
**Diseases / Diagnoses**, view a complete patient profile (assigned doctor +
diagnosis history), search and filter records, and sign in under
**role‑based access control**.

| Layer | Technology |
|-------|------------|
| Frontend | HTML, CSS, vanilla JavaScript (single‑page app) |
| Backend | Node.js + **Express.js** REST API |
| Storage | A single **JSON file** (`server/data/db.json`) |
| Auth | JWT sessions (HMAC‑SHA256) + scrypt password hashing — Node `crypto` |

> Express is the **only** external dependency. Everything else uses the Node
> standard library, so installation is fast and reliable.

---

## Quick start

```bash
# 1. Install the one dependency
npm install

# 2. Start the server
npm start

# 3. Open the app
#    http://localhost:3000
```

On first run the app creates and **seeds** `server/data/db.json` automatically
(5 doctors, 5 patients, 6 diagnoses) and hashes the demo passwords.

### Demo accounts

| Role | Username | Password | Can do |
|------|----------|----------|--------|
| Administrator | `admin` | `admin123` | Everything (full CRUD + settings) |
| Clinician | `clinician` | `clinic123` | View & update Patients and Diagnoses |
| Receptionist | `reception` | `reception123` | Register new Patients, view Doctors |
| Doctor | `srahimov` | `doctor123` | Sign in to their own account; see & manage only **their own** patients and diagnoses |

> Every doctor created in the system gets a **login account** (username + password set
> when the doctor is added). Other seeded doctors: `nismoilova`, `jtoshmatov`,
> `gsaidova`, `ayusupov` — all with password `doctor123`.

---

## Features

- **Doctor management** — create, view, update, delete (name, specialty, department, contact). Creating a doctor also creates a **login account** for them.
- **Doctor self‑service portal** — a doctor signs in and sees only **their own** patients and diagnoses (data scoped server‑side by their `doctorId`).
- **Patient management** — register, view, update, delete; each patient is assigned to one doctor.
- **Disease / Diagnosis management** — ICD code, name, description, severity, date; each belongs to one patient.
- **Full patient profile** — shows the assigned doctor and the complete list of diagnoses.
- **Search & filter** across doctors (by specialty/department), patients (by doctor) and diagnoses (by severity).
- **Dashboard** — totals, patients‑per‑department and diagnoses‑by‑severity charts, recent registrations.
- **Role‑based access control (RBAC)** — enforced on both the API and the UI.
- **Dark & light mode** — theme toggle in the top bar and on the login screen; the choice is saved and respects the OS preference by default.
- **Responsive, modern UI** — works on desktop, tablet and mobile.

---

## Role‑based access control (RBAC) matrix

| Action | Administrator | Clinician | Receptionist | Doctor |
|--------|:---:|:---:|:---:|:---:|
| View doctors | ✅ | ✅ | ✅ | ✅ |
| Create / edit / delete doctors | ✅ | — | — | — |
| View patients | ✅ (all) | ✅ (all) | ✅ (all) | ✅ (own only) |
| Register (create) patient | ✅ | — | ✅ | — |
| Update patient | ✅ | ✅ | — | ✅ (own only) |
| Delete patient | ✅ | — | — | — |
| View patient profile (with diagnoses) | ✅ | ✅ | — | ✅ (own only) |
| View / create / edit diagnoses | ✅ | ✅ | — | ✅ (own only) |
| Delete diagnoses | ✅ | — | — | — |

Access is checked **server‑side** by `requireRole(...)` middleware (`server/auth.js`)
and mirrored **client‑side** by the `PERMS` map (`public/js/app.js`) so the UI only
shows permitted actions.

---

## Data model (ERD)

```
┌──────────────┐         ┌──────────────┐         ┌──────────────────┐
│   DOCTOR     │         │   PATIENT    │         │ DISEASE/DIAGNOSIS │
├──────────────┤         ├──────────────┤         ├──────────────────┤
│ id (PK)      │1       *│ id (PK)      │1       *│ id (PK)          │
│ name         │─────────│ doctorId (FK)│─────────│ patientId (FK)   │
│ specialty    │         │ name         │         │ icdCode          │
│ department   │         │ dob          │         │ name             │
│ phone        │         │ gender       │         │ description      │
│ email        │         │ phone        │         │ severity         │
│ createdAt    │         │ address      │         │ diagnosisDate    │
└──────────────┘         │ createdAt    │         │ createdAt        │
                         └──────────────┘         └──────────────────┘

Relationships
  • One DOCTOR  has many PATIENTS      (Doctor 1 ── * Patient)
  • One PATIENT belongs to one DOCTOR  (Patient * ── 1 Doctor)
  • One PATIENT has many DIAGNOSES     (Patient 1 ── * Disease)
  • One DIAGNOSIS belongs to one PATIENT (Disease * ── 1 Patient)
```

### Data dictionary

**doctors**

| Field | Type | Notes |
|-------|------|-------|
| id | string | Primary key, e.g. `doc-ab12cd` |
| name | string | Required |
| specialty | string | Required |
| department | string | Required (e.g. Cardiology) |
| phone | string | Optional |
| email | string | Optional |
| createdAt | ISO date‑time | Set on creation |

**patients**

| Field | Type | Notes |
|-------|------|-------|
| id | string | Primary key, e.g. `pat-ab12cd` |
| name | string | Required |
| dob | date (YYYY‑MM‑DD) | Required |
| gender | string | Required (Male/Female/Other) |
| phone | string | Optional |
| address | string | Optional |
| doctorId | string \| null | Foreign key → doctors.id |
| createdAt | ISO date‑time | Set on creation |

**diseases**

| Field | Type | Notes |
|-------|------|-------|
| id | string | Primary key, e.g. `dis-ab12cd` |
| patientId | string | Foreign key → patients.id (required) |
| icdCode | string | Required (e.g. I10) |
| name | string | Required |
| description | string | Optional |
| severity | string | Mild / Moderate / Severe / Critical |
| diagnosisDate | date (YYYY‑MM‑DD) | Defaults to today |
| createdAt | ISO date‑time | Set on creation |

**users**

| Field | Type | Notes |
|-------|------|-------|
| id | string | Primary key |
| username | string | Unique login |
| password | string | scrypt hash — never plain text |
| name | string | Display name |
| role | string | admin / clinician / receptionist |

---

## REST API reference

All `/api` routes (except login) require an `Authorization: Bearer <token>` header.

| Method | Endpoint | Roles | Description |
|--------|----------|-------|-------------|
| POST | `/api/auth/login` | public | Sign in, returns `{ token, user }` |
| GET | `/api/auth/me` | any | Validate current session |
| GET | `/api/stats` | any | Dashboard aggregates |
| GET | `/api/doctors` | any | List doctors (`?search=&department=`) |
| GET | `/api/doctors/:id` | any | One doctor (+ their patients) |
| POST | `/api/doctors` | admin | Create doctor |
| PUT | `/api/doctors/:id` | admin | Update doctor |
| DELETE | `/api/doctors/:id` | admin | Delete doctor (detaches patients) |
| GET | `/api/patients` | any | List patients (`?search=&doctorId=`) |
| GET | `/api/patients/:id` | any | One patient |
| GET | `/api/patients/:id/profile` | admin, clinician | Profile + doctor + diagnoses |
| POST | `/api/patients` | admin, receptionist | Register patient |
| PUT | `/api/patients/:id` | admin, clinician | Update patient |
| DELETE | `/api/patients/:id` | admin | Delete patient (+ diagnoses) |
| GET | `/api/diseases` | admin, clinician | List (`?search=&patientId=&severity=`) |
| POST | `/api/diseases` | admin, clinician | Create diagnosis |
| PUT | `/api/diseases/:id` | admin, clinician | Update diagnosis |
| DELETE | `/api/diseases/:id` | admin | Delete diagnosis |

---

## Project structure

```
caretrack-mrms/
├── package.json
├── README.md
├── server/
│   ├── server.js          # Express app entry point
│   ├── store.js           # JSON-file data store (CRUD + seeding)
│   ├── security.js        # scrypt hashing + JWT (node crypto)
│   ├── auth.js            # authenticate + requireRole middleware
│   ├── data/
│   │   ├── seed.js        # initial seed data
│   │   └── db.json        # generated on first run (git-ignored)
│   └── routes/
│       ├── auth.js
│       ├── doctors.js
│       ├── patients.js
│       ├── diseases.js
│       └── stats.js
├── public/
│   ├── index.html
│   ├── css/style.css
│   └── js/
│       ├── api.js
│       └── app.js
└── scripts/
    └── smoke-test.js      # core-logic tests (no server needed)
```

---

## Testing

A dependency‑free smoke test covers the security helpers and the data store
(relational integrity + CRUD):

```bash
node scripts/smoke-test.js
```

### Manual / functional test plan

| # | Test case | Steps | Expected result |
|---|-----------|-------|-----------------|
| 1 | Admin login | Login as `admin` | Dashboard loads, all 4 nav items visible |
| 2 | Invalid login | Wrong password | "Invalid username or password" shown |
| 3 | Create doctor | Admin → Doctors → Add doctor | New doctor appears in the table |
| 4 | RBAC – clinician | Login as `clinician`, open Doctors | No add/edit/delete buttons |
| 5 | Register patient | Receptionist → Register patient | Patient saved, assigned doctor shown |
| 6 | RBAC – receptionist | Receptionist tries Diagnoses | "Diagnoses" hidden / access denied |
| 7 | Patient profile | Admin/clinician → Patients → view | Doctor + diagnosis list displayed |
| 8 | Add diagnosis | Open profile → Add diagnosis | Diagnosis added with severity badge |
| 9 | Search | Type in any search box | Results filter live |
| 10 | Responsive | Resize / mobile | Sidebar collapses to a menu button |
| 11 | Theme toggle | Click sun/moon icon | UI switches dark/light, persists after reload |

---

## Notes for assessors

This repository is the **software deliverable** for *Activity 4 (C.P4, C.P5)*.
It demonstrates a working full‑stack solution with relational data across the
three core entities (Doctor → Patient → Disease) and role‑based access control
for Administrator, Clinician and Receptionist users, matching the CareTrack
Clinic requirements in the assignment brief.
