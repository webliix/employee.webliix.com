import type { EmployeeProfile } from "../services/authService";
import type { ShiftInfo } from "../services/employeeSelfApi";

export const WEEKDAYS_ORDER = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"] as const;

export const WEEKDAY_LABELS: Record<string, string> = {
  MON: "Mon",
  TUE: "Tue",
  WED: "Wed",
  THU: "Thu",
  FRI: "Fri",
  SAT: "Sat",
  SUN: "Sun",
};

export function resolveShiftInfo(shift?: Partial<ShiftInfo> | null, profile?: Partial<EmployeeProfile> | null): ShiftInfo {
  return {
    shiftName: shift?.shiftName || profile?.shiftName || "General Day Shift",
    shiftStartTime: shift?.shiftStartTime || profile?.shiftStartTime || "09:30",
    shiftEndTime: shift?.shiftEndTime || profile?.shiftEndTime || "18:30",
    shiftWorkDays: shift?.shiftWorkDays || profile?.shiftWorkDays || "MON,TUE,WED,THU,FRI,SAT",
    workMode: shift?.workMode || profile?.workMode || "ONSITE",
    shiftTimezone: shift?.shiftTimezone || profile?.shiftTimezone || "Asia/Kolkata",
    shiftNotes: shift?.shiftNotes ?? profile?.shiftNotes ?? "",
  };
}

export function formatShiftDuration(start?: string, end?: string): string {
  if (!start || !end) return "9h 00m";
  const [sh, sm] = start.split(":").map(Number);
  const [eh, em] = end.split(":").map(Number);
  if ([sh, sm, eh, em].some((n) => Number.isNaN(n))) return "—";
  let diffMins = eh * 60 + em - (sh * 60 + sm);
  if (diffMins <= 0) diffMins += 24 * 60;
  const h = Math.floor(diffMins / 60);
  const m = diffMins % 60;
  return `${h}h ${String(m).padStart(2, "0")}m`;
}

export function formatDateSafe(dateStr?: string): string {
  if (!dateStr) return "—";
  const datePart = dateStr.split("T")[0];
  const parts = datePart.split("-");
  if (parts.length === 3) {
    const [y, m, d] = parts.map(Number);
    if (y && m && d) {
      return new Date(y, m - 1, d).toLocaleDateString(undefined, {
        day: "2-digit",
        month: "short",
        year: "numeric",
      });
    }
  }
  return new Date(dateStr).toLocaleDateString();
}

export function getWeekdayCode(dateStr?: string, timeZone?: string): string {
  if (dateStr) {
    const datePart = dateStr.split("T")[0];
    const parts = datePart.split("-");
    if (parts.length === 3) {
      const [y, m, d] = parts.map(Number);
      if (y && m && d) {
        const dt = new Date(y, m - 1, d);
        const jsDay = dt.getDay(); // 0=SUN, 1=MON...
        return WEEKDAYS_ORDER[jsDay === 0 ? 6 : jsDay - 1];
      }
    }
  }
  try {
    const weekday = new Intl.DateTimeFormat("en-US", { weekday: "short", timeZone: timeZone || "Asia/Kolkata" })
      .format(new Date())
      .toUpperCase();
    return weekday.slice(0, 3);
  } catch {
    const jsDay = new Date().getDay();
    return WEEKDAYS_ORDER[jsDay === 0 ? 6 : jsDay - 1];
  }
}

export function formatElapsedSince(isoStart?: string): string {
  if (!isoStart) return "00:00:00";
  const startMs = new Date(isoStart).getTime();
  if (Number.isNaN(startMs)) return "00:00:00";
  const diffSec = Math.max(0, Math.floor((Date.now() - startMs) / 1000));
  const hrs = Math.floor(diffSec / 3600);
  const mins = Math.floor((diffSec % 3600) / 60);
  const secs = diffSec % 60;
  return `${String(hrs).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}
