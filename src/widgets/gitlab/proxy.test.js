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

  it("builds a project request, whitelists filters, caps limit, and adds with_labels_details", async () => {
    httpProxy.mockResolvedValueOnce([
      200,
      "application/json",
      jsonBuffer([
        {
          id: 123,
          iid: 45,
          project_id: 678,
          title: "Example MR",
          draft: false,
          web_url: "https://gitlab.example.com/group/project/-/merge_requests/45",
          assignees: [{ name: "Jane Doe" }],
          labels: ["Frontend"],
          label_details: [{ name: "Frontend", color: "#e44c6a", text_color: "#ffffff" }],
          target_branch: "main",
          upvotes: 7,
          downvotes: 1,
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
    expect(url.searchParams.get("with_labels_details")).toBe("true");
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
          draft: false,
          assignees: "Jane Doe",
          labels: [{ name: "Frontend", color: "#e44c6a", textColor: "#ffffff" }],
          targetBranch: "main",
          upvotes: 7,
          downvotes: 1,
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

  it("normalizes draft boolean from API", async () => {
    httpProxy.mockResolvedValueOnce([
      200,
      "application/json",
      jsonBuffer([
        { id: 1, iid: 1, project_id: 100, title: "Draft: my feature", draft: true },
        { id: 2, iid: 2, project_id: 100, title: "Normal MR", draft: false },
        { id: 3, iid: 3, project_id: 100, title: "No draft field" },
      ]),
    ]);

    const res = await runProxy({ ...baseWidget, project: "g/p", columns: ["iid", "title"] });

    expect(res.body.rows[0].draft).toBe(true);
    expect(res.body.rows[1].draft).toBe(false);
    expect(res.body.rows[2].draft).toBe(false);
  });

  it("normalizes labels with colors from label_details, fallback for missing details", async () => {
    httpProxy.mockResolvedValueOnce([
      200,
      "application/json",
      jsonBuffer([
        {
          id: 1,
          iid: 1,
          project_id: 100,
          title: "MR",
          labels: ["Bug", "Feature", "NoDetail"],
          label_details: [
            { name: "Bug", color: "#ff0000", text_color: "#ffffff" },
            { name: "Feature", color: "#00ff00", text_color: "#000000" },
          ],
        },
      ]),
    ]);

    const res = await runProxy({ ...baseWidget, project: "g/p", columns: ["iid", "labels"] });

    expect(res.body.rows[0].labels).toEqual([
      { name: "Bug", color: "#ff0000", textColor: "#ffffff" },
      { name: "Feature", color: "#00ff00", textColor: "#000000" },
      { name: "NoDetail", color: "#6b7280", textColor: "#ffffff" },
    ]);
  });

  it("returns empty labels array when no labels", async () => {
    httpProxy.mockResolvedValueOnce([
      200,
      "application/json",
      jsonBuffer([{ id: 1, iid: 1, project_id: 100, title: "MR", labels: [] }]),
    ]);

    const res = await runProxy({ ...baseWidget, project: "g/p", columns: ["iid", "labels"] });

    expect(res.body.rows[0].labels).toEqual([]);
  });

  it("normalizes reviewers as array of names", async () => {
    httpProxy.mockResolvedValueOnce([
      200,
      "application/json",
      jsonBuffer([
        {
          id: 1,
          iid: 1,
          project_id: 100,
          title: "MR",
          reviewers: [{ name: "Alice" }, { name: "Bob" }],
        },
      ]),
    ]);

    const res = await runProxy({ ...baseWidget, project: "g/p", columns: ["iid", "reviewers"] });

    expect(res.body.rows[0].reviewers).toEqual(["Alice", "Bob"]);
  });

  it("normalizes downvotes", async () => {
    httpProxy.mockResolvedValueOnce([
      200,
      "application/json",
      jsonBuffer([
        { id: 1, iid: 1, project_id: 100, title: "MR", upvotes: 3, downvotes: 2 },
        { id: 2, iid: 2, project_id: 100, title: "MR2" },
      ]),
    ]);

    const res = await runProxy({ ...baseWidget, project: "g/p", columns: ["iid", "upvotes"] });

    expect(res.body.rows[0].upvotes).toBe(3);
    expect(res.body.rows[0].downvotes).toBe(2);
    expect(res.body.rows[1].downvotes).toBe(0);
  });

  it("maps pipeline status whitelist correctly", async () => {
    const cases = [
      ["success", "passed"],
      ["passed", "passed"],
      ["running", "running"],
      ["failed", "failed"],
      ["pending", "pending"],
      ["canceled", "canceled"],
      ["cancelled", "canceled"],
      ["skipped", "skipped"],
      ["manual", "skipped"],
      ["preparing", "skipped"],
      ["waiting_for_resource", "skipped"],
    ];

    for (const [raw, expected] of cases) {
      httpProxy.mockResolvedValueOnce([
        200,
        "application/json",
        jsonBuffer([{ id: 1, iid: 1, project_id: 100, title: "MR", head_pipeline: { status: raw } }]),
      ]);

      const res = await runProxy({ ...baseWidget, project: "g/p", columns: ["iid", "pipelineStatus"] });
      expect(res.body.rows[0].pipelineStatus, `raw="${raw}"`).toBe(expected);
    }
  });

  it("maps unknown pipeline status to warning and logs it", async () => {
    httpProxy.mockResolvedValueOnce([
      200,
      "application/json",
      jsonBuffer([{ id: 1, iid: 1, project_id: 100, title: "MR", head_pipeline: { status: "some_future_status" } }]),
    ]);

    const res = await runProxy({ ...baseWidget, project: "g/p", columns: ["iid", "pipelineStatus"] });

    expect(res.body.rows[0].pipelineStatus).toBe("warning");
    expect(logger.debug).toHaveBeenCalledWith(expect.stringContaining("Unknown"), expect.any(String));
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

  it("enriches resolvable discussion counts as { resolved, total } object", async () => {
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
    expect(res.body.rows[0].comments).toEqual({ resolved: 1, total: 2 });
  });

  it("returns { resolved: 0, total: 0 } when no resolvable threads", async () => {
    httpProxy
      .mockResolvedValueOnce([200, "application/json", jsonBuffer([{ id: 1, iid: 1, project_id: 100 }])])
      .mockResolvedValueOnce([
        200,
        "application/json",
        jsonBuffer([{ notes: [{ resolvable: false, resolved: false }] }]),
      ]);

    const res = await runProxy({ ...baseWidget, project: "g/p", columns: ["iid", "comments"] });

    expect(res.body.rows[0].comments).toEqual({ resolved: 0, total: 0 });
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
    expect(res.body.rows[0].comments).toEqual({ resolved: 0, total: 0 });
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
