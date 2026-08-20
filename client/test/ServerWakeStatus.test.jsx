import { act, render, screen } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import ServerWakeStatus from '../src/components/ServerWakeStatus';

test('shows the waking message for a slow API and clears it when ready', async () => {
  vi.useFakeTimers();
  let resolvePing;
  vi.stubGlobal('fetch', vi.fn(() => new Promise((resolve) => { resolvePing = resolve; })));
  try {
    render(<ServerWakeStatus />);
    expect(screen.queryByText(/waking up/i)).not.toBeInTheDocument();
    act(() => vi.advanceTimersByTime(801));
    expect(screen.getByText(/waking up the server/i)).toBeInTheDocument();
    await act(async () => resolvePing({ ok: true }));
    expect(screen.queryByText(/waking up/i)).not.toBeInTheDocument();
  } finally {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  }
});
