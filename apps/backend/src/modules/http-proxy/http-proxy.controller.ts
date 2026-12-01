import { Body, Controller, Post } from "@nestjs/common";
import { HttpProxyService } from "./http-proxy.service";
import { HttpProxyRequestDto, type HttpProxyResponse } from "./dto/http-proxy.dto";

@Controller("http")
export class HttpProxyController {
  constructor(private readonly httpProxy: HttpProxyService) {}

  @Post("request")
  request(@Body() dto: HttpProxyRequestDto): Promise<HttpProxyResponse> {
    return this.httpProxy.request(dto);
  }
}
