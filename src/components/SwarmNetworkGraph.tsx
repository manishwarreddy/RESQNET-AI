import type { SwarmAgentDefinitionOut, SwarmAgentExecutionOut, SwarmExecutionStatus } from '@/types/emergency';

interface SwarmNetworkGraphProps {
  agents: Array<{
    defn: SwarmAgentDefinitionOut;
    exec: SwarmAgentExecutionOut | null;
  }>;
}

const NODE_POSITIONS: Record<string, { x: number; y: number; short: string }> = {
  'AGT-1-EMERGENCY': { x: 90, y: 80, short: '1. Emergency' },
  'AGT-2-HAZARD': { x: 250, y: 40, short: '2. Weather/Hazard' },
  'AGT-3-SUPPLY': { x: 250, y: 120, short: '3. Supply' },
  'AGT-4-PRIORITY': { x: 430, y: 40, short: '4. Priority' },
  'AGT-5-ROUTE': { x: 430, y: 120, short: '5. Route' },
  'AGT-6-LOGISTICS': { x: 610, y: 80, short: '6. Verification' },
};

const EDGES: Array<[string, string]> = [
  ['AGT-1-EMERGENCY', 'AGT-2-HAZARD'],
  ['AGT-1-EMERGENCY', 'AGT-3-SUPPLY'],
  ['AGT-2-HAZARD', 'AGT-3-SUPPLY'],
  ['AGT-2-HAZARD', 'AGT-4-PRIORITY'],
  ['AGT-3-SUPPLY', 'AGT-4-PRIORITY'],
  ['AGT-3-SUPPLY', 'AGT-5-ROUTE'],
  ['AGT-4-PRIORITY', 'AGT-5-ROUTE'],
  ['AGT-4-PRIORITY', 'AGT-6-LOGISTICS'],
  ['AGT-5-ROUTE', 'AGT-6-LOGISTICS'],
];

function strokeForStatus(status: SwarmExecutionStatus): string {
  switch (status) {
    case 'RUNNING':
      return '#38D6C3';
    case 'COMPLETED':
      return '#53C99A';
    case 'FALLBACK':
    case 'NEEDS_HUMAN_REVIEW':
      return '#E9AE58';
    case 'FAILED':
      return '#EF6464';
    default:
      return '#203849';
  }
}

export function SwarmNetworkGraph({ agents }: SwarmNetworkGraphProps) {
  const statusById = new Map<string, SwarmExecutionStatus>();
  for (const { defn, exec } of agents) {
    statusById.set(defn.agent_id, exec?.status ?? defn.latest_status ?? 'PENDING');
  }

  return (
    <div className="overflow-x-auto rounded-lg border border-[#203849] bg-[#081522] p-3">
      <svg
        viewBox="0 0 700 160"
        className="h-36 min-w-[620px] w-full"
        role="img"
        aria-label="Six-agent dependency network showing real execution states and upstream connections"
      >
        {/* Dependency Edges */}
        {EDGES.map(([fromId, toId]) => {
          const from = NODE_POSITIONS[fromId];
          const to = NODE_POSITIONS[toId];
          if (!from || !to) return null;
          const targetStatus = statusById.get(toId) ?? 'PENDING';
          const sourceStatus = statusById.get(fromId) ?? 'PENDING';
          const isRunning = targetStatus === 'RUNNING';
          const stroke =
            isRunning || targetStatus !== 'PENDING'
              ? strokeForStatus(targetStatus)
              : sourceStatus === 'COMPLETED' || sourceStatus === 'FALLBACK'
                ? '#38D6C3'
                : '#203849';

          return (
            <line
              key={`${fromId}-${toId}`}
              x1={from.x + 58}
              y1={from.y}
              x2={to.x - 58}
              y2={to.y}
              stroke={stroke}
              strokeWidth={isRunning ? 2.5 : 1.75}
              strokeDasharray={isRunning ? '6 4' : undefined}
              className={isRunning ? 'animate-pulse' : undefined}
            />
          );
        })}

        {/* Agent Nodes */}
        {Object.entries(NODE_POSITIONS).map(([agentId, pos]) => {
          const status = statusById.get(agentId) ?? 'PENDING';
          const border = strokeForStatus(status);
          return (
            <g key={agentId} transform={`translate(${pos.x}, ${pos.y})`}>
              <rect
                x={-60}
                y={-22}
                width={120}
                height={44}
                rx={6}
                fill="#102535"
                stroke={border}
                strokeWidth={status === 'RUNNING' ? 2 : 1.5}
              />
              <text
                x={0}
                y={-3}
                textAnchor="middle"
                fill="#F0F6FA"
                fontSize="10.5"
                fontWeight="600"
                fontFamily="Inter, system-ui, sans-serif"
              >
                {pos.short}
              </text>
              <text
                x={0}
                y={13}
                textAnchor="middle"
                fill={status === 'PENDING' ? '#9DB1BF' : border}
                fontSize="9"
                fontWeight="700"
                fontFamily="JetBrains Mono, monospace"
              >
                {status.replace(/_/g, ' ')}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
