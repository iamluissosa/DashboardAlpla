import { SEED_CONVEYOR_RECIPES } from '../data/seedData';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type {
  ConveyorRecipe,
  ConveyorRecipeRow,
  ProductCatalogItem,
  ProductionLine,
  ShiftType,
} from '../types/alpla';
import {
  normalizeRecipeRows,
  type SaveConveyorRecipeInput,
} from '../utils/conveyorRecipe';
import { readLocalCatalogs } from './catalogsService';

const DEMO_RECIPES_KEY = 'alpla_demo_conveyor_recipes_v1';

interface SupabaseRecipeRowRecord {
  id: string;
  recipe_id: string;
  motor_number: number;
  hmi_vr: number | null;
  hmi_v_minus: number | null;
  hmi_v_plus: number | null;
  hmi_v_plus_plus: number | null;
  sensor_logic: string | null;
  time_t1: number | null;
  time_t2: number | null;
  time_t3: number | null;
  time_t4: number | null;
}

interface SupabaseRecipeRecord {
  id: string;
  line_id: string;
  product_id: string;
  reference_name: string | null;
  recipe_date: string;
  shift: ShiftType | null;
  effective_period: string;
  status: ConveyorRecipe['status'];
  motor_count: number;
  target_bph: number | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
  production_lines?: { id: string; code: string; name: string } | null;
  products?: { id: string; name: string } | null;
  conveyor_recipe_rows?: SupabaseRecipeRowRecord[];
}

export function readLocalRecipes(): ConveyorRecipe[] {
  try {
    const raw = localStorage.getItem(DEMO_RECIPES_KEY);
    if (!raw) {
      localStorage.setItem(DEMO_RECIPES_KEY, JSON.stringify(SEED_CONVEYOR_RECIPES));
      return SEED_CONVEYOR_RECIPES;
    }
    const parsed = JSON.parse(raw) as ConveyorRecipe[];
    return Array.isArray(parsed) ? parsed : SEED_CONVEYOR_RECIPES;
  } catch {
    return SEED_CONVEYOR_RECIPES;
  }
}

function writeLocalRecipes(recipes: ConveyorRecipe[]): void {
  try {
    localStorage.setItem(DEMO_RECIPES_KEY, JSON.stringify(recipes));
  } catch {
    // Ignorar errores de cuota
  }
}

