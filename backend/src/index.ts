import express from 'express';
import cors from 'cors';
import { env } from './config/env';
import router from './routes';
import { sseService } from './services/sse.service';
import { errorHandler } from './middlewares/error-handler';

const app = express();

app.use(cors());
app.use(express.json());

// SSE Stream route for real-time queue updates
app.get('/api/queue/stream', (req, res) => {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    'Connection': 'keep-alive',
    'Access-Control-Allow-Origin': '*',
  });
  sseService.registerClient(res);
});

app.use('/api', router);

app.use(errorHandler);

app.listen(env.PORT, () => {
  console.log(`🚀 Server running on port ${env.PORT}`);
});
