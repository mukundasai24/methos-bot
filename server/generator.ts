import { EventEmitter } from "node:events";
import type { ChatMessage, Conversation, StreamEvent, UsageMetrics } from "./types.js";
import { store } from "./store.js";
import { GoogleGenerativeAI } from "@google/generative-ai";

interface RunningJob {
  controller: AbortController;
}

const jobs = new Map<string, RunningJob>();
const clientCounts = new Map<string, number>();
export const bus = new EventEmitter();
bus.setMaxListeners(500);

const sleep = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener(
      "abort",
      () => {
        clearTimeout(timer);
        reject(new DOMException("Aborted", "AbortError"));
      },
      { once: true }
    );
  });

function words(input: string) {
  return input.trim().split(/\s+/).filter(Boolean);
}

function buildAssistantReply(conversation: Conversation, userMessage: ChatMessage) {
  const allMessages = conversation.messages;
  const userMessages = allMessages.filter((m) => m.role === "user");
  
  const currentQuery = userMessage.content.trim().toLowerCase();
  const priorTurnsCount = userMessages.length - 1;
  const previousQuery = priorTurnsCount > 0 ? userMessages[userMessages.length - 2].content : null;
  
  let reply = "";
  
  // Dynamic Context Transitions (Grok & Claude memory)
  if (priorTurnsCount > 0 && previousQuery) {
    const prevWords = words(previousQuery).slice(0, 5).join(" ");
    reply += `Continuing our discussion from earlier (where we looked at "${prevWords}..."): Let's dive deeper into your follow-up request.\n\n`;
  } else {
    reply += `Greetings! Let's explore your request and break it down thoroughly.\n\n`;
  }

  // Topic-specific unified response
  if (currentQuery.includes("code") || currentQuery.includes("react") || currentQuery.includes("javascript") || currentQuery.includes("typescript") || currentQuery.includes("html") || currentQuery.includes("css")) {
    // Claude Part: Deep Conceptual Insight
    reply += `### Conceptual Overview (Intellectual Analysis)
In building modern web architectures (such as real-time event streaming systems), the main design priority is state integrity and connection lifecycle. To handle this efficiently in frontend architectures like React, we must create a clean, single-point event source hook that gracefully registers and disposes of EventSource connections to prevent memory leakage.\n\n`;
    
    // ChatGPT Part: Direct Developer Checklist and Code Template
    reply += `### Implementation Blueprint (Technical Guide)
Here is the production-grade custom React hook to implement a durable SSE client listener:

\`\`\`typescript
import { useEffect, useState } from "react";

export function useEventSource(url: string) {
  const [data, setData] = useState<any>(null);

  useEffect(() => {
    const source = new EventSource(url);
    source.onmessage = (event) => {
      setData(JSON.parse(event.data));
    };
    return () => source.close(); // Clean up listeners to prevent leaks
  }, [url]);

  return data;
}
\`\`\`

#### Actionable Checklist:
1. **Always clean up**: Ensure connection closure on component unmount.
2. **Handle connection limits**: Browsers cap concurrent EventSource connections (usually 6 over HTTP/1.1), so multiplex via HTTP/2.
3. **Buffer reconnection**: Re-establish streams with local session tokens.\n\n`;

    // Grok Part: Witty Reality Check
    reply += `### Witty Reality Check
Look, React hooks are cool until you realize you've triggered three infinite rendering loops because you forgot a dependency array. SSE is a beautifully simple unidirection stream, but don't try to send data back over the same HTTP/1 text channel unless you enjoy fighting the browser protocols. Keep it modular, close your listeners, and don't over-engineer it until it actually breaks!`;
  }
  else if (currentQuery.includes("quantum") || currentQuery.includes("physics") || currentQuery.includes("science") || currentQuery.includes("space")) {
    // Claude Part
    reply += `### Philosophical & Conceptual Breakdown
Quantum physics operates on probabilistic principles that depart from classical physics:
1. **Superposition**: Physical systems exist in a linear combination of multiple potential states until a measurement collapses the wavefunction.
2. **Entanglement**: Nonlocal correlation where measurement of one particle instantaneously resolves the state of its counterpart, regardless of distance.
3. **Wave-Particle Duality**: Entities exhibit both continuous wave-like propagation and localized particle-like behaviors.\n\n`;

    // ChatGPT Part
    reply += `### Key Mathematical Summary
- **Schrödinger Equation**: $i\\hbar\\frac{\\partial}{\\partial t}\\Psi = \\hat{H}\\Psi$
- **Wavefunction Collapse**: $\\Psi \\rightarrow \\phi_n$ with probability $|\\langle\\phi_n|\\Psi\\rangle|^2$.
- **Heisenberg Uncertainty**: $\\Delta x \\Delta p \\ge \\frac{\\hbar}{2}$\n\n`;

    // Grok Part
    reply += `### Sarcastic Reality Check
Grok's translation: The universe is basically a lazy video game engine that only renders particles when you're looking directly at them. Schrödinger's cat is both purring and decomposing until some nosey observer opens the box. It makes zero logical sense, but quantum computers are using it to break our encryption anyway, so we might as well get used to it!`;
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

    // Claude Part
    reply += `### Mathematical Context
Mathematics provides a formal language to model relationships and solve quantitative problems. In this case, we parse your numerical parameters to run operations over discrete sets.\n\n`;

    // ChatGPT Part
    reply += `### Operation Execution
- **Method**: Abstract syntax tree parsing of the input string.
- **Computation**: ${calculationText}\n\n`;

    // Grok Part
    reply += `### Grok's Critique
Who knew a futuristic streaming platform would be used as a glorified pocket calculator? But hey, at least we didn't divide by zero and tear a hole in the space-time continuum. Ask me something harder next time!`;
  }
  else {
    const topicWords = words(userMessage.content).slice(0, 10).join(" ");
    
    // Claude Part
    reply += `### Contextual & Conceptual Analysis
We are analyzing your query concerning "${topicWords || "this topic"}". To explore this systematically, we assess the core concepts, examine structural dependencies, and trace how it connects to our existing conversation history.\n\n`;

    // ChatGPT Part
    reply += `### Actionable Summary
1. **Turn Count**: This is turn number ${priorTurnsCount + 1} of our session.
2. **State Sync**: Our server retains conversation data in a local database so you can reconnect anytime.
3. **Execution**: Server-Sent Events (SSE) stream this response chunk-by-chunk directly to your chat window.\n\n`;

    // Grok Part
    reply += `### Unfiltered Grok Take
We are having a lovely chat, but let's remember this is all simulated intelligence running inside a lightweight event generator. Check out the telemetry panel at the top to see the exact milliseconds it takes to dump these words. What should we tackle next?`;
  }

  reply += `\n\n[Turn ${priorTurnsCount + 1} completed • Weaved Claude, ChatGPT, and Grok personalities]`;
  return reply;
}

