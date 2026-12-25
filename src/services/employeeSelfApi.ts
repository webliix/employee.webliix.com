import { http } from "./http";
import type { EmployeeProfile } from "./authService";

export interface ShiftInfo {
  shiftName: string;
  shiftStartTime: string;
  shiftEndTime: string;
  shiftWorkDays: string;
  workMode: string;
  shiftTimezone: string;
  shiftNotes?: string;
}

export interface AttendanceRecord {
  id: number;
  attendanceDate: string;
  checkInTime?: string;
  checkOutTime?: string;
  status: "PRESENT" | "ABSENT" | "HALF_DAY" | "ON_LEAVE" | "LATE";
  workingHours?: number;
  notes?: string;
  employeeName?: string;
  employeeCode?: string;
}

export interface AttendanceStatusResponse {
  today: AttendanceRecord | null;
  status: "NOT_CLOCKED_IN" | "CLOCKED_IN" | "CLOCKED_OUT" | "PRESENT" | "ABSENT" | "HALF_DAY" | "ON_LEAVE" | "LATE";
  recent: AttendanceRecord[];
  shift?: ShiftInfo;
}

export interface LeaveBalance {
  id: number;
  leaveType: "ANNUAL" | "CASUAL" | "SICK" | "UNPAID";
  allocationDays: number;
  usedDays: number;
  remainingDays: number;
}

export interface LeaveRequest {
  id: number;
  leaveType: string;
  startDate: string;
  endDate: string;
  reason: string;
  status: "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED";
  reviewNotes?: string;
  createdAt: string;
}

export interface ApplyLeaveRequest {
  leaveType: string;
  startDate: string;
  endDate: string;
  reason: string;
}

export interface EmployeeDashboardData {
  profile: EmployeeProfile;
  shift?: ShiftInfo;
  permissions: string[];
  roles: string[];
  projectsCount: number;
  openTicketsCount: number;
  workLogsCount: number;
  todayAttendance: AttendanceRecord | null;
  todayAttendanceStatus: "NOT_CLOCKED_IN" | "CLOCKED_IN" | "CLOCKED_OUT" | "PRESENT" | "ABSENT" | "HALF_DAY" | "ON_LEAVE" | "LATE";
  leaveBalances: LeaveBalance[];
}

export const employeeSelfApi = {
  async getDashboard(): Promise<EmployeeDashboardData> {
    const res = await http.get("/api/v1/employee/me/dashboard");
    return res.data?.data;
  },

  async getShift(): Promise<ShiftInfo> {
    const res = await http.get("/api/v1/employee/me/shift");
    return res.data?.data;
  },

  async getAttendance(): Promise<AttendanceStatusResponse> {
    const res = await http.get("/api/v1/employee/me/attendance");
    return res.data?.data;
  },

  async clockIn(notes?: string): Promise<AttendanceRecord> {
    const res = await http.post("/api/v1/employee/me/attendance/clock-in", notes ? { notes } : {});
    return res.data?.data;
  },

  async clockOut(notes?: string): Promise<AttendanceRecord> {
    const res = await http.post("/api/v1/employee/me/attendance/clock-out", notes ? { notes } : {});
    return res.data?.data;
  },

  async getLeaves(): Promise<LeaveRequest[]> {
    const res = await http.get("/api/v1/employee/me/leaves");
    return res.data?.data;
  },

  async applyLeave(data: ApplyLeaveRequest): Promise<LeaveRequest> {
    const res = await http.post("/api/v1/employee/me/leaves", data);
    return res.data?.data;
  },

  async getLeaveBalances(): Promise<LeaveBalance[]> {
    const res = await http.get("/api/v1/employee/me/leave-balances");
    return res.data?.data;
  },
};
