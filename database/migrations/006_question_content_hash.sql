-- 006: recognise a question that is uploaded again after the user deleted it.
-- content_hash is a fingerprint of what the question says (type, text, options, correct answer),
-- ignoring upper/lower case and extra spaces. Safe to run more than once.

CREATE OR REPLACE FUNCTION question_content_hash(
    p_type TEXT, p_text TEXT, p_a TEXT, p_b TEXT, p_c TEXT, p_d TEXT, p_correct TEXT
) RETURNS TEXT AS $$
    SELECT md5(concat_ws(chr(31), p_type, lower(btrim(p_text)),
               lower(btrim(coalesce(p_a, ''))), lower(btrim(coalesce(p_b, ''))),
               lower(btrim(coalesce(p_c, ''))), lower(btrim(coalesce(p_d, ''))),
               lower(btrim(p_correct))))
$$ LANGUAGE sql IMMUTABLE;

ALTER TABLE questions ADD COLUMN IF NOT EXISTS content_hash TEXT
    GENERATED ALWAYS AS (question_content_hash(question_type, question_text, option_a, option_b, option_c, option_d, correct_answer)) STORED;

-- Only soft-deleted rows are ever looked up by fingerprint.
CREATE INDEX IF NOT EXISTS idx_questions_deleted_hash ON questions (user_id, content_hash) WHERE deleted_at IS NOT NULL;
