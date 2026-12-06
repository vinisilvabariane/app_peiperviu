import { useEffect } from 'react';
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import { ConsolePage } from './pages/Console';
import { Consoles } from './pages/Consoles';
import { LoginScreen } from './pages/Login';
import { FranchisePage, Franchises } from './pages/Franchises';
import { Home } from './pages/Home';
import { MyList } from './pages/MyList';
import { SearchPage } from './pages/Search';
import { WatchPage } from './pages/Watch';
import { KindPage } from './pages/Kind';
import { Splash } from './components/Splash';
import { useLibrary } from './store/library';
import { useSocial } from './store/social';
import { pullMine } from './lib/userData';

/* HashRouter (#/consoles): no GitHub Pages não existe servidor pra reescrever rotas,
   então o caminho fica depois do "#" e recarregar a página nunca dá 404. */
export function App() {
  const me = useSocial((s) => s.me);

  // o Apps Script só lista o acervo pra quem entrou: carrega depois do login
  useEffect(() => {
    if (!me) return;
    useLibrary.getState().load();
    pullMine(me.nick);
  }, [me]);

  if (!me) return <LoginScreen />;

  return (
    <HashRouter>
      <Splash />
      <Routes>
        {/* tela cheia, fora do Layout */}
        <Route path="assistir/:key" element={<WatchPage />} />
        <Route path="assistir/:key/:ep" element={<WatchPage />} />
        <Route element={<Layout />}>
          <Route index element={<Home />} />
          <Route path="filmes" element={<KindPage key="movie" section="movie" />} />
          <Route path="series" element={<KindPage key="series" section="series" />} />
          <Route path="animes" element={<KindPage key="anime" section="anime" />} />
          <Route path="consoles" element={<Consoles />} />
          <Route path="console/:id" element={<ConsolePage />} />
          <Route path="franquias" element={<Franchises />} />
          <Route path="franquia/:id" element={<FranchisePage />} />
          <Route path="minha-lista" element={<MyList />} />
          <Route path="busca" element={<SearchPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </HashRouter>
  );
}
