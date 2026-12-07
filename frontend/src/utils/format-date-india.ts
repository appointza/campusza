/**
 * Indian-friendly date formatting utilities (issue #12)
 * Standard format: 07 Dec 2026
 */

const MONTH_NAMES_SHORT = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'
];

const MONTH_NAMES_FULL = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];

export function formatDateIndian(dateStr: string | Date | undefined): string {
  if (!dateStr) return '—';
  
  try {
    const date = typeof dateStr === 'string' ? new Date(dateStr) : dateStr;
    if (isNaN(date.getTime())) return '—';
    
    const day = date.getDate().toString().padStart(2, '0');
    const month = MONTH_NAMES_SHORT[date.getMonth()];
    const year = date.getFullYear();
    
    return `${day} ${month} ${year}`;
  } catch {
    return '—';
  }
}

export function formatDateIndianLong(dateStr: string | Date | undefined): string {
  if (!dateStr) return '—';
  
  try {
    const date = typeof dateStr === 'string' ? new Date(dateStr) : dateStr;
    if (isNaN(date.getTime())) return '—';
    
    const day = date.getDate();
    const month = MONTH_NAMES_FULL[date.getMonth()];
    const year = date.getFullYear();
    
    return `${day} ${month} ${year}`;
  } catch {
    return '—';
  }
}

export function formatDateRangeIndian(startStr: string | undefined, endStr: string | undefined): string {
  if (!startStr && !endStr) return '—';
  if (!startStr) return formatDateIndian(endStr);
  if (!endStr) return formatDateIndian(startStr);
  
  const start = formatDateIndian(startStr);
  const end = formatDateIndian(endStr);
  
  if (start === end) return start;
  return `${start} – ${end}`;
}
