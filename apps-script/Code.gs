/**
 * Peiperviu — seus filmes e séries no Google Drive.
 *
 * CONFIGURAÇÃO: cole aqui o ID da pasta principal (a que contém as pastas de categoria:
 * Filmes, Séries, Animes...). O ID é a parte final do link da pasta:
 *   https://drive.google.com/drive/folders/ESTE_PEDAÇO_AQUI
 *
 * Como organizar o Drive:
 *   Peiperviu/                       <- ROOT_FOLDER_ID
 *     Filmes/
 *       Matrix (1999).mkv             <- filme num arquivo solto
 *       Interestelar (2014)/          <- ou numa pasta, com legendas junto
 *         Interestelar.2014.1080p.mkv
 *         Interestelar.2014.srt
 *     Séries/
 *       Breaking Bad/                 <- uma pasta por série
 *         Temporada 1/
 *           Breaking.Bad.S01E01.mkv
 *           ...
 */
const ROOT_FOLDER_ID = '1Nfxg5uJaDsCoGkfS_cvCEnNln0_za3di';

const CACHE_SECONDS = 6 * 60 * 60; // 6 horas (máximo do CacheService)
const CHUNK = 90 * 1024;           // CacheService aceita até 100KB por chave

function doGet(e) {
  const p = (e && e.parameter) || {};
  if (!p.fn) return ContentService.createTextOutput('Peiperviu API ok');
  let result;
  try {
    if (p.fn === 'ponte') return json_(ponte_(p)); // a ponte de vídeo prova quem é de outro jeito (ver ponte_)
    quemE_(p.t); // sem login, nada sai daqui
    if (p.fn === 'getConsoles') result = getConsoles(p.a === 'true');
    else if (p.fn === 'getGames') result = getGames(p.a, p.b === 'true');
    else if (p.fn === 'clearCache') result = clearCache();
    else if (p.fn === 'getFeed') result = getFeed();
    else if (p.fn === 'getMeus') result = getMeus(p.t);
    else if (p.fn === 'getVideo') result = getVideo(p.a);
    else throw new Error('função inválida');
  } catch (err) {
    result = { error: String(err.message || err) };
  }
  return json_(result);
}

/** Login e gravações da comunidade. Chegam por POST pra senha não ficar no endereço. */
function doPost(e) {
  let result;
  try {
    const b = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (b.fn === 'entrar') result = entrar_(b.nick, b.pin);
    else if (b.fn === 'avaliar') result = avaliar_(b);
    else if (b.fn === 'apagarAvaliacao') result = apagarAvaliacao_(b.token, b.jogo);
    else if (b.fn === 'curtir') result = curtir_(b.token, b.post);
    else if (b.fn === 'comentar') result = comentar_(b.token, b.post, b.texto);
    else if (b.fn === 'apagarComentario') result = apagarComentario_(b.token, b.id);
    else if (b.fn === 'salvar') result = salvar_(b.token, b.ops);
    else throw new Error('função inválida');
  } catch (err) {
    result = { error: String(err.message || err) };
  }
  return json_(result);
}

function json_(result) {
  return ContentService.createTextOutput(JSON.stringify(result))
    .setMimeType(ContentService.MimeType.JSON);
}

/** Lista as pastas de categoria (Filmes, Séries...): só nome e id, rápido. */
function getConsoles(forceRefresh) {
  const key = 'categorias:' + ROOT_FOLDER_ID;
  if (!forceRefresh) {
    const hit = getChunked_(key);
    if (hit) return hit;
  }
  const root = DriveApp.getFolderById(ROOT_FOLDER_ID);
  const out = [];
  const it = root.getFolders();
  while (it.hasNext()) {
    const f = it.next();
    if (f.getName().indexOf(ANTIGA_PREFIX) === 0) continue; // pasta antiga de outra conta, já esvaziada
    out.push({ id: f.getId(), name: f.getName() });
  }
  out.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  putChunked_(key, out);
  return out;
}

const MAX_DEPTH = 4;       // níveis de subpasta lidos dentro de cada título (série/temporada/extras)
const MAX_TITLES = 5000;   // limite de segurança por categoria
const MAX_EPS = 2000;      // limite de arquivos por título
const VIDEO = /\.(mkv|mp4|m4v|avi|mov|wmv|webm|ts|m2ts|mpg|mpeg|flv|3gp|ogv)$/i;
const LEGENDA = /\.(srt|ass|ssa|vtt|sub|idx)$/i;

/**
 * Lista os títulos de uma categoria. Cada título é:
 *  - um vídeo solto na pasta da categoria (um filme), ou
 *  - uma subpasta (um filme com legendas ou uma série com temporadas).
 * Pasta vem com folder: true e "eps": os vídeos e legendas de dentro, cada um com
 * "path" = subpastas dentro do título (ex.: ["Temporada 1"]).
 */
