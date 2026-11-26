import { AYUDAS_LITURGICAS } from '../../data/ayudasLiturgicas';
import { useSettings } from '../../hooks/useSettings';
import { SearchIcon, CloseIcon, ChevronRightIcon } from '../ui/Icons';
import styles from './AyudasHome.module.css';

interface AyudasHomeProps {
  searchQuery: string;
  onSearchChange: (value: string) => void;
  onNavigate: (id: string) => void;
}

export function AyudasHome({ searchQuery, onSearchChange, onNavigate }: AyudasHomeProps) {
  const { color, theme } = useSettings();

  const normalizedQuery = searchQuery.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

  const filteredAyudas = searchQuery.length > 0
    ? AYUDAS_LITURGICAS.filter(a => {
        const titleMatch = a.titulo.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').includes(normalizedQuery);
        const textMatch = a.texto.some(t => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').includes(normalizedQuery));
        return titleMatch || textMatch;
      })
    : AYUDAS_LITURGICAS;

  return (
    <div class={styles.container} data-theme={theme}>
      <header class={`${styles.header} ${styles.mobileSearchHeader} ${styles[color]}`}>
        <form class={styles.searchForm} onSubmit={(e) => e.preventDefault()}>
          <div class={styles.searchWrapper}>
            <SearchIcon size={24} className={styles.searchIcon} />
            <input
              type="text"
              placeholder="Buscar ayuda litúrgica..."
              value={searchQuery}
              onInput={(e) => onSearchChange((e.target as HTMLInputElement).value)}
              class={styles.searchInput}
            />
            {searchQuery && (
              <button type="button" class={styles.clearBtn} onClick={() => onSearchChange('')}>
                <CloseIcon size={20} />
              </button>
            )}
          </div>
        </form>
      </header>

      <main class={styles.main}>
        <div class={styles.titleSection}>
          <h1 class={styles.mainTitle}>Ayudas Litúrgicas</h1>
          <h2 class={styles.subtitle}>Himnario Evangélico Presbiteriano</h2>
        </div>

        <div class={styles.list}>
          {filteredAyudas.map(ayuda => (
            <button
              key={ayuda.id}
              class={`${styles.card} ${styles[color]}`}
              onClick={() => onNavigate(ayuda.id)}
            >
              <span class={styles.cardTitle}>{ayuda.titulo}</span>
              {ayuda.referencia && (
                <span class={styles.cardRef}>{ayuda.referencia}</span>
              )}
              <ChevronRightIcon size={20} className={styles.cardChevron} />
            </button>
          ))}
        </div>

        {filteredAyudas.length === 0 && (
          <div class={styles.noResults}>
            No se encontraron ayudas litúrgicas.
          </div>
        )}
      </main>
    </div>
  );
}
