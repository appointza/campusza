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

function extractRawApiMessage(error: unknown): string {
  if (!axios.isAxiosError(error)) {
    return error instanceof Error && error.message.trim() ? error.message.trim() : "";
  }
  const raw = error.response?.data;
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw) as {
        message?: string;
        detail?: string;
        title?: string;
        errors?: Record<string, string[] | string>;
      };
      if (parsed.message?.trim()) return parsed.message.trim();
      if (parsed.detail?.trim()) return parsed.detail.trim();
      if (parsed.errors && typeof parsed.errors === "object") {
        const first = Object.values(parsed.errors).flat().find((v) => typeof v === "string" && v.trim());
        if (first) return String(first).trim();
      }
      if (parsed.title?.trim()) return parsed.title.trim();
      return raw.trim();
    } catch {
      return raw.trim();
    }
  }
  if (raw && typeof raw === "object") {
    const obj = raw as {
      message?: unknown;
      detail?: unknown;
      title?: unknown;
      errors?: Record<string, unknown>;
    };
    if (typeof obj.message === "string" && obj.message.trim()) return obj.message.trim();
    if (typeof obj.detail === "string" && obj.detail.trim()) return obj.detail.trim();
    if (obj.errors && typeof obj.errors === "object") {
      for (const value of Object.values(obj.errors)) {
        if (Array.isArray(value)) {
          const msg = value.find((v) => typeof v === "string" && v.trim());
          if (typeof msg === "string") return msg.trim();
        } else if (typeof value === "string" && value.trim()) {
          return value.trim();
        }
      }
    }
    if (typeof obj.title === "string" && obj.title.trim()) return obj.title.trim();
  }
  return "";
}

export function describeApiError(error: unknown, fallback = "Please try again."): string {
  if (axios.isAxiosError(error) && !error.response) {
    if (error.code === "ECONNABORTED" || /timeout/i.test(error.message || "")) {
      return "The request timed out. Please check your connection and try again.";
    }
    return "Could not reach the server. Please check your connection and try again.";
  }
  const message = extractRawApiMessage(error);
  if (!message) return fallback;
  if (looksLikeRawDbError(message)) {
    const m = message.toLowerCase();
    if (m.includes("staff_role") || (m.includes("role") && m.includes("23514"))) {
      return "This staff role is not accepted by database constraints. Please run the database update.";
    }
    if ((m.includes("student") || m.includes("students_current_semester")) && (m.includes("semester") || m.includes("23514"))) {
      return "Couldn't save this student. Check the section and semester.";
    }
    if (m.includes("23505") || m.includes("duplicate key") || m.includes("unique constraint")) {
      if (m.includes("email")) return "An account with this email already exists.";
      return "A record with these details already exists.";
    }
    if (m.includes("22001") || m.includes("value too long")) {
      return "One of the entered values is too long.";
    }
    if (m.includes("23502") || m.includes("not-null constraint")) {
      return "A required field is missing.";
    }
    if (m.includes("23503") || m.includes("foreign key")) {
      return "A selected reference or link no longer exists.";
    }
    return fallback;
  }
  return message;
}
