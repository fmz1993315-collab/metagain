import { Module } from "@nestjs/common";
import { MeetagainController } from "./meetagain.controller.js";
import { MeetagainService } from "./meetagain.service.js";
import { InMemoryStore } from "./in-memory-store.js";

@Module({
  controllers: [MeetagainController],
  providers: [MeetagainService, InMemoryStore]
})
export class AppModule {}

