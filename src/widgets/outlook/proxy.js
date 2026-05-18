import getServiceWidget from "utils/config/service-helpers";
import createLogger from "utils/logger";
import { sanitizeErrorURL } from "utils/proxy/api-helpers";
import { httpProxy } from "utils/proxy/http";

const logger = createLogger("outlookProxyHandler");

const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 10;
const GRAPH_BASE_URL = "https://graph.microsoft.com";
const MESSAGE_FILTER = "receivedDateTime ge 1900-01-01T00:00:00Z and isRead eq false";
const SENSITIVE_KEYS = new Set(["access_token", "refresh_token", "id_token", "client_secret", "clientSecret", "secret", "password"]);

function asJson(data) {
  if (Buffer.isBuffer(data)) return JSON.parse(data.toString());
  if (typeof data === "string") return JSON.parse(data);
  return data;
}

function redactSensitiveData(data) {
  if (Array.isArray(data)) return data.map(redactSensitiveData);

  if (data && typeof data === "object") {
    return Object.fromEntries(
      Object.entries(data).map(([key, value]) => [key, SENSITIVE_KEYS.has(key) ? "***" : redactSensitiveData(value)]),
    );
  }

  return data;
}

function safeData(data) {
  try {
    return redactSensitiveData(asJson(data));
  } catch (e) {
    return Buffer.isBuffer(data) ? data.toString() : data;
  }
}

export function configuredLimit(widget) {
  if (widget?.limit === undefined || widget?.limit === null || widget?.limit === "") return DEFAULT_LIMIT;

  const limit = Number(widget.limit);
  if (!Number.isInteger(limit) || limit < 1) return DEFAULT_LIMIT;
  return Math.min(limit, MAX_LIMIT);
}

function graphInboxUrl(mailbox) {
  return `${GRAPH_BASE_URL}/v1.0/users/${encodeURIComponent(mailbox)}/mailFolders/inbox`;
}

function graphMessagesUrl(mailbox, limit) {
  const url = new URL(`${graphInboxUrl(mailbox)}/messages`);
  url.searchParams.set("$filter", MESSAGE_FILTER);
  url.searchParams.set("$orderby", "receivedDateTime desc");
  url.searchParams.set("$top", `${limit}`);
  url.searchParams.set("$select", "subject,from,receivedDateTime,webLink");
  return url;
}

function authOptions(accessToken) {
  return {
    method: "GET",
    headers: {
      Accept: "application/json",
      Authorization: `Bearer ${accessToken}`,
    },
  };
}

function normalizeMessage(message) {
  return {
    id: message?.id ?? "",
    subject: message?.subject ?? "",
    sender: message?.from?.emailAddress?.name || message?.from?.emailAddress?.address || "",
    receivedDateTime: message?.receivedDateTime ?? "",
    webLink: safeWebLink(message?.webLink),
  };
}

function safeWebLink(value) {
  if (!value) return "";

  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.toString() : "";
  } catch (e) {
    return "";
  }
}

async function getAccessToken(widget) {
  const url = `https://login.microsoftonline.com/${encodeURIComponent(widget.tenantId)}/oauth2/v2.0/token`;
  const body = new URLSearchParams({
    client_id: widget.clientId,
    scope: "https://graph.microsoft.com/.default",
    client_secret: widget.clientSecret,
    grant_type: "client_credentials",
  }).toString();

  const [status, , data] = await httpProxy(url, {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body,
  });

  if (status !== 200) {
    logger.error("Error getting Outlook access token: %d. Data: %s", status, JSON.stringify(safeData(data)));
    return { error: { status, message: `HTTP Error ${status}`, url, data: safeData(data) } };
  }

  try {
    const tokenData = asJson(data);
    if (!tokenData?.access_token) return { error: { status: 500, message: "Missing access token", url } };
    return { accessToken: tokenData.access_token };
  } catch (e) {
    return { error: { status: 500, message: "Invalid token response", url, data: safeData(data) } };
  }
}

async function fetchJson(url, accessToken) {
  const [status, , data] = await httpProxy(url, authOptions(accessToken));
  if (status !== 200) return { error: { status, message: `HTTP Error ${status}`, url, data: safeData(data) } };

  try {
    return { data: asJson(data) };
  } catch (e) {
    return { error: { status: 500, message: "Invalid Graph response", url, data: safeData(data) } };
  }
}

function graphError(error) {
  return {
    message: error.message,
    url: sanitizeErrorURL(error.url),
    data: error.data,
  };
}

export default async function outlookProxyHandler(req, res) {
  const { group, service, endpoint, index } = req.query;

  if (!group || !service) {
    logger.debug("Invalid or missing service '%s' or group '%s'", service, group);
    return res.status(400).json({ error: "Invalid proxy service type" });
  }

  if (endpoint !== "unread") {
    logger.debug("Unsupported Outlook endpoint: %s", endpoint);
    return res.status(403).json({ error: "Unsupported service endpoint" });
  }

  const widget = await getServiceWidget(group, service, index);

  if (!widget || widget.type !== "outlook") {
    logger.debug("Invalid or missing Outlook widget for service '%s' in group '%s'", service, group);
    return res.status(400).json({ error: "Invalid proxy service type" });
  }

  if (!widget.tenantId || !widget.clientId || !widget.clientSecret || !widget.mailbox) {
    return res.status(400).json({ error: "Outlook widget requires tenantId, clientId, clientSecret, and mailbox" });
  }

  const { accessToken, error: tokenError } = await getAccessToken(widget);
  if (tokenError) return res.status(tokenError.status).json({ error: graphError(tokenError) });

  const countUrl = graphInboxUrl(widget.mailbox);
  const { data: countData, error: countError } = await fetchJson(countUrl, accessToken);
  if (countError) return res.status(countError.status).json({ error: graphError(countError) });

  const limit = configuredLimit(widget);
  const messagesUrl = graphMessagesUrl(widget.mailbox, limit);
  const { data: messagesData, error: messagesError } = await fetchJson(messagesUrl, accessToken);
  if (messagesError) return res.status(messagesError.status).json({ error: graphError(messagesError) });

  const unreadCount = Number.isFinite(countData?.unreadItemCount) ? countData.unreadItemCount : 0;
  const messages = Array.isArray(messagesData?.value) ? messagesData.value.slice(0, limit).map(normalizeMessage) : [];
  const extraCount = Math.max(0, unreadCount - messages.length);

  return res.status(200).json({ unreadCount, extraCount, messages });
}
