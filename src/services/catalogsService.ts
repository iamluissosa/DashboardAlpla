import { SEED_LINES, SEED_PRODUCTS } from '../data/seedData';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { ProductCatalogItem, ProductionLine } from '../types/alpla';

const DEMO_CATALOGS_KEY = 'alpla_demo_catalogs_v1';

interface LocalCatalogsStore {
  lines: ProductionLine[];
  products: ProductCatalogItem[];
}

interface SupabaseLineRow {
  id: string;
  code: string;
  name: string;
  is_active: boolean;
  default_bph?: number | null;
}

interface SupabaseProductRow {
  id: string;
  name: string;
  is_active: boolean;
}

interface SupabaseLineProductRow {
  line_id: string;
  product_id: string;
  is_default: boolean;
  target_bph?: number | null;
}

export function readLocalCatalogs(): LocalCatalogsStore {
  try {
    const raw = localStorage.getItem(DEMO_CATALOGS_KEY);
    if (!raw) {
      const initial: LocalCatalogsStore = {
        lines: SEED_LINES,
        products: SEED_PRODUCTS,
      };
      localStorage.setItem(DEMO_CATALOGS_KEY, JSON.stringify(initial));
      return initial;
    }
    const parsed = JSON.parse(raw) as Partial<LocalCatalogsStore>;
    return {
      lines: Array.isArray(parsed.lines) && parsed.lines.length > 0 ? parsed.lines : SEED_LINES,
      products:
        Array.isArray(parsed.products) && parsed.products.length > 0
          ? parsed.products
          : SEED_PRODUCTS,
    };
  } catch {
    return { lines: SEED_LINES, products: SEED_PRODUCTS };
  }
}

function writeLocalCatalogs(store: LocalCatalogsStore): void {
  try {
    localStorage.setItem(DEMO_CATALOGS_KEY, JSON.stringify(store));
  } catch {
    // Ignorar errores de almacenamiento local
  }
}

function buildProductCatalogItems(
  rawProducts: SupabaseProductRow[],
  relations: SupabaseLineProductRow[],
): ProductCatalogItem[] {
  const lineIdsByProduct = new Map<string, string[]>();
  const defaultLineIdsByProduct = new Map<string, string[]>();
  const targetBphByProduct = new Map<string, Record<string, number>>();

  for (const rel of relations) {
    const list = lineIdsByProduct.get(rel.product_id) ?? [];
    list.push(rel.line_id);
    lineIdsByProduct.set(rel.product_id, list);

    if (rel.is_default) {
      const defList = defaultLineIdsByProduct.get(rel.product_id) ?? [];
      defList.push(rel.line_id);
      defaultLineIdsByProduct.set(rel.product_id, defList);
    }

    if (rel.target_bph !== null && rel.target_bph !== undefined) {
      const map = targetBphByProduct.get(rel.product_id) ?? {};
      map[rel.line_id] = Number(rel.target_bph);
      targetBphByProduct.set(rel.product_id, map);
    }
  }

  return rawProducts.map((p) => ({
    id: p.id,
    name: p.name,
    isActive: p.is_active,
    lineIds: lineIdsByProduct.get(p.id) ?? [],
    defaultLineIds: defaultLineIdsByProduct.get(p.id) ?? [],
    targetBphByLineId: targetBphByProduct.get(p.id),
  }));
}

