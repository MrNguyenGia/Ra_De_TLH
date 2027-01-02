import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import 'katex/dist/katex.min.css';
import App from './App.tsx';
import { LoginGate } from './components/LoginGate.tsx';
import { KhoaGeminiGate } from './components/KhoaGeminiGate.tsx';
import './index.css';
import { caiFetchAnToan } from './utils/apiFetchAnToan.ts';
import { caiFetchCoKhoaGemini } from './utils/khoaGeminiTrinhDuyet.ts';

// Trang lỗi chữ thường của Vercel/máy chủ -> JSON có lời nhắn tiếng Việt (phải cài TRƯỚC khi app chạy).
caiFetchAnToan();
// Nếu người dùng đã lưu khóa Gemini riêng thì tự gắn vào mọi lệnh /api (cài SAU caiFetchAnToan để bọc ngoài).
caiFetchCoKhoaGemini();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <LoginGate>
      <KhoaGeminiGate>
        <App />
      </KhoaGeminiGate>
    </LoginGate>
  </StrictMode>,
);