function tokenize(text: string) {
  return text.match(/\S+\s*/g) ?? [];
}

export function broadcast(conversationId: string, event: Omit<StreamEvent, "id" | "createdAt">) {
  const saved = store.appendEvent(conversationId, event);
  if (saved) {
    bus.emit(conversationId, saved);
  }
  return saved;
}

export function addClient(conversationId: string) {
  clientCounts.set(conversationId, (clientCounts.get(conversationId) ?? 0) + 1);
}

export function removeClient(conversationId: string) {
  const nextCount = Math.max(0, (clientCounts.get(conversationId) ?? 0) - 1);
  if (nextCount === 0) {
    clientCounts.delete(conversationId);
  } else {
    clientCounts.set(conversationId, nextCount);
  }

  const job = jobs.get(conversationId);
  if (!job) {
    return;
  }

  if (nextCount === 0) {
    job.controller.abort();
  }
}

export function createAssistantMessage(conversation: Conversation, userMessage: ChatMessage): ChatMessage {
  const now = new Date().toISOString();

  return {
    id: crypto.randomUUID(),
    role: "assistant",
    content: "",
    createdAt: now,
    status: "streaming",
    parentUserMessageId: userMessage.id,
    targetText: buildAssistantReply(conversation, userMessage),
    metrics: {
      tokensGenerated: 0,
      generationLatencyMs: 0,
      timeToFirstTokenMs: null,
      startedAt: now,
      completedAt: null
    }
  };
}

export function getStreamingAssistant(conversation: Conversation) {
  return [...conversation.messages]
    .reverse()
    .find((message) => message.role === "assistant" && message.status === "streaming" && message.targetText);
}

export function ensureGeneration(conversationId: string) {
  if (jobs.has(conversationId)) {
    return;
  }

  const conversation = store.getConversation(conversationId);
  if (!conversation) {
    return;
  }

  const assistant = getStreamingAssistant(conversation);
  if (!assistant?.targetText) {
    return;
  }

  const controller = new AbortController();
  jobs.set(conversationId, { controller });
  void streamTokens(conversationId, assistant.id, controller.signal);
}

