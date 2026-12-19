import { describe, expect, it } from "vite-plus/test";
import { page } from "vite-plus/test/browser";

import { render } from "../../../test/render";
import { AboutVersionTitle } from "./AboutVersionTitle";

describe("AboutVersionTitle", () => {
  it("shows the unofficial Codeup repository and release tag", async () => {
    await using screen = await render(
      <AboutVersionTitle
        forkRelease={{
          repository: "qinyu/t3code",
          tag: "v0.1.18-nightly.20261219.6465-codeup",
        }}
      />,
      // The title does not read the route.
      { router: false },
    );

    expect(
      screen.getByText("qinyu/t3code v0.1.18-nightly.20261219.6465-codeup").query(),
    ).not.toBeNull();
    expect(page.getByRole("combobox", { name: "Update track" }).query()).toBeNull();
    expect(page.getByText("Stable").query()).toBeNull();
    expect(page.getByText("Nightly").query()).toBeNull();
  });
});
