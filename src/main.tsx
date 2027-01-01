import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import 'katex/dist/katex.min.css';
import App from './App.tsx';
import { LoginGate } from './components/LoginGate.tsx';
import './index.css';
import { caiFetchAnToan } from './utils/apiFetchAnToan.ts';

// Trang lỗi chữ thường của Vercel/máy chủ -> JSON có lời nhắn tiếng Việt (phải cài TRƯỚC khi app chạy).
caiFetchAnToan();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <LoginGate>
      <App />
    </LoginGate>
  </StrictMode>,
);
