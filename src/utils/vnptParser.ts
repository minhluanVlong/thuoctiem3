import * as XLSX from 'xlsx';
import type {
  DrugColumn,
  LedgerPatientRow,
  MissingPatientRow,
  OrderBookDrugItem,
  OrderBookPatient,
  ParsedClinicalData,
  ZoneId,
  ZoneLedger,
} from '../types/clinical';

export function normalizeText(str: string): string {
  return str
    .normalize('NFC')
    .replace(/\u00A0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeNameKey(name: string): string {
  return normalizeText(name).toLowerCase();
}

function isLikelyDateOrTimeFormat(fmt: string): { isDate: boolean; isTime: boolean } {
  const lower = fmt.toLowerCase();
  const isDate =
    (lower.includes('d') && lower.includes('m')) ||
    (lower.includes('m') && lower.includes('y')) ||
    (lower.includes('d') && lower.includes('y'));
  const isTime = lower.includes('h') && (lower.includes('m') || lower.includes('s'));
  return { isDate, isTime };
}

function cellToString(cell: XLSX.CellObject | undefined): string {
  if (!cell) return '';
  if (cell.t === 'n' && typeof cell.v === 'number') {
    if (cell.z) {
      const { isDate, isTime } = isLikelyDateOrTimeFormat(String(cell.z));
      if (isDate || isTime) {
        const parsed = XLSX.SSF.parse_date_code(cell.v);
        if (parsed) {
          const hasTime = (parsed.H || 0) > 0 || (parsed.M || 0) > 0 || isTime;
          const timePart = hasTime
            ? `${String(parsed.H || 0).padStart(2, '0')}:${String(parsed.M || 0).padStart(2, '0')}`
            : '';
          // Pure time serial (no date or Excel epoch 1899-12-30)
          if (!isDate || parsed.y < 1900) {
            if (timePart) return timePart;
          } else if (parsed.y && parsed.m && parsed.d) {
            const dd = String(parsed.d).padStart(2, '0');
            const mm = String(parsed.m).padStart(2, '0');
            return timePart ? `${dd}/${mm}/${parsed.y} ${timePart}` : `${dd}/${mm}/${parsed.y}`;
          }
        }
      }
    }
    if (cell.w !== undefined && cell.w !== '') {
      return normalizeText(String(cell.w));
    }
    return String(cell.v);
  }
  if (cell.t === 'd' && cell.v instanceof Date) {
    const dd = String(cell.v.getDate()).padStart(2, '0');
    const mm = String(cell.v.getMonth() + 1).padStart(2, '0');
    const yyyy = cell.v.getFullYear();
    const hh = cell.v.getHours();
    const min = cell.v.getMinutes();
    if (hh > 0 || min > 0) {
      return `${dd}/${mm}/${yyyy} ${String(hh).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
    }
    return `${dd}/${mm}/${yyyy}`;
  }
  if (cell.w !== undefined && cell.w !== '') {
    return String(cell.w).normalize('NFC').replace(/\u00A0/g, ' ').trim();
  }
  if (cell.v !== undefined && cell.v !== null) {
    return String(cell.v).normalize('NFC').replace(/\u00A0/g, ' ').trim();
  }
  return '';
}

function sheetToExpandedGrid(sheet: XLSX.WorkSheet): string[][] {
  const ref = sheet['!ref'];
  if (!ref) return [];
  const range = XLSX.utils.decode_range(ref);
  const rowsCount = range.e.r - range.s.r + 1;
  const colsCount = range.e.c - range.s.c + 1;

  const grid: string[][] = Array.from({ length: rowsCount }, () =>
    Array.from({ length: colsCount }, () => '')
  );

  for (let r = range.s.r; r <= range.e.r; r++) {
    for (let c = range.s.c; c <= range.e.c; c++) {
      const addr = XLSX.utils.encode_cell({ r, c });
      grid[r - range.s.r][c - range.s.c] = cellToString(sheet[addr]);
    }
  }

  const merges = sheet['!merges'] || [];
  for (const merge of merges) {
    const sr = merge.s.r - range.s.r;
    const sc = merge.s.c - range.s.c;
    const er = Math.min(merge.e.r - range.s.r, rowsCount - 1);
    const ec = Math.min(merge.e.c - range.s.c, colsCount - 1);
    if (sr < 0 || sc < 0 || sr >= rowsCount || sc >= colsCount) continue;

    const topLeftVal = grid[sr][sc];
    if (!topLeftVal) continue;

    const isVerticalOnly = ec === sc && er > sr;
    const isSmallBlock = ec - sc <= 2 && er - sr <= 10;

    if (isVerticalOnly || isSmallBlock) {
      for (let r = sr; r <= er; r++) {
        for (let c = sc; c <= ec; c++) {
          if (!grid[r][c]) {
            grid[r][c] = topLeftVal;
          }
        }
      }
    }
  }

  return grid;
}

function parseDateParts(raw: string): { day?: number; month?: number; year: number } | null {
  const text = normalizeText(raw);
  if (!text) return null;

  // DD/MM/YYYY or D/M/YYYY or DD-MM-YYYY
  const dmy = text.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);
  if (dmy) {
    const day = parseInt(dmy[1], 10);
    const month = parseInt(dmy[2], 10);
    const year = parseInt(dmy[3], 10);
    if (year >= 1900 && year <= 2100 && month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return { day, month, year };
    }
  }

  // YYYY-MM-DD or YYYY/MM/DD
  const ymd = text.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/);
  if (ymd) {
    const year = parseInt(ymd[1], 10);
    const month = parseInt(ymd[2], 10);
    const day = parseInt(ymd[3], 10);
    if (year >= 1900 && year <= 2100 && month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return { day, month, year };
    }
  }

  // 4-digit year only
  const yr = text.match(/\b(19\d{2}|20\d{2})\b/);
  if (yr) {
    return { year: parseInt(yr[1], 10) };
  }

  return null;
}

export function calculateAgeDisplay(rawDob: string, refDate: Date = new Date()): string {
  const trimmed = normalizeText(rawDob);
  if (!trimmed) return '';

  // If already looks like an age string (e.g. "62", "16th")
  if (/^\d{1,3}\s*(th|tháng|tuổi)?$/i.test(trimmed)) {
    const num = parseInt(trimmed, 10);
    if (num < 1900) {
      return trimmed.toLowerCase().includes('th') ? `${num}th` : `${num}`;
    }
  }

  const parts = parseDateParts(trimmed);
  if (!parts) return trimmed;

  const refYear = refDate.getFullYear();
  const refMonth = refDate.getMonth() + 1;
  const refDay = refDate.getDate();

  if (parts.month && parts.day) {
    let totalMonths =
      (refYear - parts.year) * 12 + (refMonth - parts.month) - (refDay < parts.day ? 1 : 0);
    if (totalMonths < 0) totalMonths = 0;

    if (totalMonths < 24) {
      return `${Math.max(1, totalMonths)}th`;
    }
    return String(Math.max(0, refYear - parts.year));
  }

  const yearDiff = refYear - parts.year;
  if (yearDiff <= 0) return '1th';
  return String(yearDiff);
}

const KHU_1_ROOMS = new Set(['HS1', 'HS2', 'P1', 'P2', 'P3', 'P4', 'P5']);

const ROOM_SORT_ORDER: Record<string, number> = {
  HS1: 1,
  HS2: 2,
  P1: 3,
  P2: 4,
  P3: 5,
  P4: 6,
  P5: 7,
  P6: 10,
  P7: 11,
  LK: 12,
  N1: 13,
  N2: 14,
};

export function parseRoomAndBed(raw: string): {
  roomCode: string;
  roomOrder: number;
  bedDisplay: string;
  bedNum: number;
  zone: ZoneId;
  departmentLine: string;
} {
  const normalized = raw.normalize('NFC').replace(/\r\n/g, '\n').trim();

  const khoaMatch = normalized.match(/khoa\s*:\s*([^\n]+)/i);
  const departmentLine = khoaMatch ? normalizeText(khoaMatch[1]) : '';

  const buongMatch = normalized.match(/buồng\s*:\s*([^\n]+)/i);
  const rawBuong = buongMatch ? normalizeText(buongMatch[1]) : '';

  const giuongMatch = normalized.match(/giường\s*:\s*([^\n]+)/i);
  const rawGiuong = giuongMatch ? normalizeText(giuongMatch[1]) : '';

  let bedDisplay = '';
  let bedNum = Number.MAX_SAFE_INTEGER;

  if (rawGiuong) {
    const numMatch = rawGiuong.match(/(\d+)/);
    if (numMatch) {
      bedNum = parseInt(numMatch[1], 10);
      bedDisplay = rawGiuong.replace(/^0+(?=\d)/, '');
    } else {
      bedDisplay = rawGiuong;
    }
  }

  // Extract segment after last colon if present ("Khu A: Buồng bệnh 2" -> "Buồng bệnh 2")
  const buongSegments = rawBuong.split(':').map((s) => s.trim()).filter(Boolean);
  const buongName = buongSegments.length > 0 ? buongSegments[buongSegments.length - 1] : rawBuong;
  const buongLower = `${rawBuong} ${buongName}`.toLowerCase();

  let roomCode = '';

  // Priority special bed rule:
  // Beds 83-85 -> P6, Beds 86-91 -> P7
  if (!Number.isNaN(bedNum) && bedNum >= 83 && bedNum <= 85) {
    roomCode = 'P6';
  } else if (!Number.isNaN(bedNum) && bedNum >= 86 && bedNum <= 91) {
    roomCode = 'P7';
  } else if (buongLower.includes('hồi sức 1')) {
    roomCode = 'HS1';
  } else if (buongLower.includes('hồi sức 2')) {
    roomCode = 'HS2';
  } else if (/buồng\s*bệnh\s*1\b|\bbệnh\s*1\b/.test(buongLower)) {
    roomCode = 'P1';
  } else if (/buồng\s*bệnh\s*2\b|\bbệnh\s*2\b/.test(buongLower)) {
    roomCode = 'P2';
  } else if (/buồng\s*bệnh\s*3\b|\bbệnh\s*3\b/.test(buongLower)) {
    roomCode = 'P3';
  } else if (/buồng\s*bệnh\s*4\b|\bbệnh\s*4\b/.test(buongLower)) {
    roomCode = 'P4';
  } else if (/buồng\s*bệnh\s*5\b|\bbệnh\s*5\b/.test(buongLower)) {
    roomCode = 'P5';
  } else if (/buồng\s*bệnh\s*6\b|\bbệnh\s*6\b/.test(buongLower)) {
    roomCode = 'P6';
  } else if (/buồng\s*bệnh\s*7\b|\bbệnh\s*7\b/.test(buongLower)) {
    roomCode = 'P7';
  } else if (buongLower.includes('lão khoa')) {
    roomCode = 'LK';
  } else if (buongLower.includes('nhi 1')) {
    roomCode = 'N1';
  } else if (buongLower.includes('nhi 2')) {
    roomCode = 'N2';
  } else if (buongName) {
    roomCode = buongName.replace(/^buồng\s+/i, '').trim() || 'Khác';
  } else {
    roomCode = 'Khác';
  }

  const zone: ZoneId = KHU_1_ROOMS.has(roomCode) ? 'KHU_1' : 'KHU_2';
  const roomOrder = ROOM_SORT_ORDER[roomCode] ?? 99;

  return {
    roomCode,
    roomOrder,
    bedDisplay,
    bedNum,
    zone,
    departmentLine,
  };
}

const SOLVENT_REGEX = /nước\s*cất(\s*pha(\s*tiêm)?)?/i;
const EXCLUDED_NON_INJECTION_REGEX = /domperi?don|ketoconazol/i;

function stripNestedParens(str: string): string {
  let prev = str;
  let next = prev.replace(/\([^()]*\)/g, ' ');
  while (next !== prev) {
    prev = next;
    next = prev.replace(/\([^()]*\)/g, ' ');
  }
  return normalizeText(next);
}

export function stripSolventSegment(rawDrug: string): string {
  const parts = rawDrug
    .normalize('NFC')
    .split(/;\s*|\r?\n+|,\s+/)
    .map((p) => normalizeText(p))
    .filter((p) => p && !SOLVENT_REGEX.test(p));
  return parts.join(', ');
}

export function stripExcludedLedgerDrugs(rawDrug: string): string {
  const parts = stripSolventSegment(rawDrug)
    .split(/;\s*|\r?\n+|,\s+/)
    .map((p) => normalizeText(p))
    .filter((p) => p && !EXCLUDED_NON_INJECTION_REGEX.test(p));
  return parts.join(', ');
}

export function isSolventExcluded(drugName: string): boolean {
  return stripSolventSegment(drugName) === '';
}

export function shortenDrugName(rawDrug: string): string {
  let name = stripSolventSegment(rawDrug);
  if (!name) return '';

  // Clean spacing around hyphens inside chemical names e.g. "Hyoscin - N - butylbromid"
  name = name.replace(/\s+-\s+/g, '-');

  // Remove trailing packaging suffix like "-Lọ", "-Ống", "(Lọ)", "(Ống)"
  name = name.replace(/\s*[-–]\s*(lọ|ống|chai\/lọ|chai|bút|tuýp).*$/i, '');
  name = name.replace(/\s*\((lọ|ống|chai\/lọ|chai)\)\s*$/i, '');

  // Strip nested parenthetical active ingredients if trailing
  let prev = name;
  let next = prev.replace(/\s*\([^()]*\)\s*$/, '');
  while (next !== prev) {
    prev = next;
    next = prev.replace(/\s*\([^()]*\)\s*$/, '');
  }
  name = next.trim();

  // Strip dosage/concentration starting at a token with mg, g, mcg, ml, iu, ui, lọ, ống, chai
  name = name.replace(
    /\s+\d+(?:[.,/]\d+)*(?:\s*[-–/]\s*\d+(?:[.,/]\d+)*)*\s*(?:mg|g|mcg|ml|iu|ui|đv|đơn\s*vị|lọ|ống|chai)\b.*$/i,
    ''
  );

  // Strip trailing standalone numbers or ratios (e.g. "Cefotaxime 1000" -> "Cefotaxime", "Vinsalmol 5" -> "Vinsalmol", "Humalog mix 25/75" -> "Humalog mix")
  // Note: preserves alphanumeric codes like "Vitamin B1", "Vitamin K1" because B/K precedes the digit without whitespace
  name = name.replace(/\s+\d+(?:[.,/]\d+)*\s*$/g, '').trim();

  // Strip trailing formulation prose if present without dosage
  name = name.replace(
    /\s+(?:powder\s+for\s+injectable\s+solution|bột\s+pha\s+tiêm|dung\s+dịch\s+tiêm)\b.*$/i,
    ''
  ).trim();

  // Unify common VNPT-HIS spelling/brand variants of the exact same drug
  const lower = name.toLowerCase();
  if (/^cefotaxime?$/i.test(lower)) return 'Cefotaxime';
  if (/^ceftriaxone?$/i.test(lower)) return 'Ceftriaxone';
  if (/^methylprednisolone?(\s+normon)?$/i.test(lower)) return 'Methylprednisolone';
  if (/^mediverno[ln]$/i.test(lower)) return 'Medivernol';
  if (/^vincopane?$/i.test(lower)) return 'Vincopane';
  if (/^humalog\s*mix$/i.test(lower)) return 'Humalog mix';
  if (/^esomeprazole?$/i.test(lower)) return 'Esomeprazol';
  if (/^acetyl\s*leucine?$/i.test(lower)) return 'Acetyl leucin';

  // Normalize ALL-CAPS drug names to clean Sentence case (preserving acronyms if <= 3 chars)
  if (name === name.toUpperCase() && name.length > 3) {
    name = name.charAt(0).toUpperCase() + name.slice(1).toLowerCase();
  }

  return name || rawDrug;
}

export function extractRouteAndDose(rawNote: string): {
  route: string;
  doseUnit: string;
} {
  let note = rawNote.normalize('NFC').replace(/\u00A0/g, ' ').trim();
  // Remove empty trailing parens like "()"
  note = note.replace(/\(\s*\)\s*$/g, '').trim();
  if (!note) {
    return { route: '', doseUnit: '1' };
  }

  let route = '';
  let body = note;
  let freq: number | null = null;

  const tryExtractTrailingParenRoute = (text: string): { extracted: string; rest: string } | null => {
    const m = text.match(/\(([^()]{1,20})\)\s*$/);
    if (!m) return null;
    const candidate = normalizeText(m[1]).toUpperCase();
    if (
      /^(TMC|PKD|TDD|TB|TM|TTM|KD|IV|IM|SC|NG|UỐNG|UONG|KHÍ DUNG|NHỎ MẮT|NHỎ MŨI)$/i.test(
        candidate
      ) ||
      /^[A-ZĐ]{2,5}$/.test(candidate)
    ) {
      return { extracted: candidate, rest: text.slice(0, m.index).trim() };
    }
    return null;
  };

  const tryExtractTrailingFreq = (text: string): { parsedFreq: number; rest: string } | null => {
    // Matches "x 2", "x2", "× 3", "TMCx2", "(TMC)x2", "1 Lọ x 2"
    const m = text.match(
      /(?:^|\s|(?<=\))|(?<=\d)|(?<=TMC|PKD|TDD|TB|TTM|TM|KD|IV|IM|SC))[x×]\s*(\d+)\s*(?:lần|cữ)?\s*$/i
    );
    if (!m || m.index === undefined) return null;
    const parsedFreq = parseInt(m[1], 10);
    if (parsedFreq <= 0) return null;
    let rest = text.slice(0, m.index).trim();
    rest = rest.replace(/[,;\s\-–]+$/g, '').trim();
    return { parsedFreq, rest };
  };

  // Prefer extracting route from trailing parentheses e.g. "(TMC)", "(PKD)", "(TDD)", "(TB)"
  const paren1 = tryExtractTrailingParenRoute(body);
  if (paren1) {
    route = paren1.extracted;
    body = paren1.rest;
  }

  // Extract trailing multiplier like "x 2", "TMCx2", "(TMC) x 2"
  const freq1 = tryExtractTrailingFreq(body);
  if (freq1) {
    freq = freq1.parsedFreq;
    body = freq1.rest;
  }

  // Re-check trailing paren route in case multiplier came after "(TMC)" e.g. "1 Lọ (TMC) x 2"
  if (!route) {
    const paren2 = tryExtractTrailingParenRoute(body);
    if (paren2) {
      route = paren2.extracted;
      body = paren2.rest;
    }
  }

  // Fallback: look anywhere in remaining body for known route in parens
  if (!route) {
    const anyRouteMatch = body.match(/\((TMC|PKD|TDD|TB|TTM|TM|KD|IV|IM|SC)\)/i);
    if (anyRouteMatch) {
      route = anyRouteMatch[1].toUpperCase();
      body = (
        body.slice(0, anyRouteMatch.index) +
        body.slice((anyRouteMatch.index ?? 0) + anyRouteMatch[0].length)
      ).trim();
    }
  }

  const withFreq = (base: string): string => {
    if (!freq || freq === 1) return base;
    return `${base}x${freq}`;
  };

  body = body.replace(/^[\s,;:\-–]+|[\s,;:\-–]+$/g, '').trim();

  // Also strip unparenthesized route code at end or start of body early (so layMatch also captures route)
  const earlyTrailingRoute = body.match(
    /(?:^|[\s,;\-–])(TMC|PKD|TDD|TB|TTM|TM|KD|IV|IM|SC)\s*$/i
  );
  if (earlyTrailingRoute && earlyTrailingRoute.index !== undefined) {
    if (!route) {
      route = earlyTrailingRoute[1].toUpperCase();
    }
    body = body.slice(0, earlyTrailingRoute.index).trim();
  }

  const earlyLeadingRoute = body.match(
    /^(TMC|PKD|TDD|TB|TTM|TM|KD|IV|IM|SC)(?:[\s:;\-–,]+|$)/i
  );
  if (earlyLeadingRoute) {
    if (!route) {
      route = earlyLeadingRoute[1].toUpperCase();
    }
    body = body.slice(earlyLeadingRoute[0].length).trim();
  }

  body = body.replace(/^[\s,;:\-–]+|[\s,;:\-–]+$/g, '').trim();

  if (!body) {
    return { route, doseUnit: withFreq('1') };
  }

  // Case: split schedule e.g. "S: 12, C: 12" or "S:12 C:12"
  const scMatch = body.match(/s\s*:\s*([^,;\/\n]+)[,;\s]+c\s*:\s*([^\n]+)/i);
  if (scMatch) {
    return {
      route,
      doseUnit: `S: ${normalizeText(scMatch[1])} / C: ${normalizeText(scMatch[2])}`,
    };
  }

  // Case: explicit "LẤY 1/2 LỌ", "lấy 1.2ml", "lấy 1/3 ống"
  const layMatch = body.match(
    /lấy\s*([0-9]+(?:[.,/][0-9]+)?(?:\s*ml|\s*lọ|\s*ống|\s*chai|\s*đv|\s*ui|\s*iu)?)/i
  );
  if (layMatch) {
    let val = normalizeText(layMatch[1]);
    val = val.replace(/\s*(lọ|ống|chai)$/i, '').trim();
    val = val.replace(/\s+ml$/i, 'ml');
    return { route, doseUnit: withFreq(val || body) };
  }

  // Strip ALL nested parenthetical drug/solvent descriptions first
  let bodyClean = stripNestedParens(body);

  // Strip trailing solvent mixing clause: "pha với Nước cất..." (prevents 5ml or 2 Ống of solvent from leaking!)
  bodyClean = bodyClean
    .replace(/\s*pha\s+với\s+nước\s*cất\b.*$/i, '')
    .trim();

  if (!freq) {
    const freq2 = tryExtractTrailingFreq(bodyClean);
    if (freq2) {
      freq = freq2.parsedFreq;
      bodyClean = freq2.rest;
    }
  }

  // Strip unparenthesized route code at end or start (e.g. "TMC", "1 Lọ TMC", "Acetyl leucin 500mg 1 Ống TMC")
  const trailingRouteMatch = bodyClean.match(
    /(?:^|[\s,;\-–])(TMC|PKD|TDD|TB|TTM|TM|KD|IV|IM|SC)\s*$/i
  );
  if (trailingRouteMatch && trailingRouteMatch.index !== undefined) {
    if (!route) {
      route = trailingRouteMatch[1].toUpperCase();
    }
    bodyClean = bodyClean.slice(0, trailingRouteMatch.index).trim();
  }

  const leadingRouteMatch = bodyClean.match(
    /^(TMC|PKD|TDD|TB|TTM|TM|KD|IV|IM|SC)(?:[\s:;\-–,]+|$)/i
  );
  if (leadingRouteMatch) {
    if (!route) {
      route = leadingRouteMatch[1].toUpperCase();
    }
    bodyClean = bodyClean.slice(leadingRouteMatch[0].length).trim();
  }

  bodyClean = bodyClean.replace(/^[\s,;:\-–]+|[\s,;:\-–]+$/g, '').trim();

  if (!bodyClean) {
    return { route, doseUnit: withFreq('1') };
  }

  // Case: fractional dose before unit, e.g. "1/2 Lọ", "1/3 Ống", or standalone "1/2"
  const fracUnitMatch = bodyClean.match(
    /(?:^|\s)(\d+\/\d+)\s*(?:lọ|ống|chai|bút|liều)(?=$|\s|[,;.\-–\)])/i
  );
  if (fracUnitMatch) {
    return { route, doseUnit: withFreq(fracUnitMatch[1]) };
  }
  const standaloneFrac = bodyClean.match(/^(\d+\/\d+)$/);
  if (standaloneFrac) {
    return { route, doseUnit: withFreq(standaloneFrac[1]) };
  }

  // Case: standalone ml dose (ONLY when entire cleaned body is a ml dose, never "5ml" inside solvent/drug name)
  const standaloneMl = bodyClean.match(/^(\d+(?:[.,]\d+)?)\s*ml$/i);
  if (standaloneMl) {
    return { route, doseUnit: withFreq(`${standaloneMl[1]}ml`) };
  }

  // Case: standard "<qty> <Lọ|Ống|Chai|Bút>" (e.g. "Cefotaxime 1000 1 Lọ" or "Vinsalmol 5 1 Ống pha với Zensonid 1 Lọ")
  const unitQtyMatch = bodyClean.match(
    /(?:^|\s)(\d+)\s*(?:lọ|ống|chai|bút)\s*$/i
  );
  if (unitQtyMatch) {
    return { route, doseUnit: withFreq(unitQtyMatch[1]) };
  }

  // Case: simple integer count like "1", "2", "SL: 2"
  const countMatch = bodyClean.match(/^(?:sl\s*:\s*)?(\d+)$/i);
  if (countMatch) {
    return { route, doseUnit: withFreq(countMatch[1]) };
  }

  if (/^(TMC|PKD|TDD|TB|TTM|TM|KD|IV|IM|SC)$/i.test(bodyClean)) {
    if (!route) route = bodyClean.toUpperCase();
    return { route, doseUnit: withFreq('1') };
  }

  return { route, doseUnit: withFreq(bodyClean || normalizeText(body)) };
}

interface ParsedTimePoint {
  minutes: number;
  label: string;
}

function extractTimePoints(raw: string, allowBareHours: boolean): ParsedTimePoint[] {
  const text = normalizeText(raw);
  if (!text) return [];
  const results: ParsedTimePoint[] = [];

  // Match HH:MM or H:MM or HhMM or Hh
  const timeRegex = /\b(\d{1,2})\s*(?::|h)\s*(\d{2})?\b/gi;
  let match: RegExpExecArray | null;
  while ((match = timeRegex.exec(text)) !== null) {
    const h = parseInt(match[1], 10);
    const m = match[2] ? parseInt(match[2], 10) : 0;
    if (h >= 0 && h <= 23 && m >= 0 && m <= 59) {
      const label = m === 0 ? `${h}` : `${h}:${String(m).padStart(2, '0')}`;
      results.push({ minutes: h * 60 + m, label });
    }
  }

  // If this came from a dedicated "Giờ" column and has bare numbers like "7, 15, 23" or "7 - 15 - 23"
  if (results.length === 0 && allowBareHours) {
    const parts = text.split(/[,;\-–\s]+/).filter(Boolean);
    if (parts.length > 0 && parts.every((p) => /^\d{1,2}$/.test(p))) {
      for (const p of parts) {
        const h = parseInt(p, 10);
        if (h >= 0 && h <= 23) {
          results.push({ minutes: h * 60, label: `${h}` });
        }
      }
    }
  }

  return results;
}

function aggregateHours(points: ParsedTimePoint[]): string {
  if (points.length === 0) return '';
  const sorted = [...points].sort((a, b) => a.minutes - b.minutes);
  const uniqueLabels: string[] = [];
  const seen = new Set<string>();
  for (const pt of sorted) {
    if (!seen.has(pt.label)) {
      seen.add(pt.label);
      uniqueLabels.push(pt.label);
    }
  }
  return uniqueLabels.join(' - ');
}

function aggregateDoses(entries: string[]): string {
  if (entries.length === 0) return '';
  if (entries.length === 1) return entries[0];

  const first = entries[0];
  const allSame = entries.every((e) => e === first);

  // Simple repeatable dose like "1", "2", "1/2", "1.2ml"
  const isSimpleRepeatable =
    !/[x×]/i.test(first) && !/S\s*:/i.test(first) && !/C\s*:/i.test(first);

  if (allSame && isSimpleRepeatable) {
    return `${first}x${entries.length}`;
  }

  const unique = Array.from(new Set(entries));
  return unique.join(' / ');
}

interface File1Parsed {
  hospitalName: string;
  departmentName: string;
  reportDate: string;
  khu1: ZoneLedger;
  khu2: ZoneLedger;
  patientNameSet: Set<string>;
  totalPatients: number;
  warnings: string[];
}

export function parseThongKeTruyenDich(buffer: ArrayBuffer): File1Parsed {
  const wb = XLSX.read(buffer, { type: 'array', cellDates: false });
  const sheetName = wb.SheetNames[0];
  if (!sheetName) {
    throw new Error('File 1 (thongke_truyendich) không có sheet dữ liệu nào.');
  }

  const sheet = wb.Sheets[sheetName];
  const grid = sheetToExpandedGrid(sheet);

  // Locate header row
  let headerRowIdx = -1;
  for (let r = 0; r < Math.min(grid.length, 40); r++) {
    const rowLower = grid[r].map((c) => normalizeText(c).toLowerCase());
    const hasName = rowLower.some((c) => c.includes('họ tên') || c.includes('họ và tên'));
    const hasDrug = rowLower.some((c) => c === 'thuốc' || c.includes('tên thuốc'));
    const hasRoom = rowLower.some(
      (c) => c.includes('khoa buồng') || (c.includes('buồng') && c.includes('giường'))
    );
    if (hasName && (hasDrug || hasRoom)) {
      headerRowIdx = r;
      break;
    }
  }

  if (headerRowIdx === -1) {
    throw new Error(
      'Không tìm thấy dòng tiêu đề hợp lệ trong File 1 (cần có cột "Họ tên người bệnh", "Khoa Buồng - Giường", "Thuốc"). Vui lòng kiểm tra lại đúng file thongke_truyendich.'
    );
  }

  const headerRow = grid[headerRowIdx].map((c) => normalizeText(c).toLowerCase());
  const findCol = (pred: (val: string) => boolean, fallback: number): number => {
    const idx = headerRow.findIndex(pred);
    return idx !== -1 ? idx : fallback;
  };

  const sttCol = findCol((c) => c === 'stt' || c === 'tt', 0);
  const nameCol = findCol((c) => c.includes('họ tên') || c.includes('họ và tên'), 1);
  const dobCol = findCol((c) => c.includes('ngày sinh') || c.includes('năm sinh'), 2);
  const roomBedCol = findCol(
    (c) => c.includes('khoa buồng') || (c.includes('buồng') && c.includes('giường')),
    7
  );
  const drugCol = findCol(
    (c) => c === 'thuốc' || (c.includes('thuốc') && !c.includes('loại')),
    8
  );
  const noteCol = findCol((c) => c.includes('ghi chú'), 10);

  // Detect scheduled time/hour columns from header (excluding Ngày sinh)
  const explicitTimeCols: number[] = [];
  headerRow.forEach((colName, idx) => {
    if (idx === sttCol || idx === nameCol || idx === dobCol || idx === roomBedCol || idx === drugCol || idx === noteCol) {
      return;
    }
    if (
      colName.includes('giờ') ||
      colName.includes('thời gian') ||
      colName.includes('ngày y lệnh') ||
      colName.includes('ngày thực hiện') ||
      colName.includes('ngày dùng') ||
      colName === 'tg'
    ) {
      explicitTimeCols.push(idx);
    }
  });

  // Fallback auto-detection of timestamp columns if header didn't explicitly name one
  const detectedTimeCols: number[] = [...explicitTimeCols];
  if (detectedTimeCols.length === 0) {
    const colTimeHits = new Map<number, number>();
    for (let r = headerRowIdx + 1; r < Math.min(grid.length, headerRowIdx + 30); r++) {
      const row = grid[r];
      if (!row) continue;
      for (let c = 0; c < row.length; c++) {
        if (c === sttCol || c === nameCol || c === dobCol || c === roomBedCol || c === drugCol || c === noteCol) {
          continue;
        }
        const val = row[c] || '';
        if (/\b\d{1,2}:\d{2}\b/.test(val) || /\b\d{1,2}h\d{0,2}\b/i.test(val)) {
          colTimeHits.set(c, (colTimeHits.get(c) || 0) + 1);
        }
      }
    }
    colTimeHits.forEach((hits, colIdx) => {
      if (hits >= 1) detectedTimeCols.push(colIdx);
    });
  }

  // Scan top rows for hospital name, department name & report date
  let hospitalName = '';
  let departmentName = '';
  let reportDate = '';
  for (let r = 0; r < headerRowIdx; r++) {
    const rowCells = grid[r].map((c) => normalizeText(c)).filter(Boolean);
    const rowText = rowCells.join(' ');
    if (!hospitalName) {
      const hospCell = rowCells.find((c) =>
        /bệnh viện|trung tâm y tế|ttyt|bvđk|bv\s+/i.test(c)
      );
      if (hospCell) {
        hospitalName = hospCell;
      }
    }
    if (!departmentName) {
      const deptCell = rowCells.find((c) => /^khoa\s+/i.test(c));
      if (deptCell) {
        departmentName = deptCell;
      } else {
        const khoaMatch = rowText.match(/(?<!đa\s)\bkhoa\s+[^\n,;]+/i);
        if (khoaMatch) {
          departmentName = normalizeText(khoaMatch[0]);
        }
      }
    }
    if (!reportDate) {
      const dateMatch = rowText.match(/(\d{1,2}\/\d{1,2}\/\d{4})/);
      if (dateMatch) {
        reportDate = dateMatch[1];
      }
    }
  }

  const warnings: string[] = [];

  interface PatientAccumulator {
    id: string;
    fullName: string;
    normalizedName: string;
    ageDisplay: string;
    roomCode: string;
    roomOrder: number;
    bedDisplay: string;
    bedNum: number;
    zone: ZoneId;
    drugEntries: Map<string, string[]>;
    drugHours: Map<string, ParsedTimePoint[]>;
    rawNotes: Record<string, string[]>;
  }

  const patientsMap = new Map<string, PatientAccumulator>();
  const drugColumnsByZone: Record<ZoneId, Map<string, DrugColumn>> = {
    KHU_1: new Map<string, DrugColumn>(),
    KHU_2: new Map<string, DrugColumn>(),
  };

  const now = new Date();
  let lastPatientContext: {
    rawName: string;
    rawDob: string;
    rawRoomBed: string;
  } | null = null;

  for (let r = headerRowIdx + 1; r < grid.length; r++) {
    const row = grid[r];
    if (!row || row.every((c) => !c)) continue;

    const rawStt = normalizeText(row[sttCol] || '');
    let rawName = normalizeText(row[nameCol] || '');
    let rawDob = normalizeText(row[dobCol] || '');
    let rawRoomBed = (row[roomBedCol] || '').normalize('NFC').trim();
    const rawDrugCell = normalizeText(row[drugCol] || '');
    const rawNote = (row[noteCol] || '').normalize('NFC').trim();

    // Check if this is a date grouping row (e.g. "Ngày: 18/11/2026" or "18/11/2026")
    const joinedRow = row.filter(Boolean).join(' ');
    if (!reportDate) {
      const grpDateMatch = joinedRow.match(/ngày[^0-9]*(\d{1,2}\/\d{1,2}\/\d{4})/i);
      if (grpDateMatch) {
        reportDate = grpDateMatch[1];
      }
    }

    // Skip column index numbering rows like (1), (2), (3)... or 1, 2, 3...
    if (
      /^\(\d+\)$/.test(rawName) ||
      /^\(\d+\)$/.test(rawDrugCell) ||
      /^\(\d+\)$/.test(rawStt) ||
      /^\d+$/.test(rawName)
    ) {
      continue;
    }

    // Handle unmerged grouped drug rows under the same patient
    if (!rawName && !rawStt && rawDrugCell && lastPatientContext) {
      const lowerRow = joinedRow.toLowerCase();
      if (!lowerRow.startsWith('tổng') && !lowerRow.startsWith('cộng') && !lowerRow.startsWith('ngày')) {
        rawName = lastPatientContext.rawName;
        if (!rawDob) rawDob = lastPatientContext.rawDob;
        if (!rawRoomBed) rawRoomBed = lastPatientContext.rawRoomBed;
      }
    }

    // Skip date group rows, summary rows, repeated headers
    if (!rawName || !rawDrugCell) {
      if (rawName && (rawName.toLowerCase().startsWith('tổng') || rawName.toLowerCase().startsWith('ngày'))) {
        lastPatientContext = null;
      }
      continue;
    }
    if (rawName === rawDrugCell || rawName === rawRoomBed) {
      lastPatientContext = null;
      continue;
    }
    const nameLower = rawName.toLowerCase();
    if (
      nameLower.startsWith('ngày') ||
      nameLower.startsWith('tổng') ||
      nameLower.startsWith('cộng') ||
      nameLower.includes('người lập') ||
      nameLower.includes('họ tên người bệnh') ||
      /^\d{1,2}\/\d{1,2}\/\d{4}$/.test(rawName)
    ) {
      lastPatientContext = null;
      continue;
    }

    // Validate row actually looks like patient row (either numeric STT or contains Buồng/Giường)
    const isNumericStt = /^\d+$/.test(rawStt);
    const hasRoomMarker = /buồng|giường|khoa/i.test(rawRoomBed);
    if (!isNumericStt && !hasRoomMarker && rawStt !== '') {
      continue;
    }

    // Update current patient context before filtering solvent so subsequent rows still know their patient
    lastPatientContext = { rawName, rawDob, rawRoomBed };

    // Strip solvents and excluded oral/non-injection drugs (Domperidon/Domperdon, Ketoconazol)
    const rawDrug = stripExcludedLedgerDrugs(rawDrugCell);
    if (!rawDrug) {
      continue;
    }

    const roomInfo = parseRoomAndBed(rawRoomBed);
    if (!departmentName && roomInfo.departmentLine) {
      departmentName = roomInfo.departmentLine;
    }

    const ageDisplay = calculateAgeDisplay(rawDob, now);
    const { route, doseUnit } = extractRouteAndDose(rawNote);
    const shortDrug = shortenDrugName(rawDrug);
    // Group strictly by unified drug name so identical drugs merge into 1 unified column
    const drugKey = shortDrug.toLowerCase();

    // Extract order hours from detected time columns (and fallback to explicit HH:MM in note if any)
    const rowHours: ParsedTimePoint[] = [];
    for (const tc of detectedTimeCols) {
      const cellVal = row[tc] || '';
      if (cellVal) {
        rowHours.push(...extractTimePoints(cellVal, explicitTimeCols.includes(tc)));
      }
    }
    if (rowHours.length === 0 && rawNote) {
      rowHours.push(...extractTimePoints(rawNote, false));
    }

    const zoneCols = drugColumnsByZone[roomInfo.zone];
    const existingCol = zoneCols.get(drugKey);
    if (!existingCol) {
      zoneCols.set(drugKey, {
        key: drugKey,
        shortName: shortDrug,
        fullName: rawDrug,
        route,
      });
    } else {
      if (!existingCol.route && route) {
        existingCol.route = route;
      }
      if (rawDrug && !existingCol.fullName.includes(rawDrug)) {
        existingCol.fullName = `${existingCol.fullName} / ${rawDrug}`;
      }
    }

    const normalizedName = normalizeNameKey(rawName);
    const patientKey = `${normalizedName}|${roomInfo.roomCode}|${roomInfo.bedDisplay}`;

    let patient = patientsMap.get(patientKey);
    if (!patient) {
      patient = {
        id: patientKey,
        fullName: rawName,
        normalizedName,
        ageDisplay,
        roomCode: roomInfo.roomCode,
        roomOrder: roomInfo.roomOrder,
        bedDisplay: roomInfo.bedDisplay,
        bedNum: roomInfo.bedNum,
        zone: roomInfo.zone,
        drugEntries: new Map<string, string[]>(),
        drugHours: new Map<string, ParsedTimePoint[]>(),
        rawNotes: {},
      };
      patientsMap.set(patientKey, patient);
    } else if (!patient.ageDisplay && ageDisplay) {
      patient.ageDisplay = ageDisplay;
    }

    const existingEntries = patient.drugEntries.get(drugKey) || [];
    existingEntries.push(doseUnit);
    patient.drugEntries.set(drugKey, existingEntries);

    if (rowHours.length > 0) {
      const existingHours = patient.drugHours.get(drugKey) || [];
      existingHours.push(...rowHours);
      patient.drugHours.set(drugKey, existingHours);
    }

    if (!patient.rawNotes[drugKey]) {
      patient.rawNotes[drugKey] = [];
    }
    if (rawNote) {
      patient.rawNotes[drugKey].push(rawNote);
    }
  }

  if (!reportDate) {
    const d = now;
    reportDate = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(
      2,
      '0'
    )}/${d.getFullYear()}`;
  }

  const buildZoneLedger = (
    zone: ZoneId,
    title: string,
    subtitle: string
  ): ZoneLedger => {
    const zonePatients = Array.from(patientsMap.values())
      .filter((p) => p.zone === zone)
      .sort((a, b) => {
        if (a.roomOrder !== b.roomOrder) return a.roomOrder - b.roomOrder;
        const roomCmp = a.roomCode.localeCompare(b.roomCode, 'vi');
        if (roomCmp !== 0) return roomCmp;
        if (a.bedNum !== b.bedNum) return a.bedNum - b.bedNum;
        return a.bedDisplay.localeCompare(b.bedDisplay, 'vi');
      });

    const rows: LedgerPatientRow[] = zonePatients.map((p, idx) => {
      const doses: Record<string, string> = {};
      p.drugEntries.forEach((entries, key) => {
        doses[key] = aggregateDoses(entries);
      });
      const hours: Record<string, string> = {};
      p.drugHours.forEach((pts, key) => {
        hours[key] = aggregateHours(pts);
      });
      return {
        id: p.id,
        stt: idx + 1,
        fullName: p.fullName,
        normalizedName: p.normalizedName,
        ageDisplay: p.ageDisplay,
        roomCode: p.roomCode,
        roomOrder: p.roomOrder,
        bedDisplay: p.bedDisplay,
        bedNum: p.bedNum,
        zone: p.zone,
        doses,
        hours,
        rawNotes: p.rawNotes,
      };
    });

    const columns = Array.from(drugColumnsByZone[zone].values());

    return {
      zone,
      title,
      subtitle,
      columns,
      rows,
    };
  };

  const khu1 = buildZoneLedger(
    'KHU_1',
    'SỔ THUỐC TIÊM — KHU 1',
    'Hồi sức 1 (HS1), Hồi sức 2 (HS2), Buồng bệnh 1–5 (P1–P5)'
  );
  const khu2 = buildZoneLedger(
    'KHU_2',
    'SỔ THUỐC TIÊM — KHU 2',
    'Buồng bệnh 6–7 (P6–P7, giường 83–91), Lão khoa (LK), Nhi 1–2 (N1–N2)'
  );

  const patientNameSet = new Set<string>();
  patientsMap.forEach((p) => {
    patientNameSet.add(p.normalizedName);
  });

  if (patientsMap.size === 0) {
    warnings.push(
      'File 1 không ghi nhận bệnh nhân tiêm truyền hợp lệ nào sau khi lọc dung môi.'
    );
  }

  return {
    hospitalName,
    departmentName,
    reportDate,
    khu1,
    khu2,
    patientNameSet,
    totalPatients: patientsMap.size,
    warnings,
  };
}

function isInjectableUnitColumn(colHeader: string): {
  keep: boolean;
  shortName: string;
  unit: string;
} {
  const normalized = normalizeText(colHeader);
  const lower = normalized.toLowerCase();

  if (!normalized || SOLVENT_REGEX.test(lower) || EXCLUDED_NON_INJECTION_REGEX.test(lower)) {
    return { keep: false, shortName: '', unit: '' };
  }

  // Extract unit after the last '-'
  const lastDash = normalized.lastIndexOf('-');
  if (lastDash === -1) {
    return { keep: false, shortName: '', unit: '' };
  }

  const drugPart = normalized.slice(0, lastDash).trim();
  const unitPart = normalized.slice(lastDash + 1).trim();
  const unitLower = unitPart.toLowerCase();

  // Exclude oral/topical/misc units explicitly
  if (
    unitLower === 'viên' ||
    unitLower === 'gói' ||
    unitLower === 'cái' ||
    unitLower === 'túi' ||
    unitLower === 'hộp' ||
    unitLower === 'vỉ' ||
    unitLower === 'miếng'
  ) {
    return { keep: false, shortName: '', unit: '' };
  }

  // Keep Lọ, Ống, Chai/Lọ, Chai
  const isInjectable =
    unitLower === 'lọ' ||
    unitLower === 'ống' ||
    unitLower === 'chai/lọ' ||
    unitLower === 'chai' ||
    unitLower.includes('lọ') ||
    unitLower.includes('ống') ||
    unitLower.includes('chai');

  return {
    keep: isInjectable,
    shortName: drugPart,
    unit: unitPart,
  };
}

function parseQuantity(raw: string): number {
  const cleaned = normalizeText(raw).replace(',', '.');
  if (!cleaned) return 0;
  const val = parseFloat(cleaned);
  return Number.isFinite(val) && val > 0 ? val : 0;
}

export function parseSoYLenh(buffer: ArrayBuffer): OrderBookPatient[] {
  const wb = XLSX.read(buffer, { type: 'array', cellDates: false });
  const sheetName = wb.SheetNames[0];
  if (!sheetName) {
    throw new Error('File 2 (soylenh) không có sheet dữ liệu nào.');
  }

  const sheet = wb.Sheets[sheetName];
  const grid = sheetToExpandedGrid(sheet);

  let headerRowIdx = -1;
  for (let r = 0; r < Math.min(grid.length, 40); r++) {
    const rowLower = grid[r].map((c) => normalizeText(c).toLowerCase());
    const hasRecord = rowLower.some(
      (c) => c === 'mã_bệnh_án' || c === 'mã bệnh án' || c.includes('mã_bệnh_án')
    );
    const hasPatient = rowLower.some(
      (c) => c === 'tên_bệnh_nhân' || c === 'tên bệnh nhân' || c.includes('tên_bệnh_nhân')
    );
    if (hasRecord && hasPatient) {
      headerRowIdx = r;
      break;
    }
  }

  if (headerRowIdx === -1) {
    throw new Error(
      'Không tìm thấy dòng tiêu đề hợp lệ trong File 2 (cần có cột "Mã_Bệnh_Án", "Tên_Bệnh_Nhân", "Tuổi"). Vui lòng kiểm tra lại đúng file soylenh.'
    );
  }

  const headerRow = grid[headerRowIdx];
  const headerLower = headerRow.map((c) => normalizeText(c).toLowerCase());

  const recordCol = headerLower.findIndex(
    (c) => c === 'mã_bệnh_án' || c === 'mã bệnh án' || c.includes('mã_bệnh_án')
  );
  const nameCol = headerLower.findIndex(
    (c) => c === 'tên_bệnh_nhân' || c === 'tên bệnh nhân' || c.includes('tên_bệnh_nhân')
  );
  const ageCol = headerLower.findIndex((c) => c === 'tuổi' || c.includes('tuổi'));

  const injectableCols: Array<{
    colIndex: number;
    columnName: string;
    shortName: string;
    unit: string;
  }> = [];

  for (let c = 0; c < headerRow.length; c++) {
    if (c === recordCol || c === nameCol || c === ageCol) continue;
    const rawHeader = normalizeText(headerRow[c] || '');
    if (!rawHeader) continue;
    const check = isInjectableUnitColumn(rawHeader);
    if (check.keep) {
      injectableCols.push({
        colIndex: c,
        columnName: rawHeader,
        shortName: check.shortName,
        unit: check.unit,
      });
    }
  }

  const patientsMap = new Map<string, OrderBookPatient>();

  for (let r = headerRowIdx + 1; r < grid.length; r++) {
    const row = grid[r];
    if (!row || row.every((c) => !c)) continue;

    const recordCode = normalizeText(row[recordCol] || '');
    const fullName = normalizeText(row[nameCol] || '');
    const age = ageCol !== -1 ? normalizeText(row[ageCol] || '') : '';

    if (!fullName) continue;
    const lowerName = fullName.toLowerCase();
    if (
      lowerName.startsWith('tổng') ||
      lowerName.startsWith('cộng') ||
      lowerName === 'tên_bệnh_nhân'
    ) {
      continue;
    }

    const drugs: OrderBookDrugItem[] = [];
    let totalQty = 0;

    for (const col of injectableCols) {
      const qty = parseQuantity(row[col.colIndex] || '');
      if (qty > 0) {
        drugs.push({
          columnName: col.columnName,
          shortName: col.shortName,
          unit: col.unit,
          quantity: qty,
        });
        totalQty += qty;
      }
    }

    if (totalQty <= 0) continue;

    const normalizedName = normalizeNameKey(fullName);
    const key = `${normalizedName}|${recordCode}`;

    const existing = patientsMap.get(key);
    if (!existing) {
      patientsMap.set(key, {
        recordCode,
        fullName,
        normalizedName,
        age,
        drugs,
        totalQty,
      });
    } else {
      // Merge quantities if same patient appears twice in order book
      for (const item of drugs) {
        const found = existing.drugs.find((d) => d.columnName === item.columnName);
        if (found) {
          found.quantity += item.quantity;
        } else {
          existing.drugs.push({ ...item });
        }
        existing.totalQty += item.quantity;
      }
    }
  }

  return Array.from(patientsMap.values());
}

export function processClinicalFiles(
  file1: { name: string; buffer: ArrayBuffer },
  file2: { name: string; buffer: ArrayBuffer }
): ParsedClinicalData {
  const parsedFile1 = parseThongKeTruyenDich(file1.buffer);
  const orderBookPatients = parseSoYLenh(file2.buffer);

  const missingPatients: MissingPatientRow[] = [];
  let matchedCount = 0;

  orderBookPatients.forEach((p) => {
    if (parsedFile1.patientNameSet.has(p.normalizedName)) {
      matchedCount += 1;
    } else {
      const details = p.drugs
        .map((d) => `${d.columnName} (SL: ${d.quantity})`)
        .join('; ');
      missingPatients.push({
        stt: missingPatients.length + 1,
        recordCode: p.recordCode,
        fullName: p.fullName,
        age: p.age,
        drugDetails: details,
        drugs: p.drugs,
      });
    }
  });

  const warnings = [...parsedFile1.warnings];
  if (orderBookPatients.length === 0) {
    warnings.push(
      'File 2 (soylenh) không có bệnh nhân nào lĩnh thuốc dạng Lọ, Ống hoặc Chai.'
    );
  }

  return {
    file1Name: file1.name,
    file2Name: file2.name,
    hospitalName: parsedFile1.hospitalName,
    departmentName: parsedFile1.departmentName,
    reportDate: parsedFile1.reportDate,
    khu1: parsedFile1.khu1,
    khu2: parsedFile1.khu2,
    orderBookPatients,
    missingPatients,
    matchedCount,
    file1TotalPatients: parsedFile1.totalPatients,
    warnings,
  };
}
