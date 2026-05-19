import getServiceWidget from "utils/config/service-helpers";
import createLogger from "utils/logger";
import { sanitizeErrorURL } from "utils/proxy/api-helpers";
import { httpProxy } from "utils/proxy/http";

const logger = createLogger("gitlabProxyHandler");

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 20;
const ENRICHMENT_CONCURRENCY = 4;

const DEFAULT_COLUMNS = ["iid", "title", "assignees", "labels", "pipelineStatus", "targetBranch", "upvotes", "comments"];
const ALLOWED_COLUMNS = new Set([
  "id",
  "iid",
  "reference",
  "title",
  "author",
  "assignee",
  "assignees",
  "reviewers",
  "labels",
  "pipelineStatus",
  "targetBranch",
  "sourceBranch",
  "upvotes",
  "comments",
  "updatedAt",
  "createdAt",
]);
const ALLOWED_FILTERS = new Set([
  "state",
  "scope",
  "labels",
  "author_id",
  "author_username",
  "assignee_id",
  "assignee_username",
  "reviewer_id",
  "reviewer_username",
  "target_branch",
  "source_branch",
  "milestone",
  "search",
  "in",
  "draft",
  "order_by",
  "sort",
  "created_after",
  "created_before",
  "updated_after",
  "updated_before",
  "with_labels_details",
  "with_merge_status_recheck",
]);

function asJson(data) {
  if (Buffer.isBuffer(data)) return JSON.parse(data.toString());
  if (typeof data === "string") return JSON.parse(data);
  return data;
}

function safeData(data) {
  try {
    return asJson(data);
  } catch (e) {
    return Buffer.isBuffer(data) ? data.toString() : data;
  }
}

function normalizeStringList(value) {
  if (Array.isArray(value)) return value.filter((item) => item !== undefined && item !== null).join(",");
  return `${value}`;
}

function encodeGitLabPathId(value) {
  const stringValue = `${value}`;

  try {
    return encodeURIComponent(decodeURIComponent(stringValue));
  } catch (e) {
    return encodeURIComponent(stringValue);
  }
}

function configuredColumns(widget) {
  let columns = widget.columns;

  if (typeof columns === "string") {
    try {
      columns = JSON.parse(columns);
    } catch (e) {
      columns = columns.split(",").map((column) => column.trim());
    }
  }

  if (!Array.isArray(columns)) columns = DEFAULT_COLUMNS;

  const filteredColumns = columns.filter((column) => ALLOWED_COLUMNS.has(column));
  return filteredColumns.length > 0 ? filteredColumns : DEFAULT_COLUMNS;
}

function configuredLimit(widget) {
  const limit = Number.parseInt(widget.limit, 10);
  if (!Number.isFinite(limit) || limit < 1) return DEFAULT_LIMIT;
  return Math.min(limit, MAX_LIMIT);
}

function resolveSource(widget) {
  const source = widget.source ?? (widget.project ? "project" : widget.group ? "group" : "all");

  if (source === "project") {
    if (!widget.project) return { error: "GitLab project source requires project" };
    return { source, path: `projects/${encodeGitLabPathId(widget.project)}/merge_requests` };
  }

  if (source === "group") {
    if (!widget.group) return { error: "GitLab group source requires group" };
    return { source, path: `groups/${encodeGitLabPathId(widget.group)}/merge_requests` };
  }

  if (source === "all") return { source, path: "merge_requests" };

  return { error: "Unsupported GitLab merge request source" };
}

function buildGitLabUrl(widget, path, params = {}) {
  const url = new URL(`${widget.url.replace(/\/+$/, "")}/api/v4/${path}`);

  Object.entries(params).forEach(([key, value]) => {
    if (value === undefined || value === null || value === "") return;
    url.searchParams.set(key, normalizeStringList(value));
  });

  return url;
}

function listParams(widget, limit) {
  const params = {};
  const filters = widget.filters && typeof widget.filters === "object" ? widget.filters : {};

  Object.entries(filters).forEach(([key, value]) => {
    if (ALLOWED_FILTERS.has(key)) params[key] = value;
  });

  if (!params.scope) params.scope = "all";
  params.per_page = limit;
  params.with_labels_details = "true";
  return params;
}

