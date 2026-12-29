# DESIGN.md — Alpla Planta · Precision Carbon

Sistema de diseño oficial del Dashboard Operativo de Líneas y Mantenimiento (**Operate Mode**). Inspirado en la precisión de herramientas modernas de ingeniería (Linear, Vercel, Grafana Next).

## 1. Principios de Diseño

1. **Claridad operativa primero:** Todo elemento visual ayuda a leer el estado de planta en menos de 3 segundos. Cero ornamentación gratuita, cero gradientes "AI", cero ruido cromático.
2. **El color es una señal, no decoración:** Base acromática neutra (grafito en modo oscuro, papel técnico en modo claro) con **un único acento de marca (Azul acero)**. Verde, ámbar y carmesí se reservan estrictamente para estados operativos.
3. **Elevación por tono y línea fina:** Las tarjetas usan superficies sólidas escalonadas (`surface-0` → `surface-1` → `surface-2`) y bordes `1px` sutiles en lugar de sombras pesadas o `backdrop-blur` sobre listas en scroll.
4. **Precisión numérica:** Todas las cifras, KPIs, porcentajes, tiempos (MTTR/MTBF) y códigos de línea/motor usan `font-mono` con `font-variant-numeric: tabular-nums`.
5. **Movimiento con propósito:** Curvas rápidas `ease-out` / `cubic-bezier(0.22, 1, 0.36, 1)`. Sin animaciones lentas en acciones repetitivas. Respuesta táctil `scale(0.98)` en pulsación. Soporte estricto para `prefers-reduced-motion`.

## 2. Arquitectura de Tokens (3 Capas)

### Modo Oscuro (Precision Carbon)
- `--surface-canvas`: `#090A0D` (grafito profundo, nunca negro puro `#000`)
- `--surface-sidebar`: `#0C0E12`
- `--surface-header`: `rgba(12, 14, 18, 0.86)` (único punto con `backdrop-blur`)
- `--surface-card`: `#11141B`
- `--surface-card-strong`: `#151922`
- `--surface-elevated`: `#181C26`
- `--surface-muted`: `#1A1F2B`
- `--surface-subtle`: `#131720`
- `--surface-hover`: `#1F2533`
- `--border-subtle`: `rgba(255, 255, 255, 0.08)`
- `--border-strong`: `rgba(255, 255, 255, 0.16)`
- `--text-primary`: `#F4F6FA`
- `--text-secondary`: `#C5CBD6`
- `--text-muted`: `#8A93A5`

### Modo Claro (Technical Paper)
- `--surface-canvas`: `#F4F6F9`
- `--surface-sidebar`: `#FFFFFF`
- `--surface-header`: `rgba(255, 255, 255, 0.88)`
- `--surface-card`: `#FFFFFF`
- `--surface-card-strong`: `#FFFFFF`
- `--surface-elevated`: `#FFFFFF`
- `--surface-muted`: `#ECEFF4`
- `--surface-subtle`: `#F7F9FC`
- `--surface-hover`: `#E6EAF1`
- `--border-subtle`: `rgba(15, 23, 42, 0.08)`
- `--border-strong`: `rgba(15, 23, 42, 0.16)`
- `--text-primary`: `#0F141C`
- `--text-secondary`: `#3E4756`
- `--text-muted`: `#636D80`

### Acento Único — Azul Acero
| Token | Modo Claro | Modo Oscuro | Uso |
| :--- | :--- | :--- | :--- |
| `--accent` | `#2563EB` | `#5B9BFF` | Navegación activa, CTA primario, enlaces, foco |
| `--accent-hover` | `#1D4ED8` | `#7FB2FF` | Hover de acciones primarias |
| `--accent-soft` | `rgba(37, 99, 235, 0.09)` | `rgba(91, 155, 255, 0.12)` | Fondos activos, badges neutros |
| `--accent-border` | `rgba(37, 99, 235, 0.28)` | `rgba(91, 155, 255, 0.30)` | Bordes activos |
| `--accent-fg` | `#FFFFFF` | `#061124` | Texto sobre botón primario sólido |

### Estados Semánticos (Estrictos)
- **Operativo / En meta:** `--status-ok` (`#059669` claro / `#34D399` oscuro)
- **Atención / Preventivo:** `--status-warn` (`#D97706` claro / `#FBBF24` oscuro)
- **Crítico / Parada grave:** `--status-danger` (`#DC2626` claro / `#F87171` oscuro)
- **Información / Técnico:** `--status-info` (`#2563EB` claro / `#5B9BFF` oscuro)

### Paleta de Visualización de Datos
- `--chart-1`: Azul acero (`var(--accent)`)
- `--chart-2`: Esmeralda operativo (`var(--status-ok)`)
- `--chart-3`: Ámbar industrial (`var(--status-warn)`)
- `--chart-4`: Carmesí falla (`var(--status-danger)`)
- `--chart-5`: Pizarra neutra (`#64748B` claro / `#94A3B8` oscuro)
- `--chart-track`: `var(--surface-muted)`
- `--chart-grid`: `var(--border-subtle)`

## 3. Tipografía
- **UI / Display:** `Geist` (respaldo: `Plus Jakarta Sans`, `system-ui`)
- **Datos / Código / IDs:** `Geist Mono` (respaldo: `JetBrains Mono`, `ui-monospace`) con `tabular-nums`
- **Tracking:** `-0.025em` en títulos grandes (`>=24px`), `-0.015em` en encabezados de sección, `0` en cuerpo.
- **Capitalización:** Sentence case en encabezados y etiquetas (evitar `ALL CAPS` excesivo).

## 4. Radios Concéntricos y Espaciado
- Contenedor / tarjeta externa: `rounded-2xl` (`16px`)
- Tarjeta interna / control principal: `rounded-xl` (`12px`)
- Input / botón compacto / badge: `rounded-lg` (`8px`)
- Modales: `rounded-2xl` (`16px`) con padding interno `p-5`/`p-6`
- Máximo ancho de contenido: `max-w-[1440px]`

## 5. Capas Z-Index
- `--z-sticky`: `20` (header, nav móvil)
- `--z-dropdown`: `30` (popovers, selectores)
- `--z-modal`: `50` (modales y confirmaciones)

## 6. Reglas de Rendimiento
- **NO** aplicar `backdrop-filter` a tarjetas, filas de tabla ni contenedores en scroll.
- Animar exclusivamente `transform`, `opacity` y `stroke-dashoffset`.
- Respetar `@media (prefers-reduced-motion: reduce)`.
