import { IsInt, IsOptional, IsString, Max, Min } from 'class-validator';

export class CreateProjectDto {
  @IsString()
  topic: string;

  @IsOptional() @IsString()
  author?: string;

  @IsOptional() @IsString()
  department?: string;

  @IsOptional() @IsString()
  university?: string;

  @IsOptional() @IsInt() @Min(5) @Max(100)
  literatureCount?: number;

  @IsOptional() @IsInt() @Min(20) @Max(100)
  fetchLimit?: number;

  @IsOptional() @IsInt()
  yearFrom?: number;

  @IsOptional() @IsInt()
  yearTo?: number;
}