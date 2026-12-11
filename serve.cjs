"use strict";

const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = __dirname;
const PORT = Number(process.env.PORT) || 8002;
const HOST = process.env.HOST || "0.0.0.0";
const API_KEY = process.env.GEMINI_API_KEY || "";
const MODEL = process.env.GEMINI_MODEL || "gemini-3.8-flash";
const VISION_MODEL = process.env.GEMINI_VISION_MODEL || MODEL;
const API_URL = "https://generativelanguage.googleapis.com/v1beta/interactions";
const SITE_ORIGIN = (process.env.SITE_ORIGIN || "").replace(/\/+$/, "");
const WINDOW_MS = 60_000;
const REQUESTS_PER_WINDOW = 12;
const BODY_LIMIT = 8_000;
const VISION_BODY_LIMIT = 1_400_000;
const requestTimes = new Map();

const mime = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".jpeg": "image/jpeg"
};

function sendJson(response, status, value) {
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff"
  });
  response.end(JSON.stringify(value));
}

function allowedOrigin(request, origin) {
  if (!origin) return true;
  if (SITE_ORIGIN && origin === SITE_ORIGIN) return true;
  const forwardedProto = request.headers["x-forwarded-proto"];
  const forwardedHost = request.headers["x-forwarded-host"];
  const protocol = (Array.isArray(forwardedProto) ? forwardedProto[0] : forwardedProto || "http").split(",")[0].trim();
  const host = (Array.isArray(forwardedHost) ? forwardedHost[0] : forwardedHost || request.headers.host || "").split(",")[0].trim();
  return Boolean(host && origin === protocol + "://" + host);
}

function setCors(request, response) {
  const origin = request.headers.origin;
  if (!allowedOrigin(request, origin)) return false;
  response.setHeader("Vary", "Origin");
  if (origin) response.setHeader("Access-Control-Allow-Origin", origin);
  response.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  response.setHeader("Access-Control-Allow-Headers", "Content-Type, Accept");
  response.setHeader("X-Content-Type-Options", "nosniff");
  response.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  return true;
}

function rateAllowed(request) {
  const address = request.socket.remoteAddress || "unknown";
  const now = Date.now();
  const recent = (requestTimes.get(address) || []).filter((time) => now - time < WINDOW_MS);
  if (recent.length >= REQUESTS_PER_WINDOW) {
    requestTimes.set(address, recent);
    return false;
  }
  recent.push(now);
  requestTimes.set(address, recent);
  if (requestTimes.size > 2_000) {
    for (const [key, times] of requestTimes) {
      if (!times.some((time) => now - time < WINDOW_MS)) requestTimes.delete(key);
    }
  }
  return true;
}

function readJson(request, limit = BODY_LIMIT) {
  return new Promise((resolve, reject) => {
    let body = "";
    let size = 0;
    request.on("data", (chunk) => {
      size += chunk.length;
      if (size > limit) {
        reject(new Error("body too large"));
        request.resume();
        return;
      }
      body += chunk.toString("utf8");
    });
    request.on("end", () => {
      try {
        resolve(JSON.parse(body || "{}"));
      } catch (_) {
        reject(new Error("invalid JSON"));
      }
    });
    request.on("error", reject);
  });
}

function makePrompt(messages) {
  const conversation = messages.map((message) => {
    const who = message.role === "assistant" ? "وي بوي ووي جيرل" : "الطفل";
    return who + ": " + message.text;
  }).join("\n");
  return [
    "أنت مساعد تعليمي لطيف باسم وي بوي ووي جيرل، تتحدث بالعربية المصرية البسيطة مع الأطفال.",
    "أجب بإيجاز وبأسلوب مشجع، وبحد أقصى نحو 90 كلمة. ساعد في معلومات عامة عن التواصل ولغة الإشارة.",
    "لا تطلب الاسم الكامل أو الهاتف أو العنوان أو أي بيانات شخصية، ولا تكررها إذا أرسلها الطفل.",
    "لا تخترع حركات أو معاني للغة الإشارة المصرية، ولا تدّع أنك تترجم حركة اليد أو الصوت. إذا طلب المستخدم إشارة دقيقة، قل بوضوح إنك لا تستطيع تأكيد الحركة ووجّهه إلى معلّم مؤهل أو مصدر راجعه مجتمع الصم.",
    "لا تقدم تشخيصًا أو نصيحة طبية. إذا كان السؤال خارج التعلّم والتواصل، أجب بلطف وارجع للموضوع.",
    "هذه محادثة من نص فقط. لا تذكر أنك ترى كاميرا أو تحفظ بيانات.",
    "",
    "المحادثة الأخيرة:",
    conversation
  ].join("\n");
}

