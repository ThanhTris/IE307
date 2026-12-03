# GM-62 — Đối chiếu thiết kế (FIGMA_PARITY)

- **Task ID:** `GM-62` — Error Boundary và báo lỗi crash (Sentry)
- **Component:** `mobile/src/shared/ui/feedback/ErrorFallback.tsx`
- **Thiết kế tham chiếu:** Tái sử dụng hoàn toàn mẫu `ErrorRecovery` (`variant="empty"`) và token màu/chữ/khoảng cách từ `mobile/src/shared/theme/tokens.ts` (`GM-05`) cùng luồng `HelpContext` / `ReportErrorSheet` của `GM-65`.

| Tiêu chí | Hiện trạng |
| --- | --- |
| Token màu sáng/tối (`colors.background`, `colors.warm`, `colors.text`, `colors.muted`) | Đạt (đọc qua `useShellTheme()`) |
| Trợ năng (`accessibilityRole="summary"`, header, nút chính `Thử lại`, nút `Báo lỗi & trợ giúp`, không lộ stack trace) | Đạt trong unit/component test |
| Đối chiếu ảnh AVD sáng/tối & chữ 200% | **Not run** (chờ lượt kiểm trên APK `preview`) |
