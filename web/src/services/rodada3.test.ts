import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import {
  extrairDiaMesCurto,
  extrairRaBaseLimpo,
  extrairRelatorioSedDePaginasItens,
  normalizarNomeAluno,
  normalizarSituacaoEscolar
} from './sedExtractor.ts';
import {
  construirPreviaListaPilotoDeSed,
  montarPayloadCriarListaPilotoSed
} from './listaPilotoBuilder.ts';
import {
  construirDadosImpressaoDePrevia,
  construirDadosImpressaoDeTurmaPiloto,
  CORES_LISTA_PILOTO,
  gerarHtmlImpressaoListaPiloto
} from './listaPilotoPrint.ts';
import {
  obterMetadadosEfetivosTurma,
  sanitizarMetadadosTurma,
  sanitizarSalaENrClasse
} from './listaPilotoMetadados.ts';
import {
  cruzarAtestadosComListaAbaixoLimite,
  cruzarAtestadosParaAlunoBolsa,
  resolverPeriodoBimestre
} from './atestadosBolsaMatcher.ts';
import type { AtestadoChamadaRegistro } from './atestadosBolsaMatcher.ts';
import { subscribeGasActivity, withGlobalLoading } from './gasApi.ts';
import type { GasActivitySnapshot } from './gasApi.ts';
import type { AlunoListaPilotoDrive, TurmaListaPilotoDrive } from '../types/sbf.ts';

function pdfItem(str: string, x: number, y: number, width?: number, fontSize = 8) {
  const w = width ?? Math.max(4, str.length * fontSize * 0.52);
  return {
    str,
    width: w,
    transform: [fontSize, 0, 0, fontSize, x, y]
  };
}

function criarPaginaSinteticaSed(turma = '1° ANO A MANHA ANUAL', nrClasse = '990100001') {
  return [
    pdfItem('Ano Letivo:', 10, 831.5),
    pdfItem('2027', 60, 831.1),
    pdfItem('Data:', 460, 830.7),
    pdfItem('10/02/2027, 09:00:00', 480, 830.3),
    pdfItem('Escola:', 10, 805.2),
    pdfItem('99999 - ESCOLA SINTETICA TESTE', 40, 804.8),
    pdfItem('NR. Classe:', 465, 804.5),
    pdfItem(nrClasse, 510, 804.1),
    pdfItem('Turma:', 10, 777.5),
    pdfItem(turma, 60, 777.1),
    pdfItem('Sala:', 360, 777.1),
    pdfItem('04', 390, 777.1),
    pdfItem('Ativos:', 10, 764.7),
    pdfItem('1', 40, 764.3),
    pdfItem('Cadastrados:', 490, 761.7),
    pdfItem('2', 540, 761.7),
    // Cabeçalho 2 linhas da tabela SED
    pdfItem('Série', 15, 748.2, 18),
    pdfItem('Nr', 42.2, 748.2, 8.4),
    pdfItem('Nome', 96.6, 748.2, 21.5),
    pdfItem('do', 120.1, 748.2, 9.1),
    pdfItem('Aluno', 131.1, 748.2, 20.6),
    pdfItem('RA', 219.3, 748.2, 10.1),
    pdfItem('Dig.', 265.5, 748.2, 13.7),
    pdfItem('UF', 298.5, 748.2, 9.7),
    pdfItem('Data', 342.6, 748.2, 16.6),
    pdfItem('de', 361.2, 748.2, 8.7),
    pdfItem('Situação', 399.2, 748.2, 31.2),
    pdfItem('Data', 465.5, 748.2, 16.5),
    pdfItem('Deficiência', 529.1, 748.2, 39.2),
    pdfItem('RA', 267.3, 738.8, 10.1),
    pdfItem('RA', 298.3, 738.8, 10.1),
    pdfItem('Nascimento', 334.7, 738.8, 43.1),
    pdfItem('Movimentação', 447.2, 738.8, 53.0),
    // Aluno 1: ATIVO
    pdfItem('1', 21.7, 720.0, 4.5),
    pdfItem('1', 44.1, 720.0, 4.5),
    pdfItem('LAURA', 80, 720.0, 28),
    pdfItem('EXEMPLO', 110, 720.0, 36),
    pdfItem('PEREIRA', 148, 720.0, 36),
    pdfItem('000700000001', 197.4, 720.0, 53.9),
    pdfItem('3', 270.1, 720.0, 4.5),
    pdfItem('SP', 298.5, 720.0, 9.7),
    pdfItem('15/04/2020', 335.0, 720.0, 42.5),
    pdfItem('ATIVO', 403.7, 720.0, 22.2),
    pdfItem('01/02/2027', 452.5, 720.0, 42.5),
    // Aluno 2: TRAN (movimentado)
    pdfItem('1', 21.7, 705.0, 4.5),
    pdfItem('2', 44.1, 705.0, 4.5),
    pdfItem('PEDRO', 80, 705.0, 28),
    pdfItem('FICTICIO', 110, 705.0, 36),
    pdfItem('ALVES', 148, 705.0, 28),
    pdfItem('000700000002', 197.4, 705.0, 53.9),
    pdfItem('X', 270.1, 705.0, 5.0),
    pdfItem('SP', 298.5, 705.0, 9.7),
    pdfItem('22/09/2020', 335.0, 705.0, 42.5),
    pdfItem('TRAN', 403.7, 705.0, 22.2),
    pdfItem('08/02/2027', 452.5, 705.0, 42.5)
  ];
}

