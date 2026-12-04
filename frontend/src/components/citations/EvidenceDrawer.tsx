import { useEffect } from "react";
import { BookOpen, X } from "lucide-react";
import type { LegalCitation } from "../../schemas/api";
import { IconButton } from "../ui/Primitives";
import { CitationCard } from "./CitationCard";

export interface EvidenceDrawerProps {
  open: boolean;
  citations: LegalCitation[];
  onClose: () => void;
}

export function EvidenceDrawer({ open, citations, onClose }: EvidenceDrawerProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <aside className="evidence-drawer" aria-label="Căn cứ pháp lý trích dẫn" data-testid="evidence-drawer">
      <div className="evidence-drawer__header">
        <h3 className="evidence-drawer__title">
          <BookOpen size={16} style={{ display: "inline", verticalAlign: "-3px", marginRight: 6 }} aria-hidden="true" />
          Căn cứ pháp lý ({citations.length})
        </h3>
        <IconButton label="Đóng bảng căn cứ" onClick={onClose}>
          <X size={18} />
        </IconButton>
      </div>
      <div className="evidence-drawer__body">
        {citations.length === 0 ? (
          <p className="empty-state">Chưa có căn cứ trích dẫn nào được đính kèm.</p>
        ) : (
          citations.map((cit, idx) => (
            <CitationCard key={`${cit.document_id}-${cit.provision_id}-${idx}`} citation={cit} index={idx} />
          ))
        )}
      </div>
    </aside>
  );
}
