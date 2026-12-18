import { Controller, Get, Header, Query, Res } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import { Public } from '../../../common/decorators/auth.decorator';
import { StoreGoogleFeedService } from '../services/store-google-feed.service';
import { StoreMetaFeedService } from '../services/store-meta-feed.service';

@ApiTags('Store — Product feeds (Google / Meta)')
@Controller('api/feeds')
export class StoreGoogleFeedController {
  constructor(
    private readonly feed: StoreGoogleFeedService,
    private readonly metaFeed: StoreMetaFeedService,
  ) {}

  @Public()
  @Get('google-shopping.xml')
  @Header('Content-Type', 'application/xml; charset=utf-8')
  @ApiOperation({
    summary: 'Google Merchant product feed (XML)',
    description:
      'Pass ?slug=nishcrafts. Add this URL in Google Merchant Center → Products → Feeds.',
  })
  async googleShopping(@Query('slug') slug: string, @Res() res: Response) {
    const xml = await this.feed.buildXmlBySlug(slug || 'drytuch');
    res.type('application/xml').send(xml);
  }

  @Public()
  @Get('meta-catalog.csv')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @ApiOperation({
    summary: 'Meta (Facebook / Instagram) Commerce catalog feed (CSV)',
    description:
      'Pass ?slug=nishcrafts. Commerce Manager → Catalog → Data sources → Scheduled fetch. Use for Instagram Shopping & Facebook Shop.',
  })
  async metaCatalog(@Query('slug') slug: string, @Res() res: Response) {
    const csv = await this.metaFeed.buildCsvBySlug(slug || 'drytuch');
    res
      .type('text/csv')
      .setHeader(
        'Content-Disposition',
        `attachment; filename="${(slug || 'store')}-meta-catalog.csv"`,
      )
      .send(csv);
  }
}
