# Web trên Vercel Hobby

Backend chạy 7 service và gateway trên Render Free, dữ liệu Neon và broker CloudAMQP Free.
[Hướng dẫn toàn hệ](https://github.com/Tunhoclaptrinh/smart-contract-services/blob/core/render-neon-deploy/docs/hosting/RENDER_NEON_VERCEL.md)
ghi các bước tạo tài nguyên và giới hạn. Cấu hình cần được tích hợp vào `base` rồi `main` trước
khi deploy đầy đủ các màn nghiệp vụ.

## Chuẩn bị

1. Lấy URL HTTPS thật của **gateway** từ Render, không lấy URL Identity hoặc service khác.
2. Trong repo web đã có các script này, chạy:

```bash
corepack enable
pnpm install --frozen-lockfile
node scripts/configure-vercel.mjs https://YOUR-GATEWAY.onrender.com
pnpm check:hosting
```

3. Commit/push `vercel.json` đã điền URL public. Cấu hình mẫu `gateway.invalid` cố tình làm
   Vercel build dừng để tránh gửi token tới một domain mẫu không thuộc dự án.
4. Mở `https://vercel.com/new` (hoặc dashboard → `Create New` → `Project`), import
   `smart-contract-web` → Hobby → production branch `main`.
   Framework Vite, Node.js 24, root thư mục repo. Install/build/output lấy từ `vercel.json`.
5. Lấy URL production Vercel đặt vào `WEB_ORIGIN` của Identity/Blueprint Render và sync/redeploy.

## Routing và đăng nhập

- `/api/:path*` external rewrite đến gateway trước SPA fallback; URL trình duyệt vẫn ở web.
- Cookie refresh `Secure`, `HttpOnly`, `SameSite=Strict` theo origin web; không cần đổi cookie
  sang third-party hoặc đưa refresh token vào localStorage.
- API đặt `Cache-Control: no-store`; các tuyến React Router có thể reload trực tiếp.
- Không đưa mật khẩu, URI Neon, JWT private key hoặc khóa nội bộ vào `VITE_*`/client bundle.
- Không cần Vercel Function cho proxy; dùng external rewrite của nền tảng.

[External rewrite Vercel](https://vercel.com/docs/routing/rewrites) hỗ trợ proxy ngoài;
[giới hạn](https://vercel.com/docs/limits) có timeout cho upstream. Render Free có cold start,
đặc biệt khi nhiều service ngủ. Chạy readiness từ bộ backend trước buổi demo; không thêm cron
để giữ thức hoặc vượt quota.

## Kiểm tra sau deploy

Mở trang đăng nhập, đăng nhập bằng mật khẩu seed, reload một route nghiệp vụ, refresh phiên,
tải PDF và thực hiện một thao tác có quyền. Network phải gọi `/api/v1/...` cùng domain Vercel;
503/504 khi cold start cần kiểm tra readiness và logs. Preview URL không tự được thêm vào CORS;
dùng production URL đã cấu hình để trình diễn.
