import JSZip from "jszip";
import { computeMatchScore, computeTeamStats, getFieldPoints } from "../analytics/teamStats";
import { GAME_CONFIG } from "../config/gameConfig";
import { getSchemaDisplayName } from "../config/schemaRegistry";
import { sanitizeWireText } from "../protocol/qrWire";
import { sortMasterRecords } from "../state/masterStore";
import type { GameConfig, GameFieldConfig, MatchRecord, PointWeights } from "../types/match";
import { buildTimestampSlug } from "./csvExport";

/** Strip XML-invalid control characters and escape reserved XML entities. */
export function escapeXml(raw: unknown): string {
  const str = String(raw ?? "").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, "");
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/** Escape formula element text (<f>...</f>) like native Excel: escape &, <, > while keeping quotes literal. */
function escapeXmlFormula(raw: string): string {
  return raw
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

/** Convert a 0-based column index to an Excel column letter (0 -> A, 25 -> Z, 26 -> AA). */
export function colLetter(index: number): string {
  let n = index;
  let result = "";
  while (n >= 0) {
    result = String.fromCharCode((n % 26) + 65) + result;
    n = Math.floor(n / 26) - 1;
  }
  return result;
}

/** Convert a JS epoch ms timestamp into an Excel 1900-based serial date number. */
export function toExcelDateSerial(timestampMs: number): number {
  return timestampMs / 86400000 + 25569;
}

class SharedStringsTable {
  private readonly indexByValue = new Map<string, number>();
  private readonly values: string[] = [];
  private totalCount = 0;

  add(raw: string): number {
    this.totalCount++;
    const existing = this.indexByValue.get(raw);
    if (existing !== undefined) return existing;
    const idx = this.values.length;
    this.values.push(raw);
    this.indexByValue.set(raw, idx);
    return idx;
  }

  toXml(): string {
    const items = this.values
      .map((v) => `<si><t xml:space="preserve">${escapeXml(v)}</t></si>`)
      .join("");
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="${this.totalCount}" uniqueCount="${this.values.length}">${items}</sst>`;
  }
}

// Style indices in xl/styles.xml
const STYLE = {
  DEFAULT: 0,
  TITLE_BANNER: 1,
  SUBTITLE_BANNER: 2,
  HEADER_NAVY: 3,
  KPI_LABEL: 4,
  KPI_VALUE: 5,
  ROW_WHITE: 6,
  ROW_ZEBRA: 7,
  ROW_WHITE_BOLD: 8,
  ROW_ZEBRA_BOLD: 9,
  ROW_WHITE_DEC1: 10,
  ROW_ZEBRA_DEC1: 11,
  ROW_WHITE_PCT: 12,
  ROW_ZEBRA_PCT: 13,
  ROW_WHITE_DATE: 14,
  ROW_ZEBRA_DATE: 15,
  RED_PILL: 16,
  BLUE_PILL: 17,
  WEIGHT_INPUT: 18,
  ROW_WHITE_DEC1_BOLD: 19,
  ROW_ZEBRA_DEC1_BOLD: 20,
  HEADER_SLATE: 21,
  PHASE_AUTO_HEADER: 22,
  PHASE_TELEOP_HEADER: 23,
  PHASE_ENDGAME_HEADER: 24,
  KPI_VALUE_INT: 25,
} as const;

const PAGE_MARGINS_XML = `<pageMargins left="0.7" right="0.7" top="0.75" bottom="0.75" header="0.3" footer="0.3"/>`;

function sharedStrCell(
  ref: string,
  style: number,
  value: string,
  sst: SharedStringsTable,
): string {
  const idx = sst.add(value);
  return `<c r="${ref}" t="s" s="${style}"><v>${idx}</v></c>`;
}

function emptyStyledCell(ref: string, style: number): string {
  return `<c r="${ref}" s="${style}"/>`;
}

function numCell(ref: string, style: number, value: number): string {
  const safeVal = Number.isFinite(value) ? value : 0;
  return `<c r="${ref}" s="${style}"><v>${safeVal}</v></c>`;
}

function formulaNumCell(ref: string, style: number, formula: string, cachedValue: number): string {
  const safeVal = Number.isFinite(cachedValue) ? cachedValue : 0;
  return `<c r="${ref}" s="${style}"><f>${escapeXmlFormula(formula)}</f><v>${safeVal}</v></c>`;
}

function buildStylesXml(): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <numFmts count="3">
    <numFmt numFmtId="164" formatCode="yyyy-mm-dd hh:mm"/>
    <numFmt numFmtId="165" formatCode="0.0"/>
    <numFmt numFmtId="166" formatCode="0.0%"/>
  </numFmts>
  <fonts count="10">
    <font><sz val="10"/><color rgb="FF1E293B"/><name val="Calibri"/></font>
    <font><b/><sz val="14"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
    <font><sz val="10"/><color rgb="FFCBD5E1"/><name val="Calibri"/></font>
    <font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
    <font><b/><sz val="9"/><color rgb="FF475569"/><name val="Calibri"/></font>
    <font><b/><sz val="14"/><color rgb="FF0F172A"/><name val="Calibri"/></font>
    <font><b/><sz val="10"/><color rgb="FF0F172A"/><name val="Calibri"/></font>
    <font><b/><sz val="10"/><color rgb="FF991B1B"/><name val="Calibri"/></font>
    <font><b/><sz val="10"/><color rgb="FF1E40AF"/><name val="Calibri"/></font>
    <font><b/><sz val="10"/><color rgb="FF78350F"/><name val="Calibri"/></font>
  </fonts>
  <fills count="12">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF1E293B"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF334155"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF1F5F9"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFFFFFFF"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFF8FAFC"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFFEE2E2"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFDBEAFE"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFFEF9C3"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF0284C7"/><bgColor indexed="64"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFD97706"/><bgColor indexed="64"/></patternFill></fill>
  </fills>
  <borders count="4">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border>
      <left style="thin"><color rgb="FFE2E8F0"/></left>
      <right style="thin"><color rgb="FFE2E8F0"/></right>
      <top style="thin"><color rgb="FFE2E8F0"/></top>
      <bottom style="thin"><color rgb="FFE2E8F0"/></bottom>
      <diagonal/>
    </border>
    <border>
      <left style="thin"><color rgb="FF94A3B8"/></left>
      <right style="thin"><color rgb="FF94A3B8"/></right>
      <top style="thin"><color rgb="FF94A3B8"/></top>
      <bottom style="medium"><color rgb="FF0F172A"/></bottom>
      <diagonal/>
    </border>
    <border>
      <left style="thin"><color rgb="FFD97706"/></left>
      <right style="thin"><color rgb="FFD97706"/></right>
      <top style="thin"><color rgb="FFD97706"/></top>
      <bottom style="thin"><color rgb="FFD97706"/></bottom>
      <diagonal/>
    </border>
  </borders>
  <cellStyleXfs count="1">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>
  </cellStyleXfs>
  <cellXfs count="26">
    <!-- 0: DEFAULT -->
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <!-- 1: TITLE_BANNER -->
    <xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center"/></xf>
    <!-- 2: SUBTITLE_BANNER -->
    <xf numFmtId="0" fontId="2" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center"/></xf>
    <!-- 3: HEADER_NAVY -->
    <xf numFmtId="0" fontId="3" fillId="2" borderId="2" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <!-- 4: KPI_LABEL -->
    <xf numFmtId="0" fontId="4" fillId="4" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <!-- 5: KPI_VALUE -->
    <xf numFmtId="165" fontId="5" fillId="4" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <!-- 6: ROW_WHITE -->
    <xf numFmtId="0" fontId="0" fillId="5" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>
    <!-- 7: ROW_ZEBRA -->
    <xf numFmtId="0" fontId="0" fillId="6" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>
    <!-- 8: ROW_WHITE_BOLD -->
    <xf numFmtId="0" fontId="6" fillId="5" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <!-- 9: ROW_ZEBRA_BOLD -->
    <xf numFmtId="0" fontId="6" fillId="6" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <!-- 10: ROW_WHITE_DEC1 -->
    <xf numFmtId="165" fontId="0" fillId="5" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <!-- 11: ROW_ZEBRA_DEC1 -->
    <xf numFmtId="165" fontId="0" fillId="6" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <!-- 12: ROW_WHITE_PCT -->
    <xf numFmtId="166" fontId="0" fillId="5" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <!-- 13: ROW_ZEBRA_PCT -->
    <xf numFmtId="166" fontId="0" fillId="6" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <!-- 14: ROW_WHITE_DATE -->
    <xf numFmtId="164" fontId="0" fillId="5" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <!-- 15: ROW_ZEBRA_DATE -->
    <xf numFmtId="164" fontId="0" fillId="6" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <!-- 16: RED_PILL -->
    <xf numFmtId="0" fontId="7" fillId="7" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <!-- 17: BLUE_PILL -->
    <xf numFmtId="0" fontId="8" fillId="8" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
    <!-- 18: WEIGHT_INPUT -->
    <xf numFmtId="165" fontId="9" fillId="9" borderId="3" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <!-- 19: ROW_WHITE_DEC1_BOLD -->
    <xf numFmtId="165" fontId="6" fillId="5" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <!-- 20: ROW_ZEBRA_DEC1_BOLD -->
    <xf numFmtId="165" fontId="6" fillId="6" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="center"/></xf>
    <!-- 21: HEADER_SLATE -->
    <xf numFmtId="0" fontId="3" fillId="3" borderId="2" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <!-- 22: PHASE_AUTO_HEADER -->
    <xf numFmtId="0" fontId="3" fillId="10" borderId="2" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <!-- 23: PHASE_TELEOP_HEADER -->
    <xf numFmtId="0" fontId="3" fillId="11" borderId="2" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <!-- 24: PHASE_ENDGAME_HEADER -->
    <xf numFmtId="0" fontId="3" fillId="3" borderId="2" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
    <!-- 25: KPI_VALUE_INT -->
    <xf numFmtId="0" fontId="5" fillId="4" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf>
  </cellXfs>
  <cellStyles count="1">
    <cellStyle name="Normal" xfId="0" builtinId="0"/>
  </cellStyles>
  <dxfs count="0"/>
  <tableStyles count="0" defaultTableStyle="TableStyleMedium9" defaultPivotStyle="PivotStyleLight16"/>
</styleSheet>`;
}

interface WeightCellMap {
  numericRefs: Record<string, string>;
  optionRefs: Record<string, Record<string, string>>;
  sheetXml: string;
}

function buildPointWeightsSheet(
  config: GameConfig,
  weights: PointWeights,
  sst: SharedStringsTable,
): WeightCellMap {
  const numericRefs: Record<string, string> = {};
  const optionRefs: Record<string, Record<string, string>> = {};

  const rowsXml: string[] = [];

  // Banner rows 1-2
  rowsXml.push(
    `<row r="1" ht="28" customHeight="1">${sharedStrCell("A1", STYLE.TITLE_BANNER, `${getSchemaDisplayName(config)} — Live Point Weights`, sst)}${emptyStyledCell("B1", STYLE.TITLE_BANNER)}${emptyStyledCell("C1", STYLE.TITLE_BANNER)}${emptyStyledCell("D1", STYLE.TITLE_BANNER)}${emptyStyledCell("E1", STYLE.TITLE_BANNER)}</row>`,
  );
  rowsXml.push(
    `<row r="2" ht="20" customHeight="1">${sharedStrCell("A2", STYLE.SUBTITLE_BANNER, "Edit yellow cells to recalculate Match Data & Team Summary automatically.", sst)}${emptyStyledCell("B2", STYLE.SUBTITLE_BANNER)}${emptyStyledCell("C2", STYLE.SUBTITLE_BANNER)}${emptyStyledCell("D2", STYLE.SUBTITLE_BANNER)}${emptyStyledCell("E2", STYLE.SUBTITLE_BANNER)}</row>`,
  );

  // Header row 4
  rowsXml.push(
    `<row r="4" ht="26" customHeight="1">${sharedStrCell("A4", STYLE.HEADER_NAVY, "Field Key", sst)}${sharedStrCell("B4", STYLE.HEADER_NAVY, "Phase", sst)}${sharedStrCell("C4", STYLE.HEADER_NAVY, "Metric / Option", sst)}${sharedStrCell("D4", STYLE.HEADER_NAVY, "Input Type", sst)}${sharedStrCell("E4", STYLE.HEADER_NAVY, "Points", sst)}</row>`,
  );

  let rowNum = 5;
  for (const field of config.fields) {
    if (field.type === "select") {
      const weightObj =
        typeof weights[field.id] === "object" && weights[field.id] !== null
          ? (weights[field.id] as Record<string, number>)
          : {};
      const optMap: Record<string, string> = {};
      for (const opt of field.options ?? []) {
        const pt = weightObj[opt] ?? field.optionPoints?.[opt] ?? 0;
        const style = rowNum % 2 === 1 ? STYLE.ROW_WHITE : STYLE.ROW_ZEBRA;
        optMap[opt] = `'Point Weights'!$E$${rowNum}`;
        rowsXml.push(
          `<row r="${rowNum}" ht="22" customHeight="1">${sharedStrCell(`A${rowNum}`, style, `${field.id}:${opt}`, sst)}${sharedStrCell(`B${rowNum}`, style, field.phase.toUpperCase(), sst)}${sharedStrCell(`C${rowNum}`, style, `${field.label} (${opt})`, sst)}${sharedStrCell(`D${rowNum}`, style, "Option Match", sst)}${numCell(`E${rowNum}`, STYLE.WEIGHT_INPUT, pt)}</row>`,
        );
        rowNum++;
      }
      optionRefs[field.id] = optMap;
    } else {
      const pt =
        typeof weights[field.id] === "number"
          ? (weights[field.id] as number)
          : field.type === "counter"
            ? (field.pointsPerUnit ?? 0)
            : (field.pointsWhenTrue ?? 0);
      const style = rowNum % 2 === 1 ? STYLE.ROW_WHITE : STYLE.ROW_ZEBRA;
      numericRefs[field.id] = `'Point Weights'!$E$${rowNum}`;
      rowsXml.push(
        `<row r="${rowNum}" ht="22" customHeight="1">${sharedStrCell(`A${rowNum}`, style, field.id, sst)}${sharedStrCell(`B${rowNum}`, style, field.phase.toUpperCase(), sst)}${sharedStrCell(`C${rowNum}`, style, field.label, sst)}${sharedStrCell(`D${rowNum}`, style, field.type === "counter" ? "Pts / Unit" : "Pts if Yes (1)", sst)}${numCell(`E${rowNum}`, STYLE.WEIGHT_INPUT, pt)}</row>`,
      );
      rowNum++;
    }
  }

  const lastRow = Math.max(4, rowNum - 1);
  const sheetXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <dimension ref="A1:E${lastRow}"/>
  <sheetViews>
    <sheetView workbookViewId="0">
      <pane ySplit="4" topLeftCell="A5" activePane="bottomLeft" state="frozen"/>
      <selection pane="bottomLeft" activeCell="A5" sqref="A5"/>
    </sheetView>
  </sheetViews>
  <sheetFormatPr defaultRowHeight="20"/>
  <cols>
    <col min="1" max="1" width="24" customWidth="1"/>
    <col min="2" max="2" width="14" customWidth="1"/>
    <col min="3" max="3" width="32" customWidth="1"/>
    <col min="4" max="4" width="18" customWidth="1"/>
    <col min="5" max="5" width="14" customWidth="1"/>
  </cols>
  <sheetData>${rowsXml.join("")}</sheetData>
  <autoFilter ref="A4:E${lastRow}"/>
  <mergeCells count="2">
    <mergeCell ref="A1:E1"/>
    <mergeCell ref="A2:E2"/>
  </mergeCells>
  ${PAGE_MARGINS_XML}
</worksheet>`;

  return { numericRefs, optionRefs, sheetXml };
}

function buildSelectFormula(cellRef: string, options: readonly string[], optRefs: Record<string, string>): string {
  if (options.length === 0) return "0";
  let expr = "0";
  for (let i = options.length - 1; i >= 0; i--) {
    const opt = options[i]!;
    const ref = optRefs[opt] ?? "0";
    expr = `IF(${cellRef}="${opt.replace(/"/g, '""')}",${ref},${expr})`;
  }
  return expr;
}

