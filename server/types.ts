export type MessageRole = "user" | "assistant";
export type MessageStatus = "complete" | "streaming" | "stopped" | "error";

export interface UsageMetrics {
  tokensGenerated: number;
  generationLatencyMs: number;
  timeToFirstTokenMs: number | null;
  startedAt: string;
  completedAt: string | null;
}

export interface ChatMessage {
  id: string;
  role: MessageRole;
  content: string;
  createdAt: string;
  status: MessageStatus;
  parentUserMessageId?: string;
  targetText?: string;
  metrics?: UsageMetrics;
}

export interface StreamEvent<T = unknown> {
  id: number;
  type: "snapshot" | "token" | "metrics" | "done" | "stopped" | "summary" | "error";
  data: T;
  createdAt: string;
}

export interface Conversation {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  userId: string;
  messages: ChatMessage[];
  events: StreamEvent[];
  summary: string;
  summaryStatus: "idle" | "queued" | "ready";
  persona?: string;
}

export interface StoreShape {
  conversations: Record<string, Conversation>;
}

export interface ConversationSnapshot {
  conversation: Omit<Conversation, "events">;
}
