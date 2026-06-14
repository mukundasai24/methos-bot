# AI Response Streaming Platform using SSE

This project solves Task 2 with a React frontend and an Express backend.

## What It Is

The app lets a user send a chat message and receive the assistant response token by token in real time. It uses Server-Sent Events, also called SSE.

Simple idea:

1. `POST /api/chat` stores the user message and creates a pending assistant message.
2. The backend starts generating the assistant response.
3. `GET /api/chat/:conversationId/stream` opens an SSE connection.
4. The server sends token events as soon as they are ready.
5. The frontend updates the assistant bubble without waiting for the full response.

SSE is efficient here because the browser only needs a one-way live stream from server to client. The user still sends normal HTTP requests for new messages, stop, and regenerate.

## Features Covered

- Progressive token streaming with SSE
- Persistent conversations and messages in `data/store.json`
- Multiple conversations per user
- Reconnect support using SSE event IDs and missed-event replay
- Stops generation when the active stream disconnects
- Preserves already generated assistant content
- Stop generation endpoint
- Regenerate response endpoint
- Per-user rate limiting
- Streaming usage metrics:
  - tokens generated
  - generation latency
  - time to first token
- Background summary after longer conversations
- Polished React UI with conversation list, live metrics, stop, regenerate, and streaming state

## Run Locally

```bash
npm install
npm run dev
```

Frontend:

```text
http://127.0.0.1:5173
```

Backend:

```text
http://127.0.0.1:4000
```

## API

### Create or Continue Chat

```http
POST /api/chat
Content-Type: application/json
x-user-id: demo-user

{
  "message": "Explain SSE in simple words",
  "conversationId": "optional-existing-id"
}
```

### Stream Response

```http
GET /api/chat/:conversationId/stream?userId=demo-user
```

The stream sends events like:

```text
event: token
data: {"messageId":"...","token":"Hello ","content":"Hello ","metrics":{...}}
```

### Stop Generation

```http
POST /api/chat/:conversationId/stop
```

### Regenerate

```http
POST /api/chat/:conversationId/regenerate
```

## Why This Is Consistent

Each conversation stores an ordered event log. Every SSE event gets a numeric ID. If the browser reconnects with the last event ID, the backend replays only the events the client missed.

The assistant message is updated on every token, so partial content is durable. If the connection closes, generation is aborted to avoid wasting compute. When the client reconnects, the server can continue from the saved assistant content.

## How To Make It Production Grade

- Replace the local fake assistant in `server/generator.ts` with a real model provider.
- Move `data/store.json` to Postgres, MongoDB, or DynamoDB.
- Use Redis Pub/Sub for broadcasting stream events across multiple backend instances.
- Store rate-limit counters in Redis instead of process memory.
- Put the backend behind a proxy configured with SSE buffering disabled.
