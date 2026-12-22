import { ExternalLink, Newspaper, RefreshCw } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useNews } from '../hooks/useNews';
import { formatClock, formatRelativeTime } from '../lib/format';
import type { NewsItem } from '../types';

export function NewsPanel({ onSelectArticle }: { onSelectArticle?: (item: NewsItem) => void }) {
  const { data, loading, error, reload } = useNews();
  const [source, setSource] = useState<string>('all');

  const sources = useMemo(() => [...new Set((data?.items ?? []).map((i) => i.source))], [data]);
  const items = useMemo(
    () => (data?.items ?? []).filter((i) => source === 'all' || i.source === source),
    [data, source],
  );

  return (
    <section className="flex h-full max-h-[560px] flex-col overflow-hidden rounded-xl border border-line/80 bg-card min-[1760px]:max-h-none">
      <header className="flex items-center gap-2 border-b border-line/60 px-4 py-3">
        <Newspaper size={16} className="text-accent" />
        <div className="flex-1">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-text/90">Notícias do Mercado</h2>
          <p className="text-[11px] text-muted">
            {data ? `Atualizado às ${formatClock(data.updatedAt)} · a cada 5 min` : 'Carregando fontes...'}
          </p>
        </div>
        <button
          type="button"
          onClick={reload}
          disabled={loading}
          aria-label="Atualizar notícias"
          className="rounded-md p-2 text-muted transition-colors hover:bg-card-hover hover:text-text disabled:opacity-50"
        >
          <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
        </button>
      </header>

      {sources.length > 1 && (
        <div className="flex gap-1 overflow-x-auto border-b border-line/60 px-3 py-1.5 [scrollbar-width:none]">
          {['all', ...sources].map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setSource(s)}
              className={`shrink-0 rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors ${
                source === s ? 'bg-card-hover text-accent' : 'text-muted hover:text-text'
              }`}
            >
              {s === 'all' ? 'Todas' : s}
            </button>
          ))}
        </div>
      )}

      <div className="flex-1 overflow-y-auto">
        {error && !data && (
          <p className="p-6 text-center text-sm text-down">Não foi possível carregar as notícias: {error}</p>
        )}

        {loading && !data &&
          Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="space-y-2 border-b border-line/60 p-4">
              <div className="h-3 w-24 animate-pulse rounded bg-card-hover" />
              <div className="h-4 animate-pulse rounded bg-card-hover" />
              <div className="h-4 w-2/3 animate-pulse rounded bg-card-hover" />
            </div>
          ))}

        {data && items.length === 0 && (
          <p className="p-6 text-center text-sm text-muted">Nenhuma notícia disponível agora.</p>
        )}

        <ul>
          {items.map((item) => (
            <li key={item.id} className="border-b border-line/60">
              <button
                type="button"
                onClick={() => (onSelectArticle ? onSelectArticle(item) : window.open(item.link, '_blank', 'noopener,noreferrer'))}
                className="group flex w-full gap-3 p-4 text-left transition-colors hover:bg-card-hover/50"
              >
                <div className="min-w-0 flex-1">
                  <div className="mb-1 flex items-center gap-2 text-[11px]">
                    <span className="font-semibold text-accent">{item.source}</span>
                    {item.publishedAt && (
                      <span className="text-muted" title={new Date(item.publishedAt).toLocaleString('pt-BR')}>
                        · {formatRelativeTime(item.publishedAt)}
                      </span>
                    )}
                  </div>
                  <p className="text-sm font-medium leading-snug group-hover:text-accent">
                    {item.title}
                    <ExternalLink size={12} className="ml-1 inline-block text-muted opacity-0 group-hover:opacity-100" />
                  </p>
                  {item.summary && <p className="mt-1 line-clamp-2 text-xs text-muted">{item.summary}</p>}
                </div>
                {item.image && (
                  <img
                    src={item.image}
                    alt=""
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      e.currentTarget.style.display = 'none';
                    }}
                    className="h-16 w-20 shrink-0 rounded-md object-cover"
                  />
                )}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