function extractAnswer(data) {
  if (data && typeof data.output_text === "string") return data.output_text.trim();
  const texts = [];
  const collect = (steps) => {
    if (!Array.isArray(steps)) return;
    steps.forEach((step) => {
      if (!step || !Array.isArray(step.content)) return;
      step.content.forEach((item) => {
        if (item && item.type === "text" && typeof item.text === "string") texts.push(item.text);
      });
    });
  };
  collect(data && data.output);
  collect(data && data.steps);
  return texts.join("\n").trim();
}

async function chat(request, response) {
  if (!API_KEY) {
    sendJson(response, 503, { error: "assistant_not_configured" });
    return;
  }
  if (!rateAllowed(request)) {
    sendJson(response, 429, { error: "rate_limited" });
    return;
  }
  let body;
  try {
    body = await readJson(request);
  } catch (error) {
    sendJson(response, error.message === "body too large" ? 413 : 400, { error: "invalid_request" });
    return;
  }
  if (!body || !Array.isArray(body.messages) || body.messages.length < 1 || body.messages.length > 8) {
    sendJson(response, 400, { error: "invalid_messages" });
    return;
  }
  const messages = [];
  for (const entry of body.messages) {
    if (!entry || !["user", "assistant"].includes(entry.role) || typeof entry.text !== "string") {
      sendJson(response, 400, { error: "invalid_message" });
      return;
    }
    const text = entry.text.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, 500);
    if (text) messages.push({ role: entry.role, text });
  }
  if (!messages.some((message) => message.role === "user")) {
    sendJson(response, 400, { error: "missing_question" });
    return;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 22_000);
  try {
    const upstream = await fetch(API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": API_KEY
      },
      body: JSON.stringify({ model: MODEL, input: makePrompt(messages) }),
      signal: controller.signal
    });
    if (!upstream.ok) {
      sendJson(response, 502, { error: "assistant_unavailable" });
      return;
    }
    const data = await upstream.json();
    const answer = extractAnswer(data);
    if (!answer) {
      sendJson(response, 502, { error: "empty_assistant_response" });
      return;
    }
    sendJson(response, 200, { answer });
  } catch (_) {
    sendJson(response, 502, { error: "assistant_unavailable" });
  } finally {
    clearTimeout(timeout);
  }
}

async function analyzeVision(request, response) {
  if (!API_KEY) {
    sendJson(response, 503, { error: "assistant_not_configured" });
    return;
  }
  if (!rateAllowed(request)) {
    sendJson(response, 429, { error: "rate_limited" });
    return;
  }
  let body;
  try {
    body = await readJson(request, VISION_BODY_LIMIT);
  } catch (error) {
    sendJson(response, error.message === "body too large" ? 413 : 400, { error: "invalid_request" });
    return;
  }
  const mimeType = body && body.mimeType;
  const imageData = body && body.imageData;
  const allowedTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
  const validBase64 = typeof imageData === "string" && /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(imageData);
  if (!allowedTypes.has(mimeType) || !validBase64 || Buffer.from(imageData, "base64").byteLength > 900_000) {
    sendJson(response, 400, { error: "invalid_image" });
    return;
  }

  const prompt = [
    "You are a cautious visual-learning demo for children. Inspect only the visible hand pose in this single image.",
    "Do not claim to translate Egyptian Sign Language or ASL reliably. Do not invent a sign meaning from a generic gesture.",
    "Only identify a common hand pose when it is clearly visible. Otherwise set arabic to 'غير واضح' and english to 'Unclear'.",
    "Do not describe the child's identity, age, appearance, feelings, or surroundings. Keep the explanation short and kind.",
    "Return strict JSON with string keys arabic, english, explanation. Explain in Arabic that this is an experimental visual guess, not a verified sign translation."
  ].join(" ");
  const payload = {
    contents: [{
      role: "user",
      parts: [
        { text: prompt },
        { inlineData: { mimeType, data: imageData } }
      ]
    }],
    generationConfig: {
      responseMimeType: "application/json",
      responseSchema: {
        type: "OBJECT",
        properties: {
          arabic: { type: "STRING" },
          english: { type: "STRING" },
          explanation: { type: "STRING" }
        },
        required: ["arabic", "english", "explanation"]
      },
      maxOutputTokens: 180
    }
  };
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 30_000);
  try {
    const upstream = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(VISION_MODEL)}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": API_KEY },
      body: JSON.stringify(payload),
      signal: controller.signal
    });
    if (!upstream.ok) {
      sendJson(response, 502, { error: "vision_unavailable" });
      return;
    }
    const data = await upstream.json();
    const raw = data && data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts && data.candidates[0].content.parts[0] && data.candidates[0].content.parts[0].text;
    let result;
    try { result = JSON.parse(raw || ""); } catch (_) { result = null; }
    if (!result || typeof result.arabic !== "string" || typeof result.english !== "string" || typeof result.explanation !== "string") {
      sendJson(response, 502, { error: "empty_vision_response" });
      return;
    }
    sendJson(response, 200, {
      arabic: result.arabic.slice(0, 120),
      english: result.english.slice(0, 120),
      explanation: result.explanation.slice(0, 300)
    });
  } catch (_) {
    sendJson(response, 502, { error: "vision_unavailable" });
  } finally {
    clearTimeout(timeout);
  }
}