function authParams(widget) {
  return {
    method: "GET",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      "PRIVATE-TOKEN": widget.key,
    },
  };
}

function formatUser(user) {
  if (!user) return "";
  return user.name || user.username || "";
}

function formatUsers(users) {
  if (!Array.isArray(users)) return "";
  return users.map(formatUser).filter(Boolean).join(", ");
}

const PIPELINE_STATUS_MAP = {
  success: "passed",
  passed: "passed",
  running: "running",
  failed: "failed",
  pending: "pending",
  canceled: "canceled",
  cancelled: "canceled",
  skipped: "skipped",
  manual: "skipped",
  preparing: "skipped",
  waiting_for_resource: "skipped",
};

function formatPipelineStatus(pipeline) {
  const raw = pipeline?.detailed_status?.label || pipeline?.detailed_status?.text || pipeline?.status || "";
  if (!raw) return "";
  const mapped = PIPELINE_STATUS_MAP[raw.toLowerCase()];
  if (mapped) return mapped;
  logger.debug("Unknown GitLab pipeline status: %s", raw);
  return "warning";
}

function formatLabelDetails(labels, labelDetails) {
  if (!Array.isArray(labels) || labels.length === 0) return [];

  // With with_labels_details=true GitLab returns label objects directly in labels[]
  // Each object has { id, name, color, text_color, ... }
  if (labels.length > 0 && typeof labels[0] === "object" && labels[0] !== null) {
    return labels.map((label) => ({
      name: label.name || "",
      color: label.color || "#6b7280",
      textColor: label.text_color || "#ffffff",
    }));
  }

  // Fallback: labels is an array of strings, use label_details for colors
  const detailsMap = {};
  if (Array.isArray(labelDetails)) {
    labelDetails.forEach((detail) => {
      if (detail && detail.name) detailsMap[detail.name] = detail;
    });
  }
  return labels.map((name) => {
    const detail = detailsMap[name];
    return {
      name,
      color: detail?.color || "#6b7280",
      textColor: detail?.text_color || "#ffffff",
    };
  });
}

function normalizeMergeRequest(mergeRequest) {
  const assignees = Array.isArray(mergeRequest.assignees) ? mergeRequest.assignees : [];
  const assignee = mergeRequest.assignee || assignees[0];

  return {
    id: mergeRequest.id,
    iid: mergeRequest.iid,
    projectId: mergeRequest.project_id,
    reference: mergeRequest.references?.short || mergeRequest.references?.full || mergeRequest.reference || "",
    title: mergeRequest.title || "",
    draft: mergeRequest.draft ?? false,
    webUrl: mergeRequest.web_url || "",
    author: formatUser(mergeRequest.author),
    assignee: formatUser(assignee),
    assignees: formatUsers(assignees),
    reviewers: Array.isArray(mergeRequest.reviewers) ? mergeRequest.reviewers.map(formatUser).filter(Boolean) : [],
    labels: formatLabelDetails(mergeRequest.labels, mergeRequest.label_details),
    pipelineStatus: formatPipelineStatus(mergeRequest.head_pipeline),
    targetBranch: mergeRequest.target_branch || "",
    sourceBranch: mergeRequest.source_branch || "",
    upvotes: mergeRequest.upvotes ?? 0,
    downvotes: mergeRequest.downvotes ?? 0,
    comments: { resolved: 0, total: 0 },
    updatedAt: mergeRequest.updated_at || "",
    createdAt: mergeRequest.created_at || "",
  };
}

function projectPathForMergeRequest(widget, source, mergeRequest) {
  if (mergeRequest.project_id) return encodeGitLabPathId(mergeRequest.project_id);
  if (source === "project" && widget.project) return encodeGitLabPathId(widget.project);
  return null;
}

async function fetchJson(widget, path) {
  const url = buildGitLabUrl(widget, path);
  const [status, , data] = await httpProxy(url, authParams(widget));

  if (status !== 200) return null;

  try {
    return asJson(data);
  } catch (e) {
    return null;
  }
}

