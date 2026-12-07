import { Body, Controller, HttpCode, Post, Req } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { Public } from '../common/decorators/public.decorator';
import { CreateBriefDto } from './dto/create-brief.dto';
import { LeadsService } from './leads.service';

/** API công khai cho landing page (không cần đăng nhập) */
@ApiTags('public')
@Controller('public')
export class PublicBriefsController {
  constructor(private readonly leads: LeadsService) {}

  /** Gửi brief dự án từ form 6 bước trên landing page */
  @Public()
  @Post('briefs')
  @HttpCode(201)
  submit(@Body() dto: CreateBriefDto, @Req() request: Request) {
    // Sau proxy (Nginx/Next) lấy IP thật từ X-Forwarded-For
    const forwarded = request.headers['x-forwarded-for'];
    const ip = (Array.isArray(forwarded) ? forwarded[0] : forwarded)?.split(',')[0]?.trim() || request.ip || '';
    return this.leads.submitBrief(dto, { ip, userAgent: String(request.headers['user-agent'] ?? '') });
  }
}