function publicFile(urlPath) {
  let pathname;
  try {
    pathname = decodeURIComponent(urlPath.split("?")[0]);
  } catch (_) {
    return null;
  }
  if (pathname === "/SIGN-BRIDGE-EGY" || pathname === "/SIGN-BRIDGE-EGY/") pathname = "/";
  else if (pathname.startsWith("/SIGN-BRIDGE-EGY/")) pathname = pathname.slice("/SIGN-BRIDGE-EGY".length);
  if (pathname === "/") pathname = "/index.html";
  const relative = pathname.replace(/^[/\\]+/, "");
  if (!/^(index\.html|styles\.css|app\.js|config\.js|sign-x-assistant\.html|assets\/we-mascots-2026\.jpeg|assets\/we-purple-background\.jpeg)$/.test(relative)) return null;
  return path.join(ROOT, relative);
}

const server = http.createServer(async (request, response) => {
  const url = new URL(request.url || "/", "http://localhost");
  if (url.pathname.startsWith("/api/") && !setCors(request, response)) {
    sendJson(response, 403, { error: "origin_not_allowed" });
    return;
  }
  if (request.method === "OPTIONS" && url.pathname.startsWith("/api/")) {
    response.writeHead(204);
    response.end();
    return;
  }
  if (request.method === "GET" && url.pathname === "/api/status") {
    sendJson(response, 200, { aiAvailable: Boolean(API_KEY) });
    return;
  }
  if (request.method === "POST" && url.pathname === "/api/chat") {
    await chat(request, response);
    return;
  }
  if (request.method === "POST" && url.pathname === "/api/vision") {
    await analyzeVision(request, response);
    return;
  }
  if (url.pathname.startsWith("/api/")) {
    sendJson(response, 404, { error: "not_found" });
    return;
  }
  if (request.method !== "GET" && request.method !== "HEAD") {
    response.writeHead(405, { Allow: "GET, HEAD" });
    response.end();
    return;
  }
  const file = publicFile(url.pathname);
  if (!file) {
    response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8", "X-Content-Type-Options": "nosniff" });
    response.end("Not found");
    return;
  }
  fs.readFile(file, (error, content) => {
    if (error) {
      response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8", "X-Content-Type-Options": "nosniff" });
      response.end("Not found");
      return;
    }
    const extension = path.extname(file);
    response.writeHead(200, {
      "Content-Type": mime[extension] || "application/octet-stream",
      "Cache-Control": extension === ".html" ? "no-cache" : "public, max-age=3600",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "strict-origin-when-cross-origin",
      "Permissions-Policy": "camera=(self), microphone=(self)"
    });
    response.end(request.method === "HEAD" ? undefined : content);
  });
});

server.listen(PORT, HOST, () => {
  console.log("SIGN BRIDGE EGY running on port " + PORT + (API_KEY ? " with AI enabled." : " in demo assistant mode."));
});

