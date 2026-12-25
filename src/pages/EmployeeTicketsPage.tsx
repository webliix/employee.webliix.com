import React, { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import Box from "@mui/material/Box";
import Card from "@mui/material/Card";
import CardContent from "@mui/material/CardContent";
import Typography from "@mui/material/Typography";
import Button from "@mui/material/Button";
import TextField from "@mui/material/TextField";
import Chip from "@mui/material/Chip";
import Tabs from "@mui/material/Tabs";
import Tab from "@mui/material/Tab";
import Alert from "@mui/material/Alert";
import CircularProgress from "@mui/material/CircularProgress";
import SendIcon from "@mui/icons-material/Send";
import FiberManualRecordIcon from "@mui/icons-material/FiberManualRecord";
import PersonAddAlt1OutlinedIcon from "@mui/icons-material/PersonAddAlt1Outlined";
import SupportAgentOutlinedIcon from "@mui/icons-material/SupportAgentOutlined";
import { tokens } from "../theme/tokens";
import { ticketApi, type Ticket, type TicketComment } from "../services/ticketApi";
import { employeeWebSocketService } from "../services/employeeWebSocketService";
import { useAuth } from "../auth/AuthProvider";

export function EmployeeTicketsPage() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const ticketIdParam = searchParams.get("ticketId");

  const [queueTab, setQueueTab] = useState<"ASSIGNED" | "UNASSIGNED">("ASSIGNED");
  const [myTickets, setMyTickets] = useState<Ticket[]>([]);
  const [unassignedTickets, setUnassignedTickets] = useState<Ticket[]>([]);
  const [selectedTicket, setSelectedTicket] = useState<Ticket | null>(null);
  const [comments, setComments] = useState<TicketComment[]>([]);
  const [newComment, setNewComment] = useState("");
  const [loading, setLoading] = useState(true);
  const [submittingComment, setSubmittingComment] = useState(false);
  const [claimingId, setClaimingId] = useState<number | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [wsConnected, setWsConnected] = useState(() => employeeWebSocketService.isConnected());

  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  const selectTicket = async (t: Ticket) => {
    setSelectedTicket(t);
    setActionError(null);
    setSearchParams({ ticketId: String(t.id) }, { replace: true });
    try {
      const comms = await ticketApi.getComments(t.id);
      setComments(Array.isArray(comms) ? comms : []);
      setTimeout(scrollToBottom, 80);
    } catch (err) {
      console.error("Error loading ticket comments:", err);
    }
  };

  const fetchAllQueues = async (autoSelectId?: number | null) => {
    try {
      const [assignedList, unassignedList] = await Promise.all([
        ticketApi.getMyTickets(),
        ticketApi.getUnassignedTickets().catch(() => [] as Ticket[]),
      ]);
      const assigned = Array.isArray(assignedList) ? assignedList : [];
      const unassigned = Array.isArray(unassignedList) ? unassignedList : [];
      setMyTickets(assigned);
      setUnassignedTickets(unassigned);

      const targetId = autoSelectId ?? (ticketIdParam ? Number(ticketIdParam) : null);
      if (targetId) {
        const matchAssigned = assigned.find((t) => t.id === targetId);
        if (matchAssigned) {
          setQueueTab("ASSIGNED");
          await selectTicket(matchAssigned);
          return;
        }
        const matchUnassigned = unassigned.find((t) => t.id === targetId);
        if (matchUnassigned) {
          setQueueTab("UNASSIGNED");
          await selectTicket(matchUnassigned);
          return;
        }
      }

      if (!selectedTicket) {
        if (assigned.length > 0) {
          setQueueTab("ASSIGNED");
          await selectTicket(assigned[0]);
        } else if (unassigned.length > 0) {
          setQueueTab("UNASSIGNED");
          await selectTicket(unassigned[0]);
        }
      }
    } catch (err) {
      console.error("Error loading tickets:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user) {
      employeeWebSocketService.connect(user.id, user.email);
    }
    fetchAllQueues();
    const unsubConn = employeeWebSocketService.onConnectionChange(setWsConnected);
    return () => {
      unsubConn();
    };
  }, [user?.id, user?.email]);

  useEffect(() => {
    if (ticketIdParam && (myTickets.length > 0 || unassignedTickets.length > 0)) {
      const id = Number(ticketIdParam);
      if (selectedTicket?.id === id) return;
      const inAssigned = myTickets.find((t) => t.id === id);
      if (inAssigned) {
        setQueueTab("ASSIGNED");
        selectTicket(inAssigned);
        return;
      }
      const inUnassigned = unassignedTickets.find((t) => t.id === id);
      if (inUnassigned) {
        setQueueTab("UNASSIGNED");
        selectTicket(inUnassigned);
      }
    }
  }, [ticketIdParam, myTickets, unassignedTickets]);

  // Real-time WebSocket sync for queues, assignments, and active ticket chat thread
  useEffect(() => {
    const unsubTicketSub = selectedTicket?.id
      ? employeeWebSocketService.subscribeTicket(selectedTicket.id)
      : () => {};

    const unsub = employeeWebSocketService.onTicketUpdate((data) => {
      Promise.all([
        ticketApi.getMyTickets().catch(() => myTickets),
        ticketApi.getUnassignedTickets().catch(() => unassignedTickets),
      ]).then(([assigned, unassigned]) => {
        if (Array.isArray(assigned)) setMyTickets(assigned);
        if (Array.isArray(unassigned)) setUnassignedTickets(unassigned);
      });

      const payload = data?.payload;
      const incomingId = data?.ticketId || payload?.ticketId || payload?.id;
      if (selectedTicket?.id && incomingId === selectedTicket.id) {
        if (payload && typeof payload.comment === "string") {
          setComments((prev) => (prev.some((c) => c.id === payload.id) ? prev : [...prev, payload]));
          setTimeout(scrollToBottom, 80);
        } else if (payload && payload.ticketNumber) {
          setSelectedTicket((prev) => (prev ? { ...prev, ...payload } : prev));
        } else {
          ticketApi
            .getComments(selectedTicket.id)
            .then((comms) => {
              setComments(comms);
              setTimeout(scrollToBottom, 80);
            })
            .catch(() => {});
        }
      }
    });

    return () => {
      unsubTicketSub();
      unsub();
    };
  }, [selectedTicket?.id]);

  const handleClaimTicket = async (ticket: Ticket, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (claimingId === ticket.id) return;

    setClaimingId(ticket.id);
    setActionError(null);
    try {
      const claimed = await ticketApi.claimTicket(ticket.id);
      setUnassignedTickets((prev) => prev.filter((t) => t.id !== ticket.id));
      setMyTickets((prev) => [claimed, ...prev.filter((t) => t.id !== claimed.id)]);
      setQueueTab("ASSIGNED");
      await selectTicket(claimed);
    } catch (err: any) {
      setActionError(err?.response?.data?.message || err?.message || "Could not claim this ticket. Another agent may have claimed it.");
      fetchAllQueues();
    } finally {
      setClaimingId(null);
    }
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTicket || !newComment.trim()) return;

    setSubmittingComment(true);
    setActionError(null);
    try {
      const authorName = user ? `${user.firstName || ""} ${user.lastName || ""}`.trim() || user.email : undefined;
      const added = await ticketApi.addComment(selectedTicket.id, newComment.trim(), authorName);
      if (added) {
        setComments((prev) => (prev.some((c) => c.id === added.id) ? prev : [...prev, added]));
      } else {
        const comms = await ticketApi.getComments(selectedTicket.id);
        setComments(comms);
      }
      setNewComment("");
      setTimeout(scrollToBottom, 80);
    } catch (err: any) {
      setActionError(err?.response?.data?.message || "Failed to send reply");
    } finally {
      setSubmittingComment(false);
    }
  };

  const handleUpdateStatus = async (status: string) => {
    if (!selectedTicket) return;
    try {
      const updated = await ticketApi.updateTicket(selectedTicket.id, { status });
      setSelectedTicket(updated);
      setMyTickets((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
    } catch (err) {
      console.error("Failed to update status:", err);
    }
  };

  if (loading) {
    return (
      <Box sx={{ display: "flex", justifyContent: "center", alignItems: "center", minHeight: "50vh" }}>
        <CircularProgress />
      </Box>
    );
  }

  const displayedList = queueTab === "ASSIGNED" ? myTickets : unassignedTickets;
  const isUnassignedSelected = selectedTicket && !selectedTicket.assignedToId;

  return (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 3 }}>
      <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: 1.5 }}>
        <Box>
          <Typography variant="h5" fontWeight={800} sx={{ color: tokens.colors.secondary[900] }}>
            Support Tickets &amp; Live Chat
          </Typography>
          <Typography variant="body2" sx={{ color: "#64748b" }}>
            Claim unassigned client chats, collaborate live, and resolve assigned tickets.
          </Typography>
        </Box>
        <Chip
          icon={
            <FiberManualRecordIcon
              sx={{
                fontSize: "9px !important",
                color: wsConnected ? "#10b981 !important" : "#f59e0b !important",
              }}
            />
          }
          label={wsConnected ? "Live WebSocket Connected" : "Connecting Live..."}
          size="small"
          sx={{
            fontWeight: 700,
            borderRadius: "6px",
            bgcolor: wsConnected ? "#ecfdf5" : "#fffbeb",
            color: wsConnected ? "#059669" : "#b45309",
          }}
        />
      </Box>

      {actionError && (
        <Alert severity="error" onClose={() => setActionError(null)} sx={{ borderRadius: "8px" }}>
          {actionError}
        </Alert>
      )}

      <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", md: "360px 1fr" }, gap: 3, alignItems: "start" }}>
        {/* Left Column: My Assigned + Unassigned Queue */}
        <Card sx={{ borderRadius: "12px", border: `1px solid ${tokens.colors.secondary[200]}` }}>
          <Box sx={{ borderBottom: "1px solid #f1f5f9", px: 1 }}>
            <Tabs
              value={queueTab}
              onChange={(_, v) => setQueueTab(v)}
              variant="fullWidth"
              sx={{
                minHeight: 42,
                "& .MuiTab-root": { minHeight: 42, textTransform: "none", fontWeight: 700, fontSize: "0.8rem" },
              }}
            >
              <Tab label={`Assigned (${myTickets.length})`} value="ASSIGNED" />
              <Tab label={`Unassigned (${unassignedTickets.length})`} value="UNASSIGNED" />
            </Tabs>
          </Box>

          <CardContent sx={{ p: 2, display: "flex", flexDirection: "column", gap: 1.25, maxHeight: 560, overflowY: "auto" }}>
            {displayedList.length === 0 ? (
              <Box sx={{ py: 5, textAlign: "center" }}>
                <SupportAgentOutlinedIcon sx={{ fontSize: 36, color: "#cbd5e1", mb: 1 }} />
                <Typography variant="body2" color="#64748b" fontWeight={600}>
                  {queueTab === "ASSIGNED"
                    ? "No tickets assigned to you yet."
                    : "No unassigned tickets in queue."}
                </Typography>
                {queueTab === "ASSIGNED" && unassignedTickets.length > 0 && (
                  <Button
                    size="small"
                    variant="outlined"
                    onClick={() => setQueueTab("UNASSIGNED")}
                    sx={{ mt: 1.5, textTransform: "none", fontWeight: 700, borderRadius: "8px" }}
                  >
                    View {unassignedTickets.length} Unassigned
                  </Button>
                )}
              </Box>
            ) : (
              displayedList.map((t) => {
                const isSelected = selectedTicket?.id === t.id;
                return (
                  <Box
                    key={t.id}
                    onClick={() => selectTicket(t)}
                    sx={{
                      p: 1.5,
                      borderRadius: "8px",
                      cursor: "pointer",
                      border: "1px solid",
                      borderColor: isSelected ? tokens.colors.primary[500] : "#f1f5f9",
                      bgcolor: isSelected ? "#eef2ff" : "#f8fafc",
                      "&:hover": { bgcolor: isSelected ? "#eef2ff" : "#f1f5f9" },
                    }}
                  >
                    <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", mb: 0.5 }}>
                      <Typography variant="caption" fontWeight={700} sx={{ color: tokens.colors.primary[700] }}>
                        {t.ticketNumber}
                      </Typography>
                      <Chip
                        label={t.status}
                        size="small"
                        color={t.status === "OPEN" ? "warning" : t.status === "RESOLVED" ? "success" : "default"}
                        sx={{ fontSize: "0.6875rem", height: 20, borderRadius: "4px" }}
                      />
                    </Box>
                    <Typography variant="body2" fontWeight={700} color="#0f172a" noWrap>
                      {t.title}
                    </Typography>
                    <Typography variant="caption" sx={{ color: "#64748b" }} noWrap display="block">
                      {t.customerName || t.createdBy || "Client"} • {t.priority}
                    </Typography>
                    {!t.assignedToId && (
                      <Button
                        size="small"
                        variant="contained"
                        fullWidth
                        startIcon={<PersonAddAlt1OutlinedIcon sx={{ fontSize: 15 }} />}
                        disabled={claimingId === t.id}
                        onClick={(e) => handleClaimTicket(t, e)}
                        sx={{
                          mt: 1,
                          borderRadius: "6px",
                          textTransform: "none",
                          fontWeight: 700,
                          fontSize: "0.75rem",
                          bgcolor: "#0f172a",
                          "&:hover": { bgcolor: "#1e293b" },
                        }}
                      >
                        {claimingId === t.id ? "Assigning..." : "Assign to Me"}
                      </Button>
                    )}
                  </Box>
                );
              })
            )}
          </CardContent>
        </Card>

        {/* Right Column: Ticket Details & Live Chat Thread */}
        {selectedTicket ? (
          <Card sx={{ borderRadius: "12px", border: `1px solid ${tokens.colors.secondary[200]}`, display: "flex", flexDirection: "column" }}>
            <Box
              sx={{
                p: 2.5,
                borderBottom: "1px solid #e2e8f0",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                flexWrap: "wrap",
                gap: 2,
              }}
            >
              <Box>
                <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap" }}>
                  <Chip label={selectedTicket.ticketNumber} size="small" sx={{ fontWeight: 700, borderRadius: "4px" }} />
                  <Chip
                    label={selectedTicket.priority}
                    size="small"
                    color={selectedTicket.priority === "HIGH" || selectedTicket.priority === "CRITICAL" ? "error" : "default"}
                    sx={{ borderRadius: "4px" }}
                  />
                  {selectedTicket.assignedToName ? (
                    <Chip
                      label={`Assigned: ${selectedTicket.assignedToName}`}
                      size="small"
                      sx={{ fontWeight: 700, bgcolor: "#ecfdf5", color: "#059669", borderRadius: "4px" }}
                    />
                  ) : (
                    <Chip
                      label="Unassigned"
                      size="small"
                      sx={{ fontWeight: 700, bgcolor: "#fffbeb", color: "#d97706", borderRadius: "4px" }}
                    />
                  )}
                </Box>
                <Typography variant="h6" fontWeight={800} sx={{ mt: 1 }}>
                  {selectedTicket.title}
                </Typography>
              </Box>

              <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap" }}>
                {isUnassignedSelected ? (
                  <Button
                    size="small"
                    variant="contained"
                    startIcon={<PersonAddAlt1OutlinedIcon />}
                    disabled={claimingId === selectedTicket.id}
                    onClick={() => handleClaimTicket(selectedTicket)}
                    sx={{ textTransform: "none", fontWeight: 700, borderRadius: "8px", bgcolor: "#0f172a", "&:hover": { bgcolor: "#1e293b" } }}
                  >
                    {claimingId === selectedTicket.id ? "Claiming..." : "Assign to Me"}
                  </Button>
                ) : (
                  <>
                    <Button
                      size="small"
                      variant={selectedTicket.status === "IN_PROGRESS" ? "contained" : "outlined"}
                      onClick={() => handleUpdateStatus("IN_PROGRESS")}
                      sx={{ textTransform: "none", fontSize: "0.75rem", borderRadius: "8px" }}
                    >
                      In Progress
                    </Button>
                    <Button
                      size="small"
                      color="success"
                      variant={selectedTicket.status === "RESOLVED" ? "contained" : "outlined"}
                      onClick={() => handleUpdateStatus("RESOLVED")}
                      sx={{ textTransform: "none", fontSize: "0.75rem", borderRadius: "8px" }}
                    >
                      Resolve
                    </Button>
                  </>
                )}
              </Box>
            </Box>

            {selectedTicket.description && (
              <Box sx={{ p: 2, bgcolor: "#f8fafc", borderBottom: "1px solid #e2e8f0" }}>
                <Typography variant="caption" fontWeight={700} sx={{ color: "#64748b", display: "block", mb: 0.5 }}>
                  INITIAL ISSUE DESCRIPTION
                </Typography>
                <Typography variant="body2">{selectedTicket.description}</Typography>
              </Box>
            )}

            <Box sx={{ p: 2.5, flex: 1, overflowY: "auto", display: "flex", flexDirection: "column", gap: 1.5, minHeight: 320, maxHeight: 460 }}>
              {comments.length === 0 ? (
                <Typography variant="body2" sx={{ color: "#94a3b8", textAlign: "center", my: "auto" }}>
                  No messages in conversation thread yet.
                </Typography>
              ) : (
                comments.map((c) => {
                  const fullName = `${user?.firstName || ""} ${user?.lastName || ""}`.trim();
                  const isMe =
                    (c.commentedBy && fullName && c.commentedBy.trim().toLowerCase() === fullName.toLowerCase()) ||
                    (c.commentedBy && user?.email && c.commentedBy.trim().toLowerCase() === user.email.toLowerCase());
                  return (
                    <Box
                      key={c.id}
                      sx={{
                        alignSelf: isMe ? "flex-end" : "flex-start",
                        maxWidth: "80%",
                        p: 1.5,
                        borderRadius: "8px",
                        bgcolor: isMe ? tokens.colors.primary[600] : "#f1f5f9",
                        color: isMe ? "#ffffff" : "#0f172a",
                      }}
                    >
                      <Typography variant="caption" fontWeight={700} sx={{ opacity: 0.8, display: "block" }}>
                        {c.commentedBy}
                      </Typography>
                      <Typography variant="body2" sx={{ mt: 0.5, whiteSpace: "pre-wrap" }}>
                        {c.comment}
                      </Typography>
                    </Box>
                  );
                })
              )}
              <div ref={messagesEndRef} />
            </Box>

            <Box component="form" onSubmit={handleAddComment} sx={{ p: 2, borderTop: "1px solid #e2e8f0", display: "flex", gap: 1 }}>
              <TextField
                placeholder={
                  isUnassignedSelected
                    ? "Assign ticket to yourself or send an immediate reply..."
                    : "Type reply to customer..."
                }
                size="small"
                fullWidth
                value={newComment}
                onChange={(e) => setNewComment(e.target.value)}
              />
              <Button
                type="submit"
                variant="contained"
                disabled={submittingComment || !newComment.trim()}
                sx={{ bgcolor: tokens.colors.primary[600], minWidth: 44, px: 2, borderRadius: "8px" }}
              >
                <SendIcon fontSize="small" />
              </Button>
            </Box>
          </Card>
        ) : (
          <Card sx={{ p: 5, textAlign: "center", borderRadius: "12px", border: `1px solid ${tokens.colors.secondary[200]}` }}>
            <SupportAgentOutlinedIcon sx={{ fontSize: 44, color: "#cbd5e1", mb: 1 }} />
            <Typography variant="subtitle1" fontWeight={700} color="#0f172a">
              Select a Ticket to View &amp; Chat
            </Typography>
            <Typography variant="body2" color="#64748b">
              Choose an assigned ticket or claim one from the Unassigned queue on the left.
            </Typography>
          </Card>
        )}
      </Box>
    </Box>
  );
}