function criarAlunoPiloto(overrides: Partial<AlunoListaPilotoDrive>): AlunoListaPilotoDrive {
  const nome = overrides.nome ?? 'ALUNO EXEMPLO TESTE';
  const ra = overrides.ra ?? '700000001-3';
  const sit = overrides.situacao ?? '';
  const dataMov = overrides.dataMovimentacao ?? '';
  return {
    linhaPlanilha: overrides.linhaPlanilha ?? 5,
    rm: overrides.rm ?? '4501',
    nr: overrides.nr ?? 1,
    nome,
    nomeNormalizado: overrides.nomeNormalizado ?? normalizarNomeAluno(nome),
    situacao: sit,
    situacaoNormalizada: overrides.situacaoNormalizada ?? normalizarSituacaoEscolar(sit),
    dataMovimentacao: dataMov,
    dataMovimentacaoCurta: overrides.dataMovimentacaoCurta ?? extrairDiaMesCurto(dataMov),
    dataNascimento: overrides.dataNascimento ?? '15/04/2020',
    ra,
    raLimpo: overrides.raLimpo ?? extrairRaBaseLimpo(ra),
    direitoImagem: overrides.direitoImagem ?? 'P+UE',
    observacoes: overrides.observacoes ?? ''
  };
}

function criarTurmaPiloto(
  overrides: Partial<TurmaListaPilotoDrive>,
  alunos: AlunoListaPilotoDrive[] = []
): TurmaListaPilotoDrive {
  return {
    idUnico: overrides.idUnico ?? 'planilha-1::Lista Piloto',
    planilhaId: overrides.planilhaId ?? 'planilha-1',
    planilhaNome: overrides.planilhaNome ?? '1° ANO A MANHÃ',
    planilhaUrl: overrides.planilhaUrl ?? 'https://docs.google.com/spreadsheets/d/planilha-1',
    mimeType: 'application/vnd.google-apps.spreadsheet',
    editavelNoSheets: true,
    nomeAba: overrides.nomeAba ?? 'Lista Piloto',
    turmaCodigo: overrides.turmaCodigo ?? 'FUND_1A',
    turmaExibicao: overrides.turmaExibicao ?? '1° ANO A MANHÃ',
    sala: overrides.sala ?? '04',
    professora: overrides.professora ?? 'PROFª TESTE',
    horarios: overrides.horarios ?? '07:00 AS 11:40',
    anoLetivo: overrides.anoLetivo ?? '2027',
    nrClasse: overrides.nrClasse ?? '990100001',
    linhaCabecalho: 4,
    ultimaLinhaComAluno: 4 + alunos.length,
    proximaLinhaDisponivel: 5 + alunos.length,
    totalAlunos: alunos.length,
    totalAtivos: alunos.filter((a) => a.situacaoNormalizada === 'ATIVO').length,
    totalMovimentados: alunos.filter((a) => a.situacaoNormalizada !== 'ATIVO').length,
    alunos
  };
}

