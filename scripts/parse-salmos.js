const fs = require('fs');
const path = require('path');

const INPUT_PATH = path.join(__dirname, '..', 'in', 'salmos.txt');
const OUTPUT_JSON = path.join(__dirname, '..', 'data', 'salmos.json');
const OUTPUT_REPORT = path.join(__dirname, '..', 'data', 'salmos-revisao.md');

const SALMO_HEADER = /^Salmo\s+(\d+)(?:\s+Vulgata\s*(\d+))?\s*$/i;
const VERSE_START = /^\s*(\d+|l)\s+(.*)$/;
const NOISE_LINE = /^\s*(Início|Índice)\s*$/i;
const AUTOR_PATTERNS = [
  /^(.+?\.)\s*De David[\s,.]/i,
  /^(.+?\.)\s*De David\s*$/i,
  /^De David[\s,.]/i,
  /^Lamentação de David[^.]*\./i,
  /^Súplica\.\s*De David\.?/i,
  /^Miktäm\.\s*De David\.?/i,
];

const report = {
  corrections: [],
  suspicious: [],
  ambiguous: []
};

function applyOCR(text, context) {
  let out = text;
  const before = out;

  if (/\b0 (Senhor|homem|saltério|nome|teu zelo)\b/.test(out)) {
    out = out.replace(/\b0 (Senhor|homem|saltério|nome|teu zelo)\b/g, 'O $1');
    if (out !== before) report.corrections.push({ type: '0→O', context, before: before.slice(0, 60), after: out.slice(0, 60) });
  }
  if (out.includes('Louvai 0 nome')) {
    out = out.replace(/Louvai 0 nome/g, 'Louvai o nome');
    report.corrections.push({ type: '0→o (Louvai o nome)', context });
  }
  if (out.includes('justlça')) {
    out = out.replace(/justlça/g, 'justiça');
    report.corrections.push({ type: 'justlça→justiça', context });
  }
  if (out.includes('ealúnias')) {
    out = out.replace(/ealúnias/g, 'calúnias');
    report.corrections.push({ type: 'ealúnias→calúnias', context });
  }
  if (/\bdc\s+/.test(out)) {
    out = out.replace(/\bdc\s+/g, 'de ');
    report.corrections.push({ type: 'dc→de', context });
  }
  if (out.includes('temerariamenle')) {
    out = out.replace(/temerariamenle/g, 'temerariamente');
    report.corrections.push({ type: 'temerariamenle→temerariamente', context });
  }
  if (out.includes('dintéís')) {
    out = out.replace(/dintéís/g, 'dintéis');
    report.corrections.push({ type: 'dintéís→dintéis', context });
  }

  return out;
}

function normalizeSpaces(s) {
  return s.replace(/\s+/g, ' ').trim();
}

function extractAutor(firstVerseLine) {
  const t = firstVerseLine.trim();
  for (const re of AUTOR_PATTERNS) {
    const m = t.match(re);
    if (m) {
      if (m[0].match(/De David/i)) return m[0].trim().replace(/\s*\.\s*$/, '');
      return m[1] ? m[1].trim() : m[0].trim();
    }
  }
  if (/^[l1]\s+De David\.?\s*$/i.test(t) || /^[l1]\s+Salmo\.\s*De David\.?\s*$/i.test(t)) return 'De David';
  if (/^[l1]\s+/.test(t)) {
    const rest = t.replace(/^[l1]\s+/, '');
    const idx = rest.search(/\s+\d|\.\s+[A-ZÀÁÂÃÄÅÈÉÊËÌÍÎÏÒÓÔÕÖÙÚÛÜ]/);
    if (idx > 0) {
      const autorPart = rest.slice(0, idx).trim();
      if (autorPart.includes('De David') || autorPart.includes('Ao mestre')) return autorPart;
    }
  }
  return '';
}

