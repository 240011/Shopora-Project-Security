export function date(s?: string): string {
  if (!s) return '\u2014';
  return new Date(s).toLocaleDateString('en-NP', { month: 'short', day: 'numeric', year: 'numeric' });
}