function buildPhaseFormula(
  phase: "auto" | "teleop" | "endgame",
  rowNum: number,
  fields: readonly GameFieldConfig[],
  fieldColById: Record<string, string>,
  weightMap: WeightCellMap,
): string {
  const terms: string[] = [];
  for (const field of fields) {
    if (field.phase !== phase) continue;
    const col = fieldColById[field.id];
    if (!col) continue;
    const cellRef = `${col}${rowNum}`;
    if (field.type === "select") {
      const optRefs = weightMap.optionRefs[field.id] ?? {};
      terms.push(buildSelectFormula(cellRef, field.options ?? [], optRefs));
    } else {
      const wRef = weightMap.numericRefs[field.id] ?? "0";
      terms.push(`(${cellRef}*${wRef})`);
    }
  }
  return terms.length > 0 ? terms.join("+") : "0";
}

interface MatchSheetInfo {
  sheetXml: string;
  lastRow: number;
  fieldColById: Record<string, string>;
  autoCol: string;
  teleopCol: string;
  endgameCol: string;
  totalCol: string;
}

function buildMatchDataSheet(
  records: MatchRecord[],
  config: GameConfig,
  weights: PointWeights,
  weightMap: WeightCellMap,
  sst: SharedStringsTable,
): MatchSheetInfo {
  const sorted = sortMasterRecords(records);

  const headers: { label: string; style: number; width: number }[] = [
    { label: "Match #", style: STYLE.HEADER_NAVY, width: 10 },
    { label: "Team #", style: STYLE.HEADER_NAVY, width: 11 },
    { label: "Alliance", style: STYLE.HEADER_NAVY, width: 11 },
    { label: "Scouter", style: STYLE.HEADER_NAVY, width: 15 },
  ];

  const fieldColById: Record<string, string> = {};
  config.fields.forEach((field, idx) => {
    const colIdx = 4 + idx;
    fieldColById[field.id] = colLetter(colIdx);
    const headerText = `${field.phase.toUpperCase()} - ${field.label}`;
    const style =
      field.phase === "auto"
        ? STYLE.PHASE_AUTO_HEADER
        : field.phase === "teleop"
          ? STYLE.PHASE_TELEOP_HEADER
          : STYLE.PHASE_ENDGAME_HEADER;
    headers.push({
      label: headerText,
      style,
      width: Math.max(14, Math.min(26, headerText.length + 4)),
    });
  });

  const scoreBaseIdx = 4 + config.fields.length;
  const autoCol = colLetter(scoreBaseIdx);
  const teleopCol = colLetter(scoreBaseIdx + 1);
  const endgameCol = colLetter(scoreBaseIdx + 2);
  const totalCol = colLetter(scoreBaseIdx + 3);

  headers.push(
    { label: "Auto Pts", style: STYLE.PHASE_AUTO_HEADER, width: 12 },
    { label: "Teleop Pts", style: STYLE.PHASE_TELEOP_HEADER, width: 12 },
    { label: "Endgame Pts", style: STYLE.PHASE_ENDGAME_HEADER, width: 13 },
    { label: "Total Pts", style: STYLE.HEADER_NAVY, width: 12 },
    { label: "Notes", style: STYLE.HEADER_SLATE, width: 32 },
    { label: "Match Key", style: STYLE.HEADER_SLATE, width: 20 },
    { label: "Recorded At", style: STYLE.HEADER_SLATE, width: 19 },
  );

  const rowsXml: string[] = [];
  const headerCells = headers
    .map((h, idx) => sharedStrCell(`${colLetter(idx)}1`, h.style, h.label, sst))
    .join("");
  rowsXml.push(`<row r="1" ht="28" customHeight="1">${headerCells}</row>`);

  sorted.forEach((rec, rIdx) => {
    const rowNum = rIdx + 2;
    const isEven = rIdx % 2 === 0;
    const rowStyle = isEven ? STYLE.ROW_WHITE : STYLE.ROW_ZEBRA;
    const boldStyle = isEven ? STYLE.ROW_WHITE_BOLD : STYLE.ROW_ZEBRA_BOLD;
    const decStyle = isEven ? STYLE.ROW_WHITE_DEC1 : STYLE.ROW_ZEBRA_DEC1;
    const decBoldStyle = isEven ? STYLE.ROW_WHITE_DEC1_BOLD : STYLE.ROW_ZEBRA_DEC1_BOLD;
    const dateStyle = isEven ? STYLE.ROW_WHITE_DATE : STYLE.ROW_ZEBRA_DATE;
    const allianceStyle = rec.alliance === "R" ? STYLE.RED_PILL : STYLE.BLUE_PILL;

    const cells: string[] = [
      numCell(`A${rowNum}`, boldStyle, rec.matchNumber),
      numCell(`B${rowNum}`, boldStyle, rec.teamNumber),
      sharedStrCell(`C${rowNum}`, allianceStyle, rec.alliance === "R" ? "Red" : "Blue", sst),
      sharedStrCell(`D${rowNum}`, rowStyle, sanitizeWireText(rec.scouterName), sst),
    ];

    config.fields.forEach((field, fIdx) => {
      const ref = `${colLetter(4 + fIdx)}${rowNum}`;
      const raw = rec.fields[field.id] ?? field.defaultValue;
      if (field.type === "boolean") {
        cells.push(numCell(ref, rowStyle, raw ? 1 : 0));
      } else if (field.type === "counter") {
        const num = typeof raw === "number" ? raw : Number(raw) || 0;
        cells.push(numCell(ref, rowStyle, num));
      } else {
        cells.push(sharedStrCell(ref, rowStyle, String(raw), sst));
      }
    });

    const cachedScore = computeMatchScore(rec, weights, config);
    const autoFormula = buildPhaseFormula("auto", rowNum, config.fields, fieldColById, weightMap);
    const teleopFormula = buildPhaseFormula("teleop", rowNum, config.fields, fieldColById, weightMap);
    const endgameFormula = buildPhaseFormula("endgame", rowNum, config.fields, fieldColById, weightMap);
    const totalFormula = `SUM(${autoCol}${rowNum}:${endgameCol}${rowNum})`;

    cells.push(
      formulaNumCell(`${autoCol}${rowNum}`, decStyle, autoFormula, cachedScore.auto),
      formulaNumCell(`${teleopCol}${rowNum}`, decStyle, teleopFormula, cachedScore.teleop),
      formulaNumCell(`${endgameCol}${rowNum}`, decStyle, endgameFormula, cachedScore.endgame),
      formulaNumCell(`${totalCol}${rowNum}`, decBoldStyle, totalFormula, cachedScore.total),
      sharedStrCell(`${colLetter(scoreBaseIdx + 4)}${rowNum}`, rowStyle, sanitizeWireText(rec.notes), sst),
      sharedStrCell(`${colLetter(scoreBaseIdx + 5)}${rowNum}`, rowStyle, rec.matchKey, sst),
      numCell(`${colLetter(scoreBaseIdx + 6)}${rowNum}`, dateStyle, toExcelDateSerial(rec.updatedAt)),
    );

    rowsXml.push(`<row r="${rowNum}" ht="22" customHeight="1">${cells.join("")}</row>`);
  });

  const lastCol = colLetter(headers.length - 1);
  const lastRow = Math.max(1, sorted.length + 1);
  const colsXml = headers
    .map((h, i) => `<col min="${i + 1}" max="${i + 1}" width="${h.width}" customWidth="1"/>`)
    .join("");

  const cfXml =
    sorted.length > 0
      ? `<conditionalFormatting sqref="${totalCol}2:${totalCol}${lastRow}">
    <cfRule type="colorScale" priority="1">
      <colorScale>
        <cfvo type="min"/>
        <cfvo type="percentile" val="50"/>
        <cfvo type="max"/>
        <color rgb="FFFECACA"/>
        <color rgb="FFFEF08A"/>
        <color rgb="FFBBF7D0"/>
      </colorScale>
    </cfRule>
  </conditionalFormatting>`
      : "";

  const sheetXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <dimension ref="A1:${lastCol}${lastRow}"/>
  <sheetViews>
    <sheetView workbookViewId="0">
      <pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>
      <selection pane="bottomLeft" activeCell="A2" sqref="A2"/>
    </sheetView>
  </sheetViews>
  <sheetFormatPr defaultRowHeight="20"/>
  <cols>${colsXml}</cols>
  <sheetData>${rowsXml.join("")}</sheetData>
  <autoFilter ref="A1:${lastCol}${lastRow}"/>
  ${cfXml}
  ${PAGE_MARGINS_XML}
</worksheet>`;

  return {
    sheetXml,
    lastRow,
    fieldColById,
    autoCol,
    teleopCol,
    endgameCol,
    totalCol,
  };
}

function colorScaleBlock(sqref: string, priority: number): string {
  return `<conditionalFormatting sqref="${sqref}">
    <cfRule type="colorScale" priority="${priority}">
      <colorScale>
        <cfvo type="min"/>
        <cfvo type="percentile" val="50"/>
        <cfvo type="max"/>
        <color rgb="FFFECACA"/>
        <color rgb="FFFEF08A"/>
        <color rgb="FFBBF7D0"/>
      </colorScale>
    </cfRule>
  </conditionalFormatting>`;
}

function buildTeamSummarySheet(
  records: MatchRecord[],
  config: GameConfig,
  weights: PointWeights,
  matchInfo: MatchSheetInfo,
  sst: SharedStringsTable,
): { sheetXml: string; chartStartRow: number; chartTeamsCount: number; summaries: ReturnType<typeof computeTeamStats> } {
  const summaries = computeTeamStats(records, weights, config);
  const matchLastRow = Math.max(2, matchInfo.lastRow);

  const headers: { label: string; style: number; width: number }[] = [
    { label: "Rank", style: STYLE.HEADER_NAVY, width: 11 },
    { label: "Team #", style: STYLE.HEADER_NAVY, width: 13 },
    { label: "Matches", style: STYLE.HEADER_NAVY, width: 13 },
    { label: "Avg Total", style: STYLE.HEADER_NAVY, width: 14 },
    { label: "Max Total", style: STYLE.HEADER_NAVY, width: 14 },
    { label: "Min Total", style: STYLE.HEADER_NAVY, width: 14 },
    { label: "Avg Auto", style: STYLE.PHASE_AUTO_HEADER, width: 15 },
    { label: "Avg Teleop", style: STYLE.PHASE_TELEOP_HEADER, width: 16 },
    { label: "Avg Endgame", style: STYLE.PHASE_ENDGAME_HEADER, width: 17 },
  ];

  for (const field of config.fields) {
    const suffix = field.type === "boolean" ? "%" : field.type === "counter" ? "Avg" : "Top";
    const label = `${field.phase.toUpperCase()} ${field.label} (${suffix})`;
    headers.push({
      label,
      style: STYLE.HEADER_SLATE,
      width: Math.max(15, Math.min(26, label.length + 3)),
    });
  }

  const totalCols = headers.length;
  const lastCol = colLetter(totalCols - 1);

  const rowsXml: string[] = [];

  // Banner rows 1-2
  const bannerPad = (startColIdx: number, row: number, style: number) =>
    Array.from({ length: totalCols - startColIdx }, (_, k) =>
      emptyStyledCell(`${colLetter(startColIdx + k)}${row}`, style),
    ).join("");

  rowsXml.push(
    `<row r="1" ht="30" customHeight="1">${sharedStrCell("A1", STYLE.TITLE_BANNER, `${getSchemaDisplayName(config)} — Team Performance Dashboard`, sst)}${bannerPad(1, 1, STYLE.TITLE_BANNER)}</row>`,
  );
  rowsXml.push(
    `<row r="2" ht="20" customHeight="1">${sharedStrCell("A2", STYLE.SUBTITLE_BANNER, `Event: ${config.defaultEventCode} · Generated ${new Date().toISOString().slice(0, 16).replace("T", " ")} UTC`, sst)}${bannerPad(1, 2, STYLE.SUBTITLE_BANNER)}</row>`,
  );

  // KPI strip rows 4-5
  const teamStartRow = 8;
  const teamEndRow = Math.max(teamStartRow, teamStartRow + summaries.length - 1);
  const topTeamAvg = summaries[0]?.avgTotal ?? 0;
  const maxSingleMatch =
    records.length > 0
      ? Math.max(...records.map((r) => computeMatchScore(r, weights, config).total))
      : 0;

  rowsXml.push(
    `<row r="4" ht="18" customHeight="1">${sharedStrCell("A4", STYLE.KPI_LABEL, "Teams Scouted", sst)}${emptyStyledCell("B4", STYLE.KPI_LABEL)}${sharedStrCell("C4", STYLE.KPI_LABEL, "Matches Logged", sst)}${emptyStyledCell("D4", STYLE.KPI_LABEL)}${sharedStrCell("E4", STYLE.KPI_LABEL, "Top Team Avg", sst)}${emptyStyledCell("F4", STYLE.KPI_LABEL)}${sharedStrCell("G4", STYLE.KPI_LABEL, "High Match Score", sst)}${emptyStyledCell("H4", STYLE.KPI_LABEL)}</row>`,
  );

  const kpiTeamsFormula = summaries.length > 0 ? `COUNTA(B${teamStartRow}:B${teamEndRow})` : "0";
  const kpiMatchesFormula =
    records.length > 0 ? `COUNTA('Match Data'!B2:B${matchLastRow})` : "0";
  const kpiTopFormula = summaries.length > 0 ? `MAX(D${teamStartRow}:D${teamEndRow})` : "0";
  const kpiHighFormula =
    records.length > 0 ? `MAX('Match Data'!${matchInfo.totalCol}2:${matchInfo.totalCol}${matchLastRow})` : "0";

  rowsXml.push(
    `<row r="5" ht="26" customHeight="1">${formulaNumCell("A5", STYLE.KPI_VALUE_INT, kpiTeamsFormula, summaries.length)}${emptyStyledCell("B5", STYLE.KPI_VALUE_INT)}${formulaNumCell("C5", STYLE.KPI_VALUE_INT, kpiMatchesFormula, records.length)}${emptyStyledCell("D5", STYLE.KPI_VALUE_INT)}${formulaNumCell("E5", STYLE.KPI_VALUE, kpiTopFormula, topTeamAvg)}${emptyStyledCell("F5", STYLE.KPI_VALUE)}${formulaNumCell("G5", STYLE.KPI_VALUE, kpiHighFormula, maxSingleMatch)}${emptyStyledCell("H5", STYLE.KPI_VALUE)}</row>`,
  );

  // Header row 7
  const headerCells = headers
    .map((h, idx) => sharedStrCell(`${colLetter(idx)}7`, h.style, h.label, sst))
    .join("");
  rowsXml.push(`<row r="7" ht="28" customHeight="1">${headerCells}</row>`);

  const teamRange = `'Match Data'!$B$2:$B$${matchLastRow}`;
  const totalRange = `'Match Data'!$${matchInfo.totalCol}$2:$${matchInfo.totalCol}$${matchLastRow}`;
  const autoRange = `'Match Data'!$${matchInfo.autoCol}$2:$${matchInfo.autoCol}$${matchLastRow}`;
  const teleopRange = `'Match Data'!$${matchInfo.teleopCol}$2:$${matchInfo.teleopCol}$${matchLastRow}`;
  const endgameRange = `'Match Data'!$${matchInfo.endgameCol}$2:$${matchInfo.endgameCol}$${matchLastRow}`;

  summaries.forEach((team, idx) => {
    const rowNum = teamStartRow + idx;
    const isEven = idx % 2 === 0;
    const boldStyle = isEven ? STYLE.ROW_WHITE_BOLD : STYLE.ROW_ZEBRA_BOLD;
    const decStyle = isEven ? STYLE.ROW_WHITE_DEC1 : STYLE.ROW_ZEBRA_DEC1;
    const decBoldStyle = isEven ? STYLE.ROW_WHITE_DEC1_BOLD : STYLE.ROW_ZEBRA_DEC1_BOLD;
    const pctStyle = isEven ? STYLE.ROW_WHITE_PCT : STYLE.ROW_ZEBRA_PCT;
    const textStyle = isEven ? STYLE.ROW_WHITE : STYLE.ROW_ZEBRA;

    const cells: string[] = [
      numCell(`A${rowNum}`, boldStyle, idx + 1),
      numCell(`B${rowNum}`, boldStyle, team.teamNumber),
      formulaNumCell(`C${rowNum}`, boldStyle, `COUNTIF(${teamRange},B${rowNum})`, team.matchesPlayed),
      formulaNumCell(
        `D${rowNum}`,
        decBoldStyle,
        `AVERAGEIF(${teamRange},B${rowNum},${totalRange})`,
        team.avgTotal,
      ),
      formulaNumCell(
        `E${rowNum}`,
        decStyle,
        `_xlfn.MAXIFS(${totalRange},${teamRange},B${rowNum})`,
        team.maxTotal,
      ),
      formulaNumCell(
        `F${rowNum}`,
        decStyle,
        `_xlfn.MINIFS(${totalRange},${teamRange},B${rowNum})`,
        team.minTotal,
      ),
      formulaNumCell(
        `G${rowNum}`,
        decStyle,
        `AVERAGEIF(${teamRange},B${rowNum},${autoRange})`,
        team.avgAuto,
      ),
      formulaNumCell(
        `H${rowNum}`,
        decStyle,
        `AVERAGEIF(${teamRange},B${rowNum},${teleopRange})`,
        team.avgTeleop,
      ),
      formulaNumCell(
        `I${rowNum}`,
        decStyle,
        `AVERAGEIF(${teamRange},B${rowNum},${endgameRange})`,
        team.avgEndgame,
      ),
    ];

    config.fields.forEach((field, fIdx) => {
      const ref = `${colLetter(9 + fIdx)}${rowNum}`;
      const matchCol = matchInfo.fieldColById[field.id];
      const stat = team.fieldStats[field.id];
      if (!stat || !matchCol) {
        cells.push(sharedStrCell(ref, textStyle, "—", sst));
        return;
      }
      const fieldRange = `'Match Data'!$${matchCol}$2:$${matchCol}$${matchLastRow}`;
      if (stat.type === "counter") {
        cells.push(
          formulaNumCell(
            ref,
            decStyle,
            `AVERAGEIF(${teamRange},B${rowNum},${fieldRange})`,
            stat.avg,
          ),
        );
      } else if (stat.type === "boolean") {
        cells.push(
          formulaNumCell(
            ref,
            pctStyle,
            `AVERAGEIF(${teamRange},B${rowNum},${fieldRange})`,
            stat.trueCount / team.matchesPlayed,
          ),
        );
      } else {
        cells.push(sharedStrCell(ref, textStyle, stat.topOption, sst));
      }
    });

    rowsXml.push(`<row r="${rowNum}" ht="22" customHeight="1">${cells.join("")}</row>`);
  });

  const lastTableRow = summaries.length > 0 ? teamEndRow : 7;
  const colsXml = headers
    .map((h, i) => `<col min="${i + 1}" max="${i + 1}" width="${h.width}" customWidth="1"/>`)
    .join("");

  const cfXml =
    summaries.length > 0
      ? [
          colorScaleBlock(`D8:D${lastTableRow}`, 1),
          colorScaleBlock(`G8:G${lastTableRow}`, 2),
          colorScaleBlock(`H8:H${lastTableRow}`, 3),
          colorScaleBlock(`I8:I${lastTableRow}`, 4),
        ].join("")
      : "";

  const drawingXmlRef = summaries.length > 0 ? `<drawing r:id="rId1"/>` : "";

  const sheetXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <dimension ref="A1:${lastCol}${lastTableRow}"/>
  <sheetViews>
    <sheetView tabSelected="1" workbookViewId="0">
      <pane ySplit="7" topLeftCell="A8" activePane="bottomLeft" state="frozen"/>
      <selection pane="bottomLeft" activeCell="A8" sqref="A8"/>
    </sheetView>
  </sheetViews>
  <sheetFormatPr defaultRowHeight="20"/>
  <cols>${colsXml}</cols>
  <sheetData>${rowsXml.join("")}</sheetData>
  <autoFilter ref="A7:${lastCol}${lastTableRow}"/>
  <mergeCells count="10">
    <mergeCell ref="A1:${lastCol}1"/>
    <mergeCell ref="A2:${lastCol}2"/>
    <mergeCell ref="A4:B4"/><mergeCell ref="A5:B5"/>
    <mergeCell ref="C4:D4"/><mergeCell ref="C5:D5"/>
    <mergeCell ref="E4:F4"/><mergeCell ref="E5:F5"/>
    <mergeCell ref="G4:H4"/><mergeCell ref="G5:H5"/>
  </mergeCells>
  ${cfXml}
  ${PAGE_MARGINS_XML}
  ${drawingXmlRef}
</worksheet>`;

  const chartStartRow = lastTableRow + 2;
  const chartTeamsCount = Math.min(15, summaries.length);
  return { sheetXml, chartStartRow, chartTeamsCount, summaries };
}

