import { IsObject } from 'class-validator';

export class UpdateKeywordsDto {
  @IsObject()
  keywords: Record<string, string[]>;
}
