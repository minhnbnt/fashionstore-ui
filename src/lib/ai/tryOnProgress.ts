/** Toán tính tiến trình theo thời gian cho trang thử đồ ảo: server vton (ai-internal.py)
 *  không có gr.Progress nên gradio không bao giờ gửi progress_data theo step — thanh
 *  progress trung thực nhất là chạy theo thời gian đã chờ so với eta lấy từ
 *  GET /api/try-on/eta. */

/** Cong ease-out: đầu nhanh cuối chậm, chặn trần 95% — không toạc 100% khi ảnh
 *  chưa thật sự về. Eta hoặc elapsed vô nghĩa thì 0. */
export function etaProgressPercent(elapsedSeconds: number, etaSeconds: number): number {
  if (etaSeconds <= 0 || elapsedSeconds <= 0) {
    return 0
  }
  const pct = Math.round(100 * (1 - Math.exp((-1.5 * elapsedSeconds) / etaSeconds)))
  if (pct < 0) {
    return 0
  }
  if (pct > 95) {
    return 95
  }
  return pct
}

/** Số giây còn lại theo eta — làm tròn lên, không âm. */
export function etaRemainingSeconds(elapsedSeconds: number, etaSeconds: number): number {
  const remaining = Math.ceil(etaSeconds - elapsedSeconds)
  if (remaining < 0) {
    return 0
  }
  return remaining
}
