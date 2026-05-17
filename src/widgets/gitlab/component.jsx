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
  reviewers: "minmax(4.5rem, 0.75fr)",
  labels: "minmax(3.75rem, 0.6fr)",
  pipelineStatus: "minmax(4.25rem, 0.65fr)",
  targetBranch: "minmax(4.25rem, 0.65fr)",
  sourceBranch: "minmax(4.25rem, 0.65fr)",
  upvotes: "minmax(3rem, 0.35fr)",
  comments: "minmax(4.75rem, 0.75fr)",
  updatedAt: "minmax(4.5rem, 0.7fr)",
  createdAt: "minmax(4.5rem, 0.7fr)",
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

function MergeRequestCell({ row, column, t }) {
  const value = displayValue(row, column, t);
  const title = typeof value === "string" ? value : undefined;

  if (column === "title" && row.webUrl) {
    return (
      <a
        href={row.webUrl}
        target="_blank"
        rel="noreferrer"
        className="block w-full max-w-[28rem] whitespace-normal break-words leading-tight hover:underline"
        title={title}
      >
        {value}
      </a>
    );
  }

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
