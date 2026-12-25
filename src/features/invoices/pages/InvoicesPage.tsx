import React, { useState, useEffect } from "react";
import Box from "@mui/material/Box";
import Card from "@mui/material/Card";
import Typography from "@mui/material/Typography";
import Button from "@mui/material/Button";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import TablePagination from "@mui/material/TablePagination";
import Chip from "@mui/material/Chip";
import Alert from "@mui/material/Alert";
import Dialog from "@mui/material/Dialog";
import DialogTitle from "@mui/material/DialogTitle";
import DialogContent from "@mui/material/DialogContent";
import DialogActions from "@mui/material/DialogActions";
import Divider from "@mui/material/Divider";
import CircularProgress from "@mui/material/CircularProgress";
import SendOutlinedIcon from "@mui/icons-material/SendOutlined";
import FileDownloadOutlinedIcon from "@mui/icons-material/FileDownloadOutlined";
import VisibilityOutlinedIcon from "@mui/icons-material/VisibilityOutlined";
import PrintOutlinedIcon from "@mui/icons-material/PrintOutlined";
import ReceiptLongOutlinedIcon from "@mui/icons-material/ReceiptLongOutlined";
import { http } from "../../../services/http";
import { tokens } from "../../../theme/tokens";
import { Can } from "../../../components/Can";
import { formatPortalCurrency } from "../../../utils/currency";

export interface InvoiceLineItem {
  id?: number;
  itemName?: string;
  description?: string;
  quantity?: number;
  unitPrice?: number;
  totalPrice?: number;
}

export interface InvoiceItem {
  id: number;
  invoiceNumber: string;
  customerId?: number;
  customerName?: string;
  customerCompanyName?: string;
  customerEmail?: string;
  customerAddress?: string;
  customerCountry?: string;
  projectId?: number;
  projectName?: string;
  projectCode?: string;
  projectStatus?: string;
  projectBudget?: number;
  issueDate?: string;
  dueDate?: string;
  subtotal?: number;
  taxAmount?: number;
  discountAmount?: number;
  totalAmount?: number;
  paidAmount?: number;
  pendingAmount?: number;
  currency?: string;
  exchangeRateToInr?: number;
  exchangeRateDate?: string;
  inrTotalAmount?: number;
  status: string;
  notes?: string;
  items?: InvoiceLineItem[];
  project?: {
    projectName?: string;
    projectCode?: string;
    status?: string;
    budget?: number;
    currency?: string;
  };
}

interface InvoiceTemplateConfig {
  companyName?: string;
  companyTagline?: string;
  logoUrl?: string;
  companyAddress?: string;
  companyEmail?: string;
  companyPhone?: string;
  companyWebsite?: string;
  taxLabel?: string;
  taxRegistrationNumber?: string;
  accentColor?: string;
  titleText?: string;
  headerNote?: string;
  billToLabel?: string;
  shipToLabel?: string;
  deliveryMethodText?: string;
  paymentTermsText?: string;
  paymentInstructions?: string;
  termsAndConditions?: string;
  thankYouMessage?: string;
  signatoryName?: string;
  footerText?: string;
  showExchangeRateNote?: boolean;
  useCustomHtml?: boolean;
  customHtmlBody?: string;
  customCss?: string;
}

const CURRENCY_SYMBOLS: Record<string, string> = {
  INR: "₹",
  USD: "$",
  EUR: "€",
  GBP: "£",
  AED: "AED ",
  AUD: "A$",
  CAD: "CA$",
  SGD: "S$",
};

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function sanitizeHtml(html: string): string {
  return html
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, "")
    .replace(/<\/?(?:iframe|object|embed|form)[^>]*>/gi, "")
    .replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/javascript:/gi, "");
}

