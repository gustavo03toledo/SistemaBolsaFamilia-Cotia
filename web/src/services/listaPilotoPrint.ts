import {
  detectarPeriodoListaPiloto,
  formatarTituloTopoListaPiloto,
  obterHorarioPadraoPeriodo
} from './listaPilotoBuilder.ts';
import type { PeriodoListaPiloto, PreviaCriacaoListaPiloto } from './listaPilotoBuilder.ts';
import {
  obterMetadadosEfetivosTurma,
  sanitizarSalaENrClasse
} from './listaPilotoMetadados.ts';
import type { MetadadosTurmaListaPiloto } from './listaPilotoMetadados.ts';
import { obterNomeTurmaDaPlanilha } from './sedExtractor.ts';
import type { TurmaListaPilotoDrive } from '../types/sbf.ts';

export const LARGURAS_COLUNAS_LISTA_PILOTO_PX = {
  rm: 59,
  nr: 35,
  nome: 366,
  situacao: 78,
  dataMov: 78,
  nascimento: 106,
  ra: 180,
  im: 68,
  observacoes: 200
} as const;

export const CORES_LISTA_PILOTO = {
  MANHA_HEADER: '#6D9EEB',
  TARDE_HEADER: '#6AA84F',
  LINHA_BRANCA: '#FFFFFF',
  ZEBRA_LINHA: '#F6F8F9',
  MOVIMENTACAO_LINHA: '#FFE599',
  OBS_ARROBA_MANHA: '#00FFFF',
  OBS_ARROBA_TARDE: '#D9EAD3'
} as const;

export interface LinhaImpressaoListaPiloto {
  rm: string;
  nr: number | string;
  nome: string;
  situacao: string;
  dataMovimentacao: string;
  dataNascimento: string;
  ra: string;
  direitoImagem: string;
  observacoes: string;
}

export interface DadosImpressaoListaPiloto {
  tituloTopo: string;
  periodo: PeriodoListaPiloto;
  sala: string;
  classe: string;
  horarios: string;
  anoLetivo: string;
  professora: string;
  nrClasse: string;
  linhas: LinhaImpressaoListaPiloto[];
  usarListrasSuaves?: boolean;
}

