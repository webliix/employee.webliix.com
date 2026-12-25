import DOMPurify from "dompurify";

export function sanitizeHtmlContent(html?: string | null): string {
  if (!html) return "";
  return DOMPurify.sanitize(html, {
    FORBID_TAGS: ["script", "iframe", "object", "embed", "form", "base", "meta"],
    ALLOW_UNKNOWN_PROTOCOLS: false,
  });
}

export function sanitizeCss(css?: string | null): string {
  if (!css) return "";
  return css
    .replace(/<\/style/gi, "")
    .replace(/expression\s*\(/gi, "")
    .replace(/javascript\s*:/gi, "")
    .replace(/@import\b/gi, "");
}

export function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function sanitizeColorValue(color?: string | null, fallback = "#4f46e5"): string {
  if (!color) return fallback;
  const trimmed = color.trim();
  return /^#[0-9a-fA-F]{3,8}$|^(rgb|hsl)a?\([^)]+\)$/i.test(trimmed) ? trimmed : fallback;
}
