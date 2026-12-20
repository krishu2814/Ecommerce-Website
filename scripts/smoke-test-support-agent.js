/**
 * Live smoke test for the Support & Refund Agent stack once Docker Compose is running:
 *   docker compose up -d --build
 *   node scripts/smoke-test-support-agent.js
 *
 * Optional env overrides:
 *   GATEWAY_URL=http://localhost:5014
 *   AI_URL=http://localhost:5018
 *   REFUND_URL=http://localhost:5019
 */
const axios = require("axios");

const GATEWAY_URL = process.env.GATEWAY_URL || "http://localhost:5014";
const AI_URL = process.env.AI_URL || "http://localhost:5018";
const REFUND_URL = process.env.REFUND_URL || "http://localhost:5019";

const run = async () => {
  const checks = [];
  const check = async (name, fn) => {
    try {
      await fn();
      checks.push({ name, ok: true });
      console.log(`PASS  ${name}`);
    } catch (err) {
      checks.push({ name, ok: false, error: err.response?.data || err.message });
      console.error(`FAIL  ${name}:`, err.response?.status || "", err.message);
    }
  };

  await check("AI-Service health", async () => {
    const res = await axios.get(`${AI_URL}/api/v1/health`, { timeout: 5000 });
    if (!res.data?.success) throw new Error("Unexpected health response");
  });

  await check("Refund-Service health", async () => {
    const res = await axios.get(`${REFUND_URL}/api/v1/health`, { timeout: 5000 });
    if (res.data?.status !== "healthy") throw new Error("Unexpected health response");
  });

  await check("Gateway public policy RAG search", async () => {
    const res = await axios.get(`${GATEWAY_URL}/api/v1/ai/support/policy/search`, {
      params: { q: "under 500 within 7 days prepaid" },
      timeout: 5000,
    });
    const ids = (res.data?.data?.policies || []).map((p) => p.policyId);
    if (!ids.includes("POL-RET-001")) {
      throw new Error(`Expected POL-RET-001 in ${JSON.stringify(ids)}`);
    }
  });

  await check("Gateway blocks unauthenticated /returns/review-queue", async () => {
    try {
      await axios.get(`${GATEWAY_URL}/api/v1/returns/review-queue`, { timeout: 5000 });
      throw new Error("Expected 401");
    } catch (err) {
      if (err.response?.status !== 401) throw err;
    }
  });

  await check("Gateway blocks unauthenticated /ai/support/chat", async () => {
    try {
      await axios.post(`${GATEWAY_URL}/api/v1/ai/support/chat`, { message: "hi" }, { timeout: 5000 });
      throw new Error("Expected 401");
    } catch (err) {
      if (err.response?.status !== 401) throw err;
    }
  });

  await check("AI-Service Prometheus /metrics", async () => {
    const res = await axios.get(`${AI_URL}/api/v1/metrics`, { timeout: 5000 });
    if (!String(res.data).includes("support_agent_requests_total")) {
      throw new Error("Missing support_agent_requests_total metric");
    }
  });

  await check("Refund-Service Prometheus /metrics", async () => {
    const res = await axios.get(`${REFUND_URL}/api/v1/metrics`, { timeout: 5000 });
    if (!String(res.data).includes("refund_policy_decisions_total")) {
      throw new Error("Missing refund_policy_decisions_total metric");
    }
  });

  const failed = checks.filter((c) => !c.ok);
  console.log(`\nSmoke summary: ${checks.length - failed.length}/${checks.length} passed`);
  process.exit(failed.length === 0 ? 0 : 1);
};

run();
