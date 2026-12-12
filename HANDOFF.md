# XORAZM VITA MED: qolgan ishlar (sessiyalar orasida davom ettirish uchun)

Yangilangan: 2026-12-12, 08:20. Loyihalar: frontend `c:\BACKEND APPS\ReactJS_Med`, backend `c:\BACKEND APPS\NestJS_Med`
(ikkalasi ham git emas).

## 1. Hozirgi holat: agentlar foydalanuvchi so'rovi bilan to'xtatilgan

Workflow `wf_c08369af-db7` 08:18 da to'xtatildi. U 08:09 da boshlangan edi. Hech bir agent ishini tugatmagan va
`journal.jsonl` da natija yo'q.

To'xtagan paytdagi holat:

- **frontend** `npx tsc -p tsconfig.app.json --noEmit` — 0 xato;
- **backend** `npx tsc --noEmit` (domain sync qilinmagan) — 0 xato;
- **dev serverlar** (3077, 5177) o'chirilmagan;
- **test bazasi qulfi** yo'q.

To'xtagan paytda yarim qilingan ishlar:

| Yo'nalish | O'zgargan fayllar | Holati |
| --- | --- | --- |
| idem | — | boshlanmagan, faqat o'qilgan |
| proto | — | boshlanmagan, faqat o'qilgan |
| icd | faqat scratchpad: `icd-tools/*.cjs`, yuklamalar `icd-src-*`, `icd-work` | ma'lumot tekshirilayotgan edi, loyihada o'zgarish yo'q |
| labuz | backend `src/clinic/dto/admin.dto.ts` (`nameUz` DTO), `src/database/entities/catalog.entities.ts` (`nameUz` ustun); frontend `src/domain/types.ts` (`nameUz`) | turlar va DTO tayyor; seed tarjimalari va ekranda ko'rsatish qilinmagan |
| tz | frontend `src/domain/dates.ts` (qayta yozilgan), `src/domain/clinic.ts`; backend `src/common/clinic-time.spec.ts` | yarim: `format.ts`, sahifalar, `clock.ts`, `DataGate` qilinmagan; `sync:domain` qilinmagan |
| authui | backend `src/auth/device-cookie.ts` (+ spec), `login-attempts.ts` (+ spec), `auth.service.ts`, `auth.controller.ts` | qurilma cookie'si yozilayotgan edi (tekshirilmagan, e2e yo'q); `Field`/jins tugmalari va `StayBillPrint` qilinmagan |

