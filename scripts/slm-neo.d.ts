declare module 'slm-neo' {
  const slm: {
    template: {
      src(source: string, options: { useAsync: true }): string
    }
  }
  export default slm
}

declare module 'slm-neo/dist/slm-vm-browser.js' {
  const runtime: string
  export default runtime
}
