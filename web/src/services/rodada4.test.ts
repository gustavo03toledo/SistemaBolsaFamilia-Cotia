import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  carregarUltimaRota,
  interpretarRota,
  moduloRequerBootstrapBolsa,
  moduloRequerListasPiloto,
  montarRotaParaEstado,
  obterRotaPadraoDoModulo,
  resolverRotaInicial,
  salvarUltimaRota
} from './appRouter.ts';

import {
  calcularResumoDatasAtestado,
  calcularStatusDiarioTurmas,
  classificarEstadoDiaAula,
  construirCabecalhoEscolaDeclaracao,
  ehMesHistorico,
  filtrarAlunosAtestado,
  normalizarChaveTurmaChamada,
  resolverNomeEscolaAmigavel,
  selecionarMesInicialGrade,
  traduzirErroChamadaParaEscola,
  validarChamadaParaSalvar
} from './chamadaHelpers.ts';

import { getStudentKey, previewCertificatePeriod } from '../chamada/utils/dateUtils.ts';

describe('Rodada 4 — Rotas diretas, último módulo, lazy loading e Voltar do navegador', () => {
  it('abre diretamente na rota solicitada e inicia Lista Piloto em Turmas (Conferência SED secundária)', () => {
    const chamada = resolverRotaInicial('/chamada', '/bolsa-familia');
    assert.equal(chamada.module, 'chamada');
    assert.equal(chamada.screen, 'chamada');
    assert.equal(chamada.chamadaSubTab, 'turmas');

    const grade = resolverRotaInicial('/chamada/grade-mensal', '/bolsa-familia');
    assert.equal(grade.module, 'chamada');
    assert.equal(grade.chamadaSubTab, 'mensal');

    const piloto = resolverRotaInicial('/lista-piloto', '/bolsa-familia');
    assert.equal(piloto.module, 'listaPiloto');
    assert.equal(piloto.listaPilotoSubTab, 'turmas');
    assert.equal(piloto.path, '/lista-piloto/turmas');

    const pilotoSed = resolverRotaInicial('/lista-piloto/conferencia-sed', '/bolsa-familia');
    assert.equal(pilotoSed.module, 'listaPiloto');
    assert.equal(pilotoSed.listaPilotoSubTab, 'conferencia');

    const dec = resolverRotaInicial('/declaracoes/matricula', '/bolsa-familia');
    assert.equal(dec.module, 'declaracoes');
    assert.equal(dec.screen, 'declaracaoMatricula');

    const cfg = resolverRotaInicial('/configuracoes', '/bolsa-familia');
    assert.equal(cfg.module, 'configuracoes');
    assert.equal(cfg.screen, 'configuracoes');
  });

  it('lembra o último módulo usado ao abrir a raiz "/" e evita memorizar sub-tela sem turma', () => {
    const mem = new Map<string, string>();
    const storage = {
      getItem: (k: string) => mem.get(k) ?? null,
      setItem: (k: string, v: string) => {
        mem.set(k, v);
      }
    };

    salvarUltimaRota('/chamada/atestados', storage);
    assert.equal(carregarUltimaRota(storage), '/chamada/atestados');

    const reabertura = resolverRotaInicial('/', carregarUltimaRota(storage));
    assert.equal(reabertura.module, 'chamada');
    assert.equal(reabertura.chamadaSubTab, 'atestados');

    salvarUltimaRota('/chamada/dia', storage);
    assert.equal(carregarUltimaRota(storage), '/chamada');
  });

  it('sincroniza histórico (Voltar do navegador) com destaque imediato do módulo sem atraso', () => {
    const pilhaHistorico = [
      obterRotaPadraoDoModulo('chamada').path,
      obterRotaPadraoDoModulo('listaPiloto').path,
      montarRotaParaEstado({ screen: 'declaracaoConclusao' }).path
    ];

    assert.deepEqual(pilhaHistorico, [
      '/chamada',
      '/lista-piloto/turmas',
      '/declaracoes/conclusao'
    ]);

    // Simula 2 cliques em Voltar (popstate)
    const volta1 = interpretarRota(pilhaHistorico[1]);
    assert.ok(volta1);
    assert.equal(volta1.module, 'listaPiloto');
    assert.equal(volta1.listaPilotoSubTab, 'turmas');

    const volta2 = interpretarRota(pilhaHistorico[0]);
    assert.ok(volta2);
    assert.equal(volta2.module, 'chamada');
    assert.equal(volta2.chamadaSubTab, 'turmas');
  });

  it('carrega módulos sob demanda: abrir Chamada ou Lista Piloto não dispara Bolsa Família', () => {
    assert.equal(moduloRequerBootstrapBolsa('chamada', 'chamada'), false);
    assert.equal(moduloRequerBootstrapBolsa('listaPiloto', 'listaPiloto'), false);
    assert.equal(moduloRequerBootstrapBolsa('declaracoes', 'declaracaoMatricula'), false);
    assert.equal(moduloRequerBootstrapBolsa('declaracoes', 'declaracao'), true);
    assert.equal(moduloRequerBootstrapBolsa('bolsaFamilia', 'painel'), true);
    assert.equal(moduloRequerListasPiloto('chamada'), false);
    assert.equal(moduloRequerListasPiloto('listaPiloto'), true);
  });
});

