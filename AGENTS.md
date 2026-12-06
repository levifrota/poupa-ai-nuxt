# AGENTS.md: Poupa.ai project context

Read this before adding a feature or fixing a bug. It holds the business rules, architecture facts and gotchas that are not obvious from the code.

## What this is

Poupa.ai is a personal finance web app (PWA) built as an academic project (TCC) by a single author. There is no company or CNPJ yet. Users are Brazilian (pt-BR UI, BRL base currency). The app is **accessibility-first**: visually impaired users are a primary audience, so every change must keep keyboard, screen-reader, colorblind and high-contrast support working.

- Stack: Nuxt 3 (SPA, `ssr: false`), Vue 3, TypeScript (strict), Pinia, Tailwind 4, shadcn-vue/reka-ui (plus legacy radix-vue), vee-validate + Zod, Firebase Auth + Firestore (VueFire client SDK, Admin SDK on the server), Unovis charts, `@vite-pwa/nuxt`.
- Components under `components/` register globally with `pathPrefix: false` (no import needed; do not name a component like an existing `ui/` one, e.g. `Table`).
- Bespoke components go in top-level `components/`, never inside `components/ui/` (shadcn-nuxt expects an `index.ts` per folder there).
- Commands: `npm run dev`, `npm run build`, `npm run test:run` (Vitest, one-shot), `npx eslint .` (no lint script exists). CI runs build + lint.
- Commits: `<type>(scope): <subject>`, subject starts lowercase, no trailing period, first line 10-100 chars (enforced by a hook).
- `tsconfig`/`nuxt.config.ts`: keep `moduleResolution: "bundler"`. Changing it breaks `Button.vue` ("Failed to resolve extends base type").

## Domain model

Defined in `constants/transactions.ts`, `accounts.ts`, `currencies.ts`, `subscription.ts`.

- **Transaction**: `name`, `amount` (always a **positive magnitude**), `type` (`EXPENSE | DEPOSIT | INVESTMENT`), `category` (`FOOD, HOUSING, TRANSPORTATION, ENTERTAINMENT, HEALTH, EDUCATION, OTHER, SALARY, UTILITY`), `paymentMethod` (`CASH, CREDIT_CARD, DEBIT_CARD, PIX, BANK_TRANSFER, FOOD_TICKET, MEAL_TICKET, BANK_SLIP, OTHER`), `date`, optional `tags`, `accountId`, recurrence (`isRecurring`, `recurrenceFrequency` weekly/monthly/yearly, `nextOccurrenceDate`) and bill fields (`isBill`, `dueDate`, `isPaid`).
- **Signed-amount convention**: balances add `DEPOSIT` and subtract `EXPENSE` and `INVESTMENT`. The sign is applied at calculation time, never stored. The table shows expenses as negative only as display formatting.
- **Recurring**: the transaction is a template. Confirming a due occurrence creates a separate non-recurring transaction and advances `nextOccurrenceDate`; skipping only advances it. Nothing is auto-created.
- **Bills**: transactions with `isBill`; paying sets `isPaid`. Reminders default to 3 days before due.
- **Accounts** (wallets): checking, credit card, cash, other. Optional reference from a transaction.
- **Budgets**: one `monthlyLimit` per category (`users/{uid}/budgets/{CATEGORY}`). Alerts: warning at 80%, exceeded at 100% (`lib/thresholdAlerts.ts`).
- **Savings goals**: name, target, current, deadline.
- **Shared budgets**: owner + `memberUids`, per-category limits, email invites. Members see that budget only.
- **Subscription/paywall is simulated.** There is no payment, no gating and no nav link. Keep it that way unless asked.

## Firestore

- User data: `users/{uid}/transactions | accounts | budgets | savingsGoals`. Writes go through `service/*Service.ts`; stores are in `stores/`.
- Top-level: `sharedBudgets/{id}` (+ `categoryBudgets`, `invites`), `telegramLinkCodes`, `telegramLinks/{chatId}`, `telegramPendingTransactions`.
- Date-range queries: `date >= start` and `date < end + 1 day`, ordered by date desc.
- `collectionGroup` queries with 2+ filters need a manually created composite index (scope "Collection group"). The pending-invites query needs one.
- **Rules and indexes are not in this repo.** Required rules are documented as comments in `service/sharedBudgetService.ts` and `service/telegramLinkService.ts`. Each user must only read/write their own `users/{uid}` subtree.
- Strip `undefined` before writing (`removeUndefined` in `lib/utils.ts`): Firestore rejects it.
- Bulk saves use `addTransactionsBatch` (atomic chunks of 500). Do not loop `addTransaction` for imports.

## Money, dates, currency

- BRL is stored. The display currency (BRL/USD/EUR/GBP) is **display-only conversion** (`stores/currency.ts`, `useMoney`, `useFormatCurrency`).
- `MoneyInput` must call `useMoney(..., { convert: false })`: it is raw BRL data entry. Typed digits are cents.
- Use `useFormatCurrency()` for display; never hardcode `R$`. `Intl` pt-BR puts a non-breaking space after `R$` (`\u00A0`) which matters in test assertions.
- Dates are the browser's local day. Build dates from parts (`new Date(y, m, d)`), not from `YYYY-MM-DD` strings (UTC shift). Telegram anchors dates at `00:00 -03:00` (America/Sao_Paulo).
- Exchange rates come from `open.er-api.com` and are fetched **only** when a non-BRL currency is selected. Fallback rates exist.

