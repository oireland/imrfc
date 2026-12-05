type ShareNavigator = Partial<Pick<Navigator, "canShare" | "share">>;

/** Opens the share sheet with the file where the browser can share files (phones), else downloads it. */
export async function shareOrDownload(file: File, title: string, nav: ShareNavigator, download: (file: File) => void) {
  if (!nav.canShare?.({ files: [file] }) || !nav.share) return download(file);
  try {
    await nav.share({ files: [file], title });
  } catch (error) {
    // The user closed the share sheet.
    if (error instanceof DOMException && error.name === "AbortError") return;
    throw error;
  }
}
