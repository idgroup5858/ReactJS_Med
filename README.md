# XORAZM VITA MED — web ilova
                git pull
                npm run build
                sudo rm -rf /var/www/html/*
                sudo cp -r dist/* /var/www/html/
                sudo systemctl restart apache2




React 19 + Vite + Tailwind 4. Ma'lumot va amallar — backendda (`../NestJS_Med`, NestJS + PostgreSQL); ilova
backendsiz ishlamaydi. Backendni ishga tushirish, demo loginlar va endpointlar — `../NestJS_Med/README.md` va
`../NestJS_Med/API.md`.

## Ishga tushirish

```bash
# 1) backend (alohida terminalda)
cd ../NestJS_Med && npm run start:dev     # http://localhost:3000

# 2) web ilova
npm install
npm run dev                                # http://localhost:5177
```

Vite `/api` va `/socket.io` ni `http://localhost:3000` ga uzatadi (`vite.config.ts`). Demo parol — `1234`, kirish
sahifasida xodimlarning tezkor tugmalari bor.

Bitta port bilan (VPS, yoki shunchaki tekshirish uchun): `npm run build` → backend `dist` ni o'zi beradi
(`UI_DIST`), ilova backend manzilida ochiladi. Frontend boshqa domenda bo'lsa — build paytida
`VITE_API_URL=https://api.example.uz` (backendda `CORS_ORIGIN`).

| Buyruq | |
| --- | --- |
| `npm run dev` | ishlab chiqish serveri |
| `npm run build` | tur tekshiruvi (`tsc -b`) va `dist` ga yig'ish |
| `npm run lint` | oxlint |

## Tuzilishi

```
src/
  api/          http.ts (REST, token, xatolar), errors.ts (xato matni tilda), realtime.ts (Socket.IO)
  app/          router, session.ts (kirish/chiqish — token sessionStorage da, har bir tab o'zi)
  data/         db.ts (serverdagi bazaning nusxasi: snapshot + patch), actions.ts (barcha amallar → REST)
  domain/       turlar va hisob-kitob (narx, chegirma, to'lov, ulush, me'yorlar) — backendga nusxalanadi
  pages/        bo'limlar: reception (qabulxona, kassa), doctor, stays, wards, nurse, lab, diagnostics, physio,
                procedures, patients, payroll, admin, public (QR natija), print (blankalar)
  components/   UI va domen komponentlari; layout/DataGate — yuklash va socket
  lib/action.ts runAction / useBusy — amal xatosini ko'rsatish, tugmani band qilish
```

**Ma'lumot oqimi.** Kirgandan keyin `DataGate` snapshotni oladi (`GET /api/snapshot`), sahifalar avvalgidek
`useDb()` / `getDb()` bilan o'qiydi. Amal — `data/actions.ts` dagi async funksiya (REST); javobdagi patch darhol
qo'llanadi, boshqa xodimlarning o'zgarishlari socket orqali keladi. Amalni chaqirish:

```tsx
const [busy, run] = useBusy()
<Button loading={busy} onClick={() => run(async () => { await pay(...); toast('To‘landi') })} />
```

Xato bo'lsa `run` uni tanlangan tilda ko'rsatadi (`text: { uz, ru }` serverdan) va keyingi qatorlar bajarilmaydi.

**Umumiy domen.** `src/domain/*` ni o'zgartirgandan keyin backendda `npm run sync:domain` — server ham xuddi shu
hisob-kitobni ishlatadi (`npm test` farqni ko'rsatadi).