function getGames(folderId, forceRefresh) {
  const key = 'titulos1:' + folderId;
  if (!forceRefresh) {
    const hit = getChunked_(key);
    if (hit) return hit;
  }
  const out = [];
  const pasta = DriveApp.getFolderById(folderId);

  const files = pasta.getFiles();
  while (files.hasNext() && out.length < MAX_TITLES) {
    const f = files.next();
    const name = f.getName();
    if (name.indexOf(COPIADO_PREFIX) === 0 || !VIDEO.test(name)) continue;
    out.push({ id: f.getId(), file: name, size: f.getSize(), updated: f.getLastUpdated().getTime(), path: [] });
  }

  const subs = pasta.getFolders();
  while (subs.hasNext() && out.length < MAX_TITLES) {
    const s = subs.next();
    const nome = s.getName().trim();
    if (nome.indexOf(ANTIGA_PREFIX) === 0) continue;
    const eps = [];
    lerTitulo_(s, [], eps, 0);
    if (!eps.some(x => VIDEO.test(x.file))) continue; // pasta sem nenhum vídeo
    let size = 0, updated = 0;
    eps.forEach(x => { size += x.size; updated = Math.max(updated, x.updated); });
    eps.sort((a, b) => (a.path.join('/') + '/' + a.file).localeCompare(b.path.join('/') + '/' + b.file, 'pt-BR', { numeric: true }));
    out.push({ id: s.getId(), file: nome, size: size, updated: updated, folder: true, path: [], eps: eps });
  }

  out.sort((a, b) => a.file.localeCompare(b.file, 'pt-BR'));
  putChunked_(key, out);
  return out;
}

function lerTitulo_(folder, path, out, depth) {
  const files = folder.getFiles();
  while (files.hasNext() && out.length < MAX_EPS) {
    const f = files.next();
    const name = f.getName();
    if (name.indexOf(COPIADO_PREFIX) === 0 || !(VIDEO.test(name) || LEGENDA.test(name))) continue;
    out.push({ id: f.getId(), file: name, size: f.getSize(), updated: f.getLastUpdated().getTime(), path: path });
  }
  if (depth >= MAX_DEPTH) return;
  const subs = folder.getFolders();
  while (subs.hasNext() && out.length < MAX_EPS) {
    const s = subs.next();
    if (s.getName().indexOf(ANTIGA_PREFIX) === 0) continue;
    lerTitulo_(s, path.concat([s.getName().trim()]), out, depth + 1);
  }
}

/**
 * O Drive já terminou de converter estes vídeos pro player? Recebe ids separados por vírgula e
 * devolve { id: true | false | null }: true = pronto, false = ainda convertendo, null = não deu pra saber.
 * O sinal é a duração do vídeo, que o Drive só preenche depois de processar o arquivo.
 * (Precisa do serviço avançado "Drive" ligado: ele já vem no appsscript.json.)
 */
function getVideo(ids) {
  const list = String(ids || '').split(',').filter(id => /^[\w-]{10,100}$/.test(id)).slice(0, 12);
  const out = {};
  if (!list.length) return out;
  const token = ScriptApp.getOAuthToken();
  const reqs = list.map(id => ({
    url: 'https://www.googleapis.com/drive/v3/files/' + id + '?supportsAllDrives=true&fields=' + encodeURIComponent('id,mimeType,videoMediaMetadata(durationMillis)'),
    headers: { Authorization: 'Bearer ' + token },
    muteHttpExceptions: true
  }));
  let resps;
  try { resps = UrlFetchApp.fetchAll(reqs); } catch (e) { list.forEach(id => { out[id] = null; }); return out; }
  resps.forEach((r, i) => {
    let v = null;
    if (r.getResponseCode() === 200) {
      try {
        const f = JSON.parse(r.getContentText());
        v = !!(f.videoMediaMetadata && Number(f.videoMediaMetadata.durationMillis) > 0);
      } catch (e) { v = null; }
    }
    out[list[i]] = v;
  });
  return out;
}

/**
 * PONTE DE VÍDEO (cloudflare/worker.js): é ela que busca o vídeo no Drive pro player do site, como dono
 * dos arquivos. Pra isso ela pede aqui uma credencial de acesso ao Drive, que dura cerca de 1 hora.
 *
 * Essa credencial abre o Drive inteiro, então só sai daqui pra ponte: antes de entregar, o script liga
 * de volta no endereço abaixo e confere que o pedido (o número "n") saiu mesmo de lá. Qualquer outro
 * que chame fn=ponte recebe erro. De quebra, responde se o login do site (t) vale.
 */
const PONTE_URL = 'https://peiperviu-video.vinisilvabariane10.workers.dev'; // endereço da ponte na Cloudflare (termina em .workers.dev); vazio = ponte desligada

function ponte_(p) {
  const n = String(p.n || '');
  if (!PONTE_URL || !/^[a-z0-9]{6,12}\.[0-9a-f]{64}$/.test(n)) throw new Error('pedido inválido');
  const r = UrlFetchApp.fetch(PONTE_URL + '/prova?n=' + n, { muteHttpExceptions: true, followRedirects: false });
  if (r.getResponseCode() !== 200 || r.getContentText() !== 'ok') throw new Error('pedido inválido');
  let nick = null;
  try { nick = quemE_(p.t); } catch (e) { nick = null; }
  return { acesso: ScriptApp.getOAuthToken(), raiz: ROOT_FOLDER_ID, nick: nick };
}

/** Limpa o cache inteiro (botão "Recarregar" no app). */
function clearCache() {
  const cats = getConsoles(true);
  const cache = CacheService.getUserCache();
  cats.forEach(c => removeChunked_(cache, 'titulos1:' + c.id));
  return cats;
}

// ---------- cache em pedaços ----------

function putChunked_(key, value) {
  const cache = CacheService.getUserCache();
  const json = JSON.stringify(value);
  const parts = Math.ceil(json.length / CHUNK) || 1;
  const map = {};
  for (let i = 0; i < parts; i++) map[key + ':' + i] = json.substr(i * CHUNK, CHUNK);
  map[key + ':n'] = String(parts);
  try { cache.putAll(map, CACHE_SECONDS); } catch (e) { /* cache cheio: segue sem cache */ }
}

