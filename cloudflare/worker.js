/**
 * Peiperviu — ponte de vídeo (Cloudflare Worker).
 *
 * O player do site pede o vídeo aqui (GET /v/ID_DO_ARQUIVO?t=TOKEN_DO_SITE) e a ponte busca o arquivo no
 * Drive como o DONO, em pedaços (Range). Assim o limite de download de quem não tem conta Google não vale.
 *
 * Quem pode usar: só quem está logado no site (o Apps Script confere o token) e só arquivos que estão
 * dentro da pasta do acervo.
 *
 * A credencial do dono vem do Apps Script (fn=ponte) e fica só aqui; nunca vai pro navegador.
 * Pra entregar, o Apps Script liga de volta em /prova e confere que o pedido saiu mesmo desta ponte
 * (o número de prova é assinado com PONTE_KEY, um segredo que só a ponte tem).
 *
 * A Cloudflare espalha os pedidos por várias instâncias, e cada uma tem a sua memória. Pra não perguntar
 * tudo de novo a cada pedaço do vídeo, o que foi conferido fica também no cache da Cloudflare, que as
 * instâncias dividem. A credencial do dono entra lá cifrada com PONTE_KEY.
 */

const DRIVE = 'https://www.googleapis.com/drive/v3/files/';
const MIN = 60_000;
const ACESSO_VALE = 25 * MIN; // a credencial do Google dura ~1h: renova bem antes
const NICK_VALE = 6 * 60 * MIN; // login do site conferido
const RECUSA_VALE = MIN; // login recusado: não pergunta de novo por 1 min
const ARQUIVO_VALE = 6 * 60 * MIN;
const PROVA_VALE = 2 * MIN;
const SUBIDA_MAX = 12; // quantas pastas sobe até achar a do acervo
const MIDIA = /\.(mkv|mp4|m4v|avi|mov|wmv|webm|ts|m2ts|mpg|mpeg|flv|3gp|ogv|srt|ass|ssa|vtt|sub|idx)$/i;

// memória desta instância
let acesso = null; // { token, raiz, ate }
const logins = new Map(); // token do site -> { ok, ate }
const arquivos = new Map(); // id -> { ok, size, type, ate }
const pastas = new Map(); // id da pasta -> está dentro do acervo?
const pedindo = new Map(); // pedidos ao Apps Script em andamento (um por token do site)

const enc = new TextEncoder();
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');

async function assinar(env, texto) {
  const key = await crypto.subtle.importKey('raw', enc.encode(env.PONTE_KEY), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', key, enc.encode(texto)));
}
function igual(a, b) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
async function novaProva(env) {
  const ts = Date.now().toString(36);
  return ts + '.' + (await assinar(env, 'ponte|' + ts));
}
async function provaVale(env, n) {
  const i = n.indexOf('.');
  if (i < 1) return false;
  const quando = parseInt(n.slice(0, i), 36);
  if (!(Math.abs(Date.now() - quando) < PROVA_VALE)) return false;
  return igual(n.slice(i + 1), await assinar(env, 'ponte|' + n.slice(0, i)));
}

/* ---- cache dividido entre as instâncias (tudo que entra aqui vai cifrado) ---- */

async function chaveCifra(env) {
  const bruto = await crypto.subtle.digest('SHA-256', enc.encode(env.PONTE_KEY + '|cache'));
  return crypto.subtle.importKey('raw', bruto, 'AES-GCM', false, ['encrypt', 'decrypt']);
}
const lugar = (nome) => new Request('https://ponte.peiperviu/' + nome);

async function guardar(env, ctx, nome, valor, ms) {
  const tarefa = (async () => {
    try {
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const cifrado = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await chaveCifra(env), enc.encode(JSON.stringify(valor)));
      const corpo = new Uint8Array(12 + cifrado.byteLength);
      corpo.set(iv);
      corpo.set(new Uint8Array(cifrado), 12);
      await caches.default.put(lugar(nome), new Response(corpo, { headers: { 'Cache-Control': 'max-age=' + Math.max(1, Math.floor(ms / 1000)) } }));
    } catch (e) {
      console.log('cache: não guardou', nome, String(e.message || e));
    }
  })();
  if (ctx && ctx.waitUntil) ctx.waitUntil(tarefa);
  else await tarefa;
}
async function ler(env, nome) {
  try {
    const r = await caches.default.match(lugar(nome));
    if (!r) return null;
    const corpo = new Uint8Array(await r.arrayBuffer());
    const claro = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: corpo.slice(0, 12) }, await chaveCifra(env), corpo.slice(12));
    return JSON.parse(new TextDecoder().decode(claro));
  } catch (e) {
    return null;
  }
}
async function nomeLogin(t) {
  return 'login/' + hex(await crypto.subtle.digest('SHA-256', enc.encode(t)));
}

