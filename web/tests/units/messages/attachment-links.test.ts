import { describe, expect, it, vi } from "vitest";
import { http } from "msw";
import { getStaffAttachmentUrl } from "@/features/messages/api";
import { HOLD_MS, linkCache } from "@/features/messages/attachmentLinks";
import { getStudentAttachmentUrl } from "@/features/messages/studentApi";
import { useAuthStore } from "@/stores/auth";
import { contractJson } from "@tests/support/contractResponse";
import { server } from "@tests/support/server";
import { BASE, uid } from "./support";

const ID = uid(901);
const IN_FIVE = "2026-12-17T13:05:00Z";

describe("the attachment link calls take the variant (DG-234)", () => {
  it("asks the staff link for the preview or the original", async () => {
    useAuthStore.setState({ accessToken: "token" });
    const asked: (string | null)[] = [];
    server.use(
      http.get(`${BASE}/teacher/messages/attachments/:id`, ({ request }) => {
        asked.push(new URL(request.url).searchParams.get("variant"));
        return contractJson("/teacher/messages/attachments/{id}", "get", 200, {
          url: "https://media.r2.cloudflarestorage.com/a",
          expiresAt: IN_FIVE,
        });
      }),
    );
    await getStaffAttachmentUrl(ID, "preview");
    await getStaffAttachmentUrl(ID);
    expect(asked).toEqual(["preview", "original"]);
  });

  it("asks the student link for the preview or the original", async () => {
    useAuthStore.setState({ accessToken: "token" });
    const asked: (string | null)[] = [];
    server.use(
      http.get(`${BASE}/app/messages/attachments/:id`, ({ request }) => {
        asked.push(new URL(request.url).searchParams.get("variant"));
        return contractJson("/app/messages/attachments/{id}", "get", 200, {
          url: "https://media.r2.cloudflarestorage.com/a",
          expiresAt: IN_FIVE,
        });
      }),
    );
    await getStudentAttachmentUrl(ID, "preview");
    await getStudentAttachmentUrl(ID, "original");
    expect(asked).toEqual(["preview", "original"]);
  });
});

describe("the link cache (DG-234)", () => {
  function setup() {
    let clock = Date.parse("2026-12-17T13:00:00Z");
    let n = 0;
    const mint = vi.fn((id: string, variant: string) => {
      n += 1;
      return Promise.resolve({
        url: `https://r2.test/${variant}/${id}/${n}`,
        expiresAt: new Date(clock + 5 * 60 * 1000).toISOString(),
      });
    });
    const cache = linkCache(mint, () => clock);
    return { cache, mint, tick: (ms: number) => (clock += ms) };
  }

  it("keeps a link for four of its five minutes, and shares a call in flight", async () => {
    const { cache, mint, tick } = setup();
    const [a, b] = await Promise.all([
      cache.get(ID, "preview"),
      cache.get(ID, "preview"),
    ]);
    expect(a).toBe(b);
    expect(mint).toHaveBeenCalledTimes(1);
    tick(HOLD_MS - 1000);
    expect(await cache.get(ID, "preview")).toBe(a);
    tick(2000);
    expect(await cache.get(ID, "preview")).not.toBe(a);
    expect(mint).toHaveBeenCalledTimes(2);
  });

  it("keeps the preview and the original apart", async () => {
    const { cache } = setup();
    expect(await cache.get(ID, "preview")).toMatch(/\/preview\//);
    expect(await cache.get(ID, "original")).toMatch(/\/original\//);
  });

  it("renews a link that failed once, however many ask", async () => {
    const { cache, mint } = setup();
    const stale = await cache.get(ID, "original");
    const [a, b] = await Promise.all([
      cache.renew(ID, "original", stale),
      cache.renew(ID, "original", stale),
    ]);
    expect(a).not.toBe(stale);
    expect(b).toBe(a);
    expect(mint).toHaveBeenCalledTimes(2);
    expect(await cache.get(ID, "original")).toBe(a);
  });

  it("forgets a refused call, so the next one asks again", async () => {
    const mint = vi
      .fn()
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce({ url: "https://r2.test/x", expiresAt: IN_FIVE });
    const cache = linkCache(mint, () => Date.parse("2026-12-17T13:00:00Z"));
    await expect(cache.get(ID, "preview")).rejects.toThrow("offline");
    expect(await cache.get(ID, "preview")).toBe("https://r2.test/x");
  });
});