describe('Rodada 4 — Chamada confiável, status de hoje, grade no mês atual e recesso', () => {
  it('traduz timeout e erros técnicos para linguagem simples da escola (sem jargão de planilha)', () => {
    const msgTimeout = traduzirErroChamadaParaEscola({ code: 'TIMEOUT', message: 'AbortError' });
    assert.match(msgTimeout, /Tentar novamente/i);
    assert.doesNotMatch(msgTimeout, /AbortError|YYYY-MM|SHEET/i);

    const msgTecnica = traduzirErroChamadaParaEscola(
      new Error('Formato de mês inválido: "2026-99". Use YYYY-MM.')
    );
    assert.doesNotMatch(msgTecnica, /YYYY-MM/i);
    assert.match(msgTecnica, /Tentar novamente|Configurações/i);

    const msgRate = traduzirErroChamadaParaEscola(
      new Error('Muitos pedidos simultâneos: Planilhas')
    );
    assert.match(msgRate, /Tentar novamente/i);
  });

  it('calcula selos "chamada feita hoje" e "pendente hoje" e resumo do dia sem depender de acento ou hífen', () => {
    assert.equal(
      normalizarChaveTurmaChamada('1° ANO A - MANHÃ'),
      normalizarChaveTurmaChamada('1º ANO A MANHA')
    );

    const resumo = calcularStatusDiarioTurmas({
      dateIso: '2026-04-15',
      noClassDays: [],
      classes: [
        {
          name: '1° ANO A - MANHÃ',
          students: [
            { number: 1, name: 'ALUNO SINTETICO UM' },
            { number: 2, name: 'ALUNO SINTETICO DOIS' },
            { number: 3, name: 'ALUNO MOVIMENTADO', movCode: 'TRAN', movDate: '2026-04-01' }
          ]
        },
        {
          name: '2° ANO B - TARDE',
          students: [
            { number: 1, name: 'ALUNO SINTETICO TRES' },
            { number: 2, name: 'ALUNO SINTETICO QUATRO' }
          ]
        }
      ],
      monthAttendanceClasses: [
        {
          className: '1º ANO A MANHA',
          students: [
            { number: 1, name: 'ALUNO SINTETICO UM', records: { '2026-04-15': 'C' } },
            { number: 2, name: 'ALUNO SINTETICO DOIS', records: { '2026-04-15': 'F' } },
            {
              number: 3,
              name: 'ALUNO MOVIMENTADO',
              movCode: 'TRAN',
              movDate: '2026-04-01',
              records: {}
            }
          ]
        },
        {
          className: '2 ANO B TARDE',
          students: [
            { number: 1, name: 'ALUNO SINTETICO TRES', records: {} },
            { number: 2, name: 'ALUNO SINTETICO QUATRO', records: {} }
          ]
        }
      ]
    });

    assert.equal(resumo.totalTurmas, 2);
    assert.equal(resumo.turmasFeitas, 1);
    assert.equal(resumo.turmasPendentes, 1);
    assert.equal(resumo.presentesHoje, 1);
    assert.equal(resumo.faltasHoje, 1);

    const t1 = resumo.porTurma[normalizarChaveTurmaChamada('1° ANO A - MANHÃ')];
    const t2 = resumo.porTurma[normalizarChaveTurmaChamada('2° ANO B - TARDE')];
    assert.equal(t1.statusDia, 'FEITA');
    assert.equal(t1.ativos, 2);
    assert.equal(t1.movimentados, 1);
    assert.equal(t2.statusDia, 'PENDENTE');
    assert.equal(t2.ativos, 2);
  });

  it('abre a grade mensal sempre no mês atual (nunca em mês futuro) e bloqueia edição em mês histórico', () => {
    const meses = [
      { monthKey: '2027-02', label: 'Fevereiro 2027' },
      { monthKey: '2026-12', label: 'Dezembro 2026' },
      { monthKey: '2026-11', label: 'Novembro 2026' }
    ];

    assert.equal(selecionarMesInicialGrade(meses, '2026-12-15'), '2026-12');
    assert.equal(
      selecionarMesInicialGrade(
        [
          { monthKey: '2027-02', label: 'Fevereiro 2027' },
          { monthKey: '2026-11', label: 'Novembro 2026' }
        ],
        '2026-12-15'
      ),
      '2026-11'
    );

    assert.equal(ehMesHistorico('2026-11', '2026-12-15'), true);
    assert.equal(ehMesHistorico('2026-12', '2026-12-15'), false);
    assert.equal(ehMesHistorico('2027-02', '2026-12-15'), false);
  });

  it('trata recesso e feriado como estados próprios sem erro e sem pendência falsa', () => {
    const noClassDays = [
      { id: 'nc1', date: '2026-07-15', scope: 'GERAL', reason: 'Recesso escolar de julho' }
    ];

    const estado = classificarEstadoDiaAula('2026-07-15', noClassDays, '1º ANO A MANHÃ');
    assert.equal(estado.tipo, 'SEM_AULA');
    assert.equal(estado.rotulo, 'Recesso escolar');

    const resumo = calcularStatusDiarioTurmas({
      dateIso: '2026-07-15',
      noClassDays,
      classes: [{ name: '1º ANO A MANHÃ', students: [{ number: 1, name: 'ALUNO TESTE' }] }],
      monthAttendanceClasses: []
    });

    assert.equal(resumo.turmasPendentes, 0);
    assert.equal(resumo.turmasSemAula, 1);
    assert.equal(resumo.porTurma[normalizarChaveTurmaChamada('1º ANO A MANHÃ')].statusDia, 'SEM_AULA');
  });

  it('bloqueia salvar chamada zerada e avisa quando chamada está incompleta', () => {
    const students = [
      { number: 1, name: 'ALUNO A' },
      { number: 2, name: 'ALUNO B' }
    ];

    const zerada = validarChamadaParaSalvar({
      students,
      draftStatuses: {},
      dateIso: '2026-04-15',
      getStudentKeyFn: getStudentKey
    });
    assert.equal(zerada.bloqueado, true);
    assert.equal(zerada.nivel, 'BLOQUEADO_ZERADA');

    const incompleta = validarChamadaParaSalvar({
      students,
      draftStatuses: { [getStudentKey(students[0])]: 'C' },
      dateIso: '2026-04-15',
      getStudentKeyFn: getStudentKey
    });
    assert.equal(incompleta.bloqueado, false);
    assert.equal(incompleta.nivel, 'AVISO_INCOMPLETA');
    assert.equal(incompleta.pendentes, 1);

    const completa = validarChamadaParaSalvar({
      students,
      draftStatuses: {
        [getStudentKey(students[0])]: 'C',
        [getStudentKey(students[1])]: 'F'
      },
      dateIso: '2026-04-15',
      getStudentKeyFn: getStudentKey
    });
    assert.equal(completa.podeSalvarDireto, true);
    assert.equal(completa.nivel, 'OK');
  });
});

