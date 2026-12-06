# Peiperviu

Meu acervo pessoal de filmes e séries: um catálogo estilo streaming dos vídeos guardados no Google Drive, com player, episódios por temporada, "Continuar assistindo" e sorteio.

- **Início** com destaque do dia (pôster + sinopse), Top 10, fileiras por categoria e dublados/nacionais
- **Categorias**: cada pasta da raiz do Drive (Filmes, Séries, Animes, Documentários…)
- **Assistir** direto no site, com o player do próprio Google Drive; séries têm lista de episódios, anterior/próximo e download de legenda
- **Sagas** (Marvel, Star Wars, Harry Potter…) juntando títulos de todas as categorias
- **Continuar assistindo**, **Assistidos** (título inteiro, temporada ou episódio) e **Minha lista**, salvos na planilha por usuário
- **Login** com apelido + senha de números (só a galera vê o acervo)
- **Minha lista**, **Busca** e **instalável** como app
- **Capas e sinopses** automáticas: TMDB (se tiver chave) ou Wikipédia

[Vite](https://vite.dev) · React + TypeScript · Tailwind CSS v4 · React Router · Zustand · Lucide

## Rodando no PC

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # confere os tipos e gera a pasta dist/
npm run icons    # (opcional) refaz os ícones do app em public/icons/
```

Para mexer no site sem Drive, crie um `.env.local` com `VITE_USE_MOCK=1` (senha dos usuários de exemplo: `1234`). Veja `.env.example`.

## Como organizar o Drive

```
Peiperviu/                        <- pasta principal (o ID vai no Code.gs)
  Filmes/
    Matrix (1999).mkv              <- filme num arquivo solto
    Interestelar (2014)/           <- ou numa pasta, com a legenda junto
      Interestelar.2014.1080p.mkv
      Interestelar.2014.srt
  Séries/
    Breaking Bad/                  <- uma pasta por série
      Temporada 1/
        Breaking.Bad.S01E01.mkv
        Breaking.Bad.S01E02.mkv
  Animes/ Documentários/ Doramas/ ...
```

- O nome da pasta de categoria define cor e tipo (Séries, Animes, Novelas, Doramas, Desenhos = séries; o resto = filmes). Qualquer outro nome também funciona.
- Episódios são reconhecidos por `S01E02`, `1x02`, `Ep 2` / `Episódio 2` ou pela subpasta `Temporada N`.
- Ano entre parênteses ou no nome (`Duna.Parte.Dois.2024.2160p…`) ajuda a achar o pôster certo. Tags como 1080p, WEB-DL, x264 são ignoradas; `Dublado`, `Dual Áudio`, `Nacional` viram etiqueta.
- Legenda (`.srt`, `.ass`, `.vtt`) com o mesmo nome do vídeo aparece pra baixar no player.

## Implantação nova (passo a passo)

### 1. Apps Script (o "servidor")

1. Acesse [script.google.com](https://script.google.com) com a conta dona do Drive e crie um **Novo projeto** (nome: Peiperviu).
2. Em **Configurações do projeto**, marque **Mostrar o arquivo de manifesto "appsscript.json"**.
3. Cole o conteúdo de `apps-script/Code.gs` no `Código.gs` e o de `apps-script/appsscript.json` no manifesto.
4. Troque `ROOT_FOLDER_ID` pelo ID da pasta principal (a parte final do link `drive.google.com/drive/folders/ID`).
5. Rode qualquer função uma vez (ex.: `getConsoles`) pelo editor pra autorizar o acesso ao Drive e às Planilhas.
6. **Implantar → Nova implantação → App da Web**: executar como **Eu**, acesso **Qualquer pessoa**. Copie a URL que termina em `/exec`.
7. Na primeira conta criada no site, o script cria sozinho a planilha "Peiperviu - avaliações" no seu Drive (é onde ficam as contas).

> Mudou o `Code.gs`? Use **Implantar → Gerenciar implantações → editar → Nova versão** pra manter a mesma URL.

### 2. Compartilhar a pasta

O player e os downloads usam os links do próprio Drive, então quem assiste precisa conseguir abrir os arquivos: na pasta principal, **Compartilhar → Qualquer pessoa com o link → Leitor**. (Os arquivos dentro herdam.)

### 3. Ligar o site ao script

Cole a URL `/exec` em `src/lib/api.ts` (`DEFAULT_API_URL`), **ou** crie a variável `VITE_API_URL` no GitHub (passo 4) sem mexer no código.

### 4. GitHub Pages

1. Crie um repositório novo no GitHub e suba este projeto (`git push` na branch `main`).
2. **Settings → Pages → Source: GitHub Actions**.
3. (Opcional) **Settings → Secrets and variables → Actions → Variables**:
   - `VITE_API_URL`: a URL `/exec` do passo 1
   - `VITE_TMDB_KEY`: chave v3 do [TMDB](https://www.themoviedb.org/settings/api) (grátis) pra pôsteres e sinopses em português
4. Cada push na `main` publica sozinho (`.github/workflows/deploy.yml`). O site fica em `https://SEU_USUARIO.github.io/NOME_DO_REPO/`.

## Planilha de cada pessoa

Na planilha "Peiperviu - avaliações" (criada no primeiro login), as abas `assistidos`, `continuar assistindo` e `minha lista` têm uma linha por item, com o apelido de quem marcou. O site muda na hora, guarda uma cópia no navegador e manda as mudanças em lote (se a internet cair, elas esperam na fila `ppv-fila-v1`). Ao entrar, a planilha manda: o site baixa o que é da pessoa. **Depois de atualizar o `Code.gs`, publique uma versão nova do Web App.**

## Dados no navegador

Tudo com prefixo `ppv-` (não mistura com outros sites no mesmo `github.io`): conta (`ppv-conta-v1`), cópia da Minha lista (`ppv-favoritos-v1`) e dos assistidos/continuar (`ppv-assistindo-v2`), fila de envio (`ppv-fila-v1`), capas (`ppv-capas-v1`), sinopses, e o acervo no IndexedDB `peiperviu` pra abrir rápido. O service worker guarda o site e as capas (caches `ppv-*`).

## Limites do Google Drive

- Arquivos acima de ~100 MB mostram o aviso "não foi possível verificar vírus" no download: é só confirmar.
- Vídeo muito assistido num dia pode bater o limite de banda do Google e ficar indisponível por algumas horas. O player mostra "Abrir no Drive" e "Baixar" como alternativa.
- O player do Drive toca bem MP4 (H.264) e a maioria dos MKV; se algum não tocar, baixe o arquivo.

## Pastas

```
apps-script/        Code.gs (lista o Drive + contas/avaliações) e appsscript.json
src/
├─ App.tsx          rotas (#/assistir/... fica fora do layout, em tela cheia)
├─ data/            categorias, sagas, temas, dados de exemplo
├─ lib/             API, nomes de arquivo (ano/episódio), capas, sinopse
├─ store/           acervo, favoritos, conta, continuar assistindo, interface
├─ components/      cards, modal, episódios, menus
└─ pages/           Início, Categoria, Assistir, Sagas, Busca, Minha lista…
```

Alguns nomes internos ficaram do projeto de origem: `Game` = título, `GameConsole` = categoria, e na API os campos `jogo`/`console`/`zerou` (= terminou).
