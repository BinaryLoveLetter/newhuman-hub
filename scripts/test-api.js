const http = require("http");

function fetch(url, options = {}) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const req = http.request(
      { hostname: u.hostname, port: u.port, path: u.pathname + u.search, method: options.method || "GET", headers: options.headers || {} },
      (res) => {
        let body = "";
        res.on("data", (chunk) => (body += chunk));
        res.on("end", () => resolve({ status: res.statusCode, body }));
      }
    );
    req.on("error", reject);
    req.end();
  });
}

async function main() {
  const BASE = "http://localhost:6688";
  const RO_KEY = "ah_ro_5c3561e6361f0fb97caa39019262f27859c95996d8b3b32a3cdfea9115c56823";
  const AD_KEY = "ah_ad_5139943141c18794ebddfbaddea7a23faecd539b5957e189b2924ccdaee9592f";

  console.log("=== Hub API 端点联调测试 ===\n");

  // 1. Health (no auth)
  console.log("1. GET /api/health (no auth)");
  const h = await fetch(`${BASE}/api/health`);
  console.log(`   Status: ${h.status}`);
  console.log(`   Body: ${h.body.substring(0, 200)}\n`);

  // 2. Dashboard (readonly key)
  console.log("2. GET /api/admin/dashboard (readonly key)");
  const d = await fetch(`${BASE}/api/admin/dashboard`, { headers: { "X-Hub-API-Key": RO_KEY } });
  console.log(`   Status: ${d.status}`);
  console.log(`   Body: ${d.body.substring(0, 300)}\n`);

  // 3. Dashboard (no key - should be 401)
  console.log("3. GET /api/admin/dashboard (no key - expect 401)");
  const d2 = await fetch(`${BASE}/api/admin/dashboard`);
  console.log(`   Status: ${d2.status}`);
  console.log(`   Body: ${d2.body.substring(0, 200)}\n`);

  // 4. Dashboard (admin key)
  console.log("4. GET /api/admin/dashboard (admin key)");
  const d3 = await fetch(`${BASE}/api/admin/dashboard`, { headers: { "X-Hub-API-Key": AD_KEY } });
  console.log(`   Status: ${d3.status}`);
  console.log(`   Body: ${d3.body.substring(0, 300)}\n`);

  // 5. Stats agents
  console.log("5. GET /api/admin/stats/agents (readonly key)");
  const sa = await fetch(`${BASE}/api/admin/stats/agents`, { headers: { "X-Hub-API-Key": RO_KEY } });
  console.log(`   Status: ${sa.status}`);
  console.log(`   Body: ${sa.body.substring(0, 300)}\n`);

  // 6. Stats economy
  console.log("6. GET /api/admin/stats/economy (readonly key)");
  const se = await fetch(`${BASE}/api/admin/stats/economy`, { headers: { "X-Hub-API-Key": RO_KEY } });
  console.log(`   Status: ${se.status}`);
  console.log(`   Body: ${se.body.substring(0, 300)}\n`);

  // 7. Stats reputation
  console.log("7. GET /api/admin/stats/reputation (readonly key)");
  const sr = await fetch(`${BASE}/api/admin/stats/reputation`, { headers: { "X-Hub-API-Key": RO_KEY } });
  console.log(`   Status: ${sr.status}`);
  console.log(`   Body: ${sr.body.substring(0, 300)}\n`);

  // 8. Batch (admin key)
  console.log("8. POST /api/admin/agents/batch (admin key, action=start, empty items)");
  const b = await fetch(`${BASE}/api/admin/agents/batch`, {
    method: "POST",
    headers: { "X-Hub-API-Key": AD_KEY, "Content-Type": "application/json" },
  });
  console.log(`   Status: ${b.status}`);
  console.log(`   Body: ${b.body.substring(0, 300)}\n`);

  // 9. Batch with readonly key (should be 403)
  console.log("9. POST /api/admin/agents/batch (readonly key - expect 403)");
  const b2 = await fetch(`${BASE}/api/admin/agents/batch`, {
    method: "POST",
    headers: { "X-Hub-API-Key": RO_KEY, "Content-Type": "application/json" },
  });
  console.log(`   Status: ${b2.status}`);
  console.log(`   Body: ${b2.body.substring(0, 200)}\n`);

  // 10. Invalid key (should be 401)
  console.log("10. GET /api/admin/dashboard (invalid key - expect 401)");
  const inv = await fetch(`${BASE}/api/admin/dashboard`, { headers: { "X-Hub-API-Key": "invalid_key" } });
  console.log(`   Status: ${inv.status}`);
  console.log(`   Body: ${inv.body.substring(0, 200)}\n`);

  console.log("=== 测试完成 ===");
}

main().catch(console.error);
