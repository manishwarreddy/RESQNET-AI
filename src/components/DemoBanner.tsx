import {
  Database,
  FlaskConical,
  Loader2,
  RefreshCw,
  RotateCcw,
  WifiOff,
} from 'lucide-react';
import type { ConnectionMode } from '@/state/EmergencyContext';

interface DemoBannerProps {
  connectionMode: ConnectionMode;
  isLoading: boolean;
  isSyncing: boolean;
  backendError: string | null;
  onRetry: () => void;
  onReset: () => void;
}

export function DemoBanner({
  connectionMode,
  isLoading,
  isSyncing,
  backendError,
  onRetry,
  onReset,
}: DemoBannerProps) {
  return (
    <div className="space-y-2">
      <div
        role="region"
        aria-label="Simulation Environment Notice"
        className="flex flex-col gap-3 rounded-lg border border-[#203849] bg-[#0C1C2B] px-4 py-2.5 sm:flex-row sm:items-center sm:justify-between"
      >
        <div className="flex items-start gap-3">
          <div className="mt-0.5 rounded border border-[#203849] bg-[#102535] p-1.5 text-[#38D6C3]">
            <FlaskConical className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-xs font-semibold text-[#F0F6FA]">
                DEMO SIMULATION MODE — Flood Emergency Dataset
              </p>
              {isLoading ? (
                <span
                  role="status"
                  className="inline-flex items-center gap-1 rounded border border-[#4A9EFF]/40 bg-[#4A9EFF]/10 px-2 py-0.5 font-mono text-[11px] font-medium text-[#4A9EFF]"
                >
                  <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                  Connecting to FastAPI...
                </span>
              ) : connectionMode === 'backend_live' ? (
                <span className="inline-flex items-center gap-1 rounded border border-[#53C99A]/40 bg-[#53C99A]/10 px-2 py-0.5 font-mono text-[11px] font-medium text-[#53C99A]">
                  <Database className="h-3 w-3" aria-hidden="true" />
                  SQLite Backend Connected
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded border border-[#E9AE58]/40 bg-[#E9AE58]/10 px-2 py-0.5 font-mono text-[11px] font-medium text-[#E9AE58]">
                  <WifiOff className="h-3 w-3" aria-hidden="true" />
                  Offline Fallback (Not Persisted)
                </span>
              )}
              {isSyncing && (
                <span
                  role="status"
                  className="inline-flex items-center gap-1 font-mono text-[11px] text-[#38D6C3]"
                >
                  <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                  Syncing...
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs text-[#9DB1BF]">
              Simulated flood scenario (3 zones, 5 suppliers, 6 vehicles). Live weather and GPS streams are not connected.
            </p>
          </div>
        </div>

        <button
          type="button"
          disabled={isSyncing}
          onClick={onReset}
          className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded border border-[#203849] bg-[#102535] px-3 py-1.5 text-xs font-medium text-[#F0F6FA] transition hover:border-[#38D6C3]/50 hover:text-[#38D6C3] disabled:opacity-50"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          Reset DEMO Scenario
        </button>
      </div>

      {backendError && (
        <div
          role="alert"
          aria-label="Backend Connection Warning"
          className="flex flex-col gap-2 rounded-lg border border-[#E9AE58]/45 bg-[#E9AE58]/10 px-4 py-2 text-xs text-[#F0F6FA] sm:flex-row sm:items-center sm:justify-between"
        >
          <span>{backendError}</span>
          <button
            type="button"
            disabled={isLoading}
            onClick={onRetry}
            className="inline-flex shrink-0 items-center gap-1.5 rounded border border-[#E9AE58]/50 bg-[#0C1C2B] px-3 py-1 text-xs font-semibold text-[#E9AE58] hover:bg-[#102535] disabled:opacity-50"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Retry Backend Connection
          </button>
        </div>
      )}
    </div>
  );
}
