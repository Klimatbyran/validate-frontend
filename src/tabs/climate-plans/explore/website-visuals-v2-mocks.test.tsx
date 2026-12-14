import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { MunicipalityDetailV2 } from "./website-visuals-v2-mocks";
import { buildWebsiteV2PlaceBundle } from "../lib/website-v2-kpis";
import {
  WEBSITE_V2_DEMO_EMISSIONS,
  WEBSITE_V2_DEMO_RECORDS,
} from "../lib/website-v2-demo-fixture";

describe("Website visuals v2 detail mock", () => {
  it("renders targets, emissions-vs-actions chart, per-shift clarity, and catalogue", async () => {
    const user = userEvent.setup();
    const bundle = buildWebsiteV2PlaceBundle(
      WEBSITE_V2_DEMO_RECORDS[0]!,
      WEBSITE_V2_DEMO_EMISSIONS,
    );
    render(<MunicipalityDetailV2 bundle={bundle} />);

    expect(screen.getByText("Umeå")).toBeInTheDocument();
    expect(screen.queryByRole("img", { name: /Three-axis/i })).toBeNull();
    expect(screen.getByText("Climate neutral by 2040")).toBeInTheDocument();
    expect(screen.getByText("−63% by 2030")).toBeInTheDocument();
    expect(screen.getByText("Compared with 1990")).toBeInTheDocument();
    expect(
      screen.getByRole("group", { name: /Diverging bar chart/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        /Specific actions cover \d+% of local emissions in these sectors|No sector has 2 or more specific activity shifts/i,
      ),
    ).toBeInTheDocument();
    const shiftToggle = screen.getByRole("button", {
      name: /Most specific action per shift/i,
    });
    expect(shiftToggle).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByText("car → bike")).toBeNull();
    await user.click(shiftToggle);
    expect(shiftToggle).toHaveAttribute("aria-expanded", "true");
    expect(screen.getAllByText("car → bike").length).toBeGreaterThan(0);
    expect(screen.getByText(/Also aims to enable:/)).toBeInTheDocument();
    expect(screen.getByText("Activity shift categories")).toBeInTheDocument();
    expect(
      screen.getByText("Petrol car → electric car; Gas boiler → heat pump", {
        exact: false,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/How to read these figures together/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/Specification \(primary\)/i)).toBeInTheDocument();
    expect(screen.getAllByText(/Framework directness/i).length).toBeGreaterThan(
      0,
    );
    expect(
      screen.getAllByText(/Combined \(internal comparison\)/i).length,
    ).toBeGreaterThan(0);
    expect(
      screen.getByText(/How we score Climate Plan Clarity/i),
    ).toBeInTheDocument();

    expect(
      screen.getAllByText(/How emissions coverage is calculated/i).length,
    ).toBeGreaterThan(0);

    await user.click(screen.getByRole("button", { name: /Show details/i }));
    expect(screen.getByRole("button", { name: "By sector" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(
      screen.getByRole("button", { name: "By shift category" }),
    ).toHaveAttribute("aria-pressed", "false");
    expect(
      screen.getByRole("button", { name: "Flat list" }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "By shift category" }));
    expect(
      screen.getByRole("button", { name: "By shift category" }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(
      screen.getByText(/Grouped by activity shift category/i),
    ).toBeInTheDocument();
    expect(
      screen.getAllByText("Activity shift category", { exact: true }).length,
    ).toBeGreaterThan(0);

    await user.click(
      screen.getByRole("button", { name: "Themes named directly" }),
    );
    expect(
      screen.queryByRole("button", { name: "By shift category" }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "By sector" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByText(/Group themes/i)).toBeInTheDocument();
    expect(screen.getByText(/STE-42/i)).toBeInTheDocument();
    expect(
      screen.getByText(/T-1A1b-TE-1 - Electric buses/i),
    ).toBeInTheDocument();
  });
});

describe("Website visuals v2 targets states", () => {
  it("tags an enabling target when it is the only one", () => {
    const base = WEBSITE_V2_DEMO_RECORDS[0]!;
    const record = {
      ...base,
      goals: base.goals.filter(
        (g) => g.enablingTarget || g.targetYear === 2030,
      ),
    };
    render(
      <MunicipalityDetailV2
        bundle={buildWebsiteV2PlaceBundle(record, WEBSITE_V2_DEMO_EMISSIONS)}
      />,
    );
    expect(screen.getByText("Climate neutral by 2045")).toBeInTheDocument();
    expect(screen.getByText("Enabling target")).toBeInTheDocument();
    expect(screen.queryByText(/Also aims to enable:/)).toBeNull();
  });

  it("distinguishes none found from not checked yet", () => {
    const [, skelleftea, lycksele] = WEBSITE_V2_DEMO_RECORDS;
    const { unmount } = render(
      <MunicipalityDetailV2
        bundle={buildWebsiteV2PlaceBundle(lycksele!, WEBSITE_V2_DEMO_EMISSIONS)}
      />,
    );
    // The chart also says "None found" for sectors without actions.
    const chart = screen.queryByRole("group", { name: /Diverging bar chart/i });
    const inChart = chart
      ? within(chart).queryAllByText("None found").length
      : 0;
    expect(screen.getAllByText("None found").length - inChart).toBe(2);
    unmount();
    render(
      <MunicipalityDetailV2
        bundle={buildWebsiteV2PlaceBundle(
          skelleftea!,
          WEBSITE_V2_DEMO_EMISSIONS,
        )}
      />,
    );
    expect(screen.getAllByText("Not checked yet")).toHaveLength(2);
  });
});