function limpar(mapa, max) {
  if (mapa.size > max) mapa.clear();
}

/** Pergunta ao Apps Script: devolve a credencial do dono e diz se o token do site vale. */
function perguntar(env, ctx, t) {
  const ja = pedindo.get(t);
  if (ja) return ja;
  const p = (async () => {
    const url = env.APPS_SCRIPT + '?fn=ponte&n=' + encodeURIComponent(await novaProva(env)) + '&t=' + encodeURIComponent(t);
    const r = await fetch(url, { headers: { Accept: 'application/json' } });
    if (!r.ok) throw new Error('Apps Script respondeu ' + r.status);
    const j = await r.json();
    if (!j || j.error || !j.acesso) throw new Error((j && j.error) || 'Apps Script não entregou o acesso');
    acesso = { token: j.acesso, raiz: j.raiz, ate: Date.now() + ACESSO_VALE };
    const login = { ok: !!j.nick, ate: Date.now() + (j.nick ? NICK_VALE : RECUSA_VALE) };
    limpar(logins, 5000);
    logins.set(t, login);
    await guardar(env, ctx, 'acesso', acesso, ACESSO_VALE);
    await guardar(env, ctx, await nomeLogin(t), login, login.ate - Date.now());
  })().finally(() => pedindo.delete(t));
  pedindo.set(t, p);
  return p;
}

/** Garante login conferido e credencial do dono em dia. Devolve false se o login do site não vale. */
async function liberar(env, ctx, t, renovar) {
  const agora = Date.now();
  let login = logins.get(t);
  if (!login || login.ate < agora) {
    login = await ler(env, await nomeLogin(t));
    if (login && login.ate > agora) logins.set(t, login);
    else login = null;
  }
  if (login && !login.ok) return false;

  const velha = acesso && acesso.token;
  if (renovar || !acesso || acesso.ate < agora) {
    // outra instância pode já ter pego uma credencial nova
    const doCache = await ler(env, 'acesso');
    acesso = doCache && doCache.ate > agora && !(renovar && doCache.token === velha) ? doCache : null;
  }
  if (!login || !acesso) await perguntar(env, ctx, t);
  return logins.get(t).ok;
}

async function drive(caminho, range) {
  const headers = { Authorization: 'Bearer ' + acesso.token };
  if (range) headers.Range = range;
  return fetch(DRIVE + caminho, { headers });
}

/** A pasta está dentro do acervo? Sobe pelos "pais" até achar a pasta principal. */
async function dentroDoAcervo(pasta, nivel) {
  if (pasta === acesso.raiz) return true;
  if (pastas.has(pasta)) return pastas.get(pasta);
  if (nivel > SUBIDA_MAX) return false;
  const r = await drive(pasta + '?fields=parents&supportsAllDrives=true');
  if (r.status === 401) throw new Error('401');
  let ok = false;
  if (r.ok) {
    const pais = (await r.json()).parents || [];
    for (const p of pais) if (await dentroDoAcervo(p, nivel + 1)) ok = true;
  }
  limpar(pastas, 5000);
  pastas.set(pasta, ok);
  return ok;
}

/** Dados do arquivo e se ele pode sair por aqui (vídeo ou legenda, dentro do acervo, fora da lixeira). */
async function conferir(env, ctx, id) {
  const agora = Date.now();
  let info = arquivos.get(id);
  if (info && info.ate > agora) return info;
  info = await ler(env, 'arquivo/' + id);
  if (!info || info.ate < agora) {
    const r = await drive(id + '?fields=name,mimeType,size,parents,trashed&supportsAllDrives=true');
    if (r.status === 401) throw new Error('401');
    info = { ok: false };
    if (r.ok) {
      const f = await r.json();
      const midia = String(f.mimeType || '').startsWith('video/') || MIDIA.test(f.name || '');
      let dentro = false;
      if (midia && !f.trashed) for (const p of f.parents || []) if (await dentroDoAcervo(p, 0)) dentro = true;
      const mkv = /\.mkv$/i.test(f.name || '');
      info = { ok: dentro, size: f.size, type: mkv ? 'video/x-matroska' : f.mimeType || 'application/octet-stream' };
    }
    // o que foi recusado é conferido de novo logo (a pessoa pode ter acabado de mover o arquivo pro acervo)
    info.ate = agora + (info.ok ? ARQUIVO_VALE : MIN);
    await guardar(env, ctx, 'arquivo/' + id, info, info.ate - agora);
  }
  limpar(arquivos, 5000);
  arquivos.set(id, info);
  return info;
}

