/**
 * Controlador de la página de Gauss-Seidel y comparador frente a Jacobi (gauss-seidel.html).
 * Permite ejecutar Gauss-Seidel en solitario o compararlo lado a lado y en gráfica
 * superpuesta (escala logarítmica por defecto) contra Jacobi.
 */

import { gaussSeidel } from '../methods/gaussSeidel.js';
import { jacobi } from '../methods/jacobi.js';
import {
  renderMatrixInput,
  renderVectorInput,
  readMatrixInput,
  readVectorInput,
  readRawMatrixStrings,
  readRawVectorStrings,
  setMatrixValues,
  setVectorValues,
  toSubscript
} from '../ui/matrixInput.js';
import { renderLinearIterationsTable } from '../ui/tables.js';
import { renderConvergenceChart, destroyConvergenceChart } from '../ui/charts.js';
import {
  parseDecimalInput,
  validateDecimalInput,
  normalizeDecimals,
  formatNumber,
  formatMetric
} from '../utils.js';

/**
 * Catálogo oficial de ejemplos precargados de Gauss-Seidel (sección 5 de spec.md).
 */
const GAUSS_SEIDEL_EXAMPLES = {
  'conv-3x3': {
    size: 3,
    A: [
      [10, -1, 2],
      [-1, 11, -1],
      [2, -1, 10]
    ],
    b: [6, 22, -10],
    x0: [0, 0, 0],
    tol: '1e-6',
    maxIter: '100',
    errorTypeUI: 'Absoluto',
    mode: 'single'
  },
  'comp-3x3': {
    size: 3,
    A: [
      [1, 0.8, 0.8],
      [0.8, 1, 0.8],
      [0.8, 0.8, 1]
    ],
    b: [2.6, 2.6, 2.6],
    x0: [0, 0, 0],
    tol: '1e-6',
    maxIter: '100',
    errorTypeUI: 'Absoluto',
    mode: 'compare'
  }
};

const ERROR_TYPE_MAP = {
  Absoluto: 'absolute',
  Relativo: 'relative'
};

/**
 * Renderiza las fórmulas estáticas de la sección teórica usando KaTeX de forma segura.
 */
function renderStaticFormulas() {
  if (!window.katex) {
    return;
  }
  const blocks = document.querySelectorAll('.math-block[data-tex]');
  blocks.forEach((el) => {
    const tex = el.dataset.tex;
    if (tex) {
      window.katex.render(tex, el, {
        throwOnError: false,
        displayMode: true
      });
    }
  });
}

/**
 * Crea un elemento de alerta accesible usando exclusivamente textContent.
 * @param {'error' | 'warning' | 'info'} type
 * @param {string} message
 * @returns {HTMLDivElement}
 */
function createAlertElement(type, message) {
  const div = document.createElement('div');
  div.className = `alert alert-${type}`;
  div.textContent = message;
  return div;
}

/**
 * Crea una insignia (badge) de estado.
 * @param {'success' | 'warning' | 'danger' | 'info' | 'neutral'} variant
 * @param {string} text
 * @returns {HTMLSpanElement}
 */
function createBadge(variant, text) {
  const span = document.createElement('span');
  span.className = `badge badge-${variant}`;
  span.textContent = text;
  return span;
}

/**
 * Crea una métrica individual para tarjetas de resumen o comparación.
 * @param {string} label
 * @param {string} value
 * @returns {HTMLDivElement}
 */
function createSummaryMetric(label, value) {
  const box = document.createElement('div');
  box.className = 'summary-metric';

  const labelEl = document.createElement('span');
  labelEl.className = 'summary-metric-label';
  labelEl.textContent = label;

  const valueEl = document.createElement('span');
  valueEl.className = 'summary-metric-value';
  valueEl.textContent = value;

  box.appendChild(labelEl);
  box.appendChild(valueEl);
  return box;
}

/**
 * Marca o limpia el estado visual de invalidez en un control escalar.
 * @param {HTMLElement} input
 * @param {boolean} isInvalid
 */
function setScalarInvalidState(input, isInvalid) {
  if (isInvalid) {
    input.classList.add('input-invalid');
    input.setAttribute('aria-invalid', 'true');
  } else {
    input.classList.remove('input-invalid');
    input.removeAttribute('aria-invalid');
  }
}

