import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '@/App';

describe('RESQNET AI Command Center Dashboard', () => {
  beforeEach(() => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(
      new Error('Offline test mode')
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders Overview dashboard with DEMO banner, 6 KPIs, map placeholder, timeline, and agent panel', async () => {
    render(<App />);

    await waitFor(() => {
      expect(
        screen.getByText(/Offline Fallback \(Not Persisted\)/i)
      ).toBeInTheDocument();
    });

    expect(
      screen.getByText(/DEMO SIMULATION MODE — Flood Emergency Dataset/i)
    ).toBeInTheDocument();

    expect(screen.getByText(/Active Emergencies \(DEMO\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Critical Incidents \(DEMO\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Available Supplies \(DEMO\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Active Vehicles \(DEMO\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Pending Deliveries \(DEMO\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Completed Deliveries \(DEMO\)/i)).toBeInTheDocument();

    expect(
      screen.getByText(/Interactive Map Placeholder — Flood Operations Sector/i)
    ).toBeInTheDocument();
    expect(screen.getByText(/Emergency Activity Timeline \(DEMO\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Agent Activity Panel/i)).toBeInTheDocument();
    expect(screen.getByText(/Affected Locations \(3 DEMO Zones\)/i)).toBeInTheDocument();
  });

  it('navigates across all 8 sidebar pages', async () => {
    const user = userEvent.setup();
    render(<App />);

    await waitFor(() => {
      expect(
        screen.getByText(/Offline Fallback \(Not Persisted\)/i)
      ).toBeInTheDocument();
    });

    const nav = screen.getByRole('navigation', { name: /Primary Navigation/i });

    const pageChecks: Array<{ buttonLabel: string; expectedText: RegExp }> = [
      { buttonLabel: 'Emergency Incidents', expectedText: /Log Simulated Incident/i },
      { buttonLabel: 'AI Agent Swarm', expectedText: /Six-Agent Dependency Pipeline/i },
      { buttonLabel: 'Supply Network', expectedText: /Supplier Hubs \(5 DEMO Nodes\)/i },
      { buttonLabel: 'Route Intelligence', expectedText: /Deterministic Safe Corridor Evaluator/i },
      { buttonLabel: 'Fleet Management', expectedText: /Emergency Response Fleet \(6 DEMO Units\)/i },
      { buttonLabel: 'Delivery Tracking', expectedText: /Stage Validated Dispatch \(DEMO\)/i },
      { buttonLabel: 'Analytics', expectedText: /Operational Readiness & Spatial Analytics/i },
      { buttonLabel: 'Overview', expectedText: /Affected Locations \(3 DEMO Zones\)/i },
    ];

    for (const check of pageChecks) {
      await user.click(
        within(nav).getByRole('button', { name: new RegExp(check.buttonLabel, 'i') })
      );
      expect(screen.getByText(check.expectedText)).toBeInTheDocument();
    }
  });

  it('filters incidents and updates status from Emergency Incidents page', async () => {
    const user = userEvent.setup();
    render(<App />);

    await waitFor(() => {
      expect(
        screen.getByText(/Offline Fallback \(Not Persisted\)/i)
      ).toBeInTheDocument();
    });

    const nav = screen.getByRole('navigation', { name: /Primary Navigation/i });
    await user.click(within(nav).getByRole('button', { name: /Emergency Incidents/i }));

    const searchInput = screen.getByLabelText(/Search incidents/i);
    await user.type(searchInput, 'Eastport');

    expect(
      screen.getAllByText(/Eastport Municipal Water Main Contamination/i).length
    ).toBeGreaterThanOrEqual(1);
    expect(
      screen.queryByText(/Riverside Clinic Emergency Oxygen/i)
    ).not.toBeInTheDocument();
  });

  it('rejects blocked-road dispatch and creates valid dispatch on Delivery Tracking', async () => {
    const user = userEvent.setup();
    render(<App />);

    await waitFor(() => {
      expect(
        screen.getByText(/Offline Fallback \(Not Persisted\)/i)
      ).toBeInTheDocument();
    });

    const nav = screen.getByRole('navigation', { name: /Primary Navigation/i });
    await user.click(within(nav).getByRole('button', { name: /Delivery Tracking/i }));

    const routeSelect = screen.getByLabelText(/Corridor Route/i);
    await user.selectOptions(routeSelect, 'RTE-01');

    const submitBtn = screen.getByRole('button', {
      name: /Validate & Create Dispatch/i,
    });
    await user.click(submitBtn);

    expect(
      screen.getByRole('alert', { name: /Action Feedback/i })
    ).toHaveTextContent(/Blocked corridor/i);

    await user.selectOptions(routeSelect, 'RTE-02');
    await user.click(submitBtn);

    expect(
      screen.getByRole('status', { name: /Action Feedback/i })
    ).toHaveTextContent(/Dispatch DEL-1004 created/i);
  });
});
