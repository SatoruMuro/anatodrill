import type { Language } from './language';

export function addDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

export function dateKey(date: Date): string {
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, '0');
  const day = `${date.getDate()}`.padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function isTodayOrEarlier(value: string | null, reference = new Date()): boolean {
  if (!value) {
    return false;
  }

  const target = new Date(value);
  if (Number.isNaN(target.getTime())) {
    return false;
  }

  return dateKey(target) <= dateKey(reference);
}

export function formatDateTime(value: string | Date, language: Language = 'ja'): string {
  const date = typeof value === 'string' ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) {
    return language === 'en' ? 'Not recorded' : '未記録';
  }

  if (language === 'en') {
    return new Intl.DateTimeFormat('en', {
      year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
    }).format(date);
  }
  return new Intl.DateTimeFormat('ja-JP', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function formatDuration(seconds: number, language: Language = 'ja'): string {
  const mins = Math.floor(seconds / 60);
  const secs = (seconds % 60).toString().padStart(2, '0');
  return language === 'en' ? `${mins} min ${secs} s` : `${mins}分${secs}秒`;
}