function getChunked_(key) {
  const cache = CacheService.getUserCache();
  const n = Number(cache.get(key + ':n'));
  if (!n) return null;
  const keys = [];
  for (let i = 0; i < n; i++) keys.push(key + ':' + i);
  const got = cache.getAll(keys);
  let json = '';
  for (const k of keys) {
    if (got[k] == null) return null;
    json += got[k];
  }
  return JSON.parse(json);
}

function removeChunked_(cache, key) {
  const n = Number(cache.get(key + ':n')) || 0;
  const keys = [key + ':n'];
  for (let i = 0; i < n; i++) keys.push(key + ':' + i);
  cache.removeAll(keys);
}


// ======================= TRAZER ARQUIVOS DE OUTRAS CONTAS =======================
// Quando um amigo sobe filmes na sua pasta, o arquivo continua sendo DELE (ocupa o espaço dele
// e some se ele apagar). Isto faz uma cópia sua de cada arquivo que não é seu, no mesmo lugar,
// e tira o original da sua pasta. A cópia acontece dentro do Google: nada é baixado.
//
// Também dá pra puxar de uma pasta que fica no Drive do amigo e foi compartilhada com você:
// coloque o ID dela abaixo. Ela deve ter subpastas com os mesmos nomes das suas categorias
// (ex.: Filmes, Séries...). Pasta de categoria que não existir do seu lado é criada.
const PASTAS_DO_AMIGO = [
  // 'ID_DA_PASTA_DO_AMIGO',
];
// Nome que o original ganha quando não dá pra tirá-lo da sua pasta. O site ignora esses arquivos.
const COPIADO_PREFIX = '[COPIADO] ';
const COPIA_MAX_MS = 5 * 60 * 1000;   // o Apps Script corta em 6 min: para antes e continua na próxima
const COPIA_PROFUNDIDADE = 6;

/**
 * Rode esta função (ou ligue a automática abaixo). Pode rodar quantas vezes quiser:
 * o que já foi copiado é pulado.
 */
function trazerArquivosDeOutros() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) { Logger.log('Já tem uma cópia rodando. Tente de novo daqui a pouco.'); return; }
  const st = { t0: Date.now(), copiados: 0, jaTinha: 0, semEspaco: 0, erros: 0, bytes: 0, parou: false,
    livre: espacoLivre_(), log: [], meus: {} };
  try {
    const raiz = DriveApp.getFolderById(ROOT_FOLDER_ID);
    // 1) arquivos de outras contas que estão dentro das suas pastas
    copiarPasta_(raiz, raiz, true, st, 0);
    // 2) pastas que ficam no Drive do amigo (opcional)
    PASTAS_DO_AMIGO.forEach(id => {
      if (st.parou) return;
      try { copiarPasta_(DriveApp.getFolderById(id), raiz, false, st, 0); }
      catch (e) { st.erros++; st.log.push('Não consegui abrir a pasta ' + id + ': ' + e.message); }
    });
  } finally {
    lock.releaseLock();
  }
  if (st.copiados) clearCache();
  // progresso acumulado entre as rodadas
  const props = PropertiesService.getScriptProperties();
  const total = Number(props.getProperty('COPIA_TOTAL') || 0) + st.copiados;
  props.setProperty('COPIA_TOTAL', String(total));
  // acabou o tempo: agenda a continuação sozinha daqui a 1 minuto, até terminar tudo
  if (st.parou) agendarContinuacao_(); else { cancelarContinuacao_(); props.setProperty('COPIA_TOTAL', '0'); }
  Logger.log(st.log.join('\n'));
  Logger.log('Copiados nesta rodada: ' + st.copiados + ' (' + fmtGB_(st.bytes) + ') · já existiam: ' + st.jaTinha +
    ' · sem espaço: ' + st.semEspaco + ' · erros: ' + st.erros +
    (st.parou ? '\nAinda tem arquivo: continua sozinho em 1 minuto (total até agora: ' + total + ').' : '\nTudo em dia. Total copiado: ' + total + '.'));
}

/** Chamada pelo agendamento automático: continua de onde parou. */
function continuarCopia() {
  cancelarContinuacao_();
  trazerArquivosDeOutros();
}
function agendarContinuacao_() {
  cancelarContinuacao_();
  ScriptApp.newTrigger('continuarCopia').timeBased().after(60 * 1000).create();
}
function cancelarContinuacao_() {
  ScriptApp.getProjectTriggers()
    .filter(t => t.getHandlerFunction() === 'continuarCopia')
    .forEach(t => ScriptApp.deleteTrigger(t));
}
/** Para tudo: a continuação automática e a cópia de hora em hora. */
function pararCopia() {
  desligarCopiaAutomatica();
  Logger.log('Cópia parada. Pra voltar, rode trazerArquivosDeOutros (ou ligarCopiaAutomatica).');
}

/**
 * Percorre "origem" e copia pra "destino" os arquivos que não são seus.
 * mesmaPasta = true: origem e destino são a mesma pasta (arquivos do amigo dentro das suas pastas).
 */
