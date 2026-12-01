import { IsOptional, IsUUID } from "class-validator";

export class LeaseDto {
  @IsOptional()
  @IsUUID()
  lease?: string;
}
