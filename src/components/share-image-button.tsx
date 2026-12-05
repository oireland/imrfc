"use client";

import { useState } from "react";
import { Share2 } from "lucide-react";
import { toast } from "sonner";
import { shareOrDownload } from "@/lib/share-file";

function download(file: File) {
  const url = URL.createObjectURL(file);
  const a = Object.assign(document.createElement("a"), { href: url, download: file.name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url));
}

/** The Team Sheet as a picture: straight to the share sheet on a phone, a download elsewhere. */
export function ShareImageButton({ href, title }: { href: string; title: string }) {
  const [busy, setBusy] = useState(false);

  async function share() {
    setBusy(true);
    try {
      const response = await fetch(href);
      if (!response.ok) throw new Error(`${response.status}`);
      const name = /filename="(.+)"/.exec(response.headers.get("content-disposition") ?? "")?.[1] ?? "team-sheet.png";
      await shareOrDownload(new File([await response.blob()], name, { type: "image/png" }), title, navigator, download);
    } catch {
      toast.error("Couldn't make the image. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <button
      type="button"
      onClick={share}
      disabled={busy}
      aria-busy={busy}
      className="flex h-12 items-center justify-center gap-2 rounded-2xl bg-primary text-base font-semibold text-primary-foreground disabled:opacity-60"
    >
      <Share2 className="size-4" aria-hidden="true" />
      Share image
    </button>
  );
}
