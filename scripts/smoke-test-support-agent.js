/**
 * Live smoke test for the Support & Refund Agent stack once Docker Compose is running:
 *   docker compose -f docker-compose.yml -f docker-compose.local.yml up -d --build
 *   node scripts/smoke-test-support-agent.js
 *
 * Uses Node.js built-in fetch (zero external package dependencies).
 */
const GATEWAY_URL = process.env.GATEWAY_URL || "http://localhost:5014";
const AI_URL = process.env.AI_URL || "http://localhost:5018";
const REFUND_URL = process.env.REFUND_URL || "http://localhost:5019";

const requestJson = async (url, { method = "GET", headers = {}, body = undefined } = {}) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const res = await fetch(url, {
      method,
      headers: {
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
        ...headers,
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
    const text = await res.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {
      json = text;
    }
    return { status: res.status, data: json };
  } finally {
    clearTimeout(timer);
  }
};

const run = async () => {
  const checks = [];
  const check = async (name, fn) => {
    try {
      await fn();
      checks.push({ name, ok: true });
      console.log(`PASS  ${name}`);
    } catch (err) {
      checks.push({ name, ok: false, error: err.message });
      console.error(`FAIL  ${name}: ${err.message}`);
    }
  };

  await check("AI-Service health", async () => {
    const res = await requestJson(`${AI_URL}/api/v1/health`);
    if (res.status !== 200 || !res.data?.success) {
      throw new Error(`status=${res.status}`);
    }
  });

  await check("Refund-Service health", async () => {
    const res = await requestJson(`${REFUND_URL}/api/v1/health`);
    if (res.status !== 200 || res.data?.status !== "healthy") {
      throw new Error(`status=${res.status}`);
    }
  });

  await check("Gateway public policy RAG search", async () => {
    const q = encodeURIComponent("under 500 within 7 days prepaid");
    const res = await requestJson(`${GATEWAY_URL}/api/v1/ai/support/policy/search?q=${q}`);
    const ids = (res.data?.data?.policies || []).map((p) => p.policyId);
    if (res.status !== 200 || !ids.includes("POL-RET-001")) {
      throw new Error(`status=${res.status}, ids=${JSON.stringify(ids)}`);
    }
  });

  await check("Gateway blocks unauthenticated /returns/review-queue", async () => {
    const res = await requestJson(`${GATEWAY_URL}/api/v1/returns/review-queue`);
    if (res.status !== 401) {
      throw new Error(`Expected 401, got ${res.status}`);
    }
  });

  await check("Gateway blocks unauthenticated /ai/support/chat", async () => {
    const res = await requestJson(`${GATEWAY_URL}/api/v1/ai/support/chat`, {
      method: "POST",
      body: { message: "hi" },
    });
    if (res.status !== 401) {
      throw new Error(`Expected 401, got ${res.status}`);
    }
  });

  await check("Auth-Service blocks self-signup as admin", async () => {
    const res = await requestJson(`${GATEWAY_URL}/api/v1/auth/signup`, {
      method: "POST",
      body: {
        email: `evil_${Date.now()}@test.com`,
        password: "Password123!",
        role: "admin",
      },
    });
    if (res.status !== 403) {
      throw new Error(`Expected 403, got ${res.status}`);
    }
  });

  await check("Customer signup + policy-grounded Support Agent chat + RBAC check", async () => {
    const email = `smoke_${Date.now()}@test.com`;
    const signup = await requestJson(`${GATEWAY_URL}/api/v1/auth/signup`, {
      method: "POST",
      body: { userName: "Smoke User", email, password: "Password123!" },
    });
    if (signup.status !== 201 || !signup.data?.data?.token) {
      throw new Error(`Signup failed: status=${signup.status}`);
    }
    const token = signup.data.data.token;

    // Customer cannot access admin review queue
    const rq = await requestJson(`${GATEWAY_URL}/api/v1/returns/review-queue`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (rq.status !== 403) {
      throw new Error(`Expected 403 on review-queue for customer, got ${rq.status}`);
    }

    // Policy Q&A via SupportRefundAgent
    const chat = await requestJson(`${GATEWAY_URL}/api/v1/ai/support/chat`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      body: { message: "What is your return policy for damaged items under 500 INR?" },
    });
    const chatData = chat.data?.data;
    if (chat.status !== 200 || !chatData?.citations?.length) {
      throw new Error(`Support chat failed: status=${chat.status}, data=${JSON.stringify(chat.data)}`);
    }
  });

  await check("AI-Service Prometheus /metrics", async () => {
    const res = await requestJson(`${AI_URL}/api/v1/metrics`);
    if (res.status !== 200 || !String(res.data).includes("support_agent_requests_total")) {
      throw new Error("Missing support_agent_requests_total metric");
    }
  });

  await check("Refund-Service Prometheus /metrics", async () => {
    const res = await requestJson(`${REFUND_URL}/api/v1/metrics`);
    if (res.status !== 200 || !String(res.data).includes("refund_policy_decisions_total")) {
      throw new Error("Missing refund_policy_decisions_total metric");
    }
  });

  const failed = checks.filter((c) => !c.ok);
  console.log(`\nSmoke summary: ${checks.length - failed.length}/${checks.length} passed`);
  process.exit(failed.length === 0 ? 0 : 1);
};

run();
