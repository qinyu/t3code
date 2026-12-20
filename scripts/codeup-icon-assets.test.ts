import { describe, expect, it } from "vite-plus/test";

import { BRAND_ASSET_PATHS } from "./lib/brand-assets.ts";
import {
  resolveDesktopBuildIconAssets,
  resolveDesktopWebAssetBrand,
} from "./build-desktop-artifact.ts";

const codeupTag = "v0.1.18-nightly.20261220.6504-codeup";

describe("Codeup desktop icons", () => {
  it("uses the Nightly base with a Codeup badge when the fork tag is set", () => {
    expect(resolveDesktopBuildIconAssets("0.1.18", codeupTag)).toEqual({
      macIconPng: BRAND_ASSET_PATHS.codeupMacIconPng,
      linuxIconPng: BRAND_ASSET_PATHS.codeupLinuxIconPng,
      windowsIconIco: BRAND_ASSET_PATHS.codeupWindowsIconIco,
    });
    expect(resolveDesktopWebAssetBrand("0.1.18", codeupTag)).toBe("codeup");
  });

  it("keeps official Nightly and stable icon selection", () => {
    expect(resolveDesktopBuildIconAssets("0.1.18-nightly.20261220.6504", "")).toEqual({
      macIconPng: BRAND_ASSET_PATHS.nightlyMacIconPng,
      linuxIconPng: BRAND_ASSET_PATHS.nightlyLinuxIconPng,
      windowsIconIco: BRAND_ASSET_PATHS.nightlyWindowsIconIco,
    });
    expect(resolveDesktopWebAssetBrand("0.1.18-nightly.20261220.6504", "")).toBe("nightly");
    expect(resolveDesktopBuildIconAssets("0.1.18", "")).toEqual({
      macIconPng: BRAND_ASSET_PATHS.productionMacIconPng,
      linuxIconPng: BRAND_ASSET_PATHS.productionLinuxIconPng,
      windowsIconIco: BRAND_ASSET_PATHS.productionWindowsIconIco,
    });
    expect(resolveDesktopWebAssetBrand("0.1.18", "")).toBe("production");
  });
});
