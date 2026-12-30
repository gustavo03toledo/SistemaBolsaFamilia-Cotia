import React, { useEffect, useMemo, useState } from 'react';
import {
  Eye,
  FileEdit,
  GraduationCap,
  Image as ImageIcon,
  Printer,
  RotateCcw,
  School,
  Search,
  Settings2,
  UserCheck,
  Users
} from 'lucide-react';
import { A4PreviewViewport } from './A4PreviewViewport';
import {
  obterPapelTimbradoUrl,
  processarESalvarPapelTimbradoArquivo,
  restaurarPapelTimbradoPadrao,
  temPapelTimbradoCustomizado
} from '../services/configEscolarStore';
import { obterNomeTurmaDaPlanilha } from '../services/sedExtractor';
import {
  construirCabecalhoEscolaDeclaracao,
  resolverNomeEscolaAmigavel
} from '../services/chamadaHelpers';
import { TurmaListaPilotoDrive } from '../types/sbf';

export type TipoDeclaracaoEscolar = 'matricula' | 'transferencia' | 'conclusao' | 'convocacao';

export interface CandidatoAlunoDeclaracaoGeral {
  id: string;
  nome: string;
  ra: string;
  dataNascimento: string;
  rm: string;
  turma: string;
  serieAno: string;
  turno: 'MANHA' | 'TARDE';
  horarioInicio: string;
  horarioFim: string;
  situacao: string;
  origem: 'LISTA_PILOTO' | 'DIARIO' | 'BOLSA';
}

interface ConfigCabecalhoEscola {
  nomeCurto: string;
  nomeExtenso: string;
  endereco: string;
  telefone: string;
  email: string;
  cidade: string;
  cargoAssinatura: string;
  exibirCaixaCheckModelo: boolean;
}

const STORAGE_KEY_CONFIG_ESCOLA_DEC_PREFIX = 'SBF_CONFIG_CABECALHO_ESCOLA_DECLARACOES_V2_';

function gerarConfigEscolaPadrao(escolaNome?: string): ConfigCabecalhoEscola {
  const { nomeCurto, nomeExtenso } = construirCabecalhoEscolaDeclaracao(escolaNome);
  return {
    nomeCurto,
    nomeExtenso,
    endereco: 'Endereço da Unidade Escolar – Cotia / SP',
    telefone: '(11) 0000-0000',
    email: 'secretaria@cotia.sp.gov.br',
    cidade: 'Cotia',
    cargoAssinatura: 'Direção / Secretaria Escolar',
    exibirCaixaCheckModelo: true
  };
}

function chaveStorageEscolaDeclaracao(escolaNome?: string): string {
  const amigavel = resolverNomeEscolaAmigavel(escolaNome, 'UNIDADE_ESCOLAR')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_');
  return `${STORAGE_KEY_CONFIG_ESCOLA_DEC_PREFIX}${amigavel}`;
}

const MESES_EXTENSO = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro'
];

function extrairSerieAnoDeTurma(turmaStr: string): {
  serieAno: string;
  turmaCompleta: string;
  ciclo: string;
  modalidade: string;
  turno: 'MANHA' | 'TARDE';
  horarioInicio: string;
  horarioFim: string;
} {
  const t = String(turmaStr || '').toUpperCase();
  const ehTarde = /\b(TARDE|VESPERTINO|13:00)\b/.test(t);
  const turno: 'MANHA' | 'TARDE' = ehTarde ? 'TARDE' : 'MANHA';
  const horarioInicio = ehTarde ? '13:00' : '07:00';
  const horarioFim = ehTarde ? '17:40' : '11:40';

  const mFund = t.match(/\b([1-9])\s*(?:º|°|O)?\s*ANO\s*([A-H])?\b/);
  if (mFund) {
    const num = mFund[1];
    const letra = mFund[2] || '';
    const serieAno = `${num}º ANO`;
    const turmaCompleta = letra ? `${num}º ANO ${letra}` : serieAno;
    const ciclo = Number(num) <= 5 ? 'I' : 'II';
    return {
      serieAno,
      turmaCompleta,
      ciclo,
      modalidade: 'ENSINO FUNDAMENTAL',
      turno,
      horarioInicio,
      horarioFim
    };
  }

  if (/\b(PRE|PRÉ|ETAPA|INFANTIL|MATERNAL|BERCARIO|JARDIM)\b/.test(t)) {
    const limpo = turmaStr
      .replace(/\s*-\s*(MANHA|MANHÃ|TARDE).*$/i, '')
      .replace(/\s*-\s*LISTA\s*PILOTO.*$/i, '')
      .trim();
    return {
      serieAno: limpo || 'PRÉ-ESCOLA',
      turmaCompleta: limpo || 'PRÉ-ESCOLA',
      ciclo: 'I',
      modalidade: 'EDUCAÇÃO INFANTIL',
      turno,
      horarioInicio,
      horarioFim
    };
  }

  const limpoGeral = turmaStr
    .replace(/\s*-\s*(MANHA|MANHÃ|TARDE).*$/i, '')
    .replace(/\s*-\s*LISTA\s*PILOTO.*$/i, '')
    .trim();

  return {
    serieAno: limpoGeral || '1º ANO',
    turmaCompleta: limpoGeral || '1º ANO A',
    ciclo: 'I',
    modalidade: 'ENSINO FUNDAMENTAL',
    turno,
    horarioInicio,
    horarioFim
  };
}

interface DeclaracoesEscolaresViewProps {
  tipoDeclaracao: TipoDeclaracaoEscolar;
  escolaNome?: string;
  anoReferencia: number;
  turmasPiloto: TurmaListaPilotoDrive[];
  alunosSugeridosDiarios: Array<{
    nome: string;
    turma: string;
    ra?: string;
    dataNascimento?: string;
  }>;
  alunoInicial?: {
    nome: string;
    ra?: string;
    dataNascimento?: string;
    turma?: string;
  } | null;
  onClearAlunoInicial?: () => void;
}