function resolveEmployeeInvoiceTemplate(
  raw: string | undefined,
  inv: InvoiceItem,
  tpl: InvoiceTemplateConfig | null,
  htmlMode = false
): string {
  if (!raw) return "";
  const esc = (v: string) => (htmlMode ? escapeHtml(v) : v);
  const cur = (inv.currency || inv.project?.currency || "INR").toUpperCase().trim();
  const sym = CURRENCY_SYMBOLS[cur] || `${cur} `;
  const fmt = (v?: number | null) => formatPortalCurrency(v ?? 0, cur);
  const accent = tpl?.accentColor || "#0f172a";
  const pendingVal = inv.pendingAmount ?? Math.max(0, (inv.totalAmount || 0) - (inv.paidAmount || 0));
  const projectName = inv.projectName || inv.project?.projectName || "Engineering Services";
  const projectCode = inv.projectCode || inv.project?.projectCode || "";
  const issueDate = inv.issueDate ? new Date(inv.issueDate).toLocaleDateString("en-GB") : new Date().toLocaleDateString("en-GB");
  const dueDate = inv.dueDate ? new Date(inv.dueDate).toLocaleDateString("en-GB") : "Upon Receipt";
  const fxRate = inv.exchangeRateToInr ? Number(inv.exchangeRateToInr).toFixed(2) : "1.00";
  const inrTotal =
    inv.inrTotalAmount ??
    (cur === "INR" ? inv.totalAmount || 0 : Number(inv.totalAmount || 0) * Number(inv.exchangeRateToInr || 1));

  const itemsRowsHtml =
    inv.items && inv.items.length > 0
      ? inv.items
          .map((item, idx) => {
            const lineTotal = item.totalPrice ?? (item.quantity || 1) * (item.unitPrice || 0);
            return `<tr>
              <td>${item.quantity || 1}</td>
              <td>${idx + 1}</td>
              <td><strong>${escapeHtml(item.itemName || "Deliverable")}</strong>${
                item.description ? `<div style="font-size:11px;color:#64748b;margin-top:2px;">${escapeHtml(item.description)}</div>` : ""
              }</td>
              <td class="text-right">${escapeHtml(fmt(item.unitPrice || 0))}</td>
              <td class="text-right"><strong>${escapeHtml(fmt(lineTotal))}</strong></td>
            </tr>`;
          })
          .join("\n")
      : `<tr>
          <td>1</td>
          <td>01</td>
          <td><strong>${escapeHtml(projectName)}</strong></td>
          <td class="text-right">${escapeHtml(fmt(inv.subtotal || inv.totalAmount || 0))}</td>
          <td class="text-right"><strong>${escapeHtml(fmt(inv.totalAmount || 0))}</strong></td>
        </tr>`;

  const fxNoteHtml =
    tpl?.showExchangeRateNote !== false && cur !== "INR" && Number(inv.exchangeRateToInr || 1) > 1
      ? `<div style="margin-top:10px;padding:8px 12px;border-radius:6px;background:#eff6ff;border:1px solid #bfdbfe;color:#1e40af;font-size:11.5px;font-weight:700;">
          FX Record (${escapeHtml(inv.exchangeRateDate || "Snapshot")}): 1 ${escapeHtml(cur)} = ${escapeHtml(formatPortalCurrency(inv.exchangeRateToInr, "INR"))} • CRM INR Equivalent: ${escapeHtml(formatPortalCurrency(inrTotal, "INR"))}
        </div>`
      : "";

  const statusText = (inv.status || "DRAFT").toUpperCase();
  const statusBg = statusText === "PAID" ? "#dcfce7" : statusText === "OVERDUE" ? "#fee2e2" : "#fef3c7";
  const statusFg = statusText === "PAID" ? "#15803d" : statusText === "OVERDUE" ? "#b91c1c" : "#b45309";
  const statusBadgeHtml = `<span style="display:inline-block;padding:2px 8px;border-radius:4px;font-size:11px;font-weight:800;background:${statusBg};color:${statusFg};">${escapeHtml(statusText)}</span>`;

  const resolveInner = (s?: string) => {
    if (!s) return "";
    return s
      .split("{{INVOICE_NUMBER}}").join(inv.invoiceNumber || `INV-${inv.id}`)
      .split("{{PROJECT_NAME}}").join(projectName)
      .split("{{PROJECT_CODE}}").join(projectCode)
      .split("{{CURRENCY}}").join(cur)
      .split("{{CURRENCY_SYMBOL}}").join(sym)
      .split("{{COMPANY_EMAIL}}").join(tpl?.companyEmail || "contact@webliix.com")
      .split("{{COMPANY_PHONE}}").join(tpl?.companyPhone || "+91 93101 81569")
      .split("{{COMPANY_WEBSITE}}").join(tpl?.companyWebsite || "https://webliix.com")
      .split("{{COMPANY_ADDRESS}}").join(tpl?.companyAddress || "")
      .split("{{COMPANY_NAME}}").join(tpl?.companyName || "Webliix Hub")
      .split("{{CUSTOMER_COMPANY}}").join(inv.customerCompanyName || inv.customerName || "Enterprise Client")
      .split("{{CUSTOMER_NAME}}").join(inv.customerName || inv.customerCompanyName || "Authorized Signatory")
      .split("{{TOTAL_AMOUNT}}").join(fmt(inv.totalAmount || 0))
      .split("{{PAID_AMOUNT}}").join(fmt(inv.paidAmount || 0))
      .split("{{PENDING_AMOUNT}}").join(fmt(pendingVal))
      .split("{{EXCHANGE_RATE}}").join(fxRate)
      .split("{{INR_TOTAL_AMOUNT}}").join(formatPortalCurrency(inrTotal, "INR"))
      .split("{{ISSUE_DATE}}").join(issueDate)
      .split("{{DUE_DATE}}").join(dueDate);
  };

  const map: Record<string, string> = {
    "{{COMPANY_NAME}}": esc(tpl?.companyName || "Webliix Hub"),
    "{{COMPANY_TAGLINE}}": esc(tpl?.companyTagline || ""),
    "{{COMPANY_LOGO_URL}}": esc(tpl?.logoUrl || "https://res.cloudinary.com/vhth8clt/image/upload/v1788210409/logo.png"),
    "{{COMPANY_ADDRESS}}": esc(tpl?.companyAddress || ""),
    "{{COMPANY_EMAIL}}": esc(tpl?.companyEmail || "contact@webliix.com"),
    "{{COMPANY_PHONE}}": esc(tpl?.companyPhone || "+91 93101 81569"),
    "{{COMPANY_WEBSITE}}": esc(tpl?.companyWebsite || "https://webliix.com"),
    "{{TAX_LABEL}}": esc(tpl?.taxLabel || "Tax ID"),
    "{{TAX_NUMBER}}": esc(tpl?.taxRegistrationNumber || ""),
    "{{ACCENT_COLOR}}": accent,
    "{{INVOICE_NUMBER}}": esc(inv.invoiceNumber || `INV-${inv.id}`),
    "{{INVOICE_STATUS}}": esc(inv.status || "DRAFT"),
    "{{PROJECT_NAME}}": esc(projectName),
    "{{PROJECT_CODE}}": esc(projectCode),
    "{{PROJECT_STATUS}}": esc(inv.projectStatus || inv.project?.status || "ACTIVE"),
    "{{PROJECT_BUDGET}}": esc(
      (inv.projectBudget ?? inv.project?.budget) != null
        ? fmt(inv.projectBudget ?? inv.project?.budget)
        : fmt(inv.totalAmount)
    ),
    "{{CUSTOMER_COMPANY}}": esc(inv.customerCompanyName || inv.customerName || "Enterprise Client"),
    "{{CUSTOMER_NAME}}": esc(inv.customerName || inv.customerCompanyName || "Authorized Signatory"),
    "{{CUSTOMER_EMAIL}}": esc(inv.customerEmail || ""),
    "{{CUSTOMER_ADDRESS}}": esc(inv.customerAddress || inv.customerCountry || ""),
    "{{CUSTOMER_COUNTRY}}": esc(inv.customerCountry || (cur === "INR" ? "India" : "Global")),
    "{{CUSTOMER_ID}}": esc(String(inv.customerId || inv.id)),
    "{{CURRENCY}}": esc(cur),
    "{{CURRENCY_SYMBOL}}": esc(sym),
    "{{SUBTOTAL_AMOUNT}}": esc(fmt(inv.subtotal || inv.totalAmount || 0)),
    "{{TAX_AMOUNT}}": esc(fmt(inv.taxAmount || 0)),
    "{{DISCOUNT_AMOUNT}}": esc(fmt(inv.discountAmount || 0)),
    "{{TOTAL_AMOUNT}}": esc(fmt(inv.totalAmount)),
    "{{PAID_AMOUNT}}": esc(fmt(inv.paidAmount)),
    "{{PENDING_AMOUNT}}": esc(fmt(pendingVal)),
    "{{EXCHANGE_RATE}}": esc(fxRate),
    "{{EXCHANGE_RATE_DATE}}": esc(inv.exchangeRateDate || issueDate),
    "{{INR_TOTAL_AMOUNT}}": esc(formatPortalCurrency(inrTotal, "INR")),
    "{{ISSUE_DATE}}": esc(issueDate),
    "{{DUE_DATE}}": esc(dueDate),
    "{{BILL_TO_LABEL}}": esc(tpl?.billToLabel || "Bill to:"),
    "{{SHIP_TO_LABEL}}": esc(tpl?.shipToLabel || "Project & Delivery:"),
    "{{DELIVERY_METHOD}}": esc(tpl?.deliveryMethodText || "Digital Delivery / Remote Deployment"),
    "{{PAYMENT_TERMS}}": esc(resolveInner(tpl?.paymentTermsText || "Contractual Schedule ({{CURRENCY}})")),
    "{{HEADER_NOTE}}": esc(resolveInner(tpl?.headerNote || "")),
    "{{PAYMENT_INSTRUCTIONS}}": esc(resolveInner(tpl?.paymentInstructions || inv.notes || "")),
    "{{TERMS_AND_CONDITIONS}}": esc(resolveInner(tpl?.termsAndConditions || "")),
    "{{THANK_YOU_MESSAGE}}": esc(resolveInner(tpl?.thankYouMessage || "Thank you for your business!")),
    "{{SIGNATORY_NAME}}": esc(resolveInner(tpl?.signatoryName || "")),
    "{{FOOTER_TEXT}}": esc(resolveInner(tpl?.footerText || "")),
    "{{NOTES}}": esc(inv.notes || ""),
    "{{ITEMS_ROWS_HTML}}": itemsRowsHtml,
    "{{FX_NOTE_HTML}}": fxNoteHtml,
    "{{STATUS_BADGE_HTML}}": statusBadgeHtml,
  };

  let text = raw;
  Object.entries(map).forEach(([k, v]) => {
    text = text.split(k).join(v);
  });
  return text;
}

