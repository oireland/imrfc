// Shared by the Team Sheet PDF and image so they look and are named alike.

// Theme tokens from SPEC → Look and feel (light).
export const color = {
  background: "#F5F4F0",
  card: "#FFFFFF",
  text: "#111111",
  muted: "#66645D",
  line: "#EBE9E3",
  gold: "#F2C400",
  navy: "#1F2F55",
};

/** "<title> <date>" made safe for a filename, e.g. "IMRFC-1st-XV-vs-Imperial-2nd-XV-Saturday-12-December". */
export const sheetFilename = (title: string, date: string) =>
  `${title} ${date}`.replace(/[^\w ]+/g, "").trim().replace(/ +/g, "-");