function copiarPasta_(origem, destino, mesmaPasta, st, prof) {
  if (st.parou) return;
  const it = origem.searchFiles("not 'me' in owners and trashed = false");
  while (it.hasNext()) {
    if (Date.now() - st.t0 > COPIA_MAX_MS) { st.parou = true; return; }
    const f = it.next();
    const nome = f.getName();
    if (nome.indexOf(COPIADO_PREFIX) === 0) continue;
    const tam = f.getSize();
    const onde = destino.getName() + '/' + nome;
    try {
      if (temCopiaMinha_(destino, nome, tam, st)) {
        st.jaTinha++;
      } else {
        if (st.livre !== null && tam > st.livre) { st.semEspaco++; st.log.push('Sem espaço no seu Drive: ' + onde + ' (' + fmtGB_(tam) + ')'); continue; }
        f.makeCopy(nome, destino);
        st.meus[destino.getId()][nome + '|' + tam] = 1;
        st.copiados++; st.bytes += tam;
        if (st.livre !== null) st.livre -= tam;
        if (st.log.length < 200) st.log.push('Copiado: ' + onde + ' (' + fmtGB_(tam) + ')');
      }
      if (mesmaPasta) tirarOriginal_(f, origem, st);
    } catch (e) {
      // sem a permissão de escrita no Drive nada vai funcionar: para na hora em vez de errar em tudo
      if (/auth\/drive|permiss/i.test(e.message)) {
        throw new Error('O script não tem permissão para criar arquivos no seu Drive. ' +
          'Abra o appsscript.json, troque "drive.readonly" por "https://www.googleapis.com/auth/drive", salve e rode de novo (vai pedir autorização).');
      }
      st.erros++;
      if (st.log.length < 200) st.log.push('Erro em ' + onde + ': ' + e.message);
    }
  }
  if (prof >= COPIA_PROFUNDIDADE) return;
  const subs = origem.getFolders();
  while (subs.hasNext() && !st.parou) {
    const s = subs.next();
    if (s.getName().indexOf(ANTIGA_PREFIX) === 0) continue; // pasta antiga: quem cuida é trazerPastasDeOutros
    const alvo = mesmaPasta ? s : subpasta_(destino, s.getName());
    copiarPasta_(s, alvo, mesmaPasta, st, prof + 1);
  }
}

/** Já existe na pasta um arquivo SEU com o mesmo nome e tamanho?
    Lê a lista dos seus arquivos de cada pasta uma vez só (bem mais rápido que procurar um por um). */
function temCopiaMinha_(pasta, nome, tam, st) {
  const id = pasta.getId();
  if (!st.meus[id]) {
    const mapa = {};
    const it = pasta.searchFiles("'me' in owners and trashed = false");
    while (it.hasNext()) { const f = it.next(); mapa[f.getName() + '|' + f.getSize()] = 1; }
    st.meus[id] = mapa;
  }
  return !!st.meus[id][nome + '|' + tam];
}

/** Tira o original do amigo da sua pasta. Se o Drive não deixar, renomeia pra o site ignorar. */
function tirarOriginal_(f, pasta, st) {
  try { pasta.removeFile(f); return; } catch (e) { /* tenta o plano B */ }
  try {
    f.setName(COPIADO_PREFIX + f.getName());
    st.log.push('  (não deu pra tirar o original da pasta; ele foi renomeado com ' + COPIADO_PREFIX.trim() + ' e o dono pode apagar)');
  } catch (e) {
    st.log.push('  (não deu pra tirar nem renomear o original: ' + e.message + '. Ele pode aparecer duplicado no site)');
  }
}

/** Acha a subpasta pelo nome (sem diferenciar maiúsculas e espaços nas pontas) ou cria. */
function subpasta_(pai, nome) {
  const alvo = nome.trim().toLowerCase();
  const it = pai.getFolders();
  while (it.hasNext()) {
    const s = it.next();
    if (s.getName().trim().toLowerCase() === alvo) return s;
  }
  return pai.createFolder(nome.trim());
}

function espacoLivre_() {
  const limite = DriveApp.getStorageLimit();
  return limite > 0 ? limite - DriveApp.getStorageUsed() : null; // null = ilimitado
}
function fmtGB_(b) { return (b / 1073741824).toFixed(2).replace('.', ',') + ' GB'; }

/** Liga a cópia automática (a cada hora). */
function ligarCopiaAutomatica() {
  desligarCopiaAutomatica();
  ScriptApp.newTrigger('trazerArquivosDeOutros').timeBased().everyHours(1).create();
  Logger.log('Ligado: cópia a cada hora.');
}
function desligarCopiaAutomatica() {
  ScriptApp.getProjectTriggers()
    .filter(t => /^(trazerArquivosDeOutros|continuarCopia|continuarPastas)$/.test(t.getHandlerFunction()))
    .forEach(t => ScriptApp.deleteTrigger(t));
}

// ======================= TRAZER AS PASTAS DE OUTRAS CONTAS =======================
// Pasta criada por outra pessoa continua sendo dela, mesmo com os arquivos já sendo seus.
// Isto cria uma pasta SUA com o mesmo nome, no mesmo lugar, e passa tudo pra ela:
// arquivos seus são movidos (não copia nada, não gasta espaço) e arquivos dela são copiados.
// A pasta antiga, vazia, sai da sua pasta. Se o Google não deixar (ela é de outra conta),
// fica com o nome "[ANTIGA] ..." e o site ignora; o dono pode apagar quando quiser.
// Os IDs dos arquivos não mudam: favoritos e avaliações continuam valendo.
const ANTIGA_PREFIX = '[ANTIGA] ';

