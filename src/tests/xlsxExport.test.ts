import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import { createDefaultPointWeights } from "../config/gameConfig";
import { buildXlsxArrayBuffer, colLetter, escapeXml, toExcelDateSerial } from "../export/xlsxExport";
import type { MatchRecord } from "../types/match";
import { TEST_GAME_CONFIG } from "./fixtures/testGameConfig";

const SAMPLE_RECORDS: MatchRecord[] = [
  {
    schemaVersion: "v1",
    matchKey: "2027va_qm1_122",
    scouterName: "Alex & Co <1>",
    matchNumber: 1,
    teamNumber: 122,
    alliance: "R",
    fields: {
      autoClimb: true,
      autoFuelInHub: 2,
      teleopFuelInHub: 4,
      endgameLevel: "Level2",
    },
    notes: 'Fast cycle & "clean" climb <ok>',
    updatedAt: Date.UTC(2026, 2, 15, 14, 30, 0),
  },
  {
    schemaVersion: "v1",
    matchKey: "2027va_qm2_254",
    scouterName: "Sam",
    matchNumber: 2,
    teamNumber: 254,
    alliance: "B",
    fields: {
      autoClimb: false,
      autoFuelInHub: 3,
      teleopFuelInHub: 5,
      endgameLevel: "Level3",
    },
    notes: "High accuracy",
    updatedAt: Date.UTC(2026, 2, 15, 15, 0, 0),
  },
];

const WORKSHEET_ORDER = [
  "dimension",
  "sheetViews",
  "sheetFormatPr",
  "cols",
  "sheetData",
  "autoFilter",
  "mergeCells",
  "conditionalFormatting",
  "pageMargins",
  "drawing",
];

function assertWorksheetElementOrder(xmlText: string) {
  const doc = new DOMParser().parseFromString(xmlText, "application/xml");
  expect(doc.getElementsByTagName("parsererror")).toHaveLength(0);
  const root = doc.documentElement;
  const childTags = Array.from(root.children).map((el) => el.localName);
  let lastOrderIdx = -1;
  for (const tag of childTags) {
    const orderIdx = WORKSHEET_ORDER.indexOf(tag);
    expect(orderIdx).toBeGreaterThanOrEqual(0);
    expect(orderIdx).toBeGreaterThanOrEqual(lastOrderIdx);
    lastOrderIdx = orderIdx;
  }
}

