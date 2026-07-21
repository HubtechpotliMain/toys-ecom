const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001/v1';

/** Send Core Web Vitals to Performance Platform (fire-and-forget) */
export async function reportWebVital(name: string, value: number, path?: string) {
  try {
    await fetch(`${API_URL}/performance/vitals`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, value, path }),
      keepalive: true,
    });
  } catch {
    /* non-blocking */
  }
}
