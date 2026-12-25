import React, { useState, useEffect, useMemo } from "react";
import Box from "@mui/material/Box";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Typography from "@mui/material/Typography";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Alert from "@mui/material/Alert";
import CircularProgress from "@mui/material/CircularProgress";
import Dialog from "@mui/material/Dialog";
import DialogTitle from "@mui/material/DialogTitle";
import DialogContent from "@mui/material/DialogContent";
import DialogActions from "@mui/material/DialogActions";
import TextField from "@mui/material/TextField";
import MenuItem from "@mui/material/MenuItem";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Tabs from "@mui/material/Tabs";
import Tab from "@mui/material/Tab";
import Divider from "@mui/material/Divider";

import AccessTimeFilledIcon from "@mui/icons-material/AccessTimeFilled";
import LoginIcon from "@mui/icons-material/Login";
import LogoutIcon from "@mui/icons-material/Logout";
import EventAvailableIcon from "@mui/icons-material/EventAvailable";
import AddCircleOutlineIcon from "@mui/icons-material/AddCircleOutline";
import FactCheckIcon from "@mui/icons-material/FactCheck";
import HistoryIcon from "@mui/icons-material/History";
import CheckCircleOutlineIcon from "@mui/icons-material/CheckCircleOutline";
import CancelOutlinedIcon from "@mui/icons-material/CancelOutlined";
import PendingActionsIcon from "@mui/icons-material/PendingActions";
import ScheduleOutlinedIcon from "@mui/icons-material/ScheduleOutlined";
import PublicOutlinedIcon from "@mui/icons-material/PublicOutlined";
import WorkOutlineOutlinedIcon from "@mui/icons-material/WorkOutlineOutlined";

import { tokens } from "../theme/tokens";
import {
  employeeSelfApi,
  type AttendanceRecord,
  type LeaveBalance,
  type LeaveRequest,
  type ShiftInfo,
} from "../services/employeeSelfApi";
import {
  WEEKDAYS_ORDER,
  WEEKDAY_LABELS,
  formatDateSafe,
  formatElapsedSince,
  formatShiftDuration,
  getWeekdayCode,
  resolveShiftInfo,
} from "../utils/shiftUtils";

function formatClockForZone(timeZone: string): string {
  try {
    return new Date().toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      timeZone,
    });
  } catch {
    return new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  }
}

