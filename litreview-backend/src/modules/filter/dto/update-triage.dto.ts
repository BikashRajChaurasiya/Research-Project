import { IsBoolean } from 'class-validator';

export class UpdateTriageDto {
  @IsBoolean()
  isFinalKept: boolean;
}
