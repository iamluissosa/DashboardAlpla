import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  formatModuleHash,
  getVisibleNavModules,
  parseModuleFromHash,
} from './navigation.ts';

describe('navigation', () => {
  it('resuelve el módulo correcto desde el hash URL y usa resumen como fallback', () => {
    assert.equal(parseModuleFromHash('#/motores'), 'motores');
    assert.equal(parseModuleFromHash('#/comparativas'), 'comparativas');
    assert.equal(parseModuleFromHash('#/kpis'), 'kpis');
    assert.equal(parseModuleFromHash('#/operacion'), 'operacion');
    assert.equal(parseModuleFromHash('#/captura'), 'captura');
    assert.equal(parseModuleFromHash('#/mantenimiento'), 'mantenimiento');
    assert.equal(parseModuleFromHash('#/personal'), 'personal');
    assert.equal(parseModuleFromHash('#/auditoria'), 'auditoria');
    assert.equal(parseModuleFromHash(''), 'resumen');
    assert.equal(parseModuleFromHash('#/desconocido'), 'resumen');
  });

  it('formatea correctamente el hash del módulo', () => {
    assert.equal(formatModuleHash('motores'), '#/motores');
    assert.equal(formatModuleHash('resumen'), '#/resumen');
  });

  it('filtra módulos visibles según permisos de usuario', () => {
    assert.equal(getVisibleNavModules(null).length, 0);
    assert.equal(
      getVisibleNavModules({
        canView: false,
        canUpload: false,
        canEdit: false,
        canDelete: false,
        isAdmin: false,
      }).length,
      0,
    );
    assert.equal(
      getVisibleNavModules({
        canView: true,
        canUpload: false,
        canEdit: false,
        canDelete: false,
        isAdmin: false,
      }).length,
      7,
    );
    assert.equal(
      getVisibleNavModules({
        canView: true,
        canUpload: true,
        canEdit: false,
        canDelete: false,
        isAdmin: false,
      }).some((m) => m.id === 'captura'),
      true,
    );
  });
});
