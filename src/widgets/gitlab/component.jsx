import Block from "components/services/widget/block";
import Container from "components/services/widget/container";
import { useTranslation } from "next-i18next";

import useWidgetAPI from "utils/proxy/use-widget-api";

const DEFAULT_COLUMNS = ["iid", "title", "assignees", "labels", "pipelineStatus", "targetBranch", "upvotes", "comments"];
const DATE_COLUMNS = new Set(["updatedAt", "createdAt"]);
const COLUMN_WIDTHS = {
  id: "minmax(3rem, 0.35fr)",
  iid: "minmax(3rem, 0.35fr)",
  reference: "minmax(4rem, 0.55fr)",
  title: "minmax(7rem, 6fr)",
  author: "minmax(4.5rem, 0.75fr)",
  assignee: "minmax(4.5rem, 0.75fr)",
  assignees: "minmax(4.5rem, 0.75fr)",
  reviewers: "minmax(5rem, 0.9fr)",
  labels: "minmax(4rem, 0.8fr)",
  pipelineStatus: "minmax(2.5rem, 0.3fr)",
  targetBranch: "minmax(5.5rem, 1.1fr)",
  sourceBranch: "minmax(4.25rem, 0.65fr)",
  upvotes: "minmax(3.5rem, 0.4fr)",
  comments: "minmax(3rem, 0.35fr)",
  updatedAt: "minmax(4.5rem, 0.7fr)",
  createdAt: "minmax(4.5rem, 0.7fr)",
};

const PIPELINE_EMOJI = {
  passed: "✅",
  running: "🏃‍♂️",
  failed: "❌",
  pending: "⌛",
  canceled: "🚫",
  skipped: "⏭️",
  warning: "⚠️",
};

function configuredColumns(widget) {
  if (Array.isArray(widget.columns) && widget.columns.length > 0) return widget.columns;
  return DEFAULT_COLUMNS;
}

function gridTemplateColumns(columns) {
  return columns.map((column) => COLUMN_WIDTHS[column] ?? "minmax(4rem, 0.75fr)").join(" ");
}

function displayValue(row, column, t) {
  const value = row[column];

  if (DATE_COLUMNS.has(column) && value) {
    return t("common.relativeDate", {
      value,
      formatParams: { value: { style: "narrow", numeric: "auto" } },
    });
  }

  if (value === undefined || value === null || value === "") return t("gitlab.none");
  return value;
}

function TitleCell({ row }) {
  const content = row.draft ? (
    <>
      <em className="not-italic text-theme-500 dark:text-theme-400">Draft</em>
      {": "}
      {row.title.replace(/^Draft:\s*/i, "")}
    </>
  ) : (
    row.title
  );

  if (row.webUrl) {
    return (
      <a
        href={row.webUrl}
        target="_blank"
        rel="noreferrer"
        className="block w-full max-w-[28rem] whitespace-normal break-words leading-tight hover:underline"
        title={row.title}
      >
        {content}
      </a>
    );
  }

  return (
    <span className="block whitespace-normal break-words leading-tight" title={row.title}>
      {content}
    </span>
  );
}

function ReviewersCell({ reviewers }) {
  if (!Array.isArray(reviewers) || reviewers.length === 0) return null;
  return (
    <span className="block overflow-hidden text-ellipsis whitespace-nowrap" title={reviewers.join(", ")}>
      {reviewers.join(", ")}
    </span>
  );
}

function LabelsCell({ labels }) {
  if (!Array.isArray(labels) || labels.length === 0) return null;
  return (
    <span className="flex flex-wrap gap-0.5">
      {labels.map((label) => (
        <span
          key={label.name}
          style={{ backgroundColor: label.color, color: label.textColor }}
          className="inline-block rounded px-1 text-[0.6rem] font-medium leading-tight"
          title={label.name}
        >
          {label.name}
        </span>
      ))}
    </span>
  );
}

function PipelineCell({ status }) {
  const emoji = PIPELINE_EMOJI[status];
  return (
    <span title={status || undefined}>
      {emoji ?? (status ? "⚠️" : "-")}
    </span>
  );
}

function UpvotesCell({ upvotes, downvotes }) {
  const up = upvotes ?? 0;
  const down = downvotes ?? 0;
  if (up === 0 && down === 0) return null;

  const parts = [];
  if (up > 0 && up < 3) {
    for (let i = 0; i < up; i++) {
      parts.push(`👍`)
    }
  } else if (up > 2) {
    parts.push(`👍 ${up}`)
  };

  if (down > 0 && down < 3) {
    for (let i = 0; i < up; i++) {
      parts.push(`👎`)
    }
  } else if (down > 2) {
    parts.push(`👎 ${down}`)
  };

  return <span>{parts.join(" ")}</span>;
}

