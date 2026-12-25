import { http } from "./http";
import type { AuthMeResponse, UserProfile } from "../types/auth";
export type { UserProfile } from "../types/auth";

export interface EmployeeProfile {
  id: number;
  employeeCode: string;
  firstName: string;
  lastName: string;
  email: string;
  phone?: string;
  departmentName?: string;
  designationName?: string;
  joiningDate?: string;
  salary?: number;
  employmentType?: string;
  active?: boolean;
  address?: string;
  city?: string;
  state?: string;
  country?: string;
  emergencyContact?: string;
  userId?: number;
  shiftName?: string;
  shiftStartTime?: string;
  shiftEndTime?: string;
  shiftWorkDays?: string;
  workMode?: string;
  shiftTimezone?: string;
  shiftNotes?: string;
}

export interface EmployeeSessionItem {
  id: number;
  sessionId: string;
  portal: string;
  deviceName: string;
  browser: string;
  os: string;
  ipAddress: string;
  loginAt: string;
  lastActiveAt: string;
  current: boolean;
}

export interface EmployeeLoginActivityItem {
  id: number;
  accountName: string;
  action: string;
  status: string;
  ipAddress?: string;
  browser?: string;
  device?: string;
  timestamp: string;
}

export const authService = {
  async login(email: string, password: string): Promise<any> {
    const res = await http.post("/api/v1/auth/login", { email, password, portal: "EMPLOYEE" });
    const data = res.data?.data || res.data;
    if (data?.accessToken) {
      localStorage.setItem("employee_token", data.accessToken);
    }
    // employee_user is intentionally not stored here; GET /api/v1/auth/me is the single source of truth
    return data;
  },

  async getAuthMe(): Promise<AuthMeResponse> {
    const res = await http.get("/api/v1/auth/me");
    return res.data?.data;
  },

  getToken(): string | null {
    return localStorage.getItem("employee_token");
  },

  isAuthenticated(): boolean {
    const token = this.getToken();
    if (!token) return false;
    try {
      const [, payload] = token.split(".");
      if (!payload) return false;
      const base64 = payload.replace(/-/g, "+").replace(/_/g, "/");
      const json = JSON.parse(atob(base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), "=")));
      if (typeof json.exp !== "number" || json.exp * 1000 <= Date.now()) {
        localStorage.removeItem("employee_token");
        return false;
      }
      return true;
    } catch {
      localStorage.removeItem("employee_token");
      return false;
    }
  },

  logout(): void {
    http.post("/api/v1/auth/logout").catch(() => {});
    localStorage.removeItem("employee_token");
  },

  async forgotPassword(email: string): Promise<{ success: boolean; message: string }> {
    const res = await http.post("/api/v1/auth/forgot-password", {
      email,
      portal: "EMPLOYEE",
      resetBaseUrl: `${window.location.origin}/login`,
    });
    return {
      success: res.data?.success ?? true,
      message: res.data?.message || res.data?.data || "Verification code sent to your email address.",
    };
  },

  async verifyResetOtp(email: string, otp: string): Promise<{ success: boolean; resetToken: string; message: string }> {
    const res = await http.post("/api/v1/auth/verify-reset-otp", { email, otp });
    const data = res.data?.data || res.data;
    return {
      success: true,
      resetToken: data.resetToken,
      message: res.data?.message || data.message || "OTP verified successfully.",
    };
  },

  async resetPassword(email: string, resetToken: string, newPassword: string): Promise<{ success: boolean; message: string }> {
    const res = await http.post("/api/v1/auth/reset-password", { email, resetToken, newPassword });
    return {
      success: res.data?.success ?? true,
      message: res.data?.message || "Password reset successfully! You can now log in.",
    };
  },

  async fetchMyEmployeeProfile(): Promise<EmployeeProfile> {
    const res = await http.get("/api/v1/employee/me");
    return res.data?.data;
  },

  async getActiveSessions(): Promise<EmployeeSessionItem[]> {
    try {
      const res = await http.get("/api/v1/auth/sessions");
      return res.data?.data ?? [];
    } catch {
      return [];
    }
  },

  async revokeSession(sessionRowId: number): Promise<void> {
    await http.delete(`/api/v1/auth/sessions/${sessionRowId}`);
  },

  async revokeOtherSessions(): Promise<number> {
    const res = await http.delete("/api/v1/auth/sessions/others");
    return res.data?.data ?? 0;
  },

  async getLoginActivity(): Promise<EmployeeLoginActivityItem[]> {
    try {
      const res = await http.get("/api/v1/auth/login-activity");
      return res.data?.data ?? [];
    } catch {
      return [];
    }
  },
};