/** Rode esta função. Se não der tempo de terminar, ela continua sozinha a cada minuto. */
function trazerPastasDeOutros() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) { Logger.log('Já tem uma cópia rodando. Tente de novo daqui a pouco.'); return; }
  const st = { t0: Date.now(), pastas: 0, movidos: 0, copiados: 0, erros: 0, parou: false, log: [], meus: {},
    // seu e-mail = dono da raiz do seu Drive (Session.getEffectiveUser pediria mais uma permissão)
    eu: DriveApp.getRootFolder().getOwner().getEmail(), livre: espacoLivre_() };
  try {
    migrarDentro_(DriveApp.getFolderById(ROOT_FOLDER_ID), st, 0);
  } finally {
    lock.releaseLock();
  }
  if (st.pastas || st.movidos || st.copiados) clearCache();
  if (st.parou) {
    cancelarContinuacaoPastas_();
    ScriptApp.newTrigger('continuarPastas').timeBased().after(60 * 1000).create();
  } else cancelarContinuacaoPastas_();
  Logger.log(st.log.slice(0, 200).join('\n'));
  Logger.log('Pastas trocadas: ' + st.pastas + ' · arquivos movidos: ' + st.movidos + ' · copiados: ' + st.copiados + ' · erros: ' + st.erros +
    (st.parou ? '\nAinda tem coisa: continua sozinho em 1 minuto.' : '\nTudo em dia: todas as pastas são suas.'));
}
function continuarPastas() {
  cancelarContinuacaoPastas_();
  trazerPastasDeOutros();
}
function cancelarContinuacaoPastas_() {
  ScriptApp.getProjectTriggers()
    .filter(t => t.getHandlerFunction() === 'continuarPastas')
    .forEach(t => ScriptApp.deleteTrigger(t));
}

function ehMinha_(item, st) {
  try { const dono = item.getOwner(); return !dono || dono.getEmail() === st.eu; } catch (e) { return true; }
}

/** Olha as subpastas de "pai": a de outra conta é trocada por uma sua com o mesmo nome. */
function migrarDentro_(pai, st, prof) {
  if (prof > COPIA_PROFUNDIDADE) return;
  const subs = [];
  const it = pai.getFolders();
  while (it.hasNext()) subs.push(it.next());
  for (const s of subs) {
    if (st.parou || Date.now() - st.t0 > COPIA_MAX_MS) { st.parou = true; return; }
    const nome = s.getName();
    try {
      if (nome.indexOf(ANTIGA_PREFIX) === 0) {
        // sobrou de uma rodada que não terminou: termina de esvaziar
        esvaziar_(s, minhaSubpasta_(pai, nome.slice(ANTIGA_PREFIX.length), st), st, prof);
        if (!st.parou) tirarPastaAntiga_(pai, s, st);
      } else if (ehMinha_(s, st)) {
        migrarDentro_(s, st, prof + 1); // pasta sua: confere as de dentro
      } else {
        st.pastas++;
        st.log.push('Trocando a pasta "' + nome + '"');
        try { s.setName(ANTIGA_PREFIX + nome); } catch (e) { /* sem permissão pra renomear: segue */ }
        esvaziar_(s, minhaSubpasta_(pai, nome, st), st, prof);
        if (!st.parou) tirarPastaAntiga_(pai, s, st);
      }
    } catch (e) {
      if (/auth\/drive|permiss/i.test(e.message)) throw new Error('O script não tem permissão para mexer no seu Drive. Confira o appsscript.json e autorize de novo.');
      st.erros++;
      st.log.push('Erro na pasta "' + nome + '": ' + e.message);
    }
  }
}

/** Sua subpasta com esse nome dentro de "pai" (cria se não existir). */
function minhaSubpasta_(pai, nome, st) {
  const it = pai.getFoldersByName(nome);
  while (it.hasNext()) { const f = it.next(); if (ehMinha_(f, st)) return f; }
  return pai.createFolder(nome);
}

/** Passa tudo de "velha" pra "nova": arquivo seu é movido, arquivo de outra conta é copiado. */
function esvaziar_(velha, nova, st, prof) {
  const files = velha.getFiles();
  while (files.hasNext()) {
    if (Date.now() - st.t0 > COPIA_MAX_MS) { st.parou = true; return; }
    const f = files.next();
    const nome = f.getName();
    if (nome.indexOf(COPIADO_PREFIX) === 0) continue;
    try {
      if (ehMinha_(f, st)) {
        f.moveTo(nova);
        st.movidos++;
      } else {
        const tam = f.getSize();
        if (!temCopiaMinha_(nova, nome, tam, st)) {
          if (st.livre !== null && tam > st.livre) { st.log.push('Sem espaço no seu Drive: ' + nome); continue; }
          f.makeCopy(nome, nova);
          st.meus[nova.getId()][nome + '|' + tam] = 1;
          st.copiados++;
          if (st.livre !== null) st.livre -= tam;
        }
        tirarOriginal_(f, velha, st);
      }
    } catch (e) {
      if (/auth\/drive|permiss/i.test(e.message)) throw new Error('O script não tem permissão para mexer no seu Drive. Confira o appsscript.json e autorize de novo.');
      st.erros++;
      if (st.log.length < 200) st.log.push('Erro em ' + nome + ': ' + e.message);
    }
  }
  const subs = [];
  const it = velha.getFolders();
  while (it.hasNext()) subs.push(it.next());
  for (const s of subs) {
    if (st.parou) return;
    if (ehMinha_(s, st)) {
      // subpasta sua dentro da pasta dele: muda de lugar inteira e confere o que tem dentro
      s.moveTo(nova);
      st.movidos++;
      migrarDentro_(s, st, prof + 2);
      continue;
    }
    const nomeSub = s.getName().replace(ANTIGA_PREFIX, '');
    try { s.setName(ANTIGA_PREFIX + nomeSub); } catch (e) { /* segue */ }
    esvaziar_(s, minhaSubpasta_(nova, nomeSub, st), st, prof + 1);
    if (!st.parou) tirarPastaAntiga_(velha, s, st);
  }
}

