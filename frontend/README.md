# Inventory App Frontend (React + TypeScript + Tailwind CSS)

Modern, responsive frontend for `InventoryTrackingApp` featuring a deep forest-green design system, light/dark theme toggle, animated Stock & Ledger landing experience, full backend API integration, and a zero-setup Interactive Demo Mode.

## Run in Development

```bash
npm install
npm run dev
```

Open [http://localhost:5173](http://localhost:5173).

- **With the Spring Boot backend running on port 8080:** Vite proxies `/api` and `/actuator` automatically. Sign in or register a business.
- **Without the backend:** Click **Launch Interactive Demo** on the sign-in screen to explore all features (POS checkout, stock ledger, purchases, alerts, reports, CSV exports) and live-switch between `OWNER`, `MANAGER`, and `STAFF` roles.

## Build for Production

```bash
npm run build
```

Set `VITE_API_BASE_URL` (see `.env.example`) if hosting the frontend on a separate domain from the backend API.
