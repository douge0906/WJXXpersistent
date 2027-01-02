import { defineConfig } from 'vite';

// 本地开发/预览时把默认 OpenCode 端点代理到同源路径，绕开浏览器跨域限制
const aiProxy = {
  '/ai-proxy': {
    target: 'https://opencode.ai/zen/go/v1',
    changeOrigin: true,
    rewrite: (path: string) => path.replace(/^\/ai-proxy/, ''),
  },
};

export default defineConfig({
  base: './',
  server: {
    host: '127.0.0.1',
    port: 5180,
    strictPort: false,
    proxy: aiProxy,
  },
  preview: {
    host: '127.0.0.1',
    port: 5180,
    proxy: aiProxy,
  },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1600,
    // Vite 默认注入的 modulepreload polyfill 在压缩后可能与业务代码的单字母函数名冲突（如 Q），现代浏览器原生支持 modulepreload，这里关闭
    modulePreload: { polyfill: false },
  },
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
  },
});
