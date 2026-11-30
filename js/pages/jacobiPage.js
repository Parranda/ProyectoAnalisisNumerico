/**
 * Controlador de la página del Método de Jacobi (jacobi.html).
 * Conecta entradas validadas, ejemplos precargados, tarjeta de resumen, tabla y gráfica.
 */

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
 * Catálogo oficial de ejemplos precargados para Jacobi (sección 5 de spec.md).
 */
const JACOBI_EXAMPLES = {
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
    errorTypeUI: 'Absoluto'
  },
  'div-2x2': {
    size: 2,
    A: [
      [1, 2],
      [3, 1]
    ],
    b: [3, 4],
    x0: [0, 0],
    tol: '1e-6',
    maxIter: '100',
    errorTypeUI: 'Absoluto'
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
 * Crea una métrica individual para la cuadrícula de resumen.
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
 * Inicializa el controlador de la página del Método de Jacobi.
 */
function initJacobiPage() {
  renderStaticFormulas();

  const form = document.getElementById('jacobi-form');
  const sizeSelect = document.getElementById('matrix-size');
  const tolInput = document.getElementById('tol-input');
  const maxIterInput = document.getElementById('max-iter-input');
  const errorTypeSelect = document.getElementById('error-type-select');
  const decimalsSelect = document.getElementById('decimals-select');

  const matrixAContainer = document.getElementById('matrix-a-container');
  const vectorBContainer = document.getElementById('vector-b-container');
  const vectorX0Container = document.getElementById('vector-x0-container');
  const formAlerts = document.getElementById('form-alerts');

  const clearBtn = document.getElementById('btn-clear');
  const exampleButtons = document.querySelectorAll('.examples-bar button[data-example]');

  const resultsSection = document.getElementById('results-section');
  const summaryCard = document.getElementById('summary-card');
  const tableContainer = document.getElementById('iterations-table-container');

  const scaleToggleBtn = document.getElementById('btn-scale-toggle');
  const chartNotice = document.getElementById('chart-notice');
  const chartEmptyMessage = document.getElementById('chart-empty-message');
  const chartWrapper = document.getElementById('chart-wrapper');
  const chartCanvas = document.getElementById('convergence-chart');

  /**
   * Estado en memoria de la última ejecución válida para re-renderizar sin recalcular.
   * @type {{
   *   result: ReturnType<typeof jacobi>,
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
      prefix: 'jacobi-a',
      values: valuesA,
      onInput: handleManualEdit
    });

    renderVectorInput(vectorBContainer, size, {
      title: `Vector b (${size})`,
      symbol: 'b',
      prefix: 'jacobi-b',
      values: valuesB,
      onInput: handleManualEdit
    });

    renderVectorInput(vectorX0Container, size, {
      title: `Vector inicial x⁽⁰⁾ (${size})`,
      symbol: 'x',
      prefix: 'jacobi-x0',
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
   * Renderiza la tarjeta de resumen de Jacobi.
   */
  function renderSummary(result, errorType, decimals) {
    summaryCard.replaceChildren();

    const header = document.createElement('div');
    header.className = 'summary-header';

    const title = document.createElement('h3');
    title.textContent = 'Resumen del Método de Jacobi';

    const badges = document.createElement('div');
    badges.className = 'summary-badges';

    const statusInfo = getStatusDescriptor(result.status);
    badges.appendChild(createBadge(statusInfo.badgeVariant, statusInfo.badgeText));
    badges.appendChild(
      result.diagonallyDominant
        ? createBadge('success', 'Dominancia diagonal estricta (DD)')
        : createBadge('warning', 'Sin dominancia diagonal estricta')
    );

    header.appendChild(title);
    header.appendChild(badges);
    summaryCard.appendChild(header);

    const lastEntry =
      result.history.length > 0 ? result.history[result.history.length - 1] : null;
    const lastError = lastEntry && lastEntry.k >= 1 ? lastEntry.error : null;
    const errorMetricTitle =
      errorType === 'relative' ? 'Último error relativo' : 'Último error absoluto';

    const grid = document.createElement('div');
    grid.className = 'summary-grid';
    grid.appendChild(createSummaryMetric('Estado', statusInfo.metricText));
    grid.appendChild(createSummaryMetric('Iteraciones realizadas', String(result.iterations)));
    grid.appendChild(createSummaryMetric(errorMetricTitle, formatMetric(lastError)));
    grid.appendChild(
      createSummaryMetric('Residuo final ‖A·x − b‖∞', formatMetric(result.residual))
    );
    summaryCard.appendChild(grid);

    if (result.status === 'diverged' && result.error) {
      const errWrap = document.createElement('div');
      errWrap.className = 'alerts-stack';
      errWrap.appendChild(createAlertElement('error', result.error));
      summaryCard.appendChild(errWrap);
    }

    if (result.solution) {
      const solBlock = document.createElement('div');
      solBlock.style.marginTop = '1rem';

      const solLabel = document.createElement('span');
      solLabel.className = 'summary-metric-label';
      solLabel.textContent =
        result.status === 'converged'
          ? 'Vector solución aproximado x:'
          : 'Última aproximación x (sin alcanzar tolerancia):';
      solBlock.appendChild(solLabel);

      const chips = document.createElement('div');
      chips.className = 'solution-vector-list';
      result.solution.forEach((val, idx) => {
        const chip = document.createElement('span');
        chip.className = 'solution-chip';
        chip.textContent = `x${toSubscript(idx + 1)} = ${formatNumber(val, decimals)}`;
        chips.appendChild(chip);
      });
      solBlock.appendChild(chips);
      summaryCard.appendChild(solBlock);
    }

    if (result.warnings.length > 0) {
      const warnStack = document.createElement('div');
      warnStack.className = 'alerts-stack';
      result.warnings.forEach((warningMsg) => {
        warnStack.appendChild(createAlertElement('warning', warningMsg));
      });
      summaryCard.appendChild(warnStack);
    }
  }

  /**
   * Renderiza únicamente la gráfica según la escala activa.
   */
  function renderChartFromState() {
    if (!lastState) {
      return;
    }
    const { result, errorType } = lastState;
    const errorSeries = result.history.slice(1).map((entry) => entry.error);
    const yLabel = errorType === 'relative' ? 'Error relativo' : 'Error absoluto';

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
            label: `Jacobi (${yLabel.toLowerCase()})`,
            values: errorSeries,
            borderColor: '#1d4ed8',
            backgroundColor: 'rgba(29, 78, 216, 0.12)'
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
   * Renderiza resumen, tabla y (opcionalmente) gráfica desde el estado en memoria.
   */
  function renderAllResults(redrawChart = true) {
    if (!lastState || lastState.result.status === 'invalid') {
      resultsSection.hidden = true;
      return;
    }

    const decimals = getSelectedDecimals();
    const { result, errorType } = lastState;
    const errorColLabel =
      errorType === 'relative' ? 'Error relativo' : 'Error absoluto';

    renderSummary(result, errorType, decimals);
    renderLinearIterationsTable(tableContainer, result.history, decimals, {
      errorLabel: errorColLabel
    });

    resultsSection.hidden = false;

    if (redrawChart) {
      renderChartFromState();
    }
  }

  /**
   * Valida todo el formulario y ejecuta el algoritmo puro de Jacobi.
   */
  function executeCalculation() {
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

    const result = jacobi(
      readA.matrix,
      readB.vector,
      readX0.vector,
      params.tol,
      params.maxIter,
      params.errorType
    );

    if (result.status === 'invalid') {
      showFormErrors([result.error ?? 'Los datos ingresados no son válidos para Jacobi.']);
      hideResults();
      return;
    }

    lastState = {
      result,
      errorType: params.errorType
    };
    currentScale = 'linear';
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

  // Evento: cambio de decimales (re-renderiza desde memoria sin recalcular ni reiniciar gráfica)
  decimalsSelect.addEventListener('change', () => {
    if (lastState) {
      renderAllResults(false);
    }
  });

  // Evento: alternar escala lineal / logarítmica en la gráfica
  scaleToggleBtn.addEventListener('click', () => {
    if (!lastState) {
      return;
    }
    currentScale = currentScale === 'linear' ? 'logarithmic' : 'linear';
    renderChartFromState();
  });

  // Evento: botón Calcular (submit)
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    executeCalculation();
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
      const example = key ? JACOBI_EXAMPLES[key] : null;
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
      executeCalculation();
    });
  });

  // Renderizado inicial por defecto (3 x 3, x0 en ceros)
  buildInputs(getSelectedSize());
}

initJacobiPage();
