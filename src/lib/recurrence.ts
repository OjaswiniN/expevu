import type { RecurrenceFrequency } from '@/lib/account-storage';

export function getNextOccurrenceDate(
  dateKey: string,
  frequency: RecurrenceFrequency,
  anchorDate = dateKey
): string {
  const [year, month, day] = dateKey.split('-').map(Number);
  const [anchorYear, anchorMonth, anchorDay] = anchorDate.split('-').map(Number);
  const current = new Date(year, month - 1, day, 12);
  const anchor = new Date(anchorYear, anchorMonth - 1, anchorDay, 12);

  if (
    current.getFullYear() !== year ||
    current.getMonth() !== month - 1 ||
    current.getDate() !== day ||
    anchor.getFullYear() !== anchorYear ||
    anchor.getMonth() !== anchorMonth - 1 ||
    anchor.getDate() !== anchorDay
  ) {
    throw new Error('The recurring schedule contains an invalid date.');
  }

  if (frequency === 'One time') return dateKey;
  if (frequency === 'Weekly') {
    current.setDate(current.getDate() + 7);
    return toDateKey(current);
  }

  const nextYear = current.getFullYear() + (frequency === 'Yearly' ? 1 : 0);
  const nextMonth = current.getMonth() + (frequency === 'Monthly' ? 1 : 0);
  const targetYear = nextYear + Math.floor(nextMonth / 12);
  const targetMonth = nextMonth % 12;
  const lastDay = new Date(targetYear, targetMonth + 1, 0).getDate();
  return toDateKey(new Date(targetYear, targetMonth, Math.min(anchorDay, lastDay), 12));
}

export function toDateKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function todayDateKey(date = new Date()) {
  return toDateKey(date);
}
