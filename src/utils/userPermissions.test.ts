import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  detectPermissionPreset,
  getAccessSummaryLabel,
  hasUserPermission,
  normalizePermissions,
  PRESET_PERMISSIONS,
  validateCreateUserInput,
} from './userPermissions.ts';

describe('userPermissions', () => {
  it('normaliza permisos de administrador habilitando todos los permisos operativos', () => {
    const normalized = normalizePermissions({
      canView: false,
      canUpload: false,
      canEdit: false,
      canDelete: false,
      isAdmin: true,
    });

    assert.deepEqual(normalized, {
      canView: true,
      canUpload: true,
      canEdit: true,
      canDelete: true,
      isAdmin: true,
    });
  });

  it('habilita automáticamente visualizar cuando se asigna cargar, modificar o eliminar', () => {
    const normalized = normalizePermissions({
      canView: false,
      canUpload: true,
      canEdit: false,
      canDelete: false,
      isAdmin: false,
    });

    assert.equal(normalized.canView, true);
    assert.equal(normalized.canUpload, true);
    assert.equal(normalized.canEdit, false);
    assert.equal(normalized.canDelete, false);
  });

  it('detecta presets conocidos y custom para combinaciones personalizadas', () => {
    assert.equal(detectPermissionPreset(PRESET_PERMISSIONS.viewer.permissions), 'viewer');
    assert.equal(detectPermissionPreset(PRESET_PERMISSIONS.editor.permissions), 'editor');
    assert.equal(detectPermissionPreset(PRESET_PERMISSIONS.admin.permissions), 'admin');

    const custom = detectPermissionPreset({
      canView: true,
      canUpload: false,
      canEdit: false,
      canDelete: true,
      isAdmin: false,
    });
    assert.equal(custom, 'custom');
    assert.equal(
      getAccessSummaryLabel({
        canView: true,
        canUpload: false,
        canEdit: false,
        canDelete: true,
        isAdmin: false,
      }),
      'Ver · Eliminar',
    );
  });

  it('bloquea todos los permisos cuando el usuario está inactivo', () => {
    const inactiveAdmin = {
      canView: true,
      canUpload: true,
      canEdit: true,
      canDelete: true,
      isAdmin: true,
      isActive: false,
    };

    assert.equal(hasUserPermission(inactiveAdmin, 'canView'), false);
    assert.equal(hasUserPermission(inactiveAdmin, 'canUpload'), false);
    assert.equal(hasUserPermission(inactiveAdmin, 'isAdmin'), false);
  });

  it('valida correctamente el formulario de creación de usuario', () => {
    assert.equal(
      validateCreateUserInput({
        fullName: '',
        email: 'operador@alpla.com',
        password: 'password123',
        canView: true,
        canUpload: false,
        canEdit: false,
        canDelete: false,
        isAdmin: false,
      }),
      'El nombre completo del usuario es obligatorio.',
    );

    assert.equal(
      validateCreateUserInput({
        fullName: 'Juan Pérez',
        email: 'correo-invalido',
        password: 'password123',
        canView: true,
        canUpload: false,
        canEdit: false,
        canDelete: false,
        isAdmin: false,
      }),
      'Ingresa un correo electrónico válido.',
    );

    assert.equal(
      validateCreateUserInput({
        fullName: 'Juan Pérez',
        email: 'juan@alpla.com',
        password: '123',
        canView: true,
        canUpload: false,
        canEdit: false,
        canDelete: false,
        isAdmin: false,
      }),
      'La contraseña debe tener al menos 6 caracteres.',
    );

    assert.equal(
      validateCreateUserInput({
        fullName: 'Juan Pérez',
        email: 'juan@alpla.com',
        password: 'password123',
        canView: true,
        canUpload: true,
        canEdit: false,
        canDelete: false,
        isAdmin: false,
      }),
      null,
    );
  });
});
