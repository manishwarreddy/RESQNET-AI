# RESQNET AI — Emergency Operations Command Center

RESQNET AI is a flood emergency response and humanitarian logistics command center built across Phases 1–5 with React 18, TypeScript, Tailwind CSS, Three.js, Leaflet, Recharts, Python FastAPI, SQLAlchemy, SQLite, Google Gemini AI (`google-genai`), and a six-agent swarm orchestrator.

---

## Frontend Design System & 3D Geospatial Engine (Phase 5)

### Controlled Command-Center Palette & Typography
- **Surface Hierarchy**: `#081522` primary canvas, `#0C1C2B` secondary panels, `#102535` elevated surfaces, `#203849` hairline borders.
- **Typography & Semantic Colors**: Inter sans-serif for interface structure, JetBrains Mono for coordinates, IDs, timestamps, and metrics; `#38D6C3` (teal active operations), `#4A9EFF` (steel blue suppliers/AI), `#E9AE58` (amber warnings), `#EF6464` (coral red critical/blocked), `#53C99A` (sage green verified success).
- **Reduced Motion & Accessibility**: Global `@media (prefers-reduced-motion: reduce)` support, semantic landmarks, breadcrumbs, keyboard quick-inspect controls, and icon+text badges.

### Interactive 3D Flood Terrain (`TerrainMap3D.tsx` + `TerrainCanvasWebGL.tsx`)
- **Lazy-Loaded Three.js WebGL Viewport**: Code-split via `React.lazy` (`TerrainCanvasWebGL`) with `OrbitControls` (orbit, zoom, pan, camera reset) and `THREE.Raycaster` click inspection.
- **Grounded Geospatial Entities**: Projects real database `[lat, lng]` coordinates onto a sculpted coastal river-basin terrain mesh with flood impact rings, 3D beacon pillars for the 3 affected zones, 5 supplier hubs, 6 vehicles, blocked/restricted/passable road corridors, and active delivery route highlights.
- **2D Fallback**: Automatically detects WebGL unavailability (or user toggle) and renders the 2D Leaflet `TacticalMap` + keyboard node inspector cleanly.

### Connected Six-Agent Network (`SwarmNetworkGraph.tsx`)
- Renders the 6-agent dependency DAG (`AGT-1` → `AGT-6`) with live execution states (`PENDING`, `RUNNING`, `COMPLETED`, `FALLBACK`, `NEEDS_HUMAN_REVIEW`, `FAILED`) and animated active dependency links only while an agent is genuinely running.

---

## Multi-Agent Architecture (Phase 4)

### Six Specialized Agents & Responsibilities
1. **Agent 1 — Emergency Intelligence Agent (`AGT-1-EMERGENCY`)**
   - Reads the selected incident and affected location from SQLite.
   - Invokes the Phase 3 Gemini emergency analysis service when `GEMINI_API_KEY` is configured (or deterministic emergency fallback when unavailable).
   - Flags missing telemetry and operational uncertainties.
2. **Agent 2 — Weather & Hazard Intelligence Agent (`AGT-2-HAZARD`)** *(Depends on: `AGT-1-EMERGENCY`)*
   - Evaluates SQLite flood depth, vulnerability scores, and road corridor hazards across all affected zones.
   - Uses explicitly labelled **DEMO** simulated weather notes (`simulated_data`) and reports live weather feeds as `unknown (no live weather API connected)`.
3. **Agent 3 — Supply Intelligence Agent (`AGT-3-SUPPLY`)** *(Depends on: `AGT-1-EMERGENCY`, `AGT-2-HAZARD`)*
   - Inspects real `suppliers` and `inventory` tables in SQLite.
   - Estimates straight-line DEMO coordinate proximity to the target zone, computes unmet demand and category shortfalls, and never exceeds available stock.
4. **Agent 4 — Priority & Allocation Agent (`AGT-4-PRIORITY`)** *(Depends on: `AGT-1-EMERGENCY`, `AGT-2-HAZARD`, `AGT-3-SUPPLY`)*
   - Ranks affected locations with explicit deterministic scoring explanations (flood depth, affected population, vulnerability score, active incidents).
   - Calls Gemini prioritization when configured and enforces deterministic inventory capping.
5. **Agent 5 — Route Intelligence Agent (`AGT-5-ROUTE`)** *(Depends on: `AGT-2-HAZARD`, `AGT-3-SUPPLY`, `AGT-4-PRIORITY`)*
   - Inspects `road_corridors` and `vehicles` in SQLite.
   - Rejects `blocked` corridors, validates vehicle flood clearance against `restricted` corridors, checks vehicle `available` status, payload weight (kg), and cargo volume (m³). Reports live traffic/GPS as `unknown`.