/**
 * Genera las etiquetas x₁⁽⁰⁾, x₂⁽⁰⁾, ... para el vector inicial.
 * @param {number} size
 * @returns {string[]}
 */
function buildX0Labels(size) {
  return Array.from({ length: size }, (_, i) => `x${toSubscript(i + 1)}⁽⁰⁾`);
}

/**
 * Obtiene la descripción legible del estado devuelto por el algoritmo.
 * @param {'converged' | 'max_iter' | 'diverged' | 'invalid'} status
 */
function getStatusDescriptor(status) {
  switch (status) {
    case 'converged':
      return {
        badgeVariant: 'success',
        badgeText: 'Convergió',
        metricText: 'Convergencia alcanzada'
      };
    case 'max_iter':
      return {
        badgeVariant: 'warning',
        badgeText: 'Máx. iteraciones',
        metricText: 'Detenido en máx. iteraciones'
      };
    case 'diverged':
    default:
      return {
        badgeVariant: 'danger',
        badgeText: 'Divergió',
        metricText: 'Divergencia detectada'
      };
  }
}

/**
 * Obtiene un resumen comparativo breve entre Gauss-Seidel y Jacobi.
 * @param {ReturnType<typeof gaussSeidel>} gsResult
 * @param {ReturnType<typeof jacobi>} jacobiResult
 */
function buildComparisonVerdict(gsResult, jacobiResult) {
  if (gsResult.converged && jacobiResult.converged) {
    if (gsResult.iterations < jacobiResult.iterations) {
      const saved = jacobiResult.iterations - gsResult.iterations;
      return {
        badgeVariant: 'success',
        badgeText: 'Gauss-Seidel más rápido',
        summary: `Ambos métodos convergieron, pero Gauss-Seidel requirió ${gsResult.iterations} iteraciones frente a ${jacobiResult.iterations} de Jacobi (${saved} menos).`
      };
    }
    if (gsResult.iterations > jacobiResult.iterations) {
      return {
        badgeVariant: 'info',
        badgeText: 'Jacobi más rápido en este caso',
        summary: `Ambos métodos convergieron: Jacobi requirió ${jacobiResult.iterations} iteraciones frente a ${gsResult.iterations} de Gauss-Seidel.`
      };
    }
    return {
      badgeVariant: 'neutral',
      badgeText: 'Igual número de iteraciones',
      summary: `Ambos métodos alcanzaron la tolerancia en exactamente ${gsResult.iterations} iteraciones.`
    };
  }

  if (gsResult.converged && !jacobiResult.converged) {
    const jacobiReason =
      jacobiResult.status === 'diverged'
        ? 'divergió'
        : 'alcanzó el máximo de iteraciones sin converger';
    return {
      badgeVariant: 'success',
      badgeText: 'Solo Gauss-Seidel convergió',
      summary: `Con los mismos datos iniciales, Gauss-Seidel convergió en ${gsResult.iterations} iteraciones mientras que el Método de Jacobi ${jacobiReason}.`
    };
  }

  if (!gsResult.converged && jacobiResult.converged) {
    const gsReason =
      gsResult.status === 'diverged'
        ? 'divergió'
        : 'alcanzó el máximo de iteraciones sin converger';
    return {
      badgeVariant: 'info',
      badgeText: 'Solo Jacobi convergió',
      summary: `Con los mismos datos iniciales, Jacobi convergió en ${jacobiResult.iterations} iteraciones mientras que Gauss-Seidel ${gsReason}.`
    };
  }

  return {
    badgeVariant: 'warning',
    badgeText: 'Ninguno convergió',
    summary:
      'Ninguno de los dos métodos alcanzó la tolerancia solicitada bajo estos parámetros.'
  };
}

/**
 * Construye una columna individual para la tarjeta comparativa lado a lado.
 * @param {string} methodTitle
 * @param {ReturnType<typeof gaussSeidel>} methodResult
 * @param {number} decimals
 * @returns {HTMLDivElement}
 */