test('R3-1. Criar Lista Piloto a partir de extração sintética do SED: nasce com dados do SED e RM/IM/Observações vazios', () => {
  const extraido = extrairRelatorioSedDePaginasItens([
    { pageNumber: 1, items: criarPaginaSinteticaSed('1° ANO A MANHA ANUAL', '990100001') }
  ]);
  assert.equal(extraido.turmas.length, 1);

  const turmaSed = extraido.turmas[0];
  const previa = construirPreviaListaPilotoDeSed(turmaSed, [], {
    professora: 'PROFESSORA EXEMPLO'
  });

  assert.equal(previa.jaExiste, false);
  assert.equal(previa.turmaExistente, null);
  assert.equal(previa.tituloTopo, '1° A');
  assert.equal(previa.periodo, 'MANHA');
  assert.equal(previa.horarios, '07:00 AS 11:40');
  assert.equal(previa.sala, '04');
  assert.equal(previa.nrClasse, '990100001');
  assert.equal(previa.totalAlunos, 2);
  assert.equal(previa.totalAtivos, 1);
  assert.equal(previa.totalMovimentados, 1);

  // Aluno 1 (ATIVO): dados do SED preenchidos, RM/IM/Observações vazios, sem MS automática
  const l1 = previa.linhas[0];
  assert.equal(l1.nr, 1);
  assert.equal(l1.nome, 'LAURA EXEMPLO PEREIRA');
  assert.equal(l1.ra, '700000001-3');
  assert.equal(l1.dataNascimento, '15/04/2020');
  assert.equal(l1.situacao, '');
  assert.equal(l1.dataMovimentacao, '');
  assert.equal(l1.rm, '');
  assert.equal(l1.direitoImagem, '');
  assert.equal(l1.observacoes, '');

  // Aluno 2 (TRAN): mantém situação e data de movimentação do SED; RM/IM/OBS vazios
  const l2 = previa.linhas[1];
  assert.equal(l2.nr, 2);
  assert.equal(l2.nome, 'PEDRO FICTICIO ALVES');
  assert.equal(l2.ra, '700000002-X');
  assert.equal(l2.situacao, 'TRAN');
  assert.equal(l2.dataMovimentacao, '08/02');
  assert.equal(l2.rm, '');
  assert.equal(l2.direitoImagem, '');
  assert.equal(l2.observacoes, '');

  const payload = montarPayloadCriarListaPilotoSed(previa);
  assert.equal(payload.alunos.length, 2);
  assert.equal(payload.alunos[0].rm, '');
  assert.equal(payload.alunos[0].direitoImagem, '');
  assert.equal(payload.alunos[0].observacoes, '');
});

test('R3-2. Tentativa de criar Lista Piloto onde já existe turma: detecta jaExiste e bloqueia sobrescrita (frontend e backend GAS)', () => {
  const extraido = extrairRelatorioSedDePaginasItens([
    { pageNumber: 1, items: criarPaginaSinteticaSed('1° ANO A MANHA ANUAL', '990100001') }
  ]);
  const turmaSed = extraido.turmas[0];
  const existente = criarTurmaPiloto({
    planilhaId: 'planilha-existente-1A',
    planilhaNome: '1° ANO A MANHÃ - LISTA PILOTO',
    turmaCodigo: 'FUND_1A'
  });

  const previa = construirPreviaListaPilotoDeSed(turmaSed, [existente]);
  assert.equal(previa.jaExiste, true);
  assert.equal(previa.turmaExistente?.planilhaId, 'planilha-existente-1A');

  assert.throws(
    () => montarPayloadCriarListaPilotoSed(previa),
    /Já existe uma Lista Piloto cadastrada/i
  );

  // Também valida proteção anti-sobrescrita diretamente em backend-clasp/BACK_ListaPiloto.js (se presente)
  const dirAtual = path.dirname(fileURLToPath(import.meta.url));
  const caminhoGas = path.resolve(dirAtual, '..', '..', '..', 'backend-clasp', 'BACK_ListaPiloto.js');
  if (fs.existsSync(caminhoGas)) {
    const codigo = fs.readFileSync(caminhoGas, 'utf8');
    let criouPlanilha = false;
    const arquivoExistenteMock = {
      getId: () => 'planilha-existente-1A',
      getName: () => '1° ANO A MANHÃ',
      getMimeType: () => 'application/vnd.google-apps.spreadsheet',
      getUrl: () => 'https://docs.google.com/spreadsheets/d/planilha-existente-1A',
      getLastUpdated: () => new Date()
    };
    const sandbox: Record<string, any> = {
      MIME_GOOGLE_SHEETS: 'application/vnd.google-apps.spreadsheet',
      extrairIdDrive: (v: string) => String(v || '').trim(),
      ehArquivoPlanilhaSuportado: () => true,
      LockService: {
        getScriptLock: () => ({ tryLock: () => true, releaseLock: () => {} })
      },
      DriveApp: {
        getFolderById: () => ({
          getName: () => 'LISTA PILOTO 2027',
          getFiles: () => {
            let sent = false;
            return {
              hasNext: () => !sent,
              next: () => {
                sent = true;
                return arquivoExistenteMock;
              }
            };
          },
          getFolders: () => ({ hasNext: () => false })
        })
      },
      SpreadsheetApp: {
        create: () => {
          criouPlanilha = true;
          throw new Error('Não deveria criar nova planilha quando já existe!');
        }
      }
    };
    vm.createContext(sandbox);
    vm.runInContext(codigo, sandbox);

    const respGas = sandbox.criarListaPilotoDeSedParaInterface({
      pastaListaPilotoId: 'pasta-teste-123',
      nomePlanilha: '1° ANO A MANHÃ',
      turmaCodigo: 'FUND_1A',
      alunos: [{ nr: 1, nome: 'LAURA EXEMPLO PEREIRA' }]
    });
    assert.equal(respGas.ok, false);
    assert.equal(respGas.jaExiste, true);
    assert.equal(criouPlanilha, false);
    assert.equal(respGas.planilhaExistente.planilhaId, 'planilha-existente-1A');
  }
});

