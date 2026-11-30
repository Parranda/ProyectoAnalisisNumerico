/**
 * Componente reutilizable de gráficas de convergencia con Chart.js.
 * Gestiona chart.destroy() antes de redibujar, 0 puntos graficables,
 * alternancia lineal/logarítmica con Math.max(error, 1e-16), aviso por error cero
 * y alineación multiserie con relleno null y spanGaps: false.
 */

import { cleanZero, isRealFiniteNumber, formatMetric } from '../utils.js';

export const LOG_FLOOR = 1e-16;

const DEFAULT_PALETTE = [
  { border: '#1d4ed8', fill: 'rgba(29, 78, 216, 0.12)' },
  { border: '#0f766e', fill: 'rgba(15, 118, 110, 0.12)' },
  { border: '#b45309', fill: 'rgba(180, 83, 9, 0.12)' }
];

/** @type {WeakMap<HTMLCanvasElement, any>} */
const chartInstances = new WeakMap();

/**
 * Formatea etiquetas numéricas compactas para el eje vertical evitando "-0".
 * @param {unknown} rawVal
 * @returns {string}
 */
function formatAxisTick(rawVal) {
  if (typeof rawVal !== 'number' || !Number.isFinite(rawVal)) {
    return '';
  }
  const val = cleanZero(rawVal);
  if (val === 0) {
    return '0';
  }
  const abs = Math.abs(val);
  if (abs >= 1e-3 && abs < 1e4) {
    return String(cleanZero(Number(val.toPrecision(3))));
  }
  return val.toExponential(1);
}

/**
 * Destruye de forma segura cualquier instancia previa de Chart.js asociada a un canvas.
 * @param {HTMLCanvasElement | null | undefined} canvas
 */
export function destroyConvergenceChart(canvas) {
  if (!canvas) {
    return;
  }

  const tracked = chartInstances.get(canvas);
  if (tracked && typeof tracked.destroy === 'function') {
    tracked.destroy();
    chartInstances.delete(canvas);
  }

  if (typeof window !== 'undefined' && window.Chart && typeof window.Chart.getChart === 'function') {
    const existing = window.Chart.getChart(canvas);
    if (existing && typeof existing.destroy === 'function') {
      existing.destroy();
    }
  }
}

/**
 * Actualiza el texto del botón de alternancia de escala según la escala activa.
 * @param {HTMLButtonElement | null | undefined} btn
 * @param {'linear' | 'logarithmic'} scale
 */
export function updateScaleToggleLabel(btn, scale) {
  if (!btn) {
    return;
  }
  btn.textContent =
    scale === 'logarithmic' ? 'Cambiar a escala lineal' : 'Cambiar a escala logarítmica';
}

/**
 * Renderiza una gráfica de convergencia de una o múltiples series desde k = 1.
 *
 * @param {{
 *   canvas: HTMLCanvasElement,
 *   wrapper?: HTMLElement | null,
 *   noticeEl?: HTMLElement | null,
 *   emptyMessageEl?: HTMLElement | null,
 *   scaleToggleBtn?: HTMLButtonElement | null
 * }} elements Elementos DOM asociados a la tarjeta de la gráfica.
 * @param {{
 *   series: Array<{
 *     label: string,
 *     values: Array<number | null | undefined>,
 *     borderColor?: string,
 *     backgroundColor?: string,
 *     borderDash?: number[]
 *   }>,
 *   scale?: 'linear' | 'logarithmic',
 *   yAxisLabel?: string,
 *   emptyMessage?: string
 * }} config Configuración de series y escala.
 * @returns {any | null} Instancia de Chart creada o null si no hay puntos graficables.
 */
