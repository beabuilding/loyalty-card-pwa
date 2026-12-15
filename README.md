# Digital Loyalty Card – Progressive Web App

A digital stamp card for small businesses (açaí shops, coffee shops, barbershops, bakeries). The customer checks their card by phone number; the team adds a stamp at each purchase and releases the reward when the card is full. It installs on the phone or tablet like an app and **works offline**.

The demo uses a fictional business, *Açaí da Praia*: 10 stamps = one free 500 ml açaí.

![App preview](docs/preview.png)

**Live demo:** https://beabuilding.github.io/loyalty-card-pwa/ (staff PIN: `1234`)

## Features

**Customer** (tab *Meu cartão*)
- Types their WhatsApp number and sees the card: stamps, how many are missing and the reward
- Visit history

**Staff** (tabs *Balcão* and *Ajustes*, protected by PIN)
- Opens or creates a customer's card by phone number (any format: `(84) 99999-0001`, `84999990001`, `+55 84 …`)
- **Stamp a purchase**, **redeem the reward** (enabled only when the card is full) and **undo** a stamp added by mistake
- Program numbers: customers with a card, stamps and rewards in the last 30 days, customers close to the reward (good list for a WhatsApp campaign)
- Settings: business name, number of stamps (3–20), reward and PIN
- Backup download and restore (JSON)

**App**
- Installable (web app manifest) and offline-first (service worker caches the app shell)
- Mobile-first layout, tested from 320 px wide, keyboard focus states, 44 px+ touch targets, respects *reduced motion*
- No framework and no build step: HTML, CSS and vanilla JavaScript

## How it is built

| File | Role |
|---|---|
| `loyalty.js` | Business rules as pure functions (phone normalization, stamps, rewards, settings validation, stats, backup). No DOM, so the same file runs in the browser and in the Node tests. |
| `app.js` | UI: renders the card, handles the forms, the staff lock and local storage |
| `index.html` / `styles.css` | Markup and styles |
| `sw.js` | Service worker: cache-first strategy with background refresh |
| `manifest.webmanifest`, `icons/` | Installation as an app |
| `tests/loyalty.test.js` | Unit tests for every rule (`node --test`) |

Keeping the rules in `loyalty.js`, separate from the interface, means the storage can later move from the device to a backend without touching the rules.

## Run locally

```bash
git clone https://github.com/beabuilding/loyalty-card-pwa.git
cd loyalty-card-pwa
python -m http.server 8000          # any static server works
# open http://localhost:8000

node --test tests/*.test.js         # 8 tests, Node 18+
```

A server is needed (instead of opening the file directly) because service workers only run over `http://localhost` or `https://`.

### Publish on GitHub Pages

Repository **Settings → Pages → Source: Deploy from a branch → Branch: `main` / root → Save**. In a minute the app is online at `https://<user>.github.io/loyalty-card-pwa/`.

## Limits of this version and next steps

This version stores the data **in the browser of the device** (localStorage), so it is designed for one shared tablet or phone at the counter. To let each customer see their card on their own phone, the next step is a small backend (for example Supabase or Firebase) with the same rules from `loyalty.js`, plus a WhatsApp message to the customer at each stamp.

## Skills demonstrated

Progressive Web Apps (manifest, service worker, offline cache) · vanilla JavaScript · separation of business rules and UI · responsive, accessible interface · input validation · unit testing with the Node test runner.

Part of my certification **Mobile Developer** (Computer Science, Descomplica Faculdade Digital).

---

### 🇧🇷 Resumo em português

Cartão fidelidade digital para pequenos negócios (açaí, café, barbearia, padaria). O cliente consulta o cartão pelo WhatsApp; a equipe carimba cada compra e libera o prêmio quando o cartão completa. Instala no celular como app e funciona sem internet. Versão de demonstração com dados salvos no próprio aparelho.

**Author:** Beatriz De Araújo · [github.com/beabuilding](https://github.com/beabuilding)