export function InvoicesPage() {
  const [invoices, setInvoices] = useState<InvoiceItem[]>([]);
  const [template, setTemplate] = useState<InvoiceTemplateConfig | null>(null);
  const [previewInvoice, setPreviewInvoice] = useState<InvoiceItem | null>(null);
  const [loadingDetails, setLoadingDetails] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(10);
  const [totalElements, setTotalElements] = useState(0);
  const [statusFilter, setStatusFilter] = useState("ALL");

  const fetchInvoices = async () => {
    setLoading(true);
    setError(null);
    try {
      const params: any = { page, size: rowsPerPage };
      if (statusFilter !== "ALL") params.status = statusFilter;
      const [invRes, tplRes] = await Promise.allSettled([
        http.get("/api/v1/invoices", { params }),
        http.get("/api/v1/invoices/template"),
      ]);
      if (invRes.status === "fulfilled") {
        const data = invRes.value.data?.data;
        if (data?.content) {
          setInvoices(data.content);
          setTotalElements(data.totalElements || 0);
        } else if (Array.isArray(data)) {
          setInvoices(data);
          setTotalElements(data.length);
        } else {
          setInvoices([]);
          setTotalElements(0);
        }
      } else {
        throw invRes.reason;
      }
      if (tplRes.status === "fulfilled" && tplRes.value.data?.data) {
        setTemplate(tplRes.value.data.data);
      }
    } catch (err: any) {
      setError(err?.response?.data?.message || "Failed to load invoices");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchInvoices();
  }, [page, rowsPerPage, statusFilter]);

  const handleOpenPreview = async (inv: InvoiceItem) => {
    setPreviewInvoice(inv);
    setLoadingDetails(true);
    try {
      const res = await http.get(`/api/v1/invoices/${inv.id}`);
      if (res.data?.data) {
        setPreviewInvoice(res.data.data);
      }
    } catch {
      // Keep row data
    } finally {
      setLoadingDetails(false);
    }
  };

  const handleSendInvoice = async (id: number) => {
    try {
      await http.put(`/api/v1/invoices/${id}`, { status: "SENT" });
      fetchInvoices();
    } catch (err: any) {
      setError(err?.response?.data?.message || "Failed to update invoice status");
    }
  };

  const handleExportCsv = () => {
    const header = "Invoice #,Customer,Issue Date,Due Date,Total,Currency,Status\n";
    const rows = invoices
      .map((inv) =>
        `"${inv.invoiceNumber || `INV-${inv.id}`}","${inv.customerName || "Client"}","${inv.issueDate || ""}","${inv.dueDate || ""}",${inv.totalAmount || 0},"${inv.currency || "INR"}","${inv.status}"`
      )
      .join("\n");
    const blob = new Blob([header + rows], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `webliix-invoices-${new Date().toISOString().split("T")[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const getStatusChip = (status: string) => {
    switch (status) {
      case "PAID":
        return <Chip label="Paid" size="small" color="success" sx={{ fontWeight: 700 }} />;
      case "SENT":
        return <Chip label="Sent" size="small" color="primary" sx={{ fontWeight: 700 }} />;
      case "OVERDUE":
        return <Chip label="Overdue" size="small" color="error" sx={{ fontWeight: 700 }} />;
      default:
        return <Chip label={status || "Draft"} size="small" sx={{ fontWeight: 700 }} />;
    }
  };

  return (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 3 }}>
      <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 2 }}>
        <Box>
          <Typography variant="h5" fontWeight={800} sx={{ color: tokens.colors.secondary[900] }}>
            Invoices &amp; Client Billing
          </Typography>
          <Typography variant="body2" sx={{ color: "#64748b" }}>
            Generate deliverables-based invoices, monitor collection status, and preview official statements
          </Typography>
        </Box>
        <Box sx={{ display: "flex", gap: 1.5, flexWrap: "wrap" }}>
          <Can permission="INVOICES_EXPORT">
            <Button
              variant="outlined"
              startIcon={<FileDownloadOutlinedIcon />}
              onClick={handleExportCsv}
              disabled={invoices.length === 0}
              sx={{ textTransform: "none", fontWeight: 700, borderRadius: `${tokens.borderRadius.md}px` }}
            >
              Export
            </Button>
          </Can>
        </Box>
      </Box>

      <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap" }}>
        {["ALL", "DRAFT", "SENT", "PAID", "OVERDUE"].map((st) => (
          <Button
            key={st}
            size="small"
            variant={statusFilter === st ? "contained" : "outlined"}
            onClick={() => { setStatusFilter(st); setPage(0); }}
            sx={{ borderRadius: "20px", textTransform: "none", fontWeight: 600, fontSize: "0.8125rem", px: 2 }}
          >
            {st === "ALL" ? "All Invoices" : st.charAt(0) + st.slice(1).toLowerCase()}
          </Button>
        ))}
      </Box>

      {error && <Alert severity="error">{error}</Alert>}

      <Card sx={{ borderRadius: `${tokens.borderRadius.lg}px`, boxShadow: tokens.shadows.sm, overflow: "hidden" }}>
        <TableContainer sx={{ width: "100%", overflowX: "auto" }}>
          <Table sx={{ minWidth: 700 }}>
            <TableHead sx={{ bgcolor: "#f8fafc" }}>
              <TableRow>
                <TableCell sx={{ fontWeight: 700, color: "#475569" }}>Invoice #</TableCell>
                <TableCell sx={{ fontWeight: 700, color: "#475569" }}>Client</TableCell>
                <TableCell sx={{ fontWeight: 700, color: "#475569" }}>Issue Date</TableCell>
                <TableCell sx={{ fontWeight: 700, color: "#475569" }}>Due Date</TableCell>
                <TableCell sx={{ fontWeight: 700, color: "#475569" }}>Total</TableCell>
                <TableCell sx={{ fontWeight: 700, color: "#475569" }}>Status</TableCell>
                <TableCell sx={{ fontWeight: 700, color: "#475569", textAlign: "right" }}>Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={7} sx={{ textAlign: "center", py: 4 }}>
                    <CircularProgress size={28} />
                  </TableCell>
                </TableRow>
              ) : invoices.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} sx={{ textAlign: "center", py: 4, color: "#94a3b8" }}>
                    No invoices found
                  </TableCell>
                </TableRow>
              ) : (
                invoices.map((inv) => (
                  <TableRow key={inv.id} hover>
                    <TableCell sx={{ fontWeight: 700, color: tokens.colors.primary[700] }}>
                      {inv.invoiceNumber || `INV-${inv.id}`}
                    </TableCell>
                    <TableCell>{inv.customerCompanyName || inv.customerName || "Enterprise Client"}</TableCell>
                    <TableCell>{inv.issueDate ? new Date(inv.issueDate).toLocaleDateString() : "-"}</TableCell>
                    <TableCell>{inv.dueDate ? new Date(inv.dueDate).toLocaleDateString() : "-"}</TableCell>
                    <TableCell sx={{ fontWeight: 800 }}>
                      {formatPortalCurrency(inv.totalAmount || 0, inv.currency || "INR")}
                    </TableCell>
                    <TableCell>{getStatusChip(inv.status)}</TableCell>
                    <TableCell sx={{ textAlign: "right" }}>
                      <Box sx={{ display: "inline-flex", gap: 1, justifyContent: "flex-end" }}>
                        <Button
                          size="small"
                          variant="outlined"
                          startIcon={<VisibilityOutlinedIcon />}
                          onClick={() => handleOpenPreview(inv)}
                          sx={{ textTransform: "none", fontWeight: 700 }}
                        >
                          View / Print
                        </Button>
                        <Can permission="INVOICES_SEND">
                          {inv.status !== "PAID" && (
                            <Button
                              size="small"
                              variant="outlined"
                              startIcon={<SendOutlinedIcon />}
                              onClick={() => handleSendInvoice(inv.id)}
                              sx={{ textTransform: "none", fontWeight: 700 }}
                            >
                              Send
                            </Button>
                          )}
                        </Can>
                      </Box>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </TableContainer>
        <TablePagination
          component="div"
          count={totalElements}
          page={page}
          onPageChange={(_, newPage) => setPage(newPage)}
          rowsPerPage={rowsPerPage}
          onRowsPerPageChange={(e) => {
            setRowsPerPage(parseInt(e.target.value, 10));
            setPage(0);
          }}
        />
      </Card>

      {/* Official CRM Invoice Format Viewer & Print Dialog */}
      <Dialog
        open={Boolean(previewInvoice)}
        onClose={() => setPreviewInvoice(null)}
        maxWidth="md"
        fullWidth
        PaperProps={{
          sx: {
            borderRadius: `${tokens.borderRadius.lg}px`,
            "@media print": { boxShadow: "none", margin: 0, maxWidth: "100%", width: "100%" },
          },
        }}
      >
        <DialogTitle
          sx={{
            p: 2.5,
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            borderBottom: "1px solid #e2e8f0",
            "@media print": { display: "none" },
          }}
        >
          <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
            <ReceiptLongOutlinedIcon color="primary" />
            <Typography variant="h6" fontWeight={800}>
              Invoice Statement — {previewInvoice?.invoiceNumber}
            </Typography>
          </Box>
          <Box sx={{ display: "flex", gap: 1 }}>
            <Button
              variant="contained"
              startIcon={<PrintOutlinedIcon />}
              onClick={() => window.print()}
              sx={{ fontWeight: 700, textTransform: "none" }}
            >
              Print / Save PDF
            </Button>
            <Button onClick={() => setPreviewInvoice(null)} sx={{ textTransform: "none" }}>
              Close
            </Button>
          </Box>
        </DialogTitle>

        <DialogContent sx={{ p: { xs: 2.5, sm: 4 } }}>
          {loadingDetails ? (
            <Box sx={{ display: "flex", justifyContent: "center", py: 6 }}>
              <CircularProgress />
            </Box>
          ) : previewInvoice ? (
            template?.useCustomHtml && template?.customHtmlBody?.trim() ? (
              <Box sx={{ bgcolor: "#ffffff" }}>
                {template.customCss && (
                  <style>
                    {`.webliix-emp-invoice-scope {\n${resolveEmployeeInvoiceTemplate(
                      template.customCss.replace(/<\/style>/gi, ""),
                      previewInvoice,
                      template,
                      false
                    )}\n}`}
                  </style>
                )}
                <div
                  className="webliix-emp-invoice-scope"
                  dangerouslySetInnerHTML={{
                    __html: sanitizeHtml(
                      resolveEmployeeInvoiceTemplate(template.customHtmlBody, previewInvoice, template, true)
                    ),
                  }}
                />
              </Box>
            ) : (
              <Box sx={{ display: "flex", flexDirection: "column", gap: 2.5 }}>
                <Box sx={{ display: "flex", justifyContent: "space-between", pb: 1.5, borderBottom: `2px solid ${template?.accentColor || "#0f172a"}` }}>
                  <Box>
                    <Typography variant="subtitle1" fontWeight={900} color={template?.accentColor || "#0f172a"}>
                      {template?.companyName || "Webliix Hub"}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">{template?.companyEmail || "contact@webliix.com"}</Typography>
                  </Box>
                  <Box sx={{ textAlign: "right" }}>
                    <Typography variant="subtitle2" fontWeight={800}>INVOICE #{previewInvoice.invoiceNumber}</Typography>
                    <Typography variant="caption" color="text.secondary">
                      CURRENCY: {(previewInvoice.currency || "INR").toUpperCase()}
                    </Typography>
                  </Box>
                </Box>
                <Divider />
                <Box sx={{ display: "flex", justifyContent: "space-between" }}>
                  <Typography variant="body1" fontWeight={800}>Total:</Typography>
                  <Typography variant="h6" fontWeight={900} color="primary.main">
                    {formatPortalCurrency(previewInvoice.totalAmount || 0, previewInvoice.currency || "INR")}
                  </Typography>
                </Box>
              </Box>
            )
          ) : null}
        </DialogContent>
        <DialogActions sx={{ p: 2, "@media print": { display: "none" } }}>
          <Button onClick={() => setPreviewInvoice(null)}>Close</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