export async function fetchAllCatalogsForAdmin(): Promise<{
  lines: ProductionLine[];
  products: ProductCatalogItem[];
  source: 'supabase' | 'local';
  error?: string;
}> {
  if (isSupabaseConfigured && supabase) {
    const primaryLinesRes = await supabase
      .from('production_lines')
      .select('id, code, name, is_active, default_bph')
      .order('code');
    const linesRes: {
      data: SupabaseLineRow[] | null;
      error: { message: string } | null;
    } =
      primaryLinesRes.error && primaryLinesRes.error.message.includes('default_bph')
        ? await supabase
            .from('production_lines')
            .select('id, code, name, is_active')
            .order('code')
        : primaryLinesRes;

    const productsRes = await supabase
      .from('products')
      .select('id, name, is_active')
      .order('name');

    const primaryRelationsRes = await supabase
      .from('line_products')
      .select('line_id, product_id, is_default, target_bph');
    const relationsRes: {
      data: SupabaseLineProductRow[] | null;
      error: { message: string } | null;
    } =
      primaryRelationsRes.error &&
      primaryRelationsRes.error.message.includes('target_bph')
        ? await supabase
            .from('line_products')
            .select('line_id, product_id, is_default')
        : primaryRelationsRes;

    if (linesRes.error) {
      return {
        lines: [],
        products: [],
        source: 'supabase',
        error: `No se pudieron cargar las líneas: ${linesRes.error.message}`,
      };
    }

    if (productsRes.error) {
      return {
        lines: ((linesRes.data ?? []) as SupabaseLineRow[]).map((l) => ({
          id: l.id,
          code: l.code,
          name: l.name,
          isActive: l.is_active,
          defaultBph:
            l.default_bph !== null && l.default_bph !== undefined
              ? Number(l.default_bph)
              : undefined,
        })),
        products: [],
        source: 'supabase',
        error: `No se pudo cargar la tabla de productos (verifica la migración SQL): ${productsRes.error.message}`,
      };
    }

    const lines: ProductionLine[] = ((linesRes.data ?? []) as SupabaseLineRow[]).map((l) => ({
      id: l.id,
      code: l.code,
      name: l.name,
      isActive: l.is_active,
      defaultBph:
        l.default_bph !== null && l.default_bph !== undefined
          ? Number(l.default_bph)
          : undefined,
    }));

    const relations =
      !relationsRes.error && relationsRes.data
        ? (relationsRes.data as SupabaseLineProductRow[])
        : [];

    const products = buildProductCatalogItems(
      (productsRes.data ?? []) as SupabaseProductRow[],
      relations,
    );

    return { lines, products, source: 'supabase' };
  }

  const local = readLocalCatalogs();
  return {
    lines: local.lines,
    products: local.products,
    source: 'local',
  };
}

export interface SaveLineInput {
  code: string;
  name: string;
  isActive?: boolean;
  defaultBph?: number;
}

export async function createProductionLine(input: SaveLineInput): Promise<ProductionLine> {
  const code = input.code.trim();
  const name = input.name.trim();

  if (!code) throw new Error('El código de la línea es obligatorio.');
  if (!name) throw new Error('El nombre de la línea es obligatorio.');

  if (isSupabaseConfigured && supabase) {
    const insertPayload: Record<string, unknown> = {
      code,
      name,
      is_active: input.isActive ?? true,
    };
    if (input.defaultBph !== undefined) {
      insertPayload.default_bph = input.defaultBph;
    }

    const primaryInsert = await supabase
      .from('production_lines')
      .insert(insertPayload)
      .select('id, code, name, is_active, default_bph')
      .single();

    let data: SupabaseLineRow | null = primaryInsert.data as SupabaseLineRow | null;
    let error: { message: string } | null = primaryInsert.error;

    if (error && error.message.includes('default_bph')) {
      delete insertPayload.default_bph;
      const fallback = await supabase
        .from('production_lines')
        .insert(insertPayload)
        .select('id, code, name, is_active')
        .single();
      data = fallback.data as SupabaseLineRow | null;
      error = fallback.error;
    }

    if (error || !data) {
      throw new Error(error?.message ?? 'No se pudo crear la línea de producción.');
    }

    const row = data as SupabaseLineRow;
    return {
      id: row.id,
      code: row.code,
      name: row.name,
      isActive: row.is_active,
      defaultBph:
        row.default_bph !== null && row.default_bph !== undefined
          ? Number(row.default_bph)
          : input.defaultBph,
    };
  }

  const store = readLocalCatalogs();
  if (store.lines.some((l) => l.code.toLowerCase() === code.toLowerCase())) {
    throw new Error(`Ya existe una línea con el código "${code}".`);
  }

  const created: ProductionLine = {
    id: `line-${code.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now().toString(36)}`,
    code,
    name,
    isActive: input.isActive ?? true,
    defaultBph: input.defaultBph,
  };
  writeLocalCatalogs({
    ...store,
    lines: [...store.lines, created].sort((a, b) => a.code.localeCompare(b.code)),
  });
  return created;
}

