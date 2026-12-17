import { AlunoExtraidoPdf } from '../types/sbf';
import { agruparItensPorLinhaPdf, unirItensTextoPdf } from './sedExtractor';

const TERMOS_BLOQUEADOS = [
  'BOLSA FAMILIA',
  'PROGRAMA',
  'FREQUENCIA',
  'ESCOLA',
  'MUNICIPIO',
  'SECRETARIA',
  'RELATORIO',
  'FORMULARIO',
  'PAGINA',
  'NOME DO ALUNO',
  'DATA DE NASCIMENTO',
  'RESPONSAVEL',
  'ENDERECO',
  'CODIGO',
  'INEP',
  'TOTAL',
  'EXPLORACAO',
  'ABUSO SEXUAL',
  'CRIANCA',
  'ADOLESCENTE',
  'ENVOLVIMENTO COM DROGAS',
  'DROGAS',
  'DESMOTIVACAO',
  'ESTUDOS',
  'SOCIOECONOMICAS',
  'EDUCACIONAIS',
  'FAMILIARES',
  'ATOS INFRACIONAIS',
  'SITUACOES DE CADASTRO',
  'CADASTRO',
  'INCLUSAO EDUCACIONAL',
  'OFERTA EDUCACIONAL',
  'TRABALHO INFANTIL',
  'TRANSFERENCIA EM ANDAMENTO',
  'PENDENTE'
];