export const DeclaracoesEscolaresView: React.FC<DeclaracoesEscolaresViewProps> = ({
  tipoDeclaracao,
  escolaNome,
  anoReferencia,
  turmasPiloto,
  alunosSugeridosDiarios,
  alunoInicial,
  onClearAlunoInicial
}) => {
  const carregarConfigParaEscola = (nome?: string): ConfigCabecalhoEscola => {
    const padrao = gerarConfigEscolaPadrao(nome);
    try {
      const salvo = localStorage.getItem(chaveStorageEscolaDeclaracao(nome));
      if (salvo) {
        return { ...padrao, ...JSON.parse(salvo) };
      }
    } catch {}
    return padrao;
  };

  const [configEscola, setConfigEscola] = useState<ConfigCabecalhoEscola>(() =>
    carregarConfigParaEscola(escolaNome)
  );

  // Mantém o timbre das declarações sempre sincronizado com a escola ativa do sistema
  useEffect(() => {
    setConfigEscola(carregarConfigParaEscola(escolaNome));
  }, [escolaNome]);
  const [mostrarConfigEscola, setMostrarConfigEscola] = useState<boolean>(false);
  const [abaMobile, setAbaMobile] = useState<'editar' | 'visualizar'>('editar');
  const [papelTimbradoUrl, setPapelTimbradoUrl] = useState<string>(() =>
    obterPapelTimbradoUrl()
  );
  const [ehTimbradoCustom, setEhTimbradoCustom] = useState<boolean>(() =>
    temPapelTimbradoCustomizado()
  );

  async function handleAlterarPapelTimbrado(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const novaUrl = await processarESalvarPapelTimbradoArquivo(file);
      setPapelTimbradoUrl(novaUrl);
      setEhTimbradoCustom(true);
    } catch (err: any) {
      alert(err?.message || 'Erro ao carregar imagem do papel timbrado.');
    } finally {
      e.target.value = '';
    }
  }

  function handleRestaurarTimbradoOriginal() {
    const padrao = restaurarPapelTimbradoPadrao();
    setPapelTimbradoUrl(padrao);
    setEhTimbradoCustom(false);
  }

  useEffect(() => {
    try {
      localStorage.setItem(
        chaveStorageEscolaDeclaracao(escolaNome),
        JSON.stringify(configEscola)
      );
    } catch {}
  }, [configEscola, escolaNome]);

  // Data de emissão no rodapé (sempre sincronizada com o ano letivo ativo)
  const hoje = useMemo(() => new Date(), []);
  const [diaEmissao, setDiaEmissao] = useState<string>(() =>
    String(hoje.getDate()).padStart(2, '0')
  );
  const [mesEmissao, setMesEmissao] = useState<string>(
    () => MESES_EXTENSO[hoje.getMonth()] || 'novembro'
  );
  const [anoEmissao, setAnoEmissao] = useState<string>(() =>
    String(anoReferencia || hoje.getFullYear())
  );

  useEffect(() => {
    if (anoReferencia) {
      setAnoEmissao(String(anoReferencia));
      setAnoLetivoConclusao(String(anoReferencia));
    }
  }, [anoReferencia]);

  // Texto editável da Observação (OBS.: no rodapé da declaração)
  const [textoObservacao, setTextoObservacao] = useState<string>(
    'Esta declaração só é válida sem rasuras.'
  );

  // =========================================================================
  // ESTADO DOS CAMPOS: DECLARAÇÃO INDIVIDUAL
  // =========================================================================
  const [buscaAluno, setBuscaAluno] = useState<string>('');
  const [mostrarSugestoes, setMostrarSugestoes] = useState<boolean>(false);

  const [nomeAluno, setNomeAluno] = useState<string>('');
  const [raAluno, setRaAluno] = useState<string>('');
  const [dataNascimentoAluno, setDataNascimentoAluno] = useState<string>('');

  // Campos de Matrícula
  const [anoTurmaMatricula, setAnoTurmaMatricula] = useState<string>('1º ANO A');
  const [cicloEnsinoMatricula, setCicloEnsinoMatricula] = useState<string>(
    'Ciclo I do Ensino Fundamental'
  );
  const [horarioInicio, setHorarioInicio] = useState<string>('07:00');
  const [horarioFim, setHorarioFim] = useState<string>('11:40');

  // Campos de Solicitação de Transferência
  const [serieAnoTransferencia, setSerieAnoTransferencia] = useState<string>('1º ANO');
  const [cicloTransferencia, setCicloTransferencia] = useState<string>('I');
  const [modalidadeTransferencia, setModalidadeTransferencia] = useState<string>(
    'Ensino Fundamental de 9 anos'
  );
  const [textoHistoricoTransferencia, setTextoHistoricoTransferencia] = useState<string>(
    'Seu histórico/documentação será entregue em 40 dias.'
  );
  const [destacarPrazoAmarelo, setDestacarPrazoAmarelo] = useState<boolean>(true);

  // Campos de Convocação
  const [dataConvocacao, setDataConvocacao] = useState<string>('');
  const [horaConvocacao, setHoraConvocacao] = useState<string>('');
  const [motivoConvocacao, setMotivoConvocacao] = useState<string>(
    'tratar de assuntos relacionados ao seu filho (a).'
  );
  const [dataAssinaturaConvocacao, setDataAssinaturaConvocacao] = useState<string>('');
  const [cargoDiretoraConvocacao, setCargoDiretoraConvocacao] = useState<string>(
    'Assinatura da Direção'
  );

  // Campos de Conclusão (Individual e em Lote)
  const [modoConclusao, setModoConclusao] = useState<'INDIVIDUAL' | 'LOTE_TURMA'>('INDIVIDUAL');
  const [serieAnoConclusao, setSerieAnoConclusao] = useState<string>('5º ANO');
  const [cicloConclusao, setCicloConclusao] = useState<string>('I');
  const [modalidadeConclusao, setModalidadeConclusao] =
    useState<string>('ENSINO FUNDAMENTAL');
  const [anoLetivoConclusao, setAnoLetivoConclusao] = useState<string>(() =>
    String(anoReferencia || new Date().getFullYear())
  );

  // Estado para Emissão em Lote por Turma (Declaração de Conclusão)
  const [turmaLoteId, setTurmaLoteId] = useState<string>('');
  const [apenasAtivosNoLote, setApenasAtivosNoLote] = useState<boolean>(true);
  const [alunosLoteEditaveis, setAlunosLoteEditaveis] = useState<
    Array<{
      id: string;
      selecionado: boolean;
      nr: number;
      nome: string;
      ra: string;
      dataNascimento: string;
      situacao: string;
    }>
  >([]);

  // Unificar base de alunos para busca rápida
  const baseAlunosUnificada = useMemo<CandidatoAlunoDeclaracaoGeral[]>(() => {
    const mapa = new Map<string, CandidatoAlunoDeclaracaoGeral>();

    for (const t of turmasPiloto) {
      const nomeTurma = obterNomeTurmaDaPlanilha(t.planilhaNome || t.turmaExibicao);
      const infoT = extrairSerieAnoDeTurma(`${nomeTurma} ${t.horarios || ''}`);

      for (const a of t.alunos) {
        const chave = `${a.nomeNormalizado}::${nomeTurma}`;
        mapa.set(chave, {
          id: `${t.idUnico}-${a.nr}`,
          nome: a.nome,
          ra: a.ra || '',
          dataNascimento: a.dataNascimento || '',
          rm: a.rm || '',
          turma: nomeTurma,
          serieAno: infoT.serieAno,
          turno: infoT.turno,
          horarioInicio: infoT.horarioInicio,
          horarioFim: infoT.horarioFim,
          situacao: a.situacaoNormalizada || 'ATIVO',
          origem: 'LISTA_PILOTO'
        });
      }
    }

    for (const d of alunosSugeridosDiarios || []) {
      const nomeNorm = String(d.nome || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toUpperCase()
        .trim();
      if (!nomeNorm) continue;
      const jaTem = Array.from(mapa.values()).some(
        (item) =>
          item.nome
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .toUpperCase()
            .trim() === nomeNorm
      );
      if (!jaTem) {
        const infoT = extrairSerieAnoDeTurma(d.turma || '');
        mapa.set(`${nomeNorm}::${d.turma}`, {
          id: `diario-${nomeNorm}-${d.turma}`,
          nome: d.nome,
          ra: d.ra || '',
          dataNascimento: d.dataNascimento || '',
          rm: '',
          turma: d.turma || '',
          serieAno: infoT.serieAno,
          turno: infoT.turno,
          horarioInicio: infoT.horarioInicio,
          horarioFim: infoT.horarioFim,
          situacao: 'ATIVO',
          origem: 'DIARIO'
        });
      }
    }

    return Array.from(mapa.values()).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  }, [turmasPiloto, alunosSugeridosDiarios]);

  const sugestoesFiltradas = useMemo(() => {
    const q = buscaAluno.trim().toUpperCase();
    if (!q) return baseAlunosUnificada.slice(0, 12);
    return baseAlunosUnificada
      .filter(
        (c) =>
          c.nome.toUpperCase().includes(q) ||
          c.ra.toUpperCase().includes(q) ||
          c.rm.toUpperCase().includes(q) ||
          c.turma.toUpperCase().includes(q)
      )
      .slice(0, 15);
  }, [baseAlunosUnificada, buscaAluno]);

  function selecionarCandidatoAluno(cand: CandidatoAlunoDeclaracaoGeral) {
    setNomeAluno(cand.nome);
    setRaAluno(cand.ra);
    setDataNascimentoAluno(cand.dataNascimento);
    setBuscaAluno(cand.nome);
    setMostrarSugestoes(false);

    const info = extrairSerieAnoDeTurma(cand.turma);
    setAnoTurmaMatricula(info.turmaCompleta);
    setCicloEnsinoMatricula(
      info.modalidade === 'EDUCAÇÃO INFANTIL'
        ? 'Educação Infantil'
        : `Ciclo ${info.ciclo} do Ensino Fundamental`
    );
    setHorarioInicio(cand.horarioInicio || info.horarioInicio);
    setHorarioFim(cand.horarioFim || info.horarioFim);

    setSerieAnoTransferencia(info.serieAno);
    setCicloTransferencia(info.ciclo);
    setModalidadeTransferencia(
      info.modalidade === 'EDUCAÇÃO INFANTIL'
        ? 'Educação Infantil'
        : 'Ensino Fundamental de 9 anos'
    );

    setSerieAnoConclusao(info.serieAno);
    setCicloConclusao(info.ciclo);
    setModalidadeConclusao(info.modalidade);
  }

  useEffect(() => {
    if (!alunoInicial?.nome) return;
    const match = baseAlunosUnificada.find(
      (c) => c.nome.toUpperCase() === alunoInicial.nome.toUpperCase()
    );
    if (match) {
      selecionarCandidatoAluno(match);
    } else {
      setNomeAluno(alunoInicial.nome);
      setBuscaAluno(alunoInicial.nome);
      if (alunoInicial.ra) setRaAluno(alunoInicial.ra);
      if (alunoInicial.dataNascimento) setDataNascimentoAluno(alunoInicial.dataNascimento);
      if (alunoInicial.turma) {
        const info = extrairSerieAnoDeTurma(alunoInicial.turma);
        setAnoTurmaMatricula(info.turmaCompleta);
        setHorarioInicio(info.horarioInicio);
        setHorarioFim(info.horarioFim);
        setSerieAnoTransferencia(info.serieAno);
        setSerieAnoConclusao(info.serieAno);
      }
    }
    if (onClearAlunoInicial) onClearAlunoInicial();
  }, [alunoInicial]);

  useEffect(() => {
    if (turmasPiloto.length > 0 && !turmaLoteId) {
      const quintoAno =
        turmasPiloto.find((t) => /5.*ANO/i.test(t.planilhaNome || t.turmaExibicao)) ||
        turmasPiloto[0];
      if (quintoAno) {
        carregarTurmaParaLoteConclusao(quintoAno.idUnico, apenasAtivosNoLote);
      }
    }
  }, [turmasPiloto]);

  function carregarTurmaParaLoteConclusao(idTurma: string, somenteAtivos: boolean) {
    setTurmaLoteId(idTurma);
    const turmaObj = turmasPiloto.find((t) => t.idUnico === idTurma);
    if (!turmaObj) {
      setAlunosLoteEditaveis([]);
      return;
    }

    const nomeTurma = obterNomeTurmaDaPlanilha(turmaObj.planilhaNome || turmaObj.turmaExibicao);
    const info = extrairSerieAnoDeTurma(nomeTurma);
    setSerieAnoConclusao(info.serieAno);
    setCicloConclusao(info.ciclo);
    setModalidadeConclusao(info.modalidade);

    const lista = turmaObj.alunos
      .filter((a) => !somenteAtivos || a.situacaoNormalizada === 'ATIVO')
      .map((a) => ({
        id: `${turmaObj.idUnico}-${a.nr}`,
        selecionado: a.situacaoNormalizada === 'ATIVO',
        nr: a.nr,
        nome: a.nome,
        ra: a.ra || '',
        dataNascimento: a.dataNascimento || '',
        situacao: a.situacaoNormalizada || 'ATIVO'
      }));

    setAlunosLoteEditaveis(lista);
  }

  function atualizarAlunoNoLote(
    id: string,
    campo: 'selecionado' | 'nome' | 'ra' | 'dataNascimento',
    valor: any
  ) {
    setAlunosLoteEditaveis((prev) =>
      prev.map((item) => (item.id === id ? { ...item, [campo]: valor } : item))
    );
  }

  function alternarTodosNoLote(marcar: boolean) {
    setAlunosLoteEditaveis((prev) => prev.map((item) => ({ ...item, selecionado: marcar })));
  }

  const alunosSelecionadosNoLote = useMemo(
    () => alunosLoteEditaveis.filter((a) => a.selecionado),
    [alunosLoteEditaveis]
  );

  // =========================================================================
  // RENDERIZADOR DE UMA PÁGINA A4 TIMBRADA OFICIAL DA DECLARAÇÃO
  // (Usa backgroundImage igual à Declaração com Faltas para sair em 1 única folha A4)
  // =========================================================================
  function renderFolhaDeclaracaoA4(
    dadosAluno: {
      nome: string;
      ra: string;
      dataNascimento: string;
    },
    isQuebraPagina = false,
    keyIndex = 0
  ) {
    if (tipoDeclaracao === 'convocacao') {
      return (
        <div
          key={keyIndex}
          className="declaracao-a4-sheet bg-white shadow-2xl border border-slate-300 relative text-black mx-auto"
          style={{
            width: '210mm',
            minHeight: '297mm',
            maxHeight: '297mm',
            backgroundImage: `url('${papelTimbradoUrl}')`,
            backgroundSize: '100% 100%',
            backgroundRepeat: 'no-repeat',
            backgroundPosition: 'top center',
            paddingTop: '44mm',
            paddingBottom: '30mm',
            paddingLeft: '22mm',
            paddingRight: '22mm',
            boxSizing: 'border-box',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            fontFamily: '"Comic Sans MS", "Trebuchet MS", Calibri, Arial, sans-serif'
          }}
        >
          {/* TOPO E CORPO DA CONVOCAÇÃO */}
          <div>
            <div className="text-center space-y-0.5 mb-8 text-[12px] leading-snug">
              <div className="font-bold uppercase tracking-wide text-[13px]">
                {configEscola.nomeCurto}
              </div>
              <div>{configEscola.endereco}</div>
              <div>Tel.: {configEscola.telefone}</div>
              <div>
                E-mail:{' '}
                <span className="underline text-blue-800 print:text-black">
                  {configEscola.email}
                </span>
              </div>
            </div>

            <h1 className="text-center font-bold text-[22px] tracking-widest uppercase mb-10 underline decoration-1 underline-offset-4">
              CONVOCAÇÃO
            </h1>

            <div className="text-[15px] leading-[2.1] text-justify space-y-5">
              <p className="indent-10">
                A Direção da <strong className="uppercase">{configEscola.nomeCurto}</strong>, vem
                por meio deste convocar o responsável pelo (a) Aluno (a):{' '}
                <span className="inline-block border-b border-black font-bold uppercase px-2 min-w-[260px] text-center">
                  {dadosAluno.nome || '\u00A0'}
                </span>
                , R.A.:{' '}
                <span className="inline-block border-b border-black font-bold px-2 min-w-[130px] text-center">
                  {dadosAluno.ra || '\u00A0'}
                </span>
                , Turma:{' '}
                <span className="inline-block border-b border-black font-bold uppercase px-2 min-w-[110px] text-center">
                  {anoTurmaMatricula || '\u00A0'}
                </span>
                , comparecer na <strong className="uppercase">{configEscola.nomeCurto}</strong> no
                dia{' '}
                <span className="inline-block border-b border-black font-bold px-2 min-w-[105px] text-center">
                  {dataConvocacao || '____/____/______'}
                </span>{' '}
                às{' '}
                <span className="inline-block border-b border-black font-bold px-2 min-w-[75px] text-center">
                  {horaConvocacao || '________'}
                </span>{' '}
                horas, para{' '}
                <span>{motivoConvocacao || 'tratar de assuntos relacionados ao seu filho (a).'}</span>
              </p>

              {textoObservacao.trim() && (
                <p className="text-[13.5px] pt-2 whitespace-pre-line">
                  <strong className="underline">OBS.:</strong> {textoObservacao}
                </p>
              )}
            </div>
          </div>

          {/* ASSINATURAS (DIRETORA + RESPONSÁVEL) E DATA */}
          <div className="space-y-10 text-[14px] pb-4">
            <div className="grid grid-cols-2 gap-10 pt-8">
              <div className="flex flex-col items-center">
                <div className="w-full border-t border-black pt-1.5 text-center text-[13px] font-semibold">
                  {cargoDiretoraConvocacao || 'Assinatura da Direção'}
                </div>
              </div>
              <div className="flex flex-col items-center">
                <div className="w-full border-t border-black pt-1.5 text-center text-[13px] font-semibold">
                  Assinatura do Responsável
                </div>
              </div>
            </div>

            <div className="text-left text-[14.5px] font-semibold pt-2">
              Data:{' '}
              <span className="inline-block border-b border-black px-2 min-w-[120px] text-center">
                {dataAssinaturaConvocacao || '____/____/______'}
              </span>
            </div>
          </div>
        </div>
      );
    }

    return (
      <div
        key={keyIndex}
        className={`declaracao-a4-sheet bg-white shadow-2xl border border-slate-300 relative text-black mx-auto ${
          isQuebraPagina ? 'declaracao-lote-break mb-8 print:mb-0' : ''
        }`}
        style={{
          width: '210mm',
          minHeight: '297mm',
          maxHeight: '297mm',
          backgroundImage: `url('${papelTimbradoUrl}')`,
          backgroundSize: '100% 100%',
          backgroundRepeat: 'no-repeat',
          backgroundPosition: 'top center',
          paddingTop: '42mm',
          paddingBottom: '28mm',
          paddingLeft: '20mm',
          paddingRight: '20mm',
          boxSizing: 'border-box',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          fontFamily: '"Comic Sans MS", "Trebuchet MS", Calibri, Arial, sans-serif'
        }}
      >
        {/* TOPO E CORPO DA DECLARAÇÃO */}
        <div>
          {/* Identificação da Unidade Escolar no Topo */}
          <div className="text-center space-y-0.5 mb-7 text-[12px] leading-snug">
            <div className="font-bold uppercase tracking-wide text-[13px]">
              {configEscola.nomeCurto}
            </div>
            <div>{configEscola.endereco}</div>
            <div>Tel.: {configEscola.telefone}</div>
            <div>
              E-mail:{' '}
              <span className="underline text-blue-800 print:text-black">
                {configEscola.email}
              </span>
            </div>
          </div>

          {/* Título Central */}
          <h1 className="text-center font-bold text-[21px] tracking-wider uppercase mb-8 underline decoration-1 underline-offset-4">
            DECLARAÇÃO
          </h1>

          {/* Parágrafo de Identificação do Aluno */}
          <div className="text-[14.5px] leading-relaxed space-y-4 mb-9">
            <p className="indent-10 text-justify">
              A Direção da <strong className="uppercase">{configEscola.nomeExtenso}</strong>{' '}
              declara para os devidos fins que,
            </p>

            <div className="border-b border-black pb-1 font-bold text-[15.5px] uppercase tracking-wide text-center min-h-[26px]">
              {dadosAluno.nome || '____________________________________________________'}
            </div>

            <div className="flex items-baseline justify-between gap-4 pt-1 text-[14px]">
              <div className="flex-1 flex items-baseline gap-2">
                <span>R.A./R.G:</span>
                <span className="flex-1 border-b border-black font-bold px-2 text-center">
                  {dadosAluno.ra || '_______________________'}
                </span>
              </div>
              <div className="flex items-baseline gap-2">
                <span>Nascido (a) aos:</span>
                <span className="border-b border-black font-bold px-3 min-w-[125px] text-center">
                  {dadosAluno.dataNascimento || '____/____/________'}
                </span>
                <span>.</span>
              </div>
            </div>
          </div>

          {/* Corpo Específico de Cada Tipo de Declaração */}
          <div className="mt-8 mb-6">
            {tipoDeclaracao === 'matricula' && (
              <div className="flex items-start gap-4 text-[15px] leading-loose">
                {configEscola.exibirCaixaCheckModelo && (
                  <div className="w-8 h-8 border-2 border-black flex items-center justify-center font-bold text-base shrink-0 mt-1.5">
                    X
                  </div>
                )}
                <p className="text-justify flex-1">
                  É aluno(a) regularmente matriculado(a) e está frequentando até a presente data o{' '}
                  <strong className="underline px-1.5 uppercase">
                    {anoTurmaMatricula || '_______ ANO'}
                  </strong>{' '}
                  do <strong>{cicloEnsinoMatricula || 'Ciclo I do Ensino Fundamental'}</strong>{' '}
                  nesta Unidade Escolar no horário das{' '}
                  <strong className="underline px-1.5">{horarioInicio || '07:00'}</strong> às{' '}
                  <strong className="underline px-1.5">{horarioFim || '11:40'}</strong> horas.
                </p>
              </div>
            )}

            {tipoDeclaracao === 'transferencia' && (
              <div className="flex items-start gap-4 text-[15px] leading-loose">
                {configEscola.exibirCaixaCheckModelo && (
                  <div className="w-8 h-8 border-2 border-black flex items-center justify-center font-bold text-base shrink-0 mt-1.5">
                    X
                  </div>
                )}
                <div className="flex-1 space-y-2.5">
                  <p className="text-justify">
                    Solicitou, nesta data, sua transferência para outra Unidade Escolar, com
                    direito de matricular-se no{' '}
                    <strong className="underline px-2 uppercase">
                      {serieAnoTransferencia || '_____ ANO'}
                    </strong>{' '}
                    do Ciclo{' '}
                    <strong className="underline px-2">{cicloTransferencia || 'I'}</strong> do{' '}
                    <strong className="underline px-2">
                      {modalidadeTransferencia || 'Ensino Fundamental de 9 anos'}
                    </strong>
                    .
                  </p>
                  {textoHistoricoTransferencia.trim() && (
                    <p>
                      <span
                        className={
                          destacarPrazoAmarelo
                            ? 'bg-yellow-300 px-1.5 py-0.5 font-semibold'
                            : 'font-semibold'
                        }
                      >
                        {textoHistoricoTransferencia}
                      </span>
                    </p>
                  )}
                </div>
              </div>
            )}

            {tipoDeclaracao === 'conclusao' && (
              <div className="flex items-start gap-4 text-[15px] leading-loose">
                {configEscola.exibirCaixaCheckModelo && (
                  <div className="w-8 h-8 border-2 border-black flex items-center justify-center font-bold text-base shrink-0 mt-1.5">
                    X
                  </div>
                )}
                <p className="text-justify flex-1">
                  Concluiu o(a){' '}
                  <strong className="underline px-2 uppercase">
                    {serieAnoConclusao || '5º ANO'}
                  </strong>{' '}
                  do Ciclo{' '}
                  <strong className="underline px-2">{cicloConclusao || 'I'}</strong> do(a){' '}
                  <strong className="underline px-2 uppercase">
                    {modalidadeConclusao || 'ENSINO FUNDAMENTAL'}
                  </strong>
                  , no ano letivo de{' '}
                  <strong className="underline px-2">{anoLetivoConclusao || '2026'}</strong>,
                  nesta Unidade Escolar.
                </p>
              </div>
            )}
          </div>
        </div>

        {/* RODAPÉ COM OBS EDITÁVEL, DATA E ASSINATURA */}
        <div className="space-y-8 text-[14px]">
          {textoObservacao.trim() && (
            <p className="text-[13.5px] whitespace-pre-line">
              <strong className="underline">OBS.:</strong> {textoObservacao}
            </p>
          )}

          <div className="text-right pr-4 text-[14.5px]">
            {configEscola.cidade},{' '}
            <span className="inline-block border-b border-black min-w-[34px] text-center font-semibold">
              {diaEmissao}
            </span>{' '}
            de{' '}
            <span className="inline-block border-b border-black min-w-[120px] text-center font-semibold">
              {mesEmissao}
            </span>{' '}
            de <span className="font-semibold">{anoEmissao}</span>.
          </div>

          <div className="pt-6 flex flex-col items-end pr-4">
            <div className="w-80 border-t border-black pt-1.5 text-center text-[12.5px] font-semibold">
              {configEscola.cargoAssinatura}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 print:space-y-0">
      {/* PAINEL DE CONTROLE E CONFIGURAÇÃO (OCULTO NA IMPRESSÃO) */}
      <div className="no-print space-y-5">
        {/* Cabeçalho do Tipo de Declaração */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3.5 sm:gap-4">
          <div className="space-y-0.5">
            <h2 className="text-base font-bold text-slate-900">
              {tipoDeclaracao === 'matricula' && 'Declaração de Matrícula'}
              {tipoDeclaracao === 'transferencia' && 'Solicitação de Transferência'}
              {tipoDeclaracao === 'conclusao' && 'Declaração de Conclusão'}
              {tipoDeclaracao === 'convocacao' && 'Convocação de Responsável'}
            </h2>
            <p className="text-xs text-slate-500">
              {tipoDeclaracao === 'matricula' &&
                'Selecione o aluno para preencher nome, RA, turma e horário.'}
              {tipoDeclaracao === 'transferencia' &&
                'Preencha os dados do aluno e ajuste o texto de entrega se necessário.'}
              {tipoDeclaracao === 'conclusao' &&
                'Emita para um aluno individual ou em lote para a turma.'}
              {tipoDeclaracao === 'convocacao' &&
                'Selecione o aluno da Lista Piloto para preencher nome, RA e turma na convocação.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <label className="h-9 inline-flex items-center gap-1.5 px-3.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-800 text-xs font-semibold transition cursor-pointer">
              <ImageIcon className="w-3.5 h-3.5 text-indigo-600" />
              Timbrado
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleAlterarPapelTimbrado}
                className="hidden"
              />
            </label>

            {ehTimbradoCustom && (
              <button
                type="button"
                onClick={handleRestaurarTimbradoOriginal}
                className="h-9 inline-flex items-center gap-1.5 px-3 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition cursor-pointer"
                title="Voltar ao papel timbrado original"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Padrão
              </button>
            )}

            <button
              type="button"
              onClick={() => setMostrarConfigEscola(!mostrarConfigEscola)}
              className="h-9 inline-flex items-center gap-1.5 px-3.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold transition cursor-pointer"
            >
              <Settings2 className="w-3.5 h-3.5 text-slate-600" />
              Cabeçalho
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              disabled={
                tipoDeclaracao === 'conclusao' &&
                modoConclusao === 'LOTE_TURMA' &&
                alunosSelecionadosNoLote.length === 0
              }
              className="h-9 inline-flex items-center gap-1.5 px-4 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold shadow-xs transition cursor-pointer disabled:opacity-50"
            >
              <Printer className="w-3.5 h-3.5" />
              {tipoDeclaracao === 'conclusao' && modoConclusao === 'LOTE_TURMA'
                ? `Imprimir Lote (${alunosSelecionadosNoLote.length})`
                : 'Imprimir / PDF'}
            </button>
          </div>
        </div>

        {/* Seletor Mobile: Alternar entre Editar Dados e Visualizar Folha A4 */}
        <div className="lg:hidden grid grid-cols-2 gap-1.5 bg-white p-1.5 rounded-2xl border border-slate-200 shadow-xs">
          <button
            type="button"
            onClick={() => setAbaMobile('editar')}
            className={`h-10 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
              abaMobile === 'editar'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <FileEdit className="w-3.5 h-3.5" />
            Editar Dados
          </button>
          <button
            type="button"
            onClick={() => setAbaMobile('visualizar')}
            className={`h-10 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
              abaMobile === 'visualizar'
                ? 'bg-amber-600 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            {tipoDeclaracao === 'conclusao' && modoConclusao === 'LOTE_TURMA'
              ? `Ver Folhas (${alunosSelecionadosNoLote.length})`
              : 'Visualizar Folha A4'}
          </button>
        </div>

        <div className={`${abaMobile === 'editar' ? 'block' : 'hidden lg:block'} space-y-5`}>

        {/* Painel Expansível: Configurar Dados da Escola no Cabeçalho */}
        {mostrarConfigEscola && (
          <div className="bg-slate-50 rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-2">
                <School className="w-4 h-4 text-amber-600 shrink-0" />
                Dados Configuráveis da Unidade Escolar no Papel Timbrado
              </h3>
              <button
                type="button"
                onClick={() => setConfigEscola(gerarConfigEscolaPadrao(escolaNome))}
                className="inline-flex items-center gap-1 py-1.5 px-2.5 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Restaurar padrão da escola ativa
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Nome Curto (Topo do Timbrado)
                </label>
                <input
                  type="text"
                  value={configEscola.nomeCurto}
                  onChange={(e) =>
                    setConfigEscola({ ...configEscola, nomeCurto: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                />
              </div>

              <div className="md:col-span-2">
                <label className="block font-bold text-slate-700 mb-1">
                  Nome por Extenso (Corpo da Declaração)
                </label>
                <input
                  type="text"
                  value={configEscola.nomeExtenso}
                  onChange={(e) =>
                    setConfigEscola({ ...configEscola, nomeExtenso: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                />
              </div>

              <div className="md:col-span-2">
                <label className="block font-bold text-slate-700 mb-1">Endereço Completo</label>
                <input
                  type="text"
                  value={configEscola.endereco}
                  onChange={(e) =>
                    setConfigEscola({ ...configEscola, endereco: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Telefone</label>
                <input
                  type="text"
                  value={configEscola.telefone}
                  onChange={(e) =>
                    setConfigEscola({ ...configEscola, telefone: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">E-mail da Escola</label>
                <input
                  type="text"
                  value={configEscola.email}
                  onChange={(e) => setConfigEscola({ ...configEscola, email: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Cidade (Data)</label>
                <input
                  type="text"
                  value={configEscola.cidade}
                  onChange={(e) => setConfigEscola({ ...configEscola, cidade: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Rótulo da Linha de Assinatura
                </label>
                <input
                  type="text"
                  value={configEscola.cargoAssinatura}
                  onChange={(e) =>
                    setConfigEscola({ ...configEscola, cargoAssinatura: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-6 pt-2 text-xs">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={configEscola.exibirCaixaCheckModelo}
                  onChange={(e) =>
                    setConfigEscola({
                      ...configEscola,
                      exibirCaixaCheckModelo: e.target.checked
                    })
                  }
                  className="w-4 h-4 rounded border-slate-300 text-amber-600"
                />
                <span className="font-semibold text-slate-700">
                  Exibir quadro marcado <code>[ X ]</code> igual ao modelo impresso
                </span>
              </label>
            </div>
          </div>
        )}

        {/* Se for Declaração de Conclusão: Seletor de Modo (Aluno Específico vs Lote da Turma) */}
        {tipoDeclaracao === 'conclusao' && (
          <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <GraduationCap className="w-5 h-5 text-amber-600" />
              <span className="text-sm font-bold text-slate-900">
                Modo de Emissão da Declaração de Conclusão:
              </span>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full sm:w-auto">
              <button
                type="button"
                onClick={() => setModoConclusao('INDIVIDUAL')}
                className={`inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                  modoConclusao === 'INDIVIDUAL'
                    ? 'bg-amber-600 text-white shadow-xs'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                <UserCheck className="w-4 h-4 shrink-0" />
                Aluno Específico (Individual)
              </button>

              <button
                type="button"
                onClick={() => setModoConclusao('LOTE_TURMA')}
                className={`inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                  modoConclusao === 'LOTE_TURMA'
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                <Users className="w-4 h-4 shrink-0" />
                Emitir em Lote por Turma (Ativos)
              </button>
            </div>
          </div>
        )}

        {/* ===================================================================
            FORMULÁRIO DE EDIÇÃO (MODO INDIVIDUAL OU LOTE)
        =================================================================== */}
        {tipoDeclaracao === 'conclusao' && modoConclusao === 'LOTE_TURMA' ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-5 shadow-xs">
            <div className="grid grid-cols-1 md:grid-cols-5 gap-3 text-xs">
              <div className="md:col-span-2">
                <label className="block font-bold text-slate-700 mb-1">
                  Selecionar Turma (das Listas Piloto):
                </label>
                <select
                  value={turmaLoteId}
                  onChange={(e) =>
                    carregarTurmaParaLoteConclusao(e.target.value, apenasAtivosNoLote)
                  }
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white font-bold text-slate-900"
                >
                  {turmasPiloto.length === 0 && (
                    <option value="">
                      Nenhuma Lista Piloto carregada (conecte na aba Lista Piloto)
                    </option>
                  )}
                  {turmasPiloto.map((t) => (
                    <option key={t.idUnico} value={t.idUnico}>
                      {obterNomeTurmaDaPlanilha(t.planilhaNome)} ({t.totalAtivos} ativos)
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Série/Ano Concluído</label>
                <input
                  type="text"
                  value={serieAnoConclusao}
                  onChange={(e) => setSerieAnoConclusao(e.target.value)}
                  placeholder="Ex: 5º ANO"
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 font-bold"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Ciclo / Ensino</label>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={cicloConclusao}
                    onChange={(e) => setCicloConclusao(e.target.value)}
                    placeholder="I"
                    className="w-14 px-2 py-2.5 rounded-xl border border-slate-300 text-center font-bold"
                  />
                  <input
                    type="text"
                    value={modalidadeConclusao}
                    onChange={(e) => setModalidadeConclusao(e.target.value)}
                    placeholder="ENSINO FUNDAMENTAL"
                    className="flex-1 min-w-0 px-2.5 py-2.5 rounded-xl border border-slate-300 font-bold"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Ano Letivo</label>
                <input
                  type="text"
                  value={anoLetivoConclusao}
                  onChange={(e) => setAnoLetivoConclusao(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 font-bold text-center"
                />
              </div>
            </div>

            {/* Observação e Data no Modo Lote */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs pt-2 border-t border-slate-100">
              <div className="md:col-span-2">
                <label className="block font-bold text-slate-700 mb-1">
                  Observação da Declaração (OBS.: no rodapé — editável)
                </label>
                <input
                  type="text"
                  value={textoObservacao}
                  onChange={(e) => setTextoObservacao(e.target.value)}
                  placeholder="Ex: Esta declaração só é válida sem rasuras."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 font-medium"
                />
              </div>

              <div className="md:col-span-2">
                <label className="block font-bold text-slate-700 mb-1">
                  Data de Emissão ({configEscola.cidade})
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={diaEmissao}
                    onChange={(e) => setDiaEmissao(e.target.value)}
                    className="w-16 px-2.5 py-2 rounded-xl border border-slate-300 text-center font-bold"
                  />
                  <span>de</span>
                  <input
                    type="text"
                    value={mesEmissao}
                    onChange={(e) => setMesEmissao(e.target.value)}
                    className="flex-1 min-w-[110px] px-3 py-2 rounded-xl border border-slate-300 text-center font-bold"
                  />
                  <span>de</span>
                  <input
                    type="text"
                    value={anoEmissao}
                    onChange={(e) => setAnoEmissao(e.target.value)}
                    className="w-20 px-2.5 py-2 rounded-xl border border-slate-300 text-center font-bold"
                  />
                </div>
              </div>
            </div>

            {/* Seleção dos Alunos da Turma para o Lote */}
            <div className="border-t border-slate-100 pt-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-bold text-slate-800">
                    Alunos da Turma Selecionados para Impressão:{' '}
                    <strong className="text-indigo-600">
                      {alunosSelecionadosNoLote.length} de {alunosLoteEditaveis.length}
                    </strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => alternarTodosNoLote(true)}
                    className="py-1 px-2 rounded-lg bg-indigo-50 text-xs font-bold text-indigo-700 hover:bg-indigo-100 cursor-pointer"
                  >
                    Marcar Todos
                  </button>
                  <button
                    type="button"
                    onClick={() => alternarTodosNoLote(false)}
                    className="py-1 px-2 rounded-lg bg-slate-100 text-xs font-bold text-slate-600 hover:bg-slate-200 cursor-pointer"
                  >
                    Desmarcar Todos
                  </button>
                </div>

                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={apenasAtivosNoLote}
                    onChange={(e) => {
                      setApenasAtivosNoLote(e.target.checked);
                      carregarTurmaParaLoteConclusao(turmaLoteId, e.target.checked);
                    }}
                    className="w-4 h-4 rounded border-slate-300 text-indigo-600"
                  />
                  Listar apenas alunos ATIVOS da turma
                </label>
              </div>

              {/* Cards Mobile: Lote Conclusão */}
              <div className="md:hidden max-h-80 overflow-y-auto space-y-2 pr-0.5">
                {alunosLoteEditaveis.map((al) => (
                  <div
                    key={al.id}
                    className={`rounded-xl border p-3 space-y-2 text-xs ${
                      al.selecionado
                        ? 'bg-indigo-50/40 border-indigo-200'
                        : 'opacity-65 bg-slate-50 border-slate-200'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <label className="inline-flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={al.selecionado}
                          onChange={(e) =>
                            atualizarAlunoNoLote(al.id, 'selecionado', e.target.checked)
                          }
                          className="w-4 h-4 rounded border-slate-300 text-indigo-600 cursor-pointer"
                        />
                        <span className="font-bold text-slate-500">Nº {al.nr}</span>
                      </label>
                      <span className="px-2 py-0.5 rounded-full bg-white border border-slate-200 font-bold text-[10px] text-slate-700">
                        {al.situacao}
                      </span>
                    </div>
                    <input
                      type="text"
                      value={al.nome}
                      onChange={(e) => atualizarAlunoNoLote(al.id, 'nome', e.target.value)}
                      placeholder="Nome do Aluno"
                      className="w-full h-9 px-2.5 rounded-lg border border-slate-300 bg-white font-semibold"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={al.ra}
                        onChange={(e) => atualizarAlunoNoLote(al.id, 'ra', e.target.value)}
                        placeholder="R.A."
                        className="w-full h-8 px-2.5 rounded-lg border border-slate-300 bg-white font-mono"
                      />
                      <input
                        type="text"
                        value={al.dataNascimento}
                        onChange={(e) =>
                          atualizarAlunoNoLote(al.id, 'dataNascimento', e.target.value)
                        }
                        placeholder="Data Nasc."
                        className="w-full h-8 px-2.5 rounded-lg border border-slate-300 bg-white"
                      />
                    </div>
                  </div>
                ))}
              </div>

              <div className="hidden md:block max-h-72 overflow-y-auto overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="bg-slate-100 text-slate-600 font-bold sticky top-0">
                    <tr>
                      <th className="py-2 px-3 w-12 text-center">Emitir</th>
                      <th className="py-2 px-2 w-12 text-center">N°</th>
                      <th className="py-2 px-3">Nome do Aluno (Editável)</th>
                      <th className="py-2 px-3 w-44">R.A. (Editável)</th>
                      <th className="py-2 px-3 w-40">Data Nasc. (Editável)</th>
                      <th className="py-2 px-2 w-24 text-center">Situação</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {alunosLoteEditaveis.map((al) => (
                      <tr
                        key={al.id}
                        className={al.selecionado ? 'bg-indigo-50/30' : 'opacity-60 bg-slate-50'}
                      >
                        <td className="py-1.5 px-3 text-center">
                          <input
                            type="checkbox"
                            checked={al.selecionado}
                            onChange={(e) =>
                              atualizarAlunoNoLote(al.id, 'selecionado', e.target.checked)
                            }
                            className="w-4 h-4 rounded border-slate-300 text-indigo-600 cursor-pointer"
                          />
                        </td>
                        <td className="py-1.5 px-2 text-center font-bold">{al.nr}</td>
                        <td className="py-1.5 px-3">
                          <input
                            type="text"
                            value={al.nome}
                            onChange={(e) =>
                              atualizarAlunoNoLote(al.id, 'nome', e.target.value)
                            }
                            className="w-full px-2 py-1 rounded border border-transparent hover:border-slate-300 focus:border-indigo-500 bg-transparent focus:bg-white font-semibold"
                          />
                        </td>
                        <td className="py-1.5 px-3">
                          <input
                            type="text"
                            value={al.ra}
                            onChange={(e) => atualizarAlunoNoLote(al.id, 'ra', e.target.value)}
                            className="w-full px-2 py-1 rounded border border-transparent hover:border-slate-300 focus:border-indigo-500 bg-transparent focus:bg-white font-mono"
                          />
                        </td>
                        <td className="py-1.5 px-3">
                          <input
                            type="text"
                            value={al.dataNascimento}
                            onChange={(e) =>
                              atualizarAlunoNoLote(al.id, 'dataNascimento', e.target.value)
                            }
                            className="w-full px-2 py-1 rounded border border-transparent hover:border-slate-300 focus:border-indigo-500 bg-transparent focus:bg-white"
                          />
                        </td>
                        <td className="py-1.5 px-2 text-center font-bold text-[11px]">
                          {al.situacao}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        ) : (
          /* MODO INDIVIDUAL (MATRÍCULA, TRANSFERÊNCIA OU CONCLUSÃO DE 1 ALUNO) */
          <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-4 shadow-xs">
            {/* Barra de Busca Automática de Aluno */}
            <div className="relative">
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Buscar Aluno Cadastrado (Preenche Nome, RA, Nascimento, Turma e Horário):
              </label>
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={buscaAluno}
                  onFocus={() => setMostrarSugestoes(true)}
                  onChange={(e) => {
                    setBuscaAluno(e.target.value);
                    setMostrarSugestoes(true);
                  }}
                  placeholder="Digite o nome, RA, RM ou turma do aluno para preencher automaticamente..."
                  className="w-full pl-10 pr-4 py-2.5 text-sm rounded-xl border border-slate-300 focus:border-amber-600 outline-none"
                />
              </div>

              {mostrarSugestoes && sugestoesFiltradas.length > 0 && (
                <div className="absolute left-0 right-0 mt-1 bg-white rounded-xl shadow-xl border border-slate-200 max-h-64 overflow-y-auto z-30 divide-y divide-slate-100">
                  {sugestoesFiltradas.map((cand) => (
                    <button
                      key={cand.id}
                      type="button"
                      onClick={() => selecionarCandidatoAluno(cand)}
                      className="w-full text-left px-3.5 sm:px-4 py-2.5 hover:bg-amber-50 flex items-center justify-between gap-2 text-xs cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-slate-900 truncate">{cand.nome}</div>
                        <div className="text-[11px] text-slate-500 truncate">
                          RA: {cand.ra || 'Não inf.'} • Nasc: {cand.dataNascimento || 'Não inf.'}
                          {cand.rm ? ` • RM: ${cand.rm}` : ''}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <span className="px-2 py-1 rounded-md bg-slate-100 text-slate-800 font-bold inline-block">
                          {cand.turma}
                        </span>
                        <div className="text-[10px] text-slate-500 mt-0.5">
                          {cand.horarioInicio} às {cand.horarioFim}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Dados Pessoais Editáveis do Aluno */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs pt-2 border-t border-slate-100">
              <div className="md:col-span-2">
                <label className="block font-bold text-slate-700 mb-1">Nome do Aluno(a)</label>
                <input
                  type="text"
                  value={nomeAluno}
                  onChange={(e) => setNomeAluno(e.target.value)}
                  placeholder="Nome completo do aluno"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 font-bold text-slate-900"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">R.A. / R.G.</label>
                <input
                  type="text"
                  value={raAluno}
                  onChange={(e) => setRaAluno(e.target.value)}
                  placeholder="Ex: 124986400-8"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 font-bold"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Data de Nascimento
                </label>
                <input
                  type="text"
                  value={dataNascimentoAluno}
                  onChange={(e) => setDataNascimentoAluno(e.target.value)}
                  placeholder="DD/MM/AAAA"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 font-bold"
                />
              </div>
            </div>

            {/* Campos Específicos por Tipo de Declaração */}
            {tipoDeclaracao === 'matricula' && (
              <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs pt-2 border-t border-slate-100">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Ano e Turma do Aluno
                  </label>
                  <input
                    type="text"
                    value={anoTurmaMatricula}
                    onChange={(e) => setAnoTurmaMatricula(e.target.value)}
                    placeholder="Ex: 1º ANO A"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 font-bold text-slate-900"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Ciclo / Ensino</label>
                  <input
                    type="text"
                    value={cicloEnsinoMatricula}
                    onChange={(e) => setCicloEnsinoMatricula(e.target.value)}
                    placeholder="Ciclo I do Ensino Fundamental"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 font-semibold"
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="block font-bold text-slate-700 mb-1">
                    Horário de Aula (Manhã: 07:00 às 11:40 | Tarde: 13:00 às 17:40)
                  </label>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={horarioInicio}
                      onChange={(e) => setHorarioInicio(e.target.value)}
                      className="w-20 px-2.5 py-2 rounded-xl border border-slate-300 text-center font-bold"
                    />
                    <span>às</span>
                    <input
                      type="text"
                      value={horarioFim}
                      onChange={(e) => setHorarioFim(e.target.value)}
                      className="w-20 px-2.5 py-2 rounded-xl border border-slate-300 text-center font-bold"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setHorarioInicio('07:00');
                        setHorarioFim('11:40');
                      }}
                      className={`px-3 py-2 rounded-lg font-bold cursor-pointer ${
                        horarioInicio === '07:00'
                          ? 'bg-amber-600 text-white'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      Manhã (07:00-11:40)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setHorarioInicio('13:00');
                        setHorarioFim('17:40');
                      }}
                      className={`px-3 py-2 rounded-lg font-bold cursor-pointer ${
                        horarioInicio === '13:00'
                          ? 'bg-indigo-600 text-white'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      Tarde (13:00-17:40)
                    </button>
                  </div>
                </div>
              </div>
            )}

            {tipoDeclaracao === 'transferencia' && (
              <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs pt-2 border-t border-slate-100">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Direito de Matricular-se no (Série/Ano)
                  </label>
                  <input
                    type="text"
                    value={serieAnoTransferencia}
                    onChange={(e) => setSerieAnoTransferencia(e.target.value)}
                    placeholder="Ex: 1º ANO"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 font-bold"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Ciclo</label>
                  <input
                    type="text"
                    value={cicloTransferencia}
                    onChange={(e) => setCicloTransferencia(e.target.value)}
                    placeholder="I"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 font-bold"
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="block font-bold text-slate-700 mb-1">Modalidade</label>
                  <input
                    type="text"
                    value={modalidadeTransferencia}
                    onChange={(e) => setModalidadeTransferencia(e.target.value)}
                    placeholder="Ensino Fundamental de 9 anos"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 font-semibold"
                  />
                </div>

                <div className="md:col-span-4">
                  <label className="block font-bold text-slate-700 mb-1">
                    Texto de Entrega do Histórico / Documentação (Editável)
                  </label>
                  <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                    <input
                      type="text"
                      value={textoHistoricoTransferencia}
                      onChange={(e) => setTextoHistoricoTransferencia(e.target.value)}
                      placeholder="Ex: Seu histórico/documentação será entregue em 40 dias."
                      className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-slate-300 font-semibold"
                    />
                    <label
                      className="inline-flex items-center gap-1.5 text-xs font-semibold bg-yellow-100 px-3 py-2 rounded-xl border border-yellow-300 cursor-pointer shrink-0 self-start sm:self-auto"
                      title="Destacar frase em amarelo igual ao modelo"
                    >
                      <input
                        type="checkbox"
                        checked={destacarPrazoAmarelo}
                        onChange={(e) => setDestacarPrazoAmarelo(e.target.checked)}
                      />
                      Destacar em amarelo
                    </label>
                  </div>
                </div>
              </div>
            )}

            {tipoDeclaracao === 'conclusao' && (
              <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs pt-2 border-t border-slate-100">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Concluiu o(a) (Série/Ano)
                  </label>
                  <input
                    type="text"
                    value={serieAnoConclusao}
                    onChange={(e) => setSerieAnoConclusao(e.target.value)}
                    placeholder="Ex: 5º ANO"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 font-bold"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Do Ciclo</label>
                  <input
                    type="text"
                    value={cicloConclusao}
                    onChange={(e) => setCicloConclusao(e.target.value)}
                    placeholder="I"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 font-bold"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Modalidade</label>
                  <input
                    type="text"
                    value={modalidadeConclusao}
                    onChange={(e) => setModalidadeConclusao(e.target.value)}
                    placeholder="ENSINO FUNDAMENTAL"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 font-bold"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">No Ano Letivo de</label>
                  <input
                    type="text"
                    value={anoLetivoConclusao}
                    onChange={(e) => setAnoLetivoConclusao(e.target.value)}
                    placeholder="2026"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 font-bold"
                  />
                </div>
              </div>
            )}

            {tipoDeclaracao === 'convocacao' && (
              <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs pt-2 border-t border-slate-100">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Turma / Ano</label>
                  <input
                    type="text"
                    value={anoTurmaMatricula}
                    onChange={(e) => setAnoTurmaMatricula(e.target.value)}
                    placeholder="Ex: 3º ANO B"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 font-bold text-slate-900"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Data da Reunião (opcional)
                  </label>
                  <input
                    type="text"
                    value={dataConvocacao}
                    onChange={(e) => setDataConvocacao(e.target.value)}
                    placeholder="Ex: 15/05/2026"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 font-semibold"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Horário (opcional)
                  </label>
                  <input
                    type="text"
                    value={horaConvocacao}
                    onChange={(e) => setHoraConvocacao(e.target.value)}
                    placeholder="Ex: 08:30"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 font-semibold"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Data do Recibo (rodapé)
                  </label>
                  <input
                    type="text"
                    value={dataAssinaturaConvocacao}
                    onChange={(e) => setDataAssinaturaConvocacao(e.target.value)}
                    placeholder="Deixe vazio para ____/____/____"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 font-semibold"
                  />
                </div>

                <div className="md:col-span-3">
                  <label className="block font-bold text-slate-700 mb-1">
                    Motivo / Assunto da Convocação
                  </label>
                  <input
                    type="text"
                    value={motivoConvocacao}
                    onChange={(e) => setMotivoConvocacao(e.target.value)}
                    placeholder="tratar de assuntos relacionados ao seu filho (a)."
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 font-medium"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Cargo Assinatura Direção
                  </label>
                  <input
                    type="text"
                    value={cargoDiretoraConvocacao}
                    onChange={(e) => setCargoDiretoraConvocacao(e.target.value)}
                    placeholder="Assinatura da Direção"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 font-semibold"
                  />
                </div>
              </div>
            )}

            {/* Observação Editável (OBS.:) e Data de Emissão */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs pt-2 border-t border-slate-100">
              <div className="md:col-span-2">
                <label className="block font-bold text-slate-700 mb-1">
                  Observação da Declaração (OBS.: no rodapé — editável)
                </label>
                <input
                  type="text"
                  value={textoObservacao}
                  onChange={(e) => setTextoObservacao(e.target.value)}
                  placeholder="Ex: Esta declaração só é válida sem rasuras."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 font-medium"
                />
              </div>

              <div className="md:col-span-2">
                <label className="block font-bold text-slate-700 mb-1">
                  Data de Emissão no Documento ({configEscola.cidade})
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={diaEmissao}
                    onChange={(e) => setDiaEmissao(e.target.value)}
                    className="w-16 px-2.5 py-2 rounded-xl border border-slate-300 text-center font-bold"
                  />
                  <span>de</span>
                  <input
                    type="text"
                    value={mesEmissao}
                    onChange={(e) => setMesEmissao(e.target.value)}
                    className="flex-1 min-w-[110px] px-3 py-2 rounded-xl border border-slate-300 text-center font-bold"
                  />
                  <span>de</span>
                  <input
                    type="text"
                    value={anoEmissao}
                    onChange={(e) => setAnoEmissao(e.target.value)}
                    className="w-20 px-2.5 py-2 rounded-xl border border-slate-300 text-center font-bold"
                  />
                </div>
              </div>
            </div>
          </div>
        )}

          {/* Atalho Mobile ao final do formulário para ir direto à visualização A4 */}
          <button
            type="button"
            onClick={() => setAbaMobile('visualizar')}
            className="lg:hidden w-full h-11 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold inline-flex items-center justify-center gap-2 shadow-xs cursor-pointer"
          >
            <Eye className="w-4 h-4" />
            {tipoDeclaracao === 'conclusao' && modoConclusao === 'LOTE_TURMA'
              ? `Visualizar ${alunosSelecionadosNoLote.length} Folha(s) A4`
              : 'Visualizar Folha A4 Pronta'}
          </button>
        </div>
      </div>

      {/* =====================================================================
          PRÉ-VISUALIZAÇÃO E ÁREA DE IMPRESSÃO A4 (COM PAPEL TIMBRADO OFICIAL)
      ===================================================================== */}
      <div className={abaMobile === 'visualizar' ? 'block' : 'hidden lg:block print:block'}>
        {tipoDeclaracao === 'conclusao' &&
        modoConclusao === 'LOTE_TURMA' &&
        alunosSelecionadosNoLote.length === 0 ? (
          <div className="no-print bg-white rounded-2xl border border-slate-200 p-5 sm:p-8 text-center text-sm text-slate-500 w-full">
            Selecione ao menos um aluno ativo na lista acima para gerar as declarações de conclusão
            em lote.
          </div>
        ) : (
          <A4PreviewViewport
            title={
              tipoDeclaracao === 'conclusao' && modoConclusao === 'LOTE_TURMA'
                ? `Folhas A4 (${alunosSelecionadosNoLote.length})`
                : 'Folha A4'
            }
            onPrint={() => window.print()}
            printLabel={
              tipoDeclaracao === 'conclusao' && modoConclusao === 'LOTE_TURMA'
                ? `Imprimir (${alunosSelecionadosNoLote.length})`
                : 'Imprimir / PDF'
            }
            printDisabled={
              tipoDeclaracao === 'conclusao' &&
              modoConclusao === 'LOTE_TURMA' &&
              alunosSelecionadosNoLote.length === 0
            }
            contentKey={`${tipoDeclaracao}-${modoConclusao}-${alunosSelecionadosNoLote.length}-${abaMobile}`}
          >
            {tipoDeclaracao === 'conclusao' && modoConclusao === 'LOTE_TURMA' ? (
              <div className="w-full print:m-0 print:p-0">
                {alunosSelecionadosNoLote.map((al, idx) =>
                  renderFolhaDeclaracaoA4(
                    {
                      nome: al.nome,
                      ra: al.ra,
                      dataNascimento: al.dataNascimento
                    },
                    idx < alunosSelecionadosNoLote.length - 1,
                    idx
                  )
                )}
              </div>
            ) : (
              renderFolhaDeclaracaoA4({
                nome: nomeAluno,
                ra: raAluno,
                dataNascimento: dataNascimentoAluno
              })
            )}
          </A4PreviewViewport>
        )}
      </div>
    </div>
  );
};
