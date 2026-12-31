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

## Import an Excel portfolio

Open **Excel portfolio** from the sidebar and upload an `.xlsx`, `.xls` or `.csv` file. The first worksheet is read in the browser; the workbook is not sent to a server. Common column names are supported, including:

```text
Client Name | Holding | Asset Class | Market Value | Currency | Risk Rating | Fee
```

The page calculates imported portfolio value, weighted fee, USD exposure and top-two holding concentration, then shows a read-only holdings preview. You can export a managed `.xlsx` workbook with `Portfolio Summary` and `Holdings` tabs, or export the mapped rows as CSV.

## Scope and safeguards

- All clients, holdings, products and values are synthetic.
- Portfolio insights and proposal assumptions are illustrative and require adviser review.
- The Balanced proposal cannot be approved while the critical emergency-fund check is unresolved; this prototype keeps that check visible as a deliberate safety gate.
- Future iFAST Integration is a read-only roadmap panel with mock connector cards.