function normalizarNomeSimples(valor: string): string {
  return String(valor || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function linhaPareceNomeAluno(nome: string): boolean {
  const norm = normalizarNomeSimples(nome);
  if (!norm || norm.length < 5 || norm.length > 110 || /\d/.test(norm)) return false;
  const partes = norm.split(' ').filter(Boolean);
  if (partes.length < 2 || partes.length > 12) return false;
  if (TERMOS_BLOQUEADOS.some((t) => norm.includes(t))) return false;
  return partes.every((parte) => /^[A-Z]+$/.test(parte) && (parte.length > 1 || parte === 'E' || parte === 'D'));
}

function limparCampo(valor: string): string {
  return String(valor || '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s:\-]+/, '')
    .replace(/[\s;|]+$/, '')
    .trim()
    .toUpperCase();
}

function extrairAteProximoRotulo(texto: string): string {
  const idx = String(texto || '').search(
    /\b(?:DT\.?\s*NASC\.?|DATA\s+(?:DE\s+)?NASCIMENTO|NASCIMENTO|NIS|CPF|RESPONS[AÁ]VEL(?:\s+FAMILIAR)?|M[AÃ]E|PAI|MOTIVO|SITUA[CÇ][AÃ]O|ESCOLA|S[ÉE]RIE|TURMA|INEP|ENDERE[CÇ]O)\s*:/i
  );
  return idx === -1 ? texto : texto.substring(0, idx);
}

function extrairNomeMultiLinhaSeguro(bloco: string): string {
  const trecho = extrairAteProximoRotulo(bloco);
  const linhas = trecho
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  if (!linhas.length) return '';

  const partesValidas: string[] = [];
  for (let i = 0; i < linhas.length; i++) {
    const l = linhas[i]
      .replace(
        /\b(?:DATA\s+(?:DE\s+)?NASCIMENTO|DT\.?\s*NASC\.?|NASCIMENTO\s*:|RESPONS[AÁ]VEL(?:\s+FAMILIAR)?\s*:|M[AÃ]E\s*:|PAI\s*:|NIS\s*:|CPF\s*:|SITUA[CÇ][AÃ]O\s*:|MOTIVO\s*:).*$/i,
        ''
      )
      .replace(/\b\d{1,2}[\/.-]\d{1,2}(?:[\/.-]\d{2,4})?\b.*$/i, '')
      .replace(/\b\d{2,}\b.*$/i, '')
      .trim();
    if (!l) break;
    if (i > 0) {
      const normL = normalizarNomeSimples(l);
      if (
        !normL ||
        /\d/.test(normL) ||
        l.includes(':') ||
        TERMOS_BLOQUEADOS.some((t) => normL.includes(t))
      ) {
        break;
      }
    }
    partesValidas.push(l);
    if (partesValidas.length >= 3) break;
  }

  return limparCampo(partesValidas.join(' '));
}

function extrairCampo(bloco: string, regex: RegExp, permitirMultiLinha = false): string {
  const match = regex.exec(bloco);
  if (!match) return '';
  const resto = bloco.substring(match.index + match[0].length);
  const trecho = extrairAteProximoRotulo(resto);
  if (permitirMultiLinha) {
    return extrairNomeMultiLinhaSeguro(trecho);
  }
  const primeiraLinha = trecho.split('\n').map((l) => l.trim()).find(Boolean) || '';
  return limparCampo(primeiraLinha);
}

export function extrairAlunosDeTextoBolsa(textoBruto: string): AlunoExtraidoPdf[] {
  const texto = String(textoBruto || '')
    .replace(/\u00a0/g, ' ')
    .replace(/\r/g, '\n')
    .replace(/[ \t]+/g, ' ');

  const posicoes: { inicioRotulo: number; inicioValor: number }[] = [];
  const regexNome = /\bNOME(?:\s+(?:DO\s+)?(?:ALUNO|ESTUDANTE|BENEFICI[AÁ]RIO)|\s+COMPLETO)?\s*:/gi;
  let match: RegExpExecArray | null;

  while ((match = regexNome.exec(texto)) !== null) {
    posicoes.push({
      inicioRotulo: match.index,
      inicioValor: regexNome.lastIndex
    });
  }

  const alunos: AlunoExtraidoPdf[] = [];
  const vistos = new Set<string>();

  if (posicoes.length > 0) {
    posicoes.forEach((pos, idx) => {
      const fim = idx + 1 < posicoes.length ? posicoes[idx + 1].inicioRotulo : texto.length;
      const bloco = texto.substring(pos.inicioValor, fim);
      const nome = extrairNomeMultiLinhaSeguro(bloco);

      if (!linhaPareceNomeAluno(nome)) return;

      const dataNascimento = extrairCampo(bloco, /(?:DT\.?\s*NASC\.?|DATA\s+(?:DE\s+)?NASCIMENTO)\s*:/i);
      const nis = extrairCampo(bloco, /\bNIS\s*:/i).replace(/[^\d]/g, '');
      const responsavelFamiliar = extrairCampo(bloco, /RESPONS[AÁ]VEL(?:\s+FAMILIAR)?\s*:/i, true);

      const chave = `${normalizarNomeSimples(nome)}|${nis}`;
      if (!vistos.has(chave)) {
        vistos.add(chave);
        alunos.push({ nome, dataNascimento, nis, responsavelFamiliar });
      }
    });
  }

  if (alunos.length === 0) {
    // Fallback linha por linha (para texto colado manualmente)
    texto.split(/\n|;/).forEach((linha) => {
      const limpo = limparCampo(linha.replace(/^\s*\d+[\.\-)\s]+/, ''));
      if (linhaPareceNomeAluno(limpo)) {
        const chave = normalizarNomeSimples(limpo);
        if (!vistos.has(chave)) {
          vistos.add(chave);
          alunos.push({ nome: limpo, dataNascimento: '', nis: '', responsavelFamiliar: '' });
        }
      }
    });
  }

  return alunos;
}

export async function extrairAlunosDeArquivoPdfNoCliente(
  file: File
): Promise<{ alunos: AlunoExtraidoPdf[]; base64: string; textoExtraido: string }> {
  const base64 = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const res = String(reader.result || '');
      resolve(res.replace(/^data:.*;base64,/, ''));
    };
    reader.onerror = () => reject(new Error('Falha ao ler arquivo PDF.'));
    reader.readAsDataURL(file);
  });

  try {
    const pdfjsLib: any = await import('pdfjs-dist');
    pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version}/pdf.worker.min.mjs`;

    const arrayBuffer = await file.arrayBuffer();
    const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
    const paginasTexto: string[] = [];

    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const textContent = await page.getTextContent();
      const linhasVisuais = agruparItensPorLinhaPdf(textContent.items || [], 2.8);
      const textoPagina = linhasVisuais
        .map((l) => unirItensTextoPdf(l.items))
        .filter(Boolean)
        .join('\n');
      paginasTexto.push(textoPagina);
    }

    const textoCompleto = paginasTexto.join('\n');
    const alunos = extrairAlunosDeTextoBolsa(textoCompleto);
    return { alunos, base64, textoExtraido: textoCompleto };
  } catch {
    // Se o worker do pdf.js falhar offline, o backend ainda extrai pelo base64 via Drive OCR/Docs
    return { alunos: [], base64, textoExtraido: '' };
  }
}

export function extrairIdPastaDrive(valor: string): string {
  const texto = String(valor || '').trim();
  const mFolder = texto.match(/\/folders\/([a-zA-Z0-9_-]+)/);
  if (mFolder) return mFolder[1];
  const mId = texto.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (mId) return mId[1];
  return texto;
}