function createComparisonColumn(methodTitle, methodResult, decimals) {
  const col = document.createElement('div');
  col.className = 'comparison-col';

  const colHeader = document.createElement('div');
  colHeader.className = 'comparison-col-header';

  const heading = document.createElement('h4');
  heading.textContent = methodTitle;

  const statusInfo = getStatusDescriptor(methodResult.status);
  colHeader.appendChild(heading);
  colHeader.appendChild(createBadge(statusInfo.badgeVariant, statusInfo.badgeText));
  col.appendChild(colHeader);

  const lastEntry =
    methodResult.history.length > 0
      ? methodResult.history[methodResult.history.length - 1]
      : null;
  const lastError = lastEntry && lastEntry.k >= 1 ? lastEntry.error : null;

  const metricsGrid = document.createElement('div');
  metricsGrid.className = 'summary-grid';
  metricsGrid.appendChild(
    createSummaryMetric('Iteraciones', String(methodResult.iterations))
  );
  metricsGrid.appendChild(
    createSummaryMetric('Último error', formatMetric(lastError))
  );
  metricsGrid.appendChild(
    createSummaryMetric('Residuo ‖A·x − b‖∞', formatMetric(methodResult.residual))
  );
  col.appendChild(metricsGrid);

  const solContainer = document.createElement('div');
  const solLabel = document.createElement('span');
  solLabel.className = 'summary-metric-label';

  if (methodResult.solution) {
    solLabel.textContent =
      methodResult.status === 'converged'
        ? 'Solución aproximada x:'
        : 'Última aproximación x (sin alcanzar tol):';
    solContainer.appendChild(solLabel);

    const chips = document.createElement('div');
    chips.className = 'solution-vector-list';
    chips.style.marginTop = '0.4rem';

    methodResult.solution.forEach((val, idx) => {
      const chip = document.createElement('span');
      chip.className = 'solution-chip';
      chip.textContent = `x${toSubscript(idx + 1)} = ${formatNumber(val, decimals)}`;
      chips.appendChild(chip);
    });
    solContainer.appendChild(chips);
  } else {
    solLabel.textContent = 'Solución x:';
    solContainer.appendChild(solLabel);

    const noSol = document.createElement('p');
    noSol.className = 'text-muted';
    noSol.textContent =
      methodResult.error ?? 'No disponible porque el método divergió.';
    solContainer.appendChild(noSol);
  }

  col.appendChild(solContainer);
  return col;
}

/**
 * Inicializa el controlador de la página de Gauss-Seidel.
 */
