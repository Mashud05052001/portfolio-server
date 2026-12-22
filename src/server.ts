import mongoose from 'mongoose';
import app from './app';
import config from './app/config';
import { prepare } from './app/utils/prepare';

const start = async () => {
  await prepare();

  const server = app.listen(config.port, () => {
    console.log(`The server is running on http://localhost:${config.port}`);
  });

  const stop = () => {
    server.close(async () => {
      await mongoose.disconnect();
      process.exit(0);
    });
  };
  process.on('SIGTERM', stop);
  process.on('SIGINT', stop);
};

start().catch((error) => {
  console.error('The server could not start:', error);
  process.exit(1);
});