/** Tira a pasta antiga (já vazia) de onde ela está. */
function tirarPastaAntiga_(pai, velha, st) {
  if (velha.getFiles().hasNext() || velha.getFolders().hasNext()) {
    st.log.push('  A pasta antiga "' + velha.getName() + '" ainda tem arquivo que não deu pra tirar; o site ignora ela.');
    return;
  }
  try { pai.removeFolder(velha); return; } catch (e) { /* tenta o próximo jeito */ }
  try { velha.setTrashed(true); return; } catch (e) { /* é de outra conta */ }
  st.log.push('  Não deu pra tirar a pasta vazia "' + velha.getName() + '" (é de outra conta). O site ignora; o dono pode apagar.');
}


// ======================= CONTAS E COMUNIDADE =======================
// (os campos "jogo" e "console" das chamadas são o id e a categoria do título:
//  os nomes ficaram iguais aos do Arcádia pra o site falar a mesma língua)
// Login simples, pra amigos: apelido + senha de 4 a 8 números. Não é seguro de verdade
// (a senha é curta), mas sem login o site não lista nada.
// Tudo fica numa planilha criada na primeira vez, na raiz do seu Drive:
//   aba "usuarios": apelido, senha (embaralhada), criado em
//   aba "avaliacoes": uma linha por pessoa e título (avaliar de novo substitui) = os posts
//   aba "curtidas": quem curtiu qual post
//   aba "comentarios": comentários dos posts
//   aba "assistidos": o que cada pessoa marcou como assistido (título inteiro ou episódio)
//   aba "continuar assistindo": onde cada pessoa parou (um título por linha, com o último episódio)
//   aba "minha lista": os títulos que cada pessoa guardou
// Post = avaliação, identificado por "apelido|id do título".
const FEED_NOME = 'Peiperviu - avaliações';
const FEED_MAX = 2000;          // quantas avaliações o site recebe (as mais novas)
const FEED_TEXTO_MAX = 500;     // tamanho máximo do texto da avaliação e do comentário
const LOGIN_TENTATIVAS = 5;     // senhas erradas seguidas antes de travar o apelido por 15 min

const ABAS = {
  usuarios: ['apelido', 'senha (embaralhada)', 'criado em'],
  avaliacoes: ['quando', 'apelido', 'título (id no Drive)', 'nome', 'categoria', 'nota', 'terminou', 'comentário'],
  curtidas: ['quando', 'apelido', 'post (autor|título)'],
  comentarios: ['id', 'quando', 'apelido', 'post (autor|título)', 'texto'],
  'assistidos': ['quando', 'apelido', 'título (id no Drive)', 'nome', 'episódio (id no Drive)', 'episódio'],
  'continuar assistindo': ['quando', 'apelido', 'título (id no Drive)', 'nome', 'episódio (id no Drive)', 'episódio', 'parou em (s)', 'duração (s)'],
  'minha lista': ['quando', 'apelido', 'título (id no Drive)', 'nome']
};

function planilhaFeed_() {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('FEED_SHEET');
  if (id) {
    try { return SpreadsheetApp.openById(id); } catch (e) { /* apagaram: cria outra */ }
  }
  const ss = SpreadsheetApp.create(FEED_NOME);
  ss.getSheets()[0].setName('usuarios');
  props.setProperty('FEED_SHEET', ss.getId());
  return ss;
}

/** Aba da planilha; cria (com o cabeçalho) se ainda não existir. */
function aba_(nome) {
  const ss = planilhaFeed_();
  let sh = ss.getSheetByName(nome);
  if (!sh) sh = ss.insertSheet(nome);
  if (sh.getLastRow() === 0) {
    sh.appendRow(ABAS[nome]);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, ABAS[nome].length).setFontWeight('bold');
  } else if (sh.getLastColumn() < ABAS[nome].length) {
    // aba de uma versão antiga: ganha as colunas novas no cabeçalho
    sh.getRange(1, 1, 1, ABAS[nome].length).setValues([ABAS[nome]]).setFontWeight('bold');
  }
  return sh;
}

/** Segredo do script: entra no embaralhamento das senhas e na assinatura do login. */
function segredo_() {
  const props = PropertiesService.getScriptProperties();
  let s = props.getProperty('FEED_SEGREDO');
  if (!s) {
    s = Utilities.getUuid() + Utilities.getUuid();
    props.setProperty('FEED_SEGREDO', s);
  }
  return s;
}
function hex_(bytes) { return bytes.map(b => ('0' + (b & 255).toString(16)).slice(-2)).join(''); }
function hashSenha_(nick, pin) {
  return 'h:' + hex_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, segredo_() + '|' + nick.toLowerCase() + '|' + pin));
}
/** "apelido.assinatura": o site guarda e manda de volta em toda chamada. */
function token_(nick) {
  return nick + '.' + hex_(Utilities.computeHmacSha256Signature(nick.toLowerCase(), segredo_())).slice(0, 32);
}
function quemE_(token) {
  token = String(token || '');
  const i = token.lastIndexOf('.');
  const nick = i > 0 ? token.slice(0, i) : '';
  if (!nick || token_(nick) !== token) throw new Error('Sua sessão expirou. Entre de novo.');
  return nick;
}
/** Texto que começa com = + - @ viraria fórmula na planilha: o apóstrofo deixa como texto. */
function txt_(s) {
  s = String(s == null ? '' : s);
  return /^[=+\-@']/.test(s) ? "'" + s : s;
}
const low_ = s => String(s).toLowerCase();
const postId_ = (nick, jogo) => low_(nick) + '|' + jogo;
function trava_(fn) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try { return fn(); } finally { lock.releaseLock(); }
}

