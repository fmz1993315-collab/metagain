import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "./app.module.js";

const port = Number(process.env.API_PORT ?? 4000);

const app = await NestFactory.create(AppModule, {
  logger: ["error", "warn", "log"]
});

app.enableCors({
  origin: true,
  credentials: true
});

await app.listen(port);
console.log(`Meetagain API listening on http://localhost:${port}`);