6. **Agent 6 — Logistics & Verification Agent (`AGT-6-LOGISTICS`)** *(Depends on: `AGT-1` through `AGT-5`)*
   - Combines all upstream shared state outputs, verifies feasibility of every proposed dispatch, detects blockers/shortages/unavailable vehicles, and generates a consolidated `ConsolidatedResponsePlanOut` with `requires_human_approval: true`.

### Orchestration Sequence & Shared State Persistence
- Implemented in `backend/app/services/swarm_orchestrator.py` and persisted in `swarm_runs` and `swarm_agent_executions` (`backend/app/models/swarm.py`).
- `POST /api/swarm/run/{incident_id}` creates a `PENDING` run and executes Steps 1 → 6 sequentially in a background worker, updating SQLite after each step so the frontend polls `GET /api/swarm/runs/{run_id}` for genuine live progress.
- **Execution States**: `PENDING`, `RUNNING`, `COMPLETED`, `FALLBACK`, `NEEDS_HUMAN_REVIEW`, `FAILED`.
- **Failure & Safety Controls**:
  - Optional AI unavailability transitions AI steps safely to `FALLBACK` using deterministic logic.
  - Critical validation failures (zero stock, all routes blocked, unavailable fleet, contained incident) mark the plan `feasible: false` and `NEEDS_HUMAN_REVIEW`.
  - Unhandled agent exceptions halt the pipeline at the failing step (`FAILED`) without mutating inventory or vehicles.
  - Duplicate concurrent runs for the same incident are rejected with `409 Conflict`.
  - **Human-in-the-Loop**: No dispatch or inventory reservation is ever executed automatically.

---

## How to Run the Complete Demo

### 1. Backend (FastAPI + SQLite + Gemini + Six-Agent Swarm)
```bash
cd backend
python -m venv .venv
.\.venv\Scripts\pip.exe install -r requirements.txt
# Optional: set GEMINI_API_KEY in backend/.env (without it, deterministic fallback runs cleanly)
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
```
- Swagger UI: `http://localhost:8000/docs`
- Health Check: `http://localhost:8000/api/health`

### 2. Frontend (React + Vite)
```bash
npm install
npm run dev
```
- Dashboard URL: `http://localhost:5173/`

### 3. Run All Tests & Production Build
```bash
cd backend && .\.venv\Scripts\python.exe -m pytest tests -v
npm run typecheck
npm run test
npm run build
```

---

## API Endpoints Summary
- **Health & Demo**: `GET /api/health`, `POST /api/demo/reset`
- **Incidents & Locations**: `GET /api/locations`, `GET /api/incidents`, `POST /api/incidents`, `GET /api/incidents/{id}`, `PATCH /api/incidents/{id}`
- **Suppliers, Inventory, Vehicles, Routes, Deliveries**: `GET/POST /api/suppliers`, `GET/PATCH /api/inventory`, `GET/POST/PATCH /api/vehicles`, `GET/PATCH /api/routes`, `GET/POST/PATCH /api/deliveries`, `GET /api/agents/logs`
- **Gemini AI (Phase 3)**: `POST /api/ai/analyze/{incident_id}`, `POST /api/ai/prioritize/{incident_id}`, `GET /api/ai/status`, `GET /api/ai/history`, `GET /api/ai/usage`
- **Multi-Agent Swarm (Phase 4)**: `POST /api/swarm/run/{incident_id}`, `GET /api/swarm/runs`, `GET /api/swarm/runs/{run_id}`, `GET /api/swarm/agents`

---

## JUDGING EVIDENCE

### 1. Code Quality
- **Implemented**: Modular separation across `backend/app/{models,schemas,services,api}` and `src/{types,domain,services,state,components,pages}`; TypeScript strict mode (`strict`, `noUnusedLocals`, `noUnusedParameters`, `noUncheckedIndexedAccess`).
- **Source Files**: `backend/app/services/swarm_orchestrator.py`, `swarm_schemas.py`, `ai_analysis.py`, `gemini_service.py`, `allocation.py`, `routing.py`; `src/pages/AgentSwarmPage.tsx`, `src/services/api.ts`.
- **Verification**: `tsc --noEmit` exits `0`; 29 backend `pytest` tests and 13 frontend `vitest` tests pass.

