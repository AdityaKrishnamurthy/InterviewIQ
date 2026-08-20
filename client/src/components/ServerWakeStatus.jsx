import { useEffect, useState } from 'react';
import { API_BASE_URL } from '../config/api';

export default function ServerWakeStatus() {
  const [status, setStatus] = useState('ready');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    const slow = setTimeout(() => setStatus('waking'), 800);
    const timeout = setTimeout(() => controller.abort(), 60_000);
    fetch(`${API_BASE_URL}/api/ping`, { cache: 'no-store', signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error('Server unavailable');
        if (active) setStatus('ready');
      })
      .catch(() => {
        if (active) setStatus('unavailable');
      })
      .finally(() => {
        clearTimeout(slow);
        clearTimeout(timeout);
      });
    return () => {
      active = false;
      controller.abort();
      clearTimeout(slow);
      clearTimeout(timeout);
    };
  }, [attempt]);

  if (status === 'ready') return null;
  return (
    <aside className="server-wake-status" aria-live="polite">
      {status === 'waking' ? 'Waking up the server. This can take up to a minute.' : (
        <>
          <span>The server is taking longer to respond.</span>
          <button type="button" className="btn btn-secondary" onClick={() => {
            setStatus('waking');
            setAttempt((previous) => previous + 1);
          }}>Try again</button>
        </>
      )}
    </aside>
  );
}