function buildChartCaches(
  teams: ReturnType<typeof computeTeamStats>,
  valueGetter: (t: ReturnType<typeof computeTeamStats>[number]) => number,
): { catPoints: string; valPoints: string } {
  const catPoints = teams
    .map((t, i) => `<c:pt idx="${i}"><c:v>${t.teamNumber}</c:v></c:pt>`)
    .join("");
  const valPoints = teams
    .map((t, i) => `<c:pt idx="${i}"><c:v>${valueGetter(t)}</c:v></c:pt>`)
    .join("");
  return { catPoints, valPoints };
}

function buildStackedPhaseChartXml(
  teams: ReturnType<typeof computeTeamStats>,
): string {
  const count = teams.length;
  const endRow = 7 + count;
  const catRef = `'Team Summary'!$B$8:$B$${endRow}`;

  const seriesDefs = [
    { idx: 0, titleCell: "'Team Summary'!$G$7", title: "Avg Auto", col: "G", color: "0EA5E9", val: (t: typeof teams[number]) => t.avgAuto },
    { idx: 1, titleCell: "'Team Summary'!$H$7", title: "Avg Teleop", col: "H", color: "F59E0B", val: (t: typeof teams[number]) => t.avgTeleop },
    { idx: 2, titleCell: "'Team Summary'!$I$7", title: "Avg Endgame", col: "I", color: "8B5CF6", val: (t: typeof teams[number]) => t.avgEndgame },
  ];

  const seriesXml = seriesDefs
    .map((s) => {
      const { catPoints, valPoints } = buildChartCaches(teams, s.val);
      return `<c:ser>
        <c:idx val="${s.idx}"/>
        <c:order val="${s.idx}"/>
        <c:tx>
          <c:strRef>
            <c:f>${escapeXmlFormula(s.titleCell)}</c:f>
            <c:strCache><c:ptCount val="1"/><c:pt idx="0"><c:v>${escapeXml(s.title)}</c:v></c:pt></c:strCache>
          </c:strRef>
        </c:tx>
        <c:spPr><a:solidFill><a:srgbClr val="${s.color}"/></a:solidFill></c:spPr>
        <c:invertIfNegative val="0"/>
        <c:cat>
          <c:numRef>
            <c:f>${escapeXmlFormula(catRef)}</c:f>
            <c:numCache><c:formatCode>0</c:formatCode><c:ptCount val="${count}"/>${catPoints}</c:numCache>
          </c:numRef>
        </c:cat>
        <c:val>
          <c:numRef>
            <c:f>${escapeXmlFormula(`'Team Summary'!$${s.col}$8:$${s.col}$${endRow}`)}</c:f>
            <c:numCache><c:formatCode>0.0</c:formatCode><c:ptCount val="${count}"/>${valPoints}</c:numCache>
          </c:numRef>
        </c:val>
      </c:ser>`;
    })
    .join("");

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <c:roundedCorners val="0"/>
  <c:chart>
    <c:title>
      <c:tx><c:rich><a:bodyPr/><a:lstStyle/><a:p><a:r><a:rPr lang="en-US" sz="1200" b="1"/><a:t>Avg Score Breakdown by Team (Top ${count})</a:t></a:r></a:p></c:rich></c:tx>
      <c:overlay val="0"/>
    </c:title>
    <c:autoTitleDeleted val="0"/>
    <c:plotArea>
      <c:layout/>
      <c:barChart>
        <c:barDir val="bar"/>
        <c:grouping val="stacked"/>
        <c:varyColors val="0"/>
        ${seriesXml}
        <c:gapWidth val="150"/>
        <c:overlap val="100"/>
        <c:axId val="1001"/>
        <c:axId val="1002"/>
      </c:barChart>
      <c:catAx>
        <c:axId val="1001"/>
        <c:scaling><c:orientation val="maxMin"/></c:scaling>
        <c:delete val="0"/>
        <c:axPos val="l"/>
        <c:majorTickMark val="none"/>
        <c:minorTickMark val="none"/>
        <c:tickLblPos val="nextTo"/>
        <c:crossAx val="1002"/>
        <c:crosses val="autoZero"/>
        <c:auto val="1"/>
        <c:lblAlgn val="ctr"/>
        <c:lblOffset val="100"/>
      </c:catAx>
      <c:valAx>
        <c:axId val="1002"/>
        <c:scaling><c:orientation val="minMax"/></c:scaling>
        <c:delete val="0"/>
        <c:axPos val="b"/>
        <c:majorGridlines/>
        <c:numFmt formatCode="0.0" sourceLinked="0"/>
        <c:majorTickMark val="none"/>
        <c:minorTickMark val="none"/>
        <c:tickLblPos val="nextTo"/>
        <c:crossAx val="1001"/>
        <c:crosses val="autoZero"/>
        <c:crossBetween val="between"/>
      </c:valAx>
    </c:plotArea>
    <c:legend><c:legendPos val="b"/><c:overlay val="0"/></c:legend>
    <c:plotVisOnly val="1"/>
    <c:dispBlanksAs val="gap"/>
  </c:chart>
</c:chartSpace>`;
}

function buildClusteredTotalChartXml(
  teams: ReturnType<typeof computeTeamStats>,
): string {
  const count = teams.length;
  const endRow = 7 + count;
  const catRef = `'Team Summary'!$B$8:$B$${endRow}`;

  const seriesDefs = [
    { idx: 0, titleCell: "'Team Summary'!$D$7", title: "Avg Total", col: "D", color: "1E3A8A", val: (t: typeof teams[number]) => t.avgTotal },
    { idx: 1, titleCell: "'Team Summary'!$E$7", title: "Max Total", col: "E", color: "10B981", val: (t: typeof teams[number]) => t.maxTotal },
  ];

  const seriesXml = seriesDefs
    .map((s) => {
      const { catPoints, valPoints } = buildChartCaches(teams, s.val);
      return `<c:ser>
        <c:idx val="${s.idx}"/>
        <c:order val="${s.idx}"/>
        <c:tx>
          <c:strRef>
            <c:f>${escapeXmlFormula(s.titleCell)}</c:f>
            <c:strCache><c:ptCount val="1"/><c:pt idx="0"><c:v>${escapeXml(s.title)}</c:v></c:pt></c:strCache>
          </c:strRef>
        </c:tx>
        <c:spPr><a:solidFill><a:srgbClr val="${s.color}"/></a:solidFill></c:spPr>
        <c:invertIfNegative val="0"/>
        <c:cat>
          <c:numRef>
            <c:f>${escapeXmlFormula(catRef)}</c:f>
            <c:numCache><c:formatCode>0</c:formatCode><c:ptCount val="${count}"/>${catPoints}</c:numCache>
          </c:numRef>
        </c:cat>
        <c:val>
          <c:numRef>
            <c:f>${escapeXmlFormula(`'Team Summary'!$${s.col}$8:$${s.col}$${endRow}`)}</c:f>
            <c:numCache><c:formatCode>0.0</c:formatCode><c:ptCount val="${count}"/>${valPoints}</c:numCache>
          </c:numRef>
        </c:val>
      </c:ser>`;
    })
    .join("");

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<c:chartSpace xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <c:roundedCorners val="0"/>
  <c:chart>
    <c:title>
      <c:tx><c:rich><a:bodyPr/><a:lstStyle/><a:p><a:r><a:rPr lang="en-US" sz="1200" b="1"/><a:t>Avg vs Max Match Score (Top ${count})</a:t></a:r></a:p></c:rich></c:tx>
      <c:overlay val="0"/>
    </c:title>
    <c:autoTitleDeleted val="0"/>
    <c:plotArea>
      <c:layout/>
      <c:barChart>
        <c:barDir val="col"/>
        <c:grouping val="clustered"/>
        <c:varyColors val="0"/>
        ${seriesXml}
        <c:gapWidth val="150"/>
        <c:axId val="2001"/>
        <c:axId val="2002"/>
      </c:barChart>
      <c:catAx>
        <c:axId val="2001"/>
        <c:scaling><c:orientation val="minMax"/></c:scaling>
        <c:delete val="0"/>
        <c:axPos val="b"/>
        <c:majorTickMark val="none"/>
        <c:minorTickMark val="none"/>
        <c:tickLblPos val="nextTo"/>
        <c:crossAx val="2002"/>
        <c:crosses val="autoZero"/>
        <c:auto val="1"/>
        <c:lblAlgn val="ctr"/>
        <c:lblOffset val="100"/>
      </c:catAx>
      <c:valAx>
        <c:axId val="2002"/>
        <c:scaling><c:orientation val="minMax"/></c:scaling>
        <c:delete val="0"/>
        <c:axPos val="l"/>
        <c:majorGridlines/>
        <c:numFmt formatCode="0.0" sourceLinked="0"/>
        <c:majorTickMark val="none"/>
        <c:minorTickMark val="none"/>
        <c:tickLblPos val="nextTo"/>
        <c:crossAx val="2001"/>
        <c:crosses val="autoZero"/>
        <c:crossBetween val="between"/>
      </c:valAx>
    </c:plotArea>
    <c:legend><c:legendPos val="b"/><c:overlay val="0"/></c:legend>
    <c:plotVisOnly val="1"/>
    <c:dispBlanksAs val="gap"/>
  </c:chart>
</c:chartSpace>`;
}

