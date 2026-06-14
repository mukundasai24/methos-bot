import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  Bot,
  Clock3,
  MessageSquarePlus,
  RefreshCcw,
  Send,
  Square,
  UserRound,
  Zap,
  Terminal
} from "lucide-react";
import LoginPage from "./LoginPage";

type MessageStatus = "complete" | "streaming" | "stopped" | "error";

interface UsageMetrics {
  tokensGenerated: number;
  generationLatencyMs: number;
  timeToFirstTokenMs: number | null;
  startedAt: string;
  completedAt: string | null;
}

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  createdAt: string;
  status: MessageStatus;
  metrics?: UsageMetrics;
}

interface Conversation {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  userId: string;
  messages: ChatMessage[];
  summary: string;
  summaryStatus: "idle" | "queued" | "ready";
}

const apiHeaders = (userId: string) => ({
  "Content-Type": "application/json",
  "x-user-id": userId
});

const formatMs = (value: number | null | undefined) => {
  if (value === null || value === undefined) {
    return "-";
  }
  if (value < 1000) {
    return `${value}ms`;
  }
  return `${(value / 1000).toFixed(1)}s`;
};

function upsertConversation(list: Conversation[], next: Conversation) {
  const withoutNext = list.filter((item) => item.id !== next.id);
  return [next, ...withoutNext].sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
}

