import { useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

/** Faz o "voltar" do navegador (ou do celular) fechar o que está aberto por cima da página (os detalhes de um
    título, o menu) em vez de sair dela, e às vezes do site. Abrir guarda um passo no histórico, com o mesmo
    endereço; fechar pelo X desfaz esse passo. `value` null = fechado. */
export function useBackCloses(name: string, value: string | null, set: (v: string | null) => void) {
  const location = useLocation();
  const navigate = useNavigate();
  const inHistory: string | null = (location.state as Record<string, string> | null)?.[name] ?? null;
  const now = useRef({ value, inHistory, location });
  now.current = { value, inHistory, location };
  const mounted = useRef(false);

  // o histórico andou (voltar, avançar, outra página): o que está aberto acompanha
  useEffect(() => {
    if (now.current.value !== inHistory) set(inHistory);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.key]);

  // abriu ou fechou por clique: o histórico acompanha
  useEffect(() => {
    if (!mounted.current) {
      mounted.current = true; // ao montar quem manda é o histórico (efeito de cima)
      return;
    }
    const { inHistory: was, location: loc } = now.current;
    if (value === was) return;
    if (value) {
      navigate(loc.pathname + loc.search, { state: { ...((loc.state as object) || {}), [name]: value }, replace: !!was });
      return;
    }
    // espera um instante: se o fechamento veio junto com uma troca de página, não há passo pra desfazer
    const t = setTimeout(() => {
      if (now.current.value === null && window.history.state?.usr?.[name]) navigate(-1);
    }, 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
}
