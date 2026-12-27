import { describe, expect, it } from "vitest";
import { buildProxyEnvPatch, parseScutilProxy } from "./systemProxyEnv.ts";

describe("systemProxyEnv", () => {
  it("parses enabled macOS scutil proxy output and exceptions", () => {
    const parsed = parseScutilProxy(`
<dictionary> {
  ExceptionsList : <array> {
    0 : *.local
    1 : 169.254/16
  }
  HTTPEnable : 1
  HTTPPort : 16780
  HTTPProxy : 127.0.0.1
  HTTPSEnable : 1
  HTTPSPort : 16780
  HTTPSProxy : 127.0.0.1
}
`);
    expect(parsed).toEqual({
      httpProxy: "http://127.0.0.1:16780",
      httpsProxy: "http://127.0.0.1:16780",
      exceptions: ["*.local", "169.254/16"],
    });
  });

  it("returns null when system proxies are disabled", () => {
    expect(
      parseScutilProxy(`
<dictionary> {
  HTTPEnable : 0
  HTTPSEnable : 0
}
`),
    ).toBeNull();
  });

  it("preserves explicit proxy env and only fills NODE_USE_ENV_PROXY when unset", () => {
    expect(
      buildProxyEnvPatch({
        hostEnv: { HTTP_PROXY: "http://127.0.0.1:7890" },
        systemProxy: {
          httpProxy: "http://127.0.0.1:16780",
          httpsProxy: "http://127.0.0.1:16780",
          exceptions: [],
        },
      }),
    ).toEqual({ NODE_USE_ENV_PROXY: "1" });

    expect(
      buildProxyEnvPatch({
        hostEnv: { HTTP_PROXY: "http://127.0.0.1:7890", NODE_USE_ENV_PROXY: "0" },
        systemProxy: null,
      }),
    ).toEqual({});
  });

  it("builds full proxy env patch from system proxy config", () => {
    const patch = buildProxyEnvPatch({
      hostEnv: {},
      systemProxy: {
        httpProxy: "http://127.0.0.1:16780",
        httpsProxy: "http://127.0.0.1:16780",
        exceptions: ["*.corp.example"],
      },
    });
    expect(patch.HTTP_PROXY).toBe("http://127.0.0.1:16780");
    expect(patch.HTTPS_PROXY).toBe("http://127.0.0.1:16780");
    expect(patch.ALL_PROXY).toBe("http://127.0.0.1:16780");
    expect(patch.NODE_USE_ENV_PROXY).toBe("1");
    expect(patch.NO_PROXY).toContain("localhost");
    expect(patch.NO_PROXY).toContain("127.0.0.1");
    expect(patch.NO_PROXY).toContain("*.corp.example");
  });
});
