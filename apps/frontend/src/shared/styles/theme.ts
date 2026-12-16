/**
 * Preset propio sobre Aura (ADR-07): ÚNICO lugar donde se eligen los colores de marca.
 * Así se adaptaría la app al sistema de diseño del cliente: cambiando tokens, no componentes.
 *
 * Capas de color:
 *   1. Paleta (primitivos de Aura: blue.50…950, red.50…950, …) → aquí se elige qué paleta cumple cada rol.
 *   2. Preset de PrimeVue → publica variables CSS (--p-primary-color, --p-red-700, --p-surface-900…).
 *   3. Tokens semánticos de la app (tokens.css: --color-text, --color-danger…) → se alimentan de la capa 2.
 *   Los componentes solo usan la capa 3.
 *
 * Para cambiar la marca basta con cambiar BRAND. Después, correr las e2e de accesibilidad:
 * axe vuelve a medir el contraste de la nueva paleta en navegadores reales.
 *
 * Contraste verificado (WCAG 1.4.3 / 1.4.11):
 * - blanco sobre primary.600 (#2563eb) = 5.2:1 ✔ (texto normal ≥ 4.5:1)
 * - Aura usa por defecto primary.500 para botones; con varias paletas (p. ej. emerald.500)
 *   el texto blanco NO alcanza 4.5:1. Por eso se fija 600 como color de acción.
 * - axe en Playwright detectó contraste insuficiente en dos tokens de Aura: texto de
 *   SelectButton no seleccionado (surface.500 sobre surface.100) y botones "danger"
 *   (red.500 sobre blanco = 3.8:1). Se corrigen abajo.
 */
import { definePreset } from '@primeuix/themes';
import Aura from '@primeuix/themes/aura';

/** Paleta de marca. Opciones de Aura: blue, indigo, violet, emerald, teal, sky, cyan, orange, rose… */
export const BRAND = 'blue';
/** Paleta para acciones destructivas. tokens.css usa la misma (--p-red-*): si cambia, actualizar ambos. */
export const DANGER = 'red';

const SHADES = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950] as const;
const palette = (name: string) =>
  Object.fromEntries(SHADES.map((shade) => [shade, `{${name}.${shade}}`]));

export const AppPreset = definePreset(Aura, {
  semantic: {
    primary: palette(BRAND),
    focusRing: {
      width: '3px',
      style: 'solid',
      color: '{primary.700}',
      offset: '2px',
    },
    colorScheme: {
      light: {
        primary: {
          color: '{primary.600}',
          contrastColor: '#ffffff',
          hoverColor: '{primary.700}',
          activeColor: '{primary.800}',
        },
      },
    },
  },
  components: {
    togglebutton: {
      colorScheme: {
        light: {
          root: { color: '{surface.700}', hoverColor: '{surface.900}' },
          icon: { color: '{surface.700}', hoverColor: '{surface.900}' },
        },
      },
    },
    button: {
      colorScheme: {
        light: {
          root: {
            danger: {
              background: `{${DANGER}.700}`,
              hoverBackground: `{${DANGER}.800}`,
              activeBackground: `{${DANGER}.900}`,
              borderColor: `{${DANGER}.700}`,
              hoverBorderColor: `{${DANGER}.800}`,
              activeBorderColor: `{${DANGER}.900}`,
            },
          },
          text: { danger: { color: `{${DANGER}.700}` } },
          outlined: { danger: { color: `{${DANGER}.700}`, borderColor: `{${DANGER}.300}` } },
        },
      },
    },
  },
});
