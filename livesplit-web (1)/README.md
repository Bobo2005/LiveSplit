# LiveSplit web (React 18 + Vite)

    npm install
    npm run dev      # http://localhost:3000
    npm run build

Routes: / /create /room/:id /receipt/:id /history /proof /docs

Env (.env, copy from .env.example): VITE_API_URL, VITE_WS_URL, VITE_CKB_USD_RATE
Dev server proxies /api and /ws to localhost:4000 (see vite.config.ts).