export function renderConvergenceChart(elements, config) {
  const {
    canvas,
    wrapper = null,
    noticeEl = null,
    emptyMessageEl = null,
    scaleToggleBtn = null
  } = elements ?? {};

  const {
    series = [],
    scale = 'linear',
    yAxisLabel = 'Error',
    emptyMessage = 'No hay puntos graficables desde k = 1 (no se completó ninguna iteración válida).'
  } = config ?? {};

  if (!canvas) {
    return null;
  }

  const activeScale = scale === 'logarithmic' ? 'logarithmic' : 'linear';
  destroyConvergenceChart(canvas);
  updateScaleToggleLabel(scaleToggleBtn, activeScale);

  if (typeof window === 'undefined' || !window.Chart) {
    canvas.hidden = true;
    if (wrapper) {
      wrapper.hidden = true;
    }
    if (noticeEl) {
      noticeEl.hidden = true;
      noticeEl.textContent = '';
    }
    if (scaleToggleBtn) {
      scaleToggleBtn.hidden = true;
    }
    if (emptyMessageEl) {
      emptyMessageEl.textContent =
        'La librería Chart.js no está disponible en este momento para mostrar la gráfica.';
      emptyMessageEl.hidden = false;
    }
    return null;
  }

  let maxLen = 0;
  let hasPlottablePoints = false;

  series.forEach((s) => {
    if (Array.isArray(s.values)) {
      if (s.values.length > maxLen) {
        maxLen = s.values.length;
      }
      for (let i = 0; i < s.values.length; i += 1) {
        if (isRealFiniteNumber(s.values[i])) {
          hasPlottablePoints = true;
        }
      }
    }
  });

  if (maxLen === 0 || !hasPlottablePoints) {
    canvas.hidden = true;
    if (wrapper) {
      wrapper.hidden = true;
    }
    if (noticeEl) {
      noticeEl.hidden = true;
      noticeEl.textContent = '';
    }
    if (scaleToggleBtn) {
      scaleToggleBtn.hidden = true;
    }
    if (emptyMessageEl) {
      emptyMessageEl.textContent = emptyMessage;
      emptyMessageEl.hidden = false;
    }
    return null;
  }

  if (emptyMessageEl) {
    emptyMessageEl.hidden = true;
    emptyMessageEl.textContent = '';
  }
  if (wrapper) {
    wrapper.hidden = false;
  }
  canvas.hidden = false;
  if (scaleToggleBtn) {
    scaleToggleBtn.hidden = false;
  }

  const labels = Array.from({ length: maxLen }, (_, idx) => String(idx + 1));
  let hadZeroValue = false;
  let hadSubFloorValue = false;

  const datasets = series.map((s, sIdx) => {
    const palette = DEFAULT_PALETTE[sIdx % DEFAULT_PALETTE.length];
    const rawAligned = new Array(maxLen).fill(null);
    const plottedData = new Array(maxLen).fill(null);

    for (let i = 0; i < maxLen; i += 1) {
      const candidate = s.values?.[i];
      if (!isRealFiniteNumber(candidate)) {
        rawAligned[i] = null;
        plottedData[i] = null;
        continue;
      }

      const cleaned = cleanZero(candidate);
      rawAligned[i] = cleaned;

      if (activeScale === 'logarithmic') {
        if (cleaned <= 0) {
          hadZeroValue = true;
        } else if (cleaned < LOG_FLOOR) {
          hadSubFloorValue = true;
        }
        plottedData[i] = Math.max(cleaned, LOG_FLOOR);
      } else {
        plottedData[i] = cleaned;
      }
    }

    return {
      label: s.label,
      data: plottedData,
      rawValues: rawAligned,
      borderColor: s.borderColor ?? palette.border,
      backgroundColor: s.backgroundColor ?? palette.fill,
      borderDash: s.borderDash ?? [],
      borderWidth: 2.25,
      pointRadius: maxLen === 1 ? 5 : maxLen > 45 ? 2.2 : 3.5,
      pointHoverRadius: 5.5,
      tension: 0.14,
      spanGaps: false
    };
  });

  if (noticeEl) {
    if (activeScale === 'logarithmic' && hadZeroValue) {
      noticeEl.textContent =
        'Aviso: el error alcanzó exactamente 0 en al menos una iteración; en escala logarítmica se representa acotado a 10⁻¹⁶ (Math.max(error, 1e-16)).';
      noticeEl.hidden = false;
    } else if (activeScale === 'logarithmic' && hadSubFloorValue) {
      noticeEl.textContent =
        'Aviso: valores positivos menores que 10⁻¹⁶ se acotan con Math.max(error, 1e-16) en escala logarítmica.';
      noticeEl.hidden = false;
    } else {
      noticeEl.hidden = true;
      noticeEl.textContent = '';
    }
  }

  const chart = new window.Chart(canvas, {
    type: 'line',
    data: {
      labels,
      datasets
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: {
        duration: 200
      },
      interaction: {
        mode: 'index',
        intersect: false
      },
      plugins: {
        legend: {
          display: true,
          position: 'top',
          labels: {
            usePointStyle: true,
            boxWidth: 10
          }
        },
        tooltip: {
          callbacks: {
            title(items) {
              if (!items || items.length === 0) {
                return '';
              }
              return `Iteración k = ${items[0].label}`;
            },
            label(context) {
              const rawVal = context.dataset.rawValues?.[context.dataIndex];
              if (rawVal === null || rawVal === undefined) {
                return `${context.dataset.label}: —`;
              }
              const formatted = formatMetric(rawVal);
              if (activeScale === 'logarithmic' && rawVal <= 0) {
                return `${context.dataset.label}: ${formatted} (acotado a 1.000e-16)`;
              }
              return `${context.dataset.label}: ${formatted}`;
            }
          }
        }
      },
      scales: {
        x: {
          title: {
            display: true,
            text: 'Iteración (k)'
          },
          grid: {
            color: 'rgba(148, 163, 184, 0.2)'
          }
        },
        y: {
          type: activeScale,
          ...(activeScale === 'linear' ? { beginAtZero: true } : {}),
          title: {
            display: true,
            text: activeScale === 'logarithmic' ? `${yAxisLabel} (escala log)` : yAxisLabel
          },
          ticks: {
            autoSkip: true,
            maxTicksLimit: 8,
            callback(value) {
              return formatAxisTick(value);
            }
          },
          grid: {
            color: 'rgba(148, 163, 184, 0.2)'
          }
        }
      }
    }
  });

  chartInstances.set(canvas, chart);
  return chart;
}