describe("xlsxExport OOXML workbook builder", () => {
  it("generates a valid 3-sheet .xlsx archive with sharedStrings, ECMA-376 element order, formulas, styles, dates, filters, and 2 native charts", async () => {
    const weights = createDefaultPointWeights(TEST_GAME_CONFIG);
    const bytes = await buildXlsxArrayBuffer(SAMPLE_RECORDS, weights, TEST_GAME_CONFIG);
    const zip = await JSZip.loadAsync(bytes);

    // No folder entries in zip archive
    const folderEntries = Object.values(zip.files).filter((f) => f.dir);
    expect(folderEntries).toHaveLength(0);

    expect(zip.file("[Content_Types].xml")).not.toBeNull();
    expect(zip.file("docProps/core.xml")).not.toBeNull();
    expect(zip.file("docProps/app.xml")).not.toBeNull();

    const corePropsXml = await zip.file("docProps/core.xml")!.async("string");
    expect(corePropsXml).toContain("<dc:creator>StratSync</dc:creator>");
    expect(corePropsXml).toContain("<cp:lastModifiedBy>StratSync</cp:lastModifiedBy>");

    const appPropsXml = await zip.file("docProps/app.xml")!.async("string");
    expect(appPropsXml).toContain("<Application>StratSync</Application>");
    expect(zip.file("xl/workbook.xml")).not.toBeNull();
    expect(zip.file("xl/styles.xml")).not.toBeNull();
    expect(zip.file("xl/sharedStrings.xml")).not.toBeNull();
    expect(zip.file("xl/worksheets/sheet1.xml")).not.toBeNull();
    expect(zip.file("xl/worksheets/sheet2.xml")).not.toBeNull();
    expect(zip.file("xl/worksheets/sheet3.xml")).not.toBeNull();
    expect(zip.file("xl/drawings/drawing1.xml")).not.toBeNull();
    expect(zip.file("xl/charts/chart1.xml")).not.toBeNull();
    expect(zip.file("xl/charts/chart2.xml")).not.toBeNull();

    // Every XML / RELS file must parse cleanly with zero parsererror
    const parser = new DOMParser();
    for (const [name, entry] of Object.entries(zip.files)) {
      if (name.endsWith(".xml") || name.endsWith(".rels")) {
        const text = await entry.async("string");
        const doc = parser.parseFromString(text, "application/xml");
        expect(doc.getElementsByTagName("parsererror"), `Invalid XML in ${name}`).toHaveLength(0);
      }
    }

    const contentTypesXml = await zip.file("[Content_Types].xml")!.async("string");
    expect(contentTypesXml).toContain(
      "application/vnd.openxmlformats-officedocument.drawingml.chart+xml",
    );
    expect(contentTypesXml).not.toContain(
      "application/vnd.openxmlformats-officedocument.chart+xml",
    );

    const workbookXml = await zip.file("xl/workbook.xml")!.async("string");
    expect(workbookXml).toContain("<bookViews>");
    expect(workbookXml).toContain('name="Team Summary"');
    expect(workbookXml).toContain('name="Match Data"');
    expect(workbookXml).toContain('name="Point Weights"');
    expect(workbookXml).toContain('fullCalcOnLoad="1"');

    const stylesXml = await zip.file("xl/styles.xml")!.async("string");
    expect(stylesXml).toContain("<cellStyles");
    expect(stylesXml).not.toContain("fills-extra-note");

    const sharedStringsXml = await zip.file("xl/sharedStrings.xml")!.async("string");
    expect(sharedStringsXml).toContain("Alex &amp; Co &lt;1&gt;");
    expect(sharedStringsXml).toContain("Fast cycle &amp; &quot;clean&quot; climb &lt;ok&gt;");

    const summaryXml = await zip.file("xl/worksheets/sheet1.xml")!.async("string");
    assertWorksheetElementOrder(summaryXml);
    expect(summaryXml).toContain('ySplit="7"');
    expect(summaryXml).toContain("<autoFilter");
    expect(summaryXml).toContain("AVERAGEIF(");
    expect(summaryXml).toContain("_xlfn.MAXIFS(");
    expect(summaryXml).toContain("_xlfn.MINIFS(");
    expect(summaryXml).toContain("<conditionalFormatting");
    expect(summaryXml).toContain('<drawing r:id="rId1"/>');

    const matchXml = await zip.file("xl/worksheets/sheet2.xml")!.async("string");
    assertWorksheetElementOrder(matchXml);
    expect(matchXml).toContain('t="s"');
    expect(matchXml).toContain('ySplit="1"');
    expect(matchXml).toContain("<autoFilter");
    expect(matchXml).toContain("'Point Weights'!$E$");
    expect(matchXml).toContain(String(toExcelDateSerial(SAMPLE_RECORDS[0]!.updatedAt)));

    const weightsXml = await zip.file("xl/worksheets/sheet3.xml")!.async("string");
    assertWorksheetElementOrder(weightsXml);

    const chart1Xml = await zip.file("xl/charts/chart1.xml")!.async("string");
    expect(chart1Xml).toContain('<c:grouping val="stacked"/>');
    expect(chart1Xml).toContain('<c:crossBetween val="between"/>');
    expect(chart1Xml).toContain("<c:numCache>");

    const chart2Xml = await zip.file("xl/charts/chart2.xml")!.async("string");
    expect(chart2Xml).toContain('<c:grouping val="clustered"/>');
    expect(chart2Xml).toContain('<c:crossBetween val="between"/>');
  });

  it("handles empty records cleanly and exposes accurate Excel helpers", async () => {
    expect(colLetter(0)).toBe("A");
    expect(colLetter(25)).toBe("Z");
    expect(colLetter(26)).toBe("AA");
    expect(escapeXml("A&B<C>\x00")).toBe("A&amp;B&lt;C&gt;");

    const weights = createDefaultPointWeights(TEST_GAME_CONFIG);
    const bytes = await buildXlsxArrayBuffer([], weights, TEST_GAME_CONFIG);
    const zip = await JSZip.loadAsync(bytes);
    expect(zip.file("xl/worksheets/sheet1.xml")).not.toBeNull();
    expect(zip.file("xl/charts/chart1.xml")).toBeNull();
  });
});
