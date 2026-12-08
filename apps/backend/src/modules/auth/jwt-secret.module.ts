import { Module } from '@nestjs/common';

export const JWT_SECRET = Symbol('JWT_SECRET');

export function requireJwtSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (!secret?.trim()) {
    throw new Error('JWT_SECRET must be set to a non-empty value');
  }
  return secret;
}

@Module({
  providers: [{ provide: JWT_SECRET, useFactory: requireJwtSecret }],
  exports: [JWT_SECRET],
})
export class JwtSecretModule {}