function escaparHtml(valor: unknown): string {
  return String(valor ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function garantirPeriodoNoNomeClasse(classe: string, periodo: PeriodoListaPiloto): string {
  const limpo = String(classe || '').trim();
  if (!limpo) return periodo === 'TARDE' ? 'TARDE' : 'MANHÃ';
  const semAcento = limpo
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase();
  if (/\b(MANHA|TARDE|INTEGRAL|NOITE)\b/.test(semAcento)) {
    return limpo;
  }
  return `${limpo} ${periodo === 'TARDE' ? 'TARDE' : 'MANHÃ'}`;
}

export function construirDadosImpressaoDeTurmaPiloto(
  turma: TurmaListaPilotoDrive,
  extras?: {
    nrClasse?: string;
    anoLetivoFallback?: string;
    usarListrasSuaves?: boolean;
    metadadosSalvosMapa?: Record<string, MetadadosTurmaListaPiloto>;
  }
): DadosImpressaoListaPiloto {
  const classeBase = obterNomeTurmaDaPlanilha(turma.planilhaNome || turma.turmaExibicao);
  const meta = obterMetadadosEfetivosTurma(turma, extras?.metadadosSalvosMapa || {}, {
    nrClasseFallback: extras?.nrClasse,
    anoLetivoFallback: extras?.anoLetivoFallback
  });
  const classe = garantirPeriodoNoNomeClasse(classeBase, meta.periodo);
  const tituloTopo = formatarTituloTopoListaPiloto(classeBase, turma.turmaCodigo);

  const alunosOrdenados = [...(turma.alunos || [])].sort(
    (a, b) => (a.nr || 9999) - (b.nr || 9999) || (a.linhaPlanilha || 0) - (b.linhaPlanilha || 0)
  );

  return {
    tituloTopo,
    periodo: meta.periodo,
    sala: meta.sala,
    classe,
    horarios: meta.horarios,
    anoLetivo: meta.anoLetivo,
    professora: meta.professora,
    nrClasse: meta.nrClasse,
    usarListrasSuaves: extras?.usarListrasSuaves ?? true,
    linhas: alunosOrdenados.map((al) => ({
      rm: String(al.rm || '').trim(),
      nr: al.nr ?? '',
      nome: String(al.nome || '').trim(),
      situacao: String(al.situacao || '').trim(),
      dataMovimentacao: String(al.dataMovimentacao || '').trim(),
      dataNascimento: String(al.dataNascimento || '').trim(),
      ra: String(al.ra || '').trim(),
      direitoImagem: String(al.direitoImagem || '').trim(),
      observacoes: String(al.observacoes || '').trim()
    }))
  };
}

export function construirDadosImpressaoDePrevia(
  previa: PreviaCriacaoListaPiloto,
  usarListrasSuaves = true
): DadosImpressaoListaPiloto {
  const { sala, nrClasse } = sanitizarSalaENrClasse(previa.sala, previa.nrClasse);
  return {
    tituloTopo: previa.tituloTopo,
    periodo: previa.periodo,
    sala,
    classe: garantirPeriodoNoNomeClasse(previa.classe, previa.periodo),
    horarios: previa.horarios,
    anoLetivo: previa.anoLetivo,
    professora: previa.professora,
    nrClasse,
    usarListrasSuaves,
    linhas: previa.linhas.map((l) => ({ ...l }))
  };
}

/**
 * Gera o documento HTML em A4 VERTICAL (retrato) fiel às planilhas oficiais da Lista Piloto:
 * - @page A4 portrait com margens seguras para impressora comum (sem cortar título no topo);
 * - Título Arial 20 negrito centralizado, linhas de cabeçalho Arial 12 negrito e tabela Roboto 12
 *   recalculados proporcionalmente para a largura útil do A4 vertical (198mm) a partir das
 *   larguras da planilha oficial (59, 35, 366, 78, 78, 106, 180, 68, 200 px);
 * - Cabeçalhos de coluna em texto puro e inteiro (quebra controlada somente em DATA MOV.);
 * - Cores exatas por período (Manhã #6D9EEB / Tarde #6AA84F), linha inteira #FFE599 quando SIT.
 *   preenchida e destaque somente na célula OBSERVAÇÕES quando contiver "@" (#00FFFF / #D9EAD3).
 */
export function gerarHtmlImpressaoListaPiloto(dados: DadosImpressaoListaPiloto): string {
  const periodo: PeriodoListaPiloto =
    dados.periodo === 'TARDE' || dados.periodo === 'MANHA'
      ? dados.periodo
      : detectarPeriodoListaPiloto(dados.classe, dados.horarios);
  const corCabecalho =
    periodo === 'TARDE' ? CORES_LISTA_PILOTO.TARDE_HEADER : CORES_LISTA_PILOTO.MANHA_HEADER;
  const corArrobaObs =
    periodo === 'TARDE'
      ? CORES_LISTA_PILOTO.OBS_ARROBA_TARDE
      : CORES_LISTA_PILOTO.OBS_ARROBA_MANHA;
  const usarListras = dados.usarListrasSuaves !== false;

  // Garantir estritamente SALA separada de NR CLASSE
  const { sala, nrClasse } = sanitizarSalaENrClasse(dados.sala, dados.nrClasse);
  const classeExibir = garantirPeriodoNoNomeClasse(dados.classe || dados.tituloTopo, periodo);
  const horariosExibir =
    String(dados.horarios || '').trim() || obterHorarioPadraoPeriodo(periodo);
  const anoExibir = String(dados.anoLetivo || '').trim() || String(new Date().getFullYear());
  const profExibir = String(dados.professora || '').trim();

  const totalPx =
    LARGURAS_COLUNAS_LISTA_PILOTO_PX.rm +
    LARGURAS_COLUNAS_LISTA_PILOTO_PX.nr +
    LARGURAS_COLUNAS_LISTA_PILOTO_PX.nome +
    LARGURAS_COLUNAS_LISTA_PILOTO_PX.situacao +
    LARGURAS_COLUNAS_LISTA_PILOTO_PX.dataMov +
    LARGURAS_COLUNAS_LISTA_PILOTO_PX.nascimento +
    LARGURAS_COLUNAS_LISTA_PILOTO_PX.ra +
    LARGURAS_COLUNAS_LISTA_PILOTO_PX.im +
    LARGURAS_COLUNAS_LISTA_PILOTO_PX.observacoes;

  const pct = (px: number) => `${((px / totalPx) * 100).toFixed(2)}%`;

  const linhasHtml = (dados.linhas || [])
    .map((al, idx) => {
      const temSituacao = String(al.situacao || '').trim().length > 0;
      const obsTexto = String(al.observacoes || '').trim();
      const temArroba = obsTexto.includes('@');

      const bgLinha = temSituacao
        ? CORES_LISTA_PILOTO.MOVIMENTACAO_LINHA
        : usarListras && idx % 2 === 1
        ? CORES_LISTA_PILOTO.ZEBRA_LINHA
        : CORES_LISTA_PILOTO.LINHA_BRANCA;

      const classeTr = temSituacao
        ? 'linha-aluno linha-movimentada'
        : usarListras && idx % 2 === 1
        ? 'linha-aluno linha-zebra'
        : 'linha-aluno';

      const styleTdObs = temArroba
        ? ` style="background-color: ${corArrobaObs} !important;"`
        : '';
      const classeTdObs = temArroba ? 'col-obs celula-obs-arroba' : 'col-obs';

      return `
        <tr class="${classeTr}" style="background-color: ${bgLinha} !important;">
          <td class="col-rm">${escaparHtml(al.rm)}</td>
          <td class="col-nr">${escaparHtml(al.nr)}</td>
          <td class="col-nome">${escaparHtml(al.nome)}</td>
          <td class="col-sit">${escaparHtml(al.situacao)}</td>
          <td class="col-datamov">${escaparHtml(al.dataMovimentacao)}</td>
          <td class="col-nasc">${escaparHtml(al.dataNascimento)}</td>
          <td class="col-ra">${escaparHtml(al.ra)}</td>
          <td class="col-im">${escaparHtml(al.direitoImagem)}</td>
          <td class="${classeTdObs}"${styleTdObs}>${escaparHtml(obsTexto)}</td>
        </tr>`;
    })
    .join('');

  const salaHtml = sala
    ? `SALA ${escaparHtml(sala)}`
    : `SALA <span class="linha-manual linha-manual-curta"></span>`;

  const profHtml = profExibir
    ? `PROFESSORA: ${escaparHtml(profExibir)}`
    : `PROFESSORA: <span class="linha-manual linha-manual-longa"></span>`;

  const nrClasseHtml = nrClasse
    ? `NR CLASSE: ${escaparHtml(nrClasse)}`
    : `NR CLASSE: <span class="linha-manual linha-manual-media"></span>`;

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <title>Lista Piloto — ${escaparHtml(classeExibir)}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Roboto:wght@400;700&display=swap" rel="stylesheet" />
  <style>
    /* Equivalência de escala da planilha oficial (1170px) para A4 vertical útil (198mm ≈ 748px) */
    :root {
      --escala-titulo-a4: 0.85;
      --escala-info-a4: 0.72;
      --escala-tabela-a4: 0.65;
    }

    @page {
      size: A4 portrait;
      margin: 8mm 6mm;
    }

    * {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }

    html, body {
      margin: 0;
      padding: 0;
      width: 100%;
      background: #ffffff;
      color: #000000;
    }

    .piloto-sheet {
      width: 100%;
      max-width: 198mm;
      margin: 0 auto;
    }

    /* Título da turma: Arial 20 negrito centralizado com respiro superior e inferior */
    .piloto-titulo-box {
      border: 1px solid #000000;
      border-bottom: none;
      background: #ffffff;
      padding: 5px 6px 6px 6px;
      text-align: center;
    }

    .piloto-titulo {
      font-family: Arial, Helvetica, sans-serif;
      font-size: calc(20pt * var(--escala-titulo-a4));
      font-weight: 700;
      line-height: 1.2;
      margin: 0;
      color: #000000;
      letter-spacing: 0.01em;
    }

    /* Linhas 1 e 2 de metadados: Arial 12 negrito distribuído pela largura */
    .piloto-meta-table {
      width: 100%;
      border-collapse: collapse;
      table-layout: fixed;
      font-family: Arial, Helvetica, sans-serif;
      font-size: calc(12pt * var(--escala-info-a4));
      font-weight: 700;
      line-height: 1.25;
      color: #000000;
      background: #ffffff;
    }

    .piloto-meta-table td {
      border: 1px solid #000000;
      border-bottom: none;
      padding: 3.5px 5px;
      vertical-align: middle;
      white-space: nowrap;
      overflow: hidden;
    }

    .meta-sala {
      width: 14%;
      text-align: left;
    }

    .meta-classe {
      width: 34%;
      text-align: left;
    }

    .meta-horarios {
      width: 33%;
      text-align: center;
    }

    .meta-ano {
      width: 19%;
      text-align: right;
    }

    .meta-professora {
      width: 65%;
      text-align: left;
    }

    .meta-nrclasse {
      width: 35%;
      text-align: right;
    }

    .linha-manual {
      display: inline-block;
      border-bottom: 1px solid #000000;
      vertical-align: baseline;
      height: 0.9em;
    }

    .linha-manual-curta {
      width: 24px;
    }

    .linha-manual-media {
      width: 86px;
    }

    .linha-manual-longa {
      width: 185px;
    }

    /* Tabela principal: Roboto 12 proporcional à planilha oficial no A4 vertical */
    table.piloto-table {
      width: 100%;
      border-collapse: collapse;
      table-layout: fixed;
      font-family: 'Roboto', Arial, Helvetica, sans-serif;
      font-size: calc(12pt * var(--escala-tabela-a4));
      color: #000000;
    }

    table.piloto-table thead {
      display: table-header-group;
    }

    table.piloto-table tr {
      break-inside: avoid;
      page-break-inside: avoid;
    }

    table.piloto-table th {
      background-color: ${corCabecalho} !important;
      color: #000000;
      font-family: 'Roboto', Arial, Helvetica, sans-serif;
      font-size: calc(12pt * var(--escala-tabela-a4));
      font-weight: 700;
      text-align: center;
      vertical-align: middle;
      border: 1px solid #000000;
      padding: 4px 2px;
      line-height: 1.15;
      white-space: nowrap;
    }

    table.piloto-table th.th-datamov {
      white-space: normal;
      line-height: 1.08;
    }

    table.piloto-table td {
      font-family: 'Roboto', Arial, Helvetica, sans-serif;
      font-size: calc(12pt * var(--escala-tabela-a4));
      font-weight: 400;
      vertical-align: middle;
      border: 1px solid #000000;
      padding: 3px 3px;
      height: 20px;
      line-height: 1.2;
    }

    table.piloto-table td.col-rm,
    table.piloto-table td.col-nr,
    table.piloto-table td.col-sit,
    table.piloto-table td.col-datamov,
    table.piloto-table td.col-nasc,
    table.piloto-table td.col-ra,
    table.piloto-table td.col-im {
      text-align: center;
      white-space: nowrap;
      padding-left: 1.5px;
      padding-right: 1.5px;
    }

    table.piloto-table td.col-nr {
      font-weight: 700;
    }

    table.piloto-table td.col-nome {
      text-align: left;
      padding-left: 4px;
      padding-right: 4px;
      overflow-wrap: break-word;
      word-break: normal;
    }

    table.piloto-table td.col-obs {
      text-align: center;
      padding-left: 3px;
      padding-right: 3px;
      overflow-wrap: break-word;
      word-break: normal;
    }

    @media screen {
      body {
        background: #f1f5f9;
        padding: 12px;
      }
      .piloto-sheet {
        background: #ffffff;
        padding: 8mm 6mm;
        box-shadow: 0 2px 12px rgba(15, 23, 42, 0.12);
      }
    }
  </style>
</head>
<body data-periodo="${periodo}" data-orientacao="portrait">
  <div class="piloto-sheet">
    <div class="piloto-titulo-box">
      <h1 class="piloto-titulo">${escaparHtml(dados.tituloTopo)}</h1>
    </div>

    <table class="piloto-meta-table" aria-label="Dados da turma">
      <tbody>
        <tr>
          <td class="meta-sala">${salaHtml}</td>
          <td class="meta-classe">CLASSE: ${escaparHtml(classeExibir)}</td>
          <td class="meta-horarios">HORARIOS: ${escaparHtml(horariosExibir)}</td>
          <td class="meta-ano">ANO LETIVO: ${escaparHtml(anoExibir)}</td>
        </tr>
      </tbody>
    </table>

    <table class="piloto-meta-table" aria-label="Professora e número da classe">
      <tbody>
        <tr>
          <td class="meta-professora">${profHtml}</td>
          <td class="meta-nrclasse">${nrClasseHtml}</td>
        </tr>
      </tbody>
    </table>

    <table class="piloto-table">
      <colgroup>
        <col style="width: ${pct(LARGURAS_COLUNAS_LISTA_PILOTO_PX.rm)}" />
        <col style="width: ${pct(LARGURAS_COLUNAS_LISTA_PILOTO_PX.nr)}" />
        <col style="width: ${pct(LARGURAS_COLUNAS_LISTA_PILOTO_PX.nome)}" />
        <col style="width: ${pct(LARGURAS_COLUNAS_LISTA_PILOTO_PX.situacao)}" />
        <col style="width: ${pct(LARGURAS_COLUNAS_LISTA_PILOTO_PX.dataMov)}" />
        <col style="width: ${pct(LARGURAS_COLUNAS_LISTA_PILOTO_PX.nascimento)}" />
        <col style="width: ${pct(LARGURAS_COLUNAS_LISTA_PILOTO_PX.ra)}" />
        <col style="width: ${pct(LARGURAS_COLUNAS_LISTA_PILOTO_PX.im)}" />
        <col style="width: ${pct(LARGURAS_COLUNAS_LISTA_PILOTO_PX.observacoes)}" />
      </colgroup>
      <thead>
        <tr>
          <th>RM</th>
          <th>N&deg;</th>
          <th>NOME</th>
          <th>SIT.</th>
          <th class="th-datamov">DATA<br />MOV.</th>
          <th>NASC.</th>
          <th>RA</th>
          <th>IM</th>
          <th>OBSERVA&Ccedil;&Otilde;ES</th>
        </tr>
      </thead>
      <tbody>
        ${linhasHtml}
      </tbody>
    </table>
  </div>
</body>
</html>`;
}

/**
 * Abre a impressão A4 vertical (retrato) da Lista Piloto via iframe oculto dimensionado em A4,
 * aguardando fontes carregarem antes de disparar o diálogo de impressão (papel ou PDF).
 */
export function imprimirListaPilotoA4(dados: DadosImpressaoListaPiloto): void {
  const html = gerarHtmlImpressaoListaPiloto(dados);
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.left = '-10000px';
  iframe.style.top = '0';
  iframe.style.width = '210mm';
  iframe.style.height = '297mm';
  iframe.style.border = '0';
  iframe.style.opacity = '0';
  iframe.style.pointerEvents = 'none';
  iframe.setAttribute('aria-hidden', 'true');
  document.body.appendChild(iframe);

  const win = iframe.contentWindow;
  const doc = win?.document;
  if (doc && win) {
    doc.open();
    doc.write(html);
    doc.close();

    const remover = () => {
      setTimeout(() => {
        if (iframe.parentNode) {
          iframe.parentNode.removeChild(iframe);
        }
      }, 600);
    };

    let impresso = false;
    const dispararImpressao = () => {
      if (impresso) return;
      impresso = true;
      win.addEventListener('afterprint', remover, { once: true });
      win.focus();
      win.print();
      setTimeout(remover, 60000);
    };

    const fontsReady = (doc as any).fonts?.ready;
    if (fontsReady && typeof fontsReady.then === 'function') {
      Promise.race([
        fontsReady,
        new Promise((resolve) => setTimeout(resolve, 450))
      ]).then(() => setTimeout(dispararImpressao, 60));
    } else {
      setTimeout(dispararImpressao, 250);
    }
  } else {
    if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
    const popup = window.open('', '_blank', 'width=840,height=1080');
    if (popup) {
      popup.document.open();
      popup.document.write(html);
      popup.document.close();
      popup.focus();
      popup.print();
    } else {
      alert('Não foi possível abrir a janela de impressão neste navegador.');
    }
  }
}
