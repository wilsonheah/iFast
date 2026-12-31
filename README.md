# iFAST Adviser Workbench

A polished, runnable prototype for a wealth-adviser workflow. The app uses synthetic demo data only and is intentionally not connected to iFAST systems or any execution venue.

## Run locally

```bash
npm install
npm run dev
```

Open the local URL printed by Vite (normally `http://localhost:5173`).

## Verify

```bash
npm run build
```

The demo flow starts on the dashboard. Open Melissa Tan, review the portfolio health and Insights tab, use Proposal builder to generate the three options, and record a follow-up under CRM follow-ups. Proposal export/copy buttons are safe local demo actions; no trade or external API call is made.

## Export an Excel portfolio

Open **Excel export** from the sidebar. The app generates a managed `.xlsx` workbook for the current portfolio with two tabs:

- `Portfolio Summary`: client profile, portfolio metrics, export date and review disclaimer.
- `Holdings`: fund name, asset class, market value, currency, risk rating and fee.

This export is a local demo action. It does not execute trades or sync with external systems.

The **Portfolio analysis** page also has an **Export client analysis** button. It generates a client-specific workbook with `Portfolio Summary`, `Holdings` and `Suitability Insights` tabs.

## Scope and safeguards

- All clients, holdings, products and values are synthetic.
- Portfolio insights and proposal assumptions are illustrative and require adviser review.
- The Balanced proposal cannot be approved while the critical emergency-fund check is unresolved; this prototype keeps that check visible as a deliberate safety gate.
- Future iFAST Integration is a read-only roadmap panel with mock connector cards.
