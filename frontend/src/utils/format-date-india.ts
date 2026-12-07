/**
 * Format dates for Indian users in a consistent, readable format.
 * Example: '07 Dec 2026'
 */

const INDIA_DATE_FORMAT: Intl.DateTimeFormatOptions = {
  day: "2-digit",
  month: "short",
  year: "numeric",
};

/**
 * Format a date string (YYYY-MM-DD or ISO) for display to Indian users.
 * @param date - Date string in YYYY-MM-DD or ISO format, or Date object
 * @returns Formatted date string like '07 Dec 2026'
 */
export function formatDateIndia(date: string | Date | null | undefined): string {
  if (!date) return "";
  
  try {
    const dateObj = typeof date === "string" ? parseDateSafe(date) : date;
    if (!dateObj || isNaN(dateObj.getTime())) return String(date);
    
    return dateObj.toLocaleDateString("en-GB", INDIA_DATE_FORMAT);
  } catch {
    return String(date);
  }
}

/**
 * Parse a date string safely, handling YYYY-MM-DD format without timezone shifts
 */
function parseDateSafe(dateStr: string): Date | null {
  if (!dateStr) return null;
  
  // Extract YYYY-MM-DD from ISO strings or date-only strings
  const match = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) {
    const [, year, month, day] = match;
    return new Date(Number(year), Number(month) - 1, Number(day));
  }
  
  const parsed = new Date(dateStr);
  return isNaN(parsed.getTime()) ? null : parsed;
}

/**
 * Format a date range for display
 * @param startDate - Start date
 * @param endDate - End date
 * @returns Formatted range like '01 Jun 2026 – 31 Mar 2027' or single date if same
 */
export function formatDateRangeIndia(
  startDate: string | Date | null | undefined,
  endDate: string | Date | null | undefined
): string {
  if (!startDate || !endDate) return "";
  
  const start = formatDateIndia(startDate);
  const end = formatDateIndia(endDate);
  
  if (start === end) return start;
  return `${start} – ${end}`;
}

/**
 * Backward-compatible exports (aliases with '—' fallback for empty values)
 */
export function formatDateIndian(date: string | Date | null | undefined): string {
  const result = formatDateIndia(date);
  return result === "" ? "—" : result;
}

export function formatDateIndianLong(date: string | Date | null | undefined): string {
  // For now, same as regular format; can be extended later for full month names
  const result = formatDateIndia(date);
  return result === "" ? "—" : result;
}

export function formatDateRangeIndian(
  startDate: string | Date | null | undefined,
  endDate: string | Date | null | undefined
): string {
  const result = formatDateRangeIndia(startDate, endDate);
  return result === "" ? "—" : result;
}