export async function updateProductionLine(
  id: string,
  input: SaveLineInput & { isActive: boolean },
): Promise<ProductionLine> {
  const code = input.code.trim();
  const name = input.name.trim();

  if (!code) throw new Error('El código de la línea es obligatorio.');
  if (!name) throw new Error('El nombre de la línea es obligatorio.');

  if (isSupabaseConfigured && supabase) {
    const updatePayload: Record<string, unknown> = {
      code,
      name,
      is_active: input.isActive,
      default_bph: input.defaultBph ?? null,
    };

    const primaryUpdate = await supabase
      .from('production_lines')
      .update(updatePayload)
      .eq('id', id)
      .select('id, code, name, is_active, default_bph')
      .single();

    let data: SupabaseLineRow | null = primaryUpdate.data as SupabaseLineRow | null;
    let error: { message: string } | null = primaryUpdate.error;

    if (error && error.message.includes('default_bph')) {
      delete updatePayload.default_bph;
      const fallback = await supabase
        .from('production_lines')
        .update(updatePayload)
        .eq('id', id)
        .select('id, code, name, is_active')
        .single();
      data = fallback.data as SupabaseLineRow | null;
      error = fallback.error;
    }

    if (error || !data) {
      throw new Error(error?.message ?? 'No se pudo actualizar la línea de producción.');
    }

    const row = data as SupabaseLineRow;
    return {
      id: row.id,
      code: row.code,
      name: row.name,
      isActive: row.is_active,
      defaultBph:
        row.default_bph !== null && row.default_bph !== undefined
          ? Number(row.default_bph)
          : input.defaultBph,
    };
  }

  const store = readLocalCatalogs();
  if (store.lines.some((l) => l.id !== id && l.code.toLowerCase() === code.toLowerCase())) {
    throw new Error(`Ya existe otra línea con el código "${code}".`);
  }

  const updated: ProductionLine = {
    id,
    code,
    name,
    isActive: input.isActive,
    defaultBph: input.defaultBph,
  };
  writeLocalCatalogs({
    ...store,
    lines: store.lines
      .map((l) => (l.id === id ? updated : l))
      .sort((a, b) => a.code.localeCompare(b.code)),
  });
  return updated;
}

export interface SaveProductInput {
  name: string;
  isActive?: boolean;
  lineIds: string[];
  defaultLineIds: string[];
  targetBphByLineId?: Record<string, number>;
}

export async function createProduct(input: SaveProductInput): Promise<ProductCatalogItem> {
  const name = input.name.trim();
  if (!name) throw new Error('El nombre del producto es obligatorio.');

  const uniqueLineIds = Array.from(new Set(input.lineIds));
  const defaultSet = new Set(input.defaultLineIds.filter((lid) => uniqueLineIds.includes(lid)));

  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from('products')
      .insert({
        name,
        is_active: input.isActive ?? true,
      })
      .select('id, name, is_active')
      .single();

    if (error || !data) {
      throw new Error(error?.message ?? 'No se pudo crear el producto.');
    }

    const row = data as SupabaseProductRow;
    if (uniqueLineIds.length > 0) {
      let { error: relErr } = await supabase.from('line_products').insert(
        uniqueLineIds.map((lineId) => ({
          line_id: lineId,
          product_id: row.id,
          is_default: defaultSet.has(lineId),
          target_bph: input.targetBphByLineId?.[lineId] ?? null,
        })),
      );
      if (relErr && relErr.message.includes('target_bph')) {
        const fallback = await supabase.from('line_products').insert(
          uniqueLineIds.map((lineId) => ({
            line_id: lineId,
            product_id: row.id,
            is_default: defaultSet.has(lineId),
          })),
        );
        relErr = fallback.error;
      }
      if (relErr) {
        throw new Error(`Producto creado, pero falló la asignación de líneas: ${relErr.message}`);
      }
    }

    return {
      id: row.id,
      name: row.name,
      isActive: row.is_active,
      lineIds: uniqueLineIds,
      defaultLineIds: Array.from(defaultSet),
      targetBphByLineId: input.targetBphByLineId,
    };
  }

  const store = readLocalCatalogs();
  if (store.products.some((p) => p.name.toLowerCase() === name.toLowerCase())) {
    throw new Error(`Ya existe un producto llamado "${name}".`);
  }

  const created: ProductCatalogItem = {
    id: `prod-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now().toString(36)}`,
    name,
    isActive: input.isActive ?? true,
    lineIds: uniqueLineIds,
    defaultLineIds: Array.from(defaultSet),
    targetBphByLineId: input.targetBphByLineId,
  };

  writeLocalCatalogs({
    ...store,
    products: [...store.products, created].sort((a, b) => a.name.localeCompare(b.name)),
  });
  return created;
}

