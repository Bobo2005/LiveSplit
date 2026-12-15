# What changed

## Backend: nothing changed
No backend, API, WebSocket, crypto or database code was touched or received.
The Next.js files (api.ts, useRoomSocket.ts, verifyPreimage.ts, Providers.tsx)
are NOT in this zip. This is a standalone frontend.

## Frontend: new project
- Next.js 15 + Tailwind  ->  React 18 + Vite 5 + react-router-dom 6 (plain CSS in src/styles.css)
- Env vars renamed: NEXT_PUBLIC_API_URL / _WS_URL / _CKB_USD_RATE -> VITE_API_URL / VITE_WS_URL / VITE_CKB_USD_RATE
- Routing: next/link + App Router -> react-router-dom (all 7 routes kept, same paths)
- Design: Ko-Rema drafting-sheet theme (paper, ink, one orange accent) with rounded fintech layer.
  Fonts: Familjen Grotesk + IBM Plex Mono (Google Fonts)
- New signature piece: CostFigure (draggable cost-per-person figure) on the home page

## Still placeholder (wire these next)
- useWallet() in src/App.tsx is a fake toggle -> replace with the real CCC wallet context
- Room(): setInterval fake ticks, fake people -> replace with useRoomSocket + api.joinRoom/leaveRoom
- Create(): "Create room" is a plain link -> call api.createRoom, store livesplit:host:<id> token
- History / Receipt: hard-coded rows -> api.listRooms / api.getReceipt
- Proof: SHA-256 check is real (WebCrypto); recent-payments feed is not built
- Home Feed: simulated rows -> api.listRecentProofs

## Not built yet
SharedAiPanel, InstantSplitPanel, WalletBalanceModal (top up/withdraw), HostPayoutCard
form + explorer link, password field handling, expandable ledger rows, My Sessions filter.

## Porting note
The hosted preview uses MemoryRouter (VITE_PREVIEW=1). Normal dev/build uses BrowserRouter.
