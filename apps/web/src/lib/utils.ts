import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

/** Gộp className, class Tailwind sau đè class trước */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
