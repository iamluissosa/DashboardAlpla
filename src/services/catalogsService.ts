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

  for (const rel of relations) {
    const list = lineIdsByProduct.get(rel.product_id) ?? [];
    list.push(rel.line_id);
    lineIdsByProduct.set(rel.product_id, list);

    if (rel.is_default) {
      const defList = defaultLineIdsByProduct.get(rel.product_id) ?? [];
      defList.push(rel.line_id);
      defaultLineIdsByProduct.set(rel.product_id, defList);
    }
  }

  return rawProducts.map((p) => ({
    id: p.id,
    name: p.name,
    isActive: p.is_active,
    lineIds: lineIdsByProduct.get(p.id) ?? [],
    defaultLineIds: defaultLineIdsByProduct.get(p.id) ?? [],
  }));
}

export async function fetchAllCatalogsForAdmin(): Promise<{
  lines: ProductionLine[];
  products: ProductCatalogItem[];
  source: 'supabase' | 'local';
  error?: string;
}> {
  if (isSupabaseConfigured && supabase) {
    const [linesRes, productsRes, relationsRes] = await Promise.all([
      supabase.from('production_lines').select('id, code, name, is_active').order('code'),
      supabase.from('products').select('id, name, is_active').order('name'),
      supabase.from('line_products').select('line_id, product_id, is_default'),
    ]);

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
}

export async function createProductionLine(input: SaveLineInput): Promise<ProductionLine> {
  const code = input.code.trim();
  const name = input.name.trim();

  if (!code) throw new Error('El código de la línea es obligatorio.');
  if (!name) throw new Error('El nombre de la línea es obligatorio.');

  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
      .from('production_lines')
      .insert({
        code,
        name,
        is_active: input.isActive ?? true,
      })
      .select('id, code, name, is_active')
      .single();

    if (error || !data) {
      throw new Error(error?.message ?? 'No se pudo crear la línea de producción.');
    }

    const row = data as SupabaseLineRow;
    return {
      id: row.id,
      code: row.code,
      name: row.name,
      isActive: row.is_active,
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
    const { data, error } = await supabase
      .from('production_lines')
      .update({
        code,
        name,
        is_active: input.isActive,
      })
      .eq('id', id)
      .select('id, code, name, is_active')
      .single();

    if (error || !data) {
      throw new Error(error?.message ?? 'No se pudo actualizar la línea de producción.');
    }

    const row = data as SupabaseLineRow;
    return {
      id: row.id,
      code: row.code,
      name: row.name,
      isActive: row.is_active,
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
      const { error: relErr } = await supabase.from('line_products').insert(
        uniqueLineIds.map((lineId) => ({
          line_id: lineId,
          product_id: row.id,
          is_default: defaultSet.has(lineId),
        })),
      );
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
      const { error: insErr } = await supabase.from('line_products').insert(
        uniqueLineIds.map((lineId) => ({
          line_id: lineId,
          product_id: id,
          is_default: defaultSet.has(lineId),
        })),
      );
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
