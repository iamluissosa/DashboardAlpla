import { useState } from 'react';
import { Clock, ShieldCheck, Users, Wrench } from 'lucide-react';
import type { OperatorProfile } from '../types/alpla';

interface OperatorsTableProps {
  operators: OperatorProfile[];
}

type RoleFilter = 'all' | 'operadores' | 'soporte';

function getRoleBadgeStyle(role: OperatorProfile['role']): string {
  switch (role) {
    case 'operador':
      return 'bg-sky-500/15 text-sky-300 border-sky-500/30';
    case 'electronico':
      return 'bg-amber-500/15 text-amber-300 border-amber-500/30';
    case 'electromecanico_supervisor':
    case 'supervisor':
      return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30';
    default:
      return 'bg-slate-700/40 text-slate-300 border-slate-700';
  }
}

export function OperatorsTable({ operators }: OperatorsTableProps) {
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('all');

  const filteredOperators = operators.filter((op) => {
    if (roleFilter === 'operadores') return op.role === 'operador';
    if (roleFilter === 'soporte') return op.role !== 'operador';
    return true;
  });

  return (
    <section className="rounded-xl border border-slate-800 bg-slate-900/80 p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-sky-500/30 bg-sky-500/10 text-sky-400">
            <Users className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-white">
              Operadores, Electrónico y Supervisor
            </h2>
            <p className="text-xs text-slate-400">
              Operadores en 4to grupo (2 días de día · 2 días de noche · 4 días de descanso) y soporte Lunes a Viernes
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-950 p-1 text-xs">
          {(
            [
              { id: 'all', label: 'Todos' },
              { id: 'operadores', label: 'Operadores' },
              { id: 'soporte', label: 'Electrónico / Supervisor' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setRoleFilter(tab.id)}
              className={`rounded-md px-2.5 py-1 font-medium transition ${
                roleFilter === tab.id
                  ? 'bg-sky-500/20 text-sky-300'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[720px] border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-slate-800 text-xs uppercase tracking-wider text-slate-400">
              <th className="py-3 pr-4 font-medium">Nombre</th>
              <th className="py-3 pr-4 font-medium">Grupo</th>
              <th className="py-3 pr-4 font-medium">Cargo</th>
              <th className="py-3 pr-4 font-medium">Horario de Turno</th>
              <th className="py-3 font-medium">Esquema / Rotación</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70">
            {filteredOperators.length === 0 ? (
              <tr>
                <td colSpan={5} className="py-8 text-center text-slate-400">
                  No hay personal registrado para el filtro seleccionado.
                </td>
              </tr>
            ) : (
              filteredOperators.map((op) => (
                <tr key={op.id} className="transition-colors hover:bg-slate-800/30">
                  <td className="py-3 pr-4 font-medium text-white">{op.fullName}</td>
                  <td className="py-3 pr-4">
                    {op.workGroup ? (
                      <span className="inline-flex items-center rounded-md border border-indigo-500/30 bg-indigo-500/15 px-2.5 py-0.5 text-xs font-semibold text-indigo-300">
                        {op.workGroup}
                      </span>
                    ) : (
                      <span className="inline-flex items-center rounded-md border border-slate-700 bg-slate-800/70 px-2.5 py-0.5 text-xs font-medium text-slate-300">
                        Turno Fijo
                      </span>
                    )}
                  </td>
                  <td className="py-3 pr-4">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${getRoleBadgeStyle(
                        op.role,
                      )}`}
                    >
                      {op.role === 'electromecanico_supervisor' || op.role === 'supervisor' ? (
                        <ShieldCheck className="h-3.5 w-3.5" />
                      ) : op.role === 'electronico' ? (
                        <Wrench className="h-3.5 w-3.5" />
                      ) : null}
                      {op.roleLabel}
                    </span>
                  </td>
                  <td className="py-3 pr-4 text-xs text-slate-200">
                    <span className="inline-flex items-center gap-1.5">
                      <Clock className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                      {op.shiftSchedule}
                    </span>
                  </td>
                  <td className="py-3 text-xs text-slate-300">{op.rotationPattern}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