function CommentsCell({ comments }) {
  const resolved = comments?.resolved ?? 0;
  const total = comments?.total ?? 0;
  return <span>{`${resolved} / ${total}`}</span>;
}

function MergeRequestCell({ row, column, t }) {
  if (column === "title") {
    return <TitleCell row={row} />;
  }

  if (column === "reviewers") {
    return <ReviewersCell reviewers={row.reviewers} />;
  }

  if (column === "labels") {
    return <LabelsCell labels={row.labels} />;
  }

  if (column === "pipelineStatus") {
    return <PipelineCell status={row.pipelineStatus} />;
  }

  if (column === "upvotes") {
    return <UpvotesCell upvotes={row.upvotes} downvotes={row.downvotes} />;
  }

  if (column === "comments") {
    return <CommentsCell comments={row.comments} />;
  }

  const value = displayValue(row, column, t);
  const title = typeof value === "string" ? value : undefined;

  return (
    <span className="block overflow-hidden text-ellipsis whitespace-nowrap" title={title}>
      {value}
    </span>
  );
}

function MergeRequestTable({ columns, rows, loading, t }) {
  const templateColumns = gridTemplateColumns(columns);
  const displayRows = loading ? Array.from({ length: 2 }, (_, index) => ({ id: `loading-${index}` })) : rows;

  return (
    <div className="min-w-0 w-full max-w-full overflow-x-auto px-1 pb-1 text-xs text-theme-700 dark:text-theme-200">
      <div
        role="table"
        aria-label={t("gitlab.mergeRequests")}
        className="w-full min-w-0 max-w-full rounded-sm bg-theme-200/50 dark:bg-theme-900/20"
      >
        <div
          role="row"
          className="grid gap-2 border-b border-theme-300/30 px-2 py-1 font-bold uppercase"
          style={{ gridTemplateColumns: templateColumns }}
        >
          {columns.map((column) => (
            <div role="columnheader" key={column} className="min-w-0 overflow-hidden text-ellipsis whitespace-nowrap">
              {t(`gitlab.columns.${column}`)}
            </div>
          ))}
        </div>
        {displayRows.length === 0 && (
          <div className="px-2 py-2 text-center" role="row">
            <div role="cell">{t("gitlab.noMergeRequests")}</div>
          </div>
        )}
        {displayRows.map((row) => (
          <div
            role="row"
            key={`${row.projectId ?? ""}-${row.id ?? row.iid}`}
            className="grid items-start gap-2 px-2 py-1"
            style={{ gridTemplateColumns: templateColumns }}
          >
            {columns.map((column) => (
              <div role="cell" key={column} className={loading ? "min-w-0 animate-pulse" : "min-w-0"}>
                {loading ? "-" : <MergeRequestCell row={row} column={column} t={t} />}
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

function GitLabCounts({ service }) {
  const { t } = useTranslation();
  const { widget } = service;

  const { data: gitlabCounts, error: gitlabCountsError } = useWidgetAPI(widget, "counts");

  if (gitlabCountsError) {
    return <Container service={service} error={gitlabCountsError} />;
  }

  if (!gitlabCounts) {
    return (
      <Container service={service}>
        <Block label="gitlab.groups" />
        <Block label="gitlab.issues" />
        <Block label="gitlab.merges" />
        <Block label="gitlab.projects" />
      </Container>
    );
  }

  return (
    <Container service={service}>
      <Block label="gitlab.groups" value={t("common.number", { value: gitlabCounts.groups_count })} />
      <Block label="gitlab.issues" value={t("common.number", { value: gitlabCounts.issues_count })} />
      <Block label="gitlab.merges" value={t("common.number", { value: gitlabCounts.merge_requests_count })} />
      <Block label="gitlab.projects" value={t("common.number", { value: gitlabCounts.projects_count })} />
    </Container>
  );
}

function GitLabMergeRequests({ service }) {
  const { t } = useTranslation();
  const { widget } = service;

  const { data: mergeRequests, error: mergeRequestsError } = useWidgetAPI(widget, "merge_requests");

  if (mergeRequestsError) {
    return <Container service={service} error={mergeRequestsError} />;
  }

  const columns = mergeRequests?.columns ?? configuredColumns(widget);
  const rows = mergeRequests?.rows ?? [];

  return (
    <Container service={service}>
      <MergeRequestTable columns={columns} rows={rows} loading={!mergeRequests} t={t} />
    </Container>
  );
}

export default function Component({ service }) {
  if (service.widget.view === "mergeRequests") {
    return <GitLabMergeRequests service={service} />;
  }

  return <GitLabCounts service={service} />;
}
