import { Hono } from 'hono'
import hello from '../views/hello.slm'

const app = new Hono()

app.get('/', (c) => c.html(hello({ name: 'MotoGP' })))

export default app
