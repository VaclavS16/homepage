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

import gitlabProxyHandler from "./proxy";

const baseWidget = {
  type: "gitlab",
  url: "https://gitlab.example.com",
  key: "token",
};

function jsonBuffer(data) {
  return Buffer.from(JSON.stringify(data));
}

function request() {
  return { query: { group: "Services", service: "GitLab", endpoint: "merge_requests", index: "0" } };
}

async function runProxy(widget) {
  getServiceWidget.mockResolvedValue(widget);
  const res = createMockRes();

  await gitlabProxyHandler(request(), res);

  return res;
}

describe("widgets/gitlab/proxy", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("builds a project request, whitelists filters, and caps limit", async () => {
    httpProxy.mockResolvedValueOnce([
      200,
      "application/json",
      jsonBuffer([
        {
          id: 123,
          iid: 45,
          project_id: 678,
          title: "Example MR",
          web_url: "https://gitlab.example.com/group/project/-/merge_requests/45",
          assignees: [{ name: "Jane Doe" }],
          labels: ["Frontend"],
          target_branch: "main",
          upvotes: 7,
        },
      ]),
    ]);

    const res = await runProxy({
      ...baseWidget,
      source: "project",
      project: "my-group/my-project",
      columns: ["iid", "title", "assignees", "labels", "targetBranch", "upvotes"],
      filters: {
        state: "opened",
        reviewer_username: "merge-request-pool",
        unsupported: "ignored",
      },
      limit: 50,
    });

    const [url, params] = httpProxy.mock.calls[0];
    expect(url.pathname).toBe("/api/v4/projects/my-group%2Fmy-project/merge_requests");
    expect(url.searchParams.get("state")).toBe("opened");
    expect(url.searchParams.get("scope")).toBe("all");
    expect(url.searchParams.get("reviewer_username")).toBe("merge-request-pool");
    expect(url.searchParams.has("unsupported")).toBe(false);
    expect(url.searchParams.get("per_page")).toBe("20");
    expect(params.headers["PRIVATE-TOKEN"]).toBe("token");
    expect(res.statusCode).toBe(200);
    expect(res.body).toMatchObject({
      columns: ["iid", "title", "assignees", "labels", "targetBranch", "upvotes"],
      rows: [
        {
          id: 123,
          iid: 45,
          projectId: 678,
          title: "Example MR",
          assignees: "Jane Doe",
          labels: "Frontend",
          targetBranch: "main",
          upvotes: 7,
        },
      ],
    });
  });

  it("preserves an explicitly configured scope", async () => {
    httpProxy.mockResolvedValueOnce([200, "application/json", jsonBuffer([])]);

    await runProxy({ ...baseWidget, filters: { scope: "assigned_to_me" } });

    expect(httpProxy.mock.calls[0][0].searchParams.get("scope")).toBe("assigned_to_me");
  });

  it("selects group and all sources", async () => {
    httpProxy.mockResolvedValueOnce([200, "application/json", jsonBuffer([])]);

    await runProxy({ ...baseWidget, source: "group", group: "my-group/subgroup" });

    expect(httpProxy.mock.calls[0][0].pathname).toBe("/api/v4/groups/my-group%2Fsubgroup/merge_requests");

    httpProxy.mockResolvedValueOnce([200, "application/json", jsonBuffer([])]);

    await runProxy(baseWidget);

    expect(httpProxy.mock.calls[1][0].pathname).toBe("/api/v4/merge_requests");
  });

  it("does not double encode pre-encoded project paths", async () => {
    httpProxy.mockResolvedValueOnce([200, "application/json", jsonBuffer([])]);

    await runProxy({ ...baseWidget, source: "project", project: "my-group%2Fmy-project" });

    expect(httpProxy.mock.calls[0][0].pathname).toBe("/api/v4/projects/my-group%2Fmy-project/merge_requests");
  });

  it("enriches missing pipeline status from merge request details", async () => {
    httpProxy
      .mockResolvedValueOnce([
        200,
        "application/json",
        jsonBuffer([
          {
            id: 1,
            iid: 1,
            project_id: 100,
            title: "With status",
            head_pipeline: { detailed_status: { label: "passed" } },
          },
          { id: 2, iid: 2, project_id: 100, title: "Needs status" },
        ]),
      ])
      .mockResolvedValueOnce([
        200,
        "application/json",
        jsonBuffer({ head_pipeline: { detailed_status: { text: "failed" } } }),
      ]);

    const res = await runProxy({ ...baseWidget, project: "my-group/my-project", columns: ["iid", "pipelineStatus"] });

    expect(httpProxy).toHaveBeenCalledTimes(2);
    expect(httpProxy.mock.calls[1][0].pathname).toBe("/api/v4/projects/100/merge_requests/2");
    expect(res.body.rows[0].pipelineStatus).toBe("passed");
    expect(res.body.rows[1].pipelineStatus).toBe("failed");
  });

  it("enriches resolvable discussion counts", async () => {
    httpProxy
      .mockResolvedValueOnce([200, "application/json", jsonBuffer([{ id: 1, iid: 1, project_id: 100 }])])
      .mockResolvedValueOnce([
        200,
        "application/json",
        jsonBuffer([
          { notes: [{ resolvable: true, resolved: true }, { resolvable: false, resolved: false }] },
          { notes: [{ resolvable: true, resolved: false }, { resolvable: true, resolved: true }] },
          { notes: [{ resolvable: false, resolved: false }] },
        ]),
      ]);

    const res = await runProxy({ ...baseWidget, project: "my-group/my-project", columns: ["iid", "comments"] });

    expect(httpProxy.mock.calls[1][0].pathname).toBe("/api/v4/projects/100/merge_requests/1/discussions");
    expect(res.body.rows[0].comments).toBe("1 of 2 threads resolved");
  });

  it("keeps rows when enrichment requests fail", async () => {
    httpProxy
      .mockResolvedValueOnce([200, "application/json", jsonBuffer([{ id: 1, iid: 1, project_id: 100 }])])
      .mockResolvedValueOnce([500, "application/json", jsonBuffer({ message: "pipeline failed" })])
      .mockResolvedValueOnce([500, "application/json", jsonBuffer({ message: "discussion failed" })]);

    const res = await runProxy({
      ...baseWidget,
      project: "my-group/my-project",
      columns: ["iid", "pipelineStatus", "comments"],
    });

    expect(res.statusCode).toBe(200);
    expect(res.body.rows[0].pipelineStatus).toBe("");
    expect(res.body.rows[0].comments).toBe("");
  });

  it("returns upstream list errors", async () => {
    httpProxy.mockResolvedValueOnce([401, "application/json", jsonBuffer({ message: "unauthorized" })]);

    const res = await runProxy({ ...baseWidget, project: "my-group/my-project" });

    expect(res.statusCode).toBe(401);
    expect(res.body.error).toMatchObject({ message: "HTTP Error 401" });
  });

  it("rejects missing source configuration", async () => {
    const res = await runProxy({ ...baseWidget, source: "group" });

    expect(res.statusCode).toBe(400);
    expect(res.body.error).toBe("GitLab group source requires group");
    expect(httpProxy).not.toHaveBeenCalled();
  });
});
