// @vitest-environment jsdom

import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { renderWithProviders } from "test-utils/render-with-providers";

// Hoistovaný mock pro useSWR — musí být před importem komponenty
const { useSWR } = vi.hoisted(() => ({ useSWR: vi.fn() }));
vi.mock("swr", () => ({ default: useSWR }));

import Component from "./component";

// Testovací data
const containers = [
  {
    id: "abc123",
    name: "my-app",
    image: "nginx:alpine",
    state: "running",
    health: "healthy",
    status: "Up 2 hours (healthy)",
    uptime: "Up 2 hours (healthy)",
    ports: ["80/tcp → 8080"],
    composeProject: "my-stack",
  },
  {
    id: "def456",
    name: "another-app",
    image: "redis:7",
    state: "exited",
    health: "unknown",
    status: "Exited (1) 3 min ago",
    uptime: "Exited (1) 3 min ago",
    ports: [],
    composeProject: null,
  },
];

const service = { widget: { type: "dockermanager", server: "", showAll: false } };

describe("widgets/dockermanager/component", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Výchozí fetch mock — vrací ok
    global.fetch = vi.fn().mockResolvedValue({ ok: true });
  });

  // Loading stav
  it("zobrazí skeleton při načítání", () => {
    useSWR.mockReturnValue({ data: undefined, error: undefined, mutate: vi.fn() });

    const { container } = renderWithProviders(<Component service={service} />);

    // Skeleton elementy s animate-pulse
    expect(container.querySelector(".animate-pulse")).toBeInTheDocument();
  });

  // Chybový stav
  it("zobrazí chybovou hlášku při error", () => {
    useSWR.mockReturnValue({ data: undefined, error: new Error("Connection refused"), mutate: vi.fn() });

    renderWithProviders(<Component service={service} />);

    expect(screen.getByText("widget.api_error")).toBeInTheDocument();
  });

  // Happy path — renderuje kontejnery abecedně
  it("renderuje kontejnery (already sorted alphabetically by API)", () => {
    useSWR.mockReturnValue({ data: containers, error: undefined, mutate: vi.fn() });

    renderWithProviders(<Component service={service} />);

    expect(screen.getByText("my-app")).toBeInTheDocument();
    expect(screen.getByText("another-app")).toBeInTheDocument();
  });

  // Akční ikony skryté v klidovém stavu (opacity-0)
  it("akční ikony mají opacity-0 v klidovém stavu", () => {
    useSWR.mockReturnValue({ data: containers, error: undefined, mutate: vi.fn() });

    const { container } = renderWithProviders(<Component service={service} />);

    const actionGroups = container.querySelectorAll(".opacity-0");
    expect(actionGroups.length).toBeGreaterThan(0);
  });

  // Start volá POST /action + mutate
  it("Start volá POST /api/docker/containers/[id]/action", async () => {
    const mutate = vi.fn();
    useSWR.mockReturnValue({ data: containers, error: undefined, mutate });

    const { container } = renderWithProviders(<Component service={service} />);

    // Odebereme opacity-0 class aby bylo možné kliknout tlačítko
    const actionDiv = container.querySelector(".opacity-0");
    actionDiv.classList.remove("opacity-0");

    const startBtn = screen.getAllByTitle("dockermanager.start")[0];
    fireEvent.click(startBtn);

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith("/api/docker/containers/abc123/action", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "start" }),
      });
      expect(mutate).toHaveBeenCalled();
    });
  });

  // Stop volá POST /action + mutate
  it("Stop volá POST /api/docker/containers/[id]/action", async () => {
    const mutate = vi.fn();
    useSWR.mockReturnValue({ data: containers, error: undefined, mutate });

    const { container } = renderWithProviders(<Component service={service} />);

    const actionDiv = container.querySelector(".opacity-0");
    actionDiv.classList.remove("opacity-0");

    const stopBtn = screen.getAllByTitle("dockermanager.stop")[0];
    fireEvent.click(stopBtn);

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith("/api/docker/containers/abc123/action", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "stop" }),
      });
      expect(mutate).toHaveBeenCalled();
    });
  });

  // Restart volá POST /action + mutate
  it("Restart volá POST /api/docker/containers/[id]/action", async () => {
    const mutate = vi.fn();
    useSWR.mockReturnValue({ data: containers, error: undefined, mutate });

    const { container } = renderWithProviders(<Component service={service} />);

    const actionDiv = container.querySelector(".opacity-0");
    actionDiv.classList.remove("opacity-0");

    const restartBtn = screen.getAllByTitle("dockermanager.restart")[0];
    fireEvent.click(restartBtn);

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith("/api/docker/containers/abc123/action", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "restart" }),
      });
      expect(mutate).toHaveBeenCalled();
    });
  });

  // Trash zobrazí inline ✓/✗ (ne window.confirm)
  it("Trash zobrazí inline potvrzení bez window.confirm", () => {
    useSWR.mockReturnValue({ data: containers, error: undefined, mutate: vi.fn() });

    const { container } = renderWithProviders(<Component service={service} />);

    const actionDiv = container.querySelector(".opacity-0");
    actionDiv.classList.remove("opacity-0");

    const trashBtn = screen.getAllByTitle("dockermanager.remove")[0];
    fireEvent.click(trashBtn);

    expect(screen.getByText("dockermanager.confirmRemove")).toBeInTheDocument();
    expect(screen.getByTitle("Confirm remove")).toBeInTheDocument();
    expect(screen.getByTitle("Cancel")).toBeInTheDocument();
  });

  // ✓ volá DELETE + mutate + skryje confirm
  it("✓ volá DELETE a skryje confirm", async () => {
    const mutate = vi.fn();
    useSWR.mockReturnValue({ data: containers, error: undefined, mutate });

    const { container } = renderWithProviders(<Component service={service} />);

    const actionDiv = container.querySelector(".opacity-0");
    actionDiv.classList.remove("opacity-0");

    fireEvent.click(screen.getAllByTitle("dockermanager.remove")[0]);
    expect(screen.getByText("dockermanager.confirmRemove")).toBeInTheDocument();

    fireEvent.click(screen.getByTitle("Confirm remove"));

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith("/api/docker/containers/abc123", { method: "DELETE" });
      expect(mutate).toHaveBeenCalled();
    });

    // confirm text zmizí
    expect(screen.queryByText("dockermanager.confirmRemove")).not.toBeInTheDocument();
  });

  // ✗ skryje confirm bez DELETE
  it("✗ skryje confirm bez volání DELETE", () => {
    const mutate = vi.fn();
    useSWR.mockReturnValue({ data: containers, error: undefined, mutate });

    const { container } = renderWithProviders(<Component service={service} />);

    const actionDiv = container.querySelector(".opacity-0");
    actionDiv.classList.remove("opacity-0");

    fireEvent.click(screen.getAllByTitle("dockermanager.remove")[0]);
    expect(screen.getByText("dockermanager.confirmRemove")).toBeInTheDocument();

    fireEvent.click(screen.getByTitle("Cancel"));

    expect(screen.queryByText("dockermanager.confirmRemove")).not.toBeInTheDocument();
    expect(global.fetch).not.toHaveBeenCalledWith(expect.stringContaining("abc123"), expect.objectContaining({ method: "DELETE" }));
  });

  // "Exited (1) 3 min ago" → state exited, health unknown — ne "healthy"
  it("kontejner s 'Exited (1) 3 min ago' má state=exited, health=unknown", () => {
    const exitedContainer = [
      {
        id: "exit1",
        name: "crashed-app",
        image: "myimage:1",
        state: "exited",
        health: "unknown",
        status: "Exited (1) 3 min ago",
        uptime: "Exited (1) 3 min ago",
        ports: [],
        composeProject: null,
      },
    ];

    useSWR.mockReturnValue({ data: exitedContainer, error: undefined, mutate: vi.fn() });

    const { container } = renderWithProviders(<Component service={service} />);

    // Šedá tečka (exited/stopped → bg-gray-400), ne zelená (running)
    const dot = container.querySelector(".bg-gray-400");
    expect(dot).toBeInTheDocument();
    // Nesmí být zelená (running)
    expect(container.querySelector(".bg-green-400")).not.toBeInTheDocument();
  });

  // "Up 2 hours (healthy)" → health healthy
  it("kontejner s 'Up 2 hours (healthy)' zobrazí zelenou tečku", () => {
    const healthyContainer = [
      {
        id: "healthy1",
        name: "web",
        image: "nginx:alpine",
        state: "running",
        health: "healthy",
        status: "Up 2 hours (healthy)",
        uptime: "Up 2 hours (healthy)",
        ports: ["80/tcp → 8080"],
        composeProject: null,
      },
    ];

    useSWR.mockReturnValue({ data: healthyContainer, error: undefined, mutate: vi.fn() });

    const { container } = renderWithProviders(<Component service={service} />);

    expect(container.querySelector(".bg-green-400")).toBeInTheDocument();
  });

  // window.confirm se nikde nevolá
  it("nikdy nevolá window.confirm", () => {
    const confirmSpy = vi.spyOn(window, "confirm");
    useSWR.mockReturnValue({ data: containers, error: undefined, mutate: vi.fn() });

    const { container } = renderWithProviders(<Component service={service} />);

    const actionDiv = container.querySelector(".opacity-0");
    actionDiv.classList.remove("opacity-0");

    fireEvent.click(screen.getAllByTitle("dockermanager.remove")[0]);

    expect(confirmSpy).not.toHaveBeenCalled();
    confirmSpy.mockRestore();
  });
});
