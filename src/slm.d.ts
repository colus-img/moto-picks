declare module '*.slm' {
  const template: (model: Record<string, unknown>) => Promise<string> | string
  export default template
}
