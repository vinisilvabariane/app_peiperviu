import { Check, Heart } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { GameGrid } from '../components/GameGrid';
import { btnPlay, PageHero, Segmented } from '../components/ui';
import { plural } from '../lib/format';
import { useTint } from '../lib/useTint';
import { useFavs } from '../store/favorites';
import { useLibrary, useStillLoading } from '../store/library';
import { useWatching } from '../store/watching';
import type { Game } from '../types';

type Tab = 'lista' | 'vistos';
type ListSort = 'added' | 'az';

/** Minha lista e Assistidos: as duas listas da pessoa, salvas na planilha (aba "minha lista" e "assistidos"). */
export function MyList() {
  useTint('#ff5470');
  const favs = useFavs((s) => s.favs);
  const watched = useWatching((s) => s.watched);
  const byKey = useLibrary((s) => s.byKey);
  const all = useLibrary((s) => s.all);
  const loading = useStillLoading();
  const [tab, setTab] = useState<Tab>('lista');
  const [sort, setSort] = useState<ListSort>('added');

  // quando entrou em cada lista: favoritos pela data, assistidos pela marcação mais nova (do título ou de um episódio)
  const when = useMemo(() => {
    if (tab === 'lista') return favs;
    const out: Record<string, number> = {};
    all.forEach((g) => {
      const t = Math.max(watched[g.key] || 0, ...g.eps.map((e) => watched[e.id] || 0));
      if (t) out[g.key] = t;
    });
    return out;
  }, [tab, favs, watched, all]);

  const list = useMemo(() => {
    const l = Object.keys(when)
      .map((k) => byKey[k])
      .filter(Boolean) as Game[];
    return sort === 'az' ? l.sort((a, b) => a.title.localeCompare(b.title, 'pt-BR')) : l.sort((a, b) => when[b.key] - when[a.key]);
  }, [when, byKey, sort]);
  const missing = tab === 'lista' ? Object.keys(favs).length - list.length : 0;
  const vistos = tab === 'vistos';

  return (
    <>
      <PageHero title={vistos ? 'Assistidos' : 'Minha lista'} tag={list.length ? plural(list.length, 'título', 'títulos') : undefined}>
        {vistos ? 'O que você marcou como assistido, inteiro ou em parte.' : 'O que você guardou pra ver depois.'} Fica salvo na sua conta, em qualquer aparelho.
        {missing > 0 && loading && ` Carregando mais ${missing}…`}
      </PageHero>
      <section className="gutter mt-6">
        <div className="mb-6 flex flex-wrap items-center gap-3">
          <Segmented
            label="Lista"
            value={tab}
            onChange={setTab}
            options={[
              ['lista', 'Minha lista'],
              ['vistos', 'Assistidos'],
            ]}
          />
          {list.length > 1 && (
            <Segmented
              label="Ordenar"
              value={sort}
              onChange={setSort}
              options={[
                ['added', vistos ? 'Mais recentes' : 'Adicionados por último'],
                ['az', 'A–Z'],
              ]}
            />
          )}
        </div>
        {list.length ? (
          <GameGrid games={list} resetKey={tab + sort} />
        ) : (
          <div className="mx-auto max-w-sm py-12 text-center">
            <div className={'mx-auto grid size-20 place-items-center rounded-full ' + (vistos ? 'bg-fg/10 text-fg' : 'bg-heart/15 text-heart')}>
              {vistos ? <Check size={36} strokeWidth={2.6} /> : <Heart size={36} className="fill-heart" />}
            </div>
            <h3 className="mt-5 font-display text-2xl font-bold">{vistos ? 'Nada marcado ainda' : 'Sua lista está vazia'}</h3>
            <p className="mt-2 mb-6 text-sm leading-relaxed text-muted">
              {vistos ? 'Toque no ✓ de um filme, série ou episódio pra marcar como assistido.' : 'Toque no coração de um filme ou série pra guardar aqui.'}
            </p>
            <Link to="/" className={btnPlay}>
              Explorar o acervo
            </Link>
          </div>
        )}
      </section>
    </>
  );
}
