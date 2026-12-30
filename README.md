# 🧊 OpenFridge

A staff-pass kiosk for office fridges: tap a pass, take what you need, and the company gets one statement a month.

## Architecture

Open Fridge is the kiosk screen and a small operator portal. Stock, prices, people and every take live in the operator's Dock Optimizer inventory account, reached only through its kiosk and staff-list API keys.

| Component | Stack | Location |
|---|---|---|
| **Portal and kiosk screen** | Next.js 16 · Prisma on SQL Server · Auth.js | `apps/operator-portal` |
| **Kiosk App (earlier prototype)** | React Native (Expo) | `apps/kiosk` |

How it works, local setup and settings: [`apps/operator-portal/README.md`](apps/operator-portal/README.md). What to create in Azure: [`docs/azure-resources.md`](docs/azure-resources.md).

## Getting Started

```bash
npm install
npm run dev:portal
```

## Phases

1. **Database & Operator Portal** — Supabase schema, dashboard, POS, restock reports
2. **Kiosk Init & AI Config** — Setup screen, secure storage, landscape lock
3. **Vision & Voice UI** — Camera feed, Vision API loop, voice greetings, cart
4. **Checkout & Big Screen Action** — Stripe, Coinbase, animations, Twilio receipts