function App() {
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [userId, setUserId] = useState("");
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConversation, setActiveConversation] = useState<Conversation | null>(null);
  const [draft, setDraft] = useState("");
  const [connectionState, setConnectionState] = useState<"idle" | "connecting" | "streaming" | "closed">("idle");
  const [error, setError] = useState("");
  const [isLocalMode, setIsLocalMode] = useState(false);

  const eventSourceRef = useRef<EventSource | null>(null);
  const lastEventIdRef = useRef<Record<string, string>>({});
  const chatPanelRef = useRef<HTMLDivElement | null>(null);
  const localAbortControllerRef = useRef<AbortController | null>(null);
  const activeConversationId = activeConversation?.id ?? null;

  const streamingMessage = useMemo(
    () => activeConversation?.messages.findLast((message) => message.role === "assistant" && message.status === "streaming"),
    [activeConversation]
  );
  const latestAssistant = useMemo(
    () => activeConversation?.messages.findLast((message) => message.role === "assistant"),
    [activeConversation]
  );
  const metrics = streamingMessage?.metrics ?? latestAssistant?.metrics;

  // Detect if backend server is available or if we are deployed to GitHub Pages
  useEffect(() => {
    const checkBackend = async () => {
      if (window.location.hostname.endsWith("github.io") || window.location.href.includes("github")) {
        setIsLocalMode(true);
        return;
      }
      try {
        const res = await fetch("/api/chats", {
          headers: { "x-user-id": "ping" }
        });
        if (!res.ok && res.status !== 429) {
          setIsLocalMode(true);
        }
      } catch {
        setIsLocalMode(true);
      }
    };
    void checkBackend();
  }, []);

  useEffect(() => {
    if (userId && isLoggedIn) {
      void loadConversations();
    }
    return () => {
      eventSourceRef.current?.close();
      if (localAbortControllerRef.current) {
        localAbortControllerRef.current.abort();
      }
    };
  }, [userId, isLoggedIn]);

  // Autoscroll chat panel
  useEffect(() => {
    if (chatPanelRef.current) {
      chatPanelRef.current.scrollTop = chatPanelRef.current.scrollHeight;
    }
  }, [activeConversation?.messages, connectionState]);

  // Local Mode database / logic emulator helpers
  function getLocalConversations(uid: string): Conversation[] {
    const raw = localStorage.getItem(`methos_chats_${uid}`);
    return raw ? JSON.parse(raw) : [];
  }

  function saveLocalConversations(uid: string, list: Conversation[]) {
    localStorage.setItem(`methos_chats_${uid}`, JSON.stringify(list));
  }

  function localWords(input: string) {
    return input.trim().split(/\s+/).filter(Boolean);
  }

  function buildLocalAssistantReply(conversation: Conversation, userMessage: ChatMessage) {
    const allMessages = conversation.messages;
    const userMessages = allMessages.filter((m) => m.role === "user");
    
    const currentQuery = userMessage.content.trim().toLowerCase();
    const priorTurnsCount = userMessages.length - 1;
    const previousQuery = priorTurnsCount > 0 ? userMessages[userMessages.length - 2].content : null;
    
    let reply = "";
    
    if (priorTurnsCount > 0 && previousQuery) {
      const prevWords = localWords(previousQuery).slice(0, 5).join(" ");
      reply += `Continuing our discussion from earlier (where we looked at "${prevWords}..."): Let's dive deeper into your follow-up request.\n\n`;
    } else {
      reply += `Greetings! Let's explore your request and break it down thoroughly.\n\n`;
    }

    if (currentQuery.includes("code") || currentQuery.includes("react") || currentQuery.includes("javascript") || currentQuery.includes("typescript") || currentQuery.includes("html") || currentQuery.includes("css")) {
      reply += `### Conceptual Overview (Intellectual Analysis)\nIn building modern web architectures (such as real-time event streaming systems), the main design priority is state integrity and connection lifecycle. To handle this efficiently in frontend architectures like React, we must create a clean, single-point event source hook that gracefully registers and disposes of EventSource connections to prevent memory leakage.\n\n`;
      reply += `### Implementation Blueprint (Technical Guide)\nHere is the production-grade custom React hook to implement a durable SSE client listener:\n\n\`\`\`typescript\nimport { useEffect, useState } from "react";\n\nexport function useEventSource(url: string) {\n  const [data, setData] = useState<any>(null);\n\n  useEffect(() => {\n    const source = new EventSource(url);\n    source.onmessage = (event) => {\n      setData(JSON.parse(event.data));\n    };\n    return () => source.close(); // Clean up listeners to prevent leaks\n  }, [url]);\n\n  return data;\n}\n\`\`\`\n\n#### Actionable Checklist:\n1. **Always clean up**: Ensure connection closure on component unmount.\n2. **Handle connection limits**: Browsers cap concurrent EventSource connections (usually 6 over HTTP/1.1), so multiplex via HTTP/2.\n3. **Buffer reconnection**: Re-establish streams with local session tokens.\n\n`;
      reply += `### Witty Reality Check\nLook, React hooks are cool until you realize you've triggered three infinite rendering loops because you forgot a dependency array. SSE is a beautifully simple unidirection stream, but don't try to send data back over the same HTTP/1 text channel unless you enjoy fighting the browser protocols. Keep it modular, close your listeners, and don't over-engineer it until it actually breaks!`;
    }
    else if (currentQuery.includes("quantum") || currentQuery.includes("physics") || currentQuery.includes("science") || currentQuery.includes("space")) {
      reply += `### Philosophical & Conceptual Breakdown\nQuantum physics operates on probabilistic principles that depart from classical physics:\n1. **Superposition**: Physical systems exist in a linear combination of multiple potential states until a measurement collapses the wavefunction.\n2. **Entanglement**: Nonlocal correlation where measurement of one particle instantaneously resolves the state of its counterpart, regardless of distance.\n3. **Wave-Particle Duality**: Entities exhibit both continuous wave-like propagation and localized particle-like behaviors.\n\n`;
      reply += `### Key Mathematical Summary\n- **Schrödinger Equation**: $i\\hbar\\frac{\\partial}{\\partial t}\\Psi = \\hat{H}\\Psi$\n- **Wavefunction Collapse**: $\\Psi \\rightarrow \\phi_n$ with probability $|\\langle\\phi_n|\\Psi\\rangle|^2$.\n- **Heisenberg Uncertainty**: $\\Delta x \\Delta p \\ge \\frac{\\hbar}{2}$\n\n`;
      reply += `### Sarcastic Reality Check\nGrok's translation: The universe is basically a lazy video game engine that only renders particles when you're looking directly at them. Schrödinger's cat is both purring and decomposing until some nosey observer opens the box. It makes zero logical sense, but quantum computers are using it to break our encryption anyway, so we might as well get used to it!`;
    }
    else if (currentQuery.includes("math") || currentQuery.includes("calculate") || currentQuery.includes("sum") || currentQuery.includes("+") || currentQuery.includes("-")) {
      const numbers = currentQuery.match(/\d+/g);
      let calculationText = "";
      if (numbers && numbers.length >= 2) {
        const a = parseInt(numbers[0], 10);
        const b = parseInt(numbers[1], 10);
        let op = "addition";
        let result = a + b;
        if (currentQuery.includes("-")) {
          op = "subtraction";
          result = a - b;
        } else if (currentQuery.includes("*") || currentQuery.includes("times") || currentQuery.includes("multiply")) {
          op = "multiplication";
          result = a * b;
        } else if (currentQuery.includes("/") || currentQuery.includes("divide")) {
          op = "division";
          result = b !== 0 ? a / b : 0;
        }
        calculationText = `For your query, we are calculating the **${op}** of **${a}** and **${b}**. The computed result is **${result}**.`;
      } else {
        calculationText = `I can perform arithmetic operations when you provide two integers (e.g., 'calculate 125 + 75').`;
      }
      reply += `### Mathematical Context\nMathematics provides a formal language to model relationships and solve quantitative problems. In this case, we parse your numerical parameters to run operations over discrete sets.\n\n`;
      reply += `### Operation Execution\n- **Method**: Abstract syntax tree parsing of the input string.\n- **Computation**: ${calculationText}\n\n`;
      reply += `### Grok's Critique\nWho knew a futuristic streaming platform would be used as a glorified pocket calculator? But hey, at least we didn't divide by zero and tear a hole in the space-time continuum. Ask me something harder next time!`;
    }
    else {
      const topicWords = localWords(userMessage.content).slice(0, 10).join(" ");
      reply += `### Contextual & Conceptual Analysis\nWe are analyzing your query concerning "${topicWords || "this topic"}". To explore this systematically, we assess the core concepts, examine structural dependencies, and trace how it connects to our existing conversation history.\n\n`;
      reply += `### Actionable Summary\n1. **Turn Count**: This is turn number ${priorTurnsCount + 1} of our session.\n2. **State Sync**: Our client retains conversation data in a local database so you can reconnect anytime.\n3. **Execution**: The browser streams this response chunk-by-chunk directly to your chat window.\n\n`;
      reply += `### Unfiltered Grok Take\nWe are having a lovely chat, but let's remember this is all simulated intelligence running inside a lightweight event generator. Check out the telemetry panel at the top to see the exact milliseconds it takes to dump these words. What should we tackle next?`;
    }

    reply += `\n\n[Turn ${priorTurnsCount + 1} completed • Weaved Claude, ChatGPT, and Grok personalities]`;
    return reply;
  }

  async function streamTokensLocally(conversationId: string, assistantMessageId: string, targetText: string) {
    if (localAbortControllerRef.current) {
      localAbortControllerRef.current.abort();
    }
    const controller = new AbortController();
    localAbortControllerRef.current = controller;
    const signal = controller.signal;

    setConnectionState("connecting");
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(resolve, 300);
      signal.addEventListener("abort", () => {
        clearTimeout(timer);
        reject(new DOMException("Aborted", "AbortError"));
      });
    }).catch(() => {});
    
    if (signal.aborted) return;
    setConnectionState("streaming");

    const tokens = targetText.match(/\S+\s*/g) ?? [];
    let currentContent = "";
    const startTime = Date.now();

    for (let i = 0; i < tokens.length; i++) {
      if (signal.aborted) break;
      currentContent += tokens[i];
      const timeElapsed = Date.now() - startTime;
      const isLast = i === tokens.length - 1;

      const metrics: UsageMetrics = {
        tokensGenerated: i + 1,
        generationLatencyMs: timeElapsed,
        timeToFirstTokenMs: 300,
        startedAt: new Date(startTime).toISOString(),
        completedAt: isLast ? new Date().toISOString() : null
      };

      setActiveConversation((current) => {
        if (!current || current.id !== conversationId) return current;
        const updated = {
          ...current,
          updatedAt: new Date().toISOString(),
          messages: current.messages.map((m) =>
            m.id === assistantMessageId
              ? { ...m, content: currentContent, metrics, status: (isLast ? "complete" : "streaming") as MessageStatus }
              : m
          )
        };

        const localList = getLocalConversations(userId);
        const updatedList = upsertConversation(localList, updated);
        saveLocalConversations(userId, updatedList);
        setConversations(updatedList);
        return updated;
      });

      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(resolve, 20 + Math.random() * 20);
        signal.addEventListener("abort", () => {
          clearTimeout(timer);
          reject(new DOMException("Aborted", "AbortError"));
        });
      }).catch(() => {});
    }
    
    if (!signal.aborted) {
      setConnectionState("closed");
    }
  }

  if (!isLoggedIn) {
    return (
      <LoginPage
        onLogin={(username) => {
          setUserId(username);
          setIsLoggedIn(true);
        }}
      />
    );
  }

  async function loadConversations() {
    if (isLocalMode) {
      const list = getLocalConversations(userId);
      setConversations(list);
      if (!activeConversation && list[0]) {
        setActiveConversation(list[0]);
      }
      return;
    }
    const response = await fetch("/api/chats", {
      headers: { "x-user-id": userId }
    });
    const data = (await response.json()) as { conversations: Conversation[] };
    setConversations(data.conversations);
    if (!activeConversation && data.conversations[0]) {
      setActiveConversation(data.conversations[0]);
    }
  }

  async function loadConversation(conversationId: string) {
    if (isLocalMode) {
      const list = getLocalConversations(userId);
      const conv = list.find((c) => c.id === conversationId);
      if (!conv) {
        setError("Could not open that conversation.");
        return;
      }
      setActiveConversation(conv);
      setConversations((items) => upsertConversation(items, conv));
      const unfinished = conv.messages.some(
        (message) => message.role === "assistant" && message.status === "streaming"
      );
      if (unfinished) {
        const lastMsg = conv.messages[conv.messages.length - 1];
        if (lastMsg && lastMsg.role === "assistant") {
          const target = lastMsg.content || buildLocalAssistantReply(conv, conv.messages[conv.messages.length - 2]);
          void streamTokensLocally(conv.id, lastMsg.id, target);
        }
      } else {
        setConnectionState("closed");
      }
      return;
    }
    const response = await fetch(`/api/chat/${conversationId}`, {
      headers: { "x-user-id": userId }
    });
    if (!response.ok) {
      setError("Could not open that conversation.");
      return;
    }
    const data = (await response.json()) as { conversation: Conversation };
    setActiveConversation(data.conversation);
    setConversations((items) => upsertConversation(items, data.conversation));

    const unfinished = data.conversation.messages.some(
      (message) => message.role === "assistant" && message.status === "streaming"
    );
    if (unfinished) {
      openStream(data.conversation.id);
    } else {
      eventSourceRef.current?.close();
      setConnectionState("closed");
    }
  }

  function openStream(conversationId: string) {
    eventSourceRef.current?.close();
    setConnectionState("connecting");

    const params = new URLSearchParams({ userId });
    const lastEventId = lastEventIdRef.current[conversationId];
    if (lastEventId) {
      params.set("lastEventId", lastEventId);
    }

    const source = new EventSource(`/api/chat/${conversationId}/stream?${params.toString()}`);
    eventSourceRef.current = source;

    const rememberEvent = (event: MessageEvent) => {
      if (event.lastEventId) {
        lastEventIdRef.current[conversationId] = event.lastEventId;
      }
    };

    source.addEventListener("snapshot", (event) => {
      rememberEvent(event);
      const payload = JSON.parse(event.data) as { conversation: Conversation };
      if (!payload.conversation) {
        return;
      }
      setActiveConversation(payload.conversation);
      setConversations((items) => upsertConversation(items, payload.conversation));
      setConnectionState("streaming");
    });

    source.addEventListener("token", (event) => {
      rememberEvent(event);
      const payload = JSON.parse(event.data) as { messageId: string; content: string; metrics: UsageMetrics };
      setConnectionState("streaming");
      setActiveConversation((current) => {
        if (!current || current.id !== conversationId) {
          return current;
        }
        const updated = {
          ...current,
          updatedAt: new Date().toISOString(),
          messages: current.messages.map((message) =>
            message.id === payload.messageId
              ? { ...message, content: payload.content, metrics: payload.metrics, status: "streaming" as MessageStatus }
              : message
          )
        };
        setConversations((items) => upsertConversation(items, updated));
        return updated;
      });
    });

    source.addEventListener("done", (event) => {
      rememberEvent(event);
      const payload = JSON.parse(event.data) as { messageId: string; metrics: UsageMetrics };
      setActiveConversation((current) => {
        if (!current || current.id !== conversationId) {
          return current;
        }
        const updated = {
          ...current,
          messages: current.messages.map((message) =>
            message.id === payload.messageId
              ? { ...message, metrics: payload.metrics, status: "complete" as MessageStatus }
              : message
          )
        };
        setConversations((items) => upsertConversation(items, updated));
        return updated;
      });
      setConnectionState("closed");
      source.close();
    });

    source.addEventListener("stopped", (event) => {
      rememberEvent(event);
      const payload = JSON.parse(event.data) as { messageId: string; content: string; metrics: UsageMetrics };
      setActiveConversation((current) => {
        if (!current || current.id !== conversationId) {
          return current;
        }
        const updated = {
          ...current,
          messages: current.messages.map((message) =>
            message.id === payload.messageId
              ? { ...message, content: payload.content, metrics: payload.metrics, status: "stopped" as MessageStatus }
              : message
          )
        };
        setConversations((items) => upsertConversation(items, updated));
        return updated;
      });
      setConnectionState("closed");
      source.close();
    });

    source.addEventListener("summary", (event) => {
      rememberEvent(event);
      const payload = JSON.parse(event.data) as { summary: string };
      setActiveConversation((current) => {
        if (!current || current.id !== conversationId) {
          return current;
        }
        const updated = { ...current, summary: payload.summary, summaryStatus: "ready" as const };
        setConversations((items) => upsertConversation(items, updated));
        return updated;
      });
    });

    source.addEventListener("error", () => {
      setConnectionState("closed");
    });
  }

  async function sendMessage(event: FormEvent) {
    event.preventDefault();
    const message = draft.trim();
    if (!message) {
      return;
    }

    setDraft("");
    setError("");

    if (isLocalMode) {
      const now = new Date().toISOString();
      const userMsg: ChatMessage = {
        id: crypto.randomUUID(),
        role: "user",
        content: message,
        createdAt: now,
        status: "complete"
      };

      let conv: Conversation;
      if (!activeConversationId) {
        conv = {
          id: crypto.randomUUID(),
          title: message.length > 52 ? `${message.slice(0, 52)}...` : message,
          createdAt: now,
          updatedAt: now,
          userId,
          messages: [userMsg],
          summary: "",
          summaryStatus: "idle"
        };
      } else {
        const currentConv = activeConversation || getLocalConversations(userId).find(c => c.id === activeConversationId)!;
        conv = {
          ...currentConv,
          updatedAt: now,
          messages: [...currentConv.messages, userMsg]
        };
      }

      const assistantMsgId = crypto.randomUUID();
      const assistantMsg: ChatMessage = {
        id: assistantMsgId,
        role: "assistant",
        content: "",
        createdAt: now,
        status: "streaming"
      };
      
      conv.messages.push(assistantMsg);

      const targetText = buildLocalAssistantReply(conv, userMsg);
      
      const localList = getLocalConversations(userId);
      const updatedList = upsertConversation(localList, conv);
      saveLocalConversations(userId, updatedList);
      
      setActiveConversation(conv);
      setConversations(updatedList);
      
      void streamTokensLocally(conv.id, assistantMsgId, targetText);
      return;
    }

    const response = await fetch("/api/chat", {
      method: "POST",
      headers: apiHeaders(userId),
      body: JSON.stringify({
        message,
        conversationId: activeConversationId ?? undefined
      })
    });

    if (!response.ok) {
      const payload = await response.json().catch(() => ({}));
      setError(payload.error?.toString?.() ?? "Message could not be sent.");
      return;
    }

    const data = (await response.json()) as { conversationId: string; conversation: Conversation };
    setActiveConversation(data.conversation);
    setConversations((items) => upsertConversation(items, data.conversation));
    openStream(data.conversationId);
  }

  async function stopActiveGeneration() {
    if (!activeConversationId) {
      return;
    }

    if (isLocalMode) {
      if (localAbortControllerRef.current) {
        localAbortControllerRef.current.abort();
      }
      setConnectionState("closed");
      setActiveConversation((current) => {
        if (!current || current.id !== activeConversationId) return current;
        const updated = {
          ...current,
          messages: current.messages.map((m) =>
            m.status === "streaming" ? { ...m, status: "stopped" as MessageStatus } : m
          )
        };
        const localList = getLocalConversations(userId);
        const updatedList = upsertConversation(localList, updated);
        saveLocalConversations(userId, updatedList);
        setConversations(updatedList);
        return updated;
      });
      return;
    }

    await fetch(`/api/chat/${activeConversationId}/stop`, {
      method: "POST",
      headers: apiHeaders(userId)
    });
  }

  async function regenerateActive() {
    if (!activeConversationId) {
      return;
    }

    if (isLocalMode) {
      const currentConv = activeConversation || getLocalConversations(userId).find(c => c.id === activeConversationId)!;
      const userMessages = currentConv.messages.filter((m) => m.role === "user");
      if (userMessages.length === 0) return;

      const lastUserMsg = userMessages[userMessages.length - 1];
      const userMsgIndex = currentConv.messages.findIndex((m) => m.id === lastUserMsg.id);
      
      const cleanMessages = currentConv.messages.slice(0, userMsgIndex + 1);
      const now = new Date().toISOString();
      const assistantMsgId = crypto.randomUUID();
      const assistantMsg: ChatMessage = {
        id: assistantMsgId,
        role: "assistant",
        content: "",
        createdAt: now,
        status: "streaming"
      };
      
      const updatedConv = {
        ...currentConv,
        updatedAt: now,
        messages: [...cleanMessages, assistantMsg]
      };

      const targetText = buildLocalAssistantReply(updatedConv, lastUserMsg);
      
      const localList = getLocalConversations(userId);
      const updatedList = upsertConversation(localList, updatedConv);
      saveLocalConversations(userId, updatedList);
      
      setActiveConversation(updatedConv);
      setConversations(updatedList);
      
      void streamTokensLocally(updatedConv.id, assistantMsgId, targetText);
      return;
    }

    const response = await fetch(`/api/chat/${activeConversationId}/regenerate`, {
      method: "POST",
      headers: apiHeaders(userId)
    });
    if (response.ok) {
      const data = (await response.json()) as { conversation: Conversation };
      setActiveConversation(data.conversation);
      setConversations((items) => upsertConversation(items, data.conversation));
      openStream(activeConversationId);
    }
  }

  function startNewChat() {
    eventSourceRef.current?.close();
    setActiveConversation(null);
    setDraft("");
    setConnectionState("idle");
    setError("");
  }

  return (
    <main className="grid grid-cols-1 md:grid-cols-[320px_1fr] min-h-screen bg-[#0A0E1A] text-[#F1F5F9] font-sans antialiased">
      {/* Sidebar Panel */}
      <aside className="flex flex-col gap-4 p-5 bg-[#111827] border-b md:border-b-0 md:border-r border-gray-800/60 shadow-xl z-10">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#7C3AED] text-white shadow-lg shadow-[#7C3AED]/30 ring-2 ring-[#06B6D4]">
            <Zap className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold tracking-tight bg-gradient-to-r from-[#F1F5F9] to-[#94A3B8] bg-clip-text text-transparent">Methos</h1>
            <div className="flex items-center gap-1.5 mt-0.5">
              <span className="h-2 w-2 rounded-full bg-[#84CC16] animate-pulse"></span>
              <span className="text-[11px] text-[#94A3B8] uppercase font-semibold tracking-wider">online • {connectionState}</span>
            </div>
          </div>
        </div>

        {/* User Selection */}
        <label className="flex flex-col gap-1.5 mt-2">
          <span className="text-xs text-[#94A3B8] font-medium uppercase tracking-wider">User Identity</span>
          <div className="relative">
            <input
              type="text"
              value={userId}
              onChange={(e) => setUserId(e.target.value)}
              className="w-full h-10 pl-3 pr-9 rounded-lg border border-gray-800 bg-[#0A0E1A] text-sm text-[#F1F5F9] placeholder-gray-600 focus:outline-none focus:border-[#7C3AED] focus:ring-1 focus:ring-[#7C3AED] transition-all"
            />
            <UserRound className="absolute right-3 top-3 h-4 w-4 text-gray-500" />
          </div>
        </label>

        {/* New Chat Button */}
        <button
          onClick={startNewChat}
          className="flex items-center justify-center gap-2 w-full h-11 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] text-white font-semibold text-sm shadow-md hover:shadow-[0_0_15px_#7C3AED] active:scale-[0.98] transition-all duration-200 mt-2"
        >
          <MessageSquarePlus className="h-4 w-4" />
          New Chat
        </button>

        {/* History List */}
        <div className="flex flex-col gap-2 mt-4 overflow-y-auto flex-1 pr-1">
          <span className="text-[10px] text-[#94A3B8] font-bold uppercase tracking-wider mb-1">Recent Conversations</span>
          {conversations.length === 0 ? (
            <div className="text-center py-6 text-xs text-gray-600">No chats yet</div>
          ) : (
            conversations.map((conversation) => (
              <button
                key={conversation.id}
                onClick={() => void loadConversation(conversation.id)}
                className={`flex flex-col gap-1 p-3 rounded-lg border text-left transition-all duration-200 ${
                  conversation.id === activeConversationId
                    ? "bg-[#1E293B] border-[#7C3AED]/40 shadow-inner"
                    : "bg-[#0A0E1A]/40 border-transparent hover:bg-[#1E293B] hover:border-gray-800"
                }`}
              >
                <span className="text-xs font-semibold text-[#F1F5F9] truncate block w-full">
                  {conversation.title || "Untitled Chat"}
                </span>
                <span className="text-[10px] text-[#94A3B8] self-end mt-1">
                  {new Date(conversation.updatedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                </span>
              </button>
            ))
          )}
        </div>
      </aside>

      {/* Main Workspace Panel */}
      <section className="flex flex-col min-w-0 min-h-screen">
        {/* Animated Gradient Edge Top Header */}
        <header className="relative flex items-center justify-between gap-4 p-5 bg-[#111827] border-b border-gray-800/50 shadow-md">
          {/* Neon Pulse Line */}
          <div className="absolute top-0 left-0 right-0 h-1 animate-gradient-pulse bg-gradient-to-r from-[#7C3AED] via-[#06B6D4] to-[#7C3AED]"></div>
          
          <div className="min-w-0">
            <h2 className="text-md font-bold text-[#F1F5F9] truncate">
              {activeConversation?.title ?? "New Conversation"}
            </h2>
            <p className="text-xs text-[#94A3B8] truncate mt-0.5 max-w-[600px]">
              {activeConversation?.summary || "Ready for generative AI queries."}
            </p>
          </div>

          {/* Action Controllers */}
          <div className="flex gap-2">
            <button
              onClick={() => void regenerateActive()}
              disabled={!activeConversationId || connectionState === "connecting" || connectionState === "streaming"}
              title="Regenerate reply"
              className="flex items-center justify-center h-10 w-10 rounded-lg border border-gray-800 bg-[#0A0E1A] text-[#94A3B8] hover:text-[#06B6D4] hover:border-[#06B6D4] active:scale-95 disabled:opacity-30 disabled:cursor-not-allowed disabled:hover:text-[#94A3B8] disabled:hover:border-gray-800 transition-all duration-200"
            >
              <RefreshCcw className="h-4 w-4" />
            </button>
            <button
              onClick={() => void stopActiveGeneration()}
              disabled={!streamingMessage}
              title="Stop streaming"
              className="flex items-center justify-center h-10 w-10 rounded-lg border border-gray-800 bg-[#0A0E1A] text-[#94A3B8] hover:text-[#EF4444] hover:border-[#EF4444]/60 active:scale-95 disabled:opacity-30 disabled:cursor-not-allowed transition-all duration-200"
            >
              <Square className="h-4 w-4 fill-current" />
            </button>
          </div>
        </header>

        {/* Live Metrics Panel */}
        <section className="grid grid-cols-3 gap-3 px-5 py-3 bg-[#0A0E1A] border-b border-gray-900/80">
          <div className="flex items-center gap-2 p-2.5 rounded-lg border border-gray-800/40 bg-[#111827]/80">
            <Activity className="h-4 w-4 text-[#7C3AED]" />
            <div className="flex flex-col">
              <span className="text-xs font-bold leading-none">{metrics?.tokensGenerated ?? 0}</span>
              <span className="text-[9px] text-[#94A3B8] font-medium uppercase mt-0.5">tokens</span>
            </div>
          </div>
          <div className="flex items-center gap-2 p-2.5 rounded-lg border border-gray-800/40 bg-[#111827]/80">
            <Clock3 className="h-4 w-4 text-[#06B6D4]" />
            <div className="flex flex-col">
              <span className="text-xs font-bold leading-none">{formatMs(metrics?.timeToFirstTokenMs)}</span>
              <span className="text-[9px] text-[#94A3B8] font-medium uppercase mt-0.5">first token</span>
            </div>
          </div>
          <div className="flex items-center gap-2 p-2.5 rounded-lg border border-gray-800/40 bg-[#111827]/80">
            <Bot className="h-4 w-4 text-[#84CC16]" />
            <div className="flex flex-col">
              <span className="text-xs font-bold leading-none">{formatMs(metrics?.generationLatencyMs)}</span>
              <span className="text-[9px] text-[#94A3B8] font-medium uppercase mt-0.5">latency</span>
            </div>
          </div>
        </section>

        {/* Chat Message Panel */}
        <section 
          ref={chatPanelRef}
          className="flex-1 overflow-y-auto p-5 space-y-4 bg-[#0A0E1A]"
        >
          {activeConversation?.messages && activeConversation.messages.length > 0 ? (
            activeConversation.messages.map((message) => {
              const isAssistant = message.role === "assistant";
              return (
                <article
                  key={message.id}
                  className={`flex items-start gap-3 w-full animate-slide-in ${
                    isAssistant ? "justify-start" : "justify-end"
                  }`}
                >
                  {/* Left Avatar for Bot */}
                  {isAssistant && (
                    <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#111827] ring-2 ring-[#06B6D4] text-[#06B6D4] shadow-md">
                      <Bot className="h-4 w-4" />
                    </div>
                  )}

                  {/* Message Bubble Container */}
                  <div className={`max-w-[75%] flex flex-col gap-1`}>
                    {/* Speaker Header */}
                    <div className={`flex items-center gap-2 px-1 text-[10px] text-[#94A3B8] ${!isAssistant ? "justify-end" : ""}`}>
                      <span className="font-semibold text-gray-400">{isAssistant ? "Methos" : "You"}</span>
                      <span>•</span>
                      <span className="text-[9px] uppercase tracking-wider">{message.status}</span>
                    </div>

                    {/* Actual Bubble */}
                    <div
                      className={`px-4 py-2.5 shadow-md ${
                        isAssistant
                          ? "bg-[#1E293B] text-[#F1F5F9] border-l-4 border-[#7C3AED] rounded-2xl rounded-tl-none"
                          : "bg-[#4F46E5] text-[#F1F5F9] rounded-2xl rounded-tr-none"
                      }`}
                    >
                      <p className="text-sm leading-relaxed whitespace-pre-wrap select-text font-sans">
                        {message.content || "Generating stream..."}
                      </p>
                    </div>
                  </div>

                  {/* Right Avatar for User */}
                  {!isAssistant && (
                    <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-950 border border-indigo-500 text-indigo-400 shadow-md">
                      <UserRound className="h-4 w-4" />
                    </div>
                  )}
                </article>
              );
            })
          ) : (
            <div className="flex flex-col items-center justify-center h-full text-center py-16">
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[#111827] ring-2 ring-[#06B6D4] text-[#06B6D4] shadow-xl shadow-cyan-950/20 mb-4 animate-pulse">
                <Bot className="h-8 w-8" />
              </div>
              <h3 className="text-lg font-bold text-[#F1F5F9] tracking-tight">Ready for a Stream</h3>
              <p className="text-xs text-[#94A3B8] max-w-sm mt-1">
                Initiate a session by prompting the AI below. The server will stream token-by-token using SSE channels.
              </p>
            </div>
          )}

          {/* Typing Bouncing indicator when connecting */}
          {connectionState === "connecting" && (
            <article className="flex items-start gap-3 w-full animate-slide-in justify-start">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#111827] ring-2 ring-[#06B6D4] text-[#06B6D4] shadow-md">
                <Bot className="h-4 w-4" />
              </div>
              <div className="flex flex-col gap-1">
                <div className="flex items-center gap-1.5 px-1 text-[10px] text-[#94A3B8]">
                  <span className="font-semibold text-gray-400">Methos</span>
                  <span>•</span>
                  <span className="text-[9px] uppercase tracking-wider text-[#06B6D4] animate-pulse">connecting...</span>
                </div>
                <div className="bg-[#1E293B] border-l-4 border-[#7C3AED] rounded-2xl rounded-tl-none px-4 py-4 shadow-md flex items-center gap-1">
                  <div className="w-1.5 h-1.5 rounded-full bg-[#06B6D4] animate-bounce-dot"></div>
                  <div className="w-1.5 h-1.5 rounded-full bg-[#06B6D4] animate-bounce-dot delay-100"></div>
                  <div className="w-1.5 h-1.5 rounded-full bg-[#06B6D4] animate-bounce-dot delay-200"></div>
                </div>
              </div>
            </article>
          )}
        </section>

        {/* Errors Alert banner */}
        {error && (
          <div className="mx-5 my-2 p-3 bg-red-950/40 border border-red-900/40 rounded-lg text-xs text-red-300 flex items-center gap-2">
            <Terminal className="h-4 w-4 text-red-400 flex-shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Composer Form Panel */}
        <form onSubmit={sendMessage} className="p-5 border-t border-gray-800/40 bg-[#111827]/80 backdrop-blur-md">
          <div className="flex gap-3 items-end">
            <textarea
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Ask anything (e.g. 'Code a react hook' or 'Explain quantum physics')"
              rows={2}
              className="flex-1 min-h-[50px] max-h-[140px] resize-y p-3 rounded-lg border border-gray-800 bg-[#0A0E1A] text-sm text-[#F1F5F9] placeholder-gray-500 focus:outline-none focus:border-[#7C3AED] focus:ring-1 focus:ring-[#7C3AED] transition-all"
            />
            <button
              type="submit"
              disabled={!draft.trim() || connectionState === "connecting" || connectionState === "streaming"}
              className="flex items-center justify-center h-12 w-12 rounded-lg bg-[#7C3AED] hover:bg-[#6D28D9] disabled:opacity-30 disabled:hover:bg-[#7C3AED] disabled:hover:shadow-none text-white hover:shadow-[0_0_15px_#7C3AED] disabled:cursor-not-allowed transition-all duration-200"
            >
              <Send className="h-4 w-4" />
            </button>
          </div>
        </form>
      </section>
    </main>
  );
}

export default App;
