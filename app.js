const DASHBOARD_ENDPOINT =
  'https://ingridventuraf.app.n8n.cloud/webhook/dashboard-bootstrap-teste';

const navigation = [
  { id: 'overview', label: 'Visão geral' },
  { id: 'workflows', label: 'Workflows n8n' },
  { id: 'campaigns', label: 'Onda 1 e opt-in' },
  { id: 'clients', label: 'Clientes e consentimento' },
  { id: 'security', label: 'Segurança' },
];

const unavailableState = {
  status: 'erro',
  ambiente: 'TESTE',
  mensagem: 'Dados temporariamente indisponíveis.',
  metricas_disponiveis: false,
};

let state = unavailableState;

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

function number(value) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function formatNumber(value) {
  return number(value).toLocaleString('pt-BR');
}

function percent(part, total) {
  const denominator = number(total);
  if (!denominator) return 0;
  return Math.max(0, Math.min(100, Math.round((number(part) / denominator) * 100)));
}

function statusClass(status) {
  const normalized = String(status || '').toLowerCase();
  if (['safe', 'validado', 'pronto', 'ok', 'ativa', 'ativo', 'true'].includes(normalized)) return 'safe';
  if (['warn', 'teste', 'desconectada', 'desconectado', 'pendente'].includes(normalized)) return 'warn';
  if (['off', 'false', 'erro', 'indisponivel', 'indisponível', 'bloqueado'].includes(normalized)) return 'off';
  return 'info';
}

function isHealthy(data) {
  return data?.status === 'ok' && data?.onda1 && data?.seguranca && data?.instancia;
}

