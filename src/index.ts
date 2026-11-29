import { Hono } from 'hono'
import { render } from './lib/render.js'
import layout from '../views/layout.slm'
import home from '../views/pages/home.slm'

const app = new Hono()

app.get('/', async (c) => {
  const body = await render(home, {}, layout)
  return c.html(body)
})

export default app
