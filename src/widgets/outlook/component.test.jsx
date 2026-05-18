// @vitest-environment jsdom

import { screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { renderWithProviders } from "test-utils/render-with-providers";

const { useWidgetAPI } = vi.hoisted(() => ({ useWidgetAPI: vi.fn() }));
vi.mock("utils/proxy/use-widget-api", () => ({ default: useWidgetAPI }));

import Component from "./component";

const service = { widget: { type: "outlook" } };

describe("widgets/outlook/component", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders placeholders while loading", () => {
    useWidgetAPI.mockReturnValue({ data: undefined, error: undefined });

    const { container } = renderWithProviders(<Component service={service} />, { settings: { hideErrors: false } });

    expect(container.querySelectorAll(".animate-pulse")).toHaveLength(3);
    expect(screen.getByLabelText("outlook.unread")).toBeInTheDocument();
  });

  it("renders error UI when the unread endpoint errors", () => {
    useWidgetAPI.mockReturnValue({ data: undefined, error: { message: "No token" } });

    renderWithProviders(<Component service={service} />, { settings: { hideErrors: false } });

    expect(screen.getAllByText(/widget\.api_error/i).length).toBeGreaterThan(0);
    expect(screen.getByText("No token")).toBeInTheDocument();
  });

  it("renders an empty state when there are no unread messages", () => {
    useWidgetAPI.mockReturnValue({ data: { unreadCount: 0, extraCount: 0, messages: [] }, error: undefined });

    renderWithProviders(<Component service={service} />, { settings: { hideErrors: false } });

    expect(screen.getByText("outlook.noUnread")).toBeInTheDocument();
  });

  it("renders unread messages and overflow count", () => {
    useWidgetAPI.mockReturnValue({
      data: {
        unreadCount: 15,
        extraCount: 5,
        messages: [
          {
            id: "1",
            sender: "Jane Doe",
            subject: "Quarterly planning",
            receivedDateTime: "2026-05-18T10:00:00Z",
            webLink: "https://outlook.office.com/mail/1",
          },
          {
            id: "2",
            sender: "Build Bot",
            subject: "Pipeline failed",
            receivedDateTime: "2026-05-18T09:00:00Z",
          },
        ],
      },
      error: undefined,
    });

    renderWithProviders(<Component service={service} />, { settings: { hideErrors: false } });

    expect(screen.getByText("Jane Doe")).toBeInTheDocument();
    expect(screen.getByText(/Quarterly planning/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Jane Doe/ })).toHaveAttribute("href", "https://outlook.office.com/mail/1");
    expect(screen.getByText("Build Bot")).toBeInTheDocument();
    expect(screen.getByText("+ 5")).toBeInTheDocument();
  });

  it("uses fallback labels for partial Graph data", () => {
    useWidgetAPI.mockReturnValue({
      data: { unreadCount: 1, extraCount: 0, messages: [{ id: "1" }] },
      error: undefined,
    });

    renderWithProviders(<Component service={service} />, { settings: { hideErrors: false } });

    expect(screen.getByText("outlook.unknownSender")).toBeInTheDocument();
    expect(screen.getByText(/outlook.noSubject/)).toBeInTheDocument();
  });

  it("does not render unsafe message links", () => {
    useWidgetAPI.mockReturnValue({
      data: {
        unreadCount: 1,
        extraCount: 0,
        messages: [{ id: "1", sender: "Bot", subject: "Unsafe", webLink: "javascript:alert(1)" }],
      },
      error: undefined,
    });

    renderWithProviders(<Component service={service} />, { settings: { hideErrors: false } });

    expect(screen.queryByRole("link")).not.toBeInTheDocument();
    expect(screen.getByText("Bot")).toBeInTheDocument();
  });
});
