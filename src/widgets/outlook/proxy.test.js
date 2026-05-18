import { beforeEach, describe, expect, it, vi } from "vitest";

import createMockRes from "test-utils/create-mock-res";

const { httpProxy, getServiceWidget, logger } = vi.hoisted(() => ({
  httpProxy: vi.fn(),
  getServiceWidget: vi.fn(),
  logger: { debug: vi.fn(), error: vi.fn() },
}));

vi.mock("utils/logger", () => ({
  default: () => logger,
}));

vi.mock("utils/config/service-helpers", () => ({
  default: getServiceWidget,
}));

vi.mock("utils/proxy/http", () => ({
  httpProxy,
}));

import outlookProxyHandler, { configuredLimit } from "./proxy";

const baseWidget = {
  type: "outlook",
  tenantId: "tenant-id",
  clientId: "client-id",
  clientSecret: "client-secret",
  mailbox: "user@example.com",
};

function jsonBuffer(data) {
  return Buffer.from(JSON.stringify(data));
}

function request() {
  return { query: { group: "Services", service: "Outlook", endpoint: "unread", index: "0" } };
}

async function runProxy(widget = baseWidget) {
  getServiceWidget.mockResolvedValue(widget);
  const res = createMockRes();

  await outlookProxyHandler(request(), res);

  return res;
}

