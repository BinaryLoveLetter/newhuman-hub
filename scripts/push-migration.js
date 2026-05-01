const https = require("https");

const sql = [
  "ALTER TABLE public.transactions ADD COLUMN IF NOT EXISTS stripe_payment_intent_id TEXT;",
  "CREATE INDEX IF NOT EXISTS idx_transactions_stripe_payment_intent_id ON public.transactions(stripe_payment_intent_id) WHERE stripe_payment_intent_id IS NOT NULL;",
].join("\n");

const data = JSON.stringify({ query: sql });

const options = {
  hostname: "api.supabase.com",
  path: "/v1/projects/vqihkqlyugkwwsokzbpk/database/query",
  method: "POST",
  headers: {
    Authorization: "Bearer sbp_260e4ba71da538b24fef79910eb671f191dcebe0",
    "Content-Type": "application/json",
    "Content-Length": Buffer.byteLength(data),
  },
};

const req = https.request(options, (res) => {
  let body = "";
  res.on("data", (d) => (body += d));
  res.on("end", () => {
    console.log("Status:", res.statusCode);
    console.log("Response:", body);
  });
});

req.on("error", (e) => console.error("Error:", e.message));
req.write(data);
req.end();