function initGaussSeidelPage() {
  renderStaticFormulas();

  const form = document.getElementById('gauss-seidel-form');
  const sizeSelect = document.getElementById('matrix-size');
  const tolInput = document.getElementById('tol-input');
  const maxIterInput = document.getElementById('max-iter-input');
  const errorTypeSelect = document.getElementById('error-type-select');
  const decimalsSelect = document.getElementById('decimals-select');

  const matrixAContainer = document.getElementById('matrix-a-container');
  const vectorBContainer = document.getElementById('vector-b-container');
  const vectorX0Container = document.getElementById('vector-x0-container');
  const formAlerts = document.getElementById('form-alerts');

  const compareBtn = document.getElementById('btn-compare');
  const clearBtn = document.getElementById('btn-clear');
  const exampleButtons = document.querySelectorAll('.examples-bar button[data-example]');

  const resultsSection = document.getElementById('results-section');
  const summaryCard = document.getElementById('summary-card');
  const comparisonCard = document.getElementById('comparison-card');
  const tableContainer = document.getElementById('iterations-table-container');

  const chartHeading = document.getElementById('chart-heading');
  const scaleToggleBtn = document.getElementById('btn-scale-toggle');
  const chartNotice = document.getElementById('chart-notice');
  const chartEmptyMessage = document.getElementById('chart-empty-message');
  const chartWrapper = document.getElementById('chart-wrapper');
  const chartCanvas = document.getElementById('convergence-chart');

  /**
   * Estado en memoria de la última ejecución válida para re-renderizar sin recalcular.
   * @type {{
   *   mode: 'single' | 'compare',
   *   gsResult: ReturnType<typeof gaussSeidel>,
   *   jacobiResult: ReturnType<typeof jacobi> | null,
   *   errorType: 'absolute' | 'relative'
   * } | null}
   */
  let lastState = null;

  /** @type {'linear' | 'logarithmic'} */
  let currentScale = 'linear';

  function getSelectedSize() {
    const parsed = Number.parseInt(sizeSelect.value, 10);
    return Number.isInteger(parsed) && parsed >= 2 && parsed <= 6 ? parsed : 3;
  }

  function getSelectedDecimals() {
    return normalizeDecimals(decimalsSelect.value);
  }

  function clearActiveExampleChips() {
    exampleButtons.forEach((btn) => btn.classList.remove('active'));
  }

  function clearFormAlerts() {
    formAlerts.replaceChildren();
  }

  function showFormErrors(errors) {
    clearFormAlerts();
    if (errors.length === 0) {
      return;
    }
    if (errors.length === 1) {
      formAlerts.appendChild(createAlertElement('error', errors[0]));
      return;
    }
    const summaryText = `${errors[0]} (Se encontraron ${errors.length - 1} errores adicionales en los campos resaltados).`;
    formAlerts.appendChild(createAlertElement('error', summaryText));
  }

  function hideResults() {
    lastState = null;
    destroyConvergenceChart(chartCanvas);
    comparisonCard.hidden = true;
    resultsSection.hidden = true;
  }

  function buildInputs(size, valuesA = null, valuesB = null, valuesX0 = null) {
    const handleManualEdit = () => {
      clearActiveExampleChips();
      clearFormAlerts();
    };

    renderMatrixInput(matrixAContainer, size, {
      title: `Matriz A (${size} × ${size})`,
      symbol: 'A',
      prefix: 'gs-a',
      values: valuesA,
      onInput: handleManualEdit
    });

    renderVectorInput(vectorBContainer, size, {
      title: `Vector b (${size})`,
      symbol: 'b',
      prefix: 'gs-b',
      values: valuesB,
      onInput: handleManualEdit
    });

    renderVectorInput(vectorX0Container, size, {
      title: `Vector inicial x⁽⁰⁾ (${size})`,
      symbol: 'x',
      prefix: 'gs-x0',
      rowLabels: buildX0Labels(size),
      values: valuesX0,
      defaultValue: '0',
      placeholder: '0',
      onInput: handleManualEdit
    });
  }

  /**
   * Lee y valida tol, maxIter y errorType del formulario.
   */
  function readParameters() {
    const errors = [];
    let firstInvalid = null;

    const tolCheck = validateDecimalInput(tolInput.value, 'La tolerancia (tol)');
    const tolVal = parseDecimalInput(tolInput.value);
    if (!tolCheck.valid || !Number.isFinite(tolVal) || tolVal <= 0) {
      setScalarInvalidState(tolInput, true);
      firstInvalid = firstInvalid ?? tolInput;
      errors.push(
        !tolCheck.valid
          ? tolCheck.error
          : 'La tolerancia (tol) debe ser un número estrictamente mayor que 0.'
      );
    } else {
      setScalarInvalidState(tolInput, false);
    }

    const rawMaxIter = maxIterInput.value.trim();
    const maxIterParsed = /^[+-]?\d+$/.test(rawMaxIter)
      ? Number.parseInt(rawMaxIter, 10)
      : NaN;
    if (!Number.isInteger(maxIterParsed) || maxIterParsed < 1 || maxIterParsed > 1000) {
      setScalarInvalidState(maxIterInput, true);
      firstInvalid = firstInvalid ?? maxIterInput;
      errors.push('El número máximo de iteraciones debe ser un entero entre 1 y 1000.');
    } else {
      setScalarInvalidState(maxIterInput, false);
    }

    const mappedErrorType = ERROR_TYPE_MAP[errorTypeSelect.value];
    if (!mappedErrorType) {
      errors.push('Selecciona un tipo de error válido (Absoluto o Relativo).');
    }

    return {
      valid: errors.length === 0,
      tol: tolVal,
      maxIter: maxIterParsed,
      errorType: mappedErrorType ?? 'absolute',
      errors,
      firstInvalid
    };
  }

  /**
   * Renderiza la tarjeta de resumen principal de Gauss-Seidel.
   */
  function renderSummary(gsResult, errorType, decimals) {
    summaryCard.replaceChildren();

    const header = document.createElement('div');
    header.className = 'summary-header';

    const title = document.createElement('h3');
    title.textContent = 'Resumen del Método de Gauss-Seidel';

    const badges = document.createElement('div');
    badges.className = 'summary-badges';

    const statusInfo = getStatusDescriptor(gsResult.status);
    badges.appendChild(createBadge(statusInfo.badgeVariant, statusInfo.badgeText));
    badges.appendChild(
      gsResult.diagonallyDominant
        ? createBadge('success', 'Dominancia diagonal estricta (DD)')
        : createBadge('warning', 'Sin dominancia diagonal estricta')
    );

    header.appendChild(title);
    header.appendChild(badges);
    summaryCard.appendChild(header);

    const lastEntry =
      gsResult.history.length > 0
        ? gsResult.history[gsResult.history.length - 1]
        : null;
    const lastError = lastEntry && lastEntry.k >= 1 ? lastEntry.error : null;
    const errorMetricTitle =
      errorType === 'relative' ? 'Último error relativo' : 'Último error absoluto';

    const grid = document.createElement('div');
    grid.className = 'summary-grid';
    grid.appendChild(createSummaryMetric('Estado', statusInfo.metricText));
    grid.appendChild(
      createSummaryMetric('Iteraciones realizadas', String(gsResult.iterations))
    );
    grid.appendChild(createSummaryMetric(errorMetricTitle, formatMetric(lastError)));
    grid.appendChild(
      createSummaryMetric('Residuo final ‖A·x − b‖∞', formatMetric(gsResult.residual))
    );
    summaryCard.appendChild(grid);

    if (gsResult.status === 'diverged' && gsResult.error) {
      const errWrap = document.createElement('div');
      errWrap.className = 'alerts-stack';
      errWrap.appendChild(createAlertElement('error', gsResult.error));
      summaryCard.appendChild(errWrap);
    }

    if (gsResult.solution) {
      const solBlock = document.createElement('div');
      solBlock.style.marginTop = '1rem';

      const solLabel = document.createElement('span');
      solLabel.className = 'summary-metric-label';
      solLabel.textContent =
        gsResult.status === 'converged'
          ? 'Vector solución aproximado x:'
          : 'Última aproximación x (sin alcanzar tolerancia):';
      solBlock.appendChild(solLabel);

      const chips = document.createElement('div');
      chips.className = 'solution-vector-list';
      gsResult.solution.forEach((val, idx) => {
        const chip = document.createElement('span');
        chip.className = 'solution-chip';
        chip.textContent = `x${toSubscript(idx + 1)} = ${formatNumber(val, decimals)}`;
        chips.appendChild(chip);
      });
      solBlock.appendChild(chips);
      summaryCard.appendChild(solBlock);
    }

    if (gsResult.warnings.length > 0) {
      const warnStack = document.createElement('div');
      warnStack.className = 'alerts-stack';
      gsResult.warnings.forEach((warningMsg) => {
        warnStack.appendChild(createAlertElement('warning', warningMsg));
      });
      summaryCard.appendChild(warnStack);
    }
  }

  /**
   * Renderiza la tarjeta comparativa lado a lado frente a Jacobi.
   */
  function renderComparison(gsResult, jacobiResult, decimals) {
    comparisonCard.replaceChildren();

    if (!jacobiResult) {
      comparisonCard.hidden = true;
      return;
    }

    comparisonCard.hidden = false;

    const header = document.createElement('div');
    header.className = 'summary-header';

    const title = document.createElement('h3');
    title.textContent = 'Comparación lado a lado: Gauss-Seidel vs. Jacobi';

    const verdict = buildComparisonVerdict(gsResult, jacobiResult);
    const badges = document.createElement('div');
    badges.className = 'summary-badges';
    badges.appendChild(createBadge(verdict.badgeVariant, verdict.badgeText));

    header.appendChild(title);
    header.appendChild(badges);
    comparisonCard.appendChild(header);

    const summaryNote = document.createElement('p');
    summaryNote.className = 'text-muted';
    summaryNote.textContent = verdict.summary;
    comparisonCard.appendChild(summaryNote);

    const grid = document.createElement('div');
    grid.className = 'comparison-grid';
    grid.appendChild(
      createComparisonColumn('Método de Gauss-Seidel', gsResult, decimals)
    );
    grid.appendChild(
      createComparisonColumn('Método de Jacobi', jacobiResult, decimals)
    );
    comparisonCard.appendChild(grid);
  }

  /**
   * Renderiza la gráfica individual o comparativa según el modo y escala activos.
   */
  function renderChartFromState() {
    if (!lastState) {
      return;
    }

    const { mode, gsResult, jacobiResult, errorType } = lastState;
    const yLabel = errorType === 'relative' ? 'Error relativo' : 'Error absoluto';
    const gsSeries = gsResult.history.slice(1).map((entry) => entry.error);

    if (mode === 'compare' && jacobiResult) {
      chartHeading.textContent =
        'Comparación del error por iteración (Gauss-Seidel vs. Jacobi)';
      const jacobiSeries = jacobiResult.history.slice(1).map((entry) => entry.error);

      renderConvergenceChart(
        {
          canvas: chartCanvas,
          wrapper: chartWrapper,
          noticeEl: chartNotice,
          emptyMessageEl: chartEmptyMessage,
          scaleToggleBtn
        },
        {
          series: [
            {
              label: 'Gauss-Seidel',
              values: gsSeries,
              borderColor: '#0f766e',
              backgroundColor: 'rgba(15, 118, 110, 0.12)'
            },
            {
              label: 'Jacobi',
              values: jacobiSeries,
              borderColor: '#1d4ed8',
              backgroundColor: 'rgba(29, 78, 216, 0.12)',
              borderDash: [6, 4]
            }
          ],
          scale: currentScale,
          yAxisLabel: yLabel,
          emptyMessage:
            'No hay puntos graficables desde k = 1 (ambos métodos se detuvieron antes de completar una iteración válida).'
        }
      );
      return;
    }

    chartHeading.textContent = 'Evolución del error por iteración (Gauss-Seidel)';
    renderConvergenceChart(
      {
        canvas: chartCanvas,
        wrapper: chartWrapper,
        noticeEl: chartNotice,
        emptyMessageEl: chartEmptyMessage,
        scaleToggleBtn
      },
      {
        series: [
          {
            label: `Gauss-Seidel (${yLabel.toLowerCase()})`,
            values: gsSeries,
            borderColor: '#0f766e',
            backgroundColor: 'rgba(15, 118, 110, 0.12)'
          }
        ],
        scale: currentScale,
        yAxisLabel: yLabel,
        emptyMessage:
          'No hay puntos graficables desde k = 1 (el método divergió en la primera iteración antes de registrar puntos válidos).'
      }
    );
  }

  /**
   * Renderiza todas las tarjetas y tabla desde memoria; redibuja la gráfica si corresponde.
   */
  function renderAllResults(redrawChart = true) {
    if (!lastState || lastState.gsResult.status === 'invalid') {
      resultsSection.hidden = true;
      return;
    }

    const decimals = getSelectedDecimals();
    const { mode, gsResult, jacobiResult, errorType } = lastState;
    const errorColLabel =
      errorType === 'relative' ? 'Error relativo' : 'Error absoluto';

    renderSummary(gsResult, errorType, decimals);

    if (mode === 'compare' && jacobiResult) {
      renderComparison(gsResult, jacobiResult, decimals);
    } else {
      comparisonCard.replaceChildren();
      comparisonCard.hidden = true;
    }

    renderLinearIterationsTable(tableContainer, gsResult.history, decimals, {
      errorLabel: errorColLabel
    });

    resultsSection.hidden = false;

    if (redrawChart) {
      renderChartFromState();
    }
  }

  /**
   * Lee y valida las entradas, ejecutando Gauss-Seidel en solitario o junto a Jacobi.
   * @param {'single' | 'compare'} mode
   */
  function executeCalculation(mode = 'single') {
    clearFormAlerts();
    const size = getSelectedSize();

    const readA = readMatrixInput(matrixAContainer, size, 'A');
    const readB = readVectorInput(vectorBContainer, size, 'b');
    const readX0 = readVectorInput(
      vectorX0Container,
      size,
      'x⁽⁰⁾',
      buildX0Labels(size)
    );
    const params = readParameters();

    if (!readA.valid || !readB.valid || !readX0.valid || !params.valid) {
      const allErrors = [
        ...readA.errors,
        ...readB.errors,
        ...readX0.errors,
        ...params.errors
      ];
      showFormErrors(allErrors);
      hideResults();

      const firstInvalid =
        readA.firstInvalidInput ??
        readB.firstInvalidInput ??
        readX0.firstInvalidInput ??
        params.firstInvalid;
      if (firstInvalid) {
        firstInvalid.focus();
      }
      return;
    }

    const gsResult = gaussSeidel(
      readA.matrix,
      readB.vector,
      readX0.vector,
      params.tol,
      params.maxIter,
      params.errorType
    );

    if (gsResult.status === 'invalid') {
      showFormErrors([
        gsResult.error ?? 'Los datos ingresados no son válidos para Gauss-Seidel.'
      ]);
      hideResults();
      return;
    }

    let jacobiResult = null;
    if (mode === 'compare') {
      jacobiResult = jacobi(
        readA.matrix,
        readB.vector,
        readX0.vector,
        params.tol,
        params.maxIter,
        params.errorType
      );
      if (jacobiResult.status === 'invalid') {
        showFormErrors([
          jacobiResult.error ?? 'Los datos ingresados no son válidos para comparar con Jacobi.'
        ]);
        hideResults();
        return;
      }
    }

    lastState = {
      mode,
      gsResult,
      jacobiResult,
      errorType: params.errorType
    };

    // Escala logarítmica por defecto en el comparador (sección 4.3 de spec.md)
    currentScale = mode === 'compare' ? 'logarithmic' : 'linear';
    renderAllResults(true);
  }

  // Evento: cambio de dimensión n
  sizeSelect.addEventListener('change', () => {
    const newSize = getSelectedSize();
    const prevA = readRawMatrixStrings(matrixAContainer);
    const prevB = readRawVectorStrings(vectorBContainer);
    const prevX0 = readRawVectorStrings(vectorX0Container);
    clearActiveExampleChips();
    clearFormAlerts();
    hideResults();
    buildInputs(newSize, prevA, prevB, prevX0);
  });

  // Limpieza de alertas al editar parámetros escalares
  tolInput.addEventListener('input', () => {
    setScalarInvalidState(tolInput, false);
    clearActiveExampleChips();
    clearFormAlerts();
  });

  maxIterInput.addEventListener('input', () => {
    setScalarInvalidState(maxIterInput, false);
    clearActiveExampleChips();
    clearFormAlerts();
  });

  errorTypeSelect.addEventListener('change', () => {
    clearActiveExampleChips();
    clearFormAlerts();
  });

  // Evento: cambio de decimales (re-renderiza desde memoria sin recalcular ni reiniciar escala)
  decimalsSelect.addEventListener('change', () => {
    if (lastState) {
      renderAllResults(false);
    }
  });

  // Evento: alternar escala lineal / logarítmica
  scaleToggleBtn.addEventListener('click', () => {
    if (!lastState) {
      return;
    }
    currentScale = currentScale === 'linear' ? 'logarithmic' : 'linear';
    renderChartFromState();
  });

  // Evento: botón Calcular (Gauss-Seidel individual)
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    executeCalculation('single');
  });

  // Evento: botón Comparar con Jacobi
  compareBtn.addEventListener('click', () => {
    executeCalculation('compare');
  });

  // Evento: botón Limpiar
  clearBtn.addEventListener('click', () => {
    clearActiveExampleChips();
    clearFormAlerts();
    setScalarInvalidState(tolInput, false);
    setScalarInvalidState(maxIterInput, false);
    setMatrixValues(matrixAContainer, null, '');
    setVectorValues(vectorBContainer, null, '');
    setVectorValues(vectorX0Container, null, '0');
    hideResults();
  });

  // Eventos: botones de ejemplos precargados
  exampleButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const key = btn.dataset.example;
      const example = key ? GAUSS_SEIDEL_EXAMPLES[key] : null;
      if (!example) {
        return;
      }

      clearActiveExampleChips();
      btn.classList.add('active');
      clearFormAlerts();
      setScalarInvalidState(tolInput, false);
      setScalarInvalidState(maxIterInput, false);

      sizeSelect.value = String(example.size);
      tolInput.value = example.tol;
      maxIterInput.value = example.maxIter;
      errorTypeSelect.value = example.errorTypeUI;

      buildInputs(example.size, example.A, example.b, example.x0);
      executeCalculation(example.mode);
    });
  });

  // Renderizado inicial por defecto (3 x 3, x0 en ceros)
  buildInputs(getSelectedSize());
}

initGaussSeidelPage();