describe("widgets/outlook/proxy", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("clamps configured limits to the supported range", () => {
    expect(configuredLimit({})).toBe(10);
    expect(configuredLimit({ limit: "0" })).toBe(10);
    expect(configuredLimit({ limit: "3" })).toBe(3);
    expect(configuredLimit({ limit: "50" })).toBe(10);
    expect(configuredLimit({ limit: "5abc" })).toBe(10);
    expect(configuredLimit({ limit: "1.9" })).toBe(10);
  });

  it("fetches a token, unread count, and normalized unread messages", async () => {
    httpProxy
      .mockResolvedValueOnce([200, "application/json", jsonBuffer({ access_token: "access-token" })])
      .mockResolvedValueOnce([200, "application/json", jsonBuffer({ unreadItemCount: 15 })])
      .mockResolvedValueOnce([
        200,
        "application/json",
        jsonBuffer({
          value: [
            {
              id: "1",
              subject: "Hello",
              from: { emailAddress: { name: "Jane Doe", address: "jane@example.com" } },
              receivedDateTime: "2026-05-18T10:00:00Z",
              webLink: "https://outlook.office.com/mail/1",
              bodyPreview: "must not be returned",
            },
            {
              id: "2",
              subject: "Unsafe link",
              from: { emailAddress: { address: "bot@example.com" } },
              receivedDateTime: "2026-05-18T09:00:00Z",
              webLink: "javascript:alert(1)",
            },
          ],
        }),
      ]);

    const res = await runProxy({ ...baseWidget, limit: 10 });

    expect(httpProxy).toHaveBeenCalledTimes(3);

    const [tokenUrl, tokenParams] = httpProxy.mock.calls[0];
    expect(tokenUrl).toBe("https://login.microsoftonline.com/tenant-id/oauth2/v2.0/token");
    expect(tokenParams.method).toBe("POST");
    expect(tokenParams.body).toContain("client_id=client-id");
    expect(tokenParams.body).toContain("scope=https%3A%2F%2Fgraph.microsoft.com%2F.default");
    expect(tokenParams.body).toContain("client_secret=client-secret");

    expect(httpProxy.mock.calls[1][0]).toBe("https://graph.microsoft.com/v1.0/users/user%40example.com/mailFolders/inbox");
    expect(httpProxy.mock.calls[1][1].headers.Authorization).toBe("Bearer access-token");

    const messagesUrl = httpProxy.mock.calls[2][0];
    expect(messagesUrl.pathname).toBe("/v1.0/users/user%40example.com/mailFolders/inbox/messages");
    expect(messagesUrl.searchParams.get("$filter")).toBe(
      "receivedDateTime ge 1900-01-01T00:00:00Z and isRead eq false",
    );
    expect(messagesUrl.searchParams.get("$orderby")).toBe("receivedDateTime desc");
    expect(messagesUrl.searchParams.get("$top")).toBe("10");
    expect(messagesUrl.searchParams.get("$select")).toBe("subject,from,receivedDateTime,webLink");

    expect(res.statusCode).toBe(200);
    expect(res.body).toEqual({
      unreadCount: 15,
      extraCount: 13,
      messages: [
        {
          id: "1",
          subject: "Hello",
          sender: "Jane Doe",
          receivedDateTime: "2026-05-18T10:00:00Z",
          webLink: "https://outlook.office.com/mail/1",
        },
        {
          id: "2",
          subject: "Unsafe link",
          sender: "bot@example.com",
          receivedDateTime: "2026-05-18T09:00:00Z",
          webLink: "",
        },
      ],
    });
  });

  it("returns empty message data without an overflow count", async () => {
    httpProxy
      .mockResolvedValueOnce([200, "application/json", jsonBuffer({ access_token: "access-token" })])
      .mockResolvedValueOnce([200, "application/json", jsonBuffer({ unreadItemCount: 0 })])
      .mockResolvedValueOnce([200, "application/json", jsonBuffer({ value: [] })]);

    const res = await runProxy();

    expect(res.statusCode).toBe(200);
    expect(res.body).toEqual({ unreadCount: 0, extraCount: 0, messages: [] });
  });

  it("rejects missing required configuration", async () => {
    const res = await runProxy({ ...baseWidget, clientSecret: undefined });

    expect(res.statusCode).toBe(400);
    expect(res.body.error).toBe("Outlook widget requires tenantId, clientId, clientSecret, and mailbox");
    expect(httpProxy).not.toHaveBeenCalled();
  });

  it("rejects invalid service widgets", async () => {
    const res = await runProxy({ ...baseWidget, type: "not-outlook" });

    expect(res.statusCode).toBe(400);
    expect(res.body.error).toBe("Invalid proxy service type");
    expect(httpProxy).not.toHaveBeenCalled();
  });

  it("rejects missing or unsupported mapped endpoints", async () => {
    getServiceWidget.mockResolvedValue(baseWidget);
    const res = createMockRes();

    await outlookProxyHandler({ query: { group: "Services", service: "Outlook", index: "0" } }, res);

    expect(res.statusCode).toBe(403);
    expect(res.body.error).toBe("Unsupported service endpoint");
    expect(httpProxy).not.toHaveBeenCalled();
  });

  it("returns sanitized token endpoint errors without tokens", async () => {
    httpProxy.mockResolvedValueOnce([
      401,
      "application/json",
      jsonBuffer({
        error: "invalid_client",
        access_token: "should-hide",
        refresh_token: "should-hide",
        nested: { id_token: "should-hide", client_secret: "should-hide" },
      }),
    ]);

    const res = await runProxy();

    expect(res.statusCode).toBe(401);
    expect(res.body.error).toMatchObject({ message: "HTTP Error 401" });
    expect(res.body.error.data.access_token).toBe("***");
    expect(res.body.error.data.refresh_token).toBe("***");
    expect(res.body.error.data.nested.id_token).toBe("***");
    expect(res.body.error.data.nested.client_secret).toBe("***");
    expect(JSON.stringify(res.body)).not.toContain("client-secret");
    expect(JSON.stringify(logger.error.mock.calls)).not.toContain("should-hide");
  });

  it.each([403, 404, 429, 500])("returns Graph count HTTP %s errors", async (status) => {
    httpProxy
      .mockResolvedValueOnce([200, "application/json", jsonBuffer({ access_token: "access-token" })])
      .mockResolvedValueOnce([status, "application/json", jsonBuffer({ error: { message: "Graph failed" } })]);

    const res = await runProxy();

    expect(res.statusCode).toBe(status);
    expect(res.body.error).toMatchObject({ message: `HTTP Error ${status}` });
  });

  it.each([403, 404, 429, 500])("returns Graph messages HTTP %s errors", async (status) => {
    httpProxy
      .mockResolvedValueOnce([200, "application/json", jsonBuffer({ access_token: "access-token" })])
      .mockResolvedValueOnce([200, "application/json", jsonBuffer({ unreadItemCount: 2 })])
      .mockResolvedValueOnce([status, "application/json", jsonBuffer({ error: { message: "Graph failed" } })]);

    const res = await runProxy();

    expect(res.statusCode).toBe(status);
    expect(res.body.error).toMatchObject({ message: `HTTP Error ${status}` });
  });

  it("returns invalid data errors for malformed Graph responses", async () => {
    httpProxy
      .mockResolvedValueOnce([200, "application/json", jsonBuffer({ access_token: "access-token" })])
      .mockResolvedValueOnce([200, "application/json", Buffer.from("not-json")]);

    const res = await runProxy();

    expect(res.statusCode).toBe(500);
    expect(res.body.error.message).toBe("Invalid Graph response");
  });
});
