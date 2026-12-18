import { BadRequestException } from '@nestjs/common';
import { promises as fs } from 'fs';

export async function readMulterFileBuffer(file: Express.Multer.File): Promise<Buffer> {
  if (file.buffer?.length) return file.buffer;
  if (file.path) return fs.readFile(file.path);
  throw new BadRequestException('Empty photo upload — try again');
}
