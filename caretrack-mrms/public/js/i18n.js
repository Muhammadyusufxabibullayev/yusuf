/* ===================================================================
   Internationalisation (i18n) for the CareTrack MRMS.
   Supports English (en), Russian (ru) and Uzbek (uz).

   Usage:
     i18n.t('nav.doctors')              -> translated string
     i18n.t('dash.welcome', {name})     -> with interpolation
     i18n.setLang('ru')                 -> switch language (persists)
     i18n.getLang()                     -> current language code
     i18n.applyStatic()                 -> translate [data-i18n] DOM nodes
   =================================================================== */
(function () {
  'use strict';

  const STORAGE_KEY = 'caretrack_lang';
  const SUPPORTED = ['en', 'ru', 'uz'];

  const dict = {
    /* ----------------------------- ENGLISH ----------------------------- */
    en: {
      'app.subtitle': 'Medical Records Management System',

      'login.username': 'Username',
      'login.password': 'Password',
      'login.signin': 'Sign in',
      'login.signingin': 'Signing in...',
      'login.demo': 'Demo accounts',
      'login.invalid': 'Invalid username or password',
      'auth.expired': 'Session expired, please sign in again',

      'role.admin': 'Administrator',
      'role.clinician': 'Clinician',
      'role.receptionist': 'Receptionist',
      'role.doctor': 'Doctor',

      'nav.dashboard': 'Dashboard',
      'nav.doctors': 'Doctors',
      'nav.patients': 'Patients',
      'nav.diagnoses': 'Diagnoses',
      'nav.signout': 'Sign out',

      'title.dashboard': 'Dashboard',
      'title.doctors': 'Doctors',
      'title.patients': 'Patients',
      'title.diagnoses': 'Diagnoses',
      'title.profile': 'Patient profile',

      'common.cancel': 'Cancel',
      'common.delete': 'Delete',
      'common.save': 'Save changes',
      'common.confirm_title': 'Please confirm',
      'common.unassigned': 'Unassigned',
      'common.none_doctor': 'No doctor assigned',
      'common.all_departments': 'All departments',
      'common.all_doctors': 'All doctors',
      'common.all_severities': 'All severities',

      'dash.welcome': 'Welcome back, {name}',
      'dash.overview': 'Overview of CareTrack Clinic operations',
      'dash.stat_doctors': 'Doctors',
      'dash.stat_patients': 'Patients',
      'dash.stat_diagnoses': 'Diagnoses',
      'dash.stat_departments': 'Departments',
      'dash.by_dept': 'Patients by department',
      'dash.by_severity': 'Diagnoses by severity',
      'dash.recent': 'Recently registered patients',
      'dash.col_patient': 'Patient',
      'dash.col_doctor': 'Assigned doctor',
      'dash.col_registered': 'Registered',
      'dash.no_departments': 'No departments yet',
      'dash.no_diagnoses': 'No diagnoses yet',
      'dash.no_recent': 'No recent patients',

      'doctors.subtitle': 'Manage doctor profiles and specialties',
      'doctors.add': 'Add doctor',
      'doctors.search_ph': 'Search doctors, specialty, department...',
      'doctors.none': 'No doctors found',
      'doctors.col_doctor': 'Doctor',
      'doctors.col_specialty': 'Specialty',
      'doctors.col_department': 'Department',
      'doctors.col_phone': 'Phone',
      'doctors.col_patients': 'Patients',
      'doctors.count': '{n} patients',
      'doctor.add_title': 'Add doctor',
      'doctor.edit_title': 'Edit doctor',
      'doctor.f_name': 'Full name *',
      'doctor.f_specialty': 'Specialty *',
      'doctor.f_department': 'Department *',
      'doctor.f_phone': 'Phone',
      'doctor.f_email': 'Email',
      'doctor.f_username': 'Username *',
      'doctor.f_password': 'Password *',
      'doctor.f_password_keep': 'Password (leave blank to keep)',
      'doctor.login_note': 'Login account — the doctor signs in with these credentials',
      'doctor.create': 'Create doctor',
      'doctor.created': 'Doctor created',
      'doctor.updated': 'Doctor updated',
      'doctor.deleted': 'Doctor deleted',
      'doctor.confirm_delete': 'Delete this doctor? Their patients will be left unassigned.',

      'patients.subtitle': 'Patient records and assigned doctors',
      'patients.add': 'Register patient',
      'patients.search_ph': 'Search patients by name, phone, address...',
      'patients.none': 'No patients found',
      'patients.col_patient': 'Patient',
      'patients.col_phone': 'Phone',
      'patients.col_doctor': 'Assigned doctor',
      'patients.col_diagnoses': 'Diagnoses',
      'patients.count': '{n} dx',
      'patients.years': '{n} yrs',
      'patient.add_title': 'Register patient',
      'patient.edit_title': 'Edit patient',
      'patient.f_name': 'Full name *',
      'patient.f_dob': 'Date of birth *',
      'patient.f_gender': 'Gender *',
      'patient.f_phone': 'Phone',
      'patient.f_address': 'Address',
      'patient.f_doctor': 'Assigned doctor',
      'patient.opt_unassigned': '— Unassigned —',
      'patient.register': 'Register',
      'patient.created': 'Patient registered',
      'patient.updated': 'Patient updated',
      'patient.deleted': 'Patient deleted',
      'patient.confirm_delete': 'Delete this patient and all their diagnosis records?',
      'patient.f_email': 'Email',
      'patient.f_status': 'Status',
      'patient.card_gender_age': 'Gender, Age',
      'patient.card_created': 'Created',
      'patient.care_record': 'Care record',
      'patients.stat_total': 'Patients',
      'patients.stat_female': 'Female',
      'patients.stat_male': 'Male',
      'patients.stat_doctors': 'Doctors',
      'pstatus.Under treatment': 'Under treatment',
      'pstatus.Under observation': 'Under observation',
      'pstatus.Recovered': 'Recovered',
      'pstatus.Critical': 'Critical',

      'profile.back': 'Back to patients',
      'profile.dob': 'Date of birth',
      'profile.phone': 'Phone',
      'profile.address': 'Address',
      'profile.registered': 'Registered',
      'profile.assigned_doctor': 'Assigned doctor',
      'profile.diagnoses': 'Diagnoses & conditions ({n})',
      'profile.add_diagnosis': 'Add diagnosis',
      'profile.none': 'No diagnoses recorded for this patient',
      'profile.years': '{n} years',

      'dx.subtitle': 'All recorded conditions across patients',
      'dx.add': 'Add diagnosis',
      'dx.search_ph': 'Search by name, ICD code, description...',
      'dx.none': 'No diagnoses found',
      'dx.col_icd': 'ICD',
      'dx.col_diagnosis': 'Diagnosis',
      'dx.col_patient': 'Patient',
      'dx.col_severity': 'Severity',
      'dx.col_date': 'Date',
      'dx.add_title': 'Add diagnosis',
      'dx.edit_title': 'Edit diagnosis',
      'dx.f_patient': 'Patient *',
      'dx.f_patient_fixed': 'Patient',
      'dx.select_patient': 'Select patient...',
      'dx.f_icd': 'ICD code *',
      'dx.f_severity': 'Severity',
      'dx.f_name': 'Diagnosis name *',
      'dx.f_desc': 'Description',
      'dx.f_date': 'Diagnosis date',
      'dx.created': 'Diagnosis added',
      'dx.updated': 'Diagnosis updated',
      'dx.deleted': 'Diagnosis deleted',
      'dx.confirm_delete': 'Delete this diagnosis record?',

      'gender.select': 'Select...',
      'gender.Male': 'Male',
      'gender.Female': 'Female',
      'gender.Other': 'Other',

      'severity.Mild': 'Mild',
      'severity.Moderate': 'Moderate',
      'severity.Severe': 'Severe',
      'severity.Critical': 'Critical',

      'dept.General Practice': 'General Practice',
      'dept.Cardiology': 'Cardiology',
      'dept.Neurology': 'Neurology',
      'dept.Dermatology': 'Dermatology',
      'dept.Orthopedics': 'Orthopedics',
    },

    /* ----------------------------- RUSSIAN ----------------------------- */
    ru: {
      'app.subtitle': 'Система управления медицинскими записями',

      'login.username': 'Имя пользователя',
      'login.password': 'Пароль',
      'login.signin': 'Войти',
      'login.signingin': 'Вход...',
      'login.demo': 'Демо-аккаунты',
      'login.invalid': 'Неверное имя пользователя или пароль',
      'auth.expired': 'Сессия истекла, войдите снова',

      'role.admin': 'Администратор',
      'role.clinician': 'Клиницист',
      'role.receptionist': 'Регистратор',
      'role.doctor': 'Врач',

      'nav.dashboard': 'Панель',
      'nav.doctors': 'Врачи',
      'nav.patients': 'Пациенты',
      'nav.diagnoses': 'Диагнозы',
      'nav.signout': 'Выйти',

      'title.dashboard': 'Панель управления',
      'title.doctors': 'Врачи',
      'title.patients': 'Пациенты',
      'title.diagnoses': 'Диагнозы',
      'title.profile': 'Профиль пациента',

      'common.cancel': 'Отмена',
      'common.delete': 'Удалить',
      'common.save': 'Сохранить',
      'common.confirm_title': 'Подтвердите действие',
      'common.unassigned': 'Не назначен',
      'common.none_doctor': 'Врач не назначен',
      'common.all_departments': 'Все отделения',
      'common.all_doctors': 'Все врачи',
      'common.all_severities': 'Все уровни',

      'dash.welcome': 'С возвращением, {name}',
      'dash.overview': 'Обзор работы клиники CareTrack',
      'dash.stat_doctors': 'Врачи',
      'dash.stat_patients': 'Пациенты',
      'dash.stat_diagnoses': 'Диагнозы',
      'dash.stat_departments': 'Отделения',
      'dash.by_dept': 'Пациенты по отделениям',
      'dash.by_severity': 'Диагнозы по тяжести',
      'dash.recent': 'Недавно зарегистрированные пациенты',
      'dash.col_patient': 'Пациент',
      'dash.col_doctor': 'Лечащий врач',
      'dash.col_registered': 'Зарегистрирован',
      'dash.no_departments': 'Пока нет отделений',
      'dash.no_diagnoses': 'Пока нет диагнозов',
      'dash.no_recent': 'Нет недавних пациентов',

      'doctors.subtitle': 'Управление профилями врачей и специальностями',
      'doctors.add': 'Добавить врача',
      'doctors.search_ph': 'Поиск врачей, специальности, отделения...',
      'doctors.none': 'Врачи не найдены',
      'doctors.col_doctor': 'Врач',
      'doctors.col_specialty': 'Специальность',
      'doctors.col_department': 'Отделение',
      'doctors.col_phone': 'Телефон',
      'doctors.col_patients': 'Пациенты',
      'doctors.count': '{n} пациентов',
      'doctor.add_title': 'Добавить врача',
      'doctor.edit_title': 'Редактировать врача',
      'doctor.f_name': 'Полное имя *',
      'doctor.f_specialty': 'Специальность *',
      'doctor.f_department': 'Отделение *',
      'doctor.f_phone': 'Телефон',
      'doctor.f_email': 'Эл. почта',
      'doctor.f_username': 'Имя пользователя *',
      'doctor.f_password': 'Пароль *',
      'doctor.f_password_keep': 'Пароль (оставьте пустым, чтобы не менять)',
      'doctor.login_note': 'Учётная запись — врач входит с этими данными',
      'doctor.create': 'Создать врача',
      'doctor.created': 'Врач создан',
      'doctor.updated': 'Врач обновлён',
      'doctor.deleted': 'Врач удалён',
      'doctor.confirm_delete': 'Удалить этого врача? Его пациенты останутся без назначенного врача.',

      'patients.subtitle': 'Записи пациентов и назначенные врачи',
      'patients.add': 'Регистрация пациента',
      'patients.search_ph': 'Поиск пациентов по имени, телефону, адресу...',
      'patients.none': 'Пациенты не найдены',
      'patients.col_patient': 'Пациент',
      'patients.col_phone': 'Телефон',
      'patients.col_doctor': 'Лечащий врач',
      'patients.col_diagnoses': 'Диагнозы',
      'patients.count': '{n} диагн.',
      'patients.years': '{n} лет',
      'patient.add_title': 'Регистрация пациента',
      'patient.edit_title': 'Редактировать пациента',
      'patient.f_name': 'Полное имя *',
      'patient.f_dob': 'Дата рождения *',
      'patient.f_gender': 'Пол *',
      'patient.f_phone': 'Телефон',
      'patient.f_address': 'Адрес',
      'patient.f_doctor': 'Лечащий врач',
      'patient.opt_unassigned': '— Не назначен —',
      'patient.register': 'Зарегистрировать',
      'patient.created': 'Пациент зарегистрирован',
      'patient.updated': 'Пациент обновлён',
      'patient.deleted': 'Пациент удалён',
      'patient.confirm_delete': 'Удалить этого пациента и все его диагнозы?',
      'patient.f_email': 'Эл. почта',
      'patient.f_status': 'Статус',
      'patient.card_gender_age': 'Пол, Возраст',
      'patient.card_created': 'Создан',
      'patient.care_record': 'Карта ухода',
      'patients.stat_total': 'Пациенты',
      'patients.stat_female': 'Женщины',
      'patients.stat_male': 'Мужчины',
      'patients.stat_doctors': 'Врачи',
      'pstatus.Under treatment': 'На лечении',
      'pstatus.Under observation': 'Под наблюдением',
      'pstatus.Recovered': 'Выздоровел',
      'pstatus.Critical': 'Критическое',

      'profile.back': 'Назад к пациентам',
      'profile.dob': 'Дата рождения',
      'profile.phone': 'Телефон',
      'profile.address': 'Адрес',
      'profile.registered': 'Зарегистрирован',
      'profile.assigned_doctor': 'Лечащий врач',
      'profile.diagnoses': 'Диагнозы и состояния ({n})',
      'profile.add_diagnosis': 'Добавить диагноз',
      'profile.none': 'Для этого пациента нет диагнозов',
      'profile.years': '{n} лет',

      'dx.subtitle': 'Все зарегистрированные состояния пациентов',
      'dx.add': 'Добавить диагноз',
      'dx.search_ph': 'Поиск по названию, коду МКБ, описанию...',
      'dx.none': 'Диагнозы не найдены',
      'dx.col_icd': 'МКБ',
      'dx.col_diagnosis': 'Диагноз',
      'dx.col_patient': 'Пациент',
      'dx.col_severity': 'Тяжесть',
      'dx.col_date': 'Дата',
      'dx.add_title': 'Добавить диагноз',
      'dx.edit_title': 'Редактировать диагноз',
      'dx.f_patient': 'Пациент *',
      'dx.f_patient_fixed': 'Пациент',
      'dx.select_patient': 'Выберите пациента...',
      'dx.f_icd': 'Код МКБ *',
      'dx.f_severity': 'Тяжесть',
      'dx.f_name': 'Название диагноза *',
      'dx.f_desc': 'Описание',
      'dx.f_date': 'Дата диагноза',
      'dx.created': 'Диагноз добавлен',
      'dx.updated': 'Диагноз обновлён',
      'dx.deleted': 'Диагноз удалён',
      'dx.confirm_delete': 'Удалить эту запись диагноза?',

      'gender.select': 'Выберите...',
      'gender.Male': 'Мужской',
      'gender.Female': 'Женский',
      'gender.Other': 'Другой',

      'severity.Mild': 'Лёгкая',
      'severity.Moderate': 'Средняя',
      'severity.Severe': 'Тяжёлая',
      'severity.Critical': 'Критическая',

      'dept.General Practice': 'Общая практика',
      'dept.Cardiology': 'Кардиология',
      'dept.Neurology': 'Неврология',
      'dept.Dermatology': 'Дерматология',
      'dept.Orthopedics': 'Ортопедия',
    },

    /* ------------------------------ UZBEK ------------------------------ */
    uz: {
      'app.subtitle': 'Tibbiy yozuvlarni boshqarish tizimi',

      'login.username': 'Foydalanuvchi nomi',
      'login.password': 'Parol',
      'login.signin': 'Kirish',
      'login.signingin': 'Kirilmoqda...',
      'login.demo': 'Demo akkauntlar',
      'login.invalid': 'Foydalanuvchi nomi yoki parol notoʻgʻri',
      'auth.expired': 'Sessiya tugadi, qaytadan kiring',

      'role.admin': 'Administrator',
      'role.clinician': 'Klinitsist',
      'role.receptionist': 'Qabulxona xodimi',
      'role.doctor': 'Shifokor',

      'nav.dashboard': 'Boshqaruv paneli',
      'nav.doctors': 'Shifokorlar',
      'nav.patients': 'Bemorlar',
      'nav.diagnoses': 'Tashxislar',
      'nav.signout': 'Chiqish',

      'title.dashboard': 'Boshqaruv paneli',
      'title.doctors': 'Shifokorlar',
      'title.patients': 'Bemorlar',
      'title.diagnoses': 'Tashxislar',
      'title.profile': 'Bemor profili',

      'common.cancel': 'Bekor qilish',
      'common.delete': 'Oʻchirish',
      'common.save': 'Saqlash',
      'common.confirm_title': 'Tasdiqlang',
      'common.unassigned': 'Biriktirilmagan',
      'common.none_doctor': 'Shifokor biriktirilmagan',
      'common.all_departments': 'Barcha boʻlimlar',
      'common.all_doctors': 'Barcha shifokorlar',
      'common.all_severities': 'Barcha darajalar',

      'dash.welcome': 'Xush kelibsiz, {name}',
      'dash.overview': 'CareTrack klinikasi faoliyati umumiy koʻrinishi',
      'dash.stat_doctors': 'Shifokorlar',
      'dash.stat_patients': 'Bemorlar',
      'dash.stat_diagnoses': 'Tashxislar',
      'dash.stat_departments': 'Boʻlimlar',
      'dash.by_dept': 'Boʻlimlar boʻyicha bemorlar',
      'dash.by_severity': 'Ogʻirlik darajasi boʻyicha tashxislar',
      'dash.recent': 'Yaqinda roʻyxatga olingan bemorlar',
      'dash.col_patient': 'Bemor',
      'dash.col_doctor': 'Biriktirilgan shifokor',
      'dash.col_registered': 'Roʻyxatga olingan',
      'dash.no_departments': 'Hozircha boʻlimlar yoʻq',
      'dash.no_diagnoses': 'Hozircha tashxislar yoʻq',
      'dash.no_recent': 'Yaqinda bemorlar yoʻq',

      'doctors.subtitle': 'Shifokor profillari va mutaxassisliklarini boshqarish',
      'doctors.add': 'Shifokor qoʻshish',
      'doctors.search_ph': 'Shifokor, mutaxassislik, boʻlim boʻyicha qidirish...',
      'doctors.none': 'Shifokorlar topilmadi',
      'doctors.col_doctor': 'Shifokor',
      'doctors.col_specialty': 'Mutaxassislik',
      'doctors.col_department': 'Boʻlim',
      'doctors.col_phone': 'Telefon',
      'doctors.col_patients': 'Bemorlar',
      'doctors.count': '{n} bemor',
      'doctor.add_title': 'Shifokor qoʻshish',
      'doctor.edit_title': 'Shifokorni tahrirlash',
      'doctor.f_name': 'Toʻliq ism *',
      'doctor.f_specialty': 'Mutaxassislik *',
      'doctor.f_department': 'Boʻlim *',
      'doctor.f_phone': 'Telefon',
      'doctor.f_email': 'Email',
      'doctor.f_username': 'Login *',
      'doctor.f_password': 'Parol *',
      'doctor.f_password_keep': 'Parol (oʻzgartirmaslik uchun boʻsh qoldiring)',
      'doctor.login_note': 'Login akkaunt — shifokor shu maʼlumotlar bilan tizimga kiradi',
      'doctor.create': 'Shifokor yaratish',
      'doctor.created': 'Shifokor yaratildi',
      'doctor.updated': 'Shifokor yangilandi',
      'doctor.deleted': 'Shifokor oʻchirildi',
      'doctor.confirm_delete': 'Bu shifokorni oʻchirasizmi? Uning bemorlari biriktirilmagan holda qoladi.',

      'patients.subtitle': 'Bemor yozuvlari va biriktirilgan shifokorlar',
      'patients.add': 'Bemorni roʻyxatga olish',
      'patients.search_ph': 'Bemorlarni ism, telefon, manzil boʻyicha qidirish...',
      'patients.none': 'Bemorlar topilmadi',
      'patients.col_patient': 'Bemor',
      'patients.col_phone': 'Telefon',
      'patients.col_doctor': 'Biriktirilgan shifokor',
      'patients.col_diagnoses': 'Tashxislar',
      'patients.count': '{n} tashxis',
      'patients.years': '{n} yosh',
      'patient.add_title': 'Bemorni roʻyxatga olish',
      'patient.edit_title': 'Bemorni tahrirlash',
      'patient.f_name': 'Toʻliq ism *',
      'patient.f_dob': 'Tugʻilgan sana *',
      'patient.f_gender': 'Jinsi *',
      'patient.f_phone': 'Telefon',
      'patient.f_address': 'Manzil',
      'patient.f_doctor': 'Biriktirilgan shifokor',
      'patient.opt_unassigned': '— Biriktirilmagan —',
      'patient.register': 'Roʻyxatga olish',
      'patient.created': 'Bemor roʻyxatga olindi',
      'patient.updated': 'Bemor yangilandi',
      'patient.deleted': 'Bemor oʻchirildi',
      'patient.confirm_delete': 'Bu bemorni va uning barcha tashxislarini oʻchirasizmi?',
      'patient.f_email': 'Email',
      'patient.f_status': 'Holat',
      'patient.card_gender_age': 'Jinsi, Yoshi',
      'patient.card_created': 'Yaratilgan',
      'patient.care_record': 'Parvarish yozuvi',
      'patients.stat_total': 'Bemorlar',
      'patients.stat_female': 'Ayollar',
      'patients.stat_male': 'Erkaklar',
      'patients.stat_doctors': 'Shifokorlar',
      'pstatus.Under treatment': 'Davolanish ostida',
      'pstatus.Under observation': 'Kuzatuv ostida',
      'pstatus.Recovered': 'Tiklangan',
      'pstatus.Critical': 'Kritik',

      'profile.back': 'Bemorlarga qaytish',
      'profile.dob': 'Tugʻilgan sana',
      'profile.phone': 'Telefon',
      'profile.address': 'Manzil',
      'profile.registered': 'Roʻyxatga olingan',
      'profile.assigned_doctor': 'Biriktirilgan shifokor',
      'profile.diagnoses': 'Tashxislar va holatlar ({n})',
      'profile.add_diagnosis': 'Tashxis qoʻshish',
      'profile.none': 'Bu bemor uchun tashxislar yoʻq',
      'profile.years': '{n} yosh',

      'dx.subtitle': 'Barcha bemorlardagi qayd etilgan holatlar',
      'dx.add': 'Tashxis qoʻshish',
      'dx.search_ph': 'Nomi, ICD kodi, tavsifi boʻyicha qidirish...',
      'dx.none': 'Tashxislar topilmadi',
      'dx.col_icd': 'ICD',
      'dx.col_diagnosis': 'Tashxis',
      'dx.col_patient': 'Bemor',
      'dx.col_severity': 'Ogʻirlik',
      'dx.col_date': 'Sana',
      'dx.add_title': 'Tashxis qoʻshish',
      'dx.edit_title': 'Tashxisni tahrirlash',
      'dx.f_patient': 'Bemor *',
      'dx.f_patient_fixed': 'Bemor',
      'dx.select_patient': 'Bemorni tanlang...',
      'dx.f_icd': 'ICD kodi *',
      'dx.f_severity': 'Ogʻirlik',
      'dx.f_name': 'Tashxis nomi *',
      'dx.f_desc': 'Tavsif',
      'dx.f_date': 'Tashxis sanasi',
      'dx.created': 'Tashxis qoʻshildi',
      'dx.updated': 'Tashxis yangilandi',
      'dx.deleted': 'Tashxis oʻchirildi',
      'dx.confirm_delete': 'Bu tashxis yozuvini oʻchirasizmi?',

      'gender.select': 'Tanlang...',
      'gender.Male': 'Erkak',
      'gender.Female': 'Ayol',
      'gender.Other': 'Boshqa',

      'severity.Mild': 'Yengil',
      'severity.Moderate': 'Oʻrtacha',
      'severity.Severe': 'Ogʻir',
      'severity.Critical': 'Kritik',

      'dept.General Practice': 'Umumiy amaliyot',
      'dept.Cardiology': 'Kardiologiya',
      'dept.Neurology': 'Nevrologiya',
      'dept.Dermatology': 'Dermatologiya',
      'dept.Orthopedics': 'Ortopediya',
    },
  };

  let current = 'en';

  function detectInitial() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved && SUPPORTED.includes(saved)) return saved;
    } catch (e) {}
    const nav = (navigator.language || 'en').toLowerCase();
    if (nav.startsWith('ru')) return 'ru';
    if (nav.startsWith('uz')) return 'uz';
    return 'en';
  }

  /** Translate a key, with optional {var} interpolation and fallback. */
  function t(key, vars, fallback) {
    const table = dict[current] || dict.en;
    let str = table[key];
    if (str == null) str = dict.en[key];
    if (str == null) str = fallback != null ? fallback : key;
    if (vars) {
      str = str.replace(/\{(\w+)\}/g, (m, k) => (vars[k] != null ? vars[k] : m));
    }
    return str;
  }

  function getLang() { return current; }

  function getLocale() {
    return { en: 'en-GB', ru: 'ru-RU', uz: 'uz-UZ' }[current] || 'en-GB';
  }

  /** Translate all elements carrying data-i18n / data-i18n-ph / data-i18n-title. */
  function applyStatic(root) {
    const scope = root || document;
    scope.querySelectorAll('[data-i18n]').forEach((el) => {
      el.textContent = t(el.getAttribute('data-i18n'));
    });
    scope.querySelectorAll('[data-i18n-ph]').forEach((el) => {
      el.setAttribute('placeholder', t(el.getAttribute('data-i18n-ph')));
    });
    scope.querySelectorAll('[data-i18n-title]').forEach((el) => {
      el.setAttribute('title', t(el.getAttribute('data-i18n-title')));
    });
  }

  function setLang(lang) {
    if (!SUPPORTED.includes(lang)) return;
    current = lang;
    try { localStorage.setItem(STORAGE_KEY, lang); } catch (e) {}
    document.documentElement.setAttribute('lang', lang);
    applyStatic();
    window.dispatchEvent(new CustomEvent('lang:changed', { detail: { lang } }));
  }

  // initialise immediately (script is loaded at end of <body>, DOM is ready)
  current = detectInitial();
  document.documentElement.setAttribute('lang', current);
  applyStatic();

  window.i18n = { t, setLang, getLang, getLocale, applyStatic, SUPPORTED };
})();
