import axios from "axios";

function looksLikeRawDbError(message: string): boolean {
  const m = message.toLowerCase();
  return (
    m.includes("23514") ||
    m.includes("23505") ||
    m.includes("check constraint") ||
    m.includes("students_current_semester") ||
    m.includes("npgsql") ||
    m.includes("postgres") ||
    m.includes("sqlstate") ||
    m.includes("violates")
  );
}

export function describeApiError(error: unknown, fallback = "Please try again."): string {
  if (!axios.isAxiosError(error)) return fallback;
  const raw = error.response?.data;
  let message = "";
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw) as { message?: string };
      message = parsed.message?.trim() || raw;
    } catch {
      message = raw;
    }
  } else if (raw && typeof raw === "object" && "message" in raw) {
    const value = (raw as { message?: unknown }).message;
    if (typeof value === "string" && value.trim()) message = value.trim();
  }
  if (!message) return fallback;
  if (looksLikeRawDbError(message)) {
    if (message.toLowerCase().includes("semester") || message.includes("23514")) {
      return "Couldn't save this student. Check the section and semester.";
    }
    return fallback;
  }
  return message;
}
