-- AI-07: Trợ lý gọi hàm (function calling) — lưu từng lần tra dữ liệu và số vòng gọi Gemini.
-- Hoàn tác: ALTER TABLE public.ai_chat_logs DROP COLUMN tool_calls, DROP COLUMN rounds, DROP COLUMN thinking_tokens, DROP COLUMN cached_tokens;
BEGIN;

ALTER TABLE public.ai_chat_logs
  -- [{source, args, ok, rows, ms, error, truncated}]
  ADD COLUMN IF NOT EXISTS tool_calls jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS rounds smallint,
  ADD COLUMN IF NOT EXISTS thinking_tokens integer,
  ADD COLUMN IF NOT EXISTS cached_tokens integer;

-- Đếm số câu hỏi/ngày của từng người (hạn mức theo vai trò).
CREATE INDEX IF NOT EXISTS idx_ai_chat_logs_user_created ON public.ai_chat_logs (user_id, created_at DESC);

COMMIT;
