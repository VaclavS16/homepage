import Container from "components/services/widget/container";
import { useTranslation } from "next-i18next";
import { useEffect, useRef, useState } from "react";

const DEFAULT_STORAGE_KEY = "homepage.todo.items";

function getLocalStorage() {
  if (typeof window === "undefined") {
    return null;
  }

  try {
    return window.localStorage;
  } catch (error) {
    return null;
  }
}

export function getTodoStorageKey(service) {
  const configuredKey = service?.widget?.storageKey;
  if (typeof configuredKey === "string" && configuredKey.trim().length > 0) {
    return `homepage.todo.${configuredKey.trim()}`;
  }

  if (typeof service?.name === "string" && service.name.trim().length > 0) {
    return `homepage.todo.${service.name.trim()}`;
  }

  return DEFAULT_STORAGE_KEY;
}

export function normalizeTodoItems(value) {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .filter((item) => typeof item?.id === "string" && typeof item?.description === "string")
    .map((item) => ({ id: item.id, description: item.description.trim() }))
    .filter((item) => item.description.length > 0);
}

export function readTodoItems(storageKey) {
  const storage = getLocalStorage();
  if (!storage) {
    return [];
  }

  try {
    const storedItems = storage.getItem(storageKey);
    if (!storedItems) {
      return [];
    }

    return normalizeTodoItems(JSON.parse(storedItems));
  } catch (error) {
    return [];
  }
}

function writeTodoItems(storageKey, items) {
  const storage = getLocalStorage();
  if (!storage) {
    return;
  }

  try {
    storage.setItem(storageKey, JSON.stringify(items));
  } catch (error) {
    // localStorage can fail in restricted browser modes. Keep the in-memory list usable.
  }
}

function createTodoItem(description) {
  return {
    id: globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    description,
  };
}

export function reorderTodoItems(items, sourceId, targetId) {
  const sourceIndex = items.findIndex((item) => item.id === sourceId);
  const targetIndex = items.findIndex((item) => item.id === targetId);

  if (sourceIndex < 0 || targetIndex < 0 || sourceIndex === targetIndex) {
    return items;
  }

  const nextItems = [...items];
  const [sourceItem] = nextItems.splice(sourceIndex, 1);
  const adjustedTargetIndex = nextItems.findIndex((item) => item.id === targetId);
  const insertIndex = sourceIndex < targetIndex ? adjustedTargetIndex + 1 : adjustedTargetIndex;
  nextItems.splice(insertIndex, 0, sourceItem);

  return nextItems;
}

export function moveTodoItem(items, itemId, direction) {
  const sourceIndex = items.findIndex((item) => item.id === itemId);
  const targetIndex = sourceIndex + direction;

  if (sourceIndex < 0 || targetIndex < 0 || targetIndex >= items.length) {
    return items;
  }

  const nextItems = [...items];
  const [sourceItem] = nextItems.splice(sourceIndex, 1);
  nextItems.splice(targetIndex, 0, sourceItem);

  return nextItems;
}

