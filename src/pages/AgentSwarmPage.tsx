import { lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  Bot,
  CheckCircle2,
  Clock,
  Cpu,
  GitBranch,
  History,
  Loader2,
  Play,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Workflow,
} from 'lucide-react';
import { StatusBadge } from '@/components/StatusBadge';
import { SwarmNetworkGraph } from '@/components/SwarmNetworkGraph';
import { SceneViewport } from '@/components/three/SceneViewport';

const LazySwarmCanvasWebGL = lazy(
  () => import('@/components/three/SwarmCanvasWebGL')
);
import {
  computePriorityScore,
  recommendAllocationForIncident,
} from '@/domain/allocation';
import { findSafeRoutes } from '@/domain/routing';
import { formatTime } from '@/lib/utils';
import {
  analyzeIncidentAiApi,
  ApiError,
  fetchAiHistoryApi,
  fetchAiStatusApi,
  fetchAiUsageApi,
  fetchSwarmAgentsApi,
  fetchSwarmRunDetailApi,
  fetchSwarmRunsApi,
  prioritizeIncidentAiApi,
  startSwarmRunApi,
} from '@/services/api';
import { useEmergency } from '@/state/EmergencyContext';
import type {
  AiAnalysisResponse,
  AiHistoryItemOut,
  AiPrioritizationResponse,
  AiStatusOut,
  AiUsageStatsOut,
  PageId,
  SwarmAgentDefinitionOut,
  SwarmAgentSource,
  SwarmExecutionStatus,
  SwarmRunDetailOut,
  SwarmRunOut,
} from '@/types/emergency';

interface AgentSwarmPageProps {
  onNavigate?: (page: PageId) => void;
}

const SWARM_STATUS_STYLE: Record<
  SwarmExecutionStatus,
  { classes: string; Icon: typeof Clock }
> = {
  PENDING: {
    classes: 'border-[#203849] bg-[#081522] text-[#9DB1BF]',
    Icon: Clock,
  },
  RUNNING: {
    classes: 'border-[#38D6C3]/60 bg-[#38D6C3]/15 text-[#38D6C3]',
    Icon: Loader2,
  },
  COMPLETED: {
    classes: 'border-[#53C99A]/50 bg-[#53C99A]/15 text-[#53C99A]',
    Icon: CheckCircle2,
  },
  FALLBACK: {
    classes: 'border-[#E9AE58]/50 bg-[#E9AE58]/15 text-[#E9AE58]',
    Icon: AlertTriangle,
  },
  NEEDS_HUMAN_REVIEW: {
    classes: 'border-[#E9AE58]/60 bg-[#E9AE58]/20 text-[#E9AE58]',
    Icon: ShieldAlert,
  },
  FAILED: {
    classes: 'border-[#EF6464]/50 bg-[#EF6464]/15 text-[#EF6464]',
    Icon: AlertOctagon,
  },
};

