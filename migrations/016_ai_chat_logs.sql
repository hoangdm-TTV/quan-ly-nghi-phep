-- AI-04: Nhật ký trợ lý AI (câu hỏi, model trả lời, lỗi, tốc độ, token, đánh giá 👍/👎).
-- AI-05: Cài đặt AI chỉnh trên web (model, thứ tự dự phòng, hạn mức, mức suy nghĩ, thời gian chờ).
-- Hoàn tác: DROP TABLE public.ai_settings; DROP TABLE public.ai_chat_logs;
BEGIN;

CREATE TABLE IF NOT EXISTS public.ai_chat_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  user_roles text[] NOT NULL DEFAULT '{}',
  question text NOT NULL,
  answer text,
  -- 'ok' | 'error'
  status text NOT NULL,
  -- Mã lỗi gửi cho người dùng: rate_limit, timeout, overloaded, auth, not_found, empty, load_user_data, ...
  error_code text,
  error_message text,
  -- Model đã trả lời thành công (NULL nếu lỗi)
  model text,
  -- Mọi lượt gọi model: [{model, ok, reason, status, ms, detail}]
  attempts jsonb NOT NULL DEFAULT '[]'::jsonb,
  prepare_ms integer,
  ai_ms integer,
  total_ms integer,
  prompt_tokens integer,
  completion_tokens integer,
  -- 1 = đúng/hữu ích, -1 = sai/chưa tốt
  feedback smallint CHECK (feedback IN (-1, 1)),
  feedback_at timestamp with time zone,
  created_at timestamp with time zone NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ai_chat_logs_created ON public.ai_chat_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ai_chat_logs_status ON public.ai_chat_logs (status, created_at DESC);

-- Chỉ 1 dòng (id = 1). Không có dòng → app dùng .env. API key luôn ở .env, không lưu ở đây.
CREATE TABLE IF NOT EXISTS public.ai_settings (
  id smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  settings jsonb NOT NULL,
  updated_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  updated_at timestamp with time zone NOT NULL DEFAULT NOW()
);

COMMIT;