function cors(req, env) {
  const origem = req.headers.get('Origin') || '';
  const sites = String(env.SITES || '').split(',').map((s) => s.trim());
  const local = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origem);
  const h = { Vary: 'Origin' };
  if (sites.includes(origem) || local) {
    h['Access-Control-Allow-Origin'] = origem;
    h['Access-Control-Expose-Headers'] = 'Content-Range, Content-Length, Accept-Ranges, Server-Timing';
  }
  return h;
}
function recado(status, erro, h) {
  return new Response(JSON.stringify({ erro }), { status, headers: { ...h, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
}

async function video(req, env, ctx, id, t, h) {
  for (let tentativa = 0; tentativa < 2; tentativa++) {
    try {
      const t0 = Date.now();
      if (!(await liberar(env, ctx, t, tentativa > 0))) return recado(401, 'login', h);
      const t1 = Date.now();
      const f = await conferir(env, ctx, id);
      if (!f.ok) return recado(404, 'arquivo', h);
      const t2 = Date.now();

      const base = { ...h, 'Content-Type': f.type, 'Accept-Ranges': 'bytes', 'Cache-Control': 'private, max-age=3600' };
      if (req.method === 'HEAD') return new Response(null, { status: 200, headers: { ...base, 'Content-Length': String(f.size || 0) } });

      const r = await drive(id + '?alt=media&supportsAllDrives=true', req.headers.get('Range'));
      if (r.status === 401) throw new Error('401');
      if (r.status >= 400 && r.status !== 416) {
        const corpo = await r.text();
        const cota = /quota|rateLimit/i.test(corpo);
        console.log('drive', r.status, corpo.slice(0, 300));
        return recado(cota ? 429 : 502, cota ? 'cota' : 'drive', h);
      }
      for (const nome of ['Content-Length', 'Content-Range']) if (r.headers.get(nome)) base[nome] = r.headers.get(nome);
      // quanto tempo cada etapa levou (aparece na aba Rede do navegador)
      base['Server-Timing'] = 'login;dur=' + (t1 - t0) + ', arquivo;dur=' + (t2 - t1) + ', drive;dur=' + (Date.now() - t2);
      return new Response(r.body, { status: r.status, headers: base });
    } catch (e) {
      // credencial do dono venceu no meio do caminho: pega outra e tenta mais uma vez
      if (String(e.message) === '401' && tentativa === 0) continue;
      console.log('erro', String(e.message || e));
      return recado(502, 'ponte', h);
    }
  }
  return recado(502, 'ponte', h);
}

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);

    // o Apps Script confere aqui que o pedido de credencial saiu desta ponte
    if (url.pathname === '/prova') {
      const vale = env.PONTE_KEY && (await provaVale(env, url.searchParams.get('n') || ''));
      return new Response(vale ? 'ok' : 'nao', { status: vale ? 200 : 403, headers: { 'Cache-Control': 'no-store' } });
    }

    const h = cors(req, env);
    if (req.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: { ...h, 'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS', 'Access-Control-Allow-Headers': 'Range', 'Access-Control-Max-Age': '86400' } });
    }

    const m = url.pathname.match(/^\/v\/([\w-]{10,100})$/);
    if (!m || (req.method !== 'GET' && req.method !== 'HEAD')) return new Response('Peiperviu: ponte de vídeo', { status: m ? 405 : 200, headers: h });
    if (!env.PONTE_KEY || !env.APPS_SCRIPT) return recado(503, 'configurar', h);

    const t = url.searchParams.get('t') || '';
    if (!t || t.length > 200) return recado(401, 'login', h);
    return video(req, env, ctx, m[1], t, h);
  },
};