function parseSalmos(content) {
  const raw = content.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const lines = raw.split('\n');

  const blocks = [];
  let i = 0;

  while (i < lines.length) {
    const headerMatch = lines[i].match(SALMO_HEADER);
    if (!headerMatch) {
      i++;
      continue;
    }

    const salmoNum = parseInt(headerMatch[1], 10);
    const vulgataNum = headerMatch[2] ? parseInt(headerMatch[2], 10) : null;
    i++;

    let titulo = '';
    while (i < lines.length) {
      const trimmed = lines[i].trim();
      if (trimmed === '') {
        i++;
        continue;
      }
      if (NOISE_LINE.test(lines[i])) {
        i++;
        continue;
      }
      if (/^Salmo\s+\d+/i.test(trimmed)) break;
      if (!/^\d+\s+/.test(trimmed) && !/^\s*l\s+/.test(lines[i])) {
        titulo = trimmed;
        i++;
        break;
      }
      break;
    }

    while (i < lines.length && lines[i].trim() === '') i++;

    let autor = '';
    const versiculos = [];
    let currentNum = null;
    let currentParts = [];

    function stripAutorFromFirstLine(firstLine) {
      const t = firstLine.trim().replace(/^[l1]\s+/, '');
      for (const re of AUTOR_PATTERNS) {
        const m = t.match(re);
        if (m) return { autor: m[0].trim().replace(/\s*[.,]\s*$/, ''), rest: t.slice(m[0].length).replace(/^[\s.,;:]+/, '').trim() };
      }
      if (/^De David\.?\s*$/i.test(t)) return { autor: 'De David', rest: '' };
      if (/^Salmo\.\s*De David\.?\s*$/i.test(t)) return { autor: 'Salmo. De David', rest: '' };
      return { autor: '', rest: t };
    }

    function flushVerse() {
      if (currentNum === null) return;
      let full = currentParts.join(' ');
      let text = applyOCR(normalizeSpaces(full), `Salmo ${salmoNum} v.${currentNum}`);
      if (currentNum === 1 && !autor && currentParts.length > 0) {
        const { autor: a, rest } = stripAutorFromFirstLine(currentParts[0] || '');
        if (a) {
          autor = a;
          const restParts = rest ? [rest, ...currentParts.slice(1)] : currentParts.slice(1);
          text = normalizeSpaces(applyOCR(restParts.join(' '), `Salmo ${salmoNum} v.1`));
        }
      }
      versiculos.push({ numero: currentNum, texto: text });
    }

    while (i < lines.length) {
      const line = lines[i];
      const trimmed = line.trim();
      if (trimmed === '') {
        i++;
        continue;
      }
      if (NOISE_LINE.test(line)) {
        i++;
        continue;
      }
      if (line.match(SALMO_HEADER)) break;
      if (/^Versão\s+\d+\.\w+\.\d+/.test(trimmed) || trimmed === 'ÍNDICE') {
        i++;
        continue;
      }

      const verseMatch = line.match(VERSE_START);
      if (verseMatch) {
        let num = verseMatch[1];
        if (num === '0') {
          if (currentNum !== null) currentParts.push(trimmed);
          i++;
          continue;
        }
        if (num === 'l') {
          num = 1;
          report.corrections.push({ type: 'l→1 (versículo)', context: `Salmo ${salmoNum}` });
        } else {
          num = parseInt(num, 10);
        }
        if (num < 1 || num > 200) {
          if (currentNum !== null) currentParts.push(trimmed);
          i++;
          continue;
        }
        const rest = verseMatch[2].trim();

        if (currentNum !== null) flushVerse();
        currentNum = num;
        currentParts = [rest];
        i++;
        continue;
      }

      if (currentNum !== null) {
        currentParts.push(trimmed);
      }
      i++;
    }

    if (currentNum !== null) flushVerse();

    const entry = { salmo: salmoNum, titulo, autor, versiculos };
    if (vulgataNum !== null) entry.vulgata = vulgataNum;
    blocks.push(entry);
  }

  return blocks;
}

function writeReport() {
  let md = '# Relatório de processamento — salmos\n\n';
  md += '## Correções aplicadas\n\n';
  if (report.corrections.length === 0) {
    md += 'Nenhuma correção OCR aplicada.\n\n';
  } else {
    report.corrections.forEach(c => {
      md += `- **${c.type}**${c.context ? ` (${c.context})` : ''}`;
      if (c.before) md += `: \`${c.before}\` → \`${c.after || c.before}\``;
      md += '\n';
    });
    md += '\n';
  }
  md += '## Linhas/trechos suspeitos\n\n';
  if (report.suspicious.length === 0) {
    md += 'Nenhum trecho suspeito registado.\n\n';
  } else {
    report.suspicious.forEach(s => { md += `- ${s}\n`; });
    md += '\n';
  }
  md += '## Casos ambíguos (revisão humana)\n\n';
  if (report.ambiguous.length === 0) {
    md += 'Nenhum caso ambíguo registado.\n\n';
  } else {
    report.ambiguous.forEach(a => { md += `- ${a}\n`; });
  }
  return md;
}

function main() {
  const content = fs.readFileSync(INPUT_PATH, 'utf8');
  const salmos = parseSalmos(content);

  const outDir = path.dirname(OUTPUT_JSON);
  if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });

  fs.writeFileSync(OUTPUT_JSON, JSON.stringify(salmos, null, 2), 'utf8');
  fs.writeFileSync(OUTPUT_REPORT, writeReport(), 'utf8');

  console.log('Salmo(s) extraídos:', salmos.length);
  console.log('JSON:', OUTPUT_JSON);
  console.log('Relatório:', OUTPUT_REPORT);
}

main();
