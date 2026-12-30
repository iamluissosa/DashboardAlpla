import type {
  ConveyorRecipe,
  DailyReport,
  LineProductionLoss,
  ProductCatalogItem,
  ProductionLine,
  ProductionLossSummary,
  ShiftType,
} from '../types/alpla';
import {
  DEFAULT_SHIFT_MINUTES,
  resolveShiftDurationMinutes,
  type ShiftDurationMap,
} from './shiftConfig.ts';

export interface ResolvedBph {
  bph?: number;
  source?: 'receta' | 'linea_producto' | 'linea_default';
}

/**
 * Resuelve la tasa nominal (botellas/hora) aplicando la jerarquía de negocio:
 * 1. Receta específica (activa o coincidente por fecha/turno)
 * 2. Configuración Línea + Producto (line_products.target_bph)
 * 3. Tasa por defecto de la línea (production_lines.default_bph)
 */
export function resolveTargetBph(params: {
  lineId?: string;
  lineCode?: string;
  productId?: string;
  productName?: string;
  reportDate?: string;
  shift?: ShiftType;
  lines: ProductionLine[];
  products: ProductCatalogItem[];
  recipes: ConveyorRecipe[];
}): ResolvedBph {
  const {
    lineId,
    lineCode,
    productId,
    productName,
    reportDate,
    shift,
    lines,
    products,
    recipes,
  } = params;

  const line =
    (lineId ? lines.find((l) => l.id === lineId) : undefined) ??
    (lineCode ? lines.find((l) => l.code === lineCode) : undefined);

  const normalizedProduct = productName?.trim().toLowerCase();
  const product =
    (productId ? products.find((p) => p.id === productId) : undefined) ??
    (normalizedProduct
      ? products.find((p) => p.name.trim().toLowerCase() === normalizedProduct)
      : undefined);

  // 1. Buscar receta coincidente por fecha/turno o activa para línea + producto
  if (line) {
    const matchingRecipes = recipes.filter((r) => {
      if (r.lineId !== line.id && r.lineCode !== line.code) return false;
      if (product) return r.productId === product.id;
      if (normalizedProduct) return r.productName.trim().toLowerCase() === normalizedProduct;
      return true;
    });

    const exactDateShift = reportDate
      ? matchingRecipes.find(
          (r) =>
            r.recipeDate === reportDate &&
            (r.shift === shift || r.shift === undefined) &&
            r.targetBph !== undefined &&
            r.targetBph > 0,
        )
      : undefined;

    if (exactDateShift?.targetBph) {
      return { bph: exactDateShift.targetBph, source: 'receta' };
    }

    const activeRecipe = matchingRecipes.find(
      (r) => r.status === 'activa' && r.targetBph !== undefined && r.targetBph > 0,
    );
    if (activeRecipe?.targetBph) {
      return { bph: activeRecipe.targetBph, source: 'receta' };
    }
  }

  // 2. Buscar BPH por Línea + Producto
  if (line && product?.targetBphByLineId?.[line.id]) {
    const bph = product.targetBphByLineId[line.id];
    if (bph !== undefined && bph > 0) {
      return { bph, source: 'linea_producto' };
    }
  }

  // 3. Fallback a BPH por defecto de la línea
  if (line?.defaultBph !== undefined && line.defaultBph > 0) {
    return { bph: line.defaultBph, source: 'linea_default' };
  }

  return {};
}

export function computeLostBottles(downtimeMinutes: number, bph?: number): number {
  if (!bph || bph <= 0 || !Number.isFinite(downtimeMinutes) || downtimeMinutes <= 0) {
    return 0;
  }
  return Math.round((downtimeMinutes / 60) * bph);
}

export function computeTheoreticalBottles(scheduledMinutes: number, bph?: number): number {
  if (!bph || bph <= 0 || !Number.isFinite(scheduledMinutes) || scheduledMinutes <= 0) {
    return 0;
  }
  return Math.round((scheduledMinutes / 60) * bph);
}

/**
 * Encuentra la receta correspondiente a una línea/producto en una fecha y turno dados.
 * Si no hay coincidencia exacta de fecha+turno, busca la receta activa de esa línea+producto.
 */
export function findRecipeForStop(params: {
  lineCode: string;
  lineId?: string;
  productName: string;
  productId?: string;
  reportDate: string;
  shift: ShiftType;
  recipes: ConveyorRecipe[];
}): ConveyorRecipe | undefined {
  const { lineCode, lineId, productName, productId, reportDate, shift, recipes } = params;
  const normProd = productName.trim().toLowerCase();

  const byLine = recipes.filter(
    (r) => (lineId && r.lineId === lineId) || r.lineCode === lineCode,
  );
  const byProduct = byLine.filter(
    (r) =>
      (productId && r.productId === productId) ||
      r.productName.trim().toLowerCase() === normProd,
  );

  // Coincidencia exacta por fecha y turno
  const exact = byProduct.find(
    (r) => r.recipeDate === reportDate && r.shift === shift,
  );
  if (exact) return exact;

  // Coincidencia por fecha sin turno específico
  const sameDate = byProduct.find(
    (r) => r.recipeDate === reportDate && !r.shift,
  );
  if (sameDate) return sameDate;

  // Receta activa vigente
  return byProduct.find((r) => r.status === 'activa') ?? byLine.find((r) => r.status === 'activa');
}

