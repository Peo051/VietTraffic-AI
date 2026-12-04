import { ExternalLink, FileText } from "lucide-react";
import type { LegalCitation } from "../../schemas/api";
import { isSafeCitationUrl } from "../../utils/validators";

export interface CitationCardProps {
  citation: LegalCitation;
  index: number;
}

export function CitationCard({ citation, index }: CitationCardProps) {
  const safeHref = citation.source_url && isSafeCitationUrl(citation.source_url) ? citation.source_url : null;

  return (
    <article className="citation-card" data-testid="citation-card">
      <div className="msg-card__header">
        <h4 className="citation-card__title">
          <FileText size={15} style={{ display: "inline", verticalAlign: "-2px", marginRight: 6 }} aria-hidden="true" />
          [{index + 1}] {citation.document_number}
        </h4>
        {citation.applicable_date ? (
          <span className="nl-badge">Áp dụng: {citation.applicable_date}</span>
        ) : null}
      </div>

      <div className="citation-card__meta">
        <span>{citation.article}</span>
        {citation.clause ? <span>• {citation.clause}</span> : null}
        {citation.point ? <span>• {citation.point}</span> : null}
        <span>
          • Trang {citation.page_start}
          {citation.page_end !== citation.page_start ? `–${citation.page_end}` : ""}
        </span>
      </div>

      {citation.excerpt ? <blockquote className="citation-card__quote">{citation.excerpt}</blockquote> : null}

      {safeHref ? (
        <a
          href={safeHref}
          target="_blank"
          rel="noopener noreferrer"
          className="citation-card__link"
        >
          Mở tài liệu nguồn
          <ExternalLink size={14} aria-hidden="true" />
        </a>
      ) : (
        <span className="citation-card__meta">Không có liên kết nguồn HTTPS khả dụng</span>
      )}
    </article>
  );
}