export default function Component({ service, todoControls }) {
  const { t } = useTranslation();
  const storageKey = getTodoStorageKey(service);
  const [items, setItems] = useState([]);
  const [newItem, setNewItem] = useState("");
  const [localIsAdding, setLocalIsAdding] = useState(false);
  const [draggedId, setDraggedId] = useState(null);
  const [dragOverId, setDragOverId] = useState(null);
  const [status, setStatus] = useState("");
  const inputRef = useRef(null);
  const isAdding = typeof todoControls?.isAdding === "boolean" ? todoControls.isAdding : localIsAdding;
  const setIsAdding = todoControls?.setIsAdding ?? setLocalIsAdding;

  useEffect(() => {
    setItems(readTodoItems(storageKey));
  }, [storageKey]);

  useEffect(() => {
    if (isAdding) {
      inputRef.current?.focus();
    }
  }, [isAdding]);

  function commitItems(nextItems, statusMessage) {
    setItems(nextItems);
    writeTodoItems(storageKey, nextItems);
    setStatus(statusMessage);
  }

  function handleSubmit(event) {
    event.preventDefault();

    const description = newItem.trim();
    if (!description) {
      return;
    }

    commitItems([...items, createTodoItem(description)], t("todo.itemAdded"));
    setNewItem("");
    setIsAdding(false);
  }

  function handleRemove(itemId) {
    commitItems(
      items.filter((item) => item.id !== itemId),
      t("todo.itemRemoved"),
    );
  }

  function handleMove(itemId, direction) {
    const nextItems = moveTodoItem(items, itemId, direction);
    if (nextItems !== items) {
      commitItems(nextItems, t("todo.itemMoved"));
    }
  }

  function handleDrop(event, targetId) {
    event.preventDefault();

    const sourceId = event.dataTransfer.getData("text/plain") || draggedId;
    const nextItems = reorderTodoItems(items, sourceId, targetId);
    if (nextItems !== items) {
      commitItems(nextItems, t("todo.itemMoved"));
    }

    setDraggedId(null);
    setDragOverId(null);
  }

  return (
    <Container service={service}>
      <div className="flex w-full flex-col gap-1 text-theme-700 dark:text-theme-200">
        {!todoControls && (
          <button
            aria-expanded={isAdding}
            aria-label={t("todo.openAdd")}
            className="self-start rounded-sm bg-theme-200/70 px-2 py-0.5 text-xs font-bold hover:bg-theme-300/70 dark:bg-theme-900/40 dark:hover:bg-theme-800/40"
            onClick={() => setIsAdding(true)}
            type="button"
          >
            +
          </button>
        )}

        <div aria-live="polite" className="sr-only">
          {status}
        </div>

        {items.length === 0 ? (
          <div className="rounded-sm bg-theme-200/50 p-1 text-center text-xs dark:bg-theme-900/20">
            {t("todo.empty")}
          </div>
        ) : (
          <div className="max-h-36 overflow-y-auto pr-1" role="list">
            {items.map((item, index) => {
              const itemClassName = [
                "mb-1 flex items-start gap-1 rounded-sm bg-theme-200/50 p-1 text-xs dark:bg-theme-900/20",
                draggedId === item.id ? "opacity-50" : "",
                dragOverId === item.id ? "ring-1 ring-theme-500" : "",
              ]
                .filter(Boolean)
                .join(" ");

              return (
                <div
                  draggable
                  className={itemClassName}
                  key={item.id}
                  onDragEnd={() => {
                    setDraggedId(null);
                    setDragOverId(null);
                  }}
                  onDragLeave={() => {
                    if (dragOverId === item.id) {
                      setDragOverId(null);
                    }
                  }}
                  onDragOver={(event) => {
                    event.preventDefault();
                    event.dataTransfer.dropEffect = "move";
                    setDragOverId(item.id);
                  }}
                  onDragStart={(event) => {
                    event.dataTransfer.effectAllowed = "move";
                    event.dataTransfer.setData("text/plain", item.id);
                    setDraggedId(item.id);
                  }}
                  onDrop={(event) => handleDrop(event, item.id)}
                  role="listitem"
                >
                  <span
                    aria-label={t("todo.drag")}
                    className="cursor-move select-none text-[10px] uppercase opacity-60"
                    title={t("todo.drag")}
                  >
                    ::
                  </span>
                  <span className="min-w-0 flex-1 break-words">{item.description}</span>
                  <button
                    aria-label={t("todo.moveUp")}
                    className="rounded-sm px-1 font-bold hover:bg-theme-300/50 disabled:opacity-30 dark:hover:bg-theme-800/50"
                    disabled={index === 0}
                    onClick={() => handleMove(item.id, -1)}
                    title={t("todo.moveUp")}
                    type="button"
                  >
                    ^
                  </button>
                  <button
                    aria-label={t("todo.moveDown")}
                    className="rounded-sm px-1 font-bold hover:bg-theme-300/50 disabled:opacity-30 dark:hover:bg-theme-800/50"
                    disabled={index === items.length - 1}
                    onClick={() => handleMove(item.id, 1)}
                    title={t("todo.moveDown")}
                    type="button"
                  >
                    v
                  </button>
                  <button
                    aria-label={t("todo.remove")}
                    className="rounded-sm px-1 font-bold hover:bg-theme-300/50 dark:hover:bg-theme-800/50"
                    onClick={() => handleRemove(item.id)}
                    type="button"
                  >
                    {t("todo.remove")}
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {isAdding && (
          <form className="flex gap-1" onSubmit={handleSubmit}>
            <input
              ref={inputRef}
              aria-label={t("todo.newItem")}
              className="min-w-0 flex-1 rounded-sm border border-theme-300 bg-white/50 px-2 py-1 text-xs text-theme-900 placeholder-theme-900/70 focus:border-theme-500 focus:ring-theme-500 dark:border-theme-200/50 dark:bg-white/10 dark:text-white dark:placeholder-white/70 dark:focus:border-white/50 dark:focus:ring-white/50"
              onChange={(event) => setNewItem(event.target.value)}
              placeholder={t("todo.placeholder")}
              type="text"
              value={newItem}
            />
            <button
              className="rounded-sm bg-theme-200/70 px-2 py-1 text-xs font-bold uppercase hover:bg-theme-300/70 disabled:opacity-40 dark:bg-theme-900/40 dark:hover:bg-theme-800/40"
              disabled={newItem.trim().length === 0}
              type="submit"
            >
              {t("todo.add")}
            </button>
          </form>
        )}
      </div>
    </Container>
  );
}
