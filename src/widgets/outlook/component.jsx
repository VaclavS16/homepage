import Container from "components/services/widget/container";
import { useTranslation } from "next-i18next";

import useWidgetAPI from "utils/proxy/use-widget-api";

function formatReceivedTime(value) {
  if (!value) return "";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";

  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

function safeHref(value) {
  if (!value) return "";

  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.toString() : "";
  } catch (e) {
    return "";
  }
}

function MessageRow({ message, t }) {
  const subject = message.subject || t("outlook.noSubject");
  const sender = message.sender || t("outlook.unknownSender");
  const time = formatReceivedTime(message.receivedDateTime);
  const href = safeHref(message.webLink);
  const content = (
    <>
      <span className="min-w-0 flex-1 truncate" title={`${sender}: ${subject}`}>
        <span className="font-medium">{sender}</span>
        <span className="opacity-70"> · {subject}</span>
      </span>
      {time && <span className="shrink-0 pl-2 text-[10px] opacity-60">{time}</span>}
    </>
  );

  if (href) {
    return (
      <div role="listitem">
        <a
          className="flex items-center rounded-sm bg-theme-200/50 px-1.5 py-1 text-xs text-theme-700 hover:bg-theme-300/50 dark:bg-theme-900/20 dark:text-theme-200 dark:hover:bg-theme-800/30"
          href={href}
          rel="noreferrer"
          target="_blank"
        >
          {content}
        </a>
      </div>
    );
  }

  return (
    <div
      className="flex items-center rounded-sm bg-theme-200/50 px-1.5 py-1 text-xs text-theme-700 dark:bg-theme-900/20 dark:text-theme-200"
      role="listitem"
    >
      {content}
    </div>
  );
}

export default function Component({ service }) {
  const { t } = useTranslation();
  const { widget } = service;
  const { data, error } = useWidgetAPI(widget, "unread");

  if (error) return <Container service={service} error={error} />;

  if (!data) {
    return (
      <Container service={service}>
        <div className="flex w-full flex-col gap-1" aria-label={t("outlook.unread")}>
          <div className="h-5 animate-pulse rounded-sm bg-theme-200/50 dark:bg-theme-900/20" />
          <div className="h-5 animate-pulse rounded-sm bg-theme-200/50 dark:bg-theme-900/20" />
          <div className="h-5 animate-pulse rounded-sm bg-theme-200/50 dark:bg-theme-900/20" />
        </div>
      </Container>
    );
  }

  const messages = Array.isArray(data.messages) ? data.messages : [];

  return (
    <Container service={service}>
      {messages.length === 0 ? (
        <div className="w-full rounded-sm bg-theme-200/50 p-1 text-center text-xs text-theme-700 dark:bg-theme-900/20 dark:text-theme-200">
          {t("outlook.noUnread")}
        </div>
      ) : (
        <div className="flex w-full flex-col gap-1" role="list" aria-label={t("outlook.unread")}>
          {messages.map((message, index) => (
            <MessageRow key={message.id || `${message.receivedDateTime}-${index}`} message={message} t={t} />
          ))}
          {data.extraCount > 0 && (
            <div
              className="rounded-sm bg-theme-200/50 px-1.5 py-1 text-center text-xs font-medium text-theme-700 dark:bg-theme-900/20 dark:text-theme-200"
              role="listitem"
            >
              + {data.extraCount}
            </div>
          )}
        </div>
      )}
    </Container>
  );
}
