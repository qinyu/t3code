import { describe, expect, it } from "vite-plus/test";
import { page } from "vite-plus/test/browser";

import { render, stubGlobal } from "../../../test/render";
import { AboutVersionSection } from "./SettingsPanels";

describe("AboutVersionSection", () => {
  it("shows the Codeup channel and hides the update track switch", async () => {
    using _bridge = stubGlobal("desktopBridge", {
      getUpdateState: async () => null,
      onUpdateState: () => () => undefined,
    });
    await using screen = await render(
      <AboutVersionSection
        forkRelease={{
          repository: "qinyu/t3code",
          tag: "v0.1.18-nightly.20261219.6465-codeup",
        }}
      />,
    );

    expect(
      screen.getByText("qinyu/t3code v0.1.18-nightly.20261219.6465-codeup").query(),
    ).not.toBeNull();
    expect(screen.getByText(/Unofficial Codeup build/).query()).not.toBeNull();
    expect(screen.getByRole("button", { name: "Check for Updates" }).query()).not.toBeNull();
    expect(page.getByRole("combobox", { name: "Update track" }).query()).toBeNull();
    expect(page.getByText("Stable").query()).toBeNull();
    expect(page.getByText("Nightly").query()).toBeNull();
  });
});
