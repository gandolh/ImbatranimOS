import { IsBase64, IsEnum, IsNotEmpty, IsObject, IsOptional, IsString, MaxLength } from "class-validator";

export const HttpProxyMethod = {
  GET: "GET",
  HEAD: "HEAD",
  POST: "POST",
  PUT: "PUT",
  PATCH: "PATCH",
  DELETE: "DELETE",
  OPTIONS: "OPTIONS",
} as const;
export type HttpProxyMethod = (typeof HttpProxyMethod)[keyof typeof HttpProxyMethod];

export class HttpProxyRequestDto {
  @IsEnum(HttpProxyMethod)
  method: HttpProxyMethod;

  @IsString()
  @IsNotEmpty()
  @MaxLength(4096)
  url: string;

  @IsOptional()
  @IsObject()
  headers?: Record<string, string>;

  @IsOptional()
  @IsString()
  @MaxLength(10 * 1024 * 1024)
  body?: string;

  @IsOptional()
  @IsBase64()
  @MaxLength(14 * 1024 * 1024)
  bodyBase64?: string;
}

export interface HttpProxyResponse {
  status: number;
  statusText: string;
  headers: Record<string, string>;
  bodyBase64: string;
  truncated: boolean;
  elapsedMs: number;
}
