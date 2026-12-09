import React, { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import Dialog from "@mui/material/Dialog";
import DialogTitle from "@mui/material/DialogTitle";
import DialogContent from "@mui/material/DialogContent";
import DialogActions from "@mui/material/DialogActions";
import Box from "@mui/material/Box";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Typography from "@mui/material/Typography";
import TextField from "@mui/material/TextField";
import Button from "@mui/material/Button";
import Alert from "@mui/material/Alert";
import InputAdornment from "@mui/material/InputAdornment";
import IconButton from "@mui/material/IconButton";
import Chip from "@mui/material/Chip";
import EmailOutlinedIcon from "@mui/icons-material/EmailOutlined";
import LockOutlinedIcon from "@mui/icons-material/LockOutlined";
import VisibilityOutlinedIcon from "@mui/icons-material/VisibilityOutlined";
import VisibilityOffOutlinedIcon from "@mui/icons-material/VisibilityOffOutlined";
import ArrowForwardIcon from "@mui/icons-material/ArrowForward";
import CircularProgress from "@mui/material/CircularProgress";
import { tokens } from "../theme/tokens";
import { useAuth } from "../auth/AuthProvider";
import { authService } from "../services/authService";

export function EmployeeLoginPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const initialEmail = searchParams.get("email") || "";
  const initialResetToken = searchParams.get("resetToken") || "";

  const { login } = useAuth();
  const [email, setEmail] = useState(initialEmail);
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [forgotOpen, setForgotOpen] = useState(Boolean(initialEmail && initialResetToken));
  const [resetEmail, setResetEmail] = useState(initialEmail);
  const [otpCode, setOtpCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [resetToken, setResetToken] = useState(initialResetToken);
  const [resetStep, setResetStep] = useState<"EMAIL" | "OTP">(initialEmail && initialResetToken ? "OTP" : "EMAIL");
  const [resetLoading, setResetLoading] = useState(false);
  const [resetMsg, setResetMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await login(email.trim(), password);
      if (res.success) {
        navigate(res.firstPath || "/dashboard");
      } else {
        setError(res.error || "Failed to sign in. Please verify your company credentials.");
      }
    } catch (err: any) {
      setError(err?.message || "Invalid company email or password. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleSendResetOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetEmail.trim()) return;
    setResetLoading(true);
    setResetMsg(null);
    try {
      const res = await authService.forgotPassword(resetEmail.trim());
      setResetStep("OTP");
      setResetMsg({ type: "success", text: res.message || "Verification code sent to your email." });
    } catch (err: any) {
      setResetMsg({ type: "error", text: err?.response?.data?.message || err?.message || "Failed to send verification code." });
    } finally {
      setResetLoading(false);
    }
  };

  const handleVerifyOrResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if ((!resetToken && !otpCode.trim()) || !newPassword) return;
    if (newPassword.length < 6) {
      setResetMsg({ type: "error", text: "Password must be at least 6 characters long." });
      return;
    }
    setResetLoading(true);
    setResetMsg(null);
    try {
      let currentToken = resetToken;
      if (!currentToken) {
        const verified = await authService.verifyResetOtp(resetEmail.trim(), otpCode.trim());
        currentToken = verified.resetToken;
        setResetToken(currentToken);
      }
      const res = await authService.resetPassword(resetEmail.trim(), currentToken, newPassword);
      setResetMsg({ type: "success", text: res.message || "Password updated successfully!" });
      setTimeout(() => {
        setForgotOpen(false);
        setResetStep("EMAIL");
        setOtpCode("");
        setNewPassword("");
        setResetToken("");
        setResetMsg(null);
      }, 1800);
    } catch (err: any) {
      setResetMsg({ type: "error", text: err?.response?.data?.message || err?.message || "Invalid or expired reset request." });
    } finally {
      setResetLoading(false);
    }
  };

  return (
    <Box
      sx={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        bgcolor: "#f8fafc",
        px: { xs: 2, sm: 3 },
        py: 4,
      }}
    >
      <Card
        sx={{
          maxWidth: 440,
          width: "100%",
          borderRadius: "12px",
          border: `1px solid ${tokens.colors.secondary[200]}`,
          boxShadow: "0 10px 30px -10px rgba(15, 23, 42, 0.08)",
          bgcolor: "#ffffff",
          p: { xs: 1, sm: 2 },
        }}
      >
        <CardContent sx={{ display: "flex", flexDirection: "column", gap: 3, p: { xs: 2.5, sm: 3.5 } }}>
          <Box sx={{ textAlign: "center" }}>
            <Box
              component="img"
              src="https://res.cloudinary.com/vhth8clt/image/upload/v1788210409/logo.png"
              alt="Webliix"
              sx={{ height: 48, mx: "auto", mb: 2, objectFit: "contain" }}
            />
            <Box sx={{ display: "inline-flex", alignItems: "center", gap: 1, mb: 1.5 }}>
              <Chip
                label="Employee Portal"
                size="small"
                sx={{
                  bgcolor: "#eef2ff",
                  color: tokens.colors.primary.main,
                  fontWeight: 700,
                  fontSize: "0.6875rem",
                  height: 24,
                  borderRadius: "6px",
                }}
              />
            </Box>
            <Typography variant="h5" fontWeight={800} sx={{ color: tokens.colors.secondary[900], letterSpacing: "-0.02em" }}>
              Your Webliix workspace
            </Typography>
            <Typography variant="body2" sx={{ color: tokens.colors.secondary[500], mt: 0.75 }}>
              Stay on top of your projects, tasks and daily work.
            </Typography>
          </Box>

          {error && (
            <Alert severity="error" sx={{ borderRadius: "8px", fontSize: "0.8125rem" }}>
              {error}
            </Alert>
          )}

          <Box component="form" onSubmit={handleSubmit} sx={{ display: "flex", flexDirection: "column", gap: 2.5 }}>
            <Box>
              <Typography variant="caption" fontWeight={600} color={tokens.colors.secondary[700]} sx={{ mb: 0.75, display: "block" }}>
                Company Email Address
              </Typography>
              <TextField
                type="email"
                fullWidth
                required
                autoFocus
                placeholder="employee@webliix.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                InputProps={{
                  startAdornment: (
                    <InputAdornment position="start">
                      <EmailOutlinedIcon sx={{ color: tokens.colors.secondary[400], fontSize: 20 }} />
                    </InputAdornment>
                  ),
                }}
              />
            </Box>

            <Box>
              <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", mb: 0.75 }}>
                <Typography variant="caption" fontWeight={600} color={tokens.colors.secondary[700]}>
                  Password
                </Typography>
                <Button
                  type="button"
                  size="small"
                  onClick={() => {
                    setResetEmail(email || resetEmail);
                    setResetStep(resetToken ? "OTP" : "EMAIL");
                    setResetMsg(null);
                    setForgotOpen(true);
                  }}
                  sx={{ textTransform: "none", fontWeight: 700, fontSize: "0.75rem", p: 0, minWidth: 0 }}
                >
                  Forgot password?
                </Button>
              </Box>
              <TextField
                type={showPassword ? "text" : "password"}
                fullWidth
                required
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                InputProps={{
                  startAdornment: (
                    <InputAdornment position="start">
                      <LockOutlinedIcon sx={{ color: tokens.colors.secondary[400], fontSize: 20 }} />
                    </InputAdornment>
                  ),
                  endAdornment: (
                    <InputAdornment position="end">
                      <IconButton
                        size="small"
                        onClick={() => setShowPassword(!showPassword)}
                        edge="end"
                        aria-label="toggle password visibility"
                      >
                        {showPassword ? (
                          <VisibilityOffOutlinedIcon sx={{ fontSize: 18, color: tokens.colors.secondary[400] }} />
                        ) : (
                          <VisibilityOutlinedIcon sx={{ fontSize: 18, color: tokens.colors.secondary[400] }} />
                        )}
                      </IconButton>
                    </InputAdornment>
                  ),
                }}
              />
            </Box>

            <Button
              type="submit"
              variant="contained"
              size="large"
              disabled={loading}
              endIcon={!loading && <ArrowForwardIcon sx={{ fontSize: 18 }} />}
              sx={{
                py: 1.4,
                mt: 0.5,
                bgcolor: tokens.colors.primary.main,
                fontWeight: 700,
                fontSize: "0.9375rem",
                borderRadius: "8px",
                "&:hover": { bgcolor: tokens.colors.primary.dark },
              }}
            >
              {loading ? <CircularProgress size={22} sx={{ color: "#ffffff" }} /> : "Sign In to Workspace"}
            </Button>
          </Box>

          <Box sx={{ textAlign: "center", pt: 1, borderTop: `1px solid ${tokens.colors.secondary[100]}` }}>
            <Typography variant="caption" sx={{ color: tokens.colors.secondary[400], fontWeight: 500 }}>
              Webliix Enterprise Operational Platform
            </Typography>
          </Box>
        </CardContent>
      </Card>

      <Dialog open={forgotOpen} onClose={() => setForgotOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontWeight: 800 }}>Reset Workspace Password</DialogTitle>
        <DialogContent dividers>
          {resetMsg && <Alert severity={resetMsg.type} sx={{ mb: 2 }}>{resetMsg.text}</Alert>}
          {resetStep === "EMAIL" ? (
            <Box component="form" onSubmit={handleSendResetOtp} sx={{ display: "grid", gap: 2, pt: 0.5 }}>
              <Typography variant="body2" color="text.secondary">
                Enter your company email to receive a 6-digit OTP and direct reset link.
              </Typography>
              <TextField
                label="Company Email"
                type="email"
                fullWidth
                required
                value={resetEmail}
                onChange={(e) => setResetEmail(e.target.value)}
              />
              <Button type="submit" variant="contained" disabled={resetLoading || !resetEmail.trim()} sx={{ fontWeight: 700 }}>
                {resetLoading ? <CircularProgress size={20} color="inherit" /> : "Send Reset Code"}
              </Button>
            </Box>
          ) : (
            <Box component="form" onSubmit={handleVerifyOrResetPassword} sx={{ display: "grid", gap: 2, pt: 0.5 }}>
              <Typography variant="body2" color="text.secondary">
                {resetToken
                  ? `Reset link verified for ${resetEmail}. Set your new password below.`
                  : `Enter the 6-digit OTP sent to ${resetEmail} along with your new password.`}
              </Typography>
              {!resetToken && (
                <TextField
                  label="6-Digit OTP"
                  fullWidth
                  required
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value)}
                />
              )}
              <TextField
                label="New Password"
                type="password"
                fullWidth
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Minimum 6 characters"
              />
              <Button
                type="submit"
                variant="contained"
                disabled={resetLoading || (!resetToken && !otpCode.trim()) || !newPassword}
                sx={{ fontWeight: 700 }}
              >
                {resetLoading ? <CircularProgress size={20} color="inherit" /> : "Reset Password"}
              </Button>
            </Box>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setForgotOpen(false)}>Close</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}

export default EmployeeLoginPage;
