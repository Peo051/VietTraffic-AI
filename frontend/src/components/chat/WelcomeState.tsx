import { ShieldAlert, Sparkles } from "lucide-react";
import { Badge } from "../ui/Primitives";
import { useAppStore } from "../../stores/appStore";

const SUGGESTED_QUESTIONS = [
  {
    tag: "Tín hiệu đèn",
    text: "Xe máy vượt đèn đỏ tại ngã tư có thể bị xử phạt mức nào và có bị trừ điểm giấy phép lái xe không?",
  },
  {
    tag: "Nồng độ cồn",
    text: "Điều khiển ô tô khi có nồng độ cồn trong hơi thở ở mức thấp nhất bị xử lý theo quy định nào?",
  },
  {
    tag: "Làn đường",
    text: "Ô tô đi vào làn dừng xe khẩn cấp trên đường cao tốc bị xử phạt ra sao?",
  },
  {
    tag: "Giấy tờ xe",
    text: "Người lái xe mô tô quên mang giấy phép lái xe nhưng đã tích hợp VNeID có bị phạt không?",
  },
];

export function WelcomeState({ onSelectQuestion }: { onSelectQuestion: (q: string) => void }) {
  const publicAnswer = useAppStore((s) => s.runtime.publicAnswer);

  return (
    <section className="welcome-view" aria-label="Bắt đầu hội thoại mới" data-testid="welcome-state">
      <div className="welcome-view__badge">
        <Badge tone="info">
          <Sparkles size={13} aria-hidden="true" />
          NeuroLex • Pháp luật Giao thông Việt Nam
        </Badge>
      </div>

      <h2 className="welcome-view__title">Bạn cần tra cứu quy định giao thông nào hôm nay?</h2>
      <p className="welcome-view__desc">
        Đặt câu hỏi cụ thể về loại phương tiện, hành vi, tuyến đường và bối cảnh để hệ thống lưu trữ lịch sử tra cứu rõ ràng.
      </p>

      {publicAnswer !== "ready" ? (
        <div className="welcome-notice" role="status" data-testid="welcome-blocked-notice">
          <ShieldAlert size={18} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
          <div>
            <strong>Chế độ hiện tại:</strong> Câu hỏi bạn gửi sẽ được lưu vào lịch sử hội thoại, nhưng chức năng trả lời pháp lý công khai hiện đang khóa trên máy chủ (<code>public_answer = blocked</code>).
          </div>
        </div>
      ) : null}

      <div className="suggestions-grid">
        {SUGGESTED_QUESTIONS.map((item) => (
          <button
            key={item.tag}
            type="button"
            className="suggestion-card"
            onClick={() => onSelectQuestion(item.text)}
          >
            <span className="suggestion-card__tag">{item.tag}</span>
            <span className="suggestion-card__text">{item.text}</span>
          </button>
        ))}
      </div>
    </section>
  );
}