test('R3-3. Impressão A4 vertical (retrato) da Lista Piloto: NR CLASSE cadastrado e em branco, SALA separada, cabeçalhos íntegros sem ícone e cores por período', () => {
  const turmaManha = criarTurmaPiloto(
    {
      planilhaNome: '1° ANO A MANHÃ',
      turmaCodigo: 'FUND_1A',
      sala: '04',
      professora: 'PROFESSORA MANHA',
      horarios: '07:00 AS 11:40',
      anoLetivo: '2027',
      nrClasse: '292116187'
    },
    [
      criarAlunoPiloto({
        nr: 1,
        rm: '4501',
        nome: 'ALUNO ATIVO COM ARROBA',
        situacao: '',
        observacoes: 'TEG | @'
      }),
      criarAlunoPiloto({
        nr: 2,
        rm: '4502',
        nome: 'ALUNO TRANSFERIDO EXEMPLO',
        situacao: 'TRAN',
        dataMovimentacao: '12/03',
        observacoes: 'TR: 12/03'
      })
    ]
  );

  const htmlManha = gerarHtmlImpressaoListaPiloto(construirDadosImpressaoDeTurmaPiloto(turmaManha));
  // Orientação A4 VERTICAL (retrato) com fontes reais (20pt título, 12pt metadados e tabela, sem escala redutora)
  assert.match(htmlManha, /size:\s*A4\s+portrait/i);
  assert.ok(!/size:\s*A4\s+landscape/i.test(htmlManha));
  assert.match(htmlManha, /data-orientacao="portrait"/);
  assert.match(htmlManha, /font-size:\s*20pt;/);
  assert.match(htmlManha, /font-size:\s*12pt;/);
  assert.ok(!/--escala-tabela-a4/.test(htmlManha), 'Não deve aplicar escala redutora na tabela');
  assert.ok(!/piloto-meta-table/.test(htmlManha), 'Metadados devem ser limpos, sem grade de caixas');
  assert.match(htmlManha, /Roboto/);
  assert.match(htmlManha, /print-color-adjust:\s*exact/);
  assert.match(htmlManha, /display:\s*table-header-group/);
  assert.match(htmlManha, /page-break-inside:\s*avoid/);
  assert.ok(!/<svg\b/i.test(htmlManha), 'Cabeçalho não deve conter ícones SVG');

  // Cores da manhã + metadados limpos e separados (SALA != NR CLASSE)
  assert.ok(htmlManha.includes(CORES_LISTA_PILOTO.MANHA_HEADER)); // #6D9EEB
  assert.ok(!htmlManha.includes(CORES_LISTA_PILOTO.TARDE_HEADER));
  assert.ok(htmlManha.includes('>1° A<'));
  assert.match(htmlManha, /class="meta-item meta-sala">SALA 04<\/span>/);
  assert.match(htmlManha, /class="meta-item meta-nrclasse">NR CLASSE: 292116187<\/span>/);

  // Ordem exata e íntegra das 9 colunas em texto puro (quebra controlada somente em DATA MOV.)
  assert.match(
    htmlManha,
    /<th>RM<\/th>\s*<th>N&deg;<\/th>\s*<th>NOME<\/th>\s*<th>SIT\.<\/th>\s*<th class="th-datamov">DATA<br \/>MOV\.<\/th>\s*<th>NASC\.<\/th>\s*<th>RA<\/th>\s*<th>IM<\/th>\s*<th>OBSERVA&Ccedil;&Otilde;ES<\/th>/
  );
  // Linha inteira amarela #FFE599 quando SIT. está preenchida
  assert.match(
    htmlManha,
    /<tr class="linha-aluno linha-movimentada" style="background-color:\s*#FFE599 !important;">[\s\S]*ALUNO TRANSFERIDO EXEMPLO/
  );
  // Somente célula OBSERVAÇÕES com @ ganha ciano #00FFFF na manhã
  assert.match(
    htmlManha,
    /<td class="col-obs celula-obs-arroba" style="background-color:\s*#00FFFF !important;">TEG \| @<\/td>/
  );

  // Período TARDE com NR CLASSE em branco: deve imprimir rótulo "NR CLASSE:" com linha manual, cabeçalho verde #6AA84F e destaque @ #D9EAD3
  const extraidoTarde = extrairRelatorioSedDePaginasItens([
    { pageNumber: 1, items: criarPaginaSinteticaSed('1° ANO B TARDE ANUAL', '') }
  ]);
  const previaTarde = construirPreviaListaPilotoDeSed(extraidoTarde.turmas[0], [], {
    sala: '07',
    nrClasse: ''
  });
  const dadosTarde = construirDadosImpressaoDePrevia(previaTarde);
  dadosTarde.linhas[0].observacoes = '@ VAI SOZINHO';

  const htmlTarde = gerarHtmlImpressaoListaPiloto(dadosTarde);
  assert.match(htmlTarde, /size:\s*A4\s+portrait/i);
  assert.ok(htmlTarde.includes(CORES_LISTA_PILOTO.TARDE_HEADER)); // #6AA84F
  assert.ok(htmlTarde.includes('13:00 AS 17:40'));
  assert.match(htmlTarde, /class="meta-item meta-sala">SALA 07<\/span>/);
  assert.match(htmlTarde, /class="meta-item meta-nrclasse">NR CLASSE: <span class="linha-manual linha-manual-media"><\/span><\/span>/);
  assert.match(
    htmlTarde,
    /<td class="col-obs celula-obs-arroba" style="background-color:\s*#D9EAD3 !important;">@ VAI SOZINHO<\/td>/
  );
  assert.match(
    htmlTarde,
    /<tr class="linha-aluno linha-movimentada" style="background-color:\s*#FFE599 !important;">[\s\S]*PEDRO FICTICIO ALVES/
  );
});

