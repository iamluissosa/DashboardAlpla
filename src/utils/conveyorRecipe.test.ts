import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { ConveyorRecipe } from '../types/alpla.ts';
import {
  buildConveyorRecipeCsv,
  buildEmptyRecipeRows,
  cloneRecipeInput,
  countFilledRecipeRows,
  DEFAULT_RECIPE_MOTOR_COUNT,
  normalizeRecipeRows,
  validateConveyorRecipe,
} from './conveyorRecipe.ts';

describe('conveyorRecipe', () => {
  it('genera 32 filas vacías por defecto replicando formato de Línea 08', () => {
    const rows = buildEmptyRecipeRows();
    assert.equal(rows.length, DEFAULT_RECIPE_MOTOR_COUNT);
    assert.equal(rows[0].motorNumber, 1);
    assert.equal(rows[31].motorNumber, 32);
  });

  it('normaliza preservando valores existentes y ordenando por motorNumber', () => {
    const rows = normalizeRecipeRows(
      [
        { motorNumber: 15, hmiVr: 42.0, hmiVMinus: 58.0 },
        { motorNumber: 11, hmiVr: 49.4, hmiVMinus: 56.0 },
      ],
      32,
    );
    assert.equal(rows.length, 32);
    assert.equal(rows[10].hmiVr, 49.4);
    assert.equal(rows[10].hmiVMinus, 56.0);
    assert.equal(rows[14].hmiVr, 42.0);
    assert.equal(rows[14].hmiVMinus, 58.0);
    assert.equal(countFilledRecipeRows(rows), 2);
  });

  it('valida campos obligatorios y rechaza valores negativos', () => {
    const invalid = validateConveyorRecipe({
      lineId: '',
      productId: 'prod-1',
      recipeDate: 'fecha-mala',
      effectivePeriod: '',
      status: 'activa',
      motorCount: 32,
      targetBph: -10,
      rows: [{ motorNumber: 1, hmiVr: -5 }],
    });
    assert.equal(invalid.valid, false);
    assert.ok(invalid.errors.length >= 4);
  });

  it('clona receta a otra línea/producto y exporta CSV con encabezados de planta', () => {
    const base: ConveyorRecipe = {
      id: 'rec-1',
      lineId: 'line-08',
      lineCode: '08',
      lineName: 'Línea 08',
      productId: 'prod-coca-cola-2l',
      productName: 'Coca-Cola 2 Lts',
      referenceName: 'Receta Dicerna',
      recipeDate: '2026-10-02',
      shift: 'diurno',
      effectivePeriod: '02/10/26',
      status: 'activa',
      motorCount: 32,
      targetBph: 12000,
      rows: normalizeRecipeRows(
        [
          { motorNumber: 11, hmiVr: 49.4, hmiVMinus: 56.0 },
          { motorNumber: 23, hmiVr: 49.7, hmiVMinus: 54.0 },
        ],
        32,
      ),
    };

    const cloned = cloneRecipeInput(base, {
      lineId: 'line-07',
      productId: 'prod-fanta-2l',
      status: 'borrador',
    });
    assert.equal(cloned.lineId, 'line-07');
    assert.equal(cloned.productId, 'prod-fanta-2l');
    assert.equal(cloned.status, 'borrador');
    assert.equal(cloned.rows[10].hmiVr, 49.4);

    const csv = buildConveyorRecipeCsv(base);
    assert.ok(csv.includes('ALPLA de Venezuela - RECETAS TRANSPORTADOR'));
    assert.ok(csv.includes('MOTOR,VR,V-,V+,V++,LOGICA,T1,T2,T3,T4'));
    assert.ok(csv.includes('11,49.4,56'));
  });
});