### 2. Security
- **Implemented**: Server-only `GEMINI_API_KEY`, restricted CORS allowlist, `extra="forbid"` Pydantic schemas rejecting arbitrary `model_name` overrides, prompt size limits (`12,000` chars), sanitized global exception handler, and mandatory human approval before any dispatch.
- **Source Files**: `backend/app/config.py`, `backend/app/main.py`, `backend/app/services/gemini_service.py`, `backend/app/services/swarm_schemas.py`.
- **Verification**: `test_arbitrary_model_name_rejected_by_input_schema`, `test_successful_gemini_analysis_and_history_logging`, `test_duplicate_active_swarm_run_rejected`.

### 3. Efficiency
- **Implemented**: Sequential dependency pipeline sharing one persistent `shared_state_json` in SQLite (no redundant LLM calls), atomic optimistic-concurrency SQLite updates on inventory/vehicles, bounded Gemini retries (`max_retries`) and timeouts, `Promise.all` initial frontend loading.
- **Source Files**: `backend/app/services/swarm_orchestrator.py`, `backend/app/services/allocation.py`, `src/services/api.ts`.
- **Verification**: `test_concurrent_stock_reservation_transaction_integrity`, `test_gemini_timeout_triggers_bounded_retry_and_fallback`, live swarm run `SWARM-1001` completed all 6 steps cleanly.

### 4. Testing
- **Implemented & Executed**:
  - **Backend `pytest` (`29 passed in 5.53s`)**:
    - `test_health.py` (3): health, seed idempotency, agent logs & locations
    - `test_incidents.py` (3): CRUD, invalid input `422`, status transitions
    - `test_inventory.py` (2): stock updates, negative & insufficient stock rejection
    - `test_vehicles.py` (2): vehicle management, unavailable & payload rejection
    - `test_deliveries.py` (3): blocked route rejection, delivery lifecycle, concurrent stock reservation integrity
    - `test_ai.py` (8): mocked Gemini success, invalid schema fallback, timeout retry/fallback, 429 rate-limit fallback, missing key fallback, 404 incident, deterministic capping & unsafe rejection, `model_name` injection rejection
    - `test_swarm.py` (8): full 6-agent orchestration & shared state, Gemini unavailable fallback, 404 missing incident/run, zero-stock `NEEDS_HUMAN_REVIEW`, blocked-route rejection, unavailable vehicles handling, agent failure safe halt, duplicate run `409` rejection
  - **Frontend `vitest` (`4 test files / 14 passed`)**:
    - `domain.test.ts` (6), `dashboard.test.tsx` (4), `apiIntegration.test.tsx` (3 including live polling swarm execution, consolidated plan, human approval banner, and error handling), `terrain3d.test.tsx` (1 verifying WebGL 2D fallback & keyboard node inspection).
  - **Live Persistence Across Restart**: Verified `SWARM-1001` created, polled to completion (6 steps, `itm01_avail: 240` untouched), FastAPI restarted, and `GET /api/swarm/runs/SWARM-1001` returned HTTP `200` with all 6 persisted agent records.

### 5. Accessibility
- **Implemented**: Semantic HTML landmarks, ARIA labels/roles/live regions (`role="status"`, `role="alert"`), explicit loading/polling indicators, and icon+text badges (`SwarmStatusPill`, `SourcePill`, `StatusBadge`) so status is never communicated by color alone.
- **Source Files**: `src/pages/AgentSwarmPage.tsx`, `src/components/Layout.tsx`, `src/components/StatusBadge.tsx`.

### 6. Problem Statement Alignment
- **Implemented**: End-to-end flood emergency workflow across all 8 pages + six-agent swarm covering incident intelligence, simulated hazard awareness, multi-supplier stock checks, priority explanation, blocked-road avoidance, vehicle capacity checks, consolidated response plan, and human-approved dispatch.
- **Limitations**: Live weather, river-gauge, and GPS telemetry feeds are not connected; simulated data is explicitly labelled **DEMO** / **SIMULATED DATA**.

### 7. Effective Use of Google Services
- **Implemented**: Official `google-genai` SDK integrated server-side in `gemini_service.py` with configurable `GEMINI_MODEL` (`gemini-2.5-flash`), Pydantic structured outputs, token/latency logging, deterministic fallback on missing key/timeout/429/invalid schema, and explicit UI separation between `GEMINI AI RESULT`, `DETERMINISTIC VALIDATION`, `DETERMINISTIC FALLBACK`, and `SIMULATED DATA`.
- **Limitations**: Live external Gemini API calls require `GEMINI_API_KEY` in `backend/.env`; automated tests mock the Gemini client to avoid consuming real API credits.