async function enrichPipelineStatus(widget, source, mergeRequest, row) {
  if (row.pipelineStatus) return;

  const projectPath = projectPathForMergeRequest(widget, source, mergeRequest);
  if (!projectPath || !mergeRequest.iid) return;

  const detail = await fetchJson(widget, `projects/${projectPath}/merge_requests/${encodeURIComponent(mergeRequest.iid)}`);
  row.pipelineStatus = formatPipelineStatus(detail?.head_pipeline);
}

function summarizeDiscussions(discussions) {
  if (!Array.isArray(discussions)) return { resolved: 0, total: 0 };

  let threadCount = 0;
  let resolvedCount = 0;

  discussions.forEach((discussion) => {
    const resolvableNotes = Array.isArray(discussion.notes)
      ? discussion.notes.filter((note) => note.resolvable === true)
      : [];

    if (resolvableNotes.length === 0) return;

    threadCount += 1;
    if (resolvableNotes.every((note) => note.resolved === true)) resolvedCount += 1;
  });

  return { resolved: resolvedCount, total: threadCount };
}

async function enrichComments(widget, source, mergeRequest, row) {
  const projectPath = projectPathForMergeRequest(widget, source, mergeRequest);
  if (!projectPath || !mergeRequest.iid) return;

  const discussions = await fetchJson(
    widget,
    `projects/${projectPath}/merge_requests/${encodeURIComponent(mergeRequest.iid)}/discussions`,
  );
  row.comments = summarizeDiscussions(discussions) ?? { resolved: 0, total: 0 };
}

async function mapWithConcurrency(items, concurrency, callback) {
  const results = new Array(items.length);
  let nextIndex = 0;

  async function worker() {
    while (nextIndex < items.length) {
      const currentIndex = nextIndex;
      nextIndex += 1;
      results[currentIndex] = await callback(items[currentIndex], currentIndex);
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, worker));
  return results;
}

async function enrichRow(widget, source, columns, item) {
  const row = normalizeMergeRequest(item);

  if (columns.includes("pipelineStatus")) {
    try {
      await enrichPipelineStatus(widget, source, item, row);
    } catch (e) {
      logger.debug("Error enriching GitLab pipeline status: %s", e);
      row.pipelineStatus = "";
    }
  }

  if (columns.includes("comments")) {
    try {
      await enrichComments(widget, source, item, row);
    } catch (e) {
      logger.debug("Error enriching GitLab discussion status: %s", e);
      row.comments = { resolved: 0, total: 0 };
    }
  }

  return row;
}

export default async function gitlabProxyHandler(req, res) {
  const { group, service, index } = req.query;

  if (!group || !service) {
    logger.debug("Invalid or missing service '%s' or group '%s'", service, group);
    return res.status(400).json({ error: "Invalid proxy service type" });
  }

  const widget = await getServiceWidget(group, service, index);

  if (!widget || widget.type !== "gitlab") {
    logger.debug("Invalid or missing GitLab widget for service '%s' in group '%s'", service, group);
    return res.status(400).json({ error: "Invalid proxy service type" });
  }

  if (!widget.url || !widget.key) {
    return res.status(400).json({ error: "GitLab merge request widget requires url and key" });
  }

  const source = resolveSource(widget);
  if (source.error) return res.status(400).json({ error: source.error });

  const limit = configuredLimit(widget);
  const columns = configuredColumns(widget);
  const url = buildGitLabUrl(widget, source.path, listParams(widget, limit));
  const [status, , data] = await httpProxy(url, authParams(widget));

  if (status !== 200) {
    logger.error("Error getting GitLab merge requests: %d. Data: %s", status, data);
    return res.status(status).json({
      error: {
        message: `HTTP Error ${status}`,
        url: sanitizeErrorURL(url),
        data: safeData(data),
      },
    });
  }

  let mergeRequests;
  try {
    mergeRequests = asJson(data);
  } catch (e) {
    return res.status(500).json({ error: { message: "Invalid data", url: sanitizeErrorURL(url), data: safeData(data) } });
  }

  if (!Array.isArray(mergeRequests)) {
    return res.status(500).json({ error: { message: "Invalid data", url: sanitizeErrorURL(url), data: mergeRequests } });
  }

  const rows = await mapWithConcurrency(mergeRequests.slice(0, limit), ENRICHMENT_CONCURRENCY, (item) =>
    enrichRow(widget, source.source, columns, item),
  );

  return res.status(200).json({ columns, rows });
}