async function* getTokenStream(conversationId: string, assistantId: string, signal: AbortSignal): AsyncGenerator<string, void, unknown> {
  const conversation = store.getConversation(conversationId);
  if (!conversation) return;

  const assistant = conversation.messages.find((m) => m.id === assistantId);
  if (!assistant) return;

  const apiKey = process.env.GEMINI_API_KEY;
  if (apiKey) {
    try {
      const genAI = new GoogleGenerativeAI(apiKey);
      const persona = (conversation as any).persona || "all";
      let systemInstruction = "You are a helpful AI assistant. Keep responses clear and concise.";
      if (persona === "claude") {
        systemInstruction = "You are Claude (The Scholar Persona). You provide scholarly, detailed, analytical, and highly structured reflections. Approach inquiries step-by-step.";
      } else if (persona === "chatgpt") {
        systemInstruction = "You are ChatGPT (The Developer Persona). You provide direct, highly structured technical blueprints, clean code blocks, and actionable lists.";
      } else if (persona === "grok") {
        systemInstruction = "You are Grok (The Witty Critic Persona). You provide witty, critic, unfiltered insights, spicy perspectives, and mock over-engineered setups.";
      } else if (persona === "all") {
        systemInstruction = "You are a Combined AI Co-Pilot. Blend perspectives from Claude (scholar), ChatGPT (developer), and Grok (witty critic) into your response, clearly categorizing them.";
      }

      const model = genAI.getGenerativeModel({ 
        model: "gemini-1.5-flash",
        systemInstruction
      });

      const triggerMsgIndex = conversation.messages.findIndex((m) => m.id === assistant.parentUserMessageId);
      if (triggerMsgIndex !== -1) {
        const priorMessages = conversation.messages.slice(0, triggerMsgIndex);
        const history = priorMessages
          .filter((m) => m.content && (m.role === "user" || m.status === "complete" || m.status === "stopped"))
          .map((m) => ({
            role: m.role === "assistant" ? "model" : "user",
            parts: [{ text: m.content }]
          }));

        const triggerMsg = conversation.messages[triggerMsgIndex];
        const chat = model.startChat({ history });
        const result = await chat.sendMessageStream(triggerMsg.content);

        for await (const chunk of result.stream) {
          if (signal.aborted) break;
          const text = chunk.text();
          if (text) {
            yield text;
          }
        }
        return;
      }
    } catch (err) {
      console.error("Gemini API call failed, falling back to mock:", err);
    }
  }

  const targetText = assistant.targetText || buildAssistantReply(conversation, conversation.messages.find(m => m.id === assistant.parentUserMessageId) || conversation.messages[0]);
  const tokens = tokenize(targetText);
  for (const token of tokens) {
    if (signal.aborted) break;
    await sleep(40 + Math.floor(Math.random() * 25), signal);
    yield token;
  }
}

async function streamTokens(conversationId: string, assistantId: string, signal: AbortSignal) {
  let metricsInitialized = false;

  try {
    const tokenStream = getTokenStream(conversationId, assistantId, signal);

    for await (const nextToken of tokenStream) {
      if (signal.aborted) {
        break;
      }

      if ((clientCounts.get(conversationId) ?? 0) === 0) {
        return;
      }

      if (!metricsInitialized) {
        store.updateConversation(conversationId, (draft) => {
          const assistant = draft.messages.find((message) => message.id === assistantId);
          if (assistant?.metrics && assistant.metrics.tokensGenerated === 0) {
            assistant.metrics.startedAt = new Date().toISOString();
            assistant.metrics.generationLatencyMs = 0;
            assistant.metrics.timeToFirstTokenMs = null;
          }
        });
        metricsInitialized = true;
      }

      store.updateConversation(conversationId, (draft) => {
        const target = draft.messages.find((message) => message.id === assistantId);
        if (!target?.metrics || target.status !== "streaming") {
          return;
        }

        target.content += nextToken;
        target.metrics.tokensGenerated += 1;
        target.metrics.generationLatencyMs = Date.now() - Date.parse(target.metrics.startedAt);
        target.metrics.timeToFirstTokenMs ??= target.metrics.generationLatencyMs;
      });

      const updated = store.getConversation(conversationId)?.messages.find((message) => message.id === assistantId);
      if (updated?.metrics) {
        broadcast(conversationId, {
          type: "token",
          data: {
            messageId: assistantId,
            token: nextToken,
            content: updated.content,
            metrics: updated.metrics
          }
        });
      }
    }

    if (!signal.aborted) {
      finishAssistant(conversationId, assistantId);
    }
  } catch (error) {
    if ((error as Error).name !== "AbortError") {
      markAssistantError(conversationId, assistantId, "Generation failed unexpectedly.");
    }
  } finally {
    jobs.delete(conversationId);
  }
}

