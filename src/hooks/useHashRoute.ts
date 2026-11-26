import { useState, useEffect, useCallback } from 'preact/hooks';

export type Section = 'himnario' | 'biblia' | 'orden' | 'favoritos' | 'configuracion' | 'canto' | 'ayudas';

export function useHashRoute() {
  const [route, setRoute] = useState<string>(() => {
    const hash = window.location.hash.replace('#', '');
    return hash || 'home';
  });

  useEffect(() => {
    const handleHashChange = () => {
      const hash = window.location.hash.replace('#', '');
      setRoute(hash || 'home');
      window.scrollTo(0, 0);
    };

    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  const navigate = useCallback((path: string) => {
    window.location.hash = path;
    window.scrollTo(0, 0);
  }, []);

  const parts = route.split('/');
  const baseRoute = parts[0];

  const hymnNumber = (() => {
    if (baseRoute === 'home' || baseRoute === 'biblia' || baseRoute === 'orden' || baseRoute === 'favoritos' || baseRoute === 'configuracion' || baseRoute === 'canto') return null;
    const num = parseInt(baseRoute, 10);
    if (!isNaN(num) && num >= 1 && num <= 706) return num;
    return null;
  })();

  const isHome = baseRoute === 'home' || baseRoute === '' || (hymnNumber === null && baseRoute !== 'biblia' && baseRoute !== 'orden' && baseRoute !== 'favoritos' && baseRoute !== 'configuracion' && baseRoute !== 'canto' && baseRoute !== 'ayudas');

  const section: Section = (() => {
    if (baseRoute === 'biblia') return 'biblia';
    if (baseRoute === 'orden') return 'orden';
    if (baseRoute === 'favoritos') return 'favoritos';
    if (baseRoute === 'configuracion') return 'configuracion';
    if (baseRoute === 'canto') return 'canto';
    if (baseRoute === 'ayudas') return 'ayudas';
    return 'himnario';
  })();

  const bibleBook = section === 'biblia' && parts.length >= 2 ? decodeURIComponent(parts[1]) : undefined;
  const bibleChapter = section === 'biblia' && parts.length >= 3 ? parseInt(parts[2], 10) : undefined;
  const bibleStartVerse = section === 'biblia' && parts.length >= 5 ? parseInt(parts[3], 10) : undefined;
  const bibleEndVerse = section === 'biblia' && parts.length >= 5 ? parseInt(parts[4], 10) : undefined;

  const ordenId = section === 'orden' && parts.length >= 2 && parts[1] !== 'iglesias' ? parts[1] : undefined;
  const ordenEditing = section === 'orden' && !!ordenId && parts.length >= 3 && parts[2] === 'editar';
  const showIglesias = section === 'orden' && parts.length >= 2 && parts[1] === 'iglesias';
  const joinChurchCode = section === 'orden' && showIglesias && parts.length >= 4 && parts[2] === 'unirse' ? parts[3] : undefined;

  const songId = section === 'canto' && parts.length >= 2 ? parts[1] : undefined;
  const songTv = section === 'canto' && songId && parts.length >= 3 && parts[2] === 'tv';
  const songEditing = section === 'canto' && songId && parts.length >= 3 && parts[2] === 'editar';

  const ayudaId = section === 'ayudas' && parts.length >= 2 ? parts[1] : undefined;
  const ayudaTv = section === 'ayudas' && ayudaId && parts.length >= 3 && parts[2] === 'tv';

  return {
    route,
    navigate,
    isHome,
    hymnNumber,
    section,
    bibleBook,
    bibleChapter,
    bibleStartVerse,
    bibleEndVerse,
    ordenId,
    ordenEditing,
    showIglesias,
    joinChurchCode,
    songId,
    songTv,
    songEditing,
    ayudaId,
    ayudaTv,
  };
}