/**
 * Calcula producción teórica, botellas dejadas de producir y producción neta estimada
 * a partir de los reportes de producción, el catálogo de líneas/productos y las recetas.
 */
export function computeProductionLossSummary(params: {
  reports: DailyReport[];
  lines: ProductionLine[];
  products: ProductCatalogItem[];
  recipes: ConveyorRecipe[];
  defaultShiftMinutes?: number;
  shiftDurationMap?: ShiftDurationMap;
}): ProductionLossSummary {
  const {
    reports,
    lines,
    products,
    recipes,
    defaultShiftMinutes = DEFAULT_SHIFT_MINUTES,
    shiftDurationMap,
  } = params;
  const productionReports = reports.filter((r) => r.reportType === 'produccion');

  const byLineMap = new Map<string, LineProductionLoss>();
  let stopsWithBph = 0;
  let stopsWithoutBph = 0;

  for (const rep of productionReports) {
    const shiftDuration = resolveShiftDurationMinutes(rep.shift, {
      reportDurationMinutes: rep.shiftDurationMinutes,
      shiftDurationMap,
      fallbackMinutes: defaultShiftMinutes,
    });

    const seenLineInReport = new Set<string>();

    for (const stop of rep.stops) {
      const resolved = resolveTargetBph({
        lineId: stop.lineId,
        lineCode: stop.lineCode,
        productId: stop.productId,
        productName: stop.productName,
        reportDate: rep.reportDate,
        shift: rep.shift,
        lines,
        products,
        recipes,
      });

      const matchedRecipe = findRecipeForStop({
        lineCode: stop.lineCode,
        lineId: stop.lineId,
        productName: stop.productName,
        productId: stop.productId,
        reportDate: rep.reportDate,
        shift: rep.shift,
        recipes,
      });

      const existing = byLineMap.get(stop.lineCode) ?? {
        lineCode: stop.lineCode,
        lineName: stop.lineName,
        productName: stop.productName,
        bph: resolved.bph,
        bphSource: resolved.source,
        scheduledMinutes: 0,
        downtimeMinutes: 0,
        theoreticalBottles: 0,
        lostBottles: 0,
        estimatedProducedBottles: 0,
        stopEvents: 0,
        hasRecipeForPeriod: Boolean(matchedRecipe),
      };

      if (!existing.bph && resolved.bph) {
        existing.bph = resolved.bph;
        existing.bphSource = resolved.source;
      }
      if (matchedRecipe) {
        existing.hasRecipeForPeriod = true;
      }

      if (!seenLineInReport.has(stop.lineCode)) {
        seenLineInReport.add(stop.lineCode);
        existing.scheduledMinutes += shiftDuration;
        existing.theoreticalBottles += computeTheoreticalBottles(
          shiftDuration,
          resolved.bph ?? existing.bph,
        );
      }

      if (stop.hasStop) {
        existing.stopEvents += 1;
        existing.downtimeMinutes += stop.downtimeMinutes;
        const lost = computeLostBottles(stop.downtimeMinutes, resolved.bph);
        existing.lostBottles += lost;
        if (resolved.bph && resolved.bph > 0) {
          stopsWithBph += 1;
        } else {
          stopsWithoutBph += 1;
        }
      }

      existing.estimatedProducedBottles = Math.max(
        0,
        existing.theoreticalBottles - existing.lostBottles,
      );

      byLineMap.set(stop.lineCode, existing);
    }
  }

  // Incluir líneas que tienen receta cargada aunque no hayan registrado paradas en el reporte
  for (const recipe of recipes) {
    if (recipe.status !== 'activa' && !productionReports.some((r) => r.reportDate === recipe.recipeDate)) {
      continue;
    }
    if (!byLineMap.has(recipe.lineCode)) {
      const resolved = resolveTargetBph({
        lineId: recipe.lineId,
        lineCode: recipe.lineCode,
        productId: recipe.productId,
        productName: recipe.productName,
        reportDate: recipe.recipeDate,
        shift: recipe.shift,
        lines,
        products,
        recipes,
      });

      byLineMap.set(recipe.lineCode, {
        lineCode: recipe.lineCode,
        lineName: recipe.lineName,
        productName: recipe.productName,
        bph: resolved.bph,
        bphSource: resolved.source,
        scheduledMinutes: 0,
        downtimeMinutes: 0,
        theoreticalBottles: 0,
        lostBottles: 0,
        estimatedProducedBottles: 0,
        stopEvents: 0,
        hasRecipeForPeriod: true,
      });
    }
  }

  const byLine = Array.from(byLineMap.values()).sort(
    (a, b) => b.lostBottles - a.lostBottles || b.downtimeMinutes - a.downtimeMinutes,
  );

  const totalTheoreticalBottles = byLine.reduce((sum, l) => sum + l.theoreticalBottles, 0);
  const totalLostBottles = byLine.reduce((sum, l) => sum + l.lostBottles, 0);
  const totalEstimatedProducedBottles = Math.max(
    0,
    totalTheoreticalBottles - totalLostBottles,
  );

  return {
    totalTheoreticalBottles,
    totalLostBottles,
    totalEstimatedProducedBottles,
    stopsWithBph,
    stopsWithoutBph,
    hasAnyBphConfigured: byLine.some((l) => l.bph !== undefined && l.bph > 0),
    byLine,
  };
}
