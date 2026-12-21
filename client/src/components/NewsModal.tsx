import { Bot, ExternalLink, Newspaper, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { formatRelativeTime } from '../lib/format';
import type { NewsArticle, NewsItem } from '../types';

interface NewsModalProps {
  item: NewsItem;
  onExplainWithAgent: (item: NewsItem, fullExcerpt?: string) => void;
  onClose: () => void;
}

export function NewsModal({ item, onExplainWithAgent, onClose }: NewsModalProps) {
  const [article, setArticle] = useState<NewsArticle | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
    };
  }, [onClose]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    api
      .newsArticle(item.link)
      .then((res) => {
        if (cancelled) return;
        if (!res.readModeAvailable && item.contentParagraphs && item.contentParagraphs.length >= 2) {
          setArticle({
            ...res,
            contentParagraphs: item.contentParagraphs,
            readModeAvailable: true,
          });
        } else {
          setArticle(res);
        }
      })
      .catch(() => {
        if (!cancelled) {
          const fallbackParas = item.contentParagraphs ?? [];
          setArticle({
            title: item.title,
            source: item.source,
            publishedAt: item.publishedAt,
            imageUrl: item.image,
            contentParagraphs: fallbackParas,
            excerpt: item.summary,
            originalUrl: item.link,
            readModeAvailable: fallbackParas.length >= 2,
          });
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [item]);

  const title = article?.title || item.title;
  const image = article?.imageUrl || item.image;
  const published = article?.publishedAt || item.publishedAt;
  const paragraphs = article?.contentParagraphs ?? [];
  const excerpt = article?.excerpt || item.summary;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 backdrop-blur-sm sm:items-center sm:p-6"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl border border-line bg-card shadow-2xl sm:rounded-2xl">
        <header className="flex items-start gap-3 border-b border-line p-4 sm:p-5">
          <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-accent/15 text-accent">
            <Newspaper size={17} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="mb-1 flex flex-wrap items-center gap-2 text-xs">
              <span className="rounded-full bg-accent/15 px-2 py-0.5 font-semibold text-accent">{item.source}</span>
              {published && (
                <span className="text-muted" title={new Date(published).toLocaleString('pt-BR')}>
                  {formatRelativeTime(published)}
                </span>
              )}
            </div>
            <h2 className="text-base font-bold leading-snug sm:text-lg">{title}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="rounded-lg p-2 text-muted transition-colors hover:bg-card-hover hover:text-text"
          >
            <X size={18} />
          </button>
        </header>

        <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-6">
          {image && (
            <img
              src={image}
              alt=""
              referrerPolicy="no-referrer"
              onError={(e) => {
                e.currentTarget.style.display = 'none';
              }}
              className="max-h-56 w-full rounded-xl border border-line object-cover"
            />
          )}

          {loading ? (
            <div className="space-y-3">
              <div className="h-4 w-full animate-pulse rounded bg-card-hover" />
              <div className="h-4 w-11/12 animate-pulse rounded bg-card-hover" />
              <div className="h-4 w-4/5 animate-pulse rounded bg-card-hover" />
              <div className="h-4 w-full animate-pulse rounded bg-card-hover" />
              <div className="h-4 w-3/4 animate-pulse rounded bg-card-hover" />
            </div>
          ) : article?.readModeAvailable && paragraphs.length > 0 ? (
            <div className="space-y-3 text-sm leading-relaxed text-text/90">
              {paragraphs.map((p, idx) => (
                <p key={idx}>{p}</p>
              ))}
            </div>
          ) : (
            <div className="space-y-3">
              {excerpt && <p className="text-sm leading-relaxed text-text/90">{excerpt}</p>}
              <div className="rounded-xl border border-line bg-bg/70 p-3 text-xs text-muted">
                Este portal não permitiu a extração automática do texto completo no modo leitura. Você pode abrir a matéria original pelo botão abaixo.
              </div>
            </div>
          )}
        </div>

        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-line bg-bg/40 px-4 py-3 sm:px-5">
          <button
            type="button"
            onClick={() => {
              const richText =
                paragraphs.length > 0 ? paragraphs.slice(0, 5).join('\n\n') : excerpt;
              onClose();
              onExplainWithAgent(item, richText);
            }}
            className="flex items-center gap-1.5 rounded-lg bg-accent/15 px-3 py-2 text-xs font-semibold text-accent transition-colors hover:bg-accent/25"
          >
            <Bot size={14} /> Explicar impacto no mercado com IA
          </button>

          <a
            href={item.link}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1.5 rounded-lg border border-line px-3 py-2 text-xs font-semibold text-muted transition-colors hover:border-accent/50 hover:text-text"
          >
            Ler na fonte original <ExternalLink size={13} />
          </a>
        </footer>
      </div>
    </div>
  );
}
