/**
 * Employee Portal WebSocket & STOMP Service
 * Connects to Webliix Spring Boot STOMP broker for real-time ticket assignments,
 * customer chat replies, and system notifications.
 */
import { apiConfig } from "../config/env";

type MessageHandler = (data: any) => void;
type ConnectionHandler = (connected: boolean) => void;

class EmployeeWebSocketService {
  private socket: WebSocket | null = null;
  private isConnectedFlag = false;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private reconnectAttempts = 0;

  private employeeId?: number;
  private employeeEmail?: string;

  private ticketListeners: Set<MessageHandler> = new Set();
  private notificationListeners: Set<MessageHandler> = new Set();
  private connectionListeners: Set<ConnectionHandler> = new Set();

  private subscriptionIdCounter = 0;
  private activeSubscriptions: Map<string, string> = new Map();
  private dynamicRefCounts: Map<string, number> = new Map();
  private dynamicSubIds: Map<string, string> = new Map();

  public connect(employeeId?: number, email?: string) {
    if (employeeId) this.employeeId = employeeId;
    if (email) this.employeeEmail = email.trim().toLowerCase();

    if (
      this.socket &&
      (this.socket.readyState === WebSocket.OPEN || this.socket.readyState === WebSocket.CONNECTING)
    ) {
      if (this.isConnectedFlag) {
        this.setupAllSubscriptions();
      }
      return;
    }

    try {
      const wsUrl = apiConfig.getWebSocketUrl();

      this.socket = new WebSocket(wsUrl);

      this.socket.onopen = () => {
        this.reconnectAttempts = 0;
        this.sendStompConnect();
      };

      this.socket.onmessage = (event) => {
        this.handleStompMessage(String(event.data || ""));
      };

      this.socket.onclose = () => {
        this.setConnected(false);
        this.clearHeartbeat();
        this.scheduleReconnect();
      };

      this.socket.onerror = () => {
        // onclose handles backoff reconnect
      };
    } catch {
      this.scheduleReconnect();
    }
  }

  public disconnect() {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.clearHeartbeat();
    this.activeSubscriptions.clear();
    this.dynamicSubIds.clear();
    this.setConnected(false);

    if (this.socket) {
      try {
        if (this.socket.readyState === WebSocket.OPEN) {
          this.socket.send("DISCONNECT\n\n\0");
        }
        this.socket.close();
      } catch {
        // ignore
      }
      this.socket = null;
    }
  }

  public isConnected(): boolean {
    return this.isConnectedFlag;
  }

  public onConnectionChange(cb: ConnectionHandler): () => void {
    this.connectionListeners.add(cb);
    cb(this.isConnectedFlag);
    return () => {
      this.connectionListeners.delete(cb);
    };
  }

  public onTicketUpdate(callback: MessageHandler): () => void {
    this.ticketListeners.add(callback);
    return () => {
      this.ticketListeners.delete(callback);
    };
  }

  public onNotification(callback: MessageHandler): () => void {
    this.notificationListeners.add(callback);
    return () => {
      this.notificationListeners.delete(callback);
    };
  }

  public subscribeTicket(ticketId: number): () => void {
    const dest = `/topic/tickets/${ticketId}`;
    const current = this.dynamicRefCounts.get(dest) || 0;
    this.dynamicRefCounts.set(dest, current + 1);
    if (current === 0 && this.isConnectedFlag) {
      this.sendDynamicSubscribe(dest);
    }
    return () => {
      const count = this.dynamicRefCounts.get(dest) || 0;
      if (count <= 1) {
        this.dynamicRefCounts.delete(dest);
        this.sendDynamicUnsubscribe(dest);
      } else {
        this.dynamicRefCounts.set(dest, count - 1);
      }
    };
  }

  private setConnected(val: boolean) {
    if (this.isConnectedFlag === val) return;
    this.isConnectedFlag = val;
    this.connectionListeners.forEach((cb) => {
      try {
        cb(val);
      } catch {
        // ignore
      }
    });
  }

  private sendStompConnect() {
    if (!this.socket || this.socket.readyState !== WebSocket.OPEN) return;
    const token = localStorage.getItem("employee_token");
    if (!token) {
      this.disconnect();
      return;
    }
    const connectFrame = `CONNECT\naccept-version:1.1,1.2\nheart-beat:15000,15000\nAuthorization:Bearer ${token}\nx-portal:EMPLOYEE\n\n\0`;
    this.socket.send(connectFrame);
  }

