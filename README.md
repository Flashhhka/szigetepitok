# Szigetépítők – Cloudflare változat

Önálló, böngészőben játszható online társasjáték 2–4 játékosnak. A felületet és az API-t egyetlen Cloudflare Worker szolgálja ki, a szobák és játékállapotok Cloudflare D1 adatbázisban vannak. Nincs szükség Muse-ra, külön szerverre vagy fizetős hosztingra az induláshoz.

## Mit tud?

- több párhuzamos szoba, 5 karakteres meghívókód;
- csatlakozás névvel, host általi indítás;
- botok üres helyekre, egyedüli játék 3 bot ellen;
- 19 hatszögmező, véletlen tábla, számok 2–12 között, 7 nélkül;
- kezdő elhelyezés, kockadobás és nyersanyagtermelés;
- út-, ház- és városépítés, távolságszabály, leghosszabb út;
- játékosok közötti kereskedelem és 4:1 bankcsere;
- 7-es dobásnál rabló, mezőblokkolás és lopás;
- eseménynapló, szabálypanel, visszavágó;
- folyamatban lévő játék folytatása ugyanarról az eszközről;
- szerveroldali szabályellenőrzés és verziózott játékállapot.

## Architektúra

```text
Böngésző
   │  statikus fájlok + /api/*
   ▼
Cloudflare Worker
   ├── public/        játékfelület (HTML, CSS, JavaScript, SVG)
   ├── src/worker.js  API, hitelesítés, rate limit, takarítás
   └── src/game.js    szabálymotor és botlogika
   │
   ▼
Cloudflare D1
   ├── rooms          szobák és verziózott játékállapot
   ├── players        játékosok, tokenek SHA-256 hash-e
   └── rate_limits    visszaélés elleni számlálók
```

A kliens takarékosan kérdez: először csak az állapot verzióját ellenőrzi, és teljes játékállapotot csak változáskor tölt le. Minden módosítás verzióellenőrzéssel történik, így két egyidejű lépés nem írja felül egymást.

## Helyi futtatás

Előfeltétel: Node.js 20 vagy újabb.

```bash
cd szigetepitok-cloudflare
npm install
npm run db:migrate:local
npm run dev
```

Ezután nyisd meg a terminálban kiírt címet, alapértelmezetten:

```text
http://127.0.0.1:8787
```

Tesztek és ellenőrzés:

```bash
npm test
npm run check
npm run build
```

A `build` parancs tesztel, majd Wrangler dry-run csomagot készít a `dist/` könyvtárba; nem telepít élesbe.

## Éles telepítés Cloudflare-re

### 1. Cloudflare-fiók és bejelentkezés

Hozz létre egy ingyenes Cloudflare-fiókot, majd a projekt könyvtárában futtasd:

```bash
npx wrangler login
```

A böngészőben hagyd jóvá a Wrangler hozzáférését. Jelszót vagy API-tokent nem kell a kódba írni.

### 2. D1 adatbázis létrehozása

```bash
npm run db:create
```

A parancs kiír egy `database_id` értéket. Másold be a `wrangler.jsonc` fájlban lévő helyőrző helyére:

```jsonc
"database_id": "IDE-KERÜL-A-KIÍRT-AZONOSÍTÓ"
```

### 3. Adatbázis-migráció élesben

```bash
npm run db:migrate:remote
```

Ez létrehozza a `rooms`, `players` és `rate_limits` táblákat.

### 4. Telepítés

```bash
npm run deploy
```

A Wrangler a végén kiírja a játék címét, például:

```text
https://szigetepitok.<fiók-azonosító>.workers.dev
```

Ezt a linket bárki megnyithatja böngészőben. Egy játékos létrehoz egy szobát, a többiek a kapott 5 karakteres kóddal csatlakoznak.

## Saját domain rákötése

Saját domain nem kötelező. Ha mégis szeretnél például `szigetepitok.hu` címet:

1. A domaint add hozzá a Cloudflare-fiókodhoz, és állítsd át a névszervereket a Cloudflare által megadottakra.
2. Cloudflare Dashboard → **Workers & Pages** → **szigetepitok** → **Settings** → **Domains & Routes**.
3. Válaszd az **Add** → **Custom Domain** lehetőséget.
4. Add meg a domaint vagy aldomaint, például `jatek.pelda.hu`.
5. A Cloudflare automatikusan beállítja a DNS-t és az SSL-tanúsítványt.

Alternatívaként a `wrangler.jsonc` fájlba route is írható, de a dashboardos Custom Domain a legegyszerűbb és legkevésbé hibalehetőséges.

## Secret és környezeti változók

A játék működéséhez **nincs kötelező secret**. A játékostokeneket a szerver véletlenszerűen generálja, és az adatbázisban csak a SHA-256 hash-ük tárolódik.

A `wrangler.jsonc` tartalmaz egy nem titkos beállítást:

```jsonc
"vars": {
  "ROOM_TTL_DAYS": "7"
}
```

Ez azt jelenti, hogy a 7 napja nem használt szobák törölhetők. Ha később mégis secret kellene:

```bash
npx wrangler secret put SECRET_NEVE
```

Helyi fejlesztéshez a `.dev.vars.example` alapján készíthetsz `.dev.vars` fájlt. A `.dev.vars` fájlt soha ne töltsd fel GitHubra; a projekt `.gitignore` fájlja ezt kizárja.

## GitHubról automatikus telepítés (opcionális)

1. Töltsd fel a projektet egy GitHub-tárhelyre. A `node_modules`, `.wrangler` és `.dev.vars` ne kerüljön bele.
2. Cloudflare Dashboard → **Workers & Pages** → **Create** → **Import a repository**.
3. Válaszd ki a tárhelyet.
4. Build command: `npm run check` vagy hagyd üresen.
5. Deploy command: `npm run deploy`. Ez minden telepítéskor először lefuttatja a még hiányzó D1-migrációkat, utána telepíti a Workert.
6. A D1 adatbázist egyszer létre kell hozni, és a valódi `database_id` értéket be kell írni a `wrangler.jsonc` fájlba. Ezután minden `main` ágra történő feltöltés automatikusan települ.

Fontos: ha a `database_id` helyőrző marad, az éles telepítés nem fog működni. Előbb létre kell hozni a D1 adatbázist, és be kell írni a valódi azonosítót.

## Üzemeltetés

- Naplók: `npm run tail`
- Régi szobák takarítása: napi cron trigger a `wrangler.jsonc` fájlban (`17 3 * * *`, UTC).
- Új verzió telepítése: `npm run deploy`
- Adatbázis-séma módosítása: új fájl a `migrations/` könyvtárban, majd `npm run db:migrate:remote`.

## Biztonsági megjegyzések

- Minden lépést a szerver ellenőriz; a böngészőben módosított adatokkal nem lehet szabálytalan lépést végrehajtani.
- A játékostoken csak a játékos eszközén és a kérések fejlécében szerepel, az adatbázisban hash formájában van.
- Szobalétrehozásra, csatlakozásra és módosító műveletekre rate limit vonatkozik.
- A meghívókód nem jelszó: aki ismeri, csatlakozhat egy még el nem indult szobához. Ne tedd közzé nyilvánosan, ha csak ismerősökkel szeretnél játszani.

## Fájlok

```text
public/index.html   oldalváza
public/styles.css   éjszakai sziget dizájn
public/app.js       felületi logika és SVG-tábla
src/game.js         szabálymotor, táblagenerálás, botok
src/worker.js       Cloudflare Worker API
migrations/         D1 adatbázis-migrációk
test/               automatizált tesztek
wrangler.jsonc      Cloudflare-konfiguráció
```