export function EmployeeAttendanceLeavePage() {
  const [currentTab, setCurrentTab] = useState<number>(0);
  const [todayAttendance, setTodayAttendance] = useState<AttendanceRecord | null>(null);
  const [attendanceStatus, setAttendanceStatus] = useState<string>("NOT_CLOCKED_IN");
  const [recentAttendance, setRecentAttendance] = useState<AttendanceRecord[]>([]);
  const [shiftInfo, setShiftInfo] = useState<ShiftInfo>(() => resolveShiftInfo(null, null));
  const [leaveBalances, setLeaveBalances] = useState<LeaveBalance[]>([]);
  const [leaves, setLeaves] = useState<LeaveRequest[]>([]);

  const [loading, setLoading] = useState(true);
  const [clockLoading, setClockLoading] = useState(false);
  const [clockNote, setClockNote] = useState("");
  const [leaveDialogOpen, setLeaveDialogOpen] = useState(false);
  const [submittingLeave, setSubmittingLeave] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; message: string } | null>(null);

  const [currentTime, setCurrentTime] = useState<string>(() => formatClockForZone("Asia/Kolkata"));
  const [elapsedDuty, setElapsedDuty] = useState<string>("00:00:00");

  const [leaveForm, setLeaveForm] = useState({
    leaveType: "CASUAL",
    startDate: new Date().toISOString().split("T")[0],
    endDate: new Date().toISOString().split("T")[0],
    reason: "",
  });

  useEffect(() => {
    const tz = shiftInfo.shiftTimezone || "Asia/Kolkata";
    const updateTimers = () => {
      setCurrentTime(formatClockForZone(tz));
      if (attendanceStatus === "CLOCKED_IN" && todayAttendance?.checkInTime) {
        setElapsedDuty(formatElapsedSince(todayAttendance.checkInTime));
      }
    };
    updateTimers();
    const timer = setInterval(updateTimers, 1000);
    return () => clearInterval(timer);
  }, [shiftInfo.shiftTimezone, attendanceStatus, todayAttendance?.checkInTime]);

  const loadData = async () => {
    setLoading(true);
    try {
      const [attData, balData, leaveData] = await Promise.all([
        employeeSelfApi.getAttendance().catch(() => null),
        employeeSelfApi.getLeaveBalances().catch(() => []),
        employeeSelfApi.getLeaves().catch(() => []),
      ]);

      if (attData) {
        setTodayAttendance(attData.today);
        setAttendanceStatus(attData.status || "NOT_CLOCKED_IN");
        setRecentAttendance(Array.isArray(attData.recent) ? attData.recent : []);
        if (attData.shift) {
          setShiftInfo(resolveShiftInfo(attData.shift, null));
        }
      }
      setLeaveBalances(Array.isArray(balData) ? balData : []);
      setLeaves(Array.isArray(leaveData) ? leaveData : []);
    } catch (err) {
      console.error("Failed to load attendance/leaves:", err);
      setFeedback({ type: "error", message: "Could not load attendance records. Please refresh." });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleClockIn = async () => {
    setClockLoading(true);
    setFeedback(null);
    try {
      const att = await employeeSelfApi.clockIn(clockNote.trim() || undefined);
      setTodayAttendance(att);
      setAttendanceStatus("CLOCKED_IN");
      setClockNote("");
      setFeedback({
        type: "success",
        message:
          att?.status === "LATE"
            ? "Clocked in successfully (marked late relative to shift start)."
            : "Clocked in successfully! Your duty timer is now active.",
      });
      const updated = await employeeSelfApi.getAttendance();
      if (updated) {
        setTodayAttendance(updated.today);
        setAttendanceStatus(updated.status || "CLOCKED_IN");
        setRecentAttendance(Array.isArray(updated.recent) ? updated.recent : []);
      }
    } catch (err: any) {
      setFeedback({ type: "error", message: err?.response?.data?.message || "Failed to clock in." });
    } finally {
      setClockLoading(false);
    }
  };

  const handleClockOut = async () => {
    setClockLoading(true);
    setFeedback(null);
    try {
      const att = await employeeSelfApi.clockOut(clockNote.trim() || undefined);
      setTodayAttendance(att);
      setAttendanceStatus("CLOCKED_OUT");
      setClockNote("");
      setFeedback({ type: "success", message: "Clocked out successfully! Attendance logged for today." });
      const updated = await employeeSelfApi.getAttendance();
      if (updated) {
        setTodayAttendance(updated.today);
        setAttendanceStatus(updated.status || "CLOCKED_OUT");
        setRecentAttendance(Array.isArray(updated.recent) ? updated.recent : []);
      }
    } catch (err: any) {
      setFeedback({ type: "error", message: err?.response?.data?.message || "Failed to clock out." });
    } finally {
      setClockLoading(false);
    }
  };

  const handleApplyLeave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingLeave(true);
    setFeedback(null);
    try {
      await employeeSelfApi.applyLeave(leaveForm);
      setLeaveDialogOpen(false);
      setLeaveForm({ ...leaveForm, reason: "" });
      setFeedback({ type: "success", message: "Leave request submitted successfully for review!" });
      await loadData();
    } catch (err: any) {
      setFeedback({ type: "error", message: err?.response?.data?.message || "Failed to submit leave request." });
    } finally {
      setSubmittingLeave(false);
    }
  };

  const scheduledDaysSet = useMemo(
    () =>
      new Set(
        (shiftInfo.shiftWorkDays || "MON,TUE,WED,THU,FRI,SAT")
          .split(",")
          .map((d) => d.trim().toUpperCase())
          .filter(Boolean)
      ),
    [shiftInfo.shiftWorkDays]
  );

  const todayCode = useMemo(() => getWeekdayCode(undefined, shiftInfo.shiftTimezone), [shiftInfo.shiftTimezone]);
  const isTodayWorkday = scheduledDaysSet.has(todayCode);
  const isClockedIn = attendanceStatus === "CLOCKED_IN";
  const isClockedOut = attendanceStatus === "CLOCKED_OUT";

  const statusColor = (status: string) => {
    switch (status?.toUpperCase()) {
      case "APPROVED":
      case "PRESENT":
      case "CLOCKED_OUT":
        return "success";
      case "REJECTED":
      case "ABSENT":
        return "error";
      case "PENDING":
      case "LATE":
      case "HALF_DAY":
        return "warning";
      case "CLOCKED_IN":
        return "info";
      default:
        return "default";
    }
  };

  if (loading && !todayAttendance && recentAttendance.length === 0) {
    return (
      <Box sx={{ display: "flex", justifyContent: "center", alignItems: "center", minHeight: 380 }}>
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 3 }}>
      {/* Header Row */}
      <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 2 }}>
        <Box>
          <Typography variant="h5" fontWeight={800} sx={{ color: tokens.colors.secondary[900] }}>
            Shift Schedule, Attendance &amp; Leaves
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Clock in/out against your CRM-assigned shift schedule, monitor duty hours, and manage leave requests
          </Typography>
        </Box>
        <Button
          variant="contained"
          startIcon={<AddCircleOutlineIcon />}
          onClick={() => setLeaveDialogOpen(true)}
          sx={{
            bgcolor: tokens.colors.primary.main,
            borderRadius: "10px",
            fontWeight: 700,
            textTransform: "none",
            px: 2.5,
            py: 1.1,
            "&:hover": { bgcolor: tokens.colors.primary[700] },
          }}
        >
          Apply for Leave
        </Button>
      </Box>

      {feedback && (
        <Alert severity={feedback.type} onClose={() => setFeedback(null)} sx={{ borderRadius: "10px" }}>
          {feedback.message}
        </Alert>
      )}

      {/* Top Two-Column Grid: Work Day Clock + Assigned Shift & Weekly Roster */}
      <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", lg: "1.15fr 1fr" }, gap: 3 }}>
        {/* Left Card: Live Duty Clock */}
        <Card
          sx={{
            borderRadius: `${tokens.borderRadius.lg}px`,
            border: `1px solid ${tokens.colors.secondary[200]}`,
            bgcolor: "#ffffff",
            boxShadow: tokens.shadows.sm,
          }}
        >
          <CardContent sx={{ p: { xs: 2.5, sm: 3 } }}>
            <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: 2, mb: 2.5 }}>
              <Box sx={{ display: "flex", alignItems: "center", gap: 1.5 }}>
                <Box
                  sx={{
                    width: 46,
                    height: 46,
                    borderRadius: "12px",
                    bgcolor: isClockedIn ? "#ecfdf5" : tokens.colors.primary[50],
                    color: isClockedIn ? "#059669" : tokens.colors.primary.main,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <AccessTimeFilledIcon />
                </Box>
                <Box>
                  <Typography variant="caption" color="text.secondary" fontWeight={700} sx={{ textTransform: "uppercase" }}>
                    {new Date().toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "short", year: "numeric" })}
                  </Typography>
                  <Typography variant="h5" fontWeight={800} sx={{ color: tokens.colors.secondary[900], letterSpacing: "-0.02em" }}>
                    {currentTime}
                  </Typography>
                </Box>
              </Box>

              <Chip
                label={
                  isClockedIn
                    ? todayAttendance?.status === "LATE"
                      ? "CLOCKED IN (LATE)"
                      : "CLOCKED IN (ACTIVE)"
                    : isClockedOut
                    ? "SHIFT COMPLETED"
                    : isTodayWorkday
                    ? "READY TO CLOCK IN"
                    : "WEEKLY OFF DAY"
                }
                color={
                  isClockedIn
                    ? todayAttendance?.status === "LATE"
                      ? "warning"
                      : "success"
                    : isClockedOut
                    ? "primary"
                    : "default"
                }
                sx={{ fontWeight: 800, borderRadius: "8px" }}
              />
            </Box>

            {/* Metrics Bar */}
            <Box
              sx={{
                display: "grid",
                gridTemplateColumns: "repeat(3, 1fr)",
                gap: 1.5,
                p: 2,
                borderRadius: "12px",
                bgcolor: tokens.colors.secondary[50],
                border: `1px solid ${tokens.colors.secondary[200]}`,
                mb: 2.5,
              }}
            >
              <Box>
                <Typography variant="caption" color="text.secondary" fontWeight={700} display="block">
                  Check-In
                </Typography>
                <Typography variant="body1" fontWeight={800} sx={{ color: tokens.colors.secondary[900] }}>
                  {todayAttendance?.checkInTime
                    ? new Date(todayAttendance.checkInTime).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
                    : "—"}
                </Typography>
              </Box>
              <Box>
                <Typography variant="caption" color="text.secondary" fontWeight={700} display="block">
                  Check-Out
                </Typography>
                <Typography variant="body1" fontWeight={800} sx={{ color: tokens.colors.secondary[900] }}>
                  {todayAttendance?.checkOutTime
                    ? new Date(todayAttendance.checkOutTime).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
                    : "—"}
                </Typography>
              </Box>
              <Box>
                <Typography variant="caption" color="text.secondary" fontWeight={700} display="block">
                  {isClockedIn ? "Live Elapsed" : "Hours Logged"}
                </Typography>
                <Typography variant="body1" fontWeight={800} sx={{ color: isClockedIn ? "#059669" : tokens.colors.primary.main, fontFamily: isClockedIn ? "monospace" : "inherit" }}>
                  {isClockedIn
                    ? elapsedDuty
                    : todayAttendance?.workingHours != null
                    ? `${todayAttendance.workingHours.toFixed(2)} hrs`
                    : "—"}
                </Typography>
              </Box>
            </Box>

            {/* Optional Note + Action Button */}
            {!isClockedOut && (
              <Box sx={{ display: "flex", gap: 1.5, flexDirection: { xs: "column", sm: "row" }, alignItems: { xs: "stretch", sm: "center" } }}>
                <TextField
                  size="small"
                  fullWidth
                  placeholder={isClockedIn ? "Optional checkout handover note..." : "Optional check-in note (e.g. Working from hub)..."}
                  value={clockNote}
                  onChange={(e) => setClockNote(e.target.value)}
                  sx={{ "& .MuiOutlinedInput-root": { borderRadius: "10px" } }}
                />
                {isClockedIn ? (
                  <Button
                    variant="contained"
                    color="error"
                    startIcon={<LogoutIcon />}
                    disabled={clockLoading}
                    onClick={handleClockOut}
                    sx={{ fontWeight: 800, borderRadius: "10px", px: 3, py: 1.05, textTransform: "none", whiteSpace: "nowrap" }}
                  >
                    {clockLoading ? "Clocking out..." : "Clock Out"}
                  </Button>
                ) : (
                  <Button
                    variant="contained"
                    startIcon={<LoginIcon />}
                    disabled={clockLoading}
                    onClick={handleClockIn}
                    sx={{
                      bgcolor: "#10b981",
                      fontWeight: 800,
                      borderRadius: "10px",
                      px: 3,
                      py: 1.05,
                      textTransform: "none",
                      whiteSpace: "nowrap",
                      "&:hover": { bgcolor: "#059669" },
                    }}
                  >
                    {clockLoading ? "Clocking in..." : "Clock In Now"}
                  </Button>
                )}
              </Box>
            )}

            {isClockedOut && (
              <Box sx={{ p: 1.5, borderRadius: "10px", bgcolor: "#f0fdf4", border: "1px solid #bbf7d0" }}>
                <Typography variant="body2" fontWeight={700} color="#166534">
                  Today's attendance is completed ({todayAttendance?.workingHours ? `${todayAttendance.workingHours.toFixed(2)} hrs logged` : "Checked out"}).
                  {todayAttendance?.notes ? ` Note: ${todayAttendance.notes}` : ""}
                </Typography>
              </Box>
            )}
          </CardContent>
        </Card>

        {/* Right Card: CRM-Controlled Shift Schedule */}
        <Card
          sx={{
            borderRadius: `${tokens.borderRadius.lg}px`,
            border: `1px solid ${tokens.colors.secondary[200]}`,
            bgcolor: "#ffffff",
            boxShadow: tokens.shadows.sm,
          }}
        >
          <CardContent sx={{ p: { xs: 2.5, sm: 3 } }}>
            <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 1.5, mb: 2 }}>
              <Box sx={{ display: "flex", alignItems: "center", gap: 1.25 }}>
                <Box
                  sx={{
                    width: 42,
                    height: 42,
                    borderRadius: "10px",
                    bgcolor: tokens.colors.primary[50],
                    color: tokens.colors.primary.main,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <ScheduleOutlinedIcon />
                </Box>
                <Box>
                  <Typography variant="subtitle1" fontWeight={800} sx={{ color: tokens.colors.secondary[900] }}>
                    {shiftInfo.shiftName}
                  </Typography>
                  <Typography variant="caption" color="text.secondary" fontWeight={600}>
                    Managed by HR / Admin in CRM
                  </Typography>
                </Box>
              </Box>
              <Chip
                label={shiftInfo.workMode}
                size="small"
                color={shiftInfo.workMode === "REMOTE" ? "warning" : shiftInfo.workMode === "HYBRID" ? "info" : "success"}
                sx={{ fontWeight: 800, borderRadius: "8px" }}
              />
            </Box>

            <Box sx={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 1.5, mb: 2 }}>
              <Box sx={{ p: 1.5, borderRadius: "10px", bgcolor: tokens.colors.secondary[50], border: `1px solid ${tokens.colors.secondary[200]}` }}>
                <Typography variant="caption" color="text.secondary" fontWeight={700} display="block">
                  Shift Timing
                </Typography>
                <Typography variant="body2" fontWeight={800} sx={{ color: tokens.colors.secondary[900] }}>
                  {shiftInfo.shiftStartTime} – {shiftInfo.shiftEndTime}
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  {formatShiftDuration(shiftInfo.shiftStartTime, shiftInfo.shiftEndTime)} duty window
                </Typography>
              </Box>

              <Box sx={{ p: 1.5, borderRadius: "10px", bgcolor: tokens.colors.secondary[50], border: `1px solid ${tokens.colors.secondary[200]}` }}>
                <Typography variant="caption" color="text.secondary" fontWeight={700} display="block">
                  Shift Timezone
                </Typography>
                <Box sx={{ display: "flex", alignItems: "center", gap: 0.5, mt: 0.25 }}>
                  <PublicOutlinedIcon sx={{ fontSize: 16, color: tokens.colors.primary.main }} />
                  <Typography variant="body2" fontWeight={800} sx={{ color: tokens.colors.secondary[900] }}>
                    {shiftInfo.shiftTimezone}
                  </Typography>
                </Box>
                <Typography variant="caption" color="text.secondary">
                  {isTodayWorkday ? "Today is a scheduled workday" : "Today is scheduled Weekly Off"}
                </Typography>
              </Box>
            </Box>

            {/* Weekly Roster Strip */}
            <Typography variant="caption" color="text.secondary" fontWeight={700} sx={{ display: "block", mb: 1 }}>
              Weekly Working Schedule
            </Typography>
            <Box sx={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 0.75, mb: shiftInfo.shiftNotes ? 2 : 0 }}>
              {WEEKDAYS_ORDER.map((day) => {
                const isWorking = scheduledDaysSet.has(day);
                const isToday = day === todayCode;
                return (
                  <Box
                    key={day}
                    sx={{
                      py: 0.9,
                      textAlign: "center",
                      borderRadius: "8px",
                      border: isToday ? `2px solid ${tokens.colors.primary.main}` : `1px solid ${tokens.colors.secondary[200]}`,
                      bgcolor: isWorking ? tokens.colors.primary[50] : tokens.colors.secondary[50],
                    }}
                  >
                    <Typography
                      variant="caption"
                      fontWeight={800}
                      display="block"
                      sx={{ color: isWorking ? tokens.colors.primary[700] : tokens.colors.secondary[400] }}
                    >
                      {WEEKDAY_LABELS[day]}
                    </Typography>
                    <Typography
                      variant="caption"
                      sx={{
                        fontSize: "0.62rem",
                        fontWeight: 700,
                        color: isWorking ? "#059669" : tokens.colors.secondary[400],
                      }}
                    >
                      {isWorking ? "Work" : "Off"}
                    </Typography>
                  </Box>
                );
              })}
            </Box>

            {shiftInfo.shiftNotes && (
              <Box sx={{ p: 1.5, borderRadius: "10px", bgcolor: "#f8fafc", border: "1px dashed #cbd5e1" }}>
                <Box sx={{ display: "flex", alignItems: "center", gap: 0.75, mb: 0.25 }}>
                  <WorkOutlineOutlinedIcon sx={{ fontSize: 15, color: tokens.colors.primary.main }} />
                  <Typography variant="caption" fontWeight={800} color={tokens.colors.secondary[800]}>
                    Shift Instructions
                  </Typography>
                </Box>
                <Typography variant="caption" color="text.secondary">
                  {shiftInfo.shiftNotes}
                </Typography>
              </Box>
            )}
          </CardContent>
        </Card>
      </Box>

      {/* Tabs Container */}
      <Box sx={{ borderBottom: 1, borderColor: "divider" }}>
        <Tabs value={currentTab} onChange={(_, v) => setCurrentTab(v)} sx={{ "& .MuiTab-root": { fontWeight: 700, textTransform: "none", fontSize: "0.95rem" } }}>
          <Tab icon={<HistoryIcon />} iconPosition="start" label="Attendance History" />
          <Tab icon={<FactCheckIcon />} iconPosition="start" label="Leave Balances & Requests" />
        </Tabs>
      </Box>

      {/* TAB 0: ATTENDANCE HISTORY */}
      {currentTab === 0 && (
        <Card sx={{ borderRadius: `${tokens.borderRadius.lg}px`, border: `1px solid ${tokens.colors.secondary[200]}`, overflow: "hidden" }}>
          <TableContainer sx={{ overflowX: "auto" }}>
            <Table sx={{ minWidth: 720 }}>
              <TableHead sx={{ bgcolor: tokens.colors.secondary[50] }}>
                <TableRow>
                  <TableCell sx={{ fontWeight: 700 }}>Date</TableCell>
                  <TableCell sx={{ fontWeight: 700 }}>Day</TableCell>
                  <TableCell sx={{ fontWeight: 700 }}>Check-In Time</TableCell>
                  <TableCell sx={{ fontWeight: 700 }}>Check-Out Time</TableCell>
                  <TableCell sx={{ fontWeight: 700 }}>Total Hours</TableCell>
                  <TableCell sx={{ fontWeight: 700 }}>Status</TableCell>
                  <TableCell sx={{ fontWeight: 700 }}>Notes</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {recentAttendance.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} sx={{ textAlign: "center", py: 5, color: "text.secondary" }}>
                      No recent attendance logs found. Use the Clock In panel above to start your day.
                    </TableCell>
                  </TableRow>
                ) : (
                  recentAttendance.map((att) => (
                    <TableRow key={att.id} hover>
                      <TableCell sx={{ fontWeight: 700 }}>{formatDateSafe(att.attendanceDate)}</TableCell>
                      <TableCell sx={{ color: "text.secondary", fontWeight: 600 }}>
                        {WEEKDAY_LABELS[getWeekdayCode(att.attendanceDate, shiftInfo.shiftTimezone)] || "—"}
                      </TableCell>
                      <TableCell>
                        {att.checkInTime ? new Date(att.checkInTime).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "—"}
                      </TableCell>
                      <TableCell>
                        {att.checkOutTime ? new Date(att.checkOutTime).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "—"}
                      </TableCell>
                      <TableCell sx={{ fontWeight: 700 }}>
                        {att.workingHours != null ? `${att.workingHours.toFixed(2)} hrs` : "—"}
                      </TableCell>
                      <TableCell>
                        <Chip
                          label={att.status}
                          color={statusColor(att.status) as any}
                          size="small"
                          sx={{ fontWeight: 700, borderRadius: "6px" }}
                        />
                      </TableCell>
                      <TableCell sx={{ color: "text.secondary", fontSize: "0.8125rem", maxWidth: 220 }}>
                        {att.notes || "—"}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </TableContainer>
        </Card>
      )}

      {/* TAB 1: LEAVE BALANCES & REQUESTS */}
      {currentTab === 1 && (
        <Box sx={{ display: "grid", gap: 3 }}>
          <Box sx={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: 2 }}>
            {leaveBalances.length === 0 ? (
              <Card sx={{ p: 3, borderRadius: `${tokens.borderRadius.lg}px`, border: `1px solid ${tokens.colors.secondary[200]}`, gridColumn: "1 / -1" }}>
                <Typography color="text.secondary">No leave quota balances configured yet. HR can allocate quotas in CRM.</Typography>
              </Card>
            ) : (
              leaveBalances.map((b) => (
                <Card key={b.id} sx={{ borderRadius: `${tokens.borderRadius.lg}px`, border: `1px solid ${tokens.colors.secondary[200]}`, p: 2.5 }}>
                  <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", mb: 1 }}>
                    <Typography variant="subtitle2" fontWeight={800} color={tokens.colors.primary.main}>
                      {b.leaveType} LEAVE
                    </Typography>
                    <EventAvailableIcon color="primary" fontSize="small" />
                  </Box>
                  <Typography variant="h4" fontWeight={900} sx={{ color: tokens.colors.secondary[900], mb: 0.5 }}>
                    {b.remainingDays} <Typography component="span" variant="caption" color="text.secondary" fontWeight={700}>Days Left</Typography>
                  </Typography>
                  <Divider sx={{ my: 1.5 }} />
                  <Box sx={{ display: "flex", justifyContent: "space-between", fontSize: "0.75rem", color: "text.secondary" }}>
                    <span>Total Allocated: <b>{b.allocationDays}</b></span>
                    <span>Used: <b>{b.usedDays}</b></span>
                  </Box>
                </Card>
              ))
            )}
          </Box>

          <Card sx={{ borderRadius: `${tokens.borderRadius.lg}px`, border: `1px solid ${tokens.colors.secondary[200]}`, overflow: "hidden" }}>
            <Box sx={{ p: 2.5, bgcolor: tokens.colors.secondary[50], borderBottom: `1px solid ${tokens.colors.secondary[200]}` }}>
              <Typography variant="subtitle1" fontWeight={800}>
                Leave Application History ({leaves.length})
              </Typography>
            </Box>
            <TableContainer sx={{ overflowX: "auto" }}>
              <Table sx={{ minWidth: 650 }}>
                <TableHead sx={{ bgcolor: tokens.colors.secondary[50] }}>
                  <TableRow>
                    <TableCell sx={{ fontWeight: 700 }}>Leave Type</TableCell>
                    <TableCell sx={{ fontWeight: 700 }}>Start Date</TableCell>
                    <TableCell sx={{ fontWeight: 700 }}>End Date</TableCell>
                    <TableCell sx={{ fontWeight: 700 }}>Reason</TableCell>
                    <TableCell sx={{ fontWeight: 700 }}>Status</TableCell>
                    <TableCell sx={{ fontWeight: 700 }}>Manager Notes</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {leaves.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} sx={{ textAlign: "center", py: 5, color: "text.secondary" }}>
                        You haven't submitted any leave applications yet.
                      </TableCell>
                    </TableRow>
                  ) : (
                    leaves.map((l) => (
                      <TableRow key={l.id} hover>
                        <TableCell>
                          <Chip label={l.leaveType} size="small" sx={{ fontWeight: 700, bgcolor: tokens.colors.primary[50], color: tokens.colors.primary.main }} />
                        </TableCell>
                        <TableCell sx={{ whiteSpace: "nowrap" }}>{formatDateSafe(l.startDate)}</TableCell>
                        <TableCell sx={{ whiteSpace: "nowrap" }}>{formatDateSafe(l.endDate)}</TableCell>
                        <TableCell sx={{ maxWidth: 260, wordBreak: "break-word" }}>{l.reason || "—"}</TableCell>
                        <TableCell>
                          <Chip
                            label={l.status}
                            color={statusColor(l.status) as any}
                            size="small"
                            icon={
                              l.status === "APPROVED" ? (
                                <CheckCircleOutlineIcon />
                              ) : l.status === "REJECTED" ? (
                                <CancelOutlinedIcon />
                              ) : (
                                <PendingActionsIcon />
                              )
                            }
                            sx={{ fontWeight: 700 }}
                          />
                        </TableCell>
                        <TableCell sx={{ color: "text.secondary", fontSize: "0.8125rem" }}>
                          {l.reviewNotes || "—"}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </TableContainer>
          </Card>
        </Box>
      )}

      {/* APPLY LEAVE DIALOG */}
      <Dialog open={leaveDialogOpen} onClose={() => setLeaveDialogOpen(false)} maxWidth="sm" fullWidth PaperProps={{ sx: { borderRadius: 3 } }}>
        <DialogTitle sx={{ fontWeight: 800, pb: 1 }}>Apply for Leave / Time Off</DialogTitle>
        <form onSubmit={handleApplyLeave}>
          <DialogContent dividers>
            <Box sx={{ display: "grid", gap: 2.5, mt: 0.5 }}>
              <TextField
                select
                fullWidth
                required
                label="Leave Type"
                value={leaveForm.leaveType}
                onChange={(e) => setLeaveForm({ ...leaveForm, leaveType: e.target.value })}
              >
                <MenuItem value="CASUAL">Casual Leave</MenuItem>
                <MenuItem value="SICK">Sick Leave</MenuItem>
                <MenuItem value="ANNUAL">Annual / Privilege Leave</MenuItem>
                <MenuItem value="UNPAID">Unpaid Leave (LWP)</MenuItem>
              </TextField>

              <Box sx={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 2 }}>
                <TextField
                  type="date"
                  fullWidth
                  required
                  label="Start Date"
                  InputLabelProps={{ shrink: true }}
                  value={leaveForm.startDate}
                  onChange={(e) => setLeaveForm({ ...leaveForm, startDate: e.target.value })}
                />
                <TextField
                  type="date"
                  fullWidth
                  required
                  label="End Date"
                  InputLabelProps={{ shrink: true }}
                  value={leaveForm.endDate}
                  onChange={(e) => setLeaveForm({ ...leaveForm, endDate: e.target.value })}
                />
              </Box>

              <TextField
                fullWidth
                required
                multiline
                rows={3}
                label="Reason / Purpose"
                placeholder="Briefly state the reason for your time off..."
                value={leaveForm.reason}
                onChange={(e) => setLeaveForm({ ...leaveForm, reason: e.target.value })}
              />
            </Box>
          </DialogContent>
          <DialogActions sx={{ px: 3, py: 2 }}>
            <Button onClick={() => setLeaveDialogOpen(false)} color="inherit">
              Cancel
            </Button>
            <Button type="submit" variant="contained" disabled={submittingLeave} sx={{ fontWeight: 700 }}>
              {submittingLeave ? <CircularProgress size={20} /> : "Submit Leave Request"}
            </Button>
          </DialogActions>
        </form>
      </Dialog>
    </Box>
  );
}
