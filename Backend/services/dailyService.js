const DAILY_API_URL = "https://api.daily.co/v1";

const getDailyConfig = () => ({
  apiKey: process.env.DAILY_API_KEY?.trim(),
  domain: process.env.DAILY_DOMAIN?.trim(),
});

const dailyRequest = async (path, { method = "GET", body } = {}) => {
  const { apiKey } = getDailyConfig();
  if (!apiKey) {
    throw new Error("Daily.co is not configured. Set DAILY_API_KEY.");
  }

  const response = await fetch(`${DAILY_API_URL}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${apiKey}`,
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const responseText = await response.text();

  let result = {};
  if (responseText) {
    try {
      const parsedResponse = JSON.parse(responseText);
      if (!parsedResponse || typeof parsedResponse !== "object" || Array.isArray(parsedResponse)) {
        throw new Error("Expected a JSON object.");
      }
      result = parsedResponse;
    } catch {
      throw new Error(`Daily.co returned an invalid response (HTTP ${response.status}).`);
    }
  }

  if (!response.ok) {
    const message = typeof result.info === "string"
      ? result.info
      : typeof result.error === "string"
        ? result.error
        : `HTTP ${response.status}`;
    throw new Error(`Daily.co request failed: ${message}`);
  }

  return result;
};

export const createVideoRoom = async (roomName, options = {}) => {
  const roomConfig = {
    name: roomName,
    privacy: "private",
    properties: {
      enable_prejoin_ui: true,
      enable_knocking: true,
      start_video_off: true,
      start_audio_off: false,
      lang: "en",
      ...options.properties,
    },
  };

  return dailyRequest("/rooms", { method: "POST", body: roomConfig });
};

export const getVideoRoom = async (roomName) => {
  return dailyRequest(`/rooms/${encodeURIComponent(roomName)}`);
};

export const deleteVideoRoom = async (roomName) => {
  await dailyRequest(`/rooms/${encodeURIComponent(roomName)}`, { method: "DELETE" });
  return { success: true };
};

export const createMeetingToken = async (roomName, userId, userName, isOwner = false, expMinutes = 60) => {
  return dailyRequest("/meeting-tokens", {
    method: "POST",
    body: {
      properties: {
        room_name: roomName,
        user_name: userName,
        user_id: String(userId),
        is_owner: isOwner,
        exp: Math.floor(Date.now() / 1000) + expMinutes * 60,
        enable_prejoin_ui: true,
        start_video_off: true,
        start_audio_off: false,
      },
    },
  });
};

export const getRoomUrl = (roomName) => {
  const { domain } = getDailyConfig();
  if (!domain) {
    throw new Error("DAILY_DOMAIN is not configured.");
  }

  const host = domain.replace(/^https?:\/\//i, "").replace(/\/+$/, "");
  const dailyHost = host.includes(".") ? host : `${host}.daily.co`;
  return `https://${dailyHost}/${encodeURIComponent(roomName)}`;
};

export const isConfigured = () => {
  const { apiKey, domain } = getDailyConfig();
  return Boolean(apiKey && domain);
};
