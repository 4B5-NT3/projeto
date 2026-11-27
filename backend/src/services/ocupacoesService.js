import fs from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const DEFAULT_OCUPACOES_PATH = fileURLToPath(
  new URL('../../data/ocupacoes-mei.json', import.meta.url)
);

function normalizeText(text) {
  return String(text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

export function createOcupacoesService({ filePath = DEFAULT_OCUPACOES_PATH } = {}) {
  let cache = null;

  async function loadAll() {
    if (!cache) {
      const raw = await fs.readFile(filePath, 'utf8');
      cache = JSON.parse(raw);
    }
    return cache;
  }

  async function listarOcupacoes(query = '') {
    const all = await loadAll();
    const term = normalizeText(query).trim();
    if (!term) return all;
    return all.filter((item) => normalizeText(item.label).includes(term));
  }

  return { listarOcupacoes };
}