Davom ettirishdan oldin yarim o'zgargan fayllarni o'qib chiqing (4-bo'lim).

**Ehtiyot bo'ling:** Vite dev server frontend manbasini to'g'ridan-to'g'ri beradi. Shuning uchun `dates.ts` va
`clinic.ts` dagi yarim o'zgarishlar 5177 dagi UI da hozir ham ishlaydi.

## 2. Qolgan ishlar ro'yxati (6 yo'nalish)

Har bir yo'nalishning to'liq topshirig'i (dizayn, fayllar, testlar) workflow skriptida turibdi:
`C:\Users\iD_GROUP\.claude\projects\c--BACKEND-APPS-ReactJS-Med\6d90e8d5-cf21-472a-be92-0c1219468b8f\workflows\scripts\med-remaining-impl-wf_c08369af-db7.js`

Har bir agent faqat o'z fayllarini o'zgartiradi. Boshqa fayldagi kerakli o'zgarishni natijasidagi `requests`
ro'yxatiga yozadi.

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

**Hujjatlar:** `NestJS_Med/README.md` va `API.md` rejalashtirilgan dizayn bo'yicha oldindan yangilangan.
Agentlar natijasi bilan solishtirib chiqish kerak:
- limitlar;
- cookie nomi;
- `GET /icd10` javob shakli;
- protokol qoidalari.

**Bundan oldingi ishlar (tugagan):** UI to'liq backendga ulangan va tekshirilgan. Topilgan xatolar tuzatilgan.
Eng so'nggi tekshiruvlar natijasi:
- `test:db` 309/309;
- unit 14/14;
- tsc va lint toza.

## 4. Yangi sessiyada davom ettirish (agar bu sessiya yopilgan bo'lsa)

Claude'ga ayting: **"HANDOFF.md dagi qolgan ishlarni davom ettir"**.

### 1-qadam. Agentlar holatini aniqlash

Workflow natijalari faylda:
`C:\Users\iD_GROUP\.claude\projects\c--BACKEND-APPS-ReactJS-Med\6d90e8d5-cf21-472a-be92-0c1219468b8f\subagents\workflows\wf_c08369af-db7\journal.jsonl`

- Tugagan agentning natijasi shu yerda yoziladi: `summary`, `filesChanged`, `requests`, `openIssues`.
- Har bir agentning to'liq yozishmasi o'sha papkadagi `agent-<id>.jsonl` fayllarida.
- Agentlar id'si:

  | Yo'nalish | Agent id |
  | --- | --- |
  | idem | `a5eca4eba603cd7e4` |
  | tz | `a79fda676583dd742` |
  | icd | `a99764e4b445baed8` |
  | proto | `a9713702cdc885125` |
  | labuz | `a16a59f9df21cea22` |
  | authui | `a5b7d2d32f36b1c2c` |

Workflow'ni `resumeFromRunId` bilan davom ettirish faqat o'sha sessiyada ishlaydi. Yangi sessiyada tugamagan
yo'nalishlarni yangi workflow bilan qayta bering: o'sha skriptdagi topshiriq va "fayl egaligi" qoidasi bilan.
Topshiriqqa "avvalgi urinish yarim qolgan, mavjud o'zgarishlarni o'qib, tugating" deb qo'shing.

### 2-qadam. Yarim qolgan o'zgarishlarni tekshirish

Frontend:

```
cd "c:\BACKEND APPS\ReactJS_Med"; npx tsc -p tsconfig.app.json --noEmit; npx oxlint
```

Backend:

```
cd "c:\BACKEND APPS\NestJS_Med"; npm run sync:domain; npx tsc --noEmit -p tsconfig.json; npx jest
```

Test bazasi qulfi qolib ketgan bo'lsa, o'chiring: `...\scratchpad\testdb.lock`.

## 5. Implementatsiyadan keyingi bosqichlar (hali qilinmagan)

1. **Agentlarning `requests` ro'yxatini bajarish.** Bu ularning fayllaridan tashqaridagi kerakli o'zgarishlar.
   Masalan:
   - boshqa sahifalardagi `<Field group>`;
   - `admin.service.ts` va `auth.service.ts` dagi takroriy-so'rov tuzatishlari;
   - boshqa fayllardagi vaqt zonasi o'zgarishlari.
2. **To'liq tekshiruvlar:**
   - frontend: `npx tsc -p tsconfig.app.json --noEmit`, `npx oxlint`, `npm run build`;
   - backend: `npm run sync:domain`, `npx tsc --noEmit`, `npx jest`, `npm run test:db` (hammasi o'tishi kerak).
3. **Serverlarni qayta ishga tushirish:**
   - backend: `npm run build`, keyin `node dist/main.js` (port 3077). Yangi migratsiyalar `med` bazasiga o'zi
     qo'llanadi.
   - frontend: `npm run dev` (port 5177).
4. **Demoni yangilash:** admin bilan `POST /api/demo/reset`. Hamma demo xodim paroli `1234` (admin, qabul2,
   terapevt, fizio, massaj, hamshira1 ...). Kirishni tekshiring.
5. **Tekshiruv workflow'i** (3 ta agent):
   - backend kodini tanqidiy ko'rib chiqish;
   - frontend kodini tanqidiy ko'rib chiqish;
   - brauzerda jonli test. Playwright va Edge yordamchilari: `...\scratchpad\e2e\lib.cjs`.

   Jonli test ssenariylari:
   - MKB-10 qidiruvi (vrach qabulida);
   - protokol shablonini yaratish, tahrirlash, o'chirish va UZI sahifasida ishlatish;
   - tahlil nomlari uz/ru tillarida;
   - jins radio guruhi;
   - boshqa vaqt zonasidagi brauzer (`timezoneId`) va noto'g'ri soat (ogohlantirish chiqishi);
   - takroriy so'rov: javobni Playwright route bilan uzib, faqat bitta yozuv yaratilganini tekshirish;
   - qurilma cookie'si va bloklash;
   - `StayBillPrint` chop etish ko'rinishi.
6. **Topilgan xatolarni tuzatish** va tekshiruvlarni qayta o'tkazish.
7. **README.md va API.md ni haqiqiy kod bilan solishtirib to'g'rilash** (3-bo'limga qarang).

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