## Features and their rules

- **AI report** (`components/AiReportButton.vue` → `app/_actions/generate-ai-report` → `server/api/ai/report.post.ts`): authenticated, rate limited (10/hour per uid, in memory), period ≤ 366 days, ≤ 500 transactions, output token cap. Sends only date, amount, type and category (never names or tags). Output is rendered through `marked` + DOMPurify; errors are rendered as text.
- **The AI chat was removed** (it exposed the key client-side and overlapped with the report). Do not reintroduce it without a server route, quotas and injection defenses.
- **Gemini key**: `NUXT_GEMINI_API_KEY` (server only, `runtimeConfig.geminiApiKey`). **Never** use a `VITE_` prefix for secrets: Vite inlines them into the browser bundle. A key that was ever `VITE_` must be rotated.
- **Prompt injection**: treat any user text as data. Use `sanitizeUntrustedPromptText` and delimiters (`lib/telegramTransaction.ts`), keep the model read-only, and require user confirmation before saving anything the model produced.
- **Invoice import** (`components/ImportInvoiceDialog.vue`): fully local. `usePdfTextExtractor` (pdf.js, page and size caps, resources released) → `lib/parseInvoiceTransaction.ts` (rule-based; drops lines with CPF, card numbers, personal-data keywords; ignores payments and credits). No invoice data leaves the browser. Imported rows are `EXPENSE` + `CREDIT_CARD`, reviewed before saving.
- **CSV import** (`components/ImportCsvDialog.vue`, `lib/importTransactions.ts`): papaparse; supports the app's own export, Nubank card CSV and generic files with column mapping. Limits: 5 MB, 500 rows. Flags duplicates; never auto-saves. Export neutralizes spreadsheet formulas (`'` prefix on text fields) and import restores it.
- **Voice input** (browser SpeechRecognition + keyword parser) and **notification share target** (Web Share Target to `/shared-transaction`) prefill `UpsertTransactionDialog`; the user always confirms. Chromium builds without a Google key fail voice with a "network" error; use Chrome or Edge to test.
- **Telegram bot** (`server/api/telegram/webhook.post.ts`): link codes are single-use, 8 chars, 10 min TTL. Text and voice go to Gemini; a pending record is saved, and a transaction is created only after the inline-button confirmation (Firestore transaction). Pending records expire after 24 h. The webhook is protected by a timing-safe secret comparison and always returns 200.
- **Onboarding tour** (`components/OnboardingTour.vue`, steps in `constants/onboardingSteps.ts`): placement logic is in `lib/tourPlacement.ts` (tested). Phones use a bottom sheet above the mobile footer nav. Steps target elements by `aria-label` or selector, so **do not rename those labels without updating the steps** (for example "Adicionar transação", "Gastos e orçamentos por categoria", "Navegar para Configurações", "Menu do usuário").

## Accessibility contract (do not regress)

- Themes: dark (default), light, colorblind, protanopia, deuteranopia, tritanopia, high-contrast. Chart colors are defined per theme (`lib/chartPalettes.ts`). Never rely on color alone: keep the sign, a word or an icon.
- Fonts: default (Atkinson Hyperlegible Next, self-hosted via `@fontsource-variable/atkinson-hyperlegible-next`, so no request goes to Google Fonts), OpenDyslexic, Arial; sizes small/medium/large (`app/assets/css/fonts.css`).
- Lists use `<div role="list">/<div role="listitem">` with an `aria-label` (repo convention); `get_errors` flags these as advisories but ESLint passes. A real landmark with a native equivalent (`<section aria-label>`) should be the native element.
- Table rows dispatch `window` CustomEvents `edit-transaction` and `delete-transaction` with `{ detail: { transaction } }`; the page listens on `window`. Do not replace this with emit/v-model.
- Skip link and focusable `main` landmark live in `layouts/default.vue`. Dialogs must trap and restore focus. Respect `prefers-reduced-motion`.
- Errors that can happen on fetch must be visible (`role="alert"`), not only `console.error`.

## Brand and UI structure

- Logo: `components/BrandLogo.vue` (coin with a cut-out "p", inline SVG using `currentColor`, wordmark is real text). PWA icons are generated from `public/icon.svg` (`rsvg-convert`). Do not reintroduce per-theme logo files.
- Accent: teal `--primary` is overridden only for `.light` and `.dark` at the end of `tailwind.css`; the accessibility themes keep their own palettes. Keep text contrast >= 4.5:1 and UI/focus >= 3:1 in every theme.
- Touch targets are at least 44px (`min-h-11`). Use semantic tokens (`bg-card`, `text-muted-foreground`), never per-theme hardcoded colors.
- Dashboard (`pages/(home)/index.vue`): `SummaryCards` (period result with a comparison to the previous period via `lib/spendingTrend.ts`), `SpendingTrendChart` (bars by day/week/month plus a "Ver como tabela" alternative), `ExpensesPerCategory`, reminders, `LastTransactions`, accounts, goals. "Resultado do período" is the period net, not an account balance.
- Transactions (`pages/transactions`, `components/transactions/*`): filters and day grouping come from `lib/transactionFilters.ts`; table headers are sortable with `aria-sort`; list shows 50 at a time; CSV export respects the active filters.
- `UpsertTransactionDialog`: type, amount, name and category up front; everything else under "Mais opções". Zod validation lives in the component; errors appear inline (no `alert()`). Category and payment method are remembered for the session only.
- Settings: single page with anchor sections; budgets are saved explicitly with a button.

## Privacy and compliance (LGPD)

- Text lives in `constants/legal.ts` (version `LEGAL_VERSION`, rendered by `components/LegalDocument.vue`). **Update it whenever a data flow changes** (new third party, new data sent, new storage). Bracketed values (`[NOME COMPLETO DO RESPONSÁVEL]`, `[E-MAIL DE CONTATO]`, `[CIDADE/UF DO FORO]`) are placeholders the owner must fill before publishing.
- Cookie consent (`composables/useCookieConsent.ts`): categories essential / analytics / funcionalidade. Essential includes theme, font and size (accessibility choices). Funcionalidade gates the remembered currency and the tour-completed flag. Analytics gates Google Analytics. Withdrawing a category deletes its stored data. Bump `POLICY_VERSION` when categories change: users are asked again.
- Do not send personal data to AI providers. The Gemini free tier may use content to improve Google products; the paid tier does not.

## Testing

- Vitest + happy-dom + `@vue/test-utils`; config in `vitest.config.ts`; tests in `tests/unit/`. There is **no Vue SFC plugin** in Vitest, so `.vue` files cannot be imported in unit tests: put logic in `lib/*.ts` or composables and test that.
- Do not add `@pinia/testing` (needs pinia 4; repo is on 3). Use `setActivePinia(createPinia())`.
- Keep all imports at the top of test files (`import/first`); `vi.mock` is hoisted anyway. Use `vi.hoisted` for classes used inside mock factories.
- Server routes and browser-API composables have no unit tests by convention; keep logic in pure `lib` helpers.
- E2E (Playwright with system Chromium, `playwright.config.ts`, specs in `e2e/`): `npm run e2e:public` runs the public pages (responsive widths 320/375/768/1280, axe WCAG 2.2 A/AA, cookie banner). Authenticated flows (`e2e/app.spec.ts`: dashboard, create/edit/delete a transaction, date picker, filters, CSV import, settings, onboarding at four widths) need a saved session: run `npm run e2e:login` once, sign in with a DEDICATED TEST ACCOUNT in the opened window, then `npm run e2e`. The session file `e2e/.auth/state.json` is git-ignored; never commit or share it. Unit tests (`vitest`) only include `tests/**/*.test.ts`.

## Gotchas

- Nuxt auto-imports Vue APIs, `useCookie`, composables and stores. "Missing import" reports inside `composables/` and `components/` are usually false. Inside `stores/*.ts` and `lib/*.ts` that vitest loads, import explicitly.
- `get_errors` reports "no default export" for `.vue` imports; trust `npm run build` instead.
- A `watch(someComputed, ...)` call must come after the `const someComputed = computed(...)` line (temporal dead zone).
- Globally mounted components (`OnboardingTour`, `CookieConsentBanner`) must gate immediate watchers and global event handlers on an "is active" flag, or they fire on every page load.
- `vue/no-parsing-error`: no TypeScript `!` or `as` inside template expressions.
- `npm audit` reports many pre-existing vulnerabilities; re-check only when adding a package.

## Where things are

- Pages: `pages/` (`(home)` dashboard, `transactions`, `settings`, `subscription`, `shared-transaction`, `login`, `register`, `privacidade`, `termos`, `forgot-password`).
- Pure logic: `lib/` (recurrence, billReminders, thresholdAlerts, accountBalance, importTransactions, parse*Transaction, aiReport, rateLimiter, tourPlacement, exportTransactions, gemini).
- Server: `server/api/ai/report.post.ts`, `server/api/telegram/webhook.post.ts`, `server/utils/{firebaseAdmin,verifyAuth,telegramApi}.ts`.
- Roadmap: `ROADMAP.md` (feature history). `AUDIT_FIXES.md` is a historical audit report.
- Environment: see `.env.example`. Server secrets use the `NUXT_` prefix; client Firebase config uses `VITE_FIREBASE_*`. Never print or commit `.env`.

## Installed agent skills

Global skills (`~/.agents/skills`) include `vue-best-practices`, `vue-pinia-best-practices`, `vue-router-best-practices`, `vue-testing-best-practices`, `nuxt`, `nuxt-ui`, `frontend-design`, `wcag-audit-patterns`, `webapp-testing`, `test-driven-development`, `verification-before-completion`, `code-review` and `diagnosing-bugs`. Note that `nuxt-ui` targets `@nuxt/ui` v4, while this app uses shadcn-vue.
