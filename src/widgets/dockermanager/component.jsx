import { useState } from "react";

import { useTranslation } from "next-i18next";
import { FiPlay, FiRefreshCw, FiSquare, FiTrash2 } from "react-icons/fi";
import useSWR from "swr";

// TECH-DEBT: composeProject vrácen v API, grouping UI odloženo na v2

function dotClass(state) {
  return (
    {
      running: "bg-green-400",
      starting: "bg-yellow-400 animate-pulse",
      stopped: "bg-gray-400",
      exited: "bg-gray-400",
    }[state] ?? "bg-gray-400"
  );
}

export default function Component({ service }) {
  const { t } = useTranslation();
  const { widget } = service;

  const server = widget?.server ?? "";
  const showAll = widget?.showAll ?? false;

  const SWR_KEY = `/api/docker/containers?server=${server}&showAll=${showAll}`;
  const { data, error, mutate } = useSWR(SWR_KEY, { refreshInterval: 5000 });

  const [confirmRemove, setConfirmRemove] = useState(null);

  async function handleAction(id, action) {
    await fetch(`/api/docker/containers/${id}/action`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action }),
    });
    mutate();
  }

  async function handleRemove(id) {
    await fetch(`/api/docker/containers/${id}`, { method: "DELETE" });
    setConfirmRemove(null);
    mutate();
  }

  if (error) {
    return (
      <div className="flex flex-col p-2 text-xs text-red-400">
        <span>{t("widget.api_error")}</span>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="flex flex-col p-2 gap-1">
        {[1, 2, 3].map((i) => (
          <div key={i} className="flex items-center h-8 px-2 gap-2 animate-pulse">
            <span className="h-2 w-2 rounded-full bg-gray-300 shrink-0" />
            <span className="h-3 bg-gray-200 rounded flex-1" />
          </div>
        ))}
      </div>
    );
  }

  if (!data.length) {
    return (
      <div className="flex flex-col p-2 text-xs text-theme-500">
        <span>{t("dockermanager.noContainers", "No containers")}</span>
      </div>
    );
  }

  return (
    <div className="flex flex-col py-1">
      {data.map((c) => (
        <div
          key={c.id}
          className="group flex items-center h-8 px-2 gap-2 text-xs hover:bg-theme-200/50 dark:hover:bg-theme-900/20 rounded"
        >
          {/* Status dot */}
          <span className={`h-2 w-2 rounded-full shrink-0 ${dotClass(c.state)}`} />

          {/* Název */}
          <span className="font-medium truncate flex-1">{c.name}</span>

          {/* Porty — skryté na malých obrazovkách */}
          <span className="text-theme-500 hidden sm:block truncate max-w-[120px]">{c.ports.join(", ")}</span>

          {/* Akční ikony — viditelné jen na hover (group-hover) */}
          {confirmRemove !== c.id && (
            <div className="flex items-center gap-1 ml-auto opacity-0 group-hover:opacity-100 transition-opacity">
              <button type="button" title={t("dockermanager.start")} onClick={() => handleAction(c.id, "start")}>
                <FiPlay size={14} />
              </button>
              <button type="button" title={t("dockermanager.stop")} onClick={() => handleAction(c.id, "stop")}>
                <FiSquare size={14} />
              </button>
              <button type="button" title={t("dockermanager.restart")} onClick={() => handleAction(c.id, "restart")}>
                <FiRefreshCw size={14} />
              </button>
              {/* Trash oddělen větším gap + červený hover */}
              <button
                type="button"
                title={t("dockermanager.remove")}
                className="ml-3 hover:text-red-500 transition-colors"
                onClick={() => setConfirmRemove(c.id)}
              >
                <FiTrash2 size={14} />
              </button>
            </div>
          )}

          {/* Inline confirm stav — žádný window.confirm() */}
          {confirmRemove === c.id && (
            <div className="flex items-center gap-2 ml-auto text-xs">
              <span className="text-red-400">{t("dockermanager.confirmRemove")}</span>
              <button type="button" title="Confirm remove" onClick={() => handleRemove(c.id)}>
                ✓
              </button>
              <button type="button" title="Cancel" onClick={() => setConfirmRemove(null)}>
                ✗
              </button>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
