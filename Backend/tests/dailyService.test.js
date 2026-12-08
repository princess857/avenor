import assert from "node:assert/strict";
import { after, test } from "node:test";

const originalApiKey = process.env.DAILY_API_KEY;
const originalDomain = process.env.DAILY_DOMAIN;
const originalFetch = globalThis.fetch;
process.env.DAILY_API_KEY = "test-daily-api-key";
process.env.DAILY_DOMAIN = "test-hospital";

const dailyService = await import("../services/dailyService.js");

after(() => {
  if (originalApiKey === undefined) delete process.env.DAILY_API_KEY;
  else process.env.DAILY_API_KEY = originalApiKey;
  if (originalDomain === undefined) delete process.env.DAILY_DOMAIN;
  else process.env.DAILY_DOMAIN = originalDomain;
  globalThis.fetch = originalFetch;
});

test("creates Daily rooms through the authenticated REST API", async () => {
  let request;
  globalThis.fetch = async (url, options) => {
    request = { url, options };
    return new Response(JSON.stringify({ name: "test-room", url: "https://test-hospital.daily.co/test-room" }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  };

  const room = await dailyService.createVideoRoom("test-room");
  assert.equal(room.name, "test-room");
  assert.equal(request.url, "https://api.daily.co/v1/rooms");
  assert.equal(request.options.headers.Authorization, "Bearer test-daily-api-key");
  assert.equal(JSON.parse(request.options.body).name, "test-room");
});

test("creates a scoped meeting token and builds the configured room URL", async () => {
  let request;
  globalThis.fetch = async (url, options) => {
    request = { url, options };
    return new Response(JSON.stringify({ token: "test-token" }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  };

  const result = await dailyService.createMeetingToken("test-room", "patient-1", "Patient", false, 30);
  const tokenRequest = JSON.parse(request.options.body);
  assert.equal(request.url, "https://api.daily.co/v1/meeting-tokens");
  assert.equal(tokenRequest.properties.room_name, "test-room");
  assert.equal(tokenRequest.properties.user_id, "patient-1");
  assert.equal(tokenRequest.properties.is_owner, false);
  assert.equal(result.token, "test-token");
  assert.equal(dailyService.getRoomUrl("test-room"), "https://test-hospital.daily.co/test-room");
});

test("reports missing credentials and provider errors without crashing module import", async () => {
  const apiKey = process.env.DAILY_API_KEY;
  delete process.env.DAILY_API_KEY;
  assert.equal(dailyService.isConfigured(), false);
  await assert.rejects(
    dailyService.createVideoRoom("test-room"),
    /Daily\.co is not configured\. Set DAILY_API_KEY/
  );
  process.env.DAILY_API_KEY = apiKey;

  globalThis.fetch = async () => new Response(JSON.stringify({ info: "Invalid API key" }), {
    status: 401,
    headers: { "Content-Type": "application/json" },
  });
  await assert.rejects(
    dailyService.getVideoRoom("test-room"),
    /Daily\.co request failed: Invalid API key/
  );
});