function mapSupabaseRecipe(
  row: SupabaseRecipeRecord,
  linesById: Map<string, ProductionLine>,
  productsById: Map<string, ProductCatalogItem>,
): ConveyorRecipe {
  const line = row.production_lines ?? linesById.get(row.line_id);
  const product = row.products ?? productsById.get(row.product_id);

  const mappedRows: ConveyorRecipeRow[] = (row.conveyor_recipe_rows ?? []).map((r) => ({
    id: r.id,
    recipeId: r.recipe_id,
    motorNumber: r.motor_number,
    hmiVr: r.hmi_vr !== null ? Number(r.hmi_vr) : undefined,
    hmiVMinus: r.hmi_v_minus !== null ? Number(r.hmi_v_minus) : undefined,
    hmiVPlus: r.hmi_v_plus !== null ? Number(r.hmi_v_plus) : undefined,
    hmiVPlusPlus: r.hmi_v_plus_plus !== null ? Number(r.hmi_v_plus_plus) : undefined,
    sensorLogic: r.sensor_logic ?? undefined,
    timeT1: r.time_t1 !== null ? Number(r.time_t1) : undefined,
    timeT2: r.time_t2 !== null ? Number(r.time_t2) : undefined,
    timeT3: r.time_t3 !== null ? Number(r.time_t3) : undefined,
    timeT4: r.time_t4 !== null ? Number(r.time_t4) : undefined,
  }));

  return {
    id: row.id,
    lineId: row.line_id,
    lineCode: line?.code ?? '—',
    lineName: line?.name ?? 'Línea desconocida',
    productId: row.product_id,
    productName: product?.name ?? 'Producto desconocido',
    referenceName: row.reference_name ?? undefined,
    recipeDate: row.recipe_date,
    shift: row.shift ?? undefined,
    effectivePeriod: row.effective_period,
    status: row.status,
    motorCount: row.motor_count,
    targetBph: row.target_bph !== null ? Number(row.target_bph) : undefined,
    notes: row.notes ?? undefined,
    rows: normalizeRecipeRows(mappedRows, row.motor_count),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function buildRowPayload(recipeId: string, rows: ConveyorRecipeRow[], motorCount: number) {
  return normalizeRecipeRows(rows, motorCount).map((r) => ({
    recipe_id: recipeId,
    motor_number: r.motorNumber,
    hmi_vr: r.hmiVr ?? null,
    hmi_v_minus: r.hmiVMinus ?? null,
    hmi_v_plus: r.hmiVPlus ?? null,
    hmi_v_plus_plus: r.hmiVPlusPlus ?? null,
    sensor_logic: r.sensorLogic?.trim() || null,
    time_t1: r.timeT1 ?? null,
    time_t2: r.timeT2 ?? null,
    time_t3: r.timeT3 ?? null,
    time_t4: r.timeT4 ?? null,
  }));
}

export async function fetchConveyorRecipes(
  lines: ProductionLine[],
  products: ProductCatalogItem[],
): Promise<{
  recipes: ConveyorRecipe[];
  source: 'supabase' | 'local';
  needsSqlSetup?: boolean;
  error?: string;
}> {
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from('conveyor_recipes')
      .select(
        '*, production_lines(id, code, name), products(id, name), conveyor_recipe_rows(*)',
      )
      .order('recipe_date', { ascending: false })
      .order('updated_at', { ascending: false });

    if (error) {
      const needsSql =
        error.message.includes('conveyor_recipes') ||
        error.message.includes('schema cache') ||
        error.code === '42P01';
      return {
        recipes: [],
        source: 'supabase',
        needsSqlSetup: needsSql,
        error: needsSql
          ? 'Falta ejecutar la migración SQL de recetas (20261230130000_conveyor_recipes_and_bph.sql) en Supabase.'
          : `No se pudieron cargar las recetas: ${error.message}`,
      };
    }

    const linesById = new Map(lines.map((l) => [l.id, l]));
    const productsById = new Map(products.map((p) => [p.id, p]));
    const recipes = ((data ?? []) as SupabaseRecipeRecord[]).map((row) =>
      mapSupabaseRecipe(row, linesById, productsById),
    );
    return { recipes, source: 'supabase' };
  }

  const localCatalogs = readLocalCatalogs();
  const linesById = new Map(localCatalogs.lines.map((l) => [l.id, l]));
  const productsById = new Map(localCatalogs.products.map((p) => [p.id, p]));

  const recipes = readLocalRecipes()
    .map((r) => {
      const line = linesById.get(r.lineId);
      const product = productsById.get(r.productId);
      return {
        ...r,
        lineCode: line?.code ?? r.lineCode,
        lineName: line?.name ?? r.lineName,
        productName: product?.name ?? r.productName,
        rows: normalizeRecipeRows(r.rows, r.motorCount),
      };
    })
    .sort((a, b) => b.recipeDate.localeCompare(a.recipeDate));

  return { recipes, source: 'local' };
}

export async function createConveyorRecipe(
  input: SaveConveyorRecipeInput,
  lines: ProductionLine[],
  products: ProductCatalogItem[],
): Promise<ConveyorRecipe[]> {
  if (isSupabaseConfigured && supabase) {
    // Si la nueva receta se marca como 'activa', archivar la activa previa de esa Línea + Producto
    if (input.status === 'activa') {
      await supabase
        .from('conveyor_recipes')
        .update({ status: 'archivada' })
        .eq('line_id', input.lineId)
        .eq('product_id', input.productId)
        .eq('status', 'activa');
    }

    const { data, error } = await supabase
      .from('conveyor_recipes')
      .insert({
        line_id: input.lineId,
        product_id: input.productId,
        reference_name: input.referenceName?.trim() || null,
        recipe_date: input.recipeDate,
        shift: input.shift ?? null,
        effective_period: input.effectivePeriod.trim(),
        status: input.status,
        motor_count: input.motorCount,
        target_bph: input.targetBph ?? null,
        notes: input.notes?.trim() || null,
      })
      .select('id')
      .single();

    if (error || !data) {
      throw new Error(error?.message ?? 'No se pudo crear la receta.');
    }

    const recipeId = data.id as string;
    const rowPayload = buildRowPayload(recipeId, input.rows, input.motorCount);
    const { error: rowsErr } = await supabase
      .from('conveyor_recipe_rows')
      .insert(rowPayload);

    if (rowsErr) {
      await supabase.from('conveyor_recipes').delete().eq('id', recipeId);
      throw new Error(`No se pudieron guardar las filas de la receta: ${rowsErr.message}`);
    }

    const refreshed = await fetchConveyorRecipes(lines, products);
    if (refreshed.error) throw new Error(refreshed.error);
    return refreshed.recipes;
  }

  const localCatalogs = readLocalCatalogs();
  const line = localCatalogs.lines.find((l) => l.id === input.lineId);
  const product = localCatalogs.products.find((p) => p.id === input.productId);
  const current = readLocalRecipes().map((r) =>
    input.status === 'activa' &&
    r.lineId === input.lineId &&
    r.productId === input.productId &&
    r.status === 'activa'
      ? { ...r, status: 'archivada' as const }
      : r,
  );

  const id = `recipe-${Date.now()}`;
  const created: ConveyorRecipe = {
    id,
    lineId: input.lineId,
    lineCode: line?.code ?? '—',
    lineName: line?.name ?? 'Línea',
    productId: input.productId,
    productName: product?.name ?? 'Producto',
    referenceName: input.referenceName?.trim() || undefined,
    recipeDate: input.recipeDate,
    shift: input.shift,
    effectivePeriod: input.effectivePeriod.trim(),
    status: input.status,
    motorCount: input.motorCount,
    targetBph: input.targetBph,
    notes: input.notes?.trim() || undefined,
    rows: normalizeRecipeRows(input.rows, input.motorCount).map((r) => ({
      ...r,
      id: `${id}-m${r.motorNumber}`,
      recipeId: id,
    })),
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  const next = [created, ...current].sort((a, b) =>
    b.recipeDate.localeCompare(a.recipeDate),
  );
  writeLocalRecipes(next);
  return next;
}

export async function updateConveyorRecipe(
  recipeId: string,
  input: SaveConveyorRecipeInput,
  lines: ProductionLine[],
  products: ProductCatalogItem[],
): Promise<ConveyorRecipe[]> {
  if (isSupabaseConfigured && supabase) {
    if (input.status === 'activa') {
      await supabase
        .from('conveyor_recipes')
        .update({ status: 'archivada' })
        .eq('line_id', input.lineId)
        .eq('product_id', input.productId)
        .eq('status', 'activa')
        .neq('id', recipeId);
    }

    const { error } = await supabase
      .from('conveyor_recipes')
      .update({
        line_id: input.lineId,
        product_id: input.productId,
        reference_name: input.referenceName?.trim() || null,
        recipe_date: input.recipeDate,
        shift: input.shift ?? null,
        effective_period: input.effectivePeriod.trim(),
        status: input.status,
        motor_count: input.motorCount,
        target_bph: input.targetBph ?? null,
        notes: input.notes?.trim() || null,
      })
      .eq('id', recipeId);

    if (error) {
      throw new Error(`No se pudo actualizar la receta: ${error.message}`);
    }

    // Reemplazo limpio de filas para manejar cambios de motor_count
    const { error: delErr } = await supabase
      .from('conveyor_recipe_rows')
      .delete()
      .eq('recipe_id', recipeId);
    if (delErr) {
      throw new Error(`No se pudieron actualizar las filas: ${delErr.message}`);
    }

    const rowPayload = buildRowPayload(recipeId, input.rows, input.motorCount);
    const { error: insErr } = await supabase
      .from('conveyor_recipe_rows')
      .insert(rowPayload);
    if (insErr) {
      throw new Error(`No se pudieron guardar las filas actualizadas: ${insErr.message}`);
    }

    const refreshed = await fetchConveyorRecipes(lines, products);
    if (refreshed.error) throw new Error(refreshed.error);
    return refreshed.recipes;
  }

  const localCatalogs = readLocalCatalogs();
  const line = localCatalogs.lines.find((l) => l.id === input.lineId);
  const product = localCatalogs.products.find((p) => p.id === input.productId);

  const next = readLocalRecipes()
    .map((r) => {
      if (r.id === recipeId) {
        return {
          ...r,
          lineId: input.lineId,
          lineCode: line?.code ?? r.lineCode,
          lineName: line?.name ?? r.lineName,
          productId: input.productId,
          productName: product?.name ?? r.productName,
          referenceName: input.referenceName?.trim() || undefined,
          recipeDate: input.recipeDate,
          shift: input.shift,
          effectivePeriod: input.effectivePeriod.trim(),
          status: input.status,
          motorCount: input.motorCount,
          targetBph: input.targetBph,
          notes: input.notes?.trim() || undefined,
          rows: normalizeRecipeRows(input.rows, input.motorCount).map((row) => ({
            ...row,
            id: `${recipeId}-m${row.motorNumber}`,
            recipeId,
          })),
          updatedAt: new Date().toISOString(),
        };
      }
      if (
        input.status === 'activa' &&
        r.lineId === input.lineId &&
        r.productId === input.productId &&
        r.status === 'activa'
      ) {
        return { ...r, status: 'archivada' as const };
      }
      return r;
    })
    .sort((a, b) => b.recipeDate.localeCompare(a.recipeDate));

  writeLocalRecipes(next);
  return next;
}

export async function deleteConveyorRecipe(
  recipeId: string,
  lines: ProductionLine[],
  products: ProductCatalogItem[],
): Promise<ConveyorRecipe[]> {
  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase
      .from('conveyor_recipes')
      .delete()
      .eq('id', recipeId);
    if (error) {
      throw new Error(`No se pudo eliminar la receta: ${error.message}`);
    }
    const refreshed = await fetchConveyorRecipes(lines, products);
    if (refreshed.error) throw new Error(refreshed.error);
    return refreshed.recipes;
  }

  const next = readLocalRecipes().filter((r) => r.id !== recipeId);
  writeLocalRecipes(next);
  return next;
}