test('R3-6. Cadastro de dados da turma: SALA nunca mistura com NR CLASSE, metadados salvos persistem na impressão e no backend GAS', () => {
  // Sanitização impede código NR CLASSE longo grudado no campo SALA
  const sep1 = sanitizarSalaENrClasse('SALA 04 292116187', '');
  assert.equal(sep1.sala, '04');
  assert.equal(sep1.nrClasse, '292116187');

  const sep2 = sanitizarSalaENrClasse('292116187', '');
  assert.equal(sep2.sala, '');
  assert.equal(sep2.nrClasse, '292116187');

  const sep3 = sanitizarSalaENrClasse('05', '300445566');
  assert.equal(sep3.sala, '05');
  assert.equal(sep3.nrClasse, '300445566');

  // Metadados salvos no mapa local prevalecem e preenchem a impressão automaticamente
  const turmaSemNr = criarTurmaPiloto({
    planilhaId: 'planilha-2A',
    planilhaNome: '2° ANO A MANHÃ',
    turmaCodigo: 'FUND_2A',
    sala: '292116187', // simula erro antigo onde NR CLASSE veio grudado em sala
    nrClasse: ''
  });
  const metaSalvo = sanitizarMetadadosTurma({
    nrClasse: '292116187',
    sala: '06',
    professora: 'PROFESSORA CADASTRADA',
    periodo: 'MANHA',
    horarios: '07:00 AS 11:40',
    anoLetivo: '2027'
  });
  const efetivo = obterMetadadosEfetivosTurma(turmaSemNr, { 'planilha-2A': metaSalvo });
  assert.equal(efetivo.sala, '06');
  assert.equal(efetivo.nrClasse, '292116187');
  assert.equal(efetivo.professora, 'PROFESSORA CADASTRADA');

  const html = gerarHtmlImpressaoListaPiloto(
    construirDadosImpressaoDeTurmaPiloto(turmaSemNr, {
      metadadosSalvosMapa: { 'planilha-2A': metaSalvo }
    })
  );
  assert.match(html, /class="meta-item meta-sala">SALA 06<\/span>/);
  assert.match(html, /class="meta-item meta-nrclasse">NR CLASSE: 292116187<\/span>/);
  assert.match(html, /PROFESSORA: PROFESSORA CADASTRADA/);

  // Valida também extração corrigida e persistência em backend-clasp/BACK_ListaPiloto.js (se presente)
  const dirAtual = path.dirname(fileURLToPath(import.meta.url));
  const caminhoGas = path.resolve(dirAtual, '..', '..', '..', 'backend-clasp', 'BACK_ListaPiloto.js');
  if (fs.existsSync(caminhoGas)) {
    const codigo = fs.readFileSync(caminhoGas, 'utf8');
    const propsMem: Record<string, string> = {};
    const sandbox: Record<string, any> = {
      MIME_GOOGLE_SHEETS: 'application/vnd.google-apps.spreadsheet',
      extrairIdDrive: (v: string) => String(v || '').trim(),
      LockService: {
        getScriptLock: () => ({ tryLock: () => true, releaseLock: () => {} })
      },
      PropertiesService: {
        getScriptProperties: () => ({
          getProperty: (k: string) => propsMem[k] || null,
          setProperty: (k: string, v: string) => {
            propsMem[k] = v;
          }
        })
      },
      DriveApp: {
        getFileById: () => ({ getMimeType: () => 'application/octet-stream' })
      }
    };
    vm.createContext(sandbox);
    vm.runInContext(codigo, sandbox);

    // 1. Extração do topo com NR CLASSE em célula vizinha e SALA separada
    const metaLida = sandbox.extrairMetadadosTopoListaPiloto_(
      [
        ['1° A', '', '', '', '', '', '', '', ''],
        ['SALA', '04', 'CLASSE: 1° ANO A MANHÃ', '', 'HORARIOS: 07:00 AS 11:40', '', '', 'ANO LETIVO: 2027', ''],
        ['PROFESSORA: MARIA TESTE', '', '', '', '', 'NR CLASSE', '292116187', '', ''],
        ['RM', 'N°', 'NOME', 'SIT.', 'DATA MOV.', 'NASC.', 'RA', 'IM', 'OBSERVAÇÕES']
      ],
      3,
      '1° ANO A MANHÃ',
      'Lista Piloto'
    );
    assert.equal(metaLida.sala, '04');
    assert.equal(metaLida.nrClasse, '292116187');
    assert.equal(metaLida.professora, 'MARIA TESTE');

    // 2. Nunca aceitar código de 9 dígitos como SALA
    const metaSalaSuja = sandbox.extrairMetadadosTopoListaPiloto_(
      [
        ['1° A', '', '', '', '', '', '', '', ''],
        ['SALA', '292116187', 'CLASSE: 1° ANO A MANHÃ', '', '', '', '', 'ANO LETIVO: 2027', ''],
        ['PROFESSORA: MARIA TESTE', '', '', '', '', '', '', '', '']
      ],
      3,
      '1° ANO A MANHÃ',
      'Lista Piloto'
    );
    assert.equal(metaSalaSuja.sala, '');

    // 3. Salvar metadados persiste em ScriptProperties separando SALA e NR CLASSE
    const respSalvar = sandbox.salvarMetadadosListaPilotoParaInterface({
      planilhaId: 'sheet-abc-123',
      sala: '08',
      nrClasse: '292116999',
      professora: 'PROFESSORA SALVA',
      periodo: 'TARDE',
      horarios: '13:00 AS 17:40',
      anoLetivo: '2027'
    });
    assert.equal(respSalvar.ok, true);
    assert.equal(respSalvar.metadados.sala, '08');
    assert.equal(respSalvar.metadados.nrClasse, '292116999');
    const recarregado = sandbox.obterMetadadosSalvosTurmaPiloto_('sheet-abc-123');
    assert.equal(recarregado.nrClasse, '292116999');
    assert.equal(recarregado.sala, '08');
  }
});