/** Entra com o apelido; se ele ainda não existe, cria a conta. */
function entrar_(nick, pin) {
  nick = String(nick || '').trim().replace(/\s+/g, ' ');
  pin = String(pin || '');
  if (!/^[\p{L}\p{N} _.-]{2,20}$/u.test(nick)) throw new Error('O apelido precisa ter de 2 a 20 letras ou números.');
  if (!/^\d{4,8}$/.test(pin)) throw new Error('A senha é um número de 4 a 8 dígitos.');
  const cache = CacheService.getScriptCache();
  const kFalha = 'falhas:' + low_(nick);
  const falhas = Number(cache.get(kFalha) || 0);
  if (falhas >= LOGIN_TENTATIVAS) throw new Error('Muitas senhas erradas. Espere 15 minutos.');

  return trava_(() => {
    const sh = aba_('usuarios');
    const rows = sh.getDataRange().getValues();
    const h = hashSenha_(nick, pin);
    for (let i = 1; i < rows.length; i++) {
      const dono = String(rows[i][0]);
      if (low_(dono) !== low_(nick)) continue;
      if (String(rows[i][1]) !== h) {
        cache.put(kFalha, String(falhas + 1), 15 * 60);
        throw new Error('Senha errada pra esse apelido.');
      }
      cache.remove(kFalha);
      return { nick: dono, token: token_(dono), novo: false };
    }
    sh.appendRow([txt_(nick), h, new Date()]);
    return { nick: nick, token: token_(nick), novo: true };
  });
}

/** Salva (ou troca) a avaliação de quem está logado pra um título. */
function avaliar_(b) {
  const nick = quemE_(b.token);
  const jogo = String(b.jogo || '');
  if (!/^[\w-]{2,100}$/.test(jogo)) throw new Error('Título inválido.');
  const nota = Number(b.nota);
  if (!(nota >= 1 && nota <= 5 && nota % 1 === 0)) throw new Error('A nota vai de 1 a 5 estrelas.');
  const quando = new Date();
  const titulo = String(b.titulo || '').slice(0, 120);
  const cons = String(b.console || '').slice(0, 40);
  const texto = String(b.texto || '').trim().slice(0, FEED_TEXTO_MAX);
  const linha = [quando, txt_(nick), jogo, txt_(titulo), txt_(cons), nota, b.zerou ? 'sim' : '', txt_(texto)];
  trava_(() => {
    const sh = aba_('avaliacoes');
    const i = linhaDe_(sh, nick, jogo);
    if (i) sh.getRange(i, 1, 1, linha.length).setValues([linha]);
    else sh.appendRow(linha);
  });
  return { t: quando.getTime(), nick: nick, jogo: jogo, titulo: titulo, console: cons, nota: nota, zerou: !!b.zerou, texto: texto };
}

/** Apaga a avaliação de quem está logado pra um título (com as curtidas e comentários dela). */
function apagarAvaliacao_(token, jogo) {
  const nick = quemE_(token);
  jogo = String(jogo || '');
  const post = postId_(nick, jogo);
  return trava_(() => {
    const sh = aba_('avaliacoes');
    const i = linhaDe_(sh, nick, jogo);
    if (i) sh.deleteRow(i);
    apagarLinhas_(aba_('curtidas'), r => String(r[2]) === post);
    apagarLinhas_(aba_('comentarios'), r => String(r[3]) === post);
    return { ok: true };
  });
}

/** Curte ou descurte um post. Devolve se ficou curtido. */
function curtir_(token, post) {
  const nick = quemE_(token);
  post = String(post || '');
  if (!/^.{2,20}\|[\w-]{2,100}$/.test(post)) throw new Error('Post inválido.');
  return trava_(() => {
    const sh = aba_('curtidas');
    const rows = sh.getDataRange().getValues();
    for (let i = rows.length - 1; i >= 1; i--) {
      if (low_(rows[i][1]) === low_(nick) && String(rows[i][2]) === post) {
        sh.deleteRow(i + 1);
        return { curtiu: false };
      }
    }
    sh.appendRow([new Date(), txt_(nick), txt_(post)]);
    return { curtiu: true };
  });
}

/** Comenta um post. */
function comentar_(token, post, texto) {
  const nick = quemE_(token);
  post = String(post || '');
  texto = String(texto || '').trim().slice(0, FEED_TEXTO_MAX);
  if (!/^.{2,20}\|[\w-]{2,100}$/.test(post)) throw new Error('Post inválido.');
  if (!texto) throw new Error('Escreva alguma coisa.');
  const c = { id: Utilities.getUuid().slice(0, 8), t: Date.now(), nick: nick, post: post, texto: texto };
  trava_(() => aba_('comentarios').appendRow([c.id, new Date(c.t), txt_(nick), txt_(post), txt_(texto)]));
  return c;
}

/** Apaga um comentário: quem escreveu ou o dono do post. */
function apagarComentario_(token, id) {
  const nick = quemE_(token);
  return trava_(() => {
    const sh = aba_('comentarios');
    const rows = sh.getDataRange().getValues();
    for (let i = 1; i < rows.length; i++) {
      if (String(rows[i][0]) !== String(id)) continue;
      const autor = low_(rows[i][2]);
      const donoPost = String(rows[i][3]).split('|')[0];
      if (autor !== low_(nick) && donoPost !== low_(nick)) throw new Error('Só quem escreveu ou o dono do post pode apagar.');
      sh.deleteRow(i + 1);
      return { ok: true };
    }
    return { ok: true };
  });
}

/** Número da linha (1 = cabeçalho) da avaliação dessa pessoa pra esse título, ou 0. */
function linhaDe_(sh, nick, jogo) {
  const rows = sh.getDataRange().getValues();
  for (let i = 1; i < rows.length; i++) {
    if (low_(rows[i][1]) === low_(nick) && String(rows[i][2]) === jogo) return i + 1;
  }
  return 0;
}
/** Apaga as linhas que passam no teste (de baixo pra cima, pra numeração não mudar). */
function apagarLinhas_(sh, teste) {
  const rows = sh.getDataRange().getValues();
  for (let i = rows.length - 1; i >= 1; i--) if (teste(rows[i])) sh.deleteRow(i + 1);
}
const ms_ = v => (v instanceof Date ? v.getTime() : Number(new Date(v)) || 0);

