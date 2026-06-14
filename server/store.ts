import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { Conversation, StoreShape, StreamEvent } from "./types.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.resolve(__dirname, "../data");
const dataFile = path.join(dataDir, "store.json");

const emptyStore = (): StoreShape => ({ conversations: {} });

class ChatStore {
  private data: StoreShape = emptyStore();
  private saveTimer: NodeJS.Timeout | null = null;

  constructor() {
    this.load();
  }

  private load() {
    if (!fs.existsSync(dataFile)) {
      fs.mkdirSync(dataDir, { recursive: true });
      this.data = emptyStore();
      this.flush();
      return;
    }

    try {
      const raw = fs.readFileSync(dataFile, "utf8");
      this.data = raw.trim() ? JSON.parse(raw) : emptyStore();
    } catch {
      this.data = emptyStore();
    }
  }

  private scheduleSave() {
    if (this.saveTimer) {
      clearTimeout(this.saveTimer);
    }

    this.saveTimer = setTimeout(() => {
      this.flush();
    }, 150);
  }

  flush() {
    fs.mkdirSync(dataDir, { recursive: true });
    fs.writeFileSync(dataFile, JSON.stringify(this.data, null, 2));
  }

  listConversations(userId: string) {
    return Object.values(this.data.conversations)
      .filter((conversation) => conversation.userId === userId)
      .map(({ events: _events, ...conversation }) => conversation)
      .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
  }

  getConversation(conversationId: string) {
    return this.data.conversations[conversationId] ?? null;
  }

  upsertConversation(conversation: Conversation) {
    this.data.conversations[conversation.id] = conversation;
    this.scheduleSave();
  }

  updateConversation(conversationId: string, updater: (conversation: Conversation) => void) {
    const conversation = this.getConversation(conversationId);
    if (!conversation) {
      return null;
    }

    updater(conversation);
    conversation.updatedAt = new Date().toISOString();
    this.scheduleSave();
    return conversation;
  }

  appendEvent(conversationId: string, event: Omit<StreamEvent, "id" | "createdAt">) {
    const conversation = this.getConversation(conversationId);
    if (!conversation) {
      return null;
    }

    const nextEvent: StreamEvent = {
      ...event,
      id: (conversation.events.at(-1)?.id ?? 0) + 1,
      createdAt: new Date().toISOString()
    };
    conversation.events.push(nextEvent);

    if (conversation.events.length > 500) {
      conversation.events = conversation.events.slice(-500);
    }

    conversation.updatedAt = new Date().toISOString();
    this.scheduleSave();
    return nextEvent;
  }
}

export const store = new ChatStore();
