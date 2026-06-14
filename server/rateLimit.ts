import type { NextFunction, Request, Response } from "express";

interface Bucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, Bucket>();
const windowMs = 60_000;
const maxRequests = 40;

export function getUserId(req: Request) {
  const queryUserId = typeof req.query.userId === "string" ? req.query.userId : "";
  return (req.header("x-user-id") || queryUserId || "demo-user").trim().slice(0, 80) || "demo-user";
}

export function rateLimit(req: Request, res: Response, next: NextFunction) {
  const userId = getUserId(req);
  const now = Date.now();
  const bucket = buckets.get(userId);

  if (!bucket || bucket.resetAt <= now) {
    buckets.set(userId, { count: 1, resetAt: now + windowMs });
    next();
    return;
  }

  if (bucket.count >= maxRequests) {
    res.status(429).json({
      error: "Rate limit exceeded. Please slow down for a moment.",
      retryAfterMs: bucket.resetAt - now
    });
    return;
  }

  bucket.count += 1;
  next();
}