function SwarmStatusPill({ status }: { status: SwarmExecutionStatus }) {
  const cfg = SWARM_STATUS_STYLE[status];
  const Icon = cfg.Icon;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded border px-2 py-0.5 font-mono text-[11px] font-semibold ${cfg.classes}`}
    >
      <Icon
        className={`h-3 w-3 shrink-0 ${status === 'RUNNING' ? 'animate-spin' : ''}`}
        aria-hidden="true"
      />
      <span>{status.replace(/_/g, ' ')}</span>
    </span>
  );
}

function SourcePill({ source }: { source: SwarmAgentSource }) {
  const labelMap: Record<SwarmAgentSource, { text: string; classes: string }> = {
    gemini_ai: {
      text: 'GEMINI AI RESULT',
      classes: 'border-[#4A9EFF]/50 bg-[#4A9EFF]/15 text-[#4A9EFF]',
    },
    deterministic_logic: {
      text: 'DETERMINISTIC VALIDATION',
      classes: 'border-[#38D6C3]/50 bg-[#38D6C3]/15 text-[#38D6C3]',
    },
    deterministic_fallback: {
      text: 'DETERMINISTIC FALLBACK',
      classes: 'border-[#E9AE58]/50 bg-[#E9AE58]/15 text-[#E9AE58]',
    },
    simulated_data: {
      text: 'SIMULATED DATA (DEMO)',
      classes: 'border-[#203849] bg-[#081522] text-[#9DB1BF]',
    },
  };
  const item = labelMap[source];
  return (
    <span
      className={`inline-flex items-center rounded border px-2 py-0.5 font-mono text-[10px] font-semibold ${item.classes}`}
    >
      {item.text}
    </span>
  );
}

export function AgentSwarmPage({ onNavigate }: AgentSwarmPageProps) {
  const {
    agents,
    incidents,
    locations,
    supplyItems,
    corridors,
    vehicles,
    connectionMode,
  } = useEmergency();

  const [selectedIncidentId, setSelectedIncidentId] = useState(
    incidents[0]?.id ?? 'INC-201'
  );
  const [operatorNote, setOperatorNote] = useState('');
  const [previewRun, setPreviewRun] = useState(false);

  const [aiStatus, setAiStatus] = useState<AiStatusOut | null>(null);
  const [aiUsage, setAiUsage] = useState<AiUsageStatsOut | null>(null);
  const [aiHistory, setAiHistory] = useState<AiHistoryItemOut[]>([]);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [analysisResult, setAnalysisResult] = useState<AiAnalysisResponse | null>(null);
  const [prioritizationResult, setPrioritizationResult] =
    useState<AiPrioritizationResponse | null>(null);

  const [swarmAgents, setSwarmAgents] = useState<SwarmAgentDefinitionOut[]>([]);
  const [swarmRuns, setSwarmRuns] = useState<SwarmRunOut[]>([]);
  const [activeSwarmDetail, setActiveSwarmDetail] =
    useState<SwarmRunDetailOut | null>(null);
  const [swarmRunning, setSwarmRunning] = useState(false);
  const [swarmError, setSwarmError] = useState<string | null>(null);
  const [selectedAgentId, setSelectedAgentId] = useState<string | null>(null);

  const pollTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const stopPolling = useCallback(() => {
    if (pollTimerRef.current !== null) {
      clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }, []);

  useEffect(() => stopPolling, [stopPolling]);

  const loadAiAndSwarmTelemetry = useCallback(async () => {
    try {
      const [statusData, usageData, historyData, swarmAgentDefs, runsList] =
        await Promise.all([
          fetchAiStatusApi(),
          fetchAiUsageApi(),
          fetchAiHistoryApi(),
          fetchSwarmAgentsApi(),
          fetchSwarmRunsApi(),
        ]);
      setAiStatus(statusData);
      setAiUsage(usageData);
      setAiHistory(historyData);
      setSwarmAgents(swarmAgentDefs);
      setSwarmRuns(runsList);
      setAiError(null);
    } catch (err) {
      if (connectionMode === 'backend_live') {
        setAiError(
          err instanceof ApiError
            ? err.message
            : 'Unable to load AI & Swarm telemetry from backend.'
        );
      }
    }
  }, [connectionMode]);

  useEffect(() => {
    void loadAiAndSwarmTelemetry();
  }, [loadAiAndSwarmTelemetry]);

  const selectedIncident = useMemo(
    () => incidents.find((i) => i.id === selectedIncidentId) ?? incidents[0],
    [incidents, selectedIncidentId]
  );

  const deterministicPreview = useMemo(() => {
    if (!selectedIncident) return null;
    const loc = locations.find((l) => l.id === selectedIncident.locationId);
    const priority = computePriorityScore(selectedIncident, loc);
    const recommendation = recommendAllocationForIncident(
      selectedIncident,
      supplyItems
    );

    const bestVehicle = vehicles.find((v) => v.status === 'available');
    const safeRoutes =
      recommendation && bestVehicle
        ? findSafeRoutes(
            corridors,
            recommendation.supplierId,
            selectedIncident.locationId,
            bestVehicle.floodClearanceMeters
          ).filter((r) => r.isSafe)
        : [];

    return {
      priority,
      recommendation,
      bestVehicle,
      safeRoute: safeRoutes[0]?.corridor ?? null,
    };
  }, [selectedIncident, locations, supplyItems, vehicles, corridors]);

  const pollRunDetail = useCallback(
    (runId: string) => {
      stopPolling();

      const checkOnce = async () => {
        try {
          const detail = await fetchSwarmRunDetailApi(runId);
          setActiveSwarmDetail(detail);
          if (detail.status !== 'PENDING' && detail.status !== 'RUNNING') {
            stopPolling();
            setSwarmRunning(false);
            await loadAiAndSwarmTelemetry();
          }
        } catch (err) {
          stopPolling();
          setSwarmRunning(false);
          setSwarmError(
            err instanceof ApiError
              ? err.message
              : 'Failed while polling swarm execution status.'
          );
        }
      };

      void checkOnce();
      pollTimerRef.current = setInterval(() => {
        void checkOnce();
      }, 350);
    },
    [stopPolling, loadAiAndSwarmTelemetry]
  );

  async function handleRunSwarm() {
    if (!selectedIncident) return;
    setSwarmError(null);
    setSwarmRunning(true);
    try {
      const created = await startSwarmRunApi(
        selectedIncident.id,
        operatorNote.trim() || undefined
      );
      pollRunDetail(created.id);
    } catch (err) {
      setSwarmRunning(false);
      setSwarmError(
        err instanceof ApiError
          ? err.message
          : 'Backend Swarm API unreachable. Ensure FastAPI server is running.'
      );
    }
  }

  async function handleInspectRun(runId: string) {
    setSwarmError(null);
    try {
      const detail = await fetchSwarmRunDetailApi(runId);
      setActiveSwarmDetail(detail);
    } catch (err) {
      setSwarmError(
        err instanceof ApiError ? err.message : 'Unable to load swarm run details.'
      );
    }
  }

  async function handleAnalyzeEmergency() {
    if (!selectedIncident) return;
    setAiLoading(true);
    setAiError(null);
    try {
      const result = await analyzeIncidentAiApi(
        selectedIncident.id,
        operatorNote.trim() || undefined
      );
      setAnalysisResult(result);
      await loadAiAndSwarmTelemetry();
    } catch (err) {
      setAiError(
        err instanceof ApiError
          ? err.message
          : 'Backend AI analysis endpoint unreachable. Use the local deterministic inspector below.'
      );
    } finally {
      setAiLoading(false);
    }
  }

  async function handlePrioritizeResources() {
    if (!selectedIncident) return;
    setAiLoading(true);
    setAiError(null);
    try {
      const result = await prioritizeIncidentAiApi(
        selectedIncident.id,
        operatorNote.trim() || undefined
      );
      setPrioritizationResult(result);
      await loadAiAndSwarmTelemetry();
    } catch (err) {
      setAiError(
        err instanceof ApiError
          ? err.message
          : 'Backend AI prioritization endpoint unreachable. Use the local deterministic inspector below.'
      );
    } finally {
      setAiLoading(false);
    }
  }

  const displayedSixAgents = useMemo(() => {
    const execByAgent = new Map(
      (activeSwarmDetail?.agents ?? []).map((a) => [a.agent_id, a])
    );
    if (swarmAgents.length > 0) {
      return swarmAgents.map((defn) => ({
        defn,
        exec: execByAgent.get(defn.agent_id) ?? null,
      }));
    }
    const fallbackIds = [
      'AGT-1-EMERGENCY',
      'AGT-2-HAZARD',
      'AGT-3-SUPPLY',
      'AGT-4-PRIORITY',
      'AGT-5-ROUTE',
      'AGT-6-LOGISTICS',
    ];
    return fallbackIds.map((id, idx) => {
      const base = agents[idx];
      return {
        defn: {
          step_order: idx + 1,
          agent_id: id,
          agent_name: base?.name ?? `Agent ${idx + 1}`,
          role: base?.role ?? 'Swarm Coordination Module',
          depends_on: idx === 0 ? [] : [fallbackIds[idx - 1]!],
          responsibilities: base?.responsibilities ?? [],
          uses_gemini: idx === 0 || idx === 3,
          latest_status: null,
          latest_run_id: null,
        },
        exec: null,
      };
    });
  }, [swarmAgents, activeSwarmDetail, agents]);

  return (
    <div className="space-y-5">
      {/* Gemini Connection & Telemetry Strip */}
      <section
        aria-label="Google Gemini Connection Status"
        className="rounded-lg border border-[#203849] bg-[#0C1C2B] p-4"
      >
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-3">
            <div className="rounded border border-[#203849] bg-[#102535] p-2 text-[#38D6C3]">
              <Sparkles className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-semibold text-[#F0F6FA]">
                  Six-Agent Emergency Swarm & Gemini Console
                </h2>
                <StatusBadge variant="demo" customLabel="SIMULATED DATA" />
                {aiStatus ? (
                  aiStatus.configured ? (
                    <span className="inline-flex items-center gap-1 rounded border border-[#53C99A]/45 bg-[#53C99A]/15 px-2 py-0.5 font-mono text-[11px] font-semibold text-[#53C99A]">
                      <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                      GEMINI CONNECTED ({aiStatus.model})
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded border border-[#E9AE58]/45 bg-[#E9AE58]/15 px-2 py-0.5 font-mono text-[11px] font-semibold text-[#E9AE58]">
                      <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                      FALLBACK MODE (GEMINI_API_KEY NOT SET)
                    </span>
                  )
                ) : (
                  <span className="rounded border border-[#203849] bg-[#102535] px-2 py-0.5 font-mono text-[11px] text-[#9DB1BF]">
                    {connectionMode === 'offline_fallback'
                      ? 'Backend Offline'
                      : 'Checking Status...'}
                  </span>
                )}
              </div>
              <p className="mt-1 text-xs text-[#9DB1BF]">
                Six coordinated backend agents share persistent SQLite state. Deterministic safety validation cannot be bypassed by AI, and human approval is required before dispatch.
              </p>
            </div>
          </div>

          {aiUsage && (
            <div className="grid grid-cols-3 gap-2 text-center font-mono text-xs">
              <div className="rounded border border-[#203849] bg-[#102535] px-3 py-1.5">
                <p className="text-[10px] text-[#9DB1BF]">AI CALLS</p>
                <p className="font-bold text-[#F0F6FA]">{aiUsage.total_requests}</p>
              </div>
              <div className="rounded border border-[#203849] bg-[#102535] px-3 py-1.5">
                <p className="text-[10px] text-[#9DB1BF]">FALLBACKS</p>
                <p className="font-bold text-[#E9AE58]">{aiUsage.fallback_count}</p>
              </div>
              <div className="rounded border border-[#203849] bg-[#102535] px-3 py-1.5">
                <p className="text-[10px] text-[#9DB1BF]">AVG LATENCY</p>
                <p className="font-bold text-[#38D6C3]">{aiUsage.average_latency_ms} ms</p>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Orchestration & AI Controls */}
      <section
        aria-label="Swarm Orchestration Controls"
        className="rounded-lg border border-[#203849] bg-[#0C1C2B] p-4"
      >
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <div>
            <label
              htmlFor="ai-incident-select"
              className="block text-xs font-medium text-[#9DB1BF]"
            >
              Target Incident (SIMULATED DATA)
            </label>
            <select
              id="ai-incident-select"
              value={selectedIncident?.id ?? ''}
              onChange={(e) => {
                setSelectedIncidentId(e.target.value);
                setPreviewRun(false);
              }}
              className="mt-1 w-full rounded border border-[#203849] bg-[#102535] px-3 py-2 text-xs text-[#F0F6FA]"
            >
              {incidents.map((inc) => (
                <option key={inc.id} value={inc.id}>
                  {inc.id} — {inc.title}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2">
            <label
              htmlFor="ai-operator-note"
              className="block text-xs font-medium text-[#9DB1BF]"
            >
              Optional Operator Guidance Note (max 500 chars)
            </label>
            <input
              id="ai-operator-note"
              type="text"
              maxLength={500}
              value={operatorNote}
              onChange={(e) => setOperatorNote(e.target.value)}
              placeholder="e.g., Clinic generator fuel drops below 4 hours; prioritize northern detour."
              className="mt-1 w-full rounded border border-[#203849] bg-[#102535] px-3 py-2 text-xs text-[#F0F6FA] placeholder:text-[#6F8796]"
            />
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={swarmRunning || !selectedIncident}
            onClick={() => void handleRunSwarm()}
            className="inline-flex items-center gap-2 rounded bg-[#38D6C3] px-4 py-2 text-xs font-bold text-[#081522] transition hover:bg-[#52E0CF] disabled:opacity-50"
          >
            {swarmRunning ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Workflow className="h-4 w-4" aria-hidden="true" />
            )}
            Run Emergency Response Swarm
          </button>

          <button
            type="button"
            disabled={aiLoading || !selectedIncident}
            onClick={() => void handleAnalyzeEmergency()}
            className="inline-flex items-center gap-1.5 rounded border border-[#4A9EFF]/50 bg-[#102535] px-3 py-2 text-xs font-medium text-[#4A9EFF] transition hover:bg-[#4A9EFF]/10 disabled:opacity-50"
          >
            {aiLoading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            Analyze Emergency
          </button>

          <button
            type="button"
            disabled={aiLoading || !selectedIncident}
            onClick={() => void handlePrioritizeResources()}
            className="inline-flex items-center gap-1.5 rounded border border-[#38D6C3]/40 bg-[#102535] px-3 py-2 text-xs font-medium text-[#38D6C3] transition hover:bg-[#38D6C3]/10 disabled:opacity-50"
          >
            {aiLoading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            Prioritize & Validate Resources
          </button>

          {(swarmRunning || aiLoading) && (
            <span role="status" className="font-mono text-xs text-[#38D6C3]">
              {swarmRunning
                ? `Polling live swarm execution (step ${activeSwarmDetail?.current_step ?? 0}/6)...`
                : 'Executing backend Gemini analysis...'}
            </span>
          )}
        </div>

        {(swarmError || aiError) && (
          <div
            role="alert"
            aria-label="Swarm or Gemini API Error"
            className="mt-3 rounded border border-[#EF6464]/45 bg-[#EF6464]/10 px-3.5 py-2.5 text-xs text-[#F0F6FA]"
          >
            {swarmError ?? aiError}
          </div>
        )}
      </section>

      {/* Six-Agent Connected Network & Step Details */}
      <section
        aria-label="Six Specialized Agents Pipeline"
        className="space-y-4 rounded-lg border border-[#203849] bg-[#0C1C2B] p-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#203849] pb-2.5">
          <div className="flex items-center gap-2">
            <GitBranch className="h-4 w-4 text-[#38D6C3]" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-[#F0F6FA]">
              Six-Agent Dependency Pipeline
            </h2>
            {activeSwarmDetail && (
              <span className="font-mono text-xs text-[#38D6C3]">
                {activeSwarmDetail.id} ({activeSwarmDetail.current_step}/6)
              </span>
            )}
          </div>

          {activeSwarmDetail && (
            <div className="flex items-center gap-2">
              <SwarmStatusPill status={activeSwarmDetail.status} />
              <span className="font-mono text-xs text-[#9DB1BF]">
                {activeSwarmDetail.duration_ms} ms
              </span>
            </div>
          )}
        </div>

        <SceneViewport
          title="3D Six-Agent Coordination Environment"
          subtitle="Click any 3D agent node around the central incident hologram to inspect its step output."
          badgeLabel="REAL BACKEND STATE"
          heightClass="h-[310px] sm:h-[360px]"
          render3D={({ cameraResetTick, onWebGLUnavailable }) => (
            <LazySwarmCanvasWebGL
              agents={displayedSixAgents}
              incidentSeverity={selectedIncident?.severity ?? 'critical'}
              cameraResetTick={cameraResetTick}
              selectedAgentId={selectedAgentId}
              onSelectAgent={(id) =>
                setSelectedAgentId((prev) => (prev === id ? null : id))
              }
              onWebGLUnavailable={onWebGLUnavailable}
            />
          )}
          fallback2D={<SwarmNetworkGraph agents={displayedSixAgents} />}
        />

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {displayedSixAgents.map(({ defn, exec }) => {
            const status = exec?.status ?? defn.latest_status ?? 'PENDING';
            const isSelected = selectedAgentId === defn.agent_id;
            return (
              <article
                key={defn.agent_id}
                onClick={() =>
                  setSelectedAgentId((prev) =>
                    prev === defn.agent_id ? null : defn.agent_id
                  )
                }
                className={`ops-depth-card cursor-pointer flex flex-col justify-between rounded-lg border p-3.5 transition ${
                  isSelected
                    ? 'border-[#38D6C3] bg-[#102535]'
                    : 'border-[#203849] bg-[#102535]/85 hover:border-[#38D6C3]/45'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded border border-[#38D6C3]/40 bg-[#081522] font-mono text-xs font-bold text-[#38D6C3]">
                        {defn.step_order}
                      </span>
                      <div>
                        <h3 className="text-xs font-semibold text-[#F0F6FA]">
                          {defn.agent_name}
                        </h3>
                        <p className="text-[11px] text-[#9DB1BF]">{defn.role}</p>
                      </div>
                    </div>
                  </div>

                  <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                    <SwarmStatusPill status={status} />
                    {exec && <SourcePill source={exec.source} />}
                    {exec && exec.duration_ms > 0 && (
                      <span className="font-mono text-[11px] text-[#9DB1BF]">
                        {exec.duration_ms} ms
                      </span>
                    )}
                  </div>

                  {defn.depends_on.length > 0 && (
                    <p className="mt-2 font-mono text-[10px] text-[#9DB1BF]">
                      Depends on: {defn.depends_on.join(', ')}
                    </p>
                  )}

                  {exec ? (
                    <div className="mt-2.5 rounded border border-[#203849] bg-[#081522] p-2.5 text-xs text-[#F0F6FA]">
                      <p>{exec.summary}</p>
                      {exec.error_message && (
                        <p className="mt-1 text-[#EF6464]">Error: {exec.error_message}</p>
                      )}
                    </div>
                  ) : (
                    <ul className="mt-2.5 space-y-1 text-[11px] text-[#9DB1BF]">
                      {defn.responsibilities.map((r) => (
                        <li key={r} className="flex items-start gap-2">
                          <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-[#38D6C3]" />
                          <span>{r}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <p className="mt-2.5 border-t border-[#203849] pt-2 font-mono text-[10px] text-[#9DB1BF]">
                  {defn.agent_id} • {defn.uses_gemini ? 'Gemini + Fallback' : 'Deterministic / DB'}
                </p>
              </article>
            );
          })}
        </div>
      </section>

      {/* Consolidated Emergency Response Plan */}
      {activeSwarmDetail?.final_plan && (
        <section
          aria-label="Consolidated Emergency Response Plan"
          className="rounded-lg border border-[#38D6C3]/40 bg-[#0C1C2B] p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#203849] pb-3">
            <div className="flex flex-wrap items-center gap-2">
              <Bot className="h-4 w-4 text-[#38D6C3]" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-[#F0F6FA]">
                Consolidated Emergency Response Plan — {activeSwarmDetail.final_plan.incident_id}
              </h2>
              <SwarmStatusPill status={activeSwarmDetail.final_plan.overall_status} />
              <StatusBadge variant="demo" customLabel="SIMULATED DATA" />
              {activeSwarmDetail.final_plan.used_gemini_ai ? (
                <SourcePill source="gemini_ai" />
              ) : (
                <SourcePill source="deterministic_fallback" />
              )}
            </div>

            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate('deliveries')}
                className="rounded border border-[#38D6C3]/50 bg-[#102535] px-3 py-1.5 text-xs font-semibold text-[#38D6C3] hover:bg-[#38D6C3]/15"
              >
                Review & Approve on Delivery Tracking
              </button>
            )}
          </div>

          <div
            role="status"
            className="mt-3 flex items-start gap-2.5 rounded border border-[#E9AE58]/45 bg-[#E9AE58]/10 px-3.5 py-2.5 text-xs text-[#F0F6FA]"
          >
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#E9AE58]" aria-hidden="true" />
            <div>
              <strong>Human Approval Required:</strong> No vehicles or supplies have been automatically dispatched or reserved. Verify feasibility below and approve dispatch manually on Delivery Tracking.
            </div>
          </div>

          {activeSwarmDetail.final_plan.conflicts_and_blockers.length > 0 && (
            <div className="mt-3 rounded border border-[#EF6464]/45 bg-[#EF6464]/10 p-3 text-xs text-[#F0F6FA]">
              <p className="font-semibold text-[#EF6464]">
                Conflicts & Intervention Blockers
              </p>
              <ul className="mt-1 list-disc space-y-1 pl-4">
                {activeSwarmDetail.final_plan.conflicts_and_blockers.map((b) => (
                  <li key={b}>{b}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="mt-4">
            <h3 className="text-xs font-semibold text-[#38D6C3]">
              Affected Location Priority Ranking
            </h3>
            <div className="mt-2 grid grid-cols-1 gap-3 md:grid-cols-3">
              {activeSwarmDetail.final_plan.location_priority_ranking.map((loc, idx) => (
                <div
                  key={loc.location_id}
                  className="rounded border border-[#203849] bg-[#102535] p-3 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[#F0F6FA]">
                      #{idx + 1} {loc.location_name}
                    </span>
                    <span className="font-mono font-bold text-[#38D6C3]">
                      {loc.priority_score}/100
                    </span>
                  </div>
                  <p className="mt-1 text-[#9DB1BF]">{loc.reason}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-4 overflow-x-auto">
            <h3 className="mb-2 text-xs font-semibold text-[#38D6C3]">
              Verified Dispatch Proposals (DETERMINISTIC VALIDATION)
            </h3>
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#203849] text-[#9DB1BF]">
                  <th className="py-2 pr-3">Supply</th>
                  <th className="py-2 pr-3 text-right">Req / Validated</th>
                  <th className="py-2 pr-3">Vehicle & Safe Route</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2">Traceable Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#203849]">
                {activeSwarmDetail.final_plan.proposed_dispatches.map((d) => (
                  <tr key={`${d.supply_item_id}-${d.supplier_id}`}>
                    <td className="py-2.5 pr-3 font-medium text-[#F0F6FA]">
                      <span className="mr-1 font-mono text-[#38D6C3]">
                        {d.supply_item_id}
                      </span>
                      {d.supply_name}
                      <p className="font-mono text-[11px] text-[#9DB1BF]">
                        {d.supplier_id} • Avail: {d.available_stock}
                      </p>
                    </td>
                    <td className="py-2.5 pr-3 text-right font-mono">
                      <span className="text-[#9DB1BF]">{d.requested_quantity}</span> /{' '}
                      <span className="font-bold text-[#53C99A]">
                        {d.validated_quantity}
                      </span>
                    </td>
                    <td className="py-2.5 pr-3">
                      {d.vehicle_call_sign ? (
                        <div>
                          <p className="text-[#F0F6FA]">{d.vehicle_call_sign}</p>
                          <p className="font-mono text-[11px] text-[#38D6C3]">
                            {d.route_id} — {d.route_name}
                          </p>
                        </div>
                      ) : (
                        <span className="text-[#EF6464]">Blocked / Unavailable</span>
                      )}
                    </td>
                    <td className="py-2.5 pr-3">
                      <StatusBadge
                        variant={d.feasible ? 'available' : 'blocked'}
                        customLabel={d.status.replace(/_/g, ' ')}
                      />
                    </td>
                    <td className="py-2.5 text-[#9DB1BF]">{d.traceable_reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Swarm Execution History & AI Audit Log */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <section
          aria-label="Previous Swarm Executions"
          className="rounded-lg border border-[#203849] bg-[#0C1C2B] p-4"
        >
          <div className="mb-3 flex items-center justify-between border-b border-[#203849] pb-2">
            <div className="flex items-center gap-2">
              <History className="h-4 w-4 text-[#38D6C3]" aria-hidden="true" />
              <h2 className="text-xs font-semibold text-[#F0F6FA]">
                Swarm Execution History (SQLite Persisted)
              </h2>
            </div>
            <span className="font-mono text-xs text-[#9DB1BF]">{swarmRuns.length} run(s)</span>
          </div>

          {swarmRuns.length === 0 ? (
            <p className="text-xs text-[#9DB1BF]">
              No swarm executions recorded yet. Click &quot;Run Emergency Response Swarm&quot; above.
            </p>
          ) : (
            <div className="space-y-2">
              {swarmRuns.slice(0, 6).map((run) => (
                <div
                  key={run.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded border border-[#203849] bg-[#102535] p-2.5"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-[#38D6C3]">
                      {run.id}
                    </span>
                    <span className="font-mono text-xs text-[#F0F6FA]">{run.incident_id}</span>
                    <SwarmStatusPill status={run.status} />
                    <span className="font-mono text-[11px] text-[#9DB1BF]">
                      {run.duration_ms} ms • {formatTime(run.started_at)}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleInspectRun(run.id)}
                    className="rounded border border-[#38D6C3]/40 bg-[#0C1C2B] px-2.5 py-1 text-xs font-medium text-[#38D6C3] hover:bg-[#38D6C3]/10"
                  >
                    Inspect Plan & Steps
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        <section
          aria-label="AI Execution History"
          className="rounded-lg border border-[#203849] bg-[#0C1C2B] p-4"
        >
          <div className="mb-3 flex items-center justify-between border-b border-[#203849] pb-2">
            <div className="flex items-center gap-2">
              <History className="h-4 w-4 text-[#4A9EFF]" aria-hidden="true" />
              <h2 className="text-xs font-semibold text-[#F0F6FA]">
                AI Call Audit Log (SQLite Persisted)
              </h2>
            </div>
            <span className="font-mono text-xs text-[#9DB1BF]">{aiHistory.length} record(s)</span>
          </div>

          {aiHistory.length === 0 ? (
            <p className="text-xs text-[#9DB1BF]">No AI execution records logged yet.</p>
          ) : (
            <div className="space-y-2">
              {aiHistory.slice(0, 6).map((entry) => (
                <div
                  key={entry.id}
                  className="flex flex-col justify-between gap-1 rounded border border-[#203849] bg-[#102535] p-2.5 sm:flex-row sm:items-center"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-[#4A9EFF]">
                        {entry.incident_id}
                      </span>
                      <span className="rounded border border-[#203849] bg-[#081522] px-1.5 py-0.5 font-mono text-[10px] uppercase text-[#9DB1BF]">
                        {entry.operation_type}
                      </span>
                      <StatusBadge
                        variant={entry.source === 'gemini_ai' ? 'available' : 'restricted'}
                        customLabel={entry.source === 'gemini_ai' ? 'GEMINI AI' : 'FALLBACK'}
                      />
                    </div>
                    <p className="mt-1 text-xs text-[#F0F6FA]">{entry.decision_summary}</p>
                  </div>
                  <div className="shrink-0 text-right font-mono text-[11px] text-[#9DB1BF]">
                    <p>{entry.model_name}</p>
                    <p>
                      {entry.latency_ms}ms • {entry.total_tokens} tok
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Single-Agent AI Analysis / Prioritization Results (Phase 3 Preserved) */}
      {analysisResult && (
        <section
          aria-label="AI Emergency Analysis Results"
          className="rounded-lg border border-[#4A9EFF]/40 bg-[#0C1C2B] p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#203849] pb-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-semibold text-[#F0F6FA]">
                Emergency Analysis — {analysisResult.incident_id}
              </h2>
              <SourcePill source={analysisResult.source} />
            </div>
            <span className="font-mono text-xs text-[#9DB1BF]">
              {analysisResult.model_name} • {analysisResult.latency_ms} ms
            </span>
          </div>
          <p className="mt-3 text-sm text-[#F0F6FA]">
            {analysisResult.analysis.emergency_summary}
          </p>
          <p className="mt-1 text-xs text-[#9DB1BF]">
            {analysisResult.analysis.risk_assessment}
          </p>
        </section>
      )}

      {prioritizationResult && (
        <section
          aria-label="Resource Recommendation and Deterministic Validation"
          className="rounded-lg border border-[#38D6C3]/40 bg-[#0C1C2B] p-4"
        >
          <div className="flex flex-wrap items-center gap-2 border-b border-[#203849] pb-2.5">
            <h2 className="text-sm font-semibold text-[#F0F6FA]">
              Resource Prioritization — {prioritizationResult.incident_id}
            </h2>
            <SourcePill source={prioritizationResult.source} />
            <SourcePill source="deterministic_logic" />
          </div>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#203849] text-[#9DB1BF]">
                  <th className="py-2 pr-3">Supply Item</th>
                  <th className="py-2 pr-3 text-right">AI / Validated</th>
                  <th className="py-2 pr-3">Vehicle & Route</th>
                  <th className="py-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#203849]">
                {prioritizationResult.validated_recommendations.map((rec) => (
                  <tr key={`${rec.supply_item_id}-${rec.supplier_id}`}>
                    <td className="py-2 pr-3 text-[#F0F6FA]">{rec.supply_name}</td>
                    <td className="py-2 pr-3 text-right font-mono">
                      {rec.ai_suggested_quantity} / {rec.validated_quantity}
                    </td>
                    <td className="py-2 pr-3 text-[#9DB1BF]">
                      {rec.recommended_vehicle_call_sign ?? 'None'} ({rec.recommended_route_id ?? '—'})
                    </td>
                    <td className="py-2">
                      <StatusBadge
                        variant={
                          rec.validation_status === 'approved_for_human_review'
                            ? 'available'
                            : rec.validation_status === 'adjusted_to_constraints'
                              ? 'restricted'
                              : 'blocked'
                        }
                        customLabel={rec.validation_status.replace(/_/g, ' ').toUpperCase()}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Local Deterministic Fallback Inspector */}
      <section
        aria-label="Deterministic Priority and Allocation Evaluator"
        className="rounded-lg border border-[#203849] bg-[#0C1C2B] p-4"
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2.5">
            <Cpu className="h-4 w-4 text-[#38D6C3]" aria-hidden="true" />
            <div>
              <h2 className="text-xs font-semibold text-[#F0F6FA]">
                Deterministic Fallback Inspector (Offline Local Logic)
              </h2>
              <p className="text-[11px] text-[#9DB1BF]">
                Verify priority scoring and supply matching mathematically without API calls.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setPreviewRun(true)}
            className="inline-flex items-center gap-1.5 rounded border border-[#38D6C3]/40 bg-[#102535] px-3 py-1.5 text-xs font-semibold text-[#38D6C3] hover:bg-[#38D6C3]/10"
          >
            <Play className="h-3.5 w-3.5" aria-hidden="true" />
            Run Deterministic Check
          </button>
        </div>

        {previewRun && deterministicPreview && selectedIncident && (
          <div className="mt-3 grid grid-cols-1 gap-3 border-t border-[#203849] pt-3 md:grid-cols-3">
            <div className="rounded border border-[#203849] bg-[#102535] p-3">
              <p className="text-xs font-semibold text-[#38D6C3]">1. Priority Score</p>
              <p className="mt-1 font-mono text-xl font-bold text-[#F0F6FA]">
                {deterministicPreview.priority.totalScore} / 100
              </p>
              <p className="mt-1 font-mono text-[11px] text-[#9DB1BF]">
                Sev +{deterministicPreview.priority.severityPoints} • Pop +
                {deterministicPreview.priority.populationPoints} • Vuln +
                {deterministicPreview.priority.vulnerabilityPoints}
              </p>
            </div>

            <div className="rounded border border-[#203849] bg-[#102535] p-3">
              <p className="text-xs font-semibold text-[#4A9EFF]">2. Supply Match</p>
              <p className="mt-1 text-xs text-[#F0F6FA]">
                {deterministicPreview.recommendation
                  ? `${deterministicPreview.recommendation.recommendedUnits} units — ${deterministicPreview.recommendation.supplyName}`
                  : 'Demand fulfilled or no stock.'}
              </p>
            </div>

            <div className="rounded border border-[#203849] bg-[#102535] p-3">
              <p className="text-xs font-semibold text-[#53C99A]">3. Safe Corridor</p>
              <p className="mt-1 text-xs text-[#F0F6FA]">
                {deterministicPreview.safeRoute
                  ? `${deterministicPreview.safeRoute.name} (${deterministicPreview.safeRoute.estimatedMinutes} min)`
                  : 'No direct safe route for selected pair.'}
              </p>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
