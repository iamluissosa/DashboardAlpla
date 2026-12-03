import type {
  MaintenanceActivity,
  MaintenanceCategory,
  ParsedReportDraft,
  ProductionStop,
  ShiftType,
} from '../types/alpla';

const KNOWN_LINES: Record<string, { name: string; defaultProduct: string }> = {
  '07': { name: 'Línea 07', defaultProduct: 'Agua Nevada 355 ML' },
  '08': { name: 'Línea 08', defaultProduct: 'Coca-Cola 2 Lts' },
  '17': { name: 'Línea 17', defaultProduct: 'Coca-Cola 1 Lts' },
  fresh: { name: 'Línea Fresh', defaultProduct: 'Fresh 500 ML' },
};

function normalizeLineCode(raw: string): string {
  const cleaned = raw.trim().toLowerCase();
  if (cleaned === 'fresh') return 'fresh';
  const num = parseInt(cleaned, 10);
  if (!Number.isNaN(num)) {
    return num < 10 ? `0${num}` : String(num);
  }
  return cleaned;
}

function formatLineName(code: string): string {
  if (KNOWN_LINES[code]) return KNOWN_LINES[code].name;
  return code === 'fresh' ? 'Línea Fresh' : `Línea ${code}`;
}

function titleCase(input: string): string {
  return input
    .trim()
    .split(/\s+/)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join(' ');
}

function stripWhatsAppPrefixes(text: string): string {
  // Elimina prefijos de mensajes copiados de WhatsApp:
  // Ej: "[25/11/26, 4:20:01 p. m.] Guillermo Jimenez: Buenos días..."
  // o "25/11/26, 4:20 p. m. - Guillermo Jimenez: Buenos días..."
  return text
    .split(/\r?\n/)
    .map((line) =>
      line
        .replace(/^\s*\[\d{1,2}[\/-]\d{1,2}[\/-]\d{2,4},\s*[^\]]+\]\s*[^:]+:\s*/i, '')
        .replace(
          /^\s*\d{1,2}[\/-]\d{1,2}[\/-]\d{2,4},\s*\d{1,2}:\d{2}(?::\d{2})?(?:\s*[ap]\.?\s*m\.?)?\s*-\s*[^:]+:\s*/i,
          '',
        ),
    )
    .join('\n');
}

function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const d = new Date(Date.UTC(year, month - 1, day));
  return (
    d.getUTCFullYear() === year && d.getUTCMonth() === month - 1 && d.getUTCDate() === day
  );
}

