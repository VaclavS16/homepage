import { describe, expect, it } from "vitest";

import { expectWidgetConfigShape } from "test-utils/widget-config";

import widget from "./widget";

describe("gitlab widget config", () => {
  it("exports a valid widget config", () => {
    expectWidgetConfigShape(widget);
  });

  it("maps merge request table requests to the GitLab proxy", () => {
    expect(widget.mappings.merge_requests).toMatchObject({ endpoint: "merge_requests" });
    expect(widget.mappings.merge_requests.proxyHandler).toBeTypeOf("function");
  });
});