async function loadState() {
  updateApiStatus('Consultando dados', 'warn');
  updateQueueStatus('consultando', 'warn');

  try {
    const response = await fetch(DASHBOARD_ENDPOINT, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      cache: 'no-store',
      mode: 'cors',
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const payload = await response.json();

    if (!isHealthy(payload)) {
      throw new Error('Payload inválido');
    }

    state = payload;
    updateApiStatus('API conectada', 'safe');
    updateQueueStatus('normal', 'safe');
  } catch (error) {
    console.error('Falha ao carregar dashboard:', error);
    state = unavailableState;
    updateApiStatus('Dados indisponíveis', 'off');
    updateQueueStatus('indisponível', 'off');
  }
}

function updateApiStatus(label, status) {
  const element = document.querySelector('#apiStatus');
  if (!element) return;
  element.textContent = label;
  element.className = `status-pill ${statusClass(status)}`;
}

function updateQueueStatus(label, status) {
  const element = document.querySelector('#queueHealth');
  if (!element) return;
  element.textContent = label;
  element.className = `status-pill ${statusClass(status)}`;
}

function updateSendStatus() {
  const element = document.querySelector('#sendStatus');
  if (!element) return;

  const enabled = Boolean(state?.seguranca?.envio_habilitado);
  element.textContent = enabled ? 'Envio habilitado' : 'Envio bloqueado';
  element.className = `status-pill ${enabled ? 'safe' : 'off'}`;
}

function renderNavigation() {
  const nav = document.querySelector('#navList');
  nav.innerHTML = navigation
    .map(
      (item, index) => `
        <button class="nav-button ${index === 0 ? 'is-active' : ''}"
                id="tab-${escapeHtml(item.id)}"
                type="button"
                data-view="${escapeHtml(item.id)}">
          ${escapeHtml(item.label)}
        </button>
      `,
    )
    .join('');

  nav.addEventListener('click', (event) => {
    const button = event.target.closest('.nav-button');
    if (!button) return;

    document.querySelectorAll('.nav-button').forEach((el) => el.classList.remove('is-active'));
    document.querySelectorAll('.view').forEach((el) => el.classList.remove('is-active'));

    button.classList.add('is-active');
    document.querySelector(`#view-${button.dataset.view}`)?.classList.add('is-active');
  });
}

function renderUnavailable() {
  document.querySelector('#metricGrid').innerHTML = `
    <article class="metric-card">
      <span>Status</span>
      <strong>—</strong>
      <small>Dados temporariamente indisponíveis.</small>
    </article>
  `;

  document.querySelector('#operationTimeline').innerHTML = `
    <div class="timeline-item">
      <time>Agora</time>
      <div>
        <strong>Consulta indisponível</strong>
        <p>O painel não exibirá números fictícios.</p>
      </div>
      <span class="status-pill off">erro</span>
    </div>
  `;

  document.querySelector('#nextActions').innerHTML =
    '<li>Verificar a execução do workflow WF-DASH-01 no n8n.</li>';

  document.querySelector('#workflowFlow').innerHTML = '';
  document.querySelector('#workflowCards').innerHTML = '';
  document.querySelector('#campaignRows').innerHTML = '';
  document.querySelector('#consentBars').innerHTML = '';
  document.querySelector('#scopeSummary').innerHTML = '';
  document.querySelector('#securityRules').innerHTML = '';
  document.querySelector('#logList').innerHTML = '';
}

function renderMetrics() {
  const o = state.onda1;
  const metrics = [
    { label: 'Contatos na Onda 1', value: o.total_contatos, hint: 'Base controlada de TESTE' },
    { label: 'Elegíveis para opt-in', value: o.elegiveis_optin, hint: 'Pré-check validado' },
    {
      label: 'Elegíveis para campanha comum',
      value: o.elegiveis_campanha_comum,
      hint: 'Exige consentimento aceito',
    },
    { label: 'Envios realizados', value: o.envios, hint: 'Nenhum envio real autorizado' },
  ];

  document.querySelector('#metricGrid').innerHTML = metrics
    .map(
      (metric) => `
        <article class="metric-card">
          <span>${escapeHtml(metric.label)}</span>
          <strong>${escapeHtml(formatNumber(metric.value))}</strong>
          <small>${escapeHtml(metric.hint)}</small>
        </article>
      `,
    )
    .join('');
}

function renderTimeline() {
  const s = state.seguranca;
  const i = state.instancia;
  const items = [
    {
      time: 'Banco',
      title: 'Supabase conectado ao n8n',
      status: 'safe',
      detail: 'Consulta agregada somente leitura concluída.',
    },
    {
      time: 'Onda 1',
      title: `${formatNumber(state.onda1.total_contatos)} contatos controlados`,
      status: 'safe',
      detail: 'Sem exposição de nomes, telefones ou outros dados pessoais.',
    },
    {
      time: 'WhatsApp',
      title: i.status,
      status: s.whatsapp_conectado ? 'safe' : 'off',
      detail: `Instância ${i.nome}; limite ${i.limite_diario}/dia e ${i.limite_por_hora}/hora.`,
    },
    {
      time: 'Envios',
      title: s.envio_habilitado ? 'Habilitados' : 'Bloqueados',
      status: s.envio_habilitado ? 'safe' : 'off',
      detail: `Kill switch: ${s.sistema_ativo ? 'ligado' : 'desligado'}.`,
    },
  ];

  document.querySelector('#operationTimeline').innerHTML = items
    .map(
      (item) => `
        <div class="timeline-item">
          <time>${escapeHtml(item.time)}</time>
          <div>
            <strong>${escapeHtml(item.title)}</strong>
            <p>${escapeHtml(item.detail)}</p>
          </div>
          <span class="status-pill ${statusClass(item.status)}">${escapeHtml(item.status)}</span>
        </div>
      `,
    )
    .join('');
}

function renderNextActions() {
  const actions = [
    'Publicar esta versão do dashboard com dados reais e sem fallback fictício.',
    'Validar o retorno do TI sobre o deploy da Evolution API.',
    'Homologar a Evolution API sem conectar WhatsApp até a revisão dos flags LGPD.',
    'Depois, executar conexão controlada e plano de teste autorizado.',
  ];

  document.querySelector('#nextActions').innerHTML = actions
    .map((action) => `<li>${escapeHtml(action)}</li>`)
    .join('');
}

function renderWorkflows() {
  const workflows = Array.isArray(state.workflows) ? state.workflows : [];

  document.querySelector('#workflowFlow').innerHTML = workflows
    .map(
      (workflow) => `
        <article class="flow-node">
          <span class="status-pill ${statusClass(workflow.status)}">${escapeHtml(workflow.status)}</span>
          <strong>${escapeHtml(workflow.id)}</strong>
          <small>${escapeHtml(workflow.nome)}</small>
        </article>
      `,
    )
    .join('');

  document.querySelector('#workflowCards').innerHTML = workflows
    .map(
      (workflow) => `
        <article class="workflow-card">
          <span class="status-pill ${statusClass(workflow.status)}">${escapeHtml(workflow.status)}</span>
          <strong>${escapeHtml(workflow.id)} - ${escapeHtml(workflow.nome)}</strong>
          <small><b>Versão:</b> ${escapeHtml(workflow.versao)}</small>
          <small><b>Origem do status:</b> ${escapeHtml(workflow.origem_status)}</small>
        </article>
      `,
    )
    .join('');
}

function renderCampaigns() {
  const wf03 = (state.workflows || []).find((workflow) => workflow.id === 'WF-03');

  const rows = [
    {
      name: 'Opt-in LGPD - Onda 1',
      type: 'sistema',
      status: wf03?.status || 'PRONTO',
      eligible: state.onda1.elegiveis_optin,
      sent: state.onda1.envios,
      note: 'Pré-check concluído; disparo ainda não realizado.',
    },
  ];

  document.querySelector('#campaignRows').innerHTML = rows
    .map(
      (row) => `
        <tr>
          <td><strong>${escapeHtml(row.name)}</strong></td>
          <td>${escapeHtml(row.type)}</td>
          <td><span class="status-pill ${statusClass(row.status)}">${escapeHtml(row.status)}</span></td>
          <td>${escapeHtml(formatNumber(row.eligible))}</td>
          <td>${escapeHtml(formatNumber(row.sent))}</td>
          <td>${escapeHtml(row.note)}</td>
        </tr>
      `,
    )
    .join('');
}

function renderConsent() {
  const total = state.onda1.total_contatos;
  const items = [
    {
      label: 'Elegíveis para opt-in',
      value: percent(state.onda1.elegiveis_optin, total),
      detail: `${formatNumber(state.onda1.elegiveis_optin)} de ${formatNumber(total)}`,
    },
    {
      label: 'Elegíveis para campanha comum',
      value: percent(state.onda1.elegiveis_campanha_comum, total),
      detail: `${formatNumber(state.onda1.elegiveis_campanha_comum)} de ${formatNumber(total)}`,
    },
  ];

  document.querySelector('#consentBars').innerHTML = items
    .map(
      (item) => `
        <div class="bar-row">
          <strong>${escapeHtml(item.label)}</strong>
          <div class="bar-track">
            <div class="bar-fill" style="width: ${item.value}%"></div>
          </div>
          <span>${escapeHtml(item.detail)}</span>
        </div>
      `,
    )
    .join('');

  const scope = [
    ['Cidade', state.onda1.cidade],
    ['Tag do lote', state.onda1.tag_lote],
    ['Eventos de consentimento', formatNumber(state.onda1.eventos_consentimento)],
    ['Versão vigente', `v${state.consentimento.versao_vigente}`],
  ];

  document.querySelector('#scopeSummary').innerHTML = scope
    .map(
      ([term, description]) => `
        <div>
          <dt>${escapeHtml(term)}</dt>
          <dd>${escapeHtml(description)}</dd>
        </div>
      `,
    )
    .join('');
}

function renderSecurity() {
  const s = state.seguranca;
  const rules = [
    {
      title: 'Somente leitura',
      detail: s.somente_leitura ? 'Ativo. O workflow usa apenas SELECT e CTE.' : 'Revisar configuração.',
      status: s.somente_leitura,
    },
    {
      title: 'Dados pessoais',
      detail: s.dados_pessoais_expostos ? 'Alerta: exposição detectada.' : 'Nenhum dado pessoal retornado.',
      status: !s.dados_pessoais_expostos,
    },
    {
      title: 'Kill switch',
      detail: s.sistema_ativo ? 'Sistema ativo.' : 'Sistema desligado para disparos.',
      status: !s.sistema_ativo,
    },
    {
      title: 'WhatsApp',
      detail: s.whatsapp_conectado ? 'Conectado.' : 'Desconectado.',
      status: !s.whatsapp_conectado,
    },
  ];

  document.querySelector('#securityRules').innerHTML = rules
    .map(
      (rule) => `
        <article class="security-card">
          <strong>${escapeHtml(rule.title)}</strong>
          <small>${escapeHtml(rule.detail)}</small>
          <span class="status-pill ${rule.status ? 'safe' : 'off'}">${rule.status ? 'OK' : 'ALERTA'}</span>
        </article>
      `,
    )
    .join('');

  const logs = [
    { level: 'info', text: `Dados gerados em ${state.gerado_em || 'horário não informado'}.` },
    { level: 'info', text: `Instância ${state.instancia.nome}: ${state.instancia.status}.` },
    { level: 'info', text: `Consentimento vigente: versão ${state.consentimento.versao_vigente}.` },
    { level: 'aviso', text: `Envio habilitado: ${state.seguranca.envio_habilitado ? 'sim' : 'não'}.` },
  ];

  document.querySelector('#logList').innerHTML = logs
    .map(
      (log) => `
        <div class="log-entry">
          <span class="status-pill ${statusClass(log.level)}">${escapeHtml(log.level)}</span>
          <p>${escapeHtml(log.text)}</p>
        </div>
      `,
    )
    .join('');
}

function renderAll() {
  updateSendStatus();

  if (!isHealthy(state)) {
    renderUnavailable();
    return;
  }

  renderMetrics();
  renderTimeline();
  renderNextActions();
  renderWorkflows();
  renderCampaigns();
  renderConsent();
  renderSecurity();
}

function bindActions() {
  document.querySelector('#simulateRefresh')?.addEventListener('click', async () => {
    await loadState();
    renderAll();
  });
}

async function init() {
  renderNavigation();
  bindActions();
  await loadState();
  renderAll();
}

init();
