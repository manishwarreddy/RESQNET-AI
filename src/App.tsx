import { useState } from 'react';
import { Layout } from '@/components/Layout';
import { AgentSwarmPage } from '@/pages/AgentSwarmPage';
import { AnalyticsPage } from '@/pages/AnalyticsPage';
import { DeliveryTrackingPage } from '@/pages/DeliveryTrackingPage';
import { FleetManagementPage } from '@/pages/FleetManagementPage';
import { IncidentsPage } from '@/pages/IncidentsPage';
import { OverviewPage } from '@/pages/OverviewPage';
import { RouteIntelligencePage } from '@/pages/RouteIntelligencePage';
import { SupplyNetworkPage } from '@/pages/SupplyNetworkPage';
import { type ActionResult, EmergencyProvider } from '@/state/EmergencyContext';
import type { PageId } from '@/types/emergency';

export function CommandCenterApp() {
  const [activePage, setActivePage] = useState<PageId>('overview');
  const [feedback, setFeedback] = useState<ActionResult | null>(null);

  function handleNavigate(page: PageId) {
    setActivePage(page);
    setFeedback(null);
  }

  return (
    <Layout
      activePage={activePage}
      onNavigate={handleNavigate}
      feedback={feedback}
      onDismissFeedback={() => setFeedback(null)}
    >
      {activePage === 'overview' && <OverviewPage onNavigate={handleNavigate} />}
      {activePage === 'incidents' && (
        <IncidentsPage onFeedback={setFeedback} onNavigate={handleNavigate} />
      )}
      {activePage === 'agents' && <AgentSwarmPage onNavigate={handleNavigate} />}
      {activePage === 'supplies' && <SupplyNetworkPage onNavigate={handleNavigate} />}
      {activePage === 'routes' && <RouteIntelligencePage onFeedback={setFeedback} />}
      {activePage === 'fleet' && <FleetManagementPage onFeedback={setFeedback} />}
      {activePage === 'deliveries' && <DeliveryTrackingPage onFeedback={setFeedback} />}
      {activePage === 'analytics' && <AnalyticsPage />}
    </Layout>
  );
}

export default function App() {
  return (
    <EmergencyProvider>
      <CommandCenterApp />
    </EmergencyProvider>
  );
}
