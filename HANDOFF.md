# XORAZM VITA MED: qolgan ishlar (sessiyalar orasida davom ettirish uchun)

Yangilangan: 2026-12-13. Loyihalar: frontend `c:\BACKEND APPS\ReactJS_Med`, backend `c:\BACKEND APPS\NestJS_Med`.

## 1. Hozirgi holat: 6 yo'nalish yozilgan, bazali testlar qolgan

2026-12-13 sessiyasida 6 yo'nalishning hammasi yozib tugatildi (2-bo'lim). Tekshiruvlar natijasi:

- **frontend:** `tsc` — 0 xato; `oxlint` — faqat avvaldan bor 14 ta ogohlantirish; `npm run build` — o'tdi;
- **backend:** `sync:domain` — farq yo'q; `tsc` — 0 xato; `jest` — 9 to'plam, 122 test o'tdi; `nest build` — MKB-10
  JSON `dist/icd10/` ga nusxalanadi.

**Hali o'tkazilmagan:** `npm run test:db` va migratsiya tekshiruvi. Sabab: `NestJS_Med/.env` yo'q (DB paroli, JWT
kaliti). Quyidagi e2e testlar yozilgan, lekin bazada hali ishga tushirilmagan:
`test/idempotency.e2e-spec.ts`, `test/icd10.e2e-spec.ts`, `test/auth.e2e-spec.ts` (qurilma cookie'si),
`test/admin.e2e-spec.ts` (protokol qoidalari, `in_use: orders`).

| Yo'nalish | Holati | Asosiy fayllar |
| --- | --- | --- |
| idem | tayyor | backend `src/store/idempotency.ts`, `store.service.ts`, `IdempotencyKeyRow`; frontend `src/api/http.ts` |
| tz | tayyor | `src/domain/dates.ts`, `format.ts`, `src/app/clock.ts`, `DataGate`; backend `seed/demo.ts`, `clinic-time.spec.ts` |
| icd | tayyor | backend `src/icd10/` (14 634 kod; U07.3–U07.9 bo'sh o'rinlari olib tashlangan); frontend `IcdPicker` |
| proto | tayyor | umumiy qoidalar `src/domain/protocols.ts`; frontend `ProtocolsView`, `ProtocolEditor`, `ProtocolFieldModal`; backend `admin.service.ts` |
| labuz | tayyor | backend `seed/labNamesUz.ts`; frontend `src/pages/lab/labNames.ts`, admin muharrirlari, natija sahifalari |
| authui | tayyor | backend `device-cookie.ts`, `login-attempts.ts`; frontend `Field` (`group`), `RadioGroup`, `StayBillPrint` |

Qo'shimcha o'zgarishlar:
- `scripts/sync-domain.cjs` qator oxirini (CRLF) saqlaydi. Endi Windows'da ham "Hammasi bir xil" deydi.
- Protokol maydoni ID sida nuqta bo'lmaydi. Shuning uchun `test/admin.e2e-spec.ts` dagi `tr.size` va `tr.echo`
  `tr_size` va `tr_echo` ga almashtirildi.

## 2. Yo'nalishlar tavsifi (6 ta, hammasi yozilgan)

Quyida — har bir yo'nalish nima qilishi kerakligi (dizayn). Hammasi 2026-12-13 da yozilgan (1-bo'lim).

### idem: takroriy so'rovdan himoya

**Muammo:** javob yo'lda yo'qolib, so'rov qayta yuborilsa, qabul, yo'llanma yoki to'lov ikki marta yozilardi.

**Backend:**
- `Idempotency-Key` sarlavhasini middleware AsyncLocalStorage'ga yozadi.
- `StoreService.run` lock olgandan keyin `idempotency_keys` jadvalidan saqlangan javobni qidiradi. Topilsa, o'sha
  javobni qaytaradi; topilmasa, amalni bajarib, javobni shu tranzaksiyada saqlaydi.
- Kalit boshqa yo'l yoki tana bilan kelsa: `invalid_input`.
- Yozuvlar 24 soatdan keyin o'chiriladi; demo reset ham jadvalni tozalaydi.

**Frontend** (`src/api/http.ts`):
- Har bir o'zgartiruvchi so'rovga kalit qo'shadi (`/auth`, `/demo`, `/faceid` bundan mustasno).
- Bir xil so'rov 10 daqiqa ichida takrorlansa, o'sha kalit qayta ishlatiladi.
- Tarmoq xatosida so'rov 2 martagacha avtomatik qayta yuboriladi.

