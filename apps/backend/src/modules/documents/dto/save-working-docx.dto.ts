import { Matches, IsString, MaxLength } from 'class-validator';

export class SaveWorkingDocxDto {
  @IsString()
  @Matches(/^\d{1,9}$/)
  revision!: string;

  @IsString()
  @MaxLength(500)
  title!: string;
}
