import { describe, expect, it, vi } from "vitest";
import { shareOrDownload } from "./share-file";

const file = new File(["png"], "team.png", { type: "image/png" });

describe("shareOrDownload", () => {
  it("shares the file when the browser can share files (a phone)", async () => {
    const share = vi.fn(async () => {});
    const download = vi.fn();

    await shareOrDownload(file, "IMRFC 1st XV", { canShare: () => true, share }, download);

    expect(share).toHaveBeenCalledWith({ files: [file], title: "IMRFC 1st XV" });
    expect(download).not.toHaveBeenCalled();
  });

  it("downloads when the browser can't share files", async () => {
    const download = vi.fn();

    await shareOrDownload(file, "t", { canShare: () => false, share: vi.fn() }, download);
    await shareOrDownload(file, "t", {}, download);

    expect(download).toHaveBeenCalledTimes(2);
    expect(download).toHaveBeenCalledWith(file);
  });

  it("ignores the user cancelling the share sheet", async () => {
    const share = vi.fn(async () => {
      throw new DOMException("cancelled", "AbortError");
    });
    const download = vi.fn();

    await expect(shareOrDownload(file, "t", { canShare: () => true, share }, download)).resolves.toBeUndefined();
    expect(download).not.toHaveBeenCalled();
  });

  it("passes on other share failures", async () => {
    const share = vi.fn(async () => {
      throw new DOMException("nope", "NotAllowedError");
    });

    await expect(shareOrDownload(file, "t", { canShare: () => true, share }, vi.fn())).rejects.toThrow("nope");
  });
});
