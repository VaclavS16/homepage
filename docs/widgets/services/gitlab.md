---
title: Gitlab
description: Gitlab Widget Configuration
---

Learn more about [Gitlab](https://gitlab.com).

API requires a personal access token with either `read_api` or `api` permission. See the [gitlab documentation](https://docs.gitlab.com/ee/user/profile/personal_access_tokens.html#create-a-personal-access-token) for details on generating one.

## Counts

Your Gitlab user ID can be found on [your profile page](https://support.circleci.com/hc/en-us/articles/20761157174043-How-to-find-your-GitLab-User-ID).

Allowed fields: `["events", "issues", "merges", "projects"]`.

```yaml
widget:
  type: gitlab
  url: http://gitlab.host.or.ip:port
  key: personal-access-token
  user_id: 123456
```

## Merge requests table

Set `view: mergeRequests` to render a compact merge request table instead of the default counts view. The table is fetched through Homepage's proxy using the configured token; the browser never calls GitLab directly.

```yaml
widget:
  type: gitlab
  url: https://gitlab.example.com
  key: {{HOMEPAGE_VAR_GITLAB_TOKEN}}
  view: mergeRequests
  source: group
  group: my-group
  columns: ["iid", "title", "assignees", "labels", "pipelineStatus", "targetBranch", "upvotes", "comments"]
  filters:
    state: opened
    reviewer_username: merge-request-pool
    labels: Frontend
  limit: 10
```

### Sources

Supported `source` values:

- `project`: fetches `GET /api/v4/projects/:id/merge_requests`. Requires `project`.
- `group`: fetches `GET /api/v4/groups/:id/merge_requests`. Requires `group`.
- `all`: fetches `GET /api/v4/merge_requests`.

If `source` is omitted, Homepage uses `project` when `project` is set, `group` when `group` is set, and `all` otherwise. `project` and `group` can be numeric IDs or normal GitLab paths such as `my-group/my-project`; Homepage URL-encodes path separators for GitLab.

### Columns

Default columns: `["iid", "title", "assignees", "labels", "pipelineStatus", "targetBranch", "upvotes", "comments"]`.

Supported columns:

- `id`: global merge request ID.
- `iid`: project-local merge request IID.
- `reference`: short or full GitLab reference.
- `title`: merge request title, linked to GitLab when `web_url` is available.
- `author`: author name or username.
- `assignee`: first assignee.
- `assignees`: assignee names or usernames.
- `reviewers`: reviewer names or usernames.
- `labels`: labels.
- `pipelineStatus`: head pipeline status.
- `targetBranch`: target branch.
- `sourceBranch`: source branch.
- `upvotes`: thumbs up count.
- `comments`: resolvable discussion summary, for example `0 of 1 threads resolved`.
- `updatedAt`: updated timestamp.
- `createdAt`: created timestamp.

### Filters and limit

Supported `filters` keys are passed to GitLab's merge request list API. Unsupported keys are ignored.

If `scope` is omitted, Homepage sends `scope: all` so GitLab does not apply its global default of returning only merge requests created by the authenticated user. Set `filters.scope` explicitly to use another GitLab scope such as `created_by_me` or `assigned_to_me`.

- `state`
- `scope`
- `labels`
- `author_id`
- `author_username`
- `assignee_id`
- `assignee_username`
- `reviewer_id`
- `reviewer_username`
- `target_branch`
- `source_branch`
- `milestone`
- `search`
- `in`
- `draft`
- `order_by`
- `sort`
- `created_after`
- `created_before`
- `updated_after`
- `updated_before`
- `with_labels_details`
- `with_merge_status_recheck`

GitLab reviewer filters use `reviewer_username` or `reviewer_id`, not the reviewer's display name.

`limit` controls the number of rows requested from GitLab and is capped at `20`.
