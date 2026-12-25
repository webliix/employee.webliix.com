const RAW_API_BASE_URL =
  (import.meta as any).env?.VITE_API_BASE_URL || "https://webliix-crm-backend.onrender.com";

export const apiConfig = {
  apiBaseUrl: RAW_API_BASE_URL.replace(/\/+$/, ""),
  getWebSocketUrl(path = "/ws/websocket"): string {
    const parsed = new URL(this.apiBaseUrl || window.location.origin, window.location.origin);
    const wsProto = parsed.protocol === "https:" ? "wss:" : "ws:";
    return `${wsProto}//${parsed.host}${path}`;
  },
};
