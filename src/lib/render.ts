export async function render(
  template: (model: Record<string, unknown>) => Promise<string> | string,
  model: Record<string, unknown>,
  layout: (model: Record<string, unknown>) => Promise<string> | string,
): Promise<string> {
  return layout({ ...model, content: await template(model) })
}