**Fayllar:**
- Backend: `src/store/*`, `src/database/entities.ts`, `src/database/entities/system.entities.ts`,
  `src/app.setup.ts`, `src/seed/seed.service.ts`, `test/idempotency.e2e-spec.ts`.
- Frontend: `src/api/http.ts`.

### tz: klinika vaqt zonasi

**Maqsad:**
- `src/domain/dates.ts` doim `Asia/Tashkent` (`CLINIC_TZ`) bo'yicha hisoblaydi: bugun, kun chegarasi, soat.
- Kalendar arifmetikasi (sanalar ustidagi hisob) zonaga bog'liq emas.
- Formatlash ham klinika vaqtida (`format.ts`, hisobotlar, hamshira sahifalari).

**Kompyuter soati noto'g'ri bo'lsa:**
- `src/app/clock.ts` `GET /api/health` orqali server vaqtini oladi.
- Farq 30 soniyadan katta bo'lsa, server vaqti ishlatiladi.
- Farq 5 daqiqadan katta bo'lsa, `DataGate` ogohlantirish ko'rsatadi.

**Testlar:** backend unit test turli `TZ` qiymatlari bilan.

### icd: MKB-10 to'liq ro'yxati

**Ma'lumot:**
- Rus tilidagi ~12–14 ming kod GitHub'dagi manbalardan olinadi va kamida ikkita manba bilan solishtirib
  tekshiriladi.
- Yuklab olingan xom fayllar shu sessiyaning scratchpad papkasida (`icd-src-*`, `icd-tools`, `icd-work`):
  `C:\Users\iD_GROUP\AppData\Local\Temp\claude\s\338353478512\scratchpad`.

