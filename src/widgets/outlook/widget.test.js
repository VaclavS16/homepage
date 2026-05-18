import { describe, expect, it } from "vitest";

import { expectWidgetConfigShape } from "test-utils/widget-config";

import widget from "./widget";

describe("outlook widget config", () => {
  it("exports a valid widget config", () => {
    expectWidgetConfigShape(widget);
  });

  it("maps the unread endpoint through the custom proxy", () => {
    expect(widget.proxyHandler).toBeTypeOf("function");
    expect(widget.mappings.unread).toMatchObject({
      endpoint: "unread",
      validate: ["unreadCount", "extraCount", "messages"],
    });
  });
});
