import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";
import type { SheetLayout } from "@/features/selection/client";
import { color, sheetFilename } from "./team-sheet-style";

const file = (p: string) => readFile(path.join(process.cwd(), p));
const [serif, sans, sansBold, crest] = await Promise.all([
  file("src/assets/fonts/instrument-serif-latin-400-normal.woff"),
  file("src/assets/fonts/inter-tight-latin-400-normal.woff"),
  file("src/assets/fonts/inter-tight-latin-600-normal.woff"),
  file("docs/brand/crest.png"),
]);
const crestSrc = `data:image/png;base64,${crest.toString("base64")}`;

// The PDF's styles (team-sheet-pdf.tsx) at 2.5×, flexbox only (Satori).
const label = { fontSize: 17, letterSpacing: 2, textTransform: "uppercase", color: color.muted } as const;

/** The Team Sheet as the PDF draws it, for sharing as a picture. */
function TeamSheetImage({ sheet }: { sheet: SheetLayout }) {
  return (
    <div style={{ display: "flex", width: "100%", padding: 50, fontFamily: "Inter Tight", fontSize: 25, color: color.text, backgroundColor: color.background }}>
      <div style={{ display: "flex", flexDirection: "column", width: "100%", backgroundColor: color.card, borderRadius: 40, padding: 55 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
          <div style={{ display: "flex", flexDirection: "column", flex: 1, paddingRight: 40 }}>
            <div style={{ fontFamily: "Instrument Serif", fontSize: 60, lineHeight: 1.1 }}>{sheet.title}</div>
            <div style={{ marginTop: 5, color: color.muted }}>{sheet.date}</div>
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element -- Satori draws plain img */}
          <img src={crestSrc} width={95} height={95} alt="" style={{ borderRadius: 48, border: `1px solid ${color.line}` }} />
        </div>
        {sheet.details.length > 0 && (
          <div style={{ display: "flex", flexWrap: "wrap", marginTop: 30, borderRadius: 25, backgroundColor: color.background, padding: "15px 30px" }}>
            {sheet.details.map((d) => (
              <div key={d.label} style={{ display: "flex", flexDirection: "column", marginRight: 60, padding: "3px 0" }}>
                <div style={label}>{d.label}</div>
                <div style={{ fontWeight: 600, marginTop: 3 }}>{d.value}</div>
              </div>
            ))}
          </div>
        )}
        {sheet.sections.map((section) => (
          <div key={section.title} style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ ...label, display: "flex", marginTop: 30, paddingBottom: 10, borderBottom: `2px solid ${color.text}` }}>
              <div style={{ width: 80 }}>No.</div>
              <div style={{ flex: 1 }}>{section.title}</div>
              <div style={{ width: 200 }}>Role</div>
            </div>
            {section.rows.map((r) => (
              <div key={r.shirt} style={{ display: "flex", alignItems: "center", padding: "6px 0", borderBottom: `1px solid ${color.line}` }}>
                <div style={{ display: "flex", width: 80 }}>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "center", width: 40, height: 40, borderRadius: 20, backgroundColor: color.background, fontSize: 20, fontWeight: 600 }}>
                    {r.shirt}
                  </div>
                </div>
                {/* Flex-start puts the caps level with the top of the name: superscript, which Satori lacks. */}
                <div style={{ display: "flex", alignItems: "flex-start", flex: 1 }}>
                  <div>{r.name}</div>
                  {r.caps && <div style={{ fontSize: 15, marginLeft: 5, color: color.muted }}>{r.caps}</div>}
                </div>
                <div style={{ display: "flex", width: 200 }}>
                  {r.roles && (
                    <div style={{ backgroundColor: color.gold, borderRadius: 15, padding: "3px 15px", fontSize: 20, fontWeight: 600 }}>{r.roles}</div>
                  )}
                </div>
              </div>
            ))}
          </div>
        ))}
        <div style={{ marginTop: 25, fontSize: 19, lineHeight: 1.4, color: color.muted }}>{sheet.legend}</div>
      </div>
    </div>
  );
}

/** A team sheet as a downloadable PNG response, named like the PDF. */
export function imageResponse(layout: SheetLayout, date: string): Response {
  return new ImageResponse(<TeamSheetImage sheet={layout} />, {
    width: 1080,
    // Undefined lets Satori size the height to the sheet, however many rows it has.
    height: undefined,
    fonts: [
      { name: "Instrument Serif", data: serif, weight: 400, style: "normal" },
      { name: "Inter Tight", data: sans, weight: 400, style: "normal" },
      { name: "Inter Tight", data: sansBold, weight: 600, style: "normal" },
    ],
    headers: { "Content-Disposition": `attachment; filename="${sheetFilename(layout.title, date)}.png"`, "Cache-Control": "private, no-store" },
  });
}
