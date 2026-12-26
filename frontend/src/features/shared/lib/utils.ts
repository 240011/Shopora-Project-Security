import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: any[]) {
  return twMerge(clsx(inputs));
}

export function cx(...v: (string | false | undefined | null)[]): string {
  return v.filter(Boolean).join(' ');
}