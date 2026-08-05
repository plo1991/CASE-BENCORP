import { Response } from 'express';

class SseService {
  private clients: Response[] = [];

  registerClient(res: Response) {
    this.clients.push(res);

    // Keep-alive ping every 30 seconds
    const interval = setInterval(() => {
      res.write(': keep-alive\n\n');
    }, 30000);

    res.on('close', () => {
      clearInterval(interval);
      this.clients = this.clients.filter((client) => client !== res);
    });
  }

  notify(event: string, data: any) {
    const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
    this.clients.forEach((client) => {
      try {
        client.write(payload);
      } catch (err) {
        console.error('Error writing to SSE client:', err);
      }
    });
  }
}

export const sseService = new SseService();
