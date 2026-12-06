/** O que o Apps Script devolve. */
export interface ApiConsole {
  id: string;
  name: string;
}
/** Um título (filme ou série). Pasta vem com folder: true e os arquivos de dentro em "eps". */
export interface ApiFile {
  id: string;
  file: string;
  size?: number;
  updated: number;
  folder?: boolean;
  path?: string[];
  eps?: ApiEp[];
}
/** Vídeo ou legenda dentro da pasta de um título; path = subpastas (ex.: ["Temporada 1"]). */
export interface ApiEp {
  id: string;
  file: string;
  size: number;
  updated: number;
  path: string[];
}

/** Um vídeo de um título (o filme, ou um episódio). */
export interface Episode {
  id: string;
  file: string;
  size: number;
  /** temporada (null = sem temporada) e número do episódio, quando dá pra saber pelo nome */
  season: number | null;
  ep: number | null;
  /** nome pra mostrar: "Episódio 3", "S01E03 · Pilot", ou o nome do arquivo limpo */
  label: string;
  /** subpastas dentro do título */
  path: string[];
  /** legendas com o mesmo nome base */
  subs: { id: string; file: string }[];
}

/** Avaliação de um título, como o Apps Script guarda na planilha (os nomes dos campos vêm do Arcádia). */
export interface Review {
  /** quando (ms) */
  t: number;
  nick: string;
  /** id do título no Drive (= Game.key) */
  jogo: string;
  /** nome e categoria no momento da avaliação: servem se o título sumir do acervo */
  titulo: string;
  console: string;
  /** 1 a 5 */
  nota: number;
  /** terminou de ver (série: até o fim) */
  zerou: boolean;
  texto: string;
}

export interface Comment {
  id: string;
  t: number;
  nick: string;
  /** post = "apelido em minúsculas|id do título" (ver postId) */
  post: string;
  texto: string;
}

/** O que o Apps Script devolve em getFeed. */
export interface FeedData {
  avaliacoes: Review[];
  curtidas: { nick: string; post: string }[];
  comentarios: Comment[];
}

/** Quem está logado neste navegador. */
export interface Account {
  nick: string;
  token: string;
}

/** Categoria = pasta da raiz do Drive (Filmes, Séries, Animes...). */
export interface ConsoleInfo {
  /** nome curto pro selo: "FILME", "SÉRIE" */
  short: string;
  color: string;
  /** o que a pasta costuma ter: ajuda a achar capa e sinopse certas */
  kind: Kind;
}

export type Kind = 'movie' | 'series';

/* "Game" e "GameConsole" ficaram com o nome do Arcádia: aqui são um título (filme/série) e
   uma categoria. */
export interface Game {
  id: string;
  key: string;
  file: string;
  size: number;
  updated: number;
  /** o título é uma pasta (filme com legendas, ou série) */
  folder: boolean;
  /** sempre [] (os títulos ficam direto na pasta da categoria) */
  path: string[];
  /** nome do arquivo sem extensão */
  base: string;
  ext: string;
  title: string;
  /** ano do nome do arquivo/pasta ("Matrix (1999)") */
  year: number | null;
  /** filme ou série, pelo conteúdo (vários episódios = série) */
  kind: Kind;
  /** vídeos do título; filme solto = um só */
  eps: Episode[];
  tags: string[];
  consoleId: string;
  consoleName: string;
  short: string;
  color: string;
  pt: boolean;
  /** texto de busca; só é montado na primeira busca (ver searchGames) */
  searchKey?: string;
}

export interface GameConsole {
  id: string;
  name: string;
  info: ConsoleInfo;
  ptbr: boolean;
  /** null enquanto a lista ainda não chegou do Drive */
  games: Game[] | null;
}


export interface Franchise {
  id: string;
  name: string;
  color: string;
  re: RegExp;
}

export type SortKey = 'az' | 'recent' | 'size';

/** Listas de cada pessoa guardadas na planilha. */
export type MyListName = 'assistidos' | 'continuar' | 'lista';
/** Item de uma lista: título e, nos assistidos e no "continuar", o episódio. */
export interface MyItem {
  t: number;
  jogo: string;
  ep: string;
  /** continuar: onde parou e duração do vídeo, em segundos */
  s?: number;
  d?: number;
}
export type MyData = Record<MyListName, MyItem[]>;
/** Uma mudança mandada pro Apps Script (fn "salvar"). ep "*" no del dos assistidos = título inteiro. */
export interface SyncOp {
  l: MyListName;
  a: 'add' | 'del';
  jogo: string;
  ep?: string;
  nome?: string;
  epNome?: string;
  t?: number;
  /** continuar: onde parou e duração, em segundos */
  s?: number;
  d?: number;
}
