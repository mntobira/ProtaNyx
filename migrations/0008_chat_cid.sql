-- チャットの二重送信防止：端末が付ける送信ID。通信が切れて再送しても、同じメッセージは1回しか入らない
ALTER TABLE messages ADD COLUMN cid TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS idx_msg_cid ON messages(user_id, cid) WHERE cid IS NOT NULL;
