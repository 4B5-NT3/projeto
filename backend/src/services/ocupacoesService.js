import fs from 'node:fs/promises';
import { env } from '../config/env.js';

function normalizeText(text) {
  return String(text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

export function createOcupacoesService({ filePath = env.storage.ocupacoesPath } = {}) {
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
