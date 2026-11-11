/** Cross-route signal when a staff leave application is submitted (same browser). */
export const STAFF_LEAVE_SUBMITTED_EVENT = "campusza:staff-leave-submitted";

export function emitStaffLeaveSubmitted(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(STAFF_LEAVE_SUBMITTED_EVENT));
  try {
    localStorage.setItem(STAFF_LEAVE_SUBMITTED_EVENT, String(Date.now()));
  } catch {
    /* ignore quota / private mode */
  }
}