function normalizeParsedDate(
  part1: string,
  part2: string,
  rawYear: string,
  fallbackDate: string,
): string {
  const yearNum = parseInt(rawYear.length === 2 ? `20${rawYear}` : rawYear, 10);
  let dayNum = parseInt(part1, 10);
  let monthNum = parseInt(part2, 10);

  // Si viene en formato MM/DD/YY (ej. 04/20/26 -> mes 20 inválido, día 04 válido como mes)
  if (monthNum > 12 && dayNum >= 1 && dayNum <= 12) {
    [dayNum, monthNum] = [monthNum, dayNum];
  }

  if (!isValidCalendarDate(yearNum, monthNum, dayNum)) {
    return fallbackDate;
  }

  return `${String(yearNum).padStart(4, '0')}-${String(monthNum).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
}

function parseDateFromText(text: string, fallbackDate: string): string {
  const isoMatch = text.match(/\b(\d{4})[\/-](\d{1,2})[\/-](\d{1,2})\b/);
  if (isoMatch) {
    const yearNum = parseInt(isoMatch[1], 10);
    const monthNum = parseInt(isoMatch[2], 10);
    const dayNum = parseInt(isoMatch[3], 10);
    if (isValidCalendarDate(yearNum, monthNum, dayNum)) {
      return `${isoMatch[1]}-${isoMatch[2].padStart(2, '0')}-${isoMatch[3].padStart(2, '0')}`;
    }
  }

  const contextualMatch = text.match(
    /(?:producci[oó]n|mantenimiento|fecha|del\s+d[ií]a)\s*:?\s*(\d{1,2})[\/-](\d{1,2})[\/-](\d{2,4})\b/i,
  );
  const match = contextualMatch ?? text.match(/\b(\d{1,2})[\/-](\d{1,2})[\/-](\d{2,4})\b/);
  if (!match) return fallbackDate;

  return normalizeParsedDate(match[1], match[2], match[3], fallbackDate);
}

function detectShift(text: string): ShiftType {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const headerSample = lines.slice(0, 2).join(' ').toLowerCase();
  const fullLower = text.toLowerCase();

  const matchShift = (sample: string): ShiftType | null => {
    if (/en la noche|buenas noches|turno nocturno|\bnoche\b/.test(sample)) return 'nocturno';
    if (/buenas tardes|en la tarde|turno vespertino|\bvespertino\b/.test(sample)) {
      return 'vespertino';
    }
    if (/buenos d[ií]as|en la ma[ñn]ana|turno diurno|\bdiurno\b/.test(sample)) return 'diurno';
    return null;
  };

  return matchShift(headerSample) ?? matchShift(fullLower) ?? 'diurno';
}

function parseMotorsList(segment: string): number[] {
  const matches = segment.match(/\d+/g);
  if (!matches) return [];
  const unique = new Set(matches.map((m) => parseInt(m, 10)).filter((n) => !Number.isNaN(n)));
  return Array.from(unique).sort((a, b) => a - b);
}

function classifyMaintenance(lineText: string): {
  category: MaintenanceCategory;
  isExternalDamage: boolean;
  responsibleParty?: string;
} {
  const lower = lineText.toLowerCase();
  if (/dañad|montacargas|femsa|golpe|choque|tercero/.test(lower)) {
    const responsible = /femsa/.test(lower) ? 'FEMSA (Montacargas)' : 'Tercero / Externo';
    return {
      category: 'dano_externo',
      isExternalDamage: true,
      responsibleParty: responsible,
    };
  }
  if (/limpieza|limpiaron|lavado/.test(lower)) {
    return { category: 'limpieza', isExternalDamage: false };
  }
  if (/chequeo|inspecci|revisi|consumo|sensores/.test(lower)) {
    if (/ajuste|ajustaron|velocidad/.test(lower)) {
      return { category: 'ajuste', isExternalDamage: false };
    }
    return { category: 'inspeccion', isExternalDamage: false };
  }
  if (/cambio de|guata|paral|gu[ií]a|repuesto|rodamiento/.test(lower)) {
    return { category: 'preventivo', isExternalDamage: false };
  }
  if (/reparaci|falla|correctivo/.test(lower)) {
    return { category: 'correctivo', isExternalDamage: false };
  }
  return { category: 'preventivo', isExternalDamage: false };
}

function parseProductionBlock(block: string, inheritedDate: string): ParsedReportDraft {
  const lines = block
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const reportDate = parseDateFromText(block, inheritedDate);
  const shift = detectShift(block);
  let operatorName = 'Sin especificar';
  const stops: Omit<ProductionStop, 'id' | 'reportId'>[] = [];
  const warnings: string[] = [];

  let currentStop: Omit<ProductionStop, 'id' | 'reportId'> | null = null;

  const flushCurrent = () => {
    if (currentStop) {
      stops.push(currentStop);
      currentStop = null;
    }
  };

  for (const rawLine of lines) {
    const lower = rawLine.toLowerCase();

    // Operador
    const opMatch = rawLine.match(/^operador\s*:?\s*(.+)$/i);
    if (opMatch) {
      operatorName = titleCase(opMatch[1]);
      continue;
    }

    // Cabecera de línea: "línea 08 Coca-Cola 2 lts" o "línea fresh 500 ML"
    const lineMatch = rawLine.match(/^l[ií]nea\s+([a-zA-Z0-9]+)(?:\s+(.*))?$/i);
    if (lineMatch) {
      flushCurrent();
      const code = normalizeLineCode(lineMatch[1]);
      const restProduct = (lineMatch[2] || '').trim();
      const productName =
        restProduct.length > 0
          ? restProduct
          : KNOWN_LINES[code]?.defaultProduct || 'Producto no especificado';

      currentStop = {
        lineCode: code,
        lineName: formatLineName(code),
        productName,
        hasStop: false,
        motors: [],
        downtimeMinutes: 0,
      };
      continue;
    }

    if (!currentStop) continue;

    if (/sin\s+reporte/i.test(lower)) {
      currentStop.hasStop = false;
      currentStop.motors = [];
      currentStop.downtimeMinutes = 0;
      continue;
    }

    const motorMatch = rawLine.match(/(?:parada\s+(?:de\s+)?)?motores?\s*:?\s*([0-9][0-9,\s y]*)/i);
    if (motorMatch && !/^l[ií]nea/i.test(rawLine)) {
      currentStop.hasStop = true;
      currentStop.motors = parseMotorsList(motorMatch[1]);
      continue;
    }

    const timeMatch = rawLine.match(/tiempo\s*:?\s*(\d+)\s*(?:min|minutos?)?/i);
    if (timeMatch) {
      currentStop.hasStop = true;
      currentStop.downtimeMinutes = parseInt(timeMatch[1], 10);
      continue;
    }
  }

  flushCurrent();

  if (stops.length === 0) {
    warnings.push('No se detectaron líneas en el bloque de producción.');
  }

  return {
    reportDate,
    shift,
    reportType: 'produccion',
    operatorName,
    rawText: block.trim(),
    stops,
    activities: [],
    warnings,
  };
}

function parseMaintenanceBlock(block: string, inheritedDate: string): ParsedReportDraft {
  const lines = block
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const reportDate = parseDateFromText(block, inheritedDate);
  const shift = detectShift(block);
  let lineCode = '07';

  const headerLineMatch = block.match(/l[ií]nea\s+([a-zA-Z0-9]+)/i);
  if (headerLineMatch) {
    lineCode = normalizeLineCode(headerLineMatch[1]);
  }

  const activities: Omit<MaintenanceActivity, 'id' | 'reportId'>[] = [];
  const warnings: string[] = [];

  for (const rawLine of lines) {
    // Saltar cabecera tipo "Buenas tardes mantenimiento de hoy línea 07"
    if (/^(buenos d[ií]as|buenas tardes|buenas noches|mantenimiento)/i.test(rawLine)) {
      continue;
    }
    const opMatch = rawLine.match(/^operador|t[eé]cnico\s*:?\s*(.+)$/i);
    if (opMatch) continue;

    const cleanDesc = rawLine.replace(/^[-•*]\s*/, '').replace(/,$/, '').trim();
    if (cleanDesc.length < 4) continue;

    const allMotors = /todos los motores|velocidades de los motores|consumo de los motores/i.test(
      cleanDesc,
    );
    let motorsAffected: number[] = [];
    if (!allMotors) {
      const motorSection = cleanDesc.match(/motores?\s+([0-9,\s]+)|motor\s+(\d+)/i);
      if (motorSection) {
        motorsAffected = parseMotorsList(motorSection[1] || motorSection[2] || '');
      }
    }

    const { category, isExternalDamage, responsibleParty } = classifyMaintenance(cleanDesc);

    activities.push({
      lineCode,
      lineName: formatLineName(lineCode),
      category,
      description: cleanDesc.charAt(0).toUpperCase() + cleanDesc.slice(1),
      motorsAffected,
      allMotors,
      isExternalDamage,
      responsibleParty,
    });
  }

  if (activities.length === 0) {
    warnings.push('No se detectaron actividades de mantenimiento en el texto.');
  }

  return {
    reportDate,
    shift,
    reportType: 'mantenimiento',
    operatorName: 'Equipo Mantenimiento',
    rawText: block.trim(),
    stops: [],
    activities,
    warnings,
  };
}

/**
 * Parsea uno o varios reportes diarios pegados en texto natural (WhatsApp/correo).
 * Soporta bloques combinados (mañana + noche + mantenimiento) en un solo pegado.
 */
export function parseDailyReportsText(
  rawText: string,
  defaultDate = new Date().toISOString().slice(0, 10),
): ParsedReportDraft[] {
  const cleaned = stripWhatsAppPrefixes(rawText).trim();
  if (!cleaned) return [];

  // Dividir por encabezados de bloque conocidos
  const splitRegex =
    /(?=^(?:buenos\s+d[ií]as|en\s+la\s+noche|buenas\s+tardes|buenas\s+noches))/gim;
  const rawBlocks = cleaned
    .split(splitRegex)
    .map((b) => b.trim())
    .filter(Boolean);

  const blocks = rawBlocks.length > 0 ? rawBlocks : [cleaned];
  let sharedDate = parseDateFromText(cleaned, defaultDate);
  const drafts: ParsedReportDraft[] = [];

  for (const block of blocks) {
    const isMaintenance = /mantenimiento|se\s+realiz[oó]|chequeo\s+del/i.test(block);
    const draft = isMaintenance
      ? parseMaintenanceBlock(block, sharedDate)
      : parseProductionBlock(block, sharedDate);
    sharedDate = draft.reportDate;
    drafts.push(draft);
  }

  return drafts;
}
