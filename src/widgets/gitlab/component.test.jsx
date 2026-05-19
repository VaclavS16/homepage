// @vitest-environment jsdom

import { screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { renderWithProviders } from "test-utils/render-with-providers";
import { expectBlockValue } from "test-utils/widget-assertions";

const { useWidgetAPI } = vi.hoisted(() => ({ useWidgetAPI: vi.fn() }));
vi.mock("utils/proxy/use-widget-api", () => ({ default: useWidgetAPI }));

import Component from "./component";

describe("widgets/gitlab/component", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders placeholders while loading", () => {
    useWidgetAPI.mockReturnValue({ data: undefined, error: undefined });

    const { container } = renderWithProviders(<Component service={{ widget: { type: "gitlab", url: "http://x" } }} />, {
      settings: { hideErrors: false },
    });

    expect(container.querySelectorAll(".service-block")).toHaveLength(4);
    expect(screen.getByText("gitlab.groups")).toBeInTheDocument();
    expect(screen.getByText("gitlab.issues")).toBeInTheDocument();
    expect(screen.getByText("gitlab.merges")).toBeInTheDocument();
    expect(screen.getByText("gitlab.projects")).toBeInTheDocument();
    expect(screen.getAllByText("-")).toHaveLength(4);
  });

  it("renders error UI when widget API errors", () => {
    useWidgetAPI.mockReturnValue({ data: undefined, error: { message: "nope" } });

    renderWithProviders(<Component service={{ widget: { type: "gitlab", url: "http://x" } }} />, {
      settings: { hideErrors: false },
    });

    expect(screen.getAllByText(/widget\.api_error/i).length).toBeGreaterThan(0);
    expect(screen.getByText("nope")).toBeInTheDocument();
  });

  it("renders counts when loaded", () => {
    useWidgetAPI.mockReturnValue({
      data: { groups_count: 1, issues_count: 2, merge_requests_count: 3, projects_count: 4 },
      error: undefined,
    });

    const { container } = renderWithProviders(<Component service={{ widget: { type: "gitlab", url: "http://x" } }} />, {
      settings: { hideErrors: false },
    });

    expectBlockValue(container, "gitlab.groups", 1);
    expectBlockValue(container, "gitlab.issues", 2);
    expectBlockValue(container, "gitlab.merges", 3);
    expectBlockValue(container, "gitlab.projects", 4);
  });

  it("renders merge request table placeholders while loading", () => {
    useWidgetAPI.mockReturnValue({ data: undefined, error: undefined });

    renderWithProviders(
      <Component
        service={{ widget: { type: "gitlab", url: "http://x", view: "mergeRequests", columns: ["iid", "title"] } }}
      />,
      { settings: { hideErrors: false } },
    );

    expect(useWidgetAPI).toHaveBeenCalledWith(expect.objectContaining({ type: "gitlab" }), "merge_requests");
    expect(screen.getByRole("table", { name: "gitlab.mergeRequests" })).toBeInTheDocument();
    expect(screen.getByText("gitlab.columns.iid")).toBeInTheDocument();
    expect(screen.getByText("gitlab.columns.title")).toBeInTheDocument();
    expect(screen.getAllByText("-")).toHaveLength(4);
  });

  it("renders merge request table error UI", () => {
    useWidgetAPI.mockReturnValue({ data: undefined, error: { message: "nope" } });

    renderWithProviders(<Component service={{ widget: { type: "gitlab", url: "http://x", view: "mergeRequests" } }} />, {
      settings: { hideErrors: false },
    });

    expect(screen.getAllByText(/widget\.api_error/i).length).toBeGreaterThan(0);
    expect(screen.getByText("nope")).toBeInTheDocument();
  });

  it("renders merge request table empty state", () => {
    useWidgetAPI.mockReturnValue({ data: { columns: ["iid", "title"], rows: [] }, error: undefined });

    renderWithProviders(<Component service={{ widget: { type: "gitlab", url: "http://x", view: "mergeRequests" } }} />, {
      settings: { hideErrors: false },
    });

    expect(screen.getByText("gitlab.noMergeRequests")).toBeInTheDocument();
  });

  it("renders merge request table rows with new data formats", () => {
    useWidgetAPI.mockReturnValue({
      data: {
        columns: ["iid", "title", "assignees", "pipelineStatus", "upvotes", "comments"],
        rows: [
          {
            id: 1,
            iid: 45,
            projectId: 100,
            title: "Fix dashboard",
            draft: false,
            webUrl: "https://gitlab.example.com/group/project/-/merge_requests/45",
            assignees: "Jane Doe",
            pipelineStatus: "passed",
            upvotes: 7,
            downvotes: 0,
            comments: { resolved: 1, total: 2 },
          },
        ],
      },
      error: undefined,
    });

    renderWithProviders(<Component service={{ widget: { type: "gitlab", url: "http://x", view: "mergeRequests" } }} />, {
      settings: { hideErrors: false },
    });

    expect(screen.getByText("45")).toBeInTheDocument();
    const link = screen.getByRole("link", { name: /Fix dashboard/ });
    expect(link).toHaveAttribute("href", "https://gitlab.example.com/group/project/-/merge_requests/45");
    expect(screen.getByText("Jane Doe")).toBeInTheDocument();
    expect(screen.getByText("✅")).toBeInTheDocument();
    expect(screen.getByText("👍 7")).toBeInTheDocument();
    expect(screen.getByText("1 / 2")).toBeInTheDocument();
  });

  it("renders Draft prefix as italic EM for draft MRs", () => {
    useWidgetAPI.mockReturnValue({
      data: {
        columns: ["title"],
        rows: [
          {
            id: 1,
            iid: 1,
            title: "Draft: my feature",
            draft: true,
            webUrl: "",
          },
        ],
      },
      error: undefined,
    });

    renderWithProviders(<Component service={{ widget: { type: "gitlab", url: "http://x", view: "mergeRequests" } }} />, {
      settings: { hideErrors: false },
    });

    const em = screen.getByText("Draft");
    expect(em.tagName).toBe("EM");
    expect(screen.getByText(/my feature/)).toBeInTheDocument();
  });

  it("does not render Draft prefix for non-draft MRs", () => {
    useWidgetAPI.mockReturnValue({
      data: {
        columns: ["title"],
        rows: [{ id: 1, iid: 1, title: "Normal MR", draft: false, webUrl: "" }],
      },
      error: undefined,
    });

    renderWithProviders(<Component service={{ widget: { type: "gitlab", url: "http://x", view: "mergeRequests" } }} />, {
      settings: { hideErrors: false },
    });

    expect(screen.queryByText("Draft")).not.toBeInTheDocument();
    expect(screen.getByText("Normal MR")).toBeInTheDocument();
  });

  it("renders label badges with colors", () => {
    useWidgetAPI.mockReturnValue({
      data: {
        columns: ["labels"],
        rows: [
          {
            id: 1,
            iid: 1,
            title: "MR",
            draft: false,
            labels: [
              { name: "Bug", color: "#ff0000", textColor: "#ffffff" },
              { name: "Feature", color: "#00ff00", textColor: "#000000" },
            ],
          },
        ],
      },
      error: undefined,
    });

    renderWithProviders(<Component service={{ widget: { type: "gitlab", url: "http://x", view: "mergeRequests" } }} />, {
      settings: { hideErrors: false },
    });

    const bugBadge = screen.getByText("Bug");
    expect(bugBadge.style.backgroundColor).toBe("rgb(255, 0, 0)");
    expect(bugBadge.style.color).toBe("rgb(255, 255, 255)");

    const featureBadge = screen.getByText("Feature");
    expect(featureBadge.style.backgroundColor).toBe("rgb(0, 255, 0)");
  });

  it("renders all pipeline status emojis correctly", () => {
    const cases = [
      ["passed", "✅"],
      ["running", "🏃‍♂️"],
      ["failed", "❌"],
      ["pending", "⌛"],
      ["canceled", "🚫"],
      ["skipped", "⏭️"],
      ["warning", "⚠️"],
    ];

    for (const [status, emoji] of cases) {
      useWidgetAPI.mockReturnValue({
        data: {
          columns: ["pipelineStatus"],
          rows: [{ id: 1, iid: 1, title: "MR", draft: false, pipelineStatus: status }],
        },
        error: undefined,
      });

      const { unmount } = renderWithProviders(
        <Component service={{ widget: { type: "gitlab", url: "http://x", view: "mergeRequests" } }} />,
        { settings: { hideErrors: false } },
      );

      expect(screen.getByText(emoji), `status="${status}"`).toBeInTheDocument();
      unmount();
    }
  });

  it("renders empty pipeline as dash", () => {
    useWidgetAPI.mockReturnValue({
      data: {
        columns: ["pipelineStatus"],
        rows: [{ id: 1, iid: 1, title: "MR", draft: false, pipelineStatus: "" }],
      },
      error: undefined,
    });

    renderWithProviders(<Component service={{ widget: { type: "gitlab", url: "http://x", view: "mergeRequests" } }} />, {
      settings: { hideErrors: false },
    });

    expect(screen.getByText("-")).toBeInTheDocument();
  });

  it("renders upvotes and downvotes correctly", () => {
    const cases = [
      [{ upvotes: 3, downvotes: 0 }, "👍 3"],
      [{ upvotes: 0, downvotes: 2 }, "👎 2"],
      [{ upvotes: 2, downvotes: 1 }, "👍 2 👎 1"],
    ];

    for (const [votes, expectedText] of cases) {
      useWidgetAPI.mockReturnValue({
        data: {
          columns: ["upvotes"],
          rows: [{ id: 1, iid: 1, title: "MR", draft: false, ...votes }],
        },
        error: undefined,
      });

      const { unmount } = renderWithProviders(
        <Component service={{ widget: { type: "gitlab", url: "http://x", view: "mergeRequests" } }} />,
        { settings: { hideErrors: false } },
      );

      expect(screen.getByText(expectedText)).toBeInTheDocument();
      unmount();
    }
  });

  it("renders empty cell when upvotes and downvotes are both zero", () => {
    useWidgetAPI.mockReturnValue({
      data: {
        columns: ["upvotes"],
        rows: [{ id: 1, iid: 1, title: "MR", draft: false, upvotes: 0, downvotes: 0 }],
      },
      error: undefined,
    });

    const { container } = renderWithProviders(
      <Component service={{ widget: { type: "gitlab", url: "http://x", view: "mergeRequests" } }} />,
      { settings: { hideErrors: false } },
    );

    const cells = container.querySelectorAll('[role="cell"]');
    expect(cells[0].textContent).toBe("");
  });

  it("renders reviewers as comma-separated string", () => {
    useWidgetAPI.mockReturnValue({
      data: {
        columns: ["reviewers"],
        rows: [{ id: 1, iid: 1, title: "MR", draft: false, reviewers: ["Alice", "Bob"] }],
      },
      error: undefined,
    });

    renderWithProviders(<Component service={{ widget: { type: "gitlab", url: "http://x", view: "mergeRequests" } }} />, {
      settings: { hideErrors: false },
    });

    expect(screen.getByText("Alice, Bob")).toBeInTheDocument();
  });

  it("renders empty reviewers cell when no reviewers", () => {
    useWidgetAPI.mockReturnValue({
      data: {
        columns: ["reviewers"],
        rows: [{ id: 1, iid: 1, title: "MR", draft: false, reviewers: [] }],
      },
      error: undefined,
    });

    const { container } = renderWithProviders(
      <Component service={{ widget: { type: "gitlab", url: "http://x", view: "mergeRequests" } }} />,
      { settings: { hideErrors: false } },
    );

    const cells = container.querySelectorAll('[role="cell"]');
    expect(cells[0].textContent).toBe("");
  });

  it("renders comments as resolved / total", () => {
    useWidgetAPI.mockReturnValue({
      data: {
        columns: ["comments"],
        rows: [{ id: 1, iid: 1, title: "MR", draft: false, comments: { resolved: 0, total: 0 } }],
      },
      error: undefined,
    });

    renderWithProviders(<Component service={{ widget: { type: "gitlab", url: "http://x", view: "mergeRequests" } }} />, {
      settings: { hideErrors: false },
    });

    expect(screen.getByText("0 / 0")).toBeInTheDocument();
  });
});
