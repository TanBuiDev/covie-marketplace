---
trigger: always_on
description: Quy tắc làm việc Git trên CoVie — triển khai trực tiếp trên main và tách commit nhỏ theo từng phạm vi logic.
---

# Git Workflow Rules

## 1. Triển khai trực tiếp trên nhánh `main`
- Mặc định làm việc, kiểm thử và commit trực tiếp trên nhánh `main`.
- Chỉ tạo nhánh mới khi thật sự cần thiết (ví dụ: thử nghiệm rủi ro cao, thay đổi lớn cần tách PR riêng để review độc lập, hoặc khi người dùng yêu cầu rõ).
- Khi cần đồng bộ remote, giữ `main` và `origin/main` nhất quán, không tự ý viết lại lịch sử đã push (`git push --force`).

## 2. Luôn tách commit nhỏ theo từng phạm vi logic (Atomic Commits)
- **Không gom nhiều nhóm công việc khác nhau vào chung một commit lớn** (kể cả khi thay đổi đã tích tụ trong working tree trước khi commit).
- Trước khi commit, phân tách và `git add` theo từng nhóm hợp lý, mỗi commit phản ánh một mục tiêu rõ ràng để dễ review và rollback:
  - Ví dụ: tách riêng `feat(api)` + migration, `feat(web-mercur)` / `feat(admin-v2)`, `fix(security)` (CodeQL), `chore(deps)` (lockfile/overrides), `test(...)`, và `docs(...)`.
- Mỗi commit cần có message theo Conventional Commits mô tả đúng phạm vi thực tế của các file trong commit đó.

## 3. Vệ sinh trước khi commit
- Không stage file tạm, bí mật hoặc dữ liệu cục bộ (`.env*`, `.local/`, `infra/secrets/`, `tam/`, preview fixture tạm).
- Luôn kiểm tra `git status` và quét lộ bí mật (ví dụ `gitleaks --staged`) trước khi commit/push.
