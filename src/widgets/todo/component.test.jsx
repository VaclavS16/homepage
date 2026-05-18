// @vitest-environment jsdom

import { fireEvent, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { renderWithProviders } from "test-utils/render-with-providers";

import Component, { moveTodoItem, reorderTodoItems } from "./component";

const service = {
  name: "Todo",
  widget: {
    type: "todo",
    storageKey: "test",
  },
};

const storageKey = "homepage.todo.test";

function seedItems(items) {
  localStorage.setItem(storageKey, JSON.stringify(items));
}

function getStoredItems() {
  return JSON.parse(localStorage.getItem(storageKey));
}

function getRows() {
  return screen.getAllByRole("listitem");
}

function openAddForm() {
  fireEvent.click(screen.getByRole("button", { name: "todo.openAdd" }));
}

function createDataTransfer() {
  const data = {};

  return {
    dropEffect: "move",
    effectAllowed: "move",
    getData: (type) => data[type] ?? "",
    setData: (type, value) => {
      data[type] = value;
    },
  };
}

function ControlledTodo() {
  const [isAdding, setIsAdding] = useState(false);

  return (
    <>
      <button onClick={() => setIsAdding(true)} type="button">
        Open title add
      </button>
      <Component service={service} todoControls={{ isAdding, setIsAdding }} />
    </>
  );
}

describe("widgets/todo/component", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("renders an empty state and stores a new todo item", async () => {
    renderWithProviders(<Component service={service} />, { settings: { hideErrors: false } });

    expect(await screen.findByText("todo.empty")).toBeInTheDocument();
    expect(screen.queryByRole("textbox", { name: "todo.newItem" })).not.toBeInTheDocument();

    openAddForm();
    fireEvent.change(screen.getByRole("textbox", { name: "todo.newItem" }), {
      target: { value: "  Buy milk  " },
    });
    fireEvent.click(screen.getByRole("button", { name: "todo.add" }));

    expect(screen.getByText("Buy milk")).toBeInTheDocument();
    expect(screen.queryByRole("textbox", { name: "todo.newItem" })).not.toBeInTheDocument();
    expect(getStoredItems()).toEqual([expect.objectContaining({ description: "Buy milk" })]);
  });

  it("ignores empty todo descriptions", () => {
    renderWithProviders(<Component service={service} />, { settings: { hideErrors: false } });

    openAddForm();
    fireEvent.change(screen.getByRole("textbox", { name: "todo.newItem" }), {
      target: { value: "   " },
    });

    expect(screen.getByRole("button", { name: "todo.add" })).toBeDisabled();
    expect(localStorage.getItem(storageKey)).toBeNull();
  });

  it("uses title-provided controls to show and hide the add form", async () => {
    renderWithProviders(<ControlledTodo />, { settings: { hideErrors: false } });

    expect(await screen.findByText("todo.empty")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "todo.openAdd" })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Open title add" }));
    fireEvent.change(screen.getByRole("textbox", { name: "todo.newItem" }), {
      target: { value: "Controlled task" },
    });
    fireEvent.click(screen.getByRole("button", { name: "todo.add" }));

    expect(screen.getByText("Controlled task")).toBeInTheDocument();
    expect(screen.queryByRole("textbox", { name: "todo.newItem" })).not.toBeInTheDocument();
    expect(getStoredItems()).toEqual([expect.objectContaining({ description: "Controlled task" })]);
  });

  it("loads saved items and removes a selected item", async () => {
    seedItems([
      { id: "a", description: "Alpha" },
      { id: "b", description: "Beta" },
    ]);

    renderWithProviders(<Component service={service} />, { settings: { hideErrors: false } });

    expect(await screen.findByText("Alpha")).toBeInTheDocument();
    expect(screen.getByText("Beta")).toBeInTheDocument();

    fireEvent.click(screen.getAllByRole("button", { name: "todo.remove" })[0]);

    expect(screen.queryByText("Alpha")).toBeNull();
    expect(screen.getByText("Beta")).toBeInTheDocument();
    expect(getStoredItems()).toEqual([{ id: "b", description: "Beta" }]);
  });

  it("renders an empty list when localStorage contains malformed JSON", async () => {
    localStorage.setItem(storageKey, "not-json");

    renderWithProviders(<Component service={service} />, { settings: { hideErrors: false } });

    expect(await screen.findByText("todo.empty")).toBeInTheDocument();
  });

  it("continues to work when localStorage is unavailable", async () => {
    const localStorageSpy = vi.spyOn(window, "localStorage", "get").mockImplementation(() => {
      throw new Error("blocked");
    });

    try {
      renderWithProviders(<Component service={service} />, { settings: { hideErrors: false } });

      expect(await screen.findByText("todo.empty")).toBeInTheDocument();

      openAddForm();
      fireEvent.change(screen.getByRole("textbox", { name: "todo.newItem" }), {
        target: { value: "Offline task" },
      });
      fireEvent.click(screen.getByRole("button", { name: "todo.add" }));

      expect(screen.getByText("Offline task")).toBeInTheDocument();
    } finally {
      localStorageSpy.mockRestore();
    }
  });

  it("moves items with the accessible up and down controls", async () => {
    seedItems([
      { id: "a", description: "Alpha" },
      { id: "b", description: "Beta" },
      { id: "c", description: "Gamma" },
    ]);

    renderWithProviders(<Component service={service} />, { settings: { hideErrors: false } });

    await screen.findByText("Alpha");

    expect(screen.getAllByRole("button", { name: "todo.moveUp" })[0]).toBeDisabled();
    expect(screen.getAllByRole("button", { name: "todo.moveDown" })[2]).toBeDisabled();

    fireEvent.click(screen.getAllByRole("button", { name: "todo.moveUp" })[1]);

    expect(getRows()[0]).toHaveTextContent("Beta");
    expect(getRows()[1]).toHaveTextContent("Alpha");
    expect(getStoredItems()).toEqual([
      { id: "b", description: "Beta" },
      { id: "a", description: "Alpha" },
      { id: "c", description: "Gamma" },
    ]);
  });

  it("reorders items with drag and drop and reloads the saved order", async () => {
    seedItems([
      { id: "a", description: "Alpha" },
      { id: "b", description: "Beta" },
      { id: "c", description: "Gamma" },
    ]);

    const { unmount } = renderWithProviders(<Component service={service} />, { settings: { hideErrors: false } });
    await screen.findByText("Alpha");

    const dataTransfer = createDataTransfer();
    fireEvent.dragStart(getRows()[2], { dataTransfer });
    fireEvent.dragOver(getRows()[0], { dataTransfer });
    fireEvent.drop(getRows()[0], { dataTransfer });

    expect(getRows()[0]).toHaveTextContent("Gamma");
    expect(getStoredItems()).toEqual([
      { id: "c", description: "Gamma" },
      { id: "a", description: "Alpha" },
      { id: "b", description: "Beta" },
    ]);

    unmount();
    renderWithProviders(<Component service={service} />, { settings: { hideErrors: false } });

    await waitFor(() => expect(getRows()[0]).toHaveTextContent("Gamma"));
    expect(getRows()[1]).toHaveTextContent("Alpha");
    expect(getRows()[2]).toHaveTextContent("Beta");
  });

  it("moves earlier items after later drop targets", async () => {
    seedItems([
      { id: "a", description: "Alpha" },
      { id: "b", description: "Beta" },
      { id: "c", description: "Gamma" },
    ]);

    renderWithProviders(<Component service={service} />, { settings: { hideErrors: false } });
    await screen.findByText("Alpha");

    const dataTransfer = createDataTransfer();
    fireEvent.dragStart(getRows()[0], { dataTransfer });
    fireEvent.dragOver(getRows()[2], { dataTransfer });
    fireEvent.drop(getRows()[2], { dataTransfer });

    expect(getRows()[0]).toHaveTextContent("Beta");
    expect(getRows()[1]).toHaveTextContent("Gamma");
    expect(getRows()[2]).toHaveTextContent("Alpha");
    expect(getStoredItems()).toEqual([
      { id: "b", description: "Beta" },
      { id: "c", description: "Gamma" },
      { id: "a", description: "Alpha" },
    ]);
  });

  it("keeps reorder helpers stable for invalid moves", () => {
    const items = [
      { id: "a", description: "Alpha" },
      { id: "b", description: "Beta" },
      { id: "c", description: "Gamma" },
    ];

    expect(reorderTodoItems(items, "c", "a")).toEqual([
      { id: "c", description: "Gamma" },
      { id: "a", description: "Alpha" },
      { id: "b", description: "Beta" },
    ]);
    expect(reorderTodoItems(items, "a", "c")).toEqual([
      { id: "b", description: "Beta" },
      { id: "c", description: "Gamma" },
      { id: "a", description: "Alpha" },
    ]);
    expect(reorderTodoItems(items, "missing", "a")).toBe(items);
    expect(moveTodoItem(items, "a", -1)).toBe(items);
    expect(moveTodoItem(items, "c", 1)).toBe(items);
  });
});
