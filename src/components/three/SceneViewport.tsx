import React, { Component, Suspense, useState } from 'react';
import { Box, Compass, Map as MapIcon, RotateCcw } from 'lucide-react';
import { StatusBadge } from '@/components/StatusBadge';
import { detectWebGLSupport } from '@/components/three/sceneUtils';

class WebGLErrorBoundary extends Component<
  { onError: () => void; children: React.ReactNode },
  { hasError: boolean }
> {
  constructor(props: { onError: () => void; children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch() {
    this.props.onError();
  }

  render() {
    if (this.state.hasError) {
      return null;
    }
    return this.props.children;
  }
}

interface SceneViewportProps {
  title: string;
  subtitle?: string;
  badgeLabel?: string;
  heightClass?: string;
  toolbarExtra?: React.ReactNode;
  footerExtra?: React.ReactNode;
  render3D: (opts: {
    cameraResetTick: number;
    onWebGLUnavailable: () => void;
  }) => React.ReactNode;
  fallback2D: React.ReactNode;
}

export function SceneViewport({
  title,
  subtitle,
  badgeLabel = 'DEMO DATA',
  heightClass = 'h-[340px] sm:h-[400px]',
  toolbarExtra,
  footerExtra,
  render3D,
  fallback2D,
}: SceneViewportProps) {
  const [webglSupported, setWebglSupported] = useState<boolean>(detectWebGLSupport);
  const [viewMode, setViewMode] = useState<'3d' | '2d'>(() =>
    detectWebGLSupport() ? '3d' : '2d'
  );
  const [cameraResetTick, setCameraResetTick] = useState(0);

  const handleUnavailable = () => {
    setWebglSupported(false);
    setViewMode('2d');
  };

  return (
    <section
      aria-label={title}
      className="ops-depth-card overflow-hidden rounded-lg border border-[#203849] bg-[#0B1B2A]"
    >
      <div className="flex flex-col gap-2.5 border-b border-[#203849] bg-[#102535] px-4 py-2.5 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <Compass className="h-4 w-4 text-[#38D6C3]" aria-hidden="true" />
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xs font-semibold text-[#F0F6FA] sm:text-sm">
                {title}
              </h2>
              <StatusBadge variant="demo" customLabel={badgeLabel} />
              {!webglSupported && (
                <span className="rounded border border-[#E9AE58]/40 bg-[#E9AE58]/10 px-2 py-0.5 font-mono text-[10px] text-[#E9AE58]">
                  2D Fallback Active
                </span>
              )}
            </div>
            {subtitle && (
              <p className="text-[11px] text-[#9DB1BF]">{subtitle}</p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {toolbarExtra}

          <div
            className="inline-flex rounded border border-[#203849] bg-[#07111D] p-0.5"
            role="group"
            aria-label={`${title} view projection`}
          >
            <button
              type="button"
              disabled={!webglSupported}
              onClick={() => setViewMode('3d')}
              aria-pressed={viewMode === '3d'}
              className={`inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium transition ${
                viewMode === '3d'
                  ? 'bg-[#38D6C3]/20 text-[#38D6C3]'
                  : 'text-[#9DB1BF] hover:text-[#F0F6FA]'
              } disabled:cursor-not-allowed disabled:opacity-40`}
            >
              <Box className="h-3.5 w-3.5" aria-hidden="true" />
              3D Scene
            </button>
            <button
              type="button"
              onClick={() => setViewMode('2d')}
              aria-pressed={viewMode === '2d'}
              className={`inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium transition ${
                viewMode === '2d'
                  ? 'bg-[#38D6C3]/20 text-[#38D6C3]'
                  : 'text-[#9DB1BF] hover:text-[#F0F6FA]'
              }`}
            >
              <MapIcon className="h-3.5 w-3.5" aria-hidden="true" />
              2D View
            </button>
          </div>

          {viewMode === '3d' && webglSupported && (
            <button
              type="button"
              onClick={() => setCameraResetTick((t) => t + 1)}
              aria-label={`Reset camera for ${title}`}
              className="inline-flex items-center gap-1 rounded border border-[#203849] bg-[#0B1B2A] px-2.5 py-1 text-xs font-medium text-[#9DB1BF] transition hover:border-[#38D6C3]/50 hover:text-[#F0F6FA]"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Reset
            </button>
          )}
        </div>
      </div>

      {viewMode === '3d' && webglSupported ? (
        <div className={`relative w-full bg-[#07111D] ${heightClass}`}>
          <WebGLErrorBoundary onError={handleUnavailable}>
            <Suspense
              fallback={
                <div className="flex h-full items-center justify-center font-mono text-xs text-[#9DB1BF]">
                  Loading 3D WebGL environment...
                </div>
              }
            >
              {render3D({
                cameraResetTick,
                onWebGLUnavailable: handleUnavailable,
              })}
            </Suspense>
          </WebGLErrorBoundary>
        </div>
      ) : (
        <div className="p-3">{fallback2D}</div>
      )}

      {footerExtra && (
        <div className="border-t border-[#203849] bg-[#0B1B2A] px-4 py-2.5 text-xs">
          {footerExtra}
        </div>
      )}
    </section>
  );
}
