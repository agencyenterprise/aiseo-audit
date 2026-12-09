import type { LookupAddress, LookupAllOptions } from "node:dns";
import { Response } from "undici";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { handleAuditUrl } from "../../src/mcp/tools.js";
import { analyzeUrl } from "../../src/modules/analyzer/service.js";
import { httpGet, httpProbe } from "../../src/utils/http.js";
import {
  lookupPublicAddresses,
  PublicDestinationError,
} from "../../src/utils/public-http.js";
import { makeConfig } from "../helpers/config.js";

const lookup = vi.hoisted(() =>
  vi.fn<
    (
      hostname: string,
      options: LookupAllOptions,
      callback: (
        err: NodeJS.ErrnoException | null,
        addresses: LookupAddress[],
      ) => void,
    ) => void
  >(),
);

const fetch = vi.hoisted(() => vi.fn<typeof import("undici").fetch>());

vi.mock("node:dns", async (importOriginal) => ({
  ...(await importOriginal<typeof import("node:dns")>()),
  lookup,
}));

vi.mock("undici", async (importOriginal) => ({
  ...(await importOriginal<typeof import("undici")>()),
  fetch,
}));

const publicPage = "https://example.com/start";
const publicRequest = {
  url: publicPage,
  publicOnly: true,
  timeout: 1000,
  userAgent: "test-agent",
};

describe("public HTTP destinations", () => {
  const unguardedFetch = vi.fn<typeof globalThis.fetch>();

  beforeEach(() => {
    fetch.mockRejectedValue(new Error("Unexpected request"));
    unguardedFetch.mockRejectedValue(new Error("Unexpected unguarded request"));
    vi.stubGlobal("fetch", unguardedFetch);
  });

  afterEach(() => {
    fetch.mockReset();
    unguardedFetch.mockReset();
    vi.unstubAllGlobals();
  });

  it.each([
    "ftp://example.com/page",
    "http://127.0.0.1/",
    "https://169.254.1.1/",
    "https://[::1]/",
    "https://[::ffff:127.0.0.1]/",
    "https://[fc00::1]/",
    "https://[3fff::1]/",
  ])("blocks a disallowed URL before fetching it (%s)", async (url) => {
    await expect(httpGet({ ...publicRequest, url })).rejects.toMatchObject({
      code: "BLOCKED_DESTINATION",
    });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("follows a public redirect through the original guarded dispatcher", async () => {
    const finalUrl = "https://example.com/guide";
    const redirectResponse = redirectTo("/guide");
    const cancelRedirect = vi.spyOn(redirectResponse.body!, "cancel");
    fetch
      .mockResolvedValueOnce(redirectResponse)
      .mockResolvedValueOnce(responseAt(finalUrl, "page"));

    await expect(httpGet(publicRequest)).resolves.toMatchObject({
      finalUrl,
      data: "page",
    });
    expect(fetch.mock.calls.map(([url]) => String(url))).toEqual([
      publicPage,
      finalUrl,
    ]);
    const originalRequest = fetch.mock.calls[0][1];
    const redirectedRequest = fetch.mock.calls[1][1];
    expect(originalRequest).toMatchObject({
      redirect: "manual",
      dispatcher: expect.anything(),
    });
    expect(redirectedRequest?.redirect).toBe("manual");
    expect(redirectedRequest?.dispatcher).toBe(originalRequest?.dispatcher);
    expect(cancelRedirect).toHaveBeenCalledOnce();
  });

  it("blocks a probe redirect before sending the redirected request", async () => {
    fetch.mockResolvedValueOnce(redirectTo("http://127.0.0.1/"));

    await expect(httpProbe(publicRequest)).rejects.toMatchObject({
      code: "BLOCKED_DESTINATION",
    });
    expect(fetch).toHaveBeenCalledOnce();
    expect(fetch.mock.calls[0][1]?.headers).toMatchObject({
      Range: "bytes=0-511",
    });
  });

  it("guards each secondary request in an MCP audit", async () => {
    fetch.mockResolvedValueOnce(responseAt(publicPage, "<html></html>"));
    fetch.mockImplementation(async () => redirectTo("http://127.0.0.1/"));

    const result = await handleAuditUrl(
      { url: publicPage },
      { analyzeUrl, loadConfig: async () => makeConfig() },
    );

    expect(result.isError).toBeUndefined();
    expect(fetch.mock.calls.map(([url]) => String(url))).toEqual([
      publicPage,
      "https://example.com/robots.txt",
      "https://example.com/llms.txt",
      "https://example.com/llms-full.txt",
    ]);
    const content = result.content[0] as { type: "text"; text: string };
    expect(JSON.parse(content.text)).toMatchObject({
      warnings: expect.arrayContaining([
        "robots.txt could not be evaluated. Crawler access is unknown.",
      ]),
    });
  });
});

describe("public DNS lookup", () => {
  afterEach(() => lookup.mockReset());

  it("rejects the entire result when any address is non-public", () => {
    lookup.mockImplementationOnce((_hostname, _options, done) =>
      done(null, [
        { address: "8.8.8.8", family: 4 },
        { address: "fd00::1", family: 6 },
      ]),
    );
    const callback = vi.fn();

    lookupPublicAddresses("example.com", { all: true }, callback);

    expect(callback).toHaveBeenCalledOnce();
    expect(callback.mock.calls[0][0]).toBeInstanceOf(PublicDestinationError);
  });

  it("hands the exact checked addresses to the connector from one lookup", () => {
    const addresses = [
      { address: "8.8.8.8", family: 4 },
      { address: "2606:4700:4700::1111", family: 6 },
    ];
    lookup.mockImplementationOnce((_hostname, _options, done) =>
      done(null, addresses),
    );
    const callback = vi.fn();

    lookupPublicAddresses("example.com", { all: true }, callback);

    expect(lookup).toHaveBeenCalledExactlyOnceWith(
      "example.com",
      { all: true },
      expect.any(Function),
    );
    expect(callback.mock.calls[0][0]).toBeNull();
    expect(callback.mock.calls[0][1]).toBe(addresses);
  });

  it("returns a checked address and family for a single-address lookup", () => {
    lookup.mockImplementationOnce((_hostname, _options, done) =>
      done(null, [{ address: "8.8.8.8", family: 4 }]),
    );
    const callback = vi.fn();

    lookupPublicAddresses("example.com", {}, callback);

    expect(callback).toHaveBeenCalledExactlyOnceWith(null, "8.8.8.8", 4);
  });
});

function redirectTo(location: string): Response {
  return new Response("Redirecting", { status: 302, headers: { location } });
}

function responseAt(url: string, body: string): Response {
  const response = new Response(body);
  Object.defineProperty(response, "url", { value: url });
  return response;
}