function buildDrawingXml(startRow: number): string {
  const endRow = startRow + 18;
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <xdr:twoCellAnchor>
    <xdr:from><xdr:col>0</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${startRow}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from>
    <xdr:to><xdr:col>5</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${endRow}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:to>
    <xdr:graphicFrame macro="">
      <xdr:nvGraphicFramePr>
        <xdr:cNvPr id="2" name="Chart 1"/>
        <xdr:cNvGraphicFramePr/>
      </xdr:nvGraphicFramePr>
      <xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm>
      <a:graphic>
        <a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart">
          <c:chart xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" r:id="rId1"/>
        </a:graphicData>
      </a:graphic>
    </xdr:graphicFrame>
    <xdr:clientData/>
  </xdr:twoCellAnchor>
  <xdr:twoCellAnchor>
    <xdr:from><xdr:col>6</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${startRow}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from>
    <xdr:to><xdr:col>11</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${endRow}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:to>
    <xdr:graphicFrame macro="">
      <xdr:nvGraphicFramePr>
        <xdr:cNvPr id="3" name="Chart 2"/>
        <xdr:cNvGraphicFramePr/>
      </xdr:nvGraphicFramePr>
      <xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm>
      <a:graphic>
        <a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart">
          <c:chart xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" r:id="rId2"/>
        </a:graphicData>
      </a:graphic>
    </xdr:graphicFrame>
    <xdr:clientData/>
  </xdr:twoCellAnchor>
</xdr:wsDr>`;
}

function buildCorePropsXml(schemaName: string, nowIso: string): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:dcmitype="http://purl.org/dc/dcmitype/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
  <dc:title>${escapeXml(`${schemaName} Scouting Export`)}</dc:title>
  <dc:creator>FRC Offline Scouting PWA</dc:creator>
  <cp:lastModifiedBy>FRC Offline Scouting PWA</cp:lastModifiedBy>
  <dcterms:created xsi:type="dcterms:W3CDTF">${nowIso}</dcterms:created>
  <dcterms:modified xsi:type="dcterms:W3CDTF">${nowIso}</dcterms:modified>
</cp:coreProperties>`;
}

