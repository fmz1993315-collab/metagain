import { Body, Controller, Get, Headers, Inject, Param, Patch, Post } from "@nestjs/common";
import { MeetagainService } from "./meetagain.service.js";

@Controller()
export class MeetagainController {
  constructor(@Inject(MeetagainService) private readonly service: MeetagainService) {}

  @Get("health")
  health() {
    return this.service.health();
  }

  @Post("auth/register")
  register(@Body() body: Record<string, unknown>) {
    return this.service.register(body);
  }

  @Post("auth/login")
  login(@Body() body: Record<string, unknown>) {
    return this.service.login(body);
  }

  @Get("me")
  getMe(@Headers("authorization") authorization?: string) {
    return this.service.getMe(this.service.requireUserId(authorization));
  }

  @Patch("me/profile")
  updateProfile(@Headers("authorization") authorization: string | undefined, @Body() body: Record<string, unknown>) {
    return this.service.updateProfile(this.service.requireUserId(authorization), body);
  }

  @Post("me/photos")
  addPhoto(@Headers("authorization") authorization: string | undefined, @Body() body: Record<string, unknown>) {
    return this.service.addPhoto(this.service.requireUserId(authorization), body);
  }

  @Patch("me/preferences")
  updatePreference(@Headers("authorization") authorization: string | undefined, @Body() body: Record<string, unknown>) {
    return this.service.updatePreference(this.service.requireUserId(authorization), body);
  }

  @Patch("me/privacy")
  updatePrivacy(@Headers("authorization") authorization: string | undefined, @Body() body: Record<string, unknown>) {
    return this.service.updatePrivacy(this.service.requireUserId(authorization), body);
  }

  @Post("location/events")
  recordLocation(@Headers("authorization") authorization: string | undefined, @Body() body: Record<string, unknown>) {
    return this.service.recordLocation(this.service.requireUserId(authorization), body);
  }

  @Get("signals")
  listSignals(@Headers("authorization") authorization?: string) {
    return this.service.listSignals(this.service.requireUserId(authorization));
  }

  @Get("signals/:userId")
  getSignal(@Headers("authorization") authorization: string | undefined, @Param("userId") otherUserId: string) {
    return this.service.getSignal(this.service.requireUserId(authorization), otherUserId);
  }

  @Get("signals/:userId/encounters")
  getSignalEncounters(@Headers("authorization") authorization: string | undefined, @Param("userId") otherUserId: string) {
    return this.service.getSignalEncounters(this.service.requireUserId(authorization), otherUserId);
  }

  @Post("greetings")
  createGreeting(@Headers("authorization") authorization: string | undefined, @Body() body: Record<string, unknown>) {
    return this.service.createGreeting(this.service.requireUserId(authorization), body);
  }

  @Get("greetings")
  listGreetings(@Headers("authorization") authorization?: string) {
    return this.service.listGreetings(this.service.requireUserId(authorization));
  }

  @Post("greetings/:id/accept")
  acceptGreeting(@Headers("authorization") authorization: string | undefined, @Param("id") greetingId: string) {
    return this.service.acceptGreeting(this.service.requireUserId(authorization), greetingId);
  }

  @Get("chats")
  listChats(@Headers("authorization") authorization?: string) {
    return this.service.listChats(this.service.requireUserId(authorization));
  }

  @Get("chats/:id/messages")
  listChatMessages(@Headers("authorization") authorization: string | undefined, @Param("id") threadId: string) {
    return this.service.listChatMessages(this.service.requireUserId(authorization), threadId);
  }

  @Post("chats/:id/messages")
  sendChatMessage(
    @Headers("authorization") authorization: string | undefined,
    @Param("id") threadId: string,
    @Body() body: Record<string, unknown>
  ) {
    return this.service.sendChatMessage(this.service.requireUserId(authorization), threadId, body);
  }

  @Post("blocks")
  createBlock(@Headers("authorization") authorization: string | undefined, @Body() body: Record<string, unknown>) {
    return this.service.createBlock(this.service.requireUserId(authorization), body);
  }

  @Post("reports")
  createReport(@Headers("authorization") authorization: string | undefined, @Body() body: Record<string, unknown>) {
    return this.service.createReport(this.service.requireUserId(authorization), body);
  }
}
