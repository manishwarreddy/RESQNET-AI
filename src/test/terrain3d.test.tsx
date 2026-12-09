import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '@/App';

describe('3D Emergency Operations Scenes & 2D Fallbacks', () => {
  beforeEach(() => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(
      new Error('Offline test mode')
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('activates clean 2D fallback on Overview when WebGL is unavailable and supports keyboard node inspection', async () => {
    const user = userEvent.setup();
    render(<App />);

    await waitFor(() => {
      expect(
        screen.getByText(/Telangana 3D Emergency Operations Map/i)
      ).toBeInTheDocument();
    });

    expect(screen.getByText(/2D Fallback Active/i)).toBeInTheDocument();
    expect(
      screen.getByText(
        /Interactive Map Placeholder — Flood Operations Sector \(Telangana OSM\)/i
      )
    ).toBeInTheDocument();

    const locBtn = screen.getByRole('button', { name: /LOC-01 \(2\.1m\)/i });
    expect(locBtn).toBeInTheDocument();
    await user.click(locBtn);
    expect(locBtn).toHaveClass('border-[#38D6C3]');
    expect(locBtn).toHaveAttribute('aria-pressed', 'true');
  });

  it('supports collapsible Operational Intel panel, compact sidebar toggle, and renders 2D fallbacks across Swarm, Fleet, Delivery, and Analytics 3D views', async () => {
    const user = userEvent.setup();
    render(<App />);

    await waitFor(() => {
      expect(
        screen.getByText(/Telangana 3D Emergency Operations Map/i)
      ).toBeInTheDocument();
    });

    // Collapsible Operational Intel panel expands/restores map cleanly
    const expandBtn = screen.getByRole('button', {
      name: /Expand Map Full Width/i,
    });
    await user.click(expandBtn);
    expect(
      screen.getByRole('button', { name: /Show Operational Intel Panel/i })
    ).toBeInTheDocument();

    // Compact sidebar collapse and restore
    const collapseBtn = screen.getByRole('button', {
      name: /Collapse to compact navigation/i,
    });
    await user.click(collapseBtn);
    expect(
      screen.getByRole('button', { name: /Expand navigation sidebar/i })
    ).toBeInTheDocument();

    const nav = screen.getByRole('navigation', { name: /Primary Navigation/i });

    // Agent Swarm 3D network -> 2D fallback
    await user.click(within(nav).getByRole('button', { name: /AI Agent Swarm/i }));
    expect(
      screen.getByText(/3D Six-Agent Coordination Environment/i)
    ).toBeInTheDocument();
    expect(screen.getByText(/Six-Agent Dependency Pipeline/i)).toBeInTheDocument();

    // Fleet Management 3D bay -> 2D fallback
    await user.click(within(nav).getByRole('button', { name: /Fleet Management/i }));
    expect(screen.getByText(/3D Emergency Fleet Staging Bay/i)).toBeInTheDocument();
    expect(screen.getByText(/Accessible 2D Fleet Staging View/i)).toBeInTheDocument();

    // Delivery Tracking 3D journey -> 2D fallback
    await user.click(within(nav).getByRole('button', { name: /Delivery Tracking/i }));
    expect(
      screen.getByText(/3D Delivery Journey Visualization \(DEMO SIMULATION\)/i)
    ).toBeInTheDocument();

    // Analytics 3D spatial matrix + dataset switcher + 2D fallback
    await user.click(within(nav).getByRole('button', { name: /Analytics/i }));
    expect(
      screen.getByText(/3D Spatial Resource & Impact Matrix/i)
    ).toBeInTheDocument();
    const fleetDatasetBtn = screen.getByRole('button', {
      name: /Fleet Load vs Capacity/i,
    });
    await user.click(fleetDatasetBtn);
    expect(fleetDatasetBtn).toHaveAttribute('aria-pressed', 'true');
    expect(
      screen.getByText(/Accessible 2D Dataset View — Fleet Payload Utilization/i)
    ).toBeInTheDocument();
  });
});