test('R3-4. Cruzamento de Atestados × Bolsa Família: no bimestre, fora do bimestre, dois atestados somados, acima do limite sem aviso e aluno sem RA com nome parecido bloqueado', () => {
  const bimestreAbrMai = resolverPeriodoBimestre({
    periodoId: 'ABR_MAI',
    mesesCiclo: { mes1: 'Abril', mes2: 'Maio' },
    anoReferencia: 2026
  });
  assert.ok(bimestreAbrMai);
  assert.equal(bimestreAbrMai.inicio, '2026-04-01');
  assert.equal(bimestreAbrMai.fim, '2026-05-31');

  const turmasPiloto: TurmaListaPilotoDrive[] = [
    criarTurmaPiloto(
      {
        planilhaNome: '2° ANO A MANHÃ',
        turmaCodigo: 'FUND_2A',
        turmaExibicao: '2° ANO A MANHÃ'
      },
      [
        criarAlunoPiloto({
          nr: 1,
          nome: 'MARIANA EXEMPLO COSTA',
          ra: '800000001-1',
          dataNascimento: '10/03/2018'
        }),
        criarAlunoPiloto({
          nr: 2,
          nome: 'GABRIEL FICTICIO ROCHA',
          ra: '800000002-2',
          dataNascimento: '05/07/2018'
        }),
        criarAlunoPiloto({
          nr: 3,
          nome: 'LUCAS TESTE FERREIRA',
          ra: '800000003-3',
          dataNascimento: '12/09/2018'
        }),
        criarAlunoPiloto({
          nr: 4,
          nome: 'JOAO PAULO EXEMPLO',
          ra: '',
          dataNascimento: '20/11/2018'
        })
      ]
    )
  ];

  const atestados: AtestadoChamadaRegistro[] = [
    // 1. Atestado no bimestre ABR/MAI (3 dias: 10/04 a 12/04) para Mariana
    {
      id: 'cert-1',
      className: '2° ANO A MANHÃ',
      studentNumber: 1,
      studentName: 'MARIANA EXEMPLO COSTA',
      startDate: '2026-04-10',
      daysCount: 3,
      appliedDates: ['2026-04-10'],
      note: 'Gripe'
    },
    // 2. Atestado FORA do bimestre (Março) para Mariana -> NÃO deve entrar na soma!
    {
      id: 'cert-fora',
      className: '2° ANO A MANHÃ',
      studentNumber: 1,
      studentName: 'MARIANA EXEMPLO COSTA',
      startDate: '2026-03-10',
      daysCount: 4,
      appliedDates: ['2026-03-10', '2026-03-11', '2026-03-12', '2026-03-13'],
      note: 'Fora do bimestre'
    },
    // 3 e 4. DOIS atestados no bimestre ABR/MAI para Gabriel (3 dias + 2 dias = 5 dias)
    {
      id: 'cert-2a',
      className: '2° ANO A MANHÃ',
      studentNumber: 2,
      studentName: 'GABRIEL FICTICIO ROCHA',
      startDate: '2026-04-06',
      daysCount: 3,
      appliedDates: ['2026-04-06', '2026-04-07', '2026-04-08'],
      note: 'Atestado pediatra'
    },
    {
      id: 'cert-2b',
      className: '2° ANO A MANHÃ',
      studentNumber: 2,
      studentName: 'GABRIEL FICTICIO ROCHA',
      startDate: '2026-05-18',
      daysCount: 2,
      appliedDates: ['2026-05-18', '2026-05-19'],
      note: 'Retorno médico'
    },
    // 5. Atestado no bimestre para Lucas (que está ACIMA do limite -> NÃO deve exibir aviso!)
    {
      id: 'cert-3',
      className: '2° ANO A MANHÃ',
      studentNumber: 3,
      studentName: 'LUCAS TESTE FERREIRA',
      startDate: '2026-04-15',
      daysCount: 2,
      appliedDates: ['2026-04-15', '2026-04-16'],
      note: 'Consulta'
    },
    // 6. Atestado para "JOAO PAULO EXEMPLO" (sem RA) — NÃO deve ser atribuído a "JOAO PEDRO EXEMPLO"!
    {
      id: 'cert-4',
      className: '2° ANO A MANHÃ',
      studentNumber: 4,
      studentName: 'JOAO PAULO EXEMPLO',
      startDate: '2026-04-20',
      daysCount: 5,
      appliedDates: ['2026-04-20', '2026-04-21', '2026-04-22', '2026-04-23', '2026-04-24'],
      note: 'Repouso'
    }
  ];

  // Caso A: Atestado no bimestre para aluna abaixo do limite (e atestado de março ignorado!)
  const rowMariana = {
    'NIS Bolsa Familia': '1110001',
    'Nome no Bolsa Familia': 'MARIANA EXEMPLO COSTA',
    Turma: '2° ANO A',
    'Status do percentual': 'Abaixo do limite',
    'Presenca Mes 1': '68,0%',
    'Presenca Mes 2': '70,0%'
  };
  const resMariana = cruzarAtestadosParaAlunoBolsa({
    row: rowMariana,
    atestados,
    bimestre: bimestreAbrMai,
    turmasPiloto
  });
  assert.ok(resMariana);
  assert.equal(resMariana.status, 'CONFIRMADO');
  assert.equal(resMariana.criterioMatch, 'RA');
  assert.equal(resMariana.atestados.length, 1);
  assert.equal(resMariana.totalDias, 3);
  assert.equal(resMariana.textoAviso, 'Atestado cadastrado: 3 dias (10/04 a 12/04)');
  // Regra central: NÃO altera percentual nem status do aluno!
  assert.equal(rowMariana['Presenca Mes 1'], '68,0%');
  assert.equal(rowMariana['Status do percentual'], 'Abaixo do limite');

  // Caso B: Apenas atestado fora do bimestre -> não aparece!
  const bimestreJunJul = resolverPeriodoBimestre({
    periodoId: 'JUN_JUL',
    anoReferencia: 2026
  });
  const resForaBimestre = cruzarAtestadosParaAlunoBolsa({
    row: rowMariana,
    atestados,
    bimestre: bimestreJunJul,
    turmasPiloto
  });
  assert.equal(resForaBimestre, null);

  // Caso C: Dois atestados no bimestre -> lista ambos e soma os dias corretamente (3 + 2 = 5)
  const rowGabriel = {
    'NIS Bolsa Familia': '1110002',
    'Nome no Bolsa Familia': 'GABRIEL FICTICIO ROCHA',
    Turma: '2° ANO A',
    'Status do percentual': 'Abaixo do limite',
    'Presenca Mes 1': '60,0%',
    'Presenca Mes 2': '72,0%'
  };
  const resGabriel = cruzarAtestadosParaAlunoBolsa({
    row: rowGabriel,
    atestados,
    bimestre: bimestreAbrMai,
    turmasPiloto
  });
  assert.ok(resGabriel);
  assert.equal(resGabriel.status, 'CONFIRMADO');
  assert.equal(resGabriel.atestados.length, 2);
  assert.equal(resGabriel.totalDias, 5);
  assert.match(resGabriel.textoAviso, /2 atestados cadastrados: 5 dias \(06\/04 a 08\/04; 18\/05 a 19\/05\)/);

  // Caso D: Aluno ACIMA do limite com atestado -> SEM aviso!
  const rowLucasOk = {
    'NIS Bolsa Familia': '1110003',
    'Nome no Bolsa Familia': 'LUCAS TESTE FERREIRA',
    Turma: '2° ANO A',
    'Status do percentual': 'OK',
    'Presenca Mes 1': '92,0%',
    'Presenca Mes 2': '95,0%'
  };
  const resLucas = cruzarAtestadosParaAlunoBolsa({
    row: rowLucasOk,
    atestados,
    bimestre: bimestreAbrMai,
    turmasPiloto
  });
  assert.equal(resLucas, null);

  // Caso E: Aluno SEM RA com nome parecido ("JOAO PEDRO EXEMPLO" vs "JOAO PAULO EXEMPLO") -> NÃO atribui atestado!
  const rowJoaoParecido = {
    'NIS Bolsa Familia': '1110004',
    'Nome no Bolsa Familia': 'JOAO PEDRO EXEMPLO',
    Turma: '2° ANO A',
    'Status do percentual': 'Abaixo do limite',
    'Presenca Mes 1': '55,0%',
    'Presenca Mes 2': '60,0%'
  };
  const resJoaoParecido = cruzarAtestadosParaAlunoBolsa({
    row: rowJoaoParecido,
    atestados,
    bimestre: bimestreAbrMai,
    turmasPiloto
  });
  assert.equal(resJoaoParecido, null);

  // Mapa completo em lote inclui apenas Mariana e Gabriel
  const mapa = cruzarAtestadosComListaAbaixoLimite({
    rows: [rowMariana, rowGabriel, rowLucasOk, rowJoaoParecido],
    gerarChaveLinha: (r) => String(r['NIS Bolsa Familia']),
    atestados,
    bimestre: bimestreAbrMai,
    turmasPiloto
  });
  assert.deepEqual(Object.keys(mapa).sort(), ['1110001', '1110002']);
});

test('R3-5. GlobalLoadingOverlay (withGlobalLoading): sempre destrava o estado mesmo quando uma operação falha', async () => {
  let ultimo: GasActivitySnapshot = { totalCount: 0, blockingCount: 0, currentLabel: '' };
  const unsub = subscribeGasActivity((snap) => {
    ultimo = snap;
  });

  try {
    assert.equal(ultimo.blockingCount, 0);

    await assert.rejects(
      withGlobalLoading('Importando PDF com erro simulado...', async () => {
        assert.equal(ultimo.blockingCount, 1);
        assert.match(ultimo.currentLabel, /Importando PDF/);
        throw new Error('Falha simulada de rede');
      }),
      /Falha simulada de rede/
    );

    // Após falha, a tela NUNCA pode permanecer travada
    assert.equal(ultimo.blockingCount, 0);
    assert.equal(ultimo.totalCount, 0);
    assert.equal(ultimo.currentLabel, '');
  } finally {
    unsub();
  }
});
