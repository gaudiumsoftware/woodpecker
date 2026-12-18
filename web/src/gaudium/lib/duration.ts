// A duration in seconds in the short form of the prototype: `45s`, `18m 03s`, `1h 05m`. `null`
// when there is no value (no pipelines yet, or the endpoint failed), so the screen shows "—".
export function formatDuration(seconds: number | null | undefined): string | null {
  if (seconds === null || seconds === undefined) return null;
  const whole = Math.round(seconds);
  const two = (value: number) => value.toString().padStart(2, '0');
  if (whole < 60) return `${whole}s`;
  if (whole < 3600) return `${Math.floor(whole / 60)}m ${two(whole % 60)}s`;
  return `${Math.floor(whole / 3600)}h ${two(Math.floor(whole / 60) % 60)}m`;
}
