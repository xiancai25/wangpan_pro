import { createMockServer } from 'vite-plugin-mock'

export function setupProdMockServer() {
  createMockServer({
    // cjs: true,
    // watchFiles: './mock',
    modules: ['./mock'],
  })
}
