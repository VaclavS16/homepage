// @vitest-environment jsdom

import { render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@headlessui/react", async () => {
  const React = await import("react");
  const { Fragment } = React;

  function Transition({ as: As = Fragment, children }) {
    if (As === Fragment) return <>{children}</>;
    return <As>{children}</As>;
  }

  function Disclosure({ defaultOpen = true, children }) {
    const content = typeof children === "function" ? children({ open: defaultOpen }) : children;
    return <div>{content}</div>;
  }

  function DisclosureButton(props) {
    return <button type="button" {...props} />;
  }

  const DisclosurePanel = React.forwardRef(function DisclosurePanel(props, ref) {
    return <div ref={ref} data-testid="disclosure-panel" {...props} static="true" />;
  });

  Disclosure.Button = DisclosureButton;
  Disclosure.Panel = DisclosurePanel;

  return { Disclosure, Transition };
});

vi.mock("components/resolvedicon", () => ({
  default: function ResolvedIconMock() {
    return <div data-testid="resolved-icon" />;
  },
}));

vi.mock("components/services/list", () => ({
  default: function ServicesListMock({ groupName, services }) {
    return (
      <div data-testid="services-list-mock">
        {groupName}:{services?.length ?? 0}
      </div>
    );
  },
}));

import ServicesGroup from "./group";

function getServicesGroup(name) {
  const group = screen.getByText(name).closest(".services-group");
  expect(group).not.toBeNull();

  return group;
}

describe("components/services/group", () => {
  it("renders group and subgroup headers", () => {
    render(
      <ServicesGroup
        group={{
          name: "Main",
          services: [{ name: "svc" }],
          groups: [{ name: "Sub", services: [], groups: [] }],
        }}
        layout={{ icon: "mdi:test" }}
        groupsInitiallyCollapsed={false}
      />,
    );

    expect(screen.getByText("Main")).toBeInTheDocument();
    expect(screen.getByTestId("resolved-icon")).toBeInTheDocument();
    const lists = screen.getAllByTestId("services-list-mock");
    expect(lists[0]).toHaveTextContent("Main:1");
    expect(screen.getByText("Sub")).toBeInTheDocument();
  });

  it("applies responsive basis variables for a valid span", () => {
    render(
      <ServicesGroup
        group={{ name: "Main", services: [], groups: [] }}
        layout={{ span: 3 }}
        groupsInitiallyCollapsed={false}
      />,
    );

    const group = getServicesGroup("Main");
    expect(group.className).toContain("xl:basis-[var(--homepage-service-group-basis-xl)]");
    expect(group.style.getPropertyValue("--homepage-service-group-basis-md")).toBe("100%");
    expect(group.style.getPropertyValue("--homepage-service-group-basis-lg")).toBe("100%");
    expect(group.style.getPropertyValue("--homepage-service-group-basis-xl")).toBe("75%");
  });

  it("lets span control group width when style is row", () => {
    render(
      <ServicesGroup
        group={{ name: "Main", services: [], groups: [] }}
        layout={{ span: 3, style: "row", columns: 1 }}
        groupsInitiallyCollapsed={false}
      />,
    );

    const group = getServicesGroup("Main");
    expect(group.className).toContain("md:basis-[var(--homepage-service-group-basis-md)]");
    expect(group.className).toContain("xl:basis-[var(--homepage-service-group-basis-xl)]");
    expect(group.style.getPropertyValue("--homepage-service-group-basis-xl")).toBe("75%");
  });

  it("falls back to row full-width behavior for an invalid span", () => {
    render(
      <ServicesGroup
        group={{ name: "Main", services: [], groups: [] }}
        layout={{ span: "3.5", style: "row" }}
        groupsInitiallyCollapsed={false}
      />,
    );

    const group = getServicesGroup("Main");
    expect(group.className).toContain("basis-full");
    expect(group.className).not.toContain("md:basis-[var(--homepage-service-group-basis-md)]");
    expect(group.className).not.toContain("md:basis-1/2");
    expect(group.style.getPropertyValue("--homepage-service-group-basis-xl")).toBe("");
  });

  it("sets the panel height to 0 when initially collapsed", async () => {
    render(
      <ServicesGroup
        group={{ name: "Main", services: [], groups: [] }}
        layout={{ initiallyCollapsed: true }}
        groupsInitiallyCollapsed={false}
      />,
    );

    const panel = screen.getAllByTestId("disclosure-panel")[0];
    await waitFor(() => {
      expect(panel.style.height).toBe("0px");
    });
  });
});
