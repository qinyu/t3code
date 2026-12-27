import { assert, describe, it } from "@effect/vitest";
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
    assert.deepEqual(parsed, {
      httpProxy: "http://127.0.0.1:16780",
      httpsProxy: "http://127.0.0.1:16780",
      exceptions: ["*.local", "169.254/16"],
    });
  });

  it("returns null when system proxies are disabled", () => {
    assert.isNull(
      parseScutilProxy(`
<dictionary> {
  HTTPEnable : 0
  HTTPSEnable : 0
}
`),
    );
  });

  it("preserves explicit proxy env and only fills NODE_USE_ENV_PROXY when unset", () => {
    assert.deepEqual(
      buildProxyEnvPatch({
        hostEnv: { HTTP_PROXY: "http://127.0.0.1:7890" },
        systemProxy: {
          httpProxy: "http://127.0.0.1:16780",
          httpsProxy: "http://127.0.0.1:16780",
          exceptions: [],
        },
      }),
      { NODE_USE_ENV_PROXY: "1" },
    );

    assert.deepEqual(
      buildProxyEnvPatch({
        hostEnv: { HTTP_PROXY: "http://127.0.0.1:7890", NODE_USE_ENV_PROXY: "0" },
        systemProxy: null,
      }),
      {},
    );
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
    assert.equal(patch.HTTP_PROXY, "http://127.0.0.1:16780");
    assert.equal(patch.HTTPS_PROXY, "http://127.0.0.1:16780");
    assert.equal(patch.ALL_PROXY, "http://127.0.0.1:16780");
    assert.equal(patch.NODE_USE_ENV_PROXY, "1");
    assert.include(patch.NO_PROXY, "localhost");
    assert.include(patch.NO_PROXY, "127.0.0.1");
    assert.include(patch.NO_PROXY, "*.corp.example");
  });
});
