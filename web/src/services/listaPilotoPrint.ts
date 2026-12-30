import {
  detectarPeriodoListaPiloto,
  formatarTituloTopoListaPiloto,
  obterHorarioPadraoPeriodo
} from './listaPilotoBuilder.ts';
import type { PeriodoListaPiloto, PreviaCriacaoListaPiloto } from './listaPilotoBuilder.ts';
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

export function construirDadosImpressaoDeTurmaPiloto(
  turma: TurmaListaPilotoDrive,
  extras?: {
    nrClasse?: string;
    anoLetivoFallback?: string;
    usarListrasSuaves?: boolean;
  }
): DadosImpressaoListaPiloto {
  const classe = obterNomeTurmaDaPlanilha(turma.planilhaNome || turma.turmaExibicao);
  const periodo = detectarPeriodoListaPiloto(
    `${turma.planilhaNome || ''} ${turma.turmaExibicao || ''}`,
    turma.horarios
  );
  const horarios = (turma.horarios || '').trim() || obterHorarioPadraoPeriodo(periodo);
  const tituloTopo = formatarTituloTopoListaPiloto(classe, turma.turmaCodigo);

  const alunosOrdenados = [...(turma.alunos || [])].sort(
    (a, b) => (a.nr || 9999) - (b.nr || 9999) || (a.linhaPlanilha || 0) - (b.linhaPlanilha || 0)
  );

  return {
    tituloTopo,
    periodo,
    sala: String(turma.sala || '').trim(),
    classe,
    horarios,
    anoLetivo: String(turma.anoLetivo || extras?.anoLetivoFallback || new Date().getFullYear()).trim(),
    professora: String(turma.professora || '').trim(),
    nrClasse: String(turma.nrClasse || extras?.nrClasse || '').trim(),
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
  return {
    tituloTopo: previa.tituloTopo,
    periodo: previa.periodo,
    sala: previa.sala,
    classe: previa.classe,
    horarios: previa.horarios,
    anoLetivo: previa.anoLetivo,
    professora: previa.professora,
    nrClasse: previa.nrClasse,
    usarListrasSuaves,
    linhas: previa.linhas.map((l) => ({ ...l }))
  };
}

/**
 * Gera o documento HTML fiel às planilhas reais de Lista Piloto (Manhã / Tarde) pronto para
 * impressão A4 (papel ou PDF do navegador) com cores exatas e repetição de cabeçalho.
 */
export function gerarHtmlImpressaoListaPiloto(dados: DadosImpressaoListaPiloto): string {
  const periodo: PeriodoListaPiloto = dados.periodo === 'TARDE' ? 'TARDE' : 'MANHA';
  const corCabecalho =
    periodo === 'TARDE' ? CORES_LISTA_PILOTO.TARDE_HEADER : CORES_LISTA_PILOTO.MANHA_HEADER;
  const corArrobaObs =
    periodo === 'TARDE'
      ? CORES_LISTA_PILOTO.OBS_ARROBA_TARDE
      : CORES_LISTA_PILOTO.OBS_ARROBA_MANHA;
  const usarListras = dados.usarListrasSuaves !== false;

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

  const horariosExibir =
    String(dados.horarios || '').trim() || obterHorarioPadraoPeriodo(periodo);

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <title>Lista Piloto — ${escaparHtml(dados.classe || dados.tituloTopo)}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Roboto:wght@400;700&display=swap" rel="stylesheet" />
  <style>
    @page {
      size: A4 landscape;
      margin: 7mm;
    }

    * {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }

    html, body {
      margin: 0;
      padding: 0;
      background: #ffffff;
      color: #000000;
    }

    .piloto-sheet {
      width: 100%;
    }

    .piloto-titulo {
      font-family: Arial, Helvetica, sans-serif;
      font-size: 20pt;
      font-weight: 700;
      text-align: center;
      line-height: 1.2;
      margin: 0 0 4px 0;
      padding: 2px 0;
      color: #000000;
    }

    .piloto-info-linha {
      font-family: Arial, Helvetica, sans-serif;
      font-size: 12pt;
      font-weight: 700;
      line-height: 1.35;
      color: #000000;
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: center;
      gap: 6px 14px;
      padding: 2px 4px;
      border: 1px solid #000000;
      border-bottom: none;
      background: #ffffff;
    }

    .piloto-info-item {
      white-space: nowrap;
    }

    .piloto-info-item-grow {
      flex: 1 1 auto;
    }

    table.piloto-table {
      width: 100%;
      border-collapse: collapse;
      table-layout: fixed;
      font-family: 'Roboto', Arial, Helvetica, sans-serif;
      font-size: 12pt;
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
      font-size: 12pt;
      font-weight: 700;
      text-align: center;
      vertical-align: middle;
      border: 1px solid #000000;
      padding: 4px 3px;
      line-height: 1.15;
      overflow-wrap: break-word;
    }

    table.piloto-table td {
      font-family: 'Roboto', Arial, Helvetica, sans-serif;
      font-size: 12pt;
      font-weight: 400;
      vertical-align: middle;
      border: 1px solid #000000;
      padding: 3px 4px;
      line-height: 1.2;
      overflow-wrap: break-word;
      word-break: break-word;
    }

    table.piloto-table td.col-rm,
    table.piloto-table td.col-nr,
    table.piloto-table td.col-sit,
    table.piloto-table td.col-datamov,
    table.piloto-table td.col-nasc,
    table.piloto-table td.col-im {
      text-align: center;
    }

    table.piloto-table td.col-nr {
      font-weight: 700;
    }

    table.piloto-table td.col-nome {
      text-align: left;
    }

    table.piloto-table td.col-ra {
      text-align: center;
      white-space: nowrap;
    }

    table.piloto-table td.col-obs {
      text-align: left;
    }
  </style>
</head>
<body data-periodo="${periodo}">
  <div class="piloto-sheet">
    <h1 class="piloto-titulo">${escaparHtml(dados.tituloTopo)}</h1>

    <div class="piloto-info-linha">
      <span class="piloto-info-item">SALA ${escaparHtml(dados.sala || '____')}</span>
      <span class="piloto-info-item">CLASSE: ${escaparHtml(dados.classe)}</span>
      <span class="piloto-info-item">HORARIOS: ${escaparHtml(horariosExibir)}</span>
      <span class="piloto-info-item">ANO LETIVO: ${escaparHtml(dados.anoLetivo)}</span>
    </div>

    <div class="piloto-info-linha">
      <span class="piloto-info-item-grow">PROFESSORA: ${escaparHtml(dados.professora || '________________________________')}</span>
      <span class="piloto-info-item">NR CLASSE: ${escaparHtml(dados.nrClasse || '____________')}</span>
    </div>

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
          <th>N°</th>
          <th>NOME</th>
          <th>SIT.</th>
          <th>DATA MOV.</th>
          <th>NASC.</th>
          <th>RA</th>
          <th>IM</th>
          <th>OBSERVAÇÕES</th>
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
 * Abre a impressão A4 da Lista Piloto via iframe oculto (pronto para papel ou "Salvar como PDF").
 */
export function imprimirListaPilotoA4(dados: DadosImpressaoListaPiloto): void {
  const html = gerarHtmlImpressaoListaPiloto(dados);
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.setAttribute('aria-hidden', 'true');
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow?.document;
  if (doc && iframe.contentWindow) {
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

    iframe.contentWindow.addEventListener('afterprint', remover, { once: true });
    setTimeout(() => {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
      setTimeout(remover, 60000);
    }, 250);
  } else {
    if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
    const win = window.open('', '_blank', 'width=1180,height=780');
    if (win) {
      win.document.open();
      win.document.write(html);
      win.document.close();
      win.focus();
      win.print();
    } else {
      alert('Não foi possível abrir a janela de impressão neste navegador.');
    }
  }
}