**Backend:**
- `src/icd10/` (ma'lumot JSON + xotiradagi qidiruv).
- `GET /api/icd10?q=&limit=`. Qidiruv kod, kirill harfi va rus klaviaturasidagi harfni (Ш10 → I10) tushunadi.

**Frontend** (`IcdPicker`):
- Avval ~170 ta o'zbekcha tashxis chiqadi, keyin server natijalari qo'shiladi (rus tilida).

### proto: UZI/EKG protokol shablonlari muharriri

**Frontend** (`src/pages/admin/lab/ProtocolsView.tsx` va yangi fayllar). Shablonni:
- yaratish, nusxa olish va o'chirish;
- bo'lim va maydonlarini tahrirlash.

Saqlangan natijalarni buzmaslik uchun maydon `id` lari o'zgartirilmaydi.

**Backend** (`admin.service.ts`):
- Saqlashda tekshiruv: `id` da nuqta bo'lmaydi, maydon `id` lari takrorlanmaydi, tanlov maydonida variant bor.
- Shablon saqlangan natijada ishlatilgan bo'lsa, o'chirish bloklanadi (`in_use: orders`).

**Natijalar ko'rinishi:** `labUtil.ts` `orderTemplates` natijadagi shablonlarni ham hisobga oladi.

### labuz: tahlil nomlarining o'zbekchasi

**Tur va backend:**
- `LabParam.nameUz?` va `LabTest.nameUz?`. Migratsiya tayyor (`lab_tests."nameUz"`).
- DTO yangilanadi.
- Seed (`src/seed/labTests.ts`) da barcha nomlar o'zbekchaga tarjima qilinadi.

**Frontend:**
- `src/pages/lab/labNames.ts` yordamchilari: ekranda nom tanlangan tilda chiqadi.
- Qidiruv ikkala til bo'yicha ishlaydi.
- Admin muharririda «O'zbekcha nomi» maydoni qo'shiladi.

Chop etiladigan blanka rus tilida qoladi.

### authui: login himoyasi va UI tuzatishlar

**Qurilma cookie'si:**
- To'g'ri kirishdan keyin HttpOnly imzolangan `med_device` cookie beriladi (180 kun).
- Ishonchli brauzerda noto'g'ri urinishlar qurilma + login bo'yicha sanaladi (10 ta).
- Boshqa brauzerlarda IP + login bo'yicha 10 ta va login bo'yicha jami 30 ta.
- Natija: bir xil IP dagi birov hamkasbining o'z kompyuterini bloklay olmaydi.

**Kirish shakli:** `Field` komponentiga `group` rejimi qo'shiladi, jins tugmalari to'g'ri radio guruhga
aylantiriladi.

**`StayBillPrint`:** chop etishda yozuvlar noto'g'ri qatorga o'tish muammosi tuzatiladi.

## 3. Shu sessiyada men (orkestrator) allaqachon qilganlar

**Migratsiyalar:** yozilgan va `src/database/migrations/index.ts` ga qo'shilgan:
- `1797040000000-LabTestNameUz.ts`;
- `1797050000000-IdempotencyKeys.ts`.

**Hujjatlar:** `NestJS_Med/README.md` va `API.md` 2026-12-13 da kod bilan solishtirildi (limitlar, cookie nomi,
`GET /icd10` javob shakli, protokol qoidalari — mos). `API.md` da takroriy so'rov kaliti qachon qayta ishlatilishi
aniqlashtirildi.

**Bundan oldingi ishlar (tugagan):** UI to'liq backendga ulangan va tekshirilgan. Topilgan xatolar tuzatilgan.
Eng so'nggi tekshiruvlar natijasi:
- `test:db` 309/309;
- unit 14/14;
- tsc va lint toza.

## 4. Yangi sessiyada davom ettirish

Claude'ga ayting: **"HANDOFF.md dagi qolgan ishlarni davom ettir"**. 5-bo'limdan boshlanadi.

Tekshiruv buyruqlari:

```
cd "c:\BACKEND APPS\ReactJS_Med"; npx tsc -p tsconfig.app.json --noEmit; npx oxlint; npm run build
cd "c:\BACKEND APPS\NestJS_Med"; npm run sync:domain; npx tsc --noEmit -p tsconfig.json; npx jest; npm run test:db
```

Test bazasi qulfi qolib ketgan bo'lsa, o'chiring: `...\scratchpad\testdb.lock`.

## 5. Keyingi bosqichlar

1. **`NestJS_Med/.env` ni yaratish** (foydalanuvchi): `DB_PASSWORD`, `JWT_SECRET` va boshqa `DB_*`. Keyin:
   - `npm run test:db` (hammasi o'tishi kerak);
   - `npm run migration:generate -- src/database/migrations/Check`: yangi fayl chiqmasligi kerak, chiqsa o'chiring.
2. **Serverlarni qayta ishga tushirish:**
   - backend: `npm run build`, keyin `node dist/main.js` (port 3000). Yangi migratsiyalar `med` bazasiga o'zi
     qo'llanadi.
   - frontend: `npm run dev` (port 5177).
3. **Demoni yangilash:** admin bilan `POST /api/demo/reset`. Hamma demo xodim paroli `1234` (admin, qabul2,
   terapevt, fizio, massaj, hamshira1 ...). Kirishni tekshiring.
4. **Brauzerda jonli test.** Ssenariylar:
   - MKB-10 qidiruvi (vrach qabulida): `I10`, `Ш10`, `гиперт`, o'zbekcha `gastrit`;
   - protokol shablonini yaratish, nusxa olish, tahrirlash, o'chirish va UZI sahifasida ishlatish;
   - tahlil nomlari uz/ru tillarida; admin muharririda «O'zbekcha nomi»;
   - jins radio guruhi;
   - boshqa vaqt zonasidagi brauzer va noto'g'ri soat (ogohlantirish chiqishi);
   - takroriy so'rov: javobni uzib, faqat bitta yozuv yaratilganini tekshirish;
   - qurilma cookie'si va bloklash;
   - `StayBillPrint` chop etish ko'rinishi.
5. **Topilgan xatolarni tuzatish** va tekshiruvlarni qayta o'tkazish.

## 6. Muhim eslatmalar

- **Maxfiy ma'lumotlar:** `NestJS_Med/.env` da DB paroli va JWT kaliti bor. Uni ko'rsatmang va hech qayerga
  yubormang.
- **Mahalliy ishlash:** server hozircha mahalliy, VPS ga keyin o'zingiz joylashtirasiz. Faqat demo ma'lumotlar,
  hammasi PostgreSQL da (`med`, testlar uchun `med_test`).
- **Scratchpad papkasi** (`C:\Users\iD_GROUP\AppData\Local\Temp\claude\s\338353478512\scratchpad`) vaqtinchalik.
  Kompyuter qayta yoqilganda tozalanishi mumkin. U yerda MKB-10 xom ma'lumotlari va e2e skriptlar bor. Tayyor
  MKB-10 fayli esa loyihaning ichida saqlanadi (`NestJS_Med/src/icd10/`).
- **Ochiq qolgan, kelajakdagi ishlar:**
  - FaceID: haqiqiy terminal bilan sinov;
  - Telegram zaxira kanali (keyinroq).