function finishAssistant(conversationId: string, assistantId: string) {
  let finalMetrics: UsageMetrics | undefined;
  store.updateConversation(conversationId, (draft) => {
    const assistant = draft.messages.find((message) => message.id === assistantId);
    if (!assistant?.metrics) {
      return;
    }

    assistant.status = "complete";
    assistant.metrics.completedAt = new Date().toISOString();
    assistant.metrics.generationLatencyMs = Date.now() - Date.parse(assistant.metrics.startedAt);
    finalMetrics = assistant.metrics;
  });

  broadcast(conversationId, {
    type: "done",
    data: {
      messageId: assistantId,
      metrics: finalMetrics
    }
  });

  queueSummary(conversationId);
}

function markAssistantError(conversationId: string, assistantId: string, message: string) {
  store.updateConversation(conversationId, (draft) => {
    const assistant = draft.messages.find((item) => item.id === assistantId);
    if (assistant) {
      assistant.status = "error";
    }
  });

  broadcast(conversationId, {
    type: "error",
    data: {
      messageId: assistantId,
      message
    }
  });
}

export function stopGeneration(conversationId: string) {
  const job = jobs.get(conversationId);
  job?.controller.abort();

  let stoppedPayload: { messageId: string; content: string; metrics?: UsageMetrics } | null = null;
  store.updateConversation(conversationId, (draft) => {
    const assistant = getStreamingAssistant(draft);
    if (assistant?.metrics) {
      assistant.status = "stopped";
      assistant.metrics.completedAt = new Date().toISOString();
      assistant.metrics.generationLatencyMs = Date.now() - Date.parse(assistant.metrics.startedAt);
      stoppedPayload = {
        messageId: assistant.id,
        content: assistant.content,
        metrics: assistant.metrics
      };
    }
  });

  if (stoppedPayload) {
    broadcast(conversationId, {
      type: "stopped",
      data: stoppedPayload
    });
  }
}

export function regenerate(conversationId: string) {
  stopGeneration(conversationId);

  const conversation = store.updateConversation(conversationId, (draft) => {
    const lastUser = [...draft.messages].reverse().find((message) => message.role === "user");
    if (!lastUser) {
      return;
    }

    const nextAssistant = createAssistantMessage(draft, lastUser);
    nextAssistant.targetText = `${nextAssistant.targetText}\n\nRegenerated at ${new Date().toLocaleTimeString("en-IN", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit"
    })} with a fresh pass over the same context.`;
    draft.messages.push(nextAssistant);
  });

  broadcast(conversationId, {
    type: "snapshot",
    data: {
      conversation: conversation && stripEvents(conversation)
    }
  });
  ensureGeneration(conversationId);
  return conversation;
}

function queueSummary(conversationId: string) {
  const conversation = store.getConversation(conversationId);
  if (!conversation || conversation.messages.length < 4) {
    return;
  }

  store.updateConversation(conversationId, (draft) => {
    draft.summaryStatus = "queued";
  });

  setTimeout(() => {
    const latest = store.getConversation(conversationId);
    if (!latest) {
      return;
    }

    const lastUser = [...latest.messages].reverse().find((message) => message.role === "user")?.content ?? "the discussion";
    const summary = `Summary: ${latest.messages.length} messages so far. Latest focus: ${lastUser.slice(0, 120)}${lastUser.length > 120 ? "..." : ""}`;

    store.updateConversation(conversationId, (draft) => {
      draft.summary = summary;
      draft.summaryStatus = "ready";
    });

    broadcast(conversationId, {
      type: "summary",
      data: { summary }
    });
  }, 500);
}

export function stripEvents(conversation: Conversation) {
  const { events: _events, ...rest } = conversation;
  return {
    ...rest,
    messages: rest.messages.map(({ targetText: _targetText, ...message }) => message)
  };
}