function buildAppPropsXml(): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes">
  <Application>FRC Offline Scouting PWA</Application>
  <DocSecurity>0</DocSecurity>
  <ScaleCrop>false</ScaleCrop>
  <HeadingPairs>
    <vt:vector size="2" baseType="variant">
      <vt:variant><vt:lpstr>Worksheets</vt:lpstr></vt:variant>
      <vt:variant><vt:i4>3</vt:i4></vt:variant>
    </vt:vector>
  </HeadingPairs>
  <TitlesOfParts>
    <vt:vector size="3" baseType="lpstr">
      <vt:lpstr>Team Summary</vt:lpstr>
      <vt:lpstr>Match Data</vt:lpstr>
      <vt:lpstr>Point Weights</vt:lpstr>
    </vt:vector>
  </TitlesOfParts>
  <LinksUpToDate>false</LinksUpToDate>
  <SharedDoc>false</SharedDoc>
  <HyperlinksChanged>false</HyperlinksChanged>
  <AppVersion>16.0300</AppVersion>
</Properties>`;
}

export async function buildXlsxZip(
  records: MatchRecord[],
  weights: PointWeights,
  config: GameConfig = GAME_CONFIG,
): Promise<JSZip> {
  const zip = new JSZip();
  const addFile = (path: string, content: string) =>
    zip.file(path, content, { createFolders: false });

  const sst = new SharedStringsTable();
  const weightMap = buildPointWeightsSheet(config, weights, sst);
  const matchInfo = buildMatchDataSheet(records, config, weights, weightMap, sst);
  const summaryInfo = buildTeamSummarySheet(records, config, weights, matchInfo, sst);
  const hasCharts = summaryInfo.chartTeamsCount > 0;
  const nowIso = new Date().toISOString().replace(/\.\d{3}Z$/, "Z");

  const chartOverrides = hasCharts
    ? `<Override PartName="/xl/drawings/drawing1.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>
  <Override PartName="/xl/charts/chart1.xml" ContentType="application/vnd.openxmlformats-officedocument.drawingml.chart+xml"/>
  <Override PartName="/xl/charts/chart2.xml" ContentType="application/vnd.openxmlformats-officedocument.drawingml.chart+xml"/>`
    : "";

  addFile(
    "[Content_Types].xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
  <Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/worksheets/sheet3.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>
  <Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>
  ${chartOverrides}
</Types>`,
  );

  addFile(
    "_rels/.rels",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>
  <Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/>
</Relationships>`,
  );

  addFile("docProps/core.xml", buildCorePropsXml(getSchemaDisplayName(config), nowIso));
  addFile("docProps/app.xml", buildAppPropsXml());

  addFile(
    "xl/workbook.xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <fileVersion appName="xl" lastEdited="7" lowestEdited="7" rupBuild="24720"/>
  <workbookPr defaultThemeVersion="166925"/>
  <bookViews>
    <workbookView xWindow="0" yWindow="0" windowWidth="28800" windowHeight="17520"/>
  </bookViews>
  <sheets>
    <sheet name="Team Summary" sheetId="1" r:id="rId1"/>
    <sheet name="Match Data" sheetId="2" r:id="rId2"/>
    <sheet name="Point Weights" sheetId="3" r:id="rId3"/>
  </sheets>
  <calcPr calcId="191029" fullCalcOnLoad="1"/>
</workbook>`,
  );

  addFile(
    "xl/_rels/workbook.xml.rels",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/>
  <Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet3.xml"/>
  <Relationship Id="rId4" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
  <Relationship Id="rId5" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/sharedStrings" Target="sharedStrings.xml"/>
</Relationships>`,
  );

  addFile("xl/styles.xml", buildStylesXml());
  addFile("xl/sharedStrings.xml", sst.toXml());
  addFile("xl/worksheets/sheet1.xml", summaryInfo.sheetXml);
  addFile("xl/worksheets/sheet2.xml", matchInfo.sheetXml);
  addFile("xl/worksheets/sheet3.xml", weightMap.sheetXml);

  if (hasCharts) {
    const chartTeams = summaryInfo.summaries.slice(0, summaryInfo.chartTeamsCount);
    addFile(
      "xl/worksheets/_rels/sheet1.xml.rels",
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing" Target="../drawings/drawing1.xml"/>
</Relationships>`,
    );
    addFile("xl/drawings/drawing1.xml", buildDrawingXml(summaryInfo.chartStartRow));
    addFile(
      "xl/drawings/_rels/drawing1.xml.rels",
      `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/chart" Target="../charts/chart1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/chart" Target="../charts/chart2.xml"/>
</Relationships>`,
    );
    addFile("xl/charts/chart1.xml", buildStackedPhaseChartXml(chartTeams));
    addFile("xl/charts/chart2.xml", buildClusteredTotalChartXml(chartTeams));
  }

  void getFieldPoints;

  return zip;
}

export async function buildXlsxArrayBuffer(
  records: MatchRecord[],
  weights: PointWeights,
  config: GameConfig = GAME_CONFIG,
): Promise<Uint8Array> {
  const zip = await buildXlsxZip(records, weights, config);
  return zip.generateAsync({ type: "uint8array", compression: "DEFLATE" });
}

export async function buildXlsxBlob(
  records: MatchRecord[],
  weights: PointWeights,
  config: GameConfig = GAME_CONFIG,
): Promise<Blob> {
  const zip = await buildXlsxZip(records, weights, config);
  return zip.generateAsync({
    type: "blob",
    mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    compression: "DEFLATE",
  });
}

export async function downloadXlsxFile(
  records: MatchRecord[],
  weights: PointWeights,
  config: GameConfig = GAME_CONFIG,
  eventLabel = config.defaultEventCode,
): Promise<void> {
  const blob = await buildXlsxBlob(records, weights, config);
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `frc_scouting_${eventLabel}_${buildTimestampSlug()}.xlsx`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
