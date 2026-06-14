import express from "express";
import cors from "cors";
import { z } from "zod";
import type { ChatMessage, Conversation, StreamEvent } from "./types.js";
import { store } from "./store.js";
import {
  addClient,
  broadcast,
  bus,
  createAssistantMessage,
  ensureGeneration,
  regenerate,
  removeClient,
  stopGeneration,
  stripEvents
} from "./generator.js";
import { getUserId, rateLimit } from "./rateLimit.js";

const app = express();
const port = Number(process.env.PORT ?? 4000);

app.use(cors());
app.use(express.json({ limit: "1mb" }));
app.use("/api", rateLimit);

const chatSchema = z.object({
  message: z.string().min(1).max(4000),
  conversationId: z.string().optional(),
  persona: z.string().optional()
});

function makeTitle(message: string) {
  const trimmed = message.trim().replace(/\s+/g, " ");
  return trimmed.length > 52 ? `${trimmed.slice(0, 52)}...` : trimmed || "New chat";
}

function makeUserMessage(content: string): ChatMessage {
  return {
    id: crypto.randomUUID(),
    role: "user",
    content,
    createdAt: new Date().toISOString(),
    status: "complete"
  };
}

function sendSse(res: express.Response, event: StreamEvent) {
  res.write(`id: ${event.id}\n`);
  res.write(`event: ${event.type}\n`);
  res.write(`data: ${JSON.stringify(event.data)}\n\n`);
}

app.get("/api/health", (_req, res) => {
  res.json({ ok: true, now: new Date().toISOString() });
});

app.get("/api/chats", (req, res) => {
  res.json({ conversations: store.listConversations(getUserId(req)) });
});

app.get("/api/chat/:conversationId", (req, res) => {
  const conversation = store.getConversation(req.params.conversationId);
  if (!conversation || conversation.userId !== getUserId(req)) {
    res.status(404).json({ error: "Conversation not found" });
    return;
  }

  res.json({ conversation: stripEvents(conversation) });
});

app.post("/api/chat", (req, res) => {
  const parsed = chatSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }

  const userId = getUserId(req);
  const now = new Date().toISOString();
  const userMessage = makeUserMessage(parsed.data.message);
  let conversation: Conversation;

  if (parsed.data.conversationId) {
    const existing = store.getConversation(parsed.data.conversationId);
    if (!existing || existing.userId !== userId) {
      res.status(404).json({ error: "Conversation not found" });
      return;
    }

    conversation = existing;
    if (parsed.data.persona) {
      conversation.persona = parsed.data.persona;
    }
    stopGeneration(conversation.id);
    conversation.messages.push(userMessage);
    conversation.title = conversation.title || makeTitle(parsed.data.message);
  } else {
    conversation = {
      id: crypto.randomUUID(),
      title: makeTitle(parsed.data.message),
      createdAt: now,
      updatedAt: now,
      userId,
      messages: [userMessage],
      events: [],
      summary: "",
      summaryStatus: "idle",
      persona: parsed.data.persona || "all"
    };
  }

  const assistantMessage = createAssistantMessage(conversation, userMessage);
  conversation.messages.push(assistantMessage);
  store.upsertConversation(conversation);

  broadcast(conversation.id, {
    type: "snapshot",
    data: {
      conversation: stripEvents(conversation)
    }
  });
  ensureGeneration(conversation.id);

  res.status(201).json({
    conversationId: conversation.id,
    conversation: stripEvents(conversation),
    streamUrl: `/api/chat/${conversation.id}/stream`
  });
});

app.get("/api/chat/:conversationId/stream", (req, res) => {
  const conversation = store.getConversation(req.params.conversationId);
  if (!conversation || conversation.userId !== getUserId(req)) {
    res.status(404).end();
    return;
  }

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders();

  addClient(conversation.id);
  ensureGeneration(conversation.id);

  const lastEventId = Number(req.header("last-event-id") ?? req.query.lastEventId ?? 0);
  const missedEvents = conversation.events.filter((event) => event.id > lastEventId);

  if (missedEvents.length > 0) {
    missedEvents.forEach((event) => sendSse(res, event));
  } else {
    const snapshot = store.appendEvent(conversation.id, {
      type: "snapshot",
      data: {
        conversation: stripEvents(conversation)
      }
    });
    if (snapshot) {
      sendSse(res, snapshot);
    }
  }

  const heartbeat = setInterval(() => {
    res.write(": heartbeat\n\n");
  }, 15_000);

  const onEvent = (event: StreamEvent) => {
    sendSse(res, event);
  };

  bus.on(conversation.id, onEvent);

  req.on("close", () => {
    clearInterval(heartbeat);
    bus.off(conversation.id, onEvent);
    removeClient(conversation.id);
  });
});

app.post("/api/chat/:conversationId/stop", (req, res) => {
  const conversation = store.getConversation(req.params.conversationId);
  if (!conversation || conversation.userId !== getUserId(req)) {
    res.status(404).json({ error: "Conversation not found" });
    return;
  }

  stopGeneration(conversation.id);
  res.json({ conversation: stripEvents(store.getConversation(conversation.id) ?? conversation) });
});

app.post("/api/chat/:conversationId/regenerate", (req, res) => {
  const conversation = store.getConversation(req.params.conversationId);
  if (!conversation || conversation.userId !== getUserId(req)) {
    res.status(404).json({ error: "Conversation not found" });
    return;
  }

  const updated = regenerate(conversation.id);
  res.status(201).json({ conversation: updated ? stripEvents(updated) : stripEvents(conversation) });
});

app.listen(port, () => {
  console.log(`SSE AI platform server running on http://127.0.0.1:${port}`);
});