  private subscribe(destination: string) {
    if (!this.socket || this.socket.readyState !== WebSocket.OPEN || !this.isConnectedFlag) return;
    if (this.activeSubscriptions.has(destination)) return;

    const subId = `sub-${this.subscriptionIdCounter++}`;
    this.activeSubscriptions.set(destination, subId);

    const subFrame = `SUBSCRIBE\nid:${subId}\ndestination:${destination}\nack:auto\nx-portal:EMPLOYEE\n\n\0`;
    this.socket.send(subFrame);
  }

  private sendDynamicSubscribe(dest: string) {
    if (!this.socket || this.socket.readyState !== WebSocket.OPEN || !this.isConnectedFlag) return;
    if (this.dynamicSubIds.has(dest)) return;
    const subId = `dyn-${this.subscriptionIdCounter++}`;
    this.dynamicSubIds.set(dest, subId);
    this.socket.send(`SUBSCRIBE\nid:${subId}\ndestination:${dest}\nack:auto\nx-portal:EMPLOYEE\n\n\0`);
  }

  private sendDynamicUnsubscribe(dest: string) {
    const subId = this.dynamicSubIds.get(dest);
    if (!subId) return;
    this.dynamicSubIds.delete(dest);
    if (this.socket && this.socket.readyState === WebSocket.OPEN) {
      try {
        this.socket.send(`UNSUBSCRIBE\nid:${subId}\n\n\0`);
      } catch {
        // ignore
      }
    }
  }

  private setupAllSubscriptions() {
    this.activeSubscriptions.clear();
    this.subscribe("/topic/tickets");
    this.subscribe("/topic/notifications");

    if (this.employeeId) {
      this.subscribe(`/topic/employee/${this.employeeId}/tickets`);
      this.subscribe(`/topic/notifications/${this.employeeId}`);
    }

    if (this.employeeEmail) {
      const cleanEmail = this.employeeEmail.trim().toLowerCase();
      this.subscribe(`/topic/employee/${cleanEmail}/tickets`);
      this.subscribe(`/topic/notifications/${cleanEmail}`);
    }

    this.dynamicSubIds.clear();
    for (const dest of this.dynamicRefCounts.keys()) {
      this.sendDynamicSubscribe(dest);
    }
  }

  private handleStompMessage(rawData: string) {
    if (!rawData || rawData === "\n" || rawData === "\r\n") return;

    const frames = rawData.split("\0");
    for (const frame of frames) {
      const trimmed = frame.replace(/^[\r\n]+/, "");
      if (!trimmed) continue;

      if (trimmed.startsWith("CONNECTED")) {
        this.setConnected(true);
        this.startHeartbeat();
        this.setupAllSubscriptions();
        continue;
      }

      if (trimmed.startsWith("MESSAGE")) {
        const bodyIdx = trimmed.indexOf("\n\n");
        const altBodyIdx = trimmed.indexOf("\r\n\r\n");
        const headerBlock =
          bodyIdx !== -1 ? trimmed.slice(0, bodyIdx) : altBodyIdx !== -1 ? trimmed.slice(0, altBodyIdx) : trimmed;
        const body =
          bodyIdx !== -1
            ? trimmed.slice(bodyIdx + 2).trim()
            : altBodyIdx !== -1
            ? trimmed.slice(altBodyIdx + 4).trim()
            : "";

        let parsed: any = null;
        try {
          parsed = body ? JSON.parse(body) : {};
        } catch {
          parsed = { raw: body };
        }

        const isTicketMessage =
          headerBlock.includes("/topic/tickets") ||
          headerBlock.includes("/tickets") ||
          parsed?.ticketId !== undefined ||
          parsed?.ticketNumber !== undefined;

        if (isTicketMessage) {
          this.ticketListeners.forEach((fn) => {
            try {
              fn(parsed);
            } catch {
              // ignore
            }
          });
        }

        if (headerBlock.includes("/topic/notifications") || !isTicketMessage) {
          this.notificationListeners.forEach((fn) => {
            try {
              fn(parsed);
            } catch {
              // ignore
            }
          });
        }
      }
    }
  }

  private startHeartbeat() {
    this.clearHeartbeat();
    this.heartbeatTimer = setInterval(() => {
      if (this.socket && this.socket.readyState === WebSocket.OPEN) {
        try {
          this.socket.send("\n");
        } catch {
          // ignore
        }
      }
    }, 15000);
  }

  private clearHeartbeat() {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  private scheduleReconnect() {
    if (this.reconnectTimer || (!this.employeeId && !this.employeeEmail)) return;
    const delay = Math.min(3000 * Math.pow(2, this.reconnectAttempts), 15000);
    this.reconnectAttempts = Math.min(this.reconnectAttempts + 1, 4);
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      if (!this.isConnectedFlag) {
        this.connect(this.employeeId, this.employeeEmail);
      }
    }, delay);
  }
}

export const employeeWebSocketService = new EmployeeWebSocketService();