export async function updateProduct(
  id: string,
  input: SaveProductInput & { isActive: boolean },
): Promise<ProductCatalogItem> {
  const name = input.name.trim();
  if (!name) throw new Error('El nombre del producto es obligatorio.');

  const uniqueLineIds = Array.from(new Set(input.lineIds));
  const defaultSet = new Set(input.defaultLineIds.filter((lid) => uniqueLineIds.includes(lid)));

  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from('products')
      .update({
        name,
        is_active: input.isActive,
      })
      .eq('id', id)
      .select('id, name, is_active')
      .single();

    if (error || !data) {
      throw new Error(error?.message ?? 'No se pudo actualizar el producto.');
    }

    // Sincronizar relaciones line_products
    const { error: delErr } = await supabase
      .from('line_products')
      .delete()
      .eq('product_id', id);

    if (delErr) {
      throw new Error(`Producto actualizado, pero falló limpiar líneas previas: ${delErr.message}`);
    }

    if (uniqueLineIds.length > 0) {
      let { error: insErr } = await supabase.from('line_products').insert(
        uniqueLineIds.map((lineId) => ({
          line_id: lineId,
          product_id: id,
          is_default: defaultSet.has(lineId),
          target_bph: input.targetBphByLineId?.[lineId] ?? null,
        })),
      );
      if (insErr && insErr.message.includes('target_bph')) {
        const fallback = await supabase.from('line_products').insert(
          uniqueLineIds.map((lineId) => ({
            line_id: lineId,
            product_id: id,
            is_default: defaultSet.has(lineId),
          })),
        );
        insErr = fallback.error;
      }
      if (insErr) {
        throw new Error(`Producto actualizado, pero falló asignar líneas: ${insErr.message}`);
      }
    }

    const row = data as SupabaseProductRow;
    return {
      id: row.id,
      name: row.name,
      isActive: row.is_active,
      lineIds: uniqueLineIds,
      defaultLineIds: Array.from(defaultSet),
      targetBphByLineId: input.targetBphByLineId,
    };
  }

  const store = readLocalCatalogs();
  if (store.products.some((p) => p.id !== id && p.name.toLowerCase() === name.toLowerCase())) {
    throw new Error(`Ya existe otro producto llamado "${name}".`);
  }

  const updated: ProductCatalogItem = {
    id,
    name,
    isActive: input.isActive,
    lineIds: uniqueLineIds,
    defaultLineIds: Array.from(defaultSet),
    targetBphByLineId: input.targetBphByLineId,
  };

  writeLocalCatalogs({
    ...store,
    products: store.products
      .map((p) => (p.id === id ? updated : p))
      .sort((a, b) => a.name.localeCompare(b.name)),
  });
  return updated;
}

export async function deleteProductionLine(id: string): Promise<void> {
  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase.from('production_lines').delete().eq('id', id);
    if (error) {
      throw new Error(error.message ?? 'No se pudo eliminar la línea de producción.');
    }
    return;
  }

  const store = readLocalCatalogs();
  writeLocalCatalogs({
    lines: store.lines.filter((l) => l.id !== id),
    products: store.products.map((p) => ({
      ...p,
      lineIds: p.lineIds.filter((lid) => lid !== id),
      defaultLineIds: p.defaultLineIds.filter((lid) => lid !== id),
    })),
  });
}

export async function deleteProduct(id: string): Promise<void> {
  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase.from('products').delete().eq('id', id);
    if (error) {
      throw new Error(error.message ?? 'No se pudo eliminar el producto.');
    }
    return;
  }

  const store = readLocalCatalogs();
  writeLocalCatalogs({
    ...store,
    products: store.products.filter((p) => p.id !== id),
  });
}
