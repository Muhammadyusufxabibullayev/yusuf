/**
 * Initial seed data for the CareTrack Clinic MRMS.
 *
 * Passwords here are written in plain text purely for seeding convenience.
 * They are hashed with bcrypt the first time the database is created
 * (see server/store.js -> initStore). Plain passwords are never persisted.
 *
 * Default login credentials:
 *   Administrator   ->  admin     / admin123
 *   Clinician       ->  clinician / clinic123
 *   Receptionist    ->  reception / reception123
 */

const ROLES = {
  ADMIN: 'admin',
  CLINICIAN: 'clinician',
  RECEPTIONIST: 'receptionist',
  DOCTOR: 'doctor',
};

const seedData = {
  users: [
    {
      id: 'u-1',
      username: 'admin',
      password: 'admin123',
      name: 'Admin',
      role: ROLES.ADMIN,
    },
    {
      id: 'u-2',
      username: 'clinician',
      password: 'clinic123',
      name: 'Dr. Bobur Aliyev',
      role: ROLES.CLINICIAN,
    },
    {
      id: 'u-3',
      username: 'reception',
      password: 'reception123',
      name: 'Madina Yusupova',
      role: ROLES.RECEPTIONIST,
    },
    // Doctor login accounts (linked to a doctor record via doctorId).
    // Each can sign in and see only their own patients & diagnoses.
    {
      id: 'u-doc-1',
      username: 'srahimov',
      password: 'doctor123',
      name: 'Dr. Sardor Rahimov',
      role: ROLES.DOCTOR,
      doctorId: 'doc-1',
    },
    {
      id: 'u-doc-2',
      username: 'nismoilova',
      password: 'doctor123',
      name: 'Dr. Nilufar Ismoilova',
      role: ROLES.DOCTOR,
      doctorId: 'doc-2',
    },
    {
      id: 'u-doc-3',
      username: 'jtoshmatov',
      password: 'doctor123',
      name: 'Dr. Jasur Toshmatov',
      role: ROLES.DOCTOR,
      doctorId: 'doc-3',
    },
    {
      id: 'u-doc-4',
      username: 'gsaidova',
      password: 'doctor123',
      name: 'Dr. Gulnora Saidova',
      role: ROLES.DOCTOR,
      doctorId: 'doc-4',
    },
    {
      id: 'u-doc-5',
      username: 'ayusupov',
      password: 'doctor123',
      name: 'Dr. Akmal Yusupov',
      role: ROLES.DOCTOR,
      doctorId: 'doc-5',
    },
  ],

  doctors: [
    {
      id: 'doc-1',
      name: 'Dr. Sardor Rahimov',
      specialty: 'Cardiology',
      department: 'Cardiology',
      phone: '+998 90 111 22 33',
      email: 'sardor.rahimov@caretrack.uz',
      createdAt: '2025-01-05T09:00:00.000Z',
    },
    {
      id: 'doc-2',
      name: 'Dr. Nilufar Ismoilova',
      specialty: 'Neurology',
      department: 'Neurology',
      phone: '+998 90 222 33 44',
      email: 'nilufar.ismoilova@caretrack.uz',
      createdAt: '2025-01-06T09:00:00.000Z',
    },
    {
      id: 'doc-3',
      name: 'Dr. Jasur Toshmatov',
      specialty: 'Dermatology',
      department: 'Dermatology',
      phone: '+998 90 333 44 55',
      email: 'jasur.toshmatov@caretrack.uz',
      createdAt: '2025-01-07T09:00:00.000Z',
    },
    {
      id: 'doc-4',
      name: 'Dr. Gulnora Saidova',
      specialty: 'Orthopedics',
      department: 'Orthopedics',
      phone: '+998 90 444 55 66',
      email: 'gulnora.saidova@caretrack.uz',
      createdAt: '2025-01-08T09:00:00.000Z',
    },
    {
      id: 'doc-5',
      name: 'Dr. Akmal Yusupov',
      specialty: 'General Practice',
      department: 'General Practice',
      phone: '+998 90 555 66 77',
      email: 'akmal.yusupov@caretrack.uz',
      createdAt: '2025-01-09T09:00:00.000Z',
    },
  ],

  patients: [
    {
      id: 'pat-1',
      name: 'Otabek Normatov',
      dob: '1985-04-12',
      gender: 'Male',
      phone: '+998 91 100 10 10',
      email: 'otabek.normatov@example.com',
      address: 'Tashkent, Yunusabad 12-44',
      doctorId: 'doc-1',
      status: 'Under observation',
      createdAt: '2025-02-01T10:30:00.000Z',
    },
    {
      id: 'pat-2',
      name: 'Dilnoza Karimova',
      dob: '1992-09-30',
      gender: 'Female',
      phone: '+998 91 200 20 20',
      email: 'dilnoza.karimova@example.com',
      address: 'Tashkent, Chilonzor 8-21',
      doctorId: 'doc-2',
      status: 'Recovered',
      createdAt: '2025-02-03T11:15:00.000Z',
    },
    {
      id: 'pat-3',
      name: 'Rustam Qodirov',
      dob: '1978-12-05',
      gender: 'Male',
      phone: '+998 91 300 30 30',
      email: 'rustam.qodirov@example.com',
      address: 'Tashkent, Mirzo Ulugbek 5-12',
      doctorId: 'doc-1',
      status: 'Under treatment',
      createdAt: '2025-02-05T09:45:00.000Z',
    },
    {
      id: 'pat-4',
      name: 'Shahnoza Aliyeva',
      dob: '2000-06-18',
      gender: 'Female',
      phone: '+998 91 400 40 40',
      email: 'shahnoza.aliyeva@example.com',
      address: 'Tashkent, Sergeli 3-7',
      doctorId: 'doc-3',
      status: 'Under observation',
      createdAt: '2025-02-08T14:20:00.000Z',
    },
    {
      id: 'pat-5',
      name: 'Bekzod Tursunov',
      dob: '1965-01-25',
      gender: 'Male',
      phone: '+998 91 500 50 50',
      email: 'bekzod.tursunov@example.com',
      address: 'Tashkent, Yashnabad 19-3',
      doctorId: 'doc-4',
      status: 'Under treatment',
      createdAt: '2025-02-10T08:50:00.000Z',
    },
  ],

  diseases: [
    {
      id: 'dis-1',
      patientId: 'pat-1',
      icdCode: 'I10',
      name: 'Essential (primary) hypertension',
      description: 'Persistently elevated blood pressure. Patient on medication.',
      severity: 'Moderate',
      diagnosisDate: '2025-02-01',
      createdAt: '2025-02-01T10:35:00.000Z',
    },
    {
      id: 'dis-2',
      patientId: 'pat-1',
      icdCode: 'E11',
      name: 'Type 2 diabetes mellitus',
      description: 'Diet-controlled, HbA1c monitored quarterly.',
      severity: 'Mild',
      diagnosisDate: '2025-02-15',
      createdAt: '2025-02-15T10:00:00.000Z',
    },
    {
      id: 'dis-3',
      patientId: 'pat-2',
      icdCode: 'G43',
      name: 'Migraine',
      description: 'Chronic migraine with aura. Referred to neurology.',
      severity: 'Moderate',
      diagnosisDate: '2025-02-03',
      createdAt: '2025-02-03T11:20:00.000Z',
    },
    {
      id: 'dis-4',
      patientId: 'pat-3',
      icdCode: 'I25',
      name: 'Chronic ischemic heart disease',
      description: 'Stable angina, scheduled for stress test.',
      severity: 'Severe',
      diagnosisDate: '2025-02-05',
      createdAt: '2025-02-05T09:50:00.000Z',
    },
    {
      id: 'dis-5',
      patientId: 'pat-4',
      icdCode: 'L40',
      name: 'Psoriasis',
      description: 'Plaque psoriasis on elbows, topical treatment.',
      severity: 'Mild',
      diagnosisDate: '2025-02-08',
      createdAt: '2025-02-08T14:25:00.000Z',
    },
    {
      id: 'dis-6',
      patientId: 'pat-5',
      icdCode: 'M17',
      name: 'Osteoarthritis of knee',
      description: 'Bilateral knee OA, physiotherapy recommended.',
      severity: 'Moderate',
      diagnosisDate: '2025-02-10',
      createdAt: '2025-02-10T08:55:00.000Z',
    },
  ],
};

module.exports = { seedData, ROLES };
