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

  it("renders merge request table rows", () => {
    useWidgetAPI.mockReturnValue({
      data: {
        columns: ["iid", "title", "assignees", "pipelineStatus", "upvotes", "comments"],
        rows: [
          {
            id: 1,
            iid: 45,
            projectId: 100,
            title: "Fix dashboard",
            webUrl: "https://gitlab.example.com/group/project/-/merge_requests/45",
            assignees: "Jane Doe",
            pipelineStatus: "passed",
            upvotes: 7,
            comments: "1 of 2 threads resolved",
          },
        ],
      },
      error: undefined,
    });

    renderWithProviders(<Component service={{ widget: { type: "gitlab", url: "http://x", view: "mergeRequests" } }} />, {
      settings: { hideErrors: false },
    });

    expect(screen.getByText("45")).toBeInTheDocument();
    const link = screen.getByRole("link", { name: "Fix dashboard" });
    expect(link).toHaveAttribute("href", "https://gitlab.example.com/group/project/-/merge_requests/45");
    expect(screen.getByText("Jane Doe")).toBeInTheDocument();
    expect(screen.getByText("passed")).toBeInTheDocument();
    expect(screen.getByText("7")).toBeInTheDocument();
    expect(screen.getByText("1 of 2 threads resolved")).toBeInTheDocument();
  });
});