describe('Rodada 4 — Consistência de escola/ano nas Declarações e atestados sem pré-seleção', () => {
  it('mantém nome amigável da escola ativa e gera cabeçalho das Declarações sem vazar escola fixa', () => {
    assert.equal(resolverNomeEscolaAmigavel('ESCOLA_PADRAO'), 'Unidade Escolar');
    assert.equal(resolverNomeEscolaAmigavel('Escola Ativa'), 'Unidade Escolar');
    assert.equal(resolverNomeEscolaAmigavel('EM Vila Nova'), 'EM Vila Nova');

    const cab = construirCabecalhoEscolaDeclaracao('EM Vila Nova');
    assert.equal(cab.nomeCurto, 'EM VILA NOVA');
    assert.equal(cab.nomeExtenso, 'ESCOLA MUNICIPAL VILA NOVA');
    assert.doesNotMatch(cab.nomeExtenso, /JARDIM PANORAMA/i);
  });

  it('filtra alunos no seletor de atestados e distingue dias corridos, dias letivos e data final', () => {
    const alunos = [
      { number: 1, name: 'ANA CLARA SINTETICA' },
      { number: 12, name: 'JOÃO PEDRO SINTETICO' },
      { number: 25, name: 'MARIA EDUARDA SINTETICA' }
    ];

    // Busca sem acento e por número
    assert.equal(filtrarAlunosAtestado(alunos, 'joao').length, 1);
    assert.equal(filtrarAlunosAtestado(alunos, 'joao')[0].number, 12);
    assert.equal(filtrarAlunosAtestado(alunos, '25')[0].name, 'MARIA EDUARDA SINTETICA');

    // Quinta 2026-04-16 + 5 dias corridos -> 16 (qui), 17 (sex), [18 sáb, 19 dom], 20 (seg) = 3 dias letivos, final 20/04/2026
    const preview = previewCertificatePeriod({
      startDate: '2026-04-16',
      daysCount: 5,
      student: null,
      className: '1º ANO A MANHÃ',
      noClassDays: []
    });

    const resumo = calcularResumoDatasAtestado({
      startDate: '2026-04-16',
      daysCount: 5,
      appliedDates: preview.applied
    });

    assert.equal(resumo.diasCorridos, 5);
    assert.equal(resumo.diasLetivos, 3);
    assert.equal(resumo.dataFinalCorridaBr, '20/04/2026');
    assert.equal(resumo.dataFinalLetivaBr, '20/04/2026');
  });
});