/** Tudo da comunidade: avaliações (as mais novas primeiro), curtidas e comentários. */
function getFeed() {
  const avaliacoes = aba_('avaliacoes').getDataRange().getValues().slice(1)
    .map(r => ({
      t: ms_(r[0]), nick: String(r[1]), jogo: String(r[2]), titulo: String(r[3]), console: String(r[4]),
      nota: Number(r[5]) || 0, zerou: r[6] === 'sim', texto: String(r[7] || '')
    }))
    .filter(a => a.jogo && a.nota)
    .sort((a, b) => b.t - a.t)
    .slice(0, FEED_MAX);
  const curtidas = aba_('curtidas').getDataRange().getValues().slice(1)
    .map(r => ({ nick: String(r[1]), post: String(r[2]) }));
  const comentarios = aba_('comentarios').getDataRange().getValues().slice(1)
    .map(r => ({ id: String(r[0]), t: ms_(r[1]), nick: String(r[2]), post: String(r[3]), texto: String(r[4] || '') }))
    .sort((a, b) => a.t - b.t);
  return { avaliacoes: avaliacoes, curtidas: curtidas, comentarios: comentarios };
}


// ======================= DADOS DE CADA PESSOA =======================
// Assistidos, "Continuar assistindo" e "Minha lista": uma linha por item, com o apelido.
// O site guarda na hora no navegador e manda as mudanças pra cá em lotes (fn "salvar").

/** nome curto que o site usa -> aba da planilha */
const MEUS = { assistidos: 'assistidos', continuar: 'continuar assistindo', lista: 'minha lista' };
const MEUS_MAX_OPS = 300;
const ID_DRIVE = /^[\w-]{2,100}$/;

/** Tudo de quem está logado: { assistidos, continuar, lista }, cada item { t, jogo, ep }. */
function getMeus(token) {
  const nick = low_(quemE_(token));
  const out = {};
  Object.keys(MEUS).forEach(k => {
    out[k] = aba_(MEUS[k]).getDataRange().getValues().slice(1)
      .filter(r => low_(r[1]) === nick && r[2])
      .map(r => {
        const it = { t: ms_(r[0]), jogo: String(r[2]), ep: String(r[4] || '') };
        if (k === 'continuar' && Number(r[6]) > 0) { it.s = Number(r[6]); it.d = Number(r[7]) || 0; }
        return it;
      });
  });
  return out;
}

/** segundos de vídeo: número inteiro de 0 a 24h (ou vazio) */
const seg_ = v => { const n = Math.round(Number(v)); return n > 0 && n < 86400 ? n : ''; };

/** Aplica as mudanças de quem está logado. Cada uma: { l: lista, a: 'add'|'del', jogo, ep?, nome?, epNome?, t?, s?, d? }.
    ep "*" no "del" dos assistidos = o título inteiro e todos os episódios dele. */
function salvar_(token, ops) {
  const nick = quemE_(token);
  if (!Array.isArray(ops) || !ops.length) return { ok: true };
  if (ops.length > MEUS_MAX_OPS) throw new Error('Mudanças demais de uma vez.');
  ops.forEach(o => {
    const ep = String((o && o.ep) || '');
    if (!o || !MEUS[o.l] || (o.a !== 'add' && o.a !== 'del') || !ID_DRIVE.test(String(o.jogo || '')) || (ep && ep !== '*' && !ID_DRIVE.test(ep))) {
      throw new Error('Mudança inválida.');
    }
  });
  return trava_(() => {
    Object.keys(MEUS).forEach(k => {
      const mine = ops.filter(o => o.l === k);
      if (!mine.length) return;
      const sh = aba_(MEUS[k]);
      const width = ABAS[MEUS[k]].length;
      const antes = Math.max(0, sh.getLastRow() - 1);
      let rows = antes ? sh.getRange(2, 1, antes, width).getValues() : [];
      mine.forEach(o => {
        const jogo = String(o.jogo);
        const ep = String(o.ep || '');
        // continuar e minha lista: uma linha por título; assistidos: uma por título ou por episódio
        const igual = r => low_(r[1]) === low_(nick) && String(r[2]) === jogo && (k !== 'assistidos' || ep === '*' || String(r[4] || '') === ep);
        rows = rows.filter(r => !igual(r));
        if (o.a === 'add') {
          const quando = new Date(Math.min(Number(o.t) || Date.now(), Date.now()));
          const linha = [quando, nick, jogo, String(o.nome || '').slice(0, 120)];
          if (width > 4) linha.push(ep === '*' ? '' : ep, String(o.epNome || '').slice(0, 160));
          // continuar: onde parou e quanto o vídeo tem, em segundos
          if (width > 6) linha.push(seg_(o.s), seg_(o.d));
          rows.push(linha);
        }
      });
      // regrava a aba inteira: é pequena e, com a trava, ninguém escreve no meio.
      // Texto passa de novo pelo txt_ (a planilha devolve sem o apóstrofo que impede virar fórmula).
      if (antes) sh.getRange(2, 1, antes, width).clearContent();
      if (rows.length) sh.getRange(2, 1, rows.length, width).setValues(rows.map(r => r.map(v => (typeof v === 'string' ? txt_(v) : v))));
    });
    return { ok: true };
  });
}